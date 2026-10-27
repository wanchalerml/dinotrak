// Who is calling (DT-02).
// · Since the split from rrevx (Kelvin 25 ต.ค., docs/SPLIT-PLAN.md option ง): Google Sign-In directly → POST /v1/auth/google →
//   the game's own session token "dt1.<payload>.<hmac>" (60 days, key in D1 config, never leaves the Worker)
// · During the move the old page (rrevx.com/dino) still sends its rrevx Supabase access token; we check it here instead of
//   asking Supabase on every request, and remember (keyed hash of) its Google email so the same person signing in with
//   Google on dinotrak.app gets the same player id (their log, bag, amber and friends).
// - ES256 (Supabase JWT signing keys): verified with the project's public JWKS, cached 10 minutes.
// - HS256 (legacy shared secret, no public key): fall back to GET /auth/v1/user, cached 60 s per token (as workers/maps-api does).
import { type Env, HttpError } from './env';
import { uaInfo } from './visits';
import { bkkDay } from './stats';

export interface User { id: string; email: string | null; via?: 'session' | 'supabase' }

interface Jwk { kid: string; kty: string; crv?: string; x?: string; y?: string; alg?: string }
let jwks: { at: number; keys: Map<string, CryptoKey> } | null = null;
const fallback = new Map<string, { at: number; user: User }>();
const JWKS_TTL = 600_000, FALLBACK_TTL = 60_000, SKEW = 30;

const b64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const json = (s: string) => JSON.parse(new TextDecoder().decode(b64u(s)));

