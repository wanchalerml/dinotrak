// P10 (DT-105/106): explorer clubs + a weekly league — from AaiixZ (proposal dino-31, Kelvin "ทำต่อเลย" 24 ต.ค. 2569).
// A family game: club names come from word lists (no free text), there is no chat, members see only in-game names and
// this week's numbers (never a position) · under 10: no clubs and not in the league.
// · club: up to 20 trackers, joined with a 6-letter code · a weekly walk goal for the whole club (5 km a member, at least
//   10 km) → each member takes the reward once that week
// · league: trackers ranked by this week's XP within their level band (🥚 1–5 · 🦴 6–10 · 🪨 11–20 · 🔶 21–40 · 🌋 41+);
//   last week's place is rewarded on the first visit of the next week (no scheduled job needed)
// Weeks are Bangkok weeks starting Monday. Numbers come from D1 `weekly`, written by the Player object (player.ts week()).
// Rewards are a proposal (QUESTIONS Q26).
import { type Env, HttpError } from './env';
import { rolls, seedKey } from './rifts';
import { profile } from './social';

const WEEK_MS = 7 * 86_400_000;
/** Bangkok week number (weeks start Monday 00:00 in Bangkok) */
export const weekOf = (t: number) => Math.floor((t + 7 * 3_600_000 + 3 * 86_400_000) / WEEK_MS);
export const weekStart = (w: number) => w * WEEK_MS - 7 * 3_600_000 - 3 * 86_400_000;
export const bandOf = (level: number) => (level <= 5 ? 1 : level <= 10 ? 2 : level <= 20 ? 3 : level <= 40 ? 4 : 5);
export const BANDS: Record<number, { icon: string; th: string }> = {
  1: { icon: '🥚', th: 'ลีกไข่' }, 2: { icon: '🦴', th: 'ลีกกระดูก' }, 3: { icon: '🪨', th: 'ลีกหินทราย' }, 4: { icon: '🔶', th: 'ลีกอำพัน' }, 5: { icon: '🌋', th: 'ลีกภูเขาไฟ' },
};
export const CLUB_MAX = 20;
const GOAL_PER_MEMBER_M = 5000, GOAL_MIN_M = 10_000;
const CLUB_WORDS = ['นักสำรวจ', 'ตามรอย', 'ขุดฟอสซิล', 'ไข่อำพัน', 'รอยแยก', 'ไดโนน้อย'];
const PLACES = ['ภูเวียง', 'เสาขัว', 'โคกกรวด', 'ใบเฟิร์น', 'หินทราย', 'น้ำพอง', 'ภูน้อย', 'ภูกระดึง', 'ลำปาว'];
const CODE = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
// rewards (proposal Q26)
const CLUB_REWARD = { egg: true, items: { food_plant: 1, food_meat: 1 }, xp: 30 };
function leagueReward(rank: number, xp: number) {
  if (rank === 1) return { egg: true, gems: 30, xp: 50 };
  if (rank <= 3) return { egg: true, gems: 15, xp: 40 };
  if (rank <= 10) return { egg: true, xp: 30 };
  if (xp >= 100) return { items: { brush: 1, food_plant: 1 }, xp: 10 };
  return null;
}

const grant = (env: Env, id: string, g: object) =>
  env.PLAYER.get(env.PLAYER.idFromName(id)).fetch('https://player/grant', { method: 'POST', body: JSON.stringify(g) }).then((r) => r.json<Record<string, unknown>>());
async function body<T>(req: Request): Promise<T> { try { return await req.json<T>(); } catch { throw new HttpError(400, 'bad_json'); } }
async function noKids(env: Env, id: string) { const p = await profile(env, id); if (p.age_band === 'u10') throw new HttpError(403, 'age_not_allowed'); return p; }
async function myClub(env: Env, id: string) {
  return env.DB.prepare('select c.id, c.code, c.name, c.created_by from club_members m join clubs c on c.id = m.club_id where m.player_id = ?').bind(id).first<{ id: string; code: string; name: string; created_by: string }>();
}

