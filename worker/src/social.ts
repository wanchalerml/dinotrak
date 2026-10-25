// P6 (DT-60…66): playing together. Spec: docs/SPEC.md
// · names come from fixed word lists (no free text — a family game, 10+) and are shown only to friends and raid partners
// · friends by friend code (8 letters) · one gift a day to each friend (fixed contents) · egg trades when standing together
// · three research teams; research stations = some ancient traces; check-ins hold a station for the team (24 h)
// · giant rifts at stations (raid.ts) · an era event each month (rifts.ts eraAt)
// Under 10 (age band u10): no friends, gifts or trades. Account ids never reach another tracker's page — friend codes do.
import type { Env } from './env';
import { HttpError } from './env';
import { parseRaidId, RAID_RANGE_M, raidAt, type RaidInfo } from './raid';
import { eraAt, rolls, seedKey, speciesAll } from './rifts';
import { asSite, partnersAll } from './partners';
import { traceById, type Trace } from './traces';
import { tradeView, TRADE_TTL_MS } from './trade';

export const TEAMS = { field: 'ภาคสนาม', lab: 'ห้องแล็บ', museum: 'พิพิธภัณฑ์' } as const;
export type Team = keyof typeof TEAMS;
const FRIENDS_MAX = 200, PENDING_MAX = 20, GIFT_KEEP_DAYS = 7;
const A = ['นักสำรวจ', 'ผู้ตามรอย', 'นักขุด', 'ผู้เฝ้ารอยแยก', 'นักวาดแผนที่', 'ผู้พิทักษ์', 'นักสะสมฟอสซิล', 'ผู้ฟังหัวใจ'];
const B = ['ภูเวียง', 'เสาขัว', 'โคกกรวด', 'ใบเฟิร์น', 'อำพัน', 'หินทราย', 'น้ำพอง', 'ภูน้อย', 'ภูกระดึง', 'ลำปาว'];
const CODE = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const bkkDay = (t: number) => new Date(t + 7 * 3600_000).toISOString().slice(0, 10);

