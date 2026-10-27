// P13 Arena — the HTTP side (DT-160…165): who may fight whom, building the teams, tickets for the WebSocket.
// Friends anywhere · strangers only at the same team center (both within RAID_RANGE_M of it, fresh position) · under-10s
// friends only · OFF unless config arena_mode allows this tracker (off | testers | on).
import { ARENA, type Fighter, statsOf } from './arena';
import type { Env } from './env';
import { HttpError } from './env';
import { medalsOf } from './medals';
import { RAID_RANGE_M } from './raid';
import { speciesAll } from './rifts';
import { profile, stationById } from './social';
import { isAdmin } from './stats';

async function cfg(env: Env) {
  const rows = (await env.DB.prepare("select key, value from config where key in ('arena_mode', 'arena_testers')").all<{ key: string; value: string }>()).results;
  const m = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return { mode: (m.arena_mode as 'off' | 'testers' | 'on') ?? 'off', testers: (m.arena_testers ?? '').split(',').map((s) => s.trim()).filter(Boolean) };
}
export async function arenaAllowed(env: Env, me: string) {
  const c = await cfg(env);
  return c.mode === 'on' || (c.mode === 'testers' && (isAdmin(env, me) || c.testers.includes(me)));
}
async function gate(env: Env, me: string) { if (!(await arenaAllowed(env, me))) throw new HttpError(403, 'arena_closed'); }
const obj = (env: Env, id: string) => env.ARENA.get(env.ARENA.idFromName(id));
const pobj = (env: Env, id: string) => env.PLAYER.get(env.PLAYER.idFromName(id));
const areFriends = async (env: Env, a: string, b: string) => !!(await env.DB.prepare("select 1 from friends where a = ? and b = ? and status = 'accepted'").bind(a, b).first());
async function active(env: Env, me: string) {
  return env.DB.prepare("select * from arena_matches where (a = ? or b = ?) and status in ('pick', 'fight') order by created_at desc limit 1").bind(me, me).first<Record<string, string>>();
}
async function start(env: Env, id: string, kind: 'friend' | 'station', a: string, b: string) {
  const [pa, pb] = await Promise.all([profile(env, a), profile(env, b)]);
  await env.DB.prepare("update arena_matches set status = 'pick' where id = ?").bind(id).run();
  await obj(env, id).fetch('https://arena/init', { method: 'POST', body: JSON.stringify({ id, kind, players: [a, b], names: [pa.name, pb.name], kids: [pa.age_band === 'u10', pb.age_band === 'u10'] }) });
}

