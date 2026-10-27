// P14 ค่ายเกม AaiixZ (เลขาส่งงาน 25 ต.ค. 2569): partner shops + Dino Day. Spec: docs/SPEC.md DT-140…145
// · A partner shop is placed by an admin after Kelvin's sales team signs it and it pays outside the game (no payment here).
//   Tiers: dig (fossil dig open every day + a pin with the shop's name) · rift (a rift always open, one per window, rare hours
//   the shop sets) · center (rift + a team center + giant rifts at the hours the shop sets + a 3D photo spot for AR).
// · Footfall: different trackers a day whose fresh position the server took within PARTNER_VISIT_M of the shop (not while
//   driving past) — only counts per shop per day, no tracker id (player.ts keeps today's list in the Player object).
// · Coupons / shop offers are never sent to a tracker under 20 (they only see the spot in the game).
// · Dino Day: an admin sets a time, a circle and how much likelier rare species are there (rifts.ts uses dinoDayAt).
import type { Env } from './env';
import { HttpError } from './env';

export type Tier = 'dig' | 'rift' | 'center';
export interface Partner {
  id: number; name: string; tier: Tier; lat: number; lng: number; starts_on: string; ends_on: string; active: number;
  rare_from: number | null; rare_to: number | null; raid_hours: string | null; coupon: string | null; note: string | null;
}
export interface DinoDay { id: number; name: string; lat: number; lng: number; radius_m: number; starts_at: number; ends_at: number; rare_mult: number; rift_mult: number; active: number }

const bkkDay = (t: number) => new Date(t + 7 * 3600_000).toISOString().slice(0, 10);
export const bkkHour = (t: number) => Math.floor(t / 3600_000 + 7) % 24;
export const metres = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const d2r = Math.PI / 180, dLat = (b.lat - a.lat) * d2r, dLng = (b.lng - a.lng) * d2r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * d2r) * Math.cos(b.lat * d2r) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
};
export const partnerRange = (env: Env) => +(env.PARTNER_RANGE_M ?? 60);
export const rareNow = (p: Pick<Partner, 'rare_from' | 'rare_to'>, t: number) => {
  if (p.rare_from == null || p.rare_to == null) return false;
  const h = bkkHour(t); return p.rare_from <= p.rare_to ? h >= p.rare_from && h < p.rare_to : h >= p.rare_from || h < p.rare_to;
};
export const raidHours = (p: Pick<Partner, 'raid_hours'>) => (p.raid_hours ?? '').split(',').map((x) => +x).filter((h) => Number.isInteger(h) && h >= 0 && h <= 23);

let cache: { at: number; day: string; list: Partner[] } | null = null;
/** packages running today (cached a minute per isolate; tests: no cache) */
export async function partnersAll(env: Env): Promise<Partner[]> {
  const now = Date.now(), day = bkkDay(now);
  if (env.TEST_HOOKS !== '1' && cache && cache.day === day && now - cache.at < 60_000) return cache.list;
  const list = (await env.DB.prepare('select * from partners where active = 1 and starts_on <= ? and ends_on >= ?').bind(day, day).all<Partner>().catch(() => ({ results: [] as Partner[] }))).results;
  cache = { at: now, day, list };
  return list;
}
let dcache: { at: number; list: DinoDay[] } | null = null;
export async function dinoDaysAll(env: Env): Promise<DinoDay[]> {
  const now = Date.now();
  if (env.TEST_HOOKS !== '1' && dcache && now - dcache.at < 60_000) return dcache.list;
  const list = (await env.DB.prepare('select * from dino_days where active = 1 and ends_at > ?').bind(now - 2 * 86_400_000).all<DinoDay>().catch(() => ({ results: [] as DinoDay[] }))).results;
  dcache = { at: now, list };
  return list;
}
/** the Dino Day covering a point at a moment (the rift's own window start — riftById agrees with the list) */
export const dinoDayAt = (days: DinoDay[], lat: number, lng: number, t: number) => days.find((d) => d.starts_at <= t && t < d.ends_at && metres(d, { lat, lng }) <= d.radius_m) ?? null;