/** a research station: every fossil site + one ancient trace in STATION_EVERY (fixed by its id) */
export function isStation(env: Env, t: Trace): boolean {
  if (t.partner) return t.partner.tier === 'center';
  if (t.special) return true;
  let h = 0x811c9dc5;
  for (let i = 0; i < t.id.length; i++) { h ^= t.id.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h % Math.max(1, +(env.STATION_EVERY ?? 6)) === 0;
}

async function nameFor(env: Env, id: string, n: number): Promise<string> {
  const u = await rolls(await seedKey(env), `name:${id}:${n}`);
  return `${A[Math.floor(u[0] * A.length)]}${B[Math.floor(u[1] * B.length)]} ${String(Math.floor(u[2] * 100)).padStart(2, '0')}`;
}

interface Profile { id: string; name: string; friend_code: string; team: Team | null; age_band: string | null }
/** the tracker's name and friend code, made on first need (a code clash = try the next one) */
export async function profile(env: Env, id: string): Promise<Profile> {
  let p = await env.DB.prepare('select id, name, friend_code, team, age_band from players where id = ?').bind(id).first<Profile>();
  if (!p) throw new HttpError(403, 'consent_required');
  if (!p.name) { p.name = await nameFor(env, id, 0); await env.DB.prepare('update players set name = ? where id = ?').bind(p.name, id).run(); }
  for (let n = 0; !p.friend_code && n < 8; n++) {
    const u = await rolls(await seedKey(env), `fc:${id}:${n}`), code = u.map((x) => CODE[Math.floor(x * CODE.length)]).join('');
    const r = await env.DB.prepare('update players set friend_code = ? where id = ? and friend_code is null and not exists (select 1 from players where friend_code = ?)').bind(code, id, code).run();
    if (r.meta.changes) p.friend_code = code;
  }
  return p;
}
export const noKids = (p: Profile) => { if (p.age_band === 'u10') throw new HttpError(403, 'age_not_allowed'); };
const playerObj = (env: Env, id: string) => env.PLAYER.get(env.PLAYER.idFromName(id));
async function body<T = Record<string, unknown>>(req: Request): Promise<T> { try { return await req.json<T>(); } catch { throw new HttpError(400, 'bad_json'); } }
export async function byCode(env: Env, code: unknown): Promise<Profile> {
  const c = typeof code === 'string' ? code.trim().toUpperCase() : '';
  if (!/^[A-Z2-9]{8}$/.test(c)) throw new HttpError(400, 'bad_code');
  const p = await env.DB.prepare('select id, name, friend_code, team, age_band from players where friend_code = ?').bind(c).first<Profile>();
  if (!p || p.age_band === 'u10') throw new HttpError(404, 'no_such_code');
  return p;
}
const areFriends = async (env: Env, a: string, b: string) =>
  !!(await env.DB.prepare("select 1 from friends where a = ? and b = ? and status = 'accepted'").bind(a, b).first());

// GET /v1/social — me (name, code, team), friends (by code), requests both ways, gifts waiting
export async function social(env: Env, me: string) {
  const p = await profile(env, me), day = bkkDay(Date.now());
  const rows = (sql: string, ...v: unknown[]) => env.DB.prepare(sql).bind(...v).all<Record<string, any>>().then((r) => r.results);
  const [friends, incoming, outgoing, giftsIn] = await Promise.all([
    rows("select p.friend_code as code, p.name, p.team, f.at, (select 1 from gifts g where g.from_id = ? and g.to_id = p.id and g.day = ?) as sent from friends f join players p on p.id = f.b where f.a = ? and f.status = 'accepted' order by f.at", me, day, me),
    rows("select p.friend_code as code, p.name, f.at from friends f join players p on p.id = f.a where f.b = ? and f.status = 'pending'", me),
    rows("select p.friend_code as code, p.name, f.at from friends f join players p on p.id = f.b where f.a = ? and f.status = 'pending'", me),
    rows("select p.friend_code as code, g.day from gifts g join players p on p.id = g.from_id where g.to_id = ? and g.opened_at is null and g.day >= ?", me, bkkDay(Date.now() - GIFT_KEEP_DAYS * 86_400_000)),
  ]);
  const waiting = new Set(giftsIn.map((g) => g.code));
  return { me: { name: p.name, code: p.friend_code, team: p.team, team_th: p.team ? TEAMS[p.team] : null, kids: p.age_band === 'u10' }, teams: TEAMS,
    friends: friends.map((f) => ({ code: f.code, name: f.name, team: f.team, since: f.at, gift_sent: !!f.sent, gift_waiting: waiting.has(f.code) })),
    incoming: incoming.map(({ code, name, at }) => ({ code, name, at })), outgoing: outgoing.map(({ code, name, at }) => ({ code, name, at })),
    limits: { friends: FRIENDS_MAX, pending: PENDING_MAX } };
}

// POST /v1/friends/add {code} — a request; if they already asked me, we are friends at once
export async function addFriend(env: Env, req: Request, me: string) {
  const b = await body(req), mine = await profile(env, me); noKids(mine);
  const them = await byCode(env, b.code);
  if (them.id === me) throw new HttpError(400, 'own_code');
  if (await areFriends(env, me, them.id)) throw new HttpError(409, 'already_friends');
  const n = await env.DB.prepare("select (select count(*) from friends where a = ? and status = 'accepted') as f, (select count(*) from friends where a = ? and status = 'pending') as p").bind(me, me).first<{ f: number; p: number }>();
  if ((n?.f ?? 0) >= FRIENDS_MAX) throw new HttpError(409, 'too_many_friends');
  const now = new Date().toISOString();
  const back = await env.DB.prepare("select 1 from friends where a = ? and b = ? and status = 'pending'").bind(them.id, me).first();
  if (back) {
    await env.DB.batch([
      env.DB.prepare("insert or replace into friends (a, b, status, at) values (?, ?, 'accepted', ?)").bind(me, them.id, now),
      env.DB.prepare("insert or replace into friends (a, b, status, at) values (?, ?, 'accepted', ?)").bind(them.id, me, now),
    ]);
    return { ok: true, status: 'friends', name: them.name };
  }
  if ((n?.p ?? 0) >= PENDING_MAX) throw new HttpError(409, 'too_many_requests');
  await env.DB.prepare("insert or ignore into friends (a, b, status, at) values (?, ?, 'pending', ?)").bind(me, them.id, now).run();
  return { ok: true, status: 'requested', name: them.name };
}
export async function acceptFriend(env: Env, req: Request, me: string) {
  const b = await body(req); noKids(await profile(env, me));
  const them = await byCode(env, b.code);
  if (!(await env.DB.prepare("select 1 from friends where a = ? and b = ? and status = 'pending'").bind(them.id, me).first())) throw new HttpError(404, 'no_request');
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare("insert or replace into friends (a, b, status, at) values (?, ?, 'accepted', ?)").bind(me, them.id, now),
    env.DB.prepare("insert or replace into friends (a, b, status, at) values (?, ?, 'accepted', ?)").bind(them.id, me, now),
  ]);
  return { ok: true, status: 'friends', name: them.name };
}
/** remove a friend, decline a request or take mine back — both directions go */
export async function removeFriend(env: Env, req: Request, me: string) {
  const them = await byCode(env, (await body(req)).code);
  await env.DB.batch([env.DB.prepare('delete from friends where a = ? and b = ?').bind(me, them.id), env.DB.prepare('delete from friends where a = ? and b = ?').bind(them.id, me)]);
  return { ok: true };
}

