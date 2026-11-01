/* DinoTrak — ของทุกชิ้นเป็น 3 มิติ (Kelvin 24 ต.ค. 2569: "ทุกอย่างในเกมเป็น 3D ทั้งหมด")
   · Props3D.build(kind, color) = โมเดลของในเกมจากรูปทรงพื้นฐานของ three.js (ไข่ กระดูก รอยเท้า ศิลาร่องรอย แปรง ค้อน ใบไม้ เนื้อ อำพัน สถานี วงรอยแยก)
   · Props3D.snap(kind, id, size) = ภาพนิ่ง 3 มิติ (PNG) ของไดโนเสาร์หรือของชิ้นนั้น — renderer เดียวใช้ร่วมกันทั้งหน้า เก็บไว้ในหน่วยความจำ
     ใช้แทนภาพ SVG ทุกที่ (หมุดบนแผนที่ รายการ การ์ด สวนไดโน กระเป๋า ร้านค้า) ผ่าน DinoArt (art.js ยังเป็นภาพสำรองเมื่อ 3D ปิด/โหลดไม่ได้)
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
    trace: function (c) { // ร่องรอยโบราณ = รอยแยกเวลาเรืองแสงตั้งอยู่กลางอากาศ สูง ~2 ม. (Kelvin 25 ต.ค. "ร่องรอยโบราณ เปลี่ยนเป็นรอยแยก และสัญลักษณ์แยก")
      // c = สีตามประเภทสถานที่ (หรือ { color, sym } — sym = สัญลักษณ์ลอยเหนือรอยแยกบนแผนที่ 3 มิติ) · ภาพนิ่งไม่มีสัญลักษณ์ (หน้าเกมวางเป็นตัวอักษรคมชัดทับเอง)
      var o = typeof c === 'object' && c ? c : { color: c }, col = o.color || '#7fe8ff', g = new T.Group();
      var rock = toon('#8d8170'), rock2 = toon('#a99c84');
      [[0.42, 0.1, 0.12, 0.22], [-0.38, 0.08, 0.2, 0.18], [0.1, 0.07, -0.4, 0.16], [-0.18, 0.06, 0.38, 0.13], [0.3, 0.05, -0.18, 0.11]].forEach(function (p, i) { var r = m(new T.DodecahedronGeometry(p[3], 0), i % 2 ? rock : rock2, p[0], p[1], p[2], 1, 0.7, 1); r.rotation.set(i, i * 1.7, 0); g.add(r); }); // เศษหินแตกรอบฐาน
      var glowDisc = new T.Mesh(new T.CircleGeometry(0.62, 32), glow(col, { transparent: true, opacity: 0.35, depthWrite: false })); glowDisc.rotation.x = -Math.PI / 2; glowDisc.position.y = 0.015; g.add(glowDisc);
      // รอยแยก: เส้นซิกแซกแนวตั้ง (หนาตรงกลาง แหลมหัวท้าย) สองชั้น — ขอบสีเข้มโปร่ง + แกนสว่าง · หันได้ทุกทาง (สองหน้า)
      var pts = [[0, 0], [0.13, 0.35], [-0.07, 0.62], [0.16, 0.95], [-0.04, 1.22], [0.1, 1.5], [0, 1.78]];
      function crack(w) { var sh = new T.Shape(); sh.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) sh.lineTo(pts[i][0] + w * Math.sin(i / (pts.length - 1) * Math.PI), pts[i][1]); for (var j = pts.length - 2; j > 0; j--) sh.lineTo(pts[j][0] - w * Math.sin(j / (pts.length - 1) * Math.PI), pts[j][1]); sh.closePath(); return new T.ShapeGeometry(sh); }
      var outer = new T.Mesh(crack(0.34), glow(col, { transparent: true, opacity: 0.45, side: T.DoubleSide, depthWrite: false })); outer.position.y = 0.28; g.add(outer);
      var mid = new T.Mesh(crack(0.18), glow(col, { side: T.DoubleSide })); mid.position.set(0, 0.28, 0.004); g.add(mid);
      var core = new T.Mesh(crack(0.06), glow('#ffffff', { side: T.DoubleSide })); core.position.set(0, 0.28, 0.008); g.add(core);
      var shards = new T.Group(); [[0.45, 1.1, 0.1], [-0.42, 0.75, -0.1], [0.3, 1.75, -0.15], [-0.35, 1.55, 0.12]].forEach(function (p, i) { var t = m(new T.TetrahedronGeometry(0.07 + i * 0.012, 0), glow(col), p[0], p[1], p[2]); t.rotation.set(i, i * 2, i); shards.add(t); }); g.add(shards);
      if (o.sym && typeof document !== 'undefined') { // สัญลักษณ์ประเภทลอยเหนือรอยแยก (ป้ายกลมขอบสี หันเข้ากล้องเสมอ)
        var cv = document.createElement('canvas'); cv.width = cv.height = 128; var x = cv.getContext('2d');
        x.fillStyle = '#ffffff'; x.beginPath(); x.arc(64, 64, 58, 0, Math.PI * 2); x.fill(); x.lineWidth = 9; x.strokeStyle = col; x.stroke();
        x.font = '64px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(o.sym, 64, 70);
        var tx = new T.CanvasTexture(cv); if (T.SRGBColorSpace) tx.colorSpace = T.SRGBColorSpace;
        var badge = new T.Sprite(new T.SpriteMaterial({ map: tx, depthWrite: false })); badge.scale.set(0.62, 0.62, 1); badge.position.y = 2.45; g.add(badge);
      }
      g.userData.spin = function (dt) { shards.rotation.y += dt * 0.8; };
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
    station: function (c) { // ศูนย์ติดตามปรากฏการณ์ = เสาสัญญาณมือถือโครงเหล็กสูง ~5 ม. (Kelvin 25 ต.ค. "เป็นรูปเสาสัญญาณมือถือ") · ไฟยอด + ขอบแผงเสาอากาศ = สีทีมที่ถือ
      var g = new T.Group(), col = c || '#c9d3ff', steel = toon('#b8c2d6'), dark = toon('#5b6688'), panel = toon('#f2f4f8'), up = new T.Vector3(0, 1, 0);
      function beam(a, b, r, mat) { var A = new T.Vector3(a[0], a[1], a[2]), B = new T.Vector3(b[0], b[1], b[2]), d = B.clone().sub(A), o = new T.Mesh(new T.CylinderGeometry(r, r, d.length(), 6), mat); o.position.copy(A).add(B).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(up, d.normalize()); g.add(o); }
      g.add(m(new T.BoxGeometry(1.5, 0.16, 1.5), toon('#8d93a6'), 0, 0.08, 0)); // ฐานคอนกรีต
      var H = 4.6, w0 = 0.6, w1 = 0.14, at = function (y) { return w0 + (w1 - w0) * (y / H); }, corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
      corners.forEach(function (k) { beam([k[0] * w0, 0.16, k[1] * w0], [k[0] * w1, H, k[1] * w1], 0.05, steel); }); // ขา 4 ต้นสอบเข้าหายอด
      [0.16, 1.1, 2.05, 3.0, 3.9].forEach(function (y0, i, ys) { // คานนอน + ค้ำไขว้ทุกด้าน
        var y1 = ys[i + 1] || H, a0 = at(y0), a1 = at(y1);
        for (var j = 0; j < 4; j++) {
          var p = corners[j], q = corners[(j + 1) % 4];
          beam([p[0] * a0, y0, p[1] * a0], [q[0] * a0, y0, q[1] * a0], 0.028, steel);
          beam([p[0] * a0, y0, p[1] * a0], [q[0] * a1, y1, q[1] * a1], 0.022, steel);
        }
      });
      g.add(m(new T.CylinderGeometry(0.42, 0.42, 0.06, 16), dark, 0, 4.15, 0)); // ชานรอบเสา
      for (var i = 0; i < 3; i++) { // แผงเสาอากาศ 3 ด้าน ขอบสีทีม
        var ang = i / 3 * Math.PI * 2, pg = new T.Group();
        pg.add(m(new T.BoxGeometry(0.2, 0.8, 0.08), panel, 0, 0, 0)); pg.add(m(new T.BoxGeometry(0.22, 0.08, 0.1), glow(col), 0, 0.42, 0)); pg.add(m(new T.BoxGeometry(0.22, 0.08, 0.1), glow(col), 0, -0.42, 0));
        pg.position.set(Math.sin(ang) * 0.42, 4.45, Math.cos(ang) * 0.42); pg.rotation.y = ang; g.add(pg);
      }
      var dish = m(new T.SphereGeometry(0.22, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.6), panel, 0.3, 3.35, 0.3); dish.rotation.set(-Math.PI / 2, 0, -0.8); g.add(dish); // จานไมโครเวฟ
      beam([0, H, 0], [0, H + 0.55, 0], 0.03, steel); // เสาล่อฟ้า
      var light = m(sph(0.13), glow(col), 0, H + 0.62, 0); g.add(light); // ไฟยอดสีทีม
      var halo = new T.Mesh(new T.TorusGeometry(0.62, 0.035, 8, 32), glow(col, { transparent: true, opacity: 0.8 })); halo.rotation.x = Math.PI / 2; halo.position.y = 4.75; g.add(halo);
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
  // ── หลังสำเร็จ (Kelvin 25 ต.ค. "ปรับกระดูกที่ขุดพบแล้ว และสัตว์ที่ฝึกสำเร็จแล้วให้มีเอฟเฟกต์แปลกตาขึ้น") ──
  // ทุกชิ้นขยับใน userData.spin(dt) (เรียกจาก tick ของ world3d ทุกเฟรมที่มองเห็น) · ไม่สร้างของใหม่ระหว่างเฟรม
  var add = function (c) { return glow(c, { transparent: true, depthWrite: false }); }; // แผนที่สีอ่อน: แสงแบบบวกสีจะกลายเป็นขาว → ใช้สีเข้มโปร่งแสง
  function rainbow(geo, alpha) { // ไล่สีรุ้งตามมุมรอบวง (vertex colors)
    var pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new T.Color();
    for (var i = 0; i < pos.count; i++) { var a = Math.atan2(pos.getY(i), pos.getX(i)); c.setHSL(((a / (Math.PI * 2)) + 1) % 1, 0.95, 0.55); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    return new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: alpha, depthWrite: false, side: T.DoubleSide }));
  }
  function heartGeo() { var h = new T.Shape(); h.moveTo(0, -0.1); h.bezierCurveTo(-0.16, 0.02, -0.1, 0.16, 0, 0.07); h.bezierCurveTo(0.1, 0.16, 0.16, 0.02, 0, -0.1); return new T.ShapeGeometry(h, 8); }
  // ภาพโฮโลแกรมของสายพันธุ์ที่ปลุกชีพ: ตัวเดียวกับในเกม แต่เป็นเส้นแสงโปร่งสีฟ้า ยาว ~2.2 ม.
  function hologram(sp) {
    if (!sp || !window.Dino3D) return null;
    var o; try { o = window.Dino3D.build(sp, 2.2, { hq: false }); } catch (e) { return null; }
    var mat = add('#14c8e6'); mat.wireframe = true; mat.opacity = 0.7;
    o.traverse(function (x) { if (x.isMesh) { x.material = mat; x.castShadow = false; } });
    var P = o.userData.parts || {}; if (P.shadow) P.shadow.visible = false; if (P.cheeks) P.cheeks.visible = false; // โฮโลแกรมไม่มีเงาที่พื้น/แก้ม
    o.userData.holoMat = mat; return o;
  }
  B.relic = function (o) { // กระดูกที่ขุดแล้ว → ศิลาปลุกชีพ: กระดูกทองลอยหมุน ลำแสงทอง ผลึกอำพันโคจร ประกายลอยขึ้น โฮโลแกรมตัวที่ปลุกชีพ
    o = o || {}; var g = new T.Group(), gold = toon('#ffe7a3', { emissive: new T.Color('#7a5200'), emissiveIntensity: 0.6 });
    var sig = new T.Mesh(new T.CircleGeometry(1.5, 48), add('#ffb300')); sig.rotation.x = -Math.PI / 2; sig.position.y = 0.02; sig.material.opacity = 0.35; g.add(sig);
    var runes = new T.Group(); for (var i = 0; i < 8; i++) { var r = new T.Mesh(new T.TorusGeometry(1.25, 0.05, 6, 20, Math.PI / 6), add('#e08a00')); r.rotation.x = Math.PI / 2; r.rotation.z = i / 8 * Math.PI * 2; r.material.opacity = 0.9; runes.add(r); } runes.position.y = 0.04; g.add(runes);
    var bone = B.bone(); bone.traverse(function (x) { if (x.isMesh) x.material = gold; }); bone.scale.setScalar(2.2); g.add(bone);
    var beam = new T.Mesh(new T.CylinderGeometry(0.16, 0.42, 6, 24, 1, true), add('#ffc107')); beam.material.side = T.DoubleSide; beam.material.opacity = 0.3; beam.position.y = 3; g.add(beam);
    var gems = [], sparks = [];
    for (var j = 0; j < 5; j++) { var c = new T.Mesh(new T.OctahedronGeometry(0.12, 0), toon('#ff9f1a', { emissive: new T.Color('#7a3d00'), emissiveIntensity: 0.5 })); c.material.opacity = 0.95; g.add(c); gems.push(c); }
    for (var k = 0; k < 14; k++) { var sk = new T.Mesh(new T.OctahedronGeometry(0.05, 0), add(k % 3 ? '#ffb300' : '#14c8e6')); sk.userData.ph = Math.random(); sk.userData.a = Math.random() * 6.28; g.add(sk); sparks.push(sk); }
    var holo = hologram(o.species); if (holo) { holo.position.y = 1.35; g.add(holo); }
    var t = Math.random() * 10;
    g.userData.spin = function (dt) {
      t += dt;
      bone.position.y = 0.55 + Math.sin(t * 1.6) * 0.12; bone.rotation.y += dt * 0.9; bone.rotation.z = Math.sin(t * 1.1) * 0.15;
      runes.rotation.y -= dt * 0.6; sig.material.opacity = 0.28 + Math.sin(t * 2.4) * 0.1; beam.material.opacity = 0.24 + Math.sin(t * 3.1) * 0.08;
      for (var a = 0; a < gems.length; a++) { var an = t * 0.9 + a / gems.length * Math.PI * 2; gems[a].position.set(Math.cos(an) * 1.05, 0.75 + Math.sin(t * 2 + a) * 0.25, Math.sin(an) * 1.05); gems[a].rotation.y += dt * 3; }
      for (var b = 0; b < sparks.length; b++) { var s = sparks[b].userData; s.ph = (s.ph + dt * 0.28) % 1; sparks[b].position.set(Math.cos(s.a + s.ph * 4) * 0.35, 0.3 + s.ph * 5.5, Math.sin(s.a + s.ph * 4) * 0.35); sparks[b].material.opacity = Math.sin(s.ph * Math.PI); }
      if (holo) { holo.rotation.y += dt * 0.5; holo.position.y = 1.35 + Math.sin(t * 1.3) * 0.08; holo.userData.holoMat.opacity = 0.32 + Math.sin(t * 7) * 0.06 + (Math.sin(t * 23) > 0.96 ? 0.25 : 0); } // กระพริบแบบสัญญาณโฮโลแกรม
    };
    return g;
  };
  B.blessing = function () { // ตัวที่ฝึกสำเร็จแล้ว → พรสายรุ้ง: วงแสงสายรุ้งหมุนที่พื้น ซุ้มรุ้ง หัวใจลอยขึ้น ประกายดาว
    var g = new T.Group();
    var disc = rainbow(new T.RingGeometry(0.55, 1.15, 64, 1), 0.6); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.03; g.add(disc);
    var inner = new T.Mesh(new T.CircleGeometry(0.55, 40), add('#ff8ad0')); inner.material.opacity = 0.3; inner.rotation.x = -Math.PI / 2; inner.position.y = 0.025; g.add(inner);
    var arc = rainbow(new T.TorusGeometry(1.25, 0.07, 8, 64, Math.PI), 0.85); arc.position.y = 0.02; g.add(arc);
    var hg = heartGeo(), hearts = [], stars = [];
    for (var i = 0; i < 9; i++) { var h = new T.Mesh(hg, add(i % 2 ? '#ff2d9b' : '#ff5fb4')); h.material.side = T.DoubleSide; h.userData.ph = i / 9; h.userData.a = Math.random() * 6.28; h.userData.r = 0.4 + Math.random() * 0.6; g.add(h); hearts.push(h); }
    for (var j = 0; j < 10; j++) { var s = new T.Mesh(new T.OctahedronGeometry(0.05, 0), add(j % 2 ? '#ffb300' : '#b07cff')); s.position.set((Math.random() - 0.5) * 2.4, 0.3 + Math.random() * 1.6, (Math.random() - 0.5) * 2.4); s.userData.ph = Math.random() * 6.28; g.add(s); stars.push(s); }
    var t = Math.random() * 10;
    g.userData.spin = function (dt) {
      t += dt;
      disc.rotation.z += dt * 0.7; inner.material.opacity = 0.22 + Math.sin(t * 2) * 0.08;
      arc.rotation.y = Math.sin(t * 0.4) * 0.6; arc.scale.setScalar(1 + Math.sin(t * 1.8) * 0.04);
      for (var a = 0; a < hearts.length; a++) { var u = hearts[a].userData; u.ph = (u.ph + dt * 0.22) % 1; var y = u.ph * 2.6; hearts[a].position.set(Math.cos(u.a) * u.r + Math.sin(t * 2 + a) * 0.08, 0.2 + y, Math.sin(u.a) * u.r); hearts[a].rotation.y = t * 1.5 + a; hearts[a].scale.setScalar(0.6 + u.ph * 0.9); hearts[a].material.opacity = Math.sin(u.ph * Math.PI) * 0.95; }
      for (var b = 0; b < stars.length; b++) { var v = 0.5 + 0.5 * Math.sin(t * 4 + stars[b].userData.ph); stars[b].material.opacity = v; stars[b].scale.setScalar(0.5 + v); stars[b].rotation.y += dt * 2; }
    };
    return g;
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
  // ขอบสติกเกอร์ (Kelvin 25 ต.ค. "รอยเท้า กระดูก และไดโนเสาร์คมชัดขึ้นตอนดูภาพรวม"): ภาพเล็กบนแผนที่สีอ่อนกลืนกับพื้น
  // → ขอบขาวหนา + เส้นนอกสีเข้มบาง รอบเงาของตัว (ทำจากช่องโปร่งใสของภาพ) ให้ตัดกับแผนที่ชัดเจนทุกสี
  function sticker(src) {
    var n = src.width, out = document.createElement('canvas'), sil = document.createElement('canvas'); out.width = out.height = sil.width = sil.height = n;
    var s = sil.getContext('2d'), o = out.getContext('2d'), w = Math.max(2, Math.round(n * 0.022)), k = Math.max(1, Math.round(n * 0.008));
    function ring(color, r) { s.globalCompositeOperation = 'source-over'; s.clearRect(0, 0, n, n); s.drawImage(src, 0, 0); s.globalCompositeOperation = 'source-in'; s.fillStyle = color; s.fillRect(0, 0, n, n);
      for (var i = 0; i < 16; i++) { var a = i / 16 * Math.PI * 2; o.drawImage(sil, Math.cos(a) * r, Math.sin(a) * r); } }
    ring('rgba(40,30,60,.55)', w + k); ring('#ffffff', w); o.drawImage(src, 0, 0);
    return out.toDataURL('image/png');
  }
  // kind = 'dino' (id = สายพันธุ์) หรือชื่อของ · mood = อารมณ์ของไดโนเสาร์ในภาพ (ค่าเริ่มต้น เชื่อง = หน้ายิ้มตาโต)
  function snap(kind, id, mood, size) {
    size = size || 256; // 192 → 256: หมุดบนจอความละเอียดสูง (3x) ยังคม
    var key = kind + ':' + (id || '') + ':' + (mood || '') + ':' + size;
    if (cache[key]) return cache[key];
    try {
      init(); var X = renderer(size), obj;
      if (kind === 'dino') { obj = window.Dino3D.build(id, 2, { show: true, face: 'buddy', hq: false }); window.Dino3D.setMood(obj, mood || 'tame'); var sh = obj.userData.parts && obj.userData.parts.shadow; if (sh) sh.visible = false; /* ขอบสติกเกอร์รอบเงาจะกลายเป็นจาน */ for (var i = 0; i < 40; i++) window.Dino3D.animate(obj, 1 / 30, 0.3 + i / 30, 0); }
      else obj = build(kind, id);
      X.scene.add(obj);
      var box = new T.Box3().setFromObject(obj), dim = box.getSize(new T.Vector3()), ctr = box.getCenter(new T.Vector3()), fit = Math.max(dim.x, dim.y, dim.z);
      var yaw = kind === 'dino' ? 0.85 : kind === 'print' ? 0 : kind === 'trace' ? 0.2 : 0.55, pitch = kind === 'print' ? 1.2 : 0.32, d = fit * (kind === 'dino' ? 1.85 : 2.2); // ห่างขึ้นนิด เผื่อที่ให้ขอบสติกเกอร์
      X.cam.position.set(ctr.x + Math.sin(yaw) * Math.cos(pitch) * d, ctr.y + Math.sin(pitch) * d, ctr.z + Math.cos(yaw) * Math.cos(pitch) * d);
      X.cam.lookAt(ctr); X.cam.updateProjectionMatrix();
      X.r.clear(); if (kind === 'dino' && window.Toon && Toon.render) Toon.render(X.r, X.scene, X.cam); else X.r.render(X.scene, X.cam); // ไดโนเสาร์: ตัวโชว์ หน้า ref-02 + เส้นขอบบาง (ART-STYLE.md §4.7)
      cache[key] = size <= 400 ? sticker(X.c) : X.c.toDataURL('image/png');
      X.scene.remove(obj);
      return cache[key];
    } catch (e) { return null; }
  }
  return { build: build, snap: snap, kinds: Object.keys(B) };
})();
