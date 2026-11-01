/* DinoTrak — ไดโนเสาร์การ์ตูน 3 มิติ (Kelvin 24 ต.ค. 2569: "ไดโนเสาร์ขนาดเท่าของจริงบนแผนที่ เป็นการ์ตูนน่ารัก ๆ 3D ขยับได้ เคลื่อนไหวได้
   มีอากัปกิริยาต่าง ๆ ทั้งดุร้าย อาละวาด เริ่มฝึก และเชื่องแบบน่ารักอ้อน ๆ" · รอบ 2 "ความละเอียดระดับสตูดิโอ + หัวใจฟรุ้งฟริ้ง")
   · ประกอบจากรูปทรงพื้นฐานของ three.js ในโค้ด (ไม่ซื้อโมเดล — Kelvin Q4) ตามโครงร่างและสีเดียวกับ art.js (DinoArt.cfg) หัวโต ตาโต แบบตัวการ์ตูน
   · build(id, lengthM) → ยาวจากจมูกถึงปลายหาง = lengthM เมตร (ขนาดจริงจาก D1 species.length_m) · หันหน้าไป +Z · เท้าแตะ y = 0
   · รายละเอียด: ตาขาว ม่านตาไล่สี รูม่านตา ประกาย 2 จุด เปลือกตา (กะพริบ ตาปรือ ตาดุ ตายิ้ม ^^) คิ้ว · ขากรรไกรอ้าได้ ฟัน ลิ้น รูจมูก
     สีท้องอ่อน หลังเข้ม (ไล่สีตามทิศพื้นผิว) ลายทาง/จุดตามกลุ่ม · เล็บ นิ้วเท้า ต้นขาอวบ แก้มป่อง แก้มแดงตอนฝึก/เชื่อง · เส้นขอบหมึก + ขอบสว่าง (toon.js)
   · ประหยัดเครื่อง: ชิ้นส่วนที่ขยับไปด้วยกันรวมเป็น mesh เดียว (สีอยู่ในจุดยอด) แคชต่อสายพันธุ์ · วัสดุชุดเดียวทุกตัว · เอฟเฟกต์ใช้ InstancedMesh
   · อารมณ์ (MOODS): fierce ดุร้าย (ย่อตัว ตาดุ หางฟาด คำราม ดมกลิ่น มองซ้ายขวา) · rampage อาละวาด (กระทืบเท้า สะบัดหัว ฝุ่นฟุ้ง ไอโมโห)
     calming เริ่มฝึก (หายใจช้า ตาปรือ หาว พยักหน้าง่วง ๆ) · tame เชื่อง (กระโดดดุ๊กดิ๊ก หมุนตัว ส่ายก้น เกาหัว เอาหัวมาซบ หัวใจฟรุ้งฟริ้ง)
   · animate(obj, dt, t, speed) ทุกเฟรม (ไม่สร้างของใหม่ระหว่างเฟรม) · setMood(obj, m) · on(obj, fn) รับเหตุการณ์ roar/stomp/heart/sparkle ไปเล่นเสียง (fx.js)
   · viewer(canvas, id, opts) = เวทีเล็กในหน้าฝึกไดโน/สวนไดโน (หมุนดูได้ แตะ = ลูบหัว · แตะสองครั้ง/ถ่างนิ้ว = ซูมดูหน้า · หันหน้ามามองกล้อง) */
