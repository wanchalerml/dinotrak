// P9 (DT-98/99): other trackers' characters on the map. Spec: docs/SPEC.md
// Kelvin 24 ต.ค. 2569: "มองเห็นตัวละครที่เป็นเพื่อนกันด้วย" + "มองเห็นตัวละครคนที่ไม่ได้เป็นเพื่อนกันด้วยในรัศมี 1 km".
// A family game (10+), so: both are off until the tracker turns them on · only trackers who show themselves see others ·
// friends (DT-98): 10+ (under 20 with a parent's OK, like the shop) see each other where they are (~10 m) up to 10 km away ·
// not friends (DT-99): 20+ only, within 1 km, the spot snapped to a ~110 m grid and moved up to ~100 m by a key that
// changes every hour, no name, no code, a key that changes every hour (nobody can follow one stranger for long) ·
// positions older than 3 minutes are not shown · only the last position is kept (live_pos), never a history.
import { type Avatar, readAvatar } from './avatar';
import { bondLevel } from './bond'; // the buddy's bond level → its aura on other trackers' maps
import { type Env, HttpError } from './env';
import { seedKey } from './rifts';
import { profile, TEAMS } from './social';

export const NEAR_M = 1000, FRIEND_M = 10_000, FRESH_MS = 3 * 60_000, WRITE_MS = 30_000;
const NEAR_MAX = 20, FRIEND_MAX = 30;
export interface Share { friends: boolean; near: boolean }

const metres = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = Math.PI / 180, x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r), y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6_371_000;
};
const hmac = async (env: Env, msg: string) => new Uint8Array(await crypto.subtle.sign('HMAC', await seedKey(env), new TextEncoder().encode(`near:${msg}`)));

export async function shareOf(env: Env, id: string): Promise<Share & { age_band: string | null }> {
  const p = await env.DB.prepare('select share_friends, share_near, age_band from players where id = ?').bind(id).first<{ share_friends: number; share_near: number; age_band: string | null }>();
  return { friends: !!p?.share_friends, near: !!p?.share_near, age_band: p?.age_band ?? null };
}
const playerObj = (env: Env, id: string) => env.PLAYER.get(env.PLAYER.idFromName(id));

// POST /v1/me/share {friends?, near?, guardian_ok?}
export async function setShare(env: Env, req: Request, me: string) {
  let b: { friends?: unknown; near?: unknown; guardian_ok?: unknown };
  try { b = await req.json(); } catch { throw new HttpError(400, 'bad_json'); }
  const p = await profile(env, me), cur = await shareOf(env, me), band = p.age_band;
  const next: Share = { friends: typeof b.friends === 'boolean' ? b.friends : cur.friends, near: typeof b.near === 'boolean' ? b.near : cur.near };
  if (next.friends && !cur.friends) {
    if (!band || band === 'u10') throw new HttpError(403, 'age_not_allowed');
    if (band !== '20p' && b.guardian_ok !== true) throw new HttpError(400, 'guardian_required');
  }
  if (next.near && !cur.near && band !== '20p') throw new HttpError(403, 'age_not_allowed');
  await env.DB.prepare('update players set share_friends = ?, share_near = ? where id = ?').bind(next.friends ? 1 : 0, next.near ? 1 : 0, me).run();
  if (!next.friends && !next.near) await env.DB.prepare('delete from live_pos where player_id = ?').bind(me).run();
  // the Player object writes live_pos with the next fixes (and now, if its last fix is fresh)
  await playerObj(env, me).fetch('https://player/share', { method: 'POST', body: JSON.stringify(next), headers: { 'x-player': me } });
  return { ok: true, share: next };
}

interface Row { id: string; lat: number; lng: number; at: string; name: string | null; friend_code: string | null; team: string | null; avatar: string | null; friend: number | null;
  share_friends: number; share_near: number; age_band: string | null; bond_pts: number | null }

