// #dino-partner-portal (Kelvin 27 ต.ค. 2569 06:00 · decisions by KOOL, repo rrevx docs/handover-dino.md) — DT-146…149
// A partner shop's own back office at dinotrak.com/partner: no new passwords — an admin makes a one-time invite code
// (8 characters, 7 days, only its hash kept) → the shop owner signs in with Google (the game's own sign-in) and enters it.
// ≤ 3 accounts a shop, adults (20+) only, the server checks the link on every request. Shops see numbers only: different
// trackers a day (partner_days), when they came (partner_hours, an hour with fewer than 3 shows "<3"), their package and the
// rare/raid hours + coupon an admin set. View only in round one; an expired package stays visible for 90 days.
import type { Env } from './env';
import { HttpError } from './env';
import { profile } from './social';

export const PORTAL = { users: 3, inviteDays: 7, afterDays: 90, k: 3 };
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const bkkDay = (t: number) => new Date(t + 7 * 3600_000).toISOString().slice(0, 10);
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);
async function sha(code: string) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code.toUpperCase())));
  return [...h].map((b) => b.toString(16).padStart(2, '0')).join('');
}
interface Shop { id: number; name: string; tier: string; starts_on: string; ends_on: string; active: number; rare_from: number | null; rare_to: number | null; raid_hours: string | null; coupon: string | null }

// ── admin (called from partnersAdmin) ──
export async function portalInvite(env: Env, id: number) {
  const p = await env.DB.prepare('select id from partners where id = ?').bind(id).first();
  if (!p) throw new HttpError(404, 'no_partner');
  const a = crypto.getRandomValues(new Uint8Array(8)), code = [...a].map((x) => ALPHA[x % ALPHA.length]).join('');
  const expires = Date.now() + PORTAL.inviteDays * 86_400_000;
  await env.DB.prepare('insert into partner_invites (code_hash, partner_id, created_at, expires_at) values (?, ?, ?, ?)').bind(await sha(code), id, new Date().toISOString(), expires).run();
  return { ok: true, code, expires_at: expires };
}
// admins see the linked accounts (8-character id + the full id as the key to remove exactly that one)
export async function portalRevoke(env: Env, id: number, who: string) {
  const r = await env.DB.prepare('delete from partner_users where partner_id = ? and player_id = ?').bind(id, who).run();
  return { ok: true, removed: r.meta.changes ?? 0 };
}
export async function portalUsers(env: Env) {
  return (await env.DB.prepare('select partner_id, player_id as key, substr(player_id, 1, 8) as player, added_at from partner_users order by added_at').all<{ partner_id: number; key: string; player: string; added_at: string }>()).results;
}

