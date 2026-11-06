// Rifts (DT-20): where and when a dinosaur slips through, decided the same way for every tracker.
// A rift may open in each H3 resolution-10 cell (~66 m edge) once per window (RIFT_WINDOW_MS, 15 min). Whether it opens,
// which species, where in the cell and for how long all come from HMAC-SHA256(secret seed, "<cell>.<window>"), so two
// phones in the same place see the same rift and nobody can work out tomorrow's rifts without the seed.
// The seed is random, made by the Worker on first use and kept in D1 (config.rift_seed) — never in the repo.
// P2b: no rift in a closed cell (roads, schools… — zones.ts) · the species fits the place's habitat (species.biomes) ·
// DIG_CHANCE of rifts carry a fossil to dig instead of a live animal to calm.
// P3 (DT-34): at a real fossil site (traces.ts, special = 1) a wide rift is always open: one per window, at the site itself,
// species of that site's rock formation, rare ones likelier, calmed from WIDE_RANGE_M away.
// P6 (DT-65): each Bangkok month is an era event (Triassic → Jurassic → Cretaceous): when the place's habitat has species of
// that era, EVENT_BOOST of its rifts are one of them — fixed by the rift's own window, so riftById agrees.
import { cellToLatLng, cellToParent, getResolution, gridDisk, isValidCell, latLngToCell } from 'h3-js';
import type { Env } from './env';
import { asSite, type DinoDay, dinoDayAt, dinoDaysAll, partnersAll, rareNow } from './partners';
import { sitesAll, type Trace } from './traces';
import { hourOf, type Wx, wxAt, wxBiomes } from './weather';
import { type Biome, biomeOf, closed, hot, zonesFor } from './zones';

export const RES = 10;
const metres = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const d2r = Math.PI / 180, dLat = (b.lat - a.lat) * d2r, dLng = (b.lng - a.lng) * d2r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * d2r) * Math.cos(b.lat * d2r) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
};
const RING = 5;                 // gridDisk radius: 91 cells, about 650 m around the tracker
const OFFSET_M = 30;            // a rift sits up to this far from its cell centre
const WEIGHT = { common: 60, uncommon: 30, rare: 10 } as const;
const WEIGHT_WIDE = { common: 20, uncommon: 30, rare: 50 } as const;
const SITE_RANGE_M = 3000;      // wide rifts are listed from this far

export type Rarity = keyof typeof WEIGHT;
export interface Species {
  id: string; sort: number; name_th: string; name_sci: string; rarity: Rarity; diet: string; length_m: number | null;
  period: string; mya: number | null; formation: string | null; found_in: string | null; bpm: number; wobble: number;
  note_th: string | null; reviewed: number; biomes: string;
}
export type Mode = 'calm' | 'dig';
export interface Rift {
  id: string; species: string; rarity: Rarity; lat: number; lng: number; opens_at: number; closes_at: number; mode: Mode; biome: Biome; hot: boolean; wx?: string;
  /** a fossil site's rift (DT-34): never hidden, calmed from WIDE_RANGE_M */
  wide: boolean; site?: { id: string; name: string };
  /** P14: a partner shop's rift (always open there; calmed from PARTNER_RANGE_M) · a Dino Day over this spot (rare ×n) */
  shop?: { id: string; name: string; tier: string; rare: boolean }; dinoday?: { id: number; name: string; rare_mult: number };
  /** rare rifts: unguessable id of their footprint trail + its compass bearing (radians) from the rift */
  tid: string; bearing: number;
}

export const cfg = (env: Env) => ({
  window: +(env.RIFT_WINDOW_MS ?? 15 * 60_000),
  chance: +(env.RIFT_CHANCE ?? 0.8),  // DT-194 (Kelvin 6 พ.ย. "เพิ่มการปรากฏไดโนเสาร์มากขึ้น 10 เท่า สำหรับทุก level"): 0.08 → 0.8 per cell per window
  dig: +(env.DIG_CHANCE ?? 0.3),
  hot: +(env.HOT_BOOST ?? 3),          // Q10: malls / markets / shopping streets open rifts this many times as often
  night: +(env.NIGHT_FACTOR ?? 0.3),   // Q10: 20:00–06:00 Bangkok time, elsewhere only this share (quiet places stay quiet)
  event: +(env.EVENT_BOOST ?? 0.35),   // DT-65: share of rifts that are of this month's era (when one fits the habitat)
});

