// P10 (DT-103): species medals — 🥉 10 · 🥈 50 · 🥇 200 of one species in the tracker's log (any way: calm, dig, hatch,
// giant rift). Claimed from the log; each reward once (medals table). Rewards are a proposal (QUESTIONS Q25).
import { type Env, HttpError } from './env';

export const TIERS = [
  { tier: 1, n: 10, icon: '🥉', grant: { items: { food_plant: 1, food_meat: 1, brush: 1 } }, xp: 20 },
  { tier: 2, n: 50, icon: '🥈', grant: { egg: true }, xp: 60 },
  { tier: 3, n: 200, icon: '🥇', grant: { gems: 20 }, xp: 150 },
] as const;

/** the highest tier claimed per species, for GET /v1/dex */
export async function medalsOf(env: Env, id: string): Promise<Record<string, number>> {
  const { results } = await env.DB.prepare('select species_id, max(tier) as t from medals where player_id = ? group by species_id').bind(id).all<{ species_id: string; t: number }>();
  return Object.fromEntries(results.map((r) => [r.species_id, r.t]));
}

// POST /v1/medals/claim {species} — every medal reached and not yet claimed, rewards added up into one grant
export async function claimMedal(env: Env, req: Request, id: string) {
  let b: { species?: unknown };
  try { b = await req.json(); } catch { throw new HttpError(400, 'bad_json'); }
  const sp = typeof b.species === 'string' && /^[a-z_]{2,40}$/.test(b.species) ? b.species : '';
  if (!sp) throw new HttpError(400, 'bad_species');
  const c = await env.DB.prepare('select count(*) as n from captures where player_id = ? and species_id = ?').bind(id, sp).first<{ n: number }>();
  const n = c?.n ?? 0, now = new Date().toISOString(), got: number[] = [];
  const items: Record<string, number> = {}; let egg = false, gems = 0, xp = 0;
  for (const t of TIERS) {
    if (n < t.n) break;
    const r = await env.DB.prepare('insert or ignore into medals (player_id, species_id, tier, at) values (?, ?, ?, ?)').bind(id, sp, t.tier, now).run();
    if (!r.meta.changes) continue; // claimed before (or a double tap)
    got.push(t.tier); xp += t.xp;
    const g = t.grant as { items?: Record<string, number>; egg?: boolean; gems?: number };
    for (const [k, v] of Object.entries(g.items ?? {})) items[k] = (items[k] ?? 0) + v;
    egg = egg || !!g.egg; gems += g.gems ?? 0;
  }
  if (!got.length) throw new HttpError(409, n < TIERS[0].n ? 'medal_not_yet' : 'medal_claimed');
  const r = await env.PLAYER.get(env.PLAYER.idFromName(id)).fetch('https://player/grant', { method: 'POST', body: JSON.stringify({ items, egg, gems, xp }) });
  return { ok: true, species: sp, count: n, tiers: got, ...(await r.json<Record<string, unknown>>()) };
}
