/* DinoTrak — AR กล้อง ระดับ B "เข็มทิศ" + P12b "วางบนพื้นจริง" (WebXR, Android Chrome · ดูท้ายไฟล์) (P12a · docs/AR-PVP-PLAN.md · Kelvin 25 ต.ค. 2569 "เพิ่ม AR: ถ่ายรูป/วิดีโอไดโนเสาร์ซ้อนกับโลกจริงผ่านกล้อง"
   · "#ไดโนเสาร์เดินข้างๆ AR และถ่ายรูป selfie avatar AR #เห็นคนอื่นๆและไดโนเสาร์ รอยแยกและศูนย์ติดตาม AR")
   · ภาพกล้อง (getUserMedia) เป็นพื้นหลัง + three.js โปร่งใสซ้อนทับ หมุนตามเซนเซอร์ทิศ (DeviceOrientation: Android = absolute, iPhone = webkitCompassHeading)
     ใช้ได้ทั้ง iPhone และ Android ทุกเครื่อง · ไม่มีเซนเซอร์/ทิศเพี้ยน = ลากจอหมุนมองเอง
   · ของรอบตัวตามทิศจริงจาก GPS: ไดโนเสาร์ที่รอยแยก (+ วงรอยแยก) รอยแยกร่องรอย เสาศูนย์ติดตาม ตัวละครเพื่อน/คนแถวนี้ (เฉพาะที่เปิดให้เห็นกันอยู่แล้ว A25)
     ระยะไกลย่อเข้ามา (ใกล้ ≤ 20 ม. = ขนาดและระยะจริง · ไกลกว่านั้นวางใกล้ลงแต่ขยายให้ยังเห็น) ป้ายบอกชื่อ + ระยะจริง · เรดาร์มุมจอ
   · คู่หูเดินข้าง ๆ (หันตามทิศที่ผู้เล่นหัน) · เซลฟี = กล้องหน้า ตัวละครของผู้เล่น + คู่หูยืนข้างผู้เล่น
   · ถ่ายรูป = ภาพกล้อง + ภาพ 3 มิติ + กรอบ/โลโก้ → บันทึก/แชร์ (Web Share) · วิดีโอ ≤ 15 วิ (MediaRecorder · ไม่อัดเสียง) เครื่องที่อัดไม่ได้ซ่อนปุ่ม
   · ความเป็นส่วนตัว: ภาพกล้องอยู่ในเครื่องเท่านั้น ไม่ส่งขึ้นเซิร์ฟเวอร์ ไม่เก็บ · ปิด AR = ปิดกล้องทันที (privacy.html ฉบับ 2026-10-26)
   window.DinoAR = { supported(), canRecord(), open(o), close(), isOpen() }
   o = { fix() → {lat,lng}|null, items() → [{ id, kind: dino|trace|station|player, lat, lng, name, species, len, mood, color, sym, cfg, seed }],
         buddy: { id, len } | null, me: { cfg, seed } | null, selfie: bool, focus: id, saver: bool } */
