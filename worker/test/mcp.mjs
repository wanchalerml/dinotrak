// MCP-4 (#mcp-all-dino): the Worker dinotrak-mcp (mcp/) under wrangler dev, in front of the game API under test.
// Called from run.mjs: mcpApiTests() after the API tests, mcpUiTest() inside the browser block.
// MCP-0 checks: metadata · 401 + WWW-Authenticate · DCR / token / revoke / refresh reuse · Origin · authz (A never B) ·
// rate 60/min · e2e with the MCP SDK client (initialize → tools/list → every tool) · no token in any log · bundle size.
import { spawn, execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { rmSync } from 'node:fs';
import { join } from 'node:path';

export const MCP_PORT = 8821;
const M = `http://127.0.0.1:${MCP_PORT}`;
let dev = null, mlog = '';
const secrets = new Set(); // every token / code a test saw: none may appear in a log

export async function startMcp({ root, base, PAGE }) {
  rmSync(join(root, 'mcp', '.wrangler'), { recursive: true, force: true });
  dev = spawn('npx', ['wrangler', 'dev', '--local', '-c', 'mcp/wrangler.toml', '--port', String(MCP_PORT), '--inspector-port', '9341',
    '--var', `API_ORIGIN:${base}`, '--var', `ISSUER:${M}`, '--var', `CONSENT_URL:${PAGE}/connect.html`, '--var', 'REGISTER_PER_MIN:1000'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], detached: true, env: { ...process.env, CI: '1' } });
  dev.stdout.on('data', (d) => { mlog += d; }); dev.stderr.on('data', (d) => { mlog += d; });
  for (let i = 0; ; i++) {
    try { if ((await fetch(`${M}/health`)).ok) break; } catch {}
    if (i > 120) { console.error(mlog); throw new Error('dinotrak-mcp wrangler dev did not start'); }
    await new Promise((r) => setTimeout(r, 500));
  }
}
export const stopMcp = () => { if (dev) try { process.kill(-dev.pid, 'SIGTERM'); } catch {} };

