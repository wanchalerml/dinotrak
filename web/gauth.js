/* DinoTrak — ล็อกอินด้วย Google ตรง ไม่ใช้ Supabase (Kelvin 25 ต.ค. เลือกทางเลือก ง · docs/SPLIT-PLAN.md)
   · ปุ่ม Sign in with Google ของ Google เอง (Google Identity Services) → ID token → POST /v1/auth/google ที่เซิร์ฟเวอร์เกม
     เซิร์ฟเวอร์ตรวจลายเซ็น Google แล้วออก session ของเกม (dt1.…) อายุ 60 วัน · หน้าเก็บไว้ใน localStorage dt_session
   · โหลดปุ่ม Google ไม่ได้ (บล็อก/เครือข่าย) → ปุ่มเดิมพาไปหน้า Google แบบ redirect แล้วกลับมาที่ #id_token=…
   · ช่วงเปลี่ยนผ่าน: session ที่เคยเก็บจาก Supabase ก็ใช้ได้ (เซิร์ฟเวอร์ยังรับ token ของ Supabase rrevx อยู่ 4 สัปดาห์)
   หน้าใช้ผ่าน DTAuth.client(API) ซึ่งหน้าตาเหมือน supabase.auth ส่วนที่เกมใช้ (getSession / signOut / onAuthStateChange /
   signInWithOAuth) — dino.js กับ stats.js เลยไม่ต้องรื้อ · DTAuth.mount(ปุ่มเดิม, { onStart, onError, onTap, onFallback, onStuck }) = วางปุ่มของ Google แทน */
