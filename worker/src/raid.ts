// P6 (DT-64): giant rifts (raids). A research station (social.ts) sometimes opens a giant rift: whether it opens in a
// RAID_SLOT_MS slot, when and which giant comes all follow from the secret seed (like ordinary rifts) — daytime only
// (08:00–20:00 Bangkok, RAID_DAY_ONLY). Trackers within RAID_RANGE_M of the station join (one free entry a day, then a
// raid pass); 2–10 of them (RAID_MIN…RAID_MAX) calm it together: one shared heartbeat, everyone taps on their own phone,
// every hit adds to one shared calm bar, live over a WebSocket. Full bar when the time is up = calmed: the giant goes into
// everyone's log + gems. Not full = try again while the rift is open.
// One Durable Object per raid (RAID, keyed by the raid id): players, tickets, the fight and the hits — a message at a time.
import { DurableObject } from 'cloudflare:workers';
import { makeBeats } from './calm';
import type { Env } from './env';
import { rolls, seedKey, type Species, speciesAll } from './rifts';
import type { Trace } from './traces';

export interface RaidInfo { id: string; station: string; species: string; opens_at: number; closes_at: number; lat: number; lng: number }
export const RAID_RANGE_M = 80, RAID_MAX = 10, RAID_GEMS = 10, RAID_TOL_MS = 150;

export const raidCfg = (env: Env) => ({
  slot: +(env.RAID_SLOT_MS ?? 2 * 3600_000), len: +(env.RAID_MS ?? 45 * 60_000), chance: +(env.RAID_CHANCE ?? 0.3),
  dayOnly: (env.RAID_DAY_ONLY ?? '1') === '1', min: +(env.RAID_MIN ?? 2), fight: +(env.RAID_FIGHT_MS ?? 20_000), countdown: +(env.RAID_COUNTDOWN_MS ?? 3000),
});

/** the giants: the biggest rare species (raids only use these) */
const giants = (list: Species[]) => list.filter((s) => s.rarity === 'rare').sort((a, b) => (b.length_m ?? 0) - (a.length_m ?? 0)).slice(0, 8);

/** the raid of a station in one slot, or null */
export async function raidAt(env: Env, st: Trace, slot: number): Promise<RaidInfo | null> {
  const c = raidCfg(env), u = await rolls(await seedKey(env), `raid:${st.id}:${slot}`);
  let opens: number;
  if (st.partner) {
    // P14: a partner shop's center opens its giant rift at the Bangkok hours the shop set (every day), not by chance
    const from = slot * c.slot, to = from + c.slot, day0 = Math.floor((from + 7 * 3600_000) / 86_400_000) * 86_400_000 - 7 * 3600_000;
    const at = [day0, day0 + 86_400_000].flatMap((d) => st.partner!.raid_hours.map((h) => d + h * 3600_000)).find((t) => t >= from && t < to);
    if (at == null) return null;
    opens = at;
  } else {
    if (u[0] >= c.chance) return null;
    opens = slot * c.slot + Math.floor(u[1] * Math.max(0, c.slot - c.len));
    const hour = Math.floor(opens / 3600_000 + 7) % 24;
    if (c.dayOnly && (hour < 8 || hour >= 20)) return null;
  }
  const closes = opens + c.len;
  const g = giants(await speciesAll(env)); if (!g.length) return null;
  const sp = g[Math.min(g.length - 1, Math.floor(u[2] * g.length))];
  return { id: `${st.id}~${slot}`, station: st.id, species: sp.id, opens_at: opens, closes_at: closes, lat: st.lat, lng: st.lng };
}
/** the raid open at a station right now (this slot's or the last one's still running) */
export async function raidNow(env: Env, st: Trace, now: number): Promise<RaidInfo | null> {
  const s = Math.floor(now / raidCfg(env).slot);
  for (const slot of [s, s - 1]) { const r = await raidAt(env, st, slot); if (r && r.opens_at <= now && now < r.closes_at) return r; }
  return null;
}
export function parseRaidId(id: unknown): { station: string; slot: number } | null {
  if (typeof id !== 'string' || id.length > 120) return null;
  const i = id.lastIndexOf('~'), slot = Number(id.slice(i + 1));
  return i > 0 && Number.isInteger(slot) && slot >= 0 ? { station: id.slice(0, i), slot } : null;
}

interface Member { name: string; team: string | null; joined: number }
const BOTS = ['🤖 บอทแทร็กเกอร์ 1', '🤖 บอทแทร็กเกอร์ 2', '🤖 บอทแทร็กเกอร์ 3'];
/** preview raids: each bot hits ~70 % of the beats (fixed when the fight starts); a hit counts once its beat time has passed */
const botHits = (f: Fight & { bots?: number[][] }, at: number) => (f.bots ?? []).reduce((a, hs) => a + hs.filter((i) => f.beats[i] <= at - f.start).length, 0);
interface Fight { n: number; start: number; beats: number[]; dur: number; tol: number; need: number }
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });

