// MCP-4 (#mcp-all-dino, KOOL 2 Dec 2026 · rrevx docs/cowork/mcp-all-platforms.md MCP-0 + MCP-4): the game side of
// DinoTrak's MCP server. The Worker dinotrak-mcp (worker/mcp/, mcp.dinotrak.com) only speaks MCP + OAuth over HTTP and
// forwards here: everything that is decided (who, which data, the switch, the rate) is decided in this file.
//   POST /v1/mcp/register        RFC 7591 (public clients; redirect hosts limited)
//   GET  /v1/mcp/client          the consent page asks who is asking (client name + redirect host)
//   POST /v1/mcp/authorize       the consent page, signed in with the game session (dt1) → a code (or access_denied)
//   POST /v1/mcp/token           authorization_code + PKCE S256 · refresh_token (rotated; a reused one revokes the grant)
//   POST /v1/mcp/revoke          RFC 7009
//   POST /v1/mcp/call            {tool, args} — tool null = only check the token / switch (initialize, tools/list)
//   GET  /v1/mcp/grants · POST /v1/mcp/grants/revoke   the page "การเชื่อมต่อ AI" (game session)
// Rules (MCP-0): read only · never the shop, amber, purchases or Stripe · never anyone's position · adults (20+) only,
// with the current consent · tokens kept as sha256 · nothing secret, no arguments and no answers in logs or audit.
import { cellToChildren, gridDisk, latLngToCell } from 'h3-js';
import { userOf } from './auth';
import { BANDS, weekOf, weekStart } from './clubs';
import { type Env, HttpError } from './env';
import { medalsOf } from './medals';
import { dinoDaysAll, metres } from './partners';
import { speciesAll } from './rifts';
import { event } from './social';
import { BIOME_TH, type Biome, zonesFor } from './zones';

const ACCESS_S = 3600, REFRESH_S = 30 * 86_400, CODE_S = 600;
const RATE_PER_MIN = 60;
export const MCP_TOOLS = ['leaderboard', 'events', 'zones_near', 'my_progress'] as const;
const PUBLIC = new Set(['leaderboard', 'events', 'zones_near']);