window.DinoAR = (function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var M = 111320, D2R = Math.PI / 180;
  var RANGE = { dino: 500, trace: 300, station: 1500, player: 300 }, MAXN = { dino: 8, trace: 8, station: 6, player: 8 };
  var EMO = { dino: '🦖', trace: '✨', station: '🛰️', player: '🧑' }, DOT = { dino: '#ff4fb8', trace: '#ffc94d', station: '#35f2ff', player: '#7dff9a' };
  var T = null, R = null, scene = null, cam = null, st = null, ori = null;

  function supported() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia); }
  function mime() {
    if (!window.MediaRecorder || !MediaRecorder.isTypeSupported) return '';
    var c = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    for (var i = 0; i < c.length; i++) if (MediaRecorder.isTypeSupported(c[i])) return c[i];
    return '';
  }
  function canRecord() { return !!(window.HTMLCanvasElement && HTMLCanvasElement.prototype.captureStream) && !!mime(); }
  var wrap = function (a) { a %= 360; return a < 0 ? a + 360 : a; };
  var sdiff = function (a, b) { var d = wrap(a - b); return d > 180 ? d - 360 : d; };
  function vib(p) { try { if (window.FX && FX.vib) FX.vib(p); else if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }
  function sfx(n) { try { if (window.FX) FX.sfx(n); } catch (e) {} }
  function msg(t) { var m = $('dt-armsg'); m.textContent = t || ''; m.hidden = !t; }

  // ── เซนเซอร์ทิศ ──
  // three.js DeviceOrientationControls: กล้องมองออกหลังเครื่อง · alpha = 0 → มองไปทิศเหนือ (-Z) · +X = ตะวันออก (ตรงกับชั้น 3 มิติบนแผนที่)
  function onOri(e) {
    if (e.alpha == null) return;
    ori.got = true; ori.a = e.alpha; ori.b = e.beta; ori.g = e.gamma;
    if (e.webkitCompassHeading != null && e.webkitCompassAccuracy !== -1) { // iPhone: alpha เริ่มจากทิศที่เปิดหน้าเว็บ → ชดเชยด้วยเข็มทิศ (กรองให้นิ่ง)
      var want = wrap(360 - e.webkitCompassHeading - e.alpha);
      ori.off = ori.abs ? wrap(ori.off + sdiff(want, ori.off) * 0.08) : want; ori.abs = true;
    } else if (e.absolute || e.type === 'deviceorientationabsolute') { ori.off = 0; ori.abs = true; }
  }
  var oriEvt = function () { return 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation'; };
  function screenAngle() { return (screen.orientation && screen.orientation.angle) || +window.orientation || 0; }
  var EU = null, Q1 = null, Q0 = null, ZEE = null;
  function aimCam() {
    if (st.selfie) { cam.position.set(0, 1.45, 0); cam.rotation.set(-0.12, 0, 0); return; }
    var a = ori.got ? ori.a + ori.off - ori.yaw : -ori.yaw, b = ori.got ? ori.b : 90 + ori.pitch, g = ori.got ? ori.g : 0;
    EU.set(b * D2R, a * D2R, -g * D2R, 'YXZ'); cam.quaternion.setFromEuler(EU); cam.quaternion.multiply(Q1); cam.quaternion.multiply(Q0.setFromAxisAngle(ZEE, -screenAngle() * D2R));
    cam.position.set(0, 1.5, 0);
  }
  // ทิศที่กล้องหัน (องศาจากเหนือตามเข็ม) — ใช้กับคู่หู เรดาร์ เอฟเฟกต์มองเจอ
  var FWD = null;
  function heading() { FWD.set(0, 0, -1).applyQuaternion(cam.quaternion); return wrap(Math.atan2(FWD.x, -FWD.z) / D2R); }

  // ── ฉาก ──
  function init() {
    T = window.THREE; if (R) return;
    R = new T.WebGLRenderer({ canvas: $('dt-arcanvas'), antialias: true, alpha: true });
    R.setClearColor(0x000000, 0);
    scene = new T.Scene(); cam = new T.PerspectiveCamera(62, 1, 0.1, 3000);
    if (window.Dino3D) Dino3D.lights(scene); else scene.add(new T.HemisphereLight('#ffffff', '#7a8f6a', 1));
    EU = new T.Euler(); Q1 = new T.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); Q0 = new T.Quaternion(); ZEE = new T.Vector3(0, 0, 1); FWD = new T.Vector3();
  }
  function size() {
    var w = window.innerWidth || 384, h = window.innerHeight || 830;
    R.setPixelRatio(st && st.saver ? 1 : Math.min(2, window.devicePixelRatio || 1)); R.setSize(w, h, false);
    cam.aspect = w / h; cam.updateProjectionMatrix();
  }
  // ระยะที่วาง (ม.) และตัวคูณขนาด: ใกล้ = จริง · ไกล = ย่อระยะเข้ามา ขยายตัวให้ยังเห็น (ป้ายบอกระยะจริง)
  // ไม่ใกล้กว่า 6 ม. (ยืนอยู่ที่ศูนย์ = เสาไม่บังทั้งจอ) · สูงบนจออย่างน้อย ~5° (ไดโนเสาร์) / ~3.5° (อื่น ๆ) ให้ตัวเล็กที่ไกลยังเห็น
  var MINA = { dino: 0.09, player: 0.07, trace: 0.06, station: 0.06 };
  function place(d, kind, h) { var dd = d <= 20 ? Math.max(6, d) : Math.min(80, 20 + (d - 20) * 0.35); return { dd: dd, k: Math.max(1, dd / 22, (MINA[kind] || 0.06) * dd / Math.max(0.3, h || 2)) }; }
  function bearing(a, b) { var c = Math.cos(a.lat * D2R), dx = (b.lng - a.lng) * M * c, dy = (b.lat - a.lat) * M; return { d: Math.sqrt(dx * dx + dy * dy), deg: wrap(Math.atan2(dx, dy) / D2R) }; }

  function build(it) {
    var obj = null, ring = null, h = 2;
    try {
      if (it.kind === 'dino' && window.Dino3D) {
        obj = Dino3D.build(it.species, it.len || 3, {}); Dino3D.setMood(obj, it.mood === 'tame' ? 'tame' : 'fierce'); h = obj.userData.size ? obj.userData.size.y : 2;
        if (window.Props3D && it.mood !== 'tame') { ring = Props3D.build('portal', it.color || '#35f2ff'); ring.scale.setScalar(Math.max(1.2, (obj.userData.len || 3) * 0.45)); }
      } else if (it.kind === 'trace' && window.Props3D) { obj = Props3D.build('trace', { color: it.color, sym: it.sym }); h = 2.2; }
      else if (it.kind === 'station' && window.Props3D) { obj = Props3D.build('station', it.color || '#c9d3ff'); h = 4.4; }
      else if (it.kind === 'player' && window.DinoAvatar) { obj = DinoAvatar.build(it.cfg || {}, it.seed || it.id, { lite: true }); h = 1.8; }
    } catch (e) { obj = null; }
    if (!obj) return null;
    var g = new T.Group(); g.add(obj); if (ring) g.add(ring); g.add(shadowOf(it.kind === 'dino' ? (obj.userData.len || it.len || 3) * 0.32 : SHR[it.kind] || 0.6)); scene.add(g);
    var tag = document.createElement('div'); tag.className = 'dt-artag k-' + it.kind; $('dt-arlabels').appendChild(tag);
    return { it: it, g: g, obj: obj, ring: ring, h: h, tag: tag, roared: 0, mood: it.mood, rage: 0 };
  }
  // เงาใต้เท้า: ของทุกชิ้นยืนบนพื้น (ระดับ y = 0 ใต้กล้อง 1.5 ม.) ไม่ลอย (Kelvin 26 ต.ค.)
  var SHR = { trace: 0.8, station: 1.1, player: 0.38 }, SHM = null;
  function shadowOf(r) {
    if (!SHM) { var c = document.createElement('canvas'); c.width = c.height = 64; var x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(0.6, 'rgba(0,0,0,.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      SHM = new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false }); }
    var m = new T.Mesh(new T.PlaneGeometry(r * 2, r * 2), SHM); m.rotation.x = -Math.PI / 2; m.position.y = 0.02; m.renderOrder = -1; return m;
  }
  function drop(id) { var e = st.ents[id]; if (!e) return; scene.remove(e.g); e.tag.remove(); delete st.ents[id]; }
  // รายการของรอบตัว (เรียกทุก 1 วิ): ใกล้สุดของแต่ละชนิดตามจำนวนที่กำหนด
  function sync() {
    if (st.selfie) { Object.keys(st.ents).forEach(drop); return; }
    var p = st.o.fix && st.o.fix(); st.p = p;
    if (!p) { msg('รอตำแหน่ง GPS ก่อน แล้วจะเห็นของรอบตัว'); return; }
    if ($('dt-armsg').textContent === 'รอตำแหน่ง GPS ก่อน แล้วจะเห็นของรอบตัว') msg('');
    var list = [], n = {};
    (st.o.items ? st.o.items() : []).forEach(function (it) { var b = bearing(p, it); if (b.d <= (RANGE[it.kind] || 300)) list.push({ it: it, b: b }); });
    list.sort(function (a, b) { return a.b.d - b.b.d; });
    var keep = {};
    list.forEach(function (x) { n[x.it.kind] = (n[x.it.kind] || 0) + 1; if (n[x.it.kind] > (MAXN[x.it.kind] || 6)) return; keep[x.it.id] = x; });
    Object.keys(st.ents).forEach(function (id) { var e = st.ents[id]; if (!keep[id] || (e.it.kind === 'dino' && e.it.species !== keep[id].it.species)) drop(id); });
    Object.keys(keep).forEach(function (id) {
      var x = keep[id], e = st.ents[id] || (st.ents[id] = build(x.it)); if (!e) { delete st.ents[id]; return; }
      if (e.it.kind === 'dino' && x.it.mood !== e.mood && window.Dino3D) { e.mood = x.it.mood; Dino3D.setMood(e.obj, x.it.mood === 'tame' ? 'tame' : 'fierce'); if (e.ring) e.ring.visible = x.it.mood !== 'tame'; }
      e.it = x.it; e.b = x.b; var pl = place(x.b.d, x.it.kind, e.h); e.dd = pl.dd; e.k = pl.k;
      e.g.position.set(Math.sin(x.b.deg * D2R) * pl.dd, 0, -Math.cos(x.b.deg * D2R) * pl.dd); e.g.scale.setScalar(pl.k);
      // หันหน้าหาผู้เล่น (สถานี/ร่องรอยหันป้ายมาทางผู้เล่น)
      e.g.rotation.y = Math.PI - wrap(x.b.deg + 180) * D2R;
    });
    if (st.o.focus && st.ents[st.o.focus] && !st.focused) { st.focused = true; ori.yaw = wrap(ori.yaw + sdiff(st.ents[st.o.focus].b.deg, heading())); }
    hint();
  }
  function hint() {
    var ids = Object.keys(st.ents), h = $('dt-arhint');
    if (st.selfie) { h.textContent = 'เซลฟีกับตัวละครและคู่หู · กดปุ่มกลางถ่ายรูป'; return; }
    if (!ids.length) { h.textContent = st.p ? 'ไม่มีไดโนเสาร์หรือศูนย์ติดตามใกล้ ๆ ลองเดินไปทางอื่น' : 'รอตำแหน่ง GPS…'; return; }
    h.textContent = ori.got && ori.abs ? 'หมุนตัวหาไดโนเสาร์รอบ ๆ · ดูจุดบนเรดาร์' : 'ลากจอเพื่อหมุนมองรอบตัว (เครื่องนี้ไม่มีเข็มทิศ)';
  }

  // ── คู่หูเดินข้าง ๆ / ตัวละครในเซลฟี ──
  function buddyBuild() {
    var b = st.o.buddy; if (!b || !b.id || !window.Dino3D) return;
    try { st.buddy = Dino3D.build(b.id, b.len || 3, { show: true, face: 'buddy' }); } catch (e) { st.buddy = null; return; }
    Dino3D.setMood(st.buddy, 'tame'); var L = st.buddy.userData.len || 3; st.buddy.scale.setScalar(Math.min(1, 2 / L)); // ใกล้กล้อง: ยาวไม่เกิน ~2 ม.
    st.bs = { yaw: null, x: 0, z: 0 }; scene.add(st.buddy);
  }
  function meBuild() {
    if (!st.o.me || !window.DinoAvatar) return;
    try { st.me = DinoAvatar.build(st.o.me.cfg || {}, st.o.me.seed || 'me', {}); } catch (e) { st.me = null; return; }
    scene.add(st.me); if (DinoAvatar.emote) DinoAvatar.emote(st.me, 'wave');
  }
  function companions(dt, t) {
    if (st.me) st.me.visible = st.selfie;
    if (st.selfie) {
      if (st.me) { st.me.position.set(-0.55, 0, -3.4); st.me.rotation.y = 0.2; DinoAvatar.animate(st.me, dt, 0, t); }
      if (st.buddy) { st.buddy.position.set(0.9, 0, -3.8); st.buddy.rotation.y = -0.45; Dino3D.animate(st.buddy, dt, t, 0); }
      return;
    }
    if (!st.buddy) return;
    // ยืนเยื้องขวาหน้า ~2.4 ม. หันไปทางเดียวกับผู้เล่น · หันตัวเร็ว = วิ่งตาม
    var hd = heading(), s = st.bs; if (s.yaw == null) s.yaw = hd;
    var d = sdiff(hd, s.yaw), sp = 0; s.yaw = wrap(s.yaw + d * Math.min(1, dt * 2.2)); if (Math.abs(d) > 4) sp = Math.min(3, Math.abs(d) * 0.05);
    var a = (s.yaw + 28) * D2R, r = 2.4 + (st.buddy.userData.len || 2) * Math.min(1, 2 / (st.buddy.userData.len || 2)) * 0.3;
    st.buddy.position.set(Math.sin(a) * r, 0, -Math.cos(a) * r); st.buddy.rotation.y = Math.PI - s.yaw * D2R;
    Dino3D.animate(st.buddy, dt, t, sp);
  }

  // ── วาดทุกเฟรม ──
  var P = null;
  function frame(now) {
    if (!st) return;
    st.raf = requestAnimationFrame(frame);
    var gap = st.saver ? 66 : 33; if (now - st.last < gap) return;
    var dt = Math.min(0.1, (now - st.last) / 1000), t = now / 1000; st.last = now;
    aimCam(); companions(dt, t);
    var hd = heading(), W = window.innerWidth || 384, H = window.innerHeight || 830;
    Object.keys(st.ents).forEach(function (id) {
      var e = st.ents[id], it = e.it;
      if (it.kind === 'dino' && window.Dino3D) Dino3D.animate(e.obj, dt, t, e.rage > 0 ? (e.obj.userData.len || 3) * 0.6 : 0);
      else if (it.kind === 'player' && window.DinoAvatar) DinoAvatar.animate(e.obj, dt, 0, t);
      else if (e.obj.userData.spin) e.obj.userData.spin(dt);
      if (e.ring && e.ring.userData.spin) e.ring.userData.spin(dt);
      // มองเจอ (ห่างกลางจอ ≤ 10°): วงรอยแยกส่องแสง · ไดโนเสาร์ที่อยู่ใกล้คำราม 1 ครั้ง
      var look = Math.abs(sdiff(e.b.deg, hd)) <= 10;
      e.tag.classList.toggle('focus', look);
      if (e.ring) e.ring.scale.setScalar(Math.max(1.2, (e.obj.userData.len || 3) * 0.45) * (look ? 1.12 + Math.sin(t * 6) * 0.08 : 1));
      if (look && it.kind === 'dino' && it.mood !== 'tame' && e.b.d <= 80 && !e.roared) {
        e.roared = 1; e.rage = 2.5; sfx('roar'); vib([60, 40, 120]); if (window.Dino3D) Dino3D.setMood(e.obj, 'rampage');
      }
      if (e.rage > 0) { e.rage -= dt; if (e.rage <= 0 && window.Dino3D) Dino3D.setMood(e.obj, e.mood === 'tame' ? 'tame' : 'fierce'); }
      // ป้ายชื่อ + ระยะจริง เหนือหัว
      P.set(e.g.position.x, e.h * e.k + 0.4, e.g.position.z).project(cam);
      var vis = P.z < 1 && P.x > -1.2 && P.x < 1.2 && P.y > -1.2 && P.y < 1.3;
      e.tag.hidden = !vis;
      if (vis) {
        var tr = window.DT_I18N ? DT_I18N.t : String, txt = EMO[it.kind] + ' ' + tr(it.name || '') + ' · ' + tr(e.b.d >= 1000 ? (e.b.d / 1000).toFixed(1) + ' กม.' : Math.round(e.b.d) + ' ม.');
        if (e.tag.textContent !== txt) e.tag.textContent = txt;
        e.tag.style.transform = 'translate(' + Math.round((P.x + 1) / 2 * W) + 'px,' + Math.round((1 - P.y) / 2 * H) + 'px) translate(-50%,-100%)';
      }
    });
    if (window.Toon && Toon.render) Toon.render(R, scene, cam); else R.render(scene, cam);
    if (st.rec) { compose(st.rec.cv, true); st.rec.t = (now - st.rec.at) / 1000; $('dt-arrec').textContent = '⏹ ' + Math.ceil(15 - st.rec.t); if (st.rec.t >= 15) recStop(); }
    if (now - st.radarAt > 200) { st.radarAt = now; radar(hd); }
  }
  // เรดาร์มุมจอ: บนสุด = ทิศที่หัน · จุดสีตามชนิด (ระยะ ≤ 500 ม. ตามสเกลราก)
  function radar(hd) {
    var cv = $('dt-arradar'), c = cv.getContext('2d'), s = cv.width, m = s / 2; c.clearRect(0, 0, s, s);
    c.fillStyle = 'rgba(8,14,40,.62)'; c.beginPath(); c.arc(m, m, m - 2, 0, 7); c.fill();
    c.strokeStyle = 'rgba(53,242,255,.8)'; c.lineWidth = 2; c.stroke();
    c.fillStyle = 'rgba(53,242,255,.22)'; c.beginPath(); c.moveTo(m, m); c.arc(m, m, m - 4, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55); c.fill(); // มุมที่กล้องเห็น
    var n = (-hd - 90) * D2R; c.fillStyle = '#ff5a5a'; c.font = 'bold ' + Math.round(s / 8) + 'px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('N', m + Math.cos(n) * (m - 11), m + Math.sin(n) * (m - 11));
    Object.keys(st.ents).forEach(function (id) {
      var e = st.ents[id], a = (e.b.deg - hd - 90) * D2R, r = Math.min(1, Math.sqrt(e.b.d / 500)) * (m - 10);
      c.fillStyle = DOT[e.it.kind] || '#fff'; c.beginPath(); c.arc(m + Math.cos(a) * r, m + Math.sin(a) * r, e.it.kind === 'dino' ? 4.5 : 3.5, 0, 7); c.fill();
    });
    c.fillStyle = '#fff'; c.beginPath(); c.arc(m, m, 3, 0, 7); c.fill();
  }

  // ── ภาพรวม (กล้อง + 3 มิติ + กรอบ) ──
  function compose(cv, drawn) {
    var w = cv.width, h = cv.height, c = cv.getContext('2d'), v = $('dt-arvideo');
    c.fillStyle = '#0b1230'; c.fillRect(0, 0, w, h);
    if (v.videoWidth) {
      var s = Math.max(w / v.videoWidth, h / v.videoHeight), vw = v.videoWidth * s, vh = v.videoHeight * s;
      c.save(); if (st.selfie) { c.translate(w, 0); c.scale(-1, 1); } c.drawImage(v, (w - vw) / 2, (h - vh) / 2, vw, vh); c.restore();
    }
    if (!drawn) { if (window.Toon && Toon.render) Toon.render(R, scene, cam); else R.render(scene, cam); } // วาดใหม่ทันทีก่อนคัดลอก (บัฟเฟอร์ WebGL ไม่เก็บไว้) · ในเฟรมเดียวกันไม่ต้องวาดซ้ำ
    c.drawImage(R.domElement, 0, 0, w, h);
    var u = Math.max(2, Math.round(Math.min(w, h) / 160));
    c.strokeStyle = 'rgba(53,242,255,.9)'; c.lineWidth = u * 2; c.strokeRect(u * 3, u * 3, w - u * 6, h - u * 6);
    c.font = 'bold ' + u * 9 + 'px sans-serif'; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.fillStyle = 'rgba(8,14,40,.55)'; var label = '🦖 DinoTrak · dinotrak.com', tw = c.measureText(label).width;
    c.fillRect(u * 7, h - u * 22, tw + u * 8, u * 13); c.fillStyle = '#fff'; c.fillText(label, u * 11, h - u * 12);
  }
  function stamp() { var d = new Date(), p = function (n) { return ('0' + n).slice(-2); }; return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()); }
  function shot() {
    if (!st || st.rec) return;
    var cv = document.createElement('canvas'); cv.width = R.domElement.width; cv.height = R.domElement.height;
    compose(cv); sfx('crack'); vib(30); if (window.FX && FX.flash) FX.flash('#ffffff', 220);
    if (st.me && st.selfie && DinoAvatar.emote) DinoAvatar.emote(st.me, 'cheer');
    cv.toBlob(function (b) { if (b) result(b, 'image', 'dinotrak-' + stamp() + '.jpg'); }, 'image/jpeg', 0.92);
    if (window.__dtAR) window.__dtAR.shots++;
  }
  function recStart() {
    if (!st || st.rec || !canRecord()) return;
    var cv = document.createElement('canvas'), k = Math.min(1, 1280 / Math.max(R.domElement.width, R.domElement.height));
    cv.width = Math.round(R.domElement.width * k / 2) * 2; cv.height = Math.round(R.domElement.height * k / 2) * 2; compose(cv);
    var type = mime(), rec, chunks = [];
    try { rec = new MediaRecorder(cv.captureStream(30), { mimeType: type, videoBitsPerSecond: 4000000 }); } catch (e) { msg('เครื่องนี้ถ่ายวิดีโอไม่ได้ ถ่ายรูปแทนได้'); return; }
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = function () { if (!chunks.length) return; var b = new Blob(chunks, { type: type.split(';')[0] }); result(b, 'video', 'dinotrak-' + stamp() + (/mp4/.test(type) ? '.mp4' : '.webm')); };
    st.rec = { cv: cv, r: rec, at: performance.now(), t: 0 }; rec.start(500);
    $('dt-arrec').classList.add('on'); $('dt-arrec').setAttribute('aria-pressed', 'true'); sfx('lock'); vib(40);
  }
  function recStop() {
    if (!st || !st.rec) return;
    var r = st.rec.r; st.rec = null; try { r.stop(); } catch (e) {}
    var b = $('dt-arrec'); b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); b.textContent = '⏺';
  }
  // ผลที่ถ่าย: บันทึก (ดาวน์โหลดในเครื่อง) หรือแชร์ (Web Share) — ไม่มีอะไรส่งขึ้นเซิร์ฟเวอร์
  function result(blob, kind, name) {
    if (!st) return;
    if (st.url) URL.revokeObjectURL(st.url);
    st.url = URL.createObjectURL(blob); st.blob = blob; st.name = name;
    var img = $('dt-arimg'), clip = $('dt-arclip');
    img.hidden = kind !== 'image'; clip.hidden = kind !== 'video';
    if (kind === 'image') img.src = st.url; else { clip.src = st.url; }
    var file = null; try { file = new File([blob], name, { type: blob.type }); } catch (e) {}
    $('dt-arshare').hidden = !(file && navigator.canShare && navigator.canShare({ files: [file] }));
    st.file = file; $('dt-arresult').hidden = false;
  }
  function save() { var a = document.createElement('a'); a.href = st.url; a.download = st.name; document.body.appendChild(a); a.click(); a.remove(); }
  function share() { if (!st.file) return; navigator.share({ files: [st.file], title: 'DinoTrak', text: 'เจอไดโนเสาร์ใน DinoTrak · dinotrak.com' }).catch(function () {}); }

  // ── กล้อง ──
  function camera(selfie) {
    var v = $('dt-arvideo');
    if (st.stream) { st.stream.getTracks().forEach(function (t) { t.stop(); }); st.stream = null; }
    v.classList.toggle('mirror', !!selfie);
    if (!supported()) { msg('เบราว์เซอร์นี้เปิดกล้องไม่ได้ ยังดูไดโนเสาร์รอบตัวได้'); return Promise.resolve(); }
    return navigator.mediaDevices.getUserMedia({ video: { facingMode: selfie ? 'user' : { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      .then(function (s) { if (!st) { s.getTracks().forEach(function (t) { t.stop(); }); return; } st.stream = s; v.srcObject = s; var p = v.play(); if (p && p.catch) p.catch(function () {}); msg(''); })
      .catch(function (e) { msg(e && e.name === 'NotAllowedError' ? 'ไม่ได้รับสิทธิ์ใช้กล้อง เปิดได้ที่การตั้งค่าเว็บไซต์ของเบราว์เซอร์ (ยังดูไดโนเสาร์รอบตัวได้)' : 'เปิดกล้องไม่ได้ ยังดูไดโนเสาร์รอบตัวได้'); });
  }
  function flip() {
    if (!st || st.rec) return;
    st.selfie = !st.selfie; $('dt-arflip').setAttribute('aria-pressed', String(st.selfie)); $('dt-arradar').hidden = st.selfie; $('dt-arfloor').hidden = !st.xrOk || st.selfie;
    if (st.selfie && !st.me) meBuild();
    if (st.me && st.selfie && DinoAvatar.emote) DinoAvatar.emote(st.me, 'wave');
    camera(st.selfie); sync(); hint();
  }

  // ── ลากจอหมุนมอง (ไม่มีเซนเซอร์ หรือแก้ทิศเพี้ยน) ──
  var drag = null;
  function down(e) { if (e.target.closest('button,.dt-arresult')) return; drag = { x: e.clientX, y: e.clientY, yaw: ori.yaw, pitch: ori.pitch }; }
  function move(e) {
    if (!drag || st.selfie) return;
    var k = 62 / (window.innerHeight || 830);
    ori.yaw = wrap(drag.yaw - (e.clientX - drag.x) * k); // ลากโลกตามนิ้ว if (!ori.got) ori.pitch = Math.max(-40, Math.min(40, drag.pitch + (e.clientY - drag.y) * k));
  }
  function up() { drag = null; }

  function open(o) {
    if (st) return Promise.resolve(false);
    o = o || {};
    // iPhone: ขอสิทธิ์เซนเซอร์จากการแตะปุ่มเท่านั้น → เรียกทันทีในจังหวะเดียวกับการแตะ (ก่อนรออย่างอื่น)
    var perm = window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function' ? DeviceOrientationEvent.requestPermission().catch(function () { return 'denied'; }) : Promise.resolve('granted');
    st = { o: o, ents: {}, selfie: !!o.selfie, saver: !!o.saver, last: performance.now(), radarAt: 0, raf: 0, stream: null, rec: null, p: null, focused: false };
    ori = { got: false, abs: false, a: 0, b: 90, g: 0, off: 0, yaw: 0, pitch: 0 };
    var dlg = $('dt-ar'); $('dt-arresult').hidden = true; msg(''); $('dt-arhint').textContent = 'กำลังเปิดกล้อง…';
    $('dt-arrec').hidden = !canRecord(); $('dt-arflip').setAttribute('aria-pressed', String(st.selfie)); $('dt-arradar').hidden = st.selfie;
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    var cam0 = camera(st.selfie);
    return window.DinoWorld.three().then(function () {
      if (!st) return false;
      init(); P = new T.Vector3(); size();
      buddyBuild(); if (st.selfie) meBuild();
      perm.then(function (r) { if (!st) return; if (r === 'granted') window.addEventListener(oriEvt(), onOri); hint(); });
      $('dt-arfloor').hidden = true; xrCheck().then(function (ok) { if (st) { st.xrOk = !!ok; $('dt-arfloor').hidden = !ok || st.selfie; } });
      window.addEventListener('resize', size);
      sync(); st.timer = setInterval(sync, 1000); st.raf = requestAnimationFrame(frame);
      if (window.__dtAR) window.__dtAR.opened++;
      return cam0.then(function () { return true; });
    }).catch(function () { msg('โหลดภาพ 3 มิติไม่ได้ ลองใหม่อีกครั้ง'); return false; });
  }
  function close() {
    if (!st) return;
    recStop();
    if (st.stream) st.stream.getTracks().forEach(function (t) { t.stop(); }); // ปิด AR = ปิดกล้องทันที
    $('dt-arvideo').srcObject = null;
    clearInterval(st.timer); cancelAnimationFrame(st.raf);
    window.removeEventListener('deviceorientationabsolute', onOri); window.removeEventListener('deviceorientation', onOri); window.removeEventListener('resize', size);
    Object.keys(st.ents).forEach(drop);
    if (st.buddy) scene.remove(st.buddy); if (st.me) scene.remove(st.me);
    if (st.url) URL.revokeObjectURL(st.url);
    var cb = st.o.onClose; st = null;
    var dlg = $('dt-ar'); if (dlg.open) { if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); }
    if (cb) try { cb(); } catch (e) {}
  }

  // ── P12b ยืนบนพื้นจริง (Kelvin 26 ต.ค. "แก้ตอนนี้เลย: ไดโนเสาร์ลอยตามทิศเข็มทิศ ยังไม่ได้ยืนบนพื้นจริง") ──
  // WebXR immersive-ar + hit-test (Android Chrome ที่มี "Google Play Services for AR") · กล้องจับพื้นจริง → วงเล็งบนพื้น → แตะ = ไดโนเสาร์ยืนตรงนั้น
  // ตัวอยู่กับที่บนพื้นจริง เดินวนรอบ/เข้าใกล้ได้ · ขนาดจริง ↔ ย่อพอดีห้อง · เลือกตัว: ไดโนเสาร์ใกล้ ๆ (รอยแยกรอบตัว) + คู่หู · วางได้ 6 ตัว
  // iPhone: Safari ยังไม่มี WebXR → ไม่มีปุ่มนี้ ใช้โหมดเข็มทิศ (มีเงาใต้เท้า) · รูปในโหมดนี้: เบราว์เซอร์ไม่ให้หน้าเว็บอ่านภาพกล้อง → จับภาพหน้าจอของมือถือ
  var xr = null;
  function xrCheck() {
    try { return navigator.xr && navigator.xr.isSessionSupported ? Promise.resolve(navigator.xr.isSessionSupported('immersive-ar')).catch(function () { return false; }) : Promise.resolve(false); }
    catch (e) { return Promise.resolve(false); }
  }
  function xrPicks(o) {
    var p = o.fix && o.fix(), out = [], seen = {};
    if (o.buddy && o.buddy.id) out.push({ species: o.buddy.id, len: o.buddy.len || 3, name: 'คู่หูของคุณ', mood: 'tame', d: -1 });
    (o.items ? o.items() : []).forEach(function (it) { if (it.kind === 'dino' && it.species) out.push({ species: it.species, len: it.len || 3, name: it.name, mood: it.mood, d: p ? bearing(p, it).d : 0, id: it.id }); });
    out.sort(function (a, b) { return a.d - b.d; });
    if (o.focus) out.sort(function (a, b) { return (b.id === o.focus) - (a.id === o.focus); });
    return out.filter(function (x) { if (seen[x.species]) return false; seen[x.species] = 1; return true; }).slice(0, 8);
  }
  function xrHint(t) { var tr = window.DT_I18N ? DT_I18N.t : String; $('dt-arxrhint').textContent = tr(t || (!xr.found ? 'ส่องกล้องลงพื้นช้า ๆ แล้วขยับมือถือนิดหน่อย จนเห็นวงกลมบนพื้น' : xr.placed.length ? 'แตะพื้นอีกที = วางอีกตัว · เดินวนรอบดูได้' : 'แตะจอเพื่อให้ไดโนเสาร์ยืนตรงวงกลม')); }
  function xrPickBtn() { var tr = window.DT_I18N ? DT_I18N.t : String, pk = xr.picks[xr.i]; $('dt-arxrpick').textContent = '🦖 ' + tr(pk.name || '') + (xr.picks.length > 1 ? ' ⇄' : ''); }
  function xrStart() {
    if (!st || xr || !T || !R) return;
    var o = st.o, picks = xrPicks(o);
    if (!picks.length) { msg('ไม่มีไดโนเสาร์ใกล้ ๆ ให้วาง · เดินไปใกล้รอยแยก หรือเลือกคู่หูจากสมุดบันทึก'); return; }
    var opts = { requiredFeatures: ['hit-test'], optionalFeatures: ['dom-overlay', 'light-estimation'], domOverlay: { root: $('dt-arxr') } };
    if (window.__dtAR) window.__dtAR.xrReq = opts;
    // กล้องเดิมต้องปิดก่อน (WebXR ใช้กล้องเอง) · เรียกในจังหวะแตะปุ่มทันที
    if (st.stream) { st.stream.getTracks().forEach(function (t) { t.stop(); }); st.stream = null; }
    var req; try { req = navigator.xr.requestSession('immersive-ar', opts); } catch (e) { req = Promise.reject(e); }
    Promise.resolve(req).then(function (s) { close(); xrRun(s, o, picks); }).catch(function (e) {
      if (!st) return; var why = 'เปิดโหมดวางบนพื้นจริงไม่ได้ในเครื่องนี้ (' + ((e && e.name) || 'error') + ') · ใช้โหมดเข็มทิศแทน';
      Promise.resolve(camera(st.selfie)).then(function () { if (st) msg(why); }); // กล้องเดิมกลับมาก่อน (มันล้างข้อความ) แล้วค่อยบอก
      if (window.__dtAR) window.__dtAR.xrErr = (e && e.message) || String(e);
    });
  }
  function xrRun(s, o, picks) {
    var sc = new T.Scene(); if (window.Dino3D) Dino3D.lights(sc); else sc.add(new T.HemisphereLight('#ffffff', '#7a8f6a', 1));
    var ret = new T.Mesh(new T.RingGeometry(0.2, 0.28, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x35f2ff, transparent: true, opacity: 0.9 }));
    ret.matrixAutoUpdate = false; ret.visible = false; sc.add(ret);
    xr = { s: s, sc: sc, cam: new T.PerspectiveCamera(70, 1, 0.05, 500), ret: ret, hit: null, picks: picks, i: 0, real: true, placed: [], found: false, last: performance.now() };
    $('dt-arxr').hidden = false; $('dt-arxrsize').setAttribute('aria-pressed', 'true'); xrPickBtn(); xrHint();
    R.xr.enabled = true; R.xr.setReferenceSpaceType('local');
    Promise.resolve(R.xr.setSession(s)).catch(function () {});
    s.requestReferenceSpace('viewer').then(function (vs) { return s.requestHitTestSource({ space: vs }); }).then(function (src) { if (xr) xr.hit = src; })
      .catch(function () { if (xr) xrHint('เครื่องนี้หาพื้นไม่ได้ ลองที่สว่างขึ้น'); });
    s.addEventListener('select', xrPlace);
    s.addEventListener('end', xrEnd);
    R.setAnimationLoop(xrFrame);
    if (window.__dtAR) window.__dtAR.xr++;
  }
  var XP = null, XQ = null, XS = null, XC = null;
  function xrFrame(time, frame) {
    if (!xr) return;
    var now = performance.now(), dt = Math.min(0.1, (now - xr.last) / 1000), t = now / 1000; xr.last = now;
    if (frame && xr.hit) {
      var ref = R.xr.getReferenceSpace(), res = frame.getHitTestResults(xr.hit), pose = res.length && res[0].getPose(ref);
      if (pose) { xr.ret.visible = true; xr.ret.matrix.fromArray(pose.transform.matrix); if (!xr.found) { xr.found = true; xrHint(); vib(30); } } else xr.ret.visible = false;
    }
    xr.placed.forEach(function (p) {
      if (window.Dino3D) Dino3D.animate(p.obj, dt, t, p.rage > 0 ? p.len * 0.6 : 0);
      if (p.rage > 0) { p.rage -= dt; if (p.rage <= 0 && window.Dino3D) Dino3D.setMood(p.obj, p.mood); }
    });
    R.render(xr.sc, xr.cam);
  }
  function xrPlace() {
    if (!xr) return;
    if (!xr.ret.visible) { xrHint('ยังไม่เห็นพื้น · ส่องกล้องลงพื้นช้า ๆ ให้เห็นวงกลมก่อน'); return; }
    var pk = xr.picks[xr.i], obj = null;
    try { obj = Dino3D.build(pk.species, pk.len, {}); } catch (e) { obj = null; }
    if (!obj) return;
    XP = XP || new T.Vector3(); XQ = XQ || new T.Quaternion(); XS = XS || new T.Vector3(); XC = XC || new T.Vector3();
    xr.ret.matrix.decompose(XP, XQ, XS);
    var len = obj.userData.len || pk.len || 3, g = new T.Group(); g.add(obj); g.add(shadowOf(len * 0.32));
    g.position.copy(XP); g.scale.setScalar(xr.real ? 1 : Math.min(1, 1.6 / Math.max(0.4, len)));
    R.xr.getCamera(xr.cam).getWorldPosition(XC); g.rotation.y = Math.atan2(XC.x - XP.x, XC.z - XP.z); // หันหน้าหาผู้เล่น
    var mood = pk.mood === 'tame' ? 'tame' : 'fierce';
    if (window.Dino3D) Dino3D.setMood(obj, mood === 'tame' ? 'tame' : 'rampage');
    xr.sc.add(g); xr.placed.push({ g: g, obj: obj, mood: mood, rage: mood === 'tame' ? 0 : 2.2, len: len, real: len });
    if (mood !== 'tame') sfx('roar'); vib([40, 30, 90]);
    while (xr.placed.length > 6) xr.sc.remove(xr.placed.shift().g);
    xrHint();
  }
  function xrSize() {
    if (!xr) return; xr.real = !xr.real; $('dt-arxrsize').setAttribute('aria-pressed', String(xr.real));
    var tr = window.DT_I18N ? DT_I18N.t : String; $('dt-arxrsize').textContent = tr(xr.real ? '📏 ขนาดจริง' : '🔍 ย่อพอดีห้อง');
    xr.placed.forEach(function (p) { p.g.scale.setScalar(xr.real ? 1 : Math.min(1, 1.6 / Math.max(0.4, p.len))); });
  }
  function xrEnd() {
    if (!xr) return;
    R.setAnimationLoop(null); R.xr.enabled = false;
    if (xr.hit && xr.hit.cancel) try { xr.hit.cancel(); } catch (e) {}
    xr = null; $('dt-arxr').hidden = true; size0();
  }
  function size0() { try { var w = window.innerWidth || 384, h = window.innerHeight || 830; R.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); R.setSize(w, h, false); } catch (e) {} }
  function xrExit() { if (xr) { try { xr.s.end(); } catch (e) { xrEnd(); } } }

  function wire() {
    var dlg = $('dt-ar'); if (!dlg) return;
    $('dt-arclose').addEventListener('click', close);
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
    dlg.addEventListener('close', function () { if (st && !dlg.open) close(); }); // (เหตุการณ์ close มาทีหลัง — เปิดใหม่ทันทีแล้วต้องไม่ถูกปิดตาม) // ปิดจากที่อื่น (ปุ่มย้อนกลับของมือถือ) = ปิดกล้องด้วย
    $('dt-arshot').addEventListener('click', shot);
    $('dt-arrec').addEventListener('click', function () { if (st && st.rec) recStop(); else recStart(); });
    $('dt-arflip').addEventListener('click', flip);
    $('dt-arfloor').addEventListener('click', xrStart);
    $('dt-arxrclose').addEventListener('click', xrExit);
    $('dt-arxrpick').addEventListener('click', function () { if (!xr) return; xr.i = (xr.i + 1) % xr.picks.length; xrPickBtn(); });
    $('dt-arxrsize').addEventListener('click', xrSize);
    $('dt-arxrclear').addEventListener('click', function () { if (!xr) return; xr.placed.forEach(function (p) { xr.sc.remove(p.g); }); xr.placed = []; xrHint(); });
    // แตะปุ่มบนชั้นซ้อน ≠ แตะวางไดโนเสาร์
    $('dt-arxr').addEventListener('beforexrselect', function (e) { if (e.target.closest('button')) e.preventDefault(); });
    $('dt-arsave').addEventListener('click', save);
    $('dt-arshare').addEventListener('click', share);
    $('dt-arback').addEventListener('click', function () { $('dt-arresult').hidden = true; var c = $('dt-arclip'); try { c.pause(); } catch (e) {} });
    dlg.addEventListener('pointerdown', down); dlg.addEventListener('pointermove', move); dlg.addEventListener('pointerup', up); dlg.addEventListener('pointercancel', up);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();

  var api = { supported: supported, canRecord: canRecord, open: open, close: close, isOpen: function () { return !!st; } };
  // เทสต์อ่าน/หมุนมอง (หน้าเทสต์มี ?api= เท่านั้น)
  if (/[?&]api=/.test(location.search)) window.__dtAR = {
    opened: 0, shots: 0, xr: 0, xrReq: null, xrErr: null, xrOn: function () { return !!xr; }, xrPlaceAt: function (x, z) { if (!xr) return false; xr.ret.matrix.makeTranslation(x, -1.4, z); xr.ret.visible = true; xrPlace(); return xr.placed.length; }, xrPlaced: function () { return xr ? xr.placed.map(function (p) { return { x: +p.g.position.x.toFixed(2), y: +p.g.position.y.toFixed(2), z: +p.g.position.z.toFixed(2), s: +p.g.scale.x.toFixed(3), len: p.len }; }) : null; }, xrSize: function () { xrSize(); }, xrExit: function () { xrExit(); },
    ents: function () { return st ? Object.keys(st.ents).map(function (id) { var e = st.ents[id]; return { id: id, kind: e.it.kind, species: e.it.species, d: Math.round(e.b.d), deg: Math.round(e.b.deg), shown: !e.tag.hidden, focus: e.tag.classList.contains('focus'), text: e.tag.textContent }; }) : []; },
    look: function (deg) { if (st) ori.yaw = wrap(deg); },
    heading: function () { return st ? Math.round(heading()) : null; },
    buddy: function () { return !!(st && st.buddy); }, me: function () { return !!(st && st.me && st.me.visible); },
    url: function () { return st && st.url; }, kind: function () { return st && st.blob && st.blob.type; }
  };
  return api;
})();