// ── shop accounts ──
async function adultOnly(env: Env, me: string) { const p = await profile(env, me); if (p.age_band !== '20p') throw new HttpError(403, 'adults_only'); }
// POST /v1/partner/join {code}
export async function portalJoin(env: Env, req: Request, me: string) {
  await adultOnly(env, me);
  let b: { code?: unknown }; try { b = await req.json(); } catch { throw new HttpError(400, 'bad_json'); }
  const code = typeof b.code === 'string' ? b.code.trim().toUpperCase().replace(/[\s-]/g, '') : '';
  if (!/^[A-Z2-9]{8}$/.test(code)) throw new HttpError(400, 'bad_code');
  const inv = await env.DB.prepare('select partner_id, expires_at, used_at from partner_invites where code_hash = ?').bind(await sha(code)).first<{ partner_id: number; expires_at: number; used_at: string | null }>();
  if (!inv) throw new HttpError(404, 'bad_code');
  if (inv.used_at) throw new HttpError(409, 'code_used');
  if (inv.expires_at < Date.now()) throw new HttpError(410, 'code_expired');
  const has = await env.DB.prepare('select 1 as x from partner_users where partner_id = ? and player_id = ?').bind(inv.partner_id, me).first();
  if (!has) {
    const n = await env.DB.prepare('select count(*) as n from partner_users where partner_id = ?').bind(inv.partner_id).first<{ n: number }>();
    if ((n?.n ?? 0) >= PORTAL.users) throw new HttpError(409, 'shop_full');
  }
  // the code is spent first (only one request can win it), then the link is made
  const r = await env.DB.prepare('update partner_invites set used_at = ?, used_by = ? where code_hash = ? and used_at is null').bind(new Date().toISOString(), me.slice(0, 8), await sha(code)).run();
  if (!r.meta.changes) throw new HttpError(409, 'code_used');
  if (!has) await env.DB.prepare('insert or ignore into partner_users (partner_id, player_id, added_at) values (?, ?, ?)').bind(inv.partner_id, me, new Date().toISOString()).run();
  return { ok: true, partner_id: inv.partner_id };
}
const viewable = (s: Shop, today: string) => today <= addDays(s.ends_on, PORTAL.afterDays);
function shopOut(s: Shop, today: string) {
  const left = Math.round((Date.parse(s.ends_on + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86_400_000);
  return { id: s.id, name: s.name, tier: s.tier, starts_on: s.starts_on, ends_on: s.ends_on, days_left: Math.max(0, left), expired: left < 0, active: !!s.active };
}
// GET /v1/partner/mine — the shops this account may see
export async function portalMine(env: Env, me: string) {
  await adultOnly(env, me);
  const today = bkkDay(Date.now());
  const rows = (await env.DB.prepare('select p.* from partner_users u join partners p on p.id = u.partner_id where u.player_id = ? order by p.name').bind(me).all<Shop>()).results;
  return { shops: rows.filter((s) => viewable(s, today)).map((s) => shopOut(s, today)) };
}
// GET /v1/partner/report?id[&csv=1] — this shop only (checked here every time)
export async function portalReport(env: Env, url: URL, me: string) {
  await adultOnly(env, me);
  const id = +(url.searchParams.get('id') ?? 0), today = bkkDay(Date.now());
  const s = await env.DB.prepare('select p.* from partner_users u join partners p on p.id = u.partner_id where u.player_id = ? and p.id = ?').bind(me, id).first<Shop>();
  if (!s) throw new HttpError(403, 'not_your_shop');
  if (!viewable(s, today)) throw new HttpError(410, 'package_over');
  const end = today < s.ends_on ? today : s.ends_on, from30 = addDays(end, -29);
  const days = (await env.DB.prepare('select day, n from partner_days where partner_id = ? and day >= ? and day <= ? order by day').bind(id, s.starts_on, end).all<{ day: string; n: number }>()).results;
  const sum = (a: string, b: string) => days.filter((d) => d.day >= a && d.day <= b).reduce((x, d) => x + d.n, 0);
  const daily: { day: string; n: number }[] = [];
  for (let d = from30 < s.starts_on ? s.starts_on : from30; d <= end; d = addDays(d, 1)) daily.push({ day: d, n: days.find((x) => x.day === d)?.n ?? 0 });
  const hrs = (await env.DB.prepare('select hour, sum(n) as n from partner_hours where partner_id = ? and day >= ? and day <= ? group by hour').bind(id, from30, end).all<{ hour: number; n: number }>()).results;
  const hours = Array.from({ length: 24 }, (_, h) => { const n = hrs.find((x) => x.hour === h)?.n ?? 0; return { hour: h, n: n > 0 && n < PORTAL.k ? null : n }; }); // fewer than 3 = "<3"
  const out = {
    shop: shopOut(s, today),
    counts: { today: sum(today, today), d7: sum(addDays(end, -6), end), d30: sum(from30, end), package: sum(s.starts_on, end) },
    week: { this: sum(addDays(end, -6), end), last: sum(addDays(end, -13), addDays(end, -7)) },
    daily, hours,
    setup: { rare_from: s.rare_from, rare_to: s.rare_to, raid_hours: s.raid_hours, coupon: s.coupon },
    note: 'นับผู้เล่นที่เซิร์ฟเวอร์ยืนยันตำแหน่งสดใกล้ร้าน 1 ครั้งต่อคนต่อวัน (คน-วัน) · ตัวเลขรวมเท่านั้น ไม่มีข้อมูลส่วนตัวของผู้เล่น · ชั่วโมงที่มีน้อยกว่า 3 คนแสดง "<3"',
  };
  if (url.searchParams.get('csv') === '1') {
    const csv = '﻿วัน,ผู้เล่นไม่ซ้ำที่ร้าน\n' + daily.map((d) => `${d.day},${d.n}`).join('\n') + '\n\nชั่วโมง (เวลาไทย) 30 วันล่าสุด,คน\n'
      + hours.map((h) => `${String(h.hour).padStart(2, '0')}:00,${h.n == null ? '<3' : h.n}`).join('\n') + '\n';
    return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="dinotrak-shop-${id}-${end}.csv"` } });
  }
  return out;
}
