// P9 (DT-90…93): closed beta nationwide → open beta (Kelvin 24 ต.ค. 2569 "Close beta เปิดทั่วประเทศ open beta เปิดทั่ว asia").
// Spec: docs/SPEC.md · plan: docs/BETA.md. Config rows beta_mode / beta_countries / beta_cap / beta_friend_invites.
// The country is Cloudflare's guess from the IP (request.cf.country) — checked when joining and while open, never stored.
import { type Env, HttpError } from './env';
import { byCode } from './social';
import { isAdmin } from './stats';

export interface BetaCfg { mode: 'open' | 'closed'; countries: string[]; cap: number; friendInvites: number }
let cfgCache: { at: number; v: BetaCfg } | null = null;
export async function betaCfg(env: Env): Promise<BetaCfg> {
  const ttl = env.TEST_HOOKS === '1' ? 0 : 30_000;
  if (cfgCache && Date.now() - cfgCache.at < ttl) return cfgCache.v;
  const { results } = await env.DB.prepare("select key, value from config where key like 'beta_%'").all<{ key: string; value: string }>();
  const c = Object.fromEntries(results.map((r) => [r.key, r.value]));
  const v: BetaCfg = {
    mode: c.beta_mode === 'open' ? 'open' : 'closed',
    countries: (c.beta_countries ?? 'TH').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean),
    cap: Math.max(0, +(c.beta_cap ?? 1000) || 0),
    friendInvites: Math.max(0, +(c.beta_friend_invites ?? 5) || 0),
  };
  cfgCache = { at: Date.now(), v };
  return v;
}
const countryOf = (req: Request) => ((req as unknown as { cf?: { country?: string } }).cf?.country ?? '').toUpperCase();
const countryOk = (c: BetaCfg, req: Request) => c.countries.includes('*') || c.countries.includes(countryOf(req));

const allowed = new Map<string, number>(); // per isolate: tracker → time access was seen (closed mode only)
async function hasAccess(env: Env, id: string): Promise<boolean> {
  const t = allowed.get(id);
  if (env.TEST_HOOKS !== '1' && t && Date.now() - t < 10 * 60_000) return true;
  const ok = !!(await env.DB.prepare('select 1 from beta_access where player_id = ?').bind(id).first());
  if (ok) allowed.set(id, Date.now());
  return ok;
}
export function forgetBeta(id: string) { allowed.delete(id); }

/** may this tracker play now? admins always; open = in a listed country; closed = has access (wherever they are now) */
export async function betaOk(env: Env, req: Request, id: string): Promise<boolean> {
  if (isAdmin(env, id)) return true;
  const c = await betaCfg(env);
  if (c.mode === 'open') {
    if (await hasAccess(env, id)) return true;
    if (!countryOk(c, req)) return false;
    // แผนด่วน 25 ต.ค. "เปิด — ทุกคนในไทย 1,500 ที่นั่ง": open mode keeps a seat cap too (0 = no cap) — a seat is given on the
    // first game request while seats are left; when full, newcomers see the waitlist like the closed beta
    if (c.cap > 0 && (await seatsTaken(env)) >= c.cap) return false;
    await grant(env, id, 'open'); seatsAt = 0;
    return true;
  }
  return hasAccess(env, id);
}
let seatsN = 0, seatsAt = 0; // per isolate, a few seconds old at most
async function seatsTaken(env: Env) {
  if (env.TEST_HOOKS === '1' || Date.now() - seatsAt > 15_000) { seatsN = await count(env, 'select count(*) as n from beta_access'); seatsAt = Date.now(); }
  return seatsN;
}

const count = (env: Env, sql: string, ...v: unknown[]) => env.DB.prepare(sql).bind(...v).first<{ n: number }>().then((r) => r?.n ?? 0);
async function waitPos(env: Env, id: string): Promise<number | null> {
  const w = await env.DB.prepare('select at from beta_waitlist where player_id = ?').bind(id).first<{ at: string }>();
  return w ? 1 + (await count(env, 'select count(*) as n from beta_waitlist where at < ?', w.at)) : null;
}

