// DinoTrak game API (dino-api.rrevx.com). Spec: docs/SPEC.md — P0 health/login (DT-01…04), P1 position (DT-11/12),
// P2a rifts + calming + tracker's log (DT-20…25), P2b zones/biomes, rare footprints, digging (DT-26…28),
// P3 ancient traces, scanning for items, eggs, item use, wide rifts at fossil sites (DT-30…35),
// P4 more species, consent + age band, speed lock, daily missions, danger reports, deleting game data (DT-40…45),
// P5 the shop (gems via Stripe on the web, items for gems) and the numbers page (DT-50…53),
// P6 friends, gifts, egg trades, research teams + stations, giant rifts (raids) over WebSockets, era events (DT-60…66),
// P7 the tracker's 3D character + a buddy dinosaur (DT-67/68),
// P8 systems from AaiixZ: levels, daily check-in, invite links, tutorial, sources, feedback (DT-80…87),
// P9 closed beta, heatmap, friends' and nearby trackers' characters on the map (DT-90…99), English/Lao, open TH+LA (DT-100…102),
// P10 from AaiixZ: species medals, real weather (DT-103/104).
// The server decides everything in the game; the page only shows what this API returns.
import { bondAct, bondsOf } from './bond';
import { forgetLink, googleLogin, refresh, userOf } from './auth';
import { emailStart, emailVerify, methods } from './emailLogin';
import { betaAdmin, betaJoin, betaOk, betaStatus, betaWipe, forgetBeta } from './beta';
import { type Env, HttpError } from './env';
import { speciesAll } from './rifts';
import { biseddWebhook, buy, checkout, history, shop, stickersAdmin, verify, webhook } from './shop';
import { adSpend, clientError, heat, isAdmin, seen, stats } from './stats';
import { visit, visitors } from './visits';
import { dinoDaysNear, partnerReport, partnersAdmin, partnersNear } from './partners';
import { portalJoin, portalMine, portalReport } from './portal';
import { arenaAdmin, arenaAnswer, arenaChallenge, arenaHome, arenaQueue, arenaSocket, arenaTeam, arenaTicket } from './arenaApi';
import { readAvatar, saveAvatar } from './avatar';
import { claimClub, claimLeague, club, createClub, joinClub, league, leaveClub, weekOf } from './clubs';
import { claimMedal, medalsOf, TIERS } from './medals';
import { mcpAdmin, mcpAuthorize, mcpCall, mcpClient, mcpGrantRevoke, mcpGrants, mcpRegister, mcpRevoke, mcpToken, mcpWipe } from './mcp';
import { gridOf, hourOf } from './weather';
import { nearby, setShare, shareOf } from './nearby';
import { contest, contestAdmin } from './contest';
import { claimReferral, demoClaim, feedback, feedbackList, feedbackSet, progress, setSource, tutorial } from './progress';
import { acceptFriend, addFriend, chooseTeam, event, joinRaid, myTrades, openGift, profile, raidSocket, removeFriend, rename, sendGift, social, startTrade, stationById, tradeAction } from './social';

export { Cell } from './cell';
export { Player } from './player';
export { Arena } from './arena';
export { Raid } from './raid';
export { Trade } from './trade';

const VERSION = 'p32'; // p32 MCP-4: /v1/mcp/* for mcp.dinotrak.com (off by config) · p31 purchase history 10 a page (DT-203) · p30 purchase history + receipt numbers (DT-202) · p29 an open link with the old receipt name is not reused (DT-200) · p28 receipt line = pack · DinoTrak, no notes (DT-200) · p27 PromptPay: the same pack again = the link still open (DT-199) · p26 nine training games (DT-195) · p23 footprints: near any print = it comes out to you (DT-186) · p22 levels 1–15: 5× dinosaurs within 100 m (DT-184) · p21 wording: ฝึกไดโน / สวนไดโน (DT-182) · p20 #dino-ads-fix: error line numbers kept, Android WebView / TikTok counted as in-app · p19 levels 1–10 easier phases (DT-178), 25 s phases (DT-179) · p18 bond levels + aura, ride, game per stage, levels 1–10 own rifts within 50 m (DT-172…176) · p17 dino-tiktok-play: visit steps ready + stay · p16 LINE stickers button (dino-line-store) · p15 dino-inapp-fix: TikTok never jumps, Messenger GO BACK reloads, test rows on /stats · p14 in-app browsers: email codes + open-in-browser banner · p13 first60 demo + partner back office + Arena (off by config) · p12 urgent 1,000 players: 1-minute tutorial, pioneer medal, visitors by source, open TH with a seat cap · boss phases // p11 split from rrevx: Google Sign-In directly + game sessions (dt1), Supabase accepted during the move · p10c heatmap areas drawn whole (ring) · p10c heatmap areas drawn whole (ring) · p9b nearby · p9c TH+LA · p9d heatmap fold · p10a medals + weather · p10b: clubs + weekly league (DT-105/106)
const CONSENT_VER = '2026-10-26'; // 2026-10-26: AR camera (stays on the phone), visitor counting without cookies, pioneer medal · // web/privacy.html — a new version asks every tracker again (2026-10-25: Google sign-in directly, the move's email hash)

