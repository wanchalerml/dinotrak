// P5 (DT-52/53): the numbers page — who played each Bangkok day, retention (D1/D7 of each day's new trackers),
// crash-free sessions (uncaught page errors), revenue, and the game's Cloudflare usage with a cost estimate.
// Only Supabase user ids in ADMIN_IDS may read it. Nothing here has a position or a name.
import type { Env } from './env';
import { HttpError } from './env';
import { cellToBoundary, cellToLatLng, cellToParent } from 'h3-js';
import { bucket } from './visits';

export const bkkDay = (t: number) => new Date(t + 7 * 3600_000).toISOString().slice(0, 10);
const okSid = (v: string | null) => (v && /^[\w-]{8,64}$/.test(v) ? v : null);
const okApp = (v: string | null) => (v && /^[\w.-]{2,80}$/.test(v) ? v : 'web');

/** one page load: the tracker was active today (D1/D7) + a session (crash-free) — called from GET /v1/me */
export function seen(env: Env, req: Request, player: string, now = Date.now()) {
  const day = bkkDay(now), sid = okSid(req.headers.get('x-dt-sid'));
  const q = [env.DB.prepare('insert or ignore into active_days (player_id, day) values (?, ?)').bind(player, day)];
  if (sid) q.push(env.DB.prepare('insert or ignore into sessions (sid, day, player_id, app, at) values (?, ?, ?, ?, ?)').bind(sid, day, player, okApp(req.headers.get('x-dt-app')), new Date(now).toISOString()));
  return q;
}