/** for GET /v1/me: what the page shows before the game (closed beta card) */
export async function betaStatus(env: Env, req: Request, id: string) {
  const c = await betaCfg(env), access = await betaOk(env, req, id);
  const out: Record<string, unknown> = { mode: c.mode, access, country: countryOf(req) || null, country_ok: countryOk(c, req), countries: c.countries };
  if (!access) { out.waitlist = await waitPos(env, id); out.full = (c.mode === 'closed' || c.cap > 0) && (await count(env, 'select count(*) as n from beta_access')) >= c.cap; }
  if (c.mode === 'open' && c.cap > 0) out.seats_left = Math.max(0, c.cap - (await seatsTaken(env)));
  if (access && c.mode === 'closed') out.friend_invites_left = Math.max(0, c.friendInvites - (await count(env, 'select count(*) as n from beta_access where inviter = ?', id)));
  return out;
}

const normCode = (v: unknown) => (typeof v === 'string' ? v.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : '');
async function grant(env: Env, id: string, via: string, code: string | null = null, inviter: string | null = null) {
  await env.DB.batch([
    env.DB.prepare('insert into beta_access (player_id, via, code, inviter, at) values (?, ?, ?, ?, ?) on conflict (player_id) do nothing').bind(id, via, code, inviter, new Date().toISOString()),
    env.DB.prepare('delete from beta_waitlist where player_id = ?').bind(id),
  ]);
  allowed.set(id, Date.now());
}

// POST /v1/beta/join {code?, ref?} — an invite code, a tester's friend code (from the invite link), or nothing = the waitlist
export async function betaJoin(env: Env, req: Request, id: string) {
  let b: { code?: unknown; ref?: unknown } = {};
  try { b = await req.json(); } catch { /* empty body = waitlist */ }
  const c = await betaCfg(env);
  if (await betaOk(env, req, id)) return { ok: true, access: true };
  if (!countryOk(c, req)) throw new HttpError(403, 'beta_country');
  await env.DB.prepare('insert into players (id, created_at, last_seen_at) values (?, ?, ?) on conflict (id) do nothing').bind(id, new Date().toISOString(), new Date().toISOString()).run();
  const full = (await count(env, 'select count(*) as n from beta_access')) >= c.cap;
  const code = normCode(b.code);
  if (code) {
    const row = await env.DB.prepare('select code, uses_max, uses, expires_at from beta_codes where replace(code, \'-\', \'\') = ?').bind(code).first<{ code: string; uses_max: number; uses: number; expires_at: string | null }>();
    if (!row || (row.expires_at && Date.parse(row.expires_at) < Date.now())) throw new HttpError(404, 'beta_bad_code');
    if (row.uses >= row.uses_max) throw new HttpError(409, 'beta_code_used_up');
    if (full) throw new HttpError(409, 'beta_full');
    const r = await env.DB.prepare('update beta_codes set uses = uses + 1 where code = ? and uses < uses_max').bind(row.code).run();
    if (!r.meta.changes) throw new HttpError(409, 'beta_code_used_up');
    await grant(env, id, 'code', row.code);
    return { ok: true, access: true, via: 'code' };
  }
  if (b.ref != null) {
    const inv = await byCode(env, b.ref);
    if (inv.id === id) throw new HttpError(400, 'own_code');
    if (!(await hasAccess(env, inv.id)) && !isAdmin(env, inv.id)) throw new HttpError(409, 'beta_inviter_not_tester');
    const used = await count(env, 'select count(*) as n from beta_access where inviter = ?', inv.id);
    if (used >= c.friendInvites && !isAdmin(env, inv.id)) throw new HttpError(409, 'beta_inviter_used_up');
    if (full) throw new HttpError(409, 'beta_full');
    await grant(env, id, 'friend', null, inv.id);
    return { ok: true, access: true, via: 'friend' };
  }
  await env.DB.prepare('insert into beta_waitlist (player_id, at) values (?, ?) on conflict (player_id) do nothing').bind(id, new Date().toISOString()).run();
  return { ok: true, access: false, waitlist: await waitPos(env, id) };
}