// GET /v1/arena — open? · invites to me · my fight now · coins and rewarded fights left today
export async function arenaHome(env: Env, me: string) {
  const open = await arenaAllowed(env, me);
  if (!open) return { open: false };
  const inv = (await env.DB.prepare("select m.id, p.name as from_name, m.created_at from arena_matches m join players p on p.id = m.a where m.b = ? and m.status = 'invited' and m.created_at > ? order by m.created_at desc limit 10")
    .bind(me, new Date(Date.now() - 10 * 60_000).toISOString()).all()).results;
  const act = await active(env, me), w = await (await pobj(env, me).fetch('https://player/arena/wallet', { headers: { 'x-player': me } })).json<Record<string, number>>();
  return { open: true, invites: inv, active: act ? { id: act.id, kind: act.kind } : null, coins: w.coins ?? 0, rewards_left: w.left ?? ARENA.rewardsPerDay, team_size: ARENA.team, turn_ms: ARENA.turnMs };
}
// POST /v1/arena/challenge {code} — a friend by their friend code (anywhere)
export async function arenaChallenge(env: Env, req: Request, me: string) {
  await gate(env, me);
  const b = await req.json<{ code?: string }>().catch(() => ({} as { code?: string })), code = String(b.code ?? '').toUpperCase();
  const them = await env.DB.prepare('select id from players where friend_code = ?').bind(code).first<{ id: string }>();
  if (!them || them.id === me) throw new HttpError(404, 'no_such_code');
  if (!(await areFriends(env, me, them.id))) throw new HttpError(403, 'not_friends');
  if (!(await arenaAllowed(env, them.id))) throw new HttpError(403, 'arena_closed_for_them');
  if (await active(env, me)) throw new HttpError(409, 'already_fighting');
  const id = 'f' + crypto.randomUUID().slice(0, 12);
  await env.DB.prepare("insert into arena_matches (id, a, b, kind, status, created_at) values (?, ?, ?, 'friend', 'invited', ?)").bind(id, me, them.id, new Date().toISOString()).run();
  return { ok: true, id };
}
// POST /v1/arena/accept {id} · /decline {id}
export async function arenaAnswer(env: Env, req: Request, me: string, yes: boolean) {
  await gate(env, me);
  const b = await req.json<{ id?: string }>().catch(() => ({} as { id?: string }));
  const m = await env.DB.prepare("select * from arena_matches where id = ? and b = ? and status = 'invited'").bind(String(b.id ?? ''), me).first<Record<string, string>>();
  if (!m) throw new HttpError(404, 'no_invite');
  if (!yes) { await env.DB.prepare("update arena_matches set status = 'declined' where id = ?").bind(m.id).run(); return { ok: true }; }
  if (await active(env, me)) throw new HttpError(409, 'already_fighting');
  await start(env, m.id, 'friend', m.a, m.b);
  return { ok: true, id: m.id };
}
// POST /v1/arena/queue {station} — a stranger at the same team center (not for under-10s)
export async function arenaQueue(env: Env, req: Request, me: string) {
  await gate(env, me);
  const p = await profile(env, me); if (p.age_band === 'u10') throw new HttpError(403, 'friends_only');
  const b = await req.json<{ station?: string }>().catch(() => ({} as { station?: string })), st = await stationById(env, b.station);
  const near = await pobj(env, me).fetch('https://player/arena/near', { method: 'POST', body: JSON.stringify({ lat: st.lat, lng: st.lng, range: RAID_RANGE_M }), headers: { 'x-player': me } });
  if (!near.ok) { const j = await near.json<{ error?: string }>(); throw new HttpError(near.status, j.error ?? 'too_far'); }
  if (await active(env, me)) throw new HttpError(409, 'already_fighting');
  const now = Date.now();
  const other = await env.DB.prepare('select player from arena_queue where station = ? and player != ? and at > ? order by at limit 1').bind(st.id, me, now - ARENA.queueMs).first<{ player: string }>();
  if (other) {
    const id = 's' + crypto.randomUUID().slice(0, 12);
    await env.DB.batch([env.DB.prepare('delete from arena_queue where station = ? and player in (?, ?)').bind(st.id, me, other.player),
      env.DB.prepare("insert into arena_matches (id, a, b, kind, station, status, created_at) values (?, ?, ?, 'station', ?, 'invited', ?)").bind(id, other.player, me, st.id, new Date(now).toISOString())]);
    await start(env, id, 'station', other.player, me);
    return { ok: true, id };
  }
  await env.DB.prepare('insert or replace into arena_queue (station, player, at) values (?, ?, ?)').bind(st.id, me, now).run();
  return { ok: true, waiting: true, wait_ms: ARENA.queueMs };
}
// POST /v1/arena/team {id, species: [3]} — from the tracker's own log; numbers worked out here (medals = a little more)
export async function arenaTeam(env: Env, req: Request, me: string) {
  await gate(env, me);
  const b = await req.json<{ id?: string; species?: unknown }>().catch(() => ({} as { id?: string; species?: unknown }));
  const list = Array.isArray(b.species) ? b.species.map(String) : [];
  if (list.length !== ARENA.team || new Set(list).size !== ARENA.team) throw new HttpError(400, 'pick_three');
  const have = (await env.DB.prepare(`select distinct species_id from captures where player_id = ? and species_id in (${list.map(() => '?').join(',')})`).bind(me, ...list).all<{ species_id: string }>()).results.map((r) => r.species_id);
  if (have.length !== ARENA.team) throw new HttpError(403, 'not_in_log');
  const all = await speciesAll(env), medals = await medalsOf(env, me);
  const team: Fighter[] = list.map((id) => statsOf(all.find((s) => s.id === id)!, medals[id] ?? 0));
  const r = await obj(env, String(b.id ?? '')).fetch('https://arena/team', { method: 'POST', body: JSON.stringify({ player: me, team }) });
  const j = await r.json<Record<string, unknown>>(); if (!r.ok) throw new HttpError(r.status, String(j.error ?? 'arena'));
  return j;
}
// POST /v1/arena/ticket {id} → a one-time ticket for GET /v1/arena/ws?id&ticket · POST /v1/arena/leave {id} = give up
export async function arenaTicket(env: Env, req: Request, me: string, leave = false) {
  await gate(env, me);
  const b = await req.json<{ id?: string }>().catch(() => ({} as { id?: string }));
  const r = await obj(env, String(b.id ?? '')).fetch(leave ? 'https://arena/leave' : 'https://arena/ticket', { method: 'POST', body: JSON.stringify({ player: me }) });
  const j = await r.json<Record<string, unknown>>(); if (!r.ok) throw new HttpError(r.status, String(j.error ?? 'arena'));
  return j;
}
export function arenaSocket(env: Env, url: URL, req: Request) {
  const id = url.searchParams.get('id') ?? ''; if (!/^[fs][0-9a-f-]{12}$/.test(id)) throw new HttpError(400, 'bad_fight');
  return obj(env, id).fetch(`https://arena/ws?ticket=${encodeURIComponent(url.searchParams.get('ticket') ?? '')}`, { headers: req.headers });
}
// admin: GET/POST /v1/admin/arena {mode, testers: "id,id" (full ids or the first 8 characters)}
export async function arenaAdmin(env: Env, req: Request) {
  if (req.method === 'POST') {
    const b = await req.json<{ mode?: string; testers?: string }>();
    if (b.mode && !['off', 'testers', 'on'].includes(b.mode)) throw new HttpError(400, 'bad_mode');
    if (b.mode) await env.DB.prepare("insert or replace into config (key, value) values ('arena_mode', ?)").bind(b.mode).run();
    if (typeof b.testers === 'string') {
      const ids: string[] = [];
      for (const t of b.testers.split(/[\s,]+/).filter(Boolean)) {
        const exact = await env.DB.prepare('select id from players where id = ?').bind(t).first<{ id: string }>();
        const rows = exact ? [exact] : (await env.DB.prepare('select id from players where substr(id, 1, 8) = ? limit 2').bind(t.slice(0, 8)).all<{ id: string }>()).results;
        if (rows.length !== 1) throw new HttpError(400, 'unknown_tester'); ids.push(rows[0].id); // the first 8 characters must name one tracker
      }
      await env.DB.prepare("insert or replace into config (key, value) values ('arena_testers', ?)").bind(ids.join(',')).run();
    }
  }
  const c = await cfg(env);
  const n = await env.DB.prepare("select count(*) as n, sum(status = 'done' and winner is not null) as done from arena_matches").first<{ n: number; done: number }>();
  return { mode: c.mode, testers: c.testers.map((t) => t.slice(0, 8)), matches: n?.n ?? 0, finished: n?.done ?? 0 };
}