window.Dino3D = (function () {
  'use strict';
  var MOODS = { fierce: 'ดุร้าย', rampage: 'อาละวาด', calming: 'เริ่มฝึก', tame: 'เชื่อง' };
  var T = null, GRAD = null, GEO = {}, MAT = null, MAT2 = null, V = null, BAKED = {}, WHITE = null;
  var HALF = Math.PI / 2;
  // ── แนวภาพ: v2 = ตาม docs/ART-STYLE.md (ภาพอ้างอิง 5 ภาพจาก Kelvin 24 ต.ค. — ใช้เป็นทิศทางเท่านั้น) เป็นค่าเริ่มต้น (Kelvin #dino-art "ใช้ v2 กับทุกตัว")
  // v1 = แบบเดิม + สีเดิม (V1C) เก็บไว้เทียบ: Dino3D.style('v1') หรือเปิดหน้าเกมด้วย ?dinostyle=v1 · มีผลกับตัวที่สร้างหลังจากนั้น
  var STYLE = 'v2';
  try { var qs = /[?&]dinostyle=(v[12])(?:&|$)/.exec(window.location.search || ''); if (qs) STYLE = qs[1]; } catch (e) {}
  function style(n) { if (n === 'v1' || n === 'v2') STYLE = n; return STYLE; }
  // ชุดสี A–E จากภาพอ้างอิง (ART-STYLE.md §3) · สีตัว/ท้อง/ของโชว์ของแต่ละสายพันธุ์อยู่ใน art.js (pal = ตัวอักษรชุด)
  // ค่าที่ผูกกับสีตัว (light dark spot feather feather2) ใช้ตรง ๆ เฉพาะตัวที่สีตัวตรงกับชุด · ตัวอื่นคิดจากสีตัวตามกฎของชุด · ค่าที่เหลือ (ตา ปาก เล็บ เขา ลาย) ใช้ทั้งชุด
  var PAL = {
    A: { main: '#5d9ca2', light: '#7eb6b0', dark: '#418190', belly: '#f4f1ea', spot: '#c0dccb', mouth: '#bb8377', pupil: '#223f5f', iris: '#4f9bb0', accent: '#2b657a', claw: '#f1e6cf', feather: '#c0dccb', feather2: '#7eb6b0' },
    B: { main: '#9dc7a6', light: '#d7e6cb', dark: '#7ea393', belly: '#f5f0dc', stripe: '#dccfc0', spot: '#d7e6cb', pupil: '#1d2b4f', iris: '#b07a44', accent: '#7ea393', horn: '#f2e2bd' },
    C: { main: '#f09432', light: '#f3ae4e', dark: '#e37526', belly: '#ecdcba', spot: '#ab6b4a', claw: '#ecdcba', iris: '#2fb3ae', pupil: '#1d2b4f', accent: '#c55018' },
    D: { main: '#90aaa0', light: '#c1d7ca', dark: '#5b7370', belly: '#e7e1cb', spot: '#c1d7ca', horn: '#d3bea5', hornRing: '#b49b7e', knob: '#896949', iris: '#3aa7a6', pupil: '#1d2b4f', accent: '#a9c0b5' },
    E: { main: '#86accc', light: '#a7c6dc', dark: '#3e6dab', belly: '#e9e0c8', spot: '#5f8dc1', pupil: '#09183e', iris: '#3e6dab', accent: '#3e6dab', feather: '#d4e5f2', feather2: '#5f8fc4' }
  };
  // 5 ตัวเทียบชุดเดียวกับหน้าต้นแบบของอีกแชท (docs/preview/refstyle3d.js · ART-STYLE.md §4.6) · ตัวอื่นอ่านชุดจาก art.js (cfg.pal)
  var PAL_FOR = { phuwiangvenator: 'A', minimocursor: 'B', isanosaurus: 'C', triceratops: 'D', vayuraptor: 'E' };
  // สีเดิมก่อน #dino-art (main belly accent [sail/feathers]) ใช้เฉพาะแบบ v1 สำหรับเทียบ — art.js ใช้สีชุด A–E แล้ว
  var V1C = {
    psittacosaurus: '7bc47f dcf2cf 4e8f52', kinnareemimus: 'f2c14e fbe9b0 c98f1a fff3c4', minimocursor: '7fd6c8 d9f5ef 3fa897',
    phuwiangosaurus: '5fa8a0 d2e9e5 3b7f78', siamosaurus: '5b8fd6 d0ddf4 3a63a8 f29a7b', ratchasimasaurus: 'e9a0c3 fbe3ee b96a93',
    sirindhorna: 'b18ad6 e8def5 7d5aa8', siamotyrannus: 'd9634f f6cabf a8402f', phuwiangvenator: 'f08a3c fbd8bb b9601f fff2b0',
    siamraptor: '8e6dd9 e0d6f6 5f44a3', siamodon: '8fcf6b e2f4d6 5a9a3c', vayuraptor: '4fb6e0 d3eef9 2c86ad e9f7ff',
    isanosaurus: 'd6a35a f5e4c6 a8762f', nagatitan: '3f9f7f cdebe0 2b7a60', uragasaurus: '7d8fd9 dfe4f8 5465b0',
    compsognathus: '9bd35a e6f5cf 5f9a24', protoceratops: 'e8b04f f8e6c3 b57d1f', oviraptor: 'f28fb0 fde0ea c2577c ffe8f1',
    iguanodon: '6cbf9e d7efe5 3f8f70', triceratops: '5fa3d9 f3ead6 e0884f', stegosaurus: '8fbf4f e3f0cc e7a63c d9673f',
    velociraptor: 'c9834a f2dcc6 8f5428 f0b27a', ankylosaurus: 'a68a6a e8dccd 6f5a43', pteranodon: 'f0a35e fde2c6 d2563c f7c8a0',
    parasaurolophus: '5bc0c9 d6f1f3 e06a7f', allosaurus: 'd98a4f f6d9c2 a65a26', diplodocus: 'a8b85a eef2d2 78882e',
    pachycephalosaurus: '7fb0e8 dfeafa 4f6fb0', dilophosaurus: 'e8d14a faf3c2 d2483c', tyrannosaurus: 'b5523f f3cbb9 7d2f22',
    spinosaurus: '3f7fc4 cfe0f3 2a5a94 f2c14e', brachiosaurus: '6fb37a d9eedd 478a53', carnotaurus: 'd6493f f6c8c2 922c24',
    microraptor: '3b4252 a9b4c8 22283a 5b8de0', archaeopteryx: '8a6fd1 e3dbf6 5b45a0 cbbdf3'
  };
  function v1c(id, c) {
    var v = V1C[id]; if (!v) return c; v = v.split(' ');
    var o = Object.assign({}, c, { main: '#' + v[0], belly: '#' + v[1], accent: '#' + v[2] }); if (v[3]) o[c.sail ? 'sail' : 'feathers'] = '#' + v[3]; return o;
  }
  // เอกลักษณ์ของสายพันธุ์ (ART-STYLE.md §4.5 — Kelvin: "ยึดแบบจากเอกลักษณ์ตามแต่ละสายพันธุ์ด้วย"): ภาพตัวอย่างให้หน้าตา/สี รูปร่างมาจากสายพันธุ์จริง
  // v2 ไม่มีหนามหลังตามภาพตัวอย่าง (มีเฉพาะตัวที่มีจริง: แผ่นกระดูก/เกราะ) · ตัวที่มีขนใน art.js ได้ขนเต็มชุด (หงอน ปลอกคอ ขนแขน พัดหาง)
  var IDENT = {
    phuwiangvenator: { snout: 'longjaw', legs: [0.2, 0.13, 0.55], arms: 0.18, clawK: 2.4 }, // กลุ่มเมกะแรปเตอร์: ปากยาว เล็บมือใหญ่ ขายาว (Samathi และคณะ 2019)
    minimocursor: { snout: 'beak', teeth: 0, legs: [0.12, 0.08, 0.5], tail: [4, 0.42, 0.2], head: 1.0 }, // กินพืชตัวเล็ก: จะงอยปาก ไม่มีฟันแหลม ขานักวิ่ง หางยาว หัวโตแบบวัยเด็ก
    isanosaurus: { legs: [0.27, 0.25, 0.38], head: 0.7, column: 1, showHead: 1.05 }, // ซอโรพอดยุคแรก: ขาเสาตรง คอยาว หัวกลมเล็ก
    vayuraptor: { legs: [0.19, 0.12, 0.55], arms: 0.16 } // ซีลูโรซอร์: ขายาว + ขนนก (ตีความ)
  };
  function init() {
    T = window.THREE; if (MAT) return;
    if (window.Toon && Toon.ready()) GRAD = Toon.grad();
    else { // แสงเงาแบบการ์ตูน 3 ระดับ (cel shading) — สำรองเมื่อไม่มี toon.js
      GRAD = new T.DataTexture(new Uint8Array([110, 110, 110, 255, 190, 190, 190, 255, 255, 255, 255, 255]), 3, 1);
      GRAD.minFilter = GRAD.magFilter = T.NearestFilter; GRAD.generateMipmaps = false; GRAD.needsUpdate = true;
    }
    WHITE = new T.Color('#ffffff');
    // วัสดุชุดเดียวใช้ทุกตัว (สีอยู่ในจุดยอด) → shader ชุดเดียว คอมไพล์ครั้งเดียว
    MAT = {
      body: vcToon(T.FrontSide, 0.22), dbl: vcToon(T.DoubleSide, 0),
      eye: new T.MeshBasicMaterial({ vertexColors: true }),
      ink: new T.MeshBasicMaterial({ color: '#2b1f27' }),
      heart: new T.MeshBasicMaterial({ vertexColors: true }),
      spark: new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide }), // สีสด ไม่บวกแสง (บนแผนที่สีอ่อนแสงบวกจะกลายเป็นขาว)
      ring: new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide }),
      cheek: new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
      dust: new T.MeshBasicMaterial({ color: '#d8c39a', transparent: true, opacity: 0.85, depthWrite: false }),
      puff: new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false }),
      shadow: new T.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false }),
      dummy: new T.MeshBasicMaterial()
    };
    V = { a: new T.Vector3(), b: new T.Vector3(), p: new T.Vector3(), s: new T.Vector3(), m: new T.Matrix4(), q: new T.Quaternion(), e: new T.Euler(), c: new T.Color() };
  }
  // วัสดุแบบ v2: เงานุ่มแบบสีน้ำ 150/205/255 + ขอบสว่างเป็นสีอ่อนของตัว (ใช้กับไดโนเสาร์เท่านั้น ตัวละครและของยังเป็น v1)
  function initV2() {
    if (MAT2) return; init();
    var soft = window.Toon && Toon.ready() ? Toon.grad(POP ? 'pop' : 'soft') : GRAD; // pop: เงา 2 ขั้นคม ๆ แบบการ์ตูน
    var mk = function (side, rim) { var m = (window.Toon && Toon.ready()) ? Toon.mat('#ffffff', { rim: rim, rimVC: true, side: side, gradient: soft }) : new T.MeshToonMaterial({ color: '#ffffff', gradientMap: soft, side: side }); m.vertexColors = true; return m; };
    MAT2 = { body: mk(T.FrontSide, 0.2), dbl: mk(T.DoubleSide, 0), smile: new T.MeshBasicMaterial({ color: '#5b3440' }), ink: new T.MeshBasicMaterial({ color: BUDDY_INK }) };
  }
  // วัสดุคู่หู (HQ): เงานุ่มแบบสีน้ำเหมือน v2 แต่ 4 ขั้น (Toon.grad('soft4')) + เงาอมม่วงอ่อน ๆ (ไม่ใช่แค่มืดลง) — ลุค ref-05 เดิม ปริมาตรชัดขึ้น
  var MAT3 = null;
  function initHQ() {
    if (MAT3) return MAT3; initV2();
    var g4 = window.Toon && Toon.ready() ? Toon.grad(POP ? 'pop3' : 'soft4') : GRAD;
    var mk = function (side, rim) {
      var m = (window.Toon && Toon.ready()) ? Toon.mat('#ffffff', { rim: rim, rimVC: true, side: side, gradient: g4 }) : new T.MeshToonMaterial({ color: '#ffffff', gradientMap: g4, side: side }); m.vertexColors = true;
      var base = m.onBeforeCompile;
      m.onBeforeCompile = function (sh, r) {
        if (base && base !== T.Material.prototype.onBeforeCompile) base.call(this, sh, r);
        sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', ['#include <dithering_fragment>',
          'float hqL = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114)) / max(0.02, dot(vColor, vec3(0.299, 0.587, 0.114)));',
          'gl_FragColor.rgb *= mix(vec3(1.0), vec3(0.93, 0.89, 1.1), clamp((0.95 - hqL) / 0.5, 0.0, 1.0));'].join('\n'));
      };
      m.customProgramCacheKey = function () { return 'dino-hq' + side + (base ? 'r' : ''); };
      return m;
    };
    var cv = document.createElement('canvas'); cv.width = cv.height = 128; var g = cv.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,0.42)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.24)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    MAT3 = { body: mk(T.FrontSide, 0.22), dbl: mk(T.DoubleSide, 0), shadow: new T.MeshBasicMaterial({ map: new T.CanvasTexture(cv), transparent: true, depthWrite: false }) }; // เงาใต้ตัวไล่สีจางที่ขอบ
    return MAT3;
  }
  // v2 ผิวแบบสีน้ำ: บนสว่าง ล่างเข้ม ด่างจาง ๆ จากตำแหน่ง (ไม่ใช้ภาพ) · under = ใต้ตัวเป็นสีท้องครีม
  function wash(gx, gy, gz) { return 0.5 + 0.5 * Math.sin(gx * 3.1 + gy * 2.3 + 1.7) * Math.sin(gz * 2.7 - gy * 1.9 + 0.4); }
  function SK2(main, light, dark, belly, under) {
    return { k: 'body', f: function (o, ny, gx, gy, gz) {
      o.copy(dark).lerp(main, sstep(-0.8, -0.1, ny)); o.lerp(light, sstep(0.35, 0.95, ny) * 0.55);
      var w = wash(gx, gy, gz); o.lerp(w > 0.5 ? light : dark, Math.abs(w - 0.5) * (POP ? 0.06 : 0.3)); // pop: สีเรียบสะอาด
      if (under != null) o.lerp(belly, sstep(under, under - 0.3, ny));
    } };
  }
  // ลำตัว v2: ท้องครีมด้านหน้า-ล่างราว 60% (d = ทิศหน้า-ล่างบนทรงรีต้นแบบ)
  function TORSO2(base, belly, d) {
    return { k: 'body', f: function (o, ny, gx, gy, gz) { base.f(o, ny, gx, gy, gz); var m = gx * d[0] + gy * d[1] + gz * d[2]; o.lerp(belly, sstep(0.02, 0.28, m) * (1 - sstep(0.72, 0.95, Math.abs(gx)))); } };
  }
  function vcToon(side, rim) {
    var m = (window.Toon && Toon.ready()) ? Toon.mat('#ffffff', { rim: rim, side: side }) : new T.MeshToonMaterial({ color: '#ffffff', gradientMap: GRAD, side: side });
    m.vertexColors = true; return m;
  }
  var toon = function (c) { return (window.Toon && Toon.ready()) ? Toon.mat(c, { rim: 0 }) : new T.MeshToonMaterial({ color: c, gradientMap: GRAD }); };
  var flat = function (c, o) { return new T.MeshBasicMaterial(Object.assign({ color: c }, o || {})); };
  // รูปทรงใช้ซ้ำ (ทุกตัวแชร์ geometry ชุดเดียว — ประหยัดหน่วยความจำบนมือถือ) · ใหญ่/กลาง/เล็ก ตามขนาดชิ้น
  // HQ: รูปทรงละเอียดขึ้น (Kelvin 24 ต.ค. "ปรับคู่หูให้ละเอียดคมชัดแบบเดียวกัน" กับตัวละคร + "ปรับไดโนเสาร์ที่รอยแยกให้ละเอียดคมชัดแบบเดียวกัน")
  // · คู่หู 🐾 และเวทีเล็ก (ฝึกไดโน/ลูบหัว) ×1.8 · ไดโนเสาร์ที่รอยแยกบนแผนที่ ×1.5 (มีได้ 8 ตัวพร้อมกัน) · ไอคอน ×1 · แคชแยกกันด้วย ^ค่า ท้ายชื่อ
  var HQ = 1, AO = false, nq = function (n) { return Math.max(3, Math.round(n * HQ)); };
  var geo = function (k, f) { if (HQ > 1) k += '^' + HQ; return GEO[k] || (GEO[k] = f()); };
  var SPH = function () { return geo('s', function () { return new T.SphereGeometry(1, nq(20), nq(14)); }); };
  var SPM = function () { return geo('sm', function () { return new T.SphereGeometry(1, nq(12), nq(9)); }); };
  var SPL = function () { return geo('sl', function () { return new T.SphereGeometry(1, nq(8), nq(6)); }); };
  var LIDT = Math.PI * 0.65; // เปลือกตาโค้งเลยครึ่งลูก (ปิดตาขาวด้านหลังตอนตาปรือ)
  var HEM = function () { return geo('hem', function () { return new T.SphereGeometry(1, nq(16), nq(8), 0, Math.PI * 2, 0, LIDT); }); }; // เปลือกตาบน
  var CONE = function () { return geo('c', function () { return new T.ConeGeometry(1, 1, nq(10)); }); };
  var CONL = function () { return geo('cl', function () { return new T.ConeGeometry(1, 1, nq(6)); }); };
  var CAP = function () { return geo('p', function () { return new T.CapsuleGeometry(1, 1.6, nq(4), nq(10)); }); }; // ยาวรวม 3.6 เท่ารัศมี
  var CYL = function () { return geo('y', function () { return new T.CylinderGeometry(1, 1, 1, nq(18)); }); };
  var LASH = function () { return geo('la', function () { return new T.TorusGeometry(1, 0.08, 4, nq(16), Math.PI); }); };
  var SMILE = function () { return geo('sm2', function () { return new T.TorusGeometry(1, 0.2, nq(5), nq(14), Math.PI); }); };
  var OMEGA = function () { return geo('om', function () { // ปาก ω (หน้าคู่หู) = โค้งครึ่งวงสองอันชิดกันในชิ้นเดียว (วาดครั้งเดียว)
    var a = new T.TorusGeometry(1, 0.2, nq(5), nq(14), Math.PI), n = a.attributes.position.count, P = a.attributes.position.array, N = a.attributes.normal.array, I = a.index.array;
    var pos = new Float32Array(n * 6), nor = new Float32Array(n * 6), idx = new Uint16Array(I.length * 2);
    for (var h = 0; h < 2; h++) {
      for (var i = 0; i < n * 3; i++) { pos[h * n * 3 + i] = P[i] + (i % 3 ? 0 : h ? 0.97 : -0.97); nor[h * n * 3 + i] = N[i]; }
      for (var j = 0; j < I.length; j++) idx[h * I.length + j] = I[j] + h * n;
    }
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setIndex(new T.BufferAttribute(idx, 1)); a.dispose(); return g;
  }); };
  var lerp = function (a, b, k) { return a + (b - a) * k; };
  var sstep = function (a, b, x) { var t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  var grp = function (parent, x, y, z) { var g = new T.Group(); g.position.set(x || 0, y || 0, z || 0); if (parent) parent.add(g); return g; };
  function col(h) { return new T.Color(h); }
  function shade(c, k) { return c.clone().multiplyScalar(1 - k); }
  var HSL_ = {}; // DT-189 (Kelvin 1 พ.ย. "น่ารัก ๆ สีสันแนวโปเกม่อน มีความคมชัด รายละเอียดตัวการ์ตูน 3D"): สีสด อิ่ม สว่างกลาง ๆ (ไม่ซีด ไม่หม่น)
  var POP = true; function pop(c) { c.getHSL(HSL_); return c.clone().setHSL(HSL_.h, Math.min(0.9, HSL_.s * 1.6 + 0.2), Math.max(0.4, Math.min(0.66, 0.57 + (HSL_.l - 0.62) * 0.5))); }
  function deep(c) { if (POP) return pop(c); c.getHSL(HSL_); return c.clone().setHSL(HSL_.h, HSL_.s * 0.85, HSL_.l * 0.92 - Math.max(0, HSL_.l - 0.55) * 0.45); } // DT-188: สีพาสเทล (สว่างมาก) ถูกกดลงมากกว่าสีเข้ม
  function tint(c, k) { return c.clone().lerp(WHITE, k); }
  function lift(c) { c.getHSL(HSL_); return c.clone().setHSL(HSL_.h, Math.min(1, HSL_.s * 1.05), Math.min(0.8, HSL_.l + 0.12)); } // pop: ด้านบนสว่างแต่ยังเป็นสีเดิม (ไม่ไล่ขาว)
  function mix(a, b, k) { return a.clone().lerp(b, k); }
  // ลำดับสุ่มคงที่ต่อสายพันธุ์ (ลายจุดอยู่ที่เดิมทุกครั้ง)
  function seeded(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return function () { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; }; }

  // ── สีของชิ้นส่วน (spec): k = ชุดวัสดุ (body เงาการ์ตูน · dbl สองหน้า · eye ไม่รับแสง · cheek แก้มแดงโปร่งแสง) ──
  // f(out, ny, gx, gy, gz) ny = ทิศพื้นผิวแนวตั้งในท่ายืนของตัว · gx..gz = ตำแหน่งบนรูปทรงต้นแบบ (ก่อนย่อขยาย)
  function F(k, c) { return { k: k, c: c }; }
  function SK(main, belly, back, k) { // ท้องอ่อน หลังเข้ม (countershading แบบตัวการ์ตูนสตูดิโอ)
    return { k: k || 'body', f: function (o, ny) { o.copy(belly).lerp(main, sstep(-0.55, 0.15, ny)); var b = sstep(0.55, 0.98, ny); if (b > 0) o.lerp(back, b * 0.85); } };
  }
  function GR(k, c0, c1, ax, a, b) { return { k: k, f: function (o, ny, gx, gy, gz) { o.copy(c0).lerp(c1, sstep(a, b, ax === 'x' ? gx : ax === 'y' ? gy : gz)); } }; }

  function part(parent, g, spec, sx, sy, sz, x, y, z) {
    var o = new T.Mesh(g, MAT.dummy); o.userData.spec = spec;
    o.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz); o.position.set(x || 0, y || 0, z || 0);
    if (parent) parent.add(o); return o;
  }
  var ell = function (parent, spec, rx, ry, rz, x, y, z, g) { return part(parent, g || SPH(), spec, rx, ry, rz, x, y, z); };
  var ellM = function (parent, spec, rx, ry, rz, x, y, z) { return part(parent, SPM(), spec, rx, ry, rz, x, y, z); };
  var ellL = function (parent, spec, rx, ry, rz, x, y, z) { return part(parent, SPL(), spec, rx, ry, rz, x, y, z); };
  // แคปซูลตามแกน Z (ลำคอ หาง) / แกน Y (ขา แขน) ยาว len รัศมี r
  function capZ(parent, spec, r, len) { var o = part(parent, CAP(), spec, r, len / 3.6, r); o.rotation.x = HALF; return o; }
  function capY(parent, spec, r, len) { return part(parent, CAP(), spec, r, len / 3.6, r); }
  function cone(parent, spec, r, h, x, y, z, rx, rz, lo) { var o = part(parent, lo ? CONL() : CONE(), spec, r, h, r, x, y, z); o.rotation.set(rx || 0, 0, rz || 0); return o; }
  // ชิ้นแบนวางบนผิวทรงรี (ลายจุด เกล็ด): จุดบนผิวที่มุม θ (รอบตัว) φ (จากหลังลงมา) หันตามทิศพื้นผิว
  var UPV = null;
  function onSurf(parent, spec, cx, cy, cz, rx, ry, rz, th, ph, size, flatK, lenK) {
    var x = rx * Math.sin(ph) * Math.sin(th), y = ry * Math.cos(ph), z = rz * Math.sin(ph) * Math.cos(th);
    var n = new T.Vector3(x / (rx * rx), y / (ry * ry), z / (rz * rz)).normalize();
    var o = ellL(parent, spec, size, size * flatK, size * (lenK || 1), cx + x - n.x * size * flatK * 0.35, cy + y - n.y * size * flatK * 0.35, cz + z - n.z * size * flatK * 0.35);
    if (!UPV) UPV = new T.Vector3(0, 1, 0);
    o.quaternion.setFromUnitVectors(UPV, n); return o;
  }

  // แผ่นโค้งบนผิวทรงกลม (ม่านตา ประกาย): มุมกว้าง ang (เรเดียน) ที่ทิศ (x, y) บนหน้าลูกตา · sy = ยืดแนวตั้ง
  function decal(parent, spec, ang, rad, x, y) {
    var g = geo('dc' + ang, function () { return new T.SphereGeometry(1, nq(24), nq(5), 0, Math.PI * 2, 0, ang); });
    var o = part(parent, g, spec, rad, rad, rad), z = Math.sqrt(Math.max(0.05, 1 - x * x - y * y));
    if (!UPV) UPV = new T.Vector3(0, 1, 0);
    o.quaternion.setFromUnitVectors(UPV, new T.Vector3(x, y, z).normalize());
    return o;
  }
  // ── รวมชิ้นส่วนที่อยู่ใต้ข้อต่อเดียวกันเป็น mesh เดียว (สีในจุดยอด) — ลดการวาด ~3 เท่า เผื่อเส้นขอบ ──
  function mergeList(list, inv) {
    var nv = 0, ni = 0;
    list.forEach(function (ch) { var g = ch.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; });
    var pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), cl = new Float32Array(nv * 3), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    var vo = 0, io = 0, p = new T.Vector3(), n = new T.Vector3(), cn = new T.Vector3(), nm = new T.Matrix3(), nmC = new T.Matrix3(), mw = new T.Matrix4(), c = new T.Color();
    list.forEach(function (ch) {
      var g = ch.geometry, PA = g.attributes.position, NA = g.attributes.normal, I = g.index, m = ch.matrix, flip = m.determinant() < 0, sp = ch.userData.spec, i, j;
      nm.getNormalMatrix(m); mw.multiplyMatrices(inv, ch.matrixWorld); nmC.getNormalMatrix(mw);
      for (i = 0; i < PA.count; i++) {
        p.fromBufferAttribute(PA, i); n.fromBufferAttribute(NA, i);
        cn.copy(n).applyMatrix3(nmC).normalize();
        if (sp.f) sp.f(c, cn.y, p.x, p.y, p.z); else c.copy(sp.c);
        if (AO && sp.k === 'body') c.multiplyScalar(1 - 0.14 * Math.min(1, Math.max(0, (0.3 - cn.y) / 1.3))); // คู่หู: AO ใต้ชิ้นส่วน (ใต้คาง ใต้ท้อง ใต้หาง) → ปริมาตรลึกขึ้น
        p.applyMatrix4(m); n.applyMatrix3(nm).normalize();
        j = (vo + i) * 3; pos[j] = p.x; pos[j + 1] = p.y; pos[j + 2] = p.z; nor[j] = n.x; nor[j + 1] = n.y; nor[j + 2] = n.z; cl[j] = c.r; cl[j + 1] = c.g; cl[j + 2] = c.b;
      }
      var cnt = I ? I.count : PA.count;
      for (i = 0; i < cnt; i += 3) {
        var a = I ? I.getX(i) : i, b = I ? I.getX(i + 1) : i + 1, d = I ? I.getX(i + 2) : i + 2;
        idx[io + i] = a + vo; idx[io + i + 1] = (flip ? d : b) + vo; idx[io + i + 2] = (flip ? b : d) + vo;
      }
      vo += PA.count; io += cnt;
    });
    var bg = new T.BufferGeometry();
    bg.setAttribute('position', new T.BufferAttribute(pos, 3)); bg.setAttribute('normal', new T.BufferAttribute(nor, 3)); bg.setAttribute('color', new T.BufferAttribute(cl, 3));
    bg.setIndex(new T.BufferAttribute(idx, 1)); bg.computeBoundingBox(); bg.computeBoundingSphere();
    return bg;
  }
  function bake(top, key, mats) {
    var nodes = [], gi = 0; top.traverse(function (o) { if (!o.isMesh) nodes.push(o); });
    top.updateMatrixWorld(true);
    var inv = new T.Matrix4().copy(top.matrixWorld).invert();
    nodes.forEach(function (node) {
      var by = {}, kinds = [];
      node.children.forEach(function (ch) { var s = ch.isMesh && ch.userData.spec; if (s && !ch.children.length) { if (!by[s.k]) { by[s.k] = []; kinds.push(s.k); } by[s.k].push(ch); } });
      kinds.sort().forEach(function (kind) {
        var list = by[kind], ck = key + '#' + (gi++) + kind, g = BAKED[ck] || (BAKED[ck] = mergeList(list, inv));
        list.forEach(function (ch) { node.remove(ch); });
        var m = new T.Mesh(g, mats[kind]); m.userData.kind = kind;
        if (kind !== 'body' && kind !== 'eye' || node.userData.noOutline) m.userData.noOutline = true;
        node.add(m);
      });
    });
  }

  // ── โครงร่าง: ตัวเลขในหน่วยโมเดล (ลำตัวยาว ≈ 1.2) แล้วค่อยย่อขยายเป็นเมตรจริงตอนท้าย ──
  var PLAN = {
    theropod:     { biped: 1, torso: [0.42, 0.45, 0.62], legs: [0.2, 0.14, 0.42], neck: [0.2, 0.25, 0.7], head: 1.0, snout: 'jaw', teeth: 1, tail: [3, 0.48, 0.3], arms: 0.13 },
    spino:        { biped: 1, torso: [0.42, 0.45, 0.66], legs: [0.19, 0.13, 0.4], neck: [0.19, 0.3, 0.65], head: 0.9, snout: 'long', teeth: 1, tail: [3, 0.5, 0.28], arms: 0.16, sail: 1 },
    runner:       { biped: 1, torso: [0.3, 0.32, 0.42], legs: [0.12, 0.08, 0.42], neck: [0.12, 0.22, 0.7], head: 0.9, snout: 'jaw', teeth: 1, tail: [3, 0.42, 0.2], arms: 0.15 },
    ornithomimid: { biped: 1, torso: [0.34, 0.37, 0.48], legs: [0.13, 0.09, 0.5], neck: [0.12, 0.55, 1.1], head: 0.62, snout: 'beak', tail: [3, 0.38, 0.22], arms: 0.17 },
    ornithopod:   { biped: 1, torso: [0.45, 0.48, 0.64], legs: [0.21, 0.15, 0.42], neck: [0.2, 0.3, 0.55], head: 0.85, snout: 'duck', tail: [3, 0.46, 0.3], arms: 0.2 },
    pachy:        { biped: 1, torso: [0.4, 0.42, 0.55], legs: [0.18, 0.13, 0.4], neck: [0.18, 0.24, 0.6], head: 0.9, snout: 'beak', tail: [3, 0.42, 0.26], arms: 0.13, dome: 1 },
    sauropod:     { quad: 1, torso: [0.6, 0.56, 0.95], legs: [0.22, 0.2, 0.36], neck: [0.2, 1.25, 0.75], head: 0.8, snout: 'round', tail: [4, 0.5, 0.36], spots: 1 },
    ceratops:     { quad: 1, torso: [0.52, 0.46, 0.72], legs: [0.19, 0.16, 0.28], neck: [0.25, 0.15, -0.1], head: 1.05, snout: 'parrot', tail: [3, 0.36, 0.28], frill: 1 },
    stego:        { quad: 1, torso: [0.5, 0.52, 0.82], legs: [0.2, 0.17, 0.3], neck: [0.17, 0.22, -0.3], head: 0.6, snout: 'beak', tail: [3, 0.44, 0.3], plates: 1 },
    ankylo:       { quad: 1, low: 1, torso: [0.68, 0.38, 0.82], legs: [0.19, 0.17, 0.2], neck: [0.25, 0.12, -0.05], head: 0.8, snout: 'round', tail: [3, 0.44, 0.24], armor: 1 },
    ptero:        { fly: 1, torso: [0.24, 0.24, 0.42], legs: [0.06, 0.05, 0.22], neck: [0.1, 0.24, 0.8], head: 0.7, snout: 'pterobeak', tail: [1, 0.1, 0.06] }
  };
  // ลายบนตัวตามกลุ่ม: ลายทาง (นักล่า) · จุด (กินพืช) · ไม่มี (มีแผ่นกระดูก/เกราะ/ขนอยู่แล้ว)
  var PATTERN = { theropod: 'stripes', runner: 'stripes', spino: 'stripes', ornithopod: 'spots', sauropod: 'spots', ceratops: 'spots', pachy: 'spots', ornithomimid: 'none', stego: 'none', ankylo: 'none', ptero: 'none' };

  // หน้าแบบ ref-02 (ART-STYLE.md §4.7): ตาดำล้วน ประกายใหญ่บนซ้าย + จุดเล็ก · ปาก ω · แก้มชมพูใหญ่ชัด · ไม่มีฟัน — เปลี่ยนเฉพาะหน้า ตัว/สี/เงา/เส้นขอบยังเป็น v2
  var BUDDY_INK = '#1d1b22', BUDDY_CHEEK = '#f6a3b6';
  // opts: { show: ตัวโชว์ (เวที/สวนไดโน/คู่หู/ไอคอน) หัวโตขึ้นในแบบ v2 · face: 'buddy' = หน้า ref-02 (คู่หู + ไอคอน) — ละเอียด HQ เว้นแต่ hq: false · style: 'v1' | 'v2' (ไม่ใส่ = ตาม Dino3D.style()) }
  function build(id, lengthM, opts) {
    init(); opts = opts || {};
    var c = (window.DinoArt && window.DinoArt.cfg) ? window.DinoArt.cfg(id) : { t: 'theropod', main: '#9aa6a3', belly: '#dfe5e3', accent: '#6c7875' };
    var v2 = (opts.style || STYLE) === 'v2', show = !!opts.show, buddy = v2 && opts.face === 'buddy';
    HQ = opts.hq === false ? 1 : +opts.hq > 1 ? +opts.hq : opts.hq || buddy ? 1.8 : 1; var hq = HQ > 1 && v2; AO = hq; if (hq) initHQ(); // ไอคอน (Props3D.snap) ส่ง hq: false — ภาพเล็ก และไม่ต้องเก็บรูปทรงละเอียดของทุกสายพันธุ์ไว้ในหน่วยความจำ
    if (!v2) c = v1c(id, c);
    var palK = v2 ? c.pal || PAL_FOR[id] || '' : '', pal = palK ? PAL[palK] : null, exact = !!pal && pal.main === String(c.main).toLowerCase();
    if (v2) initV2();
    var P = PLAN[c.t] || PLAN.theropod, ID = v2 ? IDENT[id] || null : null, quad = !!P.quad, fly = !!P.fly, rnd = seeded(String(id || c.t));
    if (ID) P = Object.assign({}, P, ID); // v2: รูปร่างตามสายพันธุ์จริง
    // ── สี ──
    // DT-188 (Kelvin 1 พ.ย. "ปรับสีไดโนให้เข้มขึ้นตามไอคอน"): สีพาสเทลของไอคอน 2 มิติ พอโดนไฟ+ขอบสว่างแบบ toon ในฉาก 3 มิติจะซีดเกือบขาว
    // → v2 ใช้สีตัว/ลาย/ครีบเข้มและอิ่มขึ้น (ท้องครีมคงเดิม) ให้ภาพที่ออกมาใกล้สีไอคอน
    var dp = v2 ? deep : function (x) { return x; };
    var C = { main: dp(col(c.main)), belly: col(c.belly), accent: dp(col(c.accent)) };
    C.sail = dp(col(c.sail || c.accent)); C.feather = col(c.feathers || c.belly); C.back = shade(C.main, 0.18); C.dark = shade(C.main, 0.3);
    C.pat = mix(C.main, C.accent, 0.8); C.claw = col('#fff6e4'); C.clawTip = col('#d9c4a2'); C.mouth = col('#7d2232'); C.tongue = col('#ff7b92');
    C.nose = shade(C.main, 0.62); C.horn = col('#fff3dc'); C.hornBase = mix(C.belly, col('#e8d2ac'), 0.5);
    var carn = !!P.teeth;
    C.iris = col(carn ? '#ffd25a' : '#a8703f'); C.irisDeep = col(carn ? '#e8701e' : '#5a3218'); C.irisRim = col(carn ? '#6e2a0c' : '#2c170a');
    var W2 = null;
    if (v2) { // สีแบบ v2 (ท้องครีมอุ่น จุดเป็นกลุ่ม ตาม่านตาสี + ตาดำน้ำเงินเข้ม)
      var pc = function (k, f) { return pal && pal[k] ? col(pal[k]) : f; }, pm = function (k, f) { return exact && pal[k] ? (/^(light|dark|spot)$/.test(k) ? deep(col(pal[k])) : col(pal[k])) : f; };
      // จุด: ชุด A/B/D สีอ่อนกว่าตัว · C น้ำตาลเข้ม · E น้ำเงินเข้มกว่าตัว
      var spotF = palK === 'C' ? mix(shade(C.main, 0.35), col('#7a4a2e'), 0.35) : palK === 'E' ? shade(C.main, 0.22) : tint(C.main, 0.4);
      W2 = { light: pm('light', POP ? lift(C.main) : tint(C.main, 0.2)), dark: pm('dark', shade(C.main, 0.22)), belly: C.belly, spot: pm('spot', spotF),
        stripe: pc('stripe', null), pupil: pc('pupil', col('#1d2b4f')), iris: pc('iris', col(carn ? '#d98a3a' : '#3aa7a6')), ink: shade(C.main, 0.55) };
      C.claw = pc('claw', col('#f3e6cc')); C.clawTip = shade(C.claw, 0.14); C.mouth = pc('mouth', col('#e0708a')); C.tongue = col('#ff9fb0'); C.nose = shade(C.main, 0.5);
      if (pal && pal.horn) { C.hornBase = col(pal.horn); C.horn = tint(C.hornBase, 0.45); }
      C.feather = pm('feather', tint(C.feather, 0.1)); C.feather2 = pm('feather2', mix(C.feather, C.main, 0.55));
      C.iris = W2.iris; C.irisDeep = shade(W2.iris, 0.25); C.irisRim = shade(W2.iris, 0.45);
    }
    var skin = v2 ? SK2(C.main, W2.light, W2.dark, C.belly, -0.55) : SK(C.main, C.belly, C.back), accS = SK(C.accent, mix(C.accent, C.belly, 0.45), shade(C.accent, 0.12)), bellyS = SK(C.belly, tint(C.belly, 0.25), C.belly);
    var patS = F('body', C.pat), clawS = GR('body', C.clawTip, C.claw, 'y', -0.5, 0.4), hornS = GR('body', C.hornBase, C.horn, 'y', -0.5, 0.35);
    var featherS = SK(C.feather, tint(C.feather, 0.35), mix(C.feather, C.accent, 0.45)), sailS = GR('body', C.accent, C.sail, 'y', -0.5, 0.3);
    var gloss = buddy || (v2 && POP), scleraS = gloss ? { k: 'eye', f: function (o, ny) { o.copy(col0(BUDDY_INK)).lerp(col0('#3a3446'), sstep(-0.2, -0.95, ny) * 0.6); } } // ref-02: ตาดำล้วน ล่างอมม่วงนิด ๆ
      : { k: 'eye', f: function (o, ny) { o.copy(WHITE).lerp(col0('#d9e2f0'), sstep(0.25, 0.95, ny) * 0.9); } };
    var IA = v2 ? 1.02 : 0.78, sIA = Math.sin(IA); // v2: ม่านตาใหญ่ เหลือตาขาวเป็นขอบบาง
    var irisS = v2 ? { k: 'eye', f: function (o, ny, gx, gy, gz) { var r = Math.sqrt(gx * gx + gz * gz) / sIA; o.copy(C.irisDeep).lerp(tint(C.iris, 0.2), sstep(-0.4, 0.8, gz / sIA)); o.lerp(C.irisRim, sstep(0.86, 0.99, r)); } }
      : { k: 'eye', f: function (o, ny, gx, gy, gz) { var r = Math.sqrt(gx * gx + gz * gz) / Math.sin(0.78); o.copy(C.iris).lerp(C.irisDeep, sstep(-0.6, 0.75, -gz / Math.sin(0.78)) * 0.85); o.lerp(C.irisRim, sstep(0.68, 0.98, r)); } };
    var pupilS = v2 ? { k: 'eye', f: function (o, ny, gx, gy, gz) { o.copy(W2.pupil).lerp(tint(W2.pupil, 0.22), sstep(0.15, 0.7, gz / Math.sin(0.8)) * 0.7); } } : F('eye', col('#1c1520')), shineS = F('eye', WHITE);
    var cheekS = buddy ? { k: 'cheek', f: function (o, ny, gx, gy) { o.copy(col0(BUDDY_CHEEK)).lerp(col0('#fbc4d1'), sstep(0.55, 1, Math.sqrt(gx * gx + gy * gy))); } }
      : { k: 'cheek', f: function (o, ny, gx, gy) { o.copy(col0(v2 ? '#ff7b9c' : '#ff5d86')).lerp(col0('#ffb0c4'), sstep(0.1, 0.95, Math.sqrt(gx * gx + gy * gy))); } };
    var mouthS = F('body', C.mouth), tongueS = SK(C.tongue, shade(C.tongue, 0.15), tint(C.tongue, 0.2)), toothS = F('body', col('#fffdf6')), noseS = F('body', C.nose);

    var root = new T.Group(), pose = grp(root), hips = grp(pose, 0, 0, 0);
    var tw = P.torso[0], th = P.torso[1], tl = P.torso[2];
    var U = { mood: 'fierce', t: 0, legs: [], tail: [], tv: [], cb: null, nextRoar: 2 + Math.random() * 3, roar: 0, hop: 0, nuzzle: 0, nextNuzzle: 3, nextHeart: 0.3, nextPuff: 1, nextStar: 0.5, nextSpark: 0.2,
      pet: 0, walk: 0, stompSide: 0, flee: 0, blink: 0, nextBlink: 2, act: null, nextAct: 2 + Math.random() * 2, burst: 0, ring: -1, warm: 2, lastYaw: 0, ly: 0, lp: 0, lookAt: null,
      p: null, k: c, plan: c.t, quad: quad, fly: fly, v2: v2, show: show, buddy: buddy, sit: 0, idle: 0, teeth: [], smile: null };
    // ── ลำตัว (ท้องอ่อน หลังเข้มในตัว) + ลาย ──
    ell(hips, v2 ? TORSO2(SK2(C.main, W2.light, W2.dark, C.belly, null), C.belly, quad ? [0, -0.92, 0.38] : [0, -0.68, 0.73]) : skin, tw, th, tl);
    ell(hips, bellyS, tw * 0.74, th * 0.66, tl * 0.78, 0, -th * 0.3, tl * 0.08, SPM()); // แผ่นท้องนูนนุ่ม ๆ
    var pat = v2 ? 'v2' : PATTERN[c.t] || 'none';
    var spotS = v2 ? F('body', W2.spot) : null, fea = v2 && c.feathers, fea2S = fea ? SK(C.feather2, tint(C.feather2, 0.3), shade(C.feather2, 0.1)) : null;
    // v2: จุดรวมกลุ่มบนหลัง · ลายขวางที่ท้อง (ชุดสี B) · ไม่มีหนามหลัง (ยึดรูปร่างสายพันธุ์จริง)
    // ขนนก: วงรียาวชี้ไปทิศ (dx, dy, dz) จากฐาน
    var ZV = new T.Vector3(0, 0, 1);
    function plume(parent, spec, x, y, z, dx, dy, dz, len, w) { var d = new T.Vector3(dx, dy, dz).normalize(), o = ellL(parent, spec, w, w * 0.55, len, x + d.x * len * 0.7, y + d.y * len * 0.7, z + d.z * len * 0.7); o.quaternion.setFromUnitVectors(ZV, d); return o; }
    if (v2) for (var bs = 0; bs < 8; bs++) onSurf(hips, spotS, 0, 0, 0, tw, th, tl, Math.PI * (rnd() < 0.5 ? 0.5 : 1.5) + (rnd() - 0.5) * 1.2, 0.3 + rnd() * 0.55, (0.06 + rnd() * 0.05) * (P.spots ? 1.25 : 1), 0.3, 1.15);
    if (v2 && W2.stripe) for (var bb = 0; bb < 4; bb++) onSurf(hips, F('body', W2.stripe), 0, 0, 0, tw, th, tl, 0, 1.35 + bb * 0.24, tw * 0.42, 0.08, 0.1);
    if (pat === 'stripes') for (var si = 0; si < 5; si++) { var zz = tl * (0.5 - si * 0.25), yy = th * Math.sqrt(Math.max(0, 1 - (zz / tl) * (zz / tl))); ellL(hips, patS, tw * (0.55 - si * 0.04), th * 0.16, tl * 0.065, 0, yy * 0.9 + th * 0.012, zz); }
    if (pat === 'spots') for (var sp = 0; sp < (P.spots ? 9 : 7); sp++) onSurf(hips, patS, 0, 0, 0, tw, th, tl, rnd() * Math.PI * 2, 0.22 + rnd() * 0.8, (0.07 + rnd() * 0.06) * (P.spots ? 1.3 : 1), 0.35, 1.2);
    // ── ขา: สะโพกเป็นจุดหมุน → ต้นขา → เข่า → แข้ง → เท้า + นิ้ว + เล็บ ──
    function leg(x, y, z, r1, r2, len, front) {
      var g = grp(hips, x, y, z);
      if (quad) { var up = capY(g, skin, r1, len + r1 * 2); up.position.y = -len * 0.45; }
      else ell(g, skin, r1 * 1.5, len * 0.52, r1 * 1.7, 0, -len * 0.3, r1 * 0.12, SPM()); // ต้นขาอวบแบบตัวการ์ตูน
      var knee = grp(g, 0, -len * 0.9, 0), lo = capY(knee, skin, r2, len + r2 * 1.6); lo.position.y = -len * 0.45;
      var fy = -len * 0.92, i;
      if (quad) {
        ellM(knee, skin, r2 * 1.45, r2 * 0.72, r2 * 1.5, 0, fy, r2 * 0.25);
        for (i = -1; i <= 1; i++) ellL(knee, clawS, r2 * 0.34, r2 * 0.3, r2 * 0.24, i * r2 * 0.78, fy - r2 * 0.22, r2 * 1.42); // เล็บกลมแบบช้าง
      } else {
        ellM(knee, skin, r2 * 1.25, r2 * 0.62, r2 * 1.4, 0, fy, r2 * 0.4);
        for (i = -1; i <= 1; i++) { ellL(knee, skin, r2 * 0.42, r2 * 0.36, r2 * 0.95, i * r2 * 0.66, fy - r2 * 0.16, r2 * 1.45); cone(knee, clawS, r2 * 0.2, r2 * 0.55, i * r2 * 0.66, fy - r2 * 0.18, r2 * 2.45, HALF + 0.25, 0, 1); }
      }
      var o = { g: g, knee: knee, front: !!front, side: x > 0 ? 1 : -1 }; U.legs.push(o); return o;
    }
    var L = P.legs;
    if (quad) {
      var fx = tw * 0.62, ly = -th * 0.45;
      leg(fx, ly, tl * 0.6, L[0], L[1], L[2] * (P.plates ? 0.85 : 1), true); leg(-fx, ly, tl * 0.6, L[0], L[1], L[2] * (P.plates ? 0.85 : 1), true);
      leg(fx, ly, -tl * 0.55, L[0] * 1.1, L[1] * 1.05, L[2], false); leg(-fx, ly, -tl * 0.55, L[0] * 1.1, L[1] * 1.05, L[2], false);
    } else if (fly) {
      leg(tw * 0.5, -th * 0.6, -tl * 0.3, L[0], L[1], L[2]); leg(-tw * 0.5, -th * 0.6, -tl * 0.3, L[0], L[1], L[2]);
    } else {
      leg(tw * 0.62, -th * 0.25, -tl * 0.12, L[0], L[1], L[2]); leg(-tw * 0.62, -th * 0.25, -tl * 0.12, L[0], L[1], L[2]);
    }
    // ── แขนเล็ก (สองขา) + มือ 3 เล็บ + ขนปีก (นักล่าขนนก) ──
    U.arms = [];
    if (P.arms && !quad && !fly) [-1, 1].forEach(function (s) {
      var A = P.arms, a = grp(hips, s * tw * 0.72, -th * 0.05, tl * 0.62), up = capY(a, skin, A * 0.42, A * 1.4); up.position.y = -A * 0.5; up.rotation.x = -0.9;
      ellM(a, skin, A * 0.42, A * 0.4, A * 0.44, 0, -A * 0.75, A * 0.7);
      var ck = P.clawK || 1; // v2 เมกะแรปเตอร์: เล็บมือโค้งใหญ่
      for (var f = -1; f <= 1; f++) { var cr = ck > 1 ? (f ? 0.45 : 0.75) * ck : 1, cl = ck > 1 ? (f ? 0.6 : 1) * ck : 1; cone(a, clawS, A * 0.1 * cr, A * 0.34 * cl, f * A * 0.2, -A * 0.95, A * 0.98, HALF + 0.9, 0, 1); }
      if (c.wings || c.feathers) for (var w = 0; w < 3; w++) { var fe = ellL(a, featherS, A * 0.13, A * (0.75 - w * 0.12), A * (2.1 - w * 0.35), s * A * (0.22 + w * 0.05), -A * (0.1 + w * 0.22), -A * (0.25 + w * 0.15)); fe.rotation.x = -0.45 - w * 0.12; }
      U.arms.push(a);
    });
    // ── ปีก (เทอราโนดอน): เยื่อปีกไล่สี + กระดูกนิ้ว + เล็บที่ข้อปีก กระพือที่ไหล่ ──
    U.wings = [];
    if (fly) [-1, 1].forEach(function (s) {
      var w = grp(hips, s * tw * 0.8, th * 0.2, tl * 0.25), sh = new T.Shape();
      sh.moveTo(0, 0.1); sh.lineTo(2.2, 0.15); sh.quadraticCurveTo(1.5, -0.9, 0.05, -1.15); sh.lineTo(0, 0.1);
      var mg = geo('wing', function () { return new T.ShapeGeometry(sh, 10); });
      var m = part(w, mg, GR('dbl', C.main, C.sail, 'x', 0, 1.9), s, 1, 1); m.rotation.x = HALF; // เยื่อปีกอยู่หลังกระดูกแขน
      var bone = capY(w, accS, 0.035, 2.2); bone.rotation.z = HALF; bone.position.x = s * 1.1;
      cone(w, clawS, 0.03, 0.12, s * 0.62, 0.02, 0.05, 0, -s * 0.8, 1);
      U.wings.push(w);
    });
    // ── หาง: ต่อเป็นข้อ ๆ ส่ายเป็นคลื่นแบบสปริง (ปลายหางตามมาทีหลัง) ──
    var tp = grp(hips, 0, th * 0.12, -tl * 0.82), segN = P.tail[0], segL = P.tail[1], r0 = P.tail[2] * (v2 && !fly ? 1.3 : 1), prev = tp; // v2: โคนหางหนาขึ้น
    tp.rotation.x = quad ? 0.12 : -0.08;
    for (var i = 0; i < segN; i++) {
      var r = r0 * (1 - i / (segN + (v2 ? 0.35 : 0.6))), s0 = capZ(prev, skin, r, segL + r * (POP && v2 ? 3.2 : 2.2)); s0.position.z = -segL / 2; // pop: ข้อต่อหางซ้อนกันมากขึ้น (หางเรียว ไม่เป็นปล้อง)
      if (v2 && i < segN - 1) for (var ts = 0; ts < 2; ts++) ellL(prev, spotS, r * 0.26, r * 0.12, r * 0.32, (ts ? -1 : 1) * r * 0.42, r * 0.78, -segL * (0.25 + ts * 0.35));
      if (pat === 'stripes' && i < segN - 1) ellL(prev, patS, r * 0.75, r * 0.32, segL * 0.12, 0, r * 0.82, -segL * 0.55);
      if (pat === 'spots' && i < 2) ellL(prev, patS, r * 0.32, r * 0.16, r * 0.4, (i ? -1 : 1) * r * 0.35, r * 0.86, -segL * 0.4);
      if (P.plates && i < segN - 1) cone(prev, sailS, r * 0.9, r * 1.6, 0, r * 0.9, -segL * 0.5, 0, 0);
      var nx = grp(prev, 0, 0, -segL); U.tail.push(prev); U.tv.push(0); prev = nx;
    }
    U.tail.push(prev); U.tv.push(0);
    var tipR = r0 * 0.3;
    if (P.plates) [-1, 1].forEach(function (s) { cone(prev, hornS, tipR * 0.6, tipR * 5, s * tipR * 2, tipR, -tipR, 0, -s * 1.2); cone(prev, hornS, tipR * 0.6, tipR * 5, s * tipR * 2, tipR, tipR * 2, 0, -s * 1.2); }); // หางหนาม
    if (P.armor) { ellM(prev, accS, tipR * 3.2, tipR * 2.2, tipR * 2.6, 0, 0, -tipR); [-1, 1].forEach(function (s) { ellL(prev, accS, tipR * 1.4, tipR * 1.2, tipR * 1.4, s * tipR * 2.6, 0, -tipR); }); } // หางตะบอง
    if (fea) for (var tf = -2; tf <= 2; tf++) plume(prev, tf % 2 ? fea2S : featherS, tf * tipR * 0.5, tipR * 0.3, -tipR, tf * 0.32, 0.12, -1, tipR * (5.2 - Math.abs(tf) * 0.7), tipR * 1.1); // v2 พัดหางขนนก
    else if (c.feathers || c.wings) for (var tf = 0; tf < 3; tf++) { var ft = ellL(prev, featherS, tipR * 2.4, tipR * 0.45, tipR * 4.6, (tf - 1) * tipR * 1.4, 0, -tipR * 3); ft.rotation.y = (tf - 1) * 0.35; }
    if (c.t === 'ceratops' && !c.frill) for (var b = 0; b < 5; b++) cone(U.tail[1], accS, 0.022, 0.16 - Math.abs(b - 2) * 0.02, 0, r0 * 0.7, -b * segL * 0.22, 0, 0, 1); // ขนแข็งที่หาง (พซิตตะโคซอรัส)
    // ── หลัง: ใบเรือ / แผ่นกระดูก / เกราะ / ขน ──
    if (P.sail) { var sl = new T.Shape(); sl.moveTo(-1, 0); sl.quadraticCurveTo(-0.6, 1.3, 0, 1.1); sl.quadraticCurveTo(0.6, 1.3, 1, 0); sl.lineTo(-1, 0);
      var sm = part(hips, geo('sail', function () { return new T.ShapeGeometry(sl, 10); }), GR('dbl', C.main, C.sail, 'y', 0, 0.75), tl * 0.9, th * 1.3, 1, 0, th * 0.7, 0); sm.rotation.y = HALF;
      for (var k2 = -2; k2 <= 2; k2++) { var spn = capY(hips, accS, 0.018, th * 1.1); spn.position.set(0, th * 0.7 + th * 0.55 * (1 - Math.abs(k2) / 3), k2 * tl * 0.32); } }
    if (P.plates) for (var q = 0; q < 5; q++) { var z0 = tl * (0.55 - q * 0.28), h0 = th * (0.55 + 0.35 * Math.sin((q + 0.5) / 5 * Math.PI));
      [-1, 1].forEach(function (s) { var pl = part(hips, CONE(), sailS, 0.16, h0, 0.045, s * 0.06, th * 0.82 + h0 * 0.35, z0 + (s > 0 ? 0.08 : -0.06)); pl.rotation.z = -s * 0.15; }); }
    if (P.armor) { for (var a2 = 0; a2 < 14; a2++) { var ang = (a2 % 7) / 6 * Math.PI - HALF, row = Math.floor(a2 / 7); cone(hips, accS, 0.07, 0.14, Math.sin(ang) * tw * 0.8, th * 0.75 * Math.cos(ang) + 0.05, (row ? -0.3 : 0.25) * tl, 0, -Math.sin(ang) * 0.9); }
      for (var a3 = 0; a3 < 10; a3++) onSurf(hips, F('body', shade(C.accent, 0.1)), 0, 0, 0, tw, th, tl, (a3 % 5 - 2) * 0.5, 0.55 + Math.floor(a3 / 5) * 0.4, 0.09, 0.4, 1); // เกล็ดเกราะ
      [-1, 1].forEach(function (s) { for (var z1 = -1; z1 <= 1; z1++) cone(hips, hornS, 0.05, 0.18, s * tw * 0.98, 0, z1 * tl * 0.5, 0, -s * HALF); }); }
    if (c.feathers && !P.sail) for (var f2 = 0; f2 < 6; f2++) { var fz = ellL(hips, featherS, 0.09, 0.07, 0.15, (f2 % 2 ? 0.05 : -0.05), th * 0.9, tl * (0.45 - f2 * 0.2)); fz.rotation.x = -0.3; }
    // ── คอ → หัว ──
    var nk = grp(hips, 0, th * (quad && P.neck[2] < 0 ? 0.1 : 0.35), tl * 0.72), nLen = P.neck[1], nAng = P.neck[2] + (c.tall ? 0.45 : 0);
    nk.rotation.x = -nAng; // เงยขึ้นจากแนวนอน
    var neckM = capZ(nk, skin, P.neck[0], nLen + P.neck[0] * 2); neckM.position.z = nLen / 2;
    if (fea) for (var cf = 0; cf < 9; cf++) { var ca = (cf / 8 - 0.5) * 3.8, nr = P.neck[0]; plume(nk, cf % 2 ? fea2S : featherS, Math.sin(ca) * nr * 0.9, Math.cos(ca) * nr * 0.9, nr * 0.2, Math.sin(ca), Math.cos(ca) * 0.6 - 0.25, -0.75, nr * 1.05, nr * 0.42); } // ปลอกคอขนนุ่ม
    if (pat === 'spots' && nLen > 0.5) for (var ns = 0; ns < 3; ns++) ellL(nk, patS, P.neck[0] * 0.35, P.neck[0] * 0.18, P.neck[0] * 0.5, (ns % 2 ? 1 : -1) * P.neck[0] * 0.3, P.neck[0] * 0.85, nLen * (0.25 + ns * 0.25));
    var hd = grp(nk, 0, 0, nLen);
    var hs = P.head * 0.36 * (v2 && show ? P.showHead || 1.2 : 1) * (v2 && POP ? 1.38 : 1), face = grp(hd); face.rotation.x = nAng * 0.9; // หัวกลับมาแนวนอน · v2 ตัวโชว์: หัวโตขึ้น 20% (ความยาวรวมยังเท่าเดิม)
    ell(face, skin, hs * 1.05, hs * 0.95, hs * 1.05, 0, hs * 0.25, hs * 0.2); // กะโหลก
    [-1, 1].forEach(function (s) { ellM(face, skin, hs * 0.36, hs * 0.3, hs * 0.36, s * hs * 0.55, hs * 0.0, hs * 0.62); }); // แก้มป่อง
    var sn = { jaw: [0.62, 0.42, 0.7], long: [0.36, 0.32, 1.25], beak: [0.45, 0.4, 0.6], duck: [0.62, 0.3, 0.8], round: [0.6, 0.48, 0.6], parrot: [0.5, 0.5, 0.6], pterobeak: [0.25, 0.25, 2.2], longjaw: [0.5, 0.36, 1.0] }[P.snout];
    var snZ = hs * (0.8 + sn[2] * 0.45), rx = hs * sn[0], ry = hs * sn[1], rz = hs * sn[2];
    ell(face, P.snout === 'duck' ? bellyS : skin, rx, ry, rz, 0, hs * 0.02, snZ);
    [-1, 1].forEach(function (s) { ellL(face, noseS, rx * (v2 ? 0.08 : 0.13), ry * (v2 ? 0.07 : 0.12), rz * (v2 ? 0.06 : 0.08), s * rx * 0.34, hs * 0.02 + ry * 0.62, snZ + rz * 0.78); }); // รูจมูก (v2 จุดเล็ก)
    // v2: ฟันอยู่ในกลุ่มของตัวเอง (โชว์เฉพาะตอนดุ/อาละวาด — เชื่องแล้วไม่มีฟันแหลม) · จุดกลุ่มบนหัว · หนามบนหัว
    var teethU = v2 ? grp(face) : face; if (v2) { teethU.userData.noOutline = true; U.teeth.push(teethU); } if (buddy) teethU.visible = false; // ref-02: ไม่มีฟัน
    if (v2) { for (var hsp = 0; hsp < 4; hsp++) onSurf(face, spotS, 0, hs * 0.25, hs * 0.2, hs * 1.05, hs * 0.95, hs * 1.05, Math.PI + (rnd() - 0.5) * 1.6, 0.22 + rnd() * 0.42, hs * (0.06 + rnd() * 0.04), 0.3, 1);
    }
    if (P.snout === 'beak' || P.snout === 'parrot') cone(face, hornS, hs * 0.22, hs * 0.5, 0, -hs * 0.05, hs * (1.2 + sn[2] * 0.45), HALF + (P.snout === 'parrot' ? 0.6 : 0.2), 0);
    if (P.snout === 'pterobeak') cone(face, GR('body', C.accent, tint(C.accent, 0.35), 'y', -0.5, 0.5), hs * 0.24, hs * 1.6, 0, 0, hs * 2.6, HALF, 0);
    if (P.teeth && !buddy) for (var tt = 0; tt < 4; tt++) [-1, 1].forEach(function (s) { var zt = snZ + rz * (0.62 - tt * 0.3), xt = rx * 0.72 * Math.sqrt(Math.max(0.05, 1 - Math.pow((zt - snZ) / rz, 2))); cone(teethU, toothS, hs * (v2 ? 0.035 : 0.045), hs * (v2 ? 0.09 : 0.13), s * xt, hs * 0.02 - ry * 0.62, zt, Math.PI, 0, 1); });
    // ขากรรไกรล่าง (อ้าปากคำราม/ยิ้ม/หาว) + ปากด้านใน + ลิ้น + ฟันล่าง
    var jaw = grp(face, 0, -hs * 0.2, hs * 0.35), jz = hs * (0.45 + sn[2] * 0.45);
    ell(jaw, skin, rx * 0.9, ry * 0.45, rz * 0.9, 0, -hs * 0.08, jz, SPM());
    ellM(jaw, mouthS, rx * 0.72, hs * 0.07, rz * 0.72, 0, -hs * 0.02, jz);
    ellM(jaw, tongueS, rx * 0.42, hs * 0.06, rz * 0.5, 0, hs * 0.01, jz + rz * 0.12);
    var teethL = v2 ? grp(jaw) : jaw; if (v2) { teethL.userData.noOutline = true; U.teeth.push(teethL); }
    if (P.teeth && !buddy) for (var lt = 0; lt < 2; lt++) [-1, 1].forEach(function (s) { cone(teethL, toothS, hs * (v2 ? 0.03 : 0.04), hs * (v2 ? 0.07 : 0.1), s * rx * 0.55, hs * 0.02, jz + rz * (0.45 - lt * 0.35), 0, 0, 1); });
    if (buddy) { // ref-02: ปาก ω สีเข้ม ที่ปลายปาก
      var sm = new T.Mesh(OMEGA(), MAT2.ink); sm.scale.set(rx * 0.17, ry * 0.2, hs * 0.2); sm.rotation.z = Math.PI; sm.position.set(0, hs * 0.02 - ry * 0.2, snZ + rz * 0.93); sm.visible = false; sm.userData.noOutline = true; face.add(sm); U.smile = sm; }
    else if (v2) { // ยิ้มปิดปาก (เชื่อง/ฝึก): เส้นโค้ง ∪ ที่ปลายปาก
      var sm = new T.Mesh(LASH(), MAT2.smile); sm.scale.set(rx * 0.5, ry * 0.42, hs * 0.5); sm.rotation.z = Math.PI; sm.position.set(0, hs * 0.02 - ry * 0.18, snZ + rz * 0.93); sm.visible = false; sm.userData.noOutline = true; face.add(sm); U.smile = sm; }
    // ตา: ตาขาว · ม่านตา+รูม่านตา+ประกาย (ขยาย/หดได้) · เปลือกตาบน+ขนตา (กะพริบ ปรือ ดุ) · ตายิ้ม ^^ · คิ้ว
    U.eyes = [];
    [-1, 1].forEach(function (s) {
      var e = grp(face, s * hs * (v2 ? 0.64 : 0.6), hs * (v2 ? 0.4 : 0.5), hs * (v2 ? 0.98 : 0.95)); e.rotation.y = s * (v2 ? 0.34 : 0.3); // v2: ตาต่ำลง ห่างกันขึ้น
      // พิกัดตา: ทรงรีของลูกตาเป็นทรงกลมหนึ่งหน่วย → เปลือกตาหมุนแล้วยังแนบลูกตาพอดีทุกมุม
      var es = grp(e); if (v2) es.scale.set(hs * (POP ? 0.44 : 0.4), hs * (POP ? 0.56 : 0.5), hs * 0.24); else es.scale.set(hs * 0.36, hs * 0.42, hs * 0.22); // v2: ตาโตขึ้น วงรีแนวตั้ง
      ell(es, scleraS, 1, 1, 1, 0, 0, 0, SPM());
      var look = grp(es, 0, -0.07, 0); look.userData.noOutline = true;
      // ม่านตา รูม่านตา ประกาย = แผ่นโค้งแนบผิวลูกตาพอดี (ไม่ทะลุเปลือกตาไม่ว่าจะหลับ/ลืมแค่ไหน)
      if (gloss) { // ref-02: ลูกตาดำล้วน (scleraS) + ประกายใหญ่บนซ้าย + จุดเล็กล่างขวา
        decal(look, shineS, 0.42, 1.03, 0.3, 0.34); decal(look, shineS, 0.16, 1.03, -0.34, -0.38); decal(look, shineS, 0.07, 1.03, -0.12, 0.5); decal(look, F('eye', col0('#4b4669')), 0.4, 1.01, 0.04, -0.64); decal(look, scleraS, 0.46, 1.016, 0.02, -0.47); // + ประกายจิ๋ว + แสงสะท้อนล่างเป็นเสี้ยวอมม่วง (ตาดูลึก)
      } else if (v2) { // ขอบขาวบาง → วงม่านตาสี → ตาดำน้ำเงินเข้มใหญ่ → ประกายใหญ่บน + เล็กล่างฝั่งตรงข้าม
        decal(look, irisS, IA, 1.02, 0, 0); decal(look, pupilS, 0.8, 1.032, 0, -0.03);
        decal(look, shineS, 0.3, 1.045, 0.3, 0.36); decal(look, shineS, 0.17, 1.045, -0.34, -0.36); if (hq) decal(look, shineS, 0.07, 1.045, -0.1, 0.52); // HQ: + ประกายจิ๋ว
      } else {
        decal(look, irisS, 0.78, 1.02, 0, 0); decal(look, pupilS, 0.42, 1.032, 0, -0.04);
        decal(look, shineS, 0.21, 1.045, 0.24, 0.3); decal(look, shineS, 0.1, 1.045, -0.26, -0.28);
      }
      var lid = grp(es); part(lid, HEM(), skin, 1.1, 1.1, 1.1);
      var rr = Math.sin(LIDT) * 1.115, lash = part(lid, LASH(), F('body', col('#2b1f27')), rr, rr, 1, 0, Math.cos(LIDT) * 1.1, 0); lash.rotation.x = HALF; // ขนตา = ขอบเปลือกตา
      var arc = new T.Mesh(SMILE(), MAT.ink); arc.scale.set(hs * 0.22, hs * 0.2, hs * 0.12); arc.position.set(0, -hs * 0.06, hs * 0.27); arc.visible = false; arc.userData.noOutline = true; e.add(arc);
      var brow = new T.Mesh(SPM(), MAT.ink); brow.scale.set(hs * 0.28, hs * 0.06, hs * 0.07); brow.position.set(s * hs * 0.6, hs * 1.0, hs * 0.78); brow.rotation.y = s * 0.3; brow.userData.noOutline = true; face.add(brow);
      U.eyes.push({ e: e, look: look, lid: lid, arc: arc, brow: brow, s: s });
    });
    var cheeks = grp(face);
    [-1, 1].forEach(function (s) { var ch = buddy ? ellM(cheeks, cheekS, hs * 0.31, hs * 0.19, hs * 0.05, s * hs * 0.78, -hs * 0.06, hs * 0.98) : v2 ? ellM(cheeks, cheekS, hs * 0.24, hs * 0.14, hs * 0.05, s * hs * 0.78, hs * 0.0, hs * 0.98) : ellM(cheeks, cheekS, hs * 0.2, hs * 0.12, hs * 0.05, s * hs * 0.74, hs * 0.1, hs * 0.97); ch.rotation.y = s * 0.7; });
    if (hq || buddy) [-1, 1].forEach(function (s) { // HQ + หน้าคู่หู/ไอคอน: ขีดแก้ม 3 เส้นบนแก้มชมพู (วาดหลังแก้ม → อยู่บนแก้ม · จางตามแก้ม)
      var a = s * 0.7, nx = Math.sin(a), nz = Math.cos(a), ck = buddy ? 1 : 0.78, cy = buddy ? -0.06 : 0;
      for (var hl = -1; hl <= 1; hl++) { var hm = ellL(cheeks, F('cheek', col0('#e8668a')), hs * 0.016 * ck, hs * 0.062 * ck, hs * 0.012, s * hs * 0.78 + nx * hs * 0.052 + Math.cos(a) * hs * 0.11 * ck * hl, hs * cy, hs * 0.98 + nz * hs * 0.052 - Math.sin(a) * hs * 0.11 * ck * hl); hm.rotation.set(0, a, -s * 0.45); }
    });
    // ของบนหัว: หงอน เขา แผงคอ โดม ท่อ ขน
    if (c.crest && c.t !== 'ornithopod') ellM(face, accS, hs * 0.12, hs * 0.45, hs * 0.7, 0, hs * 1.05, hs * 0.3);
    if (c.crest && c.t === 'ornithopod') ellM(face, accS, hs * 0.14, hs * 0.6, hs * 0.5, 0, hs * 1.0, -hs * 0.1);
    if (c.crest2) [-1, 1].forEach(function (s) { var cc = ellM(face, GR('body', C.accent, tint(C.accent, 0.3), 'y', -0.4, 0.9), hs * 0.08, hs * 0.5, hs * 0.75, s * hs * 0.28, hs * 1.0, hs * 0.5); cc.rotation.z = s * 0.25; });
    if (c.horn) cone(face, hornS, hs * 0.13, hs * 0.35, 0, hs * 0.55, hs * 1.15, -0.3, 0);
    if (c.horn2) [-1, 1].forEach(function (s) { cone(face, hornS, hs * 0.12, hs * 0.4, s * hs * 0.55, hs * 1.08, hs * 0.35, 0, -s * 0.7); });
    if (c.tube) { var tb = capZ(face, GR('body', C.accent, tint(C.accent, 0.25), 'y', -1.6, 1.6), hs * 0.16, hs * 2.0); tb.position.set(0, hs * 1.0, -hs * 0.6); tb.rotation.x = HALF - 0.55; }
    if (P.dome) { ell(face, GR('body', C.accent, tint(C.accent, 0.3), 'y', 0, 1), hs * 0.95, hs * 0.72, hs * 0.95, 0, hs * 0.85, hs * 0.05, SPM()); for (var d2 = 0; d2 < 6; d2++) { var an = d2 / 5 * Math.PI - HALF; cone(face, hornS, hs * 0.08, hs * 0.2, Math.sin(an) * hs * 0.9, hs * 0.5, -Math.cos(an) * hs * 0.6 - hs * 0.2, -0.8 * Math.cos(an), -Math.sin(an) * 0.8, 1); } }
    if (P.frill || c.frill) { var fr = part(face, CYL(), { k: 'body', f: function (o, ny, gx, gy, gz) { o.copy(C.accent).lerp(C.sail, sstep(0.45, 0.98, Math.sqrt(gx * gx + gz * gz)) * 0.6); } }, hs * (c.frill ? 1.6 : 0.9), hs * 0.12, hs * (c.frill ? 1.4 : 0.8), 0, hs * 0.85, -hs * 0.8); fr.rotation.x = HALF - 0.55;
      var knobS = v2 && pal && pal.knob ? F('body', col(pal.knob)) : bellyS, nK = v2 ? 9 : 7; // v2 ชุด D: ปุ่มน้ำตาลอ่อนรอบระบายคอ
      for (var fk = 0; fk < nK; fk++) { var fa = fk / (nK - 1) * Math.PI; ellL(face, knobS, hs * (v2 ? 0.13 : 0.11), hs * (v2 ? 0.13 : 0.11), hs * 0.08, Math.cos(fa) * hs * (c.frill ? 1.5 : 0.85), hs * 0.85 + Math.sin(fa) * hs * (c.frill ? 1.2 : 0.7), -hs * 0.9 - Math.sin(fa) * hs * 0.65); }
      if (c.frill) for (var fs = 0; fs < 4; fs++) { var fb = (fs + 0.5) / 4 * Math.PI; ellL(face, F('body', tint(C.sail, 0.25)), hs * 0.16, hs * 0.16, hs * 0.04, Math.cos(fb) * hs * 0.85, hs * 0.85 + Math.sin(fb) * hs * 0.7, -hs * 0.86 - Math.sin(fb) * hs * 0.38); } }
    if (c.horns && v2) { // v2 ชุด D: เขายาวโค้งไปข้างหน้าสีครีม มีวงลาย 3–4 วง
      var ringC = pal && pal.hornRing ? col(pal.hornRing) : shade(C.hornBase, 0.2), ringS = { k: 'body', f: function (o, ny, gx, gy) { o.copy(C.hornBase).lerp(C.horn, sstep(-0.5, 0.4, gy)); var b = Math.pow(Math.max(0, Math.cos((gy + 0.5) * Math.PI * 7)), 6) * (1 - sstep(0.05, 0.3, gy)); o.lerp(ringC, b * 0.85); } };
      var hornG = geo('hornv2', function () { return new T.ConeGeometry(1, 1, nq(12), 8); });
      [-1, 1].forEach(function (s) { var h1 = part(face, hornG, ringS, hs * 0.15, hs * 1.3, hs * 0.15, s * hs * 0.5, hs * 1.28, hs * 0.95); h1.rotation.set(1.05, 0, -s * 0.18); });
      var h2 = part(face, hornG, ringS, hs * 0.12, hs * 0.42, hs * 0.12, 0, hs * 0.45, hs * 1.55); h2.rotation.set(0.6, 0, 0); }
    else if (c.horns) { [-1, 1].forEach(function (s) { cone(face, hornS, hs * 0.14, hs * 1.0, s * hs * 0.5, hs * 1.15, hs * 0.85, 0.9, -s * 0.2); }); cone(face, hornS, hs * 0.12, hs * 0.45, 0, hs * 0.45, hs * 1.55, 0.5, 0); }
    if (P.snout === 'pterobeak' || c.t === 'ptero') ellM(face, accS, hs * 0.1, hs * 0.35, hs * 1.2, 0, hs * 0.7, -hs * 0.9);
    if (P.armor) [-1, 1].forEach(function (s) { cone(face, hornS, hs * 0.12, hs * 0.3, s * hs * 0.85, hs * 0.55, -hs * 0.1, 0, -s * 1.2); });
    if (fea && c.t !== 'ptero') [[0, 1.12, 0.05, 0.36], [0.16, 1.05, -0.15, 0.3], [-0.16, 1.05, -0.15, 0.3], [0, 1.0, -0.42, 0.34], [0.2, 0.88, -0.5, 0.24], [-0.2, 0.88, -0.5, 0.24]].forEach(function (q, k) { plume(face, k % 3 === 1 ? fea2S : featherS, q[0] * hs, q[1] * hs, q[2] * hs, q[0] * 0.6, 0.35, -1, q[3] * hs * 1.3, hs * 0.11); }); // v2 หงอนขนชี้ไปหลัง
    else if (c.feathers && c.t !== 'ptero') for (var hf = 0; hf < 3; hf++) { var hq = ellL(face, featherS, hs * 0.12, hs * 0.3, hs * 0.3, (hf - 1) * hs * 0.14, hs * 1.08, -hs * (0.3 + Math.abs(hf - 1) * 0.08)); hq.rotation.x = -0.5; hq.rotation.z = (hf - 1) * 0.4; }

    // ── รวมชิ้นส่วน (แคชต่อสายพันธุ์) ──
    var cheekMat = MAT.cheek.clone(); cheekMat.opacity = 0;
    bake(pose, String(id || c.t) + '|' + c.t + (v2 ? '|v2' + palK + (show ? 's' : '') + (buddy ? 'b' : '') : '') + (HQ > 1 ? '|h' + HQ : ''), { body: hq ? MAT3.body : v2 ? MAT2.body : MAT.body, dbl: hq ? MAT3.dbl : v2 ? MAT2.dbl : MAT.dbl, eye: MAT.eye, cheek: cheekMat });
    // เงาใต้ตัว
    var shadow = new T.Mesh(geo('d', function () { return new T.CircleGeometry(1, 28); }), hq ? MAT3.shadow : MAT.shadow); shadow.userData.noOutline = true;
    shadow.rotation.x = -HALF; root.add(shadow);

    // ย่อขยายเป็นเมตรจริง: ความยาวจากจมูกถึงปลายหาง (กล่องรอบตัว) = lengthM · เทอราโนดอนวัดจากปลายปีก
    root.updateMatrixWorld(true);
    var box = new T.Box3().setFromObject(pose), size = box.getSize(new T.Vector3());
    var span = fly ? Math.max(size.x, size.z) : size.z, len = lengthM && lengthM > 0 ? lengthM : 3, k = len / span;
    pose.position.y = -box.min.y + (fly ? size.y * 0.9 : 0); // เท้าแตะพื้น (เทอราโนดอนบินลอยอยู่เหนือพื้น)
    pose.position.z = -(box.min.z + box.max.z) / 2; // ตำแหน่งตรงกลางตัว
    shadow.scale.set(Math.max(size.x, tw * 2) * (hq ? 0.78 : 0.62), Math.max(size.z, 0.5) * (hq ? 0.62 : 0.5), 1); shadow.position.z = 0; // คู่หู: เงาไล่สีจางขอบ จึงกว้างขึ้นนิดหนึ่ง
    root.scale.setScalar(k);
    U.snoutTip = 0.8 + sn[2] * 0.9; U.k = k; U.size = { x: size.x * k, y: size.y * k, z: size.z * k }; U.len = len; U.baseY = pose.position.y; U.hs = hs; U.unit = Math.max(tw, th);
    U.box = { x: size.x / 2, y: size.y + (fly ? size.y * 0.9 : 0), z: size.z / 2 }; // กล่องรอบตัวในหน่วยโมเดล (วางประกายวิบวับ)
    U.parts = { pose: pose, hips: hips, nk: nk, hd: hd, face: face, jaw: jaw, shadow: shadow, cheeks: cheeks };
    U.cheekMat = cheekMat; cheeks.visible = false;
    U.rest = { nk: nk.rotation.x, tail: tp.rotation.x, hipsY: hips.position.y };
    U.p = { crouch: 0, pitch: 0, headPitch: 0, tilt: 0, lid: -0.72, ang: 0, pupil: 1, slit: 1, brow: 1, browUp: 0, cheek: 0, tailAmp: 0.3, tailFreq: 2, jaw: 0.05, breath: 0.02, look: 0.5 };
    U.tg = {};
    // ตำแหน่งหัวตอนยืนตรง (ใช้หันหน้ามองกล้อง)
    root.updateMatrixWorld(true); U.headRest = root.worldToLocal(face.localToWorld(new T.Vector3(0, hs * 0.3, hs * 0.6)));
    // เส้นขอบหมึกสีเข้มของตัวเอง (world3d.js ซ่อนเมื่อตัวเล็กบนจอ)
    // v2: เส้นบางลง สีเข้มของตัวเอง (ทุกชุด รวมหน้าคู่หู — เส้นดำหนาของ ref-02 ไม่ได้อยู่ในการตัดสินใจ)
    U.outlined = window.Toon && Toon.outline ? Toon.outline(pose, v2 ? { px: POP ? 1.8 : 1.15, color: '#' + (POP ? shade(C.main, 0.66) : W2.ink).getHexString() } : { px: 1.7, color: '#' + shade(C.main, 0.78).getHexString() }) : 0;
    U.th = th; U.legLen = L[2]; U.column = !!P.column;
    fxInit(root, U);
    root.traverse(function (o) { o.frustumCulled = false; });
    root.userData = U;
    return root;
  }
  function col0(h) { return GEO['c' + h] || (GEO['c' + h] = new T.Color(h)); }

  // ── เอฟเฟกต์: หัวใจฟรุ้งฟริ้ง · ประกายวิบวับ (เรืองแสง) · วงรุ้งตอนเชื่อง · ฝุ่น · ไอโมโห — InstancedMesh ชุดละ 1 การวาด ──
  function heartGeo() {
    return geo('heart', function () {
      var hsph = new T.Shape(); hsph.moveTo(0, -0.6); hsph.bezierCurveTo(-1.1, 0.1, -0.6, 1, 0, 0.45); hsph.bezierCurveTo(0.6, 1, 1.1, 0.1, 0, -0.6);
      var body = new T.ExtrudeGeometry(hsph, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.08, bevelSegments: 2, curveSegments: 10 }); body.center();
      var rim = new T.ExtrudeGeometry(hsph, { depth: 0.06, bevelEnabled: false, curveSegments: 10 }); rim.center();
      var g = new T.Group(), list = [];
      list.push(part(g, body, GR('eye', col('#ff2d6f'), col('#ff9cc6'), 'y', -0.75, 0.75), 1, 1, 1));
      list.push(part(g, rim, F('eye', col('#c8104f')), 1.17, 1.17, 1, 0, 0.012, 0));
      [-1, 1].forEach(function (s) { var sh = part(g, SPL(), F('eye', WHITE), 0.17, 0.11, 0.035, -0.36, 0.3, s * 0.255); sh.rotation.z = 0.55; list.push(sh); list.push(part(g, SPL(), F('eye', col('#ffe3f0')), 0.06, 0.06, 0.03, -0.1, 0.5, s * 0.25)); });
      g.updateMatrixWorld(true);
      return mergeList(list, new T.Matrix4());
    });
  }
  function sparkGeo() { // ดาว 4 แฉก 3 ระนาบไขว้กัน (เห็นได้ทุกมุม) กลางสว่าง ปลายจาง
    return geo('spark', function () {
      var pos = [], cl = [], idx = [], planes = [[0, 1, 2], [2, 1, 0], [0, 2, 1]];
      planes.forEach(function (pl) {
        var base = pos.length / 3; pos.push(0, 0, 0); cl.push(1, 1, 1);
        for (var j = 0; j < 8; j++) { var a = j / 8 * Math.PI * 2, r = j % 2 ? 0.3 : 1, v = [0, 0, 0]; v[pl[0]] = Math.cos(a) * r; v[pl[1]] = Math.sin(a) * r; pos.push(v[0], v[1], v[2]); var w = j % 2 ? 0.92 : 0.8; cl.push(w, w, w); }
        for (j = 0; j < 8; j++) idx.push(base, base + 1 + j, base + 1 + (j + 1) % 8);
      });
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(cl, 3)); g.setIndex(idx); g.computeBoundingSphere(); return g;
    });
  }
  function ringGeo() { // วงรุ้งพาสเทล
    return geo('ring', function () {
      var g = new T.RingGeometry(0.78, 1, 56, 1), P = g.attributes.position, cl = new Float32Array(P.count * 3), c = new T.Color();
      for (var i = 0; i < P.count; i++) { var a = Math.atan2(P.getY(i), P.getX(i)); c.setHSL((a / (Math.PI * 2) + 1) % 1, 0.9, 0.66); cl[i * 3] = c.r; cl[i * 3 + 1] = c.g; cl[i * 3 + 2] = c.b; }
      g.setAttribute('color', new T.BufferAttribute(cl, 3)); return g;
    });
  }
  function pool(root, g, m, n, colored) {
    var im = new T.InstancedMesh(g, m, n); im.count = 0; im.userData.noOutline = true;
    if (colored) for (var i = 0; i < n; i++) im.setColorAt(i, WHITE); // ให้ shader มีสีต่อชิ้นตั้งแต่แรก (ไม่คอมไพล์ใหม่กลางเกม)
    root.add(im);
    var ps = []; for (i = 0; i < n; i++) ps.push({ on: false, t: 0, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1, ph: 0, r: 1, g: 1, b: 1 });
    return { im: im, ps: ps };
  }
  function fxInit(root, U) {
    U.fx = { heart: pool(root, heartGeo(), MAT.heart, 10), spark: pool(root, sparkGeo(), MAT.spark, 36, true), dust: pool(root, SPL(), MAT.dust, 10), puff: pool(root, SPL(), MAT.puff, 6) };
    var ringM = MAT.ring.clone(); ringM.opacity = 0;
    var ring = new T.Mesh(ringGeo(), ringM); ring.rotation.x = -HALF; ring.position.y = 0.02; ring.visible = false; ring.userData.noOutline = true; root.add(ring);
    U.ringMesh = ring;
  }
  function emitP(pl, x, y, z, vx, vy, vz, life, s) {
    for (var i = 0; i < pl.ps.length; i++) { var f = pl.ps[i]; if (!f.on) { f.on = true; f.t = 0; f.life = life; f.x = x; f.y = y; f.z = z; f.vx = vx; f.vy = vy; f.vz = vz; f.s = s; f.ph = Math.random() * 6.283; f.r = f.g = f.b = 1; return f; } }
    return null;
  }
  var SPARK_COL = [[1, 0.84, 0.25], [1, 0.4, 0.72], [0.3, 0.84, 1], [0.72, 0.5, 1], [1, 0.84, 0.25], [1, 1, 1]]; // ทอง ชมพู ฟ้า ม่วง (ขาวบ้าง)
  function sparkAt(U, x, y, z, s, kind) {
    var u = U.unit, a = Math.random() * 6.283, sp = kind === 'burst' ? u * (1.1 + Math.random() * 0.9) : u * 0.18;
    var f = emitP(U.fx.spark, x, y, z, Math.cos(a) * sp, (kind === 'burst' ? 0.5 : 0.35) * u + Math.random() * u * 0.3, Math.sin(a) * sp, kind === 'calm' || kind === 'aura' ? 1.6 : 0.7 + Math.random() * 0.5, s);
    if (!f) return;
    var k = kind === 'calm' ? SPARK_COL[2] : kind === 'aura' && U.aura ? U.aura.rgb : SPARK_COL[(Math.random() * SPARK_COL.length) | 0]; f.r = k[0]; f.g = k[1]; f.b = k[2];
  }
  function sparkAround(U, kind) { var B = U.box; sparkAt(U, (Math.random() - 0.5) * B.x * 2.3, B.y * (0.35 + Math.random() * 0.85), (Math.random() - 0.5) * B.z * 2.1, U.hs * (0.2 + Math.random() * 0.14), kind); }
  // ตำแหน่งหัวในพิกัดของ root (วางหัวใจ/ไอโมโห) — ใช้เวกเตอร์ชุดเดิม ไม่สร้างใหม่
  function headPos(U, y, z, out) {
    var o = out || V.a; U.parts.face.updateWorldMatrix(true, false); o.set(0, U.hs * (y == null ? 1.3 : y), U.hs * (z == null ? 0.6 : z)); U.parts.face.localToWorld(o);
    var root = U.parts.pose.parent; root.updateWorldMatrix(true, false); return root.worldToLocal(o);
  }
  function spawnHeart(U, spread) {
    var h = headPos(U), u = U.unit, sx = spread ? (Math.random() - 0.5) * u * 2.4 : (Math.random() - 0.5) * U.hs * 0.8;
    emitP(U.fx.heart, h.x + sx * 0.3, h.y, h.z, sx * (spread ? 0.8 : 0.2), u * (0.85 + Math.random() * 0.3), (spread ? (Math.random() - 0.3) * u * 0.6 : 0), spread ? 1.5 : 1.75, U.hs * (0.3 + Math.random() * 0.1));
    emit(U, 'heart');
  }
  function spawnPuff(U) { var h = headPos(U, 0.15, U.snoutTip), u = U.unit; for (var i = 0; i < 2; i++) emitP(U.fx.puff, h.x + (i ? 1 : -1) * U.hs * 0.12, h.y, h.z, (i ? 1 : -1) * u * 0.1, u * 0.24, u * 0.8, 0.7, U.hs * 0.11); } // ไอโมโหพ่นจากจมูก
  function spawnDust(U, side) {
    var l = null; for (var j = 0; j < U.legs.length; j++) { var x = U.legs[j]; if ((U.quad ? x.front : true) && (x.side > 0 ? 1 : 0) === side) { l = x; break; } } if (!l) return;
    var at = V.b; l.knee.updateWorldMatrix(true, false); l.knee.getWorldPosition(at); var root = U.parts.pose.parent; root.updateWorldMatrix(true, false); root.worldToLocal(at); at.y = 0.05;
    for (var i = 0; i < 3; i++) emitP(U.fx.dust, at.x + (Math.random() - 0.5) * U.unit * 0.3, at.y, at.z, (Math.random() - 0.5) * U.unit * 1.2, U.unit * 0.5, (Math.random() - 0.5) * U.unit * 1.2, 0.7, U.unit * 0.18);
  }
  // เชื่องแล้ว / ลูบหัว: วงรุ้ง + หัวใจพรั่งพรู + ประกายกระจาย
  function burst(U, big) {
    U.ring = 0; U.ringMesh.visible = true;
    var h = headPos(U, 1.0, 0.6, V.b), n = big ? 5 : 3, i;
    for (i = 0; i < n; i++) spawnHeart(U, true);
    for (i = 0; i < (big ? 16 : 9); i++) sparkAt(U, h.x, h.y, h.z, U.hs * (0.28 + Math.random() * 0.16), 'burst');
    emit(U, 'sparkle');
  }
  var backOut = function (x) { var s = 1.9; x -= 1; return x * x * ((s + 1) * x + s) + 1; };
  function stepPool(U, pl, dt, kind) {
    var im = pl.im, n = 0, M = V.m, q = V.q, e = V.e, s = V.s, p = V.p, c = V.c;
    for (var i = 0; i < pl.ps.length; i++) {
      var f = pl.ps[i]; if (!f.on) continue;
      f.t += dt; var a = f.t / f.life;
      if (a >= 1) { f.on = false; if (kind === 'heart') { for (var j = 0; j < 3; j++) sparkAt(U, f.x, f.y, f.z, f.s * 0.45, 'pop'); } continue; } // หัวใจแตกเป็นประกาย
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      var sc = f.s, rx = 0, ry = 0, rz = 0, ox = 0;
      if (kind === 'heart') {
        f.vx *= 1 - dt * 1.5; f.vz *= 1 - dt * 1.5;
        sc *= a < 0.2 ? backOut(a / 0.2) : a > 0.84 ? 1 + (a - 0.84) / 0.16 * 0.4 : 1 + Math.sin(f.t * 9 + f.ph) * 0.06; // โผล่เด้ง · เต้นตุบ ๆ · ป่องก่อนแตก
        ox = Math.sin(f.t * 4.5 + f.ph) * f.s * 0.45; ry = Math.sin(f.t * 2.4 + f.ph) * 0.8; rz = Math.sin(f.t * 3.6 + f.ph) * 0.25;
      } else if (kind === 'spark') {
        f.vx *= 1 - dt * 2.5; f.vz *= 1 - dt * 2.5; f.vy *= 1 - dt * 1.2;
        var tw = Math.sin(a * Math.PI) * (0.72 + 0.28 * Math.sin(f.t * 24 + f.ph)); // ระยิบระยับ (ขยาย-หด)
        sc *= tw; rz = f.ph + f.t * 3; ry = f.ph * 0.7 + f.t * 1.5;
        im.setColorAt(n, c.setRGB(f.r, f.g, f.b));
      } else sc *= (0.6 + a * 1.5) * (1 - a * a * a); // ฝุ่น / ไอ ฟูแล้วหาย
      e.set(rx, ry, rz); q.setFromEuler(e); s.set(sc, sc, sc); p.set(f.x + ox, f.y, f.z); M.compose(p, q, s); im.setMatrixAt(n, M); n++;
    }
    im.count = n; im.visible = n > 0 || U.warm > 0;
    if (n) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  }
  function stepFx(U, dt) {
    var F2 = U.fx; stepPool(U, F2.heart, dt, 'heart'); stepPool(U, F2.spark, dt, 'spark'); stepPool(U, F2.dust, dt, 'dust'); stepPool(U, F2.puff, dt, 'puff');
    var R = U.ringMesh;
    if (U.ring >= 0) { U.ring += dt; var a = U.ring / 0.95; if (a >= 1) { U.ring = -1; R.visible = false; } else { var rr = Math.max(U.box.x, U.box.z) * (0.35 + 1.25 * (1 - Math.pow(1 - a, 3))); R.scale.set(rr, rr, rr); R.material.opacity = 0.95 * (1 - a); R.visible = true; } }
    else R.visible = U.warm > 0;
  }

  function setMood(obj, m) {
    var U = obj.userData; if (!MOODS[m] || U.mood === m) return;
    var was = U.mood, aged = U.t > 0.6; U.mood = m; U.t = 0; U.act = null; U.nextAct = 1.5 + Math.random() * 2;
    if (m === 'tame') { U.nextHeart = 0; U.hop = 0; if (aged && was !== 'tame') U.burst = 1; } // เพิ่งเชื่อง (ไม่ใช่ตัวที่สร้างมาเชื่องอยู่แล้ว) = วงรุ้ง + หัวใจพรั่งพรู
    if (m === 'fierce') U.nextRoar = 1.2;
  }
  // ขี่ (Kelvin 29 ต.ค. "มีให้เลือกเดินข้างและขี่ไดโนเสาร์"): จุดนั่ง = ผิวหลังเหนือสะโพก หาครั้งเดียวด้วยลำแสงยิงลงสองข้างแนวกลางหลัง
  // (เลี่ยงใบเรือ/แผ่นหลังบาง ๆ ที่แนวกลาง) · คืนพิกัดในกรอบของ hips (คนขี่เป็นลูกของ hips → กระโดด นั่ง หมุนไปด้วยกัน) + ความสูงหลังเป็นเมตรจริง
  function seat(obj) {
    var U = obj.userData; if (U.seat) return U.seat;
    var hips = U.parts.hips, pose = U.parts.pose, rc = new T.Raycaster(), down = new T.Vector3(0, -1, 0), best = null;
    obj.updateMatrixWorld(true);
    [-0.3, 0.3].forEach(function (sx) {
      var o = hips.localToWorld(new T.Vector3(0, 0, 0)), side = obj.localToWorld(new T.Vector3(sx * U.box.x, 0, 0)).sub(obj.localToWorld(new T.Vector3(0, 0, 0)));
      o.add(side); o.y += 1e4; rc.set(o, down);
      var h = rc.intersectObject(pose, true).filter(function (x) { return x.object.isMesh && !x.object.isInstancedMesh && !x.object.userData.isOutline && !x.object.userData.noOutline; })[0];
      if (h && (!best || h.point.y > best.y)) best = h.point.clone();
    });
    if (!best) { best = hips.localToWorld(new T.Vector3(0, 0, 0)); }
    var inHips = hips.worldToLocal(best.clone()); inHips.x = 0; // นั่งแนวกลางหลัง
    var inRoot = obj.worldToLocal(hips.localToWorld(inHips.clone()));
    U.seat = { at: inHips, z: inRoot.z, h: inRoot.y * (U.k || 1) };
    return U.seat;
  }
  function on(obj, fn) { obj.userData.cb = fn; }
  function emit(U, ev) { if (U.cb) try { U.cb(ev); } catch (e) {} }

  // เป้าหมายท่าทางของแต่ละอารมณ์ (ค่อย ๆ เปลี่ยนเข้าหา ไม่กระตุก) · lid = มุมเปลือกตา (−0.9 เปิดกว้าง … 1.57 ปิด) · ang = ตาดุ (+) / ตาอ้อน (−)
  function target(U, t, o) {
    var m = U.mood;
    if (m === 'fierce') { o.crouch = 0.07; o.pitch = 0.1; o.headPitch = 0.18; o.tilt = 0; o.lid = -0.72; o.ang = 0.42; o.pupil = 0.78; o.slit = 0.85; o.brow = 1; o.browUp = 0; o.cheek = 0; o.tailAmp = 0.32; o.tailFreq = 2.4; o.jaw = 0.06 + Math.max(0, Math.sin(t * 5.1)) * 0.05; o.breath = 0.03; o.look = 0.6; }
    else if (m === 'rampage') { o.crouch = 0.03; o.pitch = 0.16; o.headPitch = Math.sin(t * 9) * 0.32; o.tilt = Math.sin(t * 6.3) * 0.22; o.lid = -0.78; o.ang = 0.6; o.pupil = 0.72; o.slit = 0.78; o.brow = 1; o.browUp = -0.04; o.cheek = 0; o.tailAmp = 0.6; o.tailFreq = 4.2; o.jaw = 0.42 + Math.sin(t * 11) * 0.12; o.breath = 0.05; o.look = 0.15; }
    else if (m === 'calming') { o.crouch = 0.16; o.pitch = -0.04; o.headPitch = 0.3; o.tilt = Math.sin(t * 0.6) * 0.08; o.lid = -0.3; o.ang = -0.05; o.pupil = 0.95; o.slit = 1; o.brow = 0; o.browUp = 0; o.cheek = 0.6; o.tailAmp = 0.12; o.tailFreq = 0.7; o.jaw = 0; o.breath = 0.05; o.look = 0.35; }
    else { o.crouch = 0.02; o.pitch = -0.06; o.headPitch = -0.16; o.tilt = Math.sin(t * 2.2) * 0.3; o.lid = -1.38; o.ang = -0.15; o.pupil = 1.12; o.slit = 1; o.brow = 0; o.browUp = 0.06; o.cheek = 1; o.tailAmp = 0.55; o.tailFreq = 4.6; o.jaw = 0.12; o.breath = 0.03; o.look = 0.9; } // tame
    if (U.v2) { o.cheek = Math.max(o.cheek, U.buddy ? 0.8 : 0.4); if (m === 'tame') { o.jaw = 0; o.tailAmp = U.sit > 0.5 ? 0.25 : 0.5; } } // v2: แก้มชมพูเสมอ · เชื่อง = ยิ้มปิดปาก
    return o;
  }
  // ท่าเล่นระหว่างรอ (สุ่มตามอารมณ์): ดมกลิ่น มองซ้ายขวา หาว พยักหน้าง่วง หมุนตัว ส่ายก้น เกาหัว
  var ACTS = { fierce: [['sniff', 1.6], ['look', 2.4]], calming: [['yawn', 2.3], ['nod', 1.8]], tame: [['spin', 1.1], ['wiggle', 1.0], ['scratch', 1.4]] };
  function pickAct(U) {
    var list = ACTS[U.mood]; if (!list) return;
    var a = list[(Math.random() * list.length) | 0]; if (a[0] === 'scratch' && (U.quad || U.fly)) a = list[1];
    if (U.sit > 0.3) { if (Math.random() < 0.4) return; a = ['wiggle', 1.2]; } // นั่งอยู่: แค่โยกตัวดุ๊กดิ๊ก
    U.act = { n: a[0], d: a[1], t: 0, puffed: false };
  }

  // ทุกเฟรม · speed = เมตร/วินาที (เดินตามตำแหน่งบนแผนที่)
  function animate(obj, dt, t, speed) {
    var U = obj.userData, P = U.parts, p = U.p, tg = target(U, t, U.tg), k = 1 - Math.exp(-dt * 6), i;
    U.t += dt;
    for (var key in tg) p[key] = lerp(p[key], tg[key], k);
    var walking = (speed || 0) > 0.15 * Math.max(1, U.len / 4);
    // คำราม (ดุร้าย): เงยหัว อ้าปากกว้าง ตัวสั่น ทุก 4–6 วิ
    var roarK = 0;
    if (U.mood === 'fierce') { U.nextRoar -= dt; if (U.nextRoar <= 0 && U.roar <= 0 && !U.act) { U.roar = 1.3; U.nextRoar = 4 + Math.random() * 2.5; emit(U, 'roar'); } }
    if (U.roar > 0) { U.roar -= dt; roarK = Math.sin(Math.min(1, (1.3 - U.roar) / 1.3) * Math.PI); }
    // ท่าเล่นระหว่างรอ
    if (U.act) { U.act.t += dt; if (U.act.t >= U.act.d) { U.act = null; U.nextAct = 2.5 + Math.random() * 3.5; } }
    else if (!walking && U.mood !== 'rampage' && U.roar <= 0) { U.nextAct -= dt; if (U.nextAct <= 0) pickAct(U); }
    var A = U.act, an = A ? A.n : '', aa = A ? A.t / A.d : 0, ak = A ? Math.sin(aa * Math.PI) : 0;
    if (an === 'sniff' && !A.puffed && aa > 0.55) { A.puffed = true; spawnPuff(U); }
    // ลูบหัว (แตะในเวที) / เอาหัวมาซบ (เชื่อง)
    if (U.mood === 'tame') { U.nextNuzzle -= dt; if (U.nextNuzzle <= 0 && !A) { U.nuzzle = 1; U.nextNuzzle = 4 + Math.random() * 2; } }
    if (U.pet > 0) U.pet -= dt;
    var nuzK = 0; if (U.nuzzle > 0) { U.nuzzle -= dt / 0.9; nuzK = Math.sin(Math.max(0, U.nuzzle) * Math.PI); }
    var petK = U.pet > 0 ? Math.sin(Math.min(1, U.pet) * Math.PI) : 0;
    // v2: เชื่องแล้วยืนนิ่งเกิน 2.5 วิ = นั่งลง (เท้าแบะ มือวางบนท้อง) · เดินเมื่อไหร่ลุกทันที
    if (U.v2) { U.idle = walking || U.mood !== 'tame' ? 0 : U.idle + dt; var sitT = !U.fly && U.idle > 2.5 ? 1 : 0; U.sit = lerp(U.sit, sitT, 1 - Math.exp(-dt * (sitT ? 2.5 : 8))); }
    var SIT = U.sit;
    // กระโดดดุ๊กดิ๊ก (เชื่อง) / กระทืบเท้า (อาละวาด)
    var hopY = 0;
    if (U.mood === 'tame' && !walking && an !== 'scratch' && SIT < 0.05) { U.hop += dt; var hp = (U.hop % 1.35) / 1.35; hopY = hp < 0.35 ? Math.sin(hp / 0.35 * Math.PI) * 0.12 : 0; if (an === 'spin') hopY = Math.sin(aa * Math.PI) * 0.16; }
    var stomp = U.mood === 'rampage' && !walking, sph = (t * 3) % 1;
    if (stomp) { var side = Math.floor(t * 3) % 2; if (side !== U.stompSide) { U.stompSide = side; spawnDust(U, side); emit(U, 'stomp'); } }
    // ท่าทั้งตัว
    var unit = U.unit, breath = Math.sin(t * (U.mood === 'calming' ? 2.0 : 3.2)) * p.breath;
    P.pose.position.y = U.baseY - p.crouch * unit * 1.6 + hopY * unit * 2 + (stomp ? Math.abs(Math.sin(t * Math.PI * 3)) * 0.05 * unit : 0) + (U.fly ? Math.sin(t * 2.4) * 0.12 * unit : 0);
    P.pose.rotation.y = an === 'spin' ? (aa < 0.5 ? 2 * aa * aa : 1 - Math.pow(-2 * aa + 2, 2) / 2) * Math.PI * 2 : 0;
    P.hips.rotation.x = p.pitch + nuzK * 0.18 + petK * 0.08 + (an === 'sniff' ? 0.08 * ak : 0) + (an === 'scratch' ? 0.1 * ak : 0);
    P.hips.rotation.y = (U.mood === 'rampage' && !walking ? Math.sin(t * 7) * 0.32 : 0) + (roarK ? Math.sin(t * 40) * 0.03 * roarK : 0);
    P.hips.rotation.z = (U.mood === 'tame' ? Math.sin(t * 2.2) * 0.05 : 0) + (an === 'wiggle' ? Math.sin(t * 22) * 0.16 * ak : 0);
    P.hips.scale.set(1 + breath * 0.4, 1 + breath, 1);
    if (SIT > 0.001) { var drop = Math.max(0, U.baseY - U.th * (U.quad ? 1.1 : 0.9)); P.pose.position.y -= drop * SIT * (U.quad ? 0.7 : 1); P.hips.rotation.x -= (U.quad ? 0.4 : 0.42) * SIT; }
    var happy = U.mood === 'tame' && (hopY > 0.03 || petK > 0.1 || nuzK > 0.2 || an === 'wiggle' || (an === 'spin' && ak > 0.3));
    // คอ + หัว (+ ท่าเล่น + หันมามองกล้อง)
    var nx = U.rest.nk + p.headPitch * 0.5 - roarK * 0.6 + nuzK * 0.25, hx = p.headPitch * 0.5 - roarK * 0.3 + petK * 0.2, hy = U.mood === 'calming' ? Math.sin(t * 0.4) * 0.15 : U.mood === 'fierce' ? Math.sin(t * 0.9) * 0.2 : 0, hz = p.tilt + petK * Math.sin(t * 8) * 0.15, jw = p.jaw + roarK * 0.65 + petK * 0.15;
    if (an === 'sniff') { nx += 0.3 * ak; hx += 0.22 * ak + Math.sin(t * 22) * 0.05 * ak; }
    else if (an === 'look') { hy += Math.sin(aa * Math.PI * 2) * 0.75 * Math.min(1, ak * 3); }
    else if (an === 'yawn') { nx -= 0.3 * ak; hx -= 0.28 * ak; jw += 0.85 * ak; }
    else if (an === 'nod') { hx += Math.max(0, Math.sin(aa * Math.PI * 2)) * 0.35; }
    else if (an === 'scratch') { hz += 0.35 * ak; hy += 0.2 * ak; }
    if (SIT > 0.001) { nx += (U.quad ? 0.3 : 0.36) * SIT; hz += Math.sin(t * 1.3) * 0.1 * SIT; }
    if (U.v2 && happy && !U.buddy) jw += 0.32; // v2 ดีใจ/ลูบหัว = อ้าปากยิ้มสีชมพู (หน้าคู่หูยังเป็นปาก ω)
    var lw = 0;
    if (U.lookAt) {
      var H = U.headRest, dx = U.lookAt.x - H.x, dy = U.lookAt.y - H.y, dz = U.lookAt.z - H.z;
      var yaw = Math.atan2(dx, dz) - P.pose.rotation.y - P.hips.rotation.y, pit = Math.atan2(dy, Math.sqrt(dx * dx + dz * dz));
      while (yaw > Math.PI) yaw -= Math.PI * 2; while (yaw < -Math.PI) yaw += Math.PI * 2;
      lw = p.look * (an === 'look' || an === 'spin' ? 0.2 : 1) * (roarK > 0.2 ? 0.3 : 1);
      var kk = 1 - Math.exp(-dt * 4); U.ly = lerp(U.ly, Math.max(-0.85, Math.min(0.85, yaw)) * lw, kk); U.lp = lerp(U.lp, Math.max(-0.3, Math.min(0.3, pit)) * lw * 0.6, kk);
      hy += U.ly; hx -= U.lp * 0.7; nx -= U.lp * 0.3;
    }
    P.nk.rotation.x = nx; P.hd.rotation.x = hx; P.hd.rotation.y = hy; P.hd.rotation.z = hz; P.jaw.rotation.x = jw;
    if (U.v2) { var fm = U.mood === 'fierce' || U.mood === 'rampage'; for (i = 0; i < U.teeth.length; i++) U.teeth[i].visible = fm && !U.buddy; if (U.smile) U.smile.visible = (U.buddy || !fm) && jw < 0.1; } // คู่หู: ไม่มีฟัน ปาก ω ทุกอารมณ์ที่หุบปาก
    // ตา: กะพริบ · ตาปรือ (ฝึก) · ตาดุ (เปลือกตาเอียง + คิ้วขมวด) · ตายิ้ม ^^ (เชื่องตอนกระโดด/ลูบหัว) · รูม่านตาเรียวตอนอาละวาด
    U.nextBlink -= dt; if (U.nextBlink <= 0) { U.blink = 0.16; U.nextBlink = U.mood === 'calming' ? 1.5 + Math.random() : 2.5 + Math.random() * 3; }
    if (U.blink > 0) U.blink -= dt;
    var bl = U.blink > 0 ? Math.sin((1 - U.blink / 0.16) * Math.PI) : 0;
    var hEye = U.v2 ? petK > 0.1 || nuzK > 0.35 : happy; // v2: ตาเปิดโตตอนดีใจ ปิดยิ้ม ^^ เฉพาะตอนลูบหัว/ซบ
    var shut = Math.max(bl, an === 'yawn' ? Math.min(1, ak * 1.6) : 0, hEye ? 1 : 0), lidA = lerp(p.lid, 1.05, shut), trem = U.mood === 'rampage' ? Math.sin(t * 47) * 0.035 : 0;
    for (i = 0; i < U.eyes.length; i++) {
      var E = U.eyes[i];
      E.lid.rotation.x = lidA; E.lid.rotation.z = E.s * p.ang * 0.6 * (1 - shut);
      E.arc.visible = hEye;
      E.look.scale.set(p.pupil * p.slit, p.pupil, 1); E.look.position.x = trem;
      E.brow.visible = p.brow > 0.2; E.brow.rotation.z = E.s * 0.55 * p.ang; E.brow.position.y = U.hs * (1.0 + p.browUp - p.ang * 0.06); E.brow.scale.y = U.hs * 0.055 * Math.max(0.05, p.brow);
    }
    // แก้มแดง (ฝึก/เชื่อง) เต้นตามหัวใจ
    P.cheeks.visible = p.cheek > 0.12; U.cheekMat.opacity = (U.v2 ? 0.95 : 0.8) * p.cheek; var cp = (U.v2 && U.mood === 'tame' ? 1.15 : 1) + (U.mood === 'tame' ? Math.sin(t * 4.5) * 0.08 : 0); P.cheeks.scale.set(cp, cp, cp);
    // หาง: คลื่นจากโคนไปปลาย + สปริง (ตัวหมุนแล้วหางตามมาทีหลัง แกว่งเลยนิด ๆ)
    var sdt = Math.min(dt, 0.05), yawV = (P.hips.rotation.y + P.pose.rotation.y - U.lastYaw) / Math.max(dt, 0.001); U.lastYaw = P.hips.rotation.y + P.pose.rotation.y;
    for (i = 0; i < U.tail.length; i++) {
      var g = U.tail[i], tgt = Math.sin(t * p.tailFreq * Math.PI - i * 0.7) * p.tailAmp * (0.5 + i * 0.25) - Math.max(-6, Math.min(6, yawV)) * 0.035 * (i + 1) + (an === 'wiggle' ? Math.sin(t * 20 - i) * 0.3 * ak : 0);
      var Ks = 70 / (1 + i * 0.5), Ds = 2 * Math.sqrt(Ks) * 0.45;
      U.tv[i] += ((tgt - g.rotation.y) * Ks - U.tv[i] * Ds) * sdt; g.rotation.y += U.tv[i] * sdt;
      if (U.v2) g.rotation.x = i ? (U.mood === 'calming' ? 0.02 : -0.03) - 0.05 * i : U.rest.tail + SIT * (U.quad ? 0.4 : 0.62); // v2: ปลายหางงอนขึ้น · นั่งแล้วหางวางกับพื้น
      else if (i > 0) g.rotation.x = U.mood === 'tame' ? -0.08 : U.mood === 'calming' ? 0.06 : -0.03;
    }
    // ขา: เดิน / กระทืบ / เกาหัว / ยืน
    U.walk += dt * (walking ? Math.min(9, 2.5 + speed * 6 / Math.max(1, U.len / 3)) : 0);
    for (i = 0; i < U.legs.length; i++) {
      var l = U.legs[i], ph = U.quad ? (i === 0 || i === 3 ? 0 : Math.PI) : (i === 0 ? 0 : Math.PI);
      if (walking) { var sw = Math.sin(U.walk + ph); l.g.rotation.x = sw * 0.5; l.knee.rotation.x = Math.max(0, -Math.cos(U.walk + ph)) * 0.6; }
      else if (stomp && (!U.quad || l.front)) { var up = (U.stompSide === (l.side > 0 ? 1 : 0)) ? Math.sin(sph * Math.PI) : 0; l.g.rotation.x = -up * 0.7; l.knee.rotation.x = up * 0.9; }
      else if (an === 'scratch' && i === 1) { l.g.rotation.x = -1.0 * ak + Math.sin(t * 30) * 0.22 * ak; l.knee.rotation.x = 1.1 * ak; }
      else if (U.column) { l.g.rotation.x = lerp(l.g.rotation.x, 0, k); l.knee.rotation.x = lerp(l.knee.rotation.x, 0, k); } // v2 ซอโรพอด: ขาเสาตรง ไม่ย่อเข่า
      else { l.g.rotation.x = lerp(l.g.rotation.x, p.crouch * 1.5 * (U.quad && l.front ? 0.4 : 1), k); l.knee.rotation.x = lerp(l.knee.rotation.x, -p.crouch * 2.2 * (U.quad && l.front ? -0.4 : 1), k); }
    }
    // v2 ท่านั่ง: สองขา = เท้าเหยียดออกหน้าแบะเล็กน้อย · สี่ขา = ขาหน้าตั้ง ขาหลังพับ (นั่งแบบลูกหมา)
    if (SIT > 0.001) for (i = 0; i < U.legs.length; i++) {
      var lg = U.legs[i];
      if (!U.quad) { lg.g.rotation.x = lerp(lg.g.rotation.x, -1.0, SIT); lg.knee.rotation.x = lerp(lg.knee.rotation.x, 0.75, SIT); lg.g.rotation.z = lg.side * 0.3 * SIT; }
      else if (lg.front) { lg.g.rotation.x = lerp(lg.g.rotation.x, 0.4, SIT); lg.knee.rotation.x = lerp(lg.knee.rotation.x, 0, SIT); }
      else { lg.g.rotation.x = lerp(lg.g.rotation.x, -0.8, SIT); lg.knee.rotation.x = lerp(lg.knee.rotation.x, 1.55, SIT); lg.g.rotation.z = lg.side * 0.2 * SIT; }
    }
    for (i = 0; i < U.arms.length; i++) { var ar = U.mood === 'tame' ? Math.sin(t * 6 + i) * 0.4 : U.mood === 'rampage' ? Math.sin(t * 12 + i * 3) * 0.6 : 0.1; U.arms[i].rotation.x = SIT > 0.001 ? lerp(ar, 0.75 + Math.sin(t * 3 + i * 2) * 0.06, SIT) : ar; } // นั่ง = มือวางบนท้อง ตบเบา ๆ
    for (i = 0; i < U.wings.length; i++) U.wings[i].rotation.z = (i ? -1 : 1) * (Math.sin(t * (U.mood === 'rampage' ? 9 : U.mood === 'calming' ? 2.2 : 4.5)) * 0.45 - 0.05);
    // เอฟเฟกต์
    if (U.burst) { U.burst = 0; burst(U, true); }
    if (U.mood === 'tame') {
      U.nextHeart -= dt; if (U.nextHeart <= 0) { spawnHeart(U); U.nextHeart = 0.9; }
      U.nextSpark -= dt; if (U.nextSpark <= 0) { sparkAround(U, 'tame'); U.nextSpark = 0.3; }
    }
    if (U.mood === 'fierce' || U.mood === 'rampage') { U.nextPuff -= dt; if (U.nextPuff <= 0) { spawnPuff(U); U.nextPuff = U.mood === 'rampage' ? 0.6 : 1.8; } }
    if (U.mood === 'calming') { U.nextStar -= dt; if (U.nextStar <= 0) { sparkAround(U, 'calm'); U.nextStar = 0.7; } }
    stepFx(U, dt);
    auraStep(U, dt, t);
    if (U.warm > 0) U.warm--;
  }
  // ลูบหัว: เชื่องขึ้นทันที + หัวใจพรั่งพรู + ประกาย + วงรุ้ง
  function pet(obj) { var U = obj.userData; setMood(obj, 'tame'); U.burst = 0; U.pet = 1; U.nuzzle = 1; burst(U, false); }
  // เล่นด้วย (ความผูกพัน): หมุนตัวดีใจ + หัวใจพรั่งพรู
  function play(obj) { var U = obj.userData; setMood(obj, 'tame'); U.idle = 0; U.sit = 0; U.act = { n: 'spin', d: 1.1, t: 0, puffed: false }; burst(U, true); emit(U, 'play'); }

  // ── ออร่าความผูกพัน (Kelvin 29 ต.ค. "ลูบหัวและเล่นกับไดโนเสาร์ให้ความรักทุกวัน … ไดโนเสาร์จะมีออร่ามากขึ้น และผู้เล่นคนอื่น ๆ ก็เห็นด้วย") ──
  // เลเวล 1 ไม่มี · 2 แสงนวลชมพูที่พื้น · 3 มิ้นต์ + เสาแสงจาง ๆ + ประกายลอยขึ้น · 4 ทอง ใหญ่ขึ้น · 5 รุ้งเปลี่ยนสีวน ประกายมากสุด
  // ผสมแสงแบบบวก (additive) ไม่เขียนความลึก → ไม่บังตัว · แสงเต้นช้า ๆ · ใช้ร่วมกันบนแผนที่ เวทีสวนไดโน และคู่หูของคนอื่น
  var AURA = [null, null, { c: '#ff8ad0', r: 0.95, pil: 0, sp: 0.5 }, { c: '#7dffc4', r: 1.1, pil: 0.45, sp: 1.4 }, { c: '#ffd36e', r: 1.25, pil: 0.7, sp: 2.6 }, { c: '', r: 1.45, pil: 1, sp: 4.5 }];
  function gradTex(k, draw) { return GEO['tex' + k] || (GEO['tex' + k] = (function () { var cv = document.createElement('canvas'); cv.width = cv.height = 128; draw(cv.getContext('2d')); var tx = new T.CanvasTexture(cv); return tx; })()); }
  function aura(obj, lv) {
    var U = obj.userData; lv = Math.max(1, Math.min(5, lv | 0));
    if (!U.box || U.auraLv === lv) return; U.auraLv = lv;
    if (U.aura) { obj.remove(U.aura.g); U.aura.dm.dispose(); if (U.aura.pm) U.aura.pm.dispose(); U.aura = null; }
    var A = AURA[lv]; if (!A) return;
    var g = new T.Group(), R = Math.max(U.box.x, U.box.z) * A.r, c = new T.Color(A.c || '#ffffff');
    var disc = gradTex('aura', function (x) { var gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); });
    var dm = new T.MeshBasicMaterial({ map: disc, color: c, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.7 });
    var dk = new T.Mesh(geo('auraP', function () { return new T.PlaneGeometry(1, 1); }), dm); dk.rotation.x = -HALF; dk.position.y = 0.04; dk.scale.set(R * 2.4, R * 2.4, 1); g.add(dk);
    var pm = null, pl = null;
    if (A.pil) {
      var ptx = gradTex('pillar', function (x) { var gr = x.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0.75)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); });
      pm = new T.MeshBasicMaterial({ map: ptx, color: c, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, opacity: 0.5 });
      var H = U.box.y * (1.1 + A.pil);
      pl = new T.Mesh(geo('auraC', function () { return new T.CylinderGeometry(1, 1, 1, 28, 1, true); }), pm); pl.scale.set(R * 0.95, H, R * 0.95); pl.position.y = H / 2; g.add(pl);
    }
    g.traverse(function (o) { o.frustumCulled = false; o.userData.noOutline = true; o.renderOrder = 2; });
    obj.add(g);
    U.aura = { g: g, dm: dm, pm: pm, pl: pl, A: A, c: c, acc: 0, rgb: [c.r, c.g, c.b] };
  }
  function auraStep(U, dt, t) {
    var a = U.aura; if (!a) return;
    if (!a.A.c) { a.c.setHSL((t * 0.12) % 1, 0.95, 0.66); a.dm.color.copy(a.c); if (a.pm) a.pm.color.copy(a.c); a.rgb[0] = a.c.r; a.rgb[1] = a.c.g; a.rgb[2] = a.c.b; } // เลเวล 5: รุ้ง
    a.dm.opacity = 0.55 + Math.sin(t * 2.1) * 0.18;
    if (a.pm) { a.pm.opacity = 0.32 + Math.sin(t * 1.6 + 1) * 0.12; a.pl.rotation.y += dt * 0.6; }
    a.acc += dt * a.A.sp; while (a.acc >= 1) { a.acc -= 1; sparkAround(U, 'aura'); }
  }

  // แสงชุดเดียวกันทุกฉาก (สีสดแบบการ์ตูน ไม่ซีด)
  function lights(scene) { scene.add(new T.HemisphereLight('#ffffff', '#7a8f6a', 0.55)); var d = new T.DirectionalLight('#ffffff', 0.62); d.position.set(3, 6, 4); scene.add(d); }

  // ── เวทีเล็ก (หน้าฝึกไดโน / สวนไดโน): หมุนดูรอบตัว · แตะตัว = ลูบหัว · ไดโนเสาร์หันมามองกล้อง · opts.face = 'buddy' หน้าคู่หู ──
  function viewer(canvas, id, opts) {
    init(); opts = opts || {};
    var r = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(3, window.devicePixelRatio || 1)); // เวทีเล็ก → จอ 3x ก็ยังเบา ภาพคมเท่าจอจริง
    var scene = new T.Scene(), cam = new T.PerspectiveCamera(34, 1, 0.05, 200);
    lights(scene);
    var ground = new T.Mesh(new T.CircleGeometry(1, 48), toon('#9fd08a')); ground.rotation.x = -HALF; scene.add(ground);
    var rim = new T.Mesh(new T.RingGeometry(0.96, 1, 48), flat('#5aa463')); rim.rotation.x = -HALF; rim.position.y = 0.002; scene.add(rim);
    var obj = build(id, 2.4, { show: true, face: opts.face, hq: true }); scene.add(obj); var U = obj.userData; // เวทีเล็ก = ตัวเดียว → ละเอียดเต็ม (HQ)
    if (opts.mood) setMood(obj, opts.mood);
    if (opts.onEvent) on(obj, opts.onEvent);
    var fit = Math.max(U.size.x, U.size.y, U.size.z), look = new T.Vector3(); U.lookAt = look;
    ground.scale.setScalar(fit * 0.75);
    var yaw = 0.6, live = true, last = performance.now(), drag = null, moved = 0, shake = 0, fleeing = 0;
    // ซูมดูหน้าใกล้ (แตะสองครั้ง / ถ่างนิ้ว / ล้อเมาส์) แบบเดียวกับหน้าต่างแต่งตัวละคร · เฉพาะเวทีลูบหัว (petable) · 0 = ทั้งตัว 1 = หน้า
    var zoom = 0, zoomTo = 0, tapT = 0, pinch = null, pts = {}, FP = new T.Vector3(), LK = new T.Vector3();
    function place() {
      var d = fit * 2.1; cam.position.set(Math.sin(yaw) * d, U.size.y * 0.75 + fit * 0.35, Math.cos(yaw) * d); LK.set(0, U.size.y * 0.42, 0);
      if (zoom > 0.001 && !fleeing) { var e = zoom * zoom * (3 - 2 * zoom); obj.localToWorld(headPos(U, 0.45, 0.9, FP)); LK.lerp(FP, e); V.p.copy(cam.position).sub(FP).normalize().multiplyScalar(Math.max(U.hs * U.k * 6.5, 0.45)).add(FP); cam.position.lerp(V.p, e); }
      cam.lookAt(LK);
    }
    function aim() { obj.updateMatrixWorld(true); look.copy(cam.position); obj.worldToLocal(look); }
    function draw() { if (window.Toon && Toon.render) Toon.render(r, scene, cam); else r.render(scene, cam); }
    canvas.addEventListener('pointerdown', function (e) {
      pts[e.pointerId] = [e.clientX, e.clientY]; var ids = Object.keys(pts);
      if (ids.length === 2 && opts.petable) { var a = pts[ids[0]], b = pts[ids[1]]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: zoomTo }; drag = null; return; }
      drag = e.clientX; moved = 0; try { canvas.setPointerCapture(e.pointerId); } catch (x) {}
    });
    canvas.addEventListener('pointermove', function (e) {
      if (pts[e.pointerId]) pts[e.pointerId] = [e.clientX, e.clientY];
      if (pinch) { var ids = Object.keys(pts); if (ids.length < 2) return; var a = pts[ids[0]], b = pts[ids[1]]; zoomTo = Math.min(1, Math.max(0, pinch.z + (Math.hypot(a[0] - b[0], a[1] - b[1]) - pinch.d) / 160)); return; }
      if (drag == null) return; yaw -= (e.clientX - drag) * 0.01; moved += Math.abs(e.clientX - drag); drag = e.clientX;
    });
    function up(e) {
      delete pts[e.pointerId]; if (pinch) { if (!Object.keys(pts).length) pinch = null; drag = null; return; }
      if (drag != null && moved < 6 && !fleeing) {
        var now = performance.now();
        if (opts.petable && now - tapT < 320) { zoomTo = zoomTo > 0.5 ? 0 : 1; tapT = 0; } // แตะครั้งที่ 2 = ซูม (ไม่ลูบซ้ำ)
        else { tapT = now; if (opts.petable) { pet(obj); if (opts.onPet) opts.onPet(); } }
      }
      drag = null;
    }
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    if (opts.petable) canvas.addEventListener('wheel', function (e) { e.preventDefault(); zoomTo = Math.min(1, Math.max(0, zoomTo - e.deltaY / 600)); }, { passive: false });
    function size() { var w = canvas.clientWidth || 280, h = canvas.clientHeight || 200; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    function frame(now) {
      if (!live) return;
      if (now - last < 30) { requestAnimationFrame(frame); return; } // ~30 fps พอสำหรับตัวการ์ตูน ประหยัดแบต
      var dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (drag == null && !fleeing && !pinch) yaw += dt * (U.mood === 'rampage' ? 0 : 0.18) * (1 - zoom * 0.8);
      if (Math.abs(zoomTo - zoom) > 0.001) zoom += (zoomTo - zoom) * (1 - Math.exp(-dt * 8));
      var sp = 0;
      if (fleeing) { fleeing += dt; U.lookAt = null; obj.rotation.y = lerp(obj.rotation.y, Math.PI, 1 - Math.exp(-dt * 5)); if (fleeing > 0.5) { sp = U.len * 1.2; obj.position.z -= dt * sp; } }
      place(); if (U.lookAt) aim();
      animate(obj, dt, now / 1000, sp);
      if (U.mood === 'rampage' && !fleeing) shake = 0.012 * fit; else shake *= 0.9;
      if (shake > 0.0005) { cam.position.x += (Math.random() - 0.5) * shake; cam.position.y += (Math.random() - 0.5) * shake; }
      draw(); requestAnimationFrame(frame);
    }
    size(); place(); aim(); draw(); requestAnimationFrame(frame); // วาดครั้งแรกทันที = คอมไพล์ shader ตอนนี้ (รวมเอฟเฟกต์) ไม่ใช่ตอนเล่น
    return {
      obj: obj, mood: function (m) { setMood(obj, m); }, pet: function () { pet(obj); }, play: function () { play(obj); }, aura: function (lv) { aura(obj, lv); },
      flee: function () { setMood(obj, 'rampage'); fleeing = 0.001; zoomTo = zoom = 0; },
      zoom: function (z) { zoomTo = Math.min(1, Math.max(0, +z || 0)); },
      stop: function () { live = false; try { r.dispose(); } catch (e) {} }, resize: size
    };
  }

  // ── เดินเตร่บนแผนที่ (ใช้กับ DinoWorld): วนอยู่รอบรอยแยก · หันมามองผู้เล่นที่เข้าใกล้ · อาละวาด = วิ่งวน ──
  function wander(obj, home) {
    var U = obj.userData, R = Math.max(1.5, U.len * 0.7), st = { a: Math.random() * 6.28, x: 0, z: 0, h: Math.random() * 360, pause: 1 };
    return function (dt, t, ent, player) {
      var speed = 0, m = U.mood;
      if (m === 'rampage') { st.a += dt * (U.len * 0.9) / R; var tx = Math.cos(st.a) * R, tz = Math.sin(st.a) * R; speed = Math.hypot(tx - st.x, tz - st.z) / Math.max(dt, 0.001); st.h = (Math.atan2(tx - st.x, -(tz - st.z)) * 180 / Math.PI + 360) % 360; st.x = tx; st.z = tz; }
      else if (m === 'fierce' || m === 'calming') {
        st.pause -= dt;
        if (st.pause <= 0 && m === 'fierce') { st.a += (Math.random() - 0.5) * 2; st.pause = 3 + Math.random() * 4; st.goal = [Math.cos(st.a) * R * 0.6, Math.sin(st.a) * R * 0.6]; }
        if (st.goal) { var dx = st.goal[0] - st.x, dz = st.goal[1] - st.z, d = Math.hypot(dx, dz); if (d > 0.2) { var v = Math.min(d, dt * U.len * 0.25); st.x += dx / d * v; st.z += dz / d * v; speed = U.len * 0.25; st.h = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360; } else st.goal = null; }
        if (!st.goal && player && player.d < 40) st.h = player.bearing; // จ้องผู้เล่น
      } else if (m === 'tame' && player && player.d < 60) { st.h = player.bearing; }
      ent.east = st.x; ent.north = -st.z; ent.heading = st.h;
      animate(obj, dt, t, speed);
    };
  }

  return { MOODS: MOODS, PLAN: PLAN, PAL: PAL, PAL_FOR: PAL_FOR, style: style, lights: function (scene) { init(); lights(scene); }, build: build, animate: animate, setMood: setMood, on: on, pet: pet, play: play, aura: aura, seat: seat, viewer: viewer, wander: wander };
})();
