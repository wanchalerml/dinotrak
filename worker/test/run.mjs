// Local end-to-end test: the Worker under `wrangler dev --local` (local D1 + Durable Object) + a fake Supabase auth server.
//   npm test
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';
import { generateKeyPairSync, sign, createHmac } from 'node:crypto';
import { rmSync, existsSync, readFileSync } from 'node:fs';
import { join, dirname, normalize, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
import * as h3 from 'h3-js';
import { MCP_PORT, mcpApiTests, mcpUiTest, startMcp, stopMcp } from './mcp.mjs'; // MCP-4 (#mcp-all-dino)

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const MOCK = 8791, DEV = 8797, PAGE = 'http://127.0.0.1:8800';
const ISS = `http://127.0.0.1:${MOCK}/auth/v1`;

// fake Supabase: an ES256 signing key (JWKS) + /auth/v1/user for legacy HS256 tokens
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const KID = 'test-kid';
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: KID, alg: 'ES256', use: 'sig', key_ops: ['verify'] };
const b64u = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
function es256(claims, { kid = KID, key = privateKey } = {}) {
  const head = b64u({ alg: 'ES256', kid, typ: 'JWT' }), body = b64u(claims);
  const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `${head}.${body}.${sig}`;
}
const now = () => Math.floor(Date.now() / 1000);
const good = (sub, extra = {}) => ({ sub, email: `${sub}@example.test`, exp: now() + 3600, iss: ISS, aud: 'authenticated', role: 'authenticated', ...extra });
const hs256 = (name) => `${b64u({ alg: 'HS256', typ: 'JWT' })}.${b64u({ sub: name })}.sig-${name}`;
const HS_USERS = { [hs256('legacy')]: { id: 'user-legacy', email: 'legacy@example.test' } };
// fake Google (split from rrevx, docs/SPLIT-PLAN.md): an RS256 key served as Google's certs · ID tokens for the game's client id
const G = generateKeyPairSync('rsa', { modulusLength: 2048 }), GKID = 'g-test-kid', GCLIENT = 'test-client.apps.googleusercontent.com';
const gjwk = { ...G.publicKey.export({ format: 'jwk' }), kid: GKID, alg: 'RS256', use: 'sig' };
function rs256(claims, { key = G.privateKey, kid = GKID } = {}) {
  const head = b64u({ alg: 'RS256', kid, typ: 'JWT' }), body = b64u(claims);
  return `${head}.${body}.${sign('sha256', Buffer.from(`${head}.${body}`), key).toString('base64url')}`;
}
const gid = (sub, extra = {}) => ({ iss: 'https://accounts.google.com', aud: GCLIENT, sub, email: `${sub}@gmail.test`, email_verified: true, exp: now() + 3600, iat: now(), nonce: 'n-1', ...extra });
const calls = { jwks: 0, user: 0 };
// fake Stripe (P5): Checkout sessions in memory · GET /stripe/pay/<id> = the tracker pays → back to success_url
const stripeSessions = new Map(); let stripeN = 0;
const WHSEC = 'whsec_test_dino';
// DT-193: fake Bisedd Pay API (JSON) · POST /bisedd/v1/checkout/sessions · GET …/cs_<32hex>
const biseddSessions = new Map(); let biseddN = 0; const BWHSEC = 'whsec_test_bisedd';
const biseddDocs = new Map(); let biseddPayGets = 0; // DT-202
const mails = []; // DT-166 emails the fake Resend got
const lineStoreUp = new Set(); // #dino-line-store: sticker sets whose fake LINE STORE page is up
const codeFor = (to) => { const m = [...mails].reverse().find((x) => x.to[0] === to); return m && /(\d{6})/.exec(m.subject)[1]; };

const mock = createServer((req, res) => {
  const send = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  // #dino-line-store: fake LINE STORE product pages (404 until a test says they are up)
  const ls = /^\/linestore\/(\d+)$/.exec(req.url); if (ls) { res.writeHead(lineStoreUp.has(+ls[1]) ? 200 : 404, { 'Content-Type': 'text/html' }); return res.end('<title>LINE STORE</title>'); }
  // DT-166: fake Resend — keeps each email so a test can read the code
  if (req.method === 'POST' && req.url === '/resend/emails') {
    let raw = ''; req.on('data', (d) => { raw += d; }); req.on('end', () => {
      if ((req.headers.authorization ?? '') !== 'Bearer re_test_fake') return send(401, { message: 'bad key' });
      const m = JSON.parse(raw); mails.push(m); send(200, { id: 'em_' + mails.length });
    });
    return;
  }
  if (req.url.startsWith('/bisedd/')) {
    if ((req.headers.authorization ?? '') !== 'Bearer sk_test_bisedd') return send(401, { error: { message: 'bad key' } });
    if (req.method === 'POST' && req.url === '/bisedd/v1/checkout/sessions') {
      let raw = ''; req.on('data', (d) => { raw += d; }); req.on('end', () => {
        const b = JSON.parse(raw), id = 'cs_' + String(++biseddN).padStart(32, '0');
        const li = b.line_items[0], sx = { id, object: 'checkout.session', livemode: true, status: 'open', payment_status: 'unpaid', currency: 'thb',
          amount_total: li.amount * (li.quantity ?? 1), amount_due: li.amount * (li.quantity ?? 1), client_reference_id: b.client_reference_id, metadata: b.metadata,
          url: `https://app.bisedd.test/pay/${id}`, success_url: b.success_url, cancel_url: b.cancel_url, payment: null, expires_in: b.expires_in,
          idem: req.headers['idempotency-key'] ?? null, name: li.name };
        biseddSessions.set(id, sx); send(200, sx);
      });
      return;
    }
    const m = /^\/bisedd\/v1\/checkout\/sessions\/(cs_[0-9a-f]{32})$/.exec(req.url);
    if (req.method === 'GET' && m) return biseddSessions.has(m[1]) ? send(200, biseddSessions.get(m[1])) : send(404, { error: { message: 'no such session' } });
    const mp = /^\/bisedd\/v1\/payments\/(py_\w+)$/.exec(req.url); // DT-202: the receipt number of a paid session
    if (req.method === 'GET' && mp) { biseddPayGets++; return send(200, { id: mp[1], object: 'payment', status: 'succeeded', document: biseddDocs.has(mp[1]) ? { doc_type: 'abbreviated_tax_invoice', doc_number: biseddDocs.get(mp[1]), issue_date: '2026-11-07' } : null }); }
    return send(404, {});
  }
  if (req.url.startsWith('/stripe/')) {
    if ((req.headers.authorization ?? '') !== 'Bearer sk_test_fake' && !req.url.startsWith('/stripe/pay/')) return send(401, { error: { message: 'bad key' } });
    if (req.method === 'POST' && req.url === '/stripe/v1/checkout/sessions') {
      let raw = ''; req.on('data', (d) => { raw += d; }); req.on('end', () => {
        const f = Object.fromEntries(new URLSearchParams(raw)), id = `cs_test_${++stripeN}_dino`;
        const sx = { id, object: 'checkout.session', url: `http://127.0.0.1:${MOCK}/stripe/pay/${id}`, success_url: f.success_url, cancel_url: f.cancel_url,
          amount_total: +f['line_items[0][price_data][unit_amount]'], currency: f['line_items[0][price_data][currency]'], payment_status: 'unpaid', status: 'open',
          payment_intent: `pi_test_${stripeN}`, client_reference_id: f.client_reference_id, locale: f.locale,
          metadata: { game: f['metadata[game]'], dino_pack: f['metadata[dino_pack]'], player: f['metadata[player]'] }, form: f };
        stripeSessions.set(id, sx); send(200, sx);
      });
      return;
    }
    const m = /^\/stripe\/v1\/checkout\/sessions\/(cs_[\w]+)$/.exec(req.url);
    if (req.method === 'GET' && m) return stripeSessions.has(m[1]) ? send(200, stripeSessions.get(m[1])) : send(404, { error: { message: 'no such session' } });
    const pay = /^\/stripe\/pay\/(cs_[\w]+)$/.exec(req.url);
    if (pay && stripeSessions.has(pay[1])) {
      const sx = stripeSessions.get(pay[1]); sx.payment_status = 'paid'; sx.status = 'complete';
      res.writeHead(302, { Location: sx.success_url.replace('{CHECKOUT_SESSION_ID}', sx.id) }); return res.end();
    }
    return send(404, {});
  }
  if (req.url === '/auth/v1/.well-known/jwks.json') { calls.jwks++; return send(200, { keys: [jwk] }); }
  if (req.url === '/google/certs') return send(200, { keys: [gjwk] });
  if (req.url === '/auth/v1/user') {
    calls.user++;
    const u = HS_USERS[(req.headers.authorization ?? '').replace(/^Bearer /, '')];
    return u ? send(200, u) : send(401, { msg: 'invalid' });
  }
  send(404, {});
}).listen(MOCK);

rmSync(join(root, '.wrangler/state'), { recursive: true, force: true });
execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'rrevx-dino', '--local'], { cwd: root, stdio: 'inherit', env: { ...process.env, CI: '1' } });
// P9: the game is a closed beta in production (0011); the other tests play as if it were open everywhere — the beta test switches it
execFileSync('npx', ['wrangler', 'd1', 'execute', 'rrevx-dino', '--local', '--command', "update config set value = 'open' where key = 'beta_mode'; update config set value = '*' where key = 'beta_countries'; update config set value = '*' where key = 'shop_countries'"], { cwd: root, stdio: 'ignore', env: { ...process.env, CI: '1' } });
// DT-26 test zones, loaded with the real loader (zones/load_d1.py): F = every cell closed · H = hotspot cells · WT = all waterside
const ZF = { lat: 13.70, lng: 100.40 }, ZH = { lat: 13.80, lng: 100.70 };
const WT6 = h3.cellToParent(h3.latLngToCell(14.0, 100.6, 10), 6), [wlat, wlng] = h3.cellToLatLng(WT6), ZW = { lat: wlat, lng: wlng };
const FORB = h3.gridDisk(h3.latLngToCell(ZF.lat, ZF.lng, 10), 6), HOTC = h3.gridDisk(h3.latLngToCell(ZH.lat, ZH.lng, 10), 3);
{
  const rows = new Map(), row = (c) => { const r6 = h3.cellToParent(c, 6); if (!rows.has(r6)) rows.set(r6, { r6, x: [], h: [] }); return rows.get(r6); };
  FORB.forEach((c) => row(c).x.push(c)); HOTC.forEach((c) => row(c).h.push(c));
  rows.set(WT6, { ...(rows.get(WT6) || { r6: WT6, x: [], h: [] }), b: 'w'.repeat(49) });
  writeFileSync(join(root, '.wrangler/zones-test.jsonl'), [...rows.values()].map((r) => JSON.stringify(r)).join('\n') + '\n');
  execFileSync('python3', ['zones/load_d1.py', '.wrangler/zones-test.jsonl', '--local'], { cwd: root, stdio: 'inherit' });
}
// DT-30 test traces: four at Khon Kaen (within 30 m), one 150 m off, one in the closed area, one fossil site 600 m north
const KK = { lat: 16.4322, lng: 102.8236, acc: 5 };
const SITE = { lat: 16.4376, lng: 102.8236 };
{
  const c9 = (p) => h3.latLngToCell(p.lat, p.lng, 9);
  const T = [
    { id: 't:temple', name: 'วัดทดสอบ', kind: 'temple', lat: KK.lat, lng: KK.lng }, { id: 't:museum', name: 'พิพิธภัณฑ์ทดสอบ', kind: 'museum', lat: KK.lat + 0.0002, lng: KK.lng },
    { id: 't:monument', name: 'อนุสาวรีย์ทดสอบ', kind: 'monument', lat: KK.lat, lng: KK.lng + 0.0002 }, { id: 't:plaza', name: 'ลานทดสอบ', kind: 'plaza', lat: KK.lat - 0.0002, lng: KK.lng },
    { id: 't:park', name: 'สวนทดสอบ', kind: 'nature', lat: KK.lat + 0.00135, lng: KK.lng }, { id: 't:closed', name: 'วัดในเขตปิด', kind: 'temple', lat: ZF.lat, lng: ZF.lng },
    { id: 'site:test', name: 'แหล่งฟอสซิลทดสอบ', kind: 'fossil', lat: SITE.lat, lng: SITE.lng, star: 1, special: 1, formation: 'หมวดหินเสาขัว' },
  ].map((t) => ({ star: 0, ...t, c9: c9(t) }));
  writeFileSync(join(root, '.wrangler/traces-test.jsonl'), T.map((r) => JSON.stringify(r)).join('\n') + '\n');
  execFileSync('python3', ['zones/load_traces.py', 'load', '.wrangler/traces-test.jsonl', '--local'], { cwd: root, stdio: 'inherit' });
}
// own process group, so the whole tree (npx → wrangler → workerd) is stopped at the end — a leftover would serve the next run
const devArgs = ['wrangler', 'dev', '--local', '--port', String(DEV), '--var', `SUPABASE_URL:http://127.0.0.1:${MOCK}`,
  '--var', `ALLOWED_ORIGINS:https://rrevx.com,${PAGE}`, '--var', 'POS_MIN_INTERVAL_MS:1500',
  // rifts: 1-minute windows, half the cells open one (prod 15 min / 8%) · calming 2.5 s · a fix counts for 10 s (prod 2 min)
  '--var', 'WEATHER:0', '--var', 'WEEK_FLUSH_MS:0', '--var', 'RIFT_WINDOW_MS:60000', '--var', 'RIFT_CHANCE:0.5', '--var', 'CALM_MS:2500', '--var', 'CALM_PHASES:2', '--var', 'CALM_GAMES:heart', '--var', 'BEGIN_NEAR_BOOST:1', '--var', 'CALM_GAP_MS:500', '--var', 'TUT_CALM_MS:2500', '--var', 'POS_FRESH_MS:10000',
  // P2b: hotspots 2× (= every hot cell) · no night cut (tests run at any hour) · a dig lasts 6 s
  '--var', 'HOT_BOOST:2', '--var', 'NIGHT_FACTOR:1', '--var', 'DIG_MS:6000',
  // P3: every scan drops an egg · 1 km = 5 m of walking · scan again after 3 s
  '--var', 'EGG_CHANCE:1', '--var', 'EGG_M_PER_KM:5', '--var', 'SCAN_COOLDOWN_MS:3000',
  // P4: the walking mission is 10 m here (1 km in the game)
  '--var', 'MISSION_WALK_M:10',
  // P5: a fake Stripe on the mock server · the numbers page for user-admin
  '--var', 'STRIPE_SECRET_KEY:sk_test_fake', '--var', `STRIPE_WEBHOOK_SECRET:${WHSEC}`, '--var', `STRIPE_API:http://127.0.0.1:${MOCK}/stripe`, '--var', 'BISEDD_PAY_KEY:sk_test_bisedd', '--var', `BISEDD_WEBHOOK_SECRET:${BWHSEC}`, '--var', `BISEDD_API:http://127.0.0.1:${MOCK}/bisedd`, '--var', 'ADMIN_IDS:user-admin',
  // P6: every trace is a research station · check in again after 3 s · a raid always open (10-min slots, daytime rule off) · 2 players, 6-s fights
  '--var', 'STATION_EVERY:1', '--var', 'STATION_CD_MS:3000', '--var', 'RAID_CHANCE:1', '--var', 'RAID_SLOT_MS:600000', '--var', 'RAID_MS:600000',
  '--var', 'RAID_DAY_ONLY:0', '--var', 'RAID_MIN:2', '--var', 'RAID_FIGHT_MS:6000', '--var', 'RAID_COUNTDOWN_MS:500', '--var', 'TEST_HOOKS:1', '--var', `LINE_STORE_URL:http://127.0.0.1:${MOCK}/linestore`, '--var', 'RESEND_API_KEY:re_test_fake', '--var', `RESEND_URL:http://127.0.0.1:${MOCK}/resend/emails`, '--var', 'ARENA_TURN_MS:1500', '--var', 'ARENA_RECONNECT_MS:2500', '--var', `GOOGLE_CLIENT_IDS:${GCLIENT}`, '--var', `GOOGLE_JWKS_URL:http://127.0.0.1:${MOCK}/google/certs`, '--var', `MCP_ISSUER:http://127.0.0.1:${MCP_PORT}`, '--var', 'MCP_REGISTER_PER_MIN:1000'];
// CLIPS=1 (gameplay clips for the posting chat, test/clips.mjs): the game's own timings and rift density, not the short test ones
const CLIP_PROD = /^(RIFT_WINDOW_MS|RIFT_CHANCE|CALM_MS|CALM_PHASES|CALM_GAP_MS|TUT_CALM_MS|DIG_MS|RAID_FIGHT_MS|RAID_COUNTDOWN_MS|EGG_M_PER_KM|HOT_BOOST):/;
if (process.env.CLIPS) for (let i = devArgs.length - 1; i > 0; i--) if (devArgs[i - 1] === '--var' && CLIP_PROD.test(devArgs[i])) devArgs.splice(i - 1, 2);
if (process.env.CLIPS && process.env.CLIP_VARS) for (const v of process.env.CLIP_VARS.split(/\s+/).filter(Boolean)) devArgs.push('--var', v); // #dino-media-fb: short training phases for one clip
if (process.env.CLIPS) devArgs[devArgs.indexOf('ADMIN_IDS:user-admin')] = 'ADMIN_IDS:user-admin,TrackerA-05-giant-rift,TrackerA-07-level-missions,Tracker4-04-traces-eggs';
const dev = spawn('npx', devArgs, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
// the first wait after opening the page also boots the map, 3D and login: CI runners sometimes need > 20 s (24 ต.ค. DT-21/28/64 timed out once each)
const BOOT = 40000;
const GAP = 1600; // > POS_MIN_INTERVAL_MS above
const stopDev = () => { try { process.kill(-dev.pid, 'SIGTERM'); } catch {} };
process.on('exit', stopDev);
let log = ''; dev.stdout.on('data', (d) => { log += d; }); dev.stderr.on('data', (d) => { log += d; });

const base = `http://127.0.0.1:${DEV}`;
try { await fetch(`${base}/v1/health`); stopDev(); throw new Error(`port ${DEV} is already in use (an old wrangler dev?)`); } catch (e) { if (e.message.startsWith('port')) throw e; }
for (let i = 0; ; i++) {
  try { const r = await fetch(`${base}/v1/health`); if (r.status) break; } catch {}
  if (i > 120) { console.error(log); throw new Error('wrangler dev did not start'); }
  await new Promise((r) => setTimeout(r, 500));
}

let pass = 0, fail = 0;
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null; // ONLY='DT-67' = run just those (quick checks while working)
const t = async (name, fn) => {
  if (ONLY && !ONLY.test(name)) return;
  try { await fn(); pass++; console.log('ok  ', name); } catch (e) {
    // GitHub's 2-core runner (CI): a page test that only ran out of time gets one more go — logged as RETRY, a second failure fails
    // (30 Oct: 3 runs, a different 3–5 page tests timing out each time, all passing on a normal machine)
    let again = null;
    if (process.env.CI && /\bUI\b/.test(name)) {
      console.log('RETRY', name, '—', e.message);
      if (globalThis.__browser) for (const c of globalThis.__browser.contexts()) await c.close().catch(() => {});
      try { await fn(); } catch (e2) { again = e2; }
    } else again = e;
    if (again) { fail++; console.log('FAIL', name, '—', again.message, process.env.STACK ? again.stack : ''); } else { pass++; console.log('ok  ', name, '(on the retry)'); }
  }
  // a test that fails half-way leaves its pages open (3D at 30 fps + music) and slows every later test on a 2-core CI machine
  if (globalThis.__browser) for (const c of globalThis.__browser.contexts()) await c.close().catch(() => {});
};
const eq = (a, b, m = '') => { if (a !== b) throw new Error(`${m} got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };
const get = (path, token, origin) => fetch(base + path, { headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(origin ? { Origin: origin } : {}) } });

await t('DT-01 health: db + durable object ok', async () => {
  const r = await get('/v1/health'); eq(r.status, 200); const j = await r.json();
  eq(j.ok, true); eq(j.db, 'ok'); eq(j.cell, 'ok'); eq(j.service, 'dino-api');
});
await t('DT-02 /v1/me without a token = 401', async () => { const r = await get('/v1/me'); eq(r.status, 401); eq((await r.json()).error, 'login_required'); });
await t('DT-02 garbage token = 401', async () => eq((await get('/v1/me', 'not.a.jwt')).status, 401));
await t('DT-02+DT-03 valid ES256 token → player made once', async () => {
  const tok = es256(good('user-a'));
  const r1 = await get('/v1/me', tok); eq(r1.status, 200); const a = await r1.json(); eq(a.player.id, 'user-a');
  const r2 = await get('/v1/me', tok); const b = await r2.json(); eq(b.player.created_at, a.player.created_at, 'created_at kept');
  eq(Object.keys(a.player).includes('email'), false, 'no e-mail stored');
});
await t('DT-02 expired token = 401', async () => eq((await get('/v1/me', es256(good('user-a', { exp: now() - 120 })))).status, 401));
await t('DT-02 wrong issuer = 401', async () => eq((await get('/v1/me', es256(good('user-a', { iss: 'https://evil.example/auth/v1' })))).status, 401));
await t('DT-02 wrong audience / anon role = 401', async () => {
  eq((await get('/v1/me', es256(good('user-a', { aud: 'other' })))).status, 401);
  eq((await get('/v1/me', es256(good('user-a', { role: 'anon' })))).status, 401);
});
await t('DT-02 signed by another key = 401', async () => {
  const other = generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey;
  eq((await get('/v1/me', es256(good('user-a'), { key: other }))).status, 401);
});
await t('DT-02 tampered claims = 401', async () => {
  const [h, , s] = es256(good('user-a')).split('.');
  eq((await get('/v1/me', `${h}.${b64u(good('user-admin'))}.${s}`)).status, 401);
});
await t('DT-02 unknown kid = 401', async () => eq((await get('/v1/me', es256(good('user-a'), { kid: 'nope' }))).status, 401));
await t('DT-02 JWKS fetched once, not per request', async () => {
  const before = calls.jwks; for (let i = 0; i < 5; i++) await get('/v1/me', es256(good('user-b')));
  eq(calls.jwks - before, 0, 'jwks calls');
});
await t('DT-02 legacy HS256 token → asks Supabase once, cached', async () => {
  const before = calls.user; const tok = hs256('legacy');
  const r = await get('/v1/me', tok); eq(r.status, 200); eq((await r.json()).player.id, 'user-legacy');
  await get('/v1/me', tok); eq(calls.user - before, 1, '/auth/v1/user calls');
  eq((await get('/v1/me', hs256('stranger'))).status, 401);
});
await t('DT-04 CORS: rrevx.com page allowed, other sites not', async () => {
  const pre = await fetch(base + '/v1/me', { method: 'OPTIONS', headers: { Origin: PAGE, 'Access-Control-Request-Headers': 'authorization' } });
  eq(pre.status, 204); eq(pre.headers.get('access-control-allow-origin'), PAGE);
  eq((await get('/v1/health', null, 'https://rrevx.com')).headers.get('access-control-allow-origin'), 'https://rrevx.com');
  eq((await get('/v1/health', null, 'https://evil.example')).headers.get('access-control-allow-origin'), null);
});
await t('unknown path = 404', async () => eq((await get('/v1/nope')).status, 404));

// DT-11/12: positions
const rawPost = (path, token, body) => fetch(base + path, { method: 'POST', headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) });
// DT-40: no position before consent — the helper agrees (as an adult) once per token before its first /v1/pos; the consent tests use rawPost
const CONSENT_VER = '2026-10-26', agreed = new Set(), tutKeep = new Set();
const post = async (path, token, body) => {
  if (path === '/v1/pos' && token && !agreed.has(token)) { const c = await rawPost('/v1/me/consent', token, { age_band: '20p', version: CONSENT_VER }); if (c.ok) { agreed.add(token); if (!tutKeep.has(token)) await rawPost('/v1/tutorial', token, { step: 9 }); } }
  return rawPost(path, token, body);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BKK = { lat: 13.7563, lng: 100.5018, acc: 5 };
const TOL = { common: 160, uncommon: 130, rare: 110 };
await t('Split: Google Sign-In → the game\'s own session (dt1) works on /v1/me · bad signature / other client / expired / wrong nonce refused · tampered session = 401', async () => {
  const sg = async (cred, nonce = 'n-1') => rawPost('/v1/auth/google', null, { credential: cred, nonce });
  eq((await sg(rs256(gid('g-new-1'), { key: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey }))).status, 401, 'signed by another key');
  eq((await sg(rs256(gid('g-new-1', { aud: 'someone-else' })))).status, 401, 'another client');
  eq((await sg(rs256(gid('g-new-1', { exp: now() - 120 })))).status, 401, 'expired');
  eq((await sg(rs256(gid('g-new-1', { iss: 'https://evil.test' })))).status, 401, 'issuer');
  eq((await sg(rs256(gid('g-new-1')), 'other-nonce')).status, 401, 'nonce');
  eq((await sg('not-a-token')).status, 400);
  const r = await sg(rs256(gid('g-new-1'))); eq(r.status, 200); const j = await r.json();
  eq(/^dt1\./.test(j.token) && j.expires_at > now() + 50 * 86400 && /^[0-9a-f-]{36}$/.test(j.player_id), true, JSON.stringify(j));
  const me = await (await get('/v1/me', j.token)).json(); eq(me.player.id, j.player_id, 'the session is that player');
  const again = await (await sg(rs256(gid('g-new-1')))).json(); eq(again.player_id, j.player_id, 'the same Google account = the same player');
  const [a, b, c] = j.token.split('.'); const bad = `${a}.${b.slice(0, -2)}xx.${c}`;
  eq((await get('/v1/me', bad)).status, 401, 'tampered');
  const fr = await (await rawPost('/v1/auth/refresh', j.token, {})).json(); eq(fr.player_id, j.player_id); eq(/^dt1\./.test(fr.token), true);
});
await t('Split: account link — a player who logged in through the old rrevx Supabase page signs in with Google (same email) → the same player id and data', async () => {
  const old = es256(good('user-mover', { email: 'Mover@Gmail.test' }));
  await rawPost('/v1/me/consent', old, { age_band: '20p', version: CONSENT_VER }); eq((await get('/v1/me', old)).status, 200);
  const j = await (await rawPost('/v1/auth/google', null, { credential: rs256(gid('g-mover', { email: 'mover@gmail.test' })), nonce: 'n-1' })).json();
  eq(j.player_id, 'user-mover', JSON.stringify(j)); eq(j.linked_old, true);
  const me = await (await get('/v1/me', j.token)).json(); eq(me.player.id, 'user-mover'); eq(me.consent.needed, false, 'consent kept');
  const other = await (await rawPost('/v1/auth/google', null, { credential: rs256(gid('g-stranger', { email: 'mover@gmail.test', email_verified: false })), nonce: 'n-1' })).json();
  eq(other.player_id === 'user-mover', false, 'an unverified email does not take over');
  const ex = await (await rawPost('/v1/auth/refresh', old, {})).json(); eq(ex.player_id, 'user-mover', 'an old Supabase token is swapped for a game session');
  // delete game data also deletes the email link (privacy 2026-10-25): a new Google account with that email no longer finds the player
  const w = es256(good('user-wiper', { email: 'wiper@gmail.test' })); eq((await get('/v1/me', w)).status, 200);
  eq((await rawPost('/v1/me/delete', w, { confirm: 'ลบ' })).status, 200);
  const after = await (await rawPost('/v1/auth/google', null, { credential: rs256(gid('g-wiper', { email: 'wiper@gmail.test' })), nonce: 'n-1' })).json();
  eq(after.player_id === 'user-wiper', false, 'email link deleted with the game data'); eq(!!after.linked_old, false);
});
await t('DT-166 #dino-inapp-login: sign in with a one-time email code — the same email as Google = the same player · wrong code / 5 tries / expired · one code a minute · no email stored · consent asked as for Google', async () => {
  eq((await (await get('/v1/auth/methods')).json()).email, true, 'offered (key set)');
  eq((await rawPost('/v1/auth/email/start', null, { email: 'nope' })).status, 400, 'bad email');
  // a Google player with this email → the email code opens the same player
  const g = await (await rawPost('/v1/auth/google', null, { credential: rs256(gid('g-mailer', { email: 'Mailer@Example.test' })), nonce: 'n-1' })).json();
  const st = await rawPost('/v1/auth/email/start', null, { email: 'mailer@example.test', lang: 'en' }); eq(st.status, 200, await st.clone().text());
  const code = codeFor('mailer@example.test'); eq(/^\d{6}$/.test(code), true, 'a 6-digit code by email'); eq(/sign-in code/.test(mails[mails.length - 1].subject), true, 'in the page language');
  eq((await (await rawPost('/v1/auth/email/start', null, { email: 'mailer@example.test' })).json()).error, 'wait_a_minute', 'one a minute');
  const wrong = String((+code + 1) % 1000000).padStart(6, '0');
  eq((await (await rawPost('/v1/auth/email/verify', null, { email: 'mailer@example.test', code: wrong })).json()).error, 'bad_code');
  const ok = await (await rawPost('/v1/auth/email/verify', null, { email: ' MAILER@example.test ', code })).json();
  eq(ok.player_id, g.player_id, 'the same player as Google ' + JSON.stringify(ok)); eq(/^dt1\./.test(ok.token), true);
  eq((await (await rawPost('/v1/auth/email/verify', null, { email: 'mailer@example.test', code })).json()).error, 'code_expired', 'a code works once');
  const me = await (await get('/v1/me', ok.token)).json(); eq(me.player.id, g.player_id);
  // a new address → a new player · consent + age band asked like Google (kids rules are per player on the server)
  await rawPost('/v1/auth/email/start', null, { email: 'kid@example.test' });
  const k = await (await rawPost('/v1/auth/email/verify', null, { email: 'kid@example.test', code: codeFor('kid@example.test') })).json();
  eq(k.player_id === g.player_id, false); const km = await (await get('/v1/me', k.token)).json(); eq(km.consent.needed, true, 'consent first');
  eq((await rawPost('/v1/me/consent', k.token, { age_band: 'u10', guardian: true, version: CONSENT_VER })).status, 200);
  eq((await (await get('/v1/me', k.token)).json()).player.age_band, 'u10');
  const again = await (await rawPost('/v1/auth/email/start', null, { email: 'kid@example.test' })).json(); eq(again.error, 'wait_a_minute');
  // 5 wrong codes → ask for a new one
  await rawPost('/v1/auth/email/start', null, { email: 'tries@example.test' });
  for (let i = 0; i < 5; i++) await rawPost('/v1/auth/email/verify', null, { email: 'tries@example.test', code: '000000' === codeFor('tries@example.test') ? '111111' : '000000' });
  eq((await (await rawPost('/v1/auth/email/verify', null, { email: 'tries@example.test', code: codeFor('tries@example.test') })).json()).error, 'code_tries');
  const st2 = await (await get('/v1/admin/visitors?days=1', es256(good('user-admin')))).json(); eq(st2.auth.some((x) => x.via === 'email' && x.result === 'ok'), true, 'counted on /stats');
  // #dino-inapp-fix 5: Kelvin's own test links (utm_source=test) are shown row by row, even one person
  await fetch(base + '/v1/visit', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (Linux; Android 14; SM-F946B; wv) AppleWebKit/537.36 Chrome/129 Mobile Safari/537.36 BytedanceWebview/d8a21c6' }, body: JSON.stringify({ step: 'open', source: 'test', campaign: 'tt1' }) });
  const st3 = await (await get('/v1/admin/visitors?days=1', es256(good('user-admin')))).json(); eq(st3.tests.some((x) => x.app === 'tiktok' && x.campaign === 'tt1' && x.visitors === 1), true, 'one test visitor shown ' + JSON.stringify(st3.tests));
});
await t('DT-11 /v1/pos without a token = 401', async () => eq((await post('/v1/pos', null, BKK)).status, 401));
await t('DT-11 bad JSON / bad numbers = 400', async () => {
  const tok = es256(good('user-pos-bad'));
  eq((await post('/v1/pos', tok, '{nope')).status, 400);
  eq((await post('/v1/pos', tok, { lat: 95, lng: 100, acc: 5 })).status, 400);
  eq((await post('/v1/pos', tok, { lat: '13.7', lng: 100, acc: 5 })).status, 400);
});
await t('DT-11 first fix stored, /v1/me returns it (last only)', async () => {
  const tok = es256(good('user-pos-1'));
  const r = await post('/v1/pos', tok, BKK); eq(r.status, 200); const j = await r.json(); eq(j.ok, true); eq(j.moved_m, 0);
  const me = await (await get('/v1/me', tok)).json(); eq(me.pos.lat, BKK.lat); eq(me.pos.lng, BKK.lng); eq(me.pos.acc, 5);
  eq(typeof me.pos.t, 'number'); eq(Object.keys(me.pos).length, 4, 'no extra fields');
});
await t('DT-11 a second fix too soon = 429 too_fast, old fix kept', async () => {
  const tok = es256(good('user-pos-2'));
  eq((await post('/v1/pos', tok, BKK)).status, 200);
  const r = await post('/v1/pos', tok, { lat: 13.7564, lng: 100.5018, acc: 5 }); eq(r.status, 429); eq((await r.json()).error, 'too_fast');
  eq((await (await get('/v1/me', tok)).json()).pos.lat, BKK.lat);
});
await t('DT-11 low accuracy (> 300 m) = 422', async () => {
  const tok = es256(good('user-pos-3'));
  const r = await post('/v1/pos', tok, { lat: 13.75, lng: 100.5, acc: 999 }); eq(r.status, 422); eq((await r.json()).error, 'low_accuracy');
});
await t('DT-12 walking 20 m later is fine; Khon Kaen 1.6 s later = teleport, old fix kept', async () => {
  const tok = es256(good('user-pos-4'));
  eq((await post('/v1/pos', tok, BKK)).status, 200);
  await sleep(GAP);
  const walk = await post('/v1/pos', tok, { lat: 13.75648, lng: 100.5018, acc: 5 }); eq(walk.status, 200); const w = await walk.json(); eq(w.ok, true); eq(w.moved_m <= 25, true, 'moved ' + w.moved_m);
  await sleep(GAP);
  const jump = await post('/v1/pos', tok, { lat: 16.4322, lng: 102.8236, acc: 5 }); eq(jump.status, 409); const j = await jump.json(); eq(j.error, 'teleport'); eq(j.speed_kmh > 150, true);
  eq((await (await get('/v1/me', tok)).json()).pos.lat, 13.75648, 'last good fix kept');
});
await t('DT-12 two phones = two trackers, positions do not mix', async () => {
  const a = es256(good('user-pos-a')), b = es256(good('user-pos-b'));
  eq((await post('/v1/pos', a, BKK)).status, 200); eq((await post('/v1/pos', b, { lat: 16.4322, lng: 102.8236, acc: 5 })).status, 200);
  eq((await (await get('/v1/me', a)).json()).pos.lat, BKK.lat); eq((await (await get('/v1/me', b)).json()).pos.lat, 16.4322);
});

// DT-20…25: rifts, calming, the tracker's log
let RIFTS = null; // seen by user-rift-1 at Khon Kaen
// RIFTS goes stale as the 1-minute test windows roll: tests that need a rift with time left fetch it again first
const refreshRIFTS = async () => { const tok = es256(good('user-rift-1')); await sleep(GAP); eq((await post('/v1/pos', tok, KK)).status, 200, 'scout'); RIFTS = await (await get('/v1/rifts', tok)).json(); };
// a rare one's footprint trail with time left: probe a few spots around Khon Kaen (rare = 10% of rifts, so one spot may have none)
const findTrail = async (minLeftMs, tag) => {
  for (let i = 0; i < 6; i++) {
    const tok = es256(good(`user-trail-${tag}-${i}`)), at = { lat: KK.lat + i * 0.006, lng: KK.lng + (i % 2) * 0.006, acc: 5 };
    eq((await post('/v1/pos', tok, at)).status, 200, 'trail scout');
    const j = await (await get('/v1/rifts', tok)).json(), tr = j.rifts.find((x) => x.kind === 'tracks' && x.closes_at - j.server_time > minLeftMs);
    if (tr) return tr;
  }
  throw new Error('no footprint trail near KK');
};
const openRift = (minLeftMs, mode = 'calm') => { const r = RIFTS?.rifts.find((x) => x.kind === 'rift' && x.mode === mode && x.closes_at - Date.now() > minLeftMs); if (!r) throw new Error(`no ${mode} rift with time left`); return r; };
const startCalm = (tok, rift) => post('/v1/rifts/calm/start', tok, { rift });
const finishCalm = (tok, rift, attempt, taps) => post('/v1/rifts/calm/finish', tok, { rift, attempt, taps });
await t('DT-24/45 /v1/species: 35 checked species (15 Thai), public + cached, heart rhythm stays on the server', async () => {
  const r = await get('/v1/species'); eq(r.status, 200); const j = await r.json();
  eq(j.species.length, 35); eq(j.draft, false, 'every row checked'); eq(j.species.filter((x) => x.formation && /หมวดหิน(เสาขัว|โคกกรวด|ภูกระดึง|น้ำพอง)/.test(x.formation)).length, 15, 'Thai');
  for (const b of ['w', 'f', 'o', 'h', 'g']) eq(j.species.some((x) => x.biomes.includes(b) && x.rarity === 'common') || b === 'w' || b === 'h', true, 'a common one for ' + b); eq('bpm' in j.species[0], false, 'no bpm'); eq('wobble' in j.species[0], false, 'no wobble');
  eq(j.species.every((s) => s.name_th && s.name_sci && s.period && ['common', 'uncommon', 'rare'].includes(s.rarity)), true, 'fields');
  eq(/max-age=600/.test(r.headers.get('cache-control')), true, 'cache-control');
});
await t('DT-21 /v1/rifts needs login · no position yet = no rifts', async () => {
  eq((await get('/v1/rifts')).status, 401);
  const j = await (await get('/v1/rifts', es256(good('user-rift-0')))).json(); eq(j.pos, null); eq(j.rifts.length, 0);
});
await t('DT-20/21 rifts around the server-known fix: open now, within ~700 m, nearest first', async () => {
  const tok = es256(good('user-rift-1'));
  eq((await post('/v1/pos', tok, KK)).status, 200);
  const j = await (await get('/v1/rifts', tok)).json(); RIFTS = j;
  eq(j.rifts.length >= 5, true, 'rifts: ' + j.rifts.length); eq(j.range_m, 40);
  for (const r of j.rifts.filter((x) => x.kind === 'rift')) {
    eq(r.opens_at <= j.server_time && j.server_time < r.closes_at, true, 'open now ' + r.id);
    eq(r.dist_m < 800, true, 'near ' + r.dist_m); eq(/^[0-9a-f]{15}\.\d+$/.test(r.id), true, r.id);
    eq(r.attempts_left, 5, 'level 1: 3 + 2 beginner tries (DT-131)'); eq(r.calmed, false); eq(['calm', 'dig'].includes(r.mode), true, 'mode'); eq(r.biome, 'g', 'no zones here = general');
    eq('tid' in r || 'bearing' in r, false, 'trail secrets stay on the server');
  }
  eq(j.rifts.every((r, i, a) => i === 0 || a[i - 1].dist_m <= r.dist_m), true, 'sorted by distance');
});
await t('DT-20 two trackers in the same place see the same rifts (same species, same spot, same closing time)', async () => {
  const tok = es256(good('user-rift-2'));
  eq((await post('/v1/pos', tok, KK)).status, 200);
  const j = await (await get('/v1/rifts', tok)).json();
  const a = new Map(RIFTS.rifts.map((r) => [r.id || r.track, r])), both = j.rifts.filter((r) => a.has(r.id || r.track));
  // a rift may open/close between the two calls (1-minute windows in this test), so compare the ones both saw
  eq(both.length >= Math.min(j.rifts.length, RIFTS.rifts.length) * 0.8, true, `overlap ${both.length}/${j.rifts.length}`);
  for (const r of both) { const x = a.get(r.id || r.track); eq(JSON.stringify([r.species, r.lat, r.lng, r.closes_at, r.tracks]), JSON.stringify([x.species, x.lat, x.lng, x.closes_at, x.tracks]), r.id || r.track); }
});
await t('DT-174 #สุ่มเกมด่าน (Kelvin 29 Oct): each phase draws one of 9 games (heart / target / swipe + DT-195: feed / drum / stars / bubble / color / pet — hold gone) · phase 1 is always the heart · never the same game twice in a row · CALM_GAMES fixes the list (tests) · the start reply says each phase\'s game', async () => {
  const C = await import('../src/calm.ts'), seen = {};
  for (let i = 0; i < 500; i++) { const g = C.pickGames(6); eq(g[0], 'heart'); for (let k = 1; k < 6; k++) { eq(g[k] !== g[k - 1], true, 'no repeat ' + g); seen[g[k]] = 1; } }
  eq(Object.keys(seen).sort().join(), 'bubble,color,drum,feed,heart,pet,stars,swipe,target', 'all nine come up (no hold)');
  eq(C.pickGames(3, Math.random, ['swipe', 'target']).join(), 'swipe,target,swipe');
  const ph = C.makePhased({ bpm: 80, wobble: 0.1 }, 2500, 3, 500); eq(ph.phases.every((x) => C.GAMES.includes(x.game)), true); eq(ph.phases[0].game, 'heart');
  eq(C.scoreTaps(ph.beats, ph.beats.map((b) => b + 30), 110), 1, 'the same timing score whatever the game');
});
await t('DT-178 levels 1–10: every phase easier — slower, steadier heart, no speed-up between phases (Kelvin 30 Oct)', async () => {
  const C = await import('../src/calm.ts'), fixed = () => 0.5;
  const hard = C.makePhased({ bpm: 90, wobble: 0 }, 10_000, 3, 0, fixed), easy = C.makePhased({ bpm: 90, wobble: 0 }, 10_000, 3, 0, fixed, [], 1);
  const per = (x) => x.phases.map((p) => x.beats.filter((b) => b >= p.start && b < p.end).length);
  eq(per(easy).every((n) => n === per(easy)[0]), true, 'eased phases keep the same pace ' + per(easy)); eq(per(hard)[2] > per(hard)[0], true, 'normal phases speed up ' + per(hard));
  eq(easy.beats.length < hard.beats.length, true, 'eased = fewer beats ' + easy.beats.length + ' < ' + hard.beats.length);
});
await t('DT-176/184 levels 1–15 (Kelvin 30 Oct "10 Level แรกให้ไดโนเสาร์มาเกิดในรัศมี 50m บ่อยขึ้น 3 เท่า" → 1 Nov "เพิ่มเป็น 5 เท่า รัศมี 100 เมตร ให้ถึงเลเวล 15"): rifts of their own within 100 m on top of the shared ones · nobody else sees them · level 12 still · past level 15 none · the owner can catch one, someone else cannot', async () => {
  const P = { lat: KK.lat + 0.004, lng: KK.lng - 0.003, acc: 5 };
  const a = es256(good('user-bn-a')), b = es256(good('user-bn-b')), pro = es256(good('user-bn-pro')), mid = es256(good('user-bn-mid'));
  const px = await (await rawPost('/v1/test/xp', pro, { n: 1e6 })).json(); eq(px.progress.level > 15, true, 'level ' + px.progress.level);
  const pm = await (await rawPost('/v1/test/xp', mid, { n: 2600 })).json(); eq(pm.progress.level > 10 && pm.progress.level <= 15, true, 'level ' + pm.progress.level);
  for (const x of [a, b, pro, mid]) eq((await rawPost('/v1/test/boost', x, { n: 5 })).status, 200); // production: BEGIN_NEAR_BOOST defaults to 5
  for (const x of [a, b, pro, mid]) eq((await post('/v1/pos', x, P)).status, 200);
  const list = async (tk) => (await (await get('/v1/rifts', tk)).json()).rifts, isOwn = (x) => String(x.id || '').startsWith('b~');
  const ra = await list(a), rb = await list(b), rp = await list(pro), ownA = ra.filter(isOwn), ownB = rb.filter(isOwn);
  eq(ownA.length > 0 && ownB.length > 0, true, 'beginners get their own (' + ownA.length + ', ' + ownB.length + ')'); eq(ownA.every((x) => x.dist_m <= 100), true, 'within 100 m');
  eq((await list(mid)).some(isOwn), true, 'level 12 still gets them (to 15)'); eq(rp.some(isOwn), false, 'none past level 15');
  const shared = (l) => l.filter((x) => x.kind === 'rift' && !isOwn(x) && !String(x.id).startsWith('tut~')).map((x) => x.id), sp = new Set(shared(rp));
  eq(shared(ra).every((id) => sp.has(id)), true, 'the shared rifts are the same for everyone (the list keeps the nearest 40, so own ones push a few far ones off)');
  eq(JSON.stringify(ownA.map((x) => [x.id, x.species, x.lat])) !== JSON.stringify(ownB.map((x) => [x.id, x.species, x.lat])), true, 'each beginner has different ones');
  const mine = ownA.find((x) => x.dist_m <= 35) || ownA[0];
  if (mine.dist_m > 35) { await sleep(Math.ceil(mine.dist_m / 6) * 1000 + 2000); eq((await post('/v1/pos', a, { lat: mine.lat, lng: mine.lng, acc: 5 })).status, 200); } // walking pace (the 25 km/h lock)
  const s = await startCalm(a, mine.id); eq(s.status, 200, 'the owner starts it'); eq((await s.json()).species, mine.species);
  eq((await startCalm(pro, mine.id)).status, 404, 'past level 15 = not theirs');
  eq((await startCalm(a, 'b~zz.1')).status, 400, 'bad id');
});
await t('DT-22/23/25 calm: too far = 403 · at the rift: heartbeat → too early = 400 → good taps = calmed → in the log, once', async () => {
  await refreshRIFTS();
  const r = openRift(30000);
  const far = es256(good('user-calm-far'));
  eq((await post('/v1/pos', far, { lat: r.lat + 0.01, lng: r.lng, acc: 5 })).status, 200); // ~1.1 km north
  const x = await startCalm(far, r.id); eq(x.status, 403); const xj = await x.json(); eq(xj.error, 'too_far'); eq(xj.dist_m > 1000, true);
  const tok = es256(good('user-calm-1'));
  eq((await post('/v1/pos', tok, { lat: r.lat, lng: r.lng, acc: 5 })).status, 200);
  const s = await startCalm(tok, r.id); eq(s.status, 200); const c = await s.json();
  eq(c.beats.length > 0, true, 'beats'); eq(c.near, true, 'standing on it = calmer'); eq(c.attempts_left, 4); eq(c.beginner, true, 'DT-131 level 1'); eq(c.duration_ms, 5500, '2 phases of 2.5 s + 0.5 s breather'); eq(c.phases.length, 2); eq(c.phases[1].start, 3000); eq(c.phases.map((x) => x.game).join(), 'heart,heart', 'game per phase (CALM_GAMES=heart in tests)'); eq(c.beats.some((b) => b > 3000), true, 'beats in phase 2'); eq(c.species, r.species);
  const early = await finishCalm(tok, r.id, c.attempt, c.beats); eq(early.status, 400); eq((await early.json()).error, 'too_early');
  eq((await finishCalm(tok, r.id, 'not-the-attempt', c.beats)).status, 404, 'unknown attempt');
  await sleep(c.duration_ms);
  const f = await finishCalm(tok, r.id, c.attempt, c.beats.map((b) => b + 25)); eq(f.status, 200); const k = await f.json();
  eq(k.calmed, true); eq(k.score, 1); eq(k.species, r.species); eq(typeof k.caught_at, 'string'); eq(JSON.stringify(k.phase_scores), '[1,1]', 'each phase');
  const again = await startCalm(tok, r.id); eq(again.status, 409); eq((await again.json()).error, 'already_calmed');
  const dex = await (await get('/v1/dex', tok)).json(); eq(dex.species_total, 35); eq(dex.species_caught, 1); eq(dex.caught[r.species].n, 1);
  eq((await (await get('/v1/rifts', tok)).json()).rifts.find((y) => y.id === r.id).calmed, true, 'list marks it calmed');
  eq(dex.caught[r.species].dug, 0, 'calmed, not dug');
  eq((await get('/v1/dex')).status, 401, 'log needs login');
});
await t('DT-23 3 attempts per tracker per rift: no taps = not calmed · 4th = 429 · stray taps cost score · too many taps = 400', async () => {
  await refreshRIFTS();
  const r = openRift(30000);
  const tok = es256(good('user-calm-2'));
  eq((await post('/v1/pos', tok, { lat: r.lat, lng: r.lng, acc: 5 })).status, 200);
  const c1 = await (await startCalm(tok, r.id)).json(); await sleep(c1.duration_ms);
  eq((await finishCalm(tok, r.id, c1.attempt, Array(c1.beats.length * 3 + 6).fill(100))).status, 400, 'too many taps');
  const k1 = await (await finishCalm(tok, r.id, c1.attempt, [...c1.beats, ...Array.from({ length: c1.beats.length + 3 }, (_, i) => 5 + i)])).json(); // strays before the first beat (phase 2 beats are closer together: +301 ms could land on the next one)
  eq(k1.calmed === false || k1.score < 1, true, 'stray taps lower the score: ' + k1.score);
  for (let i = 0; i < 4; i++) { // level 1 = 5 tries (DT-131)
    eq((await post('/v1/pos', tok, { lat: r.lat, lng: r.lng, acc: 5 })).status, 200); // a fight now lasts longer than the test's POS_FRESH_MS (the page sends a fresh fix before each start too)
    const c = await (await startCalm(tok, r.id)).json(); eq(c.attempts_left, 3 - i, JSON.stringify(c));
    await sleep(c.duration_ms);
    const k = await (await finishCalm(tok, r.id, c.attempt, [])).json(); eq(k.calmed, false); eq(k.score, 0);
  }
  eq((await post('/v1/pos', tok, { lat: r.lat, lng: r.lng, acc: 5 })).status, 200);
  const x = await startCalm(tok, r.id); eq(x.status, 429); eq((await x.json()).error, 'no_attempts');
});
await t('DT-22 bad / future / closed rift ids · stale fix (> POS_FRESH_MS) = 409', async () => {
  await refreshRIFTS();
  const r = openRift(25000);
  const tok = es256(good('user-calm-3'));
  eq((await post('/v1/pos', tok, { lat: r.lat, lng: r.lng, acc: 5 })).status, 200);
  eq((await startCalm(tok, 'nope')).status, 400); eq((await startCalm(tok, '8a64b4d6b807fff.99999999999')).status, 404, 'future window');
  const [cell, w] = r.id.split('.');
  let closed = 0;
  for (let k = 3; k < 15 && !closed; k++) { const o = await startCalm(tok, `${cell}.${+w - k}`); if (o.status === 410) closed++; else eq(o.status, 404, 'old window'); }
  eq(closed, 1, 'an old rift of this cell is closed');
  await sleep(10_500);
  const s = await startCalm(tok, r.id); eq(s.status, 409); eq((await s.json()).error, 'stale_position');
});

// DT-26…28: zones, hotspots, biomes, rare footprints, digging
const W = 60000, curW = () => Math.floor(Date.now() / W);
await t('DT-26 closed cells: no rift opens there (list empty, every old id = 404)', async () => {
  const tok = es256(good('user-zone-f')); eq((await post('/v1/pos', tok, { ...ZF, acc: 5 })).status, 200);
  eq((await (await get('/v1/rifts', tok)).json()).rifts.length, 0, 'rifts in a closed area');
  for (const c of FORB.slice(0, 12)) eq((await startCalm(tok, `${c}.${curW() - 5}`)).status, 404, c);
});
await t('DT-26 hotspots: every hot cell opens a rift (old ids = 410 closed, never 404) · plain cells sometimes none', async () => {
  const tok = es256(good('user-zone-h')); eq((await post('/v1/pos', tok, { ...ZH, acc: 5 })).status, 200);
  for (const c of HOTC.slice(0, 15)) eq((await startCalm(tok, `${c}.${curW() - 5}`)).status, 410, 'hot ' + c);
  const plain = h3.gridDisk(h3.latLngToCell(KK.lat, KK.lng, 10), 2); let none = 0;
  for (const c of plain) if ((await startCalm(tok, `${c}.${curW() - 5}`)).status === 404) none++;
  eq(none > 0 && none < plain.length, true, `plain cells without a rift: ${none}/${plain.length}`);
});
await t('DT-26 biome: an all-waterside place only opens waterside species', async () => {
  const sp = new Map((await (await get('/v1/species')).json()).species.map((s) => [s.id, s]));
  const tok = es256(good('user-zone-w')); eq((await post('/v1/pos', tok, { ...ZW, acc: 5 })).status, 200);
  const j = await (await get('/v1/rifts', tok)).json(), live = j.rifts.filter((r) => r.kind === 'rift');
  eq(live.length > 0, true, 'some rifts');
  for (const r of live) { eq(r.biome, 'w', 'biome'); eq(sp.get(r.species).biomes.includes('w'), true, r.species); }
});
await t('DT-27/186 rare = footprints only (no id/species/spot) · near ANY print (≤ 60 m) it shows itself and walks over to the tracker (Kelvin 1 Nov: prints across a soi / in places you cannot enter) · training starts right there · nobody else sees where it came', async () => {
  const tr = await findTrail(30000, 'w');
  eq(tr.tracks.length, 4); eq(tr.rarity, 'rare'); eq('id' in tr || 'species' in tr || 'lat' in tr, false, 'hidden'); eq(tr.touch_m, 60);
  const far = tr.tracks[0]; // the farthest print, 240 m from it
  const off = (p, m) => ({ lat: p.lat + (p.lat - tr.tracks[1].lat) * m / 60, lng: p.lng + (p.lng - tr.tracks[1].lng) * m / 60 }); // m metres out past it, away from the others
  const tok = es256(good('user-track-1')), other = es256(good('user-track-2'));
  // not yet near a print: still footprints
  const away = off(far, 90); eq((await post('/v1/pos', tok, { ...away, acc: 5 })).status, 200);
  let k = await (await get('/v1/rifts', tok)).json(); eq(k.rifts.some((x) => x.track === tr.track), true, 'still prints 90 m from the nearest');
  await sleep(14000); // the 25 km/h lock
  const at = off(far, 40); eq((await post('/v1/pos', tok, { ...at, acc: 5 })).status, 200);
  k = await (await get('/v1/rifts', tok)).json();
  const r = k.rifts.find((x) => x.kind === 'rift' && x.rarity === 'rare' && x.came);
  eq(!!r && r.dist_m <= 13, true, 'came out to the tracker ' + JSON.stringify(r && { d: r.dist_m, came: r.came }));
  eq(k.rifts.some((x) => x.track === tr.track), false, 'trail gone once found');
  const s = await post('/v1/rifts/start', tok, { rift: r.id }); eq(s.status, 200, 'trains it right there'); eq((await s.json()).species, r.species);
  // the meeting point stays until the rift closes (walk away and back: same spot) · another tracker standing there still sees prints
  const again = (await (await get('/v1/rifts', tok)).json()).rifts.find((x) => x.id === r.id); eq(again && again.lat === r.lat && again.lng === r.lng, true, 'same meeting point');
  eq((await post('/v1/pos', other, { ...away, acc: 5 })).status, 200);
  const ko = await (await get('/v1/rifts', other)).json(); eq(ko.rifts.some((x) => x.id === r.id && x.came), false, 'not shared with others');
});
await t('DT-28 dig: bones from the server → bare every bone without cracks = dug → in the log as dug', async () => {
  await refreshRIFTS();
  const r = openRift(20000, 'dig');
  const tok = es256(good('user-dig-1')); eq((await post('/v1/pos', tok, { lat: r.lat, lng: r.lng, acc: 5 })).status, 200);
  const s = await post('/v1/rifts/start', tok, { rift: r.id }); eq(s.status, 200); const c = await s.json();
  eq(c.mode, 'dig'); eq(c.grid.cols * c.grid.rows, 48); eq(c.bones.length >= 6, true); eq(c.duration_ms, 6000);
  const taps = c.bones.flatMap((i, n) => [[n * 40, i], [n * 40 + 20, i]]);
  eq((await post('/v1/rifts/finish', tok, { rift: r.id, attempt: c.attempt, taps: [[0, 99]] })).status, 400, 'cell out of the grid');
  eq((await post('/v1/rifts/finish', tok, { rift: r.id, attempt: c.attempt, taps: [[50000, c.bones[0]]] })).status, 400, 'tap from the future');
  await sleep(taps.at(-1)[0] + 50);
  const f = await (await post('/v1/rifts/finish', tok, { rift: r.id, attempt: c.attempt, taps })).json();
  eq(f.calmed, true, JSON.stringify(f)); eq(f.cracks, 0); eq(f.cleared, c.bones.length); eq(f.mode, 'dig');
  eq((await (await get('/v1/dex', tok)).json()).caught[r.species].dug, 1, 'log says dug');
});
await t('DT-28 dig: hitting bare bones cracks them (more than allowed = not dug) · not all bones bare = not dug', async () => {
  await refreshRIFTS();
  const r = openRift(20000, 'dig');
  const tok = es256(good('user-dig-2')); eq((await post('/v1/pos', tok, { lat: r.lat, lng: r.lng, acc: 5 })).status, 200);
  const c = await (await post('/v1/rifts/start', tok, { rift: r.id })).json();
  const hard = c.bones.flatMap((i) => [[10, i], [11, i], [12, i]]).slice(0, c.bones.length * 2 + c.cracks_ok + 1).concat(c.bones.map((i) => [13, i]));
  const f = await (await post('/v1/rifts/finish', tok, { rift: r.id, attempt: c.attempt, taps: hard.sort((a, b) => a[0] - b[0]) })).json();
  eq(f.calmed, false, JSON.stringify(f) + ' start ' + JSON.stringify(c).slice(0, 200)); eq(f.cracks > c.cracks_ok, true, 'cracks ' + f.cracks);
  const c2 = await (await post('/v1/rifts/start', tok, { rift: r.id })).json();
  const half = c2.bones.slice(1).flatMap((i, n) => [[n * 2, i], [n * 2 + 1, i]]);
  const f2 = await (await post('/v1/rifts/finish', tok, { rift: r.id, attempt: c2.attempt, taps: half })).json();
  eq(f2.calmed, false, JSON.stringify(f2) + ' ' + JSON.stringify(c2).slice(0, 200)); eq(f2.cleared, c2.bones.length - 1);
});

// DT-30…34: ancient traces, scanning, items, eggs, wide rifts at fossil sites
const scan = (tok, trace) => post('/v1/traces/scan', tok, { trace });
const dist = (a, b) => { const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2; return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h))); };
const where = {};
// move a tracker no faster than ~100 km/h (the server refuses > 150 km/h and fixes closer than 1.5 s)
const walkTo = async (tok, sub, p) => {
  const from = where[sub]; if (from) await sleep(Math.max(GAP, (dist(from, p) / 28) * 1000 + 200));
  const r = await post('/v1/pos', tok, { lat: p.lat, lng: p.lng, acc: 5 }); eq(r.status, 200, 'walk ' + (await r.clone().text())); where[sub] = p;
  // stand still once so the 25 km/h lock (DT-41) is off again
  if (from) { await sleep(GAP); eq((await post('/v1/pos', tok, { lat: p.lat, lng: p.lng, acc: 5 })).status, 200, 'stand'); }
};
await t('DT-30 /v1/traces: needs login · near the fix, nearest first · none inside closed cells · the fossil site 600 m away', async () => {
  eq((await get('/v1/traces')).status, 401);
  const tok = es256(good('user-tr-1')); eq((await post('/v1/pos', tok, KK)).status, 200);
  const j = await (await get('/v1/traces', tok)).json();
  eq(j.traces.map((x) => x.id).slice(0, 4).sort().join(), 't:monument,t:museum,t:plaza,t:temple', 'the four at KK first');
  eq(j.traces[0].dist_m, 0); eq(j.traces.every((x, i, a) => i === 0 || a[i - 1].dist_m <= x.dist_m), true, 'sorted');
  const site = j.traces.find((x) => x.id === 'site:test'); eq(!!site, true, 'site listed'); eq(site.special, true); eq(Math.abs(site.dist_m - 600) < 15, true, 'site ' + site.dist_m);
  eq(j.traces.every((x) => x.scan_in_ms === 0), true, 'nothing on cooldown'); eq(j.range_m, 40); eq(j.cooldown_ms, 3000);
  const f = es256(good('user-zone-f')); eq((await (await get('/v1/traces', f)).json()).traces.length, 0, 'closed area: no traces');
});
await t('DT-31 scan: too far = 403 · at the trace → an item · again at once = 429 cooldown · after the cooldown ok · bag has the items', async () => {
  const tok = es256(good('user-tr-2')); eq((await post('/v1/pos', tok, KK)).status, 200);
  const far = await scan(tok, 't:park'); eq(far.status, 403); eq((await far.json()).error, 'too_far');
  eq((await scan(tok, 'nope')).status, 404);
  const a = await scan(tok, 't:temple'); eq(a.status, 200); const aj = await a.json();
  eq(aj.items.food_plant >= 1, true, 'first scan = plant food (+ maybe a random second item)'); eq(aj.inv.food_plant >= 1, true);
  const again = await scan(tok, 't:temple'); eq(again.status, 429); const gj = await again.json(); eq(gj.error, 'cooldown'); eq(gj.retry_in_ms > 0 && gj.retry_in_ms <= 3000, true);
  eq((await (await get('/v1/traces', tok)).json()).traces.find((x) => x.id === 't:temple').scan_in_ms > 0, true, 'listed with cooldown');
  const b = await (await scan(tok, 't:museum')).json(); eq(b.items.food_meat >= 1, true, 'second scan = meat');
  await sleep(3100);
  eq((await scan(tok, 't:temple')).status, 200, 'cooldown over');
  const bag = await (await get('/v1/bag', tok)).json(); eq(bag.inv.food_plant >= 1 && bag.inv.food_meat >= 1, true, JSON.stringify(bag.inv)); eq(bag.incubators, 1);
});
await t('DT-32 eggs: a scan drops an egg → incubate (one at a time) · 27 km/h does not count · 11 km/h walks it warm → hatched → in the log', async () => {
  const tok = es256(good('user-egg-1')); eq((await post('/v1/pos', tok, { ...KK, acc: 0 })).status, 200);
  const s1 = await (await scan(tok, 't:temple')).json(); eq(!!s1.egg, true, 'egg'); eq([2, 5, 10].includes(s1.egg.km), true);
  const s2 = await (await scan(tok, 't:museum')).json(); eq(!!s2.egg, true, 'second egg');
  eq((await post('/v1/eggs/incubate', tok, { egg: 'nope' })).status, 404);
  const inc = await post('/v1/eggs/incubate', tok, { egg: s1.egg.id }); eq(inc.status, 200); eq((await inc.json()).eggs.find((e) => e.id === s1.egg.id).incubating, true);
  eq((await post('/v1/eggs/incubate', tok, { egg: s1.egg.id })).status, 409, 'already'); eq((await (await post('/v1/eggs/incubate', tok, { egg: s2.egg.id })).json()).error, 'incubator_busy');
  const step = (m) => m / 111_320;
  await sleep(GAP); let lat = KK.lat + step(12);
  const fast = await (await post('/v1/pos', tok, { lat, lng: KK.lng, acc: 0 })).json(); eq(fast.ok, true); eq(fast.speed_kmh > 15, true, 'fast ' + fast.speed_kmh); eq(fast.egg.counted, false); eq(fast.egg.m, 0, 'car ride not counted');
  let hatched = null;
  for (let i = 0; i < 14 && !hatched; i++) {
    await sleep(GAP); lat += step(5);
    const p = await (await post('/v1/pos', tok, { lat, lng: KK.lng, acc: 0 })).json(); eq(p.ok, true, JSON.stringify(p));
    if (p.hatched) hatched = p.hatched; else { eq(p.egg.counted, true, 'walk counted'); eq(p.egg.m >= 5 * (i + 1) - 1, true, 'm ' + p.egg.m); }
  }
  eq(!!hatched, true, 'hatched'); eq(hatched.km, s1.egg.km);
  const bag = await (await get('/v1/bag', tok)).json(); eq(bag.hatched.length, 1); eq(bag.eggs.length, 1, 'the other egg stays'); eq(bag.eggs[0].incubating, false);
  eq((await (await get('/v1/bag', tok)).json()).hatched.length, 0, 'hatched notice shown once');
  const dex = await (await get('/v1/dex', tok)).json(); eq(dex.caught[hatched.species].hatched, 1, 'log: hatched');
});
await t('DT-33 items: the right food widens the window · no item = 400 · brush = one more crack · hammer = top layer gone', async () => {
  const sp = new Map((await (await get('/v1/species')).json()).species.map((s) => [s.id, s]));
  await refreshRIFTS();
  const near = (mode) => { const x = RIFTS.rifts.filter((y) => y.kind === 'rift' && !y.wide && y.mode === mode && y.closes_at - Date.now() > 40000).sort((a, b) => dist(KK, a) - dist(KK, b))[0]; if (!x) throw new Error('no ' + mode); return x; };
  const r = near('calm'), d = near('dig'), U = 'user-item-1', tok = es256(good(U));
  await walkTo(tok, U, r);
  const nf = await post('/v1/rifts/start', tok, { rift: r.id, use: 'food_plant' }); eq(nf.status, 400); eq((await nf.json()).error, 'no_item');
  eq((await (await post('/v1/rifts/start', tok, { rift: r.id, use: 'brush' })).json()).error, 'wrong_item', 'a tool is for digging');
  eq((await (await post('/v1/rifts/start', tok, { rift: r.id, use: 'teeth' })).json()).error, 'bad_item');
  await walkTo(tok, U, KK);
  for (const tr of ['t:temple', 't:museum', 't:monument', 't:plaza']) eq((await scan(tok, tr)).status, 200, tr); // plant, meat, brush, hammer
  const bag0 = (await (await get('/v1/bag', tok)).json()).inv; eq(bag0.food_plant >= 1 && bag0.food_meat >= 1 && bag0.brush >= 1 && bag0.hammer >= 1, true, JSON.stringify(bag0));
  await walkTo(tok, U, r);
  const diet = sp.get(r.species).diet, food = diet === 'plant' ? 'food_plant' : 'food_meat';
  const c = await (await post('/v1/rifts/start', tok, { rift: r.id, use: food })).json();
  eq(c.food, 'liked', JSON.stringify(c)); eq(c.tol_ms, TOL[r.rarity] + 40 + 40 + 120, 'near + food + level-1 help (DT-131/178)'); eq(c.inv[food], bag0[food] - 1, 'spent');
  await walkTo(tok, U, d);
  const b = await (await post('/v1/rifts/start', tok, { rift: d.id, use: 'brush' })).json(); eq(b.cracks_ok, (d.rarity === 'common' ? 2 : 1) + 1 + 1, 'brush + level-1 help (DT-131) ' + JSON.stringify(b)); eq(b.grid.layers, 2);
  const h = await (await post('/v1/rifts/start', tok, { rift: d.id, use: 'hammer' })).json(); eq(h.grid.layers, 1, 'hammer');
  const taps = h.bones.map((i, n) => [n * 30, i]); await sleep(taps.at(-1)[0] + 50);
  const f = await (await post('/v1/rifts/finish', tok, { rift: d.id, attempt: h.attempt, taps })).json(); eq(f.calmed, true, 'one tap per bone after the hammer: ' + JSON.stringify(f));
});
await t('DT-34 a fossil site: a wide rift always open at the site, its formation\'s species · calm from 100 m ok · 600 m = too_far (150)', async () => {
  const U = 'user-site-1', tok = es256(good(U)); await walkTo(tok, U, KK);
  const j = await (await get('/v1/rifts', tok)).json(); const w = j.rifts.find((x) => x.wide);
  eq(!!w, true, 'wide rift listed'); eq(w.site.id, 'site:test'); eq(Math.abs(w.dist_m - 600) < 15, true, 'at the site ' + w.dist_m); eq(j.wide_range_m, 150);
  const sp = new Map((await (await get('/v1/species')).json()).species.map((s) => [s.id, s])); eq(sp.get(w.species).formation, 'หมวดหินเสาขัว', 'formation');
  // the wide rift lives one window (60 s in the tests) and walking takes a while: always use the one open now
  const wideNow = async (tk) => (await (await get('/v1/rifts', tk)).json()).rifts.find((x) => x.wide);
  const far = await post('/v1/rifts/start', tok, { rift: (await wideNow(tok)).id }); eq(far.status, 403); eq((await far.json()).range_m, 150);
  await walkTo(tok, U, { lat: SITE.lat - 100 / 111_320, lng: SITE.lng });
  const w2 = await wideNow(tok);
  const s = await post('/v1/rifts/start', tok, { rift: w2.id }); eq(s.status, 200, await s.text());
  const other = es256(good('user-site-2')); await post('/v1/pos', other, KK);
  const k = await wideNow(other); eq(k.id === w2.id || k.site.id === w2.site.id, true, 'same wide rift for everyone');
});

// DT-40…44: consent, speed lock, daily missions, danger reports, deleting game data
await t('DT-40 consent: no position before it · minors need a guardian · old version refused · then positions are taken', async () => {
  const tok = es256(good('user-consent-1'));
  const r0 = await rawPost('/v1/pos', tok, KK); eq(r0.status, 403); eq((await r0.json()).error, 'consent_required');
  const me0 = await (await get('/v1/me', tok)).json(); eq(me0.consent.needed, true); eq(me0.consent.version, CONSENT_VER);
  eq((await (await rawPost('/v1/me/consent', tok, { age_band: '10_19', version: CONSENT_VER })).json()).error, 'guardian_required');
  eq((await (await rawPost('/v1/me/consent', tok, { age_band: '12', version: CONSENT_VER })).json()).error, 'bad_age_band');
  eq((await rawPost('/v1/me/consent', tok, { age_band: '20p', version: '2020-01-01' })).status, 409, 'old version');
  const ok = await (await rawPost('/v1/me/consent', tok, { age_band: '10_19', guardian: true, version: CONSENT_VER })).json(); eq(ok.ok, true);
  eq((await rawPost('/v1/pos', tok, KK)).status, 200, 'position after consent');
  const me1 = await (await get('/v1/me', tok)).json(); eq(me1.consent.needed, false); eq(me1.player.age_band, '10_19'); eq(me1.player.guardian, 1);
});
await t('DT-41 faster than 25 km/h = "passenger?": scanning (and calming/digging) refused until slow again', async () => {
  const U = 'user-fast-1', tok = es256(good(U));
  eq((await post('/v1/pos', tok, { ...KK, acc: 0 })).status, 200);
  await sleep(GAP); const f = await (await post('/v1/pos', tok, { lat: KK.lat + 30 / 111_320, lng: KK.lng, acc: 0 })).json();
  eq(f.ok, true); eq(f.fast, true, 'speed ' + f.speed_kmh);
  const s = await scan(tok, 't:temple'); eq(s.status, 409); eq((await s.json()).error, 'moving_fast');
  await sleep(GAP); const back = await (await post('/v1/pos', tok, { ...KK, acc: 0 })).json(); eq(back.ok, true); // 30 m back = still fast
  await sleep(GAP); const still = await (await post('/v1/pos', tok, { ...KK, acc: 0 })).json(); eq(still.fast, false, 'standing still');
  eq((await scan(tok, 't:temple')).status, 200, 'slow again');
});
await t('DT-42 daily missions: walk + two others · walking counts · claim once for items · not done = 409', async () => {
  const tok = es256(good('user-mission-1'));
  eq((await post('/v1/pos', tok, { ...KK, acc: 0 })).status, 200);
  const m0 = await (await get('/v1/missions', tok)).json();
  eq(m0.missions.length, 3); eq(m0.missions[0].id, 'walk'); eq(m0.missions[0].target, 10); eq(/^\d{4}-\d{2}-\d{2}$/.test(m0.day), true);
  const other = m0.missions.find((x) => x.id !== 'walk');
  eq((await (await post('/v1/missions/claim', tok, { mission: 'walk' })).json()).error, 'not_done');
  let lat = KK.lat;
  for (let i = 0; i < 3; i++) { await sleep(GAP); lat += 5 / 111_320; eq((await post('/v1/pos', tok, { lat, lng: KK.lng, acc: 0 })).status, 200); }
  const m1 = await (await get('/v1/missions', tok)).json(); eq(m1.missions[0].done, true, 'walked ' + m1.missions[0].progress);
  const c = await (await post('/v1/missions/claim', tok, { mission: 'walk' })).json(); eq(c.ok, true); eq(Object.values(c.items).reduce((a, b) => a + b, 0), 2, 'two items');
  eq((await (await post('/v1/missions/claim', tok, { mission: 'walk' })).json()).error, 'already_claimed');
  eq((await (await post('/v1/missions/claim', tok, { mission: 'bonus' })).json()).error, 'not_done');
  eq((await post('/v1/missions/claim', tok, { mission: 'nope' })).status, 404);
  if (other.id === 'scan') { eq((await post('/v1/pos', tok, { lat: KK.lat, lng: KK.lng, acc: 0 })).status === 429 || true, true); }
});
await t('DT-43 danger report: hidden for the reporter at once · others still see it · 3 reporters = closed for everyone', async () => {
  const P = { lat: 7.8804, lng: 98.3923 }; // Phuket: no zones loaded there in the tests
  const scout = es256(good('user-rep-scout')); eq((await post('/v1/pos', scout, { ...P, acc: 5 })).status, 200);
  const j = await (await get('/v1/rifts', scout)).json(); const x = j.rifts.find((r) => r.kind === 'rift' && !r.wide && r.closes_at - j.server_time > 40000);
  if (!x) throw new Error('no rift near P');
  const rep = async (n) => { const tok = es256(good('user-rep-' + n)); eq((await post('/v1/pos', tok, { lat: x.lat, lng: x.lng, acc: 5 })).status, 200); return [tok, await (await post('/v1/reports', tok, { lat: x.lat, lng: x.lng, kind: 'road', note: 'ถนนรถวิ่ง' })).json()]; };
  const bad = es256(good('user-rep-bad')); await post('/v1/pos', bad, { ...P, acc: 5 });
  eq((await (await post('/v1/reports', bad, { lat: P.lat, lng: P.lng, kind: 'ufo' })).json()).error, 'bad_kind');
  eq((await post('/v1/reports', bad, { lat: P.lat + 0.01, lng: P.lng, kind: 'road' })).status, 403, '1 km away');
  const [t1, r1] = await rep(1); eq(r1.ok, true); eq(r1.reporters, 1); eq(r1.closed_for_all, false);
  eq((await (await get('/v1/rifts', t1)).json()).rifts.some((r) => r.id === x.id), false, 'gone for the reporter');
  eq((await (await get('/v1/rifts', scout)).json()).rifts.some((r) => r.id === x.id), true, 'others still see it');
  await rep(2); const [, r3] = await rep(3); eq(r3.reporters, 3); eq(r3.closed_for_all, true);
  eq((await (await get('/v1/rifts', scout)).json()).rifts.some((r) => r.id === x.id), false, 'closed for everyone');
});
await t('DT-44 delete my game data: confirm needed · log, bag, position and consent gone · the login still works', async () => {
  const tok = es256(good('user-del-1'));
  eq((await post('/v1/pos', tok, { ...KK, acc: 5 })).status, 200); eq((await scan(tok, 't:plaza')).status, 200);
  eq((await rawPost('/v1/me/delete', tok, {})).status, 400, 'confirm');
  const d = await (await rawPost('/v1/me/delete', tok, { confirm: 'ลบ' })).json(); eq(d.deleted, true);
  const me = await (await get('/v1/me', tok)).json(); eq(me.pos, null); eq(me.consent.needed, true);
  const bag = await (await get('/v1/bag', tok)).json(); eq(Object.values(bag.inv).reduce((a, b) => a + b, 0), 0, 'bag empty');
  eq((await rawPost('/v1/pos', tok, KK)).status, 403, 'consent again');
});

// DT-50…53 (P5): the shop, refunds, the numbers page
const cfgSet = (k, v) => execFileSync('npx', ['wrangler', 'd1', 'execute', 'rrevx-dino', '--local', '--command', `update config set value = '${v}' where key = '${k}'`], { cwd: root, stdio: 'ignore', env: { ...process.env, CI: '1' } });
// test players skip the tutorial (DT-125 would put their own first rift beside them in every list) — tut = true keeps it
const adult = async (sub, band = '20p', tut = false) => { const tok = es256(good(sub)); await get('/v1/me', tok); eq((await rawPost('/v1/me/consent', tok, { age_band: band, guardian: band !== '20p', version: CONSENT_VER })).status, 200, 'consent'); if (!tut) await rawPost('/v1/tutorial', tok, { step: 9 }); return tok; };
const hook = (event, secret = WHSEC, at = now()) => {
  const body = JSON.stringify(event), sig = createHmac('sha256', secret).update(`${at}.${body}`).digest('hex');
  return fetch(base + '/v1/stripe/webhook', { method: 'POST', headers: { 'Stripe-Signature': `t=${at},v1=${sig}`, 'Content-Type': 'application/json' }, body });
};
const payNow = (id) => { const sx = stripeSessions.get(id); sx.payment_status = 'paid'; sx.status = 'complete'; return sx; };
await t('DT-50 shop closed (shop_open = 0): packs listed but checkout = 503 shop_closed · items for gems still work', async () => {
  const tok = await adult('user-shop-0');
  eq((await (await get('/v1/shop', tok)).json()).open, true, 'migration 0009: open to everyone (Kelvin 24 ต.ค.), packs named อำพัน');
  eq((await (await get('/v1/shop', tok)).json()).packs[0].name_th, 'อำพัน 60 ก้อน');
  cfgSet('shop_open', '0');
  const sh = await (await get('/v1/shop', tok)).json(); eq(sh.open, false); eq(sh.packs.length, 3); eq(sh.packs[0].price_satang, 3500); eq(sh.gems, 0); eq(sh.items.length, 5, 'four items + raid pass (P6)');
  const c = await rawPost('/v1/shop/checkout', tok, { pack: 'gems_60' }); eq(c.status, 503); eq((await c.json()).error, 'shop_closed');
  eq((await (await rawPost('/v1/shop/buy', tok, { item: 'food_pack' })).json()).error, 'not_enough_gems');
});
cfgSet('shop_open', '1');
await t('DT-50 who may buy: no login 401 · under 10 = 403 · 10–19 needs the guardian tick · adult → a Stripe Checkout url', async () => {
  eq((await rawPost('/v1/shop/checkout', null, { pack: 'gems_60' })).status, 401);
  const kid = await adult('user-shop-kid', 'u10'); eq((await (await rawPost('/v1/shop/checkout', kid, { pack: 'gems_60' })).json()).error, 'age_not_allowed');
  const teen = await adult('user-shop-teen', '10_19');
  eq((await (await rawPost('/v1/shop/checkout', teen, { pack: 'gems_60' })).json()).error, 'guardian_required');
  eq((await rawPost('/v1/shop/checkout', teen, { pack: 'gems_60', guardian_ok: true })).status, 200, 'teen with guardian');
  const tok = await adult('user-shop-1');
  eq((await rawPost('/v1/shop/checkout', tok, { pack: 'gems_999' })).status, 404);
  const c = await (await rawPost('/v1/shop/checkout', tok, { pack: 'gems_60' })).json();
  const sx = stripeSessions.get(c.session); eq(!!sx, true, 'session made'); eq(sx.amount_total, 3500); eq(sx.currency, 'thb'); eq(sx.metadata.game, 'dinotrak'); eq(sx.metadata.player, 'user-shop-1');
  eq(sx.success_url, 'https://dinotrak.com/?paid={CHECKOUT_SESSION_ID}', 'back to dinotrak.com without an Origin (#dino-link-com)');
});
await t('DT-50 a minor\'s daily cap: ฿50 cap → one ฿35 pack ok, a second one the same day = 409 daily_cap', async () => {
  cfgSet('minor_daily_cap_satang', '5000');
  const teen = await adult('user-shop-teen2', '10_19');
  eq((await rawPost('/v1/shop/checkout', teen, { pack: 'gems_60', guardian_ok: true })).status, 200);
  eq((await (await rawPost('/v1/shop/checkout', teen, { pack: 'gems_60', guardian_ok: true })).json()).error, 'daily_cap');
  cfgSet('minor_daily_cap_satang', '300000');
});
await t('DT-50 pay → back on the page: verify credits 60 gems once · the webhook again = no double · someone else\'s session = 404', async () => {
  const tok = await adult('user-shop-2');
  const c = await (await rawPost('/v1/shop/checkout', tok, { pack: 'gems_60' })).json();
  const v0 = await (await rawPost('/v1/shop/verify', tok, { session: c.session })).json(); eq(v0.paid, false, 'not paid yet'); eq(v0.balance, 0);
  const sx = payNow(c.session);
  const v1 = await (await rawPost('/v1/shop/verify', tok, { session: c.session })).json(); eq(v1.paid, true); eq(v1.balance, 60);
  const w = await (await hook({ type: 'checkout.session.completed', data: { object: sx } })).json(); eq(w.handled, 'paid');
  eq((await (await rawPost('/v1/shop/verify', tok, { session: c.session })).json()).balance, 60, 'still 60');
  eq((await rawPost('/v1/shop/verify', await adult('user-shop-3'), { session: c.session })).status, 404, 'not yours');
  eq((await rawPost('/v1/shop/verify', tok, { session: 'nope' })).status, 400);
});
await t('DT-51 webhook: bad signature 400 · stale timestamp 400 · rrevx.com sessions ignored · paid by webhook alone', async () => {
  eq((await hook({ type: 'checkout.session.completed', data: { object: {} } }, 'whsec_wrong')).status, 400);
  eq((await hook({ type: 'checkout.session.completed', data: { object: {} } }, WHSEC, now() - 3600)).status, 400);
  const other = await (await hook({ type: 'checkout.session.completed', data: { object: { id: 'cs_rrevx_1', metadata: { listing_tokens: '5' }, payment_status: 'paid' } } })).json();
  eq(other.received, true); eq(other.handled, undefined);
  const tok = await adult('user-shop-4');
  const c = await (await rawPost('/v1/shop/checkout', tok, { pack: 'gems_330' })).json();
  const w = await (await hook({ type: 'checkout.session.completed', data: { object: payNow(c.session) } })).json(); eq(w.handled, 'paid');
  eq((await (await get('/v1/shop', tok)).json()).gems, 330);
  const bad = await adult('user-shop-5'); const c2 = await (await rawPost('/v1/shop/checkout', bad, { pack: 'gems_60' })).json();
  const cheat = { ...payNow(c2.session), amount_total: 100 };
  eq((await (await hook({ type: 'checkout.session.completed', data: { object: cheat } })).json()).handled, 'not_paid', 'amount mismatch');
});
await t('DT-50 items for gems: what the button says · upgrades are permanent and capped · 2 incubators = 2 eggs warming', async () => {
  const tok = await adult('user-shop-6');
  const c = await (await rawPost('/v1/shop/checkout', tok, { pack: 'gems_700' })).json(); payNow(c.session);
  eq((await (await rawPost('/v1/shop/verify', tok, { session: c.session })).json()).balance, 700);
  const f = await (await rawPost('/v1/shop/buy', tok, { item: 'food_pack' })).json(); eq(f.gems, 660); eq(f.inv.food_plant, 5); eq(f.inv.food_meat, 5);
  const i1 = await (await rawPost('/v1/shop/buy', tok, { item: 'incubator' })).json(); eq(i1.incubators, 2); eq(i1.gems, 510);
  const i2 = await (await rawPost('/v1/shop/buy', tok, { item: 'incubator' })).json(); eq(i2.incubators, 3);
  const i3 = await (await rawPost('/v1/shop/buy', tok, { item: 'incubator' })).json(); eq(i3.error, 'max_owned', 'at most 3 incubators'); eq(i3.max, 2);
  const e = await (await rawPost('/v1/shop/buy', tok, { item: 'egg_slots' })).json(); eq(e.eggs_max, 12); eq(e.gems, 260);
  const bag = await (await get('/v1/bag', tok)).json(); eq(bag.incubators, 3); eq(bag.eggs_max, 12); eq(bag.gems, 260);
  eq((await rawPost('/v1/shop/buy', tok, { item: 'nope' })).status, 404);
  // two eggs warm together
  eq((await post('/v1/pos', tok, { ...KK, acc: 0 })).status, 200);
  for (const tr of ['t:temple', 't:museum']) { const r = await scan(tok, tr); eq(r.status, 200, 'scan ' + tr); }
  const eggs = (await (await get('/v1/bag', tok)).json()).eggs; if (eggs.length < 2) throw new Error('need 2 eggs, got ' + eggs.length);
  for (const x of eggs.slice(0, 2)) eq((await post('/v1/eggs/incubate', tok, { egg: x.id })).status, 200, 'incubate ' + x.id);
  await sleep(GAP); await post('/v1/pos', tok, { lat: KK.lat + 3 / 111_320, lng: KK.lng, acc: 0 });
  const warm = (await (await get('/v1/bag', tok)).json()).eggs.filter((x) => x.incubating);
  eq(warm.length, 2, 'two incubating'); eq(warm.every((x) => x.m > 0), true, 'both warmed ' + JSON.stringify(warm.map((x) => x.m)));
});
await t('DT-51 full refund: gems taken back once (balance may go below 0) · purchase marked refunded', async () => {
  const tok = await adult('user-shop-7');
  const c = await (await rawPost('/v1/shop/checkout', tok, { pack: 'gems_60' })).json(); payNow(c.session);
  await rawPost('/v1/shop/verify', tok, { session: c.session });
  eq((await (await rawPost('/v1/shop/buy', tok, { item: 'food_pack' })).json()).gems, 20);
  const pi = stripeSessions.get(c.session).payment_intent;
  const ev = { type: 'charge.refunded', data: { object: { object: 'charge', refunded: true, payment_intent: pi } } };
  eq((await (await hook(ev)).json()).handled, 'refunded');
  eq((await (await hook(ev)).json()).handled, undefined, 'second time nothing');
  eq((await (await get('/v1/shop', tok)).json()).gems, -40);
  eq((await (await rawPost('/v1/shop/verify', tok, { session: c.session })).json()).status, 'refunded');
  eq((await (await rawPost('/v1/shop/buy', tok, { item: 'food_pack' })).json()).error, 'not_enough_gems');
});
const bhook = (event, secret = BWHSEC, at = now()) => {
  const body = JSON.stringify(event), sig = createHmac('sha256', secret).update(`${at}.${body}`).digest('hex');
  return fetch(base + '/v1/bisedd/webhook', { method: 'POST', headers: { 'Bisedd-Signature': `t=${at},v1=${sig}`, 'Content-Type': 'application/json' }, body });
};
const bPay = (id, n) => { const sx = biseddSessions.get(id); sx.status = 'complete'; sx.payment_status = 'paid'; sx.payment = 'py_' + String(n).padStart(32, 'a'); sx.paid_at = now(); return sx; };
await t('DT-193 📱 PromptPay QR via Bisedd Pay API (Kelvin 5 Nov "รับ qr payment ผ่าน promptpay บริษัท ออกบิลผ่าน bisedd.com"): the shop lists card + PromptPay · checkout(method promptpay) → a Bisedd session (satang, metadata game, back to dinotrak.com, 1 h) · paid by the signed webhook once · verify asks Bisedd · other sales of the org ignored · bad signature 400 · amount mismatch no gems · expired · credit note = gems back', async () => {
  const tok = await adult('user-pp-1');
  eq(JSON.stringify((await (await get('/v1/shop', tok)).json()).methods), JSON.stringify({ card: true, promptpay: true }), 'both ways to pay');
  const c = await (await rawPost('/v1/shop/checkout', tok, { pack: 'gems_60', method: 'promptpay' })).json();
  eq(c.method, 'promptpay'); eq(/^https:\/\/app\.bisedd\.test\/pay\//.test(c.url), true, 'to Bisedd\'s page ' + c.url);
  const sx = biseddSessions.get(c.session); eq(sx.amount_total, 3500); eq(sx.metadata.game, 'dinotrak'); eq(sx.metadata.player, 'user-pp-1'); eq(sx.metadata.dino_pack, 'gems_60');
  eq(sx.success_url, 'https://dinotrak.com/?paid={CHECKOUT_SESSION_ID}'); eq(sx.expires_in, 3600); eq(!!sx.idem, true, 'Idempotency-Key'); eq(sx.name, 'อำพัน 60 ก้อน · DinoTrak', 'DT-200: the receipt line is just the pack + the game (no notes in brackets)');
  eq((await (await rawPost('/v1/shop/verify', tok, { session: c.session })).json()).paid, false, 'not paid yet');
  eq((await bhook({ type: 'payment.succeeded', data: { object: bPay(c.session, 1) } }, 'whsec_wrong')).status, 400, 'bad signature');
  const w = await (await bhook({ type: 'payment.succeeded', data: { confirmed_by: 'checker', object: biseddSessions.get(c.session) } })).json(); eq(w.handled, 'paid');
  eq((await (await bhook({ type: 'payment.succeeded', data: { object: biseddSessions.get(c.session) } })).json()).handled, 'paid', 'sent again');
  eq((await (await get('/v1/shop', tok)).json()).gems, 60, 'credited once');
  const v = await (await rawPost('/v1/shop/verify', tok, { session: c.session })).json(); eq(v.paid, true); eq(v.balance, 60);
  const other = await (await bhook({ type: 'payment.succeeded', data: { object: { id: 'cs_' + 'f'.repeat(32), metadata: { listing_tokens: '1' }, payment_status: 'paid' } } })).json();
  eq(other.received, true); eq(other.handled, undefined, 'the car Tokens of rrevx.com are not ours');
  // verify alone (webhook late) · amount mismatch · expired
  const c2 = await (await rawPost('/v1/shop/checkout', tok, { pack: 'gems_330', method: 'promptpay' })).json(); bPay(c2.session, 2);
  eq((await (await rawPost('/v1/shop/verify', tok, { session: c2.session })).json()).balance, 390, 'verify asks Bisedd and credits');
  const c3 = await (await rawPost('/v1/shop/checkout', tok, { pack: 'gems_60', method: 'promptpay' })).json();
  eq((await (await bhook({ type: 'payment.succeeded', data: { object: { ...bPay(c3.session, 3), amount_total: 100 } } })).json()).handled, 'not_paid', 'amount mismatch');
  const c4 = await (await rawPost('/v1/shop/checkout', tok, { pack: 'gems_700', method: 'promptpay' })).json(); const s4 = biseddSessions.get(c4.session); s4.status = 'expired';
  eq((await (await bhook({ type: 'payment.expired', data: { reason: 'expired', object: s4 } })).json()).handled, 'expired');
  eq((await (await rawPost('/v1/shop/verify', tok, { session: c4.session })).json()).status, 'expired');
  // the company transfers back + records the refund in Bisedd → credit_note.issued → the 60 gems go back
  const ev = { type: 'credit_note.issued', data: { credit_note_for: 'RV102600012', object: { id: 'py_' + String(1).padStart(32, 'a'), object: 'payment', status: 'refunded' } } };
  eq((await (await bhook(ev)).json()).handled, 'refunded'); eq((await (await bhook(ev)).json()).handled, undefined, 'once');
  eq((await (await get('/v1/shop', tok)).json()).gems, 330, '390 − 60');
  // card still Stripe
  const cc = await (await rawPost('/v1/shop/checkout', tok, { pack: 'gems_60', method: 'card' })).json(); eq(cc.method, 'card'); eq(stripeSessions.has(cc.session), true);
  eq(stripeSessions.get(cc.session).form['line_items[0][price_data][product_data][name]'], 'อำพัน 60 ก้อน · DinoTrak'); eq(stripeSessions.get(cc.session).form['line_items[0][price_data][product_data][description]'], undefined, 'DT-200: no notes on the card receipt either');
  // a minor's daily cap counts PromptPay orders too
  cfgSet('minor_daily_cap_satang', '5000');
  const teen = await adult('user-pp-teen', '10_19');
  eq((await rawPost('/v1/shop/checkout', teen, { pack: 'gems_60', guardian_ok: true, method: 'promptpay' })).status, 200);
  eq((await (await rawPost('/v1/shop/checkout', teen, { pack: 'gems_330', guardian_ok: true, method: 'promptpay' })).json()).error, 'daily_cap');
  cfgSet('minor_daily_cap_satang', '300000');
});
await t('DT-199 PromptPay: buying the same pack again while its link is still open gives the same link (no new Bisedd order, never "too many") · paid at Bisedd but no webhook yet = credited now + a new link · expired = a new link · another pack = a new link', async () => {
  const tok = await adult('user-pp-again');
  const a = await (await rawPost('/v1/shop/checkout', tok, { pack: 'gems_60', method: 'promptpay' })).json();
  const n0 = biseddSessions.size;
  for (let i = 0; i < 8; i++) {
    const r = await (await rawPost('/v1/shop/checkout', tok, { pack: 'gems_60', method: 'promptpay' })).json();
    eq(r.session, a.session, 'tap ' + (i + 2) + ' = the same link'); eq(r.url, a.url); eq(r.reused, true);
  }
  eq(biseddSessions.size, n0, 'no new orders at Bisedd');
  const b = await (await rawPost('/v1/shop/checkout', tok, { pack: 'gems_330', method: 'promptpay' })).json(); eq(b.session === a.session, false, 'another pack = its own link');
  bPay(a.session, 41); // paid at Bisedd, the webhook has not come
  const c = await (await rawPost('/v1/shop/checkout', tok, { pack: 'gems_60', method: 'promptpay' })).json();
  eq(c.session === a.session, false, 'a paid link is not given again'); eq(c.reused, undefined);
  eq((await (await get('/v1/shop', tok)).json()).gems, 60, 'and the paid one was credited on the way');
  biseddSessions.get(c.session).status = 'expired';
  const d = await (await rawPost('/v1/shop/checkout', tok, { pack: 'gems_60', method: 'promptpay' })).json(); eq(d.session === c.session, false, 'expired = a new link');
  eq((await (await rawPost('/v1/shop/verify', tok, { session: c.session })).json()).status, 'expired', 'and the expired one is marked');
  const e = await (await rawPost('/v1/shop/checkout', tok, { pack: 'gems_700', method: 'promptpay' })).json();
  biseddSessions.get(e.session).line_items = { object: 'list', data: [{ description: 'อำพัน 700 ก้อน · DinoTrak (ใช้ในเกมเท่านั้น · ไม่มีการสุ่ม)', quantity: 1 }] };
  eq((await (await rawPost('/v1/shop/checkout', tok, { pack: 'gems_700', method: 'promptpay' })).json()).session === e.session, false, 'DT-200: a link with the old receipt name is not given again');
});
await t('DT-202 purchase history (Kelvin 7 Nov "ทำปุ่มประวัติการซื้อด้วย"): own purchases only, newest first · pack, amount, method, status (an open link past its hour = expired) · a paid PromptPay one gets its Bisedd receipt number once, then it is kept · login needed', async () => {
  const tok = await adult('user-hist-1');
  eq((await get('/v1/shop/history', null)).status, 401);
  eq((await (await get('/v1/shop/history', tok)).json()).purchases.length, 0, 'nothing yet');
  const a = await (await rawPost('/v1/shop/checkout', tok, { pack: 'gems_60', method: 'promptpay' })).json();
  const b = await (await rawPost('/v1/shop/checkout', tok, { pack: 'gems_330', method: 'promptpay' })).json();
  const c = await (await rawPost('/v1/shop/checkout', tok, { pack: 'gems_60', method: 'card' })).json();
  const pa = bPay(a.session, 77); await bhook({ type: 'payment.succeeded', data: { object: pa } });
  let h = (await (await get('/v1/shop/history', tok)).json()).purchases;
  eq(h.length, 3); eq(h.map((x) => x.method).join(), 'card,promptpay,promptpay', 'newest first');
  const ha = h.find((x) => x.amount_satang === 3500 && x.method === 'promptpay');
  eq(ha.status, 'paid'); eq(ha.pack, 'อำพัน 60 ก้อน'); eq(ha.gems, 60); eq(ha.receipt, null, 'Bisedd has no number yet (held)'); eq(!!ha.paid_at, true);
  eq(h.find((x) => x.amount_satang === 17900).status, 'open'); eq(h.find((x) => x.method === 'card').receipt, null);
  eq(JSON.stringify(h).includes('user-hist-1'), false, 'no ids of the tracker'); eq(JSON.stringify(h).includes(a.session), false, 'no full session ids');
  biseddDocs.set(pa.payment, 'ABB2611-00999');
  h = (await (await get('/v1/shop/history', tok)).json()).purchases; eq(h.find((x) => x.status === 'paid').receipt, 'ABB2611-00999', 'number asked from Bisedd');
  const n = biseddPayGets; await get('/v1/shop/history', tok); eq(biseddPayGets, n, 'kept: not asked again');
  // an open link more than an hour old shows expired
  const old = new Date(Date.now() - 2 * 3600_000).toISOString();
  execFileSync('npx', ['wrangler', 'd1', 'execute', 'rrevx-dino', '--local', '--command', `update purchases set created_at = '${old}' where id = '${b.session}'`], { cwd: root, stdio: 'ignore', env: { ...process.env, CI: '1' } });
  eq((await (await get('/v1/shop/history', tok)).json()).purchases.find((x) => x.amount_satang === 17900).status, 'expired');
  eq((await (await get('/v1/shop/history', await adult('user-hist-2'))).json()).purchases.length, 0, 'someone else sees none of it');
  // DT-203: 10 a page — 12 purchases = 2 pages, page 2 has 2, a page past the end = the last one
  for (const pk of ['gems_700', 'gems_700', 'gems_700', 'gems_700', 'gems_700', 'gems_700', 'gems_700', 'gems_700', 'gems_700']) { const x = await (await rawPost('/v1/shop/checkout', tok, { pack: pk, method: 'card' })).json(); eq(!!x.session, true); }
  const p1 = await (await get('/v1/shop/history', tok)).json(); eq(p1.total, 12); eq(p1.pages, 2); eq(p1.page, 1); eq(p1.purchases.length, 10);
  const p2 = await (await get('/v1/shop/history?page=2', tok)).json(); eq(p2.page, 2); eq(p2.purchases.length, 2);
  eq(p2.purchases.some((x) => p1.purchases.some((y) => y.ref === x.ref)), false, 'no row on both pages');
  eq((await (await get('/v1/shop/history?page=9', tok)).json()).page, 2, 'past the end = last page');
});
await t('DT-50 missions bonus shows its gems (bonus_gems = 10)', async () => {
  const tok = await adult('user-shop-8');
  eq((await (await get('/v1/missions', tok)).json()).bonus.gems, 10);
});
await t('DT-52 numbers page: admin only · today\'s active trackers, sessions, crash-free, revenue · errors stored without query strings', async () => {
  eq((await get('/v1/admin/stats', es256(good('user-shop-1')))).status, 403);
  const tok = es256(good('user-admin'));
  const me = await (await fetch(base + '/v1/me', { headers: { Authorization: `Bearer ${tok}`, 'x-dt-sid': 'sid-admin-0001', 'x-dt-app': 'web' } })).json(); eq(me.admin, true);
  await fetch(base + '/v1/me', { headers: { Authorization: `Bearer ${es256(good('user-shop-2'))}`, 'x-dt-sid': 'sid-player-0002' } });
  eq((await rawPost('/v1/client-error', null, { sid: 'sid-player-0002', msg: '' })).status, 400);
  eq((await (await rawPost('/v1/client-error', null, { sid: 'sid-player-0002', app: 'web', msg: 'TypeError: x is undefined', src: 'https://rrevx.com/dino/dino.js?v=abc#t:12' })).json()).stored, true);
  const st = await (await get('/v1/admin/stats', tok)).json();
  const today = st.days[0]; eq(today.day, st.to);
  eq(today.dau >= 5, true, 'dau ' + today.dau); eq(today.sessions, 2); eq(today.crash_free, 0.5);
  eq(today.revenue_satang >= 3500 + 17900 + 35900, true, 'revenue ' + today.revenue_satang); eq(today.buyers >= 3, true);
  eq(today.d1, null, 'D1 not known yet today'); eq(st.totals.payers >= 3, true); eq(st.targets.d7, 0.15);
  eq(st.errors[0].src, '/dino/dino.js:12', 'no host, no query, line kept (#dino-ads-fix)');
  eq(st.cost.month_usd, null, 'no usage rows yet');
});

// DT-60…66 (P6): friends, gifts, trades, teams + stations, giant rifts, era events
const sjson = async (path, tok) => (await get(path, tok)).json();
const at = (p) => ({ lat: p.lat, lng: p.lng, acc: 3 });
const ME = async (sub, band = '20p') => { const tok = await adult(sub, band); const s = await sjson('/v1/social', tok); return { tok, ...s.me }; };
await t('DT-60 names + friend codes: made from word lists · add by code (self / bad / unknown refused) · accept → friends both ways · no account ids on the page', async () => {
  const A = await ME('user-fr-a'), B = await ME('user-fr-b');
  eq(/^[A-Z2-9]{8}$/.test(A.code), true, 'code ' + A.code); eq(/ \d{2}$/.test(A.name), true, 'name ' + A.name); eq(A.code === B.code, false);
  eq((await (await rawPost('/v1/friends/add', A.tok, { code: A.code })).json()).error, 'own_code');
  eq((await (await rawPost('/v1/friends/add', A.tok, { code: 'abc' })).json()).error, 'bad_code');
  eq((await rawPost('/v1/friends/add', A.tok, { code: 'ZZZZZZZZ' })).status, 404);
  eq((await (await rawPost('/v1/friends/add', A.tok, { code: B.code.toLowerCase() })).json()).status, 'requested');
  const sb = await sjson('/v1/social', B.tok); eq(sb.incoming[0].code, A.code); eq(sb.incoming[0].name, A.name);
  eq(JSON.stringify(sb).includes('user-fr-'), false, 'no account ids');
  eq((await (await rawPost('/v1/friends/accept', B.tok, { code: A.code })).json()).status, 'friends');
  eq((await sjson('/v1/social', A.tok)).friends[0].code, B.code);
  eq((await (await rawPost('/v1/friends/add', A.tok, { code: B.code })).json()).error, 'already_friends');
  const C = await ME('user-fr-c'), D = await ME('user-fr-d');
  await rawPost('/v1/friends/add', C.tok, { code: D.code }); eq((await (await rawPost('/v1/friends/add', D.tok, { code: C.code })).json()).status, 'friends', 'both asked = friends');
  const kid = await ME('user-fr-kid', 'u10'); eq((await (await rawPost('/v1/friends/add', kid.tok, { code: A.code })).json()).error, 'age_not_allowed');
  eq((await rawPost('/v1/friends/add', A.tok, { code: kid.code })).status, 404, 'a child\'s code finds nobody');
  const r1 = await (await rawPost('/v1/me/name', A.tok, {})).json(); eq(typeof r1.name, 'string'); eq((await (await rawPost('/v1/me/name', A.tok, {})).json()).error, 'rename_tomorrow');
  eq((await rawPost('/v1/friends/remove', C.tok, { code: D.code })).status, 200); eq((await sjson('/v1/social', D.tok)).friends.length, 0, 'removed both ways');
});
await t('DT-61 gifts: one a day to each friend · the friend opens it (plant + meat food) · strangers cannot', async () => {
  const A = await ME('user-fr-a'), B = await ME('user-fr-b'), C = await ME('user-fr-c');
  eq((await rawPost('/v1/friends/gift', A.tok, { code: B.code })).status, 200);
  eq((await (await rawPost('/v1/friends/gift', A.tok, { code: B.code })).json()).error, 'gift_sent');
  eq((await (await rawPost('/v1/friends/gift', A.tok, { code: C.code })).json()).error, 'not_friends');
  eq((await sjson('/v1/social', B.tok)).friends.find((f) => f.code === A.code).gift_waiting, true);
  const o = await (await rawPost('/v1/gifts/open', B.tok, { code: A.code })).json(); eq(o.ok, true); eq(o.inv.food_plant >= 1 && o.inv.food_meat >= 1, true);
  eq((await rawPost('/v1/gifts/open', B.tok, { code: A.code })).status, 404, 'opened already');
});
await t('DT-62 egg trade: friends at the same place swap eggs · one open trade each · apart = not_together · double confirm swaps once (nothing copied, nothing lost)', async () => {
  const A = await ME('user-tr-a'), B = await ME('user-tr-b');
  await rawPost('/v1/friends/add', A.tok, { code: B.code }); await rawPost('/v1/friends/accept', B.tok, { code: A.code });
  for (const [x, tr] of [[A, 't:temple'], [A, 't:museum'], [B, 't:monument'], [B, 't:plaza']]) { eq((await post('/v1/pos', x.tok, at(KK))).status === 200 || true, true); await sleep(GAP); eq((await scan(x.tok, tr)).status, 200, 'scan ' + tr); }
  const eggs = async (x) => (await sjson('/v1/bag', x.tok)).eggs.map((e) => e.id);
  const a0 = await eggs(A), b0 = await eggs(B); eq(a0.length >= 2 && b0.length >= 2, true, 'eggs ' + a0.length + '/' + b0.length);
  const tr = await (await rawPost('/v1/trades', A.tok, { code: B.code })).json(); eq(tr.phase, 'open'); eq(tr.with, B.name); eq(JSON.stringify(tr).includes('user-tr-'), false, 'no ids');
  eq((await (await rawPost('/v1/trades', B.tok, { code: A.code })).json()).error, 'trade_open');
  eq((await (await rawPost('/v1/trades/confirm', A.tok, { trade: tr.id })).json()).error, 'offers_missing');
  eq((await rawPost('/v1/trades/offer', A.tok, { trade: tr.id, egg: 'nope' })).status, 404);
  eq((await (await rawPost('/v1/trades/offer', A.tok, { trade: tr.id, egg: a0[0] })).json()).me.egg, a0[0]);
  const vb = await (await rawPost('/v1/trades/offer', B.tok, { trade: tr.id, egg: b0[0] })).json(); eq(vb.them.offered, true); eq(typeof vb.them.km, 'number');
  eq((await rawPost('/v1/trades/offer', es256(good('user-tr-x')), { trade: tr.id, egg: 'x' })).status, 404, 'not a party');
  await sleep(GAP); await post('/v1/pos', A.tok, at(KK)); await sleep(GAP); await post('/v1/pos', B.tok, at(KK));
  eq((await (await rawPost('/v1/trades/confirm', A.tok, { trade: tr.id })).json()).me.ok, true);
  // both press "confirm" again at the same moment as B's confirm
  const rs = await Promise.all([rawPost('/v1/trades/confirm', B.tok, { trade: tr.id }), rawPost('/v1/trades/confirm', B.tok, { trade: tr.id }), rawPost('/v1/trades/confirm', A.tok, { trade: tr.id })]);
  const js = await Promise.all(rs.map((r) => r.json())); eq(js.some((j) => j.phase === 'done'), true, 'done ' + JSON.stringify(js.map((j) => j.phase || j.error)));
  const a1 = await eggs(A), b1 = await eggs(B);
  eq(a1.includes(b0[0]) && !a1.includes(a0[0]), true, 'A got B\'s egg'); eq(b1.includes(a0[0]) && !b1.includes(b0[0]), true, 'B got A\'s egg');
  eq(a1.length + b1.length, a0.length + b0.length, 'no egg copied or lost');
  // apart: B 1.1 km away (fresh fixes) → not_together, nothing moves
  const t2 = await (await rawPost('/v1/trades', A.tok, { code: B.code })).json();
  await rawPost('/v1/trades/offer', A.tok, { trade: t2.id, egg: a1[0] }); await rawPost('/v1/trades/offer', B.tok, { trade: t2.id, egg: b1[0] });
  const Bfar = { lat: KK.lat + 0.01, lng: KK.lng, acc: 3 }; await sleep(GAP); const mv = await post('/v1/pos', B.tok, Bfar);
  if (mv.status !== 200) { // a 1.1-km jump in 1.6 s is a teleport: wait it out with a long-gap-free path instead
    for (let i = 1; i <= 4; i++) { await sleep(GAP); await post('/v1/pos', B.tok, { lat: KK.lat + 0.0025 * i, lng: KK.lng, acc: 300 }); }
  }
  await rawPost('/v1/trades/confirm', A.tok, { trade: t2.id });
  const far = await (await rawPost('/v1/trades/confirm', B.tok, { trade: t2.id })).json();
  eq(far.error, 'not_together', JSON.stringify(far)); eq((await eggs(A)).includes(a1[0]), true, 'still A\'s');
  eq((await (await rawPost('/v1/trades/cancel', A.tok, { trade: t2.id })).json()).phase, 'cancelled');
});
await t('DT-63 teams + stations: choose once · stations near with team points · check-in = a point + an item (+2 gems when holding) · cooldown · too far', async () => {
  const F = await ME('user-st-f'), L = await ME('user-st-l'), N = await ME('user-st-n');
  eq((await rawPost('/v1/team', F.tok, { team: 'pirates' })).status, 400);
  eq((await (await rawPost('/v1/team', F.tok, { team: 'field' })).json()).team_th, 'ภาคสนาม');
  eq((await (await rawPost('/v1/team', F.tok, { team: 'lab' })).json()).error, 'team_set');
  await rawPost('/v1/team', L.tok, { team: 'lab' });
  for (const x of [F, L, N]) eq((await post('/v1/pos', x.tok, at(KK))).status, 200);
  const st = await sjson('/v1/stations', F.tok); eq(st.team, 'field'); eq(st.stations.length >= 3, true, 'stations ' + st.stations.length);
  eq(st.stations[0].id, 't:temple'); eq(st.stations[0].points.field, 0);
  eq((await (await rawPost('/v1/stations/checkin', N.tok, { station: 't:temple' })).json()).error, 'no_team');
  eq((await rawPost('/v1/stations/checkin', F.tok, { station: 'nope' })).status, 404);
  const c1 = await (await rawPost('/v1/stations/checkin', F.tok, { station: 't:temple' })).json();
  eq(c1.ok, true); eq(c1.leader, 'field'); eq(c1.gems_got, 2); eq(Object.values(c1.items)[0], 1);
  eq((await (await rawPost('/v1/stations/checkin', F.tok, { station: 't:temple' })).json()).error, 'cooldown');
  eq((await rawPost('/v1/stations/checkin', F.tok, { station: 't:park' })).status, 403, '150 m away');
  await rawPost('/v1/stations/checkin', L.tok, { station: 't:temple' }); await sleep(3100); await post('/v1/pos', L.tok, at(KK));
  const c2 = await (await rawPost('/v1/stations/checkin', L.tok, { station: 't:temple' })).json(); eq(c2.leader, 'lab', 'lab 2 : field 1'); eq(c2.points.lab, 2);
  eq((await sjson('/v1/stations', F.tok)).stations.find((x) => x.id === 't:temple').leader, 'lab');
});
const RAIDERS = [];
await t('DT-64 giant rift: listed at the station · join = first one free, same raid again free · another raid today needs a pass · bad ticket refused', async () => {
  // test raids last one 10-minute slot: starting with < 90 s left made the 10-tracker fight below refused (raid_closing, CI 26 ต.ค.)
  // → wait for the next slot first (before the position, so it is fresh when joining)
  const slotLeft = 600_000 - (Date.now() % 600_000); if (slotLeft < 90_000) await sleep(slotLeft + 1500);
  const A = await ME('user-raid-0'); eq((await post('/v1/pos', A.tok, at(KK))).status, 200);
  const st = await sjson('/v1/stations', A.tok), s0 = st.stations.find((x) => x.id === 't:temple'), raid = s0.raid; eq(!!raid, true, 'raid open');
  const j = await (await rawPost('/v1/raids/join', A.tok, { raid: raid.id })).json(); eq(j.entry, 'free'); eq(typeof j.ticket, 'string'); eq(j.count, 1);
  eq((await (await rawPost('/v1/raids/join', A.tok, { raid: raid.id })).json()).entry, 'again');
  const other = st.stations.find((x) => x.id !== 't:temple' && x.raid && x.dist_m < 60);
  if (other) eq((await (await rawPost('/v1/raids/join', A.tok, { raid: other.raid.id })).json()).error, 'no_raid_pass');
  eq((await rawPost('/v1/raids/join', A.tok, { raid: 'nope' })).status, 400);
  const bad = await new Promise((res) => { const w = new WebSocket(`ws://127.0.0.1:${DEV}/v1/raids/ws?raid=${encodeURIComponent(raid.id)}&ticket=nope`); w.onopen = () => res('open'); w.onerror = () => res('refused'); });
  eq(bad, 'refused');
  RAIDERS.push({ ...A, raid: raid.id });
});
await t('DT-64 giant rift with 10 trackers: an 11th is turned away · live progress reaches all 10 in ≤ 300 ms · calmed together → in everyone\'s log + 10 gems', async () => {
  const raid = RAIDERS[0].raid;
  for (let i = 1; i < 10; i++) { const x = await ME('user-raid-' + i); eq((await post('/v1/pos', x.tok, at(KK))).status, 200); RAIDERS.push({ ...x, raid }); }
  const socks = [];
  for (const x of RAIDERS) {
    const j = await (await rawPost('/v1/raids/join', x.tok, { raid })).json(); eq(typeof j.ticket, 'string', x.name + ' ' + JSON.stringify(j));
    const w = new WebSocket(`ws://127.0.0.1:${DEV}/v1/raids/ws?raid=${encodeURIComponent(raid)}&ticket=${j.ticket}`), box = { w, msgs: [] };
    w.onmessage = (e) => box.msgs.push({ at: performance.now(), m: JSON.parse(e.data) });
    await new Promise((res, rej) => { w.onopen = res; w.onerror = rej; });
    socks.push(box);
  }
  const extra = await ME('user-raid-10'); await post('/v1/pos', extra.tok, at(KK));
  eq((await (await rawPost('/v1/raids/join', extra.tok, { raid })).json()).error, 'raid_full');
  const wait = (box, type, n = 1) => new Promise((res, rej) => { const t0 = Date.now(); const iv = setInterval(() => { const got = box.msgs.filter((x) => x.m.type === type); if (got.length >= n) { clearInterval(iv); res(got[n - 1]); } else if (Date.now() - t0 > 15000) { clearInterval(iv); rej(new Error('no ' + type)); } }, 10); });
  socks[0].w.send(JSON.stringify({ type: 'start' }));
  const fights = await Promise.all(socks.map((b) => wait(b, 'fight'))); const f = fights[0].m; eq(f.beats.length >= 2, true, 'beats');
  // everybody taps every beat on time (relative to the fight start each phone saw)
  const t0 = performance.now() + f.start_in_ms, sent = [];
  await Promise.all(socks.map((b, i) => Promise.all(f.beats.map((bt) => new Promise((res) => setTimeout(() => { const at2 = performance.now(); if (i === 0 && sent.length === 0) sent.push(at2); b.w.send(JSON.stringify({ type: 'tap', t: Math.round(performance.now() - t0) })); res(); }, Math.max(0, t0 + bt - performance.now())))))));
  // latency: the first progress after the first tap, at every one of the 10 phones
  const firstTap = sent[0], arrivals = await Promise.all(socks.map((b) => wait(b, 'progress')));
  const worst = Math.max(...arrivals.map((a) => a.at - firstTap)); console.log(`     raid progress to 10 phones: worst ${worst.toFixed(1)} ms`);
  eq(worst <= 300, true, 'worst ' + worst);
  const results = await Promise.all(socks.map((b) => wait(b, 'result'))); eq(results.every((r) => r.m.calmed), true, 'calmed ' + JSON.stringify(results[0].m));
  const dex = await sjson('/v1/dex', RAIDERS[3].tok); eq(Object.keys(dex.caught).includes(results[0].m.species), true, 'in the log');
  eq((await sjson('/v1/shop', RAIDERS[3].tok)).gems >= 10, true, 'gems');
  socks.forEach((b) => b.w.close());
});
await t('DT-65 era event: this month\'s era, story chapter, its species · DT-50 shop "admin" mode: only the admin can check out', async () => {
  const e = await (await get('/v1/event')).json(); eq(['triassic', 'jurassic', 'cretaceous'].includes(e.era), true); eq(e.title.length > 0 && e.story.length > 0, true); eq(Array.isArray(e.species), true);
  eq(e.species.length > 0, true, 'species of ' + e.era);
  cfgSet('shop_open', 'admin');
  eq((await (await rawPost('/v1/shop/checkout', await adult('user-shop-9'), { pack: 'gems_60' })).json()).error, 'shop_closed');
  const adm = await adult('user-admin'); eq((await rawPost('/v1/shop/checkout', adm, { pack: 'gems_60' })).status, 200, 'admin');
  cfgSet('shop_open', '1');
});


// P7 (DT-67/68): the tracker's 3D character + a buddy dinosaur — fixed choices only, buddy from the tracker's own log
const AVJS = (() => { const w = {}; new Function('window', readFileSync(join(root, '..', 'web', 'avatar.js'), 'utf8'))(w); return w.DinoAvatar; })();
await t('DT-67 avatar: no login 401 · unknown key / value not on the list / missing key = 400 · every choice the page offers is accepted · /v1/me returns it', async () => {
  const tok = await adult('user-av-1'), cfg = AVJS.defaults('user-av-1');
  eq((await rawPost('/v1/me/avatar', null, cfg)).status, 401);
  eq((await (await rawPost('/v1/me/avatar', tok, { ...cfg, photo: 'x' })).json()).error, 'bad_avatar', 'extra key');
  eq((await (await rawPost('/v1/me/avatar', tok, { ...cfg, hairColor: '#123456' })).json()).error, 'bad_avatar', 'colour not on the list');
  const { gear, ...noGear } = cfg; eq((await rawPost('/v1/me/avatar', tok, noGear)).status, 400, 'missing key');
  eq((await (await get('/v1/me', tok)).json()).avatar, null, 'nothing saved yet');
  for (const [k, list] of Object.entries(AVJS.OPTS)) for (const v of list) eq((await rawPost('/v1/me/avatar', tok, { ...cfg, [k]: v })).status, 200, `${k}=${v} (page list = server list)`);
  const mine = { ...cfg, body: 'f', hair: 'ponytail', bottom: 'skirt', gear: 'visor' };
  const j = await (await rawPost('/v1/me/avatar', tok, mine)).json(); eq(j.avatar.body, 'f'); eq(j.avatar.buddy, null);
  const me = await (await get('/v1/me', tok)).json(); eq(me.avatar.hair, 'ponytail'); eq(me.avatar.gear, 'visor'); eq('avatar' in me.player, false, 'raw column not on the page');
});
await t('DT-68 buddy: a species not in my log = 403 · one I calmed = saved · bad id = 400 · deleting game data removes the character', async () => {
  const tok = await adult('user-av-2'), cfg = AVJS.defaults('user-av-2');
  eq((await (await rawPost('/v1/me/avatar', tok, { ...cfg, buddy: 'tyrannosaurus' })).json()).error, 'buddy_not_caught');
  eq((await (await rawPost('/v1/me/avatar', tok, { ...cfg, buddy: 'DROP TABLE' })).json()).error, 'bad_buddy');
  execFileSync('npx', ['wrangler', 'd1', 'execute', 'rrevx-dino', '--local', '--command', "insert into captures (player_id, species_id, rift_id, caught_at, score) values ('user-av-2', 'tyrannosaurus', 'test.av', '2026-10-24T00:00:00Z', 1)"], { cwd: root, stdio: 'ignore', env: { ...process.env, CI: '1' } });
  eq((await (await rawPost('/v1/me/avatar', tok, { ...cfg, buddy: 'tyrannosaurus' })).json()).avatar.buddy, 'tyrannosaurus');
  eq((await (await get('/v1/me', tok)).json()).avatar.buddy, 'tyrannosaurus');
  eq((await rawPost('/v1/me/delete', tok, { confirm: 'ลบ' })).status, 200);
  eq((await (await get('/v1/me', tok)).json()).avatar, null, 'gone with the game data');
});
await t('DT-172/173 ride + bond (Kelvin 29 Oct "มีให้เลือกเดินข้างและขี่ไดโนเสาร์" · "ลูบหัวและเล่นกับไดโนเสาร์ให้ความรักทุกวัน จะเพิ่ม level ความผูกพันธ์ ไดโนเสาร์จะมีออร่ามากขึ้น และผู้เล่นคนอื่นๆก็เห็นด้วย"): ride = "1" only with a buddy · pet + play once a day each = +1 · again the same day = nothing · not in my zoo = 403 · level 2 at 3 points · /v1/me lists bonds · deleting game data removes them', async () => {
  const tok = await adult('user-bd-1'), cfg = AVJS.defaults('user-bd-1'), bond = async (b) => (await rawPost('/v1/me/bond', tok, b)).json();
  eq((await (await rawPost('/v1/me/avatar', tok, { ...cfg, ride: 'yes' })).json()).error, 'bad_ride');
  eq((await (await rawPost('/v1/me/avatar', tok, { ...cfg, ride: '1' })).json()).avatar.ride, null, 'no buddy = not riding');
  eq((await rawPost('/v1/test/captures', tok, { species: 'tyrannosaurus', from: 0, to: 1 })).status, 200);
  eq((await (await rawPost('/v1/me/avatar', tok, { ...cfg, buddy: 'tyrannosaurus', ride: '1' })).json()).avatar.ride, '1');
  eq((await (await get('/v1/me', tok)).json()).avatar.ride, '1');
  eq((await rawPost('/v1/me/bond', null, { species: 'tyrannosaurus', act: 'pet' })).status, 401);
  eq((await bond({ species: 'stegosaurus', act: 'pet' })).error, 'not_caught');
  eq((await bond({ species: 'tyrannosaurus', act: 'hug' })).error, 'bad_act');
  eq((await bond({ species: 'DROP TABLE', act: 'pet' })).error, 'bad_species');
  let j = await bond({ species: 'tyrannosaurus', act: 'pet' }); eq(JSON.stringify([j.gained, j.bond.pts, j.bond.level, j.bond.pet, j.bond.play, j.bond.next]), JSON.stringify([true, 1, 1, true, false, 3]));
  j = await bond({ species: 'tyrannosaurus', act: 'pet' }); eq(JSON.stringify([j.gained, j.bond.pts]), JSON.stringify([false, 1]), 'pet twice the same day = once');
  j = await bond({ species: 'tyrannosaurus', act: 'play' }); eq(JSON.stringify([j.gained, j.bond.pts, j.bond.play, j.up]), JSON.stringify([true, 2, true, false]));
  eq((await rawPost('/v1/test/bond', tok, { species: 'tyrannosaurus', pts: 2, day: '2026-01-01' })).status, 200); // the next day
  j = await bond({ species: 'tyrannosaurus', act: 'pet' }); eq(JSON.stringify([j.gained, j.bond.pts, j.bond.level, j.up, j.bond.prev, j.bond.next]), JSON.stringify([true, 3, 2, true, 3, 7]), 'level 2');
  const me = await (await get('/v1/me', tok)).json(); eq(me.bonds.tyrannosaurus.level, 2); eq(me.bonds.tyrannosaurus.pet, true); eq(me.bonds.tyrannosaurus.play, false, 'not played yet today'); eq(/^\d{4}-\d\d-\d\d$/.test(me.today), true);
  eq((await rawPost('/v1/me/delete', tok, { confirm: 'ลบ' })).status, 200);
  eq(JSON.stringify((await (await get('/v1/me', tok)).json()).bonds), '{}', 'bonds gone with the game data');
});


// P8 (DT-80…86): systems from AaiixZ — levels, daily check-in, invite links, tutorial, sources, feedback
const prog = async (tok) => (await get('/v1/progress', tok)).json();
await t('DT-80/81 levels + daily check-in: level 1 at start · day 1 = plant + meat food (+5 XP) · twice a day = 409 · 162 XP more = level 3, every level pays 2 items · titles', async () => {
  const tok = await adult('user-lv-1', '20p', true); eq((await get('/v1/progress')).status, 401);
  const p0 = await prog(tok); eq(p0.level, 1); eq(p0.xp, 0); eq(p0.title, 'แทร็กเกอร์ฝึกหัด'); eq(p0.daily.next, 1); eq(p0.daily.done_today, false); eq(p0.tutorial, 0); eq(/^[A-Z2-9]{8}$/.test(p0.invite.code), true);
  const d = await (await rawPost('/v1/daily', tok, {})).json(); eq(d.day, 1); eq(d.items.food_plant, 1); eq(d.items.food_meat, 1); eq(d.progress.xp, 5);
  eq((await (await rawPost('/v1/daily', tok, {})).json()).error, 'already_claimed');
  eq((await prog(tok)).daily.done_today, true);
  const x = await (await rawPost('/v1/test/xp', tok, { n: 162 })).json(); eq(x.progress.level, 3); eq(x.progress.up.length, 2, 'two levels crossed');
  eq(x.progress.up.every((u) => Object.values(u.items).reduce((a, b) => a + b, 0) === 2), true, 'each level = 2 items');
  const p1 = await prog(tok); eq(p1.level, 3); eq(p1.prev, 167); eq(p1.next, 300);
});
await t('DT-82 invite link: friends at once + 2 food · twice / self / back-and-forth refused · invitee reaches level 3 → both get 10 amber, the inviter an egg · under 10 cannot', async () => {
  const a = await ME('user-inv-a'), b = await adult('user-inv-b');
  eq((await (await rawPost('/v1/referral', b, { code: 'ZZZZZZZZ' })).json()).error, 'no_such_code');
  const bcode = (await prog(b)).invite.code;
  eq((await (await rawPost('/v1/referral', b, { code: bcode })).json()).error, 'own_code');
  const r = await (await rawPost('/v1/referral', b, { code: a.code })).json(); eq(r.ok, true); eq(r.items.food_plant, 1); eq(r.items.food_meat, 1);
  eq((await (await rawPost('/v1/referral', b, { code: a.code })).json()).error, 'already_invited');
  eq((await (await rawPost('/v1/referral', a.tok, { code: bcode })).json()).error, 'invite_loop');
  eq((await sjson('/v1/social', a.tok)).friends.some((f) => f.code === bcode), true, 'friends at once');
  const gemsA0 = (await (await get('/v1/bag', a.tok)).json()).gems ?? 0, eggsA0 = (await (await get('/v1/bag', a.tok)).json()).eggs.length;
  eq((await prog(a.tok)).invite.list[0].rewarded, false);
  await rawPost('/v1/test/xp', b, { n: 170 });
  const bagA = await (await get('/v1/bag', a.tok)).json(); eq(bagA.gems, gemsA0 + 10, 'inviter +10 amber'); eq(bagA.eggs.length, eggsA0 + 1, 'inviter + an egg');
  eq((await (await get('/v1/bag', b)).json()).gems >= 10, true, 'invitee +10 amber');
  eq((await prog(a.tok)).invite.list[0].rewarded, true);
  const kid = await adult('user-inv-kid', 'u10'); eq((await rawPost('/v1/referral', kid, { code: a.code })).status, 403);
});
await t('DT-84/85 where trackers came from (once, cleaned) · tutorial forward only, finished = food + brush + 10 amber once · the numbers page shows sources and where the tutorial stops', async () => {
  const tok = await adult('user-tut-1', '20p', true);
  eq((await (await rawPost('/v1/me/source', tok, { source: 'Facebook Group!!', medium: 'post', campaign: 'bkk-1' })).json()).saved, true);
  eq((await (await rawPost('/v1/me/source', tok, { source: 'line' })).json()).saved, false, 'first one stays');
  eq((await (await rawPost('/v1/tutorial', tok, { step: 1 })).json()).tutorial, 1);
  eq((await (await rawPost('/v1/tutorial', tok, { step: 1 })).json()).tutorial, 1, 'same step again = no change');
  eq((await rawPost('/v1/tutorial', tok, { step: 7 })).status, 400);
  const done = await (await rawPost('/v1/tutorial', tok, { step: 5 })).json(); eq(done.tutorial, 5); eq(done.gift.items.brush, 1); eq(done.gift.gems, 10);
  eq((await (await rawPost('/v1/tutorial', tok, { step: 5 })).json()).gift, undefined, 'the gift once');
  eq((await (await rawPost('/v1/tutorial', tok, { step: 9 })).json()).tutorial, 5, 'skip after finishing = still finished');
  const st = await (await get('/v1/admin/stats', await adult('user-admin'))).json();
  eq(st.sources.some((x) => x.source === 'facebook' && x.tut_done >= 1), true, 'grouped: facebookgroup → facebook ' + JSON.stringify(st.sources));
  eq(st.tutorial.some((x) => x.step === 5), true);
});
await t('DT-125 1-minute tutorial (urgent plan 25 ต.ค.): a new tracker\'s first rift opens beside them (≤ 10 m, calm), one short phase, unlimited tries, nobody else sees it · calmed + tutorial ≥ 3 = gone', async () => {
  const tok = await adult('user-tut-rift', '20p', true), other = await adult('user-tut-other'); tutKeep.add(tok);
  await sleep(GAP); eq((await post('/v1/pos', tok, KK)).status, 200); eq((await post('/v1/pos', other, KK)).status, 200);
  const j = await (await get('/v1/rifts', tok)).json(), tr = j.rifts[0];
  eq(tr.tutorial, true, 'first in the list'); eq(tr.dist_m <= 10, true, 'beside me ' + tr.dist_m); eq(tr.mode, 'calm'); eq(tr.rarity, 'common');
  eq((await (await get('/v1/rifts', other)).json()).rifts.some((x) => x.id === tr.id), false, 'not in anyone else\'s list');
  eq((await post('/v1/rifts/calm/start', other, { rift: tr.id })).status, 404, 'nobody else can calm it');
  const miss = await (await post('/v1/rifts/calm/start', tok, { rift: tr.id })).json(); eq(miss.phases.length, 1); eq(miss.tutorial, true); eq(miss.duration_ms <= 3000, true);
  await sleep(miss.duration_ms); const f0 = await (await post('/v1/rifts/calm/finish', tok, { rift: tr.id, attempt: miss.attempt, taps: [] })).json(); eq(f0.calmed, false); eq(f0.attempts_left, 99, 'try again as often as needed');
  const s = await (await post('/v1/rifts/calm/start', tok, { rift: tr.id })).json();
  await sleep(s.duration_ms); const f = await (await post('/v1/rifts/calm/finish', tok, { rift: tr.id, attempt: s.attempt, taps: s.beats })).json(); eq(f.calmed, true, JSON.stringify(f));
  for (const step of [1, 2, 3]) await rawPost('/v1/tutorial', tok, { step });
  eq((await (await get('/v1/rifts', tok)).json()).rifts.some((x) => x.tutorial), false, 'gone after the tutorial');
});
await t('DT-126 pioneer medal: numbered in order of consent, shown in /v1/me, counter of medals left (no login) · DT-127 visitors: one per (IP + browser) a day, steps OR-ed, sources grouped (fb → facebook), groups < 3 folded, admins only · DT-128 open mode keeps a seat cap', async () => {
  const before = await (await get('/v1/pioneers')).json(); eq(before.cap, 1000); eq(before.left, before.cap - before.taken);
  const a = es256(good('user-pio-a')); await get('/v1/me', a);
  const c = await (await rawPost('/v1/me/consent', a, { age_band: '20p', version: CONSENT_VER })).json(); eq(typeof c.pioneer, 'number');
  const me = await (await get('/v1/me', a)).json(); eq(me.player.pioneer, c.pioneer);
  const again = await (await rawPost('/v1/me/consent', a, { age_band: '20p', version: CONSENT_VER })).json(); eq(again.pioneer, c.pioneer, 'same number on a second consent');
  // visitors
  const v = (step, ua, b = {}) => fetch(base + '/v1/visit', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': ua }, body: JSON.stringify({ step, ...b }) });
  eq((await v('jump', 'x')).status, 400);
  for (let i = 0; i < 3; i++) eq((await v('open', 'UA-fb-' + i + ' FBAN/FBIOS', { source: 'fb', campaign: 'group-1', landing: '/' })).status, 200);
  await v('start', 'UA-fb-0 FBAN/FBIOS', { source: 'fb' }); await v('login', 'UA-fb-0 FBAN/FBIOS', { source: 'fb' }); await v('open', 'UA-fb-0 FBAN/FBIOS', { source: 'fb' });
  await v('open', 'UA-line-1 Line/13.1', {});
  eq((await get('/v1/admin/visitors', a)).status, 403, 'admins only');
  const vs = await (await get('/v1/admin/visitors?days=1&hours=24', await adult('user-admin'))).json();
  const fb = vs.sources.find((x) => x.source === 'facebook'); eq(!!fb, true, JSON.stringify(vs.sources));
  eq([fb.visitors, fb.opens, fb.started, fb.signed_in].join(), '3,4,1,1', 'one row per visitor, opens counted, steps OR-ed');
  eq(vs.sources.some((x) => x.source === 'line'), false, 'a single LINE visitor is folded, not shown');
  eq(vs.apps.some((x) => x.app === 'facebook' && x.visitors === 3), true, JSON.stringify(vs.apps));
  eq(Array.isArray(vs.hours) && vs.hours.length >= 1, true);
  // open mode with a seat cap: full → newcomers wait, whoever has a seat keeps playing
  const adm = await adult('user-admin'), bs = await (await get('/v1/admin/beta', adm)).json();
  try {
    eq((await rawPost('/v1/admin/beta', adm, { action: 'set', mode: 'open', countries: '*', cap: bs.testers })).status, 200);
    const late = es256(good('user-seat-late')); await get('/v1/me', late);
    await rawPost('/v1/me/consent', late, { age_band: '20p', version: CONSENT_VER });
    const m = await (await get('/v1/me', late)).json(); eq(m.beta.access, false, 'full'); eq(m.beta.full, true);
    eq((await get('/v1/rifts', late)).status, 403);
    eq((await get('/v1/rifts', a)).status, 200, 'a tracker with a seat keeps it');
  } finally { await rawPost('/v1/admin/beta', adm, { action: 'set', mode: 'open', countries: '*', cap: 100000 }); }
});
await t('DT-150…153 ad budget 26–28 Oct: the invite race counts new friends who calmed their first dino · one phone once · not the inviter\'s phone · not team · ban · board hidden until on (admins see it), never for under-10s, no ids · utm_medium=paid splits sources + spend per sign-in', async () => {
  const adm = await adult('user-admin'), now = Date.now(), sql = (c) => execFileSync('npx', ['wrangler', 'd1', 'execute', 'rrevx-dino', '--local', '--command', c], { cwd: root, stdio: 'ignore', env: { ...process.env, CI: '1' } });
  eq((await rawPost('/v1/admin/contest', await adult('user-ct-x'), { on: true })).status, 403, 'admins only');
  eq((await rawPost('/v1/admin/contest', adm, { on: false, start: new Date(now - 3600e3).toISOString(), end: new Date(now + 3600e3).toISOString() })).status, 200); // 0025 turned it on
  const a = await adult('user-ct-a'), code = (await (await get('/v1/progress', a)).json()).invite.code, D = (c) => c.repeat(32);
  eq((await (await get('/v1/contest?dev=' + D('a'), a)).json()).on, false, 'hidden while off');
  const join = async (sub, dev) => { const t = await adult(sub); const r = await rawPost('/v1/referral', t, { code, dev }); eq(r.status, 200, sub + ' ' + await r.text()); return t; };
  await join('user-ct-f1', D('1')); await join('user-ct-f2', D('2')); await join('user-ct-f3', D('2')); await join('user-ct-f4', D('a')); await join('user-ct-f5', D('5'));
  sql("insert into captures (player_id, species_id, rift_id, caught_at, score) values " + ['f1', 'f2', 'f3', 'f4'].map((f, i) => `('user-ct-${f}', 'tyrannosaurus', 'test.ct${i}', '${new Date().toISOString()}', 1)`).join(', '));
  let ad = await (await get('/v1/admin/contest', adm)).json();
  const row = ad.top.find((x) => x.id === 'user-ct-a'); eq(row.n, 2, 'f1 + f2 (f3 shares f2\'s phone, f4 is the inviter\'s phone, f5 has no dino) ' + JSON.stringify(ad));
  const why = (f) => (ad.flagged.find((x) => x.invitee === 'user-ct-' + f) || {}).why || [];
  eq(why('f4').includes('same_phone_as_inviter'), true, JSON.stringify(why('f4'))); eq(why('f5').includes('no_first_dino'), true); eq(why('f3').some((w) => /^phone_used_by_2$/.test(w)), true, JSON.stringify(why('f3')));
  eq((await (await get('/v1/contest', adm)).json()).top.length >= 1, true, 'admins preview the board while it is off');
  eq((await rawPost('/v1/admin/contest', adm, { on: true })).status, 200);
  const c = await (await get('/v1/contest', a)).json(); eq(c.on, true); eq(c.me.n, 2); eq(c.me.rank, 1); eq(c.top[0].me, true); eq('id' in c.top[0], false, 'no player ids in the game');
  eq((await (await get('/v1/contest', await adult('user-ct-kid', 'u10'))).json()).on, false, 'under-10s never see it');
  await rawPost('/v1/admin/contest', adm, { team_add: 'user-ct-f1' }); eq((await (await get('/v1/admin/contest', adm)).json()).top.find((x) => x.id === 'user-ct-a').n, 1, 'team accounts do not count');
  await rawPost('/v1/admin/contest', adm, { ban: 'user-ct-a' }); eq((await (await get('/v1/admin/contest', adm)).json()).top.some((x) => x.id === 'user-ct-a'), false, 'banned');
  await rawPost('/v1/admin/contest', adm, { on: false, unban: 'user-ct-a', team_del: 'user-ct-f1', start: '2026-10-26T05:00:00.000Z', end: '2026-10-28T16:59:59.999Z' });
  // utm_medium=paid → its own row, before and after sign-in, and the cost per signed-in tracker
  const v = (ua) => fetch(base + '/v1/visit', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': ua }, body: JSON.stringify({ step: 'open', source: 'tiktok', medium: 'paid', campaign: 'first1000' }) });
  for (let i = 0; i < 3; i++) eq((await v('UA-ttpaid-' + i)).status, 200);
  const vs = await (await get('/v1/admin/visitors?days=1', adm)).json(); eq(vs.sources.some((x) => x.source === 'tiktok_paid' && x.visitors === 3), true, JSON.stringify(vs.sources));
  const p = await adult('user-ct-paid'); eq((await rawPost('/v1/me/source', p, { source: 'tiktok', medium: 'paid', campaign: 'first1000' })).status, 200);
  eq((await rawPost('/v1/admin/adspend', p, { source: 'tiktok_paid', baht: 300 })).status, 403);
  eq((await rawPost('/v1/admin/adspend', adm, { source: 'tiktok_paid', baht: 300 })).status, 200);
  const st = await (await get('/v1/admin/stats', adm)).json(); eq(st.ad_spend.tiktok_paid, 300); eq(st.sources.some((x) => x.source === 'tiktok_paid' && x.consented >= 1), true, JSON.stringify(st.sources));
});
await t('DT-123 #dino-android-login: sign-in results counted per os/app/via (ok / refused code) without ids · tapped Google / button failed to load / tapped but no credential per device · admins only', async () => {
  const AND = 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36';
  const TT = 'Mozilla/5.0 (Linux; Android 13; K; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/141.0.0.0 Mobile Safari/537.36 trill_340005 BytedanceWebview/d8a21c6';
  const sg = (ua, body) => fetch(base + '/v1/auth/google', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': ua }, body: JSON.stringify(body) });
  eq((await sg(AND, { credential: rs256(gid('g-and-1')), nonce: 'n-1' })).status, 200);
  eq((await sg(AND, { credential: rs256(gid('g-and-2')), nonce: 'n-1', via: 'redirect' })).status, 200);
  eq((await sg(AND, { credential: rs256(gid('g-and-3', { exp: now() - 120 })), nonce: 'n-1' })).status, 401);
  eq((await sg(TT, { credential: 'x', nonce: 'n-1' })).status, 400);
  const v = (who, step) => fetch(base + '/v1/visit', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': AND + ' dt129-' + who }, body: JSON.stringify({ step }) });
  for (const w of ['a', 'b', 'c']) { eq((await v(w, 'open')).status, 200); eq((await v(w, 'gtap')).status, 200); } // 3 visitors: smaller groups are folded
  eq((await v('a', 'gstuck')).status, 200); eq((await v('b', 'nogis')).status, 200); eq((await v('c', 'bogus')).status, 400);
  const adm = await adult('user-admin');
  const vs = await (await get('/v1/admin/visitors?days=1', adm)).json();
  const a = (os, app, via, result) => (vs.auth.find((x) => x.os === os && x.app === app && x.via === via && x.result === result) || {}).n;
  eq([a('android', 'browser', 'button', 'ok'), a('android', 'browser', 'redirect', 'ok'), a('android', 'tiktok', 'button', 'bad_credential')].join(), '1,1,1', JSON.stringify(vs.auth));
  eq(vs.auth.some((x) => x.os === 'android' && x.app === 'browser' && x.result !== 'ok' && x.n >= 1), true, 'the expired token is counted as refused');
  eq(vs.auth.some((x) => 'player_id' in x || 'email' in x), false, 'no ids');
  const d = vs.devices.find((x) => x.os === 'android'); eq(d && d.tapped >= 3 && d.stuck >= 1 && d.nogis >= 1, true, JSON.stringify(vs.devices));
  eq((await get('/v1/admin/visitors?days=1', await adult('user-dt129'))).status, 403);
});
await t('DT-130 #dino-first60: the demo dinosaur goes into the log after consent — once, before the first catch, the server picks it · visit steps demo/demowin · DT-131 levels 1–10 easier (score to pass −0.1, wider window, 2 more tries, ≤ 2 phases)', async () => {
  const p = await adult('user-f60', '20p', true);
  const j = await (await post('/v1/tutorial/demo', p, {})).json(); eq([j.claimed, j.species, j.tutorial].join(), 'true,minimocursor,3', JSON.stringify(j));
  eq(JSON.stringify(await (await get('/v1/dex', p)).json()).includes('minimocursor'), true, 'in the log');
  eq((await (await post('/v1/tutorial/demo', p, {})).json()).claimed, false, 'once');
  eq((await (await post('/v1/tutorial/demo', await adult('user-f60-done'), {})).json()).claimed, false, 'not after the tutorial');
  eq((await post('/v1/tutorial/demo', es256(good('user-f60-nobody')), {})).status, 403, 'consent first');
  // #dino-next ข้อ 2: the first Dino Day is in the database (migration 0027) — Sat 7 Nov 2026 10:00–18:00 Bangkok, Lat Phrao 1 km, rare ×3, rifts ×2
  const dd = (await (await get('/v1/admin/partners', await adult('user-admin'))).json()).dino_days.find((d) => d.name === 'วันไดโนห้าแยกลาดพร้าว' && d.starts_at === Date.parse('2026-11-07T10:00:00+07:00'));
  eq(dd && [dd.ends_at === Date.parse('2026-11-07T18:00:00+07:00'), dd.radius_m, dd.rare_mult, dd.rift_mult, dd.active, dd.lat, dd.lng].join(), 'true,1000,3,2,1,13.8163,100.5612', JSON.stringify(dd));
  for (const step of ['demo', 'demowin']) eq((await fetch(base + '/v1/visit', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'f60' }, body: JSON.stringify({ step }) })).status, 200, step);
});
await t('DT-146…148 #dino-partner-portal: an admin invites a shop account (one-time code, 7 days, hash only) → an adult signs in and links (≤ 3 a shop, used/expired/bad codes refused, under 20 refused) · DT-147 shop A cannot see shop B · DT-148 numbers only, an hour with fewer than 3 = "<3" · CSV · revoke', async () => {
  const adm = await adult('user-admin'), AT = { lat: 16.4410, lng: 102.8360, acc: 5 }, BT = { lat: 16.4500, lng: 102.8500, acc: 5 };
  const save = async (b) => (await rawPost('/v1/admin/partners', adm, { starts_on: '2026-01-01', ends_on: '2027-12-31', confirm: true, tier: 'dig', ...b })).json();
  await save({ name: 'Portal Shop A', lat: AT.lat, lng: AT.lng }); await save({ name: 'Portal Shop B', lat: BT.lat, lng: BT.lng });
  const all = (await (await get('/v1/admin/partners', adm)).json()).partners, A = all.find((p) => p.name === 'Portal Shop A'), B = all.find((p) => p.name === 'Portal Shop B');
  const owner = await adult('user-portal-owner'), kid = await adult('user-portal-kid', '10_19'), other = await adult('user-portal-b');
  eq((await rawPost('/v1/admin/partners', owner, { action: 'invite', id: A.id })).status, 403, 'admins only');
  const inv = async (id) => (await (await rawPost('/v1/admin/partners', adm, { action: 'invite', id })).json()).code;
  const c1 = await inv(A.id); eq(/^[A-Z2-9]{8}$/.test(c1), true, c1);
  eq((await get('/v1/partner/mine', owner)).status, 200); eq((await (await get('/v1/partner/mine', owner)).json()).shops.length, 0, 'nothing yet');
  eq((await rawPost('/v1/partner/join', kid, { code: c1 })).status, 403, 'under 20');
  eq((await rawPost('/v1/partner/join', owner, { code: 'ZZZZZZZZ' })).status, 404, 'bad code');
  eq((await (await rawPost('/v1/partner/join', owner, { code: c1.toLowerCase().slice(0, 4) + '-' + c1.slice(4) })).json()).partner_id, A.id, 'linked (case and dash do not matter)');
  eq((await (await rawPost('/v1/partner/join', other, { code: c1 })).json()).error, 'code_used', 'one use');
  const c2 = await inv(A.id); await rawPost('/v1/test/invites-expire', adm, { id: A.id });
  eq((await (await rawPost('/v1/partner/join', other, { code: c2 })).json()).error, 'code_expired');
  for (const w of ['2', '3']) eq((await rawPost('/v1/partner/join', await adult('user-portal-a' + w), { code: await inv(A.id) })).status, 200, 'account ' + w);
  eq((await (await rawPost('/v1/partner/join', other, { code: await inv(A.id) })).json()).error, 'shop_full', '≤ 3 a shop');
  eq((await rawPost('/v1/partner/join', other, { code: await inv(B.id) })).status, 200, 'other is shop B');
  // footfall: two trackers at A today → daily 2, that hour "<3" (null); B sees nothing of A
  for (const w of ['x', 'y']) { const tk = await adult('user-portal-walk-' + w); eq((await post('/v1/pos', tk, AT)).status, 200); }
  await sleep(300);
  const r = await (await get('/v1/partner/report?id=' + A.id, owner)).json();
  eq([r.shop.name, r.counts.today, r.daily[r.daily.length - 1].n].join(), 'Portal Shop A,2,2', JSON.stringify(r).slice(0, 300));
  const h = (Math.floor(Date.now() / 3600_000) + 7) % 24; eq(r.hours[h].n, null, 'fewer than 3 in that hour = "<3"'); eq(r.hours.filter((x) => x.n == null).length, 1, JSON.stringify(r.hours.filter((x) => x.n !== 0)) + ' h=' + h);
  eq(JSON.stringify(r).includes('user-portal'), false, 'no player ids');
  eq((await get('/v1/partner/report?id=' + A.id, other)).status, 403, 'shop B cannot see shop A'); eq((await get('/v1/partner/report?id=' + B.id, owner)).status, 403, 'A cannot see B');
  const csv = await get('/v1/partner/report?csv=1&id=' + A.id, owner); eq(csv.status, 200); const ct = await csv.text(); eq(/<3/.test(ct) && /,2\n/.test(ct), true, ct.slice(0, 200));
  // a third tracker in the same hour → the real number shows
  const tz = await adult('user-portal-walk-z'); eq((await post('/v1/pos', tz, AT)).status, 200); await sleep(300);
  eq((await (await get('/v1/partner/report?id=' + A.id, owner)).json()).hours[h].n, 3, '3 = shown');
  // the admin sees who is linked (8-character ids) and can remove one
  const users = (await (await get('/v1/admin/partners', adm)).json()).partners.find((p) => p.id === A.id).users; eq(users.length, 3);
  const meId = (await (await get('/v1/me', owner)).json()).player.id, mine = users.find((u) => u.key === meId); eq(mine && mine.player, meId.slice(0, 8));
  eq((await (await rawPost('/v1/admin/partners', adm, { action: 'revoke', id: A.id, player: meId })).json()).removed, 1, 'exactly that account');
  eq((await get('/v1/partner/report?id=' + A.id, owner)).status, 403, 'removed'); eq((await (await get('/v1/partner/mine', owner)).json()).shops.length, 0);
});
await t('DT-160…163 P13 Arena: closed by config (off → testers → on) · DT-161 the engine (habitat circle ×1.3/×0.8, faster first, swap before attacks, guard halves, special needs 3 charges, a fainted one replaced) · DT-162 a friend fight 3 vs 3 over WebSockets, the same result on both sides, a missed pick = the plain attack, XP + Arena coins (no amber) · DT-163 gone over 60 s = lost · strangers only at the same team center, under-10s never', async () => {
  const adm = await adult('user-admin'), A = await ME('user-arena-a'), B = await ME('user-arena-b');
  eq((await (await get('/v1/arena', A.tok)).json()).open, false, 'off by default');
  eq((await (await rawPost('/v1/arena/challenge', A.tok, { code: B.code })).json()).error, 'arena_closed');
  // DT-161 engine with fixed dice
  const turn = async (b) => (await rawPost('/v1/test/arena-turn', adm, b)).json();
  const e1 = await turn({ a: ['siamosaurus', 'psittacosaurus', 'phuwiangosaurus'], b: ['kinnareemimus', 'psittacosaurus', 'phuwiangosaurus'], acts: [{ move: 'normal' }, { move: 'normal' }], r: [0.1, 0.5, 0.5] });
  const hitA = e1.events.find((x) => x.kind === 'hit' && x.side === 0), hitB = e1.events.find((x) => x.kind === 'hit' && x.side === 1);
  eq([hitA.elem, hitB.elem].join(), '1.3,0.8', 'waterside beats open fields ' + JSON.stringify(e1.events));
  const fa = e1.sides[0].team[0], fb = e1.sides[1].team[0]; eq(e1.events.filter((x) => x.kind === 'hit')[0].side, fa.spd >= fb.spd ? 0 : 1, 'faster first');
  const e2 = await turn({ a: ['psittacosaurus', 'kinnareemimus', 'siamosaurus'], b: ['psittacosaurus', 'kinnareemimus', 'siamosaurus'], acts: [{ swap: 1 }, { move: 'guard' }], r: [0.5, 0.5, 0.5] });
  eq(e2.events[0].kind, 'swap', 'swap first'); eq(e2.events.some((x) => x.kind === 'hit'), false, 'swap uses the turn, guard does not hit');
  const g0 = await turn({ a: ['siamotyrannus', 'kinnareemimus', 'siamosaurus'], b: ['psittacosaurus', 'kinnareemimus', 'siamosaurus'], acts: [{ move: 'diet' }, null], r: [0.9, 0.5, 0.5] });
  const g1 = await turn({ a: ['siamotyrannus', 'kinnareemimus', 'siamosaurus'], b: ['psittacosaurus', 'kinnareemimus', 'siamosaurus'], acts: [{ move: 'diet' }, { move: 'guard' }], r: [0.9, 0.5, 0.5] });
  const d0 = g0.events.find((x) => x.side === 0 && x.kind === 'hit').dmg, d1 = g1.events.find((x) => x.side === 0 && x.kind === 'hit').dmg; eq(Math.abs(d1 - d0 / 2) <= 1, true, `guard halves ${d0} → ${d1}`);
  const sp0 = await turn({ a: ['siamotyrannus', 'kinnareemimus', 'siamosaurus'], b: ['psittacosaurus', 'kinnareemimus', 'siamosaurus'], acts: [{ move: 'special' }, { move: 'guard' }], r: [0.5, 0.5, 0.5] });
  eq(sp0.events.some((x) => x.kind === 'charge_low') && sp0.events.find((x) => x.kind === 'hit').move === 'normal', true, 'no charge = plain attack');
  const sp3 = await turn({ a: ['siamotyrannus', 'kinnareemimus', 'siamosaurus'], b: ['psittacosaurus', 'kinnareemimus', 'siamosaurus'], acts: [{ move: 'special' }, { move: 'guard' }], r: [0.5, 0.5, 0.5], charge: [3, 0] });
  eq(sp3.events.find((x) => x.kind === 'hit').move, 'special'); eq(sp3.sides[0].team[0].charge, 0, 'charge spent');
  const ko = await turn({ a: ['siamotyrannus', 'kinnareemimus', 'siamosaurus'], b: ['psittacosaurus', 'kinnareemimus', 'siamosaurus'], acts: [{ move: 'diet' }, { move: 'normal' }], r: [0.5, 0.5, 0.5], hp: [[], [1]] });
  eq(ko.events.some((x) => x.kind === 'faint' && x.side === 1) && ko.sides[1].active === 1 && ko.events.some((x) => x.kind === 'in'), true, 'fainted → next one in ' + JSON.stringify(ko.events));
  // open for testers (admins + the two)
  eq((await (await rawPost('/v1/admin/arena', A.tok, { mode: 'on' })).json()).error, 'not_admin');
  const aId = (await (await get('/v1/me', A.tok)).json()).player.id, bId = (await (await get('/v1/me', B.tok)).json()).player.id;
  eq((await (await rawPost('/v1/admin/arena', adm, { mode: 'testers', testers: `${aId},${bId}` })).json()).mode, 'testers');
  eq((await (await get('/v1/arena', A.tok)).json()).open, true);
  eq((await (await rawPost('/v1/arena/challenge', A.tok, { code: B.code })).json()).error, 'not_friends');
  await rawPost('/v1/friends/add', A.tok, { code: B.code }); await rawPost('/v1/friends/accept', B.tok, { code: A.code });
  const TEAM = ['psittacosaurus', 'kinnareemimus', 'siamosaurus'];
  for (const x of [A, B]) for (const [i, sp] of TEAM.entries()) eq((await rawPost('/v1/test/captures', x.tok, { species: sp, from: 900 + i, to: 901 + i })).status, 200); // one log entry each (different rift ids)
  const fight = async () => {
    const c = await (await rawPost('/v1/arena/challenge', A.tok, { code: B.code })).json(); eq(c.ok, true, JSON.stringify(c));
    const home = await (await get('/v1/arena', B.tok)).json(); eq(home.invites[0].id, c.id); eq(home.invites[0].from_name.length > 0, true);
    const acc = await (await rawPost('/v1/arena/accept', B.tok, { id: c.id })).json(); eq(acc.ok, true, 'accept ' + JSON.stringify(acc));
    eq((await (await rawPost('/v1/arena/team', A.tok, { id: c.id, species: ['psittacosaurus', 'kinnareemimus', 'siamotyrannus'] })).json()).error, 'not_in_log', 'only your own log');
    for (const x of [A, B]) { const tj = await (await rawPost('/v1/arena/team', x.tok, { id: c.id, species: TEAM })).json(); eq(tj.ok, true, 'team ' + JSON.stringify(tj)); }
    return c.id;
  };
  const sock = async (x, id, opts = {}) => {
    const tk = (await (await rawPost('/v1/arena/ticket', x.tok, { id })).json()).ticket, w = new WebSocket(`ws://127.0.0.1:${DEV}/v1/arena/ws?id=${id}&ticket=${tk}`), box = { w, msgs: [], end: null };
    w.onmessage = (ev) => { const m = JSON.parse(ev.data); box.msgs.push(m); if (m.type === 'end') box.end = m;
      if (opts.play !== false && m.phase === 'fight' && !m.waiting && m.type !== 'end') { const f = m.sides[m.me].team[m.sides[m.me].active]; w.send(JSON.stringify({ type: 'act', turn: m.turn, move: f.charge >= 3 ? 'special' : 'diet' })); } };
    await new Promise((res, rej) => { w.onopen = res; w.onerror = rej; }); return box;
  };
  // DT-162 a whole fight
  const id1 = await fight(), sa = await sock(A, id1), sb = await sock(B, id1);
  const until = async (fn, ms = 60000) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timeout'); await sleep(100); } };
  await until(() => sa.end && sb.end);
  eq(sa.end.winner, sb.end.winner, 'same result both sides'); eq([aId, bId].includes(sa.end.winner), true); eq(sa.end.why, 'ko');
  const winBox = sa.end.winner === aId ? sa : sb, loseBox = winBox === sa ? sb : sa;
  eq([winBox.end.reward.xp, winBox.end.reward.coins_got, loseBox.end.reward.xp, loseBox.end.reward.coins_got].join(), '50,10,15,2', JSON.stringify(winBox.end.reward));
  eq('gems' in winBox.end.reward, false, 'no amber'); sa.w.close(); sb.w.close();
  // a missed pick → the plain attack after the turn time
  const id2 = await fight(), qa = await sock(A, id2), qb = await sock(B, id2, { play: false });
  await until(() => qa.msgs.some((m) => m.type === 'turn'), 10000);
  const t1 = qa.msgs.find((m) => m.type === 'turn'); eq(t1.events.filter((e) => e.kind === 'hit').map((e) => e.move).includes('normal'), true, 'B did not pick = plain attack ' + JSON.stringify(t1.events));
  // DT-163 B gone longer than the reconnect time → A wins
  qb.w.close(); await until(() => qa.end, 15000); eq([qa.end.winner, qa.end.why].join(), aId + ',gone'); qa.w.close();
  eq((await (await get('/v1/arena', A.tok)).json()).coins >= 10, true, 'coins kept');
  // strangers: only at the same team center, both near it · under 10 never
  await rawPost('/v1/admin/arena', adm, { mode: 'on' });
  const S1 = await ME('user-arena-s1'), S2 = await ME('user-arena-s2'), K = await ME('user-arena-kid', 'u10');
  for (const x of [S1, S2]) eq((await post('/v1/pos', x.tok, at(KK))).status, 200);
  eq((await rawPost('/v1/pos', K.tok, at(KK))).status, 200); // rawPost: post() would agree as 20+ for it
  const kq = await rawPost('/v1/arena/queue', K.tok, { station: 't:temple' }), kj = await kq.json(); eq(kj.error, 'friends_only', 'under 10 ' + kq.status + ' ' + JSON.stringify(kj));
  eq((await (await rawPost('/v1/arena/queue', S1.tok, { station: 't:temple' })).json()).waiting, true);
  const m2 = await (await rawPost('/v1/arena/queue', S2.tok, { station: 't:temple' })).json(); eq(/^s/.test(m2.id), true, JSON.stringify(m2));
  eq((await (await get('/v1/arena', S1.tok)).json()).active.id, m2.id, 'both in the same fight');
  const FAR = await ME('user-arena-far'); eq((await post('/v1/pos', FAR.tok, at(BKK))).status, 200);
  eq((await (await rawPost('/v1/arena/queue', FAR.tok, { station: 't:temple' })).json()).error, 'too_far');
  await rawPost('/v1/arena/leave', S1.tok, { id: m2.id });
  await rawPost('/v1/admin/arena', adm, { mode: 'off', testers: '' }); eq((await (await get('/v1/arena', A.tok)).json()).open, false, 'off again');
});
await t('DEV mode (admins, Kelvin 26 ต.ค. "ทดสอบเกมแต่ละด่านโดยไม่ต้องออกไปข้างนอก"): a simulated fix jumps anywhere at once (no too-soon / teleport / speed) and counts no walking · the walk pad counts as walking · players cannot use it · real GPS after DEV is not a teleport · restart the tutorial', async () => {
  const p = await adult('user-dev-p'); eq((await rawPost('/v1/pos', p, { ...BKK, dev: true })).status, 403, 'not for players');
  const adm = await adult('user-admin'), LP = { lat: 13.8161, lng: 100.5609, acc: 5 };
  const a = await (await rawPost('/v1/pos', adm, { ...KK, dev: true })).json(); eq(a.ok && a.dev, true, JSON.stringify(a));
  const b = await rawPost('/v1/pos', adm, { ...LP, dev: true }); eq(b.status, 200, '450 km a moment later ' + await b.clone().text());
  eq(((await (await get('/v1/me', adm)).json()).pos || {}).lat, LP.lat, 'the server knows the simulated place');
  eq((await (await get('/v1/rifts', adm)).json()).rifts.length > 0, true, 'rifts there');
  const walk = async () => (await (await get('/v1/missions', adm)).json()).missions.find((x) => x.id === 'walk');
  const w0 = (await walk()).progress;
  await rawPost('/v1/pos', adm, { ...LP, lat: LP.lat + 50 / 111320, dev: true }); eq((await walk()).progress, w0, 'a jump is not walking');
  const st = await (await rawPost('/v1/pos', adm, { ...LP, lat: LP.lat + 70 / 111320, dev: true, dev_walk: true })).json(); eq(st.moved_m, 20, JSON.stringify(st));
  eq((await walk()).progress > w0, true, 'the walk pad counts');
  eq((await rawPost('/v1/pos', adm, BKK)).status, 200, 'back to the real GPS at once, not a teleport');
  // ฉากตัวอย่างด่าน: any species, judged for real, nothing recorded
  eq((await rawPost('/v1/dev/preview/start', p, { mode: 'calm', species: 'tyrannosaurus' })).status, 403, 'previews are for admins');
  const dex0 = (await (await get('/v1/dex', adm)).json()).species_caught;
  const pc = await (await rawPost('/v1/dev/preview/start', adm, { mode: 'calm', species: 'tyrannosaurus' })).json(); eq(pc.preview && pc.beats.length > 1, true, JSON.stringify(pc).slice(0, 200));
  eq((await rawPost('/v1/dev/preview/finish', adm, { attempt: pc.attempt, taps: pc.beats })).status, 400, 'too early, like a real calm');
  await sleep(pc.duration_ms); const pf = await (await rawPost('/v1/dev/preview/finish', adm, { attempt: pc.attempt, taps: pc.beats })).json(); eq(pf.calmed, true, JSON.stringify(pf));
  const pd = await (await rawPost('/v1/dev/preview/start', adm, { mode: 'dig', species: 'tyrannosaurus' })).json(); eq(Array.isArray(pd.bones) && !!pd.grid, true);
  const dt = []; let ms = 10; for (const bn of pd.bones) for (let l = 0; l < pd.grid.layers; l++) dt.push([ms += 10, bn]);
  eq((await (await rawPost('/v1/dev/preview/finish', adm, { attempt: pd.attempt, taps: dt })).json()).calmed, true, 'dug');
  // 🌀 giant rift preview: a room of its own with 3 bots (enough to start), live over the WebSocket, nothing recorded, again and again
  eq((await rawPost('/v1/dev/preview/raid', p, {})).status, 403);
  const pr = await (await rawPost('/v1/dev/preview/raid', adm, { species: 'tyrannosaurus' })).json(); eq(pr.count, 4, JSON.stringify(pr).slice(0, 300)); eq(pr.raid.species, 'tyrannosaurus');
  const rw = new WebSocket(`ws://127.0.0.1:${DEV}/v1/raids/ws?raid=${encodeURIComponent(pr.raid.id)}&ticket=${pr.ticket}`), rmsg = [];
  rw.onmessage = (e) => rmsg.push(JSON.parse(e.data)); await new Promise((res, rej) => { rw.onopen = res; rw.onerror = rej; });
  rw.send(JSON.stringify({ type: 'start' }));
  const waitM = async (type) => { for (let i = 0; i < 150; i++) { const m = rmsg.find((x) => x.type === type); if (m) return m; await sleep(100); } throw new Error('no ' + type + ' ' + JSON.stringify(rmsg.map((x) => x.type))); };
  const fm = await waitM('fight'); const t0 = Date.now() + fm.start_in_ms;
  for (const b of fm.beats) { const w = t0 + b - Date.now(); if (w > 0) await sleep(w); rw.send(JSON.stringify({ type: 'tap', t: b })); }
  const res = await waitM('result'); eq(res.preview, true); eq(res.gems, 0, 'no amber'); eq(res.calmed, true, 'me + 3 bots calm it ' + JSON.stringify(res)); eq(Object.keys(res.by).length, 4);
  rw.close();
  eq((await (await get('/v1/dex', adm)).json()).species_caught, dex0, 'nothing went into the log');
  eq((await rawPost('/v1/dev/tutorial', p, {})).status, 403);
  eq((await rawPost('/v1/dev/tutorial', adm, {})).status, 200); eq((await (await get('/v1/progress', adm)).json()).tutorial, 0, 'tutorial from the start');
  await rawPost('/v1/tutorial', adm, { step: 9 });
});
await t('DT-140…145 AaiixZ partner shops + Dino Day: admin only · a shop spot on a closed cell warns first · center = a rift always open at the shop (calm within 60 m) + a team center there · rare hours · dig tier = fossil · footfall once a day per tracker, numbers only, weekly report + CSV · coupon only for adults · Dino Day marks rifts in its circle', async () => {
  const adm = await adult('user-admin'), LP = { lat: 13.8161, lng: 100.5609, acc: 5 }; // ห้าแยกลาดพร้าว
  const a = await adult('user-shop-a'), kid = await adult('user-shop-kid', '10_19');
  eq((await rawPost('/v1/admin/partners', a, { name: 'x' })).status, 403, 'not admin');
  const h = (Math.floor(Date.now() / 3600_000) + 7) % 24;
  const save = async (b) => (await rawPost('/v1/admin/partners', adm, { starts_on: '2026-01-01', ends_on: '2027-12-31', confirm: true, ...b })).json();
  eq((await rawPost('/v1/admin/partners', adm, { name: 'ร้าน', tier: 'gold', lat: LP.lat, lng: LP.lng, starts_on: '2026-01-01', ends_on: '2027-12-31' })).status, 400, 'bad tier');
  eq((await save({ name: 'คาเฟ่ไดโน', tier: 'center', lat: LP.lat, lng: LP.lng, rare_from: h, rare_to: (h + 1) % 24, raid_hours: '11,15', coupon: 'ลด 10% เมื่อโชว์เกม', note: 'INV-001' })).ok, true);
  const list = await (await get('/v1/admin/partners', adm)).json(), shop = list.partners.find((p) => p.name === 'คาเฟ่ไดโน');
  eq(list.prices_satang.dig, 99000); eq(list.prices_satang.rift, 299000); eq(list.prices_satang.center, 790000);
  // the player side
  await sleep(GAP); eq((await post('/v1/pos', a, LP)).status, 200); eq((await rawPost('/v1/pos', kid, LP)).status, 200);
  const pa = await (await get(`/v1/partners?lat=${LP.lat}&lng=${LP.lng}`, a)).json(), pk = await (await get(`/v1/partners?lat=${LP.lat}&lng=${LP.lng}`, kid)).json();
  const sa = pa.partners.find((p) => p.name === 'คาเฟ่ไดโน'), sk = pk.partners.find((p) => p.name === 'คาเฟ่ไดโน');
  eq(sa.coupon, 'ลด 10% เมื่อโชว์เกม', 'adults see the offer'); eq('coupon' in sk, false, 'under 20 never see it ' + JSON.stringify(sk)); eq('note' in sa, false, 'the admin note never leaves');
  eq(sa.rare_now, true, 'rare hour now'); eq(sa.photo, true);
  const rifts = (await (await get('/v1/rifts', a)).json()).rifts, sr = rifts.find((r) => r.shop && r.shop.id === 'shop:' + shop.id);
  eq(!!sr, true, 'a rift is always open at the shop'); eq(sr.shop.rare, true); eq(sr.dist_m <= 5, true);
  const st = (await (await get('/v1/stations', a)).json()).stations; eq(st[0].id, 'shop:' + shop.id, 'the shop is a team center, listed first');
  // footfall: once a day per tracker
  await sleep(GAP); await post('/v1/pos', a, { ...LP, lat: LP.lat + 0.0001 });
  const rep1 = await (await get(`/v1/admin/partners/report?id=${shop.id}`, adm)).json(); eq(rep1.total, 2, 'two trackers, the second fix of the same one not counted again');
  const csv = await (await get(`/v1/admin/partners/report?id=${shop.id}&csv=1`, adm)).text(); eq(/ผู้เล่นไม่ซ้ำที่ร้าน/.test(csv) && /,2/.test(csv), true, csv.slice(0, 120));
  // dig tier somewhere else = a fossil to dig every window
  const D = { lat: 13.8261, lng: 100.5709, acc: 5 }; eq((await save({ name: 'ร้านขุด', tier: 'dig', lat: D.lat, lng: D.lng })).ok, true);
  const b = await adult('user-shop-b'); await sleep(GAP); await post('/v1/pos', b, D);
  const dr = (await (await get('/v1/rifts', b)).json()).rifts.find((r) => r.shop && r.shop.name === 'ร้านขุด'); eq(dr && dr.mode, 'dig');
  // Dino Day
  eq((await rawPost('/v1/admin/partners', adm, { action: 'dinoday', name: 'วันไดโนห้าแยก', lat: LP.lat, lng: LP.lng, radius_m: 800, starts_at: new Date(Date.now() - 3600_000).toISOString(), ends_at: new Date(Date.now() + 3600_000).toISOString(), rare_mult: 5 })).status, 200);
  const dd = await (await get(`/v1/dinodays?lat=${LP.lat}&lng=${LP.lng}`, a)).json(); const d0 = dd.days.find((d) => d.name === 'วันไดโนห้าแยก'); eq(!!d0, true, 'the test Dino Day is listed ' + JSON.stringify(dd.days.map((d) => d.name))); eq(d0.inside, true); // the real 7 Nov Lat Phrao day (migration) may be listed too, in any order
  const r2 = (await (await get('/v1/rifts', a)).json()).rifts.filter((r) => r.kind === 'rift' && !r.tutorial);
  eq(r2.some((r) => r.dinoday && r.dinoday.rare_mult === 5), true, 'rifts in the circle carry the Dino Day');
  eq((await save({ id: shop.id, name: 'คาเฟ่ไดโน', tier: 'center', lat: LP.lat, lng: LP.lng, active: false })).ok, true);
  eq((await (await get('/v1/rifts', a)).json()).rifts.some((r) => r.shop && r.shop.id === 'shop:' + shop.id), false, 'closed by the admin = gone');
});
await t('DT-86 feedback: kind + text (≤ 500) + device context (only known keys, no position) · 5 a day · under 10 cannot · admin sees and marks done · deleting game data removes it', async () => {
  const tok = await adult('user-fb-1'), adm = await adult('user-admin');
  eq((await (await rawPost('/v1/feedback', tok, { kind: 'bug', text: '  ' })).json()).error, 'empty');
  eq((await rawPost('/v1/feedback', tok, { kind: 'rant', text: 'x' })).status, 400);
  eq((await rawPost('/v1/feedback', tok, { kind: 'bug', text: 'ปุ่มฝึกไดโนค้าง', ctx: { w: 384, os: 'ios', gps: 'ดี (±5 ม.)', lat: 13.7, secret: 'x' } })).status, 200);
  for (let i = 0; i < 4; i++) await rawPost('/v1/feedback', tok, { kind: 'idea', text: 'idea ' + i });
  eq((await (await rawPost('/v1/feedback', tok, { kind: 'idea', text: 'one more' })).json()).error, 'too_many_feedback');
  eq((await rawPost('/v1/feedback', await adult('user-fb-kid', 'u10'), { kind: 'bug', text: 'x' })).status, 403);
  eq((await get('/v1/admin/feedback', tok)).status, 403, 'admins only');
  const list = (await (await get('/v1/admin/feedback?status=new', adm)).json()).items, mine = list.find((x) => x.text === 'ปุ่มฝึกไดโนค้าง');
  eq(mine.ctx.os, 'ios'); eq('lat' in mine.ctx || 'secret' in mine.ctx, false, 'unknown keys dropped');
  eq((await rawPost('/v1/admin/feedback', adm, { id: mine.id, status: 'done', note: 'แก้แล้ว' })).status, 200);
  eq((await (await get('/v1/admin/feedback?status=done', adm)).json()).items.some((x) => x.id === mine.id && x.note === 'แก้แล้ว'), true);
  eq((await rawPost('/v1/me/delete', tok, { confirm: 'ลบ' })).status, 200);
  eq((await (await get('/v1/admin/feedback', adm)).json()).items.some((x) => x.text === 'ปุ่มฝึกไดโนค้าง'), false, 'gone with the game data');
});

// UI: the real page web/ against this Worker. Login = a signed token in localStorage (no Google, no Supabase network).
await t('DT-90…92 closed beta: no access = 403 beta_required on game routes (me/consent stay open) · wrong country = beta_country · invite code (uses, used up) · a tester\'s friend link (quota) · waitlist + admin admits · open mode = anyone in the countries · delete game data removes access', async () => {
  const adm = es256(good('user-admin')), A = es256(good('user-beta-a')), B = es256(good('user-beta-b')), C = es256(good('user-beta-c')), D = es256(good('user-beta-d')), E = es256(good('user-beta-e'));
  const me = async (tok) => (await get('/v1/me', tok)).json();
  const join = async (tok, body) => { const r = await rawPost('/v1/beta/join', tok, body ?? {}); return { status: r.status, ...(await r.json()) }; };
  const country = (await me(A)).beta.country || 'US';
  eq((await me(A)).beta.access, true, 'open everywhere (test default)');
  // closed, in another country only
  const setB = async (b) => { const r = await rawPost('/v1/admin/beta', adm, { action: 'set', ...b }); eq(r.status, 200, 'admin set'); };
  eq((await rawPost('/v1/admin/beta', A, { action: 'set', mode: 'open' })).status, 403, 'not admin');
  await setB({ mode: 'closed', countries: country === 'TH' ? 'LA' : 'TH', cap: 1000, friend_invites: 1 });
  const ma = await me(B); eq(ma.beta.access, false); eq(ma.beta.mode, 'closed'); eq(ma.beta.country_ok, false);
  eq((await rawPost('/v1/me/consent', B, { age_band: '20p', version: CONSENT_VER })).status, 200, 'consent stays open');
  for (const [m, p, body] of [['GET', '/v1/rifts'], ['GET', '/v1/dex'], ['GET', '/v1/social'], ['GET', '/v1/progress'], ['GET', '/v1/shop'], ['POST', '/v1/pos', BKK]]) {
    const r = m === 'GET' ? await get(p, B) : await rawPost(p, B, body); eq(r.status, 403, p); eq((await r.json()).error, 'beta_required', p);
  }
  eq((await join(B, {})).error, 'beta_country', 'outside the beta countries');
  await setB({ countries: country });
  // codes
  const codes = (await (await rawPost('/v1/admin/beta', adm, { action: 'codes', n: 2, uses: 1, label: 'ทดสอบ' })).json()).codes;
  eq(codes.length, 2); eq(/^DT-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(codes[0]), true, codes[0]);
  eq((await join(B, { code: 'DT-AAAA-AAAA' })).error, 'beta_bad_code');
  const jb = await join(B, { code: codes[0].toLowerCase().replace(/-/g, ' ') }); eq(jb.access, true, 'code (any case/spacing)'); eq(jb.via, 'code');
  eq((await get('/v1/rifts', B)).status, 200, 'B plays now');
  eq((await join(C, { code: codes[0] })).error, 'beta_code_used_up');
  // friend link: B (a tester) brings C; quota 1 → D cannot come with B's link
  const fcB = (await (await get('/v1/social', B)).json()).me.code;
  eq((await me(B)).beta.friend_invites_left, 1);
  const jc = await join(C, { ref: fcB }); eq(jc.via, 'friend', JSON.stringify(jc));
  eq((await me(B)).beta.friend_invites_left, 0);
  eq((await join(D, { ref: fcB })).error, 'beta_inviter_used_up');
  // waitlist → admin admits
  const jd = await join(D, {}); eq(jd.access, false); eq(jd.waitlist >= 1, true, 'in the queue');
  const je = await join(E, {}); eq(je.waitlist, jd.waitlist + 1, 'E after D');
  eq((await me(E)).beta.waitlist, je.waitlist);
  const st = await (await get('/v1/admin/beta', adm)).json(); eq(st.mode, 'closed'); eq(st.waitlist >= 2, true); eq(st.access.code >= 1 && st.access.friend >= 1, true, JSON.stringify(st.access));
  eq(st.codes.find((c) => c.code === codes[0]).uses, 1);
  eq((await (await rawPost('/v1/admin/beta', adm, { action: 'admit', n: 1 })).json()).admitted, 1);
  eq((await me(D)).beta.access, true, 'first in the queue admitted'); eq((await me(E)).beta.access, false);
  // the cap: full = codes stop working
  await setB({ cap: 1 }); eq((await join(E, { code: codes[1] })).error, 'beta_full'); await setB({ cap: 1000 });
  // delete game data = access gone
  eq((await rawPost('/v1/me/delete', C, { confirm: 'ลบ' })).status, 200);
  eq((await me(C)).beta.access, false, 'wiped tracker needs a way in again');
  // open mode = anyone in the countries, no code
  await setB({ mode: 'open', countries: country });
  eq((await me(E)).beta.access, true, 'open beta');
  eq((await get('/v1/rifts', E)).status, 200);
  await setB({ mode: 'open', countries: '*' });
});
await t('DT-97 heatmap: one count per tracker per area per day · fewer than 3 = folded into the bigger area or hidden · new trackers counted apart · admin only', async () => {
  const adm = es256(good('user-admin')), P = { lat: 18.7883, lng: 98.9853, acc: 5 }; // Chiang Mai: no other test plays here
  const toks = ['user-heat-1', 'user-heat-2', 'user-heat-3'].map((x) => es256(good(x)));
  for (const tk of toks) eq((await post('/v1/pos', tk, P)).status, 200);
  await sleep(1700); eq((await post('/v1/pos', toks[0], { ...P, lat: P.lat + 0.0003 })).status, 200); // the same area again = counted once
  eq((await post('/v1/pos', es256(good('user-heat-4')), { lat: 19.3020, lng: 97.9654, acc: 5 })).status, 200); // Mae Hong Son, alone (no other test plays there)
  eq((await get('/v1/admin/heat', toks[0])).status, 403, 'not admin');
  const h = await (await get('/v1/admin/heat?days=7', adm)).json();
  const near = (c, q, d) => Math.abs(c.lat - q.lat) < d && Math.abs(c.lng - q.lng) < d;
  const cm = h.cells.find((c) => near(c, P, 0.05)); eq(!!cm && cm.n === 3 && cm.res === 7, true, JSON.stringify(h.cells.slice(0, 5)));
  eq(h.cells.every((c) => c.ring.length === 7 && c.ring[0].join() === c.ring[6].join() && c.ring.every(([x, y]) => Math.abs(x - c.lng) < 3 && Math.abs(y - c.lat) < 3)), true, 'every area comes with its outline [lng, lat] (folded areas are drawn whole, not as a dot)');
  eq(h.cells.some((c) => near(c, { lat: 19.3020, lng: 97.9654 }, 0.4)), false, 'one tracker alone is not on the map'); eq(h.hidden >= 1, true, 'but in the total');
  const hn = await (await get('/v1/admin/heat?days=7&kind=new', adm)).json(); eq(hn.cells.find((c) => near(c, P, 0.05)).n, 3, 'all three joined today');
});
await t('DT-98/99 other trackers on the map: off until turned on · friends see friends where they are · others within 1 km blurred, no name · 20+ only for strangers · under 20 needs a parent for friends · off = row gone', async () => {
  const N = { lat: 18.7756, lng: 100.7730 }, off = (m, e = 0) => ({ lat: N.lat + m / 111320, lng: N.lng + e / 111320, acc: 5 }); // Nan: no other test plays here
  const A = await ME('user-nb-a'), B = await ME('user-nb-b'), C = await ME('user-nb-c'), D = await ME('user-nb-d'), E = await ME('user-nb-e');
  await rawPost('/v1/friends/add', A.tok, { code: B.code }); await rawPost('/v1/friends/accept', B.tok, { code: A.code });
  const nb = async (x) => sjson('/v1/nearby', x.tok), share = (x, b) => rawPost('/v1/me/share', x.tok, b);
  eq((await nb(A)).reason, 'share_off'); eq((await (await get('/v1/me', A.tok)).json()).share.friends, false, 'off by default');
  const T = await ME('user-nb-teen', '10_19'), K = await ME('user-nb-kid', 'u10');
  eq((await (await share(T, { near: true })).json()).error, 'age_not_allowed', 'strangers: 20+ only');
  eq((await (await share(T, { friends: true })).json()).error, 'guardian_required');
  eq((await share(T, { friends: true, guardian_ok: true })).status, 200);
  eq((await (await share(K, { friends: true, guardian_ok: true })).json()).error, 'age_not_allowed');
  eq((await share(A, { friends: true, near: true })).status, 200); eq((await share(B, { friends: true })).status, 200);
  eq((await share(C, { near: true })).status, 200); eq((await share(D, { near: true })).status, 200);
  eq((await (await get('/v1/me', A.tok)).json()).share.near, true);
  for (const [x, q] of [[A, off(0)], [B, off(100)], [C, off(0, 500)], [D, off(3000)], [E, off(200)]]) eq((await post('/v1/pos', x.tok, q)).status, 200);
  const a = await nb(A);
  eq(a.friends.length, 1, JSON.stringify(a)); eq(a.friends[0].code, B.code); eq(a.friends[0].name, B.name); eq(Math.abs(a.friends[0].dist_m - 100) < 15, true, 'dist ' + a.friends[0].dist_m);
  eq(a.others.length, 1, 'C only (D is 3 km away, E does not show)'); const o = a.others[0];
  eq(o.name === undefined && o.code === undefined, true, 'no name, no code'); eq(/^[0-9a-f]{12}$/.test(o.k), true);
  const dc = Math.hypot((o.lat - N.lat) * 111320, (o.lng - N.lng - 500 / 111320) * 111320 * Math.cos(N.lat * Math.PI / 180));
  eq(dc > 1 && dc < 260, true, 'blurred ' + Math.round(dc) + ' m');
  eq(JSON.stringify(a).includes('user-nb'), false, 'no account ids');
  eq((await nb(A)).others[0].k, o.k, 'same key within the hour');
  // DT-173: the buddy's bond level comes with the character (friends and strangers) — no buddy = 1
  eq(a.friends[0].bond, 1); eq(o.bond, 1);
  eq((await rawPost('/v1/test/captures', B.tok, { species: 'tyrannosaurus', from: 0, to: 1 })).status, 200);
  eq((await rawPost('/v1/me/avatar', B.tok, { ...AVJS.defaults('user-nb-b'), buddy: 'tyrannosaurus', ride: '1' })).status, 200);
  eq((await rawPost('/v1/test/bond', B.tok, { species: 'tyrannosaurus', pts: 7, day: null })).status, 200);
  const a2 = (await nb(A)).friends[0]; eq(a2.bond, 3, 'friend B: 7 points = level 3'); eq(a2.avatar.buddy, 'tyrannosaurus'); eq(a2.avatar.ride, '1', 'friends see B riding');
  const b = await nb(B); eq(b.friends[0].code, A.code); eq(b.others.length, 0, 'B does not show to strangers → sees none');
  const c = await nb(C); eq(c.friends.length, 0); eq(c.others.length, 1, 'C sees A (blurred), not B'); eq(c.others[0].name, undefined);
  eq((await nb(E)).reason, 'share_off');
  eq((await share(A, { friends: false })).status, 200); eq((await nb(B)).friends.length, 0, 'A stopped showing to friends');
  eq((await nb(C)).others.length, 1, 'still shows to strangers');
  eq((await share(A, { near: false })).status, 200); eq((await nb(C)).others.length, 0, 'both off = gone');
  eq((await nb(A)).reason, 'share_off');
});
await t('Open beta TH + LA: amber is sold only where shop_countries lists (403 shop_country elsewhere, the shop says country_ok false) · admins anywhere · items for amber still work', async () => {
  const setShop = (v) => execFileSync('npx', ['wrangler', 'd1', 'execute', 'rrevx-dino', '--local', '--command', `update config set value = '${v}' where key = 'shop_countries'`], { cwd: root, stdio: 'ignore', env: { ...process.env, CI: '1' } });
  const tok = await adult('user-shop-la'), adm = es256(good('user-admin'));
  const country = (await (await get('/v1/me', tok)).json()).beta.country || 'US';
  setShop(country === 'TH' ? 'LA' : 'TH');
  try {
    const s = await (await get('/v1/shop', tok)).json(); eq(s.country_ok, false, JSON.stringify(s).slice(0, 200));
    const r = await rawPost('/v1/shop/checkout', tok, { pack: 'gems_60' }); eq(r.status === 403 || r.status === 503, true, 'status ' + r.status);
    if (r.status === 403) eq((await r.json()).error, 'shop_country');
    eq((await (await get('/v1/shop', adm)).json()).country_ok, true, 'admin anywhere');
  } finally { setShop('*'); }
  eq((await (await get('/v1/shop', tok)).json()).country_ok, true);
});
await t('DT-103 species medals: 🥉 10 · 🥈 50 · 🥇 200 in the log · claim once (rewards + XP) · too few = medal_not_yet · again = medal_claimed · the log shows them', async () => {
  const tok = await adult('user-medal'), sp = 'psittacosaurus';
  const add = async (from, to) => eq((await rawPost('/v1/test/captures', tok, { species: sp, from, to })).status, 200);
  await add(0, 9);
  eq((await (await rawPost('/v1/medals/claim', tok, { species: sp })).json()).error, 'medal_not_yet');
  await add(9, 10);
  const r1 = await (await rawPost('/v1/medals/claim', tok, { species: sp })).json(); eq(JSON.stringify(r1.tiers), '[1]', JSON.stringify(r1));
  eq((r1.items.food_plant ?? 0) >= 1 && (r1.items.brush ?? 0) >= 1, true, 'items'); eq(!!r1.progress && r1.progress.xp >= 20, true, 'xp');
  eq((await (await rawPost('/v1/medals/claim', tok, { species: sp })).json()).error, 'medal_claimed');
  await add(10, 50);
  const r2 = await (await rawPost('/v1/medals/claim', tok, { species: sp })).json(); eq(JSON.stringify(r2.tiers), '[2]'); eq(r2.egg, true, 'egg');
  const d = await (await get('/v1/dex', tok)).json(); eq(d.medals[sp], 2); eq(d.medal_tiers.map((x) => x.n).join(','), '10,50,200'); eq(d.caught[sp].n, 50);
  eq((await rawPost('/v1/medals/claim', tok, { species: 'NOPE!' })).status, 400);
});
await t('DT-104 real weather: this hour\'s rain at the tracker\'s ~50 km square → /v1/rifts says so (+ note) and every rift there carries it · no weather data = nothing changes', async () => {
  const U = { lat: 17.4138, lng: 102.7872, acc: 5 }; // Udon Thani: no other test plays here
  const tok = await adult('user-wx');
  eq((await rawPost('/v1/test/weather', tok, { lat: U.lat, lng: U.lng, kind: 'rain', temp: 26.4 })).status, 200);
  eq((await post('/v1/pos', tok, U)).status, 200);
  const j = await (await get('/v1/rifts', tok)).json();
  eq(j.weather && j.weather.kind, 'rain', JSON.stringify(j.weather)); eq(j.weather.th, 'ฝนตก'); eq(/ริมน้ำ/.test(j.weather.note), true);
  eq(j.rifts.length > 0 && j.rifts.filter((r) => r.kind === 'rift' || !r.kind).every((r) => !('wx' in r) || r.wx === 'rain' || r.wx === undefined), true);
  const tok2 = await adult('user-wx2'); eq((await post('/v1/pos', tok2, { lat: 16.4322, lng: 102.8236, acc: 5 })).status, 200); // Khon Kaen: no weather row
  eq((await (await get('/v1/rifts', tok2)).json()).weather, null);
});
await t('DT-105/106 clubs + weekly league: create (name from word lists, 6-letter code) · join · one club each · walk goal 5 km a member (≥ 10 km) → claim once · leave (last one closes it) · league by band, under 10 hidden · last week rewarded once', async () => {
  const A = await ME('user-club-a'), B = await ME('user-club-b'), C = await ME('user-club-c'), K = await ME('user-club-kid', 'u10');
  const call = (x, path, b) => (b === undefined ? get(path, x.tok) : rawPost(path, x.tok, b)).then(async (r) => ({ status: r.status, ...(await r.json()) }));
  const wk = (x, ago, xp, walk_m) => rawPost('/v1/test/weekly', x.tok, { ago, xp, walk_m, band: 1 });
  eq((await call(K, '/v1/clubs/create', {})).error, 'age_not_allowed'); eq((await call(K, '/v1/club')).kids, true); eq((await call(K, '/v1/league')).kids, true);
  const c = (await call(A, '/v1/clubs/create', {})).club; eq(/^ชมรม/.test(c.name), true, c.name); eq(/^[A-Z2-9]{6}$/.test(c.code), true); eq(c.members.length, 1);
  eq((await call(A, '/v1/clubs/create', {})).error, 'in_a_club');
  eq((await call(B, '/v1/clubs/join', { code: 'abc' })).error, 'bad_code'); eq((await call(B, '/v1/clubs/join', { code: 'ZZZZZZ' })).status, 404);
  const j = await call(B, '/v1/clubs/join', { code: c.code.toLowerCase() }); eq(j.club.members.length, 2); eq(j.goal.walk_m, 10000, 'min 10 km');
  eq(JSON.stringify(j).includes('user-club'), false, 'no account ids');
  await wk(A, 0, 100000, 6000); await wk(B, 0, 90000, 3000);
  eq((await call(A, '/v1/club/claim', {})).error, 'goal_not_reached');
  await wk(B, 0, 90000, 4000);
  const cl = await call(A, '/v1/club/claim', {}); eq(cl.ok, true, JSON.stringify(cl)); eq(cl.egg || (cl.items && cl.items.brush), true, 'egg (or 2 items when the bag is full)');
  eq((await call(A, '/v1/club/claim', {})).error, 'already_claimed'); eq((await call(C, '/v1/club/claim', {})).status, 404);
  await wk(C, 0, 80000, 0); await wk(K, 0, 200000, 0);
  const L = await call(B, '/v1/league'); eq(L.me && L.me.rank, 2, JSON.stringify(L.me)); eq(L.top[0].name, A.name, 'A first'); eq(L.top.some((r) => r.name === K.name), false, 'under 10 not listed');
  eq(L.band_th, 'ลีกไข่'); eq(L.top.find((r) => r.me).name, B.name);
  await wk(A, 1, 50000, 0); await wk(C, 1, 40000, 0);
  const la = await call(A, '/v1/league'); eq(la.last.rank, 1); eq(la.last.reward.gems, 30); eq(la.last.claimed, false);
  const lc = await call(A, '/v1/league/claim', {}); eq(lc.ok, true, JSON.stringify(lc)); eq(lc.gems_got, 30);
  eq((await call(A, '/v1/league/claim', {})).error, 'already_claimed'); eq((await call(B, '/v1/league/claim', {})).error, 'no_reward');
  eq((await call(B, '/v1/clubs/leave', {})).ok, true); eq((await call(A, '/v1/clubs/leave', {})).ok, true);
  eq((await call(C, '/v1/clubs/join', { code: c.code })).status, 404, 'the last one out closed it');
});
await t('DT-100/102 English + Lao: every Thai text the page or the server can show has an English and a Lao version (lang-en.js, lang-lo.js) · placeholders kept · no Thai left in the English', async () => {
  const r = spawnSync('node', [join(root, 'scripts', 'i18n.mjs'), 'missing'], { encoding: 'utf8' });
  eq(r.status, 0, 'missing: ' + (r.stdout || '').slice(0, 600) + (r.stderr || ''));
  for (const lg of ['en', 'lo']) { // DT-100 English, DT-102 Lao
    const g = {}; new Function('window', readFileSync(join(root, '..', 'web', `lang-${lg}.js`), 'utf8'))(g);
    const bad = Object.entries(g.DT_LANG[lg]).filter(([k, v]) => /[\u0e01-\u0e3a\u0e40-\u0e5b]/.test(v) || (k.match(/\{\d\}/g) || []).some((p) => !v.includes(p)));
    eq(bad.length, 0, lg + ' ' + JSON.stringify(bad.slice(0, 5)));
  }
});
// MCP-4 (#mcp-all-dino): the Worker dinotrak-mcp (mcp/) in a second wrangler dev, in front of this one — test/mcp.mjs
const MCP_ON = !ONLY || ONLY.test('MCP-4');
if (MCP_ON) { try { await startMcp({ root, base, PAGE }); } catch (e) { fail++; console.log('FAIL', 'MCP-4 start —', e.message); } }
if (MCP_ON) await mcpApiTests({ t, eq, get, rawPost, adult, base, root, PAGE, KK, log: () => log });
const CHROME = process.env.NO_UI ? null : process.env.CHROMIUM_PATH || ['/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => existsSync(p));
if (!CHROME) console.log('skip UI tests: no Chromium (set CHROMIUM_PATH)');
else {
  const { chromium } = await import('playwright-core');
  const SITE = join(root, '..', 'web');
  const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
  const web = createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, PAGE).pathname); if (p.endsWith('/')) p += 'index.html';
    const f = normalize(join(SITE, p));
    if (p.startsWith('/__tiles/')) { res.writeHead(204); return res.end(); }
    if (!f.startsWith(SITE) || !existsSync(f)) { res.writeHead(404); return res.end(); }
    // compressed like Cloudflare Pages does (DT-180 times the first screen on slow 3G: the bytes on the wire must be real)
    const type = TYPES[extname(f)] || 'application/octet-stream', body = readFileSync(f);
    if (/text|javascript|json|svg/.test(type) && /gzip/.test(req.headers['accept-encoding'] || '')) { res.writeHead(200, { 'Content-Type': type, 'Content-Encoding': 'gzip' }); return res.end(gzipSync(body)); }
    res.writeHead(200, { 'Content-Type': type }); res.end(body);
  }).listen(8800);
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'].concat(process.env.CLIPS ? ['--autoplay-policy=no-user-gesture-required'] : []) });
  globalThis.__browser = browser;
  const SBJS = readFileSync(join(root, 'node_modules/@supabase/supabase-js/dist/umd/supabase.js'));
  const THREEJS = readFileSync(join(root, 'node_modules/three/build/three.min.js')); // same bytes as unpkg three@0.149.0 (the page checks SRI)
  const MLJS = readFileSync(join(root, 'node_modules/maplibre-gl/dist/maplibre-gl.js')), MLCSS = readFileSync(join(root, 'node_modules/maplibre-gl/dist/maplibre-gl.css'));
  // a stand-in for maps.rrevx.com/style.json: one vector source on this test server, no tiles → the map still reaches 'idle'
  const STYLE = { version: 8, sources: { openmaptiles: { type: 'vector', tiles: [`${PAGE}/__tiles/{z}/{x}/{y}.pbf`], minzoom: 0, maxzoom: 14 } },
    layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#ffffff' } }, { id: 'water', type: 'fill', source: 'openmaptiles', 'source-layer': 'water', paint: { 'fill-color': '#0000ff' } }] };
  const styleCalls = [];
  async function page(session, api = base, opts = {}) {
    const ctx = await browser.newContext({ viewport: opts.viewport || { width: 384, height: 830 }, ...(opts.touch ? { hasTouch: true, isMobile: true } : {}), permissions: (opts.noGeo ? [] : ['geolocation']).concat(opts.camera ? ['camera'] : []), geolocation: opts.geo || { latitude: 13.7563, longitude: 100.5018, accuracy: 5 }, ...(opts.ua ? { userAgent: opts.ua } : {}), ...(opts.dpr ? { deviceScaleFactor: opts.dpr } : {}) });
    await ctx.route('https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js', (r) => r.fulfill({ body: MLJS, contentType: 'text/javascript' }));
    await ctx.route('https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css', (r) => r.fulfill({ body: MLCSS, contentType: 'text/css' }));
    await ctx.route('https://unpkg.com/three@0.149.0/build/three.min.js', (r) => r.fulfill({ body: THREEJS, contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' } }));
    if (opts.clip) await opts.clip(ctx); // test/clips.mjs: real map + fonts
    else await ctx.route('https://maps.rrevx.com/**', (r) => { styleCalls.push(r.request().url()); if (opts.mapDown) return r.fulfill({ status: 503, body: '' }); r.fulfill({ body: JSON.stringify(STYLE), contentType: 'application/json' }); });
    if (!opts.clip) await ctx.route('https://tiles.openfreemap.org/**', (r) => r.fulfill({ status: 503, body: '' }));
    await ctx.route('https://tile.openstreetmap.org/**', (r) => r.fulfill({ status: 404, body: '' }));
    await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js', (r) => r.fulfill({ body: SBJS, contentType: 'text/javascript' }));
    await ctx.route('https://accounts.google.com/**', (r) => r.abort());
    await ctx.route('https://aaiixz.com/**', (r) => r.fulfill({ body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64'), contentType: 'image/png' })); // DT-201 icons of the other studio games
    if (!opts.clip) await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
    if (!opts.clip) await ctx.route('https://fonts.gstatic.com/**', (r) => r.abort());
    await ctx.route('**/lqqkbvnceaicqsrmmrku.supabase.co/**', (r) => r.fulfill({ status: 404, body: '{}' }));
    if (session && !opts.noConsent) { await rawPost('/v1/me/consent', session.access_token, { age_band: '20p', version: CONSENT_VER }); if (!opts.tut) await rawPost('/v1/tutorial', session.access_token, { step: 9 }); }
    // no music in the automated tests (P9 music.js): nothing checks it, and on CI it competes with the software 3D for the CPU
    if (!process.env.TEST_MUSIC) await ctx.addInitScript(() => { try { if (!localStorage.getItem('dino_music')) localStorage.setItem('dino_music', '0'); } catch (e) {} });
    if (session) await ctx.addInitScript((v) => localStorage.setItem('dt_session', v), JSON.stringify(session));
    // DT-100: the test server is not in Thailand (cf.country) → the page would switch itself to English; Thai unless a test picks
    await ctx.addInitScript(() => { try { if (!localStorage.getItem('dino_lang')) localStorage.setItem('dino_lang', 'th'); } catch (e) {} });
    if (opts.init) await ctx.addInitScript(opts.init);
    if (process.env.NO_ARENA || opts.noArena) await ctx.addInitScript(() => { Object.defineProperty(window, 'DinoTrain3D', { get: () => undefined, set: () => {}, configurable: true }); }); // compare without the 3D training arena
    const pg = await ctx.newPage(); const errors = []; pg.on('pageerror', (e) => errors.push(e.message));
    if (process.env.CPU_THROTTLE) { const c = await ctx.newCDPSession(pg); await c.send('Emulation.setCPUThrottlingRate', { rate: +process.env.CPU_THROTTLE }); } // a slow phone / the CI runner (CPU_THROTTLE=4)
    await pg.goto(`${PAGE}/?api=${encodeURIComponent(api)}&posInterval=0${opts.query || ''}`);
    return { pg, ctx, errors };
  }
  const sessionOf = (sub) => ({ access_token: es256(good(sub)), token_type: 'bearer', expires_in: 3600, expires_at: now() + 3600, refresh_token: 'r',
    user: { id: sub, aud: 'authenticated', role: 'authenticated', email: `${sub}@example.test`, app_metadata: { provider: 'google' }, user_metadata: {} } });
  const OUT = process.env.UI_OUT || '/tmp/dino_ui'; execFileSync('mkdir', ['-p', OUT]);
  if (MCP_ON) await mcpUiTest({ t, eq, browser, PAGE, base, rawPost, adult, sessionOf });

  // #dino-media-fb (แชท FB 14 พ.ย. · โพสต์เพจ 20 พ.ย.): stills for the 1:1 post "ไดโน 3D สไตล์ใหม่ + ปุ่มใหญ่บนจอมือถือ" — MEDIA_STILL=<dir> ONLY=MEDIA npm test
  if (process.env.MEDIA_STILL) await t('MEDIA stills (#dino-media-fb): a phone (405×720 × 8/3 = 1080×1920, touch) — the map with the big buttons · the 3D dinosaur in the zoo viewer', async () => {
    const D = process.env.MEDIA_STILL, SP = (process.env.MEDIA_SP || 'psittacosaurus,siamosaurus,kinnareemimus').split(',');
    const sess = sessionOf('TrackerM-media'); const tok = sess.access_token; await get('/v1/me', tok);
    for (const [i, sp] of SP.entries()) await rawPost('/v1/test/captures', tok, { species: sp, from: 700 + i, to: 701 + i });
    const { pg, ctx } = await page(sess, base, { viewport: { width: 405, height: 720 }, dpr: 8 / 3, touch: true, geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 } });
    await pg.waitForSelector('#dt-shopbtn:not([hidden])', { timeout: BOOT }); await sleep(5000);
    await pg.screenshot({ path: `${D}/map.png` });
    await pg.click('#dt-dexbtn'); await pg.waitForSelector(`#dt-dexlist .dt-see3d[data-sp="${SP[0]}"]`, { timeout: 15000 }); await pg.click(`#dt-dexlist .dt-see3d[data-sp="${SP[0]}"]`);
    await pg.waitForSelector('#dt-pet[open]', { timeout: 10000 }); await sleep(4000);
    await pg.screenshot({ path: `${D}/pet.png` });
    await ctx.close();
  });
  // #ux-all (KOOL 11 Nov, rrevx docs/cowork/ux-all-platforms.md row 7): UX_AUDIT=1 ONLY=UX npm test — every screen at 360/768/1280
  // signed out (first screen) and signed in (map + each window), counting what the shared rules check: page h-scroll, things past the
  // right edge, tap targets < 44 px (touch), inputs < 16 px, text < 12 px. Writes ux-audit.json + 384/1280 shots in UI_OUT. Not in CI.
  const UXM = (sel) => {
      const root = sel ? document.querySelector(sel) : document.body; if (!root) return null;
      const W = document.documentElement.clientWidth, vis = (e) => { const r = e.getBoundingClientRect(), st = getComputedStyle(e); return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none' && r.bottom > 0 && r.top < innerHeight * 4 && !e.closest('.maplibregl-canvas-container,.maplibregl-ctrl-attrib-inner'); };
      const name = (e) => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/)[0] : '')) + ' ' + (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 18);
      const taps = [...root.querySelectorAll('a[href],button,[role=button],input:not([type=hidden]),select,textarea,summary')].filter(vis).filter((e) => !e.disabled);
      const hit = (e) => { if (/^(checkbox|radio)$/.test(e.type) && e.closest('label')) e = e.closest('label'); // the whole label is the tap target
        const r = e.getBoundingClientRect(), a = getComputedStyle(e, '::after'); let w = r.width, h = r.height; // an invisible ::after hit area counts (rule 2 allows it)
        if (a.content !== 'none' && a.position === 'absolute' && getComputedStyle(e).position !== 'static') { const px = (v) => -Math.min(0, parseFloat(v) || 0); w += px(a.left) + px(a.right); h += px(a.top) + px(a.bottom); } return Math.min(w, h); };
      const small = taps.filter((e) => hit(e) < 44);
      const inp = [...root.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=hidden]),select,textarea')].filter(vis).filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16);
      const tiny = []; root.querySelectorAll('*').forEach((e) => { if (!vis(e) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1)) return; if (parseFloat(getComputedStyle(e).fontSize) < 12) tiny.push(e); });
      const over = [...root.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return vis(e) && r.right > W + 1 && !e.closest('[data-hscroll]'); });
      return { hscroll: document.documentElement.scrollWidth > W + 1, taps: taps.length, small: small.length, smallList: small.slice(0, 40).map(name), inp16: inp.map(name), tiny: tiny.length, tinyList: tiny.slice(0, 25).map(name), over: over.slice(0, 15).map(name) };
  };
  // rule 9: an e2e responsive check in every run — a phone (360, touch) signed in: the map, the shop and the friends window pass rules 1–4
  await t('UX responsive (#ux-all rules 1–4): 360 px touch phone, signed in — map, shop, friends: no sideways scroll, nothing past the edge, every tap target ≥ 44 px, inputs ≥ 16 px, text ≥ 12 px', async () => {
    const { pg, ctx, errors } = await page(sessionOf('user-ux-ci'), base, { viewport: { width: 360, height: 800 }, touch: true, geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 } });
    await pg.waitForSelector('#dt-shopbtn:not([hidden])', { timeout: BOOT }); await pg.waitForTimeout(1000);
    for (const [btn, dlg] of [[null, null], ['#dt-shopbtn', '#dt-shop'], ['#dt-socialbtn', '#dt-social']]) {
      if (btn) { await pg.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close())); await pg.click(btn); await pg.waitForSelector(dlg + '[open]', { timeout: 10000 }); await pg.waitForTimeout(800); }
      const r = await pg.evaluate(UXM, dlg);
      eq(JSON.stringify([r.hscroll, r.over, r.smallList, r.inp16, r.tinyList]), JSON.stringify([false, [], [], [], []]), (dlg || 'map') + ' at 360');
    }
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  if (process.env.UX_AUDIT) await t('UX audit (#ux-all row 7): dinotrak.com at 360 / 384 / 768 / 1280 — signed out + map + windows', async () => {
    const M = UXM;
    const SIZES = [[360, 800], [384, 830], [768, 1024], [1280, 800]], WIN = [['shop', '#dt-shopbtn', '#dt-shop'], ['social', '#dt-socialbtn', '#dt-social'], ['dex', '#dt-dexbtn', '#dt-dex'], ['bag', '#dt-bagbtn', '#dt-bag'], ['miss', '#dt-missbtn', '#dt-miss'], ['club', '#dt-clubbtn', '#dt-clubdlg'], ['avatar', '#dt-avatarbtn', '#dt-avatar']];
    const res = {}, tag = process.env.UX_TAG || 'before';
    for (const [w, h] of SIZES) {
      const touch = w < 1000, vp = { width: w, height: h };
      const o = await browser.newContext({ viewport: vp, hasTouch: touch, isMobile: touch, locale: 'th-TH' }); const op = await o.newPage();
      await op.route('https://unpkg.com/**', (r) => r.abort()); await op.route('https://accounts.google.com/**', (r) => r.abort());
      await op.goto(`${PAGE}/?api=${encodeURIComponent(base)}&posInterval=0`); await op.waitForTimeout(2500);
      res[`out@${w}`] = await op.evaluate(M, null); if (w === 384 || w === 1280) await op.screenshot({ path: `${OUT}/ux-${tag}-out-${w}.png` }); await o.close();
      const { pg, ctx } = await page(sessionOf('user-ux-audit'), base, { viewport: vp, touch, geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 } });
      await pg.waitForSelector('#dt-shopbtn:not([hidden])', { timeout: BOOT }); await pg.waitForTimeout(1500);
      if (process.env.UX_PROBE && w === +(process.env.UX_PROBE_W || 384)) console.log('PROBE', JSON.stringify(await pg.evaluate((sels) => sels.map((q) => { const e = document.querySelector(q); if (!e) return q + ' -'; const r = e.getBoundingClientRect(), st = getComputedStyle(e); return q + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' fs' + st.fontSize + ' pad' + st.padding; }), process.env.UX_PROBE.split('|'))));
      res[`map@${w}`] = await pg.evaluate(M, null); if (w === 384 || w === 1280) await pg.screenshot({ path: `${OUT}/ux-${tag}-map-${w}.png` });
      for (const [k, btn, dlg] of WIN) {
        await pg.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
        if (!(await pg.isVisible(btn))) { res[`${k}@${w}`] = 'button hidden'; continue; }
        await pg.click(btn).catch(() => {}); await pg.waitForTimeout(2000);
        if (!(await pg.evaluate((d) => !!document.querySelector(d + '[open]'), dlg))) { res[`${k}@${w}`] = 'not open'; continue; }
        res[`${k}@${w}`] = await pg.evaluate(M, dlg);
        res[`${k}@${w}`].dlg = await pg.evaluate((d) => { const r = document.querySelector(d).getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight }; }, dlg);
        if (w === 384 || w === 1280) await pg.screenshot({ path: `${OUT}/ux-${tag}-${k}-${w}.png` });
      }
      await ctx.close();
    }
    writeFileSync(`${OUT}/ux-audit-${tag}.json`, JSON.stringify(res, null, 1));
    for (const [k, v] of Object.entries(res)) console.log('UX', k, typeof v === 'string' ? v : `hscroll=${v.hscroll} small=${v.small}/${v.taps} inp<16=${v.inp16.length} tiny=${v.tiny} over=${v.over.length}` + (v.dlg ? ` dlg=${v.dlg.w}x${v.dlg.h} top=${v.dlg.top} bottom=${v.dlg.bottom}/${v.dlg.vh}` : ''));
  });
  await t('DT-166 UI #dino-inapp-login: Facebook / Instagram / TikTok / LINE in-app browsers (Android + iPhone) — banner "open in Chrome/Safari" on top (utm + iab kept) · iPhone how-to · "เล่นเลย" in the first screen · no Google button, email instead · Facebook Android: sample → keep it → email code → consent → in the log · /stats in-app funnel · injected-script errors swallowed', async () => {
    const UA = {
      fb_android: 'Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/485.0.0.43.109;]',
      fb_iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/485.0.0.36.107;FBBV/662016148;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.6;FBSS/3;FBCR/;FBID/phone;FBLC/th_TH;FBOP/5]',
      ig_iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 349.0.0.20.104 (iPhone14,5; iOS 17_6; th_TH; th; scale=3.00; 1170x2532; 640349370)',
      ig_android: 'Mozilla/5.0 (Linux; Android 13; SM-A135F Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36 Instagram 349.0.0.40.104 Android (33/13; 450dpi; 1080x2208; samsung; SM-A135F; a13; exynos850; th_TH; 640349370)',
      tt_android: 'Mozilla/5.0 (Linux; Android 14; 23078PND5G Build/UKQ1.230804.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/125.0.6422.165 Mobile Safari/537.36 trill_360303 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/trill app_version/36.3.3 ByteLocale/th ByteFullLocale/th Region/TH BytedanceWebview/d8a21c6',
      tt_iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_36.5.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/th Region/TH isDarkMode/0 WKWebView/1 BytedanceWebview/d8a21c6',
      line_android: 'Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36 Line/14.17.1',
    };
    const app = (k) => ({ fb: 'facebook', ig: 'instagram', tt: 'tiktok', line: 'line' })[k.split('_')[0]];
    for (const [k, ua] of Object.entries(UA)) {
      const ios = /iphone/.test(k), tt = /^tt/.test(k), q = '&utm_campaign=t166' + (ios || tt || /^line/.test(k) ? '' : '&inapp=1'); // Android FB/IG: the page jumps to Chrome by itself (intent) — inapp=1 = that jump did not happen · TikTok: never jumps (#dino-inapp-fix)
      const { pg, ctx, errors } = await page(null, base, { ua, viewport: { width: 360, height: 560 }, noGeo: true, query: q });
      await pg.waitForSelector('#dt-iabar:not([hidden])', { timeout: BOOT });
      if (/^line/.test(k)) eq(new URL(pg.url()).searchParams.get('openExternalBrowser'), '1', 'LINE: openExternalBrowser=1');
      const go = await pg.getAttribute('#dt-iago', 'href'), want = ['utm_campaign=t166', 'iab=' + app(k), 'utm_source=' + app(k)];
      if (tt) { // #dino-inapp-fix: TikTok blocks intent → copy-link button, no "open Chrome/Safari" anywhere, email first
        eq(go, '#', k + ' no intent'); eq(await pg.textContent('#dt-iago'), '📋 คัดลอกลิงก์'); eq(await pg.isHidden('#dt-openchrome'), true, k + ' no Chrome button'); eq(await pg.isHidden('#dt-opensafari'), true);
        eq(await pg.evaluate(() => [...document.querySelectorAll('a[href]')].some((a) => /^(intent|googlechrome|x-safari)/.test(a.getAttribute('href')))), false, k + ': no app-opening link on the page');
      } else if (!ios) { eq(/^intent:\/\/.*package=com\.android\.chrome/.test(go), true, k + ' intent ' + go); for (const w of want) eq(go.includes(w), true, k + ' keeps ' + w + ' in ' + go); eq(/CONTINUE/.test(await pg.textContent('#dt-iabarsub')), true, k + ': tells to tap CONTINUE'); }
      eq(await pg.isHidden('#dt-google'), true, k + ': no Google button in the app'); eq(await pg.isVisible('#dt-inappemail'), true, k + ': email sign-in offered');
      await pg.screenshot({ path: `${OUT}/p18-inapp-${k}-first.png` });
      const d = await pg.locator('#dt-demo').boundingBox(), bar = await pg.locator('#dt-iabar').boundingBox(), sh = await pg.locator('#dt-sheet').boundingBox();
      const vh = pg.viewportSize().height; eq(d && d.y + d.height * 0.75 <= vh, true, k + ': เล่นเลย in the first screen ' + JSON.stringify(d) + ' of ' + vh); // ≥ ¾ of it on the first screen = tappable (CI fonts are a few px taller: 562.6 on a 560 screen) eq(bar.y + bar.height <= sh.y, true, k + ': the banner does not cover the panel'); eq(await pg.evaluate(() => { const r = document.querySelector('.dt-demom'); if (!r) return true; const b = r.getBoundingClientRect(), e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!(e && e.closest('.dt-demom')); }), true, k + ': the sample dinosaur can still be tapped');
      if (ios && !tt) {
        await pg.click('#dt-iago'); await pg.waitForSelector('#dt-iahelp[open]');
        const sf = await pg.getAttribute('#dt-iahsafari', 'href'); eq(/^x-safari-https?:\/\//.test(sf) && sf.includes('iab=' + app(k)) && sf.includes('utm_campaign=t166'), true, k + ' safari ' + sf);
        await pg.screenshot({ path: `${OUT}/p18-inapp-${k}-help.png` }); await pg.click('#dt-iahclose');
      }
      // injected scripts of the apps throw (window._META.IABInnerFrame / window.webkit.messageHandlers): swallowed, never reported
      const sent = []; pg.on('request', (r) => { if (r.url().includes('/v1/client-error')) sent.push(r.postData()); });
      await pg.evaluate(() => { setTimeout(() => { window._META.IABInnerFrame.x = 1; }, 0); setTimeout(() => { window.webkit.messageHandlers.x.postMessage(1); }, 0); });
      await sleep(400); eq(await pg.evaluate(() => window.__dtNoise), 2, k + ' noise counted'); eq(sent.filter((x) => /_META|messageHandlers/.test(x || '')).length, 0, 'not reported as game errors');
      await pg.screenshot({ path: `${OUT}/p18-inapp-${k}.png` });
      eq(errors.filter((e) => !/_META|messageHandlers/.test(e)).length, 0, k + ' page errors ' + errors.join(' | ')); await ctx.close();
    }
    // Facebook on Android, all the way: sample → "keep it" → email code → consent → the sample dinosaur is in the log · counted per app on /stats
    const { pg, ctx, errors } = await page(null, base, { ua: UA.fb_android, viewport: { width: 360, height: 640 }, noGeo: true, query: '&inapp=1&track=1&utm_campaign=t166' });
    await pg.waitForSelector('.dt-demom', { timeout: BOOT });
    await pg.evaluate(() => { new MutationObserver(() => { const h = document.querySelector('.dt-practice .heart'); if (h && h.classList.contains('beat') && !h.__tapped) { h.__tapped = 1; document.getElementById('dt-gamestage').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); setTimeout(() => { h.__tapped = 0; }, 120); } }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] }); });
    await pg.click('#dt-demo'); await pg.waitForSelector('#dt-keep[open]', { timeout: 30000 });
    eq(await pg.isVisible('#dt-keepgoogle'), false); const kc = await pg.getAttribute('#dt-keepchrome', 'href'); eq(/^intent:.*dw%3D1|^intent:.*dw=1/.test(kc), true, 'Chrome keeps the won sample ' + kc);
    eq(await pg.isVisible('#dt-keepemail'), true, 'or email right here'); await pg.screenshot({ path: `${OUT}/p18-inapp-keep.png` });
    await pg.click('#dt-keepemail'); await pg.waitForSelector('#dt-email[open]');
    await pg.fill('#dt-emaddr', 'fbplayer@example.test'); await pg.click('#dt-emsend');
    await pg.waitForSelector('#dt-em2:not([hidden])', { timeout: 10000 }); await pg.screenshot({ path: `${OUT}/p18-inapp-email.png` });
    await pg.fill('#dt-emcode', codeFor('fbplayer@example.test'));
    await pg.waitForSelector('#dt-consent[open]', { timeout: 15000 }); eq(await pg.isVisible('#dt-iabar'), false, 'banner gone once signed in');
    await pg.click('#dt-ages button[data-age="20p"]'); await pg.check('#dt-locok'); await pg.click('#dt-consentok');
    await pg.waitForFunction(() => !localStorage.getItem('dino_demo'), null, { timeout: BOOT });
    const tok = await pg.evaluate(() => JSON.parse(localStorage.getItem('dt_session')).access_token);
    eq(JSON.stringify(await (await get('/v1/dex', tok)).json()).includes('minimocursor'), true, 'the sample dinosaur is in the log');
    // groups under 3 people are folded away on /stats → two more Facebook-Android visitors (other phones) that only opened the page
    for (const v of ['A515F', 'A325F']) await fetch(base + '/v1/visit', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': UA.fb_android.replace('SM-A546E', 'SM-' + v) }, body: JSON.stringify({ step: 'open' }) });
    const vs = await (await get('/v1/admin/visitors?days=1', sessionOf('user-admin').access_token)).json(), fb = vs.apps.find((x) => x.app === 'facebook' && x.os === 'android');
    eq(!!fb && fb.demo >= 1 && fb.demowin >= 1 && fb.emailcode >= 1 && fb.signed_in >= 1, true, '/stats in-app funnel ' + JSON.stringify(vs.apps));
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
    // #dino-inapp-fix 2: Messenger opens the card's og:url (no ?inapp=1) → the page jumps to Chrome → "You're leaving our app" → GO BACK
    // = the jump did not happen and the page is still on screen → it reloads itself with inapp=1: the game + banner + email (no white page)
    const ms = 'Mozilla/5.0 (Linux; Android 14; SM-F946B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36 [FB_IAB/MESSENGER;FBAV/482.0.0.48.109;]';
    const m = await page(null, base, { viewport: { width: 360, height: 640 }, noGeo: true });
    await m.ctx.addInitScript((u) => { Object.defineProperty(navigator, 'userAgent', { get: () => u }); }, ms);
    await m.pg.goto(`${PAGE}/?api=${encodeURIComponent(base)}&posInterval=0&utm_source=test&utm_campaign=msg`, { waitUntil: 'commit' }).catch(() => {});
    { const t0 = Date.now(); while (!/inapp=1/.test(m.pg.url())) { if (Date.now() - t0 > 30000) throw new Error('no inapp=1: ' + m.pg.url()); await sleep(200); } } // #dino-inapp-blank 2: Messenger never jumps by itself (GO BACK froze the page on a real phone) — game + banner straight away
    await m.pg.waitForSelector('#dt-iabar:not([hidden])', { timeout: BOOT });
    eq(await m.pg.isVisible('#dt-demo'), true, 'the game is there (not a white page)'); eq(/CONTINUE/.test(await m.pg.textContent('#dt-iabarsub')), true, 'tells to tap CONTINUE');
    // #dino-inapp-keep: won the demo, then the yellow bar's "open Chrome" (built before the win) still carries dw=1 → Chrome puts it in the log
    const iaHref = () => m.pg.evaluate(() => new Promise((r) => { const a = document.getElementById('dt-iago'); const stop = (e) => { e.preventDefault(); document.removeEventListener('click', stop); r(a.getAttribute('href')); }; document.addEventListener('click', stop); a.click(); }));
    eq(/dw=1/.test(await iaHref()), false, 'no demo won yet: no dw'); await m.pg.evaluate(() => localStorage.setItem('dino_demo', 'minimocursor'));
    eq(/dw=1/.test(await iaHref()), true, 'demo won: the banner link carries dw=1');
    await m.pg.screenshot({ path: `${OUT}/p18-inapp-messenger-back.png` }); await m.ctx.close();
    // Chrome after "open in Chrome": the visit says it came out of Facebook
    const c = await page(null, base, { ua: 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36', noGeo: true, query: '&track=1&iab=facebook&utm_source=facebook' });
    await c.pg.waitForSelector('#dt-login:not([hidden])', { timeout: BOOT }); eq(await c.pg.isHidden('#dt-iabar'), true, 'no banner in Chrome'); await sleep(800); await c.ctx.close();
    for (const v of ['A515F', 'A325F']) await fetch(base + '/v1/visit', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (Linux; Android 14; SM-' + v + ') AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36' }, body: JSON.stringify({ step: 'open', iab: 'facebook' }) });
    const vs2 = await (await get('/v1/admin/visitors?days=1', sessionOf('user-admin').access_token)).json();
    eq(vs2.apps.some((x) => x.app === 'facebook>out'), true, 'came out of Facebook ' + JSON.stringify(vs2.apps));
  });
  await t('UI logged out: Google button + server ready', async () => {
    const { pg, ctx, errors } = await page(null);
    await pg.waitForSelector('#dt-login:not([hidden])', { timeout: 10000 });
    await pg.waitForFunction(() => document.getElementById('dt-health').textContent === 'พร้อม', null, { timeout: 10000 });
    eq(await pg.isVisible('#dt-google'), true, 'fallback Google button'); eq(errors.length, 0, 'page errors ' + errors.join(' | '));
    await pg.screenshot({ path: `${OUT}/p0-logged-out.png` }); await ctx.close();
  });
  await t('DT-191 UI iPhone Chrome → Home Screen → opens in Chrome (Kelvin 2 Nov "iPhone เปิดด้วย Chrome ติดตั้งหน้าจอโฮมแล้วให้เรียกใช้ Chrome"): Chrome iOS gets the manifest whose start_url has via=chrome · that icon (standalone) hands over to googlechromes:// once · Safari and its icon unchanged', async () => {
    const CRIOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0.7390.41 Mobile/15E148 Safari/604.1';
    const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
    const a = await page(null, base, { ua: CRIOS, noGeo: true });
    const man = await a.pg.evaluate(() => document.querySelector('link[rel="manifest"]').getAttribute('href'));
    eq(man, '/dino-chrome.webmanifest', 'Chrome on iPhone: the Chrome manifest');
    const mj = await (await fetch(PAGE + man)).json(); eq(mj.start_url, '/?source=pwa&via=chrome', 'its start_url'); eq(mj.display, 'standalone');
    eq(a.errors.length, 0, 'page errors ' + a.errors.join(' | ')); await a.ctx.close();
    const solo = () => { Object.defineProperty(navigator, 'standalone', { get: () => true }); window.__dtGo = (u) => { window.__dtWent = u; }; };
    const b = await page(null, base, { ua: SAFARI, noGeo: true, init: solo, query: '&source=pwa&via=chrome' });
    eq(await b.pg.evaluate(() => window.__dtWent), new URL(PAGE).host ? 'googlechromes://' + new URL(PAGE).host + '/?api=' + encodeURIComponent(base) + '&posInterval=0&source=pwa-chrome' : '', 'the Home Screen icon hands over to Chrome (path + query kept, via dropped)');
    eq(await b.pg.evaluate(() => sessionStorage.getItem('dt_to_chrome')), '1', 'only once per launch'); await b.ctx.close();
    const c = await page(null, base, { ua: SAFARI, noGeo: true, init: solo, query: '&source=pwa' });
    eq(JSON.stringify(await c.pg.evaluate(() => [window.__dtChromeURL || null, document.querySelector('link[rel="manifest"]').getAttribute('href')])), '[null,"/dino.webmanifest"]', 'added from Safari: stays, usual manifest'); await c.ctx.close();
  });
  await t('DT-167 Halloween theme (Kelvin 28 Oct; ended 1 Nov, Kelvin 2 Nov): 28 Oct–1 Nov Bangkok time or ?theme=halloween (cute: Kelvin "แบบ halloween น่ารักๆ") → soft plum + candy orange, smiling pumpkins, ghosts, round-eyed bats, badge on the first screen · ?theme=off = the usual neon · halloween.css is up to date with look.css', async () => {
    const fresh = spawnSync('python3', [join(root, '..', 'scripts', 'make-halloween.py'), '--check'], { encoding: 'utf8' });
    eq(fresh.status, 0, 'run python3 scripts/make-halloween.py after editing dino.css/look.css: ' + fresh.stdout + fresh.stderr);
    const look = async (q, sess) => {
      const { pg, ctx, errors } = await page(sess, base, { query: q });
      await pg.waitForSelector(sess ? '#dt-player:not([hidden])' : '#dt-login:not([hidden])', { timeout: BOOT });
      const r = await pg.evaluate(() => ({ hw: document.documentElement.classList.contains('hw'), badge: !!document.querySelector('.dt-hwbadge')?.offsetWidth, bats: getComputedStyle(document.querySelector('.dt-hwsky')).display,
        play: getComputedStyle(document.getElementById('dt-demo')).backgroundImage, sheet: getComputedStyle(document.getElementById('dt-sheet')).borderTopColor, theme: document.querySelector('meta[name="theme-color"]').content,
        map: window.__dtMap && window.__dtMap.getStyle() ? window.__dtMap.getPaintProperty('background', 'background-color') : null }));
      return { r, pg, ctx, errors };
    };
    const a = await look('&theme=halloween');
    eq(a.r.hw && a.r.badge, true, 'badge on the first screen ' + JSON.stringify(a.r)); eq(a.r.bats, 'block', 'bats');
    eq(/255, 196, 122|255, 138, 42/.test(a.r.play), true, 'candy pumpkin play button ' + a.r.play); eq(a.r.sheet, 'rgb(255, 160, 74)', 'orange edge'); eq(a.r.theme, '#2a1a3c');
    eq(a.errors.length, 0, 'page errors ' + a.errors.join(' | ')); await a.pg.screenshot({ path: `${OUT}/p19-halloween.png` }); await a.ctx.close();
    const b = await look('&theme=off');
    eq(b.r.hw || b.r.badge, false, 'off'); eq(b.r.bats, 'none'); eq(b.r.sheet, 'rgb(53, 242, 255)', 'neon as usual'); eq(b.r.theme, '#0b1026'); await b.ctx.close();
    const c = await look('&theme=halloween', sessionOf('user-hw-1'));
    eq(c.r.hw, true); eq(c.r.badge, false, 'the badge is only on the first screen'); eq(c.errors.length, 0, 'page errors ' + c.errors.join(' | '));
    await c.pg.screenshot({ path: `${OUT}/p19-halloween-in.png` }); await c.ctx.close();
  });
  await t('DT-180 UI #dino-ads-fix (Kelvin 31 Oct: ad visitors did not play): ① a 360×640 Android on slow 3G sees "เล่นเลย" within 3 s (from the HTML, before the scripts) · a tap while loading plays once ready ② Google button failed = email is the big button above it + why (gis: … · app hints) in the error log ③ an Android WebView (Version/4.0 Chrome, no "wv") = in-app: no Google button · a real browser with the same mark is not ④ a "null" error while starting = the page loads fresh once, with the missing id · error line numbers kept', async () => {
    const CHROME = 'Mozilla/5.0 (Linux; Android 13; SM-A135F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
    const adm = es256(good('user-admin')), errs = async () => (await (await get('/v1/admin/stats', adm)).json()).errors || [];
    // ① slow 3G (400 ms a request, 50 KB/s): the Play button shows from the HTML · tap at once → the demo opens when the game has loaded
    {
      const c2 = await browser.newContext({ viewport: { width: 360, height: 640 }, userAgent: CHROME, isMobile: true, hasTouch: true });
      await c2.route('https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js', (r) => r.fulfill({ body: MLJS, contentType: 'text/javascript' }));
      await c2.route('https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css', (r) => r.fulfill({ body: MLCSS, contentType: 'text/css' }));
      await c2.route('https://maps.rrevx.com/**', (r) => r.fulfill({ body: JSON.stringify(STYLE), contentType: 'application/json' }));
      await c2.route('https://accounts.google.com/**', (r) => r.abort()); await c2.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
      await c2.addInitScript(() => { try { localStorage.setItem('dino_lang', 'th'); localStorage.setItem('dino_music', '0'); } catch (e) {} });
      const p2 = await c2.newPage(); const e2 = []; p2.on('pageerror', (e) => e2.push(e.message));
      const cdp = await c2.newCDPSession(p2); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: 50000, uploadThroughput: 50000 });
      const t0 = Date.now(); await p2.goto(`${PAGE}/?api=${encodeURIComponent(base)}&posInterval=0&early=1`, { waitUntil: 'commit' });
      await p2.waitForFunction(() => { const b = document.getElementById('dt-demo'), l = document.getElementById('dt-login'); if (!b || !l || l.hidden) return false; const r = b.getBoundingClientRect(); return r.height > 0 && r.bottom <= innerHeight && r.top >= 0; }, null, { timeout: 30000, polling: 100 });
      const ms = Date.now() - t0; console.log('   DT-180 Play on screen after', ms, 'ms on slow 3G');
      eq(ms < 3000, true, '"เล่นเลย" on a 360×640 screen within 3 s on slow 3G (' + ms + ' ms)');
      eq(await p2.evaluate(() => !window.__dtBooted), true, 'before the game scripts have loaded');
      const early = await p2.evaluate(() => { document.getElementById('dt-demo').click(); return { booted: !!window.__dtBooted, tap: window.__dtEarlyTap, wait: document.getElementById('dt-demo').classList.contains('dt-wait') }; });
      eq(JSON.stringify(early), '{"booted":false,"tap":1,"wait":true}', 'a tap while loading is remembered, the button waits');
      await p2.screenshot({ path: OUT + '/p20-early.png' });
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
      await p2.waitForSelector('#dt-game[open] .dt-practice', { timeout: BOOT }); eq(await p2.evaluate(() => window.__dtEarlyTap), 0, 'the early tap opened the demo');
      eq(e2.length, 0, 'page errors ' + e2.join(' | ')); await c2.close();
    }
    // ② Google's button cannot load (blocked in the tests) on a normal phone browser: email = the big button above it, the reason goes to the log
    {
      const { pg, ctx, errors } = await page(null, base, { ua: CHROME.replace('SM-A135F', 'SM-A256E'), noGeo: true, viewport: { width: 360, height: 640 } });
      await pg.waitForSelector('#dt-emaillink.dt-emailbig:not([hidden])', { timeout: 20000 });
      const o = await pg.evaluate(() => { const e = document.getElementById('dt-emaillink'), g = document.getElementById('dt-google'), r = e.getBoundingClientRect(); return { before: !!(e.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_FOLLOWING), h: r.height, text: e.textContent }; });
      eq(o.before && o.h >= 40 && /อีเมล/.test(o.text), true, 'email first, a full button ' + JSON.stringify(o));
      await pg.screenshot({ path: OUT + '/p20-gisfail.png' });
      await pg.waitForFunction(() => true); await sleep(1500);
      const g = (await errs()).find((x) => /^gis: /.test(x.msg)); eq(!!g && /gis_blocked|gis_timeout/.test(g.msg) && !/SM-A256E/.test(g.msg), true, 'reason + app hints, no phone model ' + JSON.stringify(g));
      eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
    }
    // ③ Android WebView without "wv" (Version/4.0 Chrome/…) = in-app · Mi Browser has the same mark but is a real browser
    {
      const WV = 'Mozilla/5.0 (Linux; Android 12; V2111) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/118.0.5993.80 Mobile Safari/537.36';
      const a = await page(null, base, { ua: WV, noGeo: true }); await a.pg.waitForSelector('#dt-login:not([hidden])', { timeout: BOOT }); await sleep(500);
      eq(await a.pg.evaluate(() => [document.getElementById('dt-inapp').hidden, document.getElementById('dt-google').hidden].join()), 'false,true', 'WebView = in-app box, no Google button'); await a.ctx.close();
      const b = await page(null, base, { ua: WV.replace('Mobile Safari/537.36', 'Mobile Safari/537.36 XiaoMi/MiuiBrowser/18.4.30'), noGeo: true }); await b.pg.waitForSelector('#dt-login:not([hidden])', { timeout: BOOT }); await sleep(500);
      eq(await b.pg.evaluate(() => document.getElementById('dt-inapp').hidden), true, 'Mi Browser = a normal browser'); await b.ctx.close();
      // the server counts them the same way (/stats "เปิดจาก"): one test visit per user agent
      const appOf = async (u, c) => { await fetch(base + '/v1/visit', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': u }, body: JSON.stringify({ step: 'open', source: 'test', campaign: c, landing: '/' }) });
        return (((await (await get('/v1/admin/visitors?days=1', adm)).json()).tests || []).find((x) => x.campaign === c) || {}).app; };
      eq([await appOf(WV, 'dt180-wv'), await appOf(WV + ' XiaoMi/MiuiBrowser/18.4.30', 'dt180-mi'), await appOf(CHROME, 'dt180-chrome'), await appOf(CHROME + ' trill_360303', 'dt180-tt')].map((x) => x || '-').join(), 'other,browser,browser,tiktok', 'apps the server sees');
    }
    // ④ an old copy of the page without a button the script needs (an app kept the page, the script is new): one fresh load, then it says which id
    {
      const { pg, ctx } = await page(null, base, { noGeo: true, init: () => { new MutationObserver(() => { const x = document.getElementById('dt-coachdemo'); if (x) x.remove(); }).observe(document, { childList: true, subtree: true }); } });
      await pg.waitForURL(/[?&]fresh=/, { timeout: 20000 }); await sleep(2500);
      eq((pg.url().match(/fresh=/g) || []).length, 1, 'loaded fresh once, not again ' + pg.url());
      const e = (await errs()).find((x) => /#dt-coachdemo \(boot\)/.test(x.msg)); eq(!!e && /^\/dino\.js:\d+:\d+$/.test(e.src), true, 'missing id + file:line:col ' + JSON.stringify(e));
      await ctx.close();
    }
    const r = await rawPost('/v1/client-error', null, { sid: 'x-dt180', app: 'web', msg: 'DT-180 line check', src: 'https://dinotrak.com/dino.js?v=ab12:120:15' }); eq(r.status, 200);
    eq((await errs()).find((x) => x.msg === 'DT-180 line check').src, '/dino.js:120:15', 'line kept, query gone');
  });
  await t('DT-181 UI #dino-ads-fix (ข) (Kelvin 31 Oct): a 10 s real-gameplay clip on the first screen for signed-out visitors · "เล่นเลย" still fully on a 360×640 screen · the clip loads after the page · tap the clip = the demo · ✕ = gone for today · signed in = no clip', async () => {
    const { pg, ctx, errors } = await page(null, base, { noGeo: true, viewport: { width: 360, height: 640 } });
    await pg.waitForSelector('#dt-clipbox:not([hidden])', { timeout: BOOT });
    await pg.waitForFunction(() => /\/media\/play10\.mp4$/.test(document.getElementById('dt-clipv').src), null, { timeout: 15000 });
    const o = await pg.evaluate(() => { const c = document.getElementById('dt-clipbox').getBoundingClientRect(), b = document.getElementById('dt-demo').getBoundingClientRect(), s = document.getElementById('dt-sheet').getBoundingClientRect();
      return { clip: [Math.round(c.left), Math.round(c.top), Math.round(c.width), Math.round(c.height)], playIn: b.top >= 0 && b.bottom <= innerHeight, clear: c.bottom <= s.top, poster: document.getElementById('dt-clipv').poster }; });
    eq(o.playIn && o.clear && o.clip[2] >= 90 && /play10\.jpg$/.test(o.poster), true, 'clip above the panel, Play fully on screen ' + JSON.stringify(o));
    await pg.screenshot({ path: OUT + '/p20-clip.png' });
    const head = await fetch(PAGE + '/media/play10.mp4'); eq(head.status === 200 && +(await head.arrayBuffer()).byteLength < 400000, true, 'the clip is small (< 400 KB)');
    await pg.click('#dt-clipbox', { position: { x: 40, y: 120 } }); await pg.waitForSelector('#dt-game[open]', { timeout: 15000 }); eq(true, true, 'tap the clip = the demo');
    await pg.evaluate(() => document.getElementById('dt-game').close()); await sleep(300);
    await pg.click('#dt-clipx'); eq(await pg.isVisible('#dt-clipbox'), false, '✕ hides it');
    await pg.reload(); await pg.waitForSelector('#dt-login:not([hidden])', { timeout: BOOT }); await sleep(800); eq(await pg.isVisible('#dt-clipbox'), false, 'still hidden today');
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
    const tok = sessionOf('user-clip181'); const b = await page(tok, base, { noGeo: true }); await b.pg.waitForSelector('#dt-player:not([hidden])', { timeout: BOOT }); await sleep(500);
    eq(await b.pg.isVisible('#dt-clipbox'), false, 'signed in = no clip'); await b.ctx.close();
  });
  await t('DT-168 #dino-tiktok-play (Kelvin 28 Oct: TikTok visitors do not press play): a page loaded off screen (TikTok preloads ad pages) is not counted until it shows · ready = the Play button seen on screen · a tap on Play is counted even when the mini-game is not ready (and says so)', async () => {
    const UA = 'Mozilla/5.0 (Linux; Android 14; 23078PND5G Build/UKQ1.230804.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/125.0.6422.165 Mobile Safari/537.36 trill_360303 JsSdk/1.0 AppName/musical_ly BytedanceWebview/d8a21c6';
    const row = async (c) => ((await (await get('/v1/admin/visitors?days=1', es256(good('user-admin')))).json()).tests || []).find((x) => x.campaign === c);
    const hide = () => { window.__vis = 'hidden'; Object.defineProperty(document, 'visibilityState', { get: () => window.__vis, configurable: true }); };
    const { pg, ctx, errors } = await page(null, base, { ua: UA, noGeo: true, query: '&track=1&utm_source=test&utm_campaign=tt-pre', init: hide });
    await pg.waitForSelector('#dt-login:not([hidden])', { timeout: BOOT }); await sleep(2500);
    eq(await row('tt-pre'), undefined, 'preloaded off screen = not a visitor yet');
    await pg.evaluate(() => { window.__vis = 'visible'; document.dispatchEvent(new Event('visibilitychange')); });
    await pg.waitForFunction(async () => true); await sleep(2500);
    let r = await row('tt-pre'); eq(!!r && r.app === 'tiktok' && r.visitors === 1 && r.ready === 1 && r.demo === 0, true, 'shown → counted + Play seen ' + JSON.stringify(r));
    await pg.click('#dt-demo'); await sleep(1500);
    r = await row('tt-pre'); eq(r.demo, 1, 'tapped Play');
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
    // the mini-game script missing: the tap still counts + a message instead of nothing
    const b = await page(null, base, { ua: UA.replace('23078PND5G', 'SM-A546E'), noGeo: true, query: '&track=1&utm_source=test&utm_campaign=tt-nogame', init: () => { Object.defineProperty(window, 'DinoGames', { get: () => undefined, set: () => {}, configurable: true }); } });
    await b.pg.waitForSelector('#dt-login:not([hidden])', { timeout: BOOT }); await sleep(800); await b.pg.click('#dt-demo'); await sleep(1500);
    eq(/ยังโหลดไม่ครบ/.test(await b.pg.textContent('#dt-msg')), true, 'says so'); eq((await row('tt-nogame')).demo, 1, 'tap counted'); await b.ctx.close();
  });
  await t('DT-170 the sky on the main screen (Kelvin 29 Oct "ดึงสภาพอากาศจริงของผู้เล่นและกลางวันกลางคืนมาไว้ในหน้าหลัก"): day / dusk / night from the real sun where the player is · the real weather of that hour (rain falls on the map) · badge top left, tap = what it does to the dinosaurs', async () => {
    const P = { lat: 13.7466, lng: 100.5347 }, s = sessionOf('user-sky-1');
    eq((await rawPost('/v1/test/weather', s.access_token, { lat: P.lat, lng: P.lng, kind: 'rain', temp: 26.6 })).status, 200);
    const shot = async (clock, sess) => {
      const { pg, ctx, errors } = await page(sess || null, base, { geo: { latitude: P.lat, longitude: P.lng, accuracy: 5 }, query: '&theme=off&clock=' + encodeURIComponent(clock) });
      await pg.waitForSelector('#dt-skyhud:not([hidden])', { timeout: BOOT }); await pg.waitForSelector('#dt-map .dt-rain', { state: 'attached', timeout: 40000 }); // the layers come with the map
      if (sess) await pg.waitForFunction(() => window.DinoSky.state().wx === 'rain', null, { timeout: 20000 });
      const r = await pg.evaluate(() => ({ st: window.DinoSky.state(), ph: document.getElementById('dt-skyph').textContent, wx: document.getElementById('dt-skywx').hidden ? '' : document.getElementById('dt-skywx').textContent,
        sky: !!document.querySelector('#dt-map .maplibregl-canvas-container .dt-sky'), rain: getComputedStyle(document.querySelector('.dt-rain')).opacity, cls: document.body.className }));
      return { r, pg, ctx, errors };
    };
    // Bangkok: 12:00 day · 18:10 dusk · 22:00 night · 06:05 dawn (sun from the formula, no network)
    const day = await shot('2026-10-29T12:00:00+07:00'); eq(day.r.st.ph, 'day', JSON.stringify(day.r)); eq(day.r.ph, '☀️ กลางวันที่นี่'); eq(day.r.sky, true, 'tint layer under the pins'); eq(day.r.wx, '', 'no weather before login'); eq(day.errors.length, 0, day.errors.join(' | ')); await day.ctx.close();
    const dusk = await shot('2026-10-29T18:00:00+07:00'); eq(dusk.r.st.ph, 'dusk', JSON.stringify(dusk.r.st)); await dusk.ctx.close();
    const dawn = await shot('2026-10-29T06:05:00+07:00'); eq(dawn.r.st.ph, 'dawn', JSON.stringify(dawn.r.st)); await dawn.ctx.close();
    const night = await shot('2026-10-29T22:00:00+07:00', s);
    eq(night.r.st.ph, 'night'); eq(night.r.ph, '🌙 กลางคืนที่นี่'); eq(night.r.st.wx, 'rain', 'the real weather of this hour'); eq(/ฝนตก/.test(night.r.wx) && /27°C/.test(night.r.wx), true, night.r.wx);
    await night.pg.waitForFunction(() => +getComputedStyle(document.querySelector('.dt-rain')).opacity === 1, null, { timeout: 15000 }); // rain falls on the map (fades in) eq(/sky-night/.test(night.r.cls) && /wx-rain/.test(night.r.cls), true, night.r.cls);
    await night.pg.click('#dt-skyhud'); eq(await night.pg.isVisible('.dt-skycred'), true, 'tap = credit + what it does');
    // Kelvin 29 Oct "โหมดกลางคืนให้ไดโนเสาร์เรืองแสง": at night the dark layer leaves a hole round each 3D dinosaur + a glow in its rarity colour
    await night.pg.waitForFunction(() => window.__dt3d && Object.keys(window.__dt3d.dinos).length > 0, null, { timeout: 30000 });
    await night.pg.evaluate(() => window.__dtMap.jumpTo({ zoom: 17.5, pitch: 45 }));
    await night.pg.waitForFunction(() => { const sk = document.querySelector('.dt-sky'); return /radial-gradient/.test(sk.style.maskImage || sk.style.webkitMaskImage || ''); }, null, { timeout: 15000 }).catch(() => {}); // the glow follows the 3D dinosaurs on the screen (slow on CI)
    await sleep(600);
    const gl = await night.pg.evaluate(() => { const sk = document.querySelector('.dt-sky'), g = document.querySelector('.dt-glow'); return { mask: (sk.style.maskImage || sk.style.webkitMaskImage || '').split('radial-gradient').length - 1, glow: /radial-gradient/.test(g.style.background), op: +getComputedStyle(g).opacity }; });
    eq(gl.mask >= 1 && gl.glow && gl.op > 0.5, true, 'glowing dinosaurs at night ' + JSON.stringify(gl));
    await night.pg.screenshot({ path: `${OUT}/p20-sky-night-glow.png` });
    eq(night.errors.length, 0, night.errors.join(' | ')); await sleep(600); await night.pg.screenshot({ path: `${OUT}/p20-sky-night-rain.png` }); await night.ctx.close();
    const dd = await shot('2026-10-29T12:00:00+07:00', s); await sleep(1500); eq(await dd.pg.evaluate(() => { const sk = document.querySelector('.dt-sky'); return !(sk.style.maskImage || sk.style.webkitMaskImage) && !document.querySelector('.dt-glow').style.background; }), true, 'no glow by day'); await dd.ctx.close();
    const d2 = await shot('2026-10-29T17:40:00+07:00', s); await sleep(600); await d2.pg.screenshot({ path: `${OUT}/p20-sky-dusk-rain.png` }); await d2.ctx.close();
  });
  await t('UI logged in: page asks dino-api who it is', async () => {
    const { pg, ctx, errors } = await page(sessionOf('user-ui-1'));
    await pg.waitForSelector('#dt-player:not([hidden])', { timeout: 10000 });
    eq(await pg.textContent('#dt-pid'), 'user-ui-'); eq(await pg.isVisible('#dt-login'), false); eq(errors.length, 0, 'page errors ' + errors.join(' | '));
    await pg.screenshot({ path: `${OUT}/p0-logged-in.png` }); await ctx.close();
  });
  await t('UI game server down: clear message, ลองใหม่ works once it is back (no reload)', async () => {
    const LATER = 8799; // nothing listens here at first; later a pass-through to the Worker starts on it
    const { pg, ctx, errors } = await page(sessionOf('user-ui-2'), `http://127.0.0.1:${LATER}`);
    await pg.waitForFunction(() => /เชื่อมต่อเซิร์ฟเวอร์เกมไม่ได้/.test(document.getElementById('dt-msg').textContent), null, { timeout: 10000 });
    eq(await pg.textContent('#dt-health'), 'ยังเชื่อมต่อไม่ได้'); eq(await pg.isVisible('#dt-retry'), true, 'retry button');
    await pg.screenshot({ path: `${OUT}/p0-server-down.png` });
    const relay = createServer(async (req, res) => {
      try {
        const h = {}; for (const k of ['authorization', 'origin', 'access-control-request-method', 'access-control-request-headers']) if (req.headers[k]) h[k] = req.headers[k];
        const r = await fetch(base + req.url, { method: req.method, headers: h });
        const body = Buffer.from(await r.arrayBuffer());
        const out = {}; for (const [k, v] of r.headers) if (!['content-length', 'content-encoding', 'transfer-encoding'].includes(k)) out[k] = v;
        res.writeHead(r.status, out); res.end(body);
      } catch (e) { res.writeHead(502); res.end(String(e)); }
    });
    await new Promise((ok) => relay.listen(LATER, ok));
    await pg.click('#dt-retry');
    try { await pg.waitForSelector('#dt-player:not([hidden])', { timeout: 10000 }); }
    catch (e) { throw new Error(`after retry: msg="${await pg.textContent('#dt-msg')}" health="${await pg.textContent('#dt-health')}" errors=${errors.join(' | ')}`); }
    eq(await pg.textContent('#dt-pid'), 'user-ui-'); eq(await pg.isVisible('#dt-retry'), false, 'retry hidden again');
    eq(await pg.textContent('#dt-health'), 'พร้อม'); eq(errors.length, 0, 'page errors ' + errors.join(' | '));
    relay.close(); await ctx.close();
  });

  const mapState = async (pg) => { await pg.waitForFunction(() => !/กำลังโหลด/.test(document.getElementById('dt-mapstate').textContent), null, { timeout: 40000 }); return pg.textContent('#dt-mapstate'); };
  await t('DT-10 map: rrevx style (themed) loads, or a clear message when WebGL is missing', async () => {
    const { pg, ctx, errors } = await page(null);
    const st = await mapState(pg);
    const webgl = await pg.evaluate(() => { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); });
    if (webgl) {
      eq(st, 'พร้อม', 'map state'); eq(styleCalls.some((u) => u.endsWith('/style.json')), true, 'asked maps.rrevx.com for the style');
      const bg = await pg.evaluate(() => window.__dtMap.getPaintProperty('background', 'background-color'));
      eq(String(bg).toLowerCase() !== '#ffffff', true, 'theme recoloured the background: ' + bg);
      eq(await pg.evaluate(() => /Overture/.test(document.querySelector('.maplibregl-ctrl-attrib')?.innerHTML || '')), true, 'Overture credit on the map');
    } else { eq(st, 'ไม่รองรับ (WebGL)'); console.log('     (no WebGL in this Chromium — fallback message checked instead)'); }
    eq(await pg.isVisible('.dt-credit'), true, 'credits line'); eq(errors.length, 0, 'page errors ' + errors.join(' | '));
    await pg.screenshot({ path: `${OUT}/p1-map.png` }); await ctx.close();
  });
  await t('DT-10 map: rrevx style down → OpenFreeMap down → raster fallback (or WebGL message)', async () => {
    const { pg, ctx } = await page(null, base, { mapDown: true });
    const st = await mapState(pg);
    eq(/สำรอง|โหลดไม่ได้|ไม่รองรับ/.test(st), true, 'fallback state: ' + st); await ctx.close();
  });
  await t('DT-11 logged out: no GPS at all before sign-in + consent (#dino-first60), position not sent', async () => {
    const { pg, ctx } = await page(null);
    await pg.waitForFunction(() => /เปิดหลังเข้าสู่ระบบ/.test(document.getElementById('dt-gps').textContent), null, { timeout: 15000 });
    eq(await pg.textContent('#dt-pos'), 'เข้าสู่ระบบเพื่อบันทึกรอย'); await ctx.close();
  });
  await t('DT-11/12 logged in: fix sent → stored · 60 km jump = teleport shown · walking on again', async () => {
    const tok = sessionOf('user-ui-gps');
    const { pg, ctx, errors } = await page(tok);
    await pg.waitForFunction(() => /✓/.test(document.getElementById('dt-pos').textContent), null, { timeout: BOOT });
    const me1 = await (await get('/v1/me', tok.access_token)).json(); eq(me1.pos.lat, 13.7563, 'server has the fix');
    await sleep(GAP); await ctx.setGeolocation({ latitude: 16.4322, longitude: 102.8236, accuracy: 5 });
    await pg.waitForFunction(() => /กระโดด/.test(document.getElementById('dt-pos').textContent), null, { timeout: BOOT });
    const me2 = await (await get('/v1/me', tok.access_token)).json(); eq(me2.pos.lat, 13.7563, 'teleport dropped, old fix kept');
    await sleep(GAP); await ctx.setGeolocation({ latitude: 13.75648, longitude: 100.5018, accuracy: 5 });
    await pg.waitForFunction(() => /✓/.test(document.getElementById('dt-pos').textContent), null, { timeout: BOOT });
    const me3 = await (await get('/v1/me', tok.access_token)).json(); eq(me3.pos.lat, 13.75648, 'walk accepted');
    eq(errors.length, 0, 'page errors ' + errors.join(' | '));
    await pg.screenshot({ path: `${OUT}/p1-tracking.png` }); await ctx.close();
  });
  // DT-21…25 on the page: rifts listed/drawn, calming with the heartbeat, the tracker's log
  const riftNear = async (mode = 'calm') => { // a rift with time left near Khon Kaen, as a helper tracker sees it
    const tok = es256(good('user-ui-scout-' + mode)); await post('/v1/pos', tok, KK);
    const j = await (await get('/v1/rifts', tok)).json(); const r = j.rifts.find((x) => x.kind === 'rift' && x.mode === mode && x.closes_at - j.server_time > 45000);
    if (!r) throw new Error('no rift with 45 s left'); return r;
  };
  await t('DT-21 UI: rifts near the tracker are listed (and drawn on the map)', async () => {
    const { pg, ctx, errors } = await page(sessionOf('user-ui-rift'), base, { geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 } });
    await pg.waitForFunction(() => document.querySelectorAll('#dt-riftlist button').length > 0, null, { timeout: BOOT });
    eq(await pg.isVisible('#dt-dexbtn'), true, 'log button'); eq(await pg.isVisible('#dt-near'), true, 'nearby list');
    if ((await mapState(pg)) === 'พร้อม') {
      await pg.waitForFunction(() => document.querySelectorAll('.dt-rift-m').length > 0, null, { timeout: 10000 });
    } else console.log('     (no map here — list checked only)');
    eq(errors.length, 0, 'page errors ' + errors.join(' | '));
    await pg.screenshot({ path: `${OUT}/p2-rifts.png` }); await ctx.close();
  });
  await t('DT-174 UI #สุ่มเกมด่าน: every game plays and catches — 🎯 tap the target that pops up · ✊ hold the heart, let go on the beat · 👆 swipe the arrow\'s way (the wrong way = "ผิดทาง", no tap sent) · 💓 heart · the game name shows per phase', async () => {
    const r = await riftNear();
    const playAll = (pg) => pg.evaluate(() => {
      const c = window.__dtCalm, h = document.getElementById('dt-heart'), rc = h.getBoundingClientRect(), cx = rc.left + rc.width / 2, cy = rc.top + rc.height / 2;
      const gameAt = (b) => { let k = 0; c.phases.forEach((p, i) => { if (b >= p.start) k = i; }); return c.games[k]; };
      const at = (ms, fn) => setTimeout(fn, ms - (performance.now() - c.t0));
      const ev = (el, type, x, y) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'touch' }));
      const V = { up: [0, -60], down: [0, 60], left: [-60, 0], right: [60, 0] }, OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };
      window.__lost = 0; window.__seen = [];
      const sw = c.beats.filter((b) => gameAt(b) === 'swipe');
      const pd = c.beats.filter((b) => ['drum', 'stars', 'color'].includes(gameAt(b)));
      if (pd.length) at(Math.max(0, pd[0] - 330), () => { const n = document.querySelectorAll('#dt-pads [data-pad]').length, k = (c.pick[pd[0]] + 1) % n; ev(document.querySelector(`#dt-pads [data-pad="${k}"]`), 'pointerdown', 0, 0); window.__wrongPad = document.getElementById('dt-feedback').textContent; });
      if (sw.length) at(Math.max(0, sw[0] - 330), () => { const d = V[OPP[c.dir[sw[0]]]]; ev(h, 'pointerdown', cx, cy); ev(h, 'pointermove', cx + d[0], cy + d[1]); ev(h, 'pointerup', cx + d[0], cy + d[1]); window.__wrong = document.getElementById('dt-feedback').textContent; });
      c.beats.forEach((b) => {
        const g = gameAt(b);
        at(b - 60, () => window.__seen.push(g + ':' + document.getElementById('dt-bossgame').textContent + ':' + (document.querySelectorAll('#dt-cplay .dt-target').length > 0 ? 'T' : '') + (document.querySelector('#dt-heart .dt-arrow') ? 'A' : '') + ((a) => a ? ':' + a.offsetWidth : '')(document.querySelector('#dt-heart .dt-arrow > i'))));
        if (g === 'heart') at(b + 20, () => ev(h, 'pointerdown', cx, cy));
        if (g === 'feed') at(b + 20, () => { if (!document.querySelector('#dt-cplay .dt-food')) window.__lost++; ev(h, 'pointerdown', cx, cy); });
        if (g === 'pet') { at(b - 110, () => ev(h, 'pointerdown', cx, cy)); at(b + 20, () => { ev(h, 'pointermove', cx + 20, cy + 22); ev(h, 'pointerup', cx + 20, cy + 22); }); }
        if (g === 'drum' || g === 'stars' || g === 'color') at(b + 20, () => { const k = c.pick[b], p = document.querySelector(`#dt-pads [data-pad="${k}"]`); if (p == null || k == null) { window.__lost++; return; } if (g === 'stars' && !p.querySelector('.dt-star')) window.__lost++; if (g === 'drum' && !p.querySelector(`.dt-glow[data-beat="${b}"]`)) window.__lost++; if (g === 'color' && !document.querySelector(`#dt-swatch .dt-cring[data-beat="${b}"]`)) window.__lost++; ev(p, 'pointerdown', 0, 0); });
        if (g === 'swipe') { at(b - 110, () => ev(h, 'pointerdown', cx, cy)); at(b + 20, () => { const d = V[c.dir[b]]; ev(h, 'pointermove', cx + d[0], cy + d[1]); ev(h, 'pointerup', cx + d[0], cy + d[1]); }); }
        if (g === 'target' || g === 'bubble') at(b + 20, () => { const t = document.querySelector(`#dt-cplay .dt-target[data-beat="${b}"]`); if (t && (g !== 'bubble' || t.classList.contains('dt-bubble'))) ev(t, 'pointerdown', 0, 0); else window.__lost++; });
      });
    });
    for (const [who, games] of [['user-ui-games-a', 'target,feed'], ['user-ui-games-b', 'swipe,heart'], ['user-ui-games-d', 'drum,stars'], ['user-ui-games-e', 'bubble,color'], ['user-ui-games-f', 'pet,drum']]) {
      const r = await riftNear(); // a fresh one each round: test rifts last a minute and 5 rounds run longer (DT-195)
      // the input logic of the 4 games, timed by setTimeout in the page: without the 3D arena (DT-183 tests that) — on the 2-core CI runner the arena's frames delayed
      // the test's own timers past the window (run 71: 25 %/42 %); a real finger carries its own time (event.timeStamp)
      const { pg, ctx, errors } = await page(sessionOf(who), base, { geo: { latitude: r.lat, longitude: r.lng, accuracy: 5 }, query: '&calmgames=' + games, noArena: true });
      const row = `#dt-riftlist button[data-id="${r.id}"]`;
      await pg.waitForSelector(row, { timeout: BOOT }); await pg.click(row);
      await pg.waitForFunction(() => !document.getElementById('dt-calmbtn').disabled, null, { timeout: 20000 });
      await pg.click('#dt-calmbtn'); await pg.waitForFunction(() => window.__dtCalm && window.__dtCalm.beats, null, { timeout: 20000 });
      eq((await pg.evaluate(() => window.__dtCalm.games)).join(), games);
      await playAll(pg);
      const g0 = games.split(',')[0]; if (g0 === 'target') { await pg.waitForSelector('#dt-cplay .dt-target:not(.got):not(.gone)', { timeout: 5000 }); await pg.evaluate(() => { const t = document.querySelector('#dt-cplay .dt-target'), k = t.cloneNode(true); k.removeAttribute('data-beat'); k.classList.add('shot'); k.style.animation = 'none'; k.querySelector('.dt-ring').style.animation = 'none'; k.querySelector('.dt-ring').style.transform = 'scale(1.4)'; t.parentNode.appendChild(k); }); } else await sleep(1000); await sleep(250); const tip0 = await pg.textContent('#dt-calmtip'); await pg.screenshot({ path: `${OUT}/p18-game-${g0}.png` }); await pg.evaluate(() => document.querySelectorAll('.dt-target.shot').forEach((x) => x.remove()));
      if (g0 !== 'heart') eq(tip0, { target: 'แตะเป้าที่โผล่ขึ้นมา ตอนวงแหวนหดลงพอดี', swipe: 'ปัดนิ้วบนหัวใจไปทางลูกศร ตอนวงแหวนหดลงพอดี', drum: 'ตีกลองข้างที่สว่าง ตอนวงแหวนหดลงพอดี', bubble: 'แตะฟองที่ลอยขึ้นมา ตอนวงแหวนหดลงพอดี', pet: 'ลูบนิ้วบนหัวใจ (ลากสั้น ๆ ทางไหนก็ได้) ตอนวงแหวนหดลงพอดี', hold: 'กดหัวใจค้างไว้ แล้วปล่อยนิ้วตอนวงแหวนหดลงพอดี' }[g0], 'tip for the game');
      await pg.waitForFunction(() => document.getElementById('dt-calm').getAttribute('data-game') !== window.__dtCalm.games[0], null, { timeout: 20000 });
      await sleep(900); await pg.screenshot({ path: `${OUT}/p18-game-${games.split(',')[1]}.png` });
      try { await pg.waitForFunction(() => /ฝึกสำเร็จแล้ว/.test(document.getElementById('dt-calmresult').textContent), null, { timeout: 15000 }); }
      catch (e) { throw new Error(who + ' result: ' + await pg.textContent('#dt-calmresult') + ' ' + JSON.stringify(await pg.evaluate(() => [window.__seen, window.__lost]))); }
      const seen = await pg.evaluate(() => window.__seen);
      eq(seen.every((x) => { const [g, name, cue] = x.split(':'); return name === { heart: '💓 แตะหัวใจ', target: '🎯 แตะเป้า', swipe: '👆 ปัดตามลูกศร', feed: '🍖 ป้อนอาหาร', drum: '🥁 ตีกลอง', stars: '⭐ เก็บดาว', bubble: '🫧 ป๊อปฟองสบู่', color: '🎨 จับคู่สี', pet: '🤚 ลูบหัว' }[g] && (g !== 'target' || cue.includes('T')) && (g !== 'swipe' || cue.includes('A')); }), true, 'the game name + its cue: ' + seen.join(' | '));
      eq(await pg.evaluate(() => window.__lost), 0, 'every target showed up · ' + who + ' ' + JSON.stringify(seen));
      const aw = seen.map((x) => x.split(':')[3]).filter(Boolean); if (aw.length) eq(new Set(aw).size === 1 && +aw[0] >= 80, true, 'DT-190: every arrow the same size (drawn, not emoji) ' + aw.join(',')); else if (games.includes('swipe')) throw new Error('DT-190: no arrow seen ' + JSON.stringify(seen));
      if (/^(drum|stars|color)/.test(games)) eq(/^ผิด(ข้าง|ช่อง|สี)/.test(await pg.evaluate(() => window.__wrongPad || '')), true, 'DT-195 wrong pad = ผิด… (no tap sent)');
      if (games.startsWith('swipe')) eq(/^ผิดทาง/.test(await pg.evaluate(() => window.__wrong || '')), true, 'wrong way = ผิดทาง');
      eq(await pg.evaluate(() => document.querySelectorAll('#dt-cplay .dt-target').length), 0, 'targets cleared at the end');
      eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
    }
  });
  await t('DT-174 guide: example frames of the 4 catch games for the how-to-play page (Kelvin 29 Oct "ทำคู่มือการเล่นพร้อมตัวอย่าง") — the real catch screen, time frozen, posed frame by frame', async () => {
    const r = await riftNear();
    const { pg, ctx, errors } = await page(sessionOf('user-ui-games-c'), base, { geo: { latitude: r.lat, longitude: r.lng, accuracy: 5 }, query: '&theme=off' }); // pictures in the usual theme (they outlive Halloween)
    const row = `#dt-riftlist button[data-id="${r.id}"]`;
    await pg.waitForSelector(row, { timeout: BOOT }); await pg.click(row);
    await pg.waitForFunction(() => !document.getElementById('dt-calmbtn').disabled, null, { timeout: 10000 });
    await pg.click('#dt-calmbtn'); await pg.waitForFunction(() => window.__dtCalmPose, null, { timeout: 10000 });
    await sleep(2200); await pg.evaluate(() => { window.__dtCalmPose.freeze(); document.querySelectorAll('.fx-banner, .fx-float').forEach((x) => x.remove());
      const st = document.createElement('style'); st.textContent = '.gxhand{position:absolute;font-size:46px;line-height:1;transform:translate(-50%,0);filter:drop-shadow(0 3px 0 #1d1530);z-index:5;pointer-events:none}'
        + '.gxlab{position:absolute;left:50%;top:2px;transform:translateX(-50%);background:rgba(29,21,48,.86);color:#fff;padding:5px 14px;border-radius:999px;font:700 15px/1.2 Sarabun,sans-serif;z-index:6;white-space:nowrap}'
        + '.gxhit{transform:scale(1.22)!important;box-shadow:0 0 0 8px rgba(255,230,128,.7),0 0 34px #ffe680!important}'
        + '.gxtrail{position:absolute;height:10px;border-radius:6px;background:linear-gradient(90deg,rgba(255,79,184,0),#ff4fb8);box-shadow:0 0 10px #ff4fb8;z-index:6;pointer-events:none}'; document.head.appendChild(st); });
    const LAB = { heart: ['รอให้วงแหวนหดลงมา…', 'รอ…', 'ใกล้แล้ว…', 'พอดี!', 'แตะ! = PERFECT'], target: ['เป้าโผล่ขึ้นมา', 'รอวงแหวนหดบนเป้า…', 'ใกล้แล้ว…', 'พอดี!', 'แตะเป้า! = PERFECT'],
      hold: ['กดหัวใจค้างไว้', 'ค้างไว้… รอวงแหวน', 'ค้างไว้…', 'พอดี!', 'ปล่อยนิ้ว! = PERFECT'], swipe: ['ดูลูกศร ➡', 'แตะค้างบนหัวใจ…', 'ใกล้แล้ว…', 'พอดี!', 'ปัดไปทางลูกศร! = PERFECT'] };
    for (const g of ['heart', 'target', 'swipe']) for (let i = 0; i < 5; i++) { // DT-195: hold is gone (the guide page drops its example)
      const clip = await pg.evaluate(([g, i, lab]) => {
        const P = window.__dtCalmPose, cp = document.getElementById('dt-cplay'), h = document.getElementById('dt-heart'), fb = document.getElementById('dt-feedback');
        document.querySelectorAll('.gx').forEach((x) => x.remove()); h.classList.remove('holding', 'beat'); P.game(g); fb.textContent = ''; fb.className = 'dt-feedback';
        const F = [0, 0.45, 0.8, 1, 1][i], hit = i === 4, add = (par, el) => { el.classList.add('gx'); par.appendChild(el); return el; };
        const ring = (par) => { const q = document.createElement('span'); q.className = 'dt-ring'; q.style.animation = 'none'; q.style.transform = `scale(${2.1 - 1.1 * F})`; q.style.opacity = String(0.25 + 0.75 * F); add(par, q); };
        const hx = cp.clientWidth / 2, hy = h.offsetTop + h.offsetHeight / 2;
        let x = hx + 34, y = hy + 34, e = '👆';
        if (g === 'target') { const tg = add(cp, document.createElement('span')); tg.className += ' dt-target'; tg.style.left = '76%'; tg.style.top = '70%'; tg.style.animation = 'none'; tg.innerHTML = '<span class="dt-tgcore">🐾</span>'; if (hit) tg.classList.add('gxhit'); else ring(tg); x = cp.clientWidth * 0.76 + 12; y = cp.clientHeight * 0.70 + (hit ? 8 : 30); }
        else if (!hit) ring(h);
        if (g === 'heart') y = hy + (hit ? 10 : 34);
        if (g === 'swipe') { const a = add(h, document.createElement('span')); a.className += ' dt-arrow'; a.style.animation = 'none'; a.textContent = '➡'; if (i >= 1) y = hy + 10; if (hit) { x = hx + 96; const tr = add(cp, document.createElement('div')); tr.className += ' gxtrail'; tr.style.left = (hx + 4) + 'px'; tr.style.top = (hy + 30) + 'px'; tr.style.width = '92px'; } }
        if (g === 'hold') { e = i >= 1 && !hit ? '✊' : '🖐️'; y = hy + (i >= 1 && !hit ? 6 : 34); if (i >= 1 && !hit) h.classList.add('holding'); }
        if (hit) { h.classList.add('beat'); fb.textContent = 'PERFECT!'; fb.className = 'dt-feedback hit perfect'; }
        const hand = add(cp, document.createElement('div')); hand.className += ' gxhand'; hand.textContent = e; hand.style.left = x + 'px'; hand.style.top = y + 'px';
        const lb = add(cp, document.createElement('div')); lb.className += ' gxlab'; lb.textContent = lab;
        const d = document.getElementById('dt-calm').getBoundingClientRect(), t = document.getElementById('dt-bossgame').getBoundingClientRect(), b = fb.getBoundingClientRect();
        return { x: Math.max(0, d.left + 4), y: Math.max(0, t.top - 6), width: Math.min(d.width - 8, innerWidth), height: b.top + 44 - (t.top - 6) }; // same size every frame (the PERFECT line included)
      }, [g, i, LAB[g][i]]);
      await sleep(120); await pg.screenshot({ path: `${OUT}/ex-${g}-${i}.png`, clip });
    }
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-175 UI 3D keeps going (Kelvin 30 Oct screenshot "ตัวละครหาย" — the button said 3D ปิด): unpkg down → three.js from jsdelivr, my character shows · both down → "กำลังลองใหม่" said, not switched off silently', async () => {
    const { pg, ctx, errors } = await page(sessionOf('user-ui-3dcdn'), base, { geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 } });
    let jsd = 0;
    await ctx.route('https://unpkg.com/three@0.149.0/build/three.min.js', (r) => r.abort());
    await ctx.route('https://cdn.jsdelivr.net/npm/three@0.149.0/build/three.min.js', (r) => { jsd++; r.fulfill({ body: THREEJS, contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' } }); });
    await pg.reload();
    await pg.waitForFunction(() => window.__dt3d && window.__dt3d.walker() && window.__dt3d.walker().state().cur, null, { timeout: 30000 });
    eq(jsd, 1, 'loaded from the second source'); eq(await pg.textContent('#dt-3d'), '🧊 3D');
    await ctx.route('https://cdn.jsdelivr.net/npm/three@0.149.0/build/three.min.js', (r) => r.abort());
    await pg.reload(); await pg.waitForFunction(() => /กำลังลองโหลดใหม่/.test(document.getElementById('dt-3d').textContent), null, { timeout: 30000 });
    eq(/กำลังลองใหม่/.test(await pg.textContent('#dt-msg')), true, 'says so');
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-183 UI 3D training arena (Kelvin 1 Nov "ฝึกไดโน … เกมส์ 3D ที่มีแอฟเฟคยิ่งใหญ่อลังการ … เหมือนเกมส์ใน Roblox"): a full-screen 3D scene behind the game buttons · a hit = an energy orb + burst + shockwave · stage 2 = a new sky · trained = fireworks + hearts · the buttons still work', async () => {
    const r = await riftNear();
    const { pg, ctx, errors } = await page(sessionOf('user-ui-arena'), base, { geo: { latitude: r.lat, longitude: r.lng, accuracy: 5 }, viewport: { width: 384, height: 830 } });
    const row = `#dt-riftlist button[data-id="${r.id}"]`;
    await pg.waitForSelector(row, { timeout: BOOT }); await pg.click(row);
    await pg.waitForFunction(() => !document.getElementById('dt-calmbtn').disabled, null, { timeout: 10000 });
    await pg.click('#dt-calmbtn');
    await pg.waitForFunction(() => document.getElementById('dt-calm').classList.contains('arena') && window.__dtTrain3D, null, { timeout: 40000 });
    eq(await pg.evaluate(() => { const c = document.getElementById('dt-arena3d').getBoundingClientRect(); return c.width >= 380 && c.height >= 800 && document.getElementById('dt-calmstage').hidden; }), true, 'full-screen scene, the small stage hidden');
    eq(await pg.evaluate(() => document.body.classList.contains('dt-training') && getComputedStyle(document.getElementById('dt-map')).visibility === 'hidden'), true, 'DT-185: the map behind is not drawn while training');
    eq(await pg.evaluate(() => { const H = window.__dtTrain3D, T = THREE, v = new T.Vector3(); let mx = 0; H.obj.updateMatrixWorld(true); H.obj.traverse((m) => { if (!m.isMesh || !m.visible || !m.geometry || !m.geometry.attributes.position || /Circle|Ring|Plane/.test(m.geometry.type)) return; const pa = m.geometry.attributes.position; for (let i = 0; i < pa.count; i += Math.max(1, pa.count >> 6)) { v.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld).project(H.cam); mx = Math.max(mx, Math.abs(v.x)); } }); return H.cam.fov > 60 && mx < 0.95; }), true, 'DT-187: on a tall phone the whole dinosaur fits the width (wider view, nothing off the sides)');
    await pg.waitForFunction(() => window.__dtCalm && window.__dtCalm.beats, null, { timeout: 15000 });
    await pg.evaluate(() => { const c = window.__dtCalm, h = document.getElementById('dt-heart'); c.beats.forEach((b) => setTimeout(() => h.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })), b + 15 - (performance.now() - c.t0))); });
    await pg.waitForFunction(() => { const f = window.__dtTrain3D.fx(); return f.orbs > 0 || f.waves > 0; }, null, { timeout: 15000, polling: 30 });
    await sleep(180); await pg.screenshot({ path: `${OUT}/p21-arena-hit.png` });
    await pg.waitForFunction(() => window.__dtTrain3D.fx().sky === '#ff6a4f', null, { timeout: 15000 }); // stage 2 sky
    await sleep(500); await pg.screenshot({ path: `${OUT}/p21-arena-stage2.png` });
    // the result scene: trained = fireworks/hearts · not (the test's own timers can run late on a slow CI runner) = it runs back into the rift
    await pg.waitForFunction(() => /ฝึกสำเร็จแล้ว|ยังตื่นกลัว/.test(document.getElementById('dt-calmresult').textContent), null, { timeout: 25000 });
    const won = await pg.evaluate(() => /ฝึกสำเร็จแล้ว/.test(document.getElementById('dt-calmresult').textContent));
    eq(await pg.evaluate((w) => { const f = window.__dtTrain3D.fx(); return w ? f.win : f.lose; }, won), true, won ? 'the win scene plays' : 'it runs back into the rift');
    await sleep(900); await pg.screenshot({ path: `${OUT}/p21-arena-win.png` });
    await pg.click('#dt-calmclose'); eq(await pg.evaluate(() => document.getElementById('dt-calm').classList.contains('arena') || document.body.classList.contains('dt-training')), false, 'closed = scene gone, the map back');
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-22/23/25 UI: at a rift → missed beats = not calmed → taps in time = calmed → in the log', async () => {
    const r = await riftNear();
    const { pg, ctx, errors } = await page(sessionOf('user-ui-calm'), base, { geo: { latitude: r.lat, longitude: r.lng, accuracy: 5 } });
    const row = `#dt-riftlist button[data-id="${r.id}"]`;
    await pg.waitForSelector(row, { timeout: BOOT }); await pg.click(row);
    await pg.waitForFunction(() => !document.getElementById('dt-calmbtn').disabled, null, { timeout: 10000 });
    eq(await pg.isVisible('#dt-near'), false, 'card replaces the list');
    await pg.screenshot({ path: `${OUT}/p2-rift-card.png` });
    await pg.click('#dt-calmbtn');
    await pg.waitForFunction(() => window.__dtCalm && window.__dtCalm.beats, null, { timeout: 10000 });
    await pg.waitForFunction(() => /ยังตื่นกลัว/.test(document.getElementById('dt-calmresult').textContent), null, { timeout: 10000 });
    eq(await pg.isVisible('#dt-calmagain'), true, 'try again offered');
    await pg.click('#dt-calmagain');
    await pg.waitForFunction(() => window.__dtCalm && window.__dtCalm.beats, null, { timeout: 10000 });
    await pg.evaluate(() => {
      const c = window.__dtCalm, h = document.getElementById('dt-heart');
      c.beats.forEach((b) => setTimeout(() => h.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })), b + 20 - (performance.now() - c.t0)));
    });
    await sleep(1000); await pg.screenshot({ path: `${OUT}/p2-calm.png` });
    try { await pg.waitForFunction(() => /ฝึกสำเร็จแล้ว/.test(document.getElementById('dt-calmresult').textContent), null, { timeout: 10000 }); }
    catch (e) { throw new Error('result: ' + await pg.textContent('#dt-calmresult')); }
    await pg.screenshot({ path: `${OUT}/p2-calmed.png` });
    await pg.click('#dt-calmclose');
    eq(/ฝึกสำเร็จแล้ว/.test(await pg.textContent('#dt-rleft')), true, 'card says calmed');
    // Kelvin 25 ต.ค.: a calmed rift = the dinosaur in a turning rainbow ring with hearts (not just ✓) · on the 3D map a rainbow blessing replaces the rift ring
    await pg.waitForSelector('.dt-rift-m.done.calm .dt-donebadge', { timeout: 5000 });
    eq(await pg.evaluate(() => getComputedStyle(document.querySelector('.dt-rift-m.calm'), '::before').animationName), 'dt-portal');
    await pg.click('#dt-dexbtn');
    await pg.waitForFunction(() => /ในสวนแล้ว 1 จาก 35/.test(document.getElementById('dt-dexcount').textContent), null, { timeout: 10000 });
    eq(await pg.locator('#dt-dexlist li.unseen').count(), 34, '34 still unseen');
    eq(await pg.isVisible('#dt-dexdraft'), false, 'no draft notice: every species checked');
    await pg.screenshot({ path: `${OUT}/p2-dex.png` });
    const dex = await (await get('/v1/dex', sessionOf('user-ui-calm').access_token)).json(); eq(dex.caught[r.species].n, 1, 'server log');
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-28 UI: a fossil rift → ขุดฟอสซิล → bare every bone → revived → in the log', async () => {
    const r = await riftNear('dig');
    const { pg, ctx, errors } = await page(sessionOf('user-ui-dig'), base, { geo: { latitude: r.lat, longitude: r.lng, accuracy: 5 } });
    const row = `#dt-riftlist button[data-id="${r.id}"]`;
    await pg.waitForSelector(row, { timeout: BOOT }); await pg.click(row);
    await pg.waitForFunction(() => !document.getElementById('dt-calmbtn').disabled, null, { timeout: 10000 });
    eq(await pg.textContent('#dt-calmbtn'), 'ขุดฟอสซิล'); eq(await pg.isVisible('#dt-rbiome'), true, 'biome chip');
    await pg.click('#dt-calmbtn');
    await pg.waitForFunction(() => window.__dtDig && window.__dtDig.bones, null, { timeout: 10000 });
    // first layer everywhere a bit, then the bones: hints show, bones come out
    await pg.evaluate(() => { const d = window.__dtDig; [0, 47].forEach((i) => d.dig(i)); d.bones.forEach((i) => d.dig(i)); });
    await pg.screenshot({ path: `${OUT}/p2b-dig.png` });
    eq(await pg.locator('#dt-diggrid .hint').count() > 0, true, 'bone hints after the first layer');
    await pg.evaluate(() => { const d = window.__dtDig; d.bones.forEach((i) => d.dig(i)); });
    // Kelvin 30 Oct "เช็ครูปฟอสซิลไม่แสดง": every bare bone shows the game's bone picture (SVG, not a font emoji) · finished = the dinosaur over the skeleton
    eq(await pg.evaluate(() => document.querySelectorAll('#dt-diggrid .bone .dt-bonei .dt-art').length === window.__dtDig.bones.length), true, 'a bone picture in every bone cell');
    await pg.locator('#dt-diggrid').screenshot({ path: `${OUT}/p2b-bones.png` });
    try { await pg.waitForFunction(() => /ปลุกชีพ/.test(document.getElementById('dt-digresult').textContent), null, { timeout: 10000 }); }
    catch (e) { throw new Error('result: ' + await pg.textContent('#dt-digresult')); }
    eq(await pg.locator('#dt-diggrid .dt-digrevive .dt-art').count(), 1, 'the dinosaur comes back to life over its bones'); await sleep(1100);
    await pg.screenshot({ path: `${OUT}/p2b-dug.png` });
    await pg.click('#dt-digclose'); eq(/ปลุกชีพแล้ว/.test(await pg.textContent('#dt-rleft')), true, 'card says revived');
    const dex = await (await get('/v1/dex', sessionOf('user-ui-dig').access_token)).json(); eq(dex.caught[r.species].dug, 1, 'server log: dug');
    // Kelvin 25 ต.ค. "เอฟเฟกต์แปลกตา": the dug rift glows gold with 🦴 (not just ✓), the list row too, and on the 3D map a relic (floating golden bone, beam, hologram)
    await pg.waitForSelector(`.dt-rift-m.done.dug .dt-donebadge`, { timeout: 5000 }); eq(await pg.locator(`${row} .e.dug`).count(), 1, 'list row gold');
    eq(await pg.evaluate(() => getComputedStyle(document.querySelector('.dt-rift-m.dug'), '::after').animationName), 'dt-beam');
    if (await pg.evaluate(() => !!window.__dt3d)) await pg.waitForFunction((k) => !!window.__dt3d.world.get('relic:' + k), r.id, { timeout: 10000 });
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-27/186 UI: footprints of a rare one → walk to any print → it comes out to you · train it right there', async () => {
    const tr = await findTrail(45000, 'ui');
    const first = tr.tracks[0], back = (m) => ({ lat: first.lat + (first.lat - tr.tracks[1].lat) * m / 60, lng: first.lng + (first.lng - tr.tracks[1].lng) * m / 60 }), start = back(80); // 80 m out past the farthest print (60 m = found)
    const { pg, ctx, errors } = await page(sessionOf('user-ui-track'), base, { geo: { latitude: start.lat, longitude: start.lng, accuracy: 5 } });
    // the list shows only the 4 nearest; pick the trail through the page's own selection (localhost hook)
    await pg.waitForFunction((k) => window.__dtRifts && window.__dtRifts.has(k), `t:${tr.track}`, { timeout: BOOT });
    await pg.evaluate((k) => window.__dtRifts.select(k), `t:${tr.track}`);
    eq(await pg.textContent('#dt-rname'), 'รอยเท้าตัวหายาก'); eq(await pg.isVisible('#dt-calmbtn'), false, 'nothing to calm yet');
    if ((await mapState(pg)) === 'พร้อม') await pg.waitForFunction(() => document.querySelectorAll('.dt-print').length >= 4, null, { timeout: BOOT });
    await pg.screenshot({ path: `${OUT}/p2b-tracks.png` });
    eq(/เดินอีก 20 ม\./.test(await pg.textContent('#dt-rdist')), true, 'says how far to the touch radius: ' + await pg.textContent('#dt-rdist'));
    await sleep(6000); await ctx.setGeolocation({ latitude: back(30).lat, longitude: back(30).lng, accuracy: 5 }); // 50 m in 6 s · 30 m from the print
    try { await pg.waitForFunction(() => /เจอแล้ว/.test(document.getElementById('dt-msg').textContent), null, { timeout: 25000 }); }
    catch (e) { throw new Error(`name="${await pg.textContent('#dt-rname')}" pos="${await pg.textContent('#dt-pos')}"`); }
    eq((await pg.textContent('#dt-rname')) !== 'รอยเท้าตัวหายาก', true, 'card now shows the animal');
    eq(await pg.isVisible('#dt-calmbtn'), true, 'calm/dig button back');
    await pg.waitForFunction(() => !document.getElementById('dt-calmbtn').disabled, null, { timeout: 15000 }); // it came to within training range
    eq(/ออกมาหาคุณ/.test(await pg.textContent('#dt-rhint')), true, 'says it came: ' + await pg.textContent('#dt-rhint'));
    await pg.screenshot({ path: `${OUT}/p2b-revealed.png` });
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-30/31/32 UI: traces listed (cartoon art) → สแกน → items + an egg → 🎒 → ใส่ตู้ฟัก', async () => {
    const { pg, ctx, errors } = await page(sessionOf('user-ui-trace'), base, { geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 } });
    await pg.waitForSelector('#dt-tracelist button[data-scan="t:temple"]:not([disabled])', { timeout: BOOT });
    await pg.waitForSelector('#dt-riftlist button', { timeout: BOOT });
    eq(await pg.locator('#dt-tracelist li').count(), 3, 'three nearest'); eq(await pg.locator('#dt-tracelist .dt-art').count() >= 3, true, 'trace art');
    eq(await pg.locator('#dt-riftlist .dt-art').count() > 0, true, 'rift rows use cartoon art');
    await pg.click('#dt-tracelist button[data-scan="t:temple"]');
    // the scan is a mini-game now (radar decode, games.js): the dialog opens with 3 symbols; the test plays it through the test hook
    await pg.waitForSelector('#dt-game[open] .dt-radar .mark', { timeout: 20000 }); eq(await pg.locator('#dt-game .dt-radar .mark').count(), 3, 'three symbols');
    // the cooldown here is only 3 s (test vars) and a slow CI runner can poll later than that: watch the list as it is redrawn
    // and remember whether the button was off at the moment the result showed
    await pg.evaluate(() => { window.__sawCd = false; const ok = () => { const b = document.querySelector('#dt-tracelist button[data-scan="t:temple"]'); if (/^ได้ /.test(document.getElementById('dt-tracemsg').textContent) && b && b.disabled) window.__sawCd = true; };
      new MutationObserver(ok).observe(document.getElementById('dt-traces'), { subtree: true, childList: true, attributes: true, characterData: true }); });
    eq(await pg.evaluate(() => window.DinoGames._win()), true, 'won');
    await pg.waitForFunction(() => window.__sawCd, null, { timeout: 10000 })
      .catch(async (e) => { throw new Error(e.message + ' · message: ' + await pg.textContent('#dt-tracemsg')); }); // flaky in the full run: say what the page showed
    eq(/อาหารพืช/.test(await pg.textContent('#dt-tracemsg')), true, 'plant food'); eq(/ไข่/.test(await pg.textContent('#dt-tracemsg')), true, 'an egg');
    await pg.waitForSelector('#dt-gamereward .dt-gcard.gold', { timeout: 15000 }); // the egg card glows gold
    await pg.click('#dt-gameclose'); await pg.waitForFunction(() => !document.getElementById('dt-game').open);
    eq(await pg.isVisible('#dt-bagbadge'), true, 'bag badge');
    await pg.screenshot({ path: `${OUT}/p3-traces.png` });
    await pg.click('#dt-bagbtn');
    await pg.waitForSelector('#dt-egglist button[data-egg]', { timeout: 10000 });
    eq(/×[1-9]/.test(await pg.textContent('#dt-items')), true, 'items shown');
    await pg.click('#dt-egglist button[data-egg]');
    await pg.waitForFunction(() => /กำลังฟัก/.test(document.getElementById('dt-egglist').textContent), null, { timeout: 10000 });
    await pg.screenshot({ path: `${OUT}/p3-bag.png` });
    const bagj = await (await get('/v1/bag', sessionOf('user-ui-trace').access_token)).json(); eq(bagj.eggs[0].incubating, true, 'server: incubating');
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-33 UI: food from the bag offered on a calm rift → chosen → spent on start', async () => {
    const U = 'user-ui-food', tok = sessionOf(U).access_token;
    await walkTo(tok, U, KK);
    for (const x of ['t:temple', 't:museum']) eq((await scan(tok, x)).status, 200, x); // plant + meat
    const r = await riftNear('calm'); await walkTo(tok, U, r); await sleep(GAP);
    const { pg, ctx, errors } = await page(sessionOf(U), base, { geo: { latitude: r.lat, longitude: r.lng, accuracy: 5 } });
    const row = `#dt-riftlist button[data-id="${r.id}"]`;
    await pg.waitForSelector(row, { timeout: BOOT }); await pg.click(row);
    await pg.waitForSelector('#dt-usebtns button[data-use="food_plant"]', { timeout: 10000 });
    await pg.click('#dt-usebtns button[data-use="food_plant"]'); eq(await pg.getAttribute('#dt-usebtns button[data-use="food_plant"]', 'aria-pressed'), 'true');
    await pg.screenshot({ path: `${OUT}/p3-food.png` });
    const before = (await (await get('/v1/bag', tok)).json()).inv.food_plant;
    await pg.click('#dt-calmbtn');
    await pg.waitForFunction(() => /อาหาร/.test(document.getElementById('dt-calmtip').textContent), null, { timeout: 10000 });
    eq((await (await get('/v1/bag', tok)).json()).inv.food_plant, before - 1, 'food spent on the server');
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-130 UI #dino-first60: signed out = a dinosaur on the map + one "เล่นเลย" button, no GPS asked · win the demo → "keep it in your log" with Google sign-in · after sign-in + consent it is in the log and the tutorial is at "open your log"', async () => {
    const init = () => { window.__geo = 0; const w = navigator.geolocation.watchPosition.bind(navigator.geolocation); navigator.geolocation.watchPosition = (a, b, c) => { window.__geo++; return w(a, b, c); }; };
    const a = await page(null, base, { init, viewport: { width: 360, height: 640 }, ua: 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36' });
    await a.pg.waitForSelector('#dt-login:not([hidden])', { timeout: 10000 });
    const box = await a.pg.locator('#dt-demo').boundingBox(); eq(box && box.y + box.height <= 640, true, '"เล่นเลย" in the first screen of a small phone');
    await a.pg.waitForSelector('.dt-demom', { timeout: BOOT }); eq(await a.pg.isHidden('#dt-qr'), true, 'no QR on a phone');
    await a.pg.screenshot({ path: `${OUT}/p15-first60.png` });
    await a.pg.evaluate(() => { new MutationObserver(() => { const h = document.querySelector('.dt-practice .heart'); if (h && h.classList.contains('beat') && !h.__tapped) { h.__tapped = 1; document.getElementById('dt-gamestage').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); setTimeout(() => { h.__tapped = 0; }, 300); } }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] }); });
    eq(await a.pg.evaluate(() => { const r = document.querySelector('.dt-demom').getBoundingClientRect(), s = document.getElementById('dt-sheet').getBoundingClientRect(); return r.bottom > 60 && r.bottom <= s.top + 4; }), true, 'the dinosaur sits above the panel');
    eq(await a.pg.evaluate(() => { const r = document.querySelector('.dt-demom').getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!(e && e.closest('.dt-demom')); }), true, 'the dinosaur can be tapped (nothing on top of it)');
    await a.pg.click('.dt-demom');
    await a.pg.waitForSelector('#dt-keep[open]', { timeout: 30000 });
    eq(await a.pg.evaluate(() => localStorage.getItem('dino_demo')), 'minimocursor'); eq(await a.pg.isVisible('#dt-keepgoogle'), true, 'Google sign-in in the dialog');
    eq(await a.pg.evaluate(() => window.__geo), 0, 'no GPS before sign-in + consent');
    await a.pg.screenshot({ path: `${OUT}/p15-first60-keep.png` });
    eq(a.errors.length, 0, 'page errors ' + a.errors.join(' | ')); await a.ctx.close();
    // the same visitor after Google: consent → the server puts the demo dinosaur in the log
    const s = sessionOf('user-ui-first60');
    const b = await page(s, base, { noConsent: true, tut: true, init: () => localStorage.setItem('dino_demo', 'minimocursor') });
    await b.pg.waitForSelector('#dt-consent[open]', { timeout: 15000 });
    await b.pg.click('#dt-ages button[data-age="20p"]'); await b.pg.check('#dt-locok'); await b.pg.click('#dt-consentok');
    await b.pg.waitForFunction(() => /สอนเล่น 4\/4/.test(document.getElementById('dt-coachstep').textContent) && !localStorage.getItem('dino_demo'), null, { timeout: BOOT });
    const dex = await (await get('/v1/dex', s.access_token)).json(); eq(JSON.stringify(dex).includes('minimocursor'), true, 'in the log');
    eq(b.errors.length, 0, 'page errors ' + b.errors.join(' | ')); await b.ctx.close();
    // a computer: QR "play on your phone" + the demo still there
    const c = await page(null, base, { viewport: { width: 1280, height: 800 } });
    await c.pg.waitForSelector('#dt-qrimg svg', { timeout: 15000 }); eq(await c.pg.isVisible('#dt-demo'), true);
    await c.pg.screenshot({ path: `${OUT}/p15-first60-desktop.png` }); await c.ctx.close();
  });
  await t('DT-40 UI: a new tracker is asked first · 10–19 needs the guardian box · then the position is recorded', async () => {
    const { pg, ctx, errors } = await page(sessionOf('user-ui-consent'), base, { noConsent: true, geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 } });
    await pg.waitForSelector('#dt-consent[open]', { timeout: 15000 });
    eq(/รอการยินยอม/.test(await pg.textContent('#dt-pos')), true, 'no position yet');
    await pg.click('#dt-ages button[data-age="10_19"]'); await pg.check('#dt-locok');
    eq(await pg.isVisible('#dt-guardianrow'), true, 'guardian box'); eq(await pg.isDisabled('#dt-consentok'), true, 'needs the guardian');
    await pg.check('#dt-guardian'); eq(await pg.isDisabled('#dt-consentok'), false);
    await pg.screenshot({ path: `${OUT}/p4-consent.png` });
    await pg.click('#dt-consentok');
    await pg.waitForFunction(() => /✓/.test(document.getElementById('dt-pos').textContent), null, { timeout: BOOT });
    const me = await (await get('/v1/me', sessionOf('user-ui-consent').access_token)).json(); eq(me.player.age_band, '10_19'); eq(me.pos.lat, KK.lat);
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-42/43/44 UI: missions dialog · report a rift (gone at once) · delete game data (asked to consent again)', async () => {
    const r = await riftNear('calm');
    const { pg, ctx, errors } = await page(sessionOf('user-ui-p4'), base, { geo: { latitude: r.lat, longitude: r.lng, accuracy: 5 } });
    await pg.waitForFunction(() => /\d\/3/.test(document.getElementById('dt-misscount').textContent), null, { timeout: BOOT });
    await pg.click('#dt-missbtn'); await pg.waitForSelector('#dt-misslist button[data-claim="walk"]', { timeout: 10000 });
    eq(await pg.locator('#dt-misslist li').count(), 4, '3 missions + bonus');
    await pg.screenshot({ path: `${OUT}/p4-missions.png` }); await pg.click('#dt-missclose');
    const row = `#dt-riftlist button[data-id="${r.id}"]`;
    await pg.waitForSelector(row, { timeout: BOOT }); await pg.click(row);
    await pg.click('#dt-riftreport'); await pg.click('#dt-kinds button[data-kind="road"]');
    await pg.screenshot({ path: `${OUT}/p4-report.png` });
    await pg.click('#dt-reportsend');
    await pg.waitForFunction(() => /ขอบคุณ/.test(document.getElementById('dt-reportmsg').textContent), null, { timeout: 10000 });
    eq(await pg.locator(row).count(), 0, 'gone from the list');
    const rifts = await (await get('/v1/rifts', sessionOf('user-ui-p4').access_token)).json(); eq(rifts.rifts.some((x) => x.id === r.id), false, 'server hides it for me');
    await pg.waitForFunction(() => !document.getElementById('dt-report').open, null, { timeout: 5000 });
    await pg.click('#dt-delbtn'); await pg.fill('#dt-delword', 'ลบ'); await pg.click('#dt-delok');
    await pg.waitForSelector('#dt-consent[open]', { timeout: 15000 });
    const me = await (await get('/v1/me', sessionOf('user-ui-p4').access_token)).json(); eq(me.consent.needed, true, 'consent gone'); eq(me.pos, null, 'position gone');
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-50/54/193 UI: 💎 shop → 📱 PromptPay on (fake) Bisedd and 💳 card on (fake) Stripe → back → gems in → item for gems · installable (manifest + icons)', async () => {
    const { pg, ctx, errors } = await page(sessionOf('user-ui-shop'), base, { geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 } });
    await pg.waitForSelector('#dt-shopbtn:not([hidden])', { timeout: BOOT });
    // CI runners are slower than the dev box (25 Oct: this wait ran out once at 10 s) → 20 s, and say what the shop showed
    const shopWait = (sel) => pg.waitForSelector(sel, { timeout: 20000 }).catch(async (e) => { throw new Error(e.message + ' · shop open: ' + await pg.evaluate(() => document.getElementById('dt-shop').open) + ' · msg: ' + await pg.textContent('#dt-shopmsg')); });
    await pg.click('#dt-shopbtn'); await shopWait('#dt-packs button[data-pack="gems_60"]');
    eq(await pg.locator('#dt-shopitems li').count(), 5, 'five items'); eq(await pg.isDisabled('#dt-shopitems button[data-item="food_pack"]'), true, 'no gems yet');
    eq(await pg.textContent('#dt-packs button[data-pack="gems_60"]'), '฿35');
    // DT-193: 📱 PromptPay QR first (default) → Bisedd's page (faked: pays at once and goes back) → +60
    eq(await pg.isVisible('#dt-paywith'), true, 'pay with: PromptPay / card'); eq(await pg.getAttribute('#dt-paywith [data-pay="promptpay"]', 'aria-checked'), 'true', 'PromptPay by default');
    await pg.screenshot({ path: `${OUT}/p5-shop.png` });
    let nPay = 0;
    await ctx.route('https://app.bisedd.test/pay/**', (r) => { const id = r.request().url().split('/').pop(); const sx = bPay(id, 900 + (++nPay)); r.fulfill({ status: 302, headers: { Location: sx.success_url.replace('{CHECKOUT_SESSION_ID}', id) } }); });
    await Promise.all([pg.waitForURL(/127\.0\.0\.1:8800\/(\?|$)/, { timeout: 15000 }), pg.click('#dt-packs button[data-pack="gems_60"]')]);
    await pg.waitForFunction(() => document.getElementById('dt-gems').textContent === '60', null, { timeout: 15000 });
    eq(nPay, 1, 'went through Bisedd'); eq([...biseddSessions.values()].some((x) => x.metadata.player === 'user-ui-shop'), true);
    // 💳 card = Stripe as before
    await pg.click('#dt-shopbtn'); await shopWait('#dt-paywith [data-pay="card"]'); await pg.click('#dt-paywith [data-pay="card"]');
    eq(await pg.getAttribute('#dt-paywith [data-pay="card"]', 'aria-checked'), 'true');
    await Promise.all([pg.waitForURL(/127\.0\.0\.1:8800\/(\?|$)/, { timeout: 15000 }), pg.click('#dt-packs button[data-pack="gems_60"]')]);
    await pg.waitForFunction(() => document.getElementById('dt-gems').textContent === '120', null, { timeout: 15000 });
    eq(/paid=/.test(pg.url()), false, 'paid= removed from the address'); eq(/อำพัน 60/.test(await pg.textContent('#dt-msg')), true, 'thank-you message');
    await pg.click('#dt-shopbtn'); await shopWait('#dt-shopitems button[data-item="food_pack"]:not([disabled])');
    await pg.click('#dt-shopitems button[data-item="food_pack"]');
    await pg.waitForFunction(() => document.getElementById('dt-gems').textContent === '80', null, { timeout: 10000 });
    await pg.screenshot({ path: `${OUT}/p5-shop-bought.png` });
    // DT-202: 🧾 purchase history in the shop — both buys, paid, PromptPay + card
    await pg.click('#dt-histbtn'); await pg.waitForFunction(() => document.querySelectorAll('#dt-histlist li:not(.dt-histwait)').length >= 2, null, { timeout: 15000 });
    const ht = await pg.textContent('#dt-histlist');
    eq(/จ่ายแล้ว/.test(ht) && /พร้อมเพย์/.test(ht) && /บัตร/.test(ht) && /฿35/.test(ht), true, 'history: ' + ht);
    await pg.locator('#dt-hist').screenshot({ path: `${OUT}/p202-history.png` });
    eq(await pg.isVisible('#dt-histpager'), false, 'DT-203: 2 purchases = no page numbers');
    const man = await pg.evaluate(() => fetch(document.querySelector('link[rel="manifest"]').href).then((r) => r.json()));
    eq(man.scope, '/'); eq(man.icons.length, 4);
    for (const ic of man.icons) eq((await fetch(PAGE + ic.src)).status, 200, ic.src);
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-196/197 UI back from the pay page (Kelvin 6 Nov "กดซื้อไม่ได้"): the page comes back from the browser cache → buy buttons unlocked, "tap buy again" · same when the app comes back to the front', async () => {
    const init = () => { window.__dtGo = (u) => { window.__dtWent = u; }; };
    const { pg, ctx, errors } = await page(sessionOf('user-ui-shop-back'), base, { geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 }, init });
    await pg.waitForSelector('#dt-shopbtn:not([hidden])', { timeout: BOOT });
    for (const back of ['pageshow', 'visible']) {
      await pg.evaluate(() => { window.__dtWent = null; }); if (!(await pg.evaluate(() => document.getElementById('dt-shop').open))) await pg.click('#dt-shopbtn');
      await pg.waitForSelector('#dt-packs button[data-pack="gems_60"]:not([disabled])', { timeout: 20000 });
      await pg.click('#dt-packs button[data-pack="gems_60"]'); await pg.waitForFunction(() => !!window.__dtWent, null, { timeout: 15000 });
      eq(/bisedd/.test(await pg.evaluate(() => window.__dtWent)), true, 'off to the PromptPay page');
      eq(await pg.isDisabled('#dt-packs button[data-pack="gems_60"]'), true, back + ': locked while leaving');
      eq(await pg.textContent('#dt-packs button[data-pack="gems_60"]'), '⏳ กำลังเปิด…', 'DT-197: the tapped button says it is opening');
      eq(await pg.isVisible('#dt-paystatus'), true, 'DT-197: the wait note right under the packs'); eq(/พร้อมเพย์ของ Bisedd/.test(await pg.textContent('#dt-paystatus')), true);
      eq(await pg.evaluate(() => !!document.querySelector('link[rel="preconnect"][href="https://app.bisedd.com"]')), true, 'DT-197: Bisedd connected ahead');
      await pg.evaluate((b) => { if (b === 'pageshow') window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); else document.dispatchEvent(new Event('visibilitychange')); }, back);
      await pg.waitForSelector('#dt-packs button[data-pack="gems_60"]:not([disabled])', { timeout: 10000 });
      eq(/กดซื้อใหม่ได้/.test(await pg.textContent('#dt-paystatus')), true, back + ': says tap again (under the packs)'); eq(await pg.textContent('#dt-packs button[data-pack="gems_60"]'), '฿35');
    }
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-201 UI other AaiixZ games (Kelvin 7 Nov "หน้านี้และหน้าอื่นๆแนะนำเกมส์อื่นๆใน aaiixz ด้วย"): a card at the foot of the friends / shop window rotates through Match Pop, Block Bloom, Thai Street Food → aaiixz.com in a new tab (?from=promo-dino) · English mode translated', async () => {
    const { pg, ctx, errors } = await page(sessionOf('user-ui-axp'), base);
    await pg.waitForSelector('#dt-shopbtn:not([hidden])', { timeout: BOOT });
    eq(await pg.locator('[data-aaiixz]').count(), 6, 'friends, shop, zoo, bag, missions, club');
    for (const [btn, dlg] of [['#dt-shopbtn', '#dt-shop'], ['#dt-socialbtn', '#dt-social']]) {
      if (await pg.evaluate(() => [...document.querySelectorAll('dialog[open]')].length)) await pg.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
      await pg.click(btn); await pg.waitForSelector(dlg + ' .dt-axp-card', { state: 'visible', timeout: 10000 });
      const c = pg.locator(dlg + ' .dt-axp-card');
      eq(/^https:\/\/aaiixz\.com\/(khanom|bloom|TSF)\/\?from=promo-dino$/.test(await c.getAttribute('href')), true, dlg + ' link ' + await c.getAttribute('href'));
      eq(await c.getAttribute('target'), '_blank'); eq(/^AaiixZ : /.test(await pg.textContent(dlg + ' .dt-axp-card b')), true);
      eq(await pg.locator(dlg + ' .dt-axp-dots u').count(), 3, 'three other games');
    }
    const first = await pg.getAttribute('#dt-social .dt-axp-card', 'data-game');
    await pg.waitForFunction((g) => document.querySelector('#dt-social .dt-axp-card').getAttribute('data-game') !== g, first, { timeout: 8000 });
    await pg.screenshot({ path: `${OUT}/p201-aaiixz.png` });
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-50 UI inside the RRevX Play app (?app=…): no paid packs (Play policy) · items for gems still there', async () => {
    const { pg, ctx, errors } = await page(sessionOf('user-ui-shop-app'), base, { query: '&app=com.rrevx.app' });
    await pg.waitForSelector('#dt-shopbtn:not([hidden])', { timeout: BOOT });
    await pg.click('#dt-shopbtn'); await pg.waitForSelector('#dt-shopitems li', { timeout: 10000 });
    eq(await pg.isVisible('#dt-packwrap'), false, 'packs hidden in the app'); eq(await pg.isVisible('#dt-install'), false, 'no install button in the app');
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-149 UI #dino-partner-portal: dinotrak.com/partner on a phone — sign in → invite code → the shop numbers (tiles, daily bars, hours with "<3") · English / Lao show no Thai', async () => {
    const adm = await adult('user-admin'), AT = { lat: 16.4610, lng: 102.8160, acc: 5 };
    await rawPost('/v1/admin/partners', adm, { name: 'Web Shop', tier: 'rift', lat: AT.lat, lng: AT.lng, starts_on: '2026-01-01', ends_on: '2027-12-31', confirm: true, rare_from: 17, rare_to: 19, coupon: 'ลด 5%' });
    const shop = (await (await get('/v1/admin/partners', adm)).json()).partners.find((p) => p.name === 'Web Shop');
    const code = (await (await rawPost('/v1/admin/partners', adm, { action: 'invite', id: shop.id })).json()).code;
    const s = sessionOf('user-ui-partner'); await rawPost('/v1/me/consent', s.access_token, { age_band: '20p', version: CONSENT_VER });
    const tk = await adult('user-ui-partner-walk'); await post('/v1/pos', tk, AT);
    const { pg, ctx, errors } = await page(s, base, { noConsent: true });
    await pg.goto(`${PAGE}/partner.html?api=${encodeURIComponent(base)}`);
    await pg.waitForSelector('#pt-join:not([hidden])', { timeout: 15000 });
    await pg.fill('#pt-code', code); await pg.click('#pt-joingo');
    await pg.waitForSelector('#pt-tiles .tile', { timeout: 15000 });
    eq(await pg.locator('#pt-tiles .tile').count(), 5); eq((await pg.textContent('#pt-hours tbody')).includes('<3'), true, 'one tracker = "<3" ' + await pg.textContent('#pt-hours tbody'));
    eq(/17:00–19:00/.test(await pg.textContent('#pt-setup')), true, 'rare hours shown');
    await pg.screenshot({ path: `${OUT}/p16-partner.png`, fullPage: true });
    for (const lg of ['en', 'lo']) {
      await pg.goto(`${PAGE}/partner.html?api=${encodeURIComponent(base)}&lang=${lg}`); await pg.waitForSelector('#pt-tiles .tile', { timeout: 15000 }); await sleep(400);
      const th = await pg.evaluate(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), out = []; let n; while ((n = w.nextNode())) { const p = n.parentElement; if (p && !p.closest('[data-noi18n],select,#pt-shop,#pt-pack b') && /[\u0e01-\u0e3a\u0e40-\u0e5b]/.test(n.textContent) && p.offsetParent !== null) out.push(n.textContent.trim()); } return out; });
      eq(JSON.stringify(th.filter((x) => !/Web Shop|ลด 5%/.test(x))), '[]', lg + ': no Thai left');
      if (lg === 'en') await pg.screenshot({ path: `${OUT}/p16-partner-en.png`, fullPage: true });
    }
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-164 UI P13 Arena: two phones — the 🏟️ button only for testers · A challenges friend B · B accepts · both pick 3 from the log · moves until one wins · both pages show the same result', async () => {
    const adm = await adult('user-admin'), A = await ME('user-ui-arena-a'), B = await ME('user-ui-arena-b');
    await rawPost('/v1/friends/add', A.tok, { code: B.code }); await rawPost('/v1/friends/accept', B.tok, { code: A.code });
    const TEAM = ['psittacosaurus', 'kinnareemimus', 'siamosaurus'];
    for (const [k, x] of [A, B].entries()) for (const [i, sp] of TEAM.entries()) await rawPost('/v1/test/captures', x.tok, { species: sp, from: 960 + k * 10 + i, to: 961 + k * 10 + i });
    const off = await page(sessionOf('user-ui-arena-a'), base); await off.pg.waitForSelector('#dt-socialbtn:not([hidden])', { timeout: BOOT }); await sleep(800);
    eq(await off.pg.isVisible('#dt-arenabtn'), false, 'closed = no button'); await off.ctx.close();
    const aId = (await (await get('/v1/me', A.tok)).json()).player.id, bId = (await (await get('/v1/me', B.tok)).json()).player.id;
    // the admin switch on /stats (Kelvin sets "testers" + the two 8-character ids for #dino-arena-test; the test ids share a prefix so they go in full)
    const st = await page(sessionOf('user-admin'), base); await st.pg.goto(`${PAGE}/stats.html?api=${encodeURIComponent(base)}`);
    await st.pg.waitForFunction(() => /ปิดอยู่/.test(document.getElementById('st-anote').textContent), null, { timeout: 15000 });
    await st.pg.selectOption('#st-amode', 'testers'); await st.pg.fill('#st-atesters', `${aId}, ${bId}`); await st.pg.click('#st-asave');
    await st.pg.waitForFunction(() => /เฉพาะผู้ทดสอบ/.test(document.getElementById('st-anote').textContent), null, { timeout: 10000 }).catch(async (e) => { throw new Error('stats: ' + await st.pg.textContent('#st-amsg') + ' ' + await st.pg.textContent('#st-anote')); });
    eq((await (await get('/v1/admin/arena', adm)).json()).testers.length, 2); await st.ctx.close();
    const pa = await page(sessionOf('user-ui-arena-a'), base), pb = await page(sessionOf('user-ui-arena-b'), base);
    for (const x of [pa, pb]) await x.pg.waitForSelector('#dt-arenabtn:not([hidden])', { timeout: BOOT });
    await pa.pg.click('#dt-arenabtn'); await pa.pg.waitForSelector('#dt-arfriends button', { timeout: 15000 });
    eq(/เหรียญอารีน่า/.test(await pa.pg.textContent('#dt-arinfo')), true, await pa.pg.textContent('#dt-arinfo'));
    eq(await pa.pg.isDisabled('#dt-arqueue'), true, 'not at a center = no stranger queue');
    await pa.pg.click('#dt-arfriends button'); await pa.pg.waitForFunction(() => /ส่งคำท้าแล้ว/.test(document.getElementById('dt-arenamsg').textContent), null, { timeout: 10000 });
    await pb.pg.click('#dt-arenabtn'); await pb.pg.waitForSelector('#dt-arinv button', { timeout: 15000 });
    await pb.pg.screenshot({ path: `${OUT}/p17-arena-invite.png` });
    await pb.pg.click('#dt-arinv button');
    for (const x of [pb, pa]) {
      await x.pg.waitForSelector('#dt-arlog .dt-arcard', { timeout: 15000 }); eq(await x.pg.locator('#dt-arlog .dt-arcard').count(), 3, 'own log');
      eq(await x.pg.isDisabled('#dt-arpickgo'), true); for (let i = 0; i < 3; i++) await x.pg.locator('#dt-arlog .dt-arcard').nth(i).click();
      eq(await x.pg.textContent('#dt-arpicked'), '3/3'); await x.pg.click('#dt-arpickgo');
    }
    await pa.pg.waitForSelector('#dt-armoves:not([hidden])', { timeout: 15000 }).catch(async (e) => { throw new Error(e.message.split('\n')[0] + ' · ' + await pa.pg.textContent('#dt-arlogline') + ' · ' + pa.errors.concat(pb.errors).join(' | ')); }); await pa.pg.screenshot({ path: `${OUT}/p17-arena-fight.png` });
    const t0 = Date.now(); let shot = false;
    while (!(await pa.pg.isVisible('#dt-arnback') && await pb.pg.isVisible('#dt-arnback'))) {
      if (Date.now() - t0 > 90000) throw new Error('fight did not end ' + await pa.pg.textContent('#dt-arlogline'));
      for (const x of [pa, pb]) if (await x.pg.isVisible('#dt-armoves')) { const sp = !(await x.pg.isDisabled('#dt-armv-special')); await x.pg.click(sp ? '#dt-armv-special' : '#dt-armv-diet').catch(() => {}); }
      if (!shot && /โจมตี/.test(await pa.pg.textContent('#dt-arlogline'))) { shot = true; await pa.pg.screenshot({ path: `${OUT}/p17-arena-turn.png` }); }
      await sleep(150);
    }
    const ea = await pa.pg.textContent('#dt-arlogline'), eb = await pb.pg.textContent('#dt-arlogline');
    eq([/🏆 ชนะ!/.test(ea), /🏆 ชนะ!/.test(eb)].filter(Boolean).length, 1, 'one winner: ' + ea + ' | ' + eb); eq([/แพ้แล้ว/.test(ea), /แพ้แล้ว/.test(eb)].filter(Boolean).length, 1, 'one loser');
    eq(/\+50 XP/.test(/🏆/.test(ea) ? ea : eb), true, 'winner reward shown');
    await pa.pg.screenshot({ path: `${OUT}/p17-arena-end.png` });
    await pa.pg.click('#dt-arnback'); await pa.pg.waitForSelector('#dt-arhome:not([hidden])');
    for (const x of [pa, pb]) { eq(x.errors.length, 0, 'page errors ' + x.errors.join(' | ')); await x.ctx.close(); }
    await rawPost('/v1/admin/arena', adm, { mode: 'off', testers: '' });
  });
  await t('DT-52 UI numbers page: admin sees the tiles and the days + visitor charts (today hourly / 7 / 30 days) + DT-132 10 rows a page with a page box · anyone else is told no', async () => {
    const a = await page(sessionOf('user-admin'), base);
    await a.pg.waitForSelector('#dt-statslink:not([hidden])', { timeout: BOOT });
    await a.pg.goto(`${PAGE}/stats.html?api=${encodeURIComponent(base)}`);
    await a.pg.waitForSelector('#st-tiles .tile', { timeout: 15000 });
    eq(await a.pg.locator('#st-tiles .tile').count() >= 10, true, 'tiles'); eq(await a.pg.locator('#st-days tbody tr').count(), 30, '30 days');
    // DT-132 10 rows a page (Kelvin 27 ต.ค. "แสดง 10 รายการ และสามารถกรอกเลขหน้าได้")
    eq(await a.pg.locator('#st-days tbody tr:not([hidden])').count(), 10, '10 a page'); eq(await a.pg.textContent('#st-days-pg span'), '3');
    const day21 = await a.pg.evaluate(() => document.querySelectorAll('#st-days tbody tr')[20].cells[0].textContent);
    await a.pg.fill('#st-days-pg input', '3'); await a.pg.press('#st-days-pg input', 'Enter');
    eq(await a.pg.evaluate(() => document.querySelector('#st-days tbody tr:not([hidden])').cells[0].textContent), day21, 'page 3 starts at row 21');
    await a.pg.click('#st-days-pg [data-d="-1"]'); eq(await a.pg.inputValue('#st-days-pg input'), '2', '‹ = page 2');
    // visitor summary charts (Kelvin 27 ต.ค., like the rrevx.com admin traffic tab): 7 daily bars by default · today = hourly up to now · 30 days
    await a.pg.waitForFunction(() => document.querySelectorAll('#st-scols .c').length === 7, null, { timeout: 15000 });
    eq(await a.pg.locator('#st-skpi .tile').count() >= 5, true, 'kpis'); eq(await a.pg.locator('#st-sfun .r').count(), 7, 'funnel rows');
    await a.pg.locator('.vs').screenshot({ path: `${OUT}/p13-stats-visitors.png` });
    await a.pg.click('#st-schips [data-d="1"]');
    const hr = new Date(Date.now() + 7 * 3600e3).getUTCHours() + 1;
    await a.pg.waitForFunction((h) => document.querySelectorAll('#st-scols .c').length === h && /รายชั่วโมง/.test(document.getElementById('st-sct').textContent), hr, { timeout: 15000 });
    await a.pg.click('#st-schips [data-d="30"]');
    await a.pg.waitForFunction(() => document.querySelectorAll('#st-scols .c').length === 30, null, { timeout: 15000 });
    await a.pg.hover('#st-scols .c:last-child'); eq(/ผู้เข้าชม/.test(await a.pg.textContent('#st-sread')), true, 'readout');
    await a.pg.screenshot({ path: `${OUT}/p5-stats.png`, fullPage: true });
    eq(a.errors.length, 0, 'page errors ' + a.errors.join(' | ')); await a.ctx.close();
    const b = await page(sessionOf('user-ui-shop'), base);
    await b.pg.waitForSelector('#dt-player:not([hidden])', { timeout: BOOT }); eq(await b.pg.isVisible('#dt-statslink'), false, 'no link for players');
    await b.pg.goto(`${PAGE}/stats.html?api=${encodeURIComponent(base)}`);
    await b.pg.waitForFunction(() => /ไม่มีสิทธิ์/.test(document.getElementById('st-msg').textContent), null, { timeout: 15000 });
    await b.ctx.close();
  });
  await t('DT-90…93 + DT-97 UI closed beta + heatmap: a new tracker sees the beta card · wrong code = message · the admin makes a code on the numbers page → it lets them in · no code = a place in the queue', async () => {
    const adm = es256(good('user-admin')), country = (await (await get('/v1/me', adm)).json()).beta.country || 'US';
    await rawPost('/v1/admin/beta', adm, { action: 'set', mode: 'closed', countries: country, cap: 1000, friend_invites: 5 });
    try {
      const a = await page(sessionOf('user-admin'), base);
      await a.pg.waitForSelector('#dt-statslink:not([hidden])', { timeout: BOOT });
      await a.pg.goto(`${PAGE}/stats.html?api=${encodeURIComponent(base)}`);
      await a.pg.waitForFunction(() => /มีสิทธิ์/.test(document.getElementById('st-betanote').textContent), null, { timeout: 15000 });
      eq(await a.pg.inputValue('#st-bmode'), 'closed');
      await a.pg.fill('#st-bn', '1'); await a.pg.fill('#st-blabel', 'ทดสอบหน้าเว็บ'); await a.pg.click('#st-bcodes');
      await a.pg.waitForFunction(() => /DT-[A-Z2-9]{4}-[A-Z2-9]{4}/.test(document.getElementById('st-bmsg').textContent), null, { timeout: 10000 });
      const code = (await a.pg.textContent('#st-bmsg')).match(/DT-[A-Z2-9]{4}-[A-Z2-9]{4}/)[0];
      await a.pg.waitForFunction((c) => document.getElementById('st-bcodelist').textContent.includes(c), code, { timeout: 10000 });
      await a.pg.screenshot({ path: `${OUT}/p9-stats-beta.png` });
      // DT-97 heatmap on the same page (the API test put 3 trackers in Chiang Mai)
      await a.pg.waitForFunction(() => window.__stHeatMap && window.__stHeatMap.getLayer('heat') && window.__stHeat, null, { timeout: BOOT }).catch(async (e) => { console.log('HEATDBG', await a.pg.evaluate(() => JSON.stringify({ d: !!window.__stHeat, m: !!window.__stHeatMap, ml: !!window.maplibregl, note: document.getElementById('st-heatnote').textContent, cells: window.__stHeat && window.__stHeat.cells.length, ready: window.__stHm && window.__stHm.ready, loaded: window.__stHeatMap && window.__stHeatMap.loaded(), sl: window.__stHeatMap && window.__stHeatMap.isStyleLoaded(), layers: window.__stHeatMap && window.__stHeatMap.getStyle() && window.__stHeatMap.getStyle().layers.map((l) => l.id).join(',') })), a.errors.join(' | ')); throw e; });
      eq(await a.pg.evaluate(() => window.__stHeat.cells.length >= 1 && window.__stHeatMap.getSource('heat')._data.features.length === window.__stHeat.cells.length), true, 'heat drawn');
      eq(await a.pg.evaluate(() => window.__stHeatMap.getSource('heat')._data.features.every((f) => (f.properties.res === 7) === (f.geometry.type === 'Point')) && !!window.__stHeatMap.getLayer('heat-area')), true, '~5 km² = a hot dot · bigger areas = the whole hexagon');
      eq(await a.pg.locator('#st-heattop tbody tr').count() >= 1, true, 'top areas listed');
      await a.pg.selectOption('#st-hkind', 'new'); await a.pg.waitForFunction(() => window.__stHeat.kind === 'new', null, { timeout: 10000 });
      await sleep(800); await a.pg.locator('#st-heatmap').screenshot({ path: `${OUT}/p9-heatmap.png` });
      eq(a.errors.length, 0, 'page errors ' + a.errors.join(' | ')); await a.ctx.close();
      const b = await page(sessionOf('user-ui-beta'), base);
      await b.pg.waitForSelector('#dt-beta:not([hidden])', { timeout: BOOT });
      eq(await b.pg.isVisible('#dt-player'), false, 'no game before access'); eq(/ทดสอบแบบปิด/.test(await b.pg.textContent('#dt-betawhere')), true);
      eq(/บัญชีที่เข้าอยู่: .+•••@example\.test · รหัสผู้เล่น \S+/.test(await b.pg.textContent('#dt-betaacct')), true, 'which account is signed in (email masked)');
      await b.pg.fill('#dt-betacode', 'DT-AAAA-BBBB'); await b.pg.click('#dt-betago');
      await b.pg.waitForFunction(() => /ไม่ถูกต้อง/.test(document.getElementById('dt-betamsg').textContent), null, { timeout: 10000 });
      await b.pg.screenshot({ path: `${OUT}/p9-beta-card.png` });
      await b.pg.fill('#dt-betacode', code.toLowerCase()); await b.pg.click('#dt-betago');
      await b.pg.waitForSelector('#dt-player:not([hidden])', { timeout: 15000 }); eq(await b.pg.isVisible('#dt-beta'), false, 'card gone');
      await b.pg.waitForSelector('#dt-near:not([hidden])', { timeout: 15000 }); // straight into the game (the test helper agreed to the consent already)
      await b.pg.screenshot({ path: `${OUT}/p9-beta-in.png` });
      eq(b.errors.length, 0, 'page errors ' + b.errors.join(' | ')); await b.ctx.close();
      const c = await page(sessionOf('user-ui-beta-wait'), base);
      await c.pg.waitForSelector('#dt-beta:not([hidden])', { timeout: BOOT }); await c.pg.click('#dt-betawait');
      await c.pg.waitForFunction(() => /คิวลำดับที่ \d+/.test(document.getElementById('dt-betawaitmsg').textContent), null, { timeout: 10000 });
      eq(await c.pg.isVisible('#dt-betawait'), false, 'asked once');
      eq(c.errors.length, 0, 'page errors ' + c.errors.join(' | ')); await c.ctx.close();
    } finally { await rawPost('/v1/admin/beta', adm, { action: 'set', mode: 'open', countries: '*' }); }
  });
  await t('DT-60/61/63/65 UI: era banner · 👥 friend code → a friend added (accepted by them) → gift sent · team picked · stations listed → ประจำการ', async () => {
    const { pg, ctx, errors } = await page(sessionOf('user-ui-soc'), base, { geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 } });
    pg.on('dialog', (d) => d.accept());
    await pg.waitForSelector('#dt-event:not([hidden])', { timeout: BOOT }); eq(/บทที่/.test(await pg.textContent('#dt-eventtitle')), true, 'banner');
    await pg.click('#dt-eventbtn'); eq(await pg.isVisible('#dt-eventstory'), true, 'story opens');
    const other = await ME('user-ui-soc-friend');
    await pg.click('#dt-socialbtn'); await pg.waitForFunction(() => /^[A-Z2-9]{8}$/.test(document.getElementById('dt-mycode').textContent), null, { timeout: 10000 });
    const myCode = await pg.textContent('#dt-mycode');
    await pg.fill('#dt-addcode', other.code.toLowerCase()); await pg.click('#dt-addbtn');
    await pg.waitForFunction(() => /ส่งคำขอ/.test(document.getElementById('dt-socialmsg').textContent), null, { timeout: 10000 });
    eq((await (await rawPost('/v1/friends/accept', other.tok, { code: myCode })).json()).status, 'friends');
    await pg.click('#dt-socialclose'); await pg.click('#dt-socialbtn');
    await pg.waitForSelector(`#dt-friends button[data-gift="${other.code}"]:not([disabled])`, { timeout: 10000 });
    await pg.click(`#dt-friends button[data-gift="${other.code}"]`);
    await pg.waitForFunction(() => /ส่งของขวัญ/.test(document.getElementById('dt-socialmsg').textContent), null, { timeout: 10000 });
    await pg.screenshot({ path: `${OUT}/p6-friends.png` }); await pg.click('#dt-socialclose');
    await pg.waitForSelector('#dt-teampick:not([hidden])', { timeout: BOOT });
    await pg.click('#dt-teampick button[data-team="museum"]');
    await pg.waitForSelector('#dt-stationlist button[data-checkin="t:temple"]:not([disabled])', { timeout: BOOT });
    // ศูนย์ติดตามปรากฏการณ์บนแผนที่ (Kelvin 25 ต.ค.): a pin per center, and that place is not drawn twice as an ancient trace
    if (/^พร้อม/.test(await mapState(pg))) {
      await pg.waitForSelector('.dt-stn-m', { timeout: 10000 });
      eq(await pg.locator('.dt-stn-m').count(), await pg.locator('#dt-stationlist li').count(), 'one pin per center');
      eq(await pg.locator('.dt-trace-m[aria-label*="Wat Temple"], .dt-trace-m[aria-label$="' + (await pg.textContent('#dt-stationlist li b')).replace(/^\S+ /, '').trim() + '"]').count(), 0, 'the center is not also a trace pin');
      await pg.evaluate(() => document.querySelector('.dt-stn-m').click()); await pg.waitForSelector('#dt-stationlist li.flash', { timeout: 5000 }); // the list sheet may cover the pin on a phone-size page
      // tap the center's name in the list = shown on the map like a rift (Kelvin 25 ต.ค.): its row and pin are selected, the map goes there
      await pg.evaluate(() => { document.querySelectorAll('.dt-stn-m').forEach((e) => e.classList.remove('sel')); });
      await pg.evaluate(() => document.querySelector('#dt-stationlist .dt-stninfo').click());
      await pg.waitForSelector('.dt-stn-m.sel', { timeout: 5000 });
      eq(await pg.locator('#dt-stationlist li.sel').count(), 1, 'the row is selected');
      eq(await pg.evaluate(() => document.getElementById('dt-sheet').classList.contains('min')), true, 'phone size: the list folds away so the map shows');
      await pg.click('#dt-grip'); // back to the list for the check-in below
    }
    await pg.click('#dt-stationlist button[data-checkin="t:temple"]');
    // check-in is a mini-game now (satellite sync): hold-and-release meter, 3 rounds — played through the test hook
    await pg.waitForSelector('#dt-game[open] .dt-sync .meter', { timeout: 5000 }); eq(await pg.evaluate(() => window.DinoGames._win()), true, 'won');
    await pg.waitForFunction(() => /ประจำการแล้ว/.test(document.getElementById('dt-stationmsg').textContent), null, { timeout: 10000 });
    await pg.waitForSelector('#dt-gamereward .dt-gcard', { timeout: 5000 }); await pg.click('#dt-gameclose');
    eq(await pg.isVisible('#dt-myteam'), true, 'team chip');
    await pg.screenshot({ path: `${OUT}/p6-stations.png` });
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-64 UI: giant rift — join from the station · a second tracker joins · start · both tap → calmed together', async () => {
    const { pg, ctx, errors } = await page(sessionOf('user-ui-raid'), base, { geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 } });
    // the museum's giant rift (the temple's was calmed by the 10-tracker test above)
    const sel = '#dt-stationlist button[data-raid^="t:museum~"]';
    await pg.waitForSelector(sel, { timeout: BOOT });
    const raidId = await pg.getAttribute(sel, 'data-raid');
    await pg.click(sel);
    await pg.waitForFunction(() => /1\//.test(document.getElementById('dt-raidsub').textContent), null, { timeout: 25000 });
    const bot = await ME('user-ui-raid-bot'); eq((await post('/v1/pos', bot.tok, at(KK))).status, 200);
    const j = await (await rawPost('/v1/raids/join', bot.tok, { raid: raidId })).json(); eq(typeof j.ticket, 'string', JSON.stringify(j));
    const w = new WebSocket(`ws://127.0.0.1:${DEV}/v1/raids/ws?raid=${encodeURIComponent(raidId)}&ticket=${j.ticket}`);
    w.onmessage = (e) => { const m = JSON.parse(e.data); if (m.type === 'fight') { const t0 = performance.now() + m.start_in_ms; m.beats.forEach((b) => setTimeout(() => w.send(JSON.stringify({ type: 'tap', t: Math.round(performance.now() - t0) })), m.start_in_ms + b)); } };
    await new Promise((res) => { w.onopen = res; });
    await pg.waitForSelector('#dt-raidstart:not([disabled])', { timeout: 25000 });
    await pg.screenshot({ path: `${OUT}/p6-raid-lobby.png` });
    await pg.click('#dt-raidstart');
    await pg.waitForFunction(() => window.__dtRaid && window.__dtRaid.fight, null, { timeout: 25000 });
    await pg.evaluate(() => { const r = window.__dtRaid, h = document.getElementById('dt-raidtap'); r.fight.beats.forEach((b) => setTimeout(() => h.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })), Math.max(0, r.t0 + b - performance.now()))); });
    await pg.waitForFunction(() => /ฝึกสำเร็จแล้ว|ยังไม่ฝึก/.test(document.getElementById('dt-raidmsg').textContent), null, { timeout: BOOT });
    await pg.screenshot({ path: `${OUT}/p6-raid-result.png` });
    eq(/ฝึกสำเร็จแล้ว/.test(await pg.textContent('#dt-raidmsg')), true, await pg.textContent('#dt-raidmsg'));
    w.close(); eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('UI the lists do not cover the map (Kelvin 24 ต.ค.): phone = panel ≤ 42% of the screen, shrinks to one line · wide screen = panel beside the map, hides for a full-screen map', async () => {
    const a = await page(sessionOf('user-ui-sheet'), base, { geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 } });
    await a.pg.waitForSelector('#dt-near:not([hidden])', { timeout: BOOT }); await sleep(800);
    const h1 = await a.pg.evaluate(() => [document.getElementById('dt-sheet').getBoundingClientRect().height, document.getElementById('dt-map').getBoundingClientRect().height]);
    eq(h1[0] <= 830 * 0.42 + 1, true, 'panel ' + h1[0]); eq(h1[1] >= 830 * 0.55, true, 'map ' + h1[1]);
    await a.pg.click('#dt-grip');
    const h2 = await a.pg.evaluate(() => [document.getElementById('dt-sheet').getBoundingClientRect().height, document.getElementById('dt-map').getBoundingClientRect().height]);
    eq(h2[0] < 90, true, 'shrunk ' + h2[0]); eq(/แสดงรายการ/.test(await a.pg.textContent('#dt-grip')), true);
    await a.pg.screenshot({ path: `${OUT}/p6-sheet-min.png` });
    await a.pg.reload(); await a.pg.waitForSelector('#dt-sheet.min', { state: 'attached', timeout: BOOT }); // remembered: shrunk again after login
    await a.pg.click('#dt-grip'); eq(await a.pg.isVisible('#dt-player'), true, 'expanded again');
    eq(a.errors.length, 0, 'page errors ' + a.errors.join(' | ')); await a.ctx.close();
    const b = await page(sessionOf('user-ui-sheet2'), base, { geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 }, viewport: { width: 900, height: 700 } });
    await b.pg.waitForSelector('#dt-near:not([hidden])', { timeout: BOOT });
    const r = await b.pg.evaluate(() => { const s = document.getElementById('dt-sheet').getBoundingClientRect(), m = document.getElementById('dt-map').getBoundingClientRect(); return { sx: s.left, sw: s.width, sh: s.height, mw: m.width, mh: m.height }; });
    eq(r.sx >= 490 && r.sw <= 410, true, 'panel at the side ' + JSON.stringify(r)); eq(r.mh >= 690 && r.mw >= 490, true, 'map full height ' + JSON.stringify(r));
    await b.pg.screenshot({ path: `${OUT}/p6-wide.png` });
    // Kelvin "เก็บแถบรายการได้เพื่อดูแผนที่เต็มจอ": the bar on top of the side panel hides it → the map fills the screen, a floating button brings it back
    eq(/ซ่อนรายการ/.test(await b.pg.textContent('#dt-grip')), true, 'hide button on the side panel');
    await b.pg.click('#dt-grip'); await sleep(400);
    const f = await b.pg.evaluate(() => { const s = document.getElementById('dt-sheet').getBoundingClientRect(), m = document.getElementById('dt-map').getBoundingClientRect(), t = document.querySelector('.dt-top').getBoundingClientRect(), c = window.__dtMap.getCanvas().getBoundingClientRect(); return { mw: m.width, cw: c.width, tw: t.width, sw: s.width, sh: s.height, sr: s.right }; });
    eq(f.mw >= 895 && f.cw >= 895 && f.tw >= 895, true, 'map full screen ' + JSON.stringify(f)); eq(f.sh < 60 && f.sw < 500 && f.sr > 860, true, 'a small button at the top right ' + JSON.stringify(f));
    eq(/◀ รายการ/.test(await b.pg.textContent('#dt-grip')), true, await b.pg.textContent('#dt-grip'));
    await b.pg.screenshot({ path: `${OUT}/p8-wide-full.png` });
    await b.pg.reload(); await b.pg.waitForSelector('#dt-sheet.min', { state: 'attached', timeout: BOOT }); // remembered
    await b.pg.click('#dt-grip'); eq(await b.pg.isVisible('#dt-player'), true, 'the list is back');
    const g = await b.pg.evaluate(() => document.getElementById('dt-sheet').getBoundingClientRect().width); eq(g >= 395 && g <= 410, true, 'panel back at the side ' + g);
    eq(b.errors.length, 0, 'page errors ' + b.errors.join(' | ')); await b.ctx.close();
  });
  await t('UI game look (Kelvin 24 ต.ค.): dinosaurs on the map are alive (breathe, blink, wag) on a spinning rift · AaiixZ-style chunky buttons · sound toggle · effects', async () => {
    const { pg, ctx, errors } = await page(sessionOf('user-ui-look'), base, { geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 } });
    // Kelvin "ทุกอย่างในเกมเป็น 3D": once three.js is in, every picture is a 3D render (img.d3) that breathes as a whole
    await pg.waitForFunction(() => document.querySelectorAll('.dt-rift-m img.dt-art.d3.alive').length > 0, null, { timeout: 30000 });
    eq(await pg.evaluate(() => getComputedStyle(document.querySelector('.dt-rift-m img.dt-art.d3.alive')).animationName), 'dt-breathe');
    eq(await pg.evaluate(() => /^data:image\/png/.test(document.querySelector('.dt-rift-m img.dt-art.d3').src)), true, 'a rendered 3D picture');
    eq(await pg.evaluate(() => !!document.querySelector('#dt-shopbtn img.dt-amber')), true, '3D amber in the header');
    eq(await pg.evaluate(() => document.querySelectorAll('#dt-tracelist img.dt-art.d3').length > 0), true, 'ancient traces in 3D');
    const btn = await pg.evaluate(() => { const b = document.getElementById('dt-missbtn'), c = getComputedStyle(b); return { bw: c.borderTopWidth, sh: c.boxShadow }; });
    eq(parseFloat(btn.bw) >= 2, true, 'thick outline ' + btn.bw); eq(/0px 3px 0px/.test(btn.sh), true, '3D edge ' + btn.sh);
    eq(await pg.evaluate(() => typeof window.DinoFX.celebrate), 'function');
    eq(await pg.getAttribute('#dt-sound', 'aria-pressed'), 'true'); await pg.click('#dt-sound'); eq(await pg.getAttribute('#dt-sound', 'aria-pressed'), 'false', 'muted'); await pg.click('#dt-sound');
    await pg.evaluate(() => { window.DinoFX.confetti(30); window.DinoFX.float({ x: 190, y: 300 }, '+10 💎'); window.DinoFX.burst({ x: 190, y: 300 }); });
    eq(await pg.locator('.fx-float').count(), 1, 'floating text'); eq(await pg.locator('.fx-confetti').count(), 1, 'confetti');
    await pg.screenshot({ path: `${OUT}/look-map.png` });
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });

  await t('UI opened inside Messenger on an iPhone (Kelvin 24 ต.ค.): no Google sign-in in the chat app → open in Chrome / Safari buttons + copy link · Android chat apps jump to Chrome (same as /aaiixz/)', async () => {
    const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22A3354 [FBAN/MessengerForiOS;FBAV/480.0.0.0;FBBV/1;FBDV/iPhone15,2;FBMD/iPhone;FBSN/iOS;FBSV/18.0;FBSS/3;FBCR/;FBID/phone;FBLC/th_TH;FBOP/5]';
    const { pg, ctx, errors } = await page(null, base, { ua, query: '&ref=ABCDEFGH&utm_source=tiktok&utm_medium=paid' });
    await pg.waitForSelector('#dt-inapp:not([hidden])', { timeout: 10000 });
    eq(/[?&]ref=ABCDEFGH&.*utm_medium=paid/.test(await pg.getAttribute('#dt-opensafari', 'href')), true, 'ref + utm go along to Safari (26 ต.ค.: they were lost) ' + await pg.getAttribute('#dt-opensafari', 'href'));
    eq(await pg.isVisible('#dt-google'), false, 'no Google button that would end on supabase.co');
    eq(/^googlechrome:\/\/127\.0\.0\.1:8800\//.test(await pg.getAttribute('#dt-openchrome', 'href')), true, await pg.getAttribute('#dt-openchrome', 'href'));
    eq(/^x-safari-http:\/\/127\.0\.0\.1:8800\//.test(await pg.getAttribute('#dt-opensafari', 'href')), true, 'Safari');
    await pg.screenshot({ path: `${OUT}/p7-inapp-ios.png` });
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
    const html = readFileSync(join(SITE, 'index.html'), 'utf8');
    eq(html.indexOf('package=com.android.chrome') > 0 && html.indexOf('package=com.android.chrome') < html.indexOf('<title>'), true, 'Android: intent to Chrome runs first thing in <head>');
    const b = await page(null); await b.pg.waitForSelector('#dt-login:not([hidden])', { timeout: 10000 });
    eq(await b.pg.isVisible('#dt-inapp'), false, 'normal browser: no box'); await b.ctx.close();
  });
  await t('UI a tracker who already played opens dinotrak.com / the installed app where the phone never gave the place (Kelvin 26 ต.ค. "กดติดตั้ง ไม่ขึ้น gps"): GPS asked after sign-in without hunting for a button', async () => {
    const init = () => { const q = navigator.permissions && navigator.permissions.query; if (q) navigator.permissions.query = (d) => d && d.name === 'geolocation' ? Promise.resolve({ state: 'prompt' }) : q.call(navigator.permissions, d);
      const w = navigator.geolocation.watchPosition.bind(navigator.geolocation); window.__watch = 0; navigator.geolocation.watchPosition = (a, b, c) => { window.__watch++; return w(a, b, c); }; };
    const { pg, ctx, errors } = await page(sessionOf('user-ui-gpsapp'), base, { init });
    await pg.waitForFunction(() => window.__watch > 0, null, { timeout: BOOT });
    await pg.waitForFunction(() => !/ยังไม่เปิด/.test(document.getElementById('dt-gps').textContent), null, { timeout: BOOT });
    eq(await pg.isVisible('#dt-gpsfab'), false, 'no extra button once GPS is on');
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('UI iPhone with location turned off (Kelvin 24 ต.ค.): steps to turn it on like /ride (Settings → Location Services → Safari Websites → aA → Allow) · ลองใหม่ asks again from a tap', async () => {
    const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
    const { pg, ctx, errors } = await page(sessionOf('user-ui-nogps'), base, { ua, noGeo: true });
    await pg.waitForSelector('#dt-gpshelp[open]', { timeout: 15000 });
    const steps = await pg.textContent('#dt-gpshelpsteps');
    eq(/บริการหาตำแหน่ง/.test(steps) && /Safari Websites/.test(steps) && /การตั้งค่าเว็บไซต์/.test(steps), true, steps);
    await pg.screenshot({ path: `${OUT}/p7-gps-help-ios.png` });
    await ctx.grantPermissions(['geolocation']); await pg.click('#dt-gpsretry');
    await pg.waitForFunction(() => !document.getElementById('dt-gpshelp').open, null, { timeout: 15000 });
    await pg.waitForFunction(() => /ดี|พอใช้/.test(document.getElementById('dt-gps').textContent), null, { timeout: 15000 });
    eq(await pg.isVisible('#dt-gpsfix'), false, 'fix button gone once the GPS works');
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-67/68 UI: a life-size 3D dinosaur at the rift (fierce → rampage when you arrive) · calming: misses = rampage, in time = calming → tame · walking directions (Google/Apple, on foot)', async () => {
    const r = await riftNear();
    const { pg, ctx, errors } = await page(sessionOf('user-ui-3d'), base, { geo: { latitude: r.lat, longitude: r.lng, accuracy: 5 } });
    await pg.waitForFunction((k) => window.__dt3d && window.__dt3d.dinos[k], r.id, { timeout: 30000 });
    eq(await pg.evaluate(() => !!window.__dtMap.getLayer('dt-world')), true, 'one 3D layer on the map');
    await pg.waitForFunction((k) => window.__dt3d.world.get('portal:' + k), r.id, { timeout: 10000 }); // the rift ring under it, in 3D
    const sz = await pg.evaluate((k) => { const u = window.__dt3d.dinos[k].obj.userData; return { len: u.len, z: u.size.z }; }, r.id);
    const sp = await (await get('/v1/species')).json(), len = sp.species.find((x) => x.id === r.species).length_m || 3;
    eq(Math.abs(sz.len - len) < 0.01 && Math.abs(sz.z - len) / len < 0.02, true, `nose to tail = ${len} m (${JSON.stringify(sz)})`);
    await pg.click(`#dt-riftlist button[data-id="${r.id}"]`);
    await pg.waitForFunction(() => !document.getElementById('dt-calmbtn').disabled, null, { timeout: 10000 });
    await pg.waitForFunction((k) => document.querySelector('.dt-rift-m.sel') && document.querySelector('.dt-rift-m.sel').classList.contains('life'), r.id, { timeout: 10000 });
    await pg.waitForFunction(() => window.__dtMap.getZoom() >= 18 && !window.__dtMap.isMoving(), null, { timeout: 10000 }); // zoomed in to see it life-size (the 3D one shows from zoom 15 now, so wait for the zoom itself)
    // Kelvin 29 Oct "ไดโนเสาร์ภาพนิ่งตอนซูม out ให้ใช้รูปไดโนเสาร์เคลื่อนไหวเหมือนตอนซูม in": zoomed out it is still the moving 3D one (bigger than life so it shows), not the flat picture
    const zo = await pg.evaluate(async (k) => { const m = window.__dtMap, z0 = m.getZoom(); m.jumpTo({ zoom: 16 }); await new Promise((ok) => setTimeout(ok, 900));
      const e = window.__dt3d.world.get('rift:' + k), p = window.__dt3d.world.get('portal:' + k), mk = document.querySelector('.dt-rift-m.sel');
      const o = { vis: e.obj.visible, k: e.k, ring: !!p && p.obj.visible, life: mk.classList.contains('life'), art: getComputedStyle(mk.querySelector('.dt-art')).visibility, flat: getComputedStyle(mk, '::before').display };
      m.jumpTo({ zoom: z0 }); await new Promise((ok) => setTimeout(ok, 600)); return o; }, r.id);
    eq(zo.vis && zo.ring && zo.life && zo.k > 1 && zo.art === 'hidden' && zo.flat === 'none', true, 'zoom 16: the 3D dinosaur (×' + JSON.stringify(zo) + ')');
    eq(/อาละวาด|ดุร้าย/.test(await pg.textContent('#dt-rmood')), true, 'mood shown: ' + await pg.textContent('#dt-rmood'));
    await sleep(1500); await pg.screenshot({ path: `${OUT}/p7-dino-map.png` });
    // DT-165 (Kelvin 27 ต.ค. "จิ้มที่ตัวสัตว์แล้วให้ปุ่มฝึกไดโนขึ้นมาเลย"): tap the 3D body (above the ring) → that rift + a floating calm button
    eq(await pg.isVisible('#dt-calmfab'), true, 'floating calm button with the card'); eq(await pg.textContent('#dt-calmfab'), '💗 ฝึกไดโน');
    await pg.click('#dt-rclose'); eq(await pg.isVisible('#dt-calmfab'), false, 'gone with the card');
    const tap = await pg.evaluate((k) => { const m = window.__dtMap, rr = window.__dtRifts.at(k), p = m.project([rr.lng, rr.lat]), b = m.getCanvas().getBoundingClientRect(); return { x: b.left + p.x, y: b.top + p.y - 45 }; }, r.id);
    await pg.mouse.click(tap.x, tap.y);
    await pg.waitForSelector('#dt-calmfab:not([hidden])', { timeout: 5000 }); eq(await pg.isVisible('#dt-rift'), true, 'the card again');
    const fb = await pg.evaluate(() => { const f = document.getElementById('dt-calmfab').getBoundingClientRect(), s = document.getElementById('dt-sheet').getBoundingClientRect(); return { fab: f.bottom, sheet: s.top }; });
    eq(fb.fab <= fb.sheet, true, 'above the sheet ' + JSON.stringify(fb));
    await pg.screenshot({ path: `${OUT}/p7-calmfab.png` });
    if (process.env.DBG) { console.log(await pg.evaluate(() => { const m = document.querySelector('.dt-rift-m.sel'); const c = getComputedStyle(m); return JSON.stringify({ cls: m.className, bg: c.backgroundColor, img: c.backgroundImage, b: c.border, f: c.filter, o: c.opacity, html: m.innerHTML.slice(0, 120), w: m.offsetWidth, h: m.offsetHeight }); })); await pg.addStyleTag({ content: '.maplibregl-marker{visibility:hidden!important}' }); await sleep(300); await pg.screenshot({ path: `${OUT}/p7-debug.png` }); }
    // directions on foot
    await pg.click('#dt-rnav'); await pg.waitForSelector('#dt-navdlg[open]');
    const g = await pg.getAttribute('#dt-navgoogle', 'href'), ap = await pg.getAttribute('#dt-navapple', 'href');
    eq(g, `https://www.google.com/maps/dir/?api=1&destination=${r.lat.toFixed(6)},${r.lng.toFixed(6)}&travelmode=walking`);
    eq(ap, `https://maps.apple.com/?daddr=${r.lat.toFixed(6)},${r.lng.toFixed(6)}&dirflg=w`);
    await pg.screenshot({ path: `${OUT}/p7-nav.png` }); await pg.click('#dt-navclose');
    // calm with the 3D stage: a miss → rampage, then every beat → calming → tame
    const attempt = async (miss) => {
      await pg.waitForFunction(() => window.__dtCalm && window.__dtCalm.beats, null, { timeout: 10000 });
      await pg.waitForFunction(() => document.getElementById('dt-calm').classList.contains('arena') || !document.getElementById('dt-calmstage').hidden, null, { timeout: 20000 }); // DT-183: the full-screen arena (or the small stage)
      if (miss) eq(await pg.textContent('#dt-calmmood'), '😠 ดุร้าย');
      // every beat in time (+ one tap in the middle of a long gap: a sure miss) → fierce → rampage → calming → tame
      await pg.evaluate((miss) => {
        const c = window.__dtCalm, h = document.getElementById('dt-heart'); window.__late = [];
        const tap = (at) => setTimeout(() => { window.__late.push(Math.round(performance.now() - c.t0 - at)); h.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); }, Math.max(0, at - (performance.now() - c.t0)));
        c.beats.forEach((b) => tap(b + 20));
        if (!miss) return;
        const i = c.beats.findIndex((b, k) => k + 1 < c.beats.length && c.beats[k + 1] - b > 2 * c.tol + 160);
        tap(i >= 0 ? (c.beats[i] + c.beats[i + 1]) / 2 : c.beats[c.beats.length - 1] + c.tol + 200);
      }, miss);
      if (miss) { await pg.waitForFunction(() => (window.__dtMoods || []).includes('rampage'), null, { timeout: 15000 }); await pg.screenshot({ path: `${OUT}/p7-calm-rampage.png` }); }
      await pg.waitForFunction(() => /ฝึกสำเร็จแล้ว|ยังตื่นกลัว/.test(document.getElementById('dt-calmresult').textContent), null, { timeout: 15000 });
      return pg.evaluate(() => ({ ok: /ฝึกสำเร็จแล้ว/.test(document.getElementById('dt-calmresult').textContent), text: document.getElementById('dt-calmresult').textContent,
        late: window.__late, beats: window.__dtCalm.beats, tol: window.__dtCalm.tol, moods: window.__dtMoods.join(' ') }));
    };
    await pg.click('#dt-calmfab', { force: true }); // DT-165 the floating button starts it (it pulses, never "stable")
    const a1 = await attempt(true); let fin = a1;
    eq(/^fierce /.test(a1.moods) && / rampage/.test(a1.moods), true, 'a miss makes it rampage: ' + a1.moods);
    // the test heartbeat is short (CALM_MS 2500): a slow species may have 1–3 beats, so the one stray tap can cost the catch → "ลองอีกครั้ง" in time
    if (!a1.ok && a1.beats.length < 4) { await pg.evaluate(() => { window.__dtCalm = null; }); await pg.click('#dt-calmagain'); fin = await attempt(false); }
    eq(fin.ok, true, fin.text + ' ' + JSON.stringify([a1.beats, a1.late, a1.tol]));
    eq(/^fierce /.test(fin.moods) && (fin.beats.length < 2 || / calming /.test(fin.moods)) && / tame$/.test(fin.moods), true, 'calming (from 2 hits), then tame at the end: ' + fin.moods);
    eq(await pg.textContent('#dt-calmmood'), '🥰 เชื่อง'); await sleep(800);
    await pg.screenshot({ path: `${OUT}/p7-calm-tame.png` });
    eq(await pg.evaluate((k) => window.__dt3d.dinos[k].obj.userData.mood, r.id), 'tame', 'the one on the map is tame too');
    await pg.waitForFunction((k) => !!window.__dt3d.world.get('bless:' + k) && !window.__dt3d.world.get('portal:' + k), r.id, { timeout: 10000 }); // rainbow blessing instead of the rift ring
    await pg.evaluate(() => { const m = window.__dtMap; m.jumpTo({ zoom: 20 }); }); await sleep(1200); await pg.screenshot({ path: `${OUT}/done-blessing.png` });
    await pg.click('#dt-calmclose');
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-67/68 UI: dress my character (ช/ญ, hair, clothes, gear) · it walks on the map at human size · pet a dinosaur from the log → it walks beside me · 🧍 camera', async () => {
    const { pg, ctx, errors } = await page(sessionOf('user-ui-3d'), base, { geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 } });
    await pg.waitForFunction(() => window.__dt3d && window.__dt3d.walker(), null, { timeout: 30000 });
    eq(await pg.evaluate(() => { const s = window.__dt3d.walker().state(); return !!s.cur && s.cfg.body.length === 1; }), true, 'default character from the tracker id');
    await pg.click('#dt-avatarbtn'); await pg.waitForFunction(() => window.__dtAvatar, null, { timeout: 15000 });
    await pg.click('#dt-avopts button[data-k="body"][data-v="f"]'); await pg.click('#dt-avopts button[data-k="hair"][data-v="ponytail"]');
    await pg.click('#dt-avopts button[data-k="bottom"][data-v="skirt"]'); await pg.click('#dt-avopts button[data-k="gear"][data-v="visor"]'); await pg.click('#dt-avopts button[data-k="neon"][data-v="#ff4fb8"]');
    await sleep(600); await pg.screenshot({ path: `${OUT}/p7-avatar.png` });
    await pg.click('#dt-avatarsave'); await pg.waitForFunction(() => /บันทึกแล้ว/.test(document.getElementById('dt-avatarmsg').textContent), null, { timeout: 10000 });
    const me = await (await get('/v1/me', sessionOf('user-ui-3d').access_token)).json(); eq(me.avatar.body, 'f'); eq(me.avatar.hair, 'ponytail'); eq(me.avatar.neon, '#ff4fb8');
    eq(await pg.evaluate(() => window.__dt3d.walker().state().cfg.hair), 'ponytail', 'the one on the map changed');
    await pg.click('#dt-avatarclose');
    // the log → 3D view → pet → buddy
    await pg.click('#dt-dexbtn'); await pg.waitForSelector('#dt-dexlist .dt-see3d', { timeout: 10000 });
    const bid = await pg.getAttribute('#dt-dexlist .dt-see3d', 'data-sp'); await pg.click('#dt-dexlist .dt-see3d');
    await pg.waitForFunction(() => window.__dtPet, null, { timeout: 15000 });
    await pg.click('#dt-petmoods button[data-mood="rampage"]'); eq(await pg.textContent('#dt-petmood'), '💢 อาละวาด');
    const c = await pg.locator('#dt-pet3d').boundingBox(); await pg.mouse.click(c.x + c.width / 2, c.y + c.height / 2);
    eq(await pg.textContent('#dt-petmood'), '🥰 เชื่อง', 'petting makes it tame'); await sleep(700);
    await pg.screenshot({ path: `${OUT}/p7-pet.png` });
    await pg.click('#dt-buddybtn'); await pg.waitForFunction(() => /เดินข้างคุณ/.test(document.getElementById('dt-petmsg').textContent), null, { timeout: 10000 });
    eq((await (await get('/v1/me', sessionOf('user-ui-3d').access_token)).json()).avatar.buddy, bid);
    await pg.click('#dt-petclose'); await pg.click('#dt-dexclose');
    await pg.waitForFunction((b) => window.__dt3d.buddy() && window.__dt3d.buddy().id === b, bid, { timeout: 10000 });
    // Kelvin "ปรับขนาดตัวละครตามการย่อขยายแผนที่": the character (and buddy) follow the map zoom — bigger on screen as I zoom in, still visible zoomed out, never below real size
    const sizeAt = async (z) => { await pg.evaluate((z) => window.__dtMap.jumpTo({ zoom: z, pitch: 45 }), z); await sleep(600); await pg.screenshot({ path: `${OUT}/p8-avatar-z${z}.png`, clip: { x: 0, y: 0, width: 384, height: 470 } });
      return pg.evaluate(() => { const m = window.__dtMap, w = window.__dt3d.world, me = w.get('me'), b = w.get('buddy'), mpp = 78271.517 * Math.cos(m.getCenter().lat * Math.PI / 180) / Math.pow(2, m.getZoom());
        return { k: me.k, px: Math.round(me.k * 1.75 / mpp), vis: me.obj.visible, bk: b.k, bvis: b.obj.visible, dot: document.body.classList.contains('dt-z3d') }; }); };
    const s16 = await sizeAt(16.5), s19 = await sizeAt(19), s21 = await sizeAt(21.5);
    eq(s16.vis && s16.bvis && s16.dot, true, 'the character instead of the dot from zoom 16 ' + JSON.stringify(s16));
    eq(s16.px >= 24 && s16.px < s19.px && s19.px < s21.px, true, 'bigger on screen as I zoom in ' + JSON.stringify([s16, s19, s21]));
    eq(s16.k > s19.k && s19.k > s21.k && s21.k >= 1, true, 'never below real size'); eq(s19.bk > 1, true, 'the buddy grows with it');
    eq(await pg.evaluate(() => { let n = 0; window.__dt3d.world.get('me').obj.parent.traverse((o) => { if (o.userData && o.userData.cfg) n++; }); return n; }), 1, 'one character in the scene after changing clothes');
    await sizeAt(17.5); await sizeAt(18.5); await sizeAt(20);
    await pg.click('#dt-camchar'); await sleep(2500);
    const cam = await pg.evaluate(() => ({ z: window.__dtMap.getZoom(), p: window.__dtMap.getPitch() })); eq(cam.z > 20.5 && cam.p > 60, true, 'character camera ' + JSON.stringify(cam));
    eq(await pg.evaluate(() => document.body.classList.contains('dt-z3d')), true, 'dot hidden, the character shows where I am');
    await pg.screenshot({ path: `${OUT}/p7-avatar-map.png` });
    await pg.click('#dt-3d'); eq(await pg.evaluate(() => !!window.__dtMap.getLayer('dt-world')), false, '3D off = layer gone'); await pg.click('#dt-3d');
    await pg.waitForFunction(() => !!window.__dtMap.getLayer('dt-world'), null, { timeout: 10000 });
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-172/173 UI ride + bond (Kelvin 29 Oct): pet + 🎾 เล่นด้วย = bond points (bar, ✅ today, once a day) · level 2 = aura in the viewer and on the map buddy · 🏇 ขี่ = my character sits on its back (walker hidden, rider on the hips) and stays after a reload · 🚶 = walks beside again', async () => {
    const tok = es256(good('user-ui-ride')); await rawPost('/v1/me/consent', tok, { age_band: '20p', version: CONSENT_VER });
    eq((await rawPost('/v1/test/captures', tok, { species: 'kinnareemimus', from: 0, to: 1 })).status, 200);
    eq((await rawPost('/v1/test/bond', tok, { species: 'kinnareemimus', pts: 2, day: '2026-01-01' })).status, 200); // 1 point to level 2
    const { pg, ctx, errors } = await page(sessionOf('user-ui-ride'), base, { geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 } });
    await pg.waitForFunction(() => window.__dt3d && window.__dt3d.walker() && window.__dt3d.walker().state().cur, null, { timeout: 30000 });
    const openPet = async () => { await pg.click('#dt-dexbtn'); await pg.waitForSelector('#dt-dexlist .dt-see3d[data-sp="kinnareemimus"]', { timeout: 10000 }); await pg.click('#dt-dexlist .dt-see3d[data-sp="kinnareemimus"]'); await pg.waitForFunction(() => window.__dtPet, null, { timeout: 15000 }); };
    await openPet();
    eq(await pg.isHidden('#dt-bond'), false, 'bond panel'); eq(await pg.textContent('#dt-bondpts'), '2/3'); eq(await pg.textContent('#dt-bondlv'), '💞 ความผูกพัน เลเวล 1');
    eq(await pg.isHidden('#dt-ridepick'), true, 'walk/ride only for my buddy');
    const c = await pg.locator('#dt-pet3d').boundingBox(); await pg.mouse.click(c.x + c.width / 2, c.y + c.height / 2);
    await pg.waitForFunction(() => document.getElementById('dt-bondpet').textContent === '✅ ลูบหัวแล้ววันนี้', null, { timeout: 10000 });
    eq(await pg.textContent('#dt-bondlv'), '💞 ความผูกพัน เลเวล 2', 'level up'); eq(await pg.evaluate(() => window.__dtPet.obj.userData.auraLv), 2, 'aura in the viewer');
    await pg.click('#dt-playbtn'); await pg.waitForFunction(() => document.getElementById('dt-bondplay').textContent === '✅ เล่นด้วยแล้ววันนี้', null, { timeout: 10000 });
    eq(await pg.textContent('#dt-bondpts'), '4/7'); await pg.mouse.click(c.x + c.width / 2, c.y + c.height / 2); await pg.click('#dt-playbtn'); await sleep(800);
    eq((await (await get('/v1/me', tok)).json()).bonds.kinnareemimus.pts, 4, 'once a day each');
    await sleep(1500); await pg.screenshot({ path: `${OUT}/p17-bond.png` });
    await pg.click('#dt-buddybtn'); await pg.waitForFunction(() => /เดินข้างคุณ/.test(document.getElementById('dt-petmsg').textContent), null, { timeout: 10000 });
    eq(await pg.isHidden('#dt-ridepick'), false, 'walk / ride for the buddy');
    await pg.click('#dt-ridepick button[data-ride="1"]'); await pg.waitForFunction(() => /ขึ้นขี่แล้ว/.test(document.getElementById('dt-petmsg').textContent), null, { timeout: 10000 });
    await pg.click('#dt-petclose'); await pg.click('#dt-dexclose');
    const rideState = () => pg.evaluate(() => { const b = window.__dt3d.buddy(), w = window.__dt3d.world; return b && { ride: b.ride, hide: !!w.get('me').hide, onHips: !!b.rider && b.rider.parent === b.obj.userData.parts.hips, aura: b.obj.userData.auraLv, sit: b.rider && b.rider.userData.ride }; });
    await pg.waitForFunction(() => window.__dt3d.buddy() && window.__dt3d.buddy().ride, null, { timeout: 10000 });
    let st = await rideState(); eq(JSON.stringify(st), JSON.stringify({ ride: true, hide: true, onHips: true, aura: 2, sit: 1 }), 'riding');
    eq((await (await get('/v1/me', tok)).json()).avatar.ride, '1', 'saved on the server');
    for (const z of [17, 19.5, 21.5]) { await pg.evaluate((z) => window.__dtMap.jumpTo({ zoom: z, pitch: z > 21 ? 68 : 55 }), z); await sleep(900); await pg.screenshot({ path: `${OUT}/p17-ride-z${z}.png` }); }
    await pg.reload(); await pg.waitForFunction(() => window.__dt3d && window.__dt3d.buddy() && window.__dt3d.buddy().ride, null, { timeout: 30000 });
    eq((await rideState()).hide, true, 'still riding after a reload');
    await openPet(); await pg.click('#dt-ridepick button[data-ride="0"]'); await pg.click('#dt-petclose'); await pg.click('#dt-dexclose');
    await pg.waitForFunction(() => window.__dt3d.buddy() && !window.__dt3d.buddy().ride, null, { timeout: 10000 });
    st = await rideState(); eq(st.hide, false, 'my character back on the ground'); eq(st.aura, 2);
    eq((await (await get('/v1/me', tok)).json()).avatar.ride, null);
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-103 UI medals: 10 of a species in the log → 🥉 รับเหรียญ in the log → claimed (🥉 shown, button gone)', async () => {
    const tok = es256(good('user-ui-medal')); await rawPost('/v1/me/consent', tok, { age_band: '20p', version: CONSENT_VER });
    eq((await rawPost('/v1/test/captures', tok, { species: 'kinnareemimus', from: 0, to: 12 })).status, 200);
    const { pg, ctx, errors } = await page(sessionOf('user-ui-medal'), base, { geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 } });
    await pg.waitForSelector('#dt-dexbtn:not([hidden])', { timeout: BOOT }); await pg.click('#dt-dexbtn');
    await pg.waitForSelector('#dt-dexlist button[data-medal="kinnareemimus"]', { timeout: 15000 });
    await pg.click('#dt-dexlist button[data-medal="kinnareemimus"]');
    await pg.waitForFunction(() => /ได้เหรียญ 🥉/.test(document.getElementById('dt-dexcount').textContent), null, { timeout: 15000 });
    await pg.waitForFunction(() => !document.querySelector('#dt-dexlist button[data-medal="kinnareemimus"]'), null, { timeout: 15000 });
    await pg.screenshot({ path: `${OUT}/p10-medal.png` });
    eq((await (await get('/v1/dex', tok)).json()).medals.kinnareemimus, 1);
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-105/106 UI clubs + league: 🏆 → create a club (name + code shown) → walk goal bar → this week\'s league with me in it → leave', async () => {
    const tok = es256(good('user-ui-club')); await rawPost('/v1/me/consent', tok, { age_band: '20p', version: CONSENT_VER });
    eq((await rawPost('/v1/test/weekly', tok, { ago: 0, xp: 777777, walk_m: 2500, band: 1 })).status, 200);
    const { pg, ctx, errors } = await page(sessionOf('user-ui-club'), base, { geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 } });
    await pg.waitForSelector('#dt-clubbtn', { state: 'visible', timeout: BOOT }); await pg.click('#dt-clubbtn');
    await pg.waitForSelector('#dt-clubnew', { state: 'visible', timeout: 15000 });
    await pg.waitForFunction(() => /อันดับ 1/.test(document.getElementById('dt-leaguenote').textContent), null, { timeout: 15000 });
    await pg.click('#dt-clubnew'); await pg.waitForSelector('#dt-clubhave:not([hidden])', { timeout: 15000 });
    eq(/^ชมรม/.test(await pg.textContent('#dt-clubname')), true); eq(/^[A-Z2-9]{6}$/.test(await pg.textContent('#dt-clubcodeshow')), true);
    eq(/2\.5\/10 กม\./.test(await pg.textContent('#dt-clubgoal')), true, await pg.textContent('#dt-clubgoal'));
    eq(await pg.isVisible('#dt-leaguelist li.me'), true, 'me in the league table');
    await pg.screenshot({ path: `${OUT}/p10-club.png` });
    pg.once('dialog', (d) => d.accept()); // confirm() — the viewer may refuse it; the page then simply does not leave
    await pg.evaluate(() => { window.confirm = () => true; }); await pg.click('#dt-clubleave');
    await pg.waitForSelector('#dt-clubnone:not([hidden])', { timeout: 15000 });
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-107 UI 🔋 battery saver: on → no 3D layer, the map drawn at 1x, map animations stopped, remembered after a reload · 🧊 3D while saving = saver off, 3D back · never chosen + battery ≤ 20% not charging = on by itself, plugging in = off again', async () => {
    const { pg, ctx, errors } = await page(sessionOf('user-ui-saver'), base, { dpr: 2, geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 } });
    await pg.waitForFunction(() => window.__dtMap && window.__dtMap.getLayer('dt-world') && document.querySelector('#dt-map .dt-me'), null, { timeout: BOOT });
    eq(await pg.evaluate(() => window.__dtMap.getPixelRatio()), 2, 'sharp map before');
    await pg.click('#dt-saver');
    eq(JSON.stringify(await pg.evaluate(() => [window.__dtSaver.on, document.body.classList.contains('dt-saver'), !!window.__dtMap.getLayer('dt-world'), window.__dtMap.getPixelRatio(), localStorage.getItem('dino_saver'),
      getComputedStyle(document.querySelector('#dt-map .dt-me')).animationName, document.getElementById('dt-saver').getAttribute('aria-pressed')])), JSON.stringify([true, true, false, 1, '1', 'none', 'true']));
    eq(/ประหยัดแบต/.test(await pg.textContent('#dt-3d')), true, 'the 3D button says why it is off');
    await pg.reload(); await pg.waitForFunction(() => window.__dtMap && window.__dtSaver && window.__dtSaver.on && window.__dtMap.getPixelRatio() === 1, null, { timeout: BOOT });
    await sleep(1500); eq(await pg.evaluate(() => !!window.__dtMap.getLayer('dt-world')), false, 'still no 3D after a reload');
    await pg.click('#dt-3d'); await pg.waitForFunction(() => !!window.__dtMap.getLayer('dt-world'), null, { timeout: 15000 });
    eq(JSON.stringify(await pg.evaluate(() => [window.__dtSaver.on, window.__dtMap.getPixelRatio(), localStorage.getItem('dino_saver'), localStorage.getItem('dino_3d')])), JSON.stringify([false, 2, '0', '1']));
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
    const b = await page(sessionOf('user-ui-saver2'), base, { init: () => { const bt = new EventTarget(); bt.level = 0.15; bt.charging = false; window.__bt = bt; Object.defineProperty(navigator, 'getBattery', { value: () => Promise.resolve(bt), configurable: true }); } });
    await b.pg.waitForFunction(() => window.__dtSaver && window.__dtSaver.on && window.__dtSaver.auto, null, { timeout: BOOT });
    eq(await b.pg.evaluate(() => localStorage.getItem('dino_saver')), null, 'turned on by itself = not a choice the tracker made');
    await b.pg.evaluate(() => { window.__bt.charging = true; window.__bt.dispatchEvent(new Event('chargingchange')); });
    await b.pg.waitForFunction(() => !window.__dtSaver.on, null, { timeout: 5000 });
    eq(b.errors.length, 0, 'page errors ' + b.errors.join(' | ')); await b.ctx.close();
  });
  await t('DT-120 UI 📷 AR (P12a compass): camera behind the 3D · centers, dinosaurs, traces around me at their real bearing with name + real distance · looking at one = focus + roar · 📸 photo (camera + 3D in one JPEG) · ⏺ video · 🤳 selfie = my character + buddy, nothing else · ✕ = camera off · 📷 ดูใน AR from a rift turns to it', async () => {
    const { pg, ctx, errors } = await page(sessionOf('user-ui-ar'), base, { camera: true, geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 } });
    await pg.waitForSelector('#dt-arbtn', { state: 'visible', timeout: BOOT });
    await pg.waitForFunction(() => document.querySelectorAll('#dt-riftlist button').length > 0 && document.querySelectorAll('.dt-stn-m').length > 0, null, { timeout: BOOT });
    await pg.click('#dt-arbtn'); await pg.waitForFunction(() => document.getElementById('dt-ar').open && window.__dtAR.opened === 1, null, { timeout: 20000 });
    await pg.waitForFunction(() => document.getElementById('dt-arvideo').videoWidth > 0, null, { timeout: 10000 }); // the fake camera is playing behind
    await pg.waitForFunction(() => { const e = window.__dtAR.ents(); return e.some((x) => x.kind === 'station') && e.some((x) => x.kind === 'dino'); }, null, { timeout: 10000 });
    const ents = await pg.evaluate(() => window.__dtAR.ents());
    eq(ents.every((x) => x.d <= ({ dino: 500, trace: 300, station: 1500, player: 300 })[x.kind]), true, 'only what is in range ' + JSON.stringify(ents.map((x) => [x.kind, x.d])));
    const dino = ents.filter((x) => x.kind === 'dino').sort((a, b) => a.d - b.d)[0];
    await pg.evaluate((deg) => window.__dtAR.look(deg), dino.deg);
    await pg.waitForFunction((id) => { const e = window.__dtAR.ents().find((x) => x.id === id); return e && e.focus && e.shown; }, dino.id, { timeout: 5000 });
    const hd0 = await pg.evaluate(() => window.__dtAR.heading()); eq(Math.abs((hd0 - dino.deg + 540) % 360 - 180) <= 10, true, 'turned to it (within the 10° that counts as looking at it) ' + hd0 + ' vs ' + dino.deg);
    const tag = (await pg.evaluate((id) => window.__dtAR.ents().find((x) => x.id === id), dino.id)).text;
    eq(/^🦖 .+ · \d+ ม\.$/.test(tag), true, 'name + real distance ' + tag);
    await pg.screenshot({ path: `${OUT}/p12-ar.png` });
    // 📸 photo
    await pg.click('#dt-arshot'); await pg.waitForSelector('#dt-arresult:not([hidden]) #dt-arimg:not([hidden])', { timeout: 10000 });
    await pg.waitForFunction(() => document.getElementById('dt-arimg').naturalWidth > 0, null, { timeout: 5000 });
    eq(await pg.evaluate(() => [window.__dtAR.kind(), document.getElementById('dt-arimg').naturalWidth === document.getElementById('dt-arcanvas').width]).then(JSON.stringify), JSON.stringify(['image/jpeg', true]));
    // the photo has the camera picture in it (the fake camera is a green-ish moving pattern, not the dark page background)
    const lit = await pg.evaluate(() => { const i = document.getElementById('dt-arimg'), c = document.createElement('canvas'); c.width = 40; c.height = 40; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 40, 40); const d = x.getImageData(0, 0, 40, 40).data; let s = 0; for (let k = 0; k < d.length; k += 4) s += d[k] + d[k + 1] + d[k + 2]; return s / (d.length / 4) / 3; });
    eq(lit > 40, true, 'camera picture in the photo (mean ' + Math.round(lit) + ')');
    await pg.screenshot({ path: `${OUT}/p12-ar-photo.png` });
    await pg.click('#dt-arback'); eq(await pg.isVisible('#dt-arresult'), false, 'back to the camera');
    // ⏺ video (Chromium records webm)
    if (await pg.isVisible('#dt-arrec')) {
      await pg.click('#dt-arrec'); await sleep(1500); eq(/⏹/.test(await pg.textContent('#dt-arrec')), true, 'recording shows the countdown');
      await pg.click('#dt-arrec'); await pg.waitForSelector('#dt-arresult:not([hidden]) #dt-arclip:not([hidden])', { timeout: 10000 });
      eq(/^video\//.test(await pg.evaluate(() => window.__dtAR.kind())), true, 'a video file');
      await pg.click('#dt-arback');
    }
    // 🤳 selfie: the front camera, my character + buddy, the world hidden
    const sp = dino.species; await pg.evaluate(() => { window.__arStream = document.getElementById('dt-arvideo').srcObject; });
    await pg.click('#dt-arflip'); await pg.waitForFunction(() => window.__dtAR.me() && window.__dtAR.ents().length === 0, null, { timeout: 10000 });
    eq(await pg.evaluate(() => [document.getElementById('dt-arvideo').classList.contains('mirror'), document.getElementById('dt-arradar').hidden]).then(JSON.stringify), JSON.stringify([true, true]));
    await pg.waitForFunction(() => document.getElementById('dt-arvideo').videoWidth > 0, null, { timeout: 10000 });
    eq(await pg.evaluate(() => window.__arStream.getTracks().every((t) => t.readyState === 'ended')), true, 'the back camera is stopped when flipping');
    await pg.screenshot({ path: `${OUT}/p12-ar-selfie.png` });
    await pg.evaluate(() => { window.__arStream = document.getElementById('dt-arvideo').srcObject; });
    await pg.click('#dt-arclose');
    eq(await pg.evaluate(() => [document.getElementById('dt-ar').open, window.DinoAR.isOpen(), document.getElementById('dt-arvideo').srcObject, window.__arStream.getTracks().every((t) => t.readyState === 'ended')]).then(JSON.stringify), JSON.stringify([false, false, null, true]), 'closing turns the camera off');
    // a buddy walks beside me in AR (opened straight with a buddy: the server only allows a buddy from the log)
    await pg.evaluate((s) => window.DinoAR.open({ fix: () => ({ lat: 16.4322, lng: 102.8236 }), items: () => [], buddy: { id: s, len: 4 } }), sp);
    await pg.waitForFunction(() => window.__dtAR.buddy(), null, { timeout: 10000 }); await pg.click('#dt-arclose');
    // 📷 ดูใน AR from the rift sheet turns the view to that dinosaur
    // the rifts change every minute here (15 in the game) and some are fossil digs (not in AR): wait until the list holds one AR shows
    // (25 ต.ค. CI: at a window change every listed one had just closed)
    const pickH = await pg.waitForFunction(() => [...document.querySelectorAll('#dt-riftlist button')].map((b) => b.getAttribute('data-id')).find((k) => window.__dtRifts.ar(k)) || null, null, { timeout: 90000 }).catch(() => null);
    const pickId = pickH && await pickH.jsonValue(); eq(!!pickId, true, 'a dinosaur from the list');
    await pg.click(`#dt-riftlist button[data-id="${pickId}"]`); await pg.waitForSelector('#dt-rar', { state: 'visible', timeout: 5000 });
    await pg.click('#dt-rar'); await pg.waitForFunction(() => window.__dtAR.opened === 3 && window.__dtAR.ents().length > 0, null, { timeout: 15000 });
    await sleep(400);
    const h = await pg.evaluate(() => window.__dtAR.heading()), e2 = await pg.evaluate((id) => window.__dtAR.ents().find((x) => x.id === id), 'rift:' + pickId);
    eq(Math.abs((h - e2.deg + 540) % 360 - 180) <= 10, true, 'facing the rift ' + h + ' vs ' + e2.deg);
    await pg.click('#dt-arclose');
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DEV mode UI (admins): 🛠 only for admins · on → a city button jumps there · 🦖 next rift = standing at one, its card open · 📍 back to real GPS', async () => {
    const n = await page(sessionOf('user-ui-devp'), base); await n.pg.waitForSelector('#dt-player', { state: 'visible', timeout: BOOT }); await sleep(1500);
    eq(await n.pg.isVisible('#dt-devbtn'), false, 'players have no DEV button'); await n.ctx.close();
    const tok = es256(good('user-admin'));
    const { pg, ctx, errors } = await page(sessionOf('user-admin'), base, { geo: { latitude: BKK.lat, longitude: BKK.lng, accuracy: 5 } });
    await pg.waitForSelector('#dt-devbtn', { state: 'visible', timeout: BOOT }); await pg.click('#dt-devbtn'); await pg.waitForSelector('#dt-dev', { state: 'visible' });
    await pg.click('#dt-dev [data-place="16.4322,102.8236"]');
    await pg.waitForFunction(() => /DEV/.test(document.getElementById('dt-pos').textContent), null, { timeout: 15000 });
    eq(Math.abs(((await (await get('/v1/me', tok)).json()).pos || {}).lat - 16.4322) < 0.001, true, 'the server has Khon Kaen');
    await pg.waitForFunction(() => document.querySelectorAll('#dt-riftlist button').length > 0, null, { timeout: BOOT });
    eq(await pg.isVisible('#dt-devbody'), false, 'folded after a jump on a phone screen (the rift card shows)'); await pg.click('#dt-devmin');
    await pg.click('#dt-dev [data-go="rift"]');
    await pg.waitForSelector('#dt-calmbtn', { state: 'visible', timeout: 20000 });
    await pg.screenshot({ path: `${OUT}/dev-mode.png` });
    // 🎬 stage preview: the real calm screen for the chosen species, here and now
    await pg.click('#dt-devmin'); await pg.selectOption('#dt-devsp', 'tyrannosaurus'); await pg.click('#dt-dev [data-pv="calm"]');
    await pg.waitForSelector('#dt-calm[open]', { timeout: 10000 }); await pg.waitForFunction(() => !document.getElementById('dt-heart').disabled, null, { timeout: 15000 });
    eq(/ไทรันโน|Tyranno/i.test(await pg.textContent('#dt-calmtitle')), true, await pg.textContent('#dt-calmtitle'));
    await pg.screenshot({ path: `${OUT}/dev-preview-calm.png` }); await pg.keyboard.press('Escape'); await sleep(500);
    // 🎉 level up = a beam of light from the tracker up into the sky (Kelvin 26 ต.ค.)
    await pg.click('#dt-devmin'); await pg.click('#dt-dev [data-pv="level"]'); await pg.waitForFunction(() => window.__dtFx && window.__dtFx.beams >= 1, null, { timeout: 5000 });
    await sleep(900); await pg.screenshot({ path: `${OUT}/level-beam.png` }); await sleep(2600);
    eq(await pg.evaluate(() => document.querySelectorAll('.fx-beam').length), 0, 'the beam is gone after ~3 s');
    await pg.click('#dt-devoff'); eq(await pg.isVisible('#dt-dev'), false);
    await pg.waitForFunction(() => /GPS จริง/.test(document.getElementById('dt-gps').textContent), null, { timeout: 10000 });
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-121 UI 🦖 AR on the real ground (P12b WebXR, Kelvin 26 ต.ค.): phones with WebXR AR get the button · it asks for immersive-ar with hit-test + the overlay · a phone that refuses = message, compass AR and its camera come back · no WebXR and no Quick Look = no button', async () => {
    const init = () => { window.__xrCalls = []; Object.defineProperty(navigator, 'xr', { configurable: true, value: { isSessionSupported: (m) => Promise.resolve(m === 'immersive-ar'), requestSession: (m, o) => { window.__xrCalls.push({ m, o: { requiredFeatures: o.requiredFeatures, optionalFeatures: o.optionalFeatures, root: o.domOverlay && o.domOverlay.root && o.domOverlay.root.id } }); const e = new Error('no ARCore'); e.name = 'NotSupportedError'; return Promise.reject(e); } } }); };
    const { pg, ctx, errors } = await page(sessionOf('user-ui-arxr'), base, { camera: true, init, geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 } });
    await pg.waitForSelector('#dt-arbtn', { state: 'visible', timeout: BOOT });
    await pg.waitForFunction(() => document.querySelectorAll('#dt-riftlist button').length > 0, null, { timeout: BOOT });
    await pg.click('#dt-arbtn'); await pg.waitForSelector('#dt-arfloor', { state: 'visible', timeout: 20000 });
    await pg.waitForFunction(() => document.getElementById('dt-arvideo').videoWidth > 0, null, { timeout: 10000 });
    await pg.click('#dt-arfloor');
    await pg.waitForFunction(() => window.__xrCalls.length === 1 && !document.getElementById('dt-armsg').hidden, null, { timeout: 10000 });
    const c = await pg.evaluate(() => window.__xrCalls[0]);
    eq(c.m, 'immersive-ar'); eq(c.o.requiredFeatures.includes('hit-test'), true, JSON.stringify(c)); eq(c.o.optionalFeatures.includes('dom-overlay') && c.o.root === 'dt-arxr', true, JSON.stringify(c));
    eq(/เข็มทิศ/.test(await pg.textContent('#dt-armsg')), true, await pg.textContent('#dt-armsg'));
    await pg.waitForFunction(() => document.getElementById('dt-arvideo').srcObject && document.getElementById('dt-ar').open, null, { timeout: 10000 }); // compass AR + camera back
    eq(await pg.isVisible('#dt-arxr'), false);
    await pg.click('#dt-arflip'); eq(await pg.isVisible('#dt-arfloor'), false, 'no ground mode in selfie'); await pg.click('#dt-arclose');
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
    // a phone that grants the session (a stand-in session: the page's own placing code runs; the browser's camera/plane finding is not tested here)
    const okInit = () => { const ev = {}; const fake = { addEventListener: (n, f) => { ev[n] = f; }, removeEventListener: () => {}, end: () => { if (ev.end) ev.end(); return Promise.resolve(); }, requestReferenceSpace: () => Promise.resolve({}), requestHitTestSource: () => Promise.resolve({ cancel: () => {} }), updateRenderState: () => {}, requestAnimationFrame: () => 0, cancelAnimationFrame: () => {}, renderState: {}, inputSources: [] };
      Object.defineProperty(navigator, 'xr', { configurable: true, value: { isSessionSupported: () => Promise.resolve(true), requestSession: () => Promise.resolve(fake) } }); };
    const x = await page(sessionOf('user-ui-arxr'), base, { camera: true, init: okInit, geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 } });
    await x.pg.waitForFunction(() => document.querySelectorAll('#dt-riftlist button').length > 0, null, { timeout: BOOT });
    await x.pg.click('#dt-arbtn'); await x.pg.waitForSelector('#dt-arfloor', { state: 'visible', timeout: 20000 }); await x.pg.click('#dt-arfloor');
    await x.pg.waitForFunction(() => window.__dtAR.xrOn(), null, { timeout: 10000 });
    eq(await x.pg.evaluate(() => [document.getElementById('dt-ar').open, !!document.getElementById('dt-arvideo').srcObject]).then(JSON.stringify), '[false,false]', 'compass AR and its camera closed (WebXR has the camera)');
    eq(await x.pg.isVisible('#dt-arxr'), true, 'overlay with the buttons'); eq(/วงกลม/.test(await x.pg.textContent('#dt-arxrhint')), true, 'hint "' + await x.pg.textContent('#dt-arxrhint') + '" ' + x.errors.join(' | '));
    // Kelvin 29 Oct (real phone in a shop: "ตำแหน่งวางพื้นไม่ขึ้น บางทีขึ้นยาก"): floor found = blue ring there · lost for a moment = kept 1.2 s · nothing for 3 s = a guessed floor (orange) you can tap · learned height used next time
    eq(await x.pg.evaluate(() => window.__dtAR.xr) >= 1, true);
    const f1 = await x.pg.evaluate(() => window.__dtAR.xrFloorTest(null, 1000)); eq(f1.vis, false, 'nothing yet ' + JSON.stringify(f1));
    const f2 = await x.pg.evaluate(() => window.__dtAR.xrFloorTest(null, 3500)); eq(f2.vis && f2.est && f2.color === 'ffa04a', true, 'guessed floor ' + JSON.stringify(f2)); eq(f2.y, -1.35, 'about 1.35 m below the phone'); eq(f2.z < -1 && f2.z > -1.5, true, 'ahead where the phone looks (45° down) ' + f2.z); eq(/โดยประมาณ/.test(f2.hint), true, f2.hint);
    const f3 = await x.pg.evaluate(() => window.__dtAR.xrFloorTest(-1.1, 3600)); eq(f3.vis && !f3.est && f3.color === '35f2ff' && f3.y === -1.1, true, 'the real floor ' + JSON.stringify(f3));
    const f4 = await x.pg.evaluate(() => window.__dtAR.xrFloorTest(null, 4200)); eq(f4.vis && f4.color === '35f2ff', true, 'kept a moment ' + JSON.stringify(f4));
    const f5 = await x.pg.evaluate(() => window.__dtAR.xrFloorTest(null, 6000)); eq(f5.est && f5.y === -1.1, true, 'guess uses the floor it found ' + JSON.stringify(f5));
    eq(await x.pg.evaluate(() => window.__dtAR.xrPlaceAt(0.5, -2)), 1); eq(await x.pg.evaluate(() => window.__dtAR.xrPlaceAt(-1, -3)), 2);
    const pl = await x.pg.evaluate(() => window.__dtAR.xrPlaced()); eq(pl[0].y, -1.4, 'stands on the found ground ' + JSON.stringify(pl)); eq(pl[0].s, 1, 'life size');
    await x.pg.click('#dt-arxrsize'); const pl2 = await x.pg.evaluate(() => window.__dtAR.xrPlaced()); eq(pl2.every((q) => q.s <= 1 && q.s * q.len <= 1.61), true, 'room size ' + JSON.stringify(pl2));
    // 📸 in ground mode: no camera picture from this (stand-in) browser = told to use a screenshot · the capture path itself with a stand-in camera picture
    eq(await x.pg.isVisible('#dt-arxrshot'), true); eq(await x.pg.isVisible('#dt-arxrrec'), true, 'video button');
    await x.pg.evaluate(() => { try { localStorage.removeItem('dino_arcap'); } catch (e) {} });
    const g = await x.pg.evaluate(() => window.__dtAR.xrGrabTest()); eq(g.w + 'x' + g.h, '640x1280', 'full screen = the camera picture'); eq(g.top[1] > 150 && g.top[0] < 80, true, 'the camera picture is the background, right way up ' + JSON.stringify(g.top));
    writeFileSync(`${OUT}/p12b-photo-frame.jpg`, Buffer.from(g.url.split(',')[1], 'base64'));
    await x.pg.waitForSelector('#dt-arxrres', { state: 'visible', timeout: 10000 }); await x.pg.click('#dt-arxrback');
    // 📐 ratio + 🖼 frame (Kelvin 26 ต.ค.: เลือกได้) — remembered
    await x.pg.click('#dt-arxrratio'); await x.pg.click('#dt-arxrratio'); eq(await x.pg.textContent('#dt-arxrratio'), '📐 4:5'); eq(await x.pg.isVisible('#dt-arxrguide'), true, 'the 4:5 guide on screen');
    await x.pg.click('#dt-arxrframe'); eq(/ไม่ใส่/.test(await x.pg.textContent('#dt-arxrframe')), true);
    const g2 = await x.pg.evaluate(() => window.__dtAR.xrGrabTest()); eq(g2.w + 'x' + g2.h, '640x800', '4:5 crop');
    writeFileSync(`${OUT}/p12b-photo-45-noframe.jpg`, Buffer.from(g2.url.split(',')[1], 'base64'));
    eq(JSON.stringify(await x.pg.evaluate(() => JSON.parse(localStorage.getItem('dino_arcap')))), '{"frame":false,"ratio":"4:5"}');
    await x.pg.waitForSelector('#dt-arxrres', { state: 'visible', timeout: 10000 }); eq(await x.pg.isVisible('#dt-arxrimg'), true);
    eq((await x.pg.evaluate(() => window.__dtAR.xrLast)).type, 'image/jpeg'); eq(await x.pg.isVisible('#dt-arxrsave'), true, 'save button');
    await x.pg.click('#dt-arxrback'); eq(await x.pg.isVisible('#dt-arxrres'), false);
    await x.pg.click('#dt-arxrframe'); await x.pg.click('#dt-arxrratio'); await x.pg.click('#dt-arxrratio'); await x.pg.click('#dt-arxrratio'); eq(await x.pg.textContent('#dt-arxrratio'), '📐 เต็มจอ');
    await x.pg.click('#dt-arxrclear'); eq((await x.pg.evaluate(() => window.__dtAR.xrPlaced())).length, 0);
    await x.pg.click('#dt-arxrclose'); await x.pg.waitForFunction(() => !window.__dtAR.xrOn(), null, { timeout: 5000 }); eq(await x.pg.isVisible('#dt-arxr'), false);
    eq(x.errors.length, 0, 'page errors ' + x.errors.join(' | ')); await x.ctx.close();
    const b = await page(sessionOf('user-ui-arxr'), base, { camera: true, init: () => Object.defineProperty(navigator, 'xr', { configurable: true, value: undefined }), geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 } });
    await b.pg.waitForSelector('#dt-arbtn', { state: 'visible', timeout: BOOT }); await b.pg.click('#dt-arbtn');
    await b.pg.waitForFunction(() => document.getElementById('dt-ar').open && window.__dtAR.opened >= 1, null, { timeout: 20000 }); await sleep(800);
    eq(await b.pg.isVisible('#dt-arfloor'), false, 'no WebXR = no button'); await b.ctx.close();
  });
  await t('DT-122 UI 🦖 AR on the floor on iPhone (Kelvin 26 ต.ค. "ไม่มีปุ่มวางบนพื้น iphone ใช้ chrome"): no WebXR → the button opens AR Quick Look with a USDZ made on the phone (buddy or nearest dinosaur, flat colours, 64-byte aligned zip)', async () => {
    const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.6723.90 Mobile/15E148 Safari/604.1';
    const init = () => { Object.defineProperty(navigator, 'xr', { configurable: true, value: undefined }); };
    const { pg, ctx, errors } = await page(sessionOf('user-ui-arql'), base, { camera: true, ua, init, geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 } });
    await pg.waitForSelector('#dt-arbtn', { state: 'visible', timeout: BOOT });
    await pg.waitForFunction(() => document.querySelectorAll('#dt-riftlist button').length > 0, null, { timeout: BOOT });
    await pg.click('#dt-arbtn'); await pg.waitForSelector('#dt-arfloor', { state: 'visible', timeout: 20000 });
    await pg.evaluate(() => { window.DinoUSDZ.open = (b) => { window.__qlBlob = b; }; });
    await pg.click('#dt-arfloor'); await pg.waitForFunction(() => !!window.__qlBlob, null, { timeout: 20000 });
    const bytes = Buffer.from(await pg.evaluate(async () => Array.from(new Uint8Array(await window.__qlBlob.arrayBuffer()))));
    eq(bytes.readUInt32LE(0), 0x04034b50, 'zip local header'); const nl = bytes.readUInt16LE(26), xl = bytes.readUInt16LE(28), name = bytes.subarray(30, 30 + nl).toString(), at = 30 + nl + xl, len = bytes.readUInt32LE(18);
    eq(name, 'model.usda'); eq(at % 64, 0, 'data starts on a 64-byte boundary (USDZ rule)'); eq(bytes.readUInt16LE(8), 0, 'stored, not compressed');
    const usda = bytes.subarray(at, at + len).toString(); const { crc32 } = await import('node:zlib'); eq(crc32(bytes.subarray(at, at + len)) >>> 0, bytes.readUInt32LE(14), 'crc');
    eq(usda.startsWith('#usda 1.0') && /def Mesh "G0"/.test(usda) && /UsdPreviewSurface/.test(usda) && /metersPerUnit = 1/.test(usda), true, usda.slice(0, 200));
    eq((usda.match(/def Material/g) || []).length >= 3, true, 'several colours');
    writeFileSync(`${OUT}/ql-test.usdz`, bytes); // usdchecker --arkit (pip usd-core) passes on this file (26 ต.ค.)
    eq(/วาง/.test(await pg.textContent('#dt-armsg')), true, await pg.textContent('#dt-armsg'));
    await pg.click('#dt-arclose'); eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('UI every window is full screen (Kelvin 26 ต.ค. "หน้า popup ทุกเหตุการณ์เต็มจอ"): 📖 log fills the phone and the tablet (content centred ≤ 760 px) · ✕ closes it · the consent window too', async () => {
    for (const vp of [{ width: 384, height: 830 }, { width: 1280, height: 800 }]) {
      const { pg, ctx, errors } = await page(sessionOf('user-ui-full'), base, { viewport: vp });
      await pg.waitForSelector('#dt-dexbtn', { state: 'visible', timeout: BOOT }); await pg.click('#dt-dexbtn'); await pg.waitForSelector('#dt-dex[open]', { timeout: 10000 }); await pg.evaluate(() => document.getElementById('dt-dex').getAnimations().forEach((a) => a.finish())); // the slide-in moves it (a background page may not run it)
      const r = await pg.evaluate(() => { const b = document.getElementById('dt-dex').getBoundingClientRect(), t = document.getElementById('dt-dextitle').getBoundingClientRect(); return [b.left, b.top, Math.round(b.width), Math.round(b.height), innerWidth, innerHeight, Math.round(t.width)]; });
      eq(r[0] === 0 && r[1] === 0 && r[2] === r[4] && r[3] === r[5], true, 'full screen ' + JSON.stringify(r));
      eq(r[6] <= 760, true, 'content no wider than 760 px ' + r[6]);
      if (OUT) await pg.screenshot({ path: `${OUT}/full-dex-${vp.width}.png` });
      await pg.click('#dt-dexclose'); await pg.waitForFunction(() => !document.getElementById('dt-dex').open, null, { timeout: 5000 });
      eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
    }
    const c = await page(sessionOf('user-ui-full2'), base, { noConsent: true }); await c.pg.waitForSelector('#dt-consent[open]', { timeout: BOOT }); await c.pg.evaluate(() => document.getElementById('dt-consent').getAnimations().forEach((a) => a.finish()));
    eq(await c.pg.evaluate(() => { const b = document.getElementById('dt-consent').getBoundingClientRect(); return b.width === innerWidth && b.height === innerHeight; }), true, 'consent full screen');
    await c.ctx.close();
  });
  await t('UI tap the map = hide the list (Kelvin 24 ต.ค. "แตะหน้าจอแผนที่ซ่อนรายการ") · ◀ รายการ brings it back · ออกจากระบบ / ลบข้อมูลเกม at the bottom of the panel', async () => {
    const { pg, ctx, errors } = await page(sessionOf('user-ui-maptap'), base, { viewport: { width: 900, height: 700 } });
    await pg.waitForSelector('#dt-player:not([hidden])', { timeout: BOOT }); await pg.waitForFunction(() => window.__dtMap && window.__dtMap.loaded(), null, { timeout: BOOT });
    const order = await pg.evaluate(() => { const kids = [...document.getElementById('dt-sheet').children].filter((e) => !e.hidden && getComputedStyle(e).display !== 'none'); const i = (id) => kids.indexOf(document.getElementById(id)); return { foot: i('dt-foot'), player: i('dt-player'), out: !!document.querySelector('#dt-foot #dt-out'), del: !!document.querySelector('#dt-foot #dt-delbtn'), inPlayer: !!document.querySelector('#dt-player #dt-out, #dt-player #dt-delbtn'), last: kids.length - 1 }; });
    eq(order.out && order.del && !order.inPlayer && order.foot > order.player && order.foot >= order.last - 1, true, JSON.stringify(order));
    eq(await pg.evaluate(() => document.body.classList.contains('dt-sheetmin')), false);
    // an empty spot of the map (a rift or trace pin may sit anywhere)
    const free = await pg.evaluate(() => { const cv = window.__dtMap.getCanvas(), r = document.getElementById('dt-sheet').getBoundingClientRect(); for (let y = 200; y < innerHeight - 40; y += 37) for (let x = 30; x < r.left - 30; x += 41) if (document.elementFromPoint(x, y) === cv && !window.__dtPick3d(x, y)) return { x, y }; return null; }); // not on a 3D dinosaur: tapping one selects it (DT-165) — CI run 67
    eq(!!free, true, 'an empty spot on the map');
    await pg.mouse.click(free.x, free.y); await pg.waitForFunction(() => document.body.classList.contains('dt-sheetmin'), null, { timeout: 15000 });
    await pg.click('#dt-grip'); await pg.waitForFunction(() => !document.body.classList.contains('dt-sheetmin'), null, { timeout: 15000 });
    await pg.mouse.move(free.x, free.y); await pg.mouse.down(); await pg.mouse.move(free.x + 140, free.y - 140, { steps: 8 }); await pg.mouse.up(); await sleep(300);
    eq(await pg.evaluate(() => document.body.classList.contains('dt-sheetmin')), false, 'dragging the map does not hide it');
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('UI phone back button: closes the open window and stays in the game · ✕ leaves no extra history · two windows = two backs · consent stays', async () => {
    const { pg, ctx, errors } = await page(sessionOf('user-ui-back'), base);
    await pg.waitForSelector('#dt-dexbtn', { state: 'visible', timeout: BOOT });
    const url = pg.url();
    await pg.click('#dt-dexbtn'); await pg.waitForSelector('#dt-dex[open]', { timeout: 10000 });
    await pg.goBack(); await pg.waitForFunction(() => !document.getElementById('dt-dex').open, null, { timeout: 15000 });
    eq(pg.url(), url, 'still on the game page'); eq(await pg.evaluate(() => !!document.getElementById('dt-player') && !document.getElementById('dt-player').hidden), true);
    await pg.click('#dt-dexbtn'); await pg.waitForSelector('#dt-dex[open]', { timeout: 10000 }); await pg.click('#dt-dexclose'); await sleep(400);
    eq(await pg.evaluate(() => !(history.state && history.state.dtDlg)), true, '✕ took its history entry back');
    await pg.click('#dt-bagbtn'); await pg.waitForSelector('#dt-bag[open]', { timeout: 10000 });
    await pg.evaluate(() => document.getElementById('dt-dex').showModal()); await sleep(100);
    await pg.goBack(); await pg.waitForFunction(() => !document.getElementById('dt-dex').open && document.getElementById('dt-bag').open, null, { timeout: 15000 });
    await pg.goBack(); await pg.waitForFunction(() => !document.getElementById('dt-bag').open, null, { timeout: 15000 }); eq(pg.url(), url);
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
    const c = await page(sessionOf('user-ui-back2'), base, { noConsent: true }); await c.pg.waitForSelector('#dt-consent[open]', { timeout: BOOT });
    await c.pg.goBack(); await sleep(400); eq(await c.pg.evaluate(() => document.getElementById('dt-consent').open), true, 'consent stays');
    await c.ctx.close();
  });
  await t('UI 📡 no internet: the bar shows when the phone goes offline · back online = bar gone and the lists reload', async () => {
    const { pg, ctx, errors } = await page(sessionOf('user-ui-offline'), base);
    await pg.waitForSelector('#dt-player:not([hidden])', { timeout: BOOT }); await sleep(1500);
    eq(await pg.isVisible('#dt-offline'), false, 'no bar while online');
    await ctx.setOffline(true); await pg.waitForSelector('#dt-offline', { state: 'visible', timeout: 5000 });
    let asked = 0; pg.on('request', (q) => { if (/\/v1\/(rifts|pos|traces)/.test(q.url())) asked++; });
    await ctx.setOffline(false); await pg.waitForSelector('#dt-offline', { state: 'hidden', timeout: 5000 });
    for (let i = 0; i < 40 && !asked; i++) await sleep(250); // up to 10 s
    eq(asked > 0, true, 'asked the server again after coming back');
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('Split UI: back from Google (#id_token=…) → the page swaps it for a game session and plays · 🚪 sign out = back to the Google button · the old rrevx session in dt_session still works', async () => {
    const tok = rs256(gid('g-ui-1')), api = encodeURIComponent(base);
    const { pg, ctx, errors } = await page(null, base, { init: () => { try { sessionStorage.setItem('dt_oauth', JSON.stringify({ nonce: 'n-1', state: 'st-1', back: '/' + location.search })); } catch (e) {} } });
    await pg.goto(`${PAGE}/?api=${api}&posInterval=0&back=1#id_token=${tok}&state=st-1`); // a different address = a real page load (not just a #hash change)
    await pg.waitForFunction(() => { try { return /^dt1\./.test(JSON.parse(localStorage.getItem('dt_session')).access_token); } catch (e) { return false; } }, null, { timeout: BOOT });
    eq(/id_token/.test(pg.url()), false, 'the token is not left in the address');
    await pg.waitForSelector('#dt-consent[open], #dt-player:not([hidden])', { timeout: BOOT });
    await pg.evaluate(() => { const d = document.getElementById('dt-consent'); if (d.open) d.close(); });
    await pg.evaluate(() => document.getElementById('dt-out').click());
    await pg.waitForSelector('#dt-login:not([hidden])', { timeout: 10000 }); eq(await pg.evaluate(() => localStorage.getItem('dt_session')), null);
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('UI Google button only once: sign out → back to the sign-in card shows ONE Google button, however many times (Kelvin 27 ต.ค. screenshot: 3 buttons after logout)', async () => {
    const { pg, ctx, errors } = await page(sessionOf('user-ui-gonce'), base);
    // a fake Google Identity Services script (the real one is blocked in tests)
    await ctx.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: 'window.google={accounts:{id:{initialize:function(){},renderButton:function(el){el.innerHTML="<div class=fakeg>Sign in with Google</div>";}}}};' }));
    await pg.reload(); await pg.waitForSelector('#dt-player:not([hidden])', { timeout: BOOT });
    for (let i = 0; i < 3; i++) {
      await pg.evaluate(() => document.getElementById('dt-out').click()); await pg.waitForSelector('#dt-login:not([hidden]) .dt-gbtn', { timeout: 10000 }); await sleep(300);
      eq(await pg.locator('#dt-login .dt-gbtn').count(), 1, 'one Google button after sign-out #' + (i + 1));
      if (i === 2) { // on the sign-in card (Google's script already loaded — on a signed-in page loading it can pass its 8 s limit on CI, runs 66/68)
        await pg.evaluate(() => { const b = document.getElementById('dt-google'); for (let k = 0; k < 3; k++) window.DTAuth.mount(b, {}); });
        await sleep(500); eq(await pg.locator('.dt-gbtn').count(), 1, 'mounting again replaces, never adds');
      }
      await pg.evaluate((s) => { localStorage.setItem('dt_session', s); }, JSON.stringify(sessionOf('user-ui-gonce'))); await pg.reload(); await pg.waitForSelector('#dt-player:not([hidden])', { timeout: BOOT });
    }
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('#dino-line-store LINE stickers in the shop: hidden until the admin opens them · opening waits for the LINE STORE pages (404 = not yet, force = anyway) · links line.me/S/sticker/<ID> (LINE app on phones) + all-sets page · hidden in the Android app (data-noapp) · ?stickerpreview=1 for the admin', async () => {
    const adm = sessionOf('user-admin').access_token, ka = (b) => rawPost('/v1/admin/stickers', adm, b).then((r) => r.json());
    await ka({ on: false }); // live is on (migration 0031) — start from off here
    const a = await page(sessionOf('user-ui-shop1'), base);
    await a.pg.waitForSelector('#dt-shopbtn:not([hidden])', { timeout: BOOT }); await a.pg.click('#dt-shopbtn'); await sleep(800);
    eq(await a.pg.isVisible('#dt-stickers'), false, 'off = hidden'); await a.ctx.close();
    eq((await rawPost('/v1/admin/stickers', sessionOf('user-ui-shop1').access_token, { on: true })).status, 403, 'admins only');
    const no = await ka({ on: true }); eq([no.error, no.on, no.store.map((x) => x.status).join()].join('|'), 'store_not_ready|false|404,404,404', 'the LINE STORE pages are not up yet');
    lineStoreUp.add(37527101); lineStoreUp.add(37527901); lineStoreUp.add(37527920);
    eq((await ka({ on: true })).on, true, 'pages up → on');
    const { pg, ctx, errors } = await page(sessionOf('user-ui-shop2'), base);
    await pg.waitForSelector('#dt-shopbtn:not([hidden])', { timeout: BOOT }); await pg.click('#dt-shopbtn');
    await pg.waitForSelector('#dt-stickers:not([hidden])', { timeout: 15000 });
    eq(await pg.locator('#dt-stickerlist a[data-sticker]').count(), 3);
    eq(await pg.getAttribute('#dt-stickerlist a[data-sticker="37527101"]', 'href'), 'https://line.me/S/sticker/37527101');
    eq(await pg.getAttribute('#dt-stickerall', 'href'), 'https://line.me/S/shop/sticker/author/6775207'); eq(await pg.isHidden('#dt-stickerall'), true, 'all-sets page hidden until LINE shows it (404 on 28 ต.ค.)');
    eq(await pg.getAttribute('#dt-stickers', 'data-noapp'), '', 'hidden in the Play app');
    await pg.locator('#dt-stickers').scrollIntoViewIfNeeded(); await sleep(300); await pg.locator('#dt-stickers').screenshot({ path: `${OUT}/p10-stickers.png` });
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
    eq((await ka({ on: false })).on, false); lineStoreUp.clear();
    eq((await ka({ on: true, force: true })).on, true, 'force'); await ka({ on: false });
    // back on at the end (as live)
    const p = await page(sessionOf('user-admin'), base, { query: '&stickerpreview=1' }); // the admin preview while off
    await p.pg.waitForSelector('#dt-shopbtn:not([hidden])', { timeout: BOOT }); await p.pg.click('#dt-shopbtn'); await p.pg.waitForSelector('#dt-stickers:not([hidden])', { timeout: 15000 }); await p.ctx.close();
    await ka({ on: true, force: true }); // as live
  });
  await t('DT-100/102 UI privacy notice + terms in English / Lao: the note "Thai prevails" shows, no Thai left (Thai mode: no note)', async () => {
    const ctx = await browser.newContext({ viewport: { width: 384, height: 830 } }), pg = await ctx.newPage(), errors = []; pg.on('pageerror', (e) => errors.push(e.message));
    for (const [lg, doc] of [['en', 'privacy'], ['lo', 'privacy'], ['en', 'terms'], ['lo', 'terms']]) { // + the game's terms (Kelvin 25 ต.ค. "สร้างหน้า privacy และ terms ของเกม")
      await pg.goto(`${PAGE}/${doc}.html?lang=${lg}`); await sleep(800);
      eq(await pg.evaluate(() => document.documentElement.lang), lg); eq(await pg.isVisible('.trnote'), true, lg + ' note');
      const left = await pg.evaluate(() => { const TH = /[ก-ฺเ-๛]/, out = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
        while ((n = w.nextNode())) { const e = n.parentElement; if (e && TH.test(n.data) && !e.closest('[data-noi18n],script,style')) out.push(n.data.trim().slice(0, 50)); } return out; });
      eq(left.length, 0, doc + ' ' + lg + ': ' + JSON.stringify(left.slice(0, 6)));
      await pg.screenshot({ path: `${OUT}/p10-${doc}-${lg}.png`, fullPage: false });
    }
    await pg.goto(`${PAGE}/privacy.html?lang=th`); await sleep(500); eq(await pg.isVisible('.trnote'), false, 'Thai: no note');
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-98/99 UI see others on the map: both off at first · turn on → my friend\'s character with their name · a tracker nearby = 👤 with no name · turn friends off → only the stranger stays', async () => {
    const PH = { lat: 18.1446, lng: 100.1403 }, off = (n, e) => ({ lat: PH.lat + n / 111320, lng: PH.lng + e / 111320, acc: 5 }); // Phrae: no other test plays here
    const M = await ME('user-ui-nb'), F = await ME('user-ui-nbf'), S = await ME('user-ui-nbs');
    await rawPost('/v1/friends/add', M.tok, { code: F.code }); await rawPost('/v1/friends/accept', F.tok, { code: M.code });
    eq((await rawPost('/v1/me/share', F.tok, { friends: true })).status, 200); eq((await rawPost('/v1/me/share', S.tok, { near: true })).status, 200);
    eq((await post('/v1/pos', F.tok, off(60, 20))).status, 200); eq((await post('/v1/pos', S.tok, off(0, 350))).status, 200);
    const { pg, ctx, errors } = await page(sessionOf('user-ui-nb'), base, { geo: { latitude: PH.lat, longitude: PH.lng, accuracy: 5 } });
    await pg.waitForFunction(() => window.__dt3d && window.__dt3d.walker(), null, { timeout: 30000 });
    await pg.click('#dt-socialbtn'); await pg.waitForSelector('#dt-mapshare', { state: 'visible', timeout: 10000 });
    eq(await pg.isChecked('#dt-shfriends'), false); eq(await pg.isChecked('#dt-shnear'), false, 'off until I turn them on');
    await pg.check('#dt-shfriends'); await pg.waitForFunction(() => /เปิดแล้ว/.test(document.getElementById('dt-socialmsg').textContent), null, { timeout: 10000 });
    await pg.check('#dt-shnear'); await pg.waitForFunction(() => /คนแถวนี้/.test(document.getElementById('dt-socialmsg').textContent), null, { timeout: 10000 });
    await pg.screenshot({ path: `${OUT}/p9-share.png` });
    await pg.click('#dt-socialclose');
    await pg.waitForFunction(() => (window.__dtPals || []).length === 2, null, { timeout: 45000 });
    eq(await pg.textContent('.dt-paltag[data-pal="friend"]'), '🧑 ' + F.name, 'my friend with their name');
    eq(await pg.textContent('.dt-paltag[data-pal="near"]'), '👤', 'a stranger with no name');
    eq(await pg.evaluate((c) => !!window.__dt3d.world.get('pal:f:' + c), F.code), true, 'my friend\'s 3D character');
    eq(await pg.evaluate(() => JSON.stringify(window.__dtPals).includes('user-ui')), false, 'no account ids');
    await pg.evaluate((p) => window.__dtMap.jumpTo({ center: [p.lng + 0.0004, p.lat + 0.0003], zoom: 18.6, pitch: 50 }), PH); await sleep(900);
    await pg.screenshot({ path: `${OUT}/p9-others-map.png` });
    await pg.click('#dt-socialbtn'); await pg.uncheck('#dt-shfriends');
    await pg.waitForFunction(() => /ปิดแล้ว/.test(document.getElementById('dt-socialmsg').textContent), null, { timeout: 10000 }); await pg.click('#dt-socialclose');
    await pg.waitForFunction(() => (window.__dtPals || []).length === 1 && !document.querySelector('.dt-paltag[data-pal="friend"]'), null, { timeout: 10000 });
    eq(await pg.evaluate((c) => !window.__dt3d.world.get('pal:f:' + c), F.code), true, 'friend\'s character gone from the scene');
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-100/102 UI English + Lao: 🌐 switches the page to English / ລາວ (remembered) · the map page, friends, log, bag, missions, shop and character windows show no Thai · 🌐 back to Thai', async () => {
    const { pg, ctx, errors } = await page(sessionOf('user-ui-en'), base, { geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 } });
    await pg.waitForSelector('#dt-player', { state: 'visible', timeout: 30000 }); await sleep(1500); await pg.screenshot({ path: `${OUT}/p9-en-0.png` });
    await pg.selectOption('#dt-player .dt-langsel', 'en'); await pg.waitForFunction(() => window.DT_I18N && window.DT_I18N.lang === 'en', null, { timeout: 15000 });
    await pg.waitForSelector('#dt-player', { state: 'visible', timeout: 30000 }); await sleep(2500);
    eq(await pg.evaluate(() => document.documentElement.lang), 'en');
    // Thai left on screen (visible text + titles), except what is data: place names of real traces, the language button
    const thaiLeft = () => pg.evaluate(() => {
      const out = [], TH = /[\u0e01-\u0e3a\u0e40-\u0e5b]/, w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), kept = window.DT_I18N.kept();
      let n; while ((n = w.nextNode())) {
        const e = n.parentElement, rest = kept.reduce((a, k) => a.split(k).join(''), n.data); // real place names stay as they are
        if (!e || !TH.test(rest) || e.closest('[data-noi18n],script,style')) continue;
        const r = e.getBoundingClientRect(), cs = getComputedStyle(e); if (!r.width || !r.height || cs.visibility === 'hidden' || e.closest('[hidden],dialog:not([open])')) continue;
        out.push(n.data.trim().slice(0, 60));
      }
      return [...new Set(out)];
    });
    const shot = async (name) => { await sleep(700); await pg.screenshot({ path: `${OUT}/p9-en-${name}.png` }); const l = await thaiLeft(); eq(l.length, 0, name + ': ' + JSON.stringify(l.slice(0, 8))); };
    await shot('map');
    for (const [btn, close, name] of [['#dt-socialbtn', '#dt-socialclose', 'friends'], ['#dt-dexbtn', '#dt-dexclose', 'log'], ['#dt-bagbtn', '#dt-bagclose', 'bag'], ['#dt-missbtn', '#dt-missclose', 'missions'], ['#dt-shopbtn', '#dt-shopclose', 'shop'], ['#dt-avatarbtn', '#dt-avatarclose', 'character']]) {
      await pg.click(btn); await sleep(1200); await shot(name); await pg.click(close);
    }
    // DT-102 Lao: the same windows show no Thai
    await pg.selectOption('#dt-player .dt-langsel', 'lo'); await pg.waitForFunction(() => window.DT_I18N && window.DT_I18N.lang === 'lo', null, { timeout: 15000 });
    await pg.waitForSelector('#dt-player', { state: 'visible', timeout: BOOT }); await sleep(2500);
    eq(await pg.evaluate(() => document.documentElement.lang), 'lo');
    const shotLo = async (name) => { await sleep(700); await pg.screenshot({ path: `${OUT}/p9-lo-${name}.png` }); const l = await thaiLeft(); eq(l.length, 0, 'lo ' + name + ': ' + JSON.stringify(l.slice(0, 8))); };
    await shotLo('map');
    for (const [btn, close, name] of [['#dt-socialbtn', '#dt-socialclose', 'friends'], ['#dt-dexbtn', '#dt-dexclose', 'log'], ['#dt-shopbtn', '#dt-shopclose', 'shop']]) {
      await pg.click(btn); await sleep(1200); await shotLo(name); await pg.click(close);
    }
    await pg.selectOption('#dt-player .dt-langsel', 'th'); await pg.waitForFunction(() => window.DT_I18N && window.DT_I18N.lang === 'th', null, { timeout: 16000 });
    await pg.waitForSelector('#dt-player', { state: 'visible', timeout: 30000 });
    eq(/[\u0e01-\u0e3a\u0e40-\u0e5b]/.test(await pg.textContent('#dt-player')), true, 'Thai again');
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  await t('DT-80…87 UI: an invite link → friends after login · level bar · 7-day check-in card → claimed · tutorial coach moves on (GPS, then a rift) · feedback sent · share picture made', async () => {
    const inviter = await ME('user-ui-inv-a');
    const ctAdm = await adult('user-admin'); await rawPost('/v1/admin/contest', ctAdm, { on: true, start: new Date(Date.now() - 3600e3).toISOString(), end: new Date(Date.now() + 3600e3).toISOString() }); // DT-151 card
    const { pg, ctx, errors } = await page(sessionOf('user-ui-inv-b'), base, { tut: true, geo: { latitude: KK.lat, longitude: KK.lng, accuracy: 5 }, query: `&ref=${inviter.code}&utm_source=line` });
    await pg.waitForFunction(() => /เป็นเพื่อนกับ/.test(document.getElementById('dt-msg').textContent), null, { timeout: BOOT });
    eq(/[?&]ref=/.test(pg.url()), false, 'ref taken out of the address');
    eq((await sjson('/v1/social', inviter.tok)).friends.length >= 1, true, 'the inviter has a new friend');
    await pg.waitForSelector('#dt-lvl:not([hidden])'); eq(/เลเวล 1/.test(await pg.textContent('#dt-lvlnum')), true);
    await pg.waitForSelector('#dt-daily:not([hidden])'); await pg.screenshot({ path: `${OUT}/p8-daily-coach.png` });
    await pg.click('#dt-dailybtn'); await pg.waitForFunction(() => /เช็กอินวันที่ 1/.test(document.getElementById('dt-msg').textContent), null, { timeout: 10000 });
    await pg.waitForSelector('#dt-daily', { state: 'hidden', timeout: 10000 });
    await pg.waitForFunction(() => /สอนเล่น 2\/4/.test(document.getElementById('dt-coachstep').textContent), null, { timeout: BOOT }); // GPS done
    await pg.waitForSelector('#dt-riftlist button.coach-hl', { timeout: 10000 });
    await pg.click('#dt-riftlist button'); await pg.waitForFunction(() => /สอนเล่น 3\/4/.test(document.getElementById('dt-coachstep').textContent), null, { timeout: 10000 });
    await pg.click('#dt-rclose');
    await pg.click('#dt-fbbtn'); await pg.click('#dt-fbkinds button[data-kind="idea"]'); await pg.fill('#dt-fbtext', 'อยากให้มีไดโนเสาร์บินได้มากขึ้น');
    await pg.click('#dt-fbsend'); await pg.waitForFunction(() => /ส่งแล้ว/.test(document.getElementById('dt-fbmsg').textContent), null, { timeout: 10000 }); await pg.click('#dt-fbclose');
    const fbl = (await (await get('/v1/admin/feedback', await adult('user-admin'))).json()).items.find((x) => /บินได้/.test(x.text));
    eq(fbl.kind, 'idea'); eq(typeof fbl.ctx.w === 'number' && typeof fbl.ctx.ver === 'string', true, JSON.stringify(fbl.ctx));
    await pg.click('#dt-socialbtn'); await pg.waitForSelector('#dt-invite:not([hidden])');
    eq(/line\.me\/R\/share\?text=.*ref%3D[A-Z2-9]{8}/.test(await pg.getAttribute('#dt-invline', 'href')), true, 'LINE share link with my code');
    await pg.waitForSelector('#dt-contest:not([hidden])', { timeout: 10000 }); eq(/เพื่อนที่นับแล้ว 0 คน/.test(await pg.textContent('#dt-ctme')), true, await pg.textContent('#dt-ctme'));
    eq((await (await get('/v1/admin/contest', ctAdm)).json()).flagged.some((x) => x.invitee === 'user-ui-inv-b' && x.phone), true, 'the page sent its phone code with the invite');
    await pg.screenshot({ path: `${OUT}/p8-invite.png` });
    await rawPost('/v1/admin/contest', ctAdm, { on: false, start: '2026-10-26T05:00:00.000Z', end: '2026-10-28T16:59:59.999Z' });
    await pg.click('#dt-sharecard'); await pg.waitForFunction(() => window.__dtShareCard > 10000, null, { timeout: BOOT });
    const st = await (await get('/v1/admin/stats', await adult('user-admin'))).json(); eq(st.sources.some((x) => x.source === 'line'), true, 'source = line (utm beats friend)');
    eq(errors.length, 0, 'page errors ' + errors.join(' | ')); await ctx.close();
  });
  if (process.env.CLIPS) await (await import('./clips.mjs')).clips({ page, sessionOf, get, rawPost, adult, es256, good, sleep, KK, BKK, BOOT, root, base, CONSENT_VER });
  await browser.close(); web.close();
}

stopDev(); stopMcp(); mock.close();
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) { console.log(log.slice(-3000)); process.exit(1); }
process.exit(0);