// DT-61: gifts — one a day to each friend; the friend opens it (plant food 1 + meat food 1, at most 20 opened a day)
export async function sendGift(env: Env, req: Request, me: string) {
  noKids(await profile(env, me));
  const them = await byCode(env, (await body(req)).code);
  if (!(await areFriends(env, me, them.id))) throw new HttpError(403, 'not_friends');
  const r = await env.DB.prepare('insert or ignore into gifts (from_id, to_id, day, sent_at) values (?, ?, ?, ?)').bind(me, them.id, bkkDay(Date.now()), new Date().toISOString()).run();
  if (!r.meta.changes) throw new HttpError(409, 'gift_sent');
  return { ok: true, to: them.name };
}
export async function openGift(env: Env, req: Request, me: string) {
  const them = await byCode(env, (await body(req)).code), since = bkkDay(Date.now() - GIFT_KEEP_DAYS * 86_400_000);
  const g = await env.DB.prepare('select day from gifts where from_id = ? and to_id = ? and opened_at is null and day >= ? order by day limit 1').bind(them.id, me, since).first<{ day: string }>();
  if (!g) throw new HttpError(404, 'no_gift');
  const r = await playerObj(env, me).fetch('https://player/gift/open', { method: 'POST', body: JSON.stringify({ from: them.friend_code, day: g.day }) });
  const j = await r.json<Record<string, unknown>>();
  if (!r.ok) return { status: r.status, j };
  await env.DB.prepare('update gifts set opened_at = ? where from_id = ? and to_id = ? and day = ?').bind(new Date().toISOString(), them.id, me, g.day).run();
  return { status: 200, j: { ...j, from: them.name } };
}

// POST /v1/me/name {} — another name from the lists, once a day
export async function rename(env: Env, me: string) {
  await profile(env, me);
  const r = await playerObj(env, me).fetch('https://player/name/next', { method: 'POST', body: '{}' });
  const j = await r.json<{ n?: number; error?: string }>();
  if (!r.ok) throw new HttpError(r.status, j.error ?? 'server_error');
  const name = await nameFor(env, me, j.n ?? 1);
  await env.DB.prepare('update players set name = ? where id = ?').bind(name, me).run();
  return { ok: true, name };
}

// DT-63: choose a research team, once
export async function chooseTeam(env: Env, req: Request, me: string) {
  const t = (await body(req)).team as string;
  if (!(t in TEAMS)) throw new HttpError(400, 'bad_team');
  const p = await profile(env, me);
  if (p.team) throw new HttpError(409, 'team_set');
  await env.DB.prepare('update players set team = ?, team_at = ? where id = ? and team is null').bind(t, new Date().toISOString(), me).run();
  await playerObj(env, me).fetch('https://player/team', { method: 'POST', body: JSON.stringify({ team: t }) });
  return { ok: true, team: t, team_th: TEAMS[t as Team] };
}

/** a station by its trace id (404 when it is not one) */
export async function stationById(env: Env, id: unknown): Promise<Trace> {
  if (typeof id === 'string' && id.startsWith('shop:')) { // P14: a partner shop's center (tier center, running today)
    const p = (await partnersAll(env)).find((x) => 'shop:' + x.id === id && x.tier === 'center');
    if (!p) throw new HttpError(404, 'no_station');
    return asSite(p);
  }
  const t = typeof id === 'string' ? await traceById(env, id) : null;
  if (!t || !isStation(env, t)) throw new HttpError(404, 'no_station');
  return t;
}

