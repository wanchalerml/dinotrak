// งบโฆษณา 26–28 ต.ค. 2569 (Kelvin 26 ต.ค. 00:07 · rrevx docs/handover-dino-post.md หัวข้อ 12) — DT-150…152
// แข่งชวนเพื่อน: a ranking (not a lucky draw) of friends who joined through a player's invite link inside the window
// and calmed their first dinosaur. One Google account = one player already; one phone = one friend (a random code the
// page keeps in its own storage, kept only as HMAC, no IP). Team accounts and accounts sharing a phone with the inviter
// do not count. The board is shown in the game only after an admin turns it on (Kelvin approves the rules text first).
// GET /v1/contest?dev= · GET/POST /v1/admin/contest
import type { Env } from './env';
import { HttpError } from './env';
import { isAdmin } from './stats';

export type Contest = { on: boolean; start: string; end: string; prizes: number[]; banned: string[] };
const DEF: Contest = { on: false, start: '2026-10-26T05:00:00.000Z', end: '2026-10-28T16:59:59.999Z', prizes: [500, 300, 200], banned: [] };
export async function contestConfig(env: Env): Promise<Contest> {
  const r = await env.DB.prepare("select value from config where key = 'ref_contest'").first<{ value: string }>();
  try { return { ...DEF, ...(r ? JSON.parse(r.value) : {}) }; } catch { return { ...DEF }; }
}
const team = async (env: Env) => {
  const r = await env.DB.prepare("select value from config where key = 'team_ids'").first<{ value: string }>();
  let t: string[] = []; try { t = r ? JSON.parse(r.value) : []; } catch { /* bad json = none */ }
  return [...new Set([...t, ...(env.ADMIN_IDS ?? '').split(',').map((s) => s.trim()).filter(Boolean)])];
};

