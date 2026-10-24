/* DinoTrak — ของทุกชิ้นเป็น 3 มิติ (Kelvin 24 ต.ค. 2569: "ทุกอย่างในเกมเป็น 3D ทั้งหมด")
   · Props3D.build(kind, color) = โมเดลของในเกมจากรูปทรงพื้นฐานของ three.js (ไข่ กระดูก รอยเท้า ศิลาร่องรอย แปรง ค้อน ใบไม้ เนื้อ อำพัน สถานี วงรอยแยก)
   · Props3D.snap(kind, id, size) = ภาพนิ่ง 3 มิติ (PNG) ของไดโนเสาร์หรือของชิ้นนั้น — renderer เดียวใช้ร่วมกันทั้งหน้า เก็บไว้ในหน่วยความจำ
     ใช้แทนภาพ SVG ทุกที่ (หมุดบนแผนที่ รายการ การ์ด สมุด กระเป๋า ร้านค้า) ผ่าน DinoArt (art.js ยังเป็นภาพสำรองเมื่อ 3D ปิด/โหลดไม่ได้)
   · หน่วยเป็นเมตร (ศิลาร่องรอยสูง ~1.6 ม. สถานีสูง ~4 ม.) ใช้วางบนแผนที่ขนาดจริงได้ด้วย */