export class Raid extends DurableObject<Env> {
  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/join' && req.method === 'POST') return this.join(await req.json());
    if (url.pathname === '/ws') return this.ws(req, url.searchParams.get('ticket') ?? '');
    if (url.pathname === '/state') return json(await this.state());
    return json({ error: 'not_found' }, 404);
  }

  private async info() { return (await this.ctx.storage.get<RaidInfo>('info')) ?? null; }
  private async members() { return (await this.ctx.storage.get<Record<string, Member>>('members')) ?? {}; }
  private async state() {
    const info = await this.info(), m = await this.members(), f = await this.ctx.storage.get<Fight>('fight'), hits = await this.hits();
    const total = Object.values(hits).reduce((a, h) => a + h.length, 0);
    return { raid: info, players: Object.values(m).map((x) => ({ name: x.name, team: x.team })), count: Object.keys(m).length,
      min: raidCfg(this.env).min, max: RAID_MAX, phase: (await this.ctx.storage.get<string>('phase')) ?? 'lobby',
      fight: f ? { n: f.n, start: f.start, beats: f.beats, duration_ms: f.dur, tol_ms: f.tol } : null,
      calm: f ? Math.min(1, total / (f.beats.length * f.need)) : 0, result: (await this.ctx.storage.get('result')) ?? null };
  }
  private async hits() { return (await this.ctx.storage.get<Record<string, number[]>>('hits')) ?? {}; }

  // the Worker checked the login, the tracker's position near the station and the pass (Player object) before this
  private async join(b: { info: RaidInfo; player: string; name: string; team: string | null; preview?: boolean }): Promise<Response> {
    const now = Date.now();
    if (!(await this.info())) {
      await this.ctx.storage.put('info', b.info);
      // DEV ฉากตัวอย่าง (แอดมิน): บอท 3 คนเข้าห้องด้วย (ครบขั้นต่ำ) · ไม่บันทึกลงสมุด ไม่ได้อำพัน
      if (b.preview) await this.ctx.storage.put({ preview: true, members: Object.fromEntries(BOTS.map((n, i) => ['bot:' + i, { name: n, team: null, joined: now }])) });
    }
    const info = (await this.info())!;
    if (now >= info.closes_at) return json({ error: 'raid_closed' }, 410);
    const m = await this.members();
    if (!m[b.player]) {
      if (Object.keys(m).length >= RAID_MAX) return json({ error: 'raid_full', max: RAID_MAX }, 409);
      if ((await this.ctx.storage.get('phase')) === 'done') return json({ error: 'raid_done' }, 409);
      m[b.player] = { name: b.name, team: b.team, joined: now };
      await this.ctx.storage.put('members', m);
    }
    const ticket = crypto.randomUUID();
    const tickets = { ...((await this.ctx.storage.get<Record<string, { p: string; exp: number }>>('tickets')) ?? {}) };
    for (const [k, v] of Object.entries(tickets)) if (v.exp < now) delete tickets[k];
    tickets[ticket] = { p: b.player, exp: now + 120_000 };
    await this.ctx.storage.put('tickets', tickets);
    this.broadcast({ type: 'state', ...(await this.state()) });
    return json({ ok: true, ticket, ...(await this.state()) });
  }

  // a WebSocket per joined tracker (hibernation API: the tag is the player id) · the ticket is single use, 2 minutes
  private async ws(req: Request, ticket: string): Promise<Response> {
    if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'websocket_expected' }, 426);
    const tickets = (await this.ctx.storage.get<Record<string, { p: string; exp: number }>>('tickets')) ?? {}, t = tickets[ticket];
    if (!t || t.exp < Date.now()) return json({ error: 'bad_ticket' }, 403);
    delete tickets[ticket]; await this.ctx.storage.put('tickets', tickets);
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], [t.p]);
    pair[1].send(JSON.stringify({ type: 'state', ...(await this.state()) }));
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  private broadcast(o: unknown) { const s = JSON.stringify(o); for (const w of this.ctx.getWebSockets()) { try { w.send(s); } catch { /* gone */ } } }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    const player = this.ctx.getTags(ws)[0];
    let m: { type?: string; t?: number };
    try { m = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)); } catch { return; }
    const now = Date.now(), c = raidCfg(this.env), info = await this.info();
    if (!info || !player) return;
    if (m.type === 'start') {
      const members = await this.members(), phase = (await this.ctx.storage.get<string>('phase')) ?? 'lobby';
      if (phase !== 'lobby') return;
      if (Object.keys(members).length < c.min) { ws.send(JSON.stringify({ type: 'error', error: 'need_more', min: c.min })); return; }
      if (now + c.countdown + c.fight > info.closes_at) { ws.send(JSON.stringify({ type: 'error', error: 'raid_closing' })); return; }
      const sp = (await speciesAll(this.env)).find((s) => s.id === info.species)!;
      const n = ((await this.ctx.storage.get<number>('round')) ?? 0) + 1;
      // the bar fills when the hits equal everyone hitting ~60 % of the beats — more players, easier; at least RAID_MIN of them
      const f: Fight = { n, start: now + c.countdown, beats: makeBeats(sp, c.fight), dur: c.fight, tol: RAID_TOL_MS, need: Math.max(c.min, Object.keys(members).length) * 0.6 };
      if (await this.ctx.storage.get('preview')) (f as Fight & { bots?: number[][] }).bots = BOTS.map(() => { const n = Math.ceil(f.beats.length * 0.7), idx = f.beats.map((_, i) => i).sort(() => Math.random() - 0.5); return idx.slice(0, n).sort((a, b) => a - b); }); // each bot hits exactly 70 % (random beats): with a good tracker the preview always calms it (was 70 % each beat, a short fight could fall short)
      await this.ctx.storage.put({ fight: f, phase: 'fight', round: n, hits: {} });
      await this.ctx.storage.setAlarm(f.start + f.dur + 1500);
      this.broadcast({ type: 'fight', n, start_in_ms: c.countdown, beats: f.beats, duration_ms: f.dur, tol_ms: f.tol });
      return;
    }
    if (m.type === 'tap') {
      const f = await this.ctx.storage.get<Fight>('fight');
      if (!f || (await this.ctx.storage.get('phase')) !== 'fight' || !(await this.members())[player]) return;
      const t = typeof m.t === 'number' && Number.isFinite(m.t) ? m.t : -1;
      // the page's own clock from the start (shared rhythm, so network delay does not count against anyone), bounded by ours
      if (t < 0 || t > f.dur + 500 || t > now - f.start + 1500) return;
      const hits = await this.hits(), mine = hits[player] ?? [];
      if (mine.length >= f.beats.length) return;
      const beat = f.beats.findIndex((b, i) => !mine.includes(i) && Math.abs(b - t) <= f.tol);
      if (beat < 0) return;
      mine.push(beat); hits[player] = mine;
      await this.ctx.storage.put('hits', hits);
      const total = Object.values(hits).reduce((a, h) => a + h.length, 0) + botHits(f, now);
      this.broadcast({ type: 'progress', calm: Math.min(1, total / (f.beats.length * f.need)), hits: total, at: now });
    }
  }
  async webSocketClose(ws: WebSocket, code: number) { try { ws.close(code, 'bye'); } catch { /* closed */ } }

  // the end of a round: full bar = calmed (log + rewards for everyone who joined) · else back to the lobby
  async alarm() {
    const f = await this.ctx.storage.get<Fight>('fight'), info = await this.info();
    if (!f || !info || (await this.ctx.storage.get('phase')) !== 'fight') return;
    const preview = !!(await this.ctx.storage.get('preview')), bots = (f as Fight & { bots?: number[][] }).bots ?? [];
    const hits = await this.hits(), total = Object.values(hits).reduce((a, h) => a + h.length, 0) + botHits(f, Number.MAX_SAFE_INTEGER), calm = Math.min(1, total / (f.beats.length * f.need));
    const members = await this.members(), calmed = calm >= 1, at = new Date().toISOString();
    bots.forEach((hs, i) => { hits['bot:' + i] = hs; });
    if (calmed && !preview) {
      const ids = Object.keys(members);
      await this.env.DB.batch(ids.map((p) => this.env.DB.prepare("insert or ignore into captures (player_id, species_id, rift_id, caught_at, score, how) values (?, ?, ?, ?, ?, 'raid')")
        .bind(p, info.species, 'raid:' + info.id, at, Math.round(((hits[p]?.length ?? 0) / f.beats.length) * 100) / 100)));
      await Promise.all(ids.map((p) => this.env.PLAYER.get(this.env.PLAYER.idFromName(p)).fetch('https://player/raid/reward', { method: 'POST', body: JSON.stringify({ raid: info.id, gems: RAID_GEMS }) })));
    }
    const result = { n: f.n, calmed, calm, species: info.species, by: Object.fromEntries(Object.entries(members).map(([p, x]) => [x.name, hits[p]?.length ?? 0])), gems: calmed && !preview ? RAID_GEMS : 0, preview };
    await this.ctx.storage.put({ phase: calmed && !preview ? 'done' : 'lobby', result }); // ฉากตัวอย่าง: เล่นซ้ำได้
    this.broadcast({ type: 'result', ...result });
  }
}