function cors(env: Env, req: Request): Record<string, string> {
  const origin = req.headers.get('Origin') ?? '';
  if (!env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).includes(origin)) return {};
  return { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Authorization, Content-Type, x-dt-sid, x-dt-app',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
}

const out = (env: Env, req: Request, body: unknown, status = 200, cache = 'no-store') =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache, ...cors(env, req) } });

async function health(env: Env) {
  let db = 'ok', cell = 'ok';
  try { await env.DB.prepare('select count(*) as n from players').first(); } catch { db = 'error'; }
  try { const r = await env.CELL.get(env.CELL.idFromName('health')).fetch('https://cell/ping'); if (!r.ok) cell = 'error'; } catch { cell = 'error'; }
  return { ok: db === 'ok' && cell === 'ok', service: 'dino-api', version: VERSION, db, cell };
}

const playerOf = (env: Env, id: string) => env.PLAYER.get(env.PLAYER.idFromName(id));
// P9 (DT-90): closed beta — every game route needs beta access; /v1/me, consent, delete, beta/join and admin stay open
async function gameUser(env: Env, req: Request) {
  const u = await userOf(env, req);
  if (!(await betaOk(env, req, u.id))) throw new HttpError(403, 'beta_required');
  return u;
}

async function me(env: Env, req: Request) {
  const u = await userOf(env, req);
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare('insert into players (id, created_at, last_seen_at) values (?, ?, ?) on conflict (id) do update set last_seen_at = excluded.last_seen_at').bind(u.id, now, now),
    ...seen(env, req, u.id), // DT-52: active today + one session
  ]);
  const p = await env.DB.prepare('select id, created_at, name, age_band, consent_at, consent_ver, guardian, avatar, pioneer from players where id = ?').bind(u.id).first<Record<string, unknown>>();
  const { pos } = await (await playerOf(env, u.id).fetch('https://player/pos')).json<{ pos: unknown }>();
  const avatar = readAvatar(p?.avatar); // P7: null until the tracker dresses their character (the page uses a default from the id)
  if (p) delete p.avatar;
  const sh = await shareOf(env, u.id), bd = await bondsOf(env, u.id);
  return { player: p, pos, avatar, bonds: bd.bonds, today: bd.today, share: { friends: sh.friends, near: sh.near }, consent: { needed: !p?.consent_at || p.consent_ver !== CONSENT_VER, version: CONSENT_VER }, admin: isAdmin(env, u.id), beta: await betaStatus(env, req, u.id) };
}

// DT-121: how many pioneer medals are left (the first page shows it — no login, cached a minute)
let pioCache: { at: number; v: { cap: number; taken: number; left: number } } | null = null;
async function pioneers(env: Env) {
  if (pioCache && Date.now() - pioCache.at < 60_000) return pioCache.v;
  const r = await env.DB.prepare("select (select count(*) from players where pioneer is not null) as taken, (select cast(value as integer) from config where key = 'pioneer_cap') as cap").first<{ taken: number; cap: number | null }>();
  const cap = r?.cap ?? 1000, taken = r?.taken ?? 0, v = { cap, taken, left: Math.max(0, cap - taken) };
  pioCache = { at: Date.now(), v };
  return v;
}

// DT-40: consent (PDPA) before any position is taken — age band (no birthday), and a parent/guardian's agreement under 20
const consented = new Map<string, number>(); // per isolate: player id → time checked
async function consent(env: Env, req: Request) {
  const u = await userOf(env, req);
  let b: { age_band?: unknown; guardian?: unknown; version?: unknown };
  try { b = await req.json(); } catch { throw new HttpError(400, 'bad_json'); }
  const band = b.age_band;
  if (band !== 'u10' && band !== '10_19' && band !== '20p') throw new HttpError(400, 'bad_age_band');
  if (b.version !== CONSENT_VER) throw new HttpError(409, 'old_version');
  if (band !== '20p' && b.guardian !== true) throw new HttpError(400, 'guardian_required');
  const now = new Date().toISOString();
  await env.DB.prepare('insert into players (id, created_at, last_seen_at) values (?, ?, ?) on conflict (id) do nothing').bind(u.id, now, now).run();
  await env.DB.prepare('update players set age_band = ?, guardian = ?, consent_at = ?, consent_ver = ? where id = ?').bind(band, band === '20p' ? 0 : 1, now, CONSENT_VER, u.id).run();
  consented.set(u.id, Date.now());
  // แผนด่วน (DT-121): the first PIONEER_CAP trackers to agree get the pioneer medal (not sold, no effect on play) — numbered in order
  await env.DB.prepare('update players set pioneer = (select coalesce(max(pioneer), 0) + 1 from players) where id = ? and pioneer is null and (select count(*) from players where pioneer is not null) < (select cast(value as integer) from config where key = \'pioneer_cap\')')
    .bind(u.id).run().catch(() => {});
  const pio = await env.DB.prepare('select pioneer from players where id = ?').bind(u.id).first<{ pioneer: number | null }>();
  pioCache = null;
  return { ok: true, age_band: band, consent_at: now, version: CONSENT_VER, pioneer: pio?.pioneer ?? null };
}
async function hasConsent(env: Env, id: string): Promise<boolean> {
  const t = consented.get(id);
  if (t && Date.now() - t < 10 * 60_000) return true;
  const p = await env.DB.prepare('select consent_at, consent_ver from players where id = ?').bind(id).first<{ consent_at: string | null; consent_ver: string | null }>();
  const ok = !!p?.consent_at && p.consent_ver === CONSENT_VER;
  if (ok) consented.set(id, Date.now());
  return ok;
}

