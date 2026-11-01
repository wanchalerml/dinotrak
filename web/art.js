/* DinoTrak — ภาพการ์ตูนวาดในโค้ด (SVG) · Kelvin 24 ต.ค. 2569: "การ์ตูนน่ารักตามสายพันธุ์ · ไม่ซื้อโมเดล · วาดในโค้ดได้เลย"
   window.DinoArt.sprite(speciesId) = SVG ของสายพันธุ์ (หันขวา, viewBox 100×100) · DinoArt.icon('egg'|'bone'|'print'|'trace'|'brush'|'hammer'|'leaf'|'meat', color)
   โครงร่าง 7 แบบ (ตัวจริงไม่ได้สัดส่วนเป๊ะ แต่จำได้จากจุดเด่น: คอยาว ใบเรือ ปากนกแก้ว ปากเป็ด ขน) · สีต่อสายพันธุ์ · ตัวที่ไม่รู้จัก = โครงร่างทั่วไปสีเทา */
(function () {
  'use strict';
  var OUT = '#2a2f2e', W = 2.2;
  var A = function (o) { var s = ''; for (var k in o) if (o[k] != null) s += ' ' + k + '="' + o[k] + '"'; return s; };
  var ell = function (cx, cy, rx, ry, fill, extra) { return '<ellipse' + A({ cx: cx, cy: cy, rx: rx, ry: ry, fill: fill, stroke: OUT, 'stroke-width': W }) + (extra || '') + '/>'; };
  var soft = function (cx, cy, rx, ry, fill) { return '<ellipse' + A({ cx: cx, cy: cy, rx: rx, ry: ry, fill: fill }) + '/>'; };
  var path = function (d, fill, extra) { return '<path' + A({ d: d, fill: fill, stroke: OUT, 'stroke-width': W, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }) + (extra || '') + '/>'; };
  var line = function (d, color, w) { return '<path' + A({ d: d, fill: 'none', stroke: color, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }) + '/>'; };
  var dark = function (hex, k) { // ทำให้เข้มขึ้น k (0–1)
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    var f = function (v) { return Math.round(v * (1 - k)); };
    return '#' + ((1 << 24) + (f(r) << 16) + (f(g) << 8) + f(b)).toString(16).slice(1);
  };
  var leg = function (x, y, w, h, fill) { return '<rect' + A({ x: x, y: y, width: w, height: h, rx: w / 2, fill: fill, stroke: OUT, 'stroke-width': W }) + '/>'; };
  // หน้าแบบ ref-02 (ART-STYLE.md §4.7 — ภาพเล็ก/ไอคอนไดโนเสาร์ทุกที่): ตาดำล้วนประกายใหญ่บนซ้าย + จุดเล็ก · ปาก ω · แก้มชมพูใหญ่ · ไม่มีฟัน
  var INK = '#1d1b22';
  var eye = function (cx, cy, r) { r *= 1.2; return '<g class="ey">' + soft(cx, cy, r, r * 1.1, INK) + soft(cx - r * 0.3, cy - r * 0.36, r * 0.38, r * 0.38, '#fff') + soft(cx + r * 0.34, cy + r * 0.4, r * 0.15, r * 0.15, '#fff') + '</g>'; };
  var cheek = function (cx, cy) { return soft(cx, cy, 4.2, 2.6, 'rgba(246,163,182,.9)'); };
  var smile = function (x, y, w) { return line('M' + x + ' ' + y + ' q ' + (w / 4) + ' ' + (w * 0.4) + ' ' + (w / 2) + ' 0 q ' + (w / 4) + ' ' + (w * 0.4) + ' ' + (w / 2) + ' 0', INK, 1.4); }; // ω
  var neck = function (d, w, color) { return line(d, OUT, w + W * 2) + line(d, color, w); };
  var tail = function (bx, by, tx, ty, th, color) { // หางเรียวจากตัว (bx,by) ไปปลาย (tx,ty) หนา th · <g class="tl"> = ส่วนที่กระดิก (look.css)
    return '<g class="tl">' + path('M' + bx + ' ' + (by - th) + ' Q ' + ((bx + tx) / 2 - 6) + ' ' + (ty - th - 2) + ' ' + tx + ' ' + ty + ' Q ' + ((bx + tx) / 2 - 2) + ' ' + (by + th + 4) + ' ' + bx + ' ' + (by + th) + ' Z', color) + '</g>';
  };
  var spots = function (pts, color) { return pts.map(function (p) { return soft(p[0], p[1], p[2], p[2] * 0.8, color); }).join(''); };

  // ── โครงร่าง (หันขวา) · สัดส่วนแบบตัวการ์ตูน (Kelvin 24 ต.ค.: "น่ารักแบบโปเกมอน สีสดใส วัยรุ่นถึงวัยทำงาน"):
  //    หัวโต (ขยายด้วย head()) ตาโตมีประกาย ตัวกลม ขาสั้น · ออกแบบเอง ไม่เลียนตัวละครของเกมอื่น (RISKS ข้อ 1) ──
  // <g class="hd"> = หัวที่ผงก (look.css) — ซ้อนอีกชั้นเพราะ CSS transform จะทับ attribute transform
  var head = function (cx, cy, k, inner) { return '<g class="hd"><g transform="translate(' + cx + ' ' + cy + ') scale(' + k + ') translate(' + (-cx) + ' ' + (-cy) + ')">' + inner + '</g></g>'; };
  var T = {
    sauropod: function (c) { // คอยาว 4 ขา (ภูเวียงโกซอรัส) · tall = คอชูตั้ง (แบรคิโอซอรัส)
      var d = dark(c.main, 0.18);
      if (c.tall) return tail(30, 64, 10, 54, 6, c.main) + leg(38, 70, 12, 20, d) + leg(58, 66, 12, 24, d)
        + ell(48, 62, 24, 17, c.main) + soft(52, 68, 15, 9, c.belly) + spots([[40, 56, 4], [52, 52, 3]], d)
        + leg(30, 74, 12, 20, c.main) + leg(62, 70, 12, 24, c.main) + neck('M62 52 Q 68 34 68 14', 11, c.main)
        + head(72, 12, 1.4, ell(72, 12, 10, 8.5, c.main) + eye(75, 10, 3.4) + cheek(68, 15) + smile(75, 16, 4));
      return tail(28, 62, 6, 46, 7, c.main) + leg(36, 70, 12, 20, d) + leg(58, 70, 12, 20, d)
        + ell(48, 62, 25, 18, c.main) + soft(52, 68, 15, 9, c.belly) + spots([[40, 54, 4], [52, 50, 3], [60, 58, 3.5]], d)
        + leg(28, 74, 12, 20, c.main) + leg(62, 74, 12, 20, c.main)
        + neck('M64 56 Q 74 44 76 30', 11, c.main)
        + head(78, 24, 1.45, ell(78, 24, 11, 9.5, c.main) + eye(82, 22, 3.6) + cheek(75, 27) + smile(82, 28, 5));
    },
    theropod: function (c) { // กินเนื้อ 2 ขา (สยามโมไทรันนัส ภูเวียงเวเนเตอร์ สยามแรปเตอร์)
      var d = dark(c.main, 0.18), s = '';
      s += tail(28, 62, 4, 54, 7, c.main) + leg(38, 68, 12, 22, d);
      s += ell(44, 62, 22, 17, c.main) + soft(48, 68, 14, 9, c.belly);
      if (c.feathers) s += path('M28 50 l -6 -8 l 8 2 l -3 -8 l 8 5 l 1 -7 l 5 8 z', c.feathers);
      s += leg(52, 70, 13, 22, c.main) + leg(58, 60, 5, 9, d);
      var h = ell(68, 40, 17, 14, c.main) + soft(74, 46, 11, 5, c.belly) + smile(73, 46, 7);
      if (c.crest) h += path('M58 28 q 8 -12 18 -4 q -8 -2 -14 6 z', c.accent);
      if (c.crest2) h += path('M58 30 q 4 -16 14 -10 q -6 0 -10 10 z', c.accent) + path('M64 29 q 6 -15 15 -7 q -6 -1 -11 8 z', c.accent); // หงอนคู่
      if (c.horn) h += path('M74 28 l 4 -9 l 4 9 z', c.belly);
      if (c.horn2) h += path('M64 29 l -3 -10 l 8 7 z', c.belly) + path('M72 28 l 1 -11 l 5 10 z', c.belly); // เขาเหนือตา
      h += eye(73, 36, 5) + cheek(64, 42) + soft(83, 39, 1.3, 1.3, OUT);
      return s + head(68, 40, 1.25, h);
    },
    spino: function (c) { // ใบเรือ ปากยาว (สยามโมซอรัส)
      var d = dark(c.main, 0.18);
      return tail(26, 64, 4, 56, 7, c.main) + leg(36, 70, 11, 20, d) + leg(56, 70, 11, 20, d)
        + path('M28 54 L 34 34 L 42 50 L 50 28 L 58 50 L 66 34 L 70 54 Z', c.sail)
        + ell(48, 63, 24, 16, c.main) + soft(52, 69, 15, 8, c.belly) + leg(30, 74, 11, 20, c.main) + leg(60, 74, 11, 20, c.main)
        + neck('M66 56 Q 70 50 72 46', 10, c.main)
        + head(76, 42, 1.2, ell(76, 42, 13, 10.5, c.main) + ell(88, 46, 8, 4.5, c.main) + smile(84, 48, 6)
          + eye(79, 39, 4.2) + cheek(72, 46));
    },
    ornithomimid: function (c) { // คล้ายนกกระจอกเทศ ขายาว มีขน (กินรีมิมัส)
      var d = dark(c.main, 0.18);
      return tail(30, 62, 8, 52, 5, c.main) + path('M10 50 l -6 -6 l 8 0 l -4 -7 l 8 4 l 2 -6 l 3 9 z', c.feathers)
        + leg(38, 68, 8, 24, d) + ell(44, 62, 19, 14, c.main) + soft(48, 67, 12, 7, c.belly)
        + path('M50 56 l -8 -10 l 8 2 l -2 -8 l 7 7 l 3 -6 l 1 10 z', c.feathers)
        + leg(48, 70, 8, 24, c.main) + neck('M58 54 Q 66 42 70 32', 8, c.main)
        + head(72, 26, 1.45, (c.crest ? path('M66 22 q 2 -12 10 -10 q -4 4 -2 10 z', c.accent) : '') + ell(72, 26, 9, 7.5, c.main) + path('M80 25 l 8 2 l -8 3 z', dark(c.belly, 0.12)) + eye(74, 24, 3.4) + cheek(69, 29) + smile(75, 29, 4));
    },
    ceratops: function (c) { // ปากนกแก้ว แผงคอเล็ก ขนแข็งที่หาง (พซิตตะโคซอรัส)
      var d = dark(c.main, 0.18);
      return tail(28, 64, 4, 56, 6, c.main) + line('M16 56 l -3 -9 M22 58 l -2 -10 M11 55 l -5 -7', c.accent, 2)
        + leg(36, 70, 11, 20, d) + ell(44, 64, 21, 16, c.main) + soft(48, 70, 14, 8, c.belly) + spots([[38, 58, 3], [52, 56, 2.5]], d)
        + leg(52, 72, 12, 20, c.main) + leg(58, 62, 5, 8, d)
        + head(68, 42, 1.25, (c.frill ? ell(56, 36, 13, 16, c.accent) : ell(58, 40, 8, 11, c.accent)) + ell(68, 42, 14, 12.5, c.main) + path('M79 40 q 8 2 6 8 q -4 -2 -8 -3 z', dark(c.belly, 0.12))
          + (c.horns ? path('M64 31 l 6 -15 l 2 14 z', c.belly) + path('M70 31 l 9 -13 l -2 14 z', c.belly) + path('M79 38 l 5 -7 l 0 8 z', c.belly) : '')
          + eye(72, 37, 4.4) + cheek(64, 46) + smile(73, 48, 4));
    },
    ornithopod: function (c) { // ปากเป็ด ขาหลังแข็งแรง (ราชสีมาซอรัส สิรินธรนา)
      var d = dark(c.main, 0.18);
      return tail(28, 62, 4, 50, 8, c.main) + leg(38, 68, 13, 22, d)
        + ell(46, 62, 23, 18, c.main) + soft(50, 68, 15, 9, c.belly) + spots([[36, 52, 3.5], [48, 48, 3], [58, 54, 3]], d)
        + leg(54, 72, 14, 22, c.main) + leg(62, 62, 5, 9, d)
        + neck('M62 52 Q 66 46 68 42', 12, c.main)
        + head(72, 38, 1.25, ell(72, 38, 14, 11, c.main) + ell(84, 43, 8, 5, c.belly) + smile(76, 45, 6)
          + (c.crest ? path('M66 29 q 6 -10 14 -2 q -6 -1 -12 5 z', c.accent) : '') + (c.tube ? path('M70 30 Q 60 18 46 20 q -2 4 2 5 Q 58 24 68 34 z', c.accent) : '')
          + eye(76, 34, 4.4) + cheek(68, 42));
    },
    runner: function (c) { // ตัวเล็ก วิ่งเร็ว ตาโต (มินิโมเคอร์เซอร์) · wings = ขนยาวที่แขน/หาง (อาร์คีออปเทอริกซ์ ไมโครแรปเตอร์ เวโลซีแรปเตอร์)
      var d = dark(c.main, 0.18);
      return (c.wings ? path('M34 62 l -24 -6 l 6 6 l -8 2 l 8 4 l -6 4 z', c.feathers) : '') + tail(32, 66, 6, 50, 4, c.main) + leg(40, 70, 7, 22, d)
        + (c.wings ? path('M46 58 q -6 -18 -22 -20 q 6 6 4 10 q 8 2 12 12 z', c.feathers) : '')
        + ell(44, 66, 15, 12, c.main) + soft(47, 70, 10, 6, c.belly) + leg(48, 72, 7, 22, c.main) + leg(54, 64, 4, 7, d)
        + neck('M54 60 Q 58 56 60 52', 7, c.main)
        + head(64, 46, 1.35, ell(64, 46, 12, 10.5, c.main) + soft(71, 51, 6, 3.2, c.belly) + eye(67, 43, 5.2) + cheek(60, 50) + smile(70, 52, 4));
    },
    stego: function (c) { // แผ่นกระดูกบนหลัง หางหนาม (สเตโกซอรัส)
      var d = dark(c.main, 0.18), plates = '';
      [[26, 52, 8], [36, 44, 11], [48, 40, 12], [60, 44, 10], [70, 52, 7]].forEach(function (p, i) { plates += path('M' + (p[0] - p[2] * 0.6) + ' ' + (p[1] + 8) + ' L ' + p[0] + ' ' + (p[1] - p[2]) + ' L ' + (p[0] + p[2] * 0.6) + ' ' + (p[1] + 8) + ' Z', i % 2 ? c.accent : c.sail); });
      return plates + tail(26, 62, 4, 58, 7, c.main) + line('M8 54 l -4 -8 M14 56 l -2 -9', c.belly, 3) + leg(34, 70, 11, 18, d) + leg(56, 70, 11, 18, d)
        + ell(46, 62, 26, 14, c.main) + soft(50, 68, 16, 7, c.belly) + leg(28, 72, 11, 18, c.main) + leg(62, 72, 11, 18, c.main)
        + head(78, 64, 1.3, ell(78, 64, 10, 8, c.main) + eye(81, 61, 3.4) + cheek(75, 67) + smile(81, 68, 4));
    },
    ankylo: function (c) { // เกราะทั้งตัว หางตะบอง (แองคิโลซอรัส)
      var d = dark(c.main, 0.2), knobs = '';
      [[30, 54], [40, 50], [50, 49], [60, 51], [70, 56], [36, 60], [48, 58], [60, 60]].forEach(function (p) { knobs += path('M' + (p[0] - 4) + ' ' + (p[1] + 2) + ' l 4 -6 l 4 6 z', c.accent); });
      return tail(24, 64, 6, 62, 5, c.main) + ell(6, 62, 7, 6, c.accent) + leg(32, 70, 12, 16, d) + leg(60, 70, 12, 16, d)
        + ell(48, 64, 28, 14, c.main) + knobs + soft(52, 70, 18, 5, c.belly) + leg(26, 72, 12, 16, c.main) + leg(66, 72, 12, 16, c.main)
        + head(82, 64, 1.3, ell(82, 64, 10, 8, c.main) + path('M74 58 l 2 -6 l 4 5 z', c.accent) + eye(85, 61, 3.4) + cheek(79, 67) + smile(85, 68, 4));
    },
    ptero: function (c) { // สัตว์เลื้อยคลานบินได้ ปีกกาง หงอนยาว (เทอราโนดอน)
      return path('M50 52 L 6 40 Q 20 60 44 62 Z', c.sail) + path('M50 52 L 94 40 Q 80 60 56 62 Z', c.sail)
        + ell(50, 58, 9, 11, c.main) + soft(50, 62, 6, 6, c.belly) + leg(44, 64, 4, 12, c.main) + leg(52, 64, 4, 12, c.main)
        + head(54, 36, 1.3, path('M50 34 L 30 24 L 52 30 Z', c.accent) + ell(54, 36, 8, 7, c.main) + path('M60 36 L 82 40 L 60 40 Z', c.belly) + eye(56, 34, 3.2) + cheek(51, 39) + smile(56, 39, 4));
    },
    pachy: function (c) { // หัวโดมหนา เดินสองขา (แพคีเซฟาโลซอรัส)
      var d = dark(c.main, 0.18);
      return tail(30, 64, 6, 54, 6, c.main) + leg(38, 68, 11, 22, d) + ell(44, 64, 19, 15, c.main) + soft(48, 70, 12, 7, c.belly)
        + leg(50, 70, 12, 22, c.main) + leg(56, 62, 4, 8, d) + neck('M56 56 Q 60 50 62 46', 9, c.main)
        + head(66, 40, 1.3, ell(66, 42, 12, 10, c.main) + path('M54 38 Q 56 22 68 24 Q 78 26 76 38 Z', c.accent) + spots([[56, 40, 1.6], [76, 40, 1.6]], c.belly)
          + eye(70, 41, 4) + cheek(63, 46) + smile(71, 48, 4));
    }
  };

  // ── สายพันธุ์ (id ตาม D1 species) · สีพาสเทลชุด A–E (ART-STYLE.md §3, §4.7) pal = ตัวอักษรชุด · ชมพู/ม่วงอ่อนใช้เฉพาะของโชว์ (หงอน ใบเรือ ขน แผงคอ โดม)
  //    สีเดิมก่อน 24 ต.ค. อยู่ใน dino3d.js (V1C) ใช้เฉพาะหน้าเทียบ ?dinostyle=v1 ──
  var S = {
    psittacosaurus:   { t: 'ceratops',     pal: 'D', main: '#b4c79a', belly: '#e9e4cc', accent: '#7f9a74' },
    kinnareemimus:    { t: 'ornithomimid', pal: 'B', main: '#a6d8c6', belly: '#f6f2e0', accent: '#78b39c', feathers: '#f6edcf' },
    minimocursor:     { t: 'runner',       pal: 'B', main: '#9dc7a6', belly: '#f5f0dc', accent: '#7ea393' },
    phuwiangosaurus:  { t: 'sauropod',     pal: 'A', main: '#82b8b0', belly: '#f4f1ea', accent: '#5d9890' },
    siamosaurus:      { t: 'spino',        pal: 'E', main: '#80a6d3', belly: '#e8e0cb', accent: '#5a7fb0', sail: '#f4ab9e' },
    ratchasimasaurus: { t: 'ornithopod',   pal: 'B', main: '#cfda9c', belly: '#f7f2dc', accent: '#a6b56f' },
    sirindhorna:      { t: 'ornithopod',   pal: 'D', main: '#b3bfa0', belly: '#e8e3d0', accent: '#b9a5dc', crest: true },
    siamotyrannus:    { t: 'theropod',     pal: 'C', main: '#f4c286', belly: '#f1e2c2', accent: '#cf8a45', horn: true },
    phuwiangvenator:  { t: 'theropod',     pal: 'A', main: '#5d9ca2', belly: '#f4f1ea', accent: '#2b657a', feathers: '#c0dccb' },
    siamraptor:       { t: 'theropod',     pal: 'C', main: '#e2b49c', belly: '#f0e0c8', accent: '#f0a0ad', crest: true },
    siamodon:         { t: 'ornithopod',   pal: 'B', main: '#86c19a', belly: '#f5f0dc', accent: '#64a07a' },
    vayuraptor:       { t: 'theropod',     pal: 'E', main: '#86accc', belly: '#e9e0c8', accent: '#3e6dab', feathers: '#d4e5f2' },
    isanosaurus:      { t: 'sauropod',     pal: 'C', main: '#f2a050', belly: '#ecdcba', accent: '#c55018' },
    nagatitan:        { t: 'sauropod',     pal: 'C', main: '#e3c466', belly: '#efe0bf', accent: '#c4943c' },
    uragasaurus:      { t: 'sauropod',     pal: 'E', main: '#a3a8cf', belly: '#ebe3cc', accent: '#6c79b4' },
    compsognathus:    { t: 'runner',       pal: 'B', main: '#b0d494', belly: '#f6f1dd', accent: '#86ad6e' },
    protoceratops:    { t: 'ceratops',     pal: 'D', main: '#c0ba95', belly: '#ece6cc', accent: '#e3c7a6', frill: true },
    oviraptor:        { t: 'ornithomimid', pal: 'A', main: '#8cc3c6', belly: '#f4f1ea', accent: '#ef9fbd', feathers: '#f7cddb', crest: true },
    iguanodon:        { t: 'ornithopod',   pal: 'D', main: '#7d9b82', belly: '#e8e3cc', accent: '#6c8a71' },
    triceratops:      { t: 'ceratops',     pal: 'D', main: '#90aaa0', belly: '#e7e1cb', accent: '#a9c0b5', frill: true, horns: true },
    stegosaurus:      { t: 'stego',        pal: 'D', main: '#c4b57c', belly: '#e9e4cb', accent: '#e6b48c', sail: '#f2a48a' },
    velociraptor:     { t: 'runner',       pal: 'D', main: '#aab0a0', belly: '#e9e4d2', accent: '#6f8396', feathers: '#c9b8e8', wings: true },
    ankylosaurus:     { t: 'ankylo',       pal: 'D', main: '#aca38c', belly: '#e9e2cd', accent: '#857c66' },
    pteranodon:       { t: 'ptero',        pal: 'E', main: '#a5d2e3', belly: '#eee6d0', accent: '#ef9f86', sail: '#f6c8a8' },
    parasaurolophus:  { t: 'ornithopod',   pal: 'A', main: '#7cc0cf', belly: '#f2efe6', accent: '#f0a6bf', tube: true },
    allosaurus:       { t: 'theropod',     pal: 'A', main: '#4f8e76', belly: '#f1eee6', accent: '#eda57e', crest: true },
    diplodocus:       { t: 'sauropod',     pal: 'B', main: '#bcd8b8', belly: '#f5f1e0', accent: '#8fb48b' },
    pachycephalosaurus: { t: 'pachy',      pal: 'E', main: '#aabde8', belly: '#ebe3cc', accent: '#b8a7e2' },
    dilophosaurus:    { t: 'theropod',     pal: 'A', main: '#74ad93', belly: '#f4f1ea', accent: '#f2a38f', crest2: true },
    tyrannosaurus:    { t: 'theropod',     pal: 'C', main: '#e8a878', belly: '#efdfc0', accent: '#c46f33' },
    spinosaurus:      { t: 'spino',        pal: 'E', main: '#6283bb', belly: '#e7dfc9', accent: '#4d6fa0', sail: '#f3b67e' },
    brachiosaurus:    { t: 'sauropod',     pal: 'A', main: '#4f8fa8', belly: '#f2efe4', accent: '#538d7b', tall: true },
    carnotaurus:      { t: 'theropod',     pal: 'C', main: '#ec8b6c', belly: '#f0dcc4', accent: '#c7684a', horn2: true },
    microraptor:      { t: 'runner',       pal: 'E', main: '#6f78bd', belly: '#e6e0d4', accent: '#5c66a3', feathers: '#b8a6e8', wings: true },
    archaeopteryx:    { t: 'runner',       pal: 'E', main: '#90b9c9', belly: '#ebe5d6', accent: '#6b8fa5', feathers: '#d4c6f0', wings: true },
    _unknown:         { t: 'runner',       main: '#9aa6a3', belly: '#dfe5e3', accent: '#6c7875' }
  };

  var wrap = function (inner, cls, label) { return '<svg' + A({ viewBox: '0 0 100 100', overflow: 'visible', class: 'dt-art' + (cls ? ' ' + cls : ''), role: 'img', 'aria-label': label || '' }) + '>' + inner + '</svg>'; };

  // DT-189 (Kelvin 1 พ.ย. "น่ารัก ๆ สีสันแนวโปเกม่อน"): ไอคอนใช้สีสดชุดเดียวกับตัว 3 มิติ (dino3d.js pop()) · S เก็บสีต้นฉบับ (cfg ให้ dino3d แปลงเอง)
  function popHex(h) {
    var n = parseInt(String(h).slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, hh = 0, ss = 0;
    if (d) { ss = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); hh = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hh /= 6; }
    ss = Math.min(0.9, ss * 1.6 + 0.2); l = Math.max(0.4, Math.min(0.66, 0.57 + (l - 0.62) * 0.5));
    var q = l < 0.5 ? l * (1 + ss) : l + ss - l * ss, p = 2 * l - q, f = function (t) { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    return '#' + [f(hh + 1 / 3), f(hh), f(hh - 1 / 3)].map(function (v) { return ('0' + Math.round(v * 255).toString(16)).slice(-2); }).join('');
  }
  var POPC = {};
  function popc(id) { var c = S[id] || S._unknown, k = S[id] ? id : '_unknown'; return POPC[k] || (POPC[k] = Object.assign({}, c, { main: popHex(c.main), accent: popHex(c.accent), sail: c.sail ? popHex(c.sail) : c.sail })); }
  function sprite(id, cls, label) {
    var c = popc(id);
    // เงาบนพื้น (ให้ดูยืนอยู่จริง) + <g class="bd"> = ตัวที่หายใจ/ขยับ (look.css, เฉพาะ .alive)
    return wrap('<ellipse class="sh" cx="50" cy="94" rx="30" ry="4.5" fill="rgba(40,30,20,.18)"/><g class="bd">' + T[c.t](c) + '</g>', cls, label);
  }

  // ── ไอคอน ──
  var I = {
    egg: function (col) { var d = dark(col, 0.2); return ell(50, 56, 27, 36, col) + soft(40, 40, 7, 10, 'rgba(255,255,255,.55)') + spots([[42, 66, 5], [60, 52, 4], [56, 76, 3.5], [34, 54, 3]], d); },
    bone: function () { var b = '#f6efdc'; return path('M28 34 a 9 9 0 1 0 -8 16 l 32 32 a 9 9 0 1 0 16 -8 a 9 9 0 1 0 8 -16 l -32 -32 a 9 9 0 1 0 -16 8 z', b); },
    print: function (col) { var c = col || '#4a3a2a'; return soft(50, 68, 16, 15, c) + '<ellipse' + A({ cx: 28, cy: 44, rx: 7, ry: 15, fill: c, transform: 'rotate(-28 28 44)' }) + '/>' + soft(50, 34, 7, 17, c) + '<ellipse' + A({ cx: 72, cy: 44, rx: 7, ry: 15, fill: c, transform: 'rotate(28 72 44)' }) + '/>'; }, // รอยเท้าสามนิ้ว
    trace: function (col) { // ร่องรอยโบราณ = รอยแยกเวลาเรืองแสง (สีตามประเภทสถานที่) บนกองหินแตก
      var c = col || '#7fe8ff';
      return '<ellipse' + A({ cx: 50, cy: 90, rx: 26, ry: 6, fill: c, opacity: 0.35 }) + '/>' + path('M24 92 l 8 -9 l 9 6 l 6 -5 l 9 5 l 8 -6 l 12 9 z', '#9c8f76')
        + path('M50 8 L 62 26 L 52 40 L 66 58 L 54 72 L 58 88 L 46 88 L 44 74 L 36 60 L 46 44 L 34 28 Z', c) + path('M50 16 L 56 27 L 48 40 L 59 58 L 50 70 L 52 84 L 49 84 L 47 72 L 42 60 L 51 44 L 42 28 Z', '#ffffff');
    },
    station: function (col) { // ศูนย์ติดตามปรากฏการณ์: เสาสัญญาณมือถือโครงเหล็ก ไฟยอดสีทีม
      var c = col || '#c9d3ff', st = '#8d97b0';
      return path('M30 94 h 40 v -5 h -40 z', '#6b7390') + line('M34 89 L 46 22 M66 89 L 54 22 M37 74 L 63 74 M40 56 L 60 56 M43 39 L 57 39 M37 74 L 60 56 M63 74 L 40 56 M40 56 L 57 39 M60 56 L 43 39', st, 3)
        + path('M38 16 h 6 v 14 h -6 z', '#f2f4f8') + path('M56 16 h 6 v 14 h -6 z', '#f2f4f8') + path('M47 14 h 6 v 14 h -6 z', '#f2f4f8')
        + line('M50 14 V 6', st, 2.5) + '<circle' + A({ cx: 50, cy: 6, r: 5, fill: c }) + '/>' + line('M38 16 h 24', c, 2.5);
    },
    brush: function () { return path('M18 82 l 40 -40 l 10 10 l -40 40 z', '#c98f1a') + path('M58 42 l 14 -14 l 10 10 l -14 14 z', '#e8d7b8') + line('M24 74 l 6 -6 M30 80 l 6 -6', '#7a5a14', 1.6); },
    hammer: function () { return path('M46 46 l 10 10 l -34 34 l -10 -10 z', '#a5783a') + path('M40 24 l 22 -12 l 24 24 l -12 22 z', '#8a9499'); },
    leaf: function () { return path('M20 80 Q 20 30 80 22 Q 78 78 20 80 Z', '#7bc47f') + line('M24 76 Q 40 50 74 28', '#3f7f44', 2); },
    meat: function () { return path('M30 70 a 22 22 0 1 1 40 -20 l 12 -10 l 8 8 l -10 12 a 22 22 0 0 1 -50 10 z', '#e07b7b') + soft(48, 52, 10, 8, '#f6b9b9') + soft(78, 40, 5, 5, '#f4e9d0'); }
  };
  function icon(kind, color, cls, label) { return wrap((I[kind] || I.bone)(color || '#f2c14e'), cls, label); }

  // ── ทุกอย่างเป็น 3 มิติ (Kelvin 24 ต.ค.): เมื่อโหลด three.js แล้ว ภาพไดโนเสาร์และไอคอนเป็นภาพเรนเดอร์ 3 มิติจาก dino3d.js / props3d.js
  //    (ภาพนิ่ง PNG ทำครั้งเดียวต่อชนิด) · ยังไม่พร้อม/ทำไม่ได้ = ภาพ SVG ด้านบนเหมือนเดิม ──
  var D3 = false, KINDS3 = { egg: 1, bone: 1, print: 1, trace: 1, station: 1, brush: 1, hammer: 1, leaf: 1, meat: 1, amber: 1 };
  var img = function (url, cls, label) { return '<img' + A({ src: url, class: 'dt-art d3' + (cls ? ' ' + cls : ''), alt: label || '', draggable: 'false', decoding: 'async' }) + '>'; };
  var sprite2 = sprite, icon2 = icon;
  sprite = function (id, cls, label) { var u = D3 && window.Props3D && window.Props3D.snap('dino', S[id] ? id : '_unknown'); return u ? img(u, cls, label) : sprite2(id, cls, label); };
  icon = function (kind, color, cls, label) { var u = D3 && KINDS3[kind] && window.Props3D && window.Props3D.snap(kind, kind === 'egg' || kind === 'print' || kind === 'trace' || kind === 'station' ? color : ''); return u ? img(u, cls, label) : icon2(kind, color, cls, label); };
  window.DinoArt = { use3d: function (on) { D3 = !!on && !!window.THREE && !!window.Props3D; return D3; }, is3d: function () { return D3; }, sprite: function (a, b, c) { return sprite(a, b, c); }, icon: function (a, b, c, d) { return icon(a, b, c, d); }, has: function (id) { return !!S[id]; }, color: function (id) { return popc(id).main; }, cfg: function (id) { return S[id] || S._unknown; } }; // cfg = โครงร่าง+สี ให้ dino3d.js ใช้ชุดเดียวกัน
})();
