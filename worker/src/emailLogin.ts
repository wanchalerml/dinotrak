// #dino-inapp-login (Kelvin 27 ต.ค. 2569 18:23) — DT-166: in-app browsers (Facebook, Instagram, TikTok, LINE, Messenger) cannot
// sign in with Google, so the page offers a one-time 6-digit code by email there (and when Google's button cannot load).
// · The same email = the same player as Google sign-in with that address (account_links, keyed hash — no email stored).
// · Age band, consent and the kids' rules are asked after sign-in exactly as for Google (server side, per player).
// · Off without RESEND_API_KEY (Kelvin adds it, docs/HANDOVER.md Cowork #dino-email-key) or config email_login = off.
import { authCount, emailMac, issue } from './auth';
import { type Env, HttpError } from './env';
import { bkkDay } from './stats';

const CODE_MS = 10 * 60_000, GAP_MS = 60_000, PER_DAY = 5, PER_IP_HOUR = 10, TRIES = 5;
const EMAIL = /^[^\s@<>()[\]\\,;:"]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const enc = new TextEncoder();

async function on(env: Env) {
  if (!env.RESEND_API_KEY) return false;
  const c = await env.DB.prepare("select value from config where key = 'email_login'").first<{ value: string }>().catch(() => null);
  return (c?.value ?? 'on') !== 'off';
}
/** GET /v1/auth/methods — which sign-in ways this server offers (the page hides what is not there) */
export async function methods(env: Env) { return { google: true, email: await on(env) }; }

const clean = (v: unknown) => (typeof v === 'string' ? v.trim().toLowerCase() : '');
async function mac(env: Env, what: string) { return (await emailMac(env, what)); } // the same keyed hash family as account_links
async function codeMac(env: Env, em: string, code: string) { return mac(env, `code:${em}:${code}`); }

/** POST /v1/auth/email/start {email, lang} → a code by email · one a minute, 5 a day for an address, 10 an hour from one network */
export async function emailStart(env: Env, req: Request) {
  if (!(await on(env))) throw new HttpError(503, 'email_off');
  let b: { email?: unknown; lang?: unknown };
  try { b = await req.json(); } catch { throw new HttpError(400, 'bad_json'); }
  const email = clean(b.email);
  if (email.length > 254 || !EMAIL.test(email)) throw new HttpError(400, 'bad_email');
  const now = Date.now(), day = bkkDay(now), hour = new Date(now).toISOString().slice(0, 13);
  const ipk = await mac(env, 'ip:' + (req.headers.get('CF-Connecting-IP') ?? '') + ':' + hour);
  const ipn = await env.DB.prepare('select n from email_sends where k = ? and hour = ?').bind(ipk, hour).first<{ n: number }>();
  if ((ipn?.n ?? 0) >= PER_IP_HOUR) throw new HttpError(429, 'too_many');
  const em = await emailMac(env, email);
  const old = await env.DB.prepare('select sent_at, day, sent_today from email_codes where email_mac = ?').bind(em).first<{ sent_at: number; day: string; sent_today: number }>();
  if (old && now - old.sent_at < GAP_MS) throw new HttpError(429, 'wait_a_minute');
  const today = old && old.day === day ? old.sent_today : 0;
  if (today >= PER_DAY) throw new HttpError(429, 'too_many');
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
  await env.DB.batch([
    env.DB.prepare('insert into email_codes (email_mac, code_mac, exp, tries, sent_at, day, sent_today) values (?, ?, ?, 0, ?, ?, ?) on conflict (email_mac) do update set code_mac = excluded.code_mac, exp = excluded.exp, tries = 0, sent_at = excluded.sent_at, day = excluded.day, sent_today = excluded.sent_today')
      .bind(em, await codeMac(env, em, code), now + CODE_MS, now, day, today + 1),
    env.DB.prepare('insert into email_sends (k, hour, n) values (?, ?, 1) on conflict (k, hour) do update set n = n + 1').bind(ipk, hour),
    env.DB.prepare('delete from email_sends where hour < ?').bind(new Date(now - 86_400_000).toISOString().slice(0, 13)),
  ]);
  const lang = b.lang === 'en' || b.lang === 'lo' ? b.lang : 'th';
  const T = {
    th: { s: `รหัสเข้าเกม DinoTrak: ${code}`, h: 'รหัสเข้าสู่ระบบ DinoTrak ของคุณ', p: 'ใช้ได้ 10 นาที · ถ้าคุณไม่ได้ขอรหัสนี้ ไม่ต้องทำอะไร' },
    en: { s: `DinoTrak sign-in code: ${code}`, h: 'Your DinoTrak sign-in code', p: 'Valid for 10 minutes · if you did not ask for it, ignore this email' },
    lo: { s: `ລະຫັດເຂົ້າເກມ DinoTrak: ${code}`, h: 'ລະຫັດເຂົ້າສູ່ລະບົບ DinoTrak ຂອງທ່ານ', p: 'ໃຊ້ໄດ້ 10 ນາທີ · ຖ້າທ່ານບໍ່ໄດ້ຂໍ ບໍ່ຕ້ອງເຮັດຫຍັງ' },
  }[lang];
  const html = `<div style="font-family:sans-serif;max-width:420px;margin:auto;padding:16px"><h2 style="margin:0 0 8px">🦖 ${T.h}</h2><p style="font-size:34px;letter-spacing:8px;font-weight:700;margin:12px 0">${code}</p><p style="color:#555">${T.p}</p><p style="color:#999;font-size:12px">AaiixZ : DinoTrak · https://dinotrak.com</p></div>`;
  const r = await fetch(env.RESEND_URL || 'https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM || 'DinoTrak <login@dinotrak.com>', to: [email], subject: T.s, html, text: `${T.h}: ${code}\n${T.p}` }),
  }).catch(() => null);
  if (!r || !r.ok) { await authCount(env, req, 'email', 'send_failed'); throw new HttpError(502, 'email_send_failed'); }
  await authCount(env, req, 'email', 'sent');
  return { ok: true, sent: true, wait_s: GAP_MS / 1000 };
}