// GET /v1/club — my club, its members (in-game names + this week's walk/XP) and the weekly walk goal
export async function club(env: Env, id: string) {
  const p = await profile(env, id);
  if (p.age_band === 'u10') return { kids: true, club: null };
  const c = await myClub(env, id);
  if (!c) return { club: null, max: CLUB_MAX };
  const wk = weekOf(Date.now());
  const { results } = await env.DB.prepare(
    `select m.player_id as pid, p.name, coalesce(w.walk_m, 0) as walk_m, coalesce(w.xp, 0) as xp from club_members m join players p on p.id = m.player_id
     left join weekly w on w.player_id = m.player_id and w.week = ? where m.club_id = ? order by walk_m desc`).bind(wk, c.id).all<{ pid: string; name: string; walk_m: number; xp: number }>();
  const total = results.reduce((a, r) => a + r.walk_m, 0), goal = Math.max(GOAL_MIN_M, GOAL_PER_MEMBER_M * results.length);
  const claimed = !!(await env.DB.prepare("select 1 from week_claims where week = ? and player_id = ? and kind = 'club'").bind(wk, id).first());
  return {
    club: { name: c.name, code: c.code, mine: c.created_by === id, members: results.map((r) => ({ name: r.name, walk_m: r.walk_m, xp: r.xp, me: r.pid === id })) },
    max: CLUB_MAX, week_ends_at: weekStart(wk + 1), goal: { walk_m: goal, done_m: total, reached: total >= goal, claimed },
  };
}

// POST /v1/clubs/create — a new club with a name from the word lists; the creator is its first member
export async function createClub(env: Env, id: string) {
  await noKids(env, id);
  if (await myClub(env, id)) throw new HttpError(409, 'in_a_club');
  const k = await seedKey(env), now = new Date().toISOString();
  for (let n = 0; n < 8; n++) {
    const u = await rolls(k, `club:${id}:${Date.now()}:${n}`);
    const code = u.slice(0, 6).map((x) => CODE[Math.floor(x * CODE.length)]).join('');
    const name = `ชมรม${CLUB_WORDS[Math.floor(u[6] * CLUB_WORDS.length)]}${PLACES[Math.floor(u[7] * PLACES.length)]}`;
    const cid = crypto.randomUUID();
    const r = await env.DB.prepare('insert or ignore into clubs (id, code, name, created_by, created_at) values (?, ?, ?, ?, ?)').bind(cid, code, name, id, now).run();
    if (!r.meta.changes) continue;
    await env.DB.prepare('insert into club_members (player_id, club_id, joined_at) values (?, ?, ?)').bind(id, cid, now).run();
    return club(env, id);
  }
  throw new HttpError(503, 'try_again');
}

// POST /v1/clubs/join {code}
export async function joinClub(env: Env, req: Request, id: string) {
  await noKids(env, id);
  const b = await body<{ code?: unknown }>(req), code = typeof b.code === 'string' ? b.code.trim().toUpperCase() : '';
  if (!/^[A-Z2-9]{6}$/.test(code)) throw new HttpError(400, 'bad_code');
  if (await myClub(env, id)) throw new HttpError(409, 'in_a_club');
  const c = await env.DB.prepare('select id from clubs where code = ?').bind(code).first<{ id: string }>();
  if (!c) throw new HttpError(404, 'no_such_club');
  const n = await env.DB.prepare('select count(*) as n from club_members where club_id = ?').bind(c.id).first<{ n: number }>();
  if ((n?.n ?? 0) >= CLUB_MAX) throw new HttpError(409, 'club_full');
  await env.DB.prepare('insert or ignore into club_members (player_id, club_id, joined_at) values (?, ?, ?)').bind(id, c.id, new Date().toISOString()).run();
  return club(env, id);
}

// POST /v1/clubs/leave — the last one out closes the club
export async function leaveClub(env: Env, id: string) {
  const c = await myClub(env, id);
  if (!c) throw new HttpError(404, 'no_club');
  await env.DB.prepare('delete from club_members where player_id = ?').bind(id).run();
  const left = await env.DB.prepare('select count(*) as n from club_members where club_id = ?').bind(c.id).first<{ n: number }>();
  if (!left?.n) await env.DB.prepare('delete from clubs where id = ?').bind(c.id).run();
  return { ok: true };
}

