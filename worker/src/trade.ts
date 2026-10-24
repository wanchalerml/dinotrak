// P6 (DT-62): egg trades between two friends standing near each other (≤ TRADE_RANGE_M, both positions fresh).
// One Durable Object per trade holds both offers and both confirmations; a request at a time, so two taps on "confirm"
// cannot swap twice. The swap takes each offered egg out of its owner's Player object first (idempotent per trade id),
// gives it back if the other side cannot pay, and only then hands the eggs over — every step is safe to repeat, and a
// trade stuck halfway (a crash) finishes on the next look. Nothing is copied, nothing is lost.
import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env';

/** a trade as one side sees it */
export function tradeView(v: Record<string, any>, me: string, names: Record<string, string>) {
  const mine = v.a === me ? 'a' : 'b', theirs = mine === 'a' ? 'b' : 'a';
  return { id: v.id, phase: v.phase, expires_at: v.expires_at, error: v.error ?? null, with: names[v[theirs]] ?? '',
    me: { egg: v.offer?.[mine] ?? null, km: v.km?.[mine] ?? null, ok: !!v.ok?.[mine] }, them: { offered: !!v.offer?.[theirs], km: v.km?.[theirs] ?? null, ok: !!v.ok?.[theirs] } };
}

export const TRADE_TTL_MS = 10 * 60_000, TRADE_FRESH_MS = 2 * 60_000;
interface Egg { id: string; species: string; km: number; m: number; got_at: number; inc: number | null }
interface St {
  id: string; a: string; b: string; created: number;
  offer: { a?: string; b?: string }; km?: { a?: number; b?: number }; ok: { a: boolean; b: boolean };
  phase: 'open' | 'swapping' | 'done' | 'cancelled' | 'failed';
  took?: { a?: Egg; b?: Egg }; error?: string;
}
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
const R = 6371008.8;
const metres = (p: { lat: number; lng: number }, q: { lat: number; lng: number }) => {
  const d = Math.PI / 180, h = Math.sin((q.lat - p.lat) * d / 2) ** 2 + Math.cos(p.lat * d) * Math.cos(q.lat * d) * Math.sin((q.lng - p.lng) * d / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
};

export class Trade extends DurableObject<Env> {
  private player(id: string) { return this.env.PLAYER.get(this.env.PLAYER.idFromName(id)); }
  private async call(id: string, path: string, body?: unknown) {
    const r = await this.player(id).fetch('https://player' + path, body ? { method: 'POST', body: JSON.stringify(body) } : undefined);
    return { ok: r.ok, status: r.status, j: await r.json<Record<string, any>>() };
  }

  async fetch(req: Request): Promise<Response> {
    const path = new URL(req.url).pathname, b = req.method === 'POST' ? await req.json<Record<string, any>>() : {};
    if (path === '/create') {
      const st: St = { id: b.id, a: b.a, b: b.b, created: Date.now(), offer: {}, ok: { a: false, b: false }, phase: 'open' };
      await this.ctx.storage.put('st', st);
      return json(this.view(st));
    }
    let st = await this.ctx.storage.get<St>('st');
    if (!st) return json({ error: 'no_trade' }, 404);
    if (st.phase === 'swapping') st = await this.swap(st); // finish one that stopped halfway
    if (st.phase === 'open' && Date.now() - st.created > TRADE_TTL_MS) { st.phase = 'cancelled'; st.error = 'expired'; await this.save(st); }
    if (path === '/state') return json(this.view(st));
    const side = b.player === st.a ? 'a' : b.player === st.b ? 'b' : null;
    if (!side) return json({ error: 'not_your_trade' }, 403);
    if (st.phase !== 'open') return json({ ...this.view(st), error: 'trade_' + st.phase }, 409);
    if (path === '/cancel') { st.phase = 'cancelled'; await this.save(st); return json(this.view(st)); }
    if (path === '/offer') {
      const egg = typeof b.egg === 'string' ? b.egg : '';
      const peek = await this.call(b.player, '/eggs/peek', { egg });
      if (!peek.ok) return json(peek.j, peek.status);
      st.offer[side] = egg; st.km = { ...(st.km ?? {}), [side]: peek.j.egg?.km }; st.ok = { a: false, b: false }; // a changed offer needs both to look again
      await this.save(st);
      return json(this.view(st));
    }
    if (path === '/confirm') {
      if (!st.offer.a || !st.offer.b) return json({ ...this.view(st), error: 'offers_missing' }, 409);
      st.ok[side] = true;
      if (st.ok.a && st.ok.b) {
        // in the same place, now: both fixes fresh and close together (the server's positions, never the page's)
        const [pa, pb] = await Promise.all([this.call(st.a, '/pos'), this.call(st.b, '/pos')]), now = Date.now(), range = +(this.env.TRADE_RANGE_M ?? 100);
        const A = pa.j.pos, B = pb.j.pos;
        if (!A || !B || now - A.t > TRADE_FRESH_MS || now - B.t > TRADE_FRESH_MS || metres(A, B) > range) {
          st.ok = { a: false, b: false }; await this.save(st);
          return json({ ...this.view(st), error: 'not_together', range_m: range }, 409);
        }
        st.phase = 'swapping'; await this.save(st);
        st = await this.swap(st);
        return st.phase === 'done' ? json(this.view(st)) : json({ ...this.view(st), error: st.error ?? 'trade_failed' }, 409);
      }
      await this.save(st);
      return json(this.view(st));
    }
    return json({ error: 'not_found' }, 404);
  }

  private async save(st: St) {
    await this.ctx.storage.put('st', st);
    if (st.phase !== 'open' && st.phase !== 'swapping')
      await this.env.DB.prepare("update trades set status = ?, done_at = ? where id = ? and status = 'open'").bind(st.phase, new Date().toISOString(), st.id).run();
  }

  // take A's egg, take B's egg (or give A's back), then hand them over — each Player call is idempotent per trade id
  private async swap(st: St): Promise<St> {
    st.took = st.took ?? {};
    if (!st.took.a) {
      const r = await this.call(st.a, '/eggs/take', { egg: st.offer.a, trade: st.id });
      if (!r.ok) { st.phase = 'failed'; st.error = 'egg_gone'; await this.save(st); return st; }
      st.took.a = r.j.egg; await this.ctx.storage.put('st', st);
    }
    if (!st.took.b) {
      const r = await this.call(st.b, '/eggs/take', { egg: st.offer.b, trade: st.id });
      if (!r.ok) {
        await this.call(st.a, '/eggs/give', { egg: st.took.a, trade: st.id + ':undo' });
        st.phase = 'failed'; st.error = 'egg_gone'; await this.save(st); return st;
      }
      st.took.b = r.j.egg; await this.ctx.storage.put('st', st);
    }
    await this.call(st.a, '/eggs/give', { egg: st.took.b, trade: st.id });
    await this.call(st.b, '/eggs/give', { egg: st.took.a, trade: st.id });
    st.phase = 'done'; await this.save(st);
    return st;
  }

  // the Worker turns a/b into "me"/"them" (tradeView) — account ids never reach the page
  // offers show the egg's distance class only (the species is a surprise until it hatches)
  private view(st: St) {
    return { id: st.id, a: st.a, b: st.b, phase: st.phase, expires_at: st.created + TRADE_TTL_MS, offer: st.offer, km: st.km ?? {}, ok: st.ok, error: st.error ?? null };
  }
}
