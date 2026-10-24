/* DinoTrak — ต้นแบบแนวภาพไดโนเสาร์ 3 มิติตาม docs/dino/ART-STYLE.md (ภาพอ้างอิง 5 ภาพจาก Kelvin 24 ต.ค. 2569)
   · ประกอบจากรูปทรงพื้นฐานของ three.js r149 ทั้งหมด ไม่ใช้ภาพ/พื้นผิวจากภาพอ้างอิง (ภาพสต็อกมีลิขสิทธิ์ — ใช้เป็นทิศทางเท่านั้น)
   · ยังไม่ได้ต่อเข้าเกม: เป็นตัวอย่างให้ Kelvin เลือก (#dino-art) แล้วแชท dino dev ย้ายเทคนิคเข้า site/dino/dino3d.js + toon.js
   · RefStyle3D.build(key, { face: 'kawaii', exp }) → THREE.Group สูงราว 1 หน่วย เท้าแตะ y = 0 หันหน้าไป +Z · animate(obj, t) = หายใจ เอียงหัว กะพริบตา กระดิกหาง
   · เทคนิคที่ย้ายเข้าเกมได้: เงา 3 ระดับแบบนุ่ม + ขอบสว่างสีอ่อนของตัว · เส้นขอบดันออกในพิกัดกล้อง (หนาเท่ากันทั้งตัว) สีเข้มของตัวแทนดำ
     ตา 5 ชั้น (ขาว → ม่านตา → ตาดำ → ประกายใหญ่บนซ้าย + ประกายเล็กล่างขวา) · หนามปลายมน (Lathe) · ท่อเรียว (หาง/คอ/เขา/เล็บ) · ขนนก · ปาก/แก้ม/จุด วางบนผิววงรี
   · แต่ละตัวยึดเอกลักษณ์ของสายพันธุ์ (DESIGNS[k].keep) ไม่ใช่แค่ลอกท่าทางจากภาพตัวอย่าง */