// DT-44: delete everything the game keeps about this tracker (D1 rows + the Player object). The rrevx account stays.
async function wipe(env: Env, req: Request) {
  const u = await userOf(env, req);
  let b: { confirm?: unknown };
  try { b = await req.json(); } catch { throw new HttpError(400, 'bad_json'); }
  if (b.confirm !== 'ลบ') throw new HttpError(400, 'confirm_required');
  await env.DB.batch([
    env.DB.prepare('delete from captures where player_id = ?').bind(u.id),
    env.DB.prepare('delete from bonds where player_id = ?').bind(u.id),
    env.DB.prepare('delete from reports where player_id = ?').bind(u.id),
    env.DB.prepare('delete from active_days where player_id = ?').bind(u.id),
    env.DB.prepare('update sessions set player_id = null where player_id = ?').bind(u.id),
    // P8: invites both ways, feedback
    env.DB.prepare('delete from referrals where invitee = ? or inviter = ?').bind(u.id, u.id),
    env.DB.prepare('delete from feedback where player_id = ?').bind(u.id),
    env.DB.prepare('delete from ref_devices where player_id = ?').bind(u.id), // แข่งชวนเพื่อน (DT-150)
    ...betaWipe(env, u.id), // P9: beta access / waitlist (playing again needs a code, a friend link or the waitlist)
    // P6: friendships both ways, gifts both ways, research points, open trades
    env.DB.prepare('delete from friends where a = ? or b = ?').bind(u.id, u.id),
    env.DB.prepare('delete from gifts where from_id = ? or to_id = ?').bind(u.id, u.id),
    env.DB.prepare('delete from station_points where player_id = ?').bind(u.id),
    env.DB.prepare("update trades set status = 'cancelled' where (a = ? or b = ?) and status = 'open'").bind(u.id, u.id),
    // purchases stay (accounting records, privacy notice) — they hold the tracker id only
    env.DB.prepare('delete from live_pos where player_id = ?').bind(u.id), // P9: the last position shown to others
    env.DB.prepare('delete from medals where player_id = ?').bind(u.id), // P10
    env.DB.prepare('delete from club_members where player_id = ?').bind(u.id),
    env.DB.prepare('delete from weekly where player_id = ?').bind(u.id),
    env.DB.prepare('delete from week_claims where player_id = ?').bind(u.id),
    env.DB.prepare('delete from account_links where player_id = ?').bind(u.id), // the move: keyed hash of the Google email (privacy 2026-10-25) · accounts (Google id → player id) stays so the same login finds the emptied player
    ...mcpWipe(env, u.id), // MCP-4: AI connections (grants, tokens, their audit rows)
    env.DB.prepare('delete from players where id = ?').bind(u.id),
  ]);
  await playerOf(env, u.id).fetch('https://player/wipe', { method: 'POST', body: '{}' });
  consented.delete(u.id); forgetBeta(u.id); forgetLink(u.id);
  return { ok: true, deleted: true };
}

// The Player object of the logged-in tracker judges positions (DT-11/12), lists rifts around its own last fix (DT-21)
// and runs calming attempts (DT-22/23). The Worker only checks the login and passes the JSON on.
async function relay(env: Env, req: Request, path: string): Promise<Response> {
  const u = await gameUser(env, req);
  if (req.method === 'GET') return playerOf(env, u.id).fetch('https://player' + path, { headers: { 'x-player': u.id } });
  let body: string;
  try { body = JSON.stringify(await req.json()); } catch { throw new HttpError(400, 'bad_json'); }
  // DEV mode: only an admin's { dev: true } fix reaches the tracker as simulated (anyone else's flag is refused)
  const dev = path === '/pos' && JSON.parse(body).dev === true;
  if (dev && !isAdmin(env, u.id)) throw new HttpError(403, 'not_admin');
  return playerOf(env, u.id).fetch('https://player' + path, { method: 'POST', body, headers: { 'Content-Type': 'application/json', 'x-player': u.id, ...(dev ? { 'x-dev': '1' } : {}) } });
}

// DT-24: the species list (public; draft data until reviewed — every row says reviewed 0/1). Rhythm values stay on the server.
async function species(env: Env) {
  const list = (await speciesAll(env)).map(({ bpm, wobble, ...s }) => ({ ...s, biomes: s.biomes.split(',') }));
  return { species: list, draft: list.some((s) => !s.reviewed) };
}