// GET /v1/partners?lat&lng — shops within 3 km running today (pins on the map). Adults only see the offer text.
export async function partnersNear(env: Env, url: URL, me: string) {
  const lat = +(url.searchParams.get('lat') ?? NaN), lng = +(url.searchParams.get('lng') ?? NaN);
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) throw new HttpError(400, 'bad_position');
  const band = (await env.DB.prepare('select age_band from players where id = ?').bind(me).first<{ age_band: string | null }>())?.age_band;
  const adult = band === '20p', now = Date.now();
  return { partners: (await partnersAll(env)).map((p) => ({ p, d: metres({ lat, lng }, p) })).filter((x) => x.d <= 3000).sort((a, b) => a.d - b.d).slice(0, 20).map(({ p, d }) => ({
    id: 'shop:' + p.id, name: p.name, tier: p.tier, lat: p.lat, lng: p.lng, dist_m: Math.round(d), photo: p.tier === 'center',
    rare_now: p.tier !== 'dig' && rareNow(p, now), rare_from: p.rare_from, rare_to: p.rare_to, raid_hours: p.tier === 'center' ? raidHours(p) : [],
    ...(adult && p.coupon ? { coupon: p.coupon } : {}),
  })), range_m: partnerRange(env) };
}
// GET /v1/dinodays?lat&lng — Dino Days running now or starting within a day, within 20 km
export async function dinoDaysNear(env: Env, url: URL) {
  const lat = +(url.searchParams.get('lat') ?? NaN), lng = +(url.searchParams.get('lng') ?? NaN), now = Date.now();
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) throw new HttpError(400, 'bad_position');
  return { days: (await dinoDaysAll(env)).filter((d) => d.ends_at > now && d.starts_at < now + 86_400_000 && metres(d, { lat, lng }) <= 20_000)
    .map((d) => ({ id: d.id, name: d.name, lat: d.lat, lng: d.lng, radius_m: d.radius_m, starts_at: d.starts_at, ends_at: d.ends_at, rare_mult: d.rare_mult, live: d.starts_at <= now, inside: metres(d, { lat, lng }) <= d.radius_m })) };
}