const pkce = () => { const v = randomBytes(32).toString('base64url'); return { verifier: v, challenge: createHash('sha256').update(v).digest('base64url') }; };
const form = (o) => ({ method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o).toString() });
const mcpPost = (body, token, extra = {}) => fetch(`${M}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extra }, body: JSON.stringify(body) });
const callTool = (name, args, token, id = 1) => mcpPost({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } }, token);
const keep = (o) => { for (const k of ['access_token', 'refresh_token', 'code']) if (o?.[k]) secrets.add(o[k]); return o; };

export async function mcpApiTests({ t, eq, get, rawPost, adult, base, root, PAGE, KK, log }) {
  const sql = (c) => execFileSync('npx', ['wrangler', 'd1', 'execute', 'rrevx-dino', '--local', '--command', c], { cwd: root, stdio: 'ignore', env: { ...process.env, CI: '1' } });
  const REDIRECT = 'http://localhost:9/cb';
  const register = async (body = { client_name: 'Claude', redirect_uris: [REDIRECT] }) => fetch(`${M}/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  /** the whole flow for one tracker: register → /authorize → consent (game session) → /token */
  async function connect(sub, band = '20p') {
    const game = await adult(sub, band);
    const c = await (await register()).json(); const p = pkce(), state = 'st-' + sub;
    const q = new URLSearchParams({ response_type: 'code', client_id: c.client_id, redirect_uri: REDIRECT, code_challenge: p.challenge, code_challenge_method: 'S256', state, scope: 'read', resource: `${M}/mcp` });
    const a = await fetch(`${M}/authorize?${q}`, { redirect: 'manual' }); eq(a.status, 302, 'authorize → consent page');
    eq(a.headers.get('location').startsWith(`${PAGE}/connect.html?`), true, a.headers.get('location'));
    const r = await rawPost('/v1/mcp/authorize', game, { client_id: c.client_id, redirect_uri: REDIRECT, code_challenge: p.challenge, code_challenge_method: 'S256', state, scope: 'read', resource: `${M}/mcp` });
    return { game, client: c.client_id, p, state, r, j: await r.json() };
  }
  async function tokens(sub) {
    const x = await connect(sub); eq(x.r.status, 200, JSON.stringify(x.j));
    const back = new URL(x.j.redirect), code = back.searchParams.get('code'); secrets.add(code);
    const tk = keep(await (await fetch(`${M}/token`, form({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, client_id: x.client, code_verifier: x.p.verifier, resource: `${M}/mcp` }))).json());
    return { ...x, code, ...tk };
  }

  await t('MCP-4 metadata RFC 9728 / 8414 + health', async () => {
    for (const path of ['/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource/mcp']) {
      const j = await (await fetch(M + path)).json(); eq(j.resource, `${M}/mcp`); eq(j.authorization_servers[0], M); eq(j.scopes_supported.join(), 'read');
    }
    const as = await (await fetch(`${M}/.well-known/oauth-authorization-server`)).json();
    eq(as.issuer, M); eq(as.code_challenge_methods_supported.join(), 'S256'); eq(as.registration_endpoint, `${M}/register`);
    eq(as.token_endpoint_auth_methods_supported.join(), 'none'); eq(as.authorization_response_iss_parameter_supported, true);
    eq((await (await fetch(`${M}/health`)).json()).service, 'dinotrak-mcp');
    eq((await fetch(`${M}/mcp`)).status, 405, 'GET /mcp (no SSE stream)');
  });

  await t('MCP-4 switch off by default: /mcp 503 · /register 503 · /authorize 503 page · the game API answers disabled', async () => {
    const r = await mcpPost({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } });
    eq(r.status, 503); eq((await register()).status, 503);
    eq((await fetch(`${M}/authorize?client_id=x&redirect_uri=${encodeURIComponent(REDIRECT)}`)).status, 503);
    eq((await (await rawPost('/v1/mcp/call', null, { tool: 'leaderboard', args: {} })).json()).error, 'disabled');
    // the admin switch (Kelvin) — then on for the rest of the tests
    const adm = await adult('user-admin');
    eq((await rawPost('/v1/admin/mcp', await adult('user-mcp-notadmin'), { enabled: true })).status, 403);
    eq((await (await rawPost('/v1/admin/mcp', adm, { enabled: true })).json()).enabled, true);
  });

  await t('MCP-4 Origin: other sites 403 on /mcp · claude.ai allowed with CORS · discovery open to any origin', async () => {
    const init = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } };
    eq((await mcpPost(init, null, { Origin: 'https://evil.example' })).status, 403);
    const ok = await mcpPost(init, null, { Origin: 'https://claude.ai' }); eq(ok.status, 200); eq(ok.headers.get('access-control-allow-origin'), 'https://claude.ai');
    const pre = await fetch(`${M}/mcp`, { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } }); eq(pre.headers.get('access-control-allow-origin'), null);
    eq((await fetch(`${M}/.well-known/oauth-authorization-server`, { headers: { Origin: 'https://evil.example' } })).headers.get('access-control-allow-origin'), '*');
  });

  await t('MCP-4 public tools without login: leaderboard (no names under 20, no u10) · events · zones_near (district level) · my_progress → 401 + WWW-Authenticate', async () => {
    const wk = Math.floor((Date.now() + 7 * 3_600_000 + 3 * 86_400_000) / (7 * 86_400_000));
    await adult('user-lb-adult'); await adult('user-lb-teen', '10_19'); await adult('user-lb-kid', 'u10');
    sql(`insert or replace into weekly (week, player_id, xp, walk_m, band) values (${wk}, 'user-lb-adult', 99000, 0, 5), (${wk}, 'user-lb-teen', 98000, 0, 5), (${wk}, 'user-lb-kid', 99500, 0, 5); update players set name = 'ไดโนทดสอบ 01' where id = 'user-lb-adult'; update players set name = 'วัยรุ่นทดสอบ 02' where id = 'user-lb-teen'`);
    const lb = await (await callTool('leaderboard', { band: 5 })).json(); const b5 = lb.result.structuredContent.bands[0];
    eq(lb.result.isError, false); eq(b5.top.some((r) => r.week_xp === 99500), false, 'u10 not in the league');
    eq(b5.top.find((r) => r.week_xp === 99000)?.name, 'ไดโนทดสอบ 01'); const teen = b5.top.find((r) => r.week_xp === 98000); eq(teen.name, null, 'no name under 20'); eq(teen.name_hidden, true);
    eq(JSON.stringify(lb).includes('user-lb'), false, 'no player ids');
    const all = (await (await callTool('leaderboard', {})).json()).result.structuredContent; eq(all.bands.length, 5);
    eq((await (await callTool('leaderboard', { band: 9 })).json()).result.isError, true, 'band 9 = tool error');
    const now = Date.now();
    sql(`insert into dino_days (name, lat, lng, radius_m, starts_at, ends_at, rare_mult, rift_mult, active, created_at) values ('วันไดโนทดสอบ MCP', ${KK.lat}, ${KK.lng}, 300, ${now - 3_600_000}, ${now + 3_600_000}, 3, 1, 1, '2026-12-01')`);
    const ev = (await (await callTool('events', {})).json()).result.structuredContent;
    eq(typeof ev.era_event.title, 'string'); eq(ev.dino_days.some((d) => d.name === 'วันไดโนทดสอบ MCP' && d.live), true, JSON.stringify(ev.dino_days));
    const z = (await (await callTool('zones_near', { lat: KK.lat + 0.001234, lng: KK.lng })).json()).result.structuredContent;
    eq(z.area.center.lat, Math.round((KK.lat + 0.001234) * 100) / 100, 'rounded to ~1 km'); eq(z.habitats.reduce((a, h) => a + h.percent, 0) >= 98, true);
    eq(z.dino_days_within_20km.some((d) => d.name === 'วันไดโนทดสอบ MCP'), true); eq(/player|tracker_id|"pos"/.test(JSON.stringify(z)), false, 'nothing about trackers');
    eq((await (await callTool('zones_near', { lat: 999, lng: 0 })).json()).result.isError, true);
    sql("update dino_days set active = 0 where name = 'วันไดโนทดสอบ MCP'"); // later page tests (DT-100 English) must not see it
    const me = await callTool('my_progress', {}); eq(me.status, 401);
    eq(/^Bearer resource_metadata=".*\/\.well-known\/oauth-protected-resource", scope="read"$/.test(me.headers.get('www-authenticate')), true, me.headers.get('www-authenticate'));
    const bad = await callTool('leaderboard', {}, 'dtm_at_nope'); eq(bad.status, 401); eq(/error="invalid_token"/.test(bad.headers.get('www-authenticate')), true);
    const shop = await (await callTool('buy_amber', {})).json(); eq(shop.error.code, -32602); eq(/only in the game/.test(shop.error.message), true, 'no shop: "do it in the game"');
  });

  await t('MCP-4 DCR: only claude.ai / claude.com / localhost redirects · public clients only', async () => {
    eq((await register({ client_name: 'x', redirect_uris: ['https://evil.example/cb'] })).status, 400);
    eq((await register({ client_name: 'x', redirect_uris: ['http://claude.ai/cb'] })).status, 400, 'http (not localhost)');
    eq((await register({ client_name: 'x', redirect_uris: [REDIRECT], token_endpoint_auth_method: 'client_secret_basic' })).status, 400);
    const ok = await register({ client_name: 'Claude', redirect_uris: ['https://claude.ai/api/mcp/auth_callback'] }); eq(ok.status, 201);
    const j = await ok.json(); eq(/^dtc_/.test(j.client_id), true); eq(j.token_endpoint_auth_method, 'none'); eq('client_secret' in j, false);
    // an unknown client or an unregistered redirect: an error page, never a redirect
    const a = await fetch(`${M}/authorize?response_type=code&client_id=${j.client_id}&redirect_uri=${encodeURIComponent('https://evil.example/cb')}&code_challenge=x&code_challenge_method=S256`, { redirect: 'manual' });
    eq(a.status, 400); eq(a.headers.get('location'), null);
    const p = await fetch(`${M}/authorize?response_type=code&client_id=${j.client_id}&redirect_uri=${encodeURIComponent('https://claude.ai/api/mcp/auth_callback')}&state=s1`, { redirect: 'manual' });
    eq(p.status, 302); const back = new URL(p.headers.get('location')); eq(back.searchParams.get('error'), 'invalid_request', 'no PKCE'); eq(back.searchParams.get('iss'), M);
  });

  await t('MCP-4 consent: under 10 and 10–19 refused · adult → code + state + iss · PKCE · a code used twice revokes its grant', async () => {
    eq((await connect('user-mcp-kid', 'u10')).j.error, 'age_not_allowed');
    eq((await connect('user-mcp-teen', '10_19')).j.error, 'age_not_allowed');
    const x = await connect('user-mcp-a'); eq(x.r.status, 200);
    const back = new URL(x.j.redirect), code = back.searchParams.get('code'); secrets.add(code);
    eq(back.origin + back.pathname, REDIRECT); eq(back.searchParams.get('state'), x.state); eq(back.searchParams.get('iss'), M);
    const deny = await rawPost('/v1/mcp/authorize', x.game, { client_id: x.client, redirect_uri: REDIRECT, code_challenge: x.p.challenge, code_challenge_method: 'S256', state: 'd', deny: true });
    eq(new URL((await deny.json()).redirect).searchParams.get('error'), 'access_denied');
    eq((await rawPost('/v1/mcp/authorize', null, { client_id: x.client, redirect_uri: REDIRECT })).status, 401, 'consent needs the game session');
    const tok = (o) => fetch(`${M}/token`, form({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, client_id: x.client, ...o }));
    eq((await (await tok({ code_verifier: pkce().verifier })).json()).error, 'invalid_grant', 'wrong verifier');
    const good = keep(await (await tok({ code_verifier: x.p.verifier })).json());
    eq(good.token_type, 'Bearer'); eq(good.expires_in, 3600); eq(/^dtm_at_/.test(good.access_token), true); eq(/^dtm_rt_/.test(good.refresh_token), true);
    eq((await callTool('my_progress', {}, good.access_token)).status, 200);
    eq((await (await tok({ code_verifier: x.p.verifier })).json()).error, 'invalid_grant', 'code reused');
    eq((await callTool('my_progress', {}, good.access_token)).status, 401, 'reuse revoked the grant');
  });

  await t('MCP-4 refresh: rotated · the old one used again revokes the whole grant', async () => {
    const x = await tokens('user-mcp-r');
    const r1 = keep(await (await fetch(`${M}/token`, form({ grant_type: 'refresh_token', refresh_token: x.refresh_token, client_id: x.client }))).json());
    eq(typeof r1.access_token, 'string'); eq(r1.refresh_token !== x.refresh_token, true);
    eq((await callTool('my_progress', {}, r1.access_token)).status, 200);
    const again = await fetch(`${M}/token`, form({ grant_type: 'refresh_token', refresh_token: x.refresh_token, client_id: x.client })); eq(again.status, 400); eq((await again.json()).error, 'invalid_grant');
    eq((await callTool('my_progress', {}, r1.access_token)).status, 401, 'grant revoked');
    eq((await (await fetch(`${M}/token`, form({ grant_type: 'refresh_token', refresh_token: r1.refresh_token }))).json()).error, 'invalid_grant');
    eq((await (await fetch(`${M}/token`, form({ grant_type: 'password' }))).json()).error, 'unsupported_grant_type');
  });

  await t('MCP-4 revoke (RFC 7009) + the page "การเชื่อมต่อ AI": list and revoke my own only', async () => {
    const x = await tokens('user-mcp-v');
    eq((await fetch(`${M}/revoke`, form({ token: x.access_token }))).status, 200);
    eq((await callTool('my_progress', {}, x.access_token)).status, 401);
    eq((await fetch(`${M}/revoke`, form({ token: 'dtm_rt_unknown' }))).status, 200, 'unknown token: still 200');
    const y = await tokens('user-mcp-v');
    const list = await (await get('/v1/mcp/grants', y.game)).json(); eq(list.grants.length, 1, 'the revoked one is gone'); eq(list.grants[0].name, 'Claude');
    const other = await adult('user-mcp-w');
    eq((await rawPost('/v1/mcp/grants/revoke', other, { id: list.grants[0].id })).status, 404, 'not someone else\'s');
    eq((await rawPost('/v1/mcp/grants/revoke', y.game, { id: list.grants[0].id })).status, 200);
    eq((await callTool('my_progress', {}, y.access_token)).status, 401);
    eq((await (await get('/v1/mcp/grants', y.game)).json()).grants.length, 0);
  });

  await t('MCP-4 authz: my_progress is only ever the connected tracker (no argument can name another) · no amber/purchases/positions', async () => {
    const A = await tokens('user-mcp-pa'), B = await tokens('user-mcp-pb');
    await rawPost('/v1/test/captures', A.game, { species: 'psittacosaurus', from: 900, to: 902 });
    await rawPost('/v1/test/xp', A.game, { n: 5000 });
    const a = (await (await callTool('my_progress', {}, A.access_token)).json()).result.structuredContent;
    const b = (await (await callTool('my_progress', {}, B.access_token)).json()).result.structuredContent;
    eq(a.dinosaurs.species_caught >= 1, true); eq(b.dinosaurs.species_caught, 0); eq(a.level > b.level, true);
    const pb = await (await get('/v1/me', B.game)).json();
    const sneaky = await (await callTool('my_progress', { player_id: pb.player.id }, A.access_token)).json();
    eq(sneaky.result.isError, true, 'extra arguments refused');
    const s = JSON.stringify(a); eq(/gems|amber|อำพัน|purchase|"pos"|"lat"|friend_code|email/.test(s), false, s);
  });

  await t('MCP-4 rate: 60 calls a minute per connection → 429 + Retry-After', async () => {
    const x = await tokens('user-mcp-rate');
    for (let i = 0; i < 60; i++) eq((await callTool('leaderboard', { band: 1 }, x.access_token, i)).status, 200, 'call ' + i);
    const r = await callTool('leaderboard', { band: 1 }, x.access_token, 61); eq(r.status, 429); eq(r.headers.get('retry-after'), '60');
  });

  await t('MCP-4 e2e: MCP SDK client (Streamable HTTP) initialize → tools/list → every tool, read-only', async () => {
    const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
    const { StreamableHTTPClientTransport } = await import('@modelcontextprotocol/sdk/client/streamableHttp.js');
    const x = await tokens('user-mcp-sdk');
    const client = new Client({ name: 'dino-e2e', version: '1.0.0' });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${M}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${x.access_token}` } } }));
    eq(client.getServerVersion().name, 'dinotrak');
    const { tools } = await client.listTools();
    eq(tools.map((t) => t.name).sort().join(), 'events,leaderboard,my_progress,zones_near');
    eq(tools.every((t) => t.annotations?.readOnlyHint === true && t.annotations?.destructiveHint === false), true, 'all read-only');
    const args = { leaderboard: {}, events: {}, zones_near: { lat: KK.lat, lng: KK.lng }, my_progress: {} };
    for (const tl of tools) { const r = await client.callTool({ name: tl.name, arguments: args[tl.name] }); eq(r.isError, false, tl.name + ' ' + JSON.stringify(r).slice(0, 200)); eq(typeof r.structuredContent, 'object'); }
    await client.close();
    // without a token: the public tools work through the SDK too
    const anon = new Client({ name: 'dino-e2e-anon', version: '1.0.0' });
    await anon.connect(new StreamableHTTPClientTransport(new URL(`${M}/mcp`)));
    eq((await anon.callTool({ name: 'events', arguments: {} })).isError, false); await anon.close();
  });

  await t('MCP-4 delete-me (DT-44) also removes AI connections', async () => {
    const x = await tokens('user-mcp-del');
    eq((await rawPost('/v1/me/delete', x.game, { confirm: 'ลบ' })).status, 200);
    eq((await callTool('my_progress', {}, x.access_token)).status, 401);
  });

  await t('MCP-4 no token, code or answer in the logs (game API + dinotrak-mcp)', async () => {
    await new Promise((r) => setTimeout(r, 1000));
    eq(secrets.size > 10, true, 'saw tokens');
    const logs = log() + mlog;
    for (const s of secrets) if (logs.includes(s)) throw new Error('a secret is in the log: ' + s.slice(0, 10) + '…');
    eq(/ไดโนทดสอบ 01|วันไดโนทดสอบ MCP/.test(mlog), false, 'no answers in the MCP log');
    eq(/"mcp":"tools\/call","tool":"leaderboard","outcome":"ok"/.test(mlog), true, 'method + tool + outcome are logged');
  });

  await t('MCP-4 bundle: wrangler deploy --dry-run (Workers Free size)', async () => {
    const out = join(root, '.wrangler', 'mcp-dist'); rmSync(out, { recursive: true, force: true });
    const txt = execFileSync('npx', ['wrangler', 'deploy', '--dry-run', '-c', 'mcp/wrangler.toml', '--outdir', out], { cwd: root, encoding: 'utf8', env: { ...process.env, CI: '1' } });
    const kib = /Total Upload: ([\d.]+) KiB \/ gzip: ([\d.]+) KiB/.exec(txt); if (!kib) throw new Error(txt.slice(-500));
    console.log('     dinotrak-mcp bundle', kib[1], 'KiB / gzip', kib[2], 'KiB');
    eq(+kib[2] < 100, true, 'gzip under 100 KiB (Free limit 3 MiB)');
  });
}

export async function mcpUiTest({ t, eq, browser, PAGE, base, rawPost, adult, sessionOf }) {
  await t('MCP-4 UI consent page: name as text, allow → back to the client with a code; list + revoke on "การเชื่อมต่อ AI"', async () => {
    const sess = sessionOf('user-mcp-ui'); await adult('user-mcp-ui');
    const REDIRECT = 'http://localhost:9/cb', p = pkce();
    const c = await (await fetch(`${M}/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_name: '<img src=x onerror=alert(1)>Claude', redirect_uris: [REDIRECT] }) })).json();
    const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript((v) => localStorage.setItem('dt_session', v), JSON.stringify(sess));
    let landed = null; await ctx.route('http://localhost:9/**', (r) => { landed = r.request().url(); r.fulfill({ body: 'ok' }); });
    const pg = await ctx.newPage(); const errors = []; pg.on('pageerror', (e) => errors.push(e.message));
    const a = await fetch(`${M}/authorize?${new URLSearchParams({ response_type: 'code', client_id: c.client_id, redirect_uri: REDIRECT, code_challenge: p.challenge, code_challenge_method: 'S256', state: 'ui1' })}`, { redirect: 'manual' });
    const to = new URL(a.headers.get('location')); to.searchParams.set('api', base);
    await pg.goto(to.toString()); await pg.waitForSelector('#cn-ask:not([hidden])', { timeout: 15000 });
    eq(await pg.textContent('#cn-name'), '<img src=x onerror=alert(1)>Claude', 'shown as text'); eq(await pg.textContent('#cn-host'), 'localhost:9');
    eq(await pg.evaluate(() => document.documentElement.scrollWidth <= 360), true, 'no sideways scroll at 360');
    eq((await pg.$eval('#cn-allow', (b) => b.getBoundingClientRect().height)) >= 44, true, '44 px button');
    await pg.click('#cn-allow'); for (let i = 0; i < 50 && !landed; i++) await pg.waitForTimeout(200);
    const back = new URL(landed); eq(back.searchParams.get('state'), 'ui1'); eq(/^dtm_c_/.test(back.searchParams.get('code')), true);
    secrets.add(back.searchParams.get('code'));
    const tk = keep(await (await fetch(`${M}/token`, form({ grant_type: 'authorization_code', code: back.searchParams.get('code'), redirect_uri: REDIRECT, client_id: c.client_id, code_verifier: p.verifier }))).json());
    eq(typeof tk.access_token, 'string');
    const pg2 = await ctx.newPage(); await pg2.goto(`${PAGE}/connect.html?api=${encodeURIComponent(base)}`);
    await pg2.waitForSelector('#cn-list .grant', { timeout: 15000 }); eq(/Claude/.test(await pg2.textContent('#cn-list')), true);
    await pg2.click('#cn-list .grant button'); await pg2.waitForFunction(() => !document.querySelector('#cn-list .grant'), null, { timeout: 10000 });
    eq((await callTool('my_progress', {}, tk.access_token)).status, 401, 'revoked from the page');
    eq(errors.length, 0, errors.join(' | ')); await ctx.close();
  });
}