// GET /v1/nearby — friends who show themselves (up to 10 km) and other trackers who show themselves (1 km, blurred)
export async function nearby(env: Env, me: string) {
  const s0 = await shareOf(env, me), now = Date.now();
  // an age band changed after turning a share on (consent again) counts as off
  const s = { friends: s0.friends && !!s0.age_band && s0.age_band !== 'u10', near: s0.near && s0.age_band === '20p' };
  if (Math.random() < 0.02) await env.DB.prepare('delete from live_pos where at < ?').bind(new Date(now - 86_400_000).toISOString()).run();
  const empty = { share: { friends: s.friends, near: s.near }, friends: [], others: [], near_m: NEAR_M };
  if (!s.friends && !s.near) return { ...empty, reason: 'share_off' };
  const mine = await env.DB.prepare('select lat, lng, at from live_pos where player_id = ?').bind(me).first<{ lat: number; lng: number; at: string }>();
  if (!mine || now - Date.parse(mine.at) > FRESH_MS) return { ...empty, reason: 'no_fix' };
  const reach = s.friends ? FRIEND_M : NEAR_M, dLat = reach / 111_320, dLng = reach / (111_320 * Math.max(0.2, Math.cos((mine.lat * Math.PI) / 180)));
  const { results } = await env.DB.prepare(
    `select l.player_id as id, l.lat, l.lng, l.at, p.name, p.friend_code, p.team, p.avatar, p.share_friends, p.share_near, p.age_band,
       (select 1 from friends f where f.a = ? and f.b = l.player_id and f.status = 'accepted') as friend,
       (select b.pts from bonds b where b.player_id = l.player_id and b.species_id = json_extract(p.avatar, '$.buddy')) as bond_pts
     from live_pos l join players p on p.id = l.player_id
     where l.player_id != ? and l.at > ? and l.lat between ? and ? and l.lng between ? and ? and (p.share_friends = 1 or p.share_near = 1)
     limit 400`).bind(me, me, new Date(now - FRESH_MS).toISOString(), mine.lat - dLat, mine.lat + dLat, mine.lng - dLng, mine.lng + dLng).all<Row>();
  const friends: Record<string, unknown>[] = [], others: Record<string, unknown>[] = [], hour = Math.floor(now / 3_600_000);
  for (const r of results) {
    const d = metres(mine, r);
    if (r.friend && s.friends && r.share_friends) {
      if (d <= FRIEND_M) friends.push({ code: r.friend_code, name: r.name, team: r.team, team_th: r.team ? TEAMS[r.team as keyof typeof TEAMS] : null, avatar: readAvatar(r.avatar), bond: bondLevel(r.bond_pts ?? 0), lat: +r.lat.toFixed(4), lng: +r.lng.toFixed(4), dist_m: Math.round(d), age_s: Math.round((now - Date.parse(r.at)) / 1000) });
    } else if (!r.friend && s.near && r.share_near && r.age_band === '20p' && d <= NEAR_M) {
      others.push({ ...(await blur(env, r, hour)), avatar: readAvatar(r.avatar) as Avatar | null, bond: bondLevel(r.bond_pts ?? 0), team: r.team });
    }
  }
  friends.sort((a, b) => (a.dist_m as number) - (b.dist_m as number));
  const near = others.map((o) => ({ o, d: metres(mine, o as { lat: number; lng: number }) })).sort((a, b) => a.d - b.d).slice(0, NEAR_MAX).map(({ o }) => o);
  return { share: { friends: s.friends, near: s.near }, friends: friends.slice(0, FRIEND_MAX), others: near, near_m: NEAR_M };
}

/** a stranger's spot: snapped to a ~110 m grid, moved up to ~100 m by a per-tracker key that changes every hour */
async function blur(env: Env, r: Row, hour: number) {
  const h = await hmac(env, `${r.id}:${hour}`), u = (i: number) => ((h[i] << 8) | h[i + 1]) / 65_536;
  const g = 0.001, lat = Math.floor(r.lat / g) * g + g / 2, lng = Math.floor(r.lng / g) * g + g / 2;
  const ang = u(0) * 2 * Math.PI, m = 30 + u(2) * 70;
  const key = Array.from(h.slice(4, 10), (x) => x.toString(16).padStart(2, '0')).join('');
  return { k: key, lat: +(lat + (Math.cos(ang) * m) / 111_320).toFixed(4), lng: +(lng + (Math.sin(ang) * m) / (111_320 * Math.cos((lat * Math.PI) / 180))).toFixed(4) };
}
