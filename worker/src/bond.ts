// Bond (Kelvin 29 Oct 2026: pet and play with your dinosaur every day → the bond level goes up → a bigger aura, and other trackers see it too).
// Every species in a tracker's zoo has its own bond: pet once + play once per Bangkok day = at most 2 points a day, never goes down.
// The level only shows (an aura around the buddy on the map, in AR and for friends / trackers nearby) — it gives no game advantage.
import { type Env, HttpError } from './env';
import { bkkDay } from './stats';

export const BOND_AT = [0, 3, 7, 14, 24] as const; // points for level 1…5 (daily: level 2 in 2 days, level 5 in 12)
export function bondLevel(pts: number) { let l = 1; for (let i = 1; i < BOND_AT.length; i++) if (pts >= BOND_AT[i]) l = i + 1; return l; }
function view(pts: number, pet_day: string | null, play_day: string | null, today: string) {
  const level = bondLevel(pts), next = level < BOND_AT.length ? BOND_AT[level] : null;
  return { pts, level, prev: BOND_AT[level - 1], next, pet: pet_day === today, play: play_day === today };
}

/** species → bond (only species with points or an action) · today's actions are true/false for the Bangkok day now */
export async function bondsOf(env: Env, uid: string) {
  const today = bkkDay(Date.now());
  const { results } = await env.DB.prepare('select species_id, pts, pet_day, play_day from bonds where player_id = ?').bind(uid)
    .all<{ species_id: string; pts: number; pet_day: string | null; play_day: string | null }>();
  return { today, bonds: Object.fromEntries(results.map((r) => [r.species_id, view(r.pts, r.pet_day, r.play_day, today)])) };
}

// POST /v1/me/bond { species, act: 'pet' | 'play' } — once per act per species per day; again the same day = gained false
export async function bondAct(env: Env, req: Request, uid: string) {
  let b: { species?: unknown; act?: unknown };
  try { b = await req.json(); } catch { throw new HttpError(400, 'bad_json'); }
  const sp = b.species, act = b.act;
  if (typeof sp !== 'string' || !/^[a-z_]{2,40}$/.test(sp)) throw new HttpError(400, 'bad_species');
  if (act !== 'pet' && act !== 'play') throw new HttpError(400, 'bad_act');
  const got = await env.DB.prepare('select 1 as ok from captures where player_id = ? and species_id = ? limit 1').bind(uid, sp).first();
  if (!got) throw new HttpError(403, 'not_caught');
  const today = bkkDay(Date.now()), col = act === 'pet' ? 'pet_day' : 'play_day';
  const [, up] = await env.DB.batch([
    env.DB.prepare('insert or ignore into bonds (player_id, species_id) values (?, ?)').bind(uid, sp),
    env.DB.prepare(`update bonds set pts = pts + 1, ${col} = ? where player_id = ? and species_id = ? and (${col} is null or ${col} <> ?)`).bind(today, uid, sp, today),
  ]);
  const r = await env.DB.prepare('select pts, pet_day, play_day from bonds where player_id = ? and species_id = ?').bind(uid, sp)
    .first<{ pts: number; pet_day: string | null; play_day: string | null }>();
  const v = view(r?.pts ?? 0, r?.pet_day ?? null, r?.play_day ?? null, today), gained = !!up.meta.changes;
  return { species: sp, act, gained, up: gained && v.pts === BOND_AT[v.level - 1] && v.level > 1, bond: v };
}
