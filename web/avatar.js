/* DinoTrak — ตัวละครแทร็กเกอร์ 3 มิติ (Kelvin 24 ต.ค. 2569: "ทำระบบสร้างตัวละคร ช ญ เลือกชุดแต่งตัวได้ เหมือนในหนัง Ready Player One
   … ตัวละครลงไปเดินบนแผนที่จริง ขนาดเท่าคนจริง ย่อขยายแผนที่เหมือนมีคนจริงเดินอยู่บนนั้น เป็น 3D" · "ความละเอียดฝีมือสตูดิโอมืออาชีพ")
   · ประกอบจากรูปทรงพื้นฐานของ three.js ในโค้ด (ไม่ซื้อโมเดล — Kelvin Q4) หน่วยเป็นเมตร สูง 1.75 / 1.66 ม. ออกแบบเอง ไม่เลียนตัวละครในหนัง
   · การ์ตูนหัวโต: หน้าเป็นภาพวาด (ตาโต ไฮไลต์ คิ้ว ปาก แก้มแดง · 8 สีหน้า กะพริบตา) · มือมีนิ้ว · รองเท้าผ้าใบมีพื้น/เชือก · ผม 6 ทรง (หางม้า/ผมยาวสะบัดตามตัว)
     เสื้อผ้ามีปก กระเป๋า ซิป ขอบนีออนเรืองแสง · สไตล์เดียวกับไดโนเสาร์ (toon.js: แสงเงา 3 ระดับ ขอบสว่าง เส้นขอบหมึก)
   · บนแผนที่: ชั้น 3 มิติของ world3d.js วางที่ตำแหน่ง GPS หันตามทิศที่เดิน · ขนาดตามซูม (px) · เดิน/วิ่ง/ยืนหายใจ มองรอบ ๆ
   · รอบ 2 (Kelvin 24 ต.ค. "รายละเอียดลึกและคมชัดขึ้น"): ผิวโค้งเนียน เงา 4 ขั้นอมสี AO ใต้ชิ้นส่วน หน้า 512 px (ม่านตามีลาย ขนตาเป็นแผ่น ขีดแก้ม)
     ปอยผมคม + ประกายผมเป็นวง มือแยกนิ้ว รองเท้ามีเชือกไขว้/ตาไก่/เส้นนีออนรอบพื้น ซิปมีฟัน กระเป๋า หูเข็มขัด รอยยับ · หน้าต่างแต่งตัวซูมดูหน้าใกล้ได้
   · ท่าพิเศษ emote(obj, 'cheer' | 'wave' | 'love') ~1.5 วิ แล้วกลับท่าเดิม (เชียร์ตอนไดโนเสาร์เชื่อง · หัวใจตอนลูบหัว)
   window.DinoAvatar = { OPTS, TH, defaults(seed), clean, build(cfg, seed, { lite }), animate(obj, dt, speed, t), emote(obj, name),
     preview(canvas, cfg, seed) → { set, walk, emote, zoom(0…1), stop, resize }, walker(world, cfg, seed, id = 'me') → { set, moveTo, state, heading, emote, drop }, px(zoom), ME_ZOOM } */