// DT-65: the era of a moment (Bangkok month) and the story chapter shown in the game
export type Era = 'triassic' | 'jurassic' | 'cretaceous';
export const ERAS: { id: Era; th: string; match: string; title: string; story: string }[] = [
  { id: 'triassic', th: 'ไทรแอสซิก', match: 'ไทรแอสซิก', title: 'สัญญาณจากไทรแอสซิก',
    story: 'หอสังเกตการณ์ภูเวียงจับสัญญาณจากยุคไทรแอสซิก รอยแยกเปิดเป็นจังหวะสม่ำเสมอเกินกว่าจะเป็นธรรมชาติ ราวกับมีใครอีกฝั่งกำลังเคาะประตู' },
  { id: 'jurassic', th: 'จูแรสซิก', match: 'จูแรสซิก', title: 'รอยรองเท้าในชั้นหินภูกระดึง',
    story: 'ทีมภาคสนามพบรอยรองเท้าบู๊ตข้างรอยเท้าไดโนเสาร์ในชั้นหินยุคจูแรสซิก รอยนั้นเดินเข้ารอยแยก แต่ไม่มีรอยเดินกลับมา' },
  { id: 'cretaceous', th: 'ครีเทเชียส', match: 'ครีเทเชียส', title: 'ค่ายร้างที่เสาขัว',
    story: 'ภาพจากรอยแยกใหญ่เผยค่ายร้างกลางป่ายุคครีเทเชียส บนลังไม้มีโลโก้ DinoTrak ใครกันที่ไปถึงที่นั่นก่อนเรา' },
];
export function eraAt(t: number) {
  const d = new Date(t + 7 * 3600_000), m = d.getUTCFullYear() * 12 + d.getUTCMonth();
  const end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) - 7 * 3600_000;
  return { ...ERAS[m % 3], chapter: (m % 3) + 1, ends_at: end };
}

// cached per isolate as resolved values (not promises shared across requests)
let key: CryptoKey | null = null;
export async function seedKey(env: Env): Promise<CryptoKey> {
  if (key) return key;
  const fresh = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
  await env.DB.prepare("insert or ignore into config (key, value) values ('rift_seed', ?)").bind(fresh).run();
  const row = await env.DB.prepare("select value from config where key = 'rift_seed'").first<{ value: string }>();
  if (!row) throw new Error('rift seed missing');
  key = await crypto.subtle.importKey('raw', new TextEncoder().encode(row.value), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return key;
}

let spCache: { at: number; list: Species[] } | null = null;
export async function speciesAll(env: Env): Promise<Species[]> {
  if (spCache && Date.now() - spCache.at < 10 * 60_000) return spCache.list;
  const { results } = await env.DB.prepare('select * from species order by sort').all<Species>();
  spCache = { at: Date.now(), list: results };
  return results;
}

export async function rolls(k: CryptoKey, id: string): Promise<number[]> {
  const mac = new DataView(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(id)));
  return Array.from({ length: 8 }, (_, i) => mac.getUint32(i * 4) / 2 ** 32);
}

function pick(list: Species[], a: number, b: number, weight: Record<Rarity, number> = WEIGHT): Species | null {
  const classes = (Object.keys(weight) as Rarity[]).filter((r) => list.some((s) => s.rarity === r));
  if (!classes.length) return null;
  const total = classes.reduce((n, r) => n + weight[r], 0);
  let x = a * total, rarity = classes[classes.length - 1];
  for (const r of classes) { if (x < weight[r]) { rarity = r; break; } x -= weight[r]; }
  const pool = list.filter((s) => s.rarity === rarity);
  return pool[Math.min(pool.length - 1, Math.floor(b * pool.length))];
}