const enc = new TextEncoder();
const b64u = (a: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sha256 = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const random = (prefix: string) => prefix + b64u(crypto.getRandomValues(new Uint8Array(32)));
const issuer = (env: Env) => (env.MCP_ISSUER ?? 'https://mcp.dinotrak.com').replace(/\/+$/, '');
async function body(req: Request): Promise<Record<string, unknown>> {
  const t = await req.text();
  if (t.length > 8192) throw new HttpError(413, 'too_large');
  try { const o = JSON.parse(t); if (o && typeof o === 'object' && !Array.isArray(o)) return o; } catch { /* below */ }
  throw new HttpError(400, 'bad_json');
}
const str = (v: unknown, n = 512) => (typeof v === 'string' && v.length <= n ? v : '');

// ── the switch (config.mcp_enabled, off by default) ──
let sw: { at: number; on: boolean } | null = null;
export async function mcpOn(env: Env): Promise<boolean> {
  if (env.TEST_HOOKS !== '1' && sw && Date.now() - sw.at < 30_000) return sw.on;
  const r = await env.DB.prepare("select value from config where key = 'mcp_enabled'").first<{ value: string }>().catch(() => null);
  sw = { at: Date.now(), on: r?.value === '1' };
  return sw.on;
}
function needOn(on: boolean) { if (!on) throw new HttpError(503, 'disabled'); }

// ── who may connect: the same rules the game already has (DT-40 consent + age band) — adults only ──
async function allowed(env: Env, player: string, consentVer: string): Promise<'ok' | 'consent_required' | 'age_not_allowed'> {
  const p = await env.DB.prepare('select age_band, consent_at, consent_ver from players where id = ?').bind(player).first<{ age_band: string | null; consent_at: string | null; consent_ver: string | null }>();
  if (!p?.consent_at || p.consent_ver !== consentVer) return 'consent_required';
  // under 20 (u10, 10_19): no AI connection in v1 — the guardian agreed to the game, not to sending data to an AI service
  return p.age_band === '20p' ? 'ok' : 'age_not_allowed';
}

const audit = (env: Env, grant: string | null, ev: string, tool: string | null, outcome: string) =>
  env.DB.prepare('insert into mcp_audit (at, grant_id, event, tool, outcome) values (?, ?, ?, ?, ?)').bind(Date.now(), grant, ev, tool, outcome);

// ── registration (RFC 7591) ──
function redirectOk(env: Env, u: string): boolean {
  let x: URL; try { x = new URL(u); } catch { return false; }
  if (x.hash || x.username || x.password) return false;
  if (x.protocol === 'http:') return x.hostname === 'localhost' || x.hostname === '127.0.0.1' || x.hostname === '[::1]';
  const hosts = (env.MCP_REDIRECT_HOSTS ?? 'claude.ai,claude.com').split(',').map((s) => s.trim()).filter(Boolean);
  return x.protocol === 'https:' && hosts.includes(x.hostname);
}
let regs = { min: 0, n: 0 }; // per isolate: registrations write D1, so at most MCP_REGISTER_PER_MIN (30) a minute here
export async function mcpRegister(env: Env, req: Request) {
  needOn(await mcpOn(env));
  const b = await body(req);
  const uris = Array.isArray(b.redirect_uris) ? b.redirect_uris.filter((u): u is string => typeof u === 'string') : [];
  if (!uris.length || uris.length > 5 || uris.some((u) => u.length > 512 || !redirectOk(env, u))) {
    throw new HttpError(400, 'invalid_redirect_uri');
  }
  const auth = b.token_endpoint_auth_method;
  if (auth !== undefined && auth !== 'none') throw new HttpError(400, 'invalid_client_metadata');
  const m = Math.floor(Date.now() / 60_000);
  if (regs.min !== m) regs = { min: m, n: 0 };
  if (++regs.n > +(env.MCP_REGISTER_PER_MIN ?? 30)) throw new HttpError(429, 'temporarily_unavailable');
  const id = random('dtc_'), name = (typeof b.client_name === 'string' ? b.client_name : '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 100) || null;
  const at = new Date().toISOString();
  await env.DB.prepare('insert into mcp_clients (id, name, redirect_uris, created_at) values (?, ?, ?, ?)').bind(id, name, JSON.stringify(uris), at).run();
  return { client_id: id, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: name ?? undefined, redirect_uris: uris,
    grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none', scope: 'read' };
}

async function clientOf(env: Env, id: unknown, redirect: unknown) {
  const c = typeof id === 'string' && id.length <= 80 ? await env.DB.prepare('select id, name, redirect_uris from mcp_clients where id = ?').bind(id).first<{ id: string; name: string | null; redirect_uris: string }>() : null;
  if (!c) throw new HttpError(400, 'invalid_client');
  const uris = JSON.parse(c.redirect_uris) as string[];
  if (typeof redirect !== 'string' || !uris.includes(redirect)) throw new HttpError(400, 'invalid_redirect_uri');
  return { id: c.id, name: c.name, redirect };
}
// GET /v1/mcp/client?client_id&redirect_uri — the consent page shows who is asking and where the answer goes
export async function mcpClient(env: Env, url: URL) {
  needOn(await mcpOn(env));
  const c = await clientOf(env, url.searchParams.get('client_id'), url.searchParams.get('redirect_uri'));
  return { client_id: c.id, name: c.name, redirect_host: new URL(c.redirect).host, issuer: issuer(env), scope: 'read', tools: [...MCP_TOOLS] };
}

// POST /v1/mcp/authorize {client_id, redirect_uri, code_challenge, code_challenge_method, state, scope, resource, deny?}
// signed in with the game session (Authorization: Bearer dt1.…) from the consent page on dinotrak.com
export async function mcpAuthorize(env: Env, req: Request, consentVer: string) {
  const u = await userOf(env, req);
  needOn(await mcpOn(env));
  const b = await body(req);
  const c = await clientOf(env, b.client_id, b.redirect_uri);
  const back = new URL(c.redirect), state = str(b.state, 1024);
  const answer = (params: Record<string, string>) => {
    for (const [k, v] of Object.entries(params)) back.searchParams.set(k, v);
    if (state) back.searchParams.set('state', state);
    back.searchParams.set('iss', issuer(env));
    return { redirect: back.toString() };
  };
  if (b.deny === true) return answer({ error: 'access_denied' });
  const resource = str(b.resource);
  if (resource && resource.replace(/\/+$/, '') !== issuer(env) + '/mcp') return answer({ error: 'invalid_target' });
  if (b.code_challenge_method !== 'S256' || !/^[A-Za-z0-9_-]{43,128}$/.test(str(b.code_challenge))) return answer({ error: 'invalid_request', error_description: 'PKCE S256 required' });
  const scope = str(b.scope) || 'read';
  if (scope.split(' ').some((s) => s !== 'read')) return answer({ error: 'invalid_scope' });
  const ok = await allowed(env, u.id, consentVer);
  if (ok !== 'ok') throw new HttpError(403, ok); // the page explains (and does not send the person back with a code)
  const code = random('dtm_c_');
  await env.DB.prepare('insert into mcp_codes (hash, client_id, player_id, redirect_uri, challenge, scope, expires_at) values (?, ?, ?, ?, ?, ?, ?)')
    .bind(await sha256(code), c.id, u.id, c.redirect, b.code_challenge, 'read', Date.now() + CODE_S * 1000).run();
  return answer({ code });
}

async function issue(env: Env, grant: string, scope: string) {
  const access = random('dtm_at_'), refresh = random('dtm_rt_'), now = Date.now();
  await env.DB.batch([
    env.DB.prepare("insert into mcp_tokens (hash, grant_id, kind, expires_at) values (?, ?, 'access', ?)").bind(await sha256(access), grant, now + ACCESS_S * 1000),
    env.DB.prepare("insert into mcp_tokens (hash, grant_id, kind, expires_at) values (?, ?, 'refresh', ?)").bind(await sha256(refresh), grant, now + REFRESH_S * 1000),
    env.DB.prepare('delete from mcp_tokens where grant_id = ? and expires_at < ?').bind(grant, now - 86_400_000), // old rows of this grant
  ]);
  return { access_token: access, token_type: 'Bearer', expires_in: ACCESS_S, refresh_token: refresh, scope };
}
async function revokeGrant(env: Env, grant: string, why: string) {
  await env.DB.batch([
    env.DB.prepare('update mcp_grants set revoked_at = coalesce(revoked_at, ?) where id = ?').bind(new Date().toISOString(), grant),
    env.DB.prepare('delete from mcp_tokens where grant_id = ?').bind(grant),
    audit(env, grant, 'mcp.revoke', null, why),
  ]);
}
const tokenError = (error: string, description?: string) => ({ status: error === 'invalid_client' ? 401 : 400, j: { error, ...(description ? { error_description: description } : {}) } });

// POST /v1/mcp/token {grant_type, code, redirect_uri, client_id, code_verifier, refresh_token, resource}
export async function mcpToken(env: Env, req: Request, consentVer: string): Promise<{ status: number; j: unknown }> {
  if (!(await mcpOn(env))) return { status: 503, j: { error: 'temporarily_unavailable' } };
  const b = await body(req), now = Date.now();
  const resource = str(b.resource);
  if (resource && resource.replace(/\/+$/, '') !== issuer(env) + '/mcp') return tokenError('invalid_target');
  if (b.grant_type === 'authorization_code') {
    const code = str(b.code), verifier = str(b.code_verifier, 128);
    if (!code || !verifier) return tokenError('invalid_request', 'code and code_verifier are required');
    const hash = await sha256(code);
    const row = await env.DB.prepare('select * from mcp_codes where hash = ?').bind(hash).first<{ client_id: string; player_id: string; redirect_uri: string; challenge: string; scope: string; expires_at: number; grant_id: string | null }>();
    if (!row) return tokenError('invalid_grant');
    if (row.grant_id) { await revokeGrant(env, row.grant_id, 'code_reused'); return tokenError('invalid_grant', 'code already used'); }
    if (row.expires_at < now || row.client_id !== b.client_id || row.redirect_uri !== b.redirect_uri) return tokenError('invalid_grant');
    if (b64u(await crypto.subtle.digest('SHA-256', enc.encode(verifier))) !== row.challenge) return tokenError('invalid_grant', 'PKCE verification failed');
    if ((await allowed(env, row.player_id, consentVer)) !== 'ok') return tokenError('invalid_grant');
    const grant = random('dtg_').slice(0, 36), at = new Date(now).toISOString();
    const won = await env.DB.prepare('update mcp_codes set grant_id = ? where hash = ? and grant_id is null').bind(grant, hash).run();
    if (!won.meta.changes) return tokenError('invalid_grant'); // a second exchange at the same moment
    await env.DB.batch([
      env.DB.prepare('insert into mcp_grants (id, client_id, player_id, scope, created_at) values (?, ?, ?, ?, ?)').bind(grant, row.client_id, row.player_id, row.scope, at),
      audit(env, grant, 'mcp.grant', null, 'ok'),
      env.DB.prepare('delete from mcp_codes where expires_at < ?').bind(now - 86_400_000),
    ]);
    return { status: 200, j: await issue(env, grant, row.scope) };
  }
  if (b.grant_type === 'refresh_token') {
    const rt = str(b.refresh_token);
    if (!rt) return tokenError('invalid_request', 'refresh_token is required');
    const hash = await sha256(rt);
    const row = await env.DB.prepare("select t.grant_id, t.expires_at, t.used_at, g.client_id, g.player_id, g.scope, g.revoked_at from mcp_tokens t join mcp_grants g on g.id = t.grant_id where t.hash = ? and t.kind = 'refresh'")
      .bind(hash).first<{ grant_id: string; expires_at: number; used_at: number | null; client_id: string; player_id: string; scope: string; revoked_at: string | null }>();
    if (!row || row.revoked_at || row.expires_at < now) return tokenError('invalid_grant');
    if (b.client_id !== undefined && b.client_id !== row.client_id) return tokenError('invalid_grant');
    if (row.used_at) { await revokeGrant(env, row.grant_id, 'refresh_reused'); return tokenError('invalid_grant', 'refresh token already used'); }
    if ((await allowed(env, row.player_id, consentVer)) !== 'ok') { await revokeGrant(env, row.grant_id, 'not_allowed'); return tokenError('invalid_grant'); }
    const won = await env.DB.prepare('update mcp_tokens set used_at = ? where hash = ? and used_at is null').bind(now, hash).run();
    if (!won.meta.changes) { await revokeGrant(env, row.grant_id, 'refresh_reused'); return tokenError('invalid_grant'); }
    return { status: 200, j: await issue(env, row.grant_id, row.scope) };
  }
  return tokenError('unsupported_grant_type');
}

// POST /v1/mcp/revoke {token} — RFC 7009: always 200; an access or refresh token ends its whole grant
export async function mcpRevoke(env: Env, req: Request) {
  const b = await body(req).catch(() => ({}) as Record<string, unknown>), t = str(b.token);
  if (t) {
    const row = await env.DB.prepare('select grant_id from mcp_tokens where hash = ?').bind(await sha256(t)).first<{ grant_id: string }>();
    if (row) await revokeGrant(env, row.grant_id, 'client');
  }
  return {};
}

// ── the page "การเชื่อมต่อ AI" (signed in with the game session): list + revoke; works with the switch off too ──
export async function mcpGrants(env: Env, req: Request) {
  const u = await userOf(env, req);
  const { results } = await env.DB.prepare('select g.id, c.name, g.created_at, g.last_used_at from mcp_grants g left join mcp_clients c on c.id = g.client_id where g.player_id = ? and g.revoked_at is null order by g.created_at desc limit 50')
    .bind(u.id).all<{ id: string; name: string | null; created_at: string; last_used_at: string | null }>();
  return { on: await mcpOn(env), grants: results };
}
export async function mcpGrantRevoke(env: Env, req: Request) {
  const u = await userOf(env, req), b = await body(req);
  const g = await env.DB.prepare('select id from mcp_grants where id = ? and player_id = ? and revoked_at is null').bind(str(b.id, 80), u.id).first<{ id: string }>();
  if (!g) throw new HttpError(404, 'not_found');
  await revokeGrant(env, g.id, 'player');
  return { ok: true };
}
/** DT-44 delete-me: the player's grants, tokens and audit rows go too */
export const mcpWipe = (env: Env, player: string) => [
  env.DB.prepare('delete from mcp_tokens where grant_id in (select id from mcp_grants where player_id = ?)').bind(player),
  env.DB.prepare('delete from mcp_audit where grant_id in (select id from mcp_grants where player_id = ?)').bind(player),
  env.DB.prepare('delete from mcp_grants where player_id = ?').bind(player),
  env.DB.prepare('delete from mcp_codes where player_id = ?').bind(player),
];

// POST /v1/admin/mcp {enabled} — Kelvin's switch (ADMIN_IDS); KOOL can also set config.mcp_enabled with wrangler d1
export async function mcpAdmin(env: Env, req: Request) {
  const b = await body(req);
  if (typeof b.enabled === 'boolean') await env.DB.prepare("insert or replace into config (key, value) values ('mcp_enabled', ?)").bind(b.enabled ? '1' : '0').run();
  sw = null;
  const n = await env.DB.prepare('select count(*) as n from mcp_grants where revoked_at is null').first<{ n: number }>();
  return { enabled: await mcpOn(env), grants: n?.n ?? 0 };
}

// ── POST /v1/mcp/call {tool, args} (Authorization: Bearer dtm_at_… for my_progress; public tools need none) ──
type Answer = { ok: true; result: unknown } | { ok: false; error: string; message: string; retry_after?: number };
const no = (error: string, message: string, retry_after?: number): Answer => ({ ok: false, error, message, ...(retry_after ? { retry_after } : {}) });

export async function mcpCall(env: Env, req: Request, consentVer: string): Promise<Answer> {
  if (!(await mcpOn(env))) return no('disabled', 'DinoTrak MCP ปิดอยู่ชั่วคราว (temporarily off)');
  const b = await body(req), tool = b.tool === null || b.tool === undefined ? null : str(b.tool, 64);
  const args = (b.args && typeof b.args === 'object' && !Array.isArray(b.args) ? b.args : {}) as Record<string, unknown>;
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  let grant: { id: string; player_id: string; last_used_at: string | null } | null = null;
  if (token) {
    const now = Date.now();
    const row = token.startsWith('dtm_at_') ? await env.DB.prepare("select g.id, g.player_id, g.last_used_at, g.revoked_at, t.expires_at from mcp_tokens t join mcp_grants g on g.id = t.grant_id where t.hash = ? and t.kind = 'access'")
      .bind(await sha256(token)).first<{ id: string; player_id: string; last_used_at: string | null; revoked_at: string | null; expires_at: number }>() : null;
    if (!row || row.revoked_at || row.expires_at < now) return no('invalid_token', 'The access token is expired or revoked');
    if ((await allowed(env, row.player_id, consentVer)) !== 'ok') { await revokeGrant(env, row.id, 'not_allowed'); return no('invalid_token', 'This DinoTrak account can no longer be connected'); }
    grant = row;
    if (!row.last_used_at || now - Date.parse(row.last_used_at) > 3600_000) await env.DB.prepare('update mcp_grants set last_used_at = ? where id = ?').bind(new Date(now).toISOString(), row.id).run();
  }
  if (tool === null) return { ok: true, result: { signed_in: !!grant, scopes: grant ? ['read'] : [] } };
  if (!(MCP_TOOLS as readonly string[]).includes(tool)) {
    return no('unknown_tool', `ไม่มีเครื่องมือ ${tool.slice(0, 64)} — ร้านค้า อำพัน การซื้อ และการตั้งค่า ทำในเกมเท่านั้น: https://dinotrak.com`);
  }
  if (!grant && !PUBLIC.has(tool)) return no('login_required', 'Connect your DinoTrak account first');
  if (grant) { // 60 calls a minute per grant (counted from the audit rows: one write a call)
    const n = await env.DB.prepare("select count(*) as n from mcp_audit where grant_id = ? and event = 'mcp.call' and at > ?").bind(grant.id, Date.now() - 60_000).first<{ n: number }>();
    if ((n?.n ?? 0) >= +(env.MCP_RATE_PER_MIN ?? RATE_PER_MIN)) return no('rate_limited', 'Too many calls, wait a minute', 60);
  }
  let out: Answer;
  try { out = { ok: true, result: await TOOL[tool as (typeof MCP_TOOLS)[number]](env, args, grant?.player_id ?? null) }; }
  catch (e) {
    if (!(e instanceof HttpError)) throw e;
    out = no(e.code, e.code === 'bad_args' ? 'invalid arguments (see the tool input schema)' : e.code);
  }
  if (grant) await audit(env, grant.id, 'mcp.call', tool, out.ok ? 'ok' : out.error).run();
  return out;
}

// ── the tools ──
function onlyKeys(args: Record<string, unknown>, keys: string[]) {
  for (const k of Object.keys(args)) if (!keys.includes(k)) throw new HttpError(400, 'bad_args');
}
const iso = (t: number) => new Date(t).toISOString();

const TOOL: Record<(typeof MCP_TOOLS)[number], (env: Env, args: Record<string, unknown>, player: string | null) => Promise<unknown>> = {
  // this week's (or last week's) league: top trackers by XP in each level band. Names are the game's word-list names
  // (no free text); trackers under 20 are shown without a name; under 10 are never in the league.
  async leaderboard(env, args) {
    onlyKeys(args, ['band', 'week']);
    const band = args.band === undefined ? null : Number(args.band);
    if (band !== null && !(Number.isInteger(band) && band >= 1 && band <= 5)) throw new HttpError(400, 'bad_args');
    const which = args.week === undefined ? 'this' : args.week;
    if (which !== 'this' && which !== 'last') throw new HttpError(400, 'bad_args');
    const wk = weekOf(Date.now()) - (which === 'last' ? 1 : 0), per = band ? 20 : 10;
    const bands = band ? [band] : [1, 2, 3, 4, 5], out = [];
    for (const b of bands) {
      const { results } = await env.DB.prepare(
        "select p.name, p.level, p.age_band, w.xp from weekly w join players p on p.id = w.player_id where w.week = ? and w.band = ? and w.xp > 0 and coalesce(p.age_band, '') != 'u10' order by w.xp desc limit ?")
        .bind(wk, b, per).all<{ name: string | null; level: number | null; age_band: string | null; xp: number }>();
      const n = await env.DB.prepare("select count(*) as n from weekly w join players p on p.id = w.player_id where w.week = ? and w.band = ? and w.xp > 0 and coalesce(p.age_band, '') != 'u10'").bind(wk, b).first<{ n: number }>();
      out.push({ band: b, band_icon: BANDS[b].icon, band_th: BANDS[b].th, trackers: n?.n ?? 0,
        top: results.map((r, i) => ({ rank: i + 1, name: r.age_band === '20p' ? r.name : null, name_hidden: r.age_band !== '20p', level: r.level ?? 1, week_xp: r.xp })) });
    }
    return { week: which, week_starts_at: iso(weekStart(wk)), week_ends_at: iso(weekStart(wk + 1)), timezone: 'Asia/Bangkok (weeks start Monday)', bands: out,
      note: 'Names are random in-game names from word lists. Trackers under 20 are listed without a name; under 10 are not in the league.', same_as: 'https://dinotrak.com (หน้า ลีกประจำสัปดาห์ ในเกม)' };
  },

  // this month's era event + Dino Days (live or starting within 30 days) at partner places
  async events(env, args) {
    onlyKeys(args, ['cursor']);
    const from = args.cursor === undefined ? 0 : Number(args.cursor);
    if (!(Number.isInteger(from) && from >= 0 && from < 10_000)) throw new HttpError(400, 'bad_args');
    const now = Date.now(), e = await event(env);
    const days = (await dinoDaysAll(env)).filter((d) => d.ends_at > now && d.starts_at < now + 30 * 86_400_000).sort((a, b) => a.starts_at - b.starts_at);
    const page = days.slice(from, from + 50);
    return {
      era_event: { era: e.era, era_th: e.era_th, title: e.title, story: e.story, ends_at: iso(e.ends_at), boost: e.boost, species: e.species },
      dino_days: page.map((d) => ({ name: d.name, lat: +d.lat.toFixed(4), lng: +d.lng.toFixed(4), radius_m: d.radius_m, starts_at: iso(d.starts_at), ends_at: iso(d.ends_at), live: d.starts_at <= now, rare_mult: d.rare_mult })),
      next_cursor: from + 50 < days.length ? String(from + 50) : null,
    };
  },

  // district level (~250 km² around a point): habitat mix, how many cells are closed to rifts, hotspots, Dino Days near.
  // The point is the place asked about (rounded to ~1 km), never kept; no tracker's position is used or returned.
  async zones_near(env, args) {
    onlyKeys(args, ['lat', 'lng']);
    const lat = Number(args.lat), lng = Number(args.lng);
    if (!(Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) throw new HttpError(400, 'bad_args');
    const at = { lat: Math.round(lat * 100) / 100, lng: Math.round(lng * 100) / 100 };
    const r6s = gridDisk(latLngToCell(at.lat, at.lng, 6), 1), zones = await zonesFor(env, r6s);
    const mix: Record<Biome, number> = { w: 0, f: 0, o: 0, h: 0, g: 0 };
    let closedN = 0, hotN = 0, mapped = 0;
    for (const r of r6s) {
      const z = zones.get(r);
      closedN += z?.x.size ?? 0; hotN += z?.h.size ?? 0;
      const kids = cellToChildren(r, 8).length;
      if (z?.b) { mapped++; for (const ch of z.b) mix[(ch in mix ? ch : 'g') as Biome]++; }
      else mix.g += kids;
    }
    const total = Object.values(mix).reduce((a, b) => a + b, 0) || 1, now = Date.now();
    const days = (await dinoDaysAll(env)).filter((d) => d.ends_at > now && d.starts_at < now + 30 * 86_400_000).map((d) => ({ d, m: metres(d, at) })).filter((x) => x.m <= 20_000).sort((a, b) => a.m - b.m).slice(0, 10);
    const e = await event(env), sp = await speciesAll(env);
    return {
      area: { center: at, approx_km2: 250, mapped: mapped > 0 },
      habitats: (Object.keys(mix) as Biome[]).filter((k) => mix[k] > 0).map((k) => ({ habitat: k, habitat_th: BIOME_TH[k], percent: Math.round((mix[k] / total) * 100) })).sort((a, b) => b.percent - a.percent),
      closed_spots: closedN, hotspots: hotN,
      note: 'Rifts never open on roads, water, rail or other closed spots. Habitats decide which dinosaurs appear more often.',
      species_by_habitat: (Object.keys(mix) as Biome[]).filter((k) => mix[k] > 0 && k !== 'g').map((k) => ({ habitat: k, species: sp.filter((s) => s.biomes.split(',').includes(k)).map((s) => s.name_th).slice(0, 8) })),
      era_event: { era_th: e.era_th, title: e.title, ends_at: iso(e.ends_at) },
      dino_days_within_20km: days.map(({ d, m }) => ({ name: d.name, km: Math.round(m / 100) / 10, starts_at: iso(d.starts_at), ends_at: iso(d.ends_at), live: d.starts_at <= now })),
    };
  },

  // the signed-in tracker's own progress — never amber, purchases, invites, friends or positions
  async my_progress(env, args, player) {
    onlyKeys(args, []);
    if (!player) throw new HttpError(401, 'login_required');
    const p = await env.DB.prepare('select name, team, tut, created_at, pioneer from players where id = ?').bind(player).first<{ name: string | null; team: string | null; tut: number | null; created_at: string; pioneer: number | null }>();
    const pr = await env.PLAYER.get(env.PLAYER.idFromName(player)).fetch('https://player/progress', { headers: { 'x-player': player } }).then((r) => r.json<Record<string, any>>());
    const { results } = await env.DB.prepare('select species_id, count(*) as n, min(caught_at) as first_at from captures where player_id = ? group by species_id').bind(player).all<{ species_id: string; n: number; first_at: string }>();
    const sp = await speciesAll(env), byId = new Map(sp.map((s) => [s.id, s]));
    const medals = await medalsOf(env, player).catch(() => ({}));
    const wk = weekOf(Date.now());
    const me = await env.DB.prepare('select xp, band from weekly where week = ? and player_id = ?').bind(wk, player).first<{ xp: number; band: number }>();
    const rank = me && me.xp > 0 ? await env.DB.prepare("select count(*) as n from weekly w join players p on p.id = w.player_id where w.week = ? and w.band = ? and w.xp > ? and coalesce(p.age_band, '') != 'u10'").bind(wk, me.band, me.xp).first<{ n: number }>() : null;
    return {
      name: p?.name ?? null, joined_at: p?.created_at ?? null, team: p?.team ?? null, pioneer_medal: p?.pioneer ?? null,
      level: pr.level, title: pr.title, xp: pr.xp, next_level_xp: pr.next,
      daily_check_in: pr.daily ? { done_today: pr.daily.done_today, streak: pr.daily.streak } : null,
      tutorial: { step: p?.tut ?? 0, done: (p?.tut ?? 0) >= 5 },
      dinosaurs: { species_caught: results.length, species_total: sp.length,
        caught: results.map((r) => ({ species: r.species_id, name_th: byId.get(r.species_id)?.name_th ?? r.species_id, rarity: byId.get(r.species_id)?.rarity ?? null, times: r.n, first_at: r.first_at })) },
      medals: Object.keys(medals).length,
      league_this_week: me && me.xp > 0 ? { band_th: BANDS[me.band].th, rank: (rank?.n ?? 0) + 1, week_xp: me.xp } : null,
      open_in_game: 'https://dinotrak.com',
    };
  },
};