window.DTAuth = (function () {
  'use strict';
  // OAuth Client "DinoTrak" ใน Google Cloud (ค่าสาธารณะ ไม่ใช่ความลับ) · origin: https://dinotrak.com, https://www.dinotrak.com (โดเมนหลักตั้งแต่ 25 ต.ค. — #dino-oauth-com) + https://dinotrak.app, https://www.dinotrak.app
  var CLIENT_ID = window.DT_GOOGLE_CLIENT || '1059567098768-c9oo9sclnrbuspvtgmg8rvurrnkhmkr7.apps.googleusercontent.com'; // โปรเจกต์ Google Cloud "dinotrak" (#dino-oauth 25 ต.ค.)
  var KEY = 'dt_session', GIS = 'https://accounts.google.com/gsi/client', REFRESH_DAYS = 30;
  var api = '', subs = [], gisP = null;
  function read() { try { var s = JSON.parse(localStorage.getItem(KEY) || 'null'); return s && s.access_token ? s : null; } catch (e) { return null; } }
  function write(s) { try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch (e) {} }
  function fire(ev, s) { subs.forEach(function (f) { try { f(ev, s); } catch (e) {} }); }
  function post(path, body, tok) {
    var h = { 'Content-Type': 'application/json' }; if (tok) h.Authorization = 'Bearer ' + tok;
    return fetch(api + path, { method: 'POST', headers: h, body: JSON.stringify(body || {}) }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || 'http_' + r.status); e.code = j.error; throw e; } return j; });
    });
  }
  function save(j) { var s = { access_token: j.token, expires_at: j.expires_at, user: { id: j.player_id, email: j.email || null } }; write(s); fire('SIGNED_IN', s); return s; }
  function rand() { var a = new Uint8Array(16); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  // ID token จาก Google (ปุ่มหรือ redirect) → session ของเกม · nonce ที่เราสุ่มต้องกลับมาใน token (กันเอา token เก่ามาใช้ซ้ำ)
  function exchange(credential, nonce, via) { return post('/v1/auth/google', { credential: credential, nonce: nonce, via: via || 'button' }).then(save); }

  function loadGis() {
    if (window.google && google.accounts && google.accounts.id) return Promise.resolve();
    if (gisP) return gisP;
    gisP = new Promise(function (ok, bad) {
      var s = document.createElement('script'); s.src = GIS; s.async = true;
      var tm = setTimeout(function () { bad(new Error('gis_timeout')); }, 8000);
      s.onload = function () { clearTimeout(tm); window.google && google.accounts && google.accounts.id ? ok() : bad(new Error('gis_missing')); };
      s.onerror = function () { clearTimeout(tm); bad(new Error('gis_blocked')); };
      document.head.appendChild(s);
    }).catch(function (e) { gisP = null; throw e; });
    return gisP;
  }
  // Google ไม่ให้ล็อกอินใน webview · #dino-ads-fix: + TikTok (ชื่อแบบอื่น) + ลายเซ็น WebView ของ Android ("Version/4.0 Chrome/") เว้นเบราว์เซอร์จริง
  var inApp = function () { var ua = navigator.userAgent; return /FBAN|FBAV|FB_IAB|Instagram|\bLine\/|; wv\)|TikTok|musical_ly|BytedanceWebview|trill_|aweme|ByteLocale|ByteFullLocale|TTWebView/i.test(ua) || (/Android.*Version\/[\d.]+ (Mobile )?Chrome\//i.test(ua) && !/SamsungBrowser|MiuiBrowser|HuaweiBrowser|HeyTapBrowser|VivoBrowser|UCBrowser|OPR\/|Opera|EdgA|YaBrowser|Firefox|DuckDuckGo|Brave/i.test(ua)); };

  // หน้า Google แบบ redirect (สำรองเมื่อปุ่มของ Google โหลดไม่ได้) → กลับมาที่หน้านี้ #id_token=…&state=…
  function redirect() {
    if (!CLIENT_ID) return Promise.reject(new Error('no_client'));
    var nonce = rand(), state = rand();
    try { sessionStorage.setItem('dt_oauth', JSON.stringify({ nonce: nonce, state: state, back: location.pathname + location.search })); } catch (e) {}
    var q = new URLSearchParams({ client_id: CLIENT_ID, response_type: 'id_token', scope: 'openid email profile', redirect_uri: location.origin + '/', nonce: nonce, state: state, prompt: 'select_account' });
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + q);
    return new Promise(function () {});
  }
  function fromRedirect() {
    var h = location.hash; if (!/[#&]id_token=/.test(h)) return null;
    var p = new URLSearchParams(h.slice(1)), want = null; try { want = JSON.parse(sessionStorage.getItem('dt_oauth') || 'null'); sessionStorage.removeItem('dt_oauth'); } catch (e) {}
    try { history.replaceState(null, '', (want && want.back) || location.pathname + location.search); } catch (e) {}
    if (!want || p.get('state') !== want.state) return Promise.reject(new Error('bad_state'));
    return exchange(p.get('id_token'), want.nonce, 'redirect');
  }
  var pending = null; // การกลับมาจาก redirect (ถ้ามี) — getSession รอผลก่อน

  var client = {
    auth: {
      getSession: function () {
        return (pending || Promise.resolve()).catch(function () {}).then(function () {
          var s = read();
          if (s && s.expires_at && s.expires_at * 1000 < Date.now()) { write(null); s = null; }
          // ต่ออายุเงียบ ๆ เมื่อเหลือน้อยกว่า 30 วัน (token ของ Supabase ช่วงเปลี่ยนผ่าน = ไม่มี expires_at แบบ dt1 → แลกเป็น dt1)
          if (s && (!/^dt1\./.test(s.access_token) || (s.expires_at && s.expires_at * 1000 - Date.now() < REFRESH_DAYS * 86400000))) {
            post('/v1/auth/refresh', {}, s.access_token).then(function (j) { var n = { access_token: j.token, expires_at: j.expires_at, user: { id: j.player_id, email: j.email || (s.user && s.user.email) || null } }; write(n); }).catch(function () {});
          }
          return { data: { session: s }, error: null };
        });
      },
      signOut: function () { write(null); fire('SIGNED_OUT', null); return Promise.resolve({ error: null }); },
      onAuthStateChange: function (f) { subs.push(f); return { data: { subscription: { unsubscribe: function () { subs = subs.filter(function (x) { return x !== f; }); } } } }; },
      signInWithOAuth: function () { return redirect(); },
      // DT-166 #dino-inapp-login: one-time email code (in-app browsers cannot use Google) → the same game session as Google
      methods: function () { return fetch(api + '/v1/auth/methods').then(function (r) { return r.json(); }).catch(function () { return { email: false }; }); },
      emailStart: function (email, lang) { return post('/v1/auth/email/start', { email: email, lang: lang }); },
      emailVerify: function (email, code) { return post('/v1/auth/email/verify', { email: email, code: code }).then(save); }
    }
  };

  // วางปุ่มของ Google แทนปุ่มเดิม · โหลดไม่ได้ / ในแอปแชท / ยังไม่มี CLIENT_ID → ปุ่มเดิม (redirect) ทำงานเหมือนเดิม
  function mount(btn, o) {
    o = o || {};
    if (!btn || !CLIENT_ID || inApp() || !window.crypto || !crypto.getRandomValues) return;
    var ready = false; setTimeout(function () { if (!ready && o.onSlow) o.onSlow(); }, 4000); // #dino-ads-fix: ช้าเกิน 4 วิ = ให้หน้าเกมโชว์ทางอีเมลไว้ก่อน (ยังรอปุ่ม Google ต่อ)
    loadGis().then(function () {
      ready = true;
      var nonce = rand(), box = document.createElement('div'); box.className = 'dt-gbtn';
      var tapAt = 0, got = false, stuckT = 0;
      // แตะแล้วกลับมาที่หน้าเกมแต่ไม่ได้ token (Android ปิดแท็บเกมระหว่างเปิดหน้า Google / ป๊อปอัปถูกบล็อก) → onStuck ให้หน้าเสนอวิธี redirect
      function check(ms) { clearTimeout(stuckT); stuckT = setTimeout(function () { if (tapAt && !got && !document.hidden && o.onStuck) o.onStuck(); }, ms); }
      document.addEventListener('visibilitychange', function () { if (btn.__gbox === box && tapAt && !got && !document.hidden) check(4000); });
      google.accounts.id.initialize({ client_id: CLIENT_ID, nonce: nonce, ux_mode: 'popup', auto_select: false, itp_support: true,
        callback: function (r) {
          got = true; clearTimeout(stuckT);
          if (o.onStart) o.onStart();
          exchange(r.credential, nonce).catch(function (e) { if (o.onError) o.onError('เข้าสู่ระบบไม่สำเร็จ (' + (e.code || e.message) + ') ลองใหม่อีกครั้ง'); });
        } });
      google.accounts.id.renderButton(box, { click_listener: function () { tapAt = Date.now(); check(30000); if (o.onTap) o.onTap(); }, type: 'standard', theme: 'filled_blue', size: 'large', shape: 'pill', text: 'signin_with', locale: (document.documentElement.lang || 'th'), width: Math.min(320, (btn.offsetWidth || 280)) });
      // ออกจากระบบแล้วกลับมาหน้าเข้าสู่ระบบ = วางใหม่ทับของเดิม (Kelvin 27 ต.ค. ภาพหน้าจอ: ปุ่ม Google ซ้อน 3 ปุ่มหลัง logout)
      if (btn.__gbox && btn.__gbox.parentNode) btn.__gbox.parentNode.removeChild(btn.__gbox);
      btn.__gbox = box; btn.hidden = true; btn.parentNode.insertBefore(box, btn);
    }).catch(function (e) { ready = true; if (o.onFallback) o.onFallback((e && e.message) || 'gis'); /* ปุ่มเดิมยังอยู่ (redirect) */ });
  }

  return {
    client: function (base) { api = base || ''; if (!pending) pending = fromRedirect(); if (pending) pending.catch(function (e) { fire('SIGN_IN_ERROR', e); }); return client; },
    mount: mount, ready: function () { return !!CLIENT_ID; }
  };
})();