window.RefStyle3D = (function () {
  'use strict';
  var T = null, GRAD = null, GEO = {}, Z = null, Y = null;
  // หน้า: FACE = null (ลุค ref-05) | 'kawaii' (หน้า ref-02: คู่หู ไอคอน สติกเกอร์ — #dino-art) · EXP = 'happy' | 'closed' (^ ^) | 'sleep' (หลับ) | 'wink' | 'laugh' (หลับตายิ้มอ้าปาก) | 'open' (อ้าปากดีใจ)
  var FACE = null, EXP = 'happy';
  function init() {
    if (T) return;
    T = window.THREE; Z = new T.Vector3(0, 0, 1); Y = new T.Vector3(0, 1, 0);
    // เงา 3 ระดับแบบนุ่ม (เกมเดิม 110/190/255 → ภาพอ้างอิงเป็นสีน้ำ เงาจางกว่า)
    GRAD = new T.DataTexture(new Uint8Array([150, 150, 150, 255, 208, 208, 208, 255, 255, 255, 255, 255]), 3, 1);
    GRAD.minFilter = GRAD.magFilter = T.NearestFilter; GRAD.generateMipmaps = false; GRAD.needsUpdate = true;
  }
  var geo = function (k, f) { return GEO[k] || (GEO[k] = f()); };
  var SPH = function () { return geo('s', function () { return new T.SphereGeometry(1, 40, 28); }); };
  // หนามปลายมน: แกน Y ฐานกว้าง 1 สูง 1
  var SPIKE = function () {
    return geo('k', function () {
      var p = [[0, -0.25], [1, -0.08], [0.98, 0.14], [0.87, 0.4], [0.66, 0.64], [0.4, 0.84], [0.18, 0.96], [0, 1]];
      return new T.LatheGeometry(p.map(function (a) { return new T.Vector2(a[0], a[1]); }), 18);
    });
  };

  function light(hex, k) { return '#' + new T.Color(hex).lerp(new T.Color('#ffffff'), k).getHexString(); }
  function toon(color, o) {
    o = o || {};
    var m = new T.MeshToonMaterial({ color: color, gradientMap: GRAD });
    var rim = o.rim == null ? 0.28 : o.rim, rc = new T.Color(o.rimColor || light(color, 0.75));
    if (rim > 0) m.onBeforeCompile = function (s) {
      s.uniforms.uRim = { value: rim }; s.uniforms.uRimCol = { value: rc };
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uRim; uniform vec3 uRimCol;')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\nfloat rsR = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);\ngl_FragColor.rgb += uRimCol * uRim * smoothstep(0.55, 0.98, rsR);');
    };
    return m;
  }
  var flat = function (c, o) { return new T.MeshBasicMaterial(Object.assign({ color: c }, o || {})); };

  function mesh(g, m, sx, sy, sz, x, y, z) { var o = new T.Mesh(g, m); o.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz); o.position.set(x || 0, y || 0, z || 0); return o; }
  var ell = function (m, r, c) { return mesh(SPH(), m, r[0], r[1], r[2], c[0], c[1], c[2]); };
  var grp = function (parent, c) { var g = new T.Group(); if (c) g.position.set(c[0], c[1], c[2]); if (parent) parent.add(g); return g; };

  // จุดบนผิววงรี (ศูนย์ c รัศมี r) ที่มุม yaw (รอบแกน Y, 0 = หน้า +Z) และ pitch (เงย) → { p, n }
  function surf(c, r, yaw, pitch) {
    var cp = Math.cos(pitch), d = new T.Vector3(r[0] * cp * Math.sin(yaw), r[1] * Math.sin(pitch), r[2] * cp * Math.cos(yaw));
    var n = new T.Vector3(d.x / (r[0] * r[0]), d.y / (r[1] * r[1]), d.z / (r[2] * r[2])).normalize();
    return { p: d.add(new T.Vector3(c[0], c[1], c[2])), n: n };
  }
  // วางชิ้น (หน้าชิ้น = +Z ของชิ้น) ให้หันออกจากผิว · axis = แกนของชิ้นที่ชี้ออก (ค่าเริ่ม Z)
  function stick(parent, o, s, lift, axis) {
    o.position.copy(s.p).addScaledVector(s.n, lift || 0);
    o.quaternion.setFromUnitVectors(axis || Z, s.n);
    parent.add(o); return o;
  }

  // ท่อเรียว (หาง คอ เขา): ผ่านจุด pts รัศมี r0 → r1 · ease > 1 = เรียวช้าช่วงต้น
  function taper(m, pts, r0, r1, ease, capEnd) {
    var curve = new T.CatmullRomCurve3(pts.map(function (p) { return new T.Vector3(p[0], p[1], p[2]); }));
    var N = 48, R = 16, g = new T.TubeGeometry(curve, N, 1, R, false), pos = g.attributes.position, P = new T.Vector3(), v = new T.Vector3();
    for (var i = 0; i <= N; i++) {
      var t = i / N, r = r1 + (r0 - r1) * Math.pow(1 - t, ease || 1);
      curve.getPointAt(t, P);
      for (var j = 0; j <= R; j++) { var k = i * (R + 1) + j; v.fromBufferAttribute(pos, k).sub(P).multiplyScalar(r).add(P); pos.setXYZ(k, v.x, v.y, v.z); }
    }
    g.computeVertexNormals();
    var o = new T.Group(); o.add(new T.Mesh(g, m));
    o.add(ell(m, [r0, r0, r0], pts[0]));
    if (capEnd !== false) o.add(ell(m, [r1, r1, r1], pts[pts.length - 1]));
    o.userData.curve = curve; return o;
  }

  // ── ใบหน้า ──
  // ตา: style 'sparkle' (ภาพ 01/03/04/05: ม่านตาสี + ตาดำ + ประกาย 2 จุด) หรือ 'kawaii' (ภาพ 02: ดำล้วน ประกายเดียว)
  function eye(parent, s, e) {
    if (FACE === 'kawaii') e = Object.assign({}, e, { style: 'kawaii', pupil: '#1d1b22' });
    var shut = EXP === 'closed' || EXP === 'sleep' || EXP === 'laugh' || (EXP === 'wink' && e.side > 0);
    if (shut) { // ตาปิด: ^ (ยิ้มหลับตา) หรือ ‿ (หลับ) เป็นเส้นโค้ง
      var gc = new T.Group(), arc = Math.PI * 0.8, tor = new T.Mesh(new T.TorusGeometry(e.w * 0.85, e.w * 0.16, 6, 20, arc), flat(FACE === 'kawaii' ? '#1d1b22' : '#14233b'));
      tor.rotation.z = EXP === 'sleep' ? -Math.PI / 2 - arc / 2 : Math.PI / 2 - arc / 2; tor.position.y = EXP === 'sleep' ? e.w * 0.35 : -e.w * 0.35; gc.add(tor);
      stick(parent, gc, s, 0.004); gc.userData.noOutline = true; return gc;
    }
    var g = new T.Group(), ex = e.w, ey = e.h, ez = ex * 0.45;
    var white = ell(flat('#ffffff'), [ex, ey, ez], [0, 0, 0]); g.add(white);
    if (e.style === 'kawaii') {
      g.add(ell(flat(e.pupil), [ex * 0.96, ey * 0.97, ez + 0.004], [0, 0, 0])); white.visible = false;
    } else {
      g.add(ell(flat(e.iris), [ex * 0.9, ey * 0.92, ez + 0.004], [0, -ey * 0.02, 0]));
      g.add(ell(flat(e.pupil), [ex * 0.68, ey * 0.74, ez + 0.008], [0, -ey * 0.06, 0]));
    }
    // ประกายอยู่ตำแหน่งเดียวกันทั้งสองตา (แสงมาจากบนซ้าย) — ไม่สะท้อนกระจกซ้าย/ขวา
    g.add(ell(flat('#ffffff'), [ex * 0.3, ex * 0.3, 0.004], [-ex * 0.28, ey * 0.36, ez + 0.006]));
    g.add(ell(flat('#ffffff'), [ex * 0.13, ex * 0.13, 0.004], [ex * 0.3, -ey * 0.34, ez + 0.006]));
    if (e.style !== 'kawaii') g.add(ell(flat('#ffffff', { transparent: true, opacity: 0.7 }), [ex * 0.08, ex * 0.08, 0.004], [-ex * 0.02, ey * 0.06, ez + 0.007]));
    stick(parent, g, s, -ez * 0.35);
    g.userData.noOutline = true; return g;
  }
  // ปาก: 'open' อ้ายิ้มสีชมพู (01/03) · 'closed' ยิ้มปิดปาก (04/05) · 'w' ปากแมว ω (02) · bend = ความโค้งตามหน้า
  function mouth(parent, s, mo) {
    if (FACE === 'kawaii') mo = EXP === 'open' || EXP === 'laugh' ? Object.assign({}, mo, { type: 'open', w: mo.w * 0.7, h: (mo.h || mo.w * 0.45) * 0.9, teeth: 0, color: '#6e2a3a' })
      : Object.assign({}, mo, { type: 'w', w: Math.min(0.075, mo.w * 0.62), color: '#1d1b22', line: 0.0065, teeth: 0 });
    else if ((EXP === 'open' || EXP === 'laugh') && mo.type !== 'open') mo = Object.assign({}, mo, { type: 'open', h: mo.w * 0.5, bend: 0.12 });
    var g = new T.Group(), w = mo.w, h = mo.h || w * 0.45;
    if (mo.type === 'open') {
      var sh = new T.Shape();
      sh.moveTo(-w / 2, h * 0.2); sh.quadraticCurveTo(0, -h * 0.05, w / 2, h * 0.2);
      sh.bezierCurveTo(w * 0.42, -h * 0.75, -w * 0.42, -h * 0.75, -w / 2, h * 0.2);
      var gm = new T.ShapeGeometry(sh, 16), tg = new T.ShapeGeometry((function () { var t = new T.Shape(); t.absellipse(0, -h * 0.42, w * 0.26, h * 0.2, 0, Math.PI * 2); return t; })(), 16);
      [gm, tg].forEach(function (G) { var p = G.attributes.position; for (var i = 0; i < p.count; i++) { var x = p.getX(i); p.setZ(i, -x * x / (2 * mo.bend)); } });
      g.add(new T.Mesh(gm, flat(mo.color || '#9e3a48', { polygonOffset: true, polygonOffsetFactor: -2 })));
      var tm = new T.Mesh(tg, flat(mo.tongue || '#f28aa0', { polygonOffset: true, polygonOffsetFactor: -4 })); tm.position.z = 0.002; g.add(tm);
      for (var q = 0; q < (mo.teeth || 0); q++) { var tx = (q - (mo.teeth - 1) / 2) * w * 0.42, th = mesh(SPIKE(), flat('#ffffff'), w * 0.06, h * 0.3, w * 0.035, tx, h * 0.16, 0.004 - tx * tx / (2 * mo.bend)); th.rotation.z = Math.PI; g.add(th); }
    } else {
      var arcs = mo.type === 'w' ? [-1, 1] : [0];
      arcs.forEach(function (k) {
        var r = mo.type === 'w' ? w * 0.26 : w / 2, arc = mo.type === 'w' ? Math.PI * 0.95 : Math.PI * 0.62;
        var tor = new T.Mesh(new T.TorusGeometry(r, mo.line || 0.007, 6, 24, arc), flat(mo.color || '#2a2a33'));
        tor.rotation.z = -Math.PI / 2 - arc / 2; tor.position.set(k * r * 0.98, mo.type === 'w' ? 0 : r * 0.55, 0); g.add(tor);
      });
    }
    stick(parent, g, s, 0.003); g.userData.noOutline = true; return g;
  }
  function cheek(parent, s, r, color) { if (FACE === 'kawaii') { r *= 1.25; color = '#f6a3b6'; } var c = ell(flat(color || '#ff9fb2', { transparent: true, opacity: FACE === 'kawaii' ? 0.75 : 0.55, depthWrite: false }), [r, r * 0.62, 0.006], [0, 0, 0]); c.userData.noOutline = true; return stick(parent, c, s, 0.002); }
  function dot(parent, s, r, m, flatK) { var d = ell(m, [r, r * (flatK || 1), r * 0.28], [0, 0, 0]); d.userData.noOutline = true; return stick(parent, d, s, -r * 0.12); }

  // เส้นขอบหมึก: เปลือกด้านหลังดันออกตาม normal ในพิกัดกล้อง → หนาเท่ากันทั้งตัว (ชิ้นเล็กอย่างตา/ปาก/จุดไม่มีเส้น)
  function outline(root, color, thick) {
    var m = new T.MeshBasicMaterial({ color: color, side: T.BackSide });
    m.onBeforeCompile = function (s) {
      s.uniforms.uThick = { value: thick };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uThick;')
        .replace('#include <project_vertex>', 'vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);\nmvPosition.xyz += normalize(normalMatrix * normal) * uThick;\ngl_Position = projectionMatrix * mvPosition;');
    };
    m.customProgramCacheKey = function () { return 'rsout'; };
    var list = [];
    root.traverse(function (o) {
      if (!o.isMesh || o.userData.isOutline) return;
      for (var p = o; p; p = p.parent) if (p.userData.noOutline) return;
      if (o.material.isMeshBasicMaterial || o.material.transparent) return;
      list.push(o);
    });
    list.forEach(function (o) { var h = new T.Mesh(o.geometry, m); h.userData.isOutline = true; o.add(h); });
  }

  // เงานุ่มใต้ตัว
  function shadow(root, rx, rz) {
    var tex = geo('sh', function () {
      var c = document.createElement('canvas'); c.width = c.height = 64; var x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 32);
      gr.addColorStop(0, 'rgba(40,50,60,0.34)'); gr.addColorStop(1, 'rgba(40,50,60,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      return new T.CanvasTexture(c);
    });
    var s = new T.Mesh(geo('pl', function () { return new T.PlaneGeometry(2, 2); }), new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    s.rotation.x = -Math.PI / 2; s.scale.set(rx, rz, 1); s.position.y = 0.001; s.userData.noOutline = true; root.add(s);
  }
  // จุดสุ่มแบบคงที่ (เห็นเหมือนเดิมทุกครั้ง)
  function rnd(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
  function spots(parent, c, r, list, m) { list.forEach(function (a) { dot(parent, surf(c, r, a[0], a[1]), a[2], m, a[3]); }); }
  // เท้า + นิ้วกลม 3 นิ้ว (เล็บสีครีมถ้ามี nail)
  function foot(parent, c, r, m, nail, toeM) {
    parent.add(ell(m, r, c));
    for (var i = -1; i <= 1; i++) {
      var tc = [c[0] + i * r[0] * 0.55, c[1] - r[1] * 0.2, c[2] + r[2] * 0.82];
      parent.add(ell(toeM || m, [r[0] * 0.3, r[1] * 0.62, r[0] * 0.3], tc));
      if (nail) { var nl = ell(nail, [r[0] * 0.17, r[1] * 0.32, r[0] * 0.12], [tc[0], tc[1] - r[1] * 0.12, tc[2] + r[0] * 0.24]); nl.userData.noOutline = true; parent.add(nl); }
    }
  }

  // ขนนก (ไดโนเสาร์กลุ่มซีลูโรซอร์): วงรียาวชี้ไปทาง dir จากฐาน base
  function plume(parent, base, dir, len, w, m) {
    var d = dir.clone().normalize(), o = ell(m, [w, w * 0.55, len], [0, 0, 0]);
    o.position.copy(base).addScaledVector(d, len * 0.72); o.quaternion.setFromUnitVectors(Z, d); parent.add(o); return o;
  }
  // จุดบนท่อ (คอ/หาง): [t, มุมรอบท่อ (0 = บน), ขนาด]
  function spotsTube(parent, tube, list, rr0, rr1, m) {
    var cu = tube.userData.curve, P = new T.Vector3(), tg = new T.Vector3();
    list.forEach(function (a) {
      cu.getPointAt(a[0], P); cu.getTangentAt(a[0], tg);
      var up = new T.Vector3(0, 1, 0).addScaledVector(tg, -tg.y).normalize(), side = new T.Vector3().crossVectors(tg, up).normalize();
      var n = up.multiplyScalar(Math.cos(a[1])).addScaledVector(side, Math.sin(a[1])).normalize(), rr = rr0 + (rr1 - rr0) * a[0];
      dot(parent, { p: P.clone().addScaledVector(n, rr * 0.97), n: n }, a[2], m);
    });
  }
  // ขาเทอโรพอด/ตัววิ่ง: ต้นขา → แข้งเอียง → ฝ่าเท้ายาว (ขายาวตามสายพันธุ์)
  function runLeg(parent, s, x, hipY, th, sh, ft, m, nail) {
    parent.add(ell(m, th, [s * x, hipY, 0]));
    var shin = ell(m, sh, [s * (x + 0.005), hipY * 0.5, -0.03]); shin.rotation.x = -0.32; parent.add(shin);
    foot(parent, [s * (x + 0.005), ft[1], 0.045], ft, m, nail);
  }
  // กรงเล็บโค้ง (เมกะแรปเตอร์: เล็บมือใหญ่)
  function claw(parent, base, len, m) {
    return parent.add(taper(m, [base, [base[0], base[1] - len * 0.45, base[2] + len * 0.55], [base[0], base[1] - len * 0.95, base[2] + len * 0.62]], len * 0.2, 0.002, 1.1));
  }

  // ── ตัวละคร 5 ตัว: แนวภาพจาก ref-01…05 + เอกลักษณ์ของสายพันธุ์ (Kelvin 24 ต.ค.: "ยึดแบบจากเอกลักษณ์ตามแต่ละสายพันธุ์ด้วย") ──
  //    ข้อมูลสายพันธุ์: docs/dino/SPECIES-SOURCES.md · สีจาก ART-STYLE.md ข้อ 3
  var DESIGNS = {
    a: { ref: 'ref-01', name: 'ภูเวียงเวเนเตอร์', sci: 'Phuwiangvenator yaemniyomi', species: 'phuwiangvenator', palette: 'A เขียวอมฟ้า',
      fact: 'เทอโรพอดกินเนื้อ ยาว ~6 ม. หมวดหินเสาขัว ภูเวียง (2019) · น่าจะเป็นกลุ่มเมกะแรปเตอร์: ปากยาว เล็บมือใหญ่ ฝ่าเท้ายาวเรียว',
      keep: ['ปากยาว ฟันเล็ก ๆ ยังยิ้ม', 'เล็บมือโค้งใหญ่สีครีม', 'ขายาว ฝ่าเท้ายาว เอนตัวไปหน้าแบบนักล่า', 'ไม่มีหนามหลัง (ไม่มีหลักฐาน)'] },
    b: { ref: 'ref-02', name: 'มินิโมเคอร์เซอร์', sci: 'Minimocursor phunoiensis', species: 'minimocursor', palette: 'B มิ้นต์คาวาอี้',
      fact: 'ไดโนเสาร์กินพืชตัวเล็ก (ตัวโต ~2 ม. ตัวที่พบเป็นวัยเด็ก) หมวดหินภูกระดึง ภูน้อย กาฬสินธุ์ (2023) · นีออร์นิธิสเชียนยุคแรก ชื่อแปลว่า "นักวิ่งตัวจิ๋ว"',
      keep: ['จะงอยปากเล็กสีครีม (กินพืช)', 'ขายาวแบบนักวิ่ง', 'หางยาวกว่าลำตัว ยกขนานพื้น', 'หัวโตแบบลูกไดโนเสาร์ (ตัวที่พบเป็นวัยเด็ก)'] },
    c: { ref: 'ref-03', name: 'อีสานโนซอรัส', sci: 'Isanosaurus attavipachi', species: 'isanosaurus', palette: 'C ส้มอำพัน',
      fact: 'ซอโรพอดยุคแรกสุดที่พบ ยุคไทรแอสซิกตอนปลาย ~210 ล้านปี หมวดหินน้ำพอง ภูนกเขียน ชัยภูมิ (2000) · ยาว ~6.5 ม. เดินสี่ขา คอยาว',
      keep: ['คอยาวโค้ง หัวกลมเล็กกว่าตัวอื่น', 'ขาตรงเป็นเสาแบบซอโรพอด เท้ากลมมีเล็บ', 'หางยาวเรียวขนานพื้น', 'ไม่มีหนามหลัง (ต่างจากภาพตัวอย่าง)', 'ตรงกับบทเรื่องเดือนนี้ "ไทรแอสซิก"'] },
    d: { ref: 'ref-04', name: 'ไทรเซอราทอปส์', sci: 'Triceratops horridus', species: 'triceratops', palette: 'D เขียวหม่น',
      fact: 'ไดโนเสาร์มีเขากินพืช ยาว ~8.5 ม. หมวดหินเฮลล์ครีก สหรัฐฯ ~68–66 ล้านปี',
      keep: ['เขา 3 อัน: เขาคิ้วยาว 2 + เขาจมูกสั้น 1', 'แผงคอทึบมีปุ่มรอบขอบ', 'จะงอยปากแบบนกแก้ว', 'ตัวหนาเดินสี่ขา'] },
    e: { ref: 'ref-05', name: 'วายุแรปเตอร์', sci: 'Vayuraptor nongbualamphuensis', species: 'vayuraptor', palette: 'E ฟ้าน้ำเงิน',
      fact: 'เทอโรพอดกลุ่มซีลูโรซอร์ ยาว ~4.5 ม. หมวดหินเสาขัว หนองบัวลำภู (2019) · ชื่อจาก "วายุ" เทพแห่งลม · พบเฉพาะกระดูกข้อเท้า',
      keep: ['ขนนกนุ่ม: หงอนหัว ปลอกคอ ขนแขน พัดหาง (ซีลูโรซอร์หลายชนิดมีขน — เป็นการตีความ)', 'ขายาว ฝ่าเท้ายาว (นักวิ่งเร็ว ชื่อแปลว่าลม)', 'ท่านั่งของคู่หู ยิ้มปิดปาก'] }
  };

  var BUILD = {
    // ref-01 + ภูเวียงเวเนเตอร์: เขียวอมฟ้า ยิ้มอ้าปากมีฟันเล็ก ปากยาว เล็บมือใหญ่ ขายาว เอนตัวไปหน้า
    a: function (root, U) {
      var M = { main: toon('#5f9fa5'), belly: toon('#f6f3ec', { rim: 0.12 }), claw: toon('#f1e6cf', { rim: 0.1 }), spot: flat('#bfe0cf'), nail: flat('#f1e6cf') };
      [-1, 1].forEach(function (s) { runLeg(root, s, 0.11, 0.24, [0.08, 0.105, 0.095], [0.045, 0.085, 0.045], [0.055, 0.03, 0.105], M.main, M.nail); });
      var torso = grp(root, [0, 0.27, 0]); torso.rotation.x = 0.2; // เอนไปหน้า
      var TC = [0, 0.15, 0], TR = [0.17, 0.2, 0.18]; torso.add(ell(M.main, TR, TC));
      torso.add(ell(M.belly, [0.135, 0.165, 0.135], [0, 0.13, 0.055]));
      [-1, 1].forEach(function (s) {
        var arm = grp(torso, [s * 0.145, 0.2, 0.11]); arm.rotation.set(0.75, 0, s * 0.25); U.arms.push(arm);
        arm.add(ell(M.main, [0.03, 0.07, 0.03], [0, -0.05, 0])); arm.add(ell(M.main, [0.033, 0.03, 0.036], [0, -0.115, 0.01]));
        claw(arm, [0, -0.125, 0.03], 0.075, M.claw); claw(arm, [s * 0.016, -0.13, 0.02], 0.04, M.claw); claw(arm, [-s * 0.016, -0.13, 0.02], 0.035, M.claw);
      });
      var tail = taper(M.main, [[0, 0.06, -0.14], [0, 0.04, -0.32], [0.05, 0.05, -0.5], [0.13, 0.09, -0.62], [0.2, 0.14, -0.66]], 0.105, 0.016, 1.2); torso.add(tail); U.tail = tail;
      spotsTube(torso, tail, [[0.3, 0.2, 0.014], [0.45, -0.3, 0.012], [0.6, 0.1, 0.011], [0.72, -0.2, 0.009]], 0.105, 0.016, M.spot);
      var H = { c: [0, 0, 0], r: [0.19, 0.165, 0.17] }, hd = grp(root, [0, 0.68, 0.11]); U.head = hd;
      hd.add(ell(M.main, H.r, H.c));
      var S = { c: [0, -0.05, 0.15], r: [0.12, 0.09, 0.15] }; hd.add(ell(M.main, S.r, S.c));
      hd.add(ell(M.belly, [0.1, 0.042, 0.13], [0, -0.1, 0.15]));
      U.eyes = [-1, 1].map(function (s) { return eye(hd, surf(H.c, H.r, s * 0.45, 0.16), { side: s, w: 0.06, h: 0.076, iris: '#2f5b7c', pupil: '#14233b' }); });
      mouth(hd, surf(S.c, S.r, 0, -0.22), { type: 'open', w: 0.14, h: 0.066, bend: 0.13, teeth: 2 });
      [-1, 1].forEach(function (s) { dot(hd, surf(S.c, S.r, s * 0.18, 0.5), 0.008, flat('#2c4b55')); cheek(hd, surf(H.c, H.r, s * 0.74, -0.16), 0.038); });
      var R = rnd(7), sp = []; for (var i = 0; i < 11; i++) sp.push([(R() - 0.5) * 1.8, 0.5 + R() * 0.85, 0.012 + R() * 0.012]);
      spots(hd, H.c, H.r, sp, M.spot);
      spots(torso, TC, TR, [[0.9, 0.5, 0.016], [1.2, 0.2, 0.012], [-1.0, 0.45, 0.014], [2.6, 0.4, 0.015], [-2.5, 0.5, 0.013], [3.1, 0.7, 0.012]], M.spot);
      shadow(root, 0.42, 0.5);
      return { outline: ['#2f6670', 0.006] };
    },
    // ref-02 + มินิโมเคอร์เซอร์: คาวาอี้ หัวโตแบบลูกไดโนเสาร์ จะงอยปากครีม ขายาวนักวิ่ง หางยาวยกขนานพื้น
    b: function (root, U) {
      var M = { main: toon('#9dc8a7', { rim: 0.2 }), belly: toon('#f6f1de', { rim: 0.1 }), beak: toon('#f2e2bd', { rim: 0.1 }), stripe: flat('#d9cdb4'), spot: flat('#d9e9cf') };
      [-1, 1].forEach(function (s) { runLeg(root, s, 0.095, 0.22, [0.072, 0.095, 0.085], [0.04, 0.08, 0.04], [0.05, 0.028, 0.085], M.main); });
      var TC = [0, 0.33, -0.01], TR = [0.165, 0.165, 0.18]; root.add(ell(M.main, TR, TC));
      var Bl = { c: [0, 0.31, 0.06], r: [0.12, 0.13, 0.13] }; root.add(ell(M.belly, Bl.r, Bl.c));
      [-0.35, -0.05, 0.25].forEach(function (p) { var st = ell(M.stripe, [0.08 * Math.cos(p * 1.2), 0.005, 0.01], [0, 0, 0]); st.userData.noOutline = true; stick(root, st, surf(Bl.c, Bl.r, 0, p), 0.0); });
      [-1, 1].forEach(function (s) { var arm = ell(M.main, [0.028, 0.05, 0.028], [s * 0.135, 0.33, 0.1]); arm.rotation.set(0.6, 0, s * 0.4); root.add(arm); U.arms.push(arm); });
      var tail = taper(M.main, [[0, 0.32, -0.14], [0, 0.31, -0.32], [0.04, 0.33, -0.5], [0.11, 0.38, -0.64], [0.18, 0.45, -0.7]], 0.1, 0.014, 1.0); root.add(tail); U.tail = tail;
      spotsTube(root, tail, [[0.25, 0.3, 0.02], [0.42, -0.4, 0.016], [0.58, 0.2, 0.014], [0.74, -0.1, 0.011]], 0.1, 0.014, M.spot);
      var H = { c: [0, 0, 0], r: [0.25, 0.22, 0.22] }, hd = grp(root, [0, 0.62, 0.05]); U.head = hd;
      hd.add(ell(M.main, H.r, H.c));
      var S = { c: [0, -0.05, 0.185], r: [0.085, 0.058, 0.075] }; hd.add(ell(M.beak, S.r, S.c));
      U.eyes = [-1, 1].map(function (s) { return eye(hd, surf(H.c, H.r, s * 0.37, 0.1), { side: s, w: 0.05, h: 0.06, pupil: '#1d1b22', style: 'kawaii' }); });
      mouth(hd, surf(S.c, S.r, 0, -0.05), { type: 'w', w: 0.055, color: '#1d1b22', line: 0.006 });
      [-1, 1].forEach(function (s) { dot(hd, surf(S.c, S.r, s * 0.3, 0.55), 0.006, flat('#1d1b22')); cheek(hd, surf(H.c, H.r, s * 0.66, -0.22), 0.046, '#f6a3b6'); });
      spots(hd, H.c, H.r, [[0.75, 0.45, 0.028], [0.95, 0.15, 0.02], [1.1, 0.55, 0.017], [-0.8, 0.5, 0.025], [-1.05, 0.2, 0.019], [0.3, 0.85, 0.02], [-0.25, 0.9, 0.016], [0, 1.15, 0.018]], M.spot);
      spots(root, TC, TR, [[1.1, 0.3, 0.022], [1.5, 0.0, 0.018], [-1.2, 0.25, 0.02], [2.4, 0.3, 0.018], [-2.5, 0.4, 0.016]], M.spot);
      shadow(root, 0.4, 0.55);
      return { outline: ['#232028', 0.016] };
    },
    // ref-03 + อีสานโนซอรัส: ส้มอำพัน ซอโรพอดยุคแรก เดินสี่ขาขาเสา คอยาวโค้ง หางยาวขนานพื้น ไม่มีหนาม ลายจุดเข้ม
    c: function (root, U) {
      var M = { main: toon('#f0952f'), belly: toon('#f2ddb6', { rim: 0.12 }), spot: flat('#b9592a'), nail: flat('#f5e6c6') };
      var BC = [0, 0.37, -0.08], BR = [0.2, 0.19, 0.29];
      root.add(ell(M.main, BR, BC));
      root.add(ell(M.belly, [0.16, 0.12, 0.22], [0, 0.3, -0.04]));
      [-1, 1].forEach(function (s) {
        root.add(ell(M.main, [0.065, 0.16, 0.068], [s * 0.12, 0.16, 0.1])); foot(root, [s * 0.12, 0.035, 0.11], [0.07, 0.04, 0.072], M.main, M.nail);
        root.add(ell(M.main, [0.085, 0.18, 0.09], [s * 0.135, 0.18, -0.25])); foot(root, [s * 0.135, 0.035, -0.22], [0.08, 0.04, 0.08], M.main, M.nail);
      });
      var neck = taper(M.main, [[0, 0.42, 0.12], [0, 0.56, 0.23], [0, 0.73, 0.27], [0, 0.85, 0.27]], 0.105, 0.065, 1, false); root.add(neck);
      var throat = taper(M.belly, [[0, 0.39, 0.17], [0, 0.54, 0.275], [0, 0.71, 0.315], [0, 0.82, 0.31]], 0.07, 0.042, 1, false); root.add(throat);
      var tail = taper(M.main, [[0, 0.37, -0.33], [0, 0.32, -0.52], [0.06, 0.26, -0.7], [0.16, 0.22, -0.84], [0.27, 0.22, -0.9]], 0.12, 0.012, 1.2); root.add(tail); U.tail = tail;
      spotsTube(root, tail, [[0.15, 0.2, 0.024], [0.3, -0.5, 0.02], [0.42, 0.4, 0.018], [0.56, -0.1, 0.015], [0.7, 0.5, 0.011]], 0.12, 0.012, M.spot);
      spotsTube(root, neck, [[0.2, 0.6, 0.018], [0.45, -0.7, 0.016], [0.7, 0.5, 0.014], [0.3, -1.2, 0.013]], 0.105, 0.065, M.spot);
      var H = { c: [0, 0, 0], r: [0.15, 0.13, 0.14] }, hd = grp(root, [0, 0.93, 0.29]); U.head = hd;
      hd.add(ell(M.main, H.r, H.c));
      var S = { c: [0, -0.04, 0.1], r: [0.11, 0.08, 0.09] }; hd.add(ell(M.main, S.r, S.c));
      hd.add(ell(M.belly, [0.09, 0.036, 0.075], [0, -0.085, 0.1]));
      U.eyes = [-1, 1].map(function (s) { return eye(hd, surf(H.c, H.r, s * 0.5, 0.16), { side: s, w: 0.054, h: 0.066, iris: '#3aa3a6', pupil: '#16242c' }); });
      mouth(hd, surf(S.c, S.r, 0, -0.18), { type: 'open', w: 0.115, h: 0.055, bend: 0.11 });
      [-1, 1].forEach(function (s) { dot(hd, surf(S.c, S.r, s * 0.22, 0.48), 0.007, flat('#7a3414')); cheek(hd, surf(H.c, H.r, s * 0.82, -0.12), 0.03); });
      spots(hd, H.c, H.r, [[0.2, 0.95, 0.016], [-0.3, 0.9, 0.013], [0.6, 0.75, 0.013], [-0.7, 0.7, 0.015], [0.0, 1.2, 0.012]], M.spot);
      var R = rnd(11), sp = []; for (var i = 0; i < 18; i++) sp.push([(R() - 0.5) * 2 * 2.6, 0.15 + R() * 1.1, 0.02 + R() * 0.022]);
      spots(root, BC, BR, sp, M.spot);
      shadow(root, 0.42, 0.7);
      return { outline: ['#8c3f14', 0.007] };
    },
    // ref-04: ไทรเซอราทอปส์ เขียวหม่นอมฟ้า เขายาวสีครีมลายวง ระบายคอมีปุ่มรอบขอบ จะงอยปากครีม จุดสีอ่อนเต็มหลัง
    d: function (root, U) {
      var M = { main: toon('#91aba1'), belly: toon('#ebe5cf', { rim: 0.12 }), horn: toon('#ead9bd', { rim: 0.15 }), ring: flat('#b9a080'), knob: toon('#c6a47c'), spot: flat('#c6dacd'), spot2: flat('#8db0b6'), frill: toon('#89a69f') };
      var body = grp(root), BC = [0, 0.3, -0.1], BR = [0.24, 0.2, 0.29];
      body.add(ell(M.main, BR, BC));
      body.add(ell(M.belly, [0.19, 0.13, 0.23], [0, 0.23, -0.04]));
      [-1, 1].forEach(function (s) {
        body.add(ell(M.main, [0.085, 0.12, 0.09], [s * 0.15, 0.12, 0.08])); foot(body, [s * 0.155, 0.035, 0.11], [0.07, 0.035, 0.07], M.main, flat('#efe3c8'));
        body.add(ell(M.main, [0.1, 0.13, 0.11], [s * 0.16, 0.14, -0.27])); foot(body, [s * 0.165, 0.035, -0.22], [0.075, 0.035, 0.075], M.main, flat('#efe3c8'));
      });
      var tail = taper(M.main, [[0, 0.28, -0.36], [0, 0.18, -0.51], [0.05, 0.1, -0.6], [0.1, 0.08, -0.64]], 0.1, 0.015, 1.3); body.add(tail); U.tail = tail;
      var H = { c: [0, 0, 0], r: [0.2, 0.185, 0.185] }, hd = grp(root, [0, 0.47, 0.2]); U.head = hd;
      hd.add(ell(M.main, H.r, H.c));
      // ระบายคอ: วงรีแบนเอียงไปหลัง + ปุ่มรอบขอบ + จุด
      var fr = grp(hd, [0, 0.12, -0.08]); fr.rotation.x = -0.55;
      var FR = [0.33, 0.27, 0.045]; fr.add(ell(M.frill, FR, [0, 0, 0]));
      for (var k = 0; k <= 10; k++) { var a = -0.25 + k / 10 * (Math.PI + 0.5); fr.add(ell(M.knob, [0.032, 0.032, 0.028], [Math.cos(a) * FR[0] * 0.97, Math.sin(a) * FR[1] * 0.97, 0.01])); }
      var R = rnd(5); for (var q = 0; q < 14; q++) { var ang = R() * Math.PI, rr = 0.35 + R() * 0.5, dd = ell(R() > 0.5 ? M.spot : M.spot2, [0.018 + R() * 0.012, 0.018 + R() * 0.012, 0.004], [Math.cos(ang) * FR[0] * rr, Math.sin(ang) * FR[1] * rr, 0.044]); dd.userData.noOutline = true; fr.add(dd); }
      var S = { c: [0, -0.07, 0.15], r: [0.115, 0.095, 0.1] }; hd.add(ell(M.belly, S.r, S.c));
      var beak = mesh(SPIKE(), M.belly, 0.06, 0.08, 0.055, 0, -0.1, 0.235); beak.rotation.x = 2.2; hd.add(beak);
      var nh = mesh(SPIKE(), M.horn, 0.035, 0.07, 0.035, 0, 0.01, 0.2); nh.rotation.x = 0.5; hd.add(nh);
      [-1, 1].forEach(function (s) {
        var horn = taper(M.horn, [[s * 0.09, 0.11, 0.06], [s * 0.115, 0.23, 0.12], [s * 0.125, 0.33, 0.22], [s * 0.115, 0.38, 0.31]], 0.04, 0.005, 1.4); hd.add(horn);
        [0.14, 0.3, 0.46].forEach(function (t) { var P = horn.userData.curve.getPointAt(t), tg = horn.userData.curve.getTangentAt(t), r = 0.005 + 0.035 * Math.pow(1 - t, 1.4);
          var ring = new T.Mesh(new T.TorusGeometry(r, 0.0035, 6, 20), M.ring); ring.position.copy(P); ring.quaternion.setFromUnitVectors(Z, tg); ring.userData.noOutline = true; hd.add(ring); });
      });
      U.eyes = [-1, 1].map(function (s) { return eye(hd, surf(H.c, H.r, s * 0.52, 0.05), { side: s, w: 0.05, h: 0.062, iris: '#3f9196', pupil: '#17252b' }); });
      mouth(hd, surf(S.c, S.r, 0, -0.35), { type: 'closed', w: 0.09, color: '#5d5146', line: 0.005 });
      [-1, 1].forEach(function (s) { cheek(hd, surf(H.c, H.r, s * 0.82, -0.25), 0.04); });
      var R2 = rnd(23), sp = []; for (var i = 0; i < 22; i++) sp.push([(R2() - 0.5) * 2 * 2.7, 0.1 + R2() * 1.2, 0.016 + R2() * 0.018]);
      spots(body, BC, BR, sp.slice(0, 12), M.spot); spots(body, BC, BR, sp.slice(12), M.spot2);
      shadow(root, 0.48, 0.6);
      return { outline: ['#4f6560', 0.005] };
    },
    // ref-05 + วายุแรปเตอร์: ฟ้าน้ำเงิน ท่านั่งคู่หู ยิ้มปิดปาก ขนนกแทนหนาม (หงอน ปลอกคอ ขนแขน พัดหาง) ฝ่าเท้ายาว
    e: function (root, U) {
      var M = { main: toon('#87adcd'), belly: toon('#efe6cf', { rim: 0.12 }), fea: toon('#d4e5f2', { rim: 0.15 }), fea2: toon('#5f8fc4'), spot: flat('#6290c3'), spot2: flat('#cadce6') };
      var body = grp(root), BC = [0, 0.29, -0.02], BR = [0.2, 0.25, 0.185];
      body.add(ell(M.main, BR, BC));
      var Bl = { c: [0, 0.27, 0.06], r: [0.15, 0.19, 0.135] }; body.add(ell(M.belly, Bl.r, Bl.c));
      [-1, 1].forEach(function (s) {
        var th = ell(M.main, [0.085, 0.075, 0.13], [s * 0.145, 0.09, 0.07]); th.rotation.y = s * 0.3; body.add(th);
        var shin = ell(M.main, [0.038, 0.035, 0.09], [s * 0.18, 0.05, 0.19]); shin.rotation.y = s * 0.35; body.add(shin);
        var ft = grp(body, [s * 0.21, 0.035, 0.27]); ft.rotation.set(-0.35, s * 0.35, 0); foot(ft, [0, 0, 0], [0.05, 0.035, 0.075], M.main, flat('#e6eef3'));
        var arm = grp(body, [s * 0.12, 0.37, 0.15]); arm.rotation.set(1.0, 0, s * 0.3); U.arms.push(arm);
        arm.add(ell(M.main, [0.033, 0.075, 0.033], [0, -0.05, 0])); arm.add(ell(M.main, [0.037, 0.034, 0.037], [0, -0.11, 0.0]));
        for (var f = 0; f < 3; f++) plume(arm, new T.Vector3(s * 0.025, -0.03 - f * 0.03, -0.02), new T.Vector3(s * 0.5, -0.4, -1), 0.05 - f * 0.008, 0.016, f % 2 ? M.fea2 : M.fea);
      });
      var tail = taper(M.main, [[-0.05, 0.12, -0.15], [-0.22, 0.06, -0.21], [-0.38, 0.08, -0.15], [-0.48, 0.18, -0.06], [-0.52, 0.3, -0.02]], 0.1, 0.02, 1.3); body.add(tail); U.tail = tail;
      var cu = tail.userData.curve, end = cu.getPointAt(1), tgE = cu.getTangentAt(1);
      for (var k = -2; k <= 2; k++) plume(body, end, tgE.clone().add(new T.Vector3(k * 0.28, 0, k * 0.12)), 0.09 - Math.abs(k) * 0.012, 0.022, k % 2 ? M.fea2 : M.fea);
      spotsTube(body, tail, [[0.2, 0.3, 0.016], [0.4, -0.2, 0.014], [0.6, 0.4, 0.012]], 0.1, 0.02, M.spot);
      var H = { c: [0, 0, 0], r: [0.2, 0.18, 0.175] }, hd = grp(root, [0, 0.69, 0.03]); U.head = hd;
      // ปลอกคอขนนุ่ม
      for (var c = 0; c < 9; c++) { var a = (c / 8 - 0.5) * 3.6; plume(body, new T.Vector3(Math.sin(a) * 0.15, 0.5, Math.cos(a) * 0.12 - 0.02), new T.Vector3(Math.sin(a), -0.8, Math.cos(a) * 0.8), 0.045, 0.026, M.fea); }
      hd.add(ell(M.main, H.r, H.c));
      var S = { c: [0, -0.065, 0.11], r: [0.145, 0.095, 0.115] }; hd.add(ell(M.main, S.r, S.c));
      U.eyes = [-1, 1].map(function (s) { return eye(hd, surf(H.c, H.r, s * 0.42, 0.13), { side: s, w: 0.06, h: 0.074, iris: '#3e6dab', pupil: '#0d1a3c' }); });
      mouth(hd, surf(S.c, S.r, 0, -0.08), { type: 'closed', w: 0.11, color: '#24477c', line: 0.006 });
      [-1, 1].forEach(function (s) { dot(hd, surf(S.c, S.r, s * 0.16, 0.5), 0.007, flat('#24477c')); cheek(hd, surf(H.c, H.r, s * 0.72, -0.15), 0.04); });
      // หงอนขนบนหัว ชี้ไปหลัง
      [[0, 1.05, 0.09], [0.22, 1.2, 0.075], [-0.22, 1.2, 0.075], [0, 1.4, 0.08], [0.3, 1.5, 0.06], [-0.3, 1.5, 0.06], [0, 1.75, 0.065]].forEach(function (q, i) {
        var s = surf(H.c, H.r, q[0], q[1]); plume(hd, s.p.clone().addScaledVector(s.n, -0.01), s.n.clone().add(new T.Vector3(0, 0.15, -0.9)), q[2], 0.024, i % 3 === 1 ? M.fea2 : M.fea);
      });
      spots(hd, H.c, H.r, [[0.5, 0.65, 0.015], [-0.45, 0.7, 0.013], [0.85, 0.45, 0.012], [-0.9, 0.4, 0.014]], M.spot);
      spots(hd, H.c, H.r, [[0.3, 0.5, 0.009], [-0.25, 0.52, 0.008]], M.spot2);
      spots(body, BC, BR, [[1.0, 0.35, 0.018], [1.3, 0.05, 0.014], [-1.1, 0.3, 0.017], [2.5, 0.35, 0.016], [-2.6, 0.1, 0.014]], M.spot);
      shadow(root, 0.5, 0.5);
      return { outline: ['#2b5288', 0.005] };
    }
  };

  // opts: { face: 'kawaii', exp: 'closed' | 'sleep' | 'wink' | 'laugh' | 'open' }
  function build(key, opts) {
    init(); opts = opts || {}; FACE = opts.face || null; EXP = opts.exp || 'happy';
    var root = new T.Group(), U = { key: key, eyes: [], arms: [], blink: 0, next: 1.5 + Math.random() * 2 };
    var r;
    try { r = BUILD[key](root, U); } finally { FACE = null; EXP = 'happy'; }
    if (r && r.outline) outline(root, r.outline[0], r.outline[1]);
    U.headRest = U.head ? U.head.rotation.clone() : null; U.tailRest = U.tail ? U.tail.rotation.clone() : null;
    root.userData = U; return root;
  }
  function lights(scene) {
    init();
    scene.add(new T.HemisphereLight('#ffffff', '#c8d4cf', 0.46));
    var d = new T.DirectionalLight('#ffffff', 0.62); d.position.set(-1.2, 2.2, 2.4); scene.add(d);
  }
  // ท่าทางเบา ๆ: หายใจ เอียงหัว กะพริบตา กระดิกหาง (หมุนรอบโคนหาง)
  function animate(obj, t, dt) {
    var U = obj.userData;
    obj.scale.y = 1 + Math.sin(t * 2.1) * 0.012;
    if (U.head) { U.head.rotation.z = Math.sin(t * 0.9) * 0.08; U.head.rotation.x = Math.sin(t * 0.7 + 1) * 0.04; }
    if (U.tail) U.tail.rotation.y = Math.sin(t * 2.4) * 0.08;
    U.next -= dt || 0;
    if (U.next <= 0) { U.blink = 0.16; U.next = 2 + Math.random() * 3; }
    var k = 1;
    if (U.blink > 0) { U.blink -= dt || 0; k = Math.max(0.08, Math.abs(U.blink - 0.08) / 0.08); }
    U.eyes.forEach(function (e) { e.scale.y = k; });
  }
  return { DESIGNS: DESIGNS, build: build, lights: lights, animate: animate };
})();