window.DinoAvatar = (function () {
  'use strict';
  // ตัวเลือก (ต้องตรงกับ worker/src/avatar.ts — เซิร์ฟเวอร์ตรวจค่าเดียวกัน)
  var OPTS = {
    body: ['m', 'f'],
    skin: ['#f6d7c3', '#eac0a0', '#d8a77f', '#b97f55', '#8d5a3b', '#5e3b26'],
    hair: ['short', 'spiky', 'long', 'ponytail', 'bun', 'buzz'],
    hairColor: ['#1f1a17', '#5a3825', '#a8672f', '#e2c27a', '#d24b3a', '#35f2ff', '#ff4fb8', '#f4f4f4'],
    top: ['tee', 'jacket', 'explorer', 'hoodie'],
    topColor: ['#2b3a67', '#1f8a70', '#e8a33c', '#d64545', '#6c4bd1', '#f2f2f2', '#2a2a2a', '#3fa7d6'],
    bottom: ['pants', 'shorts', 'skirt'],
    bottomColor: ['#2a2f45', '#4a4a4a', '#6b4f2a', '#2f6b55', '#8a2f4a', '#d7c9a8', '#1c1c1c', '#3f5fa8'],
    shoes: ['#f4f4f4', '#2a2a2a', '#d64545', '#e8a33c', '#35f2ff', '#6c4bd1'],
    gear: ['none', 'visor', 'goggles'],
    neon: ['#35f2ff', '#ff4fb8', '#a6ff4d', '#ffc94d', '#b07cff']
  };
  var TH = {
    body: { m: 'ชาย', f: 'หญิง' }, hair: { short: 'สั้น', spiky: 'ตั้ง', long: 'ยาว', ponytail: 'หางม้า', bun: 'มวย', buzz: 'เกรียน' },
    top: { tee: 'ยืด', jacket: 'แจ็กเก็ต', explorer: 'ชุดสำรวจ', hoodie: 'ฮู้ด' }, bottom: { pants: 'ขายาว', shorts: 'ขาสั้น', skirt: 'กระโปรง' },
    gear: { none: 'ไม่ใส่', visor: 'ไวเซอร์ VR', goggles: 'แว่นสนาม' }
  };
  // ตัวละครเริ่มต้นสุ่มจากรหัสผู้เล่น (ก่อนผู้เล่นแต่งเอง)
  function defaults(seed) {
    var h = 2166136261; String(seed || 'x').split('').forEach(function (c) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; });
    var pick = function (k) { var a = OPTS[k], v = a[h % a.length]; h = Math.imul(h ^ (h >>> 13), 16777619) >>> 0; return v; };
    var c = {}; Object.keys(OPTS).forEach(function (k) { c[k] = pick(k); });
    if (c.body === 'm' && c.bottom === 'skirt') c.bottom = 'pants';
    return c;
  }
  function clean(cfg, seed) {
    var d = defaults(seed), c = {};
    Object.keys(OPTS).forEach(function (k) { c[k] = cfg && OPTS[k].indexOf(cfg[k]) >= 0 ? cfg[k] : d[k]; });
    return c;
  }

  // ── ประกอบตัว (เมตร · หันหน้าไป +Z · เท้าอยู่ที่ y = 0) ──
  // Kelvin 24 ต.ค. "ความละเอียดฝีมือสตูดิโอ": สัดส่วนการ์ตูน (หัวโต ~5 หัว) · ใบหน้าเป็นภาพวาดบนผิวหัว (ตา ไฮไลต์ คิ้ว ปาก แก้มแดง สลับสีหน้าได้)
  // · ทุกชิ้นของกระดูกเดียวกันรวมเป็น mesh เดียว (สีที่จุดยอด) → วาดน้อยครั้ง แม้รายละเอียดมาก · เส้นขอบหมึก + ขอบสว่างจาก toon.js
  // Kelvin 24 ต.ค. (รอบ 2) "ปรับตัวละครให้มีรายละเอียดลึกและคมชัดขึ้น": ผิวโค้งเนียนขึ้น (Q = จำนวนเหลี่ยม ×1.7) · เงา 4 ขั้นอมสีม่วง/อมแดงที่ผิว
  // · ใต้ชิ้นส่วนเข้มลง (AO ที่จุดยอด) · ภาพหน้า 512 px ต่อสีหน้า · มือแยกนิ้ว · ตะเข็บ/ซิป/เชือกรองเท้า · เงาใต้คาง · ประกายผมเป็นวง
  var T = null, GEO = {}, ATLAS = {}, MAT = {}, Q = 1.7, WARM = null;
  var nq = function (n) { return Math.max(3, Math.round(n * Q)); };
  var clamp = function (x, a, b) { return x < a ? a : x > b ? b : x; };
  var col = function (h) { return new T.Color(h); };
  var shade = function (h, k) { var c = new T.Color(h); return k < 0 ? c.multiplyScalar(1 + k) : c.lerp(new T.Color('#ffffff'), k); };
  var geo = function (k, f) { k += '@' + Q; return GEO[k] || (GEO[k] = f()); }; // แคชแยกตามความละเอียด (ตัวเรา / ตัวคนอื่นแบบเบา)
  var SPH = function (w, h) { return geo('s' + w + 'x' + h, function () { return new T.SphereGeometry(1, nq(w), nq(h)); }); };
  var BOX = function () { return geo('b', function () { return new T.BoxGeometry(1, 1, 1); }); };
  var CAPS = function (r, l, n) { var k = 'c' + r.toFixed(3) + '|' + l.toFixed(3) + '|' + n; return geo(k, function () { return new T.CapsuleGeometry(r, l, Q > 1 ? 4 : 2, nq(n)); }); };
  var TOR = function (R, r, a, n) { var k = 't' + R + '|' + r + '|' + a + '|' + n, rad = Q > 1 ? (r < 0.013 ? 4 : R === 1 ? 6 : 8) : (r < 0.013 || R === 1 ? 3 : 5); return geo(k, function () { return new T.TorusGeometry(R, r, rad, nq(n || 14), a || Math.PI * 2); }); }; // เส้นบางใช้ 4 เหลี่ยมพอ
  var CYL = function (a, b, h, n, open, t0, tl) { var k = 'y' + [a, b, h, n, open, t0, tl].join('|'); return geo(k, function () { return new T.CylinderGeometry(a, b, h, nq(n), 1, !!open, t0 || 0, tl == null ? Math.PI * 2 : tl); }); };

  // ทรงหัว: ทรงกลมรีที่แก้มป่องเล็กน้อย (หัว ผิวหน้า และผมใช้ทรงเดียวกัน → ภาพหน้าแนบสนิท)
  var RX = 0.152, RY = 0.165, RZ = 0.148, HC = 0.15, LOW = 0.85; // รัศมีหัว · กลางหัวสูงจากโคนคอ · ครึ่งล่างสั้นลง (คางเล็กแบบการ์ตูน)
  function headShape(g, grow, clean) {
    var p = g.attributes.position, v = new T.Vector3();
    for (var i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      var cheek = Math.exp(-Math.pow((v.y + 0.42) / 0.3, 2)), chin = v.y < -0.62 ? (v.y + 0.62) * 0.35 : 0;
      p.setXYZ(i, v.x * RX * grow * (1 + 0.07 * cheek + chin), v.y * RY * grow * (v.y < 0 ? LOW : 1), v.z * RZ * grow * (1 + 0.05 * cheek + chin * 0.4));
    }
    g.computeVertexNormals();
    // หน้าแบบอนิเมะ: เบน normal ด้านหน้าขึ้นหาแสง → แก้ม/คางไม่เป็นแถบเงาดำ เหลือเงาที่ขอบหน้าและใต้คาง (เทคนิคเกมการ์ตูน)
    if (clean) {
      var n = g.attributes.normal, d = new T.Vector3();
      for (i = 0; i < n.count; i++) {
        v.fromBufferAttribute(n, i); var w = clamp((v.z + 0.25) * 1.2, 0, 1) * clamp((v.y + 1.0) / 0.45, 0, 1) * 0.9;
        d.set(v.x * 0.45, 0.5, 0.8).normalize(); v.lerp(d, w).normalize(); n.setXYZ(i, v.x, v.y, v.z);
      }
    }
    return g;
  }
  // จุดบนผิวหัว (lat ขึ้นจากแนวตา, lon ไปทาง +X) → ตำแหน่ง + มุม (หันออกจากผิว)
  function onHead(lat, lon, grow) {
    var x = Math.cos(lat) * Math.sin(lon), y = Math.sin(lat), z = Math.cos(lat) * Math.cos(lon);
    var cheek = Math.exp(-Math.pow((y + 0.42) / 0.3, 2));
    return { p: [x * RX * grow * (1 + 0.07 * cheek), HC + y * RY * grow * (y < 0 ? LOW : 1), z * RZ * grow * (1 + 0.05 * cheek)], lat: lat, lon: lon };
  }

  // ── ชุดชิ้นส่วนของกระดูกหนึ่งชิ้น → รวมเป็น mesh เดียว (สีที่จุดยอด + เรืองแสง aGlow) ──
  function kit() {
    var on = [], off = [], m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), P = new T.Vector3(), S = new T.Vector3();
    function put(g, c, o) {
      o = o || {}; var p = o.p || [0, 0, 0], s = o.s || [1, 1, 1], r = o.r || [0, 0, 0];
      e.set(r[0], r[1], r[2], o.order || 'XYZ'); q.setFromEuler(e); if (o.q) q.premultiply(o.q);
      m.compose(P.set(p[0], p[1], p[2]), q, S.set(s[0], s[1], s[2]));
      (o.line === false ? off : on).push({ g: g, m: m.clone(), c: typeof c === 'string' ? col(c) : c, glow: o.glow ? 1 : 0, warm: c === WARM ? 1 : 0, ao: o.ao == null ? 1 : o.ao });
    }
    return {
      put: put,
      ell: function (c, x, y, z, rx, ry, rz, o) { o = o || {}; o.p = [x, y, z]; o.s = [rx, ry, rz]; put(SPH(o.w || 10, o.h || 7), c, o); },
      box: function (c, x, y, z, sx, sy, sz, o) { o = o || {}; o.p = [x, y, z]; o.s = [sx, sy, sz]; put(BOX(), c, o); },
      // แคปซูลจากจุด a ถึงจุด b รัศมี r
      cap: function (c, r, a, b, o) {
        o = o || {}; var d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length();
        o.p = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; o.q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
        put(CAPS(r, Math.max(0.001, L), o.n || 8), c, o);
      },
      mesh: function (parent, mat) {
        var out = [];
        [[on, false], [off, true]].forEach(function (pair) {
          if (!pair[0].length) return;
          var mm = new T.Mesh(merge(pair[0]), mat); mm.userData.noOutline = pair[1]; parent.add(mm); out.push(mm);
        });
        return out[0];
      }
    };
  }
  function merge(items) {
    var nv = 0, ni = 0;
    items.forEach(function (it) { nv += it.g.attributes.position.count; ni += it.g.index ? it.g.index.count : it.g.attributes.position.count; });
    var pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), cl = new Float32Array(nv * 3), gl = new Float32Array(nv * 2), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    var v = 0, i = 0, p = new T.Vector3(), n = new T.Vector3(), nm = new T.Matrix3();
    items.forEach(function (it) {
      var A = it.g.attributes.position, N = it.g.attributes.normal, I = it.g.index, flip = it.m.determinant() < 0; nm.getNormalMatrix(it.m);
      for (var k = 0; k < A.count; k++) {
        p.fromBufferAttribute(A, k).applyMatrix4(it.m); n.fromBufferAttribute(N, k).applyMatrix3(nm).normalize();
        var o = (v + k) * 3; pos[o] = p.x; pos[o + 1] = p.y; pos[o + 2] = p.z; nor[o] = n.x; nor[o + 1] = n.y; nor[o + 2] = n.z;
        // AO ที่จุดยอด: ผิวที่หันลงพื้นเข้มขึ้น (ใต้คาง ใต้แขน ใต้ชายเสื้อ) → ชิ้นส่วนดูซ้อนกันเป็นชั้น · ชิ้นเรืองแสงไม่ลด
        var ao = it.glow ? 1 : 1 - it.ao * 0.2 * clamp((0.35 - n.y) / 1.35, 0, 1);
        cl[o] = it.c.r * ao; cl[o + 1] = it.c.g * ao; cl[o + 2] = it.c.b * ao; gl[(v + k) * 2] = it.glow; gl[(v + k) * 2 + 1] = it.warm;
      }
      var cnt = I ? I.count : A.count;
      for (k = 0; k < cnt; k += 3) {
        var a0 = I ? I.getX(k) : k, a1 = I ? I.getX(k + 1) : k + 1, a2 = I ? I.getX(k + 2) : k + 2;
        idx[i++] = v + a0; idx[i++] = v + (flip ? a2 : a1); idx[i++] = v + (flip ? a1 : a2);
      }
      v += A.count;
    });
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3));
    g.setAttribute('color', new T.BufferAttribute(cl, 3)); g.setAttribute('aGlow', new T.BufferAttribute(gl, 2)); g.setIndex(new T.BufferAttribute(idx, 1));
    g.computeBoundingSphere(); return g;
  }
  // วัสดุร่วมทุกตัวละคร: toon 4 ระดับ (Toon.grad('deep')) + ขอบสว่าง · สีจากจุดยอด · aGlow.x = 1 สว่างเหมือนไฟนีออน
  // · เงาอมสี (ฝีมือสตูดิโอ ไม่ใช่แค่มืดลง): ผ้า/ผม = อมม่วงเข้ากับธีมกรมท่า · ผิว (aGlow.y = 1) = อมแดงอุ่นแบบแสงลอดผิว
  function bodyMat() {
    if (MAT.body) return MAT.body;
    var m = window.Toon ? Toon.mat('#ffffff', { rim: 0.3, gradient: Toon.grad('deep') }) : new T.MeshToonMaterial({ color: '#ffffff' });
    m.vertexColors = true;
    var base = m.onBeforeCompile;
    m.onBeforeCompile = function (s, r) {
      if (base && base !== T.Material.prototype.onBeforeCompile) base.call(this, s, r);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aGlow; varying vec2 vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGlow;')
        .replace('#include <dithering_fragment>', ['#include <dithering_fragment>',
          'float avL = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114)) / max(0.02, dot(vColor, vec3(0.299, 0.587, 0.114)));',
          'float avS = clamp((0.95 - avL) / 0.55, 0.0, 1.0);',
          'gl_FragColor.rgb *= mix(vec3(1.0), mix(vec3(0.9, 0.86, 1.12), vec3(1.1, 0.84, 0.86), vGlow.y), avS);',
          'gl_FragColor.rgb = mix(gl_FragColor.rgb, vColor * 1.15 + 0.08, vGlow.x);'].join('\n'));
    };
    m.customProgramCacheKey = function () { return 'avatar-vc-glow2'; };
    return (MAT.body = m);
  }
  // เงาใต้เท้า: เข้มตรงกลาง จางออกขอบ (ภาพไล่สีที่วาดในโค้ด ใช้ร่วมทุกตัว) → ตัวละครดูยืนบนพื้นจริง
  function shadowMat() {
    if (MAT.shadow) return MAT.shadow;
    var cv = document.createElement('canvas'); cv.width = cv.height = 128; var g = cv.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.32)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return (MAT.shadow = new T.MeshBasicMaterial({ map: new T.CanvasTexture(cv), transparent: true, depthWrite: false }));
  }
  function visorMat(neon) {
    var k = 'v' + neon; if (MAT[k]) return MAT[k];
    var m = window.Toon ? Toon.mat('#10162c', { rim: 0.55, rimColor: neon, emissive: shade(neon, -0.86).getHex() }) : new T.MeshToonMaterial({ color: '#141a33', emissive: neon });
    return (MAT[k] = m);
  }

  // ── ภาพใบหน้า: ตาโต ม่านตาไล่สี + วงขอบม่านตา + ลายเส้นรัศมี ไฮไลต์ 3 จุด ขนตาบน/ล่าง ชั้นตา คิ้วเรียวสีผม ปาก แก้มแดงไล่สี + ขีดแก้ม
  // · 8 สีหน้าในภาพเดียว (สลับด้วย offset ไม่ต้องวาดใหม่) · ช่องละ 512 px (เดิม 256) → หน้าคมเมื่อดูใกล้ในหน้าต่างแต่งตัว
  // 0 ปกติ(ยิ้มน้อย) 1 ตาปรือ 2 หลับตา 3 ยิ้มกว้าง 4 ว้าว 5 ตายิ้ม ^^ 6 ตาหัวใจ 7 หลับตา+ยิ้มกว้าง
  var PHI_W = 1.7, TH0 = 0.95, TH_L = 1.4, EYE_TH = Math.PI / 2 + 0.2;
  function atlas(cfg, CELL) {
    var key = [cfg.skin, cfg.hairColor, cfg.neon, cfg.body, CELL].join('|');
    if (ATLAS[key]) return ATLAS[key];
    var cv = document.createElement('canvas'); cv.width = CELL * 4; cv.height = CELL * 2;
    var g = cv.getContext('2d'), f = cfg.body === 'f';
    // มม. บนผิวหัว → พิกเซล (แนวนอน/แนวตั้งยืดไม่เท่ากันตามทรงหัว)
    var SX = CELL / (PHI_W * RX * 1000 * 1.012), SY = CELL / (TH_L * RY * 1000 * 1.012), EY = (EYE_TH - TH0) / TH_L * CELL;
    var lid = shade(cfg.skin, -0.12).getStyle(), crease = shade(cfg.skin, -0.3).getStyle(), ink = '#22161a', neon = cfg.neon, brow = shade(cfg.hairColor, -0.25).getStyle();
    var irisD = '#24150f', irisM = '#5b3a26', irisL = '#b07a40';
    function ellipse(x, y, rx, ry, fill) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); }
    function eye(x, y, kind, s) { g.save(); g.translate(x, y); g.scale(1.3, 1.3); eye0(0, 0, kind, s, x > 0 ? 1 : -1); g.restore(); } // ตาโตแบบการ์ตูน
    function eye0(x, y, kind, s, sd) {
      s = s || 1;
      if (kind === 'closed' || kind === 'happy') {
        g.beginPath(); g.lineWidth = 4.4; g.lineCap = 'round'; g.strokeStyle = ink;
        if (kind === 'closed') { g.moveTo(x - 17, y + 2); g.quadraticCurveTo(x, y + 13, x + 17, y + 2); }
        else { g.moveTo(x - 17, y + 6); g.quadraticCurveTo(x, y - 12, x + 17, y + 6); }
        g.stroke();
        g.lineWidth = 2.6; g.beginPath(); g.moveTo(x + sd * 16, y + (kind === 'closed' ? 3 : 5)); g.lineTo(x + sd * (f ? 23 : 21), y + (kind === 'closed' ? 0 : -2)); g.stroke(); // หางตา
        if (kind === 'closed' && f) for (var l = 0; l < 3; l++) { g.lineWidth = 1.6; g.beginPath(); var lx = x + (l - 1) * 8; g.moveTo(lx, y + 9 - Math.abs(l - 1) * 2); g.lineTo(lx + (l - 1) * 2, y + 14 - Math.abs(l - 1) * 2); g.stroke(); } // ขนตาล่างตอนหลับ
        return;
      }
      if (kind === 'heart') {
        g.save(); g.translate(x, y + 2); g.scale(1.25, 1.25); g.beginPath(); g.moveTo(0, 14);
        g.bezierCurveTo(-22, 0, -14, -18, 0, -7); g.bezierCurveTo(14, -18, 22, 0, 0, 14);
        var hgr = g.createLinearGradient(0, -14, 0, 14); hgr.addColorStop(0, '#ff7aa6'); hgr.addColorStop(1, '#e0225f'); g.fillStyle = hgr; g.fill();
        g.lineWidth = 2; g.strokeStyle = '#8a1036'; g.stroke(); ellipse(-6, -6, 4, 3, '#ffffff'); ellipse(6, 5, 1.8, 1.8, '#ffffff'); g.restore(); return;
      }
      var rx = 19 * s, ry = 24 * s, ir = kind === 'wow' ? 0.8 : 1;
      // ชั้นตา (เส้นบาง ๆ เหนือขนตา)
      if (kind !== 'half') { g.strokeStyle = crease; g.globalAlpha = 0.55; g.lineWidth = 1.6; g.lineCap = 'round'; g.beginPath(); g.ellipse(x, y + 2, rx * 1.08, ry * 1.08, 0, Math.PI * 1.18, Math.PI * 1.75); g.stroke(); g.globalAlpha = 1; }
      g.save(); g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill(); g.clip();
      var wg = g.createLinearGradient(0, y - ry, 0, y + ry * 0.2); wg.addColorStop(0, '#b9b3cc'); wg.addColorStop(0.45, '#eeeaf4'); wg.addColorStop(1, '#ffffff'); g.fillStyle = wg; g.fillRect(x - rx, y - ry, rx * 2, ry * 2); // เงาเปลือกตาบนตาขาว
      // ม่านตา: เข้มบน สว่างล่าง + วงขอบเข้ม + ลายรัศมี + แสงสีนีออนสะท้อนขอบล่าง (เข้ากับธีมไซไฟ)
      var irx = 15 * ir * s, iry = 20 * ir * s, iy = y + 3, gr = g.createLinearGradient(0, iy - iry, 0, iy + iry);
      gr.addColorStop(0, irisD); gr.addColorStop(0.5, irisM); gr.addColorStop(1, irisL);
      ellipse(x, iy, irx, iry, gr);
      g.save(); g.globalAlpha = 0.28; g.strokeStyle = '#f0c890'; g.lineWidth = 1;
      for (var k = 0; k < 14; k++) { var an = k / 14 * Math.PI * 2; g.beginPath(); g.moveTo(x + Math.cos(an) * irx * 0.5, iy + Math.sin(an) * iry * 0.5); g.lineTo(x + Math.cos(an) * irx * 0.9, iy + Math.sin(an) * iry * 0.9); g.stroke(); }
      g.restore();
      g.globalAlpha = 0.6; ellipse(x, iy + 11 * s, 11 * ir * s, 6 * s, neon); g.globalAlpha = 1;
      g.lineWidth = 2.2; g.strokeStyle = irisD; g.beginPath(); g.ellipse(x, iy, irx, iry, 0, 0, Math.PI * 2); g.stroke();
      ellipse(x, iy, 7.5 * ir * s, 10.5 * ir * s, '#0f0806');
      var sg = g.createLinearGradient(0, y - ry, 0, y - ry * 0.3); sg.addColorStop(0, 'rgba(20,10,30,0.45)'); sg.addColorStop(1, 'rgba(20,10,30,0)'); g.fillStyle = sg; g.fillRect(x - rx, y - ry, rx * 2, ry * 0.9); // เงาขนตาทับม่านตา
      ellipse(x - 6 * s, y - 7 * s, 6.5 * s, 7.5 * s, '#ffffff'); ellipse(x + 6.5 * s, y + 10 * s, 3.2 * s, 3.2 * s, '#ffffff'); ellipse(x + 7 * s, y - 9 * s, 1.8 * s, 1.8 * s, 'rgba(255,255,255,0.85)');
      if (kind === 'half') { g.fillStyle = lid; g.fillRect(x - rx - 2, y - ry - 2, rx * 2 + 4, ry * 1.05); }
      g.restore();
      // ขนตาบน: เป็นแผ่นหนาตรงกลาง เรียวที่หัวตา + หางตา · ล่างเส้นบาง
      g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = ink; g.fillStyle = ink;
      var top = kind === 'half' ? y - ry + ry * 1.05 : y;
      if (kind === 'half') { g.lineWidth = 4.8; g.beginPath(); g.moveTo(x - rx, top); g.lineTo(x + rx, top); g.stroke(); }
      else {
        g.beginPath(); g.ellipse(x, y, rx + 0.5, ry + 0.5, 0, Math.PI * 1.06, Math.PI * 1.94); g.ellipse(x, y + 3.5, rx - 0.5, ry - 1, 0, Math.PI * 1.9, Math.PI * 1.1, true); g.closePath(); g.fill();
      }
      g.lineWidth = 3; g.beginPath(); g.moveTo(x + sd * rx * 0.86, top - (kind === 'half' ? 0 : ry * 0.45)); g.lineTo(x + sd * (rx + (f ? 8 : 4)), top - (kind === 'half' ? 3 : ry * (f ? 0.66 : 0.52))); g.stroke(); // หางตา
      if (f && kind !== 'half') { g.lineWidth = 2.2; g.beginPath(); g.moveTo(x + sd * rx * 0.55, y - ry * 0.85); g.lineTo(x + sd * (rx * 0.75), y - ry * 1.08); g.stroke(); } // ขนตางอน
      g.lineWidth = 1.7; g.globalAlpha = 0.65; g.beginPath(); g.ellipse(x, y, rx * 0.92, ry * 0.95, 0, Math.PI * 0.22, Math.PI * 0.78); g.stroke(); g.globalAlpha = 1;
      if (f) { g.lineWidth = 1.3; g.globalAlpha = 0.6; g.beginPath(); g.moveTo(x - sd * rx * 0.2 + sd * rx * 0.6, y + ry * 0.86); g.lineTo(x + sd * rx * 0.62, y + ry * 1.0); g.stroke(); g.globalAlpha = 1; } // ขนตาล่าง
    }
    // คิ้ว: แผ่นเรียว หนาที่หัวคิ้ว เรียวไปหางคิ้ว
    function brows(y, lift, curve) {
      g.fillStyle = brow; var w0 = f ? 3.4 : 4.6;
      [-1, 1].forEach(function (s) {
        var x0 = s * 42, y0 = y - lift + 3, cx = s * 60, cy = y - lift - 6 - curve, x1 = s * 80, y1 = y - lift + 1;
        g.beginPath(); g.moveTo(x0, y0 - w0); g.quadraticCurveTo(cx, cy - w0 * 0.8, x1, y1); g.quadraticCurveTo(cx, cy + w0 * 0.5, x0, y0 + w0 * 0.7); g.closePath(); g.fill();
      });
    }
    function mouth(kind) {
      var y = 50; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = ink;
      if (kind === 'soft') {
        g.lineWidth = 3.4; g.beginPath(); g.moveTo(-11, y - 1); g.quadraticCurveTo(0, y + 8, 11, y - 1); g.stroke();
        g.globalAlpha = 0.35; g.lineWidth = 2; g.strokeStyle = crease; g.beginPath(); g.moveTo(-4, y + 9); g.quadraticCurveTo(0, y + 11, 4, y + 9); g.stroke(); g.globalAlpha = 1; // เงาใต้ริมฝีปาก
        return;
      }
      if (kind === 'wow') { ellipse(0, y + 3, 8, 10, '#5a1e24'); ellipse(0, y + 8, 5, 4, '#ff8a9a'); g.lineWidth = 2.6; g.beginPath(); g.ellipse(0, y + 3, 8, 10, 0, 0, Math.PI * 2); g.stroke(); return; }
      // ยิ้มกว้าง: ปากรูป D + ฟันบน + ลิ้นไล่สี + มุมปาก
      g.beginPath(); g.moveTo(-17, y - 3); g.quadraticCurveTo(0, y - 1, 17, y - 3); g.quadraticCurveTo(15, y + 18, 0, y + 19); g.quadraticCurveTo(-15, y + 18, -17, y - 3);
      g.fillStyle = '#5a1e24'; g.fill(); g.save(); g.clip();
      var tg = g.createRadialGradient(0, y + 18, 2, 0, y + 18, 12); tg.addColorStop(0, '#ff9aac'); tg.addColorStop(1, '#e0566f'); ellipse(0, y + 17, 11, 7, tg);
      g.fillStyle = '#ffffff'; g.fillRect(-14, y - 4, 28, 4.5); g.restore();
      g.lineWidth = 2.8; g.stroke();
      g.lineWidth = 2; [-1, 1].forEach(function (s) { g.beginPath(); g.moveTo(s * 16, y - 5); g.lineTo(s * 19, y - 1); g.stroke(); });
    }
    var CELLS = [['open', 'soft', 0], ['half', 'soft', 0], ['closed', 'soft', 0], ['open', 'big', 3], ['wow', 'wow', 9], ['happy', 'big', 5], ['heart', 'big', 4], ['closed', 'big', 2]];
    CELLS.forEach(function (c, i) {
      g.setTransform(SX, 0, 0, SY, (i % 4) * CELL + CELL / 2, Math.floor(i / 4) * CELL + EY);
      // แก้มแดง: ไล่สีจาง + ขีดแก้ม 3 เส้น
      [-1, 1].forEach(function (s) {
        var bg = g.createRadialGradient(s * 74, 32, 1, s * 74, 32, 18); bg.addColorStop(0, 'rgba(255,111,143,0.5)'); bg.addColorStop(1, 'rgba(255,111,143,0)');
        g.save(); g.translate(s * 74, 32); g.scale(1, 0.55); g.translate(-s * 74, -32); g.fillStyle = bg; g.beginPath(); g.arc(s * 74, 32, 18, 0, Math.PI * 2); g.fill(); g.restore();
        g.strokeStyle = 'rgba(214,70,110,0.45)'; g.lineWidth = 1.5; g.lineCap = 'round';
        for (var l = 0; l < 3; l++) { var lx = s * (66 + l * 6); g.beginPath(); g.moveTo(lx + 2, 28); g.lineTo(lx - 2, 35); g.stroke(); }
      });
      g.strokeStyle = crease; g.globalAlpha = 0.4; g.lineWidth = 1.8; g.lineCap = 'round'; g.beginPath(); g.moveTo(5, 30); g.quadraticCurveTo(8, 33, 4, 35); g.stroke(); g.globalAlpha = 1; // เงาข้างจมูก
      brows(-42, c[2], c[0] === 'happy' || c[0] === 'heart' ? 3 : 0);
      eye(-58, 0, c[0], c[0] === 'wow' ? 1.1 : 1); eye(58, 0, c[0], c[0] === 'wow' ? 1.1 : 1);
      mouth(c[1]);
    });
    return (ATLAS[key] = cv);
  }
  function faceCell(u, i) { if (u.faceCell === i || !u.face) return; u.faceCell = i; u.face.offset.set((i % 4) * 0.25, i < 4 ? 0.5 : 0); }

  // o.lite = ตัวละครเพื่อน/คนแถวนี้บนแผนที่ (มีได้หลายสิบตัว · เห็นเล็กบนจอ): รูปทรงชุดเดิมก่อนรอบ 2 (×1) + ภาพหน้า 256 px → ~1/3 ของตัวเรา
  function build(cfgIn, seed, o) {
    T = window.THREE; Q = o && o.lite ? 1 : 1.7; var cfg = clean(cfgIn, seed), f = cfg.body === 'f', mat = bodyMat(); WARM = cfg.skin;
    var skin = cfg.skin, top = cfg.topColor, bot = cfg.bottomColor, shoe = cfg.shoes, hair = cfg.hairColor, neon = cfg.neon;
    var topD = shade(top, -0.22), botD = shade(bot, -0.25), skinD = shade(skin, -0.1), hairL = col(hair).lerp(col('#d8e6ff'), 0.4); // ประกายผมอมฟ้านิด ๆ (เข้าธีมไซไฟ ผมดำไม่เป็นเทาด้าน)
    var sole = cfg.shoes === '#f4f4f4' ? '#3a3d4a' : '#f4f1ea', shoeD = shade(shoe, -0.2);
    var root = new T.Group(), rig = new T.Group(), body = new T.Group(); root.add(rig); rig.add(body);
    rig.scale.setScalar((f ? 1.66 : 1.75) / 1.75); // สูง 1.75 / 1.66 ม. (ประกอบตามสัดส่วนชาย แล้วย่อทั้งตัว)
    var HIP = 0.88, SH = f ? 0.165 : 0.19, sleeveLong = cfg.top === 'jacket' || cfg.top === 'hoodie';
    var grp = function (parent, x, y, z) { var g = new T.Group(); g.position.set(x, y, z); parent.add(g); return g; };

    // ── สะโพก + ท่อนล่าง ──
    var hips = grp(body, 0, HIP, 0), K = kit();
    K.ell(bot, 0, 0.0, 0, f ? 0.16 : 0.155, 0.115, 0.115);
    K.put(TOR(f ? 0.138 : 0.143, 0.022, 0, 18), botD, { p: [0, 0.075, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.8, 1] }); // ขอบเอว
    if (cfg.bottom === 'skirt') { // กระโปรงจีบ + ขอบนีออน
      var sk = geo('skirt', function () { var gg = new T.CylinderGeometry(0.15, 0.27, 0.34, 24, 2, true), pp = gg.attributes.position; for (var i = 0; i < pp.count; i++) { var a = Math.atan2(pp.getZ(i), pp.getX(i)), w = 1 + 0.07 * Math.max(0, Math.cos(a * 12)) * (0.17 - pp.getY(i)) / 0.34; pp.setX(i, pp.getX(i) * w); pp.setZ(i, pp.getZ(i) * w); } gg.computeVertexNormals(); return gg; });
      K.put(sk, bot, { p: [0, -0.1, 0], s: [1, 1, 0.82] });
      K.put(TOR(0.272, 0.01, 0, 28), neon, { p: [0, -0.266, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.82, 1], glow: 1, line: false });
    }
    if (cfg.top === 'explorer') { // เข็มขัดหนัง + หัวเข็มขัดทอง + กระเป๋าคาดเอว
      K.put(TOR(f ? 0.15 : 0.152, 0.024, 0, 18), '#5a3b22', { p: [0, 0.07, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.8, 1] });
      K.box('#e2b84a', 0, 0.07, 0.13, 0.05, 0.04, 0.02, { line: false });
      K.box('#7a5530', 0.14, 0.0, 0.07, 0.07, 0.09, 0.07, { r: [0, 0.6, 0] }); K.box(neon, 0.157, 0.02, 0.1, 0.02, 0.02, 0.012, { r: [0, 0.6, 0], glow: 1, line: false });
    } else K.box(shade(bot, 0.35), 0, 0.075, 0.122, 0.035, 0.03, 0.012, { line: false }); // หัวเข็มขัดเล็ก
    if (cfg.bottom !== 'skirt') {
      [-0.75, -0.35, 0.35, 0.75, Math.PI].forEach(function (a) { K.box(botD, Math.sin(a) * (f ? 0.152 : 0.157), 0.075, Math.cos(a) * 0.118, 0.012, 0.04, 0.008, { r: [0, a, 0], line: false }); }); // หูเข็มขัด
      K.box(botD, 0.012, -0.0, 0.112, 0.004, 0.09, 0.006, { r: [-0.25, 0, 0], line: false }); // ตะเข็บซิปหน้า
      [-1, 1].forEach(function (x) { K.box(botD, x * 0.07, 0.01, -0.104, 0.06, 0.065, 0.008, { r: [0.2, x * 0.35, 0], line: false }); }); // กระเป๋าหลัง
    }
    var hipsMesh = K.mesh(hips, mat);

    function leg(side) {
      var L = grp(hips, side * 0.085, -0.04, 0), KT = kit(), longPants = cfg.bottom === 'pants';
      var thighC = cfg.bottom === 'skirt' ? skin : bot;
      if (cfg.bottom === 'shorts') { KT.cap(bot, 0.082, [0, 0, 0], [side * 0.008, -0.2, 0]); KT.cap(skin, 0.066, [side * 0.006, -0.17, 0], [0, -0.39, 0]); KT.put(TOR(0.082, 0.008, 0, 16), neon, { p: [side * 0.007, -0.255, 0], r: [Math.PI / 2, 0, 0], glow: 1, line: false }); }
      else KT.cap(thighC, cfg.bottom === 'skirt' ? 0.066 : 0.074, [0, 0, 0], [0, -0.39, 0]);
      if (longPants) {
        KT.box(neon, side * 0.074, -0.2, 0, 0.008, 0.3, 0.02, { glow: 1, line: false }); // แถบนีออนข้างขา
        KT.box(botD, side * 0.06, -0.2, 0.044, 0.012, 0.085, 0.055, { r: [0, -side * 0.63, 0] }); KT.box(shade(bot, -0.35), side * 0.063, -0.162, 0.046, 0.014, 0.022, 0.059, { r: [0, -side * 0.63, 0], line: false }); // กระเป๋าข้างขา + ฝา
      }
      KT.mesh(L, mat);
      var knee = grp(L, 0, -0.39, 0), KK = kit(), shinC = longPants ? bot : skin;
      KK.ell(shinC, 0, 0, 0.005, 0.064, 0.064, 0.066, { w: 8, h: 6 });
      KK.cap(shinC, longPants ? 0.064 : 0.056, [0, 0, 0], [0, -0.33, -0.005]);
      if (longPants) {
        KK.put(TOR(0.064, 0.012, 0, 16), botD, { p: [0, -0.31, -0.004], r: [Math.PI / 2, 0, 0] });
        [0.02, -0.012].forEach(function (y, j) { KK.put(TOR(0.066, 0.0035, Math.PI * 0.55, 10), botD, { p: [0, y, 0.004], r: [Math.PI / 2 + 0.25 - j * 0.4, 0, Math.PI * 0.225], line: false }); }); // รอยยับหลังเข่า/หน้าเข่า
      }
      else KK.put(TOR(0.054, 0.016, 0, 16), '#f4f4f4', { p: [0, -0.305, -0.004], r: [Math.PI / 2, 0, 0] }); // ถุงเท้า
      KK.mesh(knee, mat);
      // รองเท้าผ้าใบ: ตัวรองเท้า + พื้น + หัวรองเท้า + เชือก + แถบนีออน
      var foot = grp(knee, 0, -0.38, 0), KF = kit();
      KF.ell(shoe, 0, -0.022, 0.035, 0.06, 0.05, 0.115, { w: 12, h: 8 });
      KF.put(CYL(0.052, 0.058, 0.04, 14, true), shoeD, { p: [0, 0.006, -0.006] });
      KF.ell(sole, 0, -0.054, 0.035, 0.066, 0.017, 0.125, { w: 12, h: 5 });
      KF.ell(sole, 0, -0.034, 0.112, 0.053, 0.031, 0.046, { w: 10, h: 7 }); // หัวยางกันชน (ใหญ่กว่าตัวรองเท้านิดหนึ่ง → รอยต่อคม ไม่กะพริบ)
      KF.put(TOR(1, 0.08, 0, 28), neon, { p: [0, -0.044, 0.035], r: [Math.PI / 2, 0, 0], s: [0.0675, 0.127, 0.08], glow: 1, line: false }); // เส้นนีออนรอบพื้นรองเท้า
      KF.box(shade(shoe, 0.15), 0, 0.03, 0.038, 0.044, 0.01, 0.06, { r: [-0.6, 0, 0] }); // ลิ้นรองเท้า
      for (var i = 0; i < 3; i++) { // เชือกไขว้ + ตาไก่ วางบนผิวหลังเท้า
        var lz = 0.052 + i * 0.019, fz = Math.pow((lz - 0.035) / 0.115, 2), ly = -0.022 + 0.05 * Math.sqrt(1 - fz) + 0.002;
        [-1, 1].forEach(function (x) { KF.box(sole, 0, ly, lz, 0.046, 0.005, 0.008, { r: [-0.35 - i * 0.12, x * 0.42, 0], line: false }); KF.ell('#2a2c38', x * 0.024, ly - 0.003, lz, 0.0045, 0.003, 0.0045, { w: 5, h: 4, line: false }); });
      }
      KF.box(neon, 0, 0.0, -0.079, 0.02, 0.022, 0.008, { r: [0.25, 0, 0], glow: 1, line: false }); // ห่วงส้นรองเท้า
      KF.ell(shoeD, side * 0.05, -0.02, 0.02, 0.014, 0.022, 0.05, { r: [0, 0, -side * 0.12], line: false }); // แผ่นข้างรองเท้า
      KF.mesh(foot, mat);
      L.userData.knee = knee; L.userData.foot = foot; return L;
    }
    var legL = leg(-1), legR = leg(1);

    // ── ลำตัว (จุดหมุนที่เอว) ──
    var chest = grp(body, 0, 0.96, 0), KC = kit(), CH = 0.21;
    KC.ell(top, 0, 0.06, 0, f ? 0.132 : 0.148, 0.165, f ? 0.104 : 0.112);
    KC.ell(top, 0, CH, 0, f ? 0.15 : 0.166, 0.16, f ? 0.114 : 0.12);
    KC.cap(top, 0.066, [-SH + 0.04, 0.345, -0.005], [SH - 0.04, 0.345, -0.005]); // บ่า
    KC.cap(skin, 0.055, [0, 0.36, 0.0], [0, 0.4, 0.002], { n: 10 }); // คอ
    KC.cap(shade(skin, -0.2), 0.0565, [0, 0.43, 0.004], [0, 0.47, 0.002], { n: 10, ao: 0 }); // เงาใต้คาง (แถบคมแบบการ์ตูน)
    if (cfg.top === 'tee') {
      KC.put(TOR(0.066, 0.016, 0, 16), topD, { p: [0, 0.37, 0.012], r: [Math.PI / 2 - 0.25, 0, 0] });
      KC.put(TOR(f ? 0.13 : 0.143, 0.014, 0, 18), topD, { p: [0, -0.06, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.76, 1] });
      KC.box(neon, -0.07, 0.25, 0.115, 0.042, 0.042, 0.012, { r: [0, 0, Math.PI / 4], glow: 1, line: false }); // ตราเพชรนีออนที่อก
      KC.box(topD, -0.07, 0.25, 0.112, 0.06, 0.06, 0.01, { r: [0, 0, Math.PI / 4], line: false });
      [-1, 1].forEach(function (s) { KC.cap(topD, 0.004, [s * 0.065, 0.405, 0.0], [s * (SH - 0.01), 0.405, -0.004], { n: 4, line: false }); }); // ตะเข็บบ่า
    }
    if (cfg.top === 'jacket') {
      KC.ell('#e9e9ef', 0, 0.335, 0.07, 0.036, 0.05, 0.012, { r: [-0.55, 0, 0] }); // เสื้อด้านใน
      [-1, 1].forEach(function (s) {
        KC.box(topD, s * 0.06, 0.36, 0.06, 0.07, 0.1, 0.02, { r: [-0.35, s * 0.35, s * 0.35] }); // ปกเสื้อ
        KC.box(topD, s * 0.085, 0.0, 0.1, 0.07, 0.055, 0.02, { r: [-0.1, s * 0.15, 0] }); // กระเป๋า
        KC.box(neon, s * 0.085, 0.03, 0.111, 0.07, 0.007, 0.006, { r: [-0.1, s * 0.15, 0], glow: 1, line: false });
      });
      KC.box(neon, 0, 0.17, 0.122, 0.012, 0.33, 0.012, { r: [0.05, 0, 0], glow: 1, line: false }); // ซิปนีออน
      for (var zt = 0; zt < 15; zt++) KC.box('#2a2c38', (zt % 2 ? 1 : -1) * 0.0065, 0.02 + zt * 0.021, 0.1295 - (0.02 + zt * 0.021 - 0.17) * 0.05, 0.006, 0.008, 0.006, { r: [0.05, 0, 0], line: false }); // ฟันซิป
      KC.box('#c8ccd8', 0.0, 0.318, 0.132, 0.01, 0.026, 0.006, { r: [0.2, 0, 0], line: false }); // หัวซิป
      [-1, 1].forEach(function (s) { KC.box(neon, s * 0.11, 0.29, 0.085, 0.006, 0.14, 0.006, { r: [-0.2, s * 0.9, s * 0.55], glow: 1, line: false }); }); // ขลิบนีออนแนวบ่า
    }
    if (cfg.top === 'explorer') {
      [-1, 1].forEach(function (s) {
        KC.box(topD, s * 0.055, 0.37, 0.05, 0.07, 0.08, 0.02, { r: [-0.4, s * 0.4, s * 0.3] });
        KC.box(topD, s * 0.075, 0.24, 0.112, 0.065, 0.07, 0.02); KC.box(shade(top, -0.32), s * 0.075, 0.272, 0.118, 0.07, 0.024, 0.02, { line: false }); // กระเป๋าอก + ฝา
      });
      for (var b = 0; b < 4; b++) KC.ell('#e9dcc0', 0, 0.3 - b * 0.085, 0.12 - (b === 3 ? 0.005 : 0), 0.01, 0.01, 0.006, { w: 6, h: 4, line: false });
      KC.box('#5a3b22', 0, 0.16, 0.0, 0.035, 0.56, 0.25, { r: [0, 0, 0.62], s: [0.035, 0.56, 0.255] }); // สายสะพายพาดตัว (กล่องบางผ่านลำตัว)
      KC.box(neon, 0.07, 0.17, 0.117, 0.03, 0.022, 0.008, { glow: 1, line: false }); // ป้ายชื่อนีออน
      [-1, 1].forEach(function (s) {
        KC.box(topD, s * (SH - 0.045), 0.408, 0.0, 0.075, 0.012, 0.035, { r: [0, 0, -s * 0.12] }); KC.ell('#e9dcc0', s * (SH - 0.075), 0.416, 0.0, 0.008, 0.005, 0.008, { w: 6, h: 4, line: false }); // อินทรธนู + กระดุม
        KC.ell('#e9dcc0', s * 0.075, 0.268, 0.13, 0.007, 0.007, 0.004, { w: 6, h: 4, line: false }); // กระดุมฝากระเป๋า
      });
      KC.box('#e2b84a', -0.035, 0.28, 0.122, 0.03, 0.026, 0.012, { r: [0, 0, 0.62], line: false }); KC.box('#5a3b22', -0.035, 0.28, 0.126, 0.016, 0.014, 0.006, { r: [0, 0, 0.62], line: false }); // หัวเข็มขัดสายสะพาย
    }
    if (cfg.top === 'hoodie') {
      KC.put(TOR(0.1, 0.045, Math.PI * 1.2, 16), top, { p: [0, 0.38, -0.03], r: [Math.PI / 2 - 0.5, 0, Math.PI * 0.9] }); // ฮู้ดพับหลังคอ
      KC.ell(top, 0, 0.36, -0.1, 0.12, 0.08, 0.06);
      [-1, 1].forEach(function (s) { KC.cap('#f4f1ea', 0.007, [s * 0.035, 0.35, 0.11], [s * 0.04, 0.22, 0.125], { n: 6, line: false }); KC.ell(neon, s * 0.04, 0.21, 0.126, 0.012, 0.016, 0.012, { w: 6, h: 6, glow: 1, line: false }); });
      KC.box(topD, 0, 0.0, 0.1, 0.17, 0.075, 0.02, { r: [-0.12, 0, 0] }); // กระเป๋าจิงโจ้
      [-1, 1].forEach(function (s) { KC.box(shade(top, -0.38), s * 0.077, 0.0, 0.111, 0.012, 0.07, 0.006, { r: [-0.12, 0, s * 0.3], line: false }); }); // ปากกระเป๋า
      KC.put(TOR(f ? 0.132 : 0.145, 0.004, 0, 18), shade(top, -0.35), { p: [0, -0.052, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.76, 1], line: false }); // เส้นยางยืดชายเสื้อ
      KC.put(TOR(f ? 0.13 : 0.143, 0.02, 0, 18), topD, { p: [0, -0.07, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.76, 1] });
    }
    var torso = KC.mesh(chest, mat);

    function arm(side) {
      var A = grp(chest, side * SH, 0.345, 0), KA = kit(), tee = cfg.top === 'tee', roll = cfg.top === 'explorer';
      KA.ell(top, 0, -0.005, 0, 0.068, 0.07, 0.066, { w: 10, h: 8 }); // หัวไหล่
      if (tee) { KA.cap(top, 0.06, [0, 0, 0], [side * 0.012, -0.12, 0]); KA.put(TOR(0.058, 0.01, 0, 14), topD, { p: [side * 0.012, -0.15, 0], r: [Math.PI / 2, 0, side * 0.1] }); KA.cap(skin, 0.045, [0, -0.05, 0], [0, -0.25, 0]); }
      else KA.cap(top, 0.054, [0, 0, 0], [0, -0.25, 0]);
      if (cfg.top === 'jacket') KA.box(neon, side * 0.055, -0.1, 0, 0.006, 0.17, 0.016, { glow: 1, line: false }); // แถบนีออนแขนเสื้อ
      KA.mesh(A, mat);
      var el = grp(A, 0, -0.25, 0), KE = kit(), fore = sleeveLong ? top : skin; el.rotation.order = 'YXZ'; // งอศอกก่อน แล้วค่อยหมุนแขนท่อนล่างเข้าหาตัว
      KE.ell(fore, 0, 0, 0, 0.047, 0.047, 0.047, { w: 8, h: 6 });
      KE.cap(fore, sleeveLong ? 0.05 : 0.042, [0, 0, 0], [0, -0.2, 0.01]);
      if (roll) KE.put(TOR(0.05, 0.02, 0, 14), top, { p: [0, -0.02, 0], r: [Math.PI / 2, 0, 0] }); // พับแขนเสื้อ
      if (sleeveLong) [0.0, -0.028].forEach(function (y, j) { KE.put(TOR(0.051, 0.0035, Math.PI * 0.6, 10), topD, { p: [0, y, 0.004], r: [Math.PI / 2 - 0.2 + j * 0.35, 0, Math.PI * 0.2], line: false }); }); // รอยยับข้อพับแขน
      if (cfg.top === 'jacket') KE.put(TOR(0.048, 0.012, 0, 14), neon, { p: [0, -0.19, 0.01], r: [Math.PI / 2, 0, 0], glow: 1, line: false });
      if (cfg.top === 'hoodie') KE.put(TOR(0.047, 0.018, 0, 14), topD, { p: [0, -0.19, 0.01], r: [Math.PI / 2, 0, 0] });
      // มือ: ฝ่ามือ + นิ้วแยก 4 นิ้ว (กลางยาวสุด งอเข้าหาฝ่ามือ) + นิ้วโป้ง (ฝ่ามือหันเข้าลำตัว)
      KE.ell(skin, 0, -0.243, 0.008, 0.023, 0.038, 0.035, { w: 8, h: 6 });
      [[-0.02, 0.036], [-0.0065, 0.044], [0.0075, 0.042], [0.021, 0.034]].forEach(function (fg) {
        var z = 0.008 + fg[0], y0 = -0.268, L = fg[1];
        KE.cap(skin, 0.0082, [-side * 0.001, y0, z], [-side * 0.006, y0 - L * 0.6, z + fg[0] * 0.15], { n: 6 });
        KE.cap(skin, 0.0074, [-side * 0.006, y0 - L * 0.6, z + fg[0] * 0.15], [-side * 0.014, y0 - L, z + fg[0] * 0.2], { n: 6 });
      });
      KE.cap(skin, 0.0105, [side * -0.004, -0.232, 0.034], [side * -0.012, -0.262, 0.05], { n: 6 });
      KE.cap(skin, 0.009, [side * -0.012, -0.262, 0.05], [side * -0.018, -0.28, 0.048], { n: 6 });
      KE.mesh(el, mat);
      A.userData.elbow = el; return A;
    }
    var armL = arm(-1), armR = arm(1);

    // ── หัว (จุดหมุนที่โคนคอ) ──
    var head = grp(chest, 0, 0.452, 0.005), KH = kit(); // คอสั้นลง 2 ซม. (เดิม 0.47 ดูเป็นเสา)
    KH.put(geo('head', function () { return headShape(new T.SphereGeometry(1, nq(24), nq(16)), 1, true); }), skin, { p: [0, HC, 0], ao: 0 });
    [-1, 1].forEach(function (s) { KH.ell(skin, s * 0.148, HC - 0.03, -0.005, 0.022, 0.038, 0.03, { r: [0, s * 0.3, 0], w: 8, h: 6 }); KH.ell(skinD, s * 0.155, HC - 0.03, 0.0, 0.01, 0.022, 0.016, { w: 6, h: 4, line: false }); });
    var nz = onHead(-0.32, 0, 0.985); KH.ell(skin, 0, nz.p[1], nz.p[2], 0.011, 0.009, 0.011, { r: [0.3, 0, 0], w: 8, h: 6, line: false, ao: 0 }); // จมูกเล็กกลืนกับหน้า (เงาข้างจมูกวาดในภาพหน้า)
    // ผม: หมวกผม (ทรงเดียวกับหัว เอียงไปหลังให้เห็นหน้าผาก) + ทรงตามแบบ + แถบเงาผม
    function capHair(len, tilt, grow) {
      // เอียงก่อนแล้วค่อยดัดเป็นทรงหัว → ผมห่างจากหนังหัวเท่ากันทุกจุด (ไม่ทะลุ)
      var g2 = geo('hc' + len + '|' + tilt + '|' + grow, function () { var gg = new T.SphereGeometry(1, nq(21), nq(11), 0, Math.PI * 2, 0, len); gg.rotateX(tilt); return headShape(gg, grow); });
      KH.put(g2, hair, { p: [0, HC, 0] });
    }
    function tuft(lat, lon, rx, ry, rz, roll, c) { var o = onHead(lat, lon, 1.05); KH.ell(c || hair, o.p[0], o.p[1], o.p[2], rx, ry, rz, { r: [-lat, lon, roll || 0], order: 'YXZ', w: 10, h: 7 }); }
    function spike(lat, lon, r, h, lean) { var o = onHead(lat, lon, 0.98); KH.put(geo('cone', function () { return new T.ConeGeometry(1, 1, nq(7)); }), hair, { p: [o.p[0], o.p[1], o.p[2]], r: [Math.PI / 2 - lat - (lean || 0), lon, 0], order: 'YXZ', s: [r, h, r] }); }
    // ประกายผมเป็นวง (angel ring) 3 ท่อนตามผิวหัว เอียงรับแสงขวาบน — แทนก้อนรีเดิมที่ดูลอย
    function shine(grow) {
      [[-1.0, -0.44], [-0.37, 0.3], [0.37, 0.95]].forEach(function (a, j) {
        var g2 = geo('ring' + grow + '|' + j, function () {
          var pts = []; for (var k = 0; k <= 8; k++) { var lon = a[0] + (a[1] - a[0]) * k / 8, o = onHead(0.64 - 0.05 * Math.cos(lon), lon, grow + 0.012); pts.push(new T.Vector3(o.p[0], o.p[1] - HC, o.p[2])); }
          var tg = new T.TubeGeometry(new T.CatmullRomCurve3(pts), 16, 0.006, 5, false), pp = tg.attributes.position, c = tg.parameters.path;
          for (k = 0; k < pp.count; k++) { var u = Math.floor(k / 6) / 16, tp = Math.sin(Math.PI * clamp(u, 0, 1)); if (tp < 1) { var q0 = c.getPointAt(clamp(u, 0, 1)); pp.setXYZ(k, q0.x + (pp.getX(k) - q0.x) * (0.25 + 0.75 * tp), q0.y + (pp.getY(k) - q0.y) * (0.25 + 0.75 * tp), q0.z + (pp.getZ(k) - q0.z) * (0.25 + 0.75 * tp)); } } // ปลายเรียว
          tg.computeVertexNormals(); return tg;
        });
        KH.put(g2, j === 2 ? col(hair).lerp(col('#ffffff'), 0.55) : hairL, { p: [0, HC, 0], line: false, ao: 0 });
      });
    }
    // ปอยผม: กรวยแบนโคนบนหนังหัว ปลายชี้ลงตามผิวหัว (ทรงคม ไม่เป็นก้อนกลม) · curl = งอปลายไปข้าง
    function lock(lat, lon, len, w, curl, c) {
      var o = onHead(lat, lon, 1.045), N = new T.Vector3(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon));
      var D = new T.Vector3(Math.sin(lat) * Math.sin(lon), -Math.cos(lat), Math.sin(lat) * Math.cos(lon)).addScaledVector(N, -len / 0.6); // เอียงเข้าหาหัวครึ่งหนึ่งของความโค้ง → ปลายแนบ ไม่กาง
      D.add(new T.Vector3(Math.cos(lon), 0, -Math.sin(lon)).multiplyScalar(curl || 0)).normalize();
      var Z = N.clone().addScaledVector(D, -N.dot(D)).normalize(), X = new T.Vector3().crossVectors(D, Z), q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(X, D, Z));
      KH.put(geo('lock', function () { var cg = new T.ConeGeometry(1, 1, nq(6), 3); cg.rotateZ(Math.PI); cg.translate(0, 0.5, 0); return cg; }), c || hair, // โคนที่ y = 0 ปลายแหลมที่ y = 1
        { p: [o.p[0], o.p[1], o.p[2]], q: q, s: [w, len, w * 0.42] });
    }
    var hs = cfg.hair, tailBone = null, backBone = null;
    if (hs === 'buzz') { capHair(1.62, -0.45, 1.04); }
    else capHair(hs === 'ponytail' || hs === 'bun' ? 1.72 : 1.78, -0.55, 1.06);
    if (hs === 'short') {
      [[0.62, -0.78, 0.085, 0.05, 0.25], [0.66, -0.45, 0.095, 0.055, 0.3], [0.68, -0.12, 0.1, 0.056, 0.32], [0.67, 0.2, 0.095, 0.055, 0.35], [0.63, 0.52, 0.085, 0.05, 0.4], [0.55, 0.82, 0.08, 0.045, 0.2],
        [0.35, 1.12, 0.1, 0.045, -0.15], [0.35, -1.12, 0.1, 0.045, 0.15], [0.2, 1.45, 0.08, 0.04, 0], [0.2, -1.45, 0.08, 0.04, 0]].forEach(function (l) { lock(l[0], l[1], l[2], l[3], l[4]); });
      shine(1.06);
    }
    if (hs === 'spiky') {
      [[1.3, 0, 0.055, 0.15], [1.0, 0.55, 0.05, 0.14], [1.0, -0.55, 0.05, 0.14], [0.75, 1.25, 0.048, 0.12], [0.75, -1.25, 0.048, 0.12], [0.8, 2.1, 0.05, 0.13], [0.8, -2.1, 0.05, 0.13], [0.65, 2.8, 0.05, 0.12], [0.65, -2.8, 0.05, 0.12], [0.55, 0.12, 0.055, 0.15], [0.52, -0.38, 0.05, 0.13], [0.5, 0.5, 0.045, 0.12]].forEach(function (s) { spike(s[0], s[1], s[2], s[3], s[0] < 0.7 ? 0.45 : 0.2); });
      shine(1.06);
    }
    if (hs === 'long') {
      tuft(0.52, -0.3, 0.085, 0.05, 0.04, 0.45); tuft(0.56, 0.2, 0.08, 0.05, 0.04, -0.3);
      [[0.6, -0.62, 0.11, 0.05, 0.35], [0.64, -0.3, 0.1, 0.05, 0.4], [0.62, 0.05, 0.085, 0.045, 0.45], [0.4, 1.0, 0.13, 0.05, -0.1], [0.4, -1.0, 0.13, 0.05, 0.1]].forEach(function (l) { lock(l[0], l[1], l[2], l[3], l[4]); }); // หน้าม้าแหวกข้าง
      [-1, 1].forEach(function (s) { KH.ell(hair, s * 0.148, HC - 0.02, 0.04, 0.032, 0.1, 0.05, { r: [0, 0, s * 0.05] }); KH.ell(hair, s * 0.142, HC - 0.17, 0.035, 0.028, 0.09, 0.042, { r: [0.1, 0, -s * 0.1] }); });
      backBone = grp(head, 0, HC + 0.05, -0.08); var KB = kit();
      KB.ell(hair, 0, -0.17, -0.04, 0.165, 0.27, 0.075, { w: 12, h: 9 }); KB.ell(hair, 0, -0.38, -0.03, 0.11, 0.09, 0.05);
      KB.mesh(backBone, mat); shine(1.06);
    }
    if (hs === 'ponytail') {
      tuft(0.5, -0.35, 0.09, 0.045, 0.035, 0.55); tuft(0.56, 0.25, 0.07, 0.04, 0.035, -0.2);
      [[0.6, -0.55, 0.09, 0.045, 0.4], [0.62, -0.22, 0.08, 0.045, 0.45], [0.38, 1.05, 0.12, 0.04, -0.1], [0.38, -1.05, 0.12, 0.04, 0.1]].forEach(function (l) { lock(l[0], l[1], l[2], l[3], l[4]); });
      tailBone = grp(head, 0, HC + 0.08, -0.15); var KP = kit();
      KP.put(TOR(0.034, 0.012, 0, 14), neon, { p: [0, 0, -0.005], r: [0.4, 0, 0], glow: 1, line: false }); // ยางรัดผมนีออน
      KP.ell(hair, 0, -0.03, -0.045, 0.05, 0.06, 0.05); KP.ell(hair, 0, -0.12, -0.075, 0.045, 0.075, 0.042); KP.ell(hair, 0, -0.22, -0.08, 0.034, 0.06, 0.032); KP.ell(hair, 0, -0.29, -0.07, 0.018, 0.035, 0.018, { w: 8, h: 6 });
      KP.mesh(tailBone, mat); shine(1.06);
    }
    if (hs === 'bun') {
      tuft(0.5, -0.3, 0.085, 0.045, 0.035, 0.5); tuft(0.55, 0.3, 0.07, 0.04, 0.035, -0.3);
      [[0.6, -0.5, 0.085, 0.045, 0.4], [0.62, -0.18, 0.075, 0.045, 0.45], [0.6, 0.35, 0.07, 0.04, -0.35]].forEach(function (l) { lock(l[0], l[1], l[2], l[3], l[4]); });
      KH.ell(hair, 0, HC + 0.17, -0.07, 0.072, 0.068, 0.07, { w: 12, h: 8 });
      KH.cap(neon, 0.006, [-0.08, HC + 0.2, -0.04], [0.08, HC + 0.16, -0.11], { n: 5, glow: 1, line: false }); // ปิ่นนีออน
      [-1, 1].forEach(function (s) { KH.ell(hair, s * 0.15, HC - 0.06, 0.06, 0.012, 0.06, 0.016, { r: [0.15, 0, -s * 0.15], w: 6, h: 6 }); }); // ปอยผมข้างหู
      shine(1.06);
    }
    // อุปกรณ์: ไวเซอร์ VR (กระจกเข้ม ขอบนีออน) / แว่นสนามดันขึ้นหน้าผาก
    var visor = null;
    if (cfg.gear === 'visor') {
      var vg = geo('visor', function () { return new T.CylinderGeometry(1, 1, 1, 24, 1, true, -1.25, 2.5); });
      visor = new T.Mesh(vg, visorMat(neon)); visor.position.set(0, HC - 0.028, 0.002); visor.scale.set(RX * 1.1, 0.07, RZ * 1.16); visor.rotation.x = 0.06; head.add(visor);
      KH.put(TOR(1, 0.04, 2.5, 20), neon, { p: [0, HC + 0.007, 0.003], r: [Math.PI / 2 + 0.06, 0, Math.PI / 2 - 1.25], s: [RX * 1.105, RZ * 1.165, 0.16], glow: 1, line: false });
      KH.put(TOR(1, 0.04, 2.5, 20), neon, { p: [0, HC - 0.063, -0.003], r: [Math.PI / 2 + 0.06, 0, Math.PI / 2 - 1.25], s: [RX * 1.105, RZ * 1.165, 0.16], glow: 1, line: false });
      KH.put(TOR(1, 0.07, Math.PI * 0.9, 16), '#22283a', { p: [0, HC - 0.02, 0], r: [Math.PI / 2, 0, Math.PI * 1.05], s: [RX * 1.07, RZ * 1.08, 0.16] });
      KH.box('#ffffff', -0.05, HC - 0.01, RZ * 1.12, 0.05, 0.007, 0.004, { r: [0, -0.3, -0.25], glow: 1, line: false }); // ประกายบนกระจก
    }
    if (cfg.gear === 'goggles') {
      KH.put(TOR(1, 0.075, Math.PI * 2, 24), '#3a2a1e', { p: [0, HC + 0.045, -0.005], r: [Math.PI / 2 - 0.3, 0, 0], s: [RX * 1.04, RZ * 1.05, 0.16] });
      [-1, 1].forEach(function (s) { var o = onHead(0.5, s * 0.33, 1.06);
        KH.put(CYL(0.036, 0.04, 0.03, 14), '#c9a227', { p: o.p, r: [Math.PI / 2 - 0.5, s * 0.33, 0], order: 'YXZ' });
        var o2 = onHead(0.5, s * 0.33, 1.15); KH.put(CYL(0.03, 0.03, 0.01, 14), neon, { p: o2.p, r: [Math.PI / 2 - 0.5, s * 0.33, 0], order: 'YXZ', glow: 1, line: false });
        KH.ell('#ffffff', o2.p[0] - 0.008, o2.p[1] + 0.01, o2.p[2] + 0.004, 0.008, 0.005, 0.003, { w: 6, h: 4, glow: 1, line: false }); });
    }
    var headMesh = KH.mesh(head, mat);
    // ผิวหน้า: ภาพสีหน้าบนเปลือกบาง ๆ ทรงเดียวกับหัว (ไม่มีเส้นขอบ · โปร่งใส)
    var tex = new T.CanvasTexture(atlas(cfg, Q > 1 ? 512 : 256)); tex.repeat.set(0.25, 0.5); tex.anisotropy = 8;
    var fm = new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); fm.userData.own = true;
    var face = new T.Mesh(geo('face', function () { return headShape(new T.SphereGeometry(1, nq(18), nq(13), Math.PI / 2 - PHI_W / 2, PHI_W, TH0, TH_L), 1.012); }), fm);
    face.position.y = HC; face.userData.noOutline = true; face.renderOrder = 2; head.add(face);
    if (visor) visor.renderOrder = 3;

    // เงากลมบนพื้น + วงนีออนรอบเท้า (หาตัวเองเจอง่าย) · หัวใจลอยตอนท่า "รัก"
    var sh = new T.Mesh(geo('shadow', function () { return new T.CircleGeometry(0.36, 32); }), shadowMat()); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.005; root.add(sh);
    var ring = new T.Mesh(new T.RingGeometry(0.42, 0.48, 32), new T.MeshBasicMaterial({ color: neon, transparent: true, opacity: 0.85, side: T.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; root.add(ring);
    ring.material.userData.own = true;
    var hearts = [], hg = geo('heart', function () {
      var s = new T.Shape(); s.moveTo(0, -0.5); s.bezierCurveTo(-0.9, 0.05, -0.55, 0.75, 0, 0.32); s.bezierCurveTo(0.55, 0.75, 0.9, 0.05, 0, -0.5);
      return new T.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 2, curveSegments: 8 });
    });
    for (var hi = 0; hi < 4; hi++) { var hm = new T.Mesh(hg, MAT.heart || (MAT.heart = new T.MeshBasicMaterial({ color: '#ff4f9a' }))); hm.visible = false; hm.userData.noOutline = true; hm.userData.t = 9; root.add(hm); hearts.push(hm); }

    root.userData = { cfg: cfg, body: body, hips: hips, chest: chest, torso: torso, legL: legL, legR: legR, armL: armL, armR: armR, head: head, ring: ring, face: tex, faceCell: -1,
      tail: tailBone, back: backBone, hearts: hearts, phase: 0, walk: 0, blink: 0, nextBlink: 1.5, rnd: (seed ? String(seed).length : 3) * 7.31, tx: 0.3, tv: 0, tz: 0, tvz: 0, prevY: 0, prevYaw: 0,
      emote: null, et: 0 };
    faceCell(root.userData, 0);
    if (window.Toon) Toon.outline(root, { px: 1.5, color: '#1d1530' });
    return root;
  }

  // คืนหน่วยความจำของตัวเดิมเมื่อเปลี่ยนชุด (รูปทรงที่รวมแล้ว ภาพใบหน้า วัสดุเฉพาะตัว — ของที่ใช้ร่วมกันเก็บไว้)
  function drop(a) {
    if (!a) return;
    var shared = {}; Object.keys(GEO).forEach(function (k) { shared[GEO[k].uuid] = 1; });
    a.traverse(function (m) {
      if (!m.isMesh || m.userData.isOutline) return;
      if (!shared[m.geometry.uuid]) m.geometry.dispose();
      if (m.material && m.material.userData.own) { if (m.material.map) m.material.map.dispose(); m.material.dispose(); }
    });
  }
  // ── ท่าทาง: เดิน/วิ่ง (speed ม./วิ) · ยืน (หายใจ ถ่ายน้ำหนัก มองรอบ ๆ กะพริบตา) · ท่าพิเศษ (emote) — ไม่สร้าง object ใหม่ในแต่ละเฟรม ──
  var EMOTE = { cheer: 1.6, wave: 1.5, love: 1.7 };
  function emote(a, name) { var u = a && a.userData; if (!u || !EMOTE[name]) return false; u.emote = name; u.et = 0; u.hi = 0; return true; }
  function rand(u) { u.rnd += 1; var x = Math.sin(u.rnd * 12.9898) * 43758.5453; return x - Math.floor(x); }
  function animate(a, dt, speed, t) {
    var u = a.userData; if (!u || !u.body) return;
    dt = Math.min(dt || 0, 0.1); speed = speed || 0;
    var target = speed > 0.25 ? Math.min(1, speed / 1.4) : 0; u.walk += (target - u.walk) * (1 - Math.exp(-dt * 7));
    var w = u.walk, run = clamp((speed - 2) / 1, 0, 1), idle = 1 - w;
    if (w > 0.02) u.phase += dt * (3.4 + speed * 2.0);
    var s = Math.sin(u.phase), c = Math.cos(u.phase);
    var br = Math.sin(t * 1.7), sway = Math.sin(t * 0.55);
    // ขา: แกว่ง + เข่างอช่วงยกขา + ข้อเท้าวางเท้าราบ
    var lx = s * (0.55 + run * 0.25) * w, kL = (0.08 + Math.max(0, -c) * (0.8 + run * 0.5)) * w, kR = (0.08 + Math.max(0, c) * (0.8 + run * 0.5)) * w;
    u.legL.rotation.x = lx; u.legR.rotation.x = -lx;
    u.legL.userData.knee.rotation.x = kL + idle * 0.03; u.legR.userData.knee.rotation.x = kR + idle * 0.03;
    u.legL.userData.foot.rotation.x = -(lx + kL) * 0.6; u.legR.userData.foot.rotation.x = -(-lx + kR) * 0.6;
    u.legL.rotation.z = -0.02 - idle * 0.015; u.legR.rotation.z = 0.02 + idle * 0.015;
    // สะโพกส่าย ลำตัวบิดสวน เอนไปหน้าตามความเร็ว
    u.hips.rotation.y = s * 0.13 * w; u.hips.rotation.z = c * 0.05 * w + sway * 0.035 * idle; u.hips.position.x = sway * 0.012 * idle;
    u.chest.rotation.y = -s * 0.17 * w; u.chest.rotation.x = (0.05 + run * 0.12) * w; u.chest.rotation.z = -sway * 0.025 * idle;
    u.body.position.y = (Math.abs(c) * (0.035 + run * 0.03) - 0.012) * w + br * 0.004 * idle;
    u.torso.scale.set(1 + br * 0.008, 1 + br * 0.012, 1 + br * 0.012);
    // แขนแกว่งสวนขา ศอกงอ
    var ax = s * (0.5 + run * 0.3) * w;
    u.armL.rotation.set(-ax + Math.sin(t * 1.7) * 0.025 * idle, 0, -0.1 - idle * 0.04); u.armR.rotation.set(ax - Math.sin(t * 1.7) * 0.025 * idle, 0, 0.1 + idle * 0.04);
    u.armL.userData.elbow.rotation.set(-(0.18 + 0.35 * w + run * 0.7), 0, 0); u.armR.userData.elbow.rotation.set(-(0.18 + 0.35 * w + run * 0.7), 0, 0);
    // หัว: โยกตามก้าว ตอนยืนหันมองรอบ ๆ ช้า ๆ
    u.head.rotation.set(-u.chest.rotation.x * 0.6 + Math.abs(s) * 0.03 * w, (Math.sin(t * 0.37) * 0.35 + Math.sin(t * 0.91) * 0.12) * idle, c * 0.035 * w + Math.sin(t * 0.43) * 0.04 * idle);
    // ขี่ไดโนเสาร์ (Kelvin 29 ต.ค. "มีให้เลือกเดินข้างและขี่ไดโนเสาร์"): นั่งคร่อม ขาแบะงอ มือฝึกไปข้างหน้า ตัวโยกตามก้าวของไดโนเสาร์ (u.rideSp)
    if (u.ride) {
      var rb = Math.sin(t * 6.5) * Math.min(1, (u.rideSp || 0) / 1.4);
      u.legL.rotation.set(-1.2, 0, -0.5); u.legR.rotation.set(-1.2, 0, 0.5);
      u.legL.userData.knee.rotation.x = u.legR.userData.knee.rotation.x = 1.25; u.legL.userData.foot.rotation.x = u.legR.userData.foot.rotation.x = -0.15;
      u.hips.rotation.set(0, 0, 0); u.hips.position.x = 0; u.body.position.y = Math.abs(rb) * 0.03;
      u.chest.rotation.set(0.2 + rb * 0.05, 0, 0);
      u.armL.rotation.set(-0.9, 0, -0.22); u.armR.rotation.set(-0.9, 0, 0.22);
      u.armL.userData.elbow.rotation.set(-0.55, 0, 0); u.armR.userData.elbow.rotation.set(-0.55, 0, 0);
      u.head.rotation.x = -0.18;
    }
    // กะพริบตา 2–5 วิ (บางครั้งกะพริบสองที)
    var cell = 0;
    u.nextBlink -= dt; if (u.nextBlink <= 0) { u.blink = 0.16; u.nextBlink = 2 + rand(u) * 3; if (rand(u) < 0.2) u.nextBlink = 0.3; }
    // ท่าพิเศษ
    if (u.emote) {
      var D = EMOTE[u.emote], et = (u.et += dt), ew = Math.min(1, et / 0.2, (D - et) / 0.25); ew = clamp(ew, 0, 1);
      if (u.emote === 'cheer') {
        u.armL.rotation.set(-0.15 * ew, 0, -0.1 - 2.55 * ew); u.armR.rotation.set(-0.15 * ew, 0, 0.1 + 2.55 * ew);
        u.armL.userData.elbow.rotation.set(-0.25 - Math.sin(et * 14) * 0.25 * ew, 0, 0); u.armR.userData.elbow.rotation.set(-0.25 - Math.sin(et * 14 + 1) * 0.25 * ew, 0, 0);
        u.body.position.y += Math.max(0, Math.sin(et * Math.PI / 0.4)) * 0.11 * ew; u.head.rotation.x -= 0.15 * ew;
        cell = 5;
      } else if (u.emote === 'wave') {
        u.armR.rotation.set(-0.25 * ew, 0, 0.1 + 2.35 * ew); u.armR.userData.elbow.rotation.set(-0.35 * ew, 0, Math.sin(et * 11) * 0.55 * ew);
        u.head.rotation.z += 0.12 * ew; u.head.rotation.y *= 1 - ew; cell = 3;
      } else if (u.emote === 'love') {
        u.armL.rotation.set(-0.3 * ew, 0, -0.1 + 0.32 * ew); u.armR.rotation.set(-0.3 * ew, 0, 0.1 - 0.32 * ew);
        u.armL.userData.elbow.rotation.set(-0.2 - 1.45 * ew, 0.8 * ew, 0); u.armR.userData.elbow.rotation.set(-0.2 - 1.45 * ew, -0.8 * ew, 0);
        u.head.rotation.z += Math.sin(et * 5) * 0.1 * ew; u.head.rotation.y *= 1 - ew; u.body.position.y += Math.abs(Math.sin(et * 6)) * 0.02 * ew;
        cell = 6;
        if (u.hi < 4 && et > 0.15 + u.hi * 0.3) { var h = u.hearts[u.hi++]; h.userData.t = 0; h.userData.x = (rand(u) - 0.5) * 0.35; h.visible = true; }
      }
      if (et >= D) u.emote = null;
    }
    // หัวใจลอยขึ้นแล้วจาง (ขนาดเด้งตอนเกิด)
    for (var i = 0; i < u.hearts.length; i++) {
      var hm = u.hearts[i], ht = hm.userData.t; if (ht >= 9) continue;
      ht = hm.userData.t = ht + dt;
      if (ht > 1.3) { hm.visible = false; hm.userData.t = 9; continue; }
      var sc = 0.11 * Math.min(1, ht / 0.15) * (1 + 0.25 * Math.max(0, 1 - ht / 0.3)) * (ht > 1 ? (1.3 - ht) / 0.3 : 1);
      hm.scale.setScalar(Math.max(0.001, sc)); hm.position.set(hm.userData.x + Math.sin(ht * 6) * 0.03, 1.55 + ht * 0.55, 0.12); hm.rotation.y = Math.sin(ht * 4) * 0.6;
    }
    if (u.blink > 0) { u.blink -= dt; var bp = u.blink; var shut = bp > 0.05 && bp < 0.11; if (cell === 0) cell = shut ? 2 : 1; else if (cell === 3) cell = 7; }
    faceCell(u, cell);
    // ผมหางม้า/ผมยาว: สปริงตามแรงเหวี่ยงของตัว (กระเด้งเวลาเดิน หันตัวแล้วสะบัด)
    var vy = (u.body.position.y - u.prevY) / Math.max(dt, 0.001); u.prevY = u.body.position.y;
    var yaw = a.rotation.y, dyaw = yaw - u.prevYaw; u.prevYaw = yaw; if (dyaw > Math.PI) dyaw -= Math.PI * 2; if (dyaw < -Math.PI) dyaw += Math.PI * 2;
    var tgt = 0.2 + 0.25 * w + u.chest.rotation.x;
    u.tv += (-(u.tx - tgt) * 60 - u.tv * 7 - vy * 6) * dt; u.tx += u.tv * dt;
    u.tvz += (-u.tz * 50 - u.tvz * 6 + clamp(dyaw / Math.max(dt, 0.001), -6, 6) * 4 - s * w * 6) * dt; u.tz += u.tvz * dt;
    if (u.tail) u.tail.rotation.set(clamp(u.tx, -0.3, 1.2), 0, clamp(u.tz, -0.7, 0.7));
    if (u.back) u.back.rotation.set(clamp((u.tx - 0.2) * 0.35, -0.1, 0.3), 0, clamp(u.tz * 0.25, -0.15, 0.15));
    u.ring.material.opacity = 0.55 + Math.sin(t * 3) * 0.3;
  }
  // แสงชุดเดียวกับไดโนเสาร์ (สไตล์เดียวกันทั้งเกม)
  function lights(T3, scene) {
    if (window.Dino3D && Dino3D.lights) { Dino3D.lights(scene); return; }
    scene.add(new T3.HemisphereLight('#ffffff', '#7a8f6a', 0.55)); var d = new T3.DirectionalLight('#ffffff', 0.62); d.position.set(3, 6, 4); scene.add(d);
  }

  // ── หน้าต่างแต่งตัว: หมุนดูรอบตัว · แตะตัว = โบกมือ ──
  function preview(canvas, cfg, seed) {
    var T3 = window.THREE, r = new T3.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(3, window.devicePixelRatio || 1)); // เวทีเล็ก → จอ 3x ก็ยังเบา ภาพคมเท่าจอจริง
    var scene = new T3.Scene(), cam = new T3.PerspectiveCamera(30, 1, 0.1, 20);
    // ซูม: 0 = ทั้งตัว · 1 = ใบหน้าใกล้ (แตะสองครั้ง / ถ่างนิ้ว / ล้อเมาส์) ดูรายละเอียดตา ผม เสื้อ
    var zoom = 0, zoomTo = 0, taps = 0, pinch = null, pts = {};
    function camAt(z) { var e = z * z * (3 - 2 * z), hy = a && a.userData.cfg.body === 'f' ? 1.47 : 1.55; cam.fov = 30 - 16 * e; cam.position.set(0, 1.12 + (hy + 0.06 - 1.12) * e, 4.3 - 1.7 * e); cam.lookAt(0, 0.9 + (hy - 0.9) * e, 0); cam.updateProjectionMatrix(); }
    lights(T3, scene);
    var floor = new T3.Mesh(new T3.CircleGeometry(0.9, 40), new T3.MeshBasicMaterial({ color: '#1b2350' })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
    var grid = new T3.Mesh(new T3.RingGeometry(0.86, 0.9, 40), new T3.MeshBasicMaterial({ color: '#35f2ff' })); grid.rotation.x = -Math.PI / 2; grid.position.y = 0.002; scene.add(grid);
    var a = null; a = build(cfg, seed); scene.add(a); camAt(0);
    var spin = 0.6, last = performance.now(), live = true, walk = false, drag = null, moved = 0, tapT = 0;
    canvas.addEventListener('pointerdown', function (e) {
      pts[e.pointerId] = e.clientX + ',' + e.clientY; var ids = Object.keys(pts);
      if (ids.length === 2) { var p0 = pts[ids[0]].split(','), p1 = pts[ids[1]].split(','); pinch = { d: Math.hypot(p0[0] - p1[0], p0[1] - p1[1]), z: zoomTo }; drag = null; return; }
      drag = e.clientX; moved = 0; try { canvas.setPointerCapture(e.pointerId); } catch (x) {}
    });
    canvas.addEventListener('pointermove', function (e) {
      if (pts[e.pointerId]) pts[e.pointerId] = e.clientX + ',' + e.clientY;
      if (pinch) { var ids = Object.keys(pts); if (ids.length < 2) return; var p0 = pts[ids[0]].split(','), p1 = pts[ids[1]].split(','); zoomTo = clamp(pinch.z + (Math.hypot(p0[0] - p1[0], p0[1] - p1[1]) - pinch.d) / 160, 0, 1); return; }
      if (drag == null) return; a.rotation.y += (e.clientX - drag) * 0.012; moved += Math.abs(e.clientX - drag); drag = e.clientX;
    });
    function up(e) {
      delete pts[e.pointerId]; if (pinch) { if (!Object.keys(pts).length) pinch = null; drag = null; return; }
      if (drag != null && moved < 6) { var now = performance.now(); if (now - tapT < 320) { zoomTo = zoomTo > 0.5 ? 0 : 1; tapT = 0; } else { tapT = now; emote(a, 'wave'); } }
      drag = null;
    }
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', function (e) { e.preventDefault(); zoomTo = clamp(zoomTo - e.deltaY / 600, 0, 1); }, { passive: false });
    function size() { var w = canvas.clientWidth || 240, h = canvas.clientHeight || 280; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    function draw() { if (window.Toon) Toon.render(r, scene, cam); else r.render(scene, cam); }
    function frame(now) {
      if (!live) return;
      var dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (drag == null && !pinch) a.rotation.y += dt * spin * (1 - zoom * 0.85); // ดูหน้าใกล้ = หมุนช้าลง
      if (Math.abs(zoomTo - zoom) > 0.001) { zoom += (zoomTo - zoom) * (1 - Math.exp(-dt * 8)); camAt(zoom); }
      animate(a, dt, walk ? 1.3 : 0, now / 1000);
      draw(); requestAnimationFrame(frame);
    }
    size(); draw(); requestAnimationFrame(frame);
    return {
      set: function (c) { scene.remove(a); drop(a); var ry = a.rotation.y; a = build(c, seed); a.rotation.y = ry; scene.add(a); camAt(zoom); emote(a, 'cheer'); },
      walk: function (on) { walk = !!on; },
      emote: function (n) { return emote(a, n); },
      zoom: function (z) { zoomTo = clamp(+z || 0, 0, 1); },
      stop: function () { live = false; try { r.dispose(); } catch (e) {} },
      resize: size
    };
  }

  // ความสูงบนจอ (พิกเซล) ตามซูม (Kelvin 24 ต.ค. "ปรับขนาดตัวละครตามการย่อขยายแผนที่"): ซูม 19 = 56 px · ซูมเข้า/ออกทีละขั้น ×/÷ 1.32 · ไม่ต่ำกว่า 26 px
  // world3d.js ขยายตัวเป็น max(ขนาดจริง, ค่านี้) → ซูมออกยังเห็นตัวละครแทนจุด ซูมเข้าตัวใหญ่ขึ้น
  var ME_ZOOM = 16;
  function px(z) { return Math.max(26, 56 * Math.pow(2, (z - 19) * 0.4)); }
  // ── บนแผนที่จริง (world3d.js): ตั้งต้นขนาดจริง เดินไปหาตำแหน่ง GPS ล่าสุดแบบคนเดิน (≤ 3 ม./วิ) · ไกลเกิน 60 ม. = กระโดดไปเลย ──
  function walker(world, cfg, seed, id) {
    id = id || 'me'; var lo = { lite: id !== 'me' }; // P9: ตัวละครเพื่อน/คนแถวนี้ใช้ตัวเดินตัวเดียวกัน คนละ id · แบบเบา (ตัวเราเท่านั้นที่ละเอียดเต็ม)
    var st = { target: null, cur: null, heading: 0, speed: 0 };
    function step(dt) {
      if (!st.target || !st.cur) return;
      var dy = (st.target.lat - st.cur.lat) * 111320, dx = (st.target.lng - st.cur.lng) * 111320 * Math.cos(st.cur.lat * Math.PI / 180), d = Math.sqrt(dx * dx + dy * dy);
      if (d > 60) { st.cur = { lng: st.target.lng, lat: st.target.lat }; st.speed = 0; return; }
      if (d < 0.15) { st.speed = Math.max(0, st.speed - dt * 3); return; }
      var v = Math.min(3, Math.max(0.8, d / 1.5)), mv = Math.min(d, v * dt);
      st.cur.lat += (dy / d) * mv / 111320; st.cur.lng += (dx / d) * mv / (111320 * Math.cos(st.cur.lat * Math.PI / 180));
      st.speed = v; st.heading = (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;
    }
    var ent = { obj: build(cfg, seed, lo), lng: 0, lat: 0, heading: 0, minZoom: ME_ZOOM, range: 3000, size: 1.75, px: px,
      tick: function (dt, t, e) { step(dt); if (st.cur) { e.lng = st.cur.lng; e.lat = st.cur.lat; } e.heading = st.heading; animate(e.obj, dt, st.speed, t); } };
    world.add(id, ent);
    return {
      set: function (c) { world.remove(id); drop(ent.obj); ent.obj = build(c, seed, lo); world.add(id, ent); }, // เอาตัวเดิมออกจากฉากก่อน (ไม่งั้นค้างเป็นตัวซ้อน)
      moveTo: function (lng, lat) { st.target = { lng: lng, lat: lat }; if (!st.cur) { st.cur = { lng: lng, lat: lat }; ent.lng = lng; ent.lat = lat; } world.kick(); },
      state: function () { return { cur: st.cur, heading: st.heading, speed: st.speed, cfg: ent.obj.userData.cfg }; },
      heading: function () { return st.heading; },
      emote: function (n) { return emote(ent.obj, n); },
      drop: function () { world.remove(id); drop(ent.obj); }
    };
  }

  return { OPTS: OPTS, TH: TH, defaults: defaults, clean: clean, build: build, animate: animate, preview: preview, walker: walker, px: px, ME_ZOOM: ME_ZOOM, emote: emote, drop: drop };
})();