// POST /v1/club/claim — the club reached this week's walk goal → this member's reward, once a week
export async function claimClub(env: Env, id: string) {
  const v = await club(env, id);
  if (!v.club || !v.goal) throw new HttpError(404, 'no_club');
  if (!v.goal.reached) throw new HttpError(409, 'goal_not_reached');
  const r = await env.DB.prepare("insert or ignore into week_claims (week, player_id, kind) values (?, ?, 'club')").bind(weekOf(Date.now()), id).run();
  if (!r.meta.changes) throw new HttpError(409, 'already_claimed');
  return { ok: true, ...(await grant(env, id, CLUB_REWARD)) };
}

/** a tracker's band and place in one week's league (only trackers 10+ with XP that week) */
async function place(env: Env, wk: number, id: string) {
  const me = await env.DB.prepare('select xp, band from weekly where week = ? and player_id = ?').bind(wk, id).first<{ xp: number; band: number }>();
  if (!me || me.xp <= 0) return null;
  const above = await env.DB.prepare("select count(*) as n from weekly w join players p on p.id = w.player_id where w.week = ? and w.band = ? and w.xp > ? and coalesce(p.age_band, '') != 'u10'")
    .bind(wk, me.band, me.xp).first<{ n: number }>();
  return { xp: me.xp, band: me.band, rank: (above?.n ?? 0) + 1 };
}

// GET /v1/league — this week's table of my band (top 20 + my place) and last week's reward
export async function league(env: Env, id: string) {
  const p = await profile(env, id);
  if (p.age_band === 'u10') return { kids: true };
  const wk = weekOf(Date.now()), now = await place(env, wk, id), last = await place(env, wk - 1, id);
  const band: number = now?.band ?? (await env.DB.prepare('select level from players where id = ?').bind(id).first<{ level: number | null }>().then((r) => bandOf(r?.level ?? 1)));
  const { results } = await env.DB.prepare(
    "select w.player_id as pid, p.name, w.xp from weekly w join players p on p.id = w.player_id where w.week = ? and w.band = ? and w.xp > 0 and coalesce(p.age_band, '') != 'u10' order by w.xp desc limit 20")
    .bind(wk, band).all<{ pid: string; name: string; xp: number }>();
  const players = await env.DB.prepare("select count(*) as n from weekly w join players p on p.id = w.player_id where w.week = ? and w.band = ? and w.xp > 0 and coalesce(p.age_band, '') != 'u10'").bind(wk, band).first<{ n: number }>();
  const lastReward = last ? leagueReward(last.rank, last.xp) : null;
  const claimed = !!(await env.DB.prepare("select 1 from week_claims where week = ? and player_id = ? and kind = 'league'").bind(wk - 1, id).first());
  return {
    band, band_icon: BANDS[band].icon, band_th: BANDS[band].th, week_ends_at: weekStart(wk + 1), players: players?.n ?? 0,
    me: now ? { rank: now.rank, xp: now.xp } : null,
    top: results.map((r, i) => ({ rank: i + 1, name: r.name, xp: r.xp, me: r.pid === id })),
    last: last ? { rank: last.rank, xp: last.xp, band_th: BANDS[last.band].th, reward: lastReward, claimed } : null,
  };
}

// POST /v1/league/claim — last week's place, once
export async function claimLeague(env: Env, id: string) {
  const p = await profile(env, id);
  if (p.age_band === 'u10') throw new HttpError(403, 'age_not_allowed');
  const wk = weekOf(Date.now()) - 1, last = await place(env, wk, id), reward = last ? leagueReward(last.rank, last.xp) : null;
  if (!last || !reward) throw new HttpError(409, 'no_reward');
  const r = await env.DB.prepare("insert or ignore into week_claims (week, player_id, kind) values (?, ?, 'league')").bind(wk, id).run();
  if (!r.meta.changes) throw new HttpError(409, 'already_claimed');
  return { ok: true, rank: last.rank, ...(await grant(env, id, reward)) };
}