/** The rift of one cell in one window, or null when none opens there (open or not — callers check the times). */
type Zones = Awaited<ReturnType<typeof zonesFor>>;
type Sites = Map<string, Trace>;
/** fossil sites + the partner shops running today (P14) */
const allSites = async (env: Env): Promise<Trace[]> => [...(await sitesAll(env)), ...(await partnersAll(env)).map(asSite)];
const siteCells = (sites: Trace[]): Sites => new Map(sites.map((s) => [latLngToCell(s.lat, s.lng, RES), s]));
async function riftAt(k: CryptoKey, list: Species[], zones: Zones, sites: Sites, cell: string, w: number, c: ReturnType<typeof cfg>, wx: Wx | null = null, days: DinoDay[] = [], own?: { salt: string; mult: number }): Promise<Rift | null> {
  const id = (own ? 'b~' : '') + `${cell}.${w}`, site = own ? undefined : sites.get(cell), shop = site?.partner, fossil = site && !shop;
  if (!site && closed(zones, cell)) return null; // the rift point is always inside its cell (≤ 30 m from the centre, cell inradius 57 m)
  const u = await rolls(k, own ? id + own.salt : id); // DT-176: a beginner's own rifts roll with their id mixed in (nobody else gets the same ones)
  const hour = Math.floor((w * c.window) / 3600_000 + 7) % 24, isHot = hot(zones, cell);
  // P14 Dino Day: the admin's circle + time → rifts likelier (rift_mult) and rare species likelier (rare_mult) in it
  const [clat, clng] = cellToLatLng(cell), day = dinoDayAt(days, clat, clng, w * c.window);
  const chance = site ? 1 : Math.min(1, c.chance * (isHot ? c.hot : hour >= 20 || hour < 6 ? c.night : 1) * (day?.rift_mult ?? 1) * (own ? own.mult : 1));
  if (u[0] >= chance) return null;
  const rareHour = !!shop && shop.tier !== 'dig' && rareNow(shop, w * c.window);
  const base = fossil || rareHour ? WEIGHT_WIDE : WEIGHT, weight = day ? { ...base, rare: base.rare * day.rare_mult } : base;
  const biome = biomeOf(zones, cell);
  // P10 (DT-104): the weather of the rift's own window adds habitats (rain → waterside species anywhere, hot sun → open land)
  const extra = wxBiomes(wx);
  const fits = fossil ? list.filter((s) => s.formation === site.formation) : list.filter((s) => (s.biomes || 'g').split(',').some((b) => b === biome || extra.includes(b)));
  const pool = fits.length ? fits : list, era = eraAt(w * c.window), ofEra = pool.filter((s) => s.period.includes(era.match));
  // an extra roll from the low digits of u[1] (the rarity roll uses its high part) — no second HMAC per rift
  const evRoll = (u[1] * 4096) % 1;
  const sp = !site && ofEra.length && evRoll < c.event ? pick(ofEra, u[1], u[2], weight) : pick(pool, u[1], u[2], weight);
  if (!sp) return null;
  const opens = site ? w * c.window : w * c.window + Math.floor(u[3] * c.window / 3);
  const closes = site ? (w + 1) * c.window : opens + c.window + Math.floor(u[4] * c.window); // lives 1–2 windows: "fades back within the hour" · a site: one per window
  const [lat0, lng0] = cellToLatLng(cell);
  const d = u[5] * OFFSET_M, a = u[6] * 2 * Math.PI;
  const lat = site ? site.lat : lat0 + (d * Math.cos(a)) / 111_320, lng = site ? site.lng : lng0 + (d * Math.sin(a)) / (111_320 * Math.cos((lat0 * Math.PI) / 180));
  const tid = [u[4], u[5], u[7]].map((x) => Math.floor(x * 2 ** 32).toString(16).padStart(8, '0')).join('').slice(0, 20);
  return { id, species: sp.id, rarity: sp.rarity, lat: +lat.toFixed(6), lng: +lng.toFixed(6), opens_at: opens, closes_at: closes,
    mode: shop?.tier === 'dig' || u[7] < c.dig ? 'dig' : 'calm', biome, hot: isHot, wx: wx?.kind, wide: !!site, site: site ? { id: site.id, name: site.name } : undefined,
    shop: shop ? { id: site!.id, name: site!.name, tier: shop.tier, rare: rareHour } : undefined, dinoday: day ? { id: day.id, name: day.name, rare_mult: day.rare_mult } : undefined,
    tid, bearing: ((u[6] + 0.5) % 1) * 2 * Math.PI };
}

/** the weather of a rift's own window at its cell (P10 DT-104) — fixed once written, so riftById agrees with the list */
const wxOf = (env: Env, cell: string, w: number, c: ReturnType<typeof cfg>, now: number) => { const [lat, lng] = cellToLatLng(cell); return wxAt(env, lat, lng, hourOf(w * c.window), now); };

/** Rifts open right now around a point (the tracker's server-known position). */
export async function riftsNear(env: Env, lat: number, lng: number, now: number): Promise<Rift[]> {
  const c = cfg(env), k = await seedKey(env), list = await speciesAll(env);
  const cur = Math.floor(now / c.window);
  const near = (await allSites(env)).filter((s) => metres({ lat, lng }, s) <= SITE_RANGE_M), sites = siteCells(near), days = await dinoDaysAll(env);
  const cells = [...new Set([...gridDisk(latLngToCell(lat, lng, RES), RING), ...sites.keys()])];
  const zones = await zonesFor(env, cells.map((x) => cellToParent(x, 6)));
  const all = await Promise.all(cells.flatMap((cell) => (sites.has(cell) ? [cur] : [cur - 2, cur - 1, cur]).map(async (w) => riftAt(k, list, zones, sites, cell, w, c, await wxOf(env, cell, w, c, now), days))));
  return all.filter((r): r is Rift => !!r && r.opens_at <= now && now < r.closes_at);
}