/** POST /v1/auth/email/verify {email, code} → the game's session (the same player as Google with this email, else a new one) */
export async function emailVerify(env: Env, req: Request) {
  if (!(await on(env))) throw new HttpError(503, 'email_off');
  let b: { email?: unknown; code?: unknown };
  try { b = await req.json(); } catch { throw new HttpError(400, 'bad_json'); }
  const email = clean(b.email), code = typeof b.code === 'string' ? b.code.replace(/\D/g, '') : '';
  if (!EMAIL.test(email) || code.length !== 6) throw new HttpError(400, 'bad_code');
  const em = await emailMac(env, email), now = Date.now();
  const row = await env.DB.prepare('select code_mac, exp, tries from email_codes where email_mac = ?').bind(em).first<{ code_mac: string; exp: number; tries: number }>();
  if (!row || row.exp < now) throw new HttpError(400, 'code_expired');
  if (row.tries >= TRIES) throw new HttpError(429, 'code_tries');
  const want = await codeMac(env, em, code), a = enc.encode(want), z = enc.encode(row.code_mac);
  let same = a.length === z.length; for (let i = 0; i < a.length && i < z.length; i++) same = same && a[i] === z[i];
  if (!same) { await env.DB.prepare('update email_codes set tries = tries + 1 where email_mac = ?').bind(em).run(); await authCount(env, req, 'email', 'bad_code'); throw new HttpError(400, 'bad_code'); }
  await env.DB.prepare('update email_codes set exp = 0 where email_mac = ?').bind(em).run(); // used once · the row stays so one-a-minute / 5-a-day still count
  let pid = (await env.DB.prepare("select player_id from accounts where provider = 'email' and sub = ?").bind(em).first<{ player_id: string }>())?.player_id;
  let linked = false;
  if (!pid) { pid = (await env.DB.prepare('select player_id from account_links where email_mac = ?').bind(em).first<{ player_id: string }>())?.player_id; linked = !!pid; }
  if (!pid) pid = crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare("insert or ignore into accounts (provider, sub, player_id, created_at) values ('email', ?, ?, ?)").bind(em, pid, new Date().toISOString()),
    env.DB.prepare('insert or ignore into account_links (email_mac, player_id, at) values (?, ?, ?)').bind(em, pid, new Date().toISOString()),
  ]);
  pid = (await env.DB.prepare("select player_id from accounts where provider = 'email' and sub = ?").bind(em).first<{ player_id: string }>())?.player_id ?? pid;
  await authCount(env, req, 'email', 'ok');
  return { ...(await issue(env, pid)), player_id: pid, email: null, linked_old: linked };
}
