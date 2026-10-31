// แผนด่วน 1,000 ผู้เล่น (25 ต.ค. 2569): visitors before sign-in, by source, and how far they get (DT-123/124).
// POST /v1/visit {step, source, campaign, ref, landing, refdom} — no login. A visitor = HMAC(IP + user agent) with a salt
// made for that Bangkok day and deleted the next day: no IP, cookie or account is kept, and days cannot be linked.
// GET /v1/admin/visitors?days=7 | hours=72 — admins only; any group of fewer than 3 visitors is not shown on its own.
import type { Env } from './env';
import { HttpError } from './env';
import { bkkDay } from './stats';

// #dino-android-login 26 ต.ค.: gtap = แตะปุ่ม Google (ก่อนหน้า start = ได้ token จาก Google แล้วเท่านั้น) · nogis = ปุ่มของ Google โหลดไม่ได้ ใช้แบบ redirect
export const STEPS = { open: 1, start: 2, login: 4, consent: 8, tutorial: 16, gtap: 32, nogis: 64, gstuck: 128, demo: 256, demowin: 512, outapp: 1024, emailcode: 2048, ready: 4096, stay: 8192 } as const; // DT-166: tapped "open in Chrome/Safari" / copied the link · asked for an email code
const tidy = (v: unknown, n = 40) => (typeof v === 'string' ? v.trim().toLowerCase().replace(/[^a-z0-9_.\-/]/g, '').slice(0, n) : '') || null;
/** utm_source spellings → one bucket (the numbers page groups by these) */
export function bucket(s: string | null | undefined): string {
  const x = (s ?? '').toLowerCase();
  if (x.endsWith('_paid')) return bucket(x.slice(0, -5)) + '_paid'; // โฆษณา (utm_medium=paid) แยกจากโพสต์ธรรมดา
  if (!x || x === 'direct' || x === 'unknown') return 'direct';
  if (/^(ref|friend|invite)/.test(x)) return 'ref';
  if (/line/.test(x)) return 'line';
  if (/^(fb|facebook|messenger)|facebook\.com$/.test(x)) return 'facebook';
  if (/^(ig|instagram)/.test(x)) return 'instagram';
  if (/tiktok/.test(x)) return 'tiktok';
  if (/^(yt|youtube)|youtu\.?be/.test(x)) return 'youtube';
  if (/google|bing|search/.test(x)) return 'search';
  if (/^pwa$/.test(x)) return 'app';
  return x.slice(0, 24);
}
/** utm_medium=paid → "<bucket>_paid" (งบโฆษณา 26–28 ต.ค.: หน้าตัวเลขแยกโฆษณาออกจากโพสต์) */
export const paidOf = (src: string, medium: unknown) => (medium === 'paid' && !src.endsWith('_paid') && src !== 'direct' ? src + '_paid' : src);
// real Android browsers that also say "Version/4.0 Chrome/" (not an app's built-in browser)
const REAL_BROWSER = /SamsungBrowser|MiuiBrowser|HuaweiBrowser|HeyTapBrowser|VivoBrowser|UCBrowser|OPR\/|Opera|EdgA|YaBrowser|Firefox|DuckDuckGo|Brave/i;
export function uaInfo(ua: string) {
  const ios = /iPhone|iPad|iPod/i.test(ua), android = /Android/i.test(ua);
  const app = /Line\//.test(ua) ? 'line' : /FBAN|FBAV|FB_IAB|Messenger/.test(ua) ? 'facebook' : /Instagram/.test(ua) ? 'instagram' : /TikTok|musical_ly|BytedanceWebview|trill_|aweme|ByteLocale|ByteFullLocale|TTWebView/i.test(ua) ? 'tiktok'
    : /MicroMessenger|; wv\)/.test(ua) || (/Android.*Version\/[\d.]+ (Mobile )?Chrome\//i.test(ua) && !REAL_BROWSER.test(ua)) ? 'other' : null; // #dino-ads-fix: + Android WebView signature
  return { device: ios || android || /Mobile/i.test(ua) ? 'mobile' : 'desktop', os: ios ? 'ios' : android ? 'android' : 'other', app };
}
const salts = new Map<string, CryptoKey>();
async function saltKey(env: Env, day: string): Promise<CryptoKey> {
  const k = salts.get(day); if (k) return k;
  const fresh = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
  await env.DB.prepare('insert or ignore into config (key, value) values (?, ?)').bind('visit_salt_' + day, fresh).run();
  const row = await env.DB.prepare('select value from config where key = ?').bind('visit_salt_' + day).first<{ value: string }>();
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(row!.value), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  if (salts.size === 0) await env.DB.prepare("delete from config where key like 'visit_salt_%' and key < ?").bind('visit_salt_' + bkkDay(Date.now() - 86_400_000)).run().catch(() => {});
  salts.clear(); salts.set(day, key);
  return key;
}
export async function visit(env: Env, req: Request) {
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { throw new HttpError(400, 'bad_json'); }
  const step = STEPS[b.step as keyof typeof STEPS];
  if (!step) throw new HttpError(400, 'bad_step');
  const now = Date.now(), day = bkkDay(now), hour = Math.floor(now / 3600_000 + 7) % 24;
  const ua = (req.headers.get('User-Agent') ?? '').slice(0, 300), ip = req.headers.get('CF-Connecting-IP') ?? '';
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', await saltKey(env, day), new TextEncoder().encode(ip + '|' + ua)));
  const vh = [...mac.slice(0, 8)].map((x) => x.toString(16).padStart(2, '0')).join('');
  const u = uaInfo(ua), refdom = tidy(b.refdom, 60), src = paidOf(bucket(tidy(b.source) ?? (b.ref ? 'ref' : null) ?? (u.app ? u.app : refdom)), b.medium);
  const fromApp = typeof b.iab === 'string' && /^(facebook|instagram|tiktok|line|other)$/.test(b.iab) && !u.app ? b.iab : null; // DT-166: came out of an in-app browser (the link carries iab=<app>)
  await env.DB.prepare(`insert into visits (day, vh, hour, source, campaign, refdom, landing, device, os, app, steps, opens, from_app) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    on conflict (day, vh) do update set steps = steps | excluded.steps, opens = opens + excluded.opens, from_app = coalesce(visits.from_app, excluded.from_app)`)
    .bind(day, vh, hour, src, tidy(b.campaign), refdom, tidy(b.landing, 60) ?? '/', u.device, u.os, u.app, step, step === 1 ? 1 : 0, fromApp).run();
  return { ok: true };
}

