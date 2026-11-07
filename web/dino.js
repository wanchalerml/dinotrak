/* DinoTrak P6 — จอเครื่องตามรอย: แผนที่ (maps.rrevx.com ชุดเดียวกับ Ride) + GPS + รอยแยก + ฝึกไดโน/ขุด + ร่องรอยโบราณ + กระเป๋า/ไข่ + สวนไดโน · ภาพการ์ตูนจาก art.js
   ข้อมูลเกมทั้งหมดอยู่ที่ dino-api (Cloudflare) · หน้านี้ไม่อ่าน/เขียนตารางใน Supabase (ใช้แค่ล็อกอิน) · สเปก docs/SPEC.md DT-05, DT-10–12, DT-20–28, DT-30–35, DT-40–46, DT-50–54, DT-60–66
   เซิร์ฟเวอร์เป็นคนตัดสินว่าตำแหน่งเชื่อได้ไหม (เร็วเกิน = teleport, ถี่เกิน, สัญญาณอ่อน) หน้านี้แค่รายงานและแสดงผล */
(function () {
  'use strict';
  var API = 'https://dino-api.rrevx.com';
  var POS_INTERVAL = 10000, POS_MIN_MOVE = 10; // DT-11: ส่งไม่เกิน 1 ครั้ง/10 วิ และเมื่อขยับเกิน 10 ม.
  // ทดสอบในเครื่องเท่านั้น: ?api=http://127.0.0.1:8797&posInterval=0
  var TEST = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  if (TEST) {
    var q = new URLSearchParams(location.search);
    // sessionStorage: coming back from the (fake) Stripe page keeps the test API
    try { if (q.get('api')) sessionStorage.setItem('dt_api', q.get('api')); API = sessionStorage.getItem('dt_api') || API; } catch (e) { if (q.get('api')) API = q.get('api'); }
    if (q.get('posInterval') != null) POS_INTERVAL = +q.get('posInterval') || 0;
  }

  // แผนที่: ของเราก่อน (PMTiles บน R2 ชุดเดียวกับ Ride, origin เดียวกัน) → OpenFreeMap → raster OSM (ทุกแบบต้องมี WebGL)
  var STYLES = ['https://maps.rrevx.com/style.json', 'https://tiles.openfreemap.org/styles/liberty'];
  var RASTER = { version: 8, sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors' } }, layers: [{ id: 'osm', type: 'raster', source: 'osm' }] };
  var LIB = {
    css: ['link', 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css', 'sha384-MinO0mNliZ3vwppuPOUnGa+iq619pfMhLVUXfC4LHwSCvF9H+6P/KO4Q7qBOYV5V'],
    js: ['script', 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js', 'sha384-SYKAG6cglRMN0RVvhNeBY0r3FYKNOJtznwA0v7B5Vp9tr31xAHsZC0DqkQ/pZDmj'],
    pmtiles: ['script', '/vendor/pmtiles-4.5.0.js'] // ไฟล์เดียวกับ Ride (BSD-3-Clause)
  };
  var HOME = { lng: 100.5612, lat: 13.8163 }; // ห้าแยกลาดพร้าว (soft launch, Kelvin Q7 24 ต.ค.) จนกว่าจะได้ GPS
  // สีธีม "จอเครื่อง DinoTrak" ทับสไตล์ Liberty: กระดาษสมุดภาคสนาม น้ำสีรอยแยก พืชเขียวหม่น
  var THEME = { background: '#ece6d6', water: '#86c3c9', landcover_wood: '#b4c9a3', landcover_grass: '#cbd8b4', park: '#bfd2a9', landuse_residential: '#e4ddcc', building: '#d6cdb8', landcover_sand: '#e8dcb8', landcover_wetland: '#bfd3c3', landuse_pitch: '#c6d6b0', landuse_cemetery: '#cfd6c0', landuse_hospital: '#e7d6cf', landuse_school: '#e6dcc5' };
  // ธีมฮาโลวีน (html.hw · index.html <head>): แผนที่โทนฤดูใบไม้ร่วงตอนพลบค่ำ แต่ยังสว่างพออ่านกลางแดด
  if (document.documentElement.classList.contains('hw')) THEME = { background: '#e9dcc6', water: '#7f9fbd', landcover_wood: '#c9a46b', landcover_grass: '#d8c38f', park: '#cfae78', landuse_residential: '#e2d2bd', building: '#cdb8a6', landcover_sand: '#e6d2ad', landcover_wetland: '#b9b6a6', landuse_pitch: '#d3bc88', landuse_cemetery: '#b9a7b6', landuse_hospital: '#e3cfc8', landuse_school: '#e2cfb1' };

  var $ = function (id) { var e = document.getElementById(id); if (!e) $.miss = id; return e; }; // #dino-ads-fix: the id it last could not find goes with a "null" error
  var msg = function (t, err) { $('dt-msg').textContent = t || ''; $('dt-msg').classList.toggle('err', !!err); $('dt-retry').hidden = !err; };
  var stat = function (id, text, cls) { var el = $(id); el.textContent = text; el.className = cls || ''; };
  var ERR = { login_required: 'กรุณาเข้าสู่ระบบอีกครั้ง', login_check_unavailable: 'ตรวจการเข้าสู่ระบบไม่ได้ชั่วคราว ลองใหม่อีกครั้ง', server_error: 'เซิร์ฟเวอร์เกมขัดข้อง ลองใหม่ภายหลัง' };

  // DT-52: หนึ่งครั้งที่เปิดหน้า = 1 session (นับ crash-free) · แอปไหน: แอป Play ของ rrevx (pwa.js) / ติดตั้งจากเบราว์เซอร์ / เว็บ
  var SID = (function () { try { return crypto.randomUUID(); } catch (e) { return 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); } })();
  var STANDALONE = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  var APP = window.rrevApp || (STANDALONE ? 'pwa' : 'web');
  // ข้อผิดพลาดที่หน้าเว็บไม่ได้จับ → ส่งข้อความ + ไฟล์:บรรทัด (ไม่มีตำแหน่ง ไม่มี URL เต็ม) ไม่เกิน 5 ครั้งต่อการเปิดหน้า
  var sentErr = {}, nErr = 0;
  function report(m, src) {
    m = String(m || '').slice(0, 300); if (!m || sentErr[m] || nErr >= 5) return;
    sentErr[m] = 1; nErr++;
    try { fetch(API + '/v1/client-error', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sid: SID, app: APP, msg: m, src: src || '' }), keepalive: true }).catch(function () {}); } catch (e) {}
  }
  // "Script error." = สคริปต์ข้ามโดเมนที่ไม่ใช่ของเกม (ปุ่ม Google / แอปแชทฉีดโค้ดเอง) เบราว์เซอร์ซ่อนรายละเอียด → ส่งพร้อมบอกว่าเปิดในแอปไหน (หน้าตัวเลขไม่นับเป็นข้อผิดพลาดของเกม)
  window.addEventListener('error', function (e) {
    if (!e || !e.message) return; var x = /^Script error\.?$/.test(e.message) && !e.filename, nul = / of null/.test(e.message) && $.miss;
    report(x ? 'Script error. (' + ((navigator.userAgent.match(/FBAN|FBAV|Instagram|Line\/|TikTok|MicroMessenger|GSA/) || ['browser'])[0]) + ')' : e.message + (nul ? ' #' + $.miss + (window.__dtBooted ? '' : ' (boot)') : ''), x ? '' : (e.filename || '') + ':' + (e.lineno || 0) + ':' + (e.colno || 0));
    // #dino-ads-fix (31 ต.ค.: "Cannot read properties of null (reading 'addEventListener')" 8 ครั้ง จากโฆษณา TikTok): แอปบางตัวเก็บหน้าเว็บเก่าไว้
    // แต่โหลดสคริปต์ใหม่ → ปุ่มใหม่ไม่มีในหน้าเก่า → เกมหยุดตั้งแต่เริ่ม · ล้มตอนเริ่มเพราะหาปุ่มไม่เจอ = โหลดหน้าใหม่จากเซิร์ฟเวอร์ 1 ครั้ง (?fresh=)
    if (nul && !window.__dtBooted) { var k = 'dt_fresh'; try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1'); } catch (er) { return; } var u = new URL(location.href); u.searchParams.set('fresh', Date.now().toString(36)); setTimeout(function () { location.replace(u.href); }, 300); }
  });
  window.addEventListener('unhandledrejection', function (e) { var r = e && e.reason; report('unhandled: ' + (r && (r.message || r.code) || String(r))); });

  // แผนด่วน 25 ต.ค. ผู้เข้าชมก่อนเข้าสู่ระบบ (หน้าตัวเลข): เปิดหน้า → กดเริ่ม → เข้าสู่ระบบ → ยินยอม → จบการสอน · แต่ละขั้นส่งครั้งเดียวต่อวัน
  // ไม่มีคุกกี้ ไม่มีรหัสผู้เล่น · เซิร์ฟเวอร์นับคนไม่ซ้ำด้วย hash (IP + เบราว์เซอร์ + เกลือรายวันที่ทิ้งทุกวัน) ไม่เก็บ IP
  // ที่อยู่ตอนเปิดหน้า (ก่อนลบ ref/utm ออก): ปุ่ม "เปิดใน Safari/Chrome" ในแอปแชทต้องพา ref + utm ไปด้วย (ที่เก็บในเครื่องของแอปแชทไม่ตามไป)
  var URL0 = location.href;
  var V0 = (function () {
    var o = {}; try {
      var q = new URLSearchParams(location.search); o.source = q.get('utm_source') || ''; o.campaign = q.get('utm_campaign') || ''; o.ref = !!q.get('ref'); o.landing = location.pathname; if (q.get('utm_medium') === 'paid') o.medium = 'paid'; if (q.get('iab')) o.iab = q.get('iab');
      var r = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : ''; if (r && r !== location.hostname) o.refdom = r;
    } catch (e) {} return o;
  })();
  window.DT_TRACK = function (step) {
    if (TEST && !/[?&]track=1/.test(location.search)) return;
    var day = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10), k = 'dino_v_' + step;
    try { if (localStorage.getItem(k) === day) return; localStorage.setItem(k, day); } catch (e) {}
    var b = { step: step }; Object.keys(V0).forEach(function (x) { b[x] = V0[x]; });
    try { fetch(API + '/v1/visit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b), keepalive: true }).catch(function () {}); } catch (e) {}
  };
  // #dino-tiktok-play (Kelvin 28 ต.ค.: คนเปิดจาก TikTok แทบไม่มีใครกด "เล่นเลย"): นับ "เปิดหน้า" เมื่อหน้าขึ้นจอจริงเท่านั้น
  // แอปแบบ TikTok โหลดหน้าโฆษณาไว้ล่วงหน้าตอนโฆษณาเลื่อนผ่าน (ยังไม่มีใครเห็น) → เดิมนับเป็นผู้เข้าชมที่ไม่กดอะไรเลย
  // + ready = เห็นปุ่ม "เล่นเลย" บนจอแล้ว (หน้าโหลดเสร็จจริงในแอปนั้น) · stay = ยังอยู่บนหน้า 15 วิ (แยก "ปิดทันที" จาก "อยู่แต่ไม่กด")
  function onScreen() { return document.visibilityState !== 'hidden' && !document.prerendering; }
  function seenOpen() {
    if (seenOpen.done || !onScreen()) return; seenOpen.done = 1; DT_TRACK('open');
    setTimeout(function () { if (onScreen()) DT_TRACK('stay'); }, 15000);
  }
  seenOpen(); document.addEventListener('visibilitychange', seenOpen); window.addEventListener('pageshow', seenOpen); document.addEventListener('prerenderingchange', seenOpen);
  function seenPlay(n) {
    if (seenPlay.done || loggedIn) return; var b = $('dt-demo'), r = b && !$('dt-login').hidden ? b.getBoundingClientRect() : null;
    if (r && r.height && r.top < innerHeight && r.bottom > 0 && onScreen()) { seenPlay.done = 1; DT_TRACK('ready'); return; }
    if ((n || 0) < 60) setTimeout(function () { seenPlay((n || 0) + 1); }, 1000);
  }

  var sb = null;
  try { sb = window.DTAuth.client(API); } catch (e) { sb = null; } // gauth.js: Google ตรง ไม่ใช้ Supabase (หน้าตาเหมือน supabase.auth)
  if (sb) sb.auth.onAuthStateChange(function (ev, e) { if (ev === 'SIGN_IN_ERROR') msg('เข้าสู่ระบบไม่สำเร็จ ลองใหม่อีกครั้ง', true); });

  function api(path, token, body) {
    // DEV ฉากตัวอย่างด่าน: รอยแยกจำลอง "pv:<mode>:<species>" → เซิร์ฟเวอร์ตัดสินจริงแต่ไม่บันทึก (แอดมินเท่านั้น)
    var pvm = body && typeof body.rift === 'string' && body.rift.indexOf('pv:') === 0 && /^\/v1\/rifts\/(start|finish)$/.exec(path);
    if (pvm) { var pp = body.rift.split(':'); path = '/v1/dev/preview/' + pvm[1]; body = pvm[1] === 'start' ? { mode: pp[1], species: pp[2] } : { attempt: body.attempt, taps: body.taps }; }
    var opt = { headers: { 'x-dt-sid': SID, 'x-dt-app': APP } };
    if (token) opt.headers.Authorization = 'Bearer ' + token;
    if (body) { opt.method = 'POST'; opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    return fetch(API + path, opt).then(function (r) {
      netOk();
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || 'http_' + r.status); e.code = j.error; e.body = j; throw e; } return j; });
    }, function (e) { netFail(); throw e; }); // ส่งไม่ถึงเซิร์ฟเวอร์เลย (ไม่มีเน็ต) ≠ เซิร์ฟเวอร์ตอบว่าผิด
  }
  // 📡 เน็ตหลุด: เครื่องบอกว่าออฟไลน์ หรือเรียกเซิร์ฟเวอร์ไม่ถึงติดกัน 2 ครั้ง = แถบบนจอ · กลับมาแล้ว = ซ่อนแถบ + โหลดรายการใหม่ + ส่งตำแหน่งล่าสุด
  var net = { fails: 0, down: false };
  function netShow(on) {
    if (on === net.down) return; net.down = on; var b = $('dt-offline'); if (b) b.hidden = !on;
    if (!on && loggedIn) { if (gps.last) sendPos(gps.last, true); else { refreshRifts(true); refreshTraces(true); } }
  }
  function netOk() { net.fails = 0; if (navigator.onLine !== false) netShow(false); }
  function netFail() { if (++net.fails >= 2 || navigator.onLine === false) netShow(true); }
  window.addEventListener('offline', function () { netShow(true); });
  window.addEventListener('online', function () { net.fails = 0; netShow(false); });
  function token() { return sb ? sb.auth.getSession().then(function (r) { return r.data && r.data.session ? r.data.session.access_token : null; }) : Promise.resolve(null); }

  // ── ล็อกอิน / ผู้เล่น (P0) ──
  var loggedIn = false, consentOk = false, CONSENT_VER = null;
  function health() {
    api('/v1/health').then(function (j) { stat('dt-health', j.ok ? 'พร้อม' : 'ไม่พร้อม', j.ok ? 'ok' : 'err'); })
      .catch(function () { stat('dt-health', 'ยังเชื่อมต่อไม่ได้', 'err'); });
  }
  function showLogin() {
    if (window.DinoSky) DinoSky.set({ wx: null });
    loggedIn = false; consentOk = false; $('dt-beta').hidden = true; $('dt-sheet').classList.remove('min'); document.body.classList.remove('dt-sheetmin'); $('dt-player').hidden = true; $('dt-login').hidden = false; msg('');
    $('dt-dexbtn').hidden = true; $('dt-arbtn').hidden = true; if (window.DinoAR) DinoAR.close(); $('dt-bagbtn').hidden = true; $('dt-shopbtn').hidden = true; $('dt-socialbtn').hidden = true; $('dt-arenabtn').hidden = true; if ($('dt-arena').open) $('dt-arena').close(); $('dt-stations').hidden = true; $('dt-near').hidden = true; $('dt-traces').hidden = true; $('dt-rift').hidden = true; rf.sel = null; rf.list = []; rf.done = {}; drawRifts([]); tr.list = []; drawTraces([]);
    stat('dt-pos', 'เข้าสู่ระบบเพื่อบันทึกรอย', 'warn');
    w3.id = ''; w3.avatar = null; nb.share = { friends: false, near: false }; palsDraw([]); if (w3.world) { w3.world.remove('me'); w3.world.remove('buddy'); } w3.walker = null; w3.buddy = null;
    iaBar(); DEMO.want = true; demoMarker(); desktopQr(); seenPlay();
    if (window.__dtEarlyTap) { window.__dtEarlyTap = 0; $('dt-demo').classList.remove('dt-wait'); setTimeout(demo, 0); } // #dino-ads-fix: แตะ "เล่นเลย" ก่อนสคริปต์โหลดเสร็จ = เล่นเลยเมื่อพร้อม
    if (gps.watch == null) stat('dt-gps', 'เปิดหลังเข้าสู่ระบบ', ''); $('dt-or').hidden = inApp(); clipBox(true);
    var b = $('dt-google');
    if (inApp()) { inAppBox(); return; } // แอปแชท: แถบบนสุด + อีเมล + เปิดใน Chrome/Safari (Google ไม่ให้ล็อกอินในแอป)
    // ปุ่มของ Google เอง (gauth.js): หน้าขออนุญาตขึ้นชื่อ DinoTrak · โหลดไม่ได้ = ปุ่มเดิมพาไปหน้า Google แล้วกลับมา
    // #dino-android-login: แตะปุ่ม Google (gtap) / ปุ่มของ Google โหลดไม่ได้ (nogis) แยกในหน้าตัวเลข → รู้ว่าติดขั้นไหน
    if (window.DTAuth) window.DTAuth.mount(b, { onTap: function () { DT_TRACK('gtap'); }, onSlow: function () { b.setAttribute('data-gfail', '1'); emailUi(); }, onFallback: function (why) { DT_TRACK('nogis'); report('gis: ' + why + ' · ' + uaHint()); b.setAttribute('data-gfail', '1'); emailUi(); }, onStuck: function () { DT_TRACK('gstuck'); b.setAttribute('data-gfail', '1'); emailUi(); b.textContent = 'ไม่ขึ้นหน้า Google? แตะเข้าสู่ระบบอีกวิธี'; b.hidden = false; }, onStart: function () { DT_TRACK('start'); msg('กำลังเข้าสู่ระบบ…'); }, onError: function (m) { msg(m, true); } });
    pioneersLeft();
    // ย้ายโดเมนหลักเป็น dinotrak.com (Kelvin 25 ต.ค. 23:09): ล็อกอินเก็บแยกตามโดเมน → คนที่เคยเล่นที่ .app ต้องเข้าสู่ระบบใหม่ 1 ครั้ง (บัญชี Google เดิม = ผู้เล่นเดิม)
    $('dt-moved').hidden = !/(^|\.)dinotrak\.com$/.test(location.hostname) || Date.now() > Date.parse('2026-12-31T17:00:00Z');
  }
  // DT-121 เหรียญแทร็กเกอร์ผู้บุกเบิก: 1,000 คนแรกที่ยินยอม (ไม่ขาย ไม่มีผลต่อการเล่น) · ตัวนับที่เหลือบนหน้าแรก
  function pioneersLeft() {
    api('/v1/pioneers').then(function (j) {
      var e = $('dt-pioleft'); e.hidden = false;
      e.textContent = j.left > 0 ? '🏅 เหรียญ "แทร็กเกอร์ผู้บุกเบิก" เหลืออีก ' + j.left.toLocaleString('th-TH') + ' จาก ' + j.cap.toLocaleString('th-TH') + ' เหรียญ · ให้ ' + j.cap.toLocaleString('th-TH') + ' คนแรกที่เริ่มเล่น' : '🏅 เหรียญผู้บุกเบิกครบ ' + j.cap.toLocaleString('th-TH') + ' คนแล้ว ขอบคุณทุกคน!';
    }).catch(function () {});
  }
  function pioBadge(n) { var b = $('dt-piobadge'); b.hidden = !n; if (n) { b.textContent = '🏅 ผู้บุกเบิก #' + n; b.title = 'แทร็กเกอร์ผู้บุกเบิก 1,000 คนแรก'; } }
  // เปิดจากเบราว์เซอร์ในแอปแชท (Messenger/Facebook/IG/LINE/TikTok หรือ Android WebView) → ปุ่มเปิดใน Chrome / Safari + คัดลอกลิงก์
  // #dino-ads-fix (31 ต.ค.: คนจากโฆษณา TikTok ไม่ถูกนับว่าอยู่ในแอป ปุ่ม Google ล้ม 78/164): + ชื่อแอป TikTok แบบอื่น (trill_/aweme/ByteLocale/TTWebView)
  // + ลายเซ็น WebView ของ Android ("Version/4.0 Chrome/") เว้นแต่เป็นเบราว์เซอร์จริงที่ใส่ไว้เหมือนกัน (Samsung/Mi/Huawei/…)
  var TT_RE = /TikTok|musical_ly|BytedanceWebview|trill_|aweme|ByteLocale|ByteFullLocale|TTWebView/i;
  var WV_RE = /; wv\)|Android.*Version\/[\d.]+ (Mobile )?Chrome\//i, REAL_RE = /SamsungBrowser|MiuiBrowser|HuaweiBrowser|HeyTapBrowser|VivoBrowser|UCBrowser|OPR\/|Opera|EdgA|YaBrowser|Firefox|DuckDuckGo|Brave/i;
  var IN_APP = (/FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|\bLine\//i.test(navigator.userAgent) || TT_RE.test(navigator.userAgent) || (WV_RE.test(navigator.userAgent) && !REAL_RE.test(navigator.userAgent))) && !window.rrevApp;
  function inApp() { return IN_APP && !/[?&]gis=1/.test(location.search); }
  function isIos() { return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  // ลิงก์ไปเปิดใน Chrome/Safari · ชนะโหมดตัวอย่างแล้ว = ใส่ dw=1 ให้ Chrome รู้ว่ามีตัวรอเก็บเข้าสวนไดโน (ที่เก็บของแอปแชทกับ Chrome แยกกัน)
  var APPNAME = /\bLine\//i.test(navigator.userAgent) ? 'line' : /FBAN|FBAV|FB_IAB|FBIOS|Messenger/i.test(navigator.userAgent) ? 'facebook' : /Instagram/i.test(navigator.userAgent) ? 'instagram' : TT_RE.test(navigator.userAgent) ? 'tiktok' : 'other';
  // DT-166: utm/ref stay · iab=<app> says "came out of an in-app browser" (/stats) · no utm_source yet = the app's name
  function linkOut(demoWon) { var u = new URL(URL0), q = u.searchParams; q.delete('inapp'); q.delete('openExternalBrowser'); if (!q.get('iab')) q.set('iab', APPNAME); if (!q.get('utm_source')) q.set('utm_source', APPNAME); if (demoWon || wonDemo()) q.set('dw', '1'); return u; }
  // #dino-inapp-keep (Kelvin 27 ต.ค. มือถือจริง: ชนะตัวอย่างใน Messenger → เปิด Chrome → ล็อกอินแล้ว "ไม่เข้าสวนไดโน"):
  // ปุ่ม "เปิด Chrome" บนแถบเหลือง/การ์ดสร้างลิงก์ไว้ก่อนชนะ (ไม่มี dw=1) → ชนะแล้ว (จำไว้ในเครื่อง) = ทุกลิงก์ออกไปมี dw=1 · สร้างลิงก์ใหม่ตอนกด
  function wonDemo() { try { return !!localStorage.getItem('dino_demo'); } catch (e) { return false; } }
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('#dt-iago, #dt-openchrome, #dt-opensafari, #dt-iahchrome, #dt-iahsafari, #dt-keepchrome'), h = a && a.getAttribute('href') || '';
    if (!/^(intent|googlechromes?|x-safari-https?):/.test(h)) return;
    a.href = /safari/.test(a.id) ? safariHref(false) : chromeHref(false);
  }, true);
  function chromeHref(demoWon) {
    var u = linkOut(demoWon), rest = u.host + u.pathname + u.search + u.hash, https = u.protocol === 'https:';
    return isIos() ? (https ? 'googlechromes://' : 'googlechrome://') + rest : 'intent://' + rest + '#Intent;scheme=' + (https ? 'https' : 'http') + ';package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(u.href) + ';end';
  }
  function safariHref(demoWon) { var u = linkOut(demoWon); return (u.protocol === 'https:' ? 'x-safari-https://' : 'x-safari-http://') + u.host + u.pathname + u.search + u.hash; }
  function copyOut(demoWon, say) { var t = linkOut(demoWon).href; DT_TRACK('outapp'); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { say('คัดลอกลิงก์แล้ว เปิด Safari หรือ Chrome แล้ววางลิงก์'); }).catch(function () { say(t); }); }
  // DT-166 iPhone: เว็บเปิดแอปอื่นเองไม่ได้ → ภาพสอน "แตะ ••• → เปิดในเบราว์เซอร์" + ปุ่ม Safari/Chrome (ได้บางเครื่อง) + คัดลอกลิงก์
  function iaHelp(demoWon) {
    if (APPNAME !== 'tiktok') { $('dt-iahsafari').href = safariHref(demoWon); $('dt-iahchrome').href = chromeHref(demoWon); } $('dt-iahmsg').textContent = ''; $('dt-iahsafari').hidden = $('dt-iahchrome').hidden = APPNAME === 'tiktok';
    $('dt-iahcopy').onclick = function () { copyOut(demoWon, function (t) { $('dt-iahmsg').textContent = t; }); };
    var d = $('dt-iahelp'); if (!d.open) d.showModal();
  }
  $('dt-iahclose').addEventListener('click', function () { $('dt-iahelp').close(); });
  ['dt-iahsafari', 'dt-iahchrome', 'dt-openchrome', 'dt-opensafari', 'dt-keepchrome'].forEach(function (id) { $(id).addEventListener('click', function () { DT_TRACK('outapp'); }); });
  // DT-166: แถบบนสุดของจอในแอปแชท — เปิดใน Chrome (Android: intent ไป Chrome พร้อม utm) / iPhone: วิธีเปิด · ปิดได้ (จำไว้ในแท็บนี้)
  function iaBar() {
    var on = inApp() && !loggedIn; try { if (sessionStorage.getItem('dt_iabar') === '0') on = false; } catch (e) {}
    var was = !$('dt-iabar').hidden; $('dt-iabar').hidden = !on; document.body.classList.toggle('dt-iabaron', on);
    if (!on) { if (was && map) try { map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 }); } catch (e) {} return; }
    var ios = isIos(), go = $('dt-iago'), tt = APPNAME === 'tiktok';
    // #dino-inapp-fix: TikTok บล็อก intent/ลิงก์เปิดแอปอื่น → ปุ่มคัดลอกลิงก์ (ไปวางใน Chrome เอง) · Android FB/Messenger: บอกให้กด CONTINUE ในกล่องเตือน
    $('dt-iabarsub').textContent = tt ? 'แล้ววางใน Chrome · หรือเข้าสู่ระบบด้วยอีเมลด้านล่าง' : ios ? 'เล่นตัวอย่างที่นี่ได้เลย' : 'ถ้าขึ้นกล่องเตือน ให้กด CONTINUE';
    go.textContent = tt ? '📋 คัดลอกลิงก์' : ios ? 'วิธีเปิด' : 'เปิด Chrome'; go.href = tt || ios ? '#' : chromeHref(false);
    go.onclick = function (e) { if (tt) { e.preventDefault(); copyOut(false, function (t) { $('dt-iabarsub').textContent = t; }); return; } DT_TRACK('outapp'); if (ios) { e.preventDefault(); iaHelp(false); } };
  }
  $('dt-iaclose').addEventListener('click', function () { try { sessionStorage.setItem('dt_iabar', '0'); } catch (e) {} iaBar(); });
  function inAppBox() {
    var ios = isIos(), tt = APPNAME === 'tiktok';
    if (tt) { $('dt-openchrome').removeAttribute('href'); $('dt-opensafari').removeAttribute('href'); } else { $('dt-openchrome').href = chromeHref(false); $('dt-opensafari').href = safariHref(false); }
    $('dt-opensafari').hidden = !ios || tt; $('dt-openchrome').hidden = tt; // TikTok: ไม่มีปุ่ม/ลิงก์เปิดแอปอื่นเลย
    $('dt-copylink').textContent = tt ? '📋 คัดลอกลิงก์ แล้ววางใน Chrome' : '📋 คัดลอกลิงก์ไปเปิดเอง';
    $('dt-inapp').hidden = false; $('dt-google').hidden = true; $('dt-or').hidden = true;
    $('dt-copylink').onclick = function () { copyOut(false, function (t) { msg(t); }); };
    $('dt-iahow').onclick = function () { iaHelp(false); };
    emailUi();
  }
  // ── DT-166 เข้าสู่ระบบด้วยอีเมล (รหัส 6 หลัก) — ใช้ในแอปแชทได้ · เซิร์ฟเวอร์ปิดไว้ (ไม่มีกุญแจ) = ไม่โชว์ ──
  var EM = { ok: false, asked: false, addr: '', timer: null };
  function emailUi() {
    var ia = inApp(), fail = $('dt-google').getAttribute('data-gfail') === '1', el = $('dt-emaillink');
    $('dt-inappemail').hidden = !EM.ok; $('dt-keepemail').hidden = !EM.ok || !(ia || fail); el.hidden = !EM.ok || ia || !fail;
    // #dino-ads-fix: ปุ่ม Google โหลดไม่ได้/ช้า = อีเมลเป็นปุ่มใหญ่เหนือปุ่ม Google ทันที (เดิมเป็นลิงก์เล็กใต้ปุ่ม)
    if (!el.hidden && !el.classList.contains('dt-btn')) { el.className = 'dt-btn dt-emailbig'; el.innerHTML = '✉️ เข้าสู่ระบบด้วยอีเมล <small>รับรหัส 6 หลัก</small>'; var g = $('dt-google'), box = g.__gbox && g.__gbox.parentNode ? g.__gbox : g; box.parentNode.insertBefore(el, box); }
  }
  // ชื่อแอป/เบราว์เซอร์ใน user agent (ไม่เอารุ่นเครื่อง ไม่เอาเลขเวอร์ชัน) → รู้ว่าแอปไหนโหลดปุ่ม Google ไม่ได้
  function uaHint() {
    var ua = navigator.userAgent, tail = ua.replace(/\([^)]*\)/g, ' ').split(/\s+/).map(function (x) { return x.split('/')[0].replace(/[\d_.]+$/, ''); })
      .filter(function (x) { return x && !/^(Mozilla|AppleWebKit|KHTML,?|like|Gecko\)?|Chrome|Mobile|Safari|Version)$/.test(x); });
    return (/; wv\)/.test(ua) ? 'wv ' : '') + (/Version\/[\d.]+ (Mobile )?Chrome\//.test(ua) ? 'v4 ' : '') + (IN_APP ? 'inapp ' : '') + tail.join(' ').slice(0, 80);
  }
  if (sb && sb.auth.methods) sb.auth.methods().then(function (m) { EM.ok = !!(m && m.email); emailUi(); });
  var EMERR = { bad_email: 'อีเมลไม่ถูกต้อง', wait_a_minute: 'รอ 1 นาทีแล้วขอรหัสใหม่', too_many: 'ขอรหัสบ่อยเกินไป ลองใหม่พรุ่งนี้ หรือเปิดใน Chrome/Safari แล้วใช้ Google', email_off: 'ยังเข้าสู่ระบบด้วยอีเมลไม่ได้ตอนนี้', email_send_failed: 'ส่งอีเมลไม่สำเร็จ ลองใหม่อีกครั้ง', bad_code: 'รหัสไม่ถูกต้อง', code_expired: 'รหัสหมดอายุ ขอรหัสใหม่', code_tries: 'ใส่รหัสผิดหลายครั้ง ขอรหัสใหม่' };
  function emMsg(t, err) { $('dt-emmsg').textContent = t || ''; $('dt-emmsg').classList.toggle('err', !!err); }
  function emailOpen() {
    if ($('dt-keep').open) $('dt-keep').close();
    $('dt-em1').hidden = false; $('dt-em2').hidden = true; emMsg(''); var d = $('dt-email'); if (!d.open) d.showModal();
    setTimeout(function () { try { $('dt-emaddr').focus(); } catch (e) {} }, 50);
  }
  function emailSend() {
    var a = $('dt-emaddr').value.trim(); if (!a) { emMsg('ใส่อีเมลก่อน', true); return; }
    $('dt-emsend').disabled = true; emMsg('กำลังส่งรหัส…');
    sb.auth.emailStart(a, (window.DT_I18N && DT_I18N.lang) || 'th').then(function (j) {
      EM.addr = a; DT_TRACK('emailcode'); $('dt-em1').hidden = true; $('dt-em2').hidden = false; $('dt-emsent').textContent = `ส่งรหัสไปที่ ${a} แล้ว · ดูในกล่องจดหมาย (หรือจดหมายขยะ)`; emMsg('');
      $('dt-emcode').value = ''; setTimeout(function () { try { $('dt-emcode').focus(); } catch (e) {} }, 50);
      var left = (j && j.wait_s) || 60, again = $('dt-emagain'); again.disabled = true; clearInterval(EM.timer);
      EM.timer = setInterval(function () { left--; again.textContent = left > 0 ? `ส่งรหัสอีกครั้ง (${left})` : 'ส่งรหัสอีกครั้ง'; if (left <= 0) { clearInterval(EM.timer); again.disabled = false; } }, 1000);
    }).catch(function (e) { emMsg(EMERR[e.code] || 'ส่งรหัสไม่สำเร็จ ลองใหม่อีกครั้ง', true); }).then(function () { $('dt-emsend').disabled = false; });
  }
  function emailGo() {
    var c = $('dt-emcode').value.replace(/\D/g, ''); if (c.length !== 6) { emMsg('ใส่รหัส 6 หลักจากอีเมล', true); return; }
    $('dt-emgo').disabled = true; emMsg('กำลังเข้าสู่ระบบ…'); DT_TRACK('start');
    sb.auth.emailVerify(EM.addr, c).then(function () { $('dt-email').close(); }).catch(function (e) { emMsg(EMERR[e.code] || 'เข้าสู่ระบบไม่สำเร็จ ลองใหม่อีกครั้ง', true); }).then(function () { $('dt-emgo').disabled = false; });
  }
  $('dt-emsend').addEventListener('click', emailSend);
  $('dt-emaddr').addEventListener('keydown', function (e) { if (e.key === 'Enter') emailSend(); });
  $('dt-emgo').addEventListener('click', emailGo);
  $('dt-emcode').addEventListener('input', function () { if (this.value.replace(/\D/g, '').length === 6) emailGo(); });
  $('dt-emagain').addEventListener('click', function () { $('dt-em1').hidden = false; $('dt-em2').hidden = true; emailSend(); });
  $('dt-emback').addEventListener('click', function () { $('dt-em1').hidden = false; $('dt-em2').hidden = true; emMsg(''); });
  $('dt-emclose').addEventListener('click', function () { $('dt-email').close(); });
  ['dt-inappemail', 'dt-keepemail', 'dt-emaillink'].forEach(function (id) { $(id).addEventListener('click', emailOpen); });
  function showPlayer(session) {
    msg('กำลังโหลดข้อมูลแทร็กเกอร์…');
    api('/v1/me', session.access_token).then(function (j) {
      pg.beta = j.beta || null; if (window.DT_I18N) DT_I18N.auto(j.beta && j.beta.country); // DT-100: นอกไทย + ยังไม่เคยเลือกภาษา = อังกฤษ
      if (j.beta && !j.beta.access) { msg(''); showBeta(j.beta, session, j.player); return; } // P9: ทดสอบแบบปิด ยังไม่มีสิทธิ์
      $('dt-beta').hidden = true;
      loggedIn = true; demoGone(); clipBox(false); if ($('dt-keep').open) $('dt-keep').close(); iaBar(); if ($('dt-email').open) $('dt-email').close(); $('dt-login').hidden = true; $('dt-player').hidden = false;
      $('dt-pid').textContent = String(j.player.id).slice(0, 8); pioBadge(j.player.pioneer); DT_TRACK('login');
      w3.id = String(j.player.id); w3.avatar = j.avatar || null; w3.bonds = j.bonds || null; w3.today = j.today || null; w3Avatar(); // P7: ตัวละครที่แต่งไว้ (ยังไม่แต่ง = สุ่มจากรหัส)
      pg.band = j.player.age_band || null; nb.share = j.share || { friends: false, near: false }; shareUI(); nbStart(); // P9 (DT-98/99)
      $('dt-since').textContent = new Date(j.player.created_at).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
      msg(''); stat('dt-pos', 'รอสัญญาณ GPS', '');
      // DT-40: ยังไม่ยินยอม = ไม่ส่งตำแหน่ง ถามช่วงอายุ + ความยินยอมก่อน
      CONSENT_VER = j.consent && j.consent.version; consentOk = !(j.consent && j.consent.needed);
      if (!consentOk) openConsent(); else { refreshMissions(); refreshProgress(); }
      $('dt-statslink').hidden = !j.admin; $('dt-devbtn').hidden = !j.admin; if (!j.admin && dv.on) devOff(); renderStickers(!!j.admin, null); installBtn(); setSheet(sheetMin);
      $('dt-dexbtn').hidden = false; $('dt-arbtn').hidden = !(window.DinoAR && window.DinoWorld); $('dt-bagbtn').hidden = false; $('dt-shopbtn').hidden = false; $('dt-socialbtn').hidden = false; refreshSocial(); loadEvent(); refreshStations(true); refreshShop(true); paidBack(session.access_token); $('dt-near').hidden = !!rf.sel; $('dt-traces').hidden = !!rf.sel; refreshRifts(true); refreshTraces(true); refreshBag();
      if (j.pos && !gps.last) { gps.server = j.pos; if (map) map.jumpTo({ center: [j.pos.lng, j.pos.lat], zoom: 15 }); }
      if (gps.last) sendPos(gps.last, true);
    }).catch(function (e) {
      if (e.code === 'login_required') { showLogin(); msg(ERR.login_required, true); return; }
      $('dt-login').hidden = true; $('dt-player').hidden = true;
      msg(ERR[e.code] || 'เชื่อมต่อเซิร์ฟเวอร์เกมไม่ได้ ลองใหม่อีกครั้ง', true);
    });
  }
  // ── P9 (DT-90…92) ทดสอบแบบปิดทั่วประเทศ (Kelvin 24 ต.ค. "Close beta เปิดทั่วประเทศ"): ยังไม่มีสิทธิ์ = รหัสเชิญ / ลิงก์เพื่อนที่ทดสอบอยู่ / เข้าคิว ──
  var BETA_ERR = { beta_bad_code: 'รหัสเชิญไม่ถูกต้องหรือหมดอายุแล้ว', beta_code_used_up: 'รหัสนี้ถูกใช้ครบแล้ว', beta_full: 'ที่นั่งทดสอบรอบนี้เต็มแล้ว เข้าคิวไว้ก่อนได้',
    beta_inviter_used_up: 'เพื่อนที่ชวนคุณพาคนเข้าทดสอบครบโควตาแล้ว ใช้รหัสเชิญหรือเข้าคิวแทน', beta_inviter_not_tester: 'ลิงก์ชวนนี้ยังพาเข้าทดสอบไม่ได้ ใช้รหัสเชิญหรือเข้าคิวแทน',
    beta_country: 'ตอนนี้เปิดทดสอบเฉพาะในประเทศไทย', no_such_code: 'ไม่พบรหัสเพื่อนในลิงก์นี้', own_code: 'นี่คือลิงก์ของคุณเอง' };
  var CC = { TH: 'ไทย', LA: 'ลาว', KH: 'กัมพูชา', MM: 'เมียนมา', VN: 'เวียดนาม', MY: 'มาเลเซีย', SG: 'สิงคโปร์', ID: 'อินโดนีเซีย', PH: 'ฟิลิปปินส์', JP: 'ญี่ปุ่น', KR: 'เกาหลีใต้', TW: 'ไต้หวัน', HK: 'ฮ่องกง', IN: 'อินเดีย', US: 'สหรัฐฯ' };
  var cname = function (c) { return CC[c] || c; };
  function showBeta(b, session, pl) {
    // บอกว่าเข้าด้วยบัญชีไหน (เครื่องที่เข้าคนละบัญชีกับที่มีสิทธิ์ จะได้รู้ทันที) · อีเมลแสดงแค่บางส่วน เผื่อแคปจอส่งต่อ
    var em = (session && session.user && session.user.email) || '', mask = em.replace(/^(.{2})[^@]*(@.*)$/, '$1•••$2');
    $('dt-betaacct').textContent = 'บัญชีที่เข้าอยู่: ' + (mask || '—') + ' · รหัสผู้เล่น ' + String((pl && pl.id) || '').slice(0, 8);
    loggedIn = false; $('dt-login').hidden = true; $('dt-player').hidden = true; $('dt-beta').hidden = false; $('dt-sheet').classList.remove('min'); document.body.classList.remove('dt-sheetmin');
    stat('dt-pos', 'รอสิทธิ์ทดสอบ', 'warn');
    var where = b.countries.indexOf('*') >= 0 ? 'ทุกประเทศ' : b.countries.map(cname).join(', ');
    $('dt-betawhere').textContent = b.mode === 'closed' ? 'ช่วงทดสอบแบบปิด (Closed beta) เปิดทั่วประเทศ' + (where === 'ไทย' ? 'ไทย' : ': ' + where) : 'ช่วงทดสอบแบบเปิด (Open beta) เปิดใน ' + where;
    $('dt-betaform').hidden = !b.country_ok; $('dt-betacountry').hidden = !!b.country_ok;
    if (!b.country_ok) $('dt-betacountry').textContent = 'ตอนนี้เปิดเฉพาะ ' + where + (b.country ? ' (เครือข่ายของคุณอยู่ที่ ' + cname(b.country) + ')' : '') + ' · อยู่ในไทยแต่ใช้ VPN อยู่? ปิด VPN แล้วเปิดหน้านี้ใหม่';
    betaWait(b.waitlist, b.full);
    var ref = keep.get('dino_ref');
    if (b.country_ok && ref && !pg.betaRef) { pg.betaRef = true; betaJoin({ ref: ref }); } // มาจากลิงก์ชวนของเพื่อนที่ทดสอบอยู่
  }
  function betaWait(pos, full) {
    $('dt-betawaitmsg').textContent = pos ? 'คุณอยู่ในคิวลำดับที่ ' + pos + ' · เราเปิดรับเป็นรอบ ๆ เปิดหน้านี้อีกครั้งภายหลังเพื่อดูว่าได้สิทธิ์หรือยัง' : full ? 'ที่นั่งทดสอบรอบนี้เต็มแล้ว เข้าคิวไว้ก่อนได้' : '';
    $('dt-betawait').hidden = !!pos;
  }
  function betaJoin(body) {
    $('dt-betamsg').className = 'dt-msg'; $('dt-betamsg').textContent = 'กำลังตรวจสิทธิ์…';
    return token().then(function (t) {
      return api('/v1/beta/join', t, body).then(function (r) {
        $('dt-betamsg').textContent = '';
        if (r.access) { $('dt-beta').hidden = true; FX.celebrate(null, '🎟'); showPlayer({ access_token: t }); setTimeout(function () { msg('ได้สิทธิ์ทดสอบแล้ว ยินดีต้อนรับแทร็กเกอร์! 🦖'); }, 600); }
        else betaWait(r.waitlist, false);
      });
    }).catch(function (e) { $('dt-betamsg').className = 'dt-msg err'; $('dt-betamsg').textContent = BETA_ERR[e.code] || ERR[e.code] || 'ลองใหม่อีกครั้ง'; });
  }
  $('dt-betago').addEventListener('click', function () { var c = $('dt-betacode').value.trim(); if (!c) { $('dt-betamsg').className = 'dt-msg err'; $('dt-betamsg').textContent = 'ใส่รหัสเชิญก่อน'; return; } betaJoin({ code: c }); });
  $('dt-betacode').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('dt-betago').click(); });
  $('dt-betawait').addEventListener('click', function () { betaJoin({}); });
  $('dt-betaout').addEventListener('click', function () { if (sb) sb.auth.signOut().then(showLogin); });

  $('dt-google').addEventListener('click', function () {
    if (!sb) return; DT_TRACK('gtap');
    msg('กำลังไปหน้า Google…'); sb.auth.signInWithOAuth().catch(function () { msg('ยังเข้าสู่ระบบด้วย Google ไม่ได้ ลองใหม่ภายหลัง', true); });
  });
  $('dt-out').addEventListener('click', function () { if (sb) sb.auth.signOut().then(showLogin); });

  // ── GPS (DT-11): appgeo.js ใน <head> ทำให้ในแอป Android ใช้ตำแหน่งจากแอปแทน ──
  var gps = { last: null, sentAt: 0, sentFix: null, timer: null, server: null, watch: null };
  var dist = function (a, b) { var r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r, h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) * Math.sin(dLng / 2); return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h))); };
  function onFix(p) {
    var f = { lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy || 0) };
    if (dv.on) { dv.real = f; return; } // โหมด DEV: ใช้ตำแหน่งจำลอง (GPS จริงเก็บไว้ตอนปิด)
    gps.last = f; $('dt-gpsfixrow').hidden = true; try { localStorage.setItem('dino_gps_ok', '1'); } catch (e) {}
    var q = f.acc <= 20 ? ['ดี', 'ok'] : f.acc <= 60 ? ['พอใช้', 'warn'] : ['อ่อน', 'err'];
    stat('dt-gps', q[0] + ' (±' + f.acc + ' ม.)', q[1]);
    drawMe(f);
    sendPos(f, false);
  }
  function onGpsErr(e) {
    var denied = e && e.code === 1;
    gps.err = e; stat('dt-gps', denied ? 'ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง' : 'หาตำแหน่งไม่ได้', 'err');
    $('dt-gpsfixrow').hidden = false;
    // ไอโฟนในอาคาร: ความแม่นสูงมักหมดเวลา → ลองแบบใช้ Wi-Fi/เครือข่ายอีกครั้ง (วิธีเดียวกับ /ride)
    if (!denied && !gps.lowTried && navigator.geolocation) { gps.lowTried = true; navigator.geolocation.getCurrentPosition(onFix, function () {}, { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }); }
    if (denied && !gps.helped && !document.querySelector('dialog[open]')) { gps.helped = true; gpsHelp(e); } // บอกวิธีเปิดครั้งแรกที่ถูกปฏิเสธ
  }
  // วิธีเปิดตำแหน่งทีละขั้นตามเครื่อง/เบราว์เซอร์ (ข้อความเดียวกับ rrevx.com/ride — common.js gpsHelp)
  function gpsHelp(err) {
    var ua = navigator.userAgent || '', ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && 'ontouchend' in document);
    var chat = /FBAN|FBAV|FB_IAB|Instagram|Line\/|LIFF|MicroMessenger|TikTok/i.test(ua);
    var browser = /EdgiOS|EdgA/.test(ua) ? 'Edge' : /CriOS|Chrome/.test(ua) ? 'Chrome' : /FxiOS|Firefox/.test(ua) ? 'Firefox' : 'Safari';
    var denied = !err || err.code === 1;
    var steps = chat ? ['แอปแชทไม่ให้เว็บใช้ตำแหน่ง → แตะ <b>•••</b> มุมขวาบน แล้วเลือก <b>เปิดในเบราว์เซอร์</b> (Safari / Chrome)']
      : ios ? ['เปิดแอป <b>ตั้งค่า</b> → <b>ความเป็นส่วนตัวและความปลอดภัย</b> → <b>บริการหาตำแหน่ง</b> → เปิด',
        'เลื่อนหา <b>' + (browser === 'Safari' ? 'Safari Websites' : browser) + '</b> → เลือก <b>ขณะใช้งานแอป</b> (หรือ "ถาม")', 'เปิด <b>ตำแหน่งที่แน่นอน</b>',
        browser === 'Safari' ? 'กลับมาที่ Safari → แตะ <b>aA</b> ข้างที่อยู่เว็บ → <b>การตั้งค่าเว็บไซต์</b> → <b>ตำแหน่ง</b> → <b>อนุญาต</b>' : 'กลับมาที่ ' + browser + ' → โหลดหน้าใหม่ แล้วกด <b>อนุญาต</b> เมื่อถามเรื่องตำแหน่ง']
      : ['ดึงแถบด้านบนลง → เปิด <b>ตำแหน่ง / Location</b> ของเครื่อง', 'ใน Chrome แตะไอคอน <b>⚙/🔒</b> ข้างที่อยู่เว็บ → <b>สิทธิ์</b> → <b>ตำแหน่ง</b> → <b>อนุญาต</b>', 'กลับมาที่หน้านี้แล้วกด <b>ลองใหม่</b>'];
    $('dt-gpshelpwhy').textContent = denied || chat ? 'เบราว์เซอร์ยังไม่อนุญาตให้เกมรู้ตำแหน่ง (เกมต้องใช้ GPS หารอยแยกรอบตัว) ทำตามนี้แล้วกด "ลองใหม่"' : 'ยังจับตำแหน่งไม่ได้ (สัญญาณอ่อน/อยู่ในอาคาร) ลองเช็กตามนี้ แล้วกด "ลองใหม่"';
    $('dt-gpshelpsteps').innerHTML = steps.map(function (x) { return '<li>' + x + '</li>'; }).join('');
    $('dt-gpshelpmsg').textContent = '';
    if (!$('dt-gpshelp').open) $('dt-gpshelp').showModal();
  }
  // ลองใหม่จากการแตะ (บางเครื่องถามสิทธิ์เฉพาะเมื่อผู้ใช้แตะ) · ความแม่นสูงก่อน แล้วค่อยแบบเครือข่าย
  function retryGps() {
    if (!navigator.geolocation) { $('dt-gpshelpmsg').textContent = 'อุปกรณ์นี้ไม่มี GPS'; return; }
    $('dt-gpshelpmsg').textContent = 'กำลังขอตำแหน่ง…';
    var ok = function (p) { onFix(p); $('dt-gpsfixrow').hidden = true; if ($('dt-gpshelp').open) $('dt-gpshelp').close(); if (gps.watch != null) { navigator.geolocation.clearWatch(gps.watch); gps.watch = null; } startGps(); };
    navigator.geolocation.getCurrentPosition(ok, function (e) {
      if (e && e.code === 1) { $('dt-gpshelpmsg').textContent = 'ยังไม่ได้รับอนุญาต ทำตามขั้นด้านบน แล้วกด "โหลดหน้าใหม่"'; return; }
      navigator.geolocation.getCurrentPosition(ok, function () { $('dt-gpshelpmsg').textContent = 'ยังจับตำแหน่งไม่ได้ ลองออกไปที่โล่ง แล้วกดลองใหม่'; }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 });
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 });
  }
  $('dt-gpsfix').addEventListener('click', function () { gpsHelp(gps.err); });
  $('dt-gpsretry').addEventListener('click', retryGps);
  $('dt-gpsreload').addEventListener('click', function () { location.reload(); });
  $('dt-gpshelpclose').addEventListener('click', function () { $('dt-gpshelp').close(); });
  // ส่งให้เซิร์ฟเวอร์เมื่อ: ล็อกอินแล้ว + ครบช่วงเวลา + ขยับเกิน POS_MIN_MOVE (หรือยังไม่เคยส่ง) · เซิร์ฟเวอร์ตอบ too_fast = รอแล้วส่งซ้ำเอง
  // คืน Promise ที่ไม่ reject (หน้าฝึกไดโนรอให้ส่งเสร็จก่อนเริ่ม)
  function sendPos(f, force, extra) {
    if (!loggedIn || !consentOk) return Promise.resolve();
    var now = Date.now();
    if (!force && gps.sentFix && (now - gps.sentAt < POS_INTERVAL || dist(gps.sentFix, f) < POS_MIN_MOVE)) return Promise.resolve();
    gps.sentAt = now; gps.sentFix = f;
    return token().then(function (tok) { if (!tok) throw Object.assign(new Error('login_required'), { code: 'login_required' }); var b = { lat: f.lat, lng: f.lng, acc: f.acc }; if (dv.on) b.dev = true; if (extra) Object.keys(extra).forEach(function (k) { b[k] = extra[k]; }); return api('/v1/pos', tok, b); })
      .then(function (j) {
        var first = !gps.server; gps.server = f; // ตำแหน่งแรกที่เซิร์ฟเวอร์รับ = โหลดรายการใหม่ทันที (รอบก่อนหน้าอาจถามตอนเซิร์ฟเวอร์ยังไม่รู้ว่าอยู่ไหน)
        var egg = j.egg ? (j.egg.counted || !j.moved_m ? ' · ไข่อุ่น ' + Math.round(j.egg.progress * 100) + '%' : ' · เร็วเกิน ไข่ไม่นับ') : '';
        if (j.fast) stat('dt-pos', 'เร็วเกิน 25 กม./ชม. คุณเป็นผู้โดยสารใช่ไหม? หยุดก่อนแล้วค่อยเล่น', 'warn');
        else stat('dt-pos', (j.dev ? '🛠 DEV ' : '') + 'เครื่องรับรู้ตำแหน่ง ✓' + (j.moved_m ? ' เคลื่อนที่ ' + j.moved_m + ' ม.' : '') + egg, 'ok');
        missBadgeSoon(); gotProgress(j.progress); tutDone(1);
        if (j.hatched_all && j.hatched_all.length) hatched(j.hatched_all); else if (j.hatched) hatched([j.hatched]);
        refreshRifts(first); refreshTraces(first); refreshStations(first); if (Date.now() - nb.at > 15000) refreshNearby();
      })
      .catch(function (e) {
        if (e.code === 'too_fast') { gps.sentFix = null; clearTimeout(gps.timer); gps.timer = setTimeout(function () { if (gps.last) sendPos(gps.last, true); }, ((e.body && e.body.retry_in_ms) || 2000) + 200); return; }
        if (e.code === 'teleport') { stat('dt-pos', 'สัญญาณกระโดด (' + e.body.speed_kmh + ' กม./ชม.) เซิร์ฟเวอร์ไม่รับตำแหน่งนี้', 'err'); gps.sentFix = null; return; }
        if (e.code === 'low_accuracy') { stat('dt-pos', 'สัญญาณอ่อน รอให้ดีขึ้นก่อนบันทึก', 'warn'); gps.sentFix = null; return; }
        if (e.code === 'login_required') { showLogin(); return; }
        if (e.code === 'consent_required') { consentOk = false; openConsent(); return; }
        stat('dt-pos', 'ส่งตำแหน่งไม่สำเร็จ จะลองใหม่', 'err'); gps.sentFix = null;
      });
  }
  // แผนด่วน 25 ต.ค.: ไม่ขอ GPS ทันทีที่เปิดหน้า (คนใหม่หลุดตรงนี้) — เริ่มเองเฉพาะเครื่องที่เคยอนุญาตแล้ว ไม่งั้นรอผู้เล่นกด "📍 เปิด GPS"
  function gpsAuto() {
    var known = false; try { known = localStorage.getItem('dino_gps_ok') === '1'; } catch (e) {}
    if (known) { startGps(); return; }
    stat('dt-gps', 'ยังไม่เปิด — กด "📍 เปิด GPS"', 'warn'); gpsFab();
    if (navigator.permissions && navigator.permissions.query) navigator.permissions.query({ name: 'geolocation' }).then(function (p) { if (p.state === 'granted' || p.state === 'denied') startGps(); }).catch(function () {}); // ถูกปิดไว้ = เริ่มเลยเพื่อขึ้นวิธีเปิด
  }
  function gpsAsk() { stat('dt-gps', 'กำลังขอตำแหน่ง…', 'warn'); startGps(); }
  // ปุ่มเปิด GPS บนแผนที่: เห็นเมื่อยังไม่ได้เริ่ม GPS และไม่มีปุ่มของการสอนให้กดแทน (ผู้เล่นที่จบการสอนแล้ว / เปิดจากแอปที่ติดตั้ง)
  function gpsFab() { var b = $('dt-gpsfab'); if (b) b.hidden = !loggedIn || !consentOk || gps.watch != null || !navigator.geolocation || !$('dt-coachbtns').hidden; }
  $('dt-gpsfab').addEventListener('click', function () { DT_TRACK('start'); gpsAsk(); });
  function startGps() {
    if (!navigator.geolocation) { stat('dt-gps', 'อุปกรณ์ไม่มี GPS', 'err'); return; }
    if (gps.watch != null) return;
    $('dt-gpsfab').hidden = true;
    gps.watch = navigator.geolocation.watchPosition(onFix, onGpsErr, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
  }

  // ── แผนที่ (DT-10) ──
  var map = null, me = null, follow = true;
  var addFile = function (f) { return new Promise(function (ok, no) { var el = document.createElement(f[0]); if (f[0] === 'link') { el.rel = 'stylesheet'; el.href = f[1]; } else el.src = f[1]; if (f[2]) { el.integrity = f[2]; el.crossOrigin = 'anonymous'; } el.onload = ok; el.onerror = no; document.head.appendChild(el); }); };
  function theme(style) {
    (style.layers || []).forEach(function (l) {
      if (!THEME[l.id]) return;
      var key = l.type === 'background' ? 'background-color' : l.type === 'fill' ? 'fill-color' : null;
      if (key) l.paint = Object.assign({}, l.paint, (function (o) { o[key] = THEME[l.id]; return o; })({}));
    });
    return style;
  }
  function loadStyle(url) {
    return fetch(url, { signal: AbortSignal.timeout(8000) }).then(function (r) { if (!r.ok) throw new Error('style ' + r.status); return r.json(); })
      .then(function (st) {
        var usesPm = /"pmtiles:\/\//.test(JSON.stringify(st.sources || {}));
        return (usesPm && !window.pmtiles ? addFile(LIB.pmtiles).then(function () { maplibregl.addProtocol('pmtiles', new pmtiles.Protocol().tile); }) : Promise.resolve()).then(function () { return add3d(theme(st)); });
      });
  }
  // 3 มิติ (Kelvin 24 ต.ค. "เน้นความเป็น 3D ให้การเล่นมีมิติ"): ตึกยกสูงจากความสูงจริงใน OpenMapTiles (render_height) ตั้งแต่ซูม 14.5
  function add3d(st) {
    var layers = st.layers || [], has = layers.some(function (l) { return l.type === 'fill-extrusion'; });
    var b = layers.filter(function (l) { return l['source-layer'] === 'building'; })[0];
    var src = b ? b.source : (st.sources && st.sources.openmaptiles ? 'openmaptiles' : null);
    if (!has && src) layers.push({ id: 'dt-3d-buildings', type: 'fill-extrusion', source: src, 'source-layer': 'building', minzoom: 14.5,
      paint: { 'fill-extrusion-color': '#e2d7bd', 'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14.5, 0, 15.5, ['coalesce', ['get', 'render_height'], 8]],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.82 } });
    return st;
  }
  function tryStyle(i) {
    var url = STYLES[i];
    var p = url ? loadStyle(url) : Promise.resolve(RASTER);
    return p.then(function (st) {
      return new Promise(function (done) {
        var m = new maplibregl.Map({ container: 'dt-map', style: st, center: [HOME.lng, HOME.lat], zoom: 13, pitch: 45, maxPitch: 70, attributionControl: false, maxZoom: 22 }); // ซูม 22 = เห็นตัวละคร/ไดโนเสาร์ขนาดจริงชัด (P7)
        m.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: '&copy; <a href="https://overturemaps.org" target="_blank">Overture Maps</a>' }));
        var errs = 0, ok = 0, settled = false;
        var finish = function (good) { if (settled) return; settled = true; if (good) done(m); else { try { m.remove(); } catch (e) {} done(null); } };
        m.on('error', function () { if (++errs >= 4 && !ok) finish(false); });
        m.on('sourcedata', function (e) { if (e.tile) ok++; });
        m.once('idle', function () { finish(ok > 0 || !Object.keys(st.sources || {}).length || errs === 0); });
        setTimeout(function () { finish(ok > 0); }, 25000);
      });
    }).catch(function () { return null; }).then(function (m) {
      if (m) return { map: m, which: url ? (i === 0 ? 'rrevx' : 'openfreemap') : 'raster' };
      return i < STYLES.length ? tryStyle(i + 1) : null;
    });
  }
  function drawMe(f) {
    if (window.DinoSky && f) DinoSky.set({ lat: f.lat, lng: f.lng });
    if (!map) return;
    if (!me) { var el = document.createElement('div'); el.className = 'dt-me'; me = new maplibregl.Marker({ element: el }).setLngLat([f.lng, f.lat]).addTo(map); }
    else me.setLngLat([f.lng, f.lat]);
    if (map.getSource('dt-acc')) {
      map.getSource('dt-acc').setData({ type: 'Feature', geometry: { type: 'Point', coordinates: [f.lng, f.lat] }, properties: { acc: f.acc } });
      // รัศมีความแม่นเป็นเมตร → พิกเซลตามซูม (156543 ม./พิกเซลที่ซูม 0 บนเส้นศูนย์สูตร)
      var mpp0 = 156543.03392 * Math.cos(f.lat * Math.PI / 180);
      map.setPaintProperty('dt-acc', 'circle-radius', ['interpolate', ['exponential', 2], ['zoom'], 0, f.acc / mpp0, 22, f.acc / mpp0 * Math.pow(2, 22)]);
    }
    w3Fix(f);
    if (follow && !w3.cam) map.easeTo({ center: [f.lng, f.lat], zoom: Math.max(map.getZoom(), 16), duration: 600 });
  }
  function setFollow(on) { follow = on; $('dt-follow').setAttribute('aria-pressed', on ? 'true' : 'false'); if (on && gps.last) drawMe(gps.last); }
  $('dt-follow').addEventListener('click', function () { if (gps.watch == null) { gpsAsk(); setFollow(true); return; } setFollow(!follow); }); // ◎ ก่อนเปิด GPS = ขอตำแหน่ง
  function startMap() {
    var c = document.createElement('canvas');
    if (!(c.getContext('webgl2') || c.getContext('webgl'))) { stat('dt-mapstate', 'ไม่รองรับ (WebGL)', 'err'); $('dt-mapmsg').textContent = 'อุปกรณ์นี้แสดงแผนที่ไม่ได้ GPS และการบันทึกรอยยังทำงาน'; $('dt-mapmsg').hidden = false; return; }
    addFile(LIB.css).catch(function () {});
    (window.maplibregl ? Promise.resolve() : addFile(LIB.js)).then(function () { return tryStyle(0); }).then(function (r) {
      if (!r) { stat('dt-mapstate', 'โหลดไม่ได้', 'err'); $('dt-mapmsg').textContent = 'โหลดแผนที่ไม่ได้ ลองใหม่เมื่อมีสัญญาณอินเทอร์เน็ต'; $('dt-mapmsg').hidden = false; return; }
      map = r.map; window.__dtMap = map; saverMap(); mapTapHides(map);
      if (window.DinoSky) { DinoSky.attach(map); var sp = gps.last || gps.server || HOME; DinoSky.set({ lat: sp.lat, lng: sp.lng }); DinoSky.glowAt(nightGlow); } // ฟ้าจริง (sky.js): กลางวัน/กลางคืนที่นี่ + อากาศ + ไดโนเสาร์เรืองแสงตอนกลางคืน
      stat('dt-mapstate', 'พร้อม' + (r.which === 'rrevx' ? '' : r.which === 'openfreemap' ? ' (สำรอง OpenFreeMap)' : ' (สำรอง OSM)'), r.which === 'rrevx' ? 'ok' : 'warn');
      map.addSource('dt-acc', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: 'dt-acc', type: 'circle', source: 'dt-acc', paint: { 'circle-color': 'rgba(47,179,168,.18)', 'circle-stroke-color': 'rgba(47,179,168,.6)', 'circle-stroke-width': 1, 'circle-radius': 0 } });
      map.on('dragstart', function () { setFollow(false); if (w3.cam) camChar(false); });
      map.on('zoomend', w3Zoom); map.on('moveend', declutter);
      w3Start(); demoMarker();
      if (rf.list.length) renderRifts();
      var p = gps.last || gps.server; if (p) { map.jumpTo({ center: [p.lng, p.lat], zoom: 16 }); if (gps.last) drawMe(gps.last); }
    }).catch(function () { stat('dt-mapstate', 'โหลดไม่ได้', 'err'); });
  }

  // ── รอยแยก + ฝึกไดโน + ขุดฟอสซิล + สวนไดโน (P2a: DT-20–25, P2b: DT-26–28) ──
  // เซิร์ฟเวอร์บอกว่ารอยแยกอยู่ไหน (รอบตำแหน่งที่มันรู้ ไม่ใช่ที่หน้านี้บอก) · ระยะบนจอคิดจาก GPS ล่าสุดเพื่อแสดงผลเท่านั้น เซิร์ฟเวอร์ตัดสินอีกครั้งตอนเริ่ม
  var RARITY = { common: 'พบบ่อย', uncommon: 'ไม่บ่อย', rare: 'หายาก' };
  var DIET = { plant: 'กินพืช', meat: 'กินเนื้อ', fish: 'กินปลา', omni: 'กินทั้งพืชและสัตว์' };
  var CALM_ERR = { stale_position: 'เครื่องยังไม่ได้รับตำแหน่งล่าสุด รอสัญญาณ GPS แล้วลองใหม่', no_attempts: 'ครบ 3 ครั้งแล้ว มันไม่ไว้ใจคุณอีก', rift_closed: 'รอยแยกปิดแล้ว มันจางหายกลับไปยุคของมัน', already_calmed: 'ตัวนี้ฝึกสำเร็จแล้ว อยู่ในสวนไดโน', no_rift: 'ไม่พบรอยแยกนี้แล้ว', attempt_expired: 'ใช้เวลานานเกินไป ลองใหม่อีกครั้ง', too_early: 'ส่งเร็วเกินไป ลองใหม่อีกครั้ง', no_attempt: 'การฝึกครั้งนี้หมดอายุ ลองใหม่อีกครั้ง', no_item: 'ไม่มีไอเทมนี้ในกระเป๋า', wrong_item: 'ไอเทมนี้ใช้กับรอยแยกแบบนี้ไม่ได้', bad_item: 'ไม่รู้จักไอเทมนี้', cooldown: 'เพิ่งสแกนไป รออีกสักครู่', no_trace: 'ไม่พบร่องรอยนี้แล้ว', incubator_busy: 'ตู้ฟักเต็มแล้ว รอให้ไข่ฟักก่อน หรือแลกตู้ฟักเพิ่มในร้านค้า', already_incubating: 'ไข่ใบนี้อยู่ในตู้ฟักแล้ว', no_egg: 'ไม่พบไข่ใบนี้', moving_fast: 'เร็วเกิน 25 กม./ชม. คุณเป็นผู้โดยสารใช่ไหม? หยุดก่อนแล้วค่อยเล่น', not_enough_gems: 'อำพันไม่พอ', own_code: 'นี่คือรหัสของคุณเอง', bad_code: 'รหัสเพื่อนมี 8 ตัวอักษร', no_such_code: 'ไม่พบรหัสนี้', already_friends: 'เป็นเพื่อนกันอยู่แล้ว', too_many_friends: 'มีเพื่อนครบ 200 คนแล้ว', too_many_requests: 'ส่งคำขอค้างไว้ครบ 20 คนแล้ว', no_request: 'ไม่พบคำขอนี้แล้ว', gift_sent: 'วันนี้ส่งของขวัญให้คนนี้แล้ว', not_friends: 'ต้องเป็นเพื่อนกันก่อน', no_gift: 'ไม่มีของขวัญรอเปิดแล้ว', too_many_gifts: 'วันนี้เปิดของขวัญครบ 20 กล่องแล้ว', rename_tomorrow: 'เปลี่ยนชื่อได้วันละครั้ง', team_set: 'เลือกทีมไปแล้ว', bad_team: 'ไม่รู้จักทีมนี้', no_team: 'เลือกทีมวิจัยก่อน', no_station: 'ไม่พบศูนย์นี้แล้ว', no_raid: 'รอยแยกใหญ่นี้ปิดไปแล้ว', raid_closed: 'รอยแยกใหญ่ปิดแล้ว', raid_full: 'รอยแยกใหญ่นี้มีคนครบ 10 แล้ว', raid_done: 'ตัวนี้ฝึกไปแล้ว', no_raid_pass: 'วันนี้ใช้สิทธิ์ฟรีไปแล้ว ต้องมีบัตรรอยแยกใหญ่ (แลกในร้านค้า)', need_more: 'ต้องมีอย่างน้อย 2 คนก่อนเริ่ม', raid_closing: 'รอยแยกใกล้ปิดแล้ว เริ่มรอบใหม่ไม่ทัน', trade_open: 'มีการแลกค้างอยู่แล้ว', offers_missing: 'ต้องเลือกไข่ทั้งสองฝ่ายก่อน', not_together: 'ต้องยืนอยู่ด้วยกัน (ไม่เกิน 100 ม.) ถึงจะแลกได้', egg_incubating: 'ไข่ที่กำลังฟักแลกไม่ได้', egg_gone: 'ไข่ใบนั้นไม่อยู่แล้ว การแลกถูกยกเลิก', trade_done: 'แลกเสร็จแล้ว', trade_cancelled: 'การแลกถูกยกเลิกแล้ว', trade_failed: 'การแลกไม่สำเร็จ', no_trade: 'ไม่พบการแลกนี้แล้ว', max_owned: 'มีครบจำนวนสูงสุดแล้ว', shop_closed: 'ยังไม่เปิดขายอำพัน', shop_country: 'ตอนนี้ขายอำพันเฉพาะผู้เล่นในประเทศไทย', age_not_allowed: 'ผู้เล่นอายุต่ำกว่า 10 ปีซื้ออำพันไม่ได้', guardian_required: 'ติ๊กว่าผู้ปกครองอนุญาตก่อน', daily_cap: 'วันนี้ซื้อครบวงเงินสำหรับผู้เล่นอายุต่ำกว่า 20 ปีแล้ว', stripe_error: 'ระบบชำระเงินขัดข้อง ลองใหม่ภายหลัง', bisedd_error: 'ระบบชำระเงินพร้อมเพย์ขัดข้อง ลองใหม่อีกครั้ง', too_many_pending: 'มีรายการพร้อมเพย์ที่ยังไม่ได้จ่ายค้างอยู่หลายรายการ รอสักครู่แล้วลองใหม่ (รายการที่ไม่จ่ายจะหมดอายุเองใน 1 ชั่วโมง)', promptpay_closed: 'ตอนนี้จ่ายด้วยพร้อมเพย์ไม่ได้ ลองจ่ายด้วยบัตร', card_closed: 'ตอนนี้จ่ายด้วยบัตรไม่ได้ ลองจ่ายด้วยพร้อมเพย์', consent_required: 'ยืนยันช่วงอายุและความยินยอมก่อน', no_pack: 'ไม่พบแพ็กนี้', not_done: 'ภารกิจนี้ยังไม่เสร็จ', already_claimed: 'รับรางวัลไปแล้ว', too_many_reports: 'วันนี้ส่งรายงานครบแล้ว ขอบคุณที่ช่วยกัน' };
  var KIND = { worship: 'ศาสนสถาน', temple: 'วัด', museum: 'พิพิธภัณฑ์', monument: 'อนุสาวรีย์', historic: 'โบราณสถาน', nature: 'สวน/ธรรมชาติ', plaza: 'ลาน', fun: 'สวนไดโน/สวนสนุก', fossil: 'แหล่งฟอสซิลจริง' };
  // ร่องรอยโบราณ = รอยแยกเวลา สีและสัญลักษณ์ตามประเภทสถานที่ (Kelvin 25 ต.ค. "ร่องรอยโบราณ เปลี่ยนเป็นรอยแยก และสัญลักษณ์แยก")
  var TLOOK = { temple: ['#ffc94d', '🛕'], worship: ['#ffb36b', '🙏'], museum: ['#b07cff', '🏛️'], monument: ['#9f8cff', '🗽'], historic: ['#d08cff', '🏯'], nature: ['#4fd67f', '🌳'], plaza: ['#35d2ff', '⛲'], fun: ['#ff6fc8', '🎡'], fossil: ['#ff9f1a', '🦴'] };
  var tlook = function (x) { return x.special ? TLOOK.fossil : TLOOK[x.kind] || ['#7fe8ff', '✨']; };
  var traceArt = function (x) { var l = tlook(x); return ART.icon('trace', l[0]) + '<span class="dt-tsym" style="--tc:' + l[0] + '">' + l[1] + '</span>'; };
  var ITEM = { food_plant: ['อาหารพืช', 'leaf'], food_meat: ['อาหารเนื้อ', 'meat'], brush: ['แปรง', 'brush'], hammer: ['ค้อน', 'hammer'] };
  // Kelvin 29 ต.ค. "หน้ากระเป๋าโชว์แค่ชื่อกับจำนวน ไม่บอกว่าใช้ทำอะไร": คำอธิบายสั้น ๆ ใต้ไอเทม (ผลจริงอยู่ใน player.ts calmStart)
  var ITEM_HOW = { food_plant: 'ฝึกตัวกินพืชง่ายขึ้น · เลือกในการ์ดรอยแยก', food_meat: 'ฝึกตัวกินเนื้อ/ปลาง่ายขึ้น · เลือกในการ์ดรอยแยก', brush: 'ขุดฟอสซิล: พลาดโดนกระดูกได้อีก 1 ครั้ง', hammer: 'ขุดฟอสซิล: หินชั้นบนหายไปตั้งแต่เริ่ม' };
  var BIOME = { w: 'ริมน้ำ', f: 'ป่าทึบ', o: 'ทุ่งโล่ง', h: 'ที่สูง', g: 'ทั่วไป' };
  var ART = window.DinoArt;
  // ภาพการ์ตูนจาก art.js (Kelvin 24 ต.ค.): ตัว = สายพันธุ์ · ฟอสซิล = กระดูก · รอยเท้า
  var art = function (sp, r) { if (r && r.kind === 'tracks') return ART.icon('print', '#4a3a2a'); if (r && r.mode === 'dig') return ART.icon('bone'); return ART.sprite(sp && sp.id || (r && r.species)); };
  // ตัวการ์ตูนที่ขยับ (look.css .alive) · เสียง/เอฟเฟกต์ (fx.js) — Kelvin 24 ต.ค. "ตัวการ์ตูนเคลื่อนไหว มีเอฟเฟกต์"
  var alive = function (html, extra) { return String(html).replace('class="dt-art', 'class="dt-art alive' + (extra ? ' ' + extra : '')); };
  var FX = window.DinoFX || { sfx: function () {}, vib: function () {}, float: function () {}, burst: function () {}, confetti: function () {}, shake: function () {}, celebrate: function () {}, toggle: function () { return false; }, pref: { sfx: false } };
  var box = function (cls, html) { var e = el('span', cls); e.innerHTML = html; e.setAttribute('aria-hidden', 'true'); return e; };
  var rf = { species: {}, order: [], draft: false, list: [], range: 40, wide: 150, offset: 0, sel: null, markers: {}, at: 0, busy: false, calm: null, dig: null, use: null, done: {} };
  var tr = { list: [], range: 40, wide: 150, cd: 300000, at: 0, markers: {}, sel: null, busy: false };
  var bag = { inv: { food_plant: 0, food_meat: 0, brush: 0, hammer: 0 }, eggs: [], incubators: 1, eggs_max: 6, seen: true };
  var mmss = function (ms) { var s = Math.ceil(ms / 1000), m = Math.floor(s / 60); return m + ':' + ('0' + (s % 60)).slice(-2); };
  var left = function (r) { return Math.max(0, r.closes_at - (Date.now() + rf.offset)); };
  // รอยเท้าตัวหายาก (DT-27) ไม่มีพิกัดตัว มีแต่รอยเท้า 4 จุด → ระยะ = ถึงรอยเท้าที่ใกล้สุด
  var here = function (r) {
    var p = gps.last || gps.server; if (!p) return r.dist_m;
    if (r.kind === 'tracks') return Math.round(Math.min.apply(null, r.tracks.map(function (t) { return dist(p, t); })));
    return Math.round(dist(p, r));
  };
  var keyOf = function (r) { return r.kind === 'tracks' ? 't:' + r.track : r.id; };
  var byId = function (k) { return rf.list.filter(function (r) { return keyOf(r) === k; })[0] || (typeof dv !== 'undefined' && dv.pv && dv.pv[k]) || undefined; };
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var nameOf = function (r) { var sp = rf.species[r.species] || {}; return r.kind === 'tracks' ? 'รอยเท้าตัวหายาก' : (r.tutorial ? '🎓 ตัวแรกของคุณ: ' : '') + (r.shop ? '🏪 ' + r.shop.name + (r.shop.rare ? ' ✨ชั่วโมงตัวหายาก' : '') + ': ' : '') + (r.dinoday ? '🦖 ' : '') + (r.wide ? '⭐ ' : '') + (r.mode === 'dig' ? 'ฟอสซิล ' : '') + (sp.name_th || r.species); };

  function loadSpecies() {
    if (rf.order.length) return Promise.resolve();
    return api('/v1/species').then(function (j) { rf.draft = !!j.draft; rf.order = j.species; j.species.forEach(function (s) { rf.species[s.id] = s; }); });
  }
  var WX_ICON = { rain: '🌧️', sun: '☀️', cloud: '⛅' };
  function showWx(w) {
    if (window.DinoSky) DinoSky.set({ wx: w }); // หน้าหลัก: ฝนตก/เมฆ/แดดบนแผนที่ + ป้ายมุมซ้ายบน
    $('dt-wx').hidden = !w; if (!w) return;
    $('dt-wxtxt').textContent = WX_ICON[w.kind] + ' ' + w.th + (w.temp != null ? ' ' + Math.round(w.temp) + '°C' : '') + (w.note ? ' · ' + w.note : '');
  }
  function refreshRifts(force) {
    if (!loggedIn || (!force && Date.now() - rf.at < 5000)) return Promise.resolve();
    rf.at = Date.now();
    return Promise.all([loadSpecies(), token()]).then(function (a) { return api('/v1/rifts', a[1]); }).then(function (j) {
      rf.offset = j.server_time - Date.now(); rf.range = j.range_m || 40; rf.wide = j.wide_range_m || 150;
      showWx(j.weather); // P10 (DT-104): อากาศจริงตอนนี้ + ผลต่อไดโนเสาร์ที่ออกมา
      var sel = rf.sel && byId(rf.sel);
      rf.list = j.rifts || [];
      // คำตอบที่ส่งมาก่อนฝึกสำเร็จอาจมาถึงทีหลัง: ตัวที่ฝึก/ขุดสำเร็จในเครื่องนี้แล้วต้องยังขึ้นว่าสำเร็จ
      rf.list.forEach(function (r) { if (rf.done[r.id]) r.calmed = true; });
      if (sel && !byId(rf.sel)) {
        if (sel.kind === 'tracks') { // เดินตามรอยจนถึง → ตัวหายากโผล่ เปิดการ์ดตัวนั้นแทนรอยเท้า
          var found = rf.list.filter(function (r) { return r.kind === 'rift' && r.rarity === 'rare'; }).sort(function (a, b) { return here(a) - here(b); })[0];
          rf.sel = null; renderRifts(); if (found) { selectRift(keyOf(found)); msg('เจอแล้ว! ตัวหายากโผล่จากรอยแยกตรงหน้า'); } else closeRift();
          return;
        }
        rf.list.push(sel); // รอยแยกที่เปิดดูอยู่ยังแสดงจนผู้เล่นปิด
      }
      renderRifts();
    }).catch(function (e) { if (e.code === 'login_required') showLogin(); });
  }
  // ฝึก/ขุดสำเร็จ: ทำเครื่องหมายทุกสำเนาของรอยแยกนี้ (รายการอาจถูกโหลดใหม่ระหว่างเล่นมินิเกม) และจำไว้กันคำตอบเก่าที่มาช้า
  function markDone(r) { r.calmed = true; rf.done[r.id] = 1; rf.list.forEach(function (x) { if (x.id === r.id) x.calmed = true; }); setTimeout(renderRifts, 0); } // วาดใหม่ทันที = เอฟเฟกต์สำเร็จขึ้นเลย
  var range = function (r) { return r.wide ? rf.wide : rf.range; };
  function rowText(r) {
    if (r.kind === 'tracks') return 'ห่าง ' + here(r) + ' ม. · ' + mmss(left(r));
    return r.calmed ? (r.mode === 'dig' ? 'ขุดแล้ว ✓' : 'ฝึกสำเร็จแล้ว ✓') : (here(r) <= range(r) ? 'ถึงแล้ว · ' : here(r) + ' ม. · ') + mmss(left(r));
  }
  function renderRifts() {
    var live = rf.list.filter(function (r) { return left(r) > 0; }).sort(function (a, b) { return (b.tutorial ? 1 : 0) - (a.tutorial ? 1 : 0) || here(a) - here(b); }); // ตัวแรกของการสอนอยู่บนสุดเสมอ (แหล่งฟอสซิลกว้าง/ตัวหายากใกล้ ๆ เคยแย่งแถวแรก)
    var ol = $('dt-riftlist'); ol.textContent = '';
    // รอยแยกกว้างที่แหล่งฟอสซิลจริง (DT-34) อยู่บนสุดเสมอ เป็นจุดหมายให้เดินไป
    var wideFirst = live.filter(function (r) { return r.wide; }).concat(live.filter(function (r) { return !r.wide; }));
    wideFirst.slice(0, 4).forEach(function (r) {
      var sp = rf.species[r.species] || {}, k = keyOf(r), b = el('button', 'r-' + r.rarity);
      b.type = 'button'; b.setAttribute('data-id', k); b.setAttribute('data-kind', r.kind || 'rift');
      var be = b.appendChild(box('e', r.calmed ? ART.sprite(r.species) : art(sp, r))); if (r.calmed) be.classList.add(r.mode === 'dig' ? 'dug' : 'calm'); // สำเร็จแล้ว: ตัวนั้นในวงแสง (look.css)
      b.appendChild(el('span', 'n', nameOf(r) + ' · ' + (RARITY[r.rarity] || '')));
      var d = b.appendChild(el('span', 'd', rowText(r))); if (r.kind !== 'tracks' && here(r) <= range(r) && !r.calmed) d.classList.add('ok');
      b.addEventListener('click', function () { selectRift(k); });
      ol.appendChild(document.createElement('li')).appendChild(b);
    });
    $('dt-nearcount').textContent = live.length ? '(' + live.length + ')' : '';
    $('dt-nearempty').hidden = live.length > 0;
    drawRifts(live);
    if (rf.sel) updateRift();
    if (pg && pg.tut < 4) coach(); // แถวใหม่ไม่มีไฮไลต์ของการสอน
  }
  function marker(key, cls, at, label, onClick) {
    var m = rf.markers[key];
    if (!m) {
      var b = el('button', cls); b.type = 'button';
      b.addEventListener('click', function (ev) { ev.stopPropagation(); onClick(); });
      m = rf.markers[key] = new maplibregl.Marker({ element: b, anchor: /dt-rift-m/.test(cls) ? 'bottom' : 'center' }).setLngLat([at.lng, at.lat]).addTo(map);
    }
    m.getElement().setAttribute('aria-label', label);
    return m.getElement();
  }
  function drawRifts(live) {
    if (!map) return;
    var keep = {};
    live.forEach(function (r) {
      var k = keyOf(r), sp = rf.species[r.species] || {};
      if (r.kind === 'tracks') {
        r.tracks.forEach(function (t, i) {
          keep[k + '#' + i] = 1;
          var e = marker(k + '#' + i, 'dt-print', t, 'รอยเท้าตัวหายาก', function () { selectRift(k); });
          if (!e.firstChild) e.innerHTML = ART.icon('print', '#4a3a2a'); e.style.opacity = String(0.7 + i * 0.1); e.classList.toggle('sel', rf.sel === k);
        });
        return;
      }
      keep[k] = 1;
      var e = marker(k, 'dt-rift-m r-' + r.rarity + (r.wide ? ' wide' : ''), r, 'รอยแยก ' + nameOf(r), function () { selectRift(k); });
      // สำเร็จแล้วไม่ใช่แค่ ✓: ขุดแล้ว = ตัวที่ปลุกชีพในวงแสงทองมีประกายลอย · ฝึกสำเร็จแล้ว = ตัวนั้นในวงรุ้งมีหัวใจลอย (look.css .dt-rift-m.done)
      var want = (r.calmed ? (r.mode === 'dig' ? 'dug:' : 'calm:') : '') + r.species;
      if (!e.firstChild || e.getAttribute('data-sp') !== want) { e.innerHTML = r.calmed ? alive(ART.sprite(r.species)) + '<span class="dt-donebadge" aria-hidden="true">' + (r.mode === 'dig' ? '🦴' : '💖') + '</span>' : alive(art(sp, r)); e.setAttribute('data-sp', want); }
      e.classList.toggle('done', !!r.calmed); e.classList.toggle('dug', !!r.calmed && r.mode === 'dig'); e.classList.toggle('calm', !!r.calmed && r.mode !== 'dig'); e.classList.toggle('sel', rf.sel === k);
    });
    Object.keys(rf.markers).forEach(function (id) { if (!keep[id]) { rf.markers[id].remove(); delete rf.markers[id]; } });
    w3Rifts(live);
  }
  function selectRift(k) {
    var r = byId(k); if (!r) return;
    if (sheetMin) { sheetMin = false; setSheet(false); }
    rf.sel = k; rf.use = null; $('dt-near').hidden = true; $('dt-traces').hidden = true; $('dt-stations').hidden = true; $('dt-rift').hidden = false; $('dt-daily').hidden = true;
    var sp = rf.species[r.species] || {}, tracks = r.kind === 'tracks';
    $('dt-remoji').innerHTML = alive(art(sp, r)); $('dt-remoji').className = 'dt-riftemoji r-' + r.rarity;
    $('dt-rname').textContent = nameOf(r); $('dt-rar').hidden = tracks || r.mode === 'dig' || !window.DinoAR; $('dt-rsci').textContent = tracks ? 'ยังไม่รู้ว่าเป็นตัวอะไร' : sp.name_sci || '';
    $('dt-rrarity').textContent = RARITY[r.rarity] || ''; $('dt-rrarity').className = 'dt-chip rarity r-' + r.rarity;
    $('dt-rbiome').textContent = tracks ? '' : r.wide ? 'รอยแยกกว้าง · ' + (r.site && r.site.name || 'แหล่งฟอสซิลจริง') : (BIOME[r.biome] || BIOME.g) + (r.hot ? ' · ย่านชุมชน' : ''); $('dt-rbiome').className = 'dt-chip' + (r.hot || r.wide ? ' hot' : '');
    $('dt-rbiome').hidden = tracks;
    $('dt-rdiet').textContent = tracks ? '' : DIET[sp.diet] || ''; $('dt-rdiet').hidden = tracks;
    $('dt-rperiod').textContent = tracks ? '' : (sp.period || '') + (sp.mya ? ' · ' + sp.mya + ' ล้านปี' : ''); $('dt-rperiod').hidden = tracks;
    $('dt-calmbtn').hidden = tracks; $('dt-calmbtn').textContent = r.mode === 'dig' ? 'ขุดฟอสซิล' : 'ฝึกไดโน';
    Object.keys(rf.markers).forEach(function (m) { rf.markers[m].getElement().classList.toggle('sel', m === k || m.indexOf(k + '#') === 0); });
    var at = tracks ? r.tracks[r.tracks.length - 1] : r;
    var zz = w3Ready() && !tracks && r.mode !== 'dig' ? Math.min(22, Math.max(18, z3d(lenOf(r.species), at.lat) + 1.2)) : 17; // P7: ซูมพอเห็นตัวขนาดจริง
    if (map) { setFollow(false); if (w3.cam) camChar(false); map.easeTo({ center: [at.lng, at.lat], zoom: Math.max(map.getZoom(), zz), duration: 600 }); }
    moodTag(); updateRift(); tutDone(2);
  }
  function closeRift() {
    rf.sel = null; rf.use = null; $('dt-rift').hidden = true; $('dt-calmfab').hidden = true; $('dt-rmood').hidden = true; if (pg.p) renderDaily(pg.p.daily); $('dt-near').hidden = !loggedIn; $('dt-traces').hidden = !loggedIn; if (loggedIn) renderStations();
    Object.keys(rf.markers).forEach(function (k) { rf.markers[k].getElement().classList.remove('sel'); });
    renderRifts();
  }
  $('dt-rclose').addEventListener('click', closeRift);
  if (TEST) window.__dtRifts = { has: function (k) { return !!byId(k); }, select: function (k) { selectRift(k); }, at: function (k) { var r = byId(k); return r && { lat: r.lat, lng: r.lng }; }, ar: function (k) { var r = byId(k); return !!r && r.kind !== 'tracks' && r.mode !== 'dig' && left(r) > 0 && here(r) <= 500; } }; // ทดสอบในเครื่องเท่านั้น
  // DT-165: ปุ่มฝึกไดโนลอยเหนือแผงล่าง โผล่ทันทีที่เลือกตัว (แตะตัว/หมุด/รายการ) ไม่ต้องเลื่อนหาในแผง
  function calmFab(r, l, d, near) {
    var b = $('dt-calmfab'); if (!b) return;
    var show = !!r && r.kind !== 'tracks' && !r.calmed && l > 0 && r.attempts_left > 0 && !$('dt-calm').open && !$('dt-dig').open;
    b.hidden = !show; if (!show) return;
    var dig = r.mode === 'dig';
    b.textContent = !near ? `🚶 เดินเข้าไปอีก ${d - range(r)} ม.` : dig ? '⛏️ ขุดฟอสซิล' : '💗 ฝึกไดโน';
    b.disabled = !near || rf.busy; b.classList.toggle('go', near);
    calmFabPos();
  }
  function calmFabPos() { var b = $('dt-calmfab'); if (!b || b.hidden) return; var top = $('dt-sheet').getBoundingClientRect().top; b.style.top = Math.max(130, top - 66) + 'px'; }
  window.addEventListener('resize', calmFabPos);
  $('dt-calmfab').addEventListener('click', function () { if (!$('dt-calmbtn').disabled) startCalm(); });
  function updateRift() {
    var r = rf.sel && byId(rf.sel); if (!r) return;
    var l = left(r), d = here(r), near = d <= range(r), dig = r.mode === 'dig';
    if (r.kind === 'tracks') {
      $('dt-rleft').textContent = l > 0 ? 'รอยยังสด · จางใน ' + mmss(l) : 'รอยจางหายแล้ว';
      var tm = r.touch_m || 60; if (d <= tm && Date.now() - (rf.pokeT || 0) > 8000) { rf.pokeT = Date.now(); refreshRifts(true); } // DT-186: ถึงรอยเท้าแล้ว = ขอรายการใหม่ทันที (มันจะออกมา)
      $('dt-rdist').textContent = 'รอยเท้าใกล้สุด ' + d + ' ม.' + (d > tm ? ' · เดินอีก ' + (d - tm) + ' ม.' : ''); $('dt-rdist').className = d <= tm ? 'ok' : '';
      $('dt-rtries').textContent = '—';
      $('dt-rhint').textContent = 'ตัวหายากทิ้งรอยเท้าไว้ 4 รอย เดินไปใกล้รอยไหนก็ได้ (ไม่เกิน ' + tm + ' ม.) แล้วมันจะเดินออกมาหาคุณเอง ไม่ต้องตามเข้าซอยหรือที่ที่เข้าไม่ได้'; // DT-186
      return;
    }
    $('dt-rleft').textContent = r.calmed ? (dig ? 'ปลุกชีพแล้ว ✓' : 'ฝึกสำเร็จแล้ว ✓') : l > 0 ? 'เปิดอยู่ · ปิดใน ' + mmss(l) : 'ปิดแล้ว';
    $('dt-rdist').textContent = d + ' ม.' + (near ? ' · ถึงแล้ว' : ''); $('dt-rdist').className = near ? 'ok' : '';
    $('dt-rtries').textContent = r.calmed ? '—' : 'เหลือ ' + r.attempts_left + ' ครั้ง';
    $('dt-calmbtn').disabled = r.calmed || l <= 0 || r.attempts_left <= 0 || !near || rf.busy;
    calmFab(r, l, d, near);
    renderUse(r, !(r.calmed || l <= 0 || r.attempts_left <= 0));
    $('dt-rhint').textContent = r.calmed ? (dig ? 'ปลุกชีพจากฟอสซิลแล้ว อยู่ในสวนไดโน 🦕' : 'มันเลือกอยู่ในยุคของคุณแล้ว ดูได้ในสวนไดโน 🦕')
      : l <= 0 ? 'รอยแยกปิดแล้ว ' + (dig ? 'ฟอสซิลจมกลับลงไป' : 'มันจางหายกลับไปยุคของมัน')
      : r.attempts_left <= 0 ? CALM_ERR.no_attempts
      : !near ? 'เดินเข้าไปอีก ' + (d - range(r)) + ' ม. (ต้องห่างไม่เกิน ' + range(r) + ' ม.)'
      : r.came ? '🐾 มันตามรอยเท้าออกมาหาคุณแล้ว ฝึกได้ตรงนี้เลย'
      : dig ? 'ร่องรอยโบราณที่หลุดมากับรอยแยก ขุดให้ครบทุกชิ้นแล้วปลุกชีพ'
      : d <= 15 ? 'ใกล้มาก รอยแยกนิ่งขึ้น จับจังหวะง่ายขึ้น' : '';
  }
  function tick() {
    if (!rf.list.length) return;
    var n = rf.list.length;
    rf.list = rf.list.filter(function (r) { return left(r) > 0 || keyOf(r) === rf.sel; });
    if (rf.list.length !== n) { renderRifts(); return; }
    var rows = $('dt-riftlist').querySelectorAll('button');
    for (var i = 0; i < rows.length; i++) { var r = byId(rows[i].getAttribute('data-id')); if (r) rows[i].querySelector('.d').textContent = rowText(r); }
    updateRift();
  }
  function tickTraces() { if (tr.list.length && !$('dt-traces').hidden) renderTraces(); }

  // ฝึกไดโน: เซิร์ฟเวอร์ให้จังหวะหัวใจ → แตะตาม → ส่งเวลาที่แตะกลับไปให้เซิร์ฟเวอร์ให้คะแนนเอง (หน้านี้ไม่ได้บอกว่าฝึกได้)
  // ขุดฟอสซิล: เซิร์ฟเวอร์ให้ตำแหน่งกระดูก → ขุด → ส่งลำดับการแตะไปให้เซิร์ฟเวอร์เล่นซ้ำเอง
  function fresh() { // ยืนนิ่งนาน ๆ ตำแหน่งบนเซิร์ฟเวอร์จะเก่า → ส่งล่าสุดก่อนเริ่ม
    if (!gps.last || (Date.now() - gps.sentAt < 20000 && gps.sentFix && dist(gps.sentFix, gps.last) < 5)) return Promise.resolve();
    return sendPos(gps.last, true);
  }
  function stopCalm() { var st = rf.calm; if (st) { st.done = true; st.timers.forEach(clearTimeout); clearInterval(st.clock); } rf.calm = null; if (TEST) window.__dtCalm = null; var rings = $('dt-heart').querySelectorAll('.dt-ring'); for (var i = 0; i < rings.length; i++) rings[i].remove(); }
  function calmEnd(text, cls, again) { var r = $('dt-calmresult'); r.textContent = text; r.className = 'dt-calmresult ' + (cls || ''); $('dt-calmagain').hidden = !again; $('dt-heart').disabled = true; }
  function calmErr(e) { if (e.code === 'too_far' && e.body) return 'อยู่ห่าง ' + e.body.dist_m + ' ม. ต้องไม่เกิน ' + e.body.range_m + ' ม. เดินเข้าไปอีกหน่อย'; return CALM_ERR[e.code] || ERR[e.code] || 'เชื่อมต่อรอยแยกไม่ได้ ลองใหม่อีกครั้ง'; }
  function startCalm() {
    var r = rf.sel && byId(rf.sel); if (!r || rf.busy || r.kind === 'tracks') return;
    var sp = rf.species[r.species] || {}, dig = r.mode === 'dig';
    stopCalm(); stopDig(); rf.busy = true; updateRift();
    var dlg = $(dig ? 'dt-dig' : 'dt-calm'), other = $(dig ? 'dt-calm' : 'dt-dig');
    if (other.open) other.close();
    if (dig) { $('dt-digtitle').textContent = 'ขุดฟอสซิล ' + (sp.name_th || ''); $('dt-diggrid').textContent = ''; $('dt-digfb').textContent = ''; digEnd('กำลังเชื่อมต่อรอยแยก…', '', false); }
    else {
      $('dt-calmtitle').textContent = 'ฝึก ' + (sp.name_th || 'สัตว์');
      $('dt-calmtip').textContent = 'แตะหัวใจตอนที่วงแหวนหดลงมาพอดี ตามจังหวะหัวใจของมัน';
      $('dt-feedback').textContent = ''; $('dt-calmagain').hidden = true; $('dt-heart').disabled = true;
      calmEnd('กำลังเชื่อมต่อรอยแยก…', '', false);
    }
    if (!dlg.open) dlg.showModal();
    if (!dig) calm3.prepare(r);
    var end = dig ? digEnd : calmEnd, tok;
    fresh().then(token).then(function (t) {
      tok = t;
      var body = { rift: r.id }; if (rf.use) body.use = rf.use;
      return api('/v1/rifts/start', tok, body).catch(function (e) {
        if (e.code !== 'stale_position' || !gps.last) throw e;
        return sendPos(gps.last, true).then(function () { return api('/v1/rifts/start', tok, body); });
      });
    }).then(function (c) { r.attempts_left = c.attempts_left; rf.use = null; if (c.inv) bag.inv = c.inv; if (c.mode === 'dig') playDig(r, c, tok); else calm3.ready(2500).then(function () { if ($('dt-calm').open) play(r, c, tok); }); })
      .catch(function (e) { rf.busy = false; end(calmErr(e), 'lose', false); if (e.code === 'no_attempts') r.attempts_left = 0; if (e.code === 'already_calmed') markDone(r); updateRift(); refreshRifts(true); });
  }

  // ── ขุดฟอสซิล (DT-28): ดิน 2 ชั้นต่อช่อง แตะ/ลากนิ้ว = ขุด 1 ชั้น · ช่องที่มีกระดูกจะดูต่างไปหลังขุดชั้นแรก · ทุบกระดูกที่โผล่แล้ว = ร้าว ──
  function stopDig() { var st = rf.dig; if (st) { st.done = true; clearInterval(st.timer); clearTimeout(st.end); } rf.dig = null; if (TEST) window.__dtDig = null; }
  function digEnd(text, cls, again) { var r = $('dt-digresult'); r.textContent = text; r.className = 'dt-calmresult ' + (cls || ''); $('dt-digagain').hidden = !again; }
  function playDig(r, c, tok) {
    var grid = $('dt-diggrid'), n = c.grid.cols * c.grid.rows, bone = {}, cells = [];
    c.bones.forEach(function (i) { bone[i] = 1; });
    var st = rf.dig = { r: r, c: c, tok: tok, t0: performance.now(), taps: [], dirt: [], cracks: 0, done: false, last: -1 };
    grid.textContent = ''; grid.style.gridTemplateColumns = 'repeat(' + c.grid.cols + ', 1fr)';
    for (var i = 0; i < n; i++) {
      st.dirt.push(c.grid.layers);
      var b = el('button', 'd' + c.grid.layers); b.type = 'button'; b.setAttribute('data-i', i); b.setAttribute('aria-label', 'ดิน'); grid.appendChild(b); cells.push(b);
    }
    st.cells = cells; st.bone = bone;
    digEnd('', '', false); $('dt-digfb').textContent = '';
    var bar = $('dt-digtime');
    st.timer = setInterval(function () { bar.style.transform = 'scaleX(' + Math.max(0, 1 - (performance.now() - st.t0) / c.duration_ms) + ')'; }, 200);
    st.end = setTimeout(function () { finishDig(st); }, c.duration_ms);
    if (TEST) window.__dtDig = { bones: c.bones, dig: function (i) { digAt(i); } }; // ทดสอบในเครื่องเท่านั้น
  }
  // Kelvin 30 ต.ค. ภาพหน้าจอ "เช็ครูปฟอสซิลไม่แสดง": เดิมเป็นอีโมจิ 🦴 ในตัวอักษร (บางเครื่องไม่ขึ้น) → ภาพกระดูก SVG ของเกมเอง
  // หันตามโครงกระดูก: มีชิ้นข้าง ๆ ซ้าย/ขวา = แนวนอน · บน/ล่าง = แนวตั้ง · ขุดครบ = ตัวไดโนเสาร์ปรากฏเหนือโครงกระดูก (ปลุกชีพ)
  function boneArt(st, i) {
    var cols = st.c.grid.cols, isB = function (k) { return k >= 0 && k < st.dirt.length && st.bone[k]; };
    var h = (i % cols > 0 && isB(i - 1)) || (i % cols < cols - 1 && isB(i + 1)), v = isB(i - cols) || isB(i + cols);
    // ทิศของกระดูกตามเพื่อนบ้าน: แนวนอน 0° แนวตั้ง 90° เป็นกลุ่ม/เดี่ยว เฉียง · ภาพ SVG ต้นแบบเอียง 45° ส่วนภาพ 3 มิติวางแนวนอน
    var deg = (h && !v ? 0 : v && !h ? 90 : -35) - (ART.is3d() ? 0 : 45);
    st.cells[i].innerHTML = '<span class="dt-bonei" style="transform:rotate(' + deg + 'deg)">' + ART.icon('bone', '#f6efdc') + '</span>';
  }
  function digAt(i) {
    var st = rf.dig; if (!st || st.done || i < 0 || i >= st.dirt.length || st.taps.length >= 400) return;
    st.taps.push([Math.round(performance.now() - st.t0), i]);
    var b = st.cells[i], fb = $('dt-digfb');
    if (st.dirt[i] > 0) {
      st.dirt[i]--;
      b.className = 'd' + st.dirt[i] + (st.bone[i] && st.dirt[i] > 0 ? ' hint' : '') + (st.bone[i] && st.dirt[i] === 0 ? ' bone' : '');
      b.setAttribute('aria-label', st.dirt[i] ? (st.bone[i] ? 'มีอะไรแข็ง ๆ' : 'ดิน') : st.bone[i] ? 'ร่องรอยโบราณ' : 'ว่าง');
      FX.sfx('dig');
      if (st.bone[i] && st.dirt[i] === 0) { boneArt(st, i); fb.textContent = 'เจอร่องรอยโบราณ!'; fb.className = 'dt-feedback hit'; FX.sfx('hit'); FX.burst(b, '#fff3c4', 6); }
    } else if (st.bone[i]) {
      FX.sfx('crack'); FX.vib(40); FX.shake($('dt-diggrid'));
      st.cracks++; b.className = 'd0 bone crack'; if (!b.firstChild) boneArt(st, i); fb.textContent = 'ร่องรอยโบราณร้าว! (' + st.cracks + ')'; fb.className = 'dt-feedback miss';
    }
    if (st.c.bones.every(function (k) { return st.dirt[k] === 0; })) setTimeout(function () { finishDig(st); }, 250);
  }
  (function () {
    var down = false, g = $('dt-diggrid');
    var at = function (ev) { var t = document.elementFromPoint(ev.clientX, ev.clientY); return t && t.parentNode === g ? +t.getAttribute('data-i') : -1; };
    g.addEventListener('pointerdown', function (ev) { ev.preventDefault(); down = true; var i = at(ev); if (rf.dig) rf.dig.last = i; digAt(i); });
    g.addEventListener('pointermove', function (ev) { if (!down || !rf.dig) return; var i = at(ev); if (i >= 0 && i !== rf.dig.last) { rf.dig.last = i; digAt(i); } });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { g.addEventListener(n, function () { down = false; }); });
    g.addEventListener('keydown', function (ev) { if ((ev.key === ' ' || ev.key === 'Enter') && ev.target.parentNode === g) { ev.preventDefault(); digAt(+ev.target.getAttribute('data-i')); } });
  })();
  function finishDig(st) {
    if (st.done) return;
    st.done = true; clearInterval(st.timer); clearTimeout(st.end);
    digEnd('กำลังส่งผลการขุดให้รอยแยก…', '', false);
    api('/v1/rifts/finish', st.tok, { rift: st.r.id, attempt: st.c.attempt, taps: st.taps }).then(function (k) {
      rf.busy = false; st.r.attempts_left = k.attempts_left; gotProgress(k.progress); if (k.calmed) tutDone(3);
      var sp = rf.species[st.r.species] || {};
      if (k.calmed) FX.celebrate($('dt-digresult'), '+1 🦕'); else FX.sfx('lose');
      if (k.calmed) { var rv = el('div', 'dt-digrevive'); rv.setAttribute('aria-hidden', 'true'); rv.innerHTML = alive(ART.sprite(st.r.species)); $('dt-diggrid').appendChild(rv); }
      if (k.calmed) { markDone(st.r); digEnd('ขุดครบ! ปลุกชีพ ' + (sp.name_th || '') + ' สำเร็จ พาเข้าสวนไดโนแล้ว' + (k.cracks ? ' (ร่องรอยโบราณร้าว ' + k.cracks + ')' : ''), 'win', false); }
      else digEnd('ยังไม่สำเร็จ: เจอร่องรอยโบราณ ' + k.cleared + ' จาก ' + k.bones + ' ชิ้น · ร่องรอยโบราณร้าว ' + k.cracks + ' (ได้ไม่เกิน ' + k.cracks_ok + ') · เหลือ ' + k.attempts_left + ' ครั้ง', 'lose', k.attempts_left > 0 && here(st.r) <= rf.range && left(st.r) > 0);
      renderRifts();
    }).catch(function (e) { rf.busy = false; digEnd(calmErr(e), 'lose', false); refreshRifts(true); });
  }
  function closeDig() { stopDig(); rf.busy = false; if ($('dt-dig').open) $('dt-dig').close(); updateRift(); }
  $('dt-digagain').addEventListener('click', startCalm);
  $('dt-digclose').addEventListener('click', closeDig);
  $('dt-dig').addEventListener('close', function () { if (rf.dig) closeDig(); });
  // ── ฝึกไดโน = ด่านบอสแบบ RPG (Kelvin 25 ต.ค.: "แอฟเฟคสุดอลังการ ภาพ เสียง เครื่องสั่น" · "ตัวง่าย 2 ด่าน ตัวกลาง 3-4 ตัวยาก 5-6") ──
  //   เซิร์ฟเวอร์ให้จังหวะทุกด่าน (phases) และตัดสินผลเอง · หน้าเกมแค่แสดง: แถบความดุร้ายลดลงทุกครั้งที่ตรงจังหวะ
  //   PERFECT / GREAT / MISS · คอมโบ (ทุก 10 = สกิล) · เปิดด่านด้วยชื่อด่าน + คำราม + สั่นยาว · ระหว่างด่านพักหายใจ · ชนะ = แฟนแฟร์ + พลุ
  // #สุ่มเกมด่าน (Kelvin 29 ต.ค. "ตอนนี้ minigame ฝึกไดโนทั้ง 6 ด่าน เป็นเกมส์เดียวกันหมดหรือหลากหลายเกมส์สุ่มด่านกัน" → #สุ่มเกมด่าน):
  // แต่ละด่านเป็นเกมต่างกัน แต่ทุกเกม = 1 การกระทำต่อ 1 จังหวะ → เซิร์ฟเวอร์ตัดสินจากเวลาเหมือนเดิม (ไม่ต้องเชื่อหน้าเกม)
  // · ด่านแรก = แตะหัวใจเสมอ (ที่การสอนเล่นสอน) · เกมของด่านมาจากเซิร์ฟเวอร์ (phases[k].game) · เซิร์ฟเวอร์รุ่นก่อน = สุ่มจากรหัสรอบในเครื่อง
  var CGAME = {
    heart: { name: '💓 แตะหัวใจ', tip: 'แตะหัวใจตอนที่วงแหวนหดลงมาพอดี' },
    target: { name: '🎯 แตะเป้า', tip: 'แตะเป้าที่โผล่ขึ้นมา ตอนวงแหวนหดลงพอดี' },
    swipe: { name: '👆 ปัดตามลูกศร', tip: 'ปัดนิ้วบนหัวใจไปทางลูกศร ตอนวงแหวนหดลงพอดี' },
    // DT-195 (Kelvin 6 พ.ย. ภาพหน้าจอเกมกดค้าง "เปลี่ยนเกมส์นี้ออก หาเกมส์อื่นใส่แทน และเพิ่มเกมส์มาใหม่อีก 5 รูปแบบ ที่เล่นง่าย สนุกและเพลินๆ อยากเล่นซ้ำ"):
    // ✊ กดค้าง ออก → 🍖 ป้อนอาหาร แทน + ใหม่ 5 เกม · ทุกเกมยังเป็น 1 การกระทำต่อ 1 จังหวะ เซิร์ฟเวอร์ตัดสินจากเวลาเหมือนเดิม
    feed: { name: '🍖 ป้อนอาหาร', tip: 'แตะหัวใจตอนอาหารตกถึงปากพอดี' },
    drum: { name: '🥁 ตีกลอง', tip: 'ตีกลองข้างที่สว่าง ตอนวงแหวนหดลงพอดี' },
    stars: { name: '⭐ เก็บดาว', tip: 'แตะช่องที่ดาวตกลงมา ตอนดาวถึงเส้นพอดี' },
    bubble: { name: '🫧 ป๊อปฟองสบู่', tip: 'แตะฟองที่ลอยขึ้นมา ตอนวงแหวนหดลงพอดี' },
    color: { name: '🎨 จับคู่สี', tip: 'แตะปุ่มสีเดียวกับวงแหวนสีที่หดลงมา ตอนหดถึงวงกลางพอดี' },
    pet: { name: '🤚 ลูบหัว', tip: 'ลูบนิ้วบนหัวใจ (ลากสั้น ๆ ทางไหนก็ได้) ตอนวงแหวนหดลงพอดี' }
  };
  // DT-195: เกมปุ่มเลือก (ตีกลอง 2 ปุ่ม · เก็บดาว 3 ช่อง · จับคู่สี 3 สี) — ปุ่มที่ถูกของแต่ละจังหวะมาจากรหัสรอบ (เหมือนทิศของเกมปัด)
  var PADS = { drum: ['🥁', '🥁'], stars: ['', '', ''], color: ['#ff5d8f', '#35c2ff', '#ffd23f'] }, PADN = { drum: 2, stars: 3, color: 3 }, FOODS = ['🍖', '🍗', '🥩', '🍓', '🍉', '🥬'];
  var DIRS = ['up', 'right', 'down', 'left'];
  // DT-190 (Kelvin 2 พ.ย. ภาพหน้าจอ "แก้ให้ลูกศรในเกมส์ขนาดใหญ่เท่ากัน"): ⬆➡⬇⬅ เป็นอีโมจิคนละแบบบน Android ขนาดไม่เท่ากัน → ลูกศรวาดเองแบบเดียว หมุนตามทิศ (look.css .d-*)
  // DT-198 (Kelvin 6 พ.ย. "ปรับรูปลูกศรน่ารักๆ ให้ลูกศรมีแอฟเฟคเพิ่ม"): ลูกศรตัวกลมมน สีลูกกวาด หน้ายิ้ม แก้มแดง + แสงเรือง ลูกศรเล็กวิ่งนำทาง ประกายดาว
  //   ปัดถูก = ลูกศรพุ่งออกไปทางนั้น (ทิ้งแสง) · ปัดผิด = ส่ายหัว · ทุกทิศขนาดเท่ากัน (DT-190: หมุนทั้งชิ้น แต่หน้าหมุนกลับให้ตั้งตรงเสมอ)
  var ARROW_SVG = '<svg viewBox="0 0 100 100" width="100%" height="100%"><defs><linearGradient id="dtArrG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff59a"/><stop offset=".45" stop-color="#ffb8e2"/><stop offset="1" stop-color="#ff6fbf"/></linearGradient></defs>' +
    '<path d="M50 5Q54 5 57 8L91 43Q96 50 88 52L69 52L69 85Q69 94 60 94L40 94Q31 94 31 85L31 52L12 52Q4 50 9 43L43 8Q46 5 50 5Z" fill="url(#dtArrG)" stroke="#2b1f3a" stroke-width="6" stroke-linejoin="round"/>' +
    '<path d="M43 17L21 40" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".85"/><path d="M38 60L38 82" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".5"/>' +
    '<g class="dt-face"><ellipse cx="42" cy="65" rx="4" ry="5.5" fill="#2b1f3a"/><ellipse cx="58" cy="65" rx="4" ry="5.5" fill="#2b1f3a"/><circle cx="43.3" cy="63" r="1.7" fill="#fff"/><circle cx="59.3" cy="63" r="1.7" fill="#fff"/>' +
    '<ellipse cx="37" cy="74" rx="4" ry="2.4" fill="#ff4f9e" opacity=".55"/><ellipse cx="63" cy="74" rx="4" ry="2.4" fill="#ff4f9e" opacity=".55"/><path d="M45.5 74Q50 79 54.5 74" stroke="#2b1f3a" stroke-width="3" fill="none" stroke-linecap="round"/></g></svg>';
  var ARROW_HTML = '<i><b class="dt-chev"><s></s><s></s><s></s></b><u>' + ARROW_SVG + '</u><em class="s1">✦</em><em class="s2">✦</em><em class="s3">✧</em></i>';
  function hnum(x) { var h = 2166136261; String(x).split('').forEach(function (ch) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }); return h; }
  function calmGames(c, phases) {
    var f = TEST && /[?&]calmgames=([a-z,]+)/.exec(location.search), list = f ? f[1].split(',') : null, out = []; // ?calmgames= เฉพาะเทสต์ในเครื่อง
    phases.forEach(function (ph, k) {
      var g = list ? list[k % list.length] : ph.game;
      if (!CGAME[g]) { if (k === 0) g = 'heart'; else { var pool = Object.keys(CGAME).filter(function (x) { return x !== out[k - 1]; }); g = pool[hnum((c.attempt || '') + ':' + k) % pool.length]; } }
      out.push(g);
    });
    return out;
  }
  function gameAt(st, b) { var k = 0; st.phases.forEach(function (ph, i) { if (b >= ph.start) k = i; }); return st.games[k]; }
  function setGame(st, g, tip) {
    st.game = g; st.hold = false; st.sw = null;
    $('dt-calm').setAttribute('data-game', g); $('dt-heart').classList.remove('holding'); $('dt-heart').setAttribute('aria-label', CGAME[g].name);
    var bg = $('dt-bossgame'); bg.hidden = st.phases.length < 2 && g === 'heart'; bg.textContent = CGAME[g].name;
    if (tip !== false) $('dt-calmtip').textContent = CGAME[g].tip;
    var old = $('dt-pads'); if (old) old.remove();
    if (PADS[g]) { // ปุ่มเลือกใต้/แทนหัวใจ
      var pads = el('div', 'dt-pads g-' + g); pads.id = 'dt-pads';
      if (g === 'color') { var sw = pads.appendChild(el('div', 'dt-swatch')); sw.id = 'dt-swatch'; }
      var row = pads.appendChild(el('div', 'dt-padrow'));
      PADS[g].forEach(function (v, i) {
        var b = el('button', 'dt-pad'); b.type = 'button'; b.setAttribute('data-pad', String(i)); b.setAttribute('aria-label', CGAME[g].name + ' ' + (i + 1));
        if (g === 'color') b.style.setProperty('--pc', v); else if (v) b.innerHTML = '<span aria-hidden="true">' + v + '</span>';
        if (g === 'stars') b.appendChild(el('i', 'dt-lane'));
        b.addEventListener('pointerdown', function (ev) { if (ev.cancelable) ev.preventDefault(); picked(ev, i, b); });
        row.appendChild(b);
      });
      $('dt-cplay').appendChild(pads);
    }
  }
  // DT-195: กดปุ่มเลือก → ถูกปุ่ม = ส่งเวลาแตะ (เซิร์ฟเวอร์ตัดสิน) · ผิดปุ่ม = พลาด ไม่ส่ง
  function wantPick(st) { var t = performance.now() - st.t0, best = null; Object.keys(st.pick).forEach(function (b) { b = +b; if (!st.hit[b] && (best == null || Math.abs(b - t) < Math.abs(best - t))) best = b; }); return best; }
  function picked(ev, i, btn) {
    var st = rf.calm; if (!st || st.done || !PADS[st.game]) return;
    var b = wantPick(st); if (b == null) return;
    btn.classList.remove('press'); void btn.offsetWidth; btn.classList.add('press');
    if (st.pick[b] === i) { tap(ev, btn); if (st.game === 'stars') FX.float(btn, '⭐', '#ffe680'); }
    else { st.combo = 0; var fb = $('dt-feedback'); fb.textContent = st.game === 'color' ? 'ผิดสี' : st.game === 'drum' ? 'ผิดข้าง' : 'ผิดช่อง'; fb.className = 'dt-feedback miss'; FX.sfx('miss'); FX.rumble('miss'); FX.shake(btn); calm3.miss(st.c.beats.length); bossHud(st); }
  }
  function clearTargets() { Array.prototype.forEach.call(document.querySelectorAll('#dt-cplay .dt-target, #dt-heart .dt-arrow, #dt-cplay .dt-food, #dt-heart .dt-petcue, #dt-cplay .dt-star, #dt-cplay .dt-ring'), function (x) { x.remove(); }); Array.prototype.forEach.call(document.querySelectorAll('#dt-pads .dt-glow'), function (x) { x.remove(); }); }
  var BOSS_PH = ['สบตา', 'คลื่นคำราม', 'พายุอารมณ์', 'หัวใจเต้นรัว', 'ฝ่ารอยแยกเวลา', 'ใจต่อใจ'];
  var BOSS_COL = ['#35f2ff', '#ffc94d', '#ff7a45', '#ff4fb8', '#b07cff', '#7cf2b0'];
  function bossHud(st) {
    var c = st.c, done = Math.min(1, st.hits / Math.max(1, Math.ceil(c.beats.length * (c.need || 0.6))));
    $('dt-bosshp').style.width = Math.round((1 - done) * 100) + '%';
    clearTimeout(st.ghostT); st.ghostT = setTimeout(function () { $('dt-bossghost').style.width = Math.round((1 - done) * 100) + '%'; }, 450);
    $('dt-bosscombo').textContent = st.combo >= 2 ? 'COMBO ×' + st.combo : '';
    $('dt-bosscombo').classList.toggle('hot', st.combo >= 10);
  }
  function play(r, c, tok) {
    var heart = $('dt-heart'), LEAD = 700, dlg = $('dt-calm'), sp = rf.species[r.species] || {};
    var phases = c.phases && c.phases.length ? c.phases : [{ start: 0, end: c.duration_ms }];
    calmEnd('', '', false);
    heart.className = 'dt-heart r-' + r.rarity; heart.disabled = false; heart.focus();
    if (c.near) $('dt-calmtip').textContent = 'คุณอยู่ใกล้มาก รอยแยกนิ่งขึ้น · แตะหัวใจตอนที่วงแหวนหดลงมาพอดี';
    if (c.food === 'liked') $('dt-calmtip').textContent = 'มันชอบอาหารที่ให้ จังหวะนิ่งขึ้น · แตะหัวใจตอนที่วงแหวนหดลงมาพอดี'; else if (c.food === 'ignored') $('dt-calmtip').textContent = 'มันไม่สนอาหารนี้ · แตะหัวใจตอนที่วงแหวนหดลงมาพอดี';
    heart.querySelector('.dt-heartcore').innerHTML = alive(ART.sprite(r.species));
    var st = rf.calm = { r: r, c: c, tok: tok, t0: performance.now(), taps: [], timers: [], done: false, hit: {}, hits: 0, combo: 0, best: 0, ph: -1, phases: phases, dir: {}, tgt: {}, pick: {} };
    st.games = calmGames(c, phases); clearTargets(); setGame(st, st.games[0], st.games[0] !== 'heart'); // ด่านแรกเป็นหัวใจ = คงคำแนะนำ (ใกล้มาก/อาหาร) ไว้
    calm3.start(r);
    if (TEST) window.__dtCalm = { beats: c.beats, t0: st.t0, tol: c.tol_ms, games: st.games, phases: phases, dir: st.dir, pick: st.pick }; // ทดสอบในเครื่องเท่านั้น (ข้อมูลเดียวกับที่ API ส่งมา)
    if (TEST) window.__dtCalmPose = { freeze: function () { st.timers.forEach(clearTimeout); clearInterval(st.clock); st.done = true; clearTargets(); }, game: function (g) { setGame(st, g); } }; // ภาพตัวอย่างในคู่มือ: หยุดเวลาแล้วจัดท่าทีละเฟรม
    // HUD บอส
    $('dt-boss').hidden = false; $('dt-bossname').textContent = '⚔️ ' + (sp.name_th || 'ไดโนเสาร์') + ' · ' + (RARITY[r.rarity] || '');
    $('dt-bosshp').style.width = '100%'; $('dt-bossghost').style.width = '100%'; dlg.classList.add('boss');
    FX.sfx('roar'); FX.rumble('impact'); if (!inArena()) FX.quake(dlg); FX.banner('⚔️ ' + (sp.name_th || 'บอส'), phases.length > 1 ? phases.length + ' ด่าน · สุ่มเกมทุกด่าน' : 'แตะตามจังหวะหัวใจ', '#ff4fb8', 1600);
    phases.forEach(function (ph, k) {
      st.timers.push(setTimeout(function () {
        st.ph = k; var col = BOSS_COL[k % BOSS_COL.length], last = k === phases.length - 1;
        dlg.style.setProperty('--bossc', col); dlg.setAttribute('data-phase', String(k)); calm3.phase(k, phases.length, col);
        $('dt-bossphase').textContent = phases.length > 1 ? 'ด่าน ' + (k + 1) + '/' + phases.length : '';
        if (k > 0) { clearTargets(); setGame(st, st.games[k]); FX.sfx('phase'); FX.rumble('phase'); if (!inArena()) { FX.flash(col, 450); FX.quake(dlg); } FX.banner((last && phases.length > 1 ? 'ด่านสุดท้าย · ' : 'ด่าน ' + (k + 1) + ' · ') + BOSS_PH[k % BOSS_PH.length], CGAME[st.games[k]].name, col, 1500); }
      }, Math.max(0, ph.start - (k ? 0 : -200))));
      if (k < phases.length - 1) st.timers.push(setTimeout(function () { // จบด่าน → พักหายใจ
        var inPh = c.beats.filter(function (b) { return b >= ph.start && b <= ph.end; }), got = inPh.filter(function (b) { return st.hit[b]; }).length;
        FX.sfx('skill'); FX.rumble('skill'); if (!inArena()) FX.confetti(40); calm3.clear(k); FX.banner('เคลียร์ด่าน ' + (k + 1) + '!', 'ตรงจังหวะ ' + Math.round(got / Math.max(1, inPh.length) * 100) + '% · พักหายใจ…', BOSS_COL[k % BOSS_COL.length], 2200);
      }, ph.end + 150));
      if (k < phases.length - 1) st.timers.push(setTimeout(function () { if (!st.done) FX.banner('ด่านถัดไป', CGAME[st.games[k + 1]].name, BOSS_COL[(k + 1) % BOSS_COL.length], 1400); }, ph.end + 150 + Math.min(2300, Math.max(0, (phases[k + 1].start - ph.end) / 2)))); // บอกเกมถัดไประหว่างพัก
    });
    c.beats.forEach(function (b) {
      var lead = Math.min(LEAD, b);
      var g = gameAt(st, b);
      if (g === 'swipe') st.dir[b] = DIRS[hnum(c.attempt + ':' + b) % 4];
      if (PADN[g]) st.pick[b] = hnum(c.attempt + '#' + b) % PADN[g];
      st.timers.push(setTimeout(function () {
        if (st.done) return;
        var ring = el('span', 'dt-ring'); ring.style.setProperty('--lead', lead + 'ms');
        if (PADN[g]) { // DT-195 ตีกลอง / เก็บดาว / จับคู่สี
          var pad = document.querySelector('#dt-pads [data-pad="' + st.pick[b] + '"]'); if (!pad) return;
          if (g === 'stars') { var star = el('span', 'dt-star', '⭐'); star.style.setProperty('--lead', lead + 'ms'); star.setAttribute('data-beat', String(b)); pad.appendChild(star); pad.appendChild(ring); st.timers.push(setTimeout(function () { star.remove(); ring.remove(); }, lead + c.tol_ms + 80)); return; }
          // จังหวะติดกันซ้อนกันได้ (ห่าง ≥ 0.35 วิ แต่วงแหวนเริ่มก่อน 0.7 วิ) → ทุกจังหวะมีของตัวเอง ไม่ใช้สีกลาง/คลาสร่วม
          if (g === 'color') { var swc = $('dt-swatch'); ring.classList.add('dt-cring'); ring.style.setProperty('--pc', PADS.color[st.pick[b]]); ring.setAttribute('data-beat', String(b)); if (swc) swc.appendChild(ring); st.timers.push(setTimeout(function () { ring.remove(); }, lead + c.tol_ms)); return; }
          var glow = el('i', 'dt-glow'); glow.setAttribute('data-beat', String(b)); pad.appendChild(glow); pad.appendChild(ring); st.timers.push(setTimeout(function () { glow.remove(); ring.remove(); }, lead + c.tol_ms)); return;
        }
        if (g === 'target' || g === 'bubble') { // เป้าโผล่ที่สุ่ม (จากรหัสรอบ + จังหวะ) วงแหวนหดลงบนเป้า · ฟองสบู่ = ลอยขึ้นมาถึงตอนจังหวะ
          var hh = hnum(c.attempt + '|' + b), tg = el('button', 'dt-target' + (g === 'bubble' ? ' dt-bubble' : '')); tg.type = 'button'; tg.setAttribute('data-beat', String(b)); tg.setAttribute('aria-label', g === 'bubble' ? 'ฟองที่ต้องแตะ' : 'เป้าที่ต้องแตะ');
          tg.style.left = (12 + (hh % 1000) / 1000 * 76) + '%'; tg.style.top = (g === 'bubble' ? 18 + ((hh >>> 10) % 1000) / 1000 * 40 : 12 + ((hh >>> 10) % 1000) / 1000 * 76) + '%';
          if (g === 'bubble') tg.style.setProperty('--lead', lead + 'ms');
          tg.innerHTML = '<span class="dt-tgcore" aria-hidden="true">' + (g === 'bubble' ? '🫧' : '🐾') + '</span>'; tg.appendChild(ring); $('dt-cplay').appendChild(tg);
          tg.addEventListener('pointerdown', function (ev) { if (tg.disabled) return; tg.disabled = true; tap(ev, tg); tg.classList.add('got'); if (g === 'bubble') FX.float(tg, 'POP!', '#9fe8ff'); setTimeout(function () { tg.remove(); }, 220); });
          st.timers.push(setTimeout(function () { if (!tg.disabled) { tg.disabled = true; tg.classList.add('gone'); setTimeout(function () { tg.remove(); }, 200); } }, lead + c.tol_ms + 60));
          return;
        }
        heart.appendChild(ring); st.timers.push(setTimeout(function () { ring.remove(); }, lead + 150));
        if (g === 'feed') { var fd = el('span', 'dt-food', FOODS[hnum(c.attempt + '~' + b) % FOODS.length]); fd.style.setProperty('--lead', lead + 'ms'); fd.setAttribute('aria-hidden', 'true'); $('dt-cplay').appendChild(fd); st.timers.push(setTimeout(function () { fd.remove(); }, lead + 160)); }
        if (g === 'pet') { var pc = el('span', 'dt-petcue', '🤚'); pc.setAttribute('aria-hidden', 'true'); heart.appendChild(pc); st.timers.push(setTimeout(function () { pc.remove(); }, lead + c.tol_ms)); }
        if (g === 'swipe') { var ar = el('span', 'dt-arrow d-' + st.dir[b]); ar.innerHTML = ARROW_HTML; ar.setAttribute('aria-hidden', 'true'); heart.appendChild(ar); st.timers.push(setTimeout(function () { ar.remove(); }, lead + c.tol_ms)); }
      }, b - lead));
      st.timers.push(setTimeout(function () { heart.classList.add('beat'); FX.sfx('beat'); calm3.beat(); st.timers.push(setTimeout(function () { heart.classList.remove('beat'); }, 120)); }, b));
      st.timers.push(setTimeout(function () { if (!st.hit[b] && !st.done) { if (st.combo >= 5) FX.float($('dt-heart'), 'MISS', '#ff6b6b'); st.combo = 0; bossHud(st); } }, b + c.tol_ms + 30)); // ปล่อยหลุด = คอมโบขาด
    });
    st.clock = setInterval(function () { var l = Math.max(0, c.duration_ms - (performance.now() - st.t0)); $('dt-bosstime').textContent = mmss(l); }, 250);
    bossHud(st);
    st.timers.push(setTimeout(function () { finishCalm(st); }, c.duration_ms + 150));
  }
  function tap(ev, at) {
    var st = rf.calm; if (!st || st.done) return;
    if (ev && ev.cancelable) ev.preventDefault();
    if (st.taps.length >= st.c.beats.length * 3) return; // เซิร์ฟเวอร์ไม่รับเกินนี้
    // DT-183: เวลาที่นิ้วแตะจริง (event.timeStamp) ไม่ใช่เวลาที่หน้าเว็บว่างพอจะรับ — ฉาก 3 มิติทำให้เครื่องช้ารับช้าได้ แตะตรงจังหวะต้องนับตรง
    var nowT = performance.now(), evT = ev && ev.timeStamp > 0 && Math.abs(nowT - ev.timeStamp) < 1000 ? ev.timeStamp : nowT;
    var t = Math.round(evT - st.t0), nearest = Infinity;
    st.taps.push(t);
    st.c.beats.forEach(function (b) { if (!st.hit[b] && Math.abs(b - t) < Math.abs(nearest - t)) nearest = b; });
    var fb = $('dt-feedback'), diff = t - nearest, heart = at || $('dt-heart'), tol = st.c.tol_ms;
    if (Math.abs(diff) <= tol) {
      st.hit[nearest] = 1; st.hits++; st.combo++; st.best = Math.max(st.best, st.combo);
      var perfect = Math.abs(diff) <= tol * 0.45;
      fb.textContent = perfect ? 'PERFECT!' : 'ตรงจังหวะ!'; fb.className = 'dt-feedback hit' + (perfect ? ' perfect' : '');
      FX.sfx(perfect ? 'perfect' : 'hit'); FX.rumble(perfect ? 'perfect' : 'great'); if (!inArena()) FX.burst(heart, perfect ? '#ffe680' : '#ffd34d', perfect ? 14 : 8);
      FX.float(heart, perfect ? 'PERFECT' : 'GREAT', perfect ? '#ffe680' : '#7cf2ff'); if (perfect && !inArena()) FX.flash('rgba(255,240,170,.45)', 220);
      if (st.combo % 10 === 0) { FX.sfx('combo'); FX.rumble('combo'); FX.banner('COMBO ×' + st.combo + ' 🔥', 'สกิล: คลื่นสงบใจ!', '#ffc94d', 1100); if (!inArena()) FX.confetti(30); }
      calm3.hit(st.c.beats.length, perfect, st.combo);
      if (st.game === 'feed') FX.float(heart, '😋', '#ffd34d'); else if (st.game === 'pet') FX.float(heart, '💕', '#ff8ad0');
    } else {
      st.combo = 0;
      fb.textContent = diff < 0 ? 'เร็วไป' : 'ช้าไป'; fb.className = 'dt-feedback miss';
      FX.sfx('miss'); FX.rumble('miss'); FX.shake(heart); FX.float(heart, 'MISS', '#ff6b6b'); calm3.miss(st.c.beats.length);
    }
    bossHud(st);
  }
  // การกระทำตามเกมของด่าน: แตะ (heart) · ปล่อยนิ้ว (hold) · ปัดถูกทาง (swipe) · แตะเป้า (target — ที่ตัวเป้าเอง) — ทุกแบบส่งเวลาเดียวกันให้เซิร์ฟเวอร์
  function wrongDir(want) {
    var st = rf.calm; st.combo = 0; var fb = $('dt-feedback'); fb.textContent = 'ผิดทาง ' + { up: '↑', right: '→', down: '↓', left: '←' }[want]; fb.className = 'dt-feedback miss';
    FX.sfx('miss'); FX.rumble('miss'); FX.shake($('dt-heart')); calm3.miss(st.c.beats.length); bossHud(st);
  }
  function wantDir(st) { var t = performance.now() - st.t0, best = null; Object.keys(st.dir).forEach(function (b) { b = +b; if (!st.hit[b] && (best == null || Math.abs(b - t) < Math.abs(best - t))) best = b; }); return best == null ? null : st.dir[best]; }
  function swiped(ev, d) {
    var st = rf.calm, want = wantDir(st); st.sw = null;
    var ar = document.querySelector('#dt-heart .dt-arrow:not(.fly)');
    if (want === d) { var n = st.hits; tap(ev); if (ar && st.hits > n) { ar.classList.add('fly'); setTimeout(function () { ar.remove(); }, 420); } } // DT-198: ถูก = พุ่งไปทางนั้น
    else if (want) { wrongDir(want); if (ar) { ar.classList.remove('no'); void ar.offsetWidth; ar.classList.add('no'); } } // ผิด = ส่ายหัว
  }
  var hEl = $('dt-heart');
  hEl.addEventListener('pointerdown', function (ev) {
    var st = rf.calm; if (!st || st.done) return; var g = st.game || 'heart';
    if (g === 'heart' || g === 'feed') return tap(ev);
    if (PADS[g] || g === 'target' || g === 'bubble') return;
    if (ev.cancelable) ev.preventDefault();
    if (g === 'swipe' || g === 'pet') st.sw = { x: ev.clientX, y: ev.clientY };
    try { hEl.setPointerCapture(ev.pointerId); } catch (e) {}
  });
  hEl.addEventListener('pointermove', function (ev) {
    var st = rf.calm; if (!st || st.done || (st.game !== 'swipe' && st.game !== 'pet') || !st.sw) return;
    var dx = ev.clientX - st.sw.x, dy = ev.clientY - st.sw.y; if (dx * dx + dy * dy < (st.game === 'pet' ? 24 * 24 : 30 * 30)) return;
    if (st.game === 'pet') { st.sw = null; tap(ev); return; } // ลูบ = ลากสั้น ๆ ทางไหนก็ได้
    swiped(ev, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  });
  function letGo() { var st = rf.calm; if (!st) return; st.sw = null; }
  hEl.addEventListener('pointerup', function (ev) { letGo(ev, false); });
  hEl.addEventListener('pointercancel', function (ev) { letGo(ev, true); });
  hEl.addEventListener('contextmenu', function (e) { if (rf.calm && !rf.calm.done) e.preventDefault(); }); // กดค้างบนมือถือไม่ให้เมนูเด้ง
  hEl.addEventListener('keydown', function (e) {
    var st = rf.calm, g = (st && st.game) || 'heart', K = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
    if (g === 'swipe' && K[e.key]) { e.preventDefault(); if (!e.repeat && st && !st.done) swiped(e, K[e.key]); return; }
    if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); if (e.repeat || !st || st.done) return;
    if (g === 'heart' || g === 'feed' || g === 'pet') tap(e);
    else if (g === 'target' || g === 'bubble') { var tg = document.querySelector('#dt-cplay .dt-target:not([disabled])'); if (tg) tg.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); }
  });
  document.addEventListener('keydown', function (e) { var st = rf.calm; if (!st || st.done || !PADS[st.game] || !/^[1-3]$/.test(e.key) || e.repeat) return; var b = document.querySelector('#dt-pads [data-pad="' + (+e.key - 1) + '"]'); if (b) { e.preventDefault(); picked(e, +e.key - 1, b); } }); // ปุ่มเลือก: แป้น 1–3
  function finishCalm(st) {
    if (st.done) return;
    st.done = true; $('dt-heart').disabled = true; clearTargets(); $('dt-heart').classList.remove('holding');
    calmEnd('กำลังส่งจังหวะให้รอยแยก…', '', false);
    api('/v1/rifts/finish', st.tok, { rift: st.r.id, attempt: st.c.attempt, taps: st.taps }).then(function (k) {
      rf.busy = false; st.r.attempts_left = k.attempts_left; gotProgress(k.progress); if (k.calmed) tutDone(3);
      var sp = rf.species[st.r.species] || {}, pct = Math.round(k.score * 100) + '%';
      clearInterval(st.clock); $('dt-bosshp').style.width = k.calmed ? '0%' : $('dt-bosshp').style.width;
      if (k.calmed) { FX.sfx('victory'); FX.rumble('victory'); if (!inArena()) { FX.flash('#fff6c8', 600); FX.confetti(160); } FX.banner('🏆 ฝึกสำเร็จ!', (sp.name_th || '') + ' · คอมโบสูงสุด ×' + st.best, '#ffc94d', 2600); FX.float($('dt-heart'), '+1 🦕'); var hc = $('dt-heart').querySelector('.dt-art'); if (hc) hc.classList.add('hop'); }
      else { FX.sfx('defeat'); FX.rumble('defeat'); if (!inArena()) FX.quake($('dt-calm')); FX.banner('มันยังไม่ไว้ใจ…', 'ตรงจังหวะ ' + pct, '#ff6b6b', 2000); }
      if (k.phase_scores && k.phase_scores.length > 1) $('dt-bossphase').textContent = k.phase_scores.map(function (x) { return x >= 0.85 ? '★★★' : x >= 0.6 ? '★★☆' : x >= 0.3 ? '★☆☆' : '☆☆☆'; }).join(' ');
      calm3.end(!!k.calmed);
      if (k.calmed) { markDone(st.r); calmEnd('ฝึกสำเร็จแล้ว! ' + (sp.name_th || '') + ' เลือกอยู่ในยุคของคุณ พาเข้าสวนไดโนแล้ว (ตรงจังหวะ ' + pct + ')', 'win', false); }
      else calmEnd('มันยังตื่นกลัว: ตรงจังหวะ ' + pct + ' ต้องได้ ' + Math.round(k.need * 100) + '% · เหลือ ' + k.attempts_left + ' ครั้ง', 'lose', k.attempts_left > 0 && here(st.r) <= rf.range && left(st.r) > 0);
      renderRifts();
    }).catch(function (e) { rf.busy = false; calmEnd(calmErr(e), 'lose', false); refreshRifts(true); });
  }
  function closeCalm() { if (rf.calm && rf.calm.clock) clearInterval(rf.calm.clock); clearTargets(); $('dt-bossgame').hidden = true; $('dt-calm').removeAttribute('data-game'); stopCalm(); calm3.stop(); arenaOn(false); $('dt-calmstage').hidden = true; $('dt-boss').hidden = true; $('dt-calm').classList.remove('boss'); rf.busy = false; if ($('dt-calm').open) $('dt-calm').close(); updateRift(); }
  $('dt-calmbtn').addEventListener('click', startCalm);
  $('dt-calmagain').addEventListener('click', startCalm);
  $('dt-calmclose').addEventListener('click', function () { if (rf.calm && !rf.calm.done && !confirm('ออกจากการต่อสู้ตอนนี้ = เสียโอกาส 1 ครั้ง ออกเลยไหม?')) return; closeCalm(); });
  $('dt-calm').addEventListener('close', function () { if (rf.calm) closeCalm(); });

  // ── ร่องรอยโบราณ + สแกน (DT-30/31) ──
  function refreshTraces(force) {
    if (!loggedIn || (!force && Date.now() - tr.at < 5000)) return Promise.resolve();
    tr.at = Date.now();
    return token().then(function (t) { return api('/v1/traces', t); }).then(function (j) {
      tr.range = j.range_m || 40; tr.wide = j.wide_range_m || 150; tr.cd = j.cooldown_ms || 300000;
      var now = Date.now();
      // คำตอบที่ส่งออกไปก่อนสแกนอาจกลับมาทีหลัง: อย่าให้เวลารอสแกนที่เพิ่งได้ (จากการสแกนในหน้านี้) หายไป
      var had = {}; tr.list.forEach(function (x) { had[x.id] = x.until || 0; });
      tr.list = (j.traces || []).map(function (x) { x.until = Math.max(now + (x.scan_in_ms || 0), had[x.id] || 0); return x; }); keepNames(tr.list);
      renderTraces();
    }).catch(function (e) { if (e.code === 'login_required') showLogin(); });
  }
  var trange = function (x) { return x.special ? tr.wide : tr.range; };
  var there = function (x) { var p = gps.last || gps.server; return p ? Math.round(dist(p, x)) : x.dist_m; };
  function renderTraces() {
    var live = tr.list.slice().sort(function (a, b) { return there(a) - there(b); });
    var ol = $('dt-tracelist'); ol.textContent = '';
    live.slice(0, 3).forEach(function (x) {
      var li = document.createElement('li'), b = el('button', 'row' + (tr.sel === x.id ? ' sel' : '')), d = there(x), cd = Math.max(0, x.until - Date.now());
      b.type = 'button'; b.setAttribute('data-id', x.id);
      b.appendChild(box('e', traceArt(x)));
      b.appendChild(el('span', 'n', x.name + ' · ' + (KIND[x.kind] || x.kind)));
      var dd = b.appendChild(el('span', 'd', cd > 0 ? 'สแกนได้ใน ' + mmss(cd) : d <= trange(x) ? 'ถึงแล้ว' : d + ' ม.')); if (d <= trange(x) && cd <= 0) dd.classList.add('ok');
      b.addEventListener('click', function () { selectTrace(x.id); });
      li.appendChild(b);
      var sc = li.appendChild(el('button', 'scan' + (x.special ? ' special' : ''), 'สแกน')); sc.type = 'button'; sc.setAttribute('data-scan', x.id);
      sc.disabled = tr.busy || cd > 0 || d > trange(x);
      sc.addEventListener('click', function () { scanTrace(x.id); });
      ol.appendChild(li);
    });
    $('dt-tracecount').textContent = live.length ? '(' + live.length + ')' : '';
    $('dt-traceempty').hidden = live.length > 0;
    drawTraces(live.slice(0, 12));
  }
  function drawTraces(live) {
    if (!map) return;
    var keep = {}, isStn = {}; stn.list.forEach(function (s) { isStn[s.id] = 1; });
    live.forEach(function (x) {
      if (isStn[x.id]) return; // เป็นศูนย์ติดตามปรากฏการณ์ = หมุดศูนย์ (drawStations) แทน
      keep[x.id] = 1;
      var m = tr.markers[x.id];
      if (!m) {
        var b = el('button', 'dt-trace-m'); b.type = 'button'; b.innerHTML = traceArt(x);
        b.addEventListener('click', function (ev) { ev.stopPropagation(); selectTrace(x.id); });
        m = tr.markers[x.id] = new maplibregl.Marker({ element: b, anchor: 'bottom' }).setLngLat([x.lng, x.lat]).addTo(map);
      }
      var e = m.getElement(); e.setAttribute('aria-label', 'ร่องรอยโบราณ ' + x.name); e.classList.toggle('cd', x.until > Date.now()); e.classList.toggle('sel', tr.sel === x.id);
    });
    Object.keys(tr.markers).forEach(function (id) { if (!keep[id]) { tr.markers[id].remove(); delete tr.markers[id]; } });
    declutter();
    w3Traces(live);
  }
  function selectTrace(id) {
    var x = tr.list.filter(function (y) { return y.id === id; })[0]; if (!x) return;
    tr.sel = id; renderTraces(); $('dt-tracereport').hidden = false; $('dt-tnav').hidden = false;
    var d = there(x);
    $('dt-tracemsg').textContent = x.name + ' (' + (KIND[x.kind] || x.kind) + ')' + (x.special ? ' · แหล่งฟอสซิลจริง สแกนได้จาก ' + tr.wide + ' ม. มีโอกาสได้ไข่สูง' : '') + (d > trange(x) ? ' · เดินเข้าไปอีก ' + (d - trange(x)) + ' ม.' : ' · ถึงแล้ว กดสแกน');
    if (map) { setFollow(false); map.easeTo({ center: [x.lng, x.lat], zoom: Math.max(map.getZoom(), 16), duration: 500 }); }
  }
  // สแกน = มินิเกมถอดรหัสร่องรอยก่อน (games.js) แล้วค่อยส่งให้เซิร์ฟเวอร์ · ของที่ได้เด้งเป็นการ์ด (ไข่ = แสงทอง)
  function scanTrace(id) {
    if (tr.busy) return;
    var x = tr.list.filter(function (y) { return y.id === id; })[0];
    if (!window.DinoGames || !x) return doScan(id);
    var l = tlook(x);
    DinoGames.scan({ name: x.name, color: l[0], sym: l[1], onAgain: function () { scanTrace(id); } }).then(function (win) { if (win) doScan(id); });
  }
  function doScan(id) {
    if (tr.busy) return;
    tr.busy = true; renderTraces(); $('dt-tracemsg').textContent = 'กำลังสแกนร่องรอย…';
    var tok;
    fresh().then(token).then(function (t) {
      tok = t;
      return api('/v1/traces/scan', tok, { trace: id }).catch(function (e) {
        if (e.code !== 'stale_position' || !gps.last) throw e;
        return sendPos(gps.last, true).then(function () { return api('/v1/traces/scan', tok, { trace: id }); });
      });
    }).then(function (j) {
      tr.busy = false; gotProgress(j.progress); tutDone(5);
      var x = tr.list.filter(function (y) { return y.id === id; })[0]; if (x) x.until = Date.now() + (j.scan_in_ms || tr.cd);
      bag.inv = j.inv || bag.inv;
      var got = Object.keys(j.items || {}).map(function (k) { return (ITEM[k] ? ITEM[k][0] : k) + ' ×' + j.items[k]; });
      var sb = document.querySelector('#dt-tracelist button[data-scan="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]') || $('dt-tracemsg');
      FX.sfx('scan'); FX.burst(sb, '#bfe8ff', 12); FX.float(sb, '+' + got.length + (j.egg ? ' 🥚' : ' ✨')); FX.vib(20);
      $('dt-tracemsg').textContent = 'ได้ ' + got.join(', ') + (j.egg ? ' และไข่จากรอยแยก (' + j.egg.km + ' กม.)! ดูในกระเป๋า 🎒' : '');
      if (window.DinoGames) {
        var cards = Object.keys(j.items || {}).map(function (k) { return { html: ITEM[k] ? ART.icon(ITEM[k][1]) : '✨', label: (ITEM[k] ? ITEM[k][0] : k) + ' ×' + j.items[k] }; });
        if (j.egg) cards.push({ html: ART.icon('egg', j.egg.color), label: 'ไข่ ' + j.egg.km + ' กม.', gold: true });
        DinoGames.reveal(cards, $('dt-tracemsg').textContent, j.egg ? '🥚 ได้ไข่จากรอยแยก!' : '✨ ถอดรหัสสำเร็จ!');
      }
      if (j.egg) { bag.seen = false; badge(); refreshBag(true); }
      renderTraces();
    }).catch(function (e) {
      tr.busy = false;
      $('dt-tracemsg').textContent = e.code === 'too_far' && e.body ? 'อยู่ห่าง ' + e.body.dist_m + ' ม. ต้องไม่เกิน ' + e.body.range_m + ' ม.' : e.code === 'cooldown' && e.body ? 'เพิ่งสแกนไป รออีก ' + mmss(e.body.retry_in_ms) : calmErr(e);
      if (window.DinoGames) DinoGames.fail($('dt-tracemsg').textContent);
      if (e.code === 'cooldown' && e.body) { var x = tr.list.filter(function (y) { return y.id === id; })[0]; if (x) x.until = Date.now() + e.body.retry_in_ms; }
      renderTraces();
    });
  }

  // ── กระเป๋า + ไข่ (DT-32/33) ──
  function badge() { var b = $('dt-bagbadge'); b.hidden = bag.seen; b.textContent = '!'; }
  function hatched(list) {
    if (!list || !list.length) return;
    var names = list.map(function (h) { var sp = rf.species[h.species]; return sp ? sp.name_th : h.species; });
    msg('ไข่ฟักแล้ว! ' + names.join(', ') + ' อยู่ในสวนไดโน 🦕');
    FX.sfx('hatch'); FX.confetti(90); FX.vib([40, 30, 80]);
    bag.seen = false; badge();
    var h = $('dt-hatched'); h.textContent = 'ฟักแล้ว: ' + names.join(', ') + ' 🎉'; h.hidden = false;
  }
  function refreshBag(quiet) {
    if (!loggedIn) return Promise.resolve();
    return Promise.all([loadSpecies(), token()]).then(function (a) { return api('/v1/bag', a[1]); }).then(function (j) {
      bag.inv = j.inv; bag.eggs = j.eggs || []; bag.incubators = j.incubators || 1; bag.eggs_max = j.eggs_max || 6; if (typeof j.gems === 'number') setGems(j.gems);
      if (j.hatched && j.hatched.length) hatched(j.hatched);
      if ($('dt-bag').open) renderBag();
      if (rf.sel) updateRift();
    }).catch(function () { if (!quiet) $('dt-dexcount').textContent = ''; });
  }
  function renderBag() {
    var items = $('dt-items'); items.textContent = '';
    Object.keys(ITEM).forEach(function (k) {
      var n = bag.inv[k] || 0, d = el('div', 'dt-item' + (n ? '' : ' none'));
      d.innerHTML = ART.icon(ITEM[k][1]); d.appendChild(el('b', '', '×' + n)); d.appendChild(el('span', '', ITEM[k][0])); d.appendChild(el('small', 'dt-itemhow', ITEM_HOW[k]));
      items.appendChild(d);
    });
    var ol = $('dt-egglist'); ol.textContent = '';
    var busy = bag.eggs.filter(function (e) { return e.incubating; }).length >= bag.incubators;
    $('dt-inccount').textContent = bag.incubators;
    bag.eggs.forEach(function (e) {
      var li = el('li', e.incubating ? 'warm' : ''), pct = Math.round((e.progress || 0) * 100);
      li.appendChild(box('e', ART.icon('egg', e.km >= 10 ? '#9b4fc4' : e.km >= 5 ? '#c98a1b' : '#7bc47f')));
      var info = li.appendChild(el('div'));
      info.appendChild(el('b', '', 'ไข่ ' + e.km + ' กม.' + (e.km >= 10 ? ' (หายาก)' : e.km >= 5 ? ' (ไม่บ่อย)' : '')));
      info.appendChild(el('small', '', e.incubating ? 'กำลังฟัก · เดินแล้ว ' + e.m + ' จาก ' + e.need_m + ' ม. (' + pct + '%)' : 'ยังไม่ได้ฟัก · ต้องเดิน ' + e.need_m + ' ม.'));
      var bar = info.appendChild(el('div', 'bar')); bar.appendChild(el('span')).style.width = pct + '%';
      var btn = li.appendChild(el('button', 'inc', e.incubating ? 'กำลังฟัก' : 'ใส่ตู้ฟัก')); btn.type = 'button'; btn.disabled = e.incubating || busy; btn.setAttribute('data-egg', e.id);
      btn.addEventListener('click', function () { incubate(e.id); });
      ol.appendChild(li);
    });
    if (bag.inv.raid_pass) { var rp2 = el('div', 'dt-item'); rp2.appendChild(el('b', '', '🎫 ×' + bag.inv.raid_pass)); rp2.appendChild(el('span', '', 'บัตรรอยแยกใหญ่')); items.appendChild(rp2); }
    $('dt-eggcount').textContent = bag.eggs.length + '/' + bag.eggs_max;
    $('dt-eggempty').hidden = bag.eggs.length > 0;
  }
  function incubate(id) {
    token().then(function (t) { return api('/v1/eggs/incubate', t, { egg: id }); }).then(function (j) {
      bag.inv = j.inv || bag.inv; bag.eggs = j.eggs || bag.eggs; renderBag();
      msg('ใส่ตู้ฟักแล้ว เดินต่อเลย ยิ่งเดินไข่ยิ่งอุ่น');
    }).catch(function (e) { msg(calmErr(e), true); setTimeout(function () { msg(''); }, 4000); });
  }
  function openBag() {
    bag.seen = true; badge();
    var dlg = $('dt-bag'); if (!dlg.open) dlg.showModal();
    renderBag(); refreshBag(true);
  }
  $('dt-bagbtn').addEventListener('click', openBag);
  $('dt-bagclose').addEventListener('click', function () { $('dt-bag').close(); $('dt-hatched').hidden = true; });
  // ไอเทมที่จะใช้กับรอยแยกที่เลือก (ส่ง use ไปกับ /v1/rifts/start เซิร์ฟเวอร์เป็นคนหักและคิดผล)
  function renderUse(r, show) {
    var row = $('dt-use'), bt = $('dt-usebtns'); bt.textContent = '';
    var keys = r.mode === 'dig' ? ['brush', 'hammer'] : ['food_plant', 'food_meat'];
    var have = keys.filter(function (k) { return (bag.inv[k] || 0) > 0; });
    row.hidden = !show || !have.length;
    if (row.hidden) { if (!have.length) rf.use = null; return; }
    if (rf.use && have.indexOf(rf.use) < 0) rf.use = null;
    have.forEach(function (k) {
      var b = el('button'); b.type = 'button'; b.setAttribute('aria-pressed', rf.use === k ? 'true' : 'false'); b.setAttribute('data-use', k);
      b.innerHTML = ART.icon(ITEM[k][1]); b.appendChild(el('span', '', ITEM[k][0] + ' ×' + bag.inv[k]));
      b.addEventListener('click', function () { rf.use = rf.use === k ? null : k; renderUse(r, true); });
      bt.appendChild(b);
    });
  }

  // ── ความยินยอม (DT-40) ──
  var cs = { age: null };
  function openConsent() {
    var dlg = $('dt-consent'); if (!dlg.open) dlg.showModal();
    stat('dt-pos', 'รอการยินยอมก่อนบันทึกรอย', 'warn');
  }
  function consentState() {
    var minor = cs.age && cs.age !== '20p';
    $('dt-guardianrow').hidden = !minor;
    $('dt-consentok').disabled = !cs.age || !$('dt-locok').checked || (minor && !$('dt-guardian').checked);
  }
  Array.prototype.forEach.call($('dt-ages').querySelectorAll('button'), function (b) {
    b.addEventListener('click', function () { cs.age = b.getAttribute('data-age'); Array.prototype.forEach.call($('dt-ages').querySelectorAll('button'), function (x) { x.setAttribute('aria-checked', x === b ? 'true' : 'false'); }); consentState(); });
  });
  $('dt-locok').addEventListener('change', consentState); $('dt-guardian').addEventListener('change', consentState);
  $('dt-consent').addEventListener('cancel', function (e) { e.preventDefault(); }); // ต้องตอบก่อนเล่น
  $('dt-consentok').addEventListener('click', function () {
    $('dt-consentok').disabled = true; $('dt-consenterr').textContent = '';
    token().then(function (t) { return api('/v1/me/consent', t, { age_band: cs.age, guardian: cs.age !== '20p' ? $('dt-guardian').checked : false, version: CONSENT_VER }); })
      .then(function (r) { consentOk = true; pg.band = cs.age; DT_TRACK('consent');
        if (r && r.pioneer) { pioBadge(r.pioneer); setTimeout(function () { FX.celebrate(null, '🏅'); FX.banner('🏅 แทร็กเกอร์ผู้บุกเบิก #' + r.pioneer, 'เหรียญของ 1,000 คนแรก · อยู่ในการ์ดผู้เล่นตลอดไป', '#ffc94d', 2600); }, 400); } shareUI(); $('dt-consent').close(); stat('dt-pos', 'รอสัญญาณ GPS', ''); if (gps.last) sendPos(gps.last, true); refreshMissions(); refreshProgress(); })
      .catch(function (e) { $('dt-consenterr').textContent = e.code === 'guardian_required' ? 'ผู้เล่นอายุต่ำกว่า 20 ปีต้องให้ผู้ปกครองยินยอม' : calmErr(e); consentState(); });
  });

  // ── ภารกิจรายวัน (DT-42) ──
  var ms = { list: [], bonus: null, at: 0, soon: null };
  function missBadgeSoon() { clearTimeout(ms.soon); ms.soon = setTimeout(function () { if (Date.now() - ms.at > 15000) refreshMissions(); }, 1500); }
  function refreshMissions() {
    if (!loggedIn) return Promise.resolve();
    ms.at = Date.now();
    return token().then(function (t) { return api('/v1/missions', t); }).then(function (j) {
      ms.list = j.missions || []; ms.bonus = j.bonus; ms.day = j.day;
      var done = ms.list.filter(function (m) { return m.done; }).length, ready = ms.list.some(function (m) { return m.done && !m.claimed; }) || (ms.bonus && ms.bonus.done && !ms.bonus.claimed);
      $('dt-misscount').textContent = done + '/' + ms.list.length; $('dt-missbtn').classList.toggle('ready', !!ready);
      if ($('dt-miss').open) renderMissions();
    }).catch(function () {});
  }
  function renderMissions() {
    $('dt-missday').textContent = 'วันที่ ' + (ms.day || '') + ' · ภารกิจใหม่ทุกเที่ยงคืน · ทำครบทั้งสามรับไข่โบนัส' + (ms.bonus && ms.bonus.gems ? ' + อำพัน ' + ms.bonus.gems + ' 🔶' : '');
    var ol = $('dt-misslist'); ol.textContent = '';
    ms.list.concat(ms.bonus ? [{ id: 'bonus', title: 'โบนัส: ทำครบทั้งสามภารกิจ' + (ms.bonus && ms.bonus.gems ? ' (ไข่ + 🔶' + ms.bonus.gems + ')' : ''), target: 1, progress: ms.bonus.done ? 1 : 0, done: ms.bonus.done, claimed: ms.bonus.claimed }] : []).forEach(function (m) {
      var li = el('li', m.id === 'bonus' ? 'bonus' : ''), info = li.appendChild(el('div'));
      var unit = m.id === 'walk' ? ' ม.' : m.id === 'bonus' ? '' : ' ครั้ง';
      info.appendChild(el('b', '', m.title + (m.id === 'bonus' ? '' : ' ' + m.target + unit)));
      info.appendChild(el('small', '', m.claimed ? 'รับรางวัลแล้ว ✓' : m.done ? 'เสร็จแล้ว กดรับรางวัล' : 'ทำได้ ' + m.progress + unit + ' จาก ' + m.target + unit));
      var bar = info.appendChild(el('div', 'bar')); bar.appendChild(el('span')).style.width = Math.round(100 * m.progress / m.target) + '%';
      var b = li.appendChild(el('button', 'claim', m.claimed ? 'รับแล้ว' : 'รับรางวัล')); b.type = 'button'; b.disabled = !m.done || m.claimed; b.setAttribute('data-claim', m.id);
      b.addEventListener('click', function () { claimMission(m.id); });
      ol.appendChild(li);
    });
  }
  function claimMission(id) {
    token().then(function (t) { return api('/v1/missions/claim', t, { mission: id }); }).then(function (j) {
      gotProgress(j.progress);
      bag.inv = j.inv || bag.inv; ms.list = j.missions || ms.list; ms.bonus = j.bonus || ms.bonus;
      var got = Object.keys(j.items || {}).map(function (k) { return (ITEM[k] ? ITEM[k][0] : k) + ' ×' + j.items[k]; });
      $('dt-missmsg').textContent = 'ได้ ' + (got.join(', ') || '') + (j.egg ? (got.length ? ' และ' : '') + 'ไข่ ' + j.egg.km + ' กม. 🎒' : '') + (j.gems_got ? ' และอำพัน ' + j.gems_got + ' 🔶' : '');
      if (typeof j.gems === 'number') setGems(j.gems);
      if (j.egg) { bag.seen = false; badge(); }
      FX.sfx('gift'); FX.float($('dt-missmsg'), j.gems_got ? '+' + j.gems_got + ' 🔶' : '🎁'); if (id === 'bonus') FX.confetti(60);
      renderMissions(); refreshMissions();
    }).catch(function (e) { $('dt-missmsg').textContent = calmErr(e); });
  }
  $('dt-missbtn').addEventListener('click', function () { var d = $('dt-miss'); if (!d.open) d.showModal(); $('dt-missmsg').textContent = ''; renderMissions(); refreshMissions(); });
  $('dt-missclose').addEventListener('click', function () { $('dt-miss').close(); });

  // ── รายงานจุดอันตราย (DT-43): ส่งพิกัดของรอยแยก/ร่องรอยที่เลือก · ซ่อนให้ผู้รายงานทันที ──
  var rp = { at: null, kind: null, what: '', key: null, trace: null };
  function openReport(at, what, key, trace) {
    rp = { at: at, kind: null, what: what, key: key, trace: trace };
    $('dt-reportwhat').textContent = what + ' · เราจะซ่อนจุดนี้จากแผนที่ของคุณทันที ถ้ามีหลายคนรายงาน จะปิดให้ทุกคน';
    $('dt-reportnote').value = ''; $('dt-reportmsg').textContent = ''; $('dt-reportsend').disabled = true;
    Array.prototype.forEach.call($('dt-kinds').querySelectorAll('button'), function (x) { x.setAttribute('aria-checked', 'false'); });
    var d = $('dt-report'); if (!d.open) d.showModal();
  }
  Array.prototype.forEach.call($('dt-kinds').querySelectorAll('button'), function (b) {
    b.addEventListener('click', function () { rp.kind = b.getAttribute('data-kind'); Array.prototype.forEach.call($('dt-kinds').querySelectorAll('button'), function (x) { x.setAttribute('aria-checked', x === b ? 'true' : 'false'); }); $('dt-reportsend').disabled = false; });
  });
  $('dt-reportsend').addEventListener('click', function () {
    $('dt-reportsend').disabled = true;
    token().then(function (t) { return api('/v1/reports', t, { lat: rp.at.lat, lng: rp.at.lng, kind: rp.kind, note: $('dt-reportnote').value }); }).then(function (j) {
      $('dt-reportmsg').textContent = 'ขอบคุณ ซ่อนจุดนี้จากแผนที่ของคุณแล้ว' + (j.closed_for_all ? ' และปิดให้ทุกคนแล้ว' : '');
      if (rp.key) { rf.list = rf.list.filter(function (r) { return keyOf(r) !== rp.key; }); if (rf.sel === rp.key) closeRift(); else renderRifts(); }
      if (rp.trace) { tr.list = tr.list.filter(function (x) { return x.id !== rp.trace; }); tr.sel = null; $('dt-tracereport').hidden = true; renderTraces(); }
      setTimeout(function () { if ($('dt-report').open) $('dt-report').close(); }, 1500);
    }).catch(function (e) { $('dt-reportmsg').textContent = e.code === 'too_far' ? 'ต้องอยู่ใกล้จุดนั้น (ไม่เกิน 300 ม.) ถึงจะรายงานได้' : calmErr(e); $('dt-reportsend').disabled = false; });
  });
  $('dt-reportclose').addEventListener('click', function () { $('dt-report').close(); });
  $('dt-riftreport').addEventListener('click', function () {
    var r = rf.sel && byId(rf.sel); if (!r) return;
    var at = r.kind === 'tracks' ? r.tracks[r.tracks.length - 1] : r;
    openReport({ lat: at.lat, lng: at.lng }, nameOf(r), rf.sel, null);
  });
  $('dt-tracereport').addEventListener('click', function () {
    var x = tr.list.filter(function (y) { return y.id === tr.sel; })[0]; if (!x) return;
    openReport({ lat: x.lat, lng: x.lng }, x.name, null, x.id);
  });

  // ── ลบข้อมูลเกม (DT-44) ──
  $('dt-delbtn').addEventListener('click', function () { $('dt-delword').value = ''; $('dt-delok').disabled = true; $('dt-delmsg').textContent = ''; $('dt-del').showModal(); });
  $('dt-delword').addEventListener('input', function () { var w = $('dt-delword').value.trim(); $('dt-delok').disabled = w !== 'ลบ' && w.toUpperCase() !== 'DELETE'; }); // DT-100: โหมดอังกฤษพิมพ์ DELETE (เซิร์ฟเวอร์ยังรับ 'ลบ')
  $('dt-delclose').addEventListener('click', function () { $('dt-del').close(); });
  $('dt-delok').addEventListener('click', function () {
    $('dt-delok').disabled = true;
    token().then(function (t) { return api('/v1/me/delete', t, { confirm: 'ลบ' }); }).then(function () {
      $('dt-del').close(); consentOk = false; rf.list = []; tr.list = []; bag.inv = { food_plant: 0, food_meat: 0, brush: 0, hammer: 0 }; bag.eggs = []; setGems(0);
      renderRifts(); renderTraces(); msg('ลบข้อมูลเกมของคุณแล้ว');
      return token().then(function (t) { showPlayer({ access_token: t }); });
    }).catch(function (e) { $('dt-delmsg').textContent = calmErr(e); $('dt-delok').disabled = false; });
  });

  // ── สติกเกอร์ LINE (Kelvin 24 ต.ค. "เพิ่มปุ่มขาย sticker LINE" · #dino-line-store 28 ต.ค. เปิดขายแล้ว 3 ชุด · docs/stickers/README.md) ──
  // ไม่ได้ขายในเกม แค่พาไปร้าน LINE: line.me/S/sticker/<ID> (มือถือเปิดแอป LINE ตรง · คอมเปิด LINE STORE) · โชว์เมื่อเซิร์ฟเวอร์บอก stickers_on
  // (แอดมินเปิดใน /stats — เปิดได้เมื่อหน้าร้านขึ้นจริง) · แอดมินดูตัวอย่างได้ด้วย ?stickerpreview=1 · ในแอป Play ซ่อน (data-noapp: ไม่ชวนไปซื้อของดิจิทัลนอกแอป)
  var STICKERS = [
    { id: 37527101, img: '/img/stickers/set1.png', name: 'DinoTrak Baby Dinos' },
    { id: 37527901, img: '/img/stickers/set2.png', name: 'DinoTrak Baby Dinos 2' },
    { id: 37527920, img: '/img/stickers/set3.png', name: 'DinoTrak Baby Dinos 3' }
  ], STICKER_AUTHOR = 'https://line.me/S/shop/sticker/author/6775207', stk = { admin: false, on: false };
  function renderStickers(admin, on) {
    if (admin != null) stk.admin = admin; if (on != null) stk.on = !!on;
    var preview = stk.admin && /[?&]stickerpreview=1/.test(location.search), show = stk.on || preview;
    $('dt-stickers').hidden = !show; var ol = $('dt-stickerlist'); ol.textContent = ''; if (!show) return;
    STICKERS.forEach(function (x) {
      var li = el('li'), info = li.appendChild(el('div', 'dt-stk')), im = info.appendChild(document.createElement('img'));
      im.src = x.img; im.alt = ''; im.width = 56; im.height = 56; info.appendChild(el('b', '', x.name)); keepNames([{ name: x.name }]);
      if (!stk.on) info.appendChild(el('small', 'dt-dim', 'ตัวอย่าง ยังไม่เปิดปุ่มให้ผู้เล่น'));
      var a = li.appendChild(el('a', 'dt-chipbtn', 'เปิดใน LINE')); a.href = 'https://line.me/S/sticker/' + x.id; a.target = '_blank'; a.rel = 'noopener';
      a.setAttribute('data-sticker', x.id); ol.appendChild(li);
    });
    $('dt-stickerall').href = STICKER_AUTHOR;
  }
  // ── ร้านค้า (DT-50): อำพัน → ของที่เขียนไว้บนปุ่ม (ไม่มีสุ่ม) · เติมอำพันด้วยเงินบนเว็บเท่านั้น (ในแอป Play ซ่อน: data-noapp) ──
  var sh = { data: null, busy: false, method: 'promptpay' };
  var GRANT = { incubators: 'ตู้ฟัก', egg_slots: 'ช่องไข่' };
  function setGems(n) { $('dt-gems').textContent = n; $('dt-shopgems').textContent = n; if (sh.data) sh.data.gems = n; }
  function refreshShop(quiet) {
    if (!loggedIn) return Promise.resolve();
    return token().then(function (t) { return api('/v1/shop', t); }).then(function (j) {
      sh.data = j; setGems(j.gems); renderStickers(null, j.stickers_on);
      if ($('dt-shop').open) renderShop();
    }).catch(function (e) { if (!quiet) $('dt-shopmsg').textContent = calmErr(e); });
  }
  function baht(satang) { return '฿' + (satang / 100).toLocaleString('th-TH', { minimumFractionDigits: satang % 100 ? 2 : 0 }); }
  function renderShop() {
    var j = sh.data; if (!j) return;
    var ol = $('dt-shopitems'); ol.textContent = '';
    j.items.forEach(function (it) {
      var perk = Object.keys(it.grants).filter(function (k) { return GRANT[k]; })[0];
      var full = perk && j.perks && j.perk_max && (j.perks[perk] + it.grants[perk] > j.perk_max[perk]);
      var li = el('li', full ? 'owned' : ''), info = li.appendChild(el('div'));
      info.appendChild(el('b', '', it.name_th)); info.appendChild(el('small', '', it.note_th));
      var b = li.appendChild(el('button', '', full ? 'ครบแล้ว' : '🔶 ' + it.gems)); b.type = 'button'; b.setAttribute('data-item', it.id);
      b.disabled = !!full || j.gems < it.gems || sh.busy;
      b.addEventListener('click', function () { buyItem(it); });
      ol.appendChild(li);
    });
    var pk = $('dt-packs'); pk.textContent = '';
    $('dt-shopclosed').hidden = j.open; $('dt-shopage').hidden = !j.open || j.age_band !== 'u10';
    var here = j.country_ok !== false; $('dt-shopcountry').hidden = !j.open || here; // เปิดเล่นในลาวแล้ว แต่ขายอำพันเฉพาะในไทย
    $('dt-shopguard').hidden = !j.open || !j.guardian_needed || !here;
    // DT-193: 📱 PromptPay QR (Bisedd, เข้าบัญชีบริษัท) หรือ 💳 บัตร (Stripe) — แสดงเฉพาะทางที่เปิด · ค่าเริ่มต้น = พร้อมเพย์
    var m = j.methods || { card: true }, pw = $('dt-paywith');
    if (!m[sh.method]) sh.method = m.promptpay ? 'promptpay' : 'card';
    pw.hidden = !(j.open && j.can_buy && here && m.promptpay && m.card);
    Array.prototype.forEach.call(pw.querySelectorAll('[data-pay]'), function (x) { x.setAttribute('aria-checked', String(x.getAttribute('data-pay') === sh.method)); x.hidden = !m[x.getAttribute('data-pay')]; });
    if (j.open && j.can_buy && here) j.packs.forEach(function (p) {
      var li = el('li'), info = li.appendChild(el('div'));
      info.appendChild(el('b', '', '🔶 ' + p.name_th)); info.appendChild(el('small', '', 'ได้อำพัน ' + p.gems + ' ก้อน'));
      var b = li.appendChild(el('button', sh.going === p.id ? 'going' : '', sh.going === p.id ? '⏳ กำลังเปิด…' : baht(p.price_satang))); b.type = 'button'; b.setAttribute('data-pack', p.id); b.disabled = sh.busy;
      b.addEventListener('click', function () { buyPack(p); });
      pk.appendChild(li);
    });
  }
  function buyItem(it) {
    sh.busy = true; renderShop(); $('dt-shopmsg').textContent = '';
    token().then(function (t) { return api('/v1/shop/buy', t, { item: it.id }); }).then(function (j) {
      sh.busy = false; sh.data.perks = j.perks; sh.data.incubators = j.incubators; sh.data.eggs_max = j.eggs_max; setGems(j.gems);
      bag.inv = j.inv || bag.inv; bag.incubators = j.incubators || bag.incubators; bag.eggs_max = j.eggs_max || bag.eggs_max;
      $('dt-shopmsg').textContent = 'ได้ ' + it.name_th + ' แล้ว (' + it.note_th + ')'; renderShop(); FX.sfx('coin'); FX.float($('dt-shopgems'), '-' + it.gems + ' 🔶');
    }).catch(function (e) { sh.busy = false; $('dt-shopmsg').textContent = calmErr(e); refreshShop(true); });
  }
  function buyPack(p) {
    if (window.rrevApp) return; // ในแอป Play ซื้อด้วยเงินไม่ได้ (นโยบาย Play)
    var j = sh.data;
    if (j.guardian_needed && !$('dt-shopguardok').checked) { $('dt-shopmsg').textContent = calmErr({ code: 'guardian_required' }); return; }
    // DT-197 (Kelvin 6 พ.ย. "กดซื้อแล้ว นานมากกว่าจะขึ้นหน้าชำระเงิน"): สร้างรายการที่ Bisedd + เปิดหน้าของ Bisedd ใช้หลายวินาที
    // → บอกทันทีที่ปุ่มที่กดและใต้รายการแพ็ก (ข้อความเดิมอยู่ท้ายหน้าต่าง มองไม่เห็น)
    sh.busy = true; sh.going = p.id; renderShop(); payNote(sh.method === 'card' ? 'กำลังเปิดหน้าจ่ายด้วยบัตร (Stripe) รอสักครู่ ประมาณ 5–10 วินาที' : 'กำลังเปิดหน้าจ่ายพร้อมเพย์ของ Bisedd รอสักครู่ ประมาณ 5–10 วินาที');
    token().then(function (t) { return api('/v1/shop/checkout', t, { pack: p.id, guardian_ok: !!$('dt-shopguardok').checked, method: sh.method || 'promptpay' }); }).then(function (r) {
      sh.leaving = true; ((TEST && window.__dtGo) || function (u) { location.href = u; })(r.url); // __dtGo = จุดดักในเทสต์
    }).catch(function (e) { sh.busy = false; sh.going = null; payNote(shopErr(e)); renderShop(); });
  }
  // DT-199: ข้อผิดพลาดในร้านใช้คำของร้าน ไม่ใช่ "เชื่อมต่อรอยแยกไม่ได้"
  function shopErr(e) { return CALM_ERR[e && e.code] || ERR[e && e.code] || 'เปิดหน้าจ่ายเงินไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่อีกครั้ง'; }
  function payNote(t) { var n = $('dt-paystatus'); n.textContent = t || ''; n.hidden = !t; $('dt-shopmsg').textContent = t || ''; }
  // DT-196 (Kelvin 6 พ.ย. "กดซื้อไม่ได้"): กลับจากหน้าจ่ายเงินด้วยปุ่มย้อนกลับ → เบราว์เซอร์คืนหน้าเดิมจากแคช (bfcache) ที่ปุ่มยังล็อกอยู่
  // → ปลดล็อก บอกว่ากดซื้อใหม่ได้ และดึงอำพันใหม่ (ถ้าจ่ายแล้ว webhook เติมให้เอง)
  function backFromPay() {
    if (!sh.leaving) return; sh.leaving = false; sh.busy = false; sh.going = null;
    payNote('ยังไม่ได้จ่ายใช่ไหม กดซื้อใหม่ได้ · ถ้าจ่ายแล้ว อำพันจะเข้าเองในไม่กี่วินาที'); renderShop(); refreshShop(true);
  }
  window.addEventListener('pageshow', function (e) { if (e.persisted) backFromPay(); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') backFromPay(); });
  // DT-197: ต่อสายไปหน้าจ่ายเงินไว้ก่อนตั้งแต่เปิดร้าน (DNS + TLS) ให้หน้าของ Bisedd / Stripe ขึ้นเร็วขึ้นตอนกดซื้อ
  function warmPay() {
    if (sh.warm || !loggedIn || window.rrevApp) return; sh.warm = true;
    ['https://app.bisedd.com', 'https://checkout.stripe.com'].forEach(function (h) { var l = document.createElement('link'); l.rel = 'preconnect'; l.href = h; document.head.appendChild(l); });
  }
  function openShop() {
    var d = $('dt-shop'); if (!d.open) d.showModal();
    if (!sh.busy) payNote(''); warmPay(); $('dt-hist').hidden = true; $('dt-histbtn').setAttribute('aria-expanded', 'false'); $('dt-shopguardok').checked = false; renderShop(); refreshShop();
  }
  // DT-202 (Kelvin 7 พ.ย. "ทำปุ่มประวัติการซื้อด้วย"): รายการซื้ออำพันของตัวเอง ใหม่สุดก่อน · สถานะ · เลขใบกำกับ (พร้อมเพย์)
  var HIST_ST = { paid: ['จ่ายแล้ว', 'ok'], open: ['รอจ่าย', 'wait'], expired: ['หมดอายุ (ไม่ได้จ่าย)', 'off'], refunded: ['คืนเงินแล้ว', 'off'] };
  function bkkTime(iso) { var d = new Date(Date.parse(iso) + 7 * 3600000); function p2(n) { return (n < 10 ? '0' : '') + n; } return p2(d.getUTCDate()) + '/' + p2(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear() + ' ' + p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()); }
  function showHistory(pg) {
    var ol = $('dt-histlist'); ol.textContent = ''; ol.appendChild(el('li', 'dt-histwait', 'กำลังโหลด…'));
    token().then(function (t) { return api('/v1/shop/history?page=' + (pg || 1), t); }).then(function (j) {
      ol.textContent = ''; histPager(j);
      if (!j.purchases.length) { ol.appendChild(el('li', 'dt-histwait', 'ยังไม่มีการซื้ออำพัน')); return; }
      j.purchases.forEach(function (p) {
        var st = HIST_ST[p.status] || [p.status, 'off'], li = el('li', 'st-' + st[1]);
        var top = li.appendChild(el('div', 'dt-histtop'));
        top.appendChild(el('b', '', '🔶 ' + p.pack)); top.appendChild(el('span', 'dt-histamt', baht(p.amount_satang)));
        var sub = li.appendChild(el('div', 'dt-histsub'));
        sub.appendChild(el('span', '', bkkTime(p.paid_at || p.created_at)));
        sub.appendChild(el('span', '', p.method === 'promptpay' ? '📱 พร้อมเพย์' : '💳 บัตร'));
        sub.appendChild(el('span', 'dt-histst', st[0]));
        if (p.status === 'paid' && p.method === 'promptpay') li.appendChild(el('div', 'dt-histrc', p.receipt ? '🧾 ' + p.receipt : '🧾 ใบกำกับกำลังออก'));
        ol.appendChild(li);
      });
    }).catch(function (e) { ol.textContent = ''; ol.appendChild(el('li', 'dt-histwait', shopErr(e))); });
  }
  // DT-203 (Kelvin 7 พ.ย. "ขึ้นหน้าละ 10 รายการ มีเลขเลือกหน้าได้"): ‹ 1 2 3 … › ใต้รายการ · หน้าเยอะ = แสดงหน้าแรก หน้าสุดท้าย และรอบหน้าปัจจุบัน
  function histPager(j) {
    var nav = $('dt-histpager'); nav.textContent = ''; nav.hidden = !j.pages || j.pages < 2; if (nav.hidden) return;
    function btn(label, n, cur, aria) { var b = nav.appendChild(el('button', cur ? 'on' : '', label)); b.type = 'button'; b.disabled = !!cur || n < 1 || n > j.pages; if (cur) b.setAttribute('aria-current', 'page'); b.setAttribute('aria-label', aria || ('หน้า ' + n)); b.addEventListener('click', function () { showHistory(n); try { $('dt-hist').scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {} }); }
    btn('‹', j.page - 1, false, 'หน้าก่อน');
    var last = 0;
    for (var n = 1; n <= j.pages; n++) {
      if (n !== 1 && n !== j.pages && Math.abs(n - j.page) > 1) continue;
      if (last && n - last > 1) nav.appendChild(el('span', '', '…'));
      btn(String(n), n, n === j.page); last = n;
    }
    btn('›', j.page + 1, false, 'หน้าถัดไป');
  }
  $('dt-histbtn').addEventListener('click', function () {
    var box = $('dt-hist'), open = box.hidden; box.hidden = !open; this.setAttribute('aria-expanded', String(open));
    if (open) { showHistory(); setTimeout(function () { try { box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {} }, 50); }
  });
  $('dt-shopbtn').addEventListener('click', openShop);
  $('dt-paywith').addEventListener('click', function (e) { var b = e.target.closest('[data-pay]'); if (!b || sh.busy) return; sh.method = b.getAttribute('data-pay'); renderShop(); });
  $('dt-shopclose').addEventListener('click', function () { $('dt-shop').close(); });
  // กลับจาก Stripe / Bisedd: ?paid=cs_… → ถามเซิร์ฟเวอร์ (webhook อาจยังไม่มา) · ?paid=cancel = ยกเลิก · ลบพารามิเตอร์ออกจาก URL
  function paidBack(tok) {
    var q = new URLSearchParams(location.search), id = q.get('paid');
    if (!id) return;
    q.delete('paid'); try { history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); } catch (e) {}
    if (id === 'cancel') { msg('ยกเลิกการซื้อแล้ว ไม่มีการตัดเงิน'); return; }
    var tries = 0;
    (function ask() {
      api('/v1/shop/verify', tok, { session: id }).then(function (j) {
        if (j.paid) { setGems(j.balance); FX.celebrate($('dt-shopbtn'), '+' + j.gems + ' 🔶'); msg('ได้อำพัน ' + j.gems + ' ก้อนแล้ว 🔶 ขอบคุณที่สนับสนุน DinoTrak'); refreshShop(true); return; }
        if (++tries < 5) setTimeout(ask, 3000); else msg('ยังไม่ได้รับยอดชำระ ถ้าจ่ายแล้วอำพันจะเข้าเองภายในไม่กี่นาที');
      }).catch(function (e) { msg(calmErr(e), true); });
    })();
  }

  // ── ติดตั้งเป็นแอป (DT-54): Chrome/Edge = ปุ่มติดตั้ง · iPhone = บอกวิธี · ในแอป/ติดตั้งแล้ว = ไม่แสดง ──
  var install = { prompt: null };
  var IOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var IN_APP_BROWSER = /Line\/|FBAN|FBAV|FB_IAB|Instagram|MicroMessenger|TikTok/i.test(navigator.userAgent);
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); install.prompt = e; installBtn(); });
  window.addEventListener('appinstalled', function () { install.prompt = null; installBtn(); msg('ติดตั้ง DinoTrak แล้ว เปิดจากหน้าจอหลักได้เลย'); });
  function installBtn() { $('dt-install').hidden = !loggedIn || STANDALONE || !!window.rrevApp || !(install.prompt || (IOS && !IN_APP_BROWSER)); }
  $('dt-install').addEventListener('click', function () {
    if (install.prompt) { var p = install.prompt; install.prompt = null; p.prompt(); (p.userChoice || Promise.resolve()).then(function () { installBtn(); }); return; }
    var h = $('dt-installhint'); h.hidden = false; h.textContent = 'iPhone/iPad: กดปุ่มแชร์ของ Safari แล้วเลือก "เพิ่มไปยังหน้าจอโฮม"';
  });

  // ── P6 (DT-60…66): อีเวนต์ตามยุค · เพื่อน ของขวัญ แลกไข่ · ทีม สถานีวิจัย · รอยแยกใหญ่ ──
  var TEAM = { field: ['ภาคสนาม', '🧭'], lab: ['ห้องแล็บ', '🧪'], museum: ['พิพิธภัณฑ์', '🏛'] };
  var teamChip = function (t) { var c = el('span', 'dt-team ' + t, (TEAM[t] || ['?', ''])[1] + ' ' + (TEAM[t] || ['?'])[0]); return c; };
  var ev = { loaded: false };
  function loadEvent() {
    if (ev.loaded) return;
    api('/v1/event').then(function (j) {
      ev.loaded = true;
      $('dt-eventtitle').textContent = 'บทที่ ' + j.chapter + ' · ' + j.title;
      $('dt-eventera').textContent = 'เดือนนี้ยุค' + j.era_th + 'ออกบ่อยขึ้น';
      $('dt-eventstory').textContent = j.story;
      $('dt-event').hidden = false;
    }).catch(function () {});
  }
  $('dt-eventbtn').addEventListener('click', function () { var p = $('dt-eventstory'); p.hidden = !p.hidden; $('dt-eventbtn').setAttribute('aria-expanded', String(!p.hidden)); });

  // เพื่อน (DT-60/61) — อ้างถึงกันด้วยรหัสเพื่อนเท่านั้น
  var so = { data: null, trades: [], pick: null };
  function socialMsg(t) { $('dt-socialmsg').textContent = t || ''; }
  // P13 Arena (arena.js · DT-160…164): ปุ่มขึ้นเฉพาะเมื่อเซิร์ฟเวอร์บอกว่าเปิดให้ผู้เล่นคนนี้ (config arena_mode)
  var arenaReady = false;
  function arenaUp() {
    if (!window.DinoArena || !loggedIn || !consentOk) return;
    if (!arenaReady) {
      arenaReady = true;
      DinoArena.init({
        api: function (path, body) { return token().then(function (t) { return api(path, t, body); }); },
        wsBase: API.replace(/^http/, 'ws'),
        nameOf: function (id) { var sp = rf.species[id]; return sp ? sp.name_th : id; },
        sprite: function (id) { return ART.sprite(id); },
        station: function () { var me = gps.last, best = null, bd = 80; if (!me) return null; stn.list.forEach(function (x) { var d = dist(me, x); if (d <= bd) { bd = d; best = x.id; } }); return best; },
        friends: function () { return token().then(function (t) { return api('/v1/social', t); }).then(function (j) { return (j.friends || []).map(function (f) { return { name: f.name, code: f.code }; }); }); },
        log: function () { return token().then(function (t) { return api('/v1/dex', t); }).then(function (j) { return Object.keys(j.caught || {}); }); },
        msg: function (t, e) { $('dt-arenamsg').textContent = t || ''; $('dt-arenamsg').classList.toggle('err', !!e); }
      });
    }
    DinoArena.refresh();
  }
  function refreshSocial() {
    if (!loggedIn) return Promise.resolve();
    return token().then(function (t) { return Promise.all([api('/v1/social', t), api('/v1/trades', t)]); }).then(function (a) {
      so.data = a[0]; so.trades = a[1].trades || [];
      var me = so.data.me;
      $('dt-myname').textContent = me.name; var mt = $('dt-myteam'); mt.hidden = !me.team; if (me.team) { mt.className = 'dt-team ' + me.team; mt.textContent = TEAM[me.team][1] + ' ' + TEAM[me.team][0]; }
      var waiting = so.data.incoming.length + so.data.friends.filter(function (f) { return f.gift_waiting; }).length + so.trades.length;
      var b = $('dt-socialbadge'); b.hidden = !waiting; b.textContent = waiting;
      if ($('dt-social').open) renderSocial();
      $('dt-teampick').hidden = !!me.team;
    }).catch(function () {});
  }
  function act(path, bodyObj, okText) {
    socialMsg('');
    return token().then(function (t) { return api(path, t, bodyObj); }).then(function (j) { if (okText) socialMsg(typeof okText === 'function' ? okText(j) : okText); return refreshSocial().then(function () { return j; }); })
      .catch(function (e) { socialMsg(calmErr(e)); throw e; });
  }
  function renderSocial() {
    var d = so.data; if (!d) return;
    $('dt-socname').textContent = d.me.name; $('dt-mycode').textContent = d.me.code || '—';
    $('dt-kidsnote').hidden = !d.me.kids; $('dt-friendtools').hidden = !!d.me.kids;
    var inc = $('dt-incoming'); inc.textContent = ''; $('dt-inhead').hidden = !d.incoming.length;
    d.incoming.forEach(function (r) {
      var li = el('li'), info = li.appendChild(el('div')); info.appendChild(el('b', '', r.name)); info.appendChild(el('small', '', 'อยากเป็นเพื่อนกับคุณ'));
      var acts = li.appendChild(el('div', 'acts'));
      var ok = acts.appendChild(el('button', '', 'รับ')); ok.type = 'button'; ok.setAttribute('data-accept', r.code); ok.addEventListener('click', function () { act('/v1/friends/accept', { code: r.code }, 'เป็นเพื่อนกับ ' + r.name + ' แล้ว'); });
      var no = acts.appendChild(el('button', '', 'ไม่')); no.type = 'button'; no.addEventListener('click', function () { act('/v1/friends/remove', { code: r.code }); });
      inc.appendChild(li);
    });
    var ol = $('dt-friends'); ol.textContent = '';
    $('dt-friendcount').textContent = d.friends.length + '/' + d.limits.friends; $('dt-friendempty').hidden = d.friends.length > 0;
    d.friends.forEach(function (f) {
      var li = el('li'), info = li.appendChild(el('div')); info.appendChild(el('b', '', f.name + ' ')); if (f.team) info.appendChild(teamChip(f.team));
      info.appendChild(el('small', '', f.gift_waiting ? 'มีของขวัญรอเปิด 🎁' : 'เพื่อนตั้งแต่ ' + new Date(f.since).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })));
      var acts = li.appendChild(el('div', 'acts'));
      if (f.gift_waiting) { var op = acts.appendChild(el('button', '', '📦 เปิด')); op.type = 'button'; op.setAttribute('data-open', f.code); op.addEventListener('click', function () { openGift(f); }); }
      var g = acts.appendChild(el('button', '', f.gift_sent ? '🎁 ส่งแล้ว' : '🎁 ส่ง')); g.type = 'button'; g.disabled = f.gift_sent; g.setAttribute('data-gift', f.code);
      g.addEventListener('click', function () { act('/v1/friends/gift', { code: f.code }, 'ส่งของขวัญให้ ' + f.name + ' แล้ว (อาหารพืช 1 + อาหารเนื้อ 1)').then(function () { FX.sfx('gift'); FX.float(g, '🎁'); }).catch(function () {}); });
      var tr2 = acts.appendChild(el('button', '', '🔁')); tr2.type = 'button'; tr2.title = 'แลกไข่'; tr2.setAttribute('data-trade', f.code);
      tr2.addEventListener('click', function () { act('/v1/trades', { code: f.code }, 'เริ่มแลกไข่กับ ' + f.name + ' ทั้งสองฝ่ายเลือกไข่แล้วกดยืนยัน').then(function () { refreshBag(true).then(renderTrade); }).catch(function () {}); });
      ol.appendChild(li);
    });
    renderTrade();
  }
  function openGift(f) {
    token().then(function (t) { return api('/v1/gifts/open', t, { code: f.code }); }).then(function (j) { bag.inv = j.inv || bag.inv; socialMsg('เปิดของขวัญจาก ' + f.name + ': อาหารพืช 1 + อาหารเนื้อ 1'); FX.sfx('gift'); FX.confetti(40); refreshSocial(); })
      .catch(function (e) { socialMsg(calmErr(e)); });
  }

  // DT-100: ชื่อสถานที่จริง (วัด พิพิธภัณฑ์ …) เป็นชื่อเฉพาะ ไม่แปล
  function keepNames(list) { if (window.DT_I18N && DT_I18N.keep) DT_I18N.keep(list.map(function (x) { return x.name; })); }
  // DT-100/102: ภาษา — 🌐 ไทย / English / ລາວ (โหลดหน้าใหม่) · ตัวเลือกไม่แปล (data-noi18n)
  Array.prototype.forEach.call(document.querySelectorAll('.dt-langsel'), function (s) {
    s.value = (window.DT_I18N && DT_I18N.lang) || 'th';
    s.addEventListener('change', function () { if (window.DT_I18N) DT_I18N.set(s.value); });
  });
  // ── เห็นตัวละครเพื่อน / คนแถวนี้บนแผนที่ (P9 DT-98/99, Kelvin 24 ต.ค.) ──
  // ปิดไว้จนกว่าผู้เล่นจะเปิด · เปิดแล้วถึงเห็นคนอื่นที่เปิดไว้ · เพื่อน = ตรงที่อยู่ + ชื่อ · คนแถวนี้ (20+) = คลาด 100–200 ม. ไม่มีชื่อ
  var nb = { share: { friends: false, near: false }, at: 0, timer: 0, pals: {}, busy: false };
  var NB_ERR = { guardian_required: 'ติ๊กว่าผู้ปกครองรู้และอนุญาตก่อน', age_not_allowed: 'ตัวเลือกนี้สำหรับผู้เล่นอายุ 20 ปีขึ้นไป' };
  function shareUI() {
    var minor = pg.band !== '20p', kid = pg.band === 'u10' || !pg.band;
    $('dt-shfriends').checked = !!nb.share.friends; $('dt-shnear').checked = !!nb.share.near;
    $('dt-shfriends').disabled = kid && !nb.share.friends; $('dt-shnear').disabled = minor && !nb.share.near;
    $('dt-shguard').hidden = !minor || kid || nb.share.friends; $('dt-shnearage').hidden = false;
  }
  function setShareTo(b, okText) {
    socialMsg('');
    return token().then(function (t) { return api('/v1/me/share', t, b); }).then(function (j) { nb.share = j.share; shareUI(); socialMsg(okText); nb.at = 0; refreshNearby(); })
      .catch(function (e) { shareUI(); socialMsg(NB_ERR[e.code] || calmErr(e)); });
  }
  $('dt-shfriends').addEventListener('change', function () {
    var on = this.checked;
    if (on && pg.band !== '20p' && !$('dt-shguardok').checked) { this.checked = false; socialMsg(NB_ERR.guardian_required); return; }
    setShareTo({ friends: on, guardian_ok: on && pg.band !== '20p' ? true : undefined }, on ? 'เปิดแล้ว เพื่อนที่เปิดไว้จะเห็นตัวละครของคุณ' : 'ปิดแล้ว เพื่อนไม่เห็นตัวละครของคุณ');
  });
  $('dt-shnear').addEventListener('change', function () {
    var on = this.checked;
    setShareTo({ near: on }, on ? 'เปิดแล้ว คนแถวนี้ที่เปิดไว้จะเห็นตัวละครของคุณ (ไม่มีชื่อ ตำแหน่งคลาดไป)' : 'ปิดแล้ว คนแถวนี้ไม่เห็นตัวละครของคุณ');
  });
  function nbStart() { clearInterval(nb.timer); nb.timer = setInterval(function () { if (!document.hidden && !saverSkip('near')) refreshNearby(); }, 20000); refreshNearby(); }
  function refreshNearby() {
    if (!loggedIn || !consentOk || (!nb.share.friends && !nb.share.near)) { palsDraw([]); $('dt-shcount').textContent = ''; return Promise.resolve(); }
    if (nb.busy) return Promise.resolve();
    nb.busy = true; nb.at = Date.now();
    return token().then(function (t) { return api('/v1/nearby', t); }).then(function (j) {
      nb.busy = false; nb.share = j.share || nb.share;
      var list = (j.friends || []).map(function (f) { return { id: 'pal:f:' + f.code, key: f.code, name: f.name, friend: true, avatar: f.avatar, bond: f.bond || 1, lat: f.lat, lng: f.lng, dist: f.dist_m }; })
        .concat((j.others || []).map(function (o) { return { id: 'pal:n:' + o.k, key: o.k, friend: false, avatar: o.avatar, bond: o.bond || 1, lat: o.lat, lng: o.lng }; }));
      palsDraw(list);
      var nf = (j.friends || []).length, no = (j.others || []).length;
      $('dt-shcount').textContent = j.reason === 'no_fix' ? 'รอตำแหน่งของคุณก่อน แล้วจะเห็นคนอื่นบนแผนที่' : 'ตอนนี้เห็นเพื่อน ' + nf + ' คน' + (nb.share.near ? ' · คนแถวนี้ ' + no + ' คน' : '');
    }).catch(function () { nb.busy = false; });
  }
  // วาด: ตัวละคร 3 มิติ (เห็นเมื่อซูมใกล้ เหมือนตัวเรา) + ป้ายชื่อเพื่อนใต้เท้า · คนแถวนี้มีแค่ป้าย 👤 ไม่มีชื่อ
  function palBuddy(x, p, room) {
    var a = p && p.avatar, id = a && a.buddy, ride = !!(a && a.ride === '1');
    var want = room && x.walker && x.world === w3.world && id && rf.species[id] && window.Dino3D ? id + (ride ? ':ride' : '') + '|' + JSON.stringify(x.walker.state().cfg) : '';
    if (x.bud && (x.budKey !== want || x.budWorld !== w3.world)) { if (x.budWorld === w3.world) try { x.bud.drop(); } catch (e) {} x.bud = null; x.budKey = ''; }
    if (want && !x.bud) {
      var w = x.walker;
      try { x.bud = buddyEnt('pb:' + p.id, id, function () { return w; }, p.id, { ride: ride, cfg: w.state().cfg, seed: p.key, lite: true }); x.budKey = want; x.budWorld = w3.world; } catch (e) { x.bud = null; }
    }
    if (x.bud) Dino3D.aura(x.bud.obj, p.bond || 1);
  }
  function palsDraw(list) {
    var keep = {}, nbud = 0;
    list.forEach(function (p) {
      keep[p.id] = 1;
      var x = nb.pals[p.id];
      if (!x) {
        x = nb.pals[p.id] = { walker: null, marker: null };
        if (map && window.maplibregl) {
          var tag = el('div', 'dt-paltag' + (p.friend ? '' : ' near'), p.friend ? '🧑 ' + p.name : '👤');
          tag.setAttribute('data-pal', p.friend ? 'friend' : 'near'); if (!p.friend) tag.title = 'แทร็กเกอร์แถวนี้';
          x.marker = new maplibregl.Marker({ element: tag, anchor: 'top' }).setLngLat([p.lng, p.lat]).addTo(map);
        }
      }
      if (x.marker) x.marker.setLngLat([p.lng, p.lat]);
      if (x.walker && x.world !== w3.world) x.walker = null; // ปิด/เปิด 3 มิติใหม่ = ฉากใหม่
      if (!x.walker && w3Ready() && window.DinoAvatar) {
        try { x.walker = DinoAvatar.walker(w3.world, DinoAvatar.clean(p.avatar || {}, p.key), p.key, p.id); x.world = w3.world; } catch (e) { x.walker = null; }
      }
      if (x.walker) x.walker.moveTo(p.lng, p.lat);
      palBuddy(x, p, nbud++ < 4); // คู่หูของเพื่อน/คนแถวนี้ (เดินข้างหรือขี่ + ออร่าความผูกพัน) · ไม่เกิน 4 ตัว (ประหยัดเครื่อง)
    });
    Object.keys(nb.pals).forEach(function (id) {
      if (keep[id]) return;
      var x = nb.pals[id]; if (x.marker) x.marker.remove(); palBuddy(x, null, false); if (x.walker && x.world === w3.world) try { x.walker.drop(); } catch (e) {}
      delete nb.pals[id];
    });
    nb.list = list; window.__dtPals = list; // เทสต์อ่าน
  }

  // ── ชมรมสำรวจ + ลีกรายสัปดาห์ (P10 DT-105/106) — เห็นแค่ชื่อในเกมและตัวเลขสัปดาห์นี้ ไม่มีแชท ไม่มีตำแหน่ง ──
  var CLUB_ERR = { in_a_club: 'คุณอยู่ในชมรมอยู่แล้ว ออกก่อนถึงจะเข้าชมรมอื่นได้', no_such_club: 'ไม่พบชมรมนี้', club_full: 'ชมรมนี้มีสมาชิกครบ 20 คนแล้ว', bad_code: 'รหัสชมรมมี 6 ตัวอักษร',
    goal_not_reached: 'ยังไม่ถึงเป้าของสัปดาห์นี้', already_claimed: 'รับรางวัลไปแล้ว', no_reward: 'สัปดาห์ที่แล้วไม่มีรางวัล', age_not_allowed: 'ผู้เล่นอายุต่ำกว่า 10 ปียังเข้าชมรมและลีกไม่ได้', no_club: 'ยังไม่มีชมรม' };
  function clubMsg(t) { $('dt-clubmsg').textContent = t || ''; }
  function km(m) { return (m / 1000).toFixed(m < 10000 ? 1 : 0); }
  function untilTxt(t) { var h = Math.max(0, Math.round((t - Date.now()) / 3600000)); return h >= 24 ? Math.floor(h / 24) + ' วัน ' + (h % 24) + ' ชม.' : h + ' ชม.'; }
  function clubCall(path, bodyObj, okText) {
    clubMsg('');
    return token().then(function (t) { return api(path, t, bodyObj); }).then(function (j) { if (okText) clubMsg(okText); return j; })
      .catch(function (e) { clubMsg(CLUB_ERR[e.code] || calmErr(e)); throw e; });
  }
  function renderClub(j) {
    $('dt-clubkids').hidden = !j.kids; $('dt-clubsec').hidden = !!j.kids; $('dt-leaguesec').hidden = !!j.kids;
    if (j.kids) return;
    var c = j.club; $('dt-clubnone').hidden = !!c; $('dt-clubhave').hidden = !c;
    if (!c) return;
    $('dt-clubname').textContent = c.name; $('dt-clubcodeshow').textContent = c.code;
    var g = j.goal; $('dt-clubbar').style.width = Math.min(100, Math.round(g.done_m / g.walk_m * 100)) + '%';
    $('dt-clubgoal').textContent = 'เป้าสัปดาห์นี้ เดินรวม ' + km(g.done_m) + '/' + km(g.walk_m) + ' กม. · เหลือเวลา ' + untilTxt(j.week_ends_at);
    $('dt-clubclaim').hidden = !g.reached || g.claimed;
    var ol = $('dt-clubmembers'); ol.textContent = '';
    c.members.forEach(function (m) {
      var li = el('li', m.me ? 'me' : ''), info = li.appendChild(el('div'));
      info.appendChild(el('b', '', m.name + (m.me ? ' (คุณ)' : ''))); info.appendChild(el('small', '', 'เดิน ' + km(m.walk_m) + ' กม. · XP ' + m.xp + ' สัปดาห์นี้'));
      ol.appendChild(li);
    });
  }
  function renderLeague(j) {
    if (j.kids) return;
    $('dt-leaguetitle').textContent = j.band_icon + ' ' + j.band_th + ' · สัปดาห์นี้';
    $('dt-leaguenote').textContent = (j.me ? 'คุณอันดับ ' + j.me.rank + ' จาก ' + j.players + ' คน (XP ' + j.me.xp + ')' : 'ยังไม่มี XP สัปดาห์นี้ ออกไปเดินและฝึกไดโนเสาร์ก่อน') + ' · จบสัปดาห์ใน ' + untilTxt(j.week_ends_at) + ' · แบ่งลีกตามเลเวล';
    var L = j.last, can = L && L.reward && !L.claimed; $('dt-leaguelast').hidden = !L;
    if (L) $('dt-leaguelasttxt').textContent = 'สัปดาห์ที่แล้ว อันดับ ' + L.rank + ' ใน' + L.band_th + (L.reward ? (L.claimed ? ' · รับรางวัลแล้ว' : '') : ' · ไม่มีรางวัล');
    $('dt-leagueclaim').hidden = !can;
    var ol = $('dt-leaguelist'); ol.textContent = '';
    j.top.forEach(function (r) {
      var li = el('li', r.me ? 'me' : ''), info = li.appendChild(el('div'));
      info.appendChild(el('b', 'rk', '#' + r.rank)); info.appendChild(document.createTextNode(' ' + r.name + (r.me ? ' (คุณ)' : '')));
      li.appendChild(el('small', '', 'XP ' + r.xp)); ol.appendChild(li);
    });
    if (!j.top.length) ol.appendChild(el('li', 'dt-empty', 'ยังไม่มีใครได้ XP สัปดาห์นี้'));
  }
  function openClub(note) {
    var d = $('dt-clubdlg'); if (!d.open) d.showModal(); note = typeof note === 'string' ? note : ''; clubMsg(note || 'กำลังโหลด…');
    return token().then(function (t) { return Promise.all([api('/v1/club', t), api('/v1/league', t)]); })
      .then(function (a) { clubMsg(note); renderClub(a[0]); renderLeague(a[1]); })
      .catch(function () { clubMsg('โหลดไม่ได้ ลองใหม่อีกครั้ง'); });
  }
  $('dt-clubbtn').addEventListener('click', function () { openClub(); });
  $('dt-clubclose').addEventListener('click', function () { $('dt-clubdlg').close(); });
  $('dt-clubnew').addEventListener('click', function () { clubCall('/v1/clubs/create', {}, 'ตั้งชมรมแล้ว ส่งรหัสให้เพื่อนเข้าร่วมได้').then(function (j) { renderClub(j); FX.sfx('win'); }).catch(function () {}); });
  $('dt-clubjoin').addEventListener('click', function () { clubCall('/v1/clubs/join', { code: $('dt-clubcode').value }, 'เข้าชมรมแล้ว').then(function (j) { renderClub(j); FX.sfx('gift'); }).catch(function () {}); });
  $('dt-clubleave').addEventListener('click', function () { if (!confirm('ออกจากชมรม? ถ้าคุณเป็นคนสุดท้าย ชมรมจะปิด')) return; clubCall('/v1/clubs/leave', {}, null).then(function () { openClub('ออกจากชมรมแล้ว'); }).catch(function () {}); });
  $('dt-clubcopy').addEventListener('click', function () { var c = $('dt-clubcodeshow').textContent; try { navigator.clipboard.writeText(c).then(function () { clubMsg('คัดลอกรหัสชมรมแล้ว'); }); } catch (e) {} });
  $('dt-clubclaim').addEventListener('click', function () { clubCall('/v1/club/claim', {}, null).then(function (r) { FX.celebrate($('dt-clubclaim'), '🎁'); if (r.progress) gotProgress(r.progress); openClub('ได้รางวัลเป้าชมรม: ไข่ 1 ใบ + อาหาร 2 ชิ้น'); }).catch(function () {}); });
  $('dt-leagueclaim').addEventListener('click', function () { clubCall('/v1/league/claim', {}, null).then(function (r) { FX.celebrate($('dt-leagueclaim'), '🏆'); if (r.progress) gotProgress(r.progress); openClub('ได้รางวัลลีก อันดับ ' + r.rank + (r.gems_got ? ' · 🔶 ' + r.gems_got : '') + (r.egg ? ' · ไข่ 1 ใบ' : '')); }).catch(function () {}); });
  // แลกไข่ (DT-62)
  function renderTrade() {
    var t = so.trades[0], box2 = $('dt-trade');
    box2.hidden = !t; if (!t) return;
    $('dt-tradewith').textContent = t.with;
    var pk = $('dt-eggpick'); pk.textContent = '';
    bag.eggs.filter(function (e) { return !e.incubating; }).forEach(function (e) {
      var b = pk.appendChild(el('button', '', '🥚 ' + e.km + ' กม.')); b.type = 'button'; b.setAttribute('data-egg', e.id); b.setAttribute('aria-pressed', String(t.me.egg === e.id));
      b.addEventListener('click', function () { act('/v1/trades/offer', { trade: t.id, egg: e.id }).catch(function () {}); });
    });
    if (!pk.children.length) pk.appendChild(el('p', 'dt-dim', 'ไม่มีไข่ที่แลกได้ (สแกนร่องรอยโบราณเพื่อหาไข่)'));
    $('dt-tradethem').textContent = (t.them.offered ? t.with + ' เลือกไข่ ' + t.them.km + ' กม.' : 'รอ ' + t.with + ' เลือกไข่…') + (t.them.ok ? ' · ยืนยันแล้ว' : '') + (t.me.ok ? ' · คุณยืนยันแล้ว' : '');
    $('dt-tradeok').disabled = !t.me.egg || !t.them.offered || t.me.ok;
  }
  $('dt-tradeok').addEventListener('click', function () {
    var t = so.trades[0]; if (!t) return;
    sendPos(gps.last || gps.server, true).then(function () {
      return act('/v1/trades/confirm', { trade: t.id }, function (j) { return j.phase === 'done' ? 'แลกไข่กับ ' + t.with + ' สำเร็จ 🥚 ดูในกระเป๋า' : 'ยืนยันแล้ว รอ ' + t.with + ' ยืนยัน'; });
    }).then(function () { refreshBag(true); }).catch(function () {});
  });
  $('dt-tradecancel').addEventListener('click', function () { var t = so.trades[0]; if (t) act('/v1/trades/cancel', { trade: t.id }, 'ยกเลิกการแลกแล้ว').catch(function () {}); });
  $('dt-addbtn').addEventListener('click', function () {
    var c = $('dt-addcode').value.trim().toUpperCase();
    act('/v1/friends/add', { code: c }, function (j) { return j.status === 'friends' ? 'เป็นเพื่อนกับ ' + j.name + ' แล้ว' : 'ส่งคำขอถึง ' + j.name + ' แล้ว รอเขารับ'; }).then(function () { $('dt-addcode').value = ''; }).catch(function () {});
  });
  $('dt-copycode').addEventListener('click', function () { var c = so.data && so.data.me.code; if (c && navigator.clipboard) navigator.clipboard.writeText(c).then(function () { socialMsg('คัดลอกรหัส ' + c + ' แล้ว'); }, function () {}); });
  $('dt-rename').addEventListener('click', function () { act('/v1/me/name', {}, function (j) { return 'ชื่อใหม่: ' + j.name; }).catch(function () {}); });
  $('dt-socialbtn').addEventListener('click', function () { refreshProgress(); var d = $('dt-social'); if (!d.open) d.showModal(); socialMsg(''); renderSocial(); refreshBag(true); refreshSocial(); });
  $('dt-socialclose').addEventListener('click', function () { $('dt-social').close(); });

  // ศูนย์ติดตามปรากฏการณ์ (ในโค้ดยังชื่อ station — เดิม "สถานีวิจัย", Kelvin 25 ต.ค. เปลี่ยนชื่อ) + ทีม (DT-63)
  var stn = { list: [], at: 0, team: null, sel: null };
  function refreshStations(force) {
    if (!loggedIn || (!force && Date.now() - stn.at < 8000)) return Promise.resolve();
    stn.at = Date.now();
    return token().then(function (t) { return api('/v1/stations', t); }).then(function (j) {
      var now = Date.now(); stn.team = j.team; stn.range = j.range_m || stn.range;
      stn.list = (j.stations || []).map(function (x) { x.until = now + (x.checkin_in_ms || 0); return x; }); keepNames(stn.list);
      renderStations();
    }).catch(function () {});
  }
  function renderStations() {
    var card = $('dt-stations'); card.hidden = !!rf.sel || (!stn.list.length && !!stn.team);
    $('dt-teampick').hidden = !!stn.team;
    var ol = $('dt-stationlist'); ol.textContent = '';
    $('dt-stationempty').hidden = stn.list.length > 0; $('dt-stationcount').textContent = stn.list.length ? stn.list.length + ' แห่ง' : '';
    var now = Date.now();
    stn.list.forEach(function (x) {
      var li = el('li'), info = li.appendChild(el('div', 'dt-stninfo')); li.setAttribute('data-stn', x.id); li.classList.toggle('sel', stn.sel === x.id);
      info.setAttribute('role', 'button'); info.tabIndex = 0; info.addEventListener('click', function () { showStation(x.id); }); info.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') showStation(x.id); });
      info.appendChild(el('b', '', (x.special ? '⭐ ' : '🏛 ') + x.name + ' ')); if (x.leader) info.appendChild(teamChip(x.leader));
      var pts = info.appendChild(el('div', 'dt-pts'));
      Object.keys(TEAM).forEach(function (k) { pts.appendChild(el('i', '', TEAM[k][1] + ' ' + (x.points[k] || 0))); });
      pts.appendChild(el('i', '', '· ' + there(x) + ' ม.'));
      var wait = Math.max(0, x.until - now), b = li.appendChild(el('button', '', wait ? 'อีก ' + Math.ceil(wait / 60000) + ' นาที' : 'ประจำการ'));
      b.type = 'button'; b.disabled = !stn.team || wait > 0; b.setAttribute('data-checkin', x.id);
      b.addEventListener('click', function () { checkin(x); });
      var nv = li.appendChild(el('button', 'dt-navmini', '🧭')); nv.type = 'button'; nv.title = 'นำทางเดินเท้า'; nv.setAttribute('aria-label', 'นำทางเดินเท้าไป ' + x.name); nv.addEventListener('click', function () { openNav(x.name, x); });
      if (x.raid) {
        var row = li.appendChild(el('div', 'dt-raidrow')), sp = rf.species[x.raid.species] || {};
        row.appendChild(el('span', '', '🦖 รอยแยกใหญ่: ' + (sp.name_th || x.raid.species) + ' · ปิดใน ' + Math.max(1, Math.round((x.raid.closes_at - now) / 60000)) + ' นาที'));
        var j2 = row.appendChild(el('button', '', x.raid.entered ? 'กลับเข้า' : 'เข้าร่วม')); j2.type = 'button'; j2.setAttribute('data-raid', x.raid.id);
        j2.addEventListener('click', function () { joinRaid(x); });
      }
      ol.appendChild(li);
    });
    if (tr.list.length) w3Traces(tr.list.slice(0, 12)); // ไฟสถานีเปลี่ยนสีตามทีมที่ถือ
    w3Stations(); drawStations(); if (tr.list.length) drawTraces(tr.list.slice().sort(function (a, b) { return there(a) - there(b); }).slice(0, 12)); // ร่องรอยที่เป็นศูนย์ = หมุดศูนย์แทน
  }
  // หมุดศูนย์บนแผนที่ (Kelvin 25 ต.ค. "แสดงสถานีวิจัยบน map"): เสาสัญญาณสีทีมที่ถือ (ยังไม่มีใครถือ = สีเงิน) + ป้ายดาวเทียม 🛰️ (Kelvin 25 ต.ค.) · มีรอยแยกใหญ่ = ป้าย 🦖 กะพริบ
  //   แตะ = เปิดการ์ดศูนย์ เลื่อนไปแถวนั้น และพาแผนที่ไปที่ศูนย์
  var stnM = {};
  function drawStations() {
    if (!map) return;
    var keep = {};
    stn.list.forEach(function (x) {
      keep[x.id] = 1;
      var col = x.leader ? TEAM_COL[x.leader] : '#c9d3ff', want = col + (x.raid ? ':raid' : ''), m = stnM[x.id];
      if (!m) {
        var b = el('button', 'dt-stn-m'); b.type = 'button';
        b.addEventListener('click', function (ev) { ev.stopPropagation(); focusStation(x.id); });
        m = stnM[x.id] = new maplibregl.Marker({ element: b, anchor: 'bottom' }).setLngLat([x.lng, x.lat]).addTo(map);
      }
      var e = m.getElement();
      if (e.getAttribute('data-look') !== want) { e.innerHTML = ART.icon('station', col) + '<span class="dt-tsym" style="--tc:' + col + '">' + (x.raid ? '🦖' : '🛰️') + '</span>'; e.setAttribute('data-look', want); }
      e.classList.toggle('raid', !!x.raid); e.classList.toggle('sel', stn.sel === x.id); e.setAttribute('aria-label', 'ศูนย์ติดตามปรากฏการณ์ ' + x.name);
    });
    Object.keys(stnM).forEach(function (id) { if (!keep[id]) { stnM[id].remove(); delete stnM[id]; } });
    w3Zoom(); declutter();
  }
  // ป้ายสัญลักษณ์ (🛕🌳📡…) ของหมุดที่อยู่ชิดกันบนจอซ้อนกันอ่านไม่ออก (ภาพ Kelvin 25 ต.ค.) → แสดงป้ายเดียวต่อบริเวณ
  //   ศูนย์มาก่อน แล้วร่องรอยที่ใกล้ตัวที่สุด · ตัวหมุดยังอยู่ครบ แตะได้ทุกอัน
  var declTimer = 0;
  function declutter() {
    if (!map) return;
    clearTimeout(declTimer);
    declTimer = setTimeout(function () {
      var items = [];
      Object.keys(stnM || {}).forEach(function (k) { items.push({ m: stnM[k], p: 0 }); });
      tr.list.forEach(function (x) { if (tr.markers[x.id]) items.push({ m: tr.markers[x.id], p: 1 + there(x) }); });
      items.sort(function (a, b) { return a.p - b.p; });
      var shown = [];
      items.forEach(function (it) {
        var sym = it.m.getElement().querySelector('.dt-tsym'); if (!sym) return;
        var q = map.project(it.m.getLngLat()), near = shown.some(function (s) { return Math.abs(s.x - q.x) < 36 && Math.abs(s.y - q.y) < 36; });
        sym.classList.toggle('hid', near); if (!near) shown.push(q);
      });
    }, 60);
  }
  // แตะแถวในรายการ (Kelvin 25 ต.ค. "กดที่รายการศูนย์ติดตามแล้วแสดงบน map เหมือนรอยแยก"): พาแผนที่ไปที่ศูนย์ ซูมพอเห็นเสา 3 มิติ หมุดเรืองแสง
  //   จอแคบ (แผงรายการบังแผนที่) = ย่อแผงลงให้เห็นแผนที่
  function showStation(id) {
    var x = stn.list.filter(function (y) { return y.id === id; })[0]; if (!x) return;
    stn.sel = id;
    Array.prototype.forEach.call(document.querySelectorAll('#dt-stationlist li'), function (li) { li.classList.toggle('sel', li.getAttribute('data-stn') === stn.sel); });
    Object.keys(stnM).forEach(function (k) { stnM[k].getElement().classList.toggle('sel', k === stn.sel); });
    if (!map) return;
    setFollow(false); if (w3.cam) camChar(false);
    map.easeTo({ center: [x.lng, x.lat], zoom: Math.max(map.getZoom(), w3Ready() ? 17.6 : 16.5), duration: 600 });
    if (!(wideMq && wideMq.matches) && !sheetMin) setSheet(true);
  }
  function focusStation(id) {
    var x = stn.list.filter(function (y) { return y.id === id; })[0]; if (!x) return;
    if (rf.sel) closeRift(); // การ์ดศูนย์ซ่อนอยู่ระหว่างดูรอยแยก
    var card = $('dt-stations'); card.hidden = false; if (sheetMin) setSheet(false);
    var row = document.querySelector('#dt-stationlist button[data-checkin="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
    if (row) { row = row.parentNode; row.classList.add('flash'); setTimeout(function () { row.classList.remove('flash'); }, 1800); row.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    stn.sel = id; Array.prototype.forEach.call(document.querySelectorAll('#dt-stationlist li'), function (li) { li.classList.toggle('sel', li.getAttribute('data-stn') === id); });
    Object.keys(stnM).forEach(function (k) { stnM[k].getElement().classList.toggle('sel', k === id); });
    if (map) { setFollow(false); map.easeTo({ center: [x.lng, x.lat], zoom: Math.max(map.getZoom(), 16), duration: 500 }); }
  }
  // ประจำการ = มินิเกมซิงค์ดาวเทียมก่อน (games.js) แล้วค่อยส่งให้เซิร์ฟเวอร์ · ของรางวัลเด้งเป็นการ์ดในหน้าต่างเกม
  function checkin(x) {
    var d = there(x), rng = stn.range || 40;
    if (d > rng + 5) { $('dt-stationmsg').textContent = 'เดินเข้าไปอีก ' + (d - rng) + ' ม. (ต้องห่างไม่เกิน ' + rng + ' ม.)'; return; }
    if (!window.DinoGames) return doCheckin(x);
    DinoGames.sync({ name: x.name, color: TEAM_COL[stn.team] || '#ffc94d', onAgain: function () { checkin(x); } }).then(function (win) { if (win) doCheckin(x); });
  }
  function doCheckin(x) {
    $('dt-stationmsg').textContent = '';
    sendPos(gps.last || gps.server, true).then(function () { return token(); }).then(function (t) { return api('/v1/stations/checkin', t, { station: x.id }); }).then(function (j) {
      gotProgress(j.progress);
      bag.inv = j.inv || bag.inv; if (typeof j.gems === 'number') setGems(j.gems);
      var got = Object.keys(j.items || {}).map(function (k) { return (ITEM[k] ? ITEM[k][0] : k) + ' ×' + j.items[k]; }).join(', ');
      var cb = document.querySelector('#dt-stationlist button[data-checkin="' + (window.CSS && CSS.escape ? CSS.escape(x.id) : x.id) + '"]') || $('dt-stationmsg');
      FX.sfx(j.gems_got ? 'coin' : 'scan'); FX.burst(cb, null, 10); FX.float(cb, '+1 ' + TEAM[j.team][1] + (j.gems_got ? ' +' + j.gems_got + '🔶' : ''));
      $('dt-stationmsg').textContent = 'ประจำการแล้ว +1 คะแนนให้ทีม' + TEAM[j.team][0] + ' · ได้ ' + got + (j.gems_got ? ' และอำพัน ' + j.gems_got + ' 🔶 (ทีมคุณถือศูนย์นี้)' : '');
      if (window.DinoGames) {
        var cards = [{ icon: TEAM[j.team][1], label: '+1 ทีม' + TEAM[j.team][0] }].concat(Object.keys(j.items || {}).map(function (k) { return { html: ITEM[k] ? ART.icon(ITEM[k][1]) : '✨', label: (ITEM[k] ? ITEM[k][0] : k) + ' ×' + j.items[k] }; }));
        if (j.gems_got) cards.push({ icon: '🔶', label: 'อำพัน +' + j.gems_got, gold: true });
        DinoGames.reveal(cards, $('dt-stationmsg').textContent, '🛰️ ประจำการสำเร็จ!');
      }
      refreshStations(true);
    }).catch(function (e) { $('dt-stationmsg').textContent = calmErr(e); if (window.DinoGames) DinoGames.fail(calmErr(e)); });
  }
  Array.prototype.forEach.call(document.querySelectorAll('#dt-teampick [data-team]'), function (b) {
    b.addEventListener('click', function () {
      var t = b.getAttribute('data-team');
      if (!confirm('เข้าทีม' + TEAM[t][0] + '? เลือกแล้วเปลี่ยนไม่ได้')) return;
      token().then(function (tk) { return api('/v1/team', tk, { team: t }); }).then(function () { $('dt-stationmsg').textContent = 'ยินดีต้อนรับสู่ทีม' + TEAM[t][0] + ' ' + TEAM[t][1]; refreshSocial(); refreshStations(true); })
        .catch(function (e) { $('dt-stationmsg').textContent = calmErr(e); });
    });
  });

  // รอยแยกใหญ่ (DT-64): เข้าร่วมด้วย HTTP → ได้ตั๋ว → WebSocket ต่อกับห้องของรอยแยก · ทุกคนแตะบนเครื่องตัวเอง แถบความสงบใช้ร่วมกัน
  var rd = { ws: null, raid: null, fight: null, t0: 0, timers: [] };
  if (TEST) window.__dtRaid = rd; // localhost tests only: tap on the beats
  function raidMsg(t) { $('dt-raidmsg').textContent = t || ''; }
  function raidState(s) {
    var ol = $('dt-raidplayers'); ol.textContent = '';
    (s.players || []).forEach(function (p) { var li = ol.appendChild(el('li', '', p.name + ' ')); if (p.team) li.appendChild(teamChip(p.team)); });
    $('dt-raidsub').textContent = (s.count || 0) + '/' + (s.max || 10) + ' คน · เริ่มได้เมื่อครบ ' + (s.min || 2) + ' คน';
    $('dt-raidstart').hidden = s.phase !== 'lobby'; $('dt-raidstart').disabled = (s.count || 0) < (s.min || 2);
    $('dt-raidbar').style.width = Math.round((s.calm || 0) * 100) + '%';
  }
  function joinRaid(x) {
    var d = $('dt-raid'), sp = rf.species[x.raid.species] || {};
    $('dt-raidtitle').textContent = 'รอยแยกใหญ่: ' + (sp.name_th || x.raid.species); $('dt-raidart').innerHTML = alive(ART.sprite(x.raid.species)); FX.sfx('portal');
    $('dt-raidtap').hidden = true; $('dt-raidbar').style.width = '0'; raidMsg('กำลังเข้าร่วม…'); if (!d.open) d.showModal();
    sendPos(gps.last || gps.server, true).then(function () { return token(); }).then(function (t) { return api('/v1/raids/join', t, { raid: x.raid.id }); }).then(function (j) {
      raidMsg(j.entry === 'free' ? 'ใช้สิทธิ์ฟรีของวันนี้' : j.entry === 'pass' ? 'ใช้บัตรรอยแยกใหญ่ 1 ใบ' : '');
      rd.raid = x.raid; raidState(j); connectRaid(x.raid.id, j.ticket);
      if (j.entry !== 'again') refreshStations(true);
    }).catch(function (e) { raidMsg(calmErr(e)); });
  }
  function connectRaid(id, ticket) {
    if (rd.ws) { try { rd.ws.close(); } catch (e) {} }
    var ws = new WebSocket(API.replace(/^http/, 'ws') + '/v1/raids/ws?raid=' + encodeURIComponent(id) + '&ticket=' + encodeURIComponent(ticket));
    rd.ws = ws;
    ws.onmessage = function (e) {
      var m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.type === 'state') raidState(m);
      else if (m.type === 'fight') startRaidFight(m);
      else if (m.type === 'progress') $('dt-raidbar').style.width = Math.round(m.calm * 100) + '%';
      else if (m.type === 'result') endRaidFight(m);
      else if (m.type === 'error') raidMsg(calmErr({ code: m.error }));
    };
    ws.onclose = function () { if (rd.ws === ws) rd.ws = null; };
  }
  function startRaidFight(m) {
    rd.fight = m; rd.t0 = performance.now() + m.start_in_ms;
    rd.timers.forEach(clearTimeout); rd.timers = [];
    $('dt-raidstart').hidden = true; $('dt-raidtap').hidden = false; $('dt-raidbar').style.width = '0';
    raidMsg('เตรียมตัว… แตะหัวใจตามจังหวะที่เต้น'); FX.sfx('roar'); FX.vib([60, 40, 120]); FX.shake($('dt-raid'));
    rd.timers.push(setTimeout(function () { raidMsg('แตะ!'); }, m.start_in_ms));
    m.beats.forEach(function (b) { rd.timers.push(setTimeout(function () { var h = $('dt-raidtap'); h.classList.remove('beat'); void h.offsetWidth; h.classList.add('beat'); FX.sfx('beat'); }, m.start_in_ms + b)); });
    rd.timers.push(setTimeout(function () { raidMsg('หมดเวลา รอผล…'); $('dt-raidtap').hidden = true; }, m.start_in_ms + m.duration_ms));
  }
  function endRaidFight(m) {
    rd.fight = null; $('dt-raidtap').hidden = true; $('dt-raidbar').style.width = Math.round(m.calm * 100) + '%';
    var sp = rf.species[m.species] || {};
    if (m.calmed) { FX.celebrate($('dt-raidbar'), '+' + m.gems + ' 🔶'); var ra = $('dt-raidart').querySelector('.dt-art'); if (ra) ra.classList.add('hop'); } else FX.sfx('lose');
    if (m.preview) { raidMsg((m.calmed ? 'ฝึกสำเร็จแล้ว! ' : 'ยังฝึกไม่สำเร็จ (' + Math.round(m.calm * 100) + '%) ') + '· ฉากตัวอย่าง ไม่เข้าสวนไดโน · กดเริ่มเล่นซ้ำได้'); $('dt-raidstart').hidden = false; return; }
    if (m.calmed) { raidMsg('ฝึกสำเร็จแล้ว! ' + (sp.name_th || m.species) + ' อยู่ในสวนไดโนของทุกคน + อำพัน ' + m.gems + ' 🔶'); refreshShop(true); refreshBag(true); }
    else { raidMsg('ยังฝึกไม่สำเร็จ (' + Math.round(m.calm * 100) + '%) ลองอีกรอบได้ก่อนรอยแยกปิด'); $('dt-raidstart').hidden = false; }
  }
  $('dt-raidstart').addEventListener('click', function () { if (rd.ws && rd.ws.readyState === 1) rd.ws.send(JSON.stringify({ type: 'start' })); });
  $('dt-raidtap').addEventListener('pointerdown', function (e) {
    e.preventDefault(); if (!rd.fight || !rd.ws || rd.ws.readyState !== 1) return;
    rd.ws.send(JSON.stringify({ type: 'tap', t: Math.round(performance.now() - rd.t0) }));
    FX.sfx('tap'); FX.burst($('dt-raidtap'), '#9ff0e6', 6);
  });
  $('dt-raidclose').addEventListener('click', function () { $('dt-raid').close(); rd.timers.forEach(clearTimeout); if (rd.ws) { try { rd.ws.close(); } catch (e) {} } rd.ws = null; refreshStations(true); });

  // ── แผงรายการ (Kelvin 24 ต.ค. "รายการบังหน้าแผนที่"): ย่อเหลือแถบเดียว / ขยาย · จำไว้ในเครื่อง · ยังไม่ล็อกอินหรือเลือกรอยแยก = ขยายเสมอ ──
  var sheetMin = false;
  try { sheetMin = localStorage.getItem('dt_sheet_min') === '1'; } catch (e) {}
  // จอกว้าง (≥ 760 px) แผงอยู่ข้างแผนที่: ซ่อนแล้วแผนที่เต็มจอ เหลือปุ่มลอย (Kelvin 24 ต.ค. "เก็บแถบรายการได้เพื่อดูแผนที่เต็มจอ")
  var wideMq = window.matchMedia ? matchMedia('(min-width: 760px)') : null;
  function gripText() {
    var wide = !!(wideMq && wideMq.matches);
    if (!sheetMin) return wide ? '▶ ซ่อนรายการ ดูแผนที่เต็มจอ' : 'ย่อรายการ ดูแผนที่';
    var parts = [];
    if (rf.list.length) parts.push('ไดโนเสาร์ ' + rf.list.length);
    if (tr.list.length) parts.push('ร่องรอย ' + tr.list.length);
    if (stn.list.length) parts.push('ศูนย์ ' + stn.list.length);
    return (wide ? '◀ รายการ' : '▴ แสดงรายการ') + (parts.length ? ' · ' + parts.join(' · ') : '');
  }
  function setSheet(min) {
    sheetMin = !!min && loggedIn;
    $('dt-sheet').classList.toggle('min', sheetMin); document.body.classList.toggle('dt-sheetmin', sheetMin);
    $('dt-grip').setAttribute('aria-expanded', String(!sheetMin)); $('dt-griptext').textContent = gripText();
    if (map) setTimeout(function () { try { map.resize(); } catch (e) {} }, 50);
    setTimeout(calmFabPos, 60); setTimeout(calmFabPos, 400);
  }
  $('dt-grip').addEventListener('click', function () { setSheet(!sheetMin); try { localStorage.setItem('dt_sheet_min', sheetMin ? '1' : '0'); } catch (e) {} });
  // แตะแผนที่ (ที่ว่าง ไม่ใช่หมุด/ปุ่ม) = ซ่อนรายการ (Kelvin 24 ต.ค. "แตะหน้าจอแผนที่ซ่อนรายการ") · ลากแผนที่ไม่นับ · ไม่จำค่า (กด ◀ รายการ เปิดคืน)
  // MapLibre ยิง click หลังลากแผนที่ได้บางครั้ง (เทสต์ 25 ต.ค. เจอ) → นับเป็นแตะเฉพาะตอนแผนที่ไม่ได้ขยับตั้งแต่กดลง
  // DT-165 (Kelvin 27 ต.ค. "จิ้มที่ตัวสัตว์แล้วให้ปุ่มฝึกไดโนขึ้นมาเลย"): ตัว 3 มิติขนาดจริงยืนสูงเหนือหมุด → หาตัวที่นิ้วแตะจากกรอบรอบตัวบนจอ
  function pick3d(pt) {
    if (!map || !w3Ready()) return null;
    var z = map.getZoom(), best = null, bd = Infinity;
    rf.list.forEach(function (r) {
      var k = keyOf(r), d = w3.dinos[k]; if (!d || z < RIFT_Z || r.kind === 'tracks' || left(r) <= 0) return;
      var p = map.project([r.lng, r.lat]), px = Math.max(RIFT_PX, lenOf(r.species) / (78271.517 * Math.cos(r.lat * Math.PI / 180) / Math.pow(2, z))); // ความยาวตัวเป็นพิกเซล (ซูมออก = ขยายแล้ว)
      var half = Math.max(48, px * 0.6), up = Math.max(110, px * 0.9), dx = pt.x - p.x, dy = pt.y - p.y;
      if (Math.abs(dx) > half || dy > 36 || dy < -up) return;
      var sc = dx * dx + (dy + up / 3) * (dy + up / 3); if (sc < bd) { bd = sc; best = k; }
    });
    return best;
  }
  if (TEST) window.__dtPick3d = function (x, y) { return pick3d({ x: x, y: y }); }; // tests: is this spot a 3D dinosaur's body?
  function mapTapHides(m) {
    var moved = false, at0 = null;
    // ลากแล้วปล่อยเร็ว ๆ (เครื่องช้า) MapLibre อาจยิง click ก่อน dragstart → วัดระยะนิ้วเองด้วย (> 6 px = ลาก ไม่ใช่แตะ)
    m.on('mousedown', function (e) { moved = false; at0 = e.point; }); m.on('touchstart', function (e) { moved = false; at0 = e.point; });
    m.on('dragstart', function () { moved = true; }); m.on('rotatestart', function () { moved = true; }); m.on('pitchstart', function () { moved = true; });
    m.on('click', function (e) {
      var t = e.originalEvent && e.originalEvent.target;
      if (at0 && e.point && Math.abs(e.point.x - at0.x) + Math.abs(e.point.y - at0.y) > 6) moved = true;
      if (!moved && t === m.getCanvas() && dv.on && $('dt-devtap').checked) { devGo(e.lngLat.lat, e.lngLat.lng, false); return; } // DEV: แตะ = วาร์ป
      if (!moved && t === m.getCanvas() && e.point) { var hit = pick3d(e.point); if (hit) { selectRift(hit); return; } } // DT-165: แตะตัวไดโนเสาร์ 3 มิติ = เลือกตัวนั้น
      if (!moved && t === m.getCanvas() && !sheetMin && loggedIn) setSheet(true);
    });
  }
  setInterval(function () { if (sheetMin) $('dt-griptext').textContent = gripText(); }, 5000);
  if (wideMq) { var onWide = function () { $('dt-griptext').textContent = gripText(); if (map) try { map.resize(); } catch (e) {} }; if (wideMq.addEventListener) wideMq.addEventListener('change', onWide); else if (wideMq.addListener) wideMq.addListener(onWide); }

  // เสียงแตะปุ่ม (แบบ AaiixZ) + ปุ่มเปิด/ปิดเสียง
  document.addEventListener('pointerdown', function (e) { var b = e.target.closest && e.target.closest('.dt-btn, .dt-icon, .dt-chipbtn, .dt-shoplist button, .dt-riftlist button, .dt-x'); if (b && !b.disabled) FX.sfx('tap'); }, true);
  function soundBtn() { var b = $('dt-sound'); b.textContent = FX.pref.sfx ? '🔊' : '🔇'; b.setAttribute('aria-pressed', String(!!FX.pref.sfx)); b.title = FX.pref.sfx ? 'ปิดเสียง' : 'เปิดเสียง'; }
  $('dt-sound').addEventListener('click', function () { FX.toggle('sfx'); soundBtn(); });
  soundBtn();

  // ── ดนตรีตามเหตุการณ์ (DT-96, music.js — Kelvin 24 ต.ค.): เดินสำรวจ → เข้าใกล้รอยแยก (เร่งตามระยะ) → เจอตัว ดุร้ายระทึก
  //    → แตะตรงจังหวะ ค่อย ๆ ผ่อนคลาย → เชื่อง = เพลงสนุกความรัก (เล่นต่อ ~35 วิ) · ไม่สำเร็จ = วลีสั้น ๆ · ปุ่ม 🎵 เปิด/ปิด ──
  var MU = window.DinoMusic || null;
  var mus = {
    hold: 0, on: false, lvl: 0,
    btn: function () { var b = $('dt-music'); if (!MU) { b.hidden = true; return; } var on = MU.enabled(); b.textContent = on ? '🎵' : '🎵 ปิด'; b.setAttribute('aria-pressed', String(on)); b.title = on ? 'ปิดดนตรี' : 'เปิดดนตรี'; },
    tick: function () {
      if (!MU) return;
      if (!loggedIn || !consentOk) { MU.state('off'); return; }
      if (mus.on) return; // กำลังฝึกไดโน — calm3 คุมเพลงเอง
      if (rd.fight) { MU.state('encounter'); MU.level(0.3); return; }
      if (Date.now() < mus.hold) return; // เพลงเชื่อง/วลีไม่สำเร็จยังเล่นอยู่
      var p = gps.last || gps.server, best = Infinity, sel = rf.sel && byId(rf.sel);
      if (p) rf.list.forEach(function (r) { if (r.kind === 'tracks' || r.mode === 'dig' || r.calmed || left(r) <= 0) return; var d = dist(p, r); if (d < best) best = d; });
      if (sel && sel.kind !== 'tracks' && sel.mode !== 'dig' && !sel.calmed && p && here(sel) <= range(sel)) { MU.state('encounter'); MU.level(0); }
      else if (best < 300) { MU.state('approach'); MU.level(Math.max(0, Math.min(1, 1 - best / 300))); }
      else MU.state('explore');
    },
    calmStart: function () { if (!MU) return; mus.on = true; mus.lvl = 0; MU.state('calm'); MU.level(0); MU.stinger('found'); },
    hit: function (beats) { if (!MU || !mus.on) return; MU.hit(); mus.lvl = Math.min(1, mus.lvl + 1 / Math.max(2, beats * 0.7)); MU.level(mus.lvl); },
    miss: function () { if (!MU || !mus.on) return; MU.miss(); mus.lvl = Math.max(0, mus.lvl - 0.15); MU.level(mus.lvl); },
    end: function (win) { if (!MU) return; mus.on = false; if (win) { MU.stinger('tame'); MU.state('tame'); mus.hold = Date.now() + 35000; } else { MU.state('fail'); mus.hold = Date.now() + 9000; } },
    stop: function () { if (mus.on) { mus.on = false; mus.tick(); } }
  };
  if (MU) {
    document.addEventListener('pointerdown', function () { try { MU.unlock(); } catch (e) {} }, true); // iPhone: เสียงต้องเริ่มจากการแตะของผู้เล่น
    $('dt-music').addEventListener('click', function () { MU.toggle(); mus.btn(); mus.tick(); });
    setInterval(mus.tick, 2000);
  }
  mus.btn();

  // P10 (DT-103): เหรียญรายสายพันธุ์ 🥉 10 · 🥈 50 · 🥇 200 ตัว — ครบแล้วกดรับรางวัลในสวนไดโน
  function medalRow(info, sp, got, j) {
    var tiers = j.medal_tiers || [], have = (j.medals || {})[sp.id] || 0, next = tiers.filter(function (t) { return t.tier > have; })[0];
    var row = info.appendChild(el('div', 'dt-medals')), shown = tiers.filter(function (t) { return t.tier <= have; }).map(function (t) { return t.icon; }).join('');
    row.appendChild(el('span', 'm', shown || '🏅'));
    if (!next) { row.appendChild(el('small', '', 'ได้ครบทุกเหรียญแล้ว')); return; }
    if (got.n >= next.n) {
      var b = row.appendChild(el('button', 'dt-chipbtn', next.icon + ' รับเหรียญ')); b.type = 'button'; b.setAttribute('data-medal', sp.id);
      b.addEventListener('click', function () {
        b.disabled = true;
        token().then(function (t) { return api('/v1/medals/claim', t, { species: sp.id }); }).then(function (r) {
          FX.sfx('win'); FX.confetti(60); if (r.progress) gotProgress(r.progress);
          openDex('ได้เหรียญ ' + r.tiers.map(function (x) { return tiers[x - 1].icon; }).join('') + ' ' + sp.name_th + (r.gems_got ? ' · 🔶 ' + r.gems_got : '') + (r.egg ? ' · ไข่ 1 ใบ' : ''));
        }).catch(function (e) { b.disabled = false; $('dt-dexcount').textContent = e.code === 'medal_claimed' ? 'รับเหรียญนี้ไปแล้ว' : 'รับเหรียญไม่สำเร็จ ลองใหม่อีกครั้ง'; });
      });
    } else row.appendChild(el('small', '', 'อีก ' + (next.n - got.n) + ' ตัวได้ ' + next.icon));
  }
  // สวนไดโน (Dino-dex): ตัวที่ยังไม่ได้บันทึกซ่อนชื่อไว้
  function openDex(note) {
    var dlg = $('dt-dex'); if (!dlg.open) dlg.showModal(); tutDone(4);
    $('dt-dexcount').textContent = 'กำลังโหลด…';
    Promise.all([loadSpecies(), token()]).then(function (a) { return api('/v1/dex', a[1]); }).then(function (j) {
      $('dt-dexcount').textContent = typeof note === 'string' ? note : 'ในสวนแล้ว ' + j.species_caught + ' จาก ' + j.species_total + ' สายพันธุ์'; // หลังรับเหรียญ: บอกว่าได้อะไร
      $('dt-dexdraft').hidden = !rf.draft;
      var ol = $('dt-dexlist'); ol.textContent = '';
      rf.order.forEach(function (sp, i) {
        var got = j.caught[sp.id], li = el('li', 'r-' + sp.rarity + (got ? '' : ' unseen'));
        li.appendChild(box('e', ART.sprite(sp.id)));
        var info = li.appendChild(el('div'));
        if (got) {
          info.appendChild(el('b', '', sp.name_th)); info.appendChild(el('i', '', sp.name_sci));
          info.appendChild(el('small', '', [RARITY[sp.rarity], DIET[sp.diet], (sp.biomes || []).map(function (b) { return BIOME[b]; }).join('/'), sp.period + (sp.mya ? ' (' + sp.mya + ' ล้านปี)' : ''), sp.formation, sp.found_in, sp.length_m ? 'ยาว ≈ ' + sp.length_m + ' ม.' : ''].filter(Boolean).join(' · ')));
          if (sp.note_th) info.appendChild(el('p', '', sp.note_th));
          if (window.DinoWorld && window.Dino3D) { var v3 = info.appendChild(el('button', 'dt-chipbtn dt-see3d', '🦖 ดูตัว 3D · ลูบหัว')); v3.type = 'button'; v3.setAttribute('data-sp', sp.id); v3.addEventListener('click', function () { openPet(sp); }); }
          info.appendChild(el('small', '', 'ในสวน ' + got.n + ' ตัว' + (got.dug ? ' (ขุด ' + got.dug + ')' : '') + (got.hatched ? ' (ฟัก ' + got.hatched + ')' : '') + ' · ครั้งแรก ' + new Date(got.first_at).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })));
          medalRow(info, sp, got, j);
        } else {
          info.appendChild(el('b', '', '#' + (i + 1) + ' ยังไม่มีในสวน')); info.appendChild(el('small', '', (RARITY[sp.rarity] || '') + ' · ' + sp.period));
        }
        ol.appendChild(li);
      });
    }).catch(function (e) { $('dt-dexcount').textContent = e.code === 'login_required' ? ERR.login_required : 'โหลดสวนไดโนไม่ได้ ลองใหม่อีกครั้ง'; });
  }
  $('dt-dexbtn').addEventListener('click', openDex);
  $('dt-dexclose').addEventListener('click', function () { $('dt-dex').close(); });

  // ── 3 มิติขนาดจริงบนแผนที่ (P7: DT-67/68 · Kelvin 24 ต.ค.) ──
  // ตัวละคร (avatar.js) เดินตาม GPS · ไดโนเสาร์การ์ตูน (dino3d.js) ยืนที่รอยแยก ยาวเท่าของจริง (species.length_m) มีอารมณ์ ดุร้าย/อาละวาด/เริ่มฝึก/เชื่อง
  // · ไอคอน 2 มิติยังอยู่จนตัว 3 มิติยาว ≥ 28 พิกเซลบนจอ แล้วสลับเป็นวงรอยแยก + ตัวจริง · คู่หู (buddy) = ตัวจากสวนไดโนของเราเดินข้าง ๆ
  var MOOD_TXT = { fierce: '😠 ดุร้าย', rampage: '💢 อาละวาด', calming: '😌 เริ่มฝึก', tame: '🥰 เชื่อง' };
  var w3 = { on: window.DinoWorld ? DinoWorld.enabled() : false, world: null, walker: null, buddy: null, id: '', avatar: null, dinos: {}, cam: false, stage: null, pet: null, preview: null, cfg: null, near: {} };
  var lenOf = function (id) { var sp = rf.species[id]; return (sp && sp.length_m) || 3; };
  var mpp = function (lat, z) { return 78271.517 * Math.cos(lat * Math.PI / 180) / Math.pow(2, z); }; // เมตรต่อพิกเซล (ไทล์ 512)
  var z3d = function (len, lat) { return Math.log(78271.517 * Math.cos(lat * Math.PI / 180) * 28 / len) / Math.LN2; }; // ซูมที่ตัวยาว 28 พิกเซล
  // Kelvin 29 ต.ค. "ไดโนเสาร์ภาพนิ่งตอนซูม out ให้ใช้รูปไดโนเสาร์เคลื่อนไหวเหมือนตอนซูม in": ตัว 3 มิติขยับได้ตั้งแต่ซูม 15 (เดิมเห็นเฉพาะตอนตัวจริงยาว ≥ 28 px
  // ต่ำกว่านั้นเป็นภาพการ์ตูนนิ่ง) · ซูมออก = ขยายให้ยาวบนจอเท่าภาพเดิม (RIFT_PX) · ซูมเข้าจนตัวจริงใหญ่กว่านั้น = ขนาดจริงเหมือนเดิม
  // กลางคืน: ตำแหน่งบนจอของไดโนเสาร์ 3 มิติทุกตัว (รวมที่เดินเตร่) → sky.js เว้นความมืดรอบตัว + แสงเรืองตามความหายาก
  var GLOW = { common: 'rgba(120,255,240,.55)', uncommon: 'rgba(255,214,107,.6)', rare: 'rgba(214,150,255,.65)' };
  function nightGlow() {
    if (!map || !w3Ready() || !w3.world) return [];
    var z = map.getZoom(), out = [], cv = map.getCanvas(), W = cv.clientWidth, H = cv.clientHeight;
    if (z < RIFT_Z) return out;
    var mpp = 78271.517 * Math.cos(map.getCenter().lat * Math.PI / 180) / Math.pow(2, z);
    Object.keys(w3.dinos).forEach(function (k) {
      var e = w3.world.get('rift:' + k), r = byId(k); if (!e || !e.obj.visible || !r) return;
      var lat = e.lat + (e.north || 0) / 111320, lng = e.lng + (e.east || 0) / (111320 * Math.cos(e.lat * Math.PI / 180)), p = map.project([lng, lat]);
      var len = Math.max(RIFT_PX, (e.obj.userData.len || 3) * (e.k || 1) / mpp); // ความยาวตัวบนจอ (px)
      if (p.x < -len || p.y < -len || p.x > W + len || p.y > H + len) return;
      out.push({ x: p.x, y: p.y - len * 0.3, r: Math.max(34, len * 0.85), c: GLOW[r.rarity] || GLOW.common });
    });
    return out;
  }
  var RIFT_Z = 15, RIFT_PX = 46, ringPx = function () { return RIFT_PX * 1.3; }; // วงรอยแยก 3 มิติใต้ตัว (รัศมี 1 ในโมเดล) ขยายตามแบบเดียวกัน
  function w3Ready() { return !!(w3.on && w3.world && window.Dino3D && window.THREE); }
  // ทุกอย่างเป็น 3 มิติ (Kelvin 24 ต.ค.): โหลด three.js แล้วภาพทุกชิ้นเปลี่ยนเป็นภาพเรนเดอร์ 3 มิติ (props3d.js) แม้ปิดชั้น 3 มิติบนแผนที่
  function look3d() {
    if (!window.DinoWorld || !window.Props3D) return;
    DinoWorld.three().then(function () {
      if (!ART.use3d(true)) return;
      Object.keys(rf.markers).forEach(function (k) { var e = rf.markers[k].getElement(); e.removeAttribute('data-sp'); if (e.classList.contains('dt-print')) e.textContent = ''; });
      Object.keys(tr.markers).forEach(function (k) { tr.markers[k].remove(); }); tr.markers = {};
      Object.keys(stnM).forEach(function (k) { stnM[k].remove(); }); stnM = {};
      renderRifts(); renderTraces(); if (loggedIn) renderStations();
      var r = rf.sel && byId(rf.sel); if (r) $('dt-remoji').innerHTML = alive(art(rf.species[r.species], r));
      if ($('dt-bag').open) renderBag();
      var gb = $('dt-shopbtn'), u = Props3D.snap('amber'); if (u && gb.firstChild && gb.firstChild.nodeType === 3) { var im = document.createElement('img'); im.className = 'dt-amber'; im.src = u; im.alt = 'อำพัน'; gb.replaceChild(im, gb.firstChild); }
      document.body.classList.add('dt-3dart');
    }).catch(function () {});
  }
  // Kelvin 30 ต.ค. (ภาพหน้าจอ "ตัวละครหาย" — ปุ่มขึ้น 3D ปิด): เดิมโหลด three.js ไม่ได้ หรือโค้ดตัวละคร/คู่หูพังจุดเดียว = ปิด 3D ทั้งรอบโดยไม่บอก
  // → โหลดไม่ได้: บอกแล้วลองใหม่ 3 ครั้ง (15/45/120 วิ) ค่อยปิด · โค้ดส่วนไหนพัง = ส่งรายงาน แล้วทำส่วนที่เหลือต่อ (ตัวละครยังขึ้น)
  var w3Try = 0;
  function w3Safe(name, fn) { try { fn(); } catch (e) { report('3d ' + name + ': ' + (e && e.message || e), name); } }
  function w3Start() {
    if (!w3.on || !map || w3.world || !window.DinoWorld) return;
    DinoWorld.three().then(function () {
      if (!w3.on || w3.world || !map) return;
      w3Try = 0; set3dBtn();
      w3.world = DinoWorld.layer(map, { paused: function () { return !!document.querySelector('dialog[open]'); } }); // หน้าต่างเปิด = หยุดวาด 3 มิติบนแผนที่
      if (gps.last) w3.world.player(gps.last);
      w3Safe('avatar', w3Avatar); w3Safe('rifts', function () { drawRifts(rf.list.filter(function (r) { return left(r) > 0 || keyOf(r) === rf.sel; })); }); w3Safe('zoom', w3Zoom);
      if (TEST) window.__dt3d = { world: w3.world, dinos: w3.dinos, walker: function () { return w3.walker; }, buddy: function () { return w3.buddy; } };
    }, function () {
      if (!w3.on) return;
      if (w3Try < 3) { var wait = [15, 45, 120][w3Try++]; $('dt-3d').textContent = '🧊 3D กำลังลองโหลดใหม่…'; msg('โหลดภาพ 3 มิติไม่ได้ (สัญญาณอ่อน?) กำลังลองใหม่ ตัวละครจะกลับมาเอง'); setTimeout(w3Start, wait * 1000); return; }
      w3.on = false; set3dBtn(); msg('โหลดภาพ 3 มิติไม่ได้ ปิด 3D ไว้ก่อน กด 🧊 3D ในเมนูเพื่อลองใหม่'); report('3d three.js load failed', 'three');
    });
  }
  function w3Stop() {
    if (w3.world) w3.world.drop(); w3.world = null; w3.walker = null; w3.buddy = null; w3.dinos = {};
    document.body.classList.remove('dt-z3d'); camChar(false); $('dt-camchar').hidden = true;
    Object.keys(rf.markers).forEach(function (k) { rf.markers[k].getElement().classList.remove('life'); });
  }
  function set3dBtn() { var b = $('dt-3d'); b.setAttribute('aria-pressed', String(!!w3.on)); b.textContent = w3.on ? '🧊 3D' : '🧊 3D ปิด'; }
  $('dt-3d').addEventListener('click', function () {
    if (sv.on) { try { localStorage.setItem('dino_3d', '1'); } catch (e) {} setSaver(false, true); return; } // 3D ระหว่างประหยัดแบต = ออกจากโหมดประหยัด
    w3.on = DinoWorld.toggle(); set3dBtn(); if (w3.on) w3Start(); else w3Stop();
  });

  // ── 🔋 ประหยัดแบต (DT-107 · dino-27 3D/แบตบนมือถือจริง): ปิด 3 มิติบนแผนที่ (ไม่แตะค่า 🧊 ที่เลือกไว้) · แผนที่วาด 1 เท่า (จอ 3x = พิกเซลน้อยลง 9 เท่า)
  // · ไม่วาดภาพเคลื่อนไหววนบนแผนที่ · รายการรอยแยก/ร่องรอย/คนแถวนี้ อัปเดตทุก 40 วิแทน 20 (ยกเว้นกำลังเลือกรอยแยก; ส่งตำแหน่งยืนนิ่งเท่าเดิม)
  // · ผู้เล่นเลือกเอง = จำไว้ (dino_saver) · ยังไม่เคยเลือก + แบต ≤ 20% ไม่ได้ชาร์จ (Battery API: Chrome Android) = เปิดให้เองแล้วบอก เสียบชาร์จ = ปิดคืน
  var sv = { on: false, auto: false, n: {} };
  function saverPref() { try { return localStorage.getItem('dino_saver'); } catch (e) { return null; } }
  function saverMap() { if (map && map.setPixelRatio) map.setPixelRatio(sv.on ? 1 : (window.devicePixelRatio || 1)); }
  function setSaver(on, byUser) {
    if (byUser) { try { localStorage.setItem('dino_saver', on ? '1' : '0'); } catch (e) {} sv.auto = false; }
    sv.on = !!on; document.body.classList.toggle('dt-saver', sv.on);
    var b = $('dt-saver'); b.setAttribute('aria-pressed', String(sv.on)); b.textContent = sv.on ? '🔋 ประหยัดแบต' : '🔋 ประหยัดแบต ปิด';
    saverMap();
    var want = !sv.on && !!window.DinoWorld && DinoWorld.enabled();
    if (want !== w3.on) { w3.on = want; if (want) w3Start(); else w3Stop(); }
    set3dBtn(); if (sv.on) $('dt-3d').textContent = '🧊 3D ปิด (ประหยัดแบต)';
    if (TEST) window.__dtSaver = { on: sv.on, auto: sv.auto };
  }
  // true = รอบนี้ข้าม (ประหยัดแบต: ทำรอบเว้นรอบ)
  function saverSkip(k) { if (!sv.on) return false; sv.n[k] = (sv.n[k] || 0) + 1; return sv.n[k] % 2 === 1; }
  $('dt-saver').addEventListener('click', function () { setSaver(!sv.on, true); });
  setSaver(saverPref() === '1', false);
  if (saverPref() == null && navigator.getBattery) navigator.getBattery().then(function (bt) {
    function chk() {
      if (saverPref() != null) return;
      if (!sv.on && !bt.charging && bt.level <= 0.2) { sv.auto = true; setSaver(true, false); msg('🔋 แบตเหลือ ' + Math.round(bt.level * 100) + '% เปิดโหมดประหยัดแบตให้แล้ว (ปิดได้ที่ปุ่ม 🔋 ในเมนู)'); }
      else if (sv.on && sv.auto && bt.charging) { sv.auto = false; setSaver(false, false); msg('🔌 กำลังชาร์จ ปิดโหมดประหยัดแบตแล้ว'); }
    }
    chk(); bt.addEventListener('levelchange', chk); bt.addEventListener('chargingchange', chk);
  }).catch(function () {});
  // ตัวละคร: ค่าที่บันทึกไว้ หรือสุ่มจากรหัสผู้เล่น
  function w3Avatar() {
    if (!w3Ready() || !w3.id || !window.DinoAvatar) return;
    var cfg = DinoAvatar.clean(w3.avatar || {}, w3.id);
    if (!w3.walker) w3.walker = DinoAvatar.walker(w3.world, cfg, w3.id); else w3.walker.set(cfg);
    var p = gps.last || gps.server; if (p) w3.walker.moveTo(p.lng, p.lat);
    $('dt-camchar').hidden = !p;
    w3Buddy();
  }
  // คู่หู: เดินตามหลังตัวละครทางขวา ระยะตามขนาดตัว · เชื่องเสมอ
  // ขี่ (Kelvin 29 ต.ค. "มีให้เลือกเดินข้างและขี่ไดโนเสาร์"): ตัวเราซ่อน (ยังเดินตาม GPS) · คนขี่ = ตัวละครชุดเดียวกันนั่งบนหลัง (ลูกของสะโพก)
  // · ไดโนเสาร์ย่อ/ขยายให้หลังสูง ≈ 0.95 ม. เทียบคนขี่ (ตัวเล็กขยายได้ ×3 ตัวใหญ่ย่อได้เหลือ 0.35) · ใช้กับคู่หูของเพื่อน/คนแถวนี้ด้วย (buddyEnt)
  // ความผูกพัน (DT-173): เลเวลจากเซิร์ฟเวอร์ (/v1/me, /v1/me/bond) · เซิร์ฟเวอร์รุ่นก่อนไม่ส่ง bonds = ซ่อนส่วนนี้ ไม่มีออร่า
  function bkkToday() { return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10); }
  function bondOf(id) { var b = w3.bonds && w3.bonds[id], fresh = w3.today === bkkToday(); return b ? { pts: b.pts, level: b.level, prev: b.prev || 0, next: b.next, pet: fresh && b.pet, play: fresh && b.play } : { pts: 0, level: 1, prev: 0, next: 3, pet: false, play: false }; }
  function bondLv(id) { return bondOf(id).level; }
  function rideOn() { var a = w3.avatar; if (a && a.ride != null) return a.ride === '1'; try { return localStorage.getItem('dino_ride') === '1'; } catch (e) { return false; } }
  function buddyEnt(key, id, wk, owner, o) {
    var obj = Dino3D.build(id, lenOf(id), { show: true, face: 'buddy', lite: o.lite }), U = obj.userData, st = { cur: null, heading: 0 }, rider = null, seat = null; // ตัวโชว์ หน้าคู่หู (ART-STYLE.md §4.7)
    Dino3D.setMood(obj, 'tame');
    if (o.ride) {
      seat = Dino3D.seat(obj);
      rider = DinoAvatar.build(o.cfg, o.seed, { lite: o.lite }); rider.userData.ride = 1; if (rider.userData.ring) rider.userData.ring.visible = false;
      U.parts.hips.add(rider);
    }
    var fit = seat ? Math.min(3, Math.max(0.35, 0.95 / Math.max(0.1, seat.h))) : 1;
    // เดินข้าง: ขยายตามซูมไปพร้อมตัวละคร (ตัวยาวเกิน 2.5 ม. ขยายน้อยลง ไม่ให้บังทั้งจอ) · ระยะเดินตามขยายตาม
    var ent = w3.world.add(key, { obj: obj, lng: 0, lat: 0, minZoom: DinoAvatar.ME_ZOOM, range: 3000, px: o.ride ? null : DinoAvatar.px, size: 1.75 / Math.min(1, Math.max(0.35, 2.5 / U.len)), tick: function (dt, t, e) {
      var me = wk() && wk().state(); if (!me || !me.cur) return;
      var oe = w3.world.get(owner), mk = (oe && oe.k) || 1, cosL = Math.cos(me.cur.lat * Math.PI / 180);
      if (rider) {
        if (oe) oe.hide = true;
        var S = U.k * mk * fit, off = seat.z * S, h = me.heading * Math.PI / 180, rs = mk / S;
        obj.scale.setScalar(S); e.k = mk * fit;
        e.lat = me.cur.lat - Math.cos(h) * off / 111320; e.lng = me.cur.lng - Math.sin(h) * off / (111320 * cosL); e.heading = me.heading;
        rider.scale.setScalar(rs); rider.position.set(seat.at.x, seat.at.y - 0.8 * rs, seat.at.z);
        var em = oe && oe.obj.userData.emote; if (em && rider.userData.emote !== em) DinoAvatar.emote(rider, em); // ท่าดีใจ/โบกมือของตัวเรา → คนขี่
        rider.userData.rideSp = me.speed; DinoAvatar.animate(rider, dt, 0, t);
        Dino3D.animate(obj, dt, t, me.speed);
        return;
      }
      var gap = U.len * 0.55 * (e.k || 1) + 1.4 * mk;
      var hh = (me.heading + 150) * Math.PI / 180;
      var goal = { lat: me.cur.lat + Math.cos(hh) * gap / 111320, lng: me.cur.lng + Math.sin(hh) * gap / (111320 * cosL) };
      if (!st.cur) st.cur = goal;
      var dy = (goal.lat - st.cur.lat) * 111320, dx = (goal.lng - st.cur.lng) * 111320 * cosL, d = Math.sqrt(dx * dx + dy * dy), sp = 0;
      if (d > 80) st.cur = goal; else if (d > 0.4) { sp = Math.min(4.5, d * 1.2); var mv = Math.min(d, sp * dt); st.cur = { lat: st.cur.lat + dy / d * mv / 111320, lng: st.cur.lng + dx / d * mv / (111320 * cosL) }; st.heading = (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360; }
      else st.heading = me.heading;
      e.lat = st.cur.lat; e.lng = st.cur.lng; e.heading = st.heading;
      Dino3D.animate(e.obj, dt, t, sp);
    } });
    var w = wk(), p = w && w.state().cur; if (p) { ent.lat = p.lat; ent.lng = p.lng; }
    var oe0 = rider && w3.world.get(owner); if (oe0) oe0.hide = true; // ซ่อนตัวเราทันที (tick ของคู่หูทำงานเฉพาะตอนซูมใกล้)
    return { id: id, ride: !!o.ride, rcfg: o.ride ? JSON.stringify(o.cfg) : '', ent: ent, obj: obj, rider: rider,
      drop: function () { if (!w3.world) return; w3.world.remove(key); var oe = w3.world.get(owner); if (oe) oe.hide = false; if (rider && DinoAvatar.drop) DinoAvatar.drop(rider); } };
  }
  function w3Buddy() {
    var id = w3.avatar && w3.avatar.buddy;
    if (!w3Ready() || !w3.walker || !id || !rf.species[id]) { if (w3.buddy) w3.buddy.drop(); else if (w3.world) w3.world.remove('buddy'); w3.buddy = null; return; }
    var ride = rideOn(), cfg = w3.walker.state().cfg;
    if (w3.buddy && w3.buddy.id === id && w3.buddy.ride === ride && (!ride || w3.buddy.rcfg === JSON.stringify(cfg))) return;
    if (w3.buddy) w3.buddy.drop();
    try { w3.buddy = buddyEnt('buddy', id, function () { return w3.walker; }, 'me', { ride: ride, cfg: cfg, seed: w3.id }); }
    catch (e) { // ขี่ไม่ได้ (เช่นหาจุดนั่งไม่เจอ) = เดินข้างแทน ตัวเรายังอยู่
      report('3d buddy ' + id + (ride ? ' ride' : '') + ': ' + (e && e.message || e), 'buddy'); w3.world.remove('buddy'); var me0 = w3.world.get('me'); if (me0) me0.hide = false;
      if (!ride) { w3.buddy = null; return; }
      try { w3.buddy = buddyEnt('buddy', id, function () { return w3.walker; }, 'me', { ride: false, cfg: cfg, seed: w3.id }); w3.buddy.ride = true; } catch (e2) { w3.buddy = null; return; } // ride = true กันสร้างซ้ำทุกครั้ง
    }
    Dino3D.aura(w3.buddy.obj, bondLv(id));
  }
  // ไดโนเสาร์ที่รอยแยก (ไม่รวมรอยเท้า/ฟอสซิล) · ใกล้สุด 8 ตัว
  function w3Rifts(live) {
    if (!w3Ready()) return;
    var keep = {}, p = gps.last || gps.server;
    live.filter(function (r) { return r.kind !== 'tracks' && r.mode !== 'dig'; }).slice(0, 8).forEach(function (r) {
      var k = keyOf(r); keep[k] = 1;
      var d = w3.dinos[k];
      if (!d || d.sp !== r.species) {
        var obj = Dino3D.build(r.species, lenOf(r.species), { hq: 1.5 }), U = obj.userData; // ละเอียดขึ้น ×1.5 (Kelvin 24 ต.ค. — ไม่เกิน 8 ตัวพร้อมกัน)
        d = w3.dinos[k] = { sp: r.species, obj: obj, z: z3d(U.len, r.lat), timer: 0 };
        w3.world.add('rift:' + k, { obj: obj, lng: r.lng, lat: r.lat, minZoom: RIFT_Z, range: 3000, size: U.len, px: function () { return RIFT_PX; }, tick: Dino3D.wander(obj) });
        Dino3D.setMood(obj, r.calmed ? 'tame' : 'fierce');
      }
      var calming = rf.calm && rf.calm.r === r;
      if (r.calmed && !calming) setDinoMood(k, 'tame');
      // เดินเข้ามาในระยะครั้งแรก: มันอาละวาดใส่ 4 วินาที แล้วกลับมาดุ
      var inR = p && !r.calmed && here(r) <= range(r);
      if (inR && !w3.near[k] && !calming) { setDinoMood(k, 'rampage'); clearTimeout(d.timer); d.timer = setTimeout(function () { if (!(rf.calm && rf.calm.r === r) && !r.calmed) setDinoMood(k, 'fierce'); }, 4000); }
      w3.near[k] = !!inR;
    });
    Object.keys(w3.dinos).forEach(function (k) { if (!keep[k]) { w3.world.remove('rift:' + k); w3.world.remove('portal:' + k); w3.world.remove('bless:' + k); clearTimeout(w3.dinos[k].timer); delete w3.dinos[k]; } });
    // ทุกอย่างเป็น 3 มิติ: วงรอยแยกหมุนใต้ตัว · รอยเท้าตัวหายากกดลงพื้น · กระดูกฟอสซิลโผล่จากดิน (ขนาดจริง)
    var props = {};
    live.slice(0, 12).forEach(function (r) {
      var k = keyOf(r);
      if (r.kind === 'tracks') { r.tracks.forEach(function (t, i) { var id = 'print:' + k + '#' + i; props[id] = 1; if (!w3.world.get(id)) { var o = Props3D.build('print'); o.scale.setScalar(1.6); w3.world.add(id, { obj: o, lng: t.lng, lat: t.lat, heading: (i * 35) % 360, minZoom: 18.5 }); } }); return; }
      // ขุดแล้ว = ศิลาปลุกชีพ (กระดูกทองลอยหมุน ลำแสง ผลึกอำพันโคจร โฮโลแกรมตัวที่ปลุกชีพ — Kelvin 25 ต.ค. "เอฟเฟกต์แปลกตาขึ้น")
      if (r.mode === 'dig' && r.calmed) { var id3 = 'relic:' + k; props[id3] = 1; if (!w3.world.get(id3)) { var rl = Props3D.build('relic', { species: r.species }); rl.scale.setScalar(1.6); w3.world.add(id3, { obj: rl, lng: r.lng, lat: r.lat, minZoom: 17.2, tick: function (dt, t, e) { e.obj.userData.spin(dt); } }); } }
      else if (r.mode === 'dig') { var id2 = 'bone:' + k; props[id2] = 1; if (!w3.world.get(id2)) { var b = Props3D.build('bone'); b.scale.setScalar(3); w3.world.add(id2, { obj: b, lng: r.lng, lat: r.lat, minZoom: 18 }); } }
      var d = w3.dinos[k]; if (!d) return;
      // ฝึกสำเร็จแล้ว = พรสายรุ้ง (วงแสงสายรุ้งหมุน ซุ้มรุ้ง หัวใจลอยขึ้น) แทนวงรอยแยก
      if (r.calmed) { var bid = 'bless:' + k; props[bid] = 1; if (!w3.world.get(bid)) { var bl = Props3D.build('blessing'); bl.scale.setScalar(Math.max(1.4, d.obj.userData.len * 0.5)); w3.world.add(bid, { obj: bl, lng: r.lng, lat: r.lat, minZoom: RIFT_Z, range: 3000, size: 2 * bl.scale.x, px: ringPx, tick: function (dt, t, e) { e.obj.userData.spin(dt); } }); } return; }
      var pid = 'portal:' + k; props[pid] = 1;
      if (!w3.world.get(pid)) { var pr = Props3D.build('portal', { common: '#35f2ff', uncommon: '#ffc94d', rare: '#b07cff' }[r.rarity] || '#35f2ff'); pr.scale.setScalar(Math.max(1.2, d.obj.userData.len * 0.45)); w3.world.add(pid, { obj: pr, lng: r.lng, lat: r.lat, minZoom: RIFT_Z, range: 3000, size: 2 * pr.scale.x, px: ringPx, tick: function (dt, t, e) { e.obj.userData.spin(dt); } }); }
    });
    w3.world.each(function (id) { if (/^(print|bone|portal|relic|bless):/.test(id) && !props[id]) w3.world.remove(id); });
    w3Zoom();
  }
  // รอยแยกร่องรอยโบราณ (สูง ~2 ม. สีตามประเภท + ป้ายสัญลักษณ์) และสถานีวิจัย (เสาสูง 4 ม. ไฟสีทีมที่ถือสถานี) ขนาดจริงบนแผนที่
  var TEAM_COL = { field: '#ffc94d', lab: '#35f2ff', museum: '#ff4fb8' };
  function w3Traces(live) {
    if (!w3Ready() || !window.Props3D) return;
    var keep = {}, st = {};
    (stn.list || []).forEach(function (x) { st[x.id] = 1; });
    live.forEach(function (x) {
      if (st[x.id] || st['t:' + x.id]) return; // ศูนย์ = เสาสัญญาณ (w3Stations) ไม่ใช่รอยแยกร่องรอย
      var id = 'trace:' + x.id; keep[id] = 1;
      if (!w3.world.get(id)) { var l = tlook(x), o = Props3D.build('trace', { color: l[0], sym: l[1] }); w3.world.add(id, { obj: o, lng: x.lng, lat: x.lat, minZoom: 17.8, heading: 180, tick: function (dt, t, e) { e.obj.userData.spin(dt); } }); }
    });
    w3.world.each(function (id) { if (/^trace:/.test(id) && !keep[id]) w3.world.remove(id); });
  }
  // เสาสัญญาณของทุกศูนย์ในรายการ (ไม่ใช่เฉพาะที่อยู่ใน 12 ร่องรอยใกล้สุด) — ไฟสีทีมที่ถือ
  function w3Stations() {
    if (!w3Ready() || !window.Props3D) return;
    var keep = {};
    stn.list.forEach(function (x) {
      var id = 'stn:' + x.id, col = x.leader ? TEAM_COL[x.leader] : '#c9d3ff', e = w3.world.get(id); keep[id] = 1;
      if (e && e.col !== col) { w3.world.remove(id); e = null; }
      if (!e) w3.world.add(id, { obj: Props3D.build('station', col), lng: x.lng, lat: x.lat, minZoom: 17, col: col, heading: 180 });
    });
    w3.world.each(function (id) { if (/^stn:/.test(id) && !keep[id]) w3.world.remove(id); });
  }
  function setDinoMood(k, m) { var d = w3.dinos[k]; if (d) Dino3D.setMood(d.obj, m); if (rf.sel === k) moodTag(); }
  function moodTag() {
    var d = rf.sel && w3.dinos[rf.sel], t = $('dt-rmood');
    t.hidden = !d; if (d) t.textContent = 'ตอนนี้: ' + MOOD_TXT[d.obj.userData.mood];
  }
  // สลับไอคอน ↔ ตัวจริงตามซูม · จุดตำแหน่งของฉัน ↔ ตัวละคร
  function w3Zoom() {
    if (!map) return;
    var z = map.getZoom(), on = w3Ready();
    document.body.classList.toggle('dt-z3d', on && !!w3.walker && z >= DinoAvatar.ME_ZOOM); // ตัวละครขยายตามซูมแล้ว (เห็นตั้งแต่ซูม 16) จึงแทนจุดตำแหน่ง
    Object.keys(rf.markers).forEach(function (k) { var d = w3.dinos[k]; rf.markers[k].getElement().classList.toggle('life', on && !!d && z >= RIFT_Z); });
    Object.keys(tr.markers).forEach(function (k) { var e = w3.world && (w3.world.get('trace:' + k) || w3.world.get('stn:' + k)); tr.markers[k].getElement().classList.toggle('life', on && !!e && z >= e.minZoom); }); // ศิลา/สถานี 3 มิติขนาดจริงแทนไอคอน
    if (typeof stnM === 'object') Object.keys(stnM).forEach(function (k) { var e = w3.world && w3.world.get('stn:' + k); stnM[k].getElement().classList.toggle('life', on && !!e && z >= e.minZoom); });
  }
  // มุมมองตัวละคร: ซูมเข้า 21 เอียงกล้อง หันตามทิศที่เดิน
  function camChar(on) {
    w3.cam = !!on; $('dt-camchar').setAttribute('aria-pressed', String(w3.cam));
    if (!map) return;
    var p = gps.last || gps.server;
    if (w3.cam && p) { setFollow(true); map.easeTo({ center: [p.lng, p.lat], zoom: 21, pitch: 70, bearing: w3.walker ? w3.walker.heading() : map.getBearing(), duration: 1200 }); }
    else if (!w3.cam && map.getPitch() > 60) map.easeTo({ zoom: 17, pitch: 45, bearing: 0, duration: 900 });
  }
  $('dt-camchar').addEventListener('click', function () { camChar(!w3.cam); });
  function w3Fix(f) {
    if (!w3.world) return;
    w3.world.player(f);
    if (w3.walker) { w3.walker.moveTo(f.lng, f.lat); $('dt-camchar').hidden = false; }
    if (w3.cam && map) map.easeTo({ center: [f.lng, f.lat], bearing: w3.walker ? w3.walker.heading() : map.getBearing(), duration: 900 });
  }

  // ท่าทางตัวละครบนแผนที่ (avatar.js emote): ฝึกไดโนได้ = ดีใจ · ลูบหัวไดโนเสาร์ = ส่งหัวใจ (เล่นต่อเมื่อปิดหน้าต่าง)
  function emote(name) { var me = name && w3.world && w3.world.get('me'); if (me && window.DinoAvatar && DinoAvatar.emote) try { DinoAvatar.emote(me.obj, name); } catch (e) {} }
  // ── หน้าฝึกไดโน: เวที 3 มิติ อารมณ์ตามจังหวะที่แตะ (ตรง = ค่อย ๆ ฝึก · พลาด = อาละวาด · สำเร็จ = เชื่อง · ไม่สำเร็จ = หนีไป) ──
  // DT-185: ฉากฝึกเต็มจอเปิด = ซ่อนแผนที่/ของประดับข้างหลัง (body.dt-training) + เอฟเฟกต์ 2 มิติที่ฉาก 3 มิติทำแทนไม่ต้องวาดซ้ำ
  function arenaOn(on) { $('dt-calm').classList.toggle('arena', !!on); document.body.classList.toggle('dt-training', !!on); }
  function inArena() { return $('dt-calm').classList.contains('arena'); }
  var calm3 = {
    // เตรียมเวทีตอนเปิดหน้าต่าง (ระหว่างรอเซิร์ฟเวอร์) — สร้าง 3 มิติตอนจังหวะเริ่มแล้วเครื่องจะสะดุดจนพลาดจังหวะแรก
    prepare: function (r) {
      if (calm3.r === r && w3.stage) return;
      calm3.stop(); calm3.r = r; $('dt-calmstage').hidden = true;
      if (!w3.on || !window.DinoWorld) return;
      calm3.wait = DinoWorld.three().then(function () {
        if (calm3.r !== r || w3.stage || !$('dt-calm').open) return;
        var ev = function (e) { if (e === 'stomp') FX.vib(8); };
        // DT-183 (Kelvin 1 พ.ย.): ฉากฝึก 3 มิติเต็มจอหลังปุ่มเกม · สร้างไม่ได้ = เวทีเล็กแบบเดิม
        if (window.DinoTrain3D) try { w3.stage = DinoTrain3D.stage($('dt-arena3d'), r.species, { mood: 'fierce', onEvent: ev, low: sv.on || (navigator.deviceMemory && navigator.deviceMemory <= 2), test: TEST }); arenaOn(true); } catch (e) { report('train3d: ' + (e && e.message)); w3.stage = null; arenaOn(false); }
        if (!w3.stage) { $('dt-calmstage').hidden = false; w3.stage = Dino3D.viewer($('dt-calm3d'), r.species, { mood: 'fierce', onEvent: ev }); }
        $('dt-calmmood').textContent = MOOD_TXT.fierce;
        if (calm3.pend) { calm3.pend = false; calm3.mood('fierce'); }
      }).catch(function () {});
    },
    // DT-183: จังหวะแรกเริ่มหลังฉาก 3 มิติสร้างเสร็จ + วาดแล้ว 2 เฟรม (สร้างระหว่างเล่น = เครื่องสะดุด แตะตรงแต่นับว่าช้า) · รอไม่เกิน ms
    ready: function (ms) {
      var w = calm3.wait; if (!w) return Promise.resolve();
      return Promise.race([w.then(function () { return new Promise(function (ok) { requestAnimationFrame(function () { requestAnimationFrame(function () { ok(); }); }); }); }), new Promise(function (ok) { setTimeout(ok, ms); })]);
    },
    start: function (r) {
      calm3.prepare(r); calm3.hits = 0; clearTimeout(calm3.t); if (TEST) window.__dtMoods = [];
      if (w3.stage) calm3.mood('fierce'); else calm3.pend = true;
      mus.calmStart();
    },
    mood: function (m) { if (TEST) (window.__dtMoods = window.__dtMoods || []).push(m); if (w3.stage) w3.stage.mood(m); if (calm3.r) setDinoMood(keyOf(calm3.r), m); $('dt-calmmood').textContent = MOOD_TXT[m]; },
    beat: function () { if (w3.stage && w3.stage.beat) w3.stage.beat(); },
    phase: function (k, n, c) { if (w3.stage && w3.stage.phase) w3.stage.phase(k, n, c); },
    clear: function (k) { if (w3.stage && w3.stage.clear) w3.stage.clear(k); },
    hit: function (beats, perfect, combo) { if (w3.stage && w3.stage.hit) w3.stage.hit(perfect, combo); mus.hit(beats); calm3.hits++; clearTimeout(calm3.t); if (calm3.hits >= Math.max(2, Math.ceil(beats * 0.25))) calm3.mood('calming'); },
    miss: function (beats) { if (w3.stage && w3.stage.miss) w3.stage.miss(); mus.miss(); clearTimeout(calm3.t); calm3.mood('rampage'); FX.shake($('dt-calmstage')); calm3.t = setTimeout(function () { calm3.mood(calm3.hits >= Math.max(2, Math.ceil(beats * 0.25)) ? 'calming' : 'fierce'); }, 1200); },
    end: function (win) { mus.end(win); emote(win ? 'cheer' : null); clearTimeout(calm3.t); if (win) { calm3.mood('tame'); if (w3.stage) (w3.stage.win || w3.stage.pet)(); } else { if (w3.stage) (w3.stage.lose || w3.stage.flee)(); $('dt-calmmood').textContent = '💨 หนีไปแล้ว'; if (calm3.r) setDinoMood(keyOf(calm3.r), 'fierce'); } },
    stop: function () { mus.stop(); clearTimeout(calm3.t); calm3.pend = false; calm3.wait = null; if (w3.stage) w3.stage.stop(); w3.stage = null; calm3.r = null; arenaOn(false); }
  };

  // ── สวนไดโน: แตะตัวที่บันทึกแล้ว = ดูตัว 3 มิติ ลูบหัว (เชื่องอ้อน) ดูอารมณ์อื่น ๆ และเลือกเป็นคู่หู ──
  function openPet(sp) {
    var dlg = $('dt-pet'); $('dt-pettitle').textContent = sp.name_th; $('dt-petmsg').textContent = '';
    $('dt-petinfo').textContent = (sp.length_m ? 'ยาว ≈ ' + sp.length_m + ' ม. · ' : '') + 'บนแผนที่จะเห็นตัวขนาดเท่าของจริง';
    rideUi(sp.id);
    bondUi(sp.id); $('dt-playbtn').setAttribute('data-sp', sp.id);
    var isBuddy = w3.avatar && w3.avatar.buddy === sp.id; $('dt-buddybtn').textContent = isBuddy ? '✓ เดินข้างฉันอยู่ (แตะเพื่อเลิก)' : '🐾 ให้เดินข้างฉันบนแผนที่'; $('dt-buddybtn').setAttribute('data-sp', sp.id);
    var mm = $('dt-petmoods'); mm.textContent = '';
    Object.keys(MOOD_TXT).forEach(function (m) { var b = mm.appendChild(el('button', 'dt-chipbtn' + (m === 'tame' ? ' on' : ''), MOOD_TXT[m])); b.type = 'button'; b.setAttribute('data-mood', m);
      b.addEventListener('click', function () { if (w3.pet) w3.pet.mood(m); $('dt-petmood').textContent = MOOD_TXT[m]; Array.prototype.forEach.call(mm.children, function (x) { x.classList.toggle('on', x === b); }); }); });
    if (!dlg.open) dlg.showModal();
    if (w3.pet) { w3.pet.stop(); w3.pet = null; }
    DinoWorld.three().then(function () {
      if (!dlg.open) return;
      w3.pet = Dino3D.viewer($('dt-pet3d'), sp.id, { mood: 'tame', petable: true, face: w3.avatar && w3.avatar.buddy === sp.id ? 'buddy' : undefined, onPet: function () { bondAct(sp.id, 'pet'); FX.sfx('gift'); FX.vib(15); emote('love'); if (MU) MU.stinger('sparkle'); $('dt-petmood').textContent = MOOD_TXT.tame; Array.prototype.forEach.call(mm.children, function (x) { x.classList.toggle('on', x.getAttribute('data-mood') === 'tame'); }); } });
      $('dt-petmood').textContent = MOOD_TXT.tame; if (w3.bonds) w3.pet.aura(bondLv(sp.id));
      if (TEST) window.__dtPet = w3.pet;
    }).catch(function () { $('dt-petmsg').textContent = 'โหลดภาพ 3 มิติไม่ได้ ลองใหม่เมื่อมีอินเทอร์เน็ต'; });
  }
  function bondUi(id) {
    var box = $('dt-bond'); box.hidden = !w3.bonds; if (!w3.bonds) return;
    var b = bondOf(id), span = b.next ? b.next - b.prev : 1;
    $('dt-bondlv').textContent = '💞 ความผูกพัน เลเวล ' + b.level;
    $('dt-bondpts').textContent = b.next ? b.pts + '/' + b.next : 'สูงสุดแล้ว';
    $('dt-bondfill').style.width = Math.round((b.next ? (b.pts - b.prev) / span : 1) * 100) + '%';
    $('dt-bondpet').textContent = b.pet ? '✅ ลูบหัวแล้ววันนี้' : '🤚 ยังไม่ได้ลูบหัววันนี้';
    $('dt-bondplay').textContent = b.play ? '✅ เล่นด้วยแล้ววันนี้' : '🎾 ยังไม่ได้เล่นด้วยวันนี้';
    $('dt-bondpet').classList.toggle('ok', !!b.pet); $('dt-bondplay').classList.toggle('ok', !!b.play);
  }
  // ลูบหัว/เล่นด้วย: วันละครั้งต่อสายพันธุ์ (เซิร์ฟเวอร์ตัดสิน) · ได้แต้ม = ลอยข้อความ · เลเวลขึ้น = ป้ายฉลอง + ออร่าใหม่ทั้งเวทีและบนแผนที่
  var bondBusy = {};
  function bondAct(id, act) {
    if (!w3.bonds || bondOf(id)[act] || bondBusy[id + act]) return;
    bondBusy[id + act] = 1;
    token().then(function (t) { return api('/v1/me/bond', t, { species: id, act: act }); }).then(function (j) {
      w3.bonds[id] = j.bond; w3.today = bkkToday(); bondUi(id);
      if (j.gained) FX.float($(act === 'pet' ? 'dt-bondpet' : 'dt-bondplay'), '💞 +1');
      if (j.up) { FX.banner('💞 ความผูกพัน เลเวล ' + j.bond.level + '!', 'ออร่ารอบตัวใหญ่ขึ้นแล้ว', '#ff8ad0', 2200); FX.confetti(60); FX.sfx('victory'); }
      if (w3.pet) w3.pet.aura(j.bond.level);
      if (w3.buddy && w3.buddy.id === id) Dino3D.aura(w3.buddy.obj, j.bond.level);
    }).catch(function () {}).then(function () { delete bondBusy[id + act]; });
  }
  $('dt-playbtn').addEventListener('click', function () {
    var id = $('dt-playbtn').getAttribute('data-sp'); if (w3.pet) w3.pet.play(); FX.sfx('gift'); FX.vib(20); emote('cheer'); if (MU) MU.stinger('sparkle');
    $('dt-petmood').textContent = MOOD_TXT.tame; bondAct(id, 'play');
  });
  function closePet() { if (w3.pet) { w3.pet.stop(); w3.pet = null; } if ($('dt-pet').open) $('dt-pet').close(); }
  $('dt-petclose').addEventListener('click', closePet);
  $('dt-pet').addEventListener('close', function () { if (w3.pet) { w3.pet.stop(); w3.pet = null; } });
  $('dt-buddybtn').addEventListener('click', function () {
    var id = $('dt-buddybtn').getAttribute('data-sp'), cur = DinoAvatar.clean(w3.avatar || {}, w3.id), was = w3.avatar && w3.avatar.buddy;
    withRide(cur); cur.buddy = was === id ? null : id;
    saveAvatar(cur).then(function () { $('dt-petmsg').textContent = cur.buddy ? 'คู่หูจะเดินข้างคุณบนแผนที่ ซูมเข้าใกล้ ๆ เพื่อดู (กด 🧍)' : 'เลิกเดินข้างแล้ว'; $('dt-buddybtn').textContent = cur.buddy ? '✓ เดินข้างฉันอยู่ (แตะเพื่อเลิก)' : '🐾 ให้เดินข้างฉันบนแผนที่'; if (cur.buddy) FX.celebrate($('dt-buddybtn'), '🐾'); rideUi(id); })
      .catch(function (e) { $('dt-petmsg').textContent = e.code === 'buddy_not_caught' ? 'ต้องมีตัวนี้ในสวนไดโนก่อน' : 'บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง'; });
  });
  // เดินข้าง / ขี่: เลือกได้เมื่อตัวนี้เป็นคู่หู · จำในเครื่อง (dino_ride) + ส่งไปกับตัวละคร (ride) ให้เพื่อน/คนแถวนี้เห็นท่าขี่
  function rideUi(id) {
    var on = !!(w3.avatar && w3.avatar.buddy === id), r = rideOn(), box = $('dt-ridepick'); box.hidden = !on;
    Array.prototype.forEach.call(box.children, function (b) { var is = (b.getAttribute('data-ride') === '1') === r; b.classList.toggle('on', is); b.setAttribute('aria-pressed', String(is)); });
  }
  // เซิร์ฟเวอร์ส่ง ride มากับตัวละคร (null ได้) = รุ่นที่รู้จักท่าขี่ → ส่งกลับไปด้วย · รุ่นก่อน = จำในเครื่องอย่างเดียว (ส่งไปจะได้ 400)
  function withRide(cur) { if (w3.avatar && 'ride' in w3.avatar) cur.ride = w3.avatar.ride || null; return cur; }
  Array.prototype.forEach.call($('dt-ridepick').children, function (b) {
    b.addEventListener('click', function () {
      var r = b.getAttribute('data-ride') === '1', id = w3.avatar && w3.avatar.buddy, srv = !!(w3.avatar && 'ride' in w3.avatar);
      try { localStorage.setItem('dino_ride', r ? '1' : '0'); } catch (e) {}
      if (srv) w3.avatar.ride = r ? '1' : null;
      w3Buddy(); rideUi(id); $('dt-petmsg').textContent = r ? 'ขึ้นขี่แล้ว! ซูมเข้าใกล้ ๆ เพื่อดู (กด 🧍)' : 'คู่หูเดินข้างคุณแล้ว'; if (r) FX.celebrate(b, '🏇');
      if (srv) { var cur = withRide(DinoAvatar.clean(w3.avatar, w3.id)); cur.buddy = id || null; saveAvatar(cur).catch(function () {}); }
    });
  });
  function saveAvatar(cfg) {
    return token().then(function (t) { return api('/v1/me/avatar', t, cfg); }).then(function (j) { w3.avatar = j.avatar; w3Avatar(); return j; });
  }

  // ── สร้างตัวละคร (ช/ญ เลือกทรงผม สีผิว เสื้อ กางเกง/กระโปรง รองเท้า อุปกรณ์ สีนีออน) ──
  var AV_LABEL = { body: 'เพศ', skin: 'สีผิว', hair: 'ทรงผม', hairColor: 'สีผม', top: 'เสื้อ', topColor: 'สีเสื้อ', bottom: 'ท่อนล่าง', bottomColor: 'สีท่อนล่าง', shoes: 'รองเท้า', gear: 'อุปกรณ์', neon: 'สีนีออน' };
  function avatarUI() {
    var box2 = $('dt-avopts'), O = DinoAvatar.OPTS, TH = DinoAvatar.TH; box2.textContent = '';
    Object.keys(O).forEach(function (k) {
      var row = box2.appendChild(el('div', 'dt-avrow')); row.appendChild(el('span', 'l', AV_LABEL[k] || k));
      var opts = row.appendChild(el('div', 'o'));
      O[k].forEach(function (v) {
        var color = v.charAt(0) === '#', b = opts.appendChild(el('button', color ? 'sw' : 'dt-chipbtn', color ? '' : (TH[k] && TH[k][v]) || v));
        b.type = 'button'; b.setAttribute('data-k', k); b.setAttribute('data-v', v); b.setAttribute('aria-pressed', String(w3.cfg[k] === v));
        if (color) { b.style.background = v; b.setAttribute('aria-label', (AV_LABEL[k] || k) + ' ' + v); }
        b.addEventListener('click', function () { w3.cfg[k] = v; if (k === 'body' && v === 'm' && w3.cfg.bottom === 'skirt') w3.cfg.bottom = 'pants'; avatarUI(); if (w3.preview) w3.preview.set(w3.cfg); FX.sfx('tap'); });
      });
    });
  }
  function openAvatar() {
    var dlg = $('dt-avatar'); $('dt-avatarmsg').textContent = '';
    w3.cfg = DinoAvatar.clean(w3.avatar || {}, w3.id); avatarUI();
    if (!dlg.open) dlg.showModal();
    DinoWorld.three().then(function () {
      if (!dlg.open) return;
      if (w3.preview) w3.preview.stop();
      w3.preview = DinoAvatar.preview($('dt-avatar3d'), w3.cfg, w3.id);
      if (TEST) window.__dtAvatar = { preview: w3.preview, cfg: function () { return w3.cfg; } };
    }).catch(function () { $('dt-avatarmsg').textContent = 'โหลดภาพ 3 มิติไม่ได้ ลองใหม่เมื่อมีอินเทอร์เน็ต'; });
  }
  function closeAvatar() { if (w3.preview) { w3.preview.stop(); w3.preview = null; } if ($('dt-avatar').open) $('dt-avatar').close(); }
  $('dt-avatarbtn').addEventListener('click', openAvatar);
  $('dt-avatarclose').addEventListener('click', closeAvatar);
  $('dt-avatar').addEventListener('close', function () { if (w3.preview) { w3.preview.stop(); w3.preview = null; } });
  $('dt-avatarrand').addEventListener('click', function () { w3.cfg = DinoAvatar.defaults(String(Math.random())); avatarUI(); if (w3.preview) w3.preview.set(w3.cfg); });
  $('dt-avatarsave').addEventListener('click', function () {
    var cfg = withRide(Object.assign({}, w3.cfg, { buddy: (w3.avatar && w3.avatar.buddy) || null }));
    $('dt-avatarmsg').textContent = 'กำลังบันทึก…';
    saveAvatar(cfg).then(function () { $('dt-avatarmsg').textContent = 'บันทึกแล้ว ตัวละครเดินบนแผนที่ (ซูมเข้าใกล้ ๆ หรือกด 🧍)'; FX.celebrate($('dt-avatarsave'), '✨'); })
      .catch(function (e) { $('dt-avatarmsg').textContent = ERR[e.code] || 'บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง'; });
  });

  // ── นำทางเดินเท้า: เปิด Google Maps / Apple Maps พร้อมพิกัดจุดหมาย (ลิงก์เท่านั้น ไม่เรียก API ของ Google) ──
  var IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function openNav(name, at) {
    var ll = at.lat.toFixed(6) + ',' + at.lng.toFixed(6), p = gps.last || gps.server;
    $('dt-navto').textContent = name + (p ? ' · ห่าง ' + Math.round(dist(p, at)) + ' ม.' : '');
    $('dt-navgoogle').href = 'https://www.google.com/maps/dir/?api=1&destination=' + ll + '&travelmode=walking';
    $('dt-navapple').href = 'https://maps.apple.com/?daddr=' + ll + '&dirflg=w';
    var opts = $('dt-navgoogle').parentNode; if (IOS) opts.insertBefore($('dt-navapple'), $('dt-navgoogle')); else opts.insertBefore($('dt-navgoogle'), $('dt-navapple'));
    if (!$('dt-navdlg').open) $('dt-navdlg').showModal();
  }
  $('dt-navclose').addEventListener('click', function () { $('dt-navdlg').close(); });
  [$('dt-navgoogle'), $('dt-navapple')].forEach(function (a) { a.addEventListener('click', function () { setTimeout(function () { if ($('dt-navdlg').open) $('dt-navdlg').close(); }, 300); }); });
  // ── P14 ค่ายเกม AaiixZ: ร้านพาร์ตเนอร์บนแผนที่ + วันไดโน (DT-140…145) · คูปองเซิร์ฟเวอร์ส่งเฉพาะผู้ใหญ่ (เด็กเห็นแค่จุดในเกม) ──
  var shp = { list: [], days: [], m: {}, at: 0 };
  var TIER = { dig: '⛏️ จุดขุด', rift: '🌀 รอยแยก', center: '🛰️ ศูนย์ไดโนเสาร์' };
  function refreshShops() {
    var p = gps.last || gps.server; if (!loggedIn || !consentOk || !p || Date.now() - shp.at < 55000) return;
    shp.at = Date.now(); var q = '?lat=' + p.lat.toFixed(5) + '&lng=' + p.lng.toFixed(5);
    token().then(function (t) { return Promise.all([api('/v1/partners' + q, t), api('/v1/dinodays' + q, t)]); }).then(function (r) {
      shp.list = r[0].partners || []; shp.days = r[1].days || []; keepNames(shp.list); drawShops(); drawDays(); // shop names = proper nouns (never word-swapped in English/Lao)
    }).catch(function () { shp.at = 0; });
  }
  setInterval(refreshShops, 15000);
  function shopCard(x) {
    var d = el('div', 'dt-shopcard'); d.appendChild(el('b', '', '🏪 ' + x.name)); d.appendChild(el('small', '', TIER[x.tier] + ' · ' + x.dist_m + ' ม.'));
    if (x.tier !== 'dig' && x.rare_from != null) d.appendChild(el('small', '', (x.rare_now ? '✨ ตอนนี้ชั่วโมงตัวหายาก!' : '✨ ชั่วโมงตัวหายาก') + ' ' + x.rare_from + ':00–' + x.rare_to + ':00'));
    if (x.raid_hours && x.raid_hours.length) d.appendChild(el('small', '', '🦖 รอยแยกใหญ่ ' + x.raid_hours.map(function (h) { return h + ':00'; }).join(' · ')));
    if (x.photo) d.appendChild(el('small', '', '📸 จุดถ่ายรูปไดโนเสาร์ 3D (กด 📷 AR)'));
    if (x.coupon) d.appendChild(el('p', 'cp', '🎟 ' + x.coupon));
    var b = el('button', 'dt-chipbtn', '🧭 นำทาง'); b.type = 'button'; b.addEventListener('click', function () { openNav(x.name, x); }); d.appendChild(b);
    return d;
  }
  function drawShops() {
    if (!map || !window.maplibregl) return;
    var keep = {};
    shp.list.forEach(function (x) {
      keep[x.id] = 1; var m = shp.m[x.id];
      if (!m) {
        var e = el('button', 'dt-shop-m t-' + x.tier); e.type = 'button'; e.setAttribute('aria-label', 'ร้านพาร์ตเนอร์ ' + x.name);
        e.appendChild(el('span', 'ic', x.tier === 'dig' ? '⛏️' : x.tier === 'center' ? '🛰️' : '🌀')); e.appendChild(el('span', 'n', x.name));
        m = shp.m[x.id] = new maplibregl.Marker({ element: e, anchor: 'bottom' }).setLngLat([x.lng, x.lat]).addTo(map);
        e.addEventListener('click', function (ev) { ev.stopPropagation(); var cur = shp.list.filter(function (y) { return y.id === x.id; })[0] || x; new maplibregl.Popup({ offset: 28, maxWidth: '260px' }).setLngLat([cur.lng, cur.lat]).setDOMContent(shopCard(cur)).addTo(map); });
      }
      m.getElement().classList.toggle('rare', !!x.rare_now);
    });
    Object.keys(shp.m).forEach(function (id) { if (!keep[id]) { shp.m[id].remove(); delete shp.m[id]; } });
    window.__dtShops = shp.list; // เทสต์อ่าน
  }
  function circle(d) { var pts = [], k = Math.cos(d.lat * Math.PI / 180); for (var i = 0; i <= 48; i++) { var a = i / 48 * 2 * Math.PI; pts.push([d.lng + Math.sin(a) * d.radius_m / (111320 * k), d.lat + Math.cos(a) * d.radius_m / 111320]); } return pts; }
  function drawDays() {
    var live = shp.days.filter(function (d) { return d.live; }), here = live.filter(function (d) { return d.inside; })[0] || live[0] || shp.days[0], box = $('dt-dinoday');
    box.hidden = !here;
    if (here) {
      var t = function (ms) { return new Date(ms).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }); };
      box.textContent = '🦖 วันไดโน: ' + here.name + ' · ตัวหายากเจอบ่อยขึ้น ×' + here.rare_mult + (here.rift_mult > 1 ? ' · รอยแยกเปิดถี่ขึ้น ×' + here.rift_mult : '') + ' · ' + (here.live ? 'ถึง ' + t(here.ends_at) + (here.inside ? ' · คุณอยู่ในพื้นที่!' : '') : 'เริ่ม ' + t(here.starts_at)) + ' · เล่นแล้วระวังรถ 🚗'; // #dino-next ข้อ 2: ป้ายมี "เล่นแล้วระวังรถ"
      box.classList.toggle('live', !!here.live);
    }
    if (!map || !map.getStyle || !map.isStyleLoaded()) return;
    var fc = { type: 'FeatureCollection', features: shp.days.map(function (d) { return { type: 'Feature', properties: { live: d.live ? 1 : 0 }, geometry: { type: 'Polygon', coordinates: [circle(d)] } }; }) };
    if (map.getSource('dt-dinoday')) map.getSource('dt-dinoday').setData(fc);
    else {
      map.addSource('dt-dinoday', { type: 'geojson', data: fc });
      map.addLayer({ id: 'dt-dinoday-fill', type: 'fill', source: 'dt-dinoday', paint: { 'fill-color': '#ff4fb8', 'fill-opacity': ['case', ['==', ['get', 'live'], 1], 0.12, 0.05] } });
      map.addLayer({ id: 'dt-dinoday-line', type: 'line', source: 'dt-dinoday', paint: { 'line-color': '#ff4fb8', 'line-width': 2, 'line-dasharray': [2, 1.5] } });
    }
  }
  // ── 📷 AR กล้อง (P12a · ar.js): ส่งของรอบตัวที่หน้านี้รู้อยู่แล้วให้ AR — ไม่มีคำขอใหม่ไปเซิร์ฟเวอร์ ภาพกล้องไม่ออกจากเครื่อง ──
  var RAR_COL = { common: '#35f2ff', uncommon: '#ffc94d', rare: '#b07cff' };
  function arItems() {
    var out = [], st0 = {};
    (stn.list || []).forEach(function (x) { st0[x.id] = 1; out.push({ id: 'stn:' + x.id, kind: 'station', name: 'ศูนย์ ' + x.name, lat: x.lat, lng: x.lng, color: x.leader ? TEAM_COL[x.leader] : '#c9d3ff' }); });
    rf.list.forEach(function (r) {
      if (r.kind === 'tracks' || r.mode === 'dig' || left(r) <= 0) return;
      out.push({ id: 'rift:' + keyOf(r), kind: 'dino', species: r.species, len: lenOf(r.species), name: nameOf(r), lat: r.lat, lng: r.lng, mood: r.calmed ? 'tame' : 'fierce', color: RAR_COL[r.rarity] || '#35f2ff' });
    });
    tr.list.forEach(function (x) { if (st0[x.id] || st0['t:' + x.id]) return; var l = tlook(x); out.push({ id: 'trace:' + x.id, kind: 'trace', name: x.name, lat: x.lat, lng: x.lng, color: l[0], sym: l[1] }); });
    (nb.list || []).forEach(function (p) { out.push({ id: p.id, kind: 'player', name: p.friend ? p.name : 'แทร็กเกอร์แถวนี้', lat: p.lat, lng: p.lng, cfg: window.DinoAvatar ? DinoAvatar.clean(p.avatar || {}, p.key) : p.avatar, seed: p.key }); });
    return out;
  }
  function openAR(focus) {
    if (!window.DinoAR) return;
    var b = w3.avatar && w3.avatar.buddy;
    DinoAR.open({
      fix: function () { return gps.last || gps.server; }, items: arItems, focus: focus || null, saver: sv.on,
      buddy: b && rf.species[b] ? { id: b, len: lenOf(b) } : null,
      me: w3.id && window.DinoAvatar ? { cfg: DinoAvatar.clean(w3.avatar || {}, w3.id), seed: w3.id } : null
    });
  }
  $('dt-arbtn').addEventListener('click', function () { openAR(null); });
  $('dt-rar').addEventListener('click', function () { if (rf.sel) openAR('rift:' + rf.sel); });

  // ── โหมด DEV (แอดมินเท่านั้น · Kelvin 26 ต.ค. "ทำโหมด DEV ให้ admin ทดสอบเกมแต่ละด่านโดยไม่ต้องออกไปข้างนอก") ──
  // ตำแหน่งจำลองส่งเป็น { dev: true } → เซิร์ฟเวอร์รับเฉพาะ ADMIN_IDS · ไม่ตรวจวาร์ป/ความเร็ว · ไม่นับเข้าแผนที่ความร้อน คนเข้าร้าน "คนแถวนี้"
  // แตะแผนที่ = วาร์ป · ปุ่มไปรอยแยก/ขุด/รอยเท้า/ร่องรอย/ศูนย์ที่ใกล้สุด · เมืองตัวอย่าง · เดินทีละ 20 ม. (นับเป็นเดินให้ทดสอบไข่/ภารกิจ) · เริ่มการสอนใหม่
  var dv = { on: false, real: null, at: null };
  function devMsg(t) { $('dt-devmsg').textContent = t || ''; }
  function devOn() {
    dv.on = true; dv.real = gps.last; devFold(false); document.body.classList.add('dt-devon'); $('dt-dev').hidden = false; $('dt-devbtn').setAttribute('aria-pressed', 'true');
    try { sessionStorage.setItem('dino_dev', '1'); } catch (e) {}
    stat('dt-gps', '🛠 DEV ตำแหน่งจำลอง', 'warn'); devMsg('แตะแผนที่หรือกดปุ่มเพื่อไปที่ใดก็ได้');
  }
  function devOff() {
    dv.on = false; document.body.classList.remove('dt-devon'); $('dt-dev').hidden = true; $('dt-devbtn').setAttribute('aria-pressed', 'false');
    try { sessionStorage.removeItem('dino_dev'); } catch (e) {}
    if (dv.real) { gps.last = dv.real; drawMe(dv.real); sendPos(dv.real, true); stat('dt-gps', 'กลับมาใช้ GPS จริง', 'ok'); } else if (gps.watch == null) gpsAsk();
  }
  function devGo(lat, lng, walk) {
    if (!dv.on) return;
    var f = { lat: lat, lng: lng, acc: 5 }; dv.at = f; gps.last = f; drawMe(f); setFollow(true);
    if (map) try { map.easeTo({ center: [lng, lat], duration: 600 }); } catch (e) {}
    devMsg('ไปที่ ' + lat.toFixed(5) + ', ' + lng.toFixed(5));
    if ((window.innerWidth || 384) < 700 && !walk) devFold(true); // จอมือถือ: พับแผงให้เห็นการ์ดรอยแยก (▴ เปิดอีกครั้ง)
    return sendPos(f, true, { dev: true, dev_walk: !!walk });
  }
  function devNear(list, ok) { var p = gps.last, best = null, bd = 1e12; (list || []).forEach(function (x) { if (!ok(x)) return; var d = p ? dist(p, x) : 0; if (d < bd) { bd = d; best = x; } }); return best; }
  // ไปยืนห่างของ 4 ม. (อยู่ในระยะฝึก/สแกน/ประจำการ)
  function devBeside(x) { return devGo(x.lat - 4 / 111320, x.lng, false); }
  var DEV_GO = {
    rift: function () { return devNear(rf.list, function (r) { return r.kind !== 'tracks' && r.mode !== 'dig' && !r.calmed && left(r) > 0 && !(dv.last && keyOf(r) === dv.last); }); },
    dig: function () { return devNear(rf.list, function (r) { return r.mode === 'dig' && left(r) > 0; }); },
    tracks: function () { var r = devNear(rf.list, function (r) { return r.kind === 'tracks'; }); return r && r.tracks && r.tracks[0] ? { lat: r.tracks[0].lat, lng: r.tracks[0].lng, k: keyOf(r) } : null; },
    trace: function () { return devNear(tr.list, function () { return true; }); },
    station: function () { return devNear(stn.list, function () { return true; }); }
  };
  $('dt-devbtn').addEventListener('click', function () { if (dv.on) devOff(); else devOn(); });
  function devFold(on) { $('dt-devbody').hidden = on; $('dt-devmin').textContent = on ? '▴' : '▾'; }
  $('dt-devmin').addEventListener('click', function () { devFold(!$('dt-devbody').hidden); });
  $('dt-devoff').addEventListener('click', devOff);
  Array.prototype.forEach.call(document.querySelectorAll('#dt-dev [data-go]'), function (b) {
    b.addEventListener('click', function () {
      var k = b.getAttribute('data-go'), x = DEV_GO[k]();
      if (!x) { devMsg('ไม่มีในรายการรอบตัว · วาร์ปไปเมืองอื่นหรือแตะแผนที่ใกล้ ๆ ก่อน'); return; }
      if (k === 'rift') dv.last = keyOf(x);
      Promise.resolve(k === 'tracks' ? devGo(x.lat, x.lng, false) : devBeside(x)).then(function () {
        if ((k === 'rift' || k === 'dig') && x.lat) setTimeout(function () { try { selectRift(keyOf(x)); } catch (e) {} }, 600);
      });
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('#dt-dev [data-place]'), function (b) { b.addEventListener('click', function () { var c = b.getAttribute('data-place').split(','); devGo(+c[0], +c[1], false); }); });
  Array.prototype.forEach.call(document.querySelectorAll('#dt-dev [data-step]'), function (b) {
    b.addEventListener('click', function () {
      var p = dv.at || gps.last; if (!p) { devMsg('วาร์ปไปที่ใดที่หนึ่งก่อน'); return; }
      var a = +b.getAttribute('data-step') * Math.PI / 180, m = 20;
      devGo(p.lat + Math.cos(a) * m / 111320, p.lng + Math.sin(a) * m / (111320 * Math.cos(p.lat * Math.PI / 180)), true);
    });
  });
  $('dt-devtut').addEventListener('click', function () {
    token().then(function (t) { return api('/v1/dev/tutorial', t, {}); }).then(function () {
      devMsg('เริ่มการสอนใหม่แล้ว · ตัวแรกจะโผล่ข้างตำแหน่งจำลอง'); refreshProgress().then(function () { if (gps.last) sendPos(gps.last, true, dv.on ? { dev: true } : null); refreshRifts(true); });
    }).catch(function (e) { devMsg('ไม่สำเร็จ: ' + (e.code || e.message)); });
  });
  // ฉากตัวอย่างด่าน (Kelvin 26 ต.ค. "ทำโหมด dev เพื่อดูฉากตัวอย่างด่านต่างๆในเกม"): เปิดหน้าจอจริงของด่านกับสายพันธุ์ที่เลือก ไม่ต้องอยู่ที่จุด ไม่บันทึกลงบัญชี
  function devSpecies() {
    var s0 = $('dt-devsp'); if (s0.options.length || !rf.order.length) return;
    var R0 = { common: 'ทั่วไป', uncommon: 'ไม่บ่อย', rare: 'หายาก' };
    rf.order.forEach(function (sp) { var o = document.createElement('option'); o.value = sp.id; o.textContent = (sp.name_th || sp.id) + ' · ' + (R0[sp.rarity] || sp.rarity || ''); s0.appendChild(o); });
  }
  function devPreview(mode) {
    var id = $('dt-devsp').value; if (!id) { devMsg('รอโหลดรายชื่อสายพันธุ์…'); return; }
    var sp = rf.species[id] || {}, p = gps.last || { lat: 13.7563, lng: 100.5018 }, k = 'pv:' + mode + ':' + id, now = Date.now() + rf.offset;
    dv.pv = dv.pv || {};
    dv.pv[k] = { id: k, species: id, rarity: sp.rarity || 'common', mode: mode, lat: p.lat, lng: p.lng, opens_at: now, closes_at: now + 3600e3, attempts_left: 99, biome: 'g', preview: true };
    devFold(true); rf.busy = false; selectRift(k); startCalm();
    devMsg('ฉากตัวอย่าง: ' + (sp.name_th || id) + ' · ผลไม่เข้าสวนไดโน');
  }
  var DEV_PV = {
    calm: function () { devPreview('calm'); },
    dig: function () { devPreview('dig'); },
    hatch: function () { var id = $('dt-devsp').value; if (id) hatched([{ species: id, km: 2, at: Date.now() }]); },
    level: function () { var p = pg.p || { level: 1, xp: 0, title: '', prev: 0, next: 100 }; gotProgress({ level: p.level, xp: p.xp, title: p.title, prev: p.prev, next: p.next, up: [{ level: p.level + 1, title: p.title, items: { food_plant: 1, food_meat: 1 } }] }); },
    raid: function () {
      // รอยแยกยักษ์: ห้องของตัวเอง + บอท 3 คน · จังหวะ/ตัดสินจริงผ่าน WebSocket · ไม่เข้าสวนไดโน ไม่ได้อำพัน · เล่นซ้ำได้
      var d = $('dt-raid'), id = $('dt-devsp').value;
      devFold(true); $('dt-raidtap').hidden = true; $('dt-raidbar').style.width = '0'; raidMsg('กำลังเปิดฉากตัวอย่าง…'); if (!d.open) d.showModal(); FX.sfx('portal');
      token().then(function (t) { return api('/v1/dev/preview/raid', t, { species: id }); }).then(function (j) {
        var sp = rf.species[j.raid.species] || {};
        $('dt-raidtitle').textContent = 'รอยแยกใหญ่: ' + (sp.name_th || j.raid.species); $('dt-raidart').innerHTML = alive(ART.sprite(j.raid.species));
        raidMsg('ฉากตัวอย่าง: มีบอท 3 คนช่วยแตะ · ผลไม่เข้าสวนไดโน · กดเริ่มได้เลย');
        rd.raid = j.raid; raidState(j); connectRaid(j.raid.id, j.ticket);
      }).catch(function (e) { raidMsg(calmErr(e)); });
    },
    demo: function () { if (window.DinoGames && DinoGames.practice) DinoGames.practice({ art: ART.sprite($('dt-devsp').value || 'minimocursor', 'alive') }); },
    ar: function () {
      if (!window.DinoAR) return; var id = $('dt-devsp').value, p = gps.last || { lat: 13.7563, lng: 100.5018 }, items = [];
      // ไดโนเสาร์ตัวอย่างรอบตัว 4 ทิศ (ตัวที่เลือก + อีก 3 ตัว) · ไม่ต้องมีรอยแยกจริง
      [id].concat(rf.order.slice(0, 3).map(function (x) { return x.id; })).forEach(function (sid, i) {
        var a = i * Math.PI / 2, d = 12 + i * 6; items.push({ id: 'pv:' + i, kind: 'dino', species: sid, len: lenOf(sid), name: (rf.species[sid] || {}).name_th || sid, lat: p.lat + Math.cos(a) * d / 111320, lng: p.lng + Math.sin(a) * d / (111320 * Math.cos(p.lat * Math.PI / 180)), mood: i % 2 ? 'tame' : 'fierce', color: '#35f2ff' });
      });
      DinoAR.open({ fix: function () { return p; }, items: function () { return items; }, buddy: { id: id, len: lenOf(id) }, saver: sv.on });
    }
  };
  Array.prototype.forEach.call(document.querySelectorAll('#dt-dev [data-pv]'), function (b) { b.addEventListener('click', function () { devSpecies(); DEV_PV[b.getAttribute('data-pv')](); }); });
  $('dt-devbtn').addEventListener('click', devSpecies);
  try { if (sessionStorage.getItem('dino_dev') === '1') setTimeout(function () { if (!$('dt-devbtn').hidden) devOn(); }, 3000); } catch (e) {}

  $('dt-rnav').addEventListener('click', function () { var r = rf.sel && byId(rf.sel); if (!r) return; openNav(nameOf(r), r.kind === 'tracks' ? r.tracks[r.tracks.length - 1] : r); });
  $('dt-tnav').addEventListener('click', function () { var x = tr.list.filter(function (y) { return y.id === tr.sel; })[0]; if (x) openNav(x.name, x); });

  // ── P8 ระบบจาก AaiixZ (Kelvin 24 ต.ค. "ดูระบบ aaiixz แล้วดึง feature ต่าง ๆ มาใช้") — DT-80…87 ──
  var pg = { p: null, tut: 9, kids: false, sent: {} };
  var keep = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }, del: function (k) { try { localStorage.removeItem(k); } catch (e) {} } };
  // ลิงก์ชวน + แหล่งที่มา (utm): จำไว้ในเครื่องก่อนล็อกอิน (ข้ามหน้า Google ได้) แล้วลบออกจากที่อยู่เว็บ
  (function () {
    try {
      var u = new URL(location.href), q = u.searchParams, ref = (q.get('ref') || '').toUpperCase(), src = {};
      ['utm_source', 'utm_medium', 'utm_campaign'].forEach(function (k) { if (q.get(k)) src[k.slice(4)] = q.get(k); });
      if (/^[A-Z2-9]{8}$/.test(ref)) { keep.set('dino_ref', ref); if (!src.source) src.source = 'ref'; }
      // ไม่มี utm: เดาจากแอปแชทที่เปิดอยู่ หรือเว็บที่ส่งมา (แผนด่วน "/stats แยกแหล่งที่มา")
      if (!src.source) { var ua = navigator.userAgent, rd = V0.refdom || ''; var g = /\bLine\//.test(ua) || /line\.me/.test(rd) ? 'line' : /FBAN|FBAV|FB_IAB|Messenger/.test(ua) || /facebook\.com|fb\.com/.test(rd) ? 'facebook' : /Instagram/.test(ua) || /instagram/.test(rd) ? 'instagram' : /TikTok|musical_ly|BytedanceWebview/i.test(ua) || /tiktok/.test(rd) ? 'tiktok' : /youtube|youtu\.be/.test(rd) ? 'youtube' : /google\.|bing\./.test(rd) ? 'search' : ''; if (g) { src.source = g; src.medium = 'auto'; } }
      if (Object.keys(src).length && !keep.get('dino_src')) keep.set('dino_src', JSON.stringify(src));
      if (q.get('dw') === '1') keep.set('dino_demo', 'minimocursor'); // #dino-first60: ชนะตัวอย่างในแอปแชทแล้วมาเปิดใน Chrome
      if (q.has('ref') || q.has('utm_source') || q.has('dw')) { ['ref', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'dw'].forEach(function (k) { q.delete(k); }); history.replaceState(null, '', u.pathname + (q.toString() ? '?' + q : '') + u.hash); }
    } catch (e) {}
  })();
  $('dt-invited').hidden = !keep.get('dino_ref');
  var P8_ERR = { invite_too_late: 'ลิงก์ชวนใช้ได้ภายใน 48 ชม. หลังเริ่มเล่น', already_invited: 'คุณรับคำชวนไปแล้ว', invite_loop: 'ชวนกันไปมาไม่ได้', too_many_feedback: 'วันนี้ส่งครบ 5 ครั้งแล้ว ขอบคุณมาก', empty: 'พิมพ์ข้อความก่อนส่ง', age_not_allowed: 'ผู้เล่นอายุต่ำกว่า 10 ปีใช้ส่วนนี้ไม่ได้' };
  var grantText = function (g) { var a = Object.keys(g.items || {}).map(function (k) { return (ITEM[k] ? ITEM[k][0] : k) + ' ×' + g.items[k]; }); if (g.egg) a.push('ไข่ 1 ใบ'); if (g.gems) a.push('🔶 ' + g.gems); return a.join(', ') || '—'; };
  function refreshProgress() {
    if (!loggedIn || !consentOk) return Promise.resolve();
    return token().then(function (t) { return api('/v1/progress', t); }).then(function (j) {
      pg.p = j; pg.tut = j.tutorial; pg.kids = !!j.kids;
      renderLevel(j); renderDaily(j.daily); renderInvite(j.invite); coach(); afterLogin(j); arenaUp();
      if (pg.tut >= 1 && gps.watch == null) startGps(); else gpsAuto(); // #dino-first60: ก่อนเข้าสู่ระบบ + ยินยอม ไม่แตะ GPS เลย
      demoClaim(); // เคยเปิด GPS ในเกมแล้ว (เช่น ย้ายมา dinotrak.com / แอปที่ติดตั้ง) = ขอตำแหน่งเลย ไม่ต้องหาปุ่ม
      if (gps.server && pg.tut === 0) tutDone(1); // ตำแหน่งถึงเซิร์ฟเวอร์ก่อนรู้ขั้นสอนเล่น = นับขั้น GPS ตอนนี้ (ไม่งั้นรอรอบส่งตำแหน่งถัดไป)
      $('dt-fbbtn').hidden = pg.kids;
    }).catch(function () {});
  }
  // DT-80 เลเวล + ฉายา
  function renderLevel(p) {
    $('dt-lvl').hidden = false; $('dt-lvlnum').textContent = 'เลเวล ' + p.level; $('dt-lvltitle').textContent = p.title;
    $('dt-lvlfill').style.width = Math.round((p.next ? (p.xp - p.prev) / (p.next - p.prev) : 1) * 100) + '%';
    $('dt-lvlxp').textContent = p.next ? 'อีก ' + (p.next - p.xp) + ' XP ถึงเลเวล ' + (p.level + 1) : 'เลเวลสูงสุดแล้ว';
  }
  // เซิร์ฟเวอร์แนบ progress มากับการฝึก ขุด สแกน เดิน ภารกิจ ประจำการ → อัปเดตแถบ + ฉลองเลเวลอัป
  // เลเวลอัป = ลำแสงพุ่งจากตัวผู้เล่นบนแผนที่ขึ้นฟ้า (Kelvin 26 ต.ค.) + ป้ายเลเวลกลางจอ
  function levelBeam(u) {
    var p = null;
    try { var f = gps.last || gps.server; if (map && f) { var q = map.project([f.lng, f.lat]), r = map.getContainer().getBoundingClientRect(); if (q.x >= 0 && q.y >= 0 && q.x <= r.width && q.y <= r.height) p = { x: r.left + q.x, y: r.top + q.y }; } } catch (e) {}
    if (!p) { var mr = $('dt-map').getBoundingClientRect(); p = { x: mr.left + mr.width / 2, y: mr.top + mr.height * 0.62 }; }
    FX.sfx('win'); FX.vib([40, 30, 40, 30, 160]); FX.skybeam(p, { color: '#ffd36e' });
    setTimeout(function () { FX.banner('เลเวล ' + u.level + '!', u.title || '', '#ffd36e', 2400); FX.float($('dt-lvl'), '⬆ เลเวล ' + u.level); }, 380);
  }
  function gotProgress(pr) {
    if (!pr) return;
    if (pg.p) { pg.p.xp = pr.xp; pg.p.level = pr.level; pg.p.title = pr.title; pg.p.prev = pr.prev; pg.p.next = pr.next; }
    renderLevel(pr);
    (pr.up || []).forEach(function (u, i) { setTimeout(function () { levelBeam(u); msg('เลเวลอัป! เลเวล ' + u.level + ' · ' + u.title + ' · ได้ ' + grantText(u)); }, i * 1600); });
    if ((pr.up || []).length) { refreshBag(true); refreshShop(true); if (MU) MU.stinger('levelup'); }
  }
  // DT-81 เช็กอิน 7 วัน
  function dayIcon(g) { if (g.egg) return ART.icon('egg', '#f2c14e'); var k = Object.keys(g.items || {})[0]; return k ? ART.icon(ITEM[k] ? ITEM[k][1] : 'leaf') : ART.icon('amber'); }
  function renderDaily(d) {
    var c = $('dt-daily'); c.hidden = !d || d.done_today || !!rf.sel; if (c.hidden) return;
    $('dt-dailystreak').textContent = d.streak ? 'ต่อเนื่อง ' + d.streak + ' วัน' : '';
    var ol = $('dt-dailyrow'); ol.textContent = '';
    d.rewards.forEach(function (g, i) {
      var li = el('li', i + 1 === d.next ? 'today' : i + 1 < d.next ? 'got' : ''); li.title = grantText(g);
      li.appendChild(el('small', '', 'วัน ' + (i + 1))); li.appendChild(el('span', 'ic')).innerHTML = dayIcon(g);
      if (g.gems) li.appendChild(el('small', 'am', '🔶' + g.gems)); ol.appendChild(li);
    });
    $('dt-dailybtn').textContent = 'รับรางวัลวันที่ ' + d.next;
  }
  $('dt-dailybtn').addEventListener('click', function () {
    var b = $('dt-dailybtn'); b.disabled = true;
    token().then(function (t) { return api('/v1/daily', t, {}); }).then(function (j) {
      b.disabled = false; FX.celebrate(b, 'วันที่ ' + j.day + ' ✓');
      msg('เช็กอินวันที่ ' + j.day + ' ได้ ' + grantText({ items: j.items, egg: j.egg, gems: j.gems_got }));
      if (typeof j.gems === 'number') setGems(j.gems); if (j.inv) bag.inv = j.inv; if (j.egg) { bag.seen = false; badge(); }
      gotProgress(j.progress); refreshProgress();
    }).catch(function (e) { b.disabled = false; msg(CALM_ERR[e.code] || 'เช็กอินไม่สำเร็จ ลองใหม่อีกครั้ง', true); refreshProgress(); });
  });
  // DT-82 ลิงก์ชวนเพื่อน (แชร์ / LINE / คัดลอก) · รางวัลเมื่อเพื่อนถึงเลเวล 3
  var INV_TEXT = 'มาเล่น AaiixZ : DinoTrak เกมเดินตามรอยไดโนเสาร์บนแผนที่จริงกัน (อยู่ระหว่างทดสอบ) 1,000 คนแรกได้เหรียญผู้บุกเบิก กดลิงก์นี้แล้วเราเป็นเพื่อนกันทันที ';
  // ลิงก์ชวนเพื่อนใช้โดเมนเกม (Kelvin 24 ต.ค. "www.dinotrak.com และ www.dinotrak.app ใช้งานได้แล้ว"): dinotrak.com ส่งต่อไป rrevx.com/dino/ พร้อม ?ref= (ตรวจแล้ว)
  // แผนด่วน 25 ต.ค.: ลิงก์ชวนไปโดเมนหลัก dinotrak.com (Kelvin 25 ต.ค. 23:09 · ส่งต่อคง path/query) · utm_source=ref (หน้าตัวเลขแยกแหล่ง) · utm_content = ช่องทางที่แชร์
  function inviteLink(via) { return 'https://dinotrak.com/?ref=' + ((pg.p && pg.p.invite.code) || '') + '&utm_source=ref&utm_medium=invite&utm_campaign=pioneer' + (via ? '&utm_content=' + via : ''); }
  function renderInvite(inv) {
    var box = $('dt-invite'); box.hidden = !inv || pg.kids; if (box.hidden) return;
    renderContest();
    $('dt-invline').href = 'https://line.me/R/share?text=' + encodeURIComponent(INV_TEXT + inviteLink('line'));
    var ol = $('dt-invlist'); ol.textContent = '';
    inv.list.forEach(function (x) { var li = el('li'); li.appendChild(el('span', '', x.name + ' · เลเวล ' + x.level)); li.appendChild(el('b', x.rewarded ? 'ok' : '', x.rewarded ? '✓ ได้รางวัลแล้ว' : 'รอถึงเลเวล ' + inv.rules.level)); ol.appendChild(li); });
    var bt = pg.beta && pg.beta.mode === 'closed' && pg.beta.friend_invites_left != null ? 'ช่วงทดสอบแบบปิด: ลิงก์ของคุณพาเพื่อนเข้าทดสอบได้อีก ' + pg.beta.friend_invites_left + ' คน · ' : '';
    $('dt-invnote').textContent = bt + (inv.list.length ? 'ชวนแล้ว ' + inv.list.length + ' คน · ' : '') + 'ได้รางวัลสูงสุด ' + inv.rules.max + ' คน · ลิงก์มีแค่รหัสเพื่อนของคุณ ไม่มีข้อมูลอื่น';
  }
  // งบโฆษณา 26–28 ต.ค. แข่งชวนเพื่อน (DT-150…152): รหัสสุ่มของเครื่อง (กันหลายบัญชีในเครื่องเดียว · ไม่ใช่ IP) · ตารางขึ้นเมื่อแอดมินเปิด
  function devId() { var d = keep.get('dino_dev'); if (!/^[a-f0-9]{32}$/.test(d || '')) { d = ''; var a = new Uint8Array(16); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach(function (x, i) { a[i] = Math.random() * 256; }); a.forEach(function (x) { d += (x < 16 ? '0' : '') + x.toString(16); }); keep.set('dino_dev', d); } return d; }
  var ctLast = 0;
  function renderContest() {
    if (pg.kids || Date.now() - ctLast < 60e3) return; ctLast = Date.now();
    token().then(function (t) { return api('/v1/contest?dev=' + devId(), t); }).then(function (c) {
      var box = $('dt-contest'); box.hidden = !c.on && !c.top; if (box.hidden) return;
      var ended = Date.now() > Date.parse(c.end), started = Date.now() >= Date.parse(c.start), won = ended && c.me.rank && c.me.rank <= (c.prizes || []).length;
      $('dt-ctme').textContent = !started ? 'เริ่มนับ 26 ต.ค. 12:00 · ส่งลิงก์ชวนไว้ก่อนได้เลย' : won ? '🎉 คุณได้อันดับ ' + c.me.rank + ' (เพื่อน ' + c.me.n + ' คน) · รอทีมงานตรวจผล' : 'เพื่อนที่นับแล้ว ' + c.me.n + ' คน' + (c.me.rank ? ' · อันดับ ' + c.me.rank : '') + (ended ? ' · จบการแข่งแล้ว' : '');
      $('dt-ctwin').hidden = !won;
      var ol = $('dt-ctlist'); ol.textContent = '';
      (c.top || []).forEach(function (x) { var li = el('li', x.me ? 'me' : ''); li.appendChild(el('span', '', '#' + x.rank + ' ' + x.name)); li.appendChild(el('b', '', x.n + ' คน')); ol.appendChild(li); });
    }).catch(function () {});
  }
  $('dt-ctwin').addEventListener('click', function () { fbKind = 'other'; Array.prototype.forEach.call($('dt-fbkinds').children, function (x) { x.setAttribute('aria-checked', String(x.getAttribute('data-kind') === 'other')); }); $('dt-fbtext').value = 'รับรางวัลแข่งชวนเพื่อน · ติดต่อ (เบอร์/LINE/อีเมล): '; $('dt-fbmsg').textContent = ''; if (!$('dt-fb').open) $('dt-fb').showModal(); $('dt-fbtext').focus(); });
  function copyText(t, ok, where) { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { $(where || 'dt-socialmsg').textContent = ok; }).catch(function () { $(where || 'dt-socialmsg').textContent = t; }); }
  $('dt-invshare').addEventListener('click', function () { if (navigator.share) navigator.share({ title: 'AaiixZ : DinoTrak', text: INV_TEXT, url: inviteLink('share') }).catch(function () {}); else copyText(INV_TEXT + inviteLink(), 'คัดลอกลิงก์ชวนแล้ว ส่งให้เพื่อนได้เลย'); });
  $('dt-invcopy').addEventListener('click', function () { copyText(INV_TEXT + inviteLink('copy'), 'คัดลอกลิงก์ชวนแล้ว ส่งให้เพื่อนได้เลย'); });
  function afterLogin(j) {
    var ref = keep.get('dino_ref');
    if (ref && j.invite && j.invite.can_claim && ref !== j.invite.code) {
      keep.del('dino_ref');
      token().then(function (t) { return api('/v1/referral', t, { code: ref, dev: devId() }); }).then(function (r) {
        msg('เป็นเพื่อนกับ ' + r.name + ' แล้ว! ได้อาหาร 2 ชิ้น 🎉'); FX.celebrate(null, '👋'); if (r.inv) bag.inv = r.inv; refreshSocial();
      }).catch(function (e) { if (e.code !== 'already_invited') msg(P8_ERR[e.code] || ERR[e.code] || 'รับคำชวนไม่สำเร็จ'); });
    } else if (ref && j.invite && !j.invite.can_claim) keep.del('dino_ref');
    $('dt-invited').hidden = true;
    // DT-84 มาจากไหน (ครั้งเดียว · เซิร์ฟเวอร์รับเฉพาะผู้เล่นใหม่ภายใน 1 วัน)
    if (!keep.get('dino_src_sent') && !pg.sent.src) {
      pg.sent.src = true; var src = keep.get('dino_src');
      token().then(function (t) { return api('/v1/me/source', t, src ? JSON.parse(src) : { source: 'direct' }); }).then(function () { keep.set('dino_src_sent', '1'); }).catch(function () {});
    }
  }
  // DT-83 ภาพอวด 1080×1080: ไดโนเสาร์ 3 มิติ + ชื่อ เลเวล สวนไดโน รหัสเพื่อน ลิงก์ (ไม่มีรางวัล)
  function shareCard() {
    if (!pg.p || !window.Props3D || !window.THREE) { $('dt-socialmsg').textContent = 'รอโหลดภาพ 3 มิติสักครู่แล้วลองใหม่'; return; }
    $('dt-socialmsg').textContent = 'กำลังทำภาพ…';
    token().then(function (t) { return api('/v1/dex', t); }).then(function (dx) {
      var ids = Object.keys(dx.caught || {}), sp = (w3.avatar && w3.avatar.buddy) || ids[ids.length - 1] || 'phuwiangosaurus';
      var url = Props3D.snap('dino', sp, 'tame', 720), img = new Image();
      img.onload = function () {
        var c = document.createElement('canvas'); c.width = c.height = 1080; var g = c.getContext('2d');
        var bg = g.createLinearGradient(0, 0, 1080, 1080); bg.addColorStop(0, '#141a4a'); bg.addColorStop(0.6, '#3a1f7a'); bg.addColorStop(1, '#b0368f'); g.fillStyle = bg; g.fillRect(0, 0, 1080, 1080);
        g.strokeStyle = 'rgba(53,242,255,.22)'; g.lineWidth = 2; for (var x = 0; x <= 1080; x += 60) { g.beginPath(); g.moveTo(x, 640); g.lineTo(540 + (x - 540) * 2.2, 1080); g.stroke(); } for (var y = 680; y < 1080; y += 50) { g.beginPath(); g.moveTo(0, y); g.lineTo(1080, y); g.stroke(); }
        g.fillStyle = 'rgba(53,242,255,.35)'; g.beginPath(); g.ellipse(540, 820, 330, 70, 0, 0, Math.PI * 2); g.fill();
        g.drawImage(img, 180, 230, 720, 720);
        var font = function (w, px) { return w + ' ' + px + 'px Anuphan, "IBM Plex Sans Thai", sans-serif'; };
        g.textAlign = 'center'; g.fillStyle = '#fff'; g.shadowColor = '#35f2ff'; g.shadowBlur = 18; g.font = font(800, 92); g.fillText('DinoTrak', 540, 130); g.shadowBlur = 0;
        g.font = font(700, 44); g.fillStyle = '#ffd9f1'; g.fillText((pg.p.name || $('dt-myname').textContent || '') + ' · เลเวล ' + pg.p.level + ' ' + pg.p.title, 540, 205);
        g.font = font(700, 40); g.fillStyle = '#c9fbff'; g.fillText('สวนไดโน ' + dx.species_caught + '/' + dx.species_total + ' สายพันธุ์ · ' + ((rf.species[sp] && rf.species[sp].name_th) || ''), 540, 975);
        g.font = font(800, 40); g.fillStyle = '#fff'; g.fillText('รหัสเพื่อน ' + pg.p.invite.code + ' · dinotrak.com', 540, 1035);
        g.font = font(500, 26); g.fillStyle = 'rgba(255,255,255,.75)'; g.fillText('อยู่ระหว่างทดสอบ', 540, 1068);
        c.toBlob(function (blob) {
          var file = new File([blob], 'dinotrak.png', { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file], text: INV_TEXT + inviteLink() }).then(function () { $('dt-socialmsg').textContent = ''; }).catch(function () { $('dt-socialmsg').textContent = ''; });
          else { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'dinotrak.png'; document.body.appendChild(a); a.click(); a.remove(); copyText(INV_TEXT + inviteLink(), 'บันทึกภาพแล้ว + คัดลอกลิงก์ชวน ไปวางในแชทได้เลย'); }
          if (TEST) window.__dtShareCard = c.toDataURL('image/png').length;
        }, 'image/png');
      };
      img.src = url;
    }).catch(function () { $('dt-socialmsg').textContent = 'ทำภาพไม่สำเร็จ ลองใหม่อีกครั้ง'; });
  }
  $('dt-sharecard').addEventListener('click', shareCard);
  // DT-85 สอนเล่น 5 ขั้น (เซิร์ฟเวอร์จำ เดินหน้าอย่างเดียว) · ไฮไลต์ปุ่มที่ต้องกด
  // แผนด่วน 25 ต.ค. "การสอนจบได้ใน 1 นาที": 4 ขั้น (เซิร์ฟเวอร์ยังนับถึง 5 — ขั้นสุดท้ายส่ง 5 เลย) · ตัวแรกเกิดข้างตัว (เซิร์ฟเวอร์ tutRift)
  // ไม่ต้องเดิน ฝึก 15 วิ · สแกนร่องรอยไม่อยู่ในการสอนแล้ว (บางที่ไม่มีร่องรอยใกล้ ๆ = จบไม่ได้) · ยังไม่เปิด GPS = ปุ่มเปิด GPS + เล่นตัวอย่าง
  var TUT = [null,
    ['เปิด GPS ให้เกมรู้ตำแหน่ง แล้วไดโนเสาร์ตัวแรกจะโผล่ข้างตัวคุณ', '#dt-coachgps'],
    ['ไดโนเสาร์ตัวแรกโผล่ข้างตัวคุณแล้ว! แตะมันในรายการ "ไดโนเสาร์ใกล้คุณ"', '#dt-riftlist button'],
    ['กด "ฝึกไดโน" แล้วแตะหัวใจตามจังหวะ 15 วิ (ตัวแรกง่าย ไม่ต้องเดิน)', '#dt-calmbtn'],
    ['เปิดสวนไดโน 🦕 ดูตัวที่อยู่ในสวน แล้วรับของขวัญจบการสอน', '#dt-dexbtn']];
  function coach() {
    var on = loggedIn && consentOk && pg.tut < 4, c = $('dt-coach');
    Array.prototype.forEach.call(document.querySelectorAll('.coach-hl'), function (x) { x.classList.remove('coach-hl'); });
    c.hidden = !on; if (!on) return;
    var s = TUT[pg.tut + 1]; $('dt-coachstep').textContent = 'สอนเล่น ' + (pg.tut + 1) + '/4'; $('dt-coachtext').textContent = s[0];
    $('dt-coachbtns').hidden = !(pg.tut === 0 && !gps.last);
    var pic = $('dt-coachpic'); if (ART.is3d && ART.is3d() && pic.getAttribute('data-3d') !== '1') { pic.innerHTML = ART.sprite('minimocursor', 'alive'); pic.setAttribute('data-3d', '1'); }
    var t = document.querySelector(s[1]), tu = s[1] === '#dt-riftlist button' && rf.list.filter(function (r) { return r.tutorial && left(r) > 0; })[0];
    if (tu) t = document.querySelector('#dt-riftlist button[data-id="' + keyOf(tu) + '"]') || t; // ชี้ตัวแรกของการสอน ไม่ใช่แถวแรกที่เป็นอะไรก็ได้
    if (t) t.classList.add('coach-hl');
  }
  function tutDone(step) {
    if (step === 4) step = 5; // ขั้นสุดท้าย (เปิดสวนไดโน) = จบการสอนเลย
    if (!loggedIn || !(pg.tut === step - 1 || (step === 5 && pg.tut === 3))) return;
    pg.tut = step; coach();
    token().then(function (t) { return api('/v1/tutorial', t, { step: step }); }).then(function (j) {
      pg.tut = j.tutorial; coach();
      if (j.tutorial >= 5) DT_TRACK('tutorial');
      if (j.gift) { FX.celebrate($('dt-coach'), '🎓'); msg('จบการสอนแล้ว! ได้ ' + grantText(j.gift) + ' 🎉'); if (j.inv) bag.inv = j.inv; if (typeof j.gems === 'number') setGems(j.gems); }
    }).catch(function () {});
  }
  $('dt-coachskip').addEventListener('click', function () {
    if (!confirm('ข้ามการสอน? จะไม่ได้ของขวัญจบการสอน')) return;
    pg.tut = 9; coach(); token().then(function (t) { return api('/v1/tutorial', t, { step: 9 }); }).catch(function () {});
  });
  $('dt-coachgps').addEventListener('click', function () { gpsAsk(); });
  $('dt-coachdemo').addEventListener('click', function () { demo(); });
  $('dt-demo').addEventListener('click', function () { demo(); });
  // #dino-first60 (Kelvin 27 ต.ค.): "เล่นเลย" / แตะไดโนเสาร์บนแผนที่ = ฝึกตัวอย่างทันที ไม่ต้องล็อกอิน ไม่ใช้ GPS (ตำแหน่งตัวอย่างห้าแยกลาดพร้าว)
  // ชนะ = "เก็บเข้าสวนไดโน → เข้าสู่ระบบ" · หลังยินยอม เซิร์ฟเวอร์ให้ตัวนี้เข้าสวนไดโน (POST /v1/tutorial/demo) · ก่อนยินยอมไม่ส่งอะไรนอกจากตัวนับผู้เข้าชม
  var DEMO = { sp: 'minimocursor', at: { lng: HOME.lng + 0.0004, lat: HOME.lat + 0.0003 }, m: null, want: false, mounted: false };
  function demoMarker() {
    if (!map || !DEMO.want || DEMO.m || !window.maplibregl) return;
    var b = document.createElement('button'); b.className = 'dt-demom'; b.type = 'button'; b.setAttribute('aria-label', 'ไดโนเสาร์ตัวอย่าง แตะเพื่อฝึก');
    b.innerHTML = ART.sprite(DEMO.sp, 'alive'); var t = document.createElement('span'); t.textContent = 'แตะเพื่อฝึก!'; b.appendChild(t);
    b.addEventListener('click', function (e) { e.stopPropagation(); demo(); });
    DEMO.m = new maplibregl.Marker({ element: b, anchor: 'bottom' }).setLngLat([DEMO.at.lng, DEMO.at.lat]).addTo(map);
    if (!gps.last && !gps.server) map.jumpTo({ center: [DEMO.at.lng, DEMO.at.lat], zoom: 16.6, padding: { top: !$('dt-iabar').hidden ? 70 : 0, bottom: 0, left: !$('dt-clipbox').hidden ? 150 : 0, right: 0 } }); // DT-166: แถบในแอปอยู่บนสุด → ไดโนเสาร์ต่ำลงมาให้เห็นป้าย // แผนที่อยู่เหนือแผงล่างอยู่แล้ว → ไดโนเสาร์กลางแผนที่
  }
  // #dino-ads-fix (ข) คลิปเล่นจริง 10 วิ บนจอแรก (index.html #dt-clipbox) · โหลดวิดีโอหลังหน้าเสร็จ · ✕ = ปิดทั้งวันนี้
  var CLIP = { off: false };
  try { CLIP.off = localStorage.getItem('dt_clipoff') === new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10); } catch (e) {}
  function clipBox(on) {
    var box = $('dt-clipbox'), v = $('dt-clipv'); if (!box || !v) return;
    box.hidden = !on || CLIP.off; if (box.hidden) { try { v.pause(); } catch (e) {} return; }
    box.classList.toggle('below', !$('dt-iabar').hidden); // แถบ "เปิดในเบราว์เซอร์" อยู่บนสุด → คลิปอยู่ใต้แถบ
    var still = (navigator.connection && (navigator.connection.saveData || /2g/.test(navigator.connection.effectiveType || ''))) || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    var go = function () { if (still || box.hidden) return; if (!v.src) v.src = '/media/play10.mp4'; var p = v.play(); if (p && p.catch) p.catch(function () {}); };
    if (document.readyState === 'complete') setTimeout(go, TEST ? 0 : 400); else window.addEventListener('load', function () { setTimeout(go, 400); }, { once: true });
  }
  $('dt-clipbox').addEventListener('click', function (e) { if (e.target.closest('#dt-clipx')) return; demo(); });
  $('dt-clipbox').addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); demo(); } });
  $('dt-clipx').addEventListener('click', function () { CLIP.off = true; try { localStorage.setItem('dt_clipoff', new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)); } catch (e) {} clipBox(false); });
  function demoGone() { DEMO.want = false; if (DEMO.m) { DEMO.m.remove(); DEMO.m = null; } }
  function demo() {
    DT_TRACK('demo'); // นับการแตะก่อน: ถ้าเกมไม่พร้อม เดิมแตะแล้วเงียบ ไม่มีใครรู้
    if (!window.DinoGames || !DinoGames.practice) { report('demo: games.js not ready (' + ((navigator.userAgent.match(/FBAN|FBAV|Instagram|Line\/|TikTok|musical_ly|BytedanceWebview|MicroMessenger/) || ['browser'])[0]) + ')'); msg('เกมยังโหลดไม่ครบ ลองแตะอีกครั้ง หรือรีเฟรชหน้า', true); return; }
    var o = { art: ART.sprite(DEMO.sp, 'alive') };
    o.then = function (win) {
      if (!win) return;
      DT_TRACK('demowin'); if (!loggedIn) keep.set('dino_demo', DEMO.sp);
      setTimeout(function () { DinoGames.close(); if (!loggedIn) keepOpen(); else if (!gps.last) gpsAsk(); }, 1200);
    };
    DinoGames.practice(o).then(o.then);
  }
  function keepOpen() {
    var d = $('dt-keep'), ia = inApp();
    $('dt-keeppic').innerHTML = ART.sprite(DEMO.sp, 'alive');
    $('dt-keepgoogle').hidden = ia; $('dt-keepchrome').hidden = !ia; emailUi();
    var ke = $('dt-keepemail'), kcc = $('dt-keepchrome'), ttk = ia && APPNAME === 'tiktok'; kcc.classList.toggle('dt-ghost', ttk); ke.classList.toggle('dt-ghost', !ttk); if (ttk) kcc.parentNode.insertBefore(ke, kcc); else kcc.parentNode.insertBefore(kcc, ke); // TikTok: อีเมลเป็นปุ่มหลัก
    if (ia) { var kc = $('dt-keepchrome'); if (APPNAME === 'tiktok') { kc.textContent = '📋 คัดลอกลิงก์ แล้ววางใน Chrome'; kc.href = '#'; kc.onclick = function (e) { e.preventDefault(); copyOut(true, function (t) { $('dt-keeptext').textContent = t; }); }; } else if (isIos()) { kc.textContent = '🦕 เก็บเข้าสวนไดโน · วิธีเปิดใน Safari'; kc.href = '#'; kc.onclick = function (e) { e.preventDefault(); d.close(); iaHelp(true); }; } else { kc.href = chromeHref(true); kc.onclick = null; } }
    if (!ia && !DEMO.mounted && window.DTAuth) {
      DEMO.mounted = true; var kb = $('dt-keepgoogle');
      DTAuth.mount(kb, { onTap: function () { DT_TRACK('gtap'); }, onFallback: function () { DT_TRACK('nogis'); }, onStuck: function () { DT_TRACK('gstuck'); kb.textContent = 'ไม่ขึ้นหน้า Google? แตะเข้าสู่ระบบอีกวิธี'; kb.hidden = false; },
        onStart: function () { if (d.open) d.close(); DT_TRACK('start'); msg('กำลังเข้าสู่ระบบ…'); }, onError: function (m) { msg(m, true); } });
    }
    if (!d.open) d.showModal();
    if (window.FX && FX.celebrate) FX.celebrate($('dt-keeppic'), '💚');
  }
  $('dt-keepgoogle').addEventListener('click', function () { if (!sb) return; DT_TRACK('gtap'); $('dt-keep').close(); msg('กำลังไปหน้า Google…'); sb.auth.signInWithOAuth().catch(function () { msg('ยังเข้าสู่ระบบด้วย Google ไม่ได้ ลองใหม่ภายหลัง', true); }); });
  $('dt-keepagain').addEventListener('click', function () { $('dt-keep').close(); demo(); });
  // หลังยินยอม: ตัวที่ฝึกในโหมดตัวอย่างเข้าสวนไดโน (ครั้งเดียว ก่อนฝึกตัวแรก) → การสอนข้ามไปขั้น "เปิดสวนไดโน"
  function demoClaim() {
    if (!loggedIn || !consentOk || !keep.get('dino_demo')) return;
    token().then(function (t) { return api('/v1/tutorial/demo', t, {}); }).then(function (j) {
      keep.del('dino_demo'); if (!j.claimed) return;
      pg.tut = Math.max(pg.tut || 0, j.tutorial); coach(); gpsFab();
      if (window.FX && FX.celebrate) FX.celebrate(null, '🦕'); msg('เก็บมินิโมเคอร์เซอร์เข้าสวนไดโนแล้ว! 🦕 เปิดสวนไดโนดู แล้วเปิด GPS ตามหาตัวจริงรอบตัว');
    }).catch(function () {});
  }
  // คอมพิวเตอร์: QR "เล่นบนมือถือ" (เกมเดินในโลกจริง) · บนคอมยังเล่นตัวอย่างได้
  function desktopQr() {
    var mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (window.matchMedia && matchMedia('(pointer: coarse)').matches);
    if (mobile || IN_APP) return;
    $('dt-qr').hidden = false; if ($('dt-qrimg').firstChild) return;
    (window.qrcode ? Promise.resolve() : addFile(['script', '/vendor/qrcode-1.4.4.js'])).then(function () {
      var q = qrcode(0, 'M'); q.addData(location.origin + '/?utm_source=desktop_qr'); q.make(); $('dt-qrimg').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    }).catch(function () { $('dt-qr').hidden = true; });
  }
  setInterval(function () { if (pg.tut < 4 && !$('dt-coach').hidden) coach(); }, 3000); // ปุ่มเป้าหมายอาจเพิ่งโผล่ (รายการใหม่)
  // DT-86 แจ้งปัญหา/ไอเดีย พร้อมข้อมูลเครื่อง (ไม่มีพิกัด)
  var fbKind = 'bug';
  $('dt-fbbtn').addEventListener('click', function () { $('dt-fbmsg').textContent = ''; if (!$('dt-fb').open) $('dt-fb').showModal(); });
  $('dt-fbclose').addEventListener('click', function () { $('dt-fb').close(); });
  Array.prototype.forEach.call($('dt-fbkinds').children, function (b) { b.addEventListener('click', function () { fbKind = b.getAttribute('data-kind'); Array.prototype.forEach.call($('dt-fbkinds').children, function (x) { x.setAttribute('aria-checked', String(x === b)); }); }); });
  $('dt-fbsend').addEventListener('click', function () {
    var ua = navigator.userAgent, text = $('dt-fbtext').value.trim(); if (!text) { $('dt-fbmsg').textContent = P8_ERR.empty; return; }
    var ver = (/dino\.js\?v=([0-9a-f]+)/.exec((document.querySelector('script[src*="/dino.js"]') || {}).src || '') || [])[1] || '';
    var ctx = { w: innerWidth, h: innerHeight, dpr: window.devicePixelRatio || 1, lang: navigator.language || '', os: /iPhone|iPad|iPod/.test(ua) ? 'ios' : /Android/.test(ua) ? 'android' : /Windows/.test(ua) ? 'windows' : /Mac/.test(ua) ? 'mac' : 'other',
      browser: /Line\//.test(ua) ? 'line' : /FBAN|FBAV|FB_IAB/.test(ua) ? 'facebook' : /Instagram/.test(ua) ? 'instagram' : /SamsungBrowser/.test(ua) ? 'samsung' : /CriOS|Chrome/.test(ua) ? 'chrome' : /Safari/.test(ua) ? 'safari' : 'other',
      chat: IN_APP, app: APP, ver: ver, gps: $('dt-gps').textContent, map: $('dt-mapstate').textContent, tut: pg.tut, level: pg.p ? pg.p.level : 0, d3: !!w3.on };
    $('dt-fbsend').disabled = true;
    token().then(function (t) { return api('/v1/feedback', t, { kind: fbKind, text: text, ctx: ctx }); }).then(function () { $('dt-fbsend').disabled = false; $('dt-fbtext').value = ''; $('dt-fbmsg').textContent = 'ส่งแล้ว ขอบคุณมาก! ทีมจะอ่านทุกข้อความ'; FX.sfx('gift'); })
      .catch(function (e) { $('dt-fbsend').disabled = false; $('dt-fbmsg').textContent = P8_ERR[e.code] || ERR[e.code] || 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง'; });
  });
  // DT-87 อัปเดตเอง: มีเวอร์ชันใหม่ + ไม่ได้เล่นมินิเกม/เปิดหน้าต่างอยู่ = โหลดใหม่
  var MYVER = (/dino\.js\?v=([0-9a-f]+)/.exec((document.querySelector('script[src*="/dino.js"]') || {}).src || '') || [])[1] || '';
  function checkVersion() {
    if (!MYVER || document.hidden) return;
    fetch(location.pathname + '?vcheck=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (h) {
      var m = /\/dino\.js\?v=([0-9a-f]+)/.exec(h);
      if (m && m[1] !== MYVER && !document.querySelector('dialog[open]') && !rf.busy) window.DT_AFTER_NAV(function () { location.reload(); });
    }).catch(function () {});
  }
  setInterval(checkVersion, 10 * 60 * 1000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) checkVersion(); });
  if (TEST) window.__dtP8 = { pg: pg, coach: coach, check: checkVersion };

  setInterval(function () { tick(); tickTraces(); }, 1000);
  // ทุก 20 วิ: อัปเดตรายการรอยแยก · ยืนนิ่งเกิน 45 วิ ส่งตำแหน่งซ้ำให้เซิร์ฟเวอร์รู้ว่ายังอยู่ (ตำแหน่งเก่าเกิน 2 นาทีฝึกไดโนไม่ได้)
  setInterval(function () { if (!loggedIn || document.hidden) return; if (gps.last && Date.now() - gps.sentAt >= 45000) sendPos(gps.last, true); else if (rf.sel || !saverSkip('list')) { refreshRifts(); refreshTraces(); refreshStations(); } if (Date.now() - ms.at > 60000) { refreshMissions(); refreshSocial(); } }, 20000);

  // แตะนอกหน้าต่าง (ฉากหลังมืด) = ปิดหน้าต่าง (Kelvin 24 ต.ค. "แตะหน้าจอหลัก ปิด popup") · ต้องกดลงและปล่อยนอกกรอบทั้งคู่ (ลากจากในกรอบออกมาไม่ปิด)
  // ยกเว้น: หน้าต่างยินยอม (ต้องตอบก่อนเล่น) และมินิเกมฝึกไดโน / ขุดฟอสซิล / รอยแยกยักษ์ (แตะพลาดนอกกรอบแล้วเสียรอบ)
  var STAY = { 'dt-consent': 1, 'dt-calm': 1, 'dt-dig': 1, 'dt-raid': 1 };
  function outside(d, e) { var r = d.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; }
  Array.prototype.forEach.call(document.querySelectorAll('dialog.dt-dialog'), function (d) {
    if (STAY[d.id]) return;
    var downOut = false;
    d.addEventListener('pointerdown', function (e) { downOut = e.target === d && outside(d, e); });
    d.addEventListener('click', function (e) { var go = downOut && e.target === d && outside(d, e); downOut = false; if (go && d.open) d.close(); });
  });

  // ปุ่มย้อนกลับของมือถือ (Android ◁ / ปัดย้อน) = ปิดหน้าต่างบนสุด ไม่ออกจากเกม · เปิดหน้าต่าง = ใส่ประวัติ 1 ช่อง (ช่องเดียวต่อหน้าต่างที่ซ้อนกัน)
  // ปิดเองด้วย ✕ / แตะนอกกรอบ = ถอยช่องนั้นออก · หน้าต่างยินยอมไม่ปิด (ต้องตอบก่อน) · ไม่มีหน้าต่างเปิด = ย้อนกลับตามปกติ
  var hb = { stack: [], skip: 0, after: [] };
  function hbMark() { if (!(history.state && history.state.dtDlg)) try { history.pushState({ dtDlg: 1 }, ''); } catch (e) {} }
  // ผู้สังเกตตัวเดียวสำหรับทุกหน้าต่าง: ปิด A แล้วเปิด B ทันที = เห็นทั้งสองในรอบเดียว (ไม่ถอยช่องแล้วใส่คืน)
  new MutationObserver(function (recs) {
    var changed = false;
    recs.forEach(function (r) {
      var d = r.target, i = hb.stack.indexOf(d); if (d.nodeName !== 'DIALOG' || !d.classList.contains('dt-dialog')) return; // <details> ก็มี open
      if (d.open && i < 0) { hb.stack.push(d); changed = true; } else if (!d.open && i >= 0) { hb.stack.splice(i, 1); changed = true; }
    });
    if (!changed) return;
    if (hb.stack.length) hbMark();
    else if (history.state && history.state.dtDlg) { hb.skip++; history.back(); }
  }).observe(document.body, { attributes: true, attributeFilter: ['open'], subtree: true });
  // เปลี่ยนหน้า (เช่นเปลี่ยนภาษา) หลังการถอยช่องเสร็จ ไม่งั้นการถอยไปยกเลิกการเปลี่ยนหน้า
  window.DT_AFTER_NAV = function (fn) { if (hb.skip) hb.after.push(fn); else fn(); };
  window.addEventListener('popstate', function () {
    if (hb.skip) { hb.skip--; if (hb.stack.length) hbMark(); if (!hb.skip) hb.after.splice(0).forEach(function (f) { f(); }); return; } // ถอยเองหลังปิด (มีหน้าต่างใหม่เปิดแล้ว = ใส่ช่องคืน)
    var top = hb.stack[hb.stack.length - 1]; if (!top) return;
    if (top.id !== 'dt-consent') top.close();
    if (hb.stack.length > (top.id === 'dt-consent' ? 0 : 1)) hbMark(); // ยังมีหน้าต่างค้าง (ซ้อน / ยินยอม) = กดย้อนได้อีก
  });

  // ── เริ่ม ──
  function start() {
    stat('dt-health', 'กำลังตรวจ…', ''); health();
    if (!sb) { msg('โหลดระบบเข้าสู่ระบบไม่สำเร็จ ลองรีเฟรชหน้า', true); return; }
    msg('กำลังโหลด…');
    sb.auth.getSession().then(function (r) { var s = r.data && r.data.session; if (s) showPlayer(s); else showLogin(); });
  }
  $('dt-retry').addEventListener('click', start);
  setTimeout(function () { var sp = $('dt-splash'); if (sp) { sp.classList.add('out'); setTimeout(function () { sp.remove(); }, 700); } }, TEST ? 0 : 700); // หน้าโหลด AaiixZ (#dino-first60: สั้นลง เห็นไดโนเสาร์บนแผนที่ภายใน ~2 วิ)
  window.__dtBooted = 1; // #dino-inapp-blank: กด GO BACK ในกล่องเตือน Messenger แล้วเกมพร้อม = ไม่ต้องโหลดหน้าใหม่ (index.html __dtJump)
  start(); startMap(); setTimeout(look3d, 1200);
  if (sb) sb.auth.onAuthStateChange(function (ev, s) { if (ev === 'SIGNED_IN' && s) showPlayer(s); if (ev === 'SIGNED_OUT') showLogin(); });
})();