// DT-64: join a giant rift — the Player object checks place + pass, the Raid object keeps the party and gives a ticket
export async function joinRaid(env: Env, req: Request, me: string) {
  const id = (await body(req)).raid, k = parseRaidId(id);
  if (!k) throw new HttpError(400, 'bad_raid');
  const st = await stationById(env, k.station), info = await raidAt(env, st, k.slot), now = Date.now();
  if (!info || info.id !== id || info.opens_at > now) throw new HttpError(404, 'no_raid');
  if (now >= info.closes_at) throw new HttpError(410, 'raid_closed');
  const p = await profile(env, me);
  const e = await playerObj(env, me).fetch('https://player/raid/enter', { method: 'POST', body: JSON.stringify({ raid: info, range: RAID_RANGE_M }) });
  const ej = await e.json<Record<string, unknown>>();
  if (!e.ok) return { status: e.status, j: ej };
  const r = await env.RAID.get(env.RAID.idFromName(info.id)).fetch('https://raid/join', { method: 'POST', body: JSON.stringify({ info, player: me, name: p.name, team: p.team }) });
  return { status: r.status, j: { ...(await r.json<Record<string, unknown>>()), entry: ej.entry, raid_pass: ej.raid_pass } };
}
export async function raidSocket(env: Env, url: URL, req: Request): Promise<Response> {
  const id = url.searchParams.get('raid') ?? '';
  if (!parseRaidId(id)) throw new HttpError(400, 'bad_raid');
  return env.RAID.get(env.RAID.idFromName(id)).fetch(`https://raid/ws?ticket=${encodeURIComponent(url.searchParams.get('ticket') ?? '')}`, { headers: req.headers });
}

// DT-62: egg trades (trade.ts) — between friends, one open trade per tracker at a time
async function names(env: Env, ids: string[]) {
  const rows = (await env.DB.prepare(`select id, name from players where id in (${ids.map(() => '?').join(',')})`).bind(...ids).all<{ id: string; name: string }>()).results;
  return Object.fromEntries(rows.map((r) => [r.id, r.name]));
}
const tradeObj = (env: Env, id: string) => env.TRADE.get(env.TRADE.idFromName(id));
export async function startTrade(env: Env, req: Request, me: string) {
  noKids(await profile(env, me));
  const them = await byCode(env, (await body(req)).code);
  if (!(await areFriends(env, me, them.id))) throw new HttpError(403, 'not_friends');
  const since = new Date(Date.now() - TRADE_TTL_MS).toISOString();
  const busy = await env.DB.prepare("select count(*) as n from trades where status = 'open' and created_at > ? and (a in (?, ?) or b in (?, ?))").bind(since, me, them.id, me, them.id).first<{ n: number }>();
  if (busy?.n) throw new HttpError(409, 'trade_open');
  const id = crypto.randomUUID();
  await env.DB.prepare("insert into trades (id, a, b, status, created_at) values (?, ?, ?, 'open', ?)").bind(id, me, them.id, new Date().toISOString()).run();
  const v = await (await tradeObj(env, id).fetch('https://trade/create', { method: 'POST', body: JSON.stringify({ id, a: me, b: them.id }) })).json<Record<string, any>>();
  return tradeView(v, me, await names(env, [me, them.id]));
}
export async function myTrades(env: Env, me: string) {
  const since = new Date(Date.now() - TRADE_TTL_MS).toISOString();
  const rows = (await env.DB.prepare("select id, a, b from trades where (a = ? or b = ?) and status = 'open' and created_at > ?").bind(me, me, since).all<{ id: string; a: string; b: string }>()).results;
  const out = [];
  for (const r of rows) {
    const v = await (await tradeObj(env, r.id).fetch('https://trade/state')).json<Record<string, any>>();
    out.push(tradeView(v, me, await names(env, [r.a, r.b])));
  }
  return { trades: out };
}
export async function tradeAction(env: Env, req: Request, me: string, action: 'offer' | 'confirm' | 'cancel') {
  const b = await body(req), id = typeof b.trade === 'string' ? b.trade : '';
  const row = id ? await env.DB.prepare('select a, b from trades where id = ?').bind(id).first<{ a: string; b: string }>() : null;
  if (!row || (row.a !== me && row.b !== me)) throw new HttpError(404, 'no_trade');
  const r = await tradeObj(env, id).fetch('https://trade/' + action, { method: 'POST', body: JSON.stringify({ player: me, egg: b.egg }) });
  const v = await r.json<Record<string, any>>();
  return { status: r.status, j: v.a ? { ...tradeView(v, me, await names(env, [row.a, row.b])), ...(v.error ? { error: v.error } : {}) } : v };
}

// DT-65: this month's era event (public)
export async function event(env: Env) {
  const e = eraAt(Date.now()), list = await speciesAll(env);
  return { era: e.id, era_th: e.th, chapter: e.chapter, title: e.title, story: e.story, ends_at: e.ends_at, boost: +(env.EVENT_BOOST ?? 0.35),
    species: list.filter((s) => s.period.includes(e.match)).map((s) => s.id) };
}

export type { RaidInfo };