type Row = Record<string, string | number | null>;
const K = 3; // smallest group shown on its own
export async function visitors(env: Env, url: URL) {
  const now = Date.now(), hours = Math.min(96, Math.max(0, Math.floor(+(url.searchParams.get('hours') ?? 0)) || 0));
  const days = Math.min(30, Math.max(1, Math.floor(+(url.searchParams.get('days') ?? 7)) || 7));
  const from = bkkDay(now - (Math.max(days, Math.ceil(hours / 24) + 1) - 1) * 86_400_000);
  const all = (sql: string, ...v: unknown[]) => env.DB.prepare(sql).bind(...v).all<Row>().then((r) => r.results);
  const has = (bit: number) => `sum(steps & ${bit} > 0)`;
  const funnel = `count(*) as visitors, sum(opens) as opens, ${has(2)} as started, ${has(4)} as signed_in, ${has(8)} as agreed, ${has(16)} as tutorial`;
  const [byDay, bySource, byDevice, byApp, byHour, sources, landing, auth, tests] = await Promise.all([
    all(`select day, ${funnel} from visits where day >= ? group by day order by day desc`, from),
    all(`select source, ${funnel} from visits where day >= ? group by source order by visitors desc`, from),
    all(`select device, os, count(*) as visitors, ${has(32)} as tapped, ${has(64)} as nogis, ${has(128)} as stuck, ${has(256)} as demo, ${has(512)} as demowin, ${has(16)} as tutorial, ${has(2)} as started, ${has(4)} as signed_in, ${has(8)} as agreed from visits where day >= ? group by device, os order by visitors desc`, from),
    // DT-166: in-app browsers step by step (play the sample → won → tapped "open in Chrome/Safari" → asked an email code → signed in) + who came out to a real browser
    all(`select coalesce(app, case when from_app is not null then from_app || '>out' end, 'browser') as app, os, count(*) as visitors, ${has(4096)} as ready, ${has(8192)} as stay, ${has(256)} as demo, ${has(512)} as demowin, ${has(1024)} as outapp, ${has(2048)} as emailcode, ${has(4)} as signed_in, ${has(8)} as agreed, ${has(16)} as tutorial from visits where day >= ? group by 1, 2 order by visitors desc`, from),
    hours ? all(`select day, hour, group_concat(source) as srcs, count(*) as visitors, ${has(2)} as started, ${has(4)} as signed_in from visits where day >= ? group by day, hour order by day desc, hour desc`, from) : Promise.resolve([] as Row[]),
    all(`select source, campaign, refdom, count(*) as visitors from visits where day >= ? group by source, campaign, refdom order by visitors desc limit 30`, from),
    all(`select landing, count(*) as visitors from visits where day >= ? group by landing order by visitors desc limit 10`, from),
    all(`select os, app, via, result, sum(n) as n from auth_events where day >= ? group by os, app, via, result order by n desc`, from).catch(() => [] as Row[]),
    // #dino-inapp-fix: Kelvin's own test links (utm_source=test) — every row, never folded (it is the team testing, not players)
    all(`select coalesce(app, case when from_app is not null then from_app || '>out' end, 'browser') as app, os, campaign, count(*) as visitors, ${has(4096)} as ready, ${has(8192)} as stay, ${has(256)} as demo, ${has(512)} as demowin, ${has(1024)} as outapp, ${has(2048)} as emailcode, ${has(4)} as signed_in, ${has(8)} as agreed from visits where day >= ? and source = 'test' group by 1, 2, 3 order by visitors desc limit 40`, from),
  ]);
  // fewer than K → folded into "อื่น ๆ (< 3)" so a single person cannot be picked out
  const fold = (rows: Row[], key: string) => {
    const big = rows.filter((r) => (r.visitors as number) >= K), small = rows.filter((r) => (r.visitors as number) < K);
    if (!small.length) return big;
    const o: Row = { [key]: 'อื่น ๆ (กลุ่มละ < 3 คน)' };
    for (const r of small) for (const [k, v] of Object.entries(r)) if (typeof v === 'number') o[k] = ((o[k] as number) ?? 0) + v;
    return (o.visitors as number) >= K ? [...big, o] : big;
  };
  return { from, to: bkkDay(now), k: K, days: byDay, sources: fold(bySource, 'source'), devices: fold(byDevice, 'device'), apps: fold(byApp, 'app'),
    campaigns: fold(sources, 'source'), landing: fold(landing, 'landing'), auth, tests, // counts of sign-in results (no people in them)
    // per hour: totals (a count alone names nobody) + the sources that had ≥ K visitors that hour
    hours: hours ? byHour.filter((r) => Date.parse(`${r.day}T${String(r.hour).padStart(2, '0')}:00:00+07:00`) >= now - hours * 3600_000).map((r) => {
      const n: Record<string, number> = {}; String(r.srcs ?? '').split(',').filter(Boolean).forEach((x) => { n[x] = (n[x] ?? 0) + 1; });
      const { srcs, ...rest } = r; return { ...rest, sources: Object.fromEntries(Object.entries(n).filter(([, v]) => v >= K)) };
    }) : undefined };
}