const ID = /^([0-9a-f]{15})\.(\d{1,13})$/;
export type Lookup = { state: 'bad' | 'none' | 'closed' } | { state: 'open'; rift: Rift; species: Species };

/** Re-derive one rift from its id (calming never trusts what the page says about a rift). */
export async function riftById(env: Env, id: string, now: number): Promise<Lookup> {
  const m = ID.exec(id);
  if (!m || !isValidCell(m[1]) || getResolution(m[1]) !== RES) return { state: 'bad' };
  const c = cfg(env), w = +m[2];
  if (w > Math.floor(now / c.window)) return { state: 'none' };
  const list = await speciesAll(env);
  const rift = await riftAt(await seedKey(env), list, await zonesFor(env, [cellToParent(m[1], 6)]), siteCells(await allSites(env)), m[1], w, c, await wxOf(env, m[1], w, c, now), await dinoDaysAll(env));
  if (!rift || rift.opens_at > now) return { state: 'none' };
  if (now >= rift.closes_at) return { state: 'closed' };
  return { state: 'open', rift, species: list.find((s) => s.id === rift.species)! };
}

// DT-176 (Kelvin 30 Oct "10 Level แรกให้ไดโนเสาร์มาเกิดในรัศมี 50m บ่อยขึ้น 3 เท่า"): levels 1–10 get rifts of their own within BEGIN_NEAR_M
// of where they stand, (BOOST − 1)× the usual chance of the cells there — with the shared rifts that is BOOST× as many dinosaurs close by.
// Same rules as every rift (closed places, night, weather, era, Dino Day); made from the tracker's id, so only they see them, and
// re-made from the id when they start one (the page is never trusted). Ids: "b~<cell>.<window>".
// DT-184 (Kelvin 1 พ.ย. "เพิ่มเป็น 5 เท่า รัศมี 100 เมตร ให้ถึงเลเวล 15"): 5× within 100 m, up to level 15 (player.ts BEGIN_NEAR_TO)
export const beginNear = (env: Env) => ({ m: +(env.BEGIN_NEAR_M ?? 100), boost: +(env.BEGIN_NEAR_BOOST ?? 5) });
export async function beginnerRifts(env: Env, player: string, lat: number, lng: number, now: number, boost = beginNear(env).boost): Promise<Rift[]> {
  const b = beginNear(env); if (!player || boost <= 1) return [];
  const c = cfg(env), k = await seedKey(env), list = await speciesAll(env), cur = Math.floor(now / c.window), days = await dinoDaysAll(env), own = { salt: '~' + player, mult: boost - 1 };
  const cells = gridDisk(latLngToCell(lat, lng, RES), b.m > 60 ? 2 : 1).filter((x) => { const [a, o] = cellToLatLng(x); return metres({ lat, lng }, { lat: a, lng: o }) <= b.m + OFFSET_M; });
  const zones = await zonesFor(env, cells.map((x) => cellToParent(x, 6)));
  const all = await Promise.all(cells.flatMap((cell) => [cur - 2, cur - 1, cur].map(async (w) => riftAt(k, list, zones, new Map(), cell, w, c, await wxOf(env, cell, w, c, now), days, own))));
  return all.filter((r): r is Rift => !!r && r.opens_at <= now && now < r.closes_at && metres({ lat, lng }, r) <= b.m);
}
const BID = /^b~([0-9a-f]{15})\.(\d{1,13})$/;
export async function beginnerRiftById(env: Env, player: string, id: string, now: number, boost = beginNear(env).boost): Promise<Lookup> {
  const m = BID.exec(id);
  if (!m || !player || !isValidCell(m[1]) || getResolution(m[1]) !== RES) return { state: 'bad' };
  const c = cfg(env), w = +m[2];
  if (w > Math.floor(now / c.window) || boost <= 1) return { state: 'none' };
  const list = await speciesAll(env);
  const rift = await riftAt(await seedKey(env), list, await zonesFor(env, [cellToParent(m[1], 6)]), new Map(), m[1], w, c, await wxOf(env, m[1], w, c, now), await dinoDaysAll(env), { salt: '~' + player, mult: boost - 1 });
  if (!rift || rift.opens_at > now) return { state: 'none' };
  if (now >= rift.closes_at) return { state: 'closed' };
  return { state: 'open', rift, species: list.find((s) => s.id === rift.species)! };
}