// ── admin ──
const TIERS: Tier[] = ['dig', 'rift', 'center'];
const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const hour = (v: unknown) => (v == null || v === '' ? null : Number.isInteger(+(v as number)) && +(v as number) >= 0 && +(v as number) <= 23 ? +(v as number) : NaN);
const text = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '') || null;
/** a shop spot must not be on a road or a closed cell, nor near open danger reports (DT-43) — the admin confirms anyway */
async function spotWarnings(env: Env, lat: number, lng: number) {
  const { closed, zonesFor } = await import('./zones'), { latLngToCell, cellToParent } = await import('h3-js');
  const c = latLngToCell(lat, lng, 10), z = await zonesFor(env, [cellToParent(c, 6)]), w: string[] = [];
  if (closed(z, c)) w.push('closed_cell');
  const r = await env.DB.prepare("select count(*) as n from reports where status = 'open' and abs(lat - ?) < 0.001 and abs(lng - ?) < 0.001").bind(lat, lng).first<{ n: number }>();
  if ((r?.n ?? 0) > 0) w.push('danger_reports');
  return w;
}
export async function partnersAdmin(env: Env, req: Request, url: URL) {
  const now = Date.now();
  if (req.method === 'GET') {
    const from = bkkDay(now - 6 * 86_400_000);
    const list = (await env.DB.prepare('select * from partners order by active desc, ends_on desc, id desc').all<Partner>()).results;
    const days = (await env.DB.prepare('select partner_id, day, n from partner_days where day >= ? order by day').bind(from).all<{ partner_id: number; day: string; n: number }>()).results;
    const prices = Object.fromEntries((await env.DB.prepare("select key, value from config where key like 'partner_price_%'").all<{ key: string; value: string }>()).results.map((r) => [r.key.slice(14), +r.value]));
    const { portalUsers } = await import('./portal'), users = await portalUsers(env).catch(() => []);
    return { partners: list.map((p) => ({ ...p, week: days.filter((d) => d.partner_id === p.id), users: users.filter((u) => u.partner_id === p.id).map(({ key, player, added_at }) => ({ key, player, added_at })) })), prices_satang: prices, dino_days: (await env.DB.prepare('select * from dino_days order by starts_at desc limit 30').all<DinoDay>()).results };
  }
  let b: Record<string, unknown>; try { b = await req.json(); } catch { throw new HttpError(400, 'bad_json'); }
  const at = new Date(now).toISOString();
  if (b.action === 'prices') {
    for (const t of TIERS) { const v = Math.round(+(b[t] as number) * 100); if (b[t] != null && !(v >= 0 && v <= 100_000_000)) throw new HttpError(400, 'bad_price'); if (b[t] != null) await env.DB.prepare('insert or replace into config (key, value) values (?, ?)').bind('partner_price_' + t, String(v)).run(); }
    return { ok: true };
  }
  // #dino-partner-portal (DT-146): invite a shop account (one-time code) / remove one
  if (b.action === 'invite') { const { portalInvite } = await import('./portal'); return portalInvite(env, +(b.id as number)); }
  if (b.action === 'revoke') { const { portalRevoke } = await import('./portal'); return portalRevoke(env, +(b.id as number), String(b.player ?? '')); }
  if (b.action === 'dinoday') {
    const lat = +(b.lat as number), lng = +(b.lng as number), r = Math.round(+(b.radius_m as number)), s = Date.parse(String(b.starts_at)), e = Date.parse(String(b.ends_at));
    const mult = +(b.rare_mult as number ?? 3), rm = +(b.rift_mult as number ?? 1);
    if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180) || !(r >= 50 && r <= 20_000) || !(s < e) || !(e - s <= 7 * 86_400_000) || !(mult >= 1 && mult <= 10) || !(rm >= 1 && rm <= 5)) throw new HttpError(400, 'bad_dinoday');
    const name = text(b.name, 60); if (!name) throw new HttpError(400, 'bad_dinoday');
    if (b.id) await env.DB.prepare('update dino_days set name = ?, lat = ?, lng = ?, radius_m = ?, starts_at = ?, ends_at = ?, rare_mult = ?, rift_mult = ?, active = ? where id = ?').bind(name, lat, lng, r, s, e, mult, rm, b.active === false ? 0 : 1, +(b.id as number)).run();
    else await env.DB.prepare('insert into dino_days (name, lat, lng, radius_m, starts_at, ends_at, rare_mult, rift_mult, active, created_at) values (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)').bind(name, lat, lng, r, s, e, mult, rm, at).run();
    dcache = null; return { ok: true };
  }
  // save a shop
  const name = text(b.name, 60), tier = b.tier as Tier, lat = +(b.lat as number), lng = +(b.lng as number), s = day(b.starts_on), e = day(b.ends_on);
  const rf = hour(b.rare_from), rt = hour(b.rare_to), rh = typeof b.raid_hours === 'string' ? b.raid_hours.split(/[\s,]+/).filter(Boolean) : [];
  if (!name || !TIERS.includes(tier) || !(Math.abs(lat) <= 90 && Math.abs(lng) <= 180) || !s || !e || s > e || Number.isNaN(rf) || Number.isNaN(rt) || (rf == null) !== (rt == null)
    || rh.length > 6 || rh.some((h) => !(Number.isInteger(+h) && +h >= 0 && +h <= 23))) throw new HttpError(400, 'bad_partner');
  const warnings = await spotWarnings(env, lat, lng);
  if (warnings.length && b.confirm !== true) return { ok: false, warnings };
  const vals = [name, tier, lat, lng, s, e, b.active === false ? 0 : 1, rf, rt, rh.join(',') || null, text(b.coupon, 140), text(b.note, 300), at];
  if (b.id) await env.DB.prepare('update partners set name = ?, tier = ?, lat = ?, lng = ?, starts_on = ?, ends_on = ?, active = ?, rare_from = ?, rare_to = ?, raid_hours = ?, coupon = ?, note = ?, updated_at = ? where id = ?').bind(...vals, +(b.id as number)).run();
  else await env.DB.prepare('insert into partners (name, tier, lat, lng, starts_on, ends_on, active, rare_from, rare_to, raid_hours, coupon, note, updated_at, created_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(...vals, at).run();
  cache = null;
  return { ok: true, warnings };
}
// GET /v1/admin/partners/report?id&week=YYYY-MM-DD (Monday) [&csv=1] — different trackers a day at the shop, nothing personal
export async function partnerReport(env: Env, url: URL) {
  const id = +(url.searchParams.get('id') ?? 0), w = day(url.searchParams.get('week')) ?? bkkDay(Date.now() - ((new Date(Date.now() + 7 * 3600_000).getUTCDay() + 6) % 7) * 86_400_000);
  const p = await env.DB.prepare('select id, name, tier from partners where id = ?').bind(id).first<{ id: number; name: string; tier: string }>();
  if (!p) throw new HttpError(404, 'no_partner');
  const days = Array.from({ length: 7 }, (_, i) => new Date(Date.parse(w + 'T00:00:00Z') + i * 86_400_000).toISOString().slice(0, 10));
  const rows = (await env.DB.prepare('select day, n from partner_days where partner_id = ? and day between ? and ?').bind(id, days[0], days[6]).all<{ day: string; n: number }>()).results;
  const per = days.map((d) => ({ day: d, visitors: rows.find((r) => r.day === d)?.n ?? 0 }));
  const total = per.reduce((a, r) => a + r.visitors, 0);
  if (url.searchParams.get('csv') === '1') return new Response('﻿วัน,ผู้เล่นไม่ซ้ำที่ร้าน\n' + per.map((r) => `${r.day},${r.visitors}`).join('\n') + `\nรวม (คน-วัน),${total}\n`,
    { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="dinotrak-shop-${id}-${w}.csv"` } });
  return { partner: p, week: w, days: per, total, note: 'นับผู้เล่นที่เซิร์ฟเวอร์ยืนยันตำแหน่งสดใกล้ร้าน 1 ครั้งต่อคนต่อวัน · ไม่มีข้อมูลส่วนตัว' };
}

/** a running shop as a "site" for rifts.ts / stations (the same shape as a fossil site) */
export const asSite = (p: Partner) => ({ id: 'shop:' + p.id, name: p.name, kind: 'shop', lat: p.lat, lng: p.lng, c9: '', star: 0, special: 0, formation: null,
  partner: { id: p.id, tier: p.tier, rare_from: p.rare_from, rare_to: p.rare_to, raid_hours: raidHours(p) } });