// ── admin (numbers page): settings, counts, invite codes, admit from the waitlist ──
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCode() { const b = crypto.getRandomValues(new Uint8Array(8)); const s = Array.from(b, (x) => ALPHA[x % ALPHA.length]).join(''); return `DT-${s.slice(0, 4)}-${s.slice(4)}`; }

export async function betaAdmin(env: Env, req: Request) {
  if (req.method === 'POST') {
    let b: Record<string, unknown>;
    try { b = await req.json(); } catch { throw new HttpError(400, 'bad_json'); }
    if (b.action === 'set') {
      const q: D1PreparedStatement[] = [], set = (k: string, v: string) => q.push(env.DB.prepare('insert into config (key, value) values (?, ?) on conflict (key) do update set value = excluded.value').bind(k, v));
      if (b.mode === 'open' || b.mode === 'closed') set('beta_mode', b.mode);
      if (typeof b.countries === 'string') { const cs = b.countries.toUpperCase().split(/[\s,]+/).filter((x) => x === '*' || /^[A-Z]{2}$/.test(x)); if (!cs.length) throw new HttpError(400, 'bad_countries'); set('beta_countries', cs.join(',')); }
      if (b.cap != null) { const n = Math.floor(+(b.cap as number)); if (!(n >= 0 && n <= 1_000_000)) throw new HttpError(400, 'bad_cap'); set('beta_cap', String(n)); }
      if (b.friend_invites != null) { const n = Math.floor(+(b.friend_invites as number)); if (!(n >= 0 && n <= 100)) throw new HttpError(400, 'bad_friend_invites'); set('beta_friend_invites', String(n)); }
      if (q.length) await env.DB.batch(q);
      cfgCache = null;
    } else if (b.action === 'codes') {
      const n = Math.floor(+(b.n as number) || 1), uses = Math.floor(+(b.uses as number) || 1), days = +(b.days as number) || 0;
      if (n < 1 || n > 200 || uses < 1 || uses > 10_000) throw new HttpError(400, 'bad_codes');
      const label = typeof b.label === 'string' ? b.label.slice(0, 60) : null, now = new Date().toISOString(), exp = days > 0 ? new Date(Date.now() + days * 86_400_000).toISOString() : null;
      const codes = Array.from({ length: n }, newCode);
      await env.DB.batch(codes.map((c) => env.DB.prepare('insert into beta_codes (code, label, uses_max, created_at, expires_at) values (?, ?, ?, ?, ?)').bind(c, label, uses, now, exp)));
      return { ok: true, codes };
    } else if (b.action === 'admit') {
      const c = await betaCfg(env), have = await count(env, 'select count(*) as n from beta_access');
      const n = Math.max(0, Math.min(Math.floor(+(b.n as number) || 0), 1000, c.mode === 'closed' ? c.cap - have : 1000));
      const { results } = await env.DB.prepare('select player_id from beta_waitlist order by at limit ?').bind(n).all<{ player_id: string }>();
      for (const r of results) await grant(env, r.player_id, 'waitlist');
      return { ok: true, admitted: results.length };
    } else throw new HttpError(400, 'bad_action');
  }
  const c = await betaCfg(env);
  const via = await env.DB.prepare('select via, count(*) as n from beta_access group by via').all<{ via: string; n: number }>();
  const codes = await env.DB.prepare('select code, label, uses_max, uses, created_at, expires_at from beta_codes order by created_at desc limit 100').all();
  return { ...c, access: Object.fromEntries(via.results.map((r) => [r.via, r.n])), testers: via.results.reduce((a, r) => a + r.n, 0),
    waitlist: await count(env, 'select count(*) as n from beta_waitlist'), codes: codes.results };
}

/** rows to delete with "ลบข้อมูลเกม" (DT-44) */
export const betaWipe = (env: Env, id: string) => [
  env.DB.prepare('delete from beta_access where player_id = ?').bind(id),
  env.DB.prepare('update beta_access set inviter = null where inviter = ?').bind(id),
  env.DB.prepare('delete from beta_waitlist where player_id = ?').bind(id),
];
