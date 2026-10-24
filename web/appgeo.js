// RRevX Android app (TWA): ตำแหน่งจากแอปโดยตรง — Chrome ในแอปหาตำแหน่งเองไม่ได้บางเครื่อง (Samsung + Chrome 153, 13 ต.ค. 2569)
// แอป (GeoBridge.java) ส่ง MessagePort มาทาง postMessage ทุกครั้งที่หน้าโหลดเสร็จ (Chrome 115+, assetlinks use_as_origin)
// → ไฟล์นี้แทน navigator.geolocation.getCurrentPosition / watchPosition / clearWatch (+ permissions.query geolocation)
//   ด้วยตัวที่ถามแอป · โค้ดหน้าอื่น (R.getPosition, driver.js, Leaflet locate ฯลฯ) ไม่ต้องแก้
// · ทำงานเฉพาะในแอป Android (?app= / referrer android-app:// / sessionStorage rrev_app — แบบเดียวกับ pwa.js)
// · ต้องโหลดใน <head> แบบไม่ defer (ก่อนสคริปต์อื่นเรียก geolocation)
// · แอปยังไม่ส่ง port มาภายในเวลา (แอปเวอร์ชันเก่า / Chrome เก่า) = ใช้ geolocation ของ Chrome ตามเดิม
// · ?geobridge=0 = ปิดสะพาน (จำในแท็บนี้) ใช้ทดสอบ · window.RrxAppGeo.state() = สถานะ (ดูใน DevTools)
(function () {
  'use strict';
  var app = null, off = false;
  try {
    var q = new URLSearchParams(location.search);
    var qa = q.get('app');
    var ref = /^android-app:\/\/([\w.]+)/.exec(document.referrer || '');
    app = (qa && /^[\w.]{3,80}$/.test(qa) ? qa : null) || (ref && ref[1]) || sessionStorage.getItem('rrev_app');
    if (app) sessionStorage.setItem('rrev_app', app);
    if (q.get('geobridge') === '0') sessionStorage.setItem('rrev_geobridge', '0');
    if (q.get('geobridge') === '1') sessionStorage.removeItem('rrev_geobridge');
    off = sessionStorage.getItem('rrev_geobridge') === '0';
  } catch (e) {}
  var G = navigator.geolocation;
  if (!app || off || !G || !/android/i.test(navigator.userAgent || '')) return;

  var orig = { get: G.getCurrentPosition.bind(G), watch: G.watchPosition.bind(G), clear: G.clearWatch.bind(G) };
  var t0 = Date.now();
  var port = null, ready = false, info = {}, waiters = [], seq = 0, pend = {}, watches = {}, log = [];
  var note = function (s) { log.push(Math.round((Date.now() - t0) / 100) / 10 + 's ' + s); if (log.length > 40) log.shift(); };

  // ── ช่องจากแอป ────────────────────────────────────────────────────────────────
  // Chrome ส่งข้อความแรกพร้อม MessagePort มาที่ window (event.source = null — หน้าต่าง/iframe อื่นส่งแบบนี้ไม่ได้)
  window.addEventListener('message', function (e) {
    if (e.source !== null || !e.ports || !e.ports[0]) return;
    adopt(e.ports[0]);
    if (e.data) onMsg(e.data);
  });
  function adopt(p) {
    if (port === p) return;
    port = p;
    ready = false;
    port.onmessage = function (ev) { onMsg(ev.data); };
    note('port');
    send({ rrx: 'hi', v: 1 });
  }
  function send(o) { try { port && port.postMessage(JSON.stringify(o)); } catch (e) { note('send failed ' + e); } }
  function onMsg(d) {
    var m;
    try { m = typeof d === 'string' ? JSON.parse(d) : d; } catch (e) { return; }
    if (!m || typeof m !== 'object' || !m.rrx) return;
    if (m.rrx === 'hello') {
      var first = !ready;
      ready = true; info = m;
      note('hello perm=' + m.perm + ' fg=' + m.fg + ' fgs=' + m.fgs + ' on=' + m.on);
      if (first) { var w = waiters; waiters = []; w.forEach(function (f) { f(true); }); }
      // แอปเริ่มช่องใหม่ (หน้าโหลดใหม่ / แอปรีเซ็ต) = ขอติดตามตำแหน่งที่ยังเปิดอยู่ใหม่
      Object.keys(watches).forEach(function (id) { var x = watches[id]; if (x.bridge) send({ rrx: 'watch', id: +id, hi: x.hi }); });
      return;
    }
    var id = m.id, p = pend[id], w2 = watches[id];
    if (m.rrx === 'pos') {
      var P = toPos(m);
      if (p) { delete pend[id]; clearTimeout(p.timer); p.ok && p.ok(P); }
      else if (w2 && w2.ok) w2.ok(P);
    } else if (m.rrx === 'err') {
      note('err ' + id + ' ' + m.code + ' ' + m.msg);
      if (m.msg === 'permission') info.perm = 'prompt';
      if (m.msg === 'need_fg') info.fg = false;
      var E = toErr(m.code || 2, m.msg);
      if (p) { delete pend[id]; clearTimeout(p.timer); p.err && p.err(E); }
      else if (w2 && w2.err) w2.err(E);
    }
  }
  function toPos(m) {
    var c = { latitude: +m.lat, longitude: +m.lng, accuracy: m.acc != null ? +m.acc : 9999, altitude: m.alt != null ? +m.alt : null, altitudeAccuracy: null,
      heading: m.hd != null ? +m.hd : null, speed: m.spd != null ? +m.spd : null };
    c.toJSON = function () { return { latitude: c.latitude, longitude: c.longitude, accuracy: c.accuracy, altitude: c.altitude, heading: c.heading, speed: c.speed }; };
    return { coords: c, timestamp: +m.ts || Date.now(), toJSON: function () { return { coords: c.toJSON(), timestamp: +m.ts || Date.now() }; } };
  }
  function toErr(code, msg) { return { code: code, message: msg || '', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }; }

  // รอช่องจากแอป: หน้าโหลดเสร็จ → แอปขอช่อง → Chrome ตรวจ assetlinks (ครั้งแรกอาจช้า) · ไม่มาภายในเวลา = ใช้ของ Chrome
  function whenReady(cb) {
    if (ready) return cb(true);
    var wait = Math.max(t0 + 8000 - Date.now(), port ? 4000 : 2500);
    var done = false;
    var f = function (r) { if (done) return; done = true; cb(r); };
    waiters.push(f);
    setTimeout(function () { if (!done) { note('no bridge after ' + wait + 'ms'); f(false); } }, wait);
  }

  // ── แทน navigator.geolocation ─────────────────────────────────────────────────────
  G.getCurrentPosition = function (ok, err, opt) {
    opt = opt || {};
    whenReady(function (r) {
      if (!r) return orig.get(ok, err, opt);
      var id = ++seq;
      var to = opt.timeout > 0 && opt.timeout < 60000 ? opt.timeout : 30000;
      var timer = setTimeout(function () {
        if (!pend[id]) return;
        delete pend[id]; send({ rrx: 'cancel', id: id }); note('timeout ' + id);
        err && err(toErr(3, 'timeout'));
      }, to + 1500); // แอปตอบเองเมื่อหมดเวลา (ส่งตำแหน่งดีที่สุดที่ได้) — ตัวนี้กันกรณีช่องหาย
      pend[id] = { ok: ok, err: err, timer: timer };
      send({ rrx: 'loc', id: id, hi: !!opt.enableHighAccuracy, age: +opt.maximumAge || 0, to: to });
    });
  };
  G.watchPosition = function (ok, err, opt) {
    opt = opt || {};
    var id = ++seq;
    var w = watches[id] = { ok: ok, err: err, hi: !!opt.enableHighAccuracy, bridge: false, nat: null };
    whenReady(function (r) {
      if (!watches[id]) return; // clearWatch ไปก่อนแล้ว
      if (r) { w.bridge = true; send({ rrx: 'watch', id: id, hi: w.hi }); }
      else w.nat = orig.watch(ok, err, opt);
    });
    return id;
  };
  G.clearWatch = function (id) {
    var w = watches[id];
    if (!w) return orig.clear(id);
    delete watches[id];
    if (w.nat != null) orig.clear(w.nat);
    else send({ rrx: 'unwatch', id: id });
  };
  // charge.js ฯลฯ เช็กสิทธิ์ก่อนหาตำแหน่งเอง → ตอบตามสิทธิ์ของแอป (ไม่ใช่ของ Chrome)
  var P = navigator.permissions;
  if (P && P.query) {
    var pq = P.query.bind(P);
    try {
      P.query = function (d) {
        if (!d || d.name !== 'geolocation') return pq(d);
        return new Promise(function (res) {
          whenReady(function (r) {
            if (!r) return res(pq(d));
            res({ name: 'geolocation', state: info.perm === 'granted' ? 'granted' : 'prompt', onchange: null,
              addEventListener: function () {}, removeEventListener: function () {} });
          });
        });
      };
    } catch (e) {}
  }

  window.RrxAppGeo = {
    state: function () { return { app: app, port: !!port, ready: ready, info: info, pending: Object.keys(pend).length, watches: Object.keys(watches).length, ms: Date.now() - t0, log: log.slice() }; },
    ready: function () { return ready; },
  };
})();