window.Props3D = (function () {
  'use strict';
  var T = null, GRAD = null, cache = {}, R = null;
  function init() {
    T = window.THREE; if (GRAD) return;
    GRAD = new T.DataTexture(new Uint8Array([110, 110, 110, 255, 190, 190, 190, 255, 255, 255, 255, 255]), 3, 1);
    GRAD.minFilter = GRAD.magFilter = T.NearestFilter; GRAD.generateMipmaps = false; GRAD.needsUpdate = true;
  }
  var toon = function (c, o) { return new T.MeshToonMaterial(Object.assign({ color: c, gradientMap: GRAD }, o || {})); };
  var glow = function (c, o) { return new T.MeshBasicMaterial(Object.assign({ color: c }, o || {})); };
  function m(geo, mat, x, y, z, sx, sy, sz) { var o = new T.Mesh(geo, mat); o.position.set(x || 0, y || 0, z || 0); if (sx != null) o.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz); return o; }
  var sph = function (r) { return new T.SphereGeometry(r, 20, 16); };
  function darker(hex, k) { var c = new T.Color(hex); c.multiplyScalar(1 - k); return c; }

  // ── ของแต่ละชนิด (ฐานอยู่ที่ y = 0) ──
  var B = {
    egg: function (c) { // ไข่มีจุด 0.35 ม.
      var g = new T.Group(), col = c || '#f2c14e';
      g.add(m(sph(0.13), toon(col), 0, 0.17, 0, 1, 1.32, 1));
      [[0.06, 0.24, 0.1], [-0.08, 0.14, 0.09], [0.1, 0.1, -0.04], [-0.03, 0.3, -0.08], [0.02, 0.07, 0.12]].forEach(function (p) { g.add(m(sph(0.025), toon(darker(col, 0.25)), p[0], p[1], p[2], 1, 1, 0.5)); });
      return g;
    },
    bone: function () { // กระดูกการ์ตูน 0.6 ม.
      var g = new T.Group(), mat = toon('#f6efdc');
      var shaft = m(new T.CapsuleGeometry(0.05, 0.4, 4, 10), mat, 0, 0.08, 0); shaft.rotation.z = Math.PI / 2; g.add(shaft);
      [-1, 1].forEach(function (s) { g.add(m(sph(0.065), mat, s * 0.27, 0.08, 0.045)); g.add(m(sph(0.065), mat, s * 0.27, 0.08, -0.045)); });
      g.rotation.y = 0.5; return g;
    },
    print: function (c) { // รอยเท้าสามนิ้วกดลงพื้น 0.5 ม.
      var g = new T.Group(), mat = toon(c || '#4a3a2a');
      g.add(m(sph(0.12), mat, 0, 0.012, 0.06, 1, 0.12, 1));
      [-0.6, 0, 0.6].forEach(function (a) { var t = m(sph(0.05), mat, Math.sin(a) * 0.17, 0.012, -0.12 - Math.cos(a) * 0.04, 1, 0.12, 2.2); t.rotation.y = -a; g.add(t); });
      return g;
    },
    trace: function () { // ศิลาร่องรอยโบราณ: หินมนสูง 1.6 ม. มีลายแอมโมไนต์เรืองแสง
      var g = new T.Group(), stone = toon('#b8ab92'), dark = toon('#8d8170');
      g.add(m(new T.CylinderGeometry(0.62, 0.7, 0.18, 16), dark, 0, 0.09, 0));
      var body = m(new T.CapsuleGeometry(0.42, 0.75, 6, 16), stone, 0, 0.82, 0, 1, 1, 0.55); g.add(body);
      var spiral = new T.Mesh(new T.TorusGeometry(0.2, 0.035, 8, 40, Math.PI * 1.75), glow('#7fe8ff'));
      spiral.position.set(0, 0.95, 0.24); g.add(spiral);
      g.add(m(new T.TorusGeometry(0.09, 0.03, 8, 30), glow('#7fe8ff'), 0, 0.95, 0.24));
      return g;
    },
    brush: function () {
      var g = new T.Group(), h = m(new T.CylinderGeometry(0.025, 0.03, 0.42, 10), toon('#c98f1a'), 0, 0.21, 0); g.add(h);
      g.add(m(new T.BoxGeometry(0.12, 0.1, 0.05), toon('#e8d7b8'), 0, 0.46, 0)); g.rotation.z = -0.7; return g;
    },
    hammer: function () {
      var g = new T.Group(); g.add(m(new T.CylinderGeometry(0.025, 0.025, 0.42, 10), toon('#a5783a'), 0, 0.21, 0));
      g.add(m(new T.BoxGeometry(0.22, 0.08, 0.08), toon('#8a9499'), 0, 0.44, 0)); g.rotation.z = -0.6; return g;
    },
    leaf: function () {
      var s = new T.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.22, 0.2, 0, 0.5); s.quadraticCurveTo(-0.22, 0.2, 0, 0);
      var g = new T.Group(), leaf = new T.Mesh(new T.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1 }), toon('#7bc47f'));
      leaf.rotation.z = -0.5; g.add(leaf); g.add(m(new T.CylinderGeometry(0.008, 0.008, 0.36, 6), toon('#3f7f44'), 0.06, 0.18, 0.03)); return g;
    },
    meat: function () {
      var g = new T.Group(); g.add(m(sph(0.16), toon('#e07b7b'), 0, 0.18, 0, 1.2, 0.95, 0.9));
      g.add(m(sph(0.08), toon('#f6b9b9'), 0.06, 0.22, 0.1));
      var b = m(new T.CapsuleGeometry(0.03, 0.16, 4, 8), toon('#f4e9d0'), 0.22, 0.3, 0); b.rotation.z = -0.9; g.add(b); g.add(m(sph(0.04), toon('#f4e9d0'), 0.29, 0.37, 0));
      return g;
    },
    amber: function () { // อำพัน: หยดยางไม้สีส้มโปร่ง มีแมลงยุคดึกดำบรรพ์ข้างใน
      var g = new T.Group();
      g.add(m(new T.IcosahedronGeometry(0.16, 1), new T.MeshToonMaterial({ color: '#ffb347', gradientMap: GRAD, transparent: true, opacity: 0.85 }), 0, 0.17, 0, 1, 1.15, 0.9));
      g.add(m(sph(0.03), toon('#4a2c12'), 0, 0.17, 0.02, 1.6, 0.8, 0.8));
      g.add(m(sph(0.05), glow('#fff3c4', { transparent: true, opacity: 0.8 }), -0.06, 0.25, 0.1, 1, 1, 0.3));
      return g;
    },
    station: function (c) { // สถานีวิจัย: เสาสัญญาณสูง 4 ม. ไฟสีทีม
      var g = new T.Group(), col = c || '#35f2ff';
      g.add(m(new T.CylinderGeometry(0.9, 1.1, 0.3, 8), toon('#3a4270'), 0, 0.15, 0));
      g.add(m(new T.CylinderGeometry(0.18, 0.28, 3.2, 8), toon('#c9d3ff'), 0, 1.9, 0));
      g.add(m(sph(0.38), glow(col), 0, 3.7, 0));
      var halo = m(new T.TorusGeometry(0.7, 0.05, 8, 32), glow(col), 0, 2.6, 0); halo.rotation.x = Math.PI / 2; g.add(halo);
      return g;
    },
    portal: function (c) { // วงรอยแยกบนพื้น (รัศมี 1 — ย่อขยายตามตัว)
      var g = new T.Group(), col = c || '#35f2ff';
      var disc = new T.Mesh(new T.CircleGeometry(1, 40), glow(col, { transparent: true, opacity: 0.35, depthWrite: false })); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.02; g.add(disc);
      var ring = new T.Mesh(new T.TorusGeometry(1, 0.06, 8, 48), glow('#ffffff', { transparent: true, opacity: 0.9 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.04; g.add(ring);
      for (var i = 0; i < 6; i++) { var a = i / 6 * Math.PI * 2, sw = new T.Mesh(new T.TorusGeometry(0.55, 0.03, 6, 24, Math.PI * 0.7), glow(col, { transparent: true, opacity: 0.8 })); sw.rotation.x = Math.PI / 2; sw.rotation.z = a; sw.position.y = 0.05; g.add(sw); }
      g.userData.spin = function (dt) { g.rotation.y += dt * 1.2; };
      return g;
    }
  };
  function build(kind, color) { init(); var f = B[kind] || B.bone, g = f(color); g.traverse(function (o) { o.frustumCulled = false; }); return g; }

  // ── ภาพนิ่ง 3 มิติ (ใช้แทน SVG) ──
  function renderer(px) {
    px = px || 192;
    if (R && R.px === px) return R;
    if (R) { R.r.setSize(px, px, false); R.c.width = R.c.height = px; R.px = px; return R; }
    var c = document.createElement('canvas'); c.width = c.height = px;
    var r = new T.WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(1); r.setSize(px, px, false); r.setClearColor(0x000000, 0);
    var scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, 0.01, 200);
    if (window.Dino3D) window.Dino3D.lights(scene); else scene.add(new T.HemisphereLight('#ffffff', '#7a8f6a', 1));
    R = { r: r, scene: scene, cam: cam, c: c, px: px };
    return R;
  }
  // kind = 'dino' (id = สายพันธุ์) หรือชื่อของ · mood = อารมณ์ของไดโนเสาร์ในภาพ (ค่าเริ่มต้น เชื่อง = หน้ายิ้มตาโต)
  function snap(kind, id, mood, size) {
    var key = kind + ':' + (id || '') + ':' + (mood || '') + ':' + (size || 192);
    if (cache[key]) return cache[key];
    try {
      init(); var X = renderer(size), obj;
      if (kind === 'dino') { obj = window.Dino3D.build(id, 2, { show: true, face: 'buddy', hq: false }); window.Dino3D.setMood(obj, mood || 'tame'); for (var i = 0; i < 40; i++) window.Dino3D.animate(obj, 1 / 30, 0.3 + i / 30, 0); }
      else obj = build(kind, id);
      X.scene.add(obj);
      var box = new T.Box3().setFromObject(obj), size = box.getSize(new T.Vector3()), ctr = box.getCenter(new T.Vector3()), fit = Math.max(size.x, size.y, size.z);
      var yaw = kind === 'dino' ? 0.85 : kind === 'print' ? 0 : 0.55, pitch = kind === 'print' ? 1.2 : 0.32, d = fit * (kind === 'dino' ? 1.75 : 2.1);
      X.cam.position.set(ctr.x + Math.sin(yaw) * Math.cos(pitch) * d, ctr.y + Math.sin(pitch) * d, ctr.z + Math.cos(yaw) * Math.cos(pitch) * d);
      X.cam.lookAt(ctr); X.cam.updateProjectionMatrix();
      X.r.clear(); if (kind === 'dino' && window.Toon && Toon.render) Toon.render(X.r, X.scene, X.cam); else X.r.render(X.scene, X.cam); // ไดโนเสาร์: ตัวโชว์ หน้า ref-02 + เส้นขอบบาง (ART-STYLE.md §4.7)
      cache[key] = X.c.toDataURL('image/png');
      X.scene.remove(obj);
      return cache[key];
    } catch (e) { return null; }
  }
  return { build: build, snap: snap, kinds: Object.keys(B) };
})();