let devKey: CryptoKey | null = null;
async function dmac(env: Env, dev: unknown): Promise<string | null> {
  if (typeof dev !== 'string' || !/^[a-f0-9]{32}$/.test(dev)) return null;
  if (!devKey) {
    const fresh = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
    await env.DB.prepare("insert or ignore into config (key, value) values ('dev_salt', ?)").bind(fresh).run();
    const row = await env.DB.prepare("select value from config where key = 'dev_salt'").first<{ value: string }>();
    devKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(row!.value), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  }
  const m = new Uint8Array(await crypto.subtle.sign('HMAC', devKey, new TextEncoder().encode(dev)));
  return [...m.slice(0, 12)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
/** remembered only while a contest is running (and up to a day after it ends) */
export async function noteDevice(env: Env, me: string, dev: unknown, c?: Contest) {
  c ??= await contestConfig(env);
  const now = Date.now();
  if (now < Date.parse(c.start) - 86_400_000 || now > Date.parse(c.end) + 86_400_000) return;
  const d = await dmac(env, dev); if (!d) return;
  await env.DB.prepare('insert or ignore into ref_devices (player_id, dmac, at) values (?, ?, ?)').bind(me, d, new Date(now).toISOString()).run();
}

type Inv = { inviter: string; invitee: string; at: string; created_at: string; consent: number; tut: number; band: string | null; caught: number; dev: string | null; same_as_inviter: number; dev_shared: number };
/** every invite inside the window with the reasons it does not count ([] = it counts) */
async function invites(env: Env, c: Contest): Promise<(Inv & { why: string[] })[]> {
  const rows = (await env.DB.prepare(`select r.inviter, r.invitee, r.at, i.created_at, i.consent_at is not null as consent, i.tut, i.age_band as band,
      exists (select 1 from captures k where k.player_id = r.invitee and k.caught_at <= ?2) as caught,
      (select min(d.dmac) from ref_devices d where d.player_id = r.invitee) as dev,
      exists (select 1 from ref_devices a join ref_devices b on a.dmac = b.dmac where a.player_id = r.inviter and b.player_id = r.invitee) as same_as_inviter,
      (select count(distinct r2.invitee) from referrals r2 join ref_devices d2 on d2.player_id = r2.invitee
        where r2.inviter = r.inviter and r2.invitee <> r.invitee and d2.dmac in (select dmac from ref_devices where player_id = r.invitee)) as dev_shared
    from referrals r join players i on i.id = r.invitee where r.at between ?1 and ?2 order by r.at`).bind(c.start, c.end).all<Inv>()).results;
  const t = new Set(await team(env)), ban = new Set(c.banned);
  return rows.map((x) => {
    const why: string[] = [];
    if (x.created_at < c.start) why.push('not_new');
    if (!x.consent || !x.caught) why.push('no_first_dino');
    if (t.has(x.invitee) || t.has(x.inviter)) why.push('team');
    if (ban.has(x.inviter) || ban.has(x.invitee)) why.push('banned');
    if (x.same_as_inviter) why.push('same_phone_as_inviter');
    return { ...x, why };
  });
}
/** inviter → friends that count (a phone counts once) */
async function board(env: Env, c: Contest) {
  const all = await invites(env, c), m = new Map<string, { n: number; phones: Set<string>; last: string; flagged: number }>();
  for (const x of all) {
    const o = m.get(x.inviter) ?? { n: 0, phones: new Set<string>(), last: '', flagged: 0 };
    if (x.why.length) o.flagged++;
    else if (!x.dev || !o.phones.has(x.dev)) { o.n++; if (x.dev) o.phones.add(x.dev); o.last = x.at; }
    else o.flagged++;
    m.set(x.inviter, o);
  }
  const ids = [...m.keys()];
  const names = new Map<string, { name: string; band: string | null }>();
  for (let i = 0; i < ids.length; i += 90) {
    const part = ids.slice(i, i + 90);
    const r = await env.DB.prepare(`select id, name, age_band from players where id in (${part.map(() => '?').join(',')})`).bind(...part).all<{ id: string; name: string; age_band: string | null }>();
    for (const p of r.results) names.set(p.id, { name: p.name, band: p.age_band });
  }
  const list = ids.map((id) => ({ id, name: names.get(id)?.name ?? '—', band: names.get(id)?.band ?? null, ...m.get(id)! }))
    .filter((x) => x.band !== 'u10' && x.n > 0).sort((a, b) => b.n - a.n || a.last.localeCompare(b.last));
  return { list, all };
}

let cache: { at: number; v: Awaited<ReturnType<typeof board>> } | null = null;
// GET /v1/contest?dev= — the board (top 10, in-game names only) + my count · hidden from under-10s and while off
export async function contest(env: Env, url: URL, me: string) {
  const c = await contestConfig(env);
  const p = await env.DB.prepare('select age_band from players where id = ?').bind(me).first<{ age_band: string | null }>();
  if (!p || p.age_band === 'u10') return { on: false };
  await noteDevice(env, me, url.searchParams.get('dev'), c);
  if (!c.on && !isAdmin(env, me)) return { on: false };
  if (!cache || Date.now() - cache.at > 60_000) cache = { at: Date.now(), v: await board(env, c) };
  const { list } = cache.v, i = list.findIndex((x) => x.id === me);
  return { on: c.on, start: c.start, end: c.end, prizes: c.prizes, now: new Date().toISOString(),
    top: list.slice(0, 10).map((x, k) => ({ rank: k + 1, name: x.name, n: x.n, me: x.id === me || undefined })),
    me: { n: i >= 0 ? list[i].n : 0, rank: i >= 0 ? i + 1 : null } };
}

// admin: GET /v1/admin/contest → config, top 30 with player ids, invites that do not count and why
//        POST {on} | {start, end} | {prizes} | {ban: id} | {unban: id} | {team_add: id} | {team_del: id}
export async function contestAdmin(env: Env, req: Request) {
  const c = await contestConfig(env);
  if (req.method === 'POST') {
    let b: Record<string, unknown>; try { b = await req.json(); } catch { throw new HttpError(400, 'bad_json'); }
    const id = (v: unknown) => (typeof v === 'string' && /^[\w-]{8,64}$/.test(v) ? v : null);
    if (typeof b.on === 'boolean') c.on = b.on;
    if (typeof b.start === 'string' && !Number.isNaN(Date.parse(b.start))) c.start = new Date(b.start).toISOString();
    if (typeof b.end === 'string' && !Number.isNaN(Date.parse(b.end))) c.end = new Date(b.end).toISOString();
    if (Array.isArray(b.prizes) && b.prizes.every((x) => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= 100_000)) c.prizes = (b.prizes as number[]).slice(0, 10);
    if (id(b.ban)) c.banned = [...new Set([...c.banned, id(b.ban)!])];
    if (id(b.unban)) c.banned = c.banned.filter((x) => x !== b.unban);
    if (id(b.team_add) || id(b.team_del)) {
      const r = await env.DB.prepare("select value from config where key = 'team_ids'").first<{ value: string }>();
      let t: string[] = []; try { t = r ? JSON.parse(r.value) : []; } catch { /* */ }
      t = id(b.team_add) ? [...new Set([...t, id(b.team_add)!])] : t.filter((x) => x !== b.team_del);
      await env.DB.prepare("insert or replace into config (key, value) values ('team_ids', ?)").bind(JSON.stringify(t)).run();
    }
    if (Date.parse(c.end) <= Date.parse(c.start)) throw new HttpError(400, 'bad_window');
    await env.DB.prepare("insert or replace into config (key, value) values ('ref_contest', ?)").bind(JSON.stringify(c)).run();
    cache = null;
  }
  const { list, all } = await board(env, c);
  const names = new Map(list.map((x) => [x.id, x.name]));
  const inv = await env.DB.prepare(`select id, name from players where id in (select invitee from referrals where at between ? and ?)`).bind(c.start, c.end).all<{ id: string; name: string }>();
  for (const p of inv.results) names.set(p.id, p.name);
  return { config: c, team: await team(env), invites: all.length,
    top: list.slice(0, 30).map((x, k) => ({ rank: k + 1, id: x.id, name: x.name, band: x.band, n: x.n, flagged: x.flagged })),
    flagged: all.filter((x) => x.why.length || x.dev_shared).slice(-200).reverse().map((x) => ({ at: x.at, inviter: x.inviter, inviter_name: names.get(x.inviter) ?? '—',
      invitee: x.invitee, invitee_name: names.get(x.invitee) ?? '—', why: x.dev_shared ? [...x.why, 'phone_used_by_' + (x.dev_shared + 1)] : x.why, phone: !!x.dev })) };
}