// DT-25: the tracker's log (Dino-dex): how many of each species this tracker has calmed, and when the first one was
async function dex(env: Env, req: Request) {
  const u = await gameUser(env, req);
  const { results } = await env.DB.prepare("select species_id, count(*) as n, min(caught_at) as first_at, max(score) as best, sum(how = 'dig') as dug, sum(how = 'egg') as hatched from captures where player_id = ? group by species_id")
    .bind(u.id).all<{ species_id: string; n: number; first_at: string; best: number; dug: number; hatched: number }>();
  const total = (await speciesAll(env)).length, medals = await medalsOf(env, u.id);
  return { species_total: total, species_caught: results.length, medal_tiers: TIERS.map(({ tier, n, icon }) => ({ tier, n, icon })), medals, caught: Object.fromEntries(results.map((r) => [r.species_id, { n: r.n, dug: r.dug, hatched: r.hatched, first_at: r.first_at, best: r.best }])) };
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env, req) });
    try {
      if (req.method === 'GET' && url.pathname === '/v1/health') { const h = await health(env); return out(env, req, h, h.ok ? 200 : 503); }
      if (req.method === 'GET' && url.pathname === '/v1/me') return out(env, req, await me(env, req));
      if (req.method === 'GET' && url.pathname === '/v1/species') return out(env, req, await species(env), 200, 'public, max-age=600');
      if (req.method === 'GET' && url.pathname === '/v1/dex') return out(env, req, await dex(env, req));
      if (req.method === 'POST' && url.pathname === '/v1/me/consent') return out(env, req, await consent(env, req));
      // แผนด่วน 1,000 ผู้เล่น: pioneer medals left · visitors before sign-in (no login, no cookie) · the admin view of them
      if (req.method === 'GET' && url.pathname === '/v1/pioneers') return out(env, req, await pioneers(env), 200, 'public, max-age=60');
      if (req.method === 'POST' && url.pathname === '/v1/visit') return out(env, req, await visit(env, req));
      // P14 ค่ายเกม AaiixZ: partner shops + Dino Day (DT-140…145)
      if (req.method === 'GET' && url.pathname === '/v1/partners') { const u = await gameUser(env, req); return out(env, req, await partnersNear(env, url, u.id)); }
      if (req.method === 'GET' && url.pathname === '/v1/dinodays') { await gameUser(env, req); return out(env, req, await dinoDaysNear(env, url)); }
      if (url.pathname === '/v1/admin/partners' && (req.method === 'GET' || req.method === 'POST')) {
        const u = await userOf(env, req); if (!isAdmin(env, u.id)) throw new HttpError(403, 'not_admin');
        return out(env, req, await partnersAdmin(env, req, url));
      }
      if (req.method === 'GET' && url.pathname === '/v1/admin/partners/report') {
        const u = await userOf(env, req); if (!isAdmin(env, u.id)) throw new HttpError(403, 'not_admin');
        const r = await partnerReport(env, url);
        if (r instanceof Response) { const h = new Headers(r.headers); for (const [k, v] of Object.entries(cors(env, req))) h.set(k, v); return new Response(r.body, { status: 200, headers: h }); }
        return out(env, req, r);
      }
      // DEV ฉากตัวอย่างด่าน (admins): calm/dig any species anywhere, judged for real, recorded nowhere
      if (req.method === 'POST' && (url.pathname === '/v1/dev/preview/start' || url.pathname === '/v1/dev/preview/finish')) {
        const u = await userOf(env, req); if (!isAdmin(env, u.id)) throw new HttpError(403, 'not_admin');
        let body: string; try { body = JSON.stringify(await req.json()); } catch { throw new HttpError(400, 'bad_json'); }
        const r = await playerOf(env, u.id).fetch('https://player/dev/pv/' + url.pathname.split('/').pop(), { method: 'POST', body, headers: { 'Content-Type': 'application/json', 'x-player': u.id } });
        return out(env, req, await r.json(), r.status);
      }
      // DEV ฉากตัวอย่าง รอยแยกยักษ์ (admins): a room of its own here and now, with 3 bots, judged live, recorded nowhere
      if (req.method === 'POST' && url.pathname === '/v1/dev/preview/raid') {
        const u = await userOf(env, req); if (!isAdmin(env, u.id)) throw new HttpError(403, 'not_admin');
        let b: { species?: unknown }; try { b = await req.json(); } catch { throw new HttpError(400, 'bad_json'); }
        const list = await speciesAll(env), sp = list.find((x) => x.id === b.species) ?? list.filter((x) => x.rarity === 'rare').sort((a, c) => (c.length_m ?? 0) - (a.length_m ?? 0))[0];
        const now = Date.now(), info = { id: `pv.${u.id.slice(0, 12)}~${now}`, station: 'pv', species: sp.id, opens_at: now, closes_at: now + 15 * 60_000, lat: 0, lng: 0 };
        const p = await profile(env, u.id);
        const r = await env.RAID.get(env.RAID.idFromName(info.id)).fetch('https://raid/join', { method: 'POST', body: JSON.stringify({ info, player: u.id, name: p.name, team: p.team, preview: true }) });
        return out(env, req, { ...(await r.json<Record<string, unknown>>()), raid: info, entry: 'preview' }, r.status);
      }
      // DEV mode (admins): start the tutorial again — players.tut = 0 + the tracker forgets its tutorial rift
      if (req.method === 'POST' && url.pathname === '/v1/dev/tutorial') {
        const u = await userOf(env, req); if (!isAdmin(env, u.id)) throw new HttpError(403, 'not_admin');
        await env.DB.prepare('update players set tut = 0 where id = ?').bind(u.id).run();
        await playerOf(env, u.id).fetch('https://player/dev/tutorial', { method: 'POST', headers: { 'x-player': u.id } });
        return out(env, req, { ok: true, tutorial: 0 });
      }
      // งบโฆษณา 26–28 ต.ค.: แข่งชวนเพื่อน (DT-150…152) + ค่าโฆษณาต่อช่อง (DT-153)
      if (url.pathname === '/v1/admin/contest' && (req.method === 'GET' || req.method === 'POST')) {
        const u = await userOf(env, req); if (!isAdmin(env, u.id)) throw new HttpError(403, 'not_admin');
        return out(env, req, await contestAdmin(env, req));
      }
      if (req.method === 'POST' && url.pathname === '/v1/admin/adspend') {
        const u = await userOf(env, req); if (!isAdmin(env, u.id)) throw new HttpError(403, 'not_admin');
        return out(env, req, await adSpend(env, req));
      }
      if (req.method === 'GET' && url.pathname === '/v1/admin/visitors') {
        const u = await userOf(env, req); if (!isAdmin(env, u.id)) throw new HttpError(403, 'not_admin');
        return out(env, req, await visitors(env, url));
      }
      if (req.method === 'POST' && url.pathname === '/v1/me/delete') return out(env, req, await wipe(env, req));
      // MCP-4 (#mcp-all-dino): the game side of mcp.dinotrak.com (src/mcp.ts) — the Worker dinotrak-mcp forwards here
      if (url.pathname.startsWith('/v1/mcp/')) {
        const m = `${req.method} ${url.pathname}`;
        if (m === 'POST /v1/mcp/register') return out(env, req, await mcpRegister(env, req), 201);
        if (m === 'GET /v1/mcp/client') return out(env, req, await mcpClient(env, url));
        if (m === 'POST /v1/mcp/authorize') return out(env, req, await mcpAuthorize(env, req, CONSENT_VER));
        if (m === 'POST /v1/mcp/token') { const r = await mcpToken(env, req, CONSENT_VER); return out(env, req, r.j, r.status); }
        if (m === 'POST /v1/mcp/revoke') return out(env, req, await mcpRevoke(env, req));
        if (m === 'POST /v1/mcp/call') return out(env, req, await mcpCall(env, req, CONSENT_VER));
        if (m === 'GET /v1/mcp/grants') return out(env, req, await mcpGrants(env, req));
        if (m === 'POST /v1/mcp/grants/revoke') return out(env, req, await mcpGrantRevoke(env, req));
        return out(env, req, { error: 'not_found' }, 404);
      }
      if (req.method === 'POST' && url.pathname === '/v1/admin/mcp') {
        const u = await userOf(env, req); if (!isAdmin(env, u.id)) throw new HttpError(403, 'not_admin');
        return out(env, req, await mcpAdmin(env, req));
      }
      // P5 (DT-50…53)
      if (req.method === 'POST' && url.pathname === '/v1/stripe/webhook') return out(env, req, await webhook(env, req));
      if (req.method === 'POST' && url.pathname === '/v1/bisedd/webhook') return out(env, req, await biseddWebhook(env, req)); // DT-193 PromptPay QR
      if (req.method === 'POST' && url.pathname === '/v1/client-error') return out(env, req, await clientError(env, req));
      if (req.method === 'GET' && url.pathname === '/v1/shop') { const u = await gameUser(env, req); return out(env, req, await shop(env, u.id, req)); }
      if (req.method === 'POST' && url.pathname === '/v1/shop/checkout') { const u = await gameUser(env, req); return out(env, req, await checkout(env, req, u.id)); }
      if (req.method === 'GET' && url.pathname === '/v1/shop/history') { const u = await gameUser(env, req); return out(env, req, await history(env, u.id, +(url.searchParams.get('page') ?? 1))); }
      if (req.method === 'POST' && url.pathname === '/v1/shop/verify') { const u = await gameUser(env, req); return out(env, req, await verify(env, req, u.id)); }
      if (req.method === 'POST' && url.pathname === '/v1/shop/buy') { const u = await gameUser(env, req); const r = await buy(env, req, u.id); return out(env, req, await r.json(), r.status); }
      if (req.method === 'GET' && url.pathname === '/v1/admin/stats') {
        const u = await userOf(env, req);
        if (!isAdmin(env, u.id)) throw new HttpError(403, 'not_admin');
        return out(env, req, await stats(env, url));
      }
      if (req.method === 'GET' && url.pathname === '/v1/admin/heat') { // P9 (DT-97) heatmap
        const u = await userOf(env, req); if (!isAdmin(env, u.id)) throw new HttpError(403, 'not_admin');
        return out(env, req, await heat(env, url));
      }
      // P9 (DT-90…93): closed beta → open beta
      // split from rrevx: Google Sign-In directly → the game's own session (docs/SPLIT-PLAN.md)
      if (req.method === 'POST' && url.pathname === '/v1/auth/google') return out(env, req, await googleLogin(env, req));
      if (req.method === 'POST' && url.pathname === '/v1/auth/refresh') return out(env, req, await refresh(env, req));
      if (req.method === 'GET' && url.pathname === '/v1/auth/methods') return out(env, req, await methods(env));
      if (req.method === 'POST' && url.pathname === '/v1/auth/email/start') return out(env, req, await emailStart(env, req));
      if (req.method === 'POST' && url.pathname === '/v1/auth/email/verify') return out(env, req, await emailVerify(env, req));
      if (req.method === 'POST' && url.pathname === '/v1/beta/join') { const u = await userOf(env, req); return out(env, req, await betaJoin(env, req, u.id)); }
      if (url.pathname === '/v1/admin/beta' && (req.method === 'GET' || req.method === 'POST')) {
        const u = await userOf(env, req); if (!isAdmin(env, u.id)) throw new HttpError(403, 'not_admin');
        return out(env, req, await betaAdmin(env, req));
      }
      // P8 (DT-80…87): taken from AaiixZ — progress, daily check-in, invites, tutorial, sources, feedback
      const P8: Record<string, (u: string) => Promise<unknown>> = {
        'GET /v1/progress': (u) => progress(env, u),
        'POST /v1/referral': (u) => claimReferral(env, req, u),
        'POST /v1/tutorial': (u) => tutorial(env, req, u),
        'POST /v1/tutorial/demo': (u) => demoClaim(env, u),
        'POST /v1/partner/join': (u) => portalJoin(env, req, u), // #dino-partner-portal (DT-146…149)
        'GET /v1/arena': (u) => arenaHome(env, u), // P13 Arena (DT-160…165) — off unless config arena_mode allows
        'POST /v1/arena/challenge': (u) => arenaChallenge(env, req, u),
        'POST /v1/arena/accept': (u) => arenaAnswer(env, req, u, true),
        'POST /v1/arena/decline': (u) => arenaAnswer(env, req, u, false),
        'POST /v1/arena/queue': (u) => arenaQueue(env, req, u),
        'POST /v1/arena/team': (u) => arenaTeam(env, req, u),
        'POST /v1/arena/ticket': (u) => arenaTicket(env, req, u),
        'POST /v1/arena/leave': (u) => arenaTicket(env, req, u, true),
        'GET /v1/partner/mine': (u) => portalMine(env, u),
        'GET /v1/partner/report': (u) => portalReport(env, url, u),
        'POST /v1/me/source': (u) => setSource(env, req, u),
        'POST /v1/feedback': (u) => feedback(env, req, u),
        'GET /v1/contest': (u) => contest(env, url, u),
      };
      const p8 = P8[`${req.method} ${url.pathname}`];
      if (p8) {
        const u = await gameUser(env, req); if (!(await hasConsent(env, u.id))) throw new HttpError(403, 'consent_required');
        const r = await p8(u.id);
        if (r instanceof Response) { const h = new Headers(r.headers); for (const [k, v] of Object.entries(cors(env, req))) h.set(k, v); return new Response(r.body, { status: 200, headers: h }); } // CSV
        return out(env, req, r);
      }
      if (env.TEST_HOOKS === '1' && req.method === 'POST' && url.pathname === '/v1/test/xp') { // tests only: jump levels quickly
        const u = await userOf(env, req), b = await req.json<{ n?: number }>();
        const r = await env.PLAYER.get(env.PLAYER.idFromName(u.id)).fetch('https://player/xp', { method: 'POST', body: JSON.stringify({ n: b.n ?? 0 }), headers: { 'x-player': u.id } });
        return out(env, req, await r.json(), r.status);
      }
      if (env.TEST_HOOKS === '1' && req.method === 'POST' && url.pathname === '/v1/test/arena-turn') { // tests only: one Arena turn with fixed dice (DT-161)
        const { resolve, statsOf } = await import('./arena'), { speciesAll } = await import('./rifts');
        const b = await req.json<{ a: string[]; b: string[]; acts: [unknown, unknown]; r: number[]; hp?: number[][]; charge?: number[] }>(), all = await speciesAll(env);
        const team = (ids: string[], k: number) => ids.map((id, i) => { const f = statsOf(all.find((x) => x.id === id)!); if (b.hp?.[k]?.[i] != null) f.hp = b.hp[k][i]; if (i === 0 && b.charge) f.charge = b.charge[k]; return f; });
        const sides: [any, any] = [{ player: 'a', name: 'a', team: team(b.a, 0), active: 0 }, { player: 'b', name: 'b', team: team(b.b, 1), active: 0 }];
        const events = resolve(sides, b.acts as never, b.r);
        return out(env, req, { events, sides });
      }
      if (env.TEST_HOOKS === '1' && req.method === 'POST' && url.pathname === '/v1/test/invites-expire') { // tests only: the shop's open invite codes run out (DT-146)
        const b = await req.json<{ id: number }>(); await env.DB.prepare('update partner_invites set expires_at = 1 where partner_id = ? and used_at is null').bind(b.id).run();
        return out(env, req, { ok: true });
      }
      if (env.TEST_HOOKS === '1' && req.method === 'POST' && url.pathname === '/v1/test/weather') { // tests only: this hour's weather at a point (DT-104)
        const b = await req.json<{ lat: number; lng: number; kind: string; temp: number }>();
        await env.DB.prepare('insert or replace into weather (grid, hour, kind, temp) values (?, ?, ?, ?)').bind(gridOf(b.lat, b.lng), hourOf(Date.now()), b.kind, b.temp).run();
        return out(env, req, { ok: true });
      }
      if (env.TEST_HOOKS === '1' && req.method === 'POST' && url.pathname === '/v1/test/weekly') { // tests only: a week's numbers (DT-105/106)
        const u = await userOf(env, req), b = await req.json<{ ago: number; xp: number; walk_m: number; band: number }>();
        await env.DB.prepare('insert or replace into weekly (week, player_id, xp, walk_m, band) values (?, ?, ?, ?, ?)').bind(weekOf(Date.now()) - (b.ago ?? 0), u.id, b.xp, b.walk_m, b.band ?? 1).run();
        return out(env, req, { ok: true });
      }
      if (env.TEST_HOOKS === '1' && req.method === 'POST' && url.pathname === '/v1/test/captures') { // tests only: fill the log for medals (DT-103)
        const u = await userOf(env, req), b = await req.json<{ species: string; from: number; to: number }>();
        await env.DB.batch(Array.from({ length: Math.max(0, b.to - b.from) }, (_, i) => env.DB.prepare("insert or ignore into captures (player_id, species_id, rift_id, caught_at, score, how) values (?, ?, ?, ?, 1, 'calm')").bind(u.id, b.species, `test:${b.from + i}`, new Date().toISOString())));
        return out(env, req, { ok: true });
      }
      if (env.TEST_HOOKS === '1' && req.method === 'POST' && url.pathname === '/v1/test/boost') { // tests only: DT-176 beginner rifts for this tracker (the test world runs with BEGIN_NEAR_BOOST 1)
        const u = await userOf(env, req), r = await env.PLAYER.get(env.PLAYER.idFromName(u.id)).fetch('https://player/test/boost', { method: 'POST', body: await req.text(), headers: { 'x-player': u.id } });
        return out(env, req, await r.json(), r.status);
      }
      if (env.TEST_HOOKS === '1' && req.method === 'POST' && url.pathname === '/v1/test/bond') { // tests only: set a bond's points / last days (DT-173)
        const u = await userOf(env, req), b = await req.json<{ species: string; pts: number; day: string | null }>();
        await env.DB.prepare('insert into bonds (player_id, species_id, pts, pet_day, play_day) values (?, ?, ?, ?, ?) on conflict (player_id, species_id) do update set pts = excluded.pts, pet_day = excluded.pet_day, play_day = excluded.play_day')
          .bind(u.id, b.species, b.pts, b.day, b.day).run();
        return out(env, req, { ok: true });
      }
      if (req.method === 'POST' && url.pathname === '/v1/daily') {
        const u = await gameUser(env, req); if (!(await hasConsent(env, u.id))) throw new HttpError(403, 'consent_required');
        const r = await env.PLAYER.get(env.PLAYER.idFromName(u.id)).fetch('https://player/daily', { method: 'POST', body: '{}', headers: { 'x-player': u.id } });
        return out(env, req, await r.json(), r.status);
      }
      if (url.pathname === '/v1/admin/feedback' && (req.method === 'GET' || req.method === 'POST')) {
        const u = await userOf(env, req); if (!isAdmin(env, u.id)) throw new HttpError(403, 'not_admin');
        return out(env, req, req.method === 'GET' ? await feedbackList(env, url) : await feedbackSet(env, req));
      }
      // P6 (DT-60…66)
      if (req.method === 'GET' && url.pathname === '/v1/event') return out(env, req, await event(env), 200, 'public, max-age=300');
      if (req.method === 'GET' && url.pathname === '/v1/arena/ws') { // P13: same rules as the raid socket (our pages only; the one-time ticket says who)
        const o = req.headers.get('Origin') ?? '';
        if (o && !(env.ALLOWED_ORIGINS ?? '').split(',').map((x) => x.trim()).includes(o)) throw new HttpError(403, 'bad_origin');
        return arenaSocket(env, url, req);
      }
      if (url.pathname === '/v1/admin/stickers' && (req.method === 'GET' || req.method === 'POST')) {
        const u = await userOf(env, req); if (!isAdmin(env, u.id)) throw new HttpError(403, 'not_admin');
        return out(env, req, await stickersAdmin(env, req));
      }
      if (url.pathname === '/v1/admin/arena' && (req.method === 'GET' || req.method === 'POST')) {
        const u = await userOf(env, req); if (!isAdmin(env, u.id)) throw new HttpError(403, 'not_admin');
        return out(env, req, await arenaAdmin(env, req));
      }
      if (req.method === 'GET' && url.pathname === '/v1/raids/ws') {
        // a WebSocket (no JSON, no CORS headers): only from our pages; the one-time ticket from /v1/raids/join says who it is
        const o = req.headers.get('Origin');
        if (o && !env.ALLOWED_ORIGINS.split(',').map((x) => x.trim()).includes(o)) throw new HttpError(403, 'bad_origin');
        return raidSocket(env, url, req);
      }
      const P6: Record<string, (u: string) => Promise<unknown>> = {
        'GET /v1/social': (u) => social(env, u),
        'POST /v1/friends/add': (u) => addFriend(env, req, u),
        'POST /v1/friends/accept': (u) => acceptFriend(env, req, u),
        'POST /v1/friends/remove': (u) => removeFriend(env, req, u),
        'POST /v1/friends/gift': (u) => sendGift(env, req, u),
        'POST /v1/me/name': (u) => rename(env, u),
        'POST /v1/me/avatar': (u) => saveAvatar(env, req, u), // P7 (DT-67/68)
        'POST /v1/me/bond': (u) => bondAct(env, req, u), // DT-173 bond: pet + play once a day each
        'POST /v1/me/share': (u) => setShare(env, req, u), // P9 (DT-98/99): other trackers' characters on the map
        'GET /v1/nearby': (u) => nearby(env, u),
        'POST /v1/medals/claim': (u) => claimMedal(env, req, u), // P10 (DT-103)
        'GET /v1/club': (u) => club(env, u), // P10 (DT-105/106): clubs + weekly league
        'POST /v1/clubs/create': (u) => createClub(env, u),
        'POST /v1/clubs/join': (u) => joinClub(env, req, u),
        'POST /v1/clubs/leave': (u) => leaveClub(env, u),
        'POST /v1/club/claim': (u) => claimClub(env, u),
        'GET /v1/league': (u) => league(env, u),
        'POST /v1/league/claim': (u) => claimLeague(env, u),
        'POST /v1/team': (u) => chooseTeam(env, req, u),
        'GET /v1/trades': (u) => myTrades(env, u),
        'POST /v1/trades': (u) => startTrade(env, req, u),
      };
      const p6 = P6[`${req.method} ${url.pathname}`];
      if (p6) { const u = await gameUser(env, req); return out(env, req, await p6(u.id)); }
      // the ones that pass the Player/Raid/Trade object's own status through
      const P6S: Record<string, (u: string) => Promise<{ status: number; j: unknown }>> = {
        'POST /v1/gifts/open': (u) => openGift(env, req, u),
        'POST /v1/raids/join': (u) => joinRaid(env, req, u),
        'POST /v1/trades/offer': (u) => tradeAction(env, req, u, 'offer'),
        'POST /v1/trades/confirm': (u) => tradeAction(env, req, u, 'confirm'),
        'POST /v1/trades/cancel': (u) => tradeAction(env, req, u, 'cancel'),
      };
      const p6s = P6S[`${req.method} ${url.pathname}`];
      if (p6s) { const u = await gameUser(env, req); const r = await p6s(u.id); return out(env, req, r.j, r.status); }
      if (req.method === 'POST' && url.pathname === '/v1/stations/checkin') {
        const u = await gameUser(env, req);
        let b: { station?: unknown }; try { b = await req.json(); } catch { throw new HttpError(400, 'bad_json'); }
        const st = await stationById(env, b.station);
        const r = await env.PLAYER.get(env.PLAYER.idFromName(u.id)).fetch('https://player/station/checkin', { method: 'POST', body: JSON.stringify({ station: st }), headers: { 'x-player': u.id } });
        return out(env, req, await r.json(), r.status);
      }
      if (req.method === 'POST' && url.pathname === '/v1/pos') { const u = await gameUser(env, req); if (!(await hasConsent(env, u.id))) throw new HttpError(403, 'consent_required'); }
      const P: Record<string, string> = { 'POST /v1/pos': '/pos', 'GET /v1/rifts': '/rifts', 'POST /v1/rifts/calm/start': '/calm/start', 'POST /v1/rifts/calm/finish': '/calm/finish',
        'POST /v1/rifts/start': '/calm/start', 'POST /v1/rifts/finish': '/calm/finish',
        'GET /v1/traces': '/traces', 'POST /v1/traces/scan': '/traces/scan', 'GET /v1/bag': '/bag', 'POST /v1/eggs/incubate': '/eggs/incubate',
        'GET /v1/missions': '/missions', 'GET /v1/stations': '/stations', 'POST /v1/missions/claim': '/missions/claim', 'POST /v1/reports': '/reports' };
      const to = P[`${req.method} ${url.pathname}`];
      if (to) { const r = await relay(env, req, to); return out(env, req, await r.json(), r.status); }
      return out(env, req, { error: 'not_found' }, 404);
    } catch (e) {
      if (e instanceof HttpError) return out(env, req, { error: e.code }, e.status);
      console.error(e);
      return out(env, req, { error: 'server_error' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