// POST /v1/client-error {sid, app, msg, src} — no login (errors happen before it too) · at most ERRORS_PER_DAY rows a day
const ERRORS_PER_DAY = 3000;
let errDay = '', errCount = -1;
export async function clientError(env: Env, req: Request) {
  let b: { sid?: unknown; app?: unknown; msg?: unknown; src?: unknown };
  try { b = await req.json(); } catch { throw new HttpError(400, 'bad_json'); }
  const msg = typeof b.msg === 'string' ? b.msg.slice(0, 300) : '';
  if (!msg) throw new HttpError(400, 'no_message');
  const now = Date.now(), day = bkkDay(now);
  if (errDay !== day || errCount < 0) {
    errDay = day;
    errCount = (await env.DB.prepare('select count(*) as n from client_errors where day = ?').bind(day).first<{ n: number }>())?.n ?? 0;
  }
  if (errCount >= ERRORS_PER_DAY) return { ok: true, stored: false };
  errCount++;
  // only file:line of our own scripts — never a full URL with a query (it could hold a session id)
  // #dino-ads-fix: "/dino.js?v=hash:120:15" → "/dino.js:120:15" (the old rule cut from "?" and lost the line number)
  const src = typeof b.src === 'string' ? b.src.replace(/^https?:\/\/[^/]+/, '').replace(/[?#][^:]*(?=(:\d+)+$)|[?#].*$/, '').slice(0, 120) : null;
  await env.DB.prepare('insert into client_errors (day, at, sid, app, msg, src) values (?, ?, ?, ?, ?, ?)')
    .bind(day, new Date(now).toISOString(), okSid(typeof b.sid === 'string' ? b.sid : null), okApp(typeof b.app === 'string' ? b.app : null), msg, src).run();
  return { ok: true, stored: true };
}

export function isAdmin(env: Env, id: string) { return (env.ADMIN_IDS ?? '').split(',').map((s) => s.trim()).filter(Boolean).includes(id); }

// Cloudflare list prices beyond what the plan includes (Workers Paid, Oct 2026: developers.cloudflare.com pricing pages).
// The included amounts are shared with rrevx.com, so this is the cost if the game were all over the free allowance.
export const PRICE_USD = { worker_req: 0.30 / 1e6, do_req: 0.15 / 1e6, do_gbs: 12.50 / 1e6, d1_read: 0.001 / 1e6, d1_write: 1.00 / 1e6 };

type Row = Record<string, number | string | null>;
function mergeSources(rows: Row[]): Row[] {
  const m = new Map<string, Row>();
  for (const r of rows) {
    const k = bucket(r.source as string), o = m.get(k) ?? { source: k };
    for (const [f, v] of Object.entries(r)) if (typeof v === 'number') o[f] = ((o[f] as number) ?? 0) + v;
    m.set(k, o);
  }
  return [...m.values()].sort((a, b) => (b.n as number) - (a.n as number));
}
export async function stats(env: Env, url: URL) {
  const days = Math.min(90, Math.max(7, Math.floor(+(url.searchParams.get('days') ?? 30)) || 30));
  const now = Date.now(), to = bkkDay(now), from = bkkDay(now - (days - 1) * 86_400_000);
  const all = <T = Row>(sql: string, ...v: unknown[]) => env.DB.prepare(sql).bind(...v).all<T>().then((r) => r.results);
  const one = <T = Row>(sql: string, ...v: unknown[]) => env.DB.prepare(sql).bind(...v).first<T>();
  const [dau, fresh, sess, crash, caught, rev, refunds, d1, d7, usage, totals, bands, mau, wau, errs, sources, tut, fb] = await Promise.all([
    all("select day, count(*) as n from active_days where day between ? and ? group by day", from, to),
    all("select date(created_at, '+7 hours') as day, count(*) as n from players where date(created_at, '+7 hours') between ? and ? group by 1", from, to),
    all("select day, count(*) as n from sessions where day between ? and ? group by day", from, to),
    // "Script error." with no file = a cross-origin script that is not ours (Google sign-in, a chat app's in-app browser
    // injecting its own code) — browsers hide its details; still listed below, not counted against crash-free (แผนด่วน 25 ต.ค.)
    all("select day, count(distinct sid) as n from client_errors where day between ? and ? and sid is not null and not (msg like 'Script error%' and coalesce(src, '') in ('', ':0')) group by day", from, to),
    all("select date(caught_at, '+7 hours') as day, count(*) as n from captures where date(caught_at, '+7 hours') between ? and ? group by 1", from, to),
    all("select date(paid_at, '+7 hours') as day, count(*) as n, sum(amount_satang) as satang, count(distinct player_id) as buyers from purchases where status in ('paid', 'refunded') and date(paid_at, '+7 hours') between ? and ? group by 1", from, to),
    all("select date(refunded_at, '+7 hours') as day, count(*) as n, sum(amount_satang) as satang from purchases where status = 'refunded' and date(refunded_at, '+7 hours') between ? and ? group by 1", from, to),
    // D1 / D7 retention of each day's new trackers (still in the game: a deleted tracker leaves no row)
    all("select date(p.created_at, '+7 hours') as day, count(*) as n, sum(exists (select 1 from active_days a where a.player_id = p.id and a.day = date(p.created_at, '+7 hours', '+1 day'))) as back from players p where date(p.created_at, '+7 hours') between ? and ? group by 1", from, to),
    all("select date(p.created_at, '+7 hours') as day, count(*) as n, sum(exists (select 1 from active_days a where a.player_id = p.id and a.day = date(p.created_at, '+7 hours', '+7 day'))) as back from players p where date(p.created_at, '+7 hours') between ? and ? group by 1", from, to),
    all('select * from usage_daily where day between ? and ? order by day', from, to),
    one("select count(*) as players, sum(consent_at is not null) as consented, (select count(distinct player_id) from purchases where status = 'paid') as payers, (select coalesce(sum(amount_satang), 0) from purchases where status = 'paid') as revenue_satang, (select count(*) from captures) as captures, (select count(*) from reports where status = 'open') as reports_open, (select count(*) from closed_cells) as closed_cells from players"),
    all("select coalesce(age_band, 'none') as band, count(*) as n from players group by 1"),
    one('select count(distinct player_id) as n from active_days where day > ?', bkkDay(now - 30 * 86_400_000)),
    one('select count(distinct player_id) as n from active_days where day > ?', bkkDay(now - 7 * 86_400_000)),
    all('select msg, src, count(*) as n, max(at) as last_at from client_errors where day between ? and ? group by msg, src order by n desc limit 10', from, to),
    // P8 (DT-84/85): where new trackers came from → consent, tutorial done, D1, D7 · where the tutorial stops
    all(`select coalesce(json_extract(p.src, '$.source'), 'unknown') || case when json_extract(p.src, '$.medium') = 'paid' then '_paid' else '' end as source, count(*) as n, sum(p.consent_at is not null) as consented, sum(p.tut = 5) as tut_done,
      sum(exists (select 1 from active_days a where a.player_id = p.id and a.day = date(p.created_at, '+7 hours', '+1 day'))) as d1,
      sum(exists (select 1 from active_days a where a.player_id = p.id and a.day = date(p.created_at, '+7 hours', '+7 day'))) as d7
      from players p where date(p.created_at, '+7 hours') between ? and ? group by 1 order by n desc`, from, to),
    all("select tut as step, count(*) as n from players where date(created_at, '+7 hours') between ? and ? group by tut order by tut", from, to),
    one("select sum(status = 'new') as new, count(*) as total from feedback"),
  ]);
  const by = (rows: Row[], k = 'n') => Object.fromEntries(rows.map((r) => [r.day as string, r[k] as number]));
  const m = { dau: by(dau), fresh: by(fresh), sess: by(sess), crash: by(crash), caught: by(caught), rev: by(rev, 'satang'), buyers: by(rev, 'buyers'), refunds: by(refunds, 'satang'),
    d1n: by(d1), d1b: by(d1, 'back'), d7n: by(d7), d7b: by(d7, 'back') };
  const list: Row[] = [];
  const weekAgo = bkkDay(now - 7 * 86_400_000);
  for (let t = Date.parse(from + 'T12:00:00Z'), day = from; day <= to; t += 86_400_000, day = new Date(t).toISOString().slice(0, 10)) {
    const s = m.sess[day] ?? 0, c = m.crash[day] ?? 0;
    // a cohort's D1 is known once the next day has started, its D7 a week later
    const d1Known = day < to, d7Known = day <= weekAgo;
    list.push({ day, dau: m.dau[day] ?? 0, new: m.fresh[day] ?? 0, sessions: s, crash_free: s ? Math.round((1 - c / s) * 10000) / 10000 : null,
      captures: m.caught[day] ?? 0, revenue_satang: m.rev[day] ?? 0, buyers: m.buyers[day] ?? 0, refunds_satang: m.refunds[day] ?? 0,
      d1: d1Known && m.d1n[day] ? Math.round((m.d1b[day] ?? 0) / m.d1n[day] * 1000) / 1000 : null,
      d7: d7Known && m.d7n[day] ? Math.round((m.d7b[day] ?? 0) / m.d7n[day] * 1000) / 1000 : null });
  }
  // the last 7 days of Cloudflare usage → a month, at list price beyond the included allowance
  const recent = (usage as Row[]).slice(-7), usd = +(env.USD_THB ?? 33);
  const sum = (k: keyof typeof PRICE_USD) => recent.reduce((a, r) => a + (+(r[k] ?? 0) || 0), 0);
  const monthUsd = recent.length ? (Object.keys(PRICE_USD) as (keyof typeof PRICE_USD)[]).reduce((a, k) => a + sum(k) * PRICE_USD[k], 0) * 30 / recent.length : null;
  const mauN = (mau as Row | null)?.n as number ?? 0;
  const cohort = (n: Record<string, number>, b: Record<string, number>, known: (d: string) => boolean) => {
    const ds = Object.keys(n).filter(known), tn = ds.reduce((a, d) => a + n[d], 0);
    return tn ? Math.round(ds.reduce((a, d) => a + (b[d] ?? 0), 0) / tn * 1000) / 1000 : null;
  };
  const sTot = list.reduce((a, r) => a + (r.sessions as number), 0), cTot = Object.values(m.crash).reduce((a, n) => a + n, 0);
  return {
    from, to, days: list.reverse(), usage,
    totals: { ...(totals as Row), mau: mauN, wau: (wau as Row | null)?.n ?? 0, age_bands: Object.fromEntries((bands as Row[]).map((r) => [r.band, r.n])),
      d1: cohort(m.d1n, m.d1b, (d) => d < to), d7: cohort(m.d7n, m.d7b, (d) => d <= weekAgo),
      crash_free: sTot ? Math.round((1 - cTot / sTot) * 10000) / 10000 : null },
    cost: { usd_thb: usd, prices_usd: PRICE_USD, month_usd: monthUsd === null ? null : Math.round(monthUsd * 100) / 100,
      month_thb: monthUsd === null ? null : Math.round(monthUsd * usd * 100) / 100,
      per_mau_thb: monthUsd === null || !mauN ? null : Math.round(monthUsd * usd / mauN * 1000) / 1000 },
    errors: errs,
    // แผนด่วน 25 ต.ค. "/stats แยกแหล่งตาม utm": spellings grouped (fb → facebook, friend → ref …) — raw values stay in campaign rows
    sources: mergeSources(sources as Row[]), ad_spend: await adSpendOf(env), tutorial: tut, feedback: fb,
    shop: { open: (await env.DB.prepare("select value from config where key = 'shop_open'").first<{ value: string }>())?.value ?? null, target: 1000, wau: (wau as Row | null)?.n ?? 0 },
    targets: { d7: 0.15, crash_free: 0.995 },
  };
}

// P9 (DT-97): GET /v1/admin/heat?days=30&kind=all|new — where trackers played (tracker-days per area), for the map heatmap.
// An area shows only with ≥ HEAT_K counts; smaller ones join their ~250 km² parent, then the ~12,000 km² one; still smaller = only in the total.
export const HEAT_K = 3;
export async function heat(env: Env, url: URL) {
  const days = Math.min(90, Math.max(1, Math.floor(+(url.searchParams.get('days') ?? 30)) || 30)), kind = url.searchParams.get('kind') === 'new' ? 'new' : 'all';
  const now = Date.now(), to = bkkDay(now), from = bkkDay(now - (days - 1) * 86_400_000);
  const { results } = await env.DB.prepare('select cell, sum(n) as n, sum(n_new) as nn from heat where day between ? and ? group by cell').bind(from, to).all<{ cell: string; n: number; nn: number }>();
  const cells: { lat: number; lng: number; n: number; res: number; ring: number[][] }[] = [], parents = new Map<string, number>();
  let total = 0, hidden = 0;
  // ring = the area's outline [lng, lat] (GeoJSON, closed): a folded area is drawn as the whole area, not as a dot at its centre
  // (Kelvin 24 ต.ค. "Heatmap ขึ้นผิดที่": a dot in the middle of a ~12,000 km² area looked like a real spot in another district)
  const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
  const add = (cell: string, n: number, res: number) => {
    const [lat, lng] = cellToLatLng(cell), ring = cellToBoundary(cell, true).map(([x, y]) => [r4(x), r4(y)]);
    cells.push({ lat: r4(lat), lng: r4(lng), n, res, ring });
  };
  for (const r of results) {
    const v = kind === 'new' ? r.nn : r.n; if (!v) continue; total += v;
    if (v >= HEAT_K) add(r.cell, v, 7); else { const p = cellToParent(r.cell, 5); parents.set(p, (parents.get(p) ?? 0) + v); }
  }
  // still < K: one more fold to the ~12,000 km² area (about a province) — early on, when few play, the map still shows something
  const regions = new Map<string, number>();
  for (const [p, v] of parents) if (v >= HEAT_K) add(p, v, 5); else { const g = cellToParent(p, 3); regions.set(g, (regions.get(g) ?? 0) + v); }
  for (const [g, v] of regions) if (v >= HEAT_K) add(g, v, 3); else hidden += v;
  cells.sort((a, b) => b.n - a.n);
  return { from, to, days, kind, k: HEAT_K, total, hidden, cells };
}

// งบโฆษณา 26–28 ต.ค. (DT-153): ยอดใช้จ่ายต่อช่องที่แอดมินกรอกเอง (บาท รวม VAT) → หน้าตัวเลขคิด "ค่าต่อ 1 คนที่เข้าระบบ"
// config ad_spend = {"tiktok_paid": 300, ...} · POST /v1/admin/adspend {source, baht} (baht 0 = ลบ)
export async function adSpendOf(env: Env): Promise<Record<string, number>> {
  const r = await env.DB.prepare("select value from config where key = 'ad_spend'").first<{ value: string }>();
  try { return r ? JSON.parse(r.value) : {}; } catch { return {}; }
}
export async function adSpend(env: Env, req: Request) {
  let b: { source?: unknown; baht?: unknown }; try { b = await req.json(); } catch { throw new HttpError(400, 'bad_json'); }
  const src = typeof b.source === 'string' ? bucket(b.source) : '', baht = typeof b.baht === 'number' ? Math.round(b.baht * 100) / 100 : NaN;
  if (!src || !(baht >= 0 && baht <= 1_000_000)) throw new HttpError(400, 'bad_spend');
  const m = await adSpendOf(env); if (baht) m[src] = baht; else delete m[src];
  await env.DB.prepare("insert or replace into config (key, value) values ('ad_spend', ?)").bind(JSON.stringify(m)).run();
  return { ad_spend: m };
}