async function keyFor(env: Env, kid: string): Promise<CryptoKey | null> {
  if (!jwks || Date.now() - jwks.at > JWKS_TTL || !jwks.keys.has(kid)) {
    const r = await fetch(`${env.SUPABASE_URL}/auth/v1/.well-known/jwks.json`, { cf: { cacheTtl: 600 } } as RequestInit);
    if (!r.ok) throw new HttpError(503, 'login_check_unavailable');
    const { keys } = await r.json<{ keys: Jwk[] }>();
    const map = new Map<string, CryptoKey>();
    for (const k of keys) {
      if (k.kty !== 'EC' || k.crv !== 'P-256') continue;
      map.set(k.kid, await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: k.x, y: k.y, ext: true } as JsonWebKey,
        { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']));
    }
    jwks = { at: Date.now(), keys: map };
  }
  return jwks.keys.get(kid) ?? null;
}

async function viaSupabase(env: Env, token: string): Promise<User> {
  const h = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))), (b) => b.toString(16).padStart(2, '0')).join('');
  const hit = fallback.get(h);
  if (hit && Date.now() - hit.at < FALLBACK_TTL) return hit.user;
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` } });
  if (r.status === 401 || r.status === 403) throw new HttpError(401, 'login_required');
  if (!r.ok) throw new HttpError(503, 'login_check_unavailable');
  const j = await r.json<{ id: string; email?: string | null }>();
  const user = { id: j.id, email: j.email ?? null };
  if (fallback.size > 2000) fallback.clear();
  fallback.set(h, { at: Date.now(), user });
  return user;
}

export async function userOf(env: Env, req: Request): Promise<User> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (token.startsWith('dt1.')) return sessionUser(env, token);
  const u = await supabaseUser(env, token);
  await linkEmail(env, u);
  return { ...u, via: 'supabase' };
}

async function supabaseUser(env: Env, token: string): Promise<User> {
  const parts = token.split('.');
  if (parts.length !== 3) throw new HttpError(401, 'login_required');
  let head: { alg?: string; kid?: string }, claims: { sub?: string; email?: string; exp?: number; iss?: string; aud?: string | string[]; role?: string };
  try { head = json(parts[0]); claims = json(parts[1]); } catch { throw new HttpError(401, 'login_required'); }

  if (head.alg === 'HS256') return viaSupabase(env, token);
  if (head.alg !== 'ES256' || !head.kid) throw new HttpError(401, 'login_required');
  const key = await keyFor(env, head.kid);
  if (!key) throw new HttpError(401, 'login_required');
  const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, b64u(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  const now = Math.floor(Date.now() / 1000);
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!ok || !claims.sub || !claims.exp || claims.exp + SKEW < now || claims.iss !== `${env.SUPABASE_URL}/auth/v1`
    || !aud.includes('authenticated') || claims.role !== 'authenticated') throw new HttpError(401, 'login_required');
  return { id: claims.sub, email: claims.email ?? null };
}

// ── the game's own session (dt1) ──
const SESSION_DAYS = 60;
const enc = new TextEncoder();
const b64uOf = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
let sKey: CryptoKey | null = null;
/** HMAC key for session tokens and email links: made once, kept in D1 config (no secret to set by hand) */
async function sessionKey(env: Env): Promise<CryptoKey> {
  if (sKey) return sKey;
  const fresh = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
  await env.DB.prepare("insert or ignore into config (key, value) values ('session_key', ?)").bind(fresh).run();
  const row = await env.DB.prepare("select value from config where key = 'session_key'").first<{ value: string }>();
  if (!row) throw new Error('session key missing');
  sKey = await crypto.subtle.importKey('raw', enc.encode(row.value), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  return sKey;
}
export async function issue(env: Env, pid: string) {
  const now = Math.floor(Date.now() / 1000), exp = now + SESSION_DAYS * 86400;
  const body = b64uOf(enc.encode(JSON.stringify({ p: pid, i: now, e: exp })));
  const sig = b64uOf(await crypto.subtle.sign('HMAC', await sessionKey(env), enc.encode('dt1.' + body)));
  return { token: `dt1.${body}.${sig}`, expires_at: exp };
}
async function sessionUser(env: Env, token: string): Promise<User> {
  const [, body, sig] = token.split('.');
  if (!body || !sig) throw new HttpError(401, 'login_required');
  let ok = false; try { ok = await crypto.subtle.verify('HMAC', await sessionKey(env), b64u(sig), enc.encode('dt1.' + body)); } catch { ok = false; }
  if (!ok) throw new HttpError(401, 'login_required');
  let c: { p?: string; e?: number };
  try { c = json(body); } catch { throw new HttpError(401, 'login_required'); }
  if (!c.p || !c.e || c.e < Math.floor(Date.now() / 1000)) throw new HttpError(401, 'login_required');
  return { id: c.p, email: null, via: 'session' };
}
export async function emailMac(env: Env, email: string) {
  return b64uOf(await crypto.subtle.sign('HMAC', await sessionKey(env), enc.encode('email:' + email.trim().toLowerCase())));
}
const linked = new Set<string>();
/** "delete game data": the email link goes too (the row is deleted in wipe) — a later visit to the old page may link again */
export function forgetLink(pid: string) { linked.delete(pid); }
/** during the move: a Supabase login (rrevx.com/dino) remembers "this Google email = this player" (keyed hash, no email stored) */
async function linkEmail(env: Env, u: User) {
  if (!u.email || linked.has(u.id)) return;
  try {
    await env.DB.prepare('insert or ignore into account_links (email_mac, player_id, at) values (?, ?, ?)').bind(await emailMac(env, u.email), u.id, new Date().toISOString()).run();
    if (linked.size > 5000) linked.clear();
    linked.add(u.id);
  } catch { /* the table may not exist yet on an old database — never block the game */ }
}

// ── Google ID token (RS256, Google's public keys) ──
interface RsaJwk { kid: string; kty: string; n: string; e: string }
let gjwks: { at: number; keys: Map<string, CryptoKey> } | null = null;
async function googleKey(env: Env, kid: string): Promise<CryptoKey | null> {
  if (!gjwks || Date.now() - gjwks.at > JWKS_TTL || !gjwks.keys.has(kid)) {
    const r = await fetch(env.GOOGLE_JWKS_URL || 'https://www.googleapis.com/oauth2/v3/certs', { cf: { cacheTtl: 3600 } } as RequestInit);
    if (!r.ok) throw new HttpError(503, 'login_check_unavailable');
    const { keys } = await r.json<{ keys: RsaJwk[] }>();
    const map = new Map<string, CryptoKey>();
    for (const k of keys) {
      if (k.kty !== 'RSA') continue;
      map.set(k.kid, await crypto.subtle.importKey('jwk', { kty: 'RSA', n: k.n, e: k.e, alg: 'RS256', ext: true } as JsonWebKey,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']));
    }
    gjwks = { at: Date.now(), keys: map };
  }
  return gjwks.keys.get(kid) ?? null;
}
const GOOGLE_ISS = ['accounts.google.com', 'https://accounts.google.com'];

/** POST /v1/auth/google {credential, nonce} → the game's session · the same Google account = the same player id, always */
/** #dino-android-login: count each sign-in result by os / app / button-or-redirect (no player, email or IP) */
export async function authCount(env: Env, req: Request, via: unknown, result: string) {
  const u = uaInfo(req.headers.get('User-Agent') ?? '');
  await env.DB.prepare('insert into auth_events (day, os, app, via, result, n) values (?, ?, ?, ?, ?, 1) on conflict (day, os, app, via, result) do update set n = n + 1')
    .bind(bkkDay(Date.now()), u.os, u.app ?? 'browser', via === 'redirect' || via === 'email' ? via : 'button', result).run().catch(() => {});
}
export async function googleLogin(env: Env, req: Request) {
  let via: unknown = 'button';
  try { const r = await googleLogin1(env, req, (v) => { via = v; }); await authCount(env, req, via, 'ok'); return r; }
  catch (e) { await authCount(env, req, via, e instanceof HttpError ? e.code : 'error'); throw e; }
}
async function googleLogin1(env: Env, req: Request, setVia: (v: unknown) => void) {
  let b: { credential?: unknown; nonce?: unknown; via?: unknown };
  try { b = await req.json(); } catch { throw new HttpError(400, 'bad_json'); }
  setVia(b.via);
  const cred = typeof b.credential === 'string' ? b.credential : '', parts = cred.split('.');
  if (parts.length !== 3 || cred.length > 4096) throw new HttpError(400, 'bad_credential');
  let head: { alg?: string; kid?: string }, c: { sub?: string; email?: string; email_verified?: boolean | string; exp?: number; iss?: string; aud?: string; nonce?: string };
  try { head = json(parts[0]); c = json(parts[1]); } catch { throw new HttpError(400, 'bad_credential'); }
  if (head.alg !== 'RS256' || !head.kid) throw new HttpError(401, 'bad_credential');
  const key = await googleKey(env, head.kid);
  if (!key) throw new HttpError(401, 'bad_credential');
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(parts[2]), enc.encode(`${parts[0]}.${parts[1]}`));
  const auds = (env.GOOGLE_CLIENT_IDS ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  const now = Math.floor(Date.now() / 1000);
  if (!ok || !c.sub || !c.exp || c.exp + SKEW < now || !GOOGLE_ISS.includes(c.iss ?? '') || !auds.includes(c.aud ?? '')) throw new HttpError(401, 'bad_credential');
  if (typeof b.nonce !== 'string' || !b.nonce || c.nonce !== b.nonce) throw new HttpError(401, 'bad_nonce');
  const verified = c.email_verified === true || c.email_verified === 'true', email = verified && c.email ? c.email : null;
  // who: this Google account before → the same player · else the player the old rrevx login of this email used · else new
  let pid = (await env.DB.prepare("select player_id from accounts where provider = 'google' and sub = ?").bind(c.sub).first<{ player_id: string }>())?.player_id;
  let linkedOld = false;
  if (!pid && email) { pid = (await env.DB.prepare('select player_id from account_links where email_mac = ?').bind(await emailMac(env, email)).first<{ player_id: string }>())?.player_id; linkedOld = !!pid; }
  if (!pid) pid = crypto.randomUUID();
  await env.DB.prepare("insert or ignore into accounts (provider, sub, player_id, created_at) values ('google', ?, ?, ?)").bind(c.sub, pid, new Date().toISOString()).run();
  const row = await env.DB.prepare("select player_id from accounts where provider = 'google' and sub = ?").bind(c.sub).first<{ player_id: string }>(); // two taps at once: one id wins
  pid = row?.player_id ?? pid;
  // DT-166: remember "this verified email = this player" so a later one-time email code (in-app browsers) opens the same player
  if (email) await env.DB.prepare('insert or ignore into account_links (email_mac, player_id, at) values (?, ?, ?)').bind(await emailMac(env, email), pid, new Date().toISOString()).run().catch(() => {});
  return { ...(await issue(env, pid)), player_id: pid, email, linked_old: linkedOld };
}

/** POST /v1/auth/refresh — a valid session (or, during the move, a Supabase token) → a fresh 60-day session */
export async function refresh(env: Env, req: Request) {
  const u = await userOf(env, req);
  return { ...(await issue(env, u.id)), player_id: u.id, email: u.email };
}
