// P7 (DT-67/68): the tracker's 3D character (web/avatar.js) and a buddy dinosaur (web/dino3d.js). Spec: docs/SPEC.md
// Only fixed choices are accepted — the same lists as OPTS in web/avatar.js (a test checks they match).
// The buddy must be a species this tracker has in their log (captures), so nobody walks beside a dinosaur they never found.
import { type Env, HttpError } from './env';

export const OPTS: Record<string, readonly string[]> = {
  body: ['m', 'f'],
  skin: ['#f6d7c3', '#eac0a0', '#d8a77f', '#b97f55', '#8d5a3b', '#5e3b26'],
  hair: ['short', 'spiky', 'long', 'ponytail', 'bun', 'buzz'],
  hairColor: ['#1f1a17', '#5a3825', '#a8672f', '#e2c27a', '#d24b3a', '#35f2ff', '#ff4fb8', '#f4f4f4'],
  top: ['tee', 'jacket', 'explorer', 'hoodie'],
  topColor: ['#2b3a67', '#1f8a70', '#e8a33c', '#d64545', '#6c4bd1', '#f2f2f2', '#2a2a2a', '#3fa7d6'],
  bottom: ['pants', 'shorts', 'skirt'],
  bottomColor: ['#2a2f45', '#4a4a4a', '#6b4f2a', '#2f6b55', '#8a2f4a', '#d7c9a8', '#1c1c1c', '#3f5fa8'],
  shoes: ['#f4f4f4', '#2a2a2a', '#d64545', '#e8a33c', '#35f2ff', '#6c4bd1'],
  gear: ['none', 'visor', 'goggles'],
  neon: ['#35f2ff', '#ff4fb8', '#a6ff4d', '#ffc94d', '#b07cff'],
};
export type Avatar = Record<string, string | null>;

/** every key from the lists, nothing else; buddy = a species id or null; ride = '1' (riding the buddy, Kelvin 29 Oct) or null */
export function cleanAvatar(b: unknown): Avatar {
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw new HttpError(400, 'bad_avatar');
  const o = b as Record<string, unknown>, out: Avatar = {};
  for (const k of Object.keys(o)) if (!(k in OPTS) && k !== 'buddy' && k !== 'ride') throw new HttpError(400, 'bad_avatar');
  for (const [k, list] of Object.entries(OPTS)) {
    const v = o[k];
    if (typeof v !== 'string' || !list.includes(v)) throw new HttpError(400, 'bad_avatar');
    out[k] = v;
  }
  const bd = o.buddy;
  if (bd != null && (typeof bd !== 'string' || !/^[a-z_]{2,40}$/.test(bd))) throw new HttpError(400, 'bad_buddy');
  out.buddy = (bd as string | undefined) ?? null;
  if (o.ride != null && o.ride !== '1') throw new HttpError(400, 'bad_ride');
  out.ride = o.ride === '1' && out.buddy ? '1' : null;
  return out;
}

export function readAvatar(s: unknown): Avatar | null {
  if (typeof s !== 'string') return null;
  try { return cleanAvatar(JSON.parse(s)); } catch { return null; }
}

export async function saveAvatar(env: Env, req: Request, uid: string) {
  let b: unknown;
  try { b = await req.json(); } catch { throw new HttpError(400, 'bad_json'); }
  const a = cleanAvatar(b);
  if (a.buddy) {
    const got = await env.DB.prepare('select 1 as ok from captures where player_id = ? and species_id = ? limit 1').bind(uid, a.buddy).first();
    if (!got) throw new HttpError(403, 'buddy_not_caught');
  }
  const r = await env.DB.prepare('update players set avatar = ? where id = ?').bind(JSON.stringify(a), uid).run();
  if (!r.meta.changes) throw new HttpError(409, 'no_player');
  return { avatar: a };
}
