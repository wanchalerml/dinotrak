/* DinoTrak — ดนตรีประกอบตามเหตุการณ์ (Kelvin 24 ต.ค. 2569: "เตรียมเสียงดนตรีไว้หลาย ๆ เหตุการณ์ ช่วงเดินไปหาไดโนเสาร์ ช่วงเข้าใกล้ ช่วงเจอไดโนเสาร์
   ดุร้ายเสียงตื่นเต้นระทึก และค่อย ๆ ผ่อนคลายลงจนถึงเชื่องเป็นดนตรีสนุกความรัก")
   · สังเคราะห์ด้วย Web Audio ทั้งหมด (ไม่มีไฟล์เสียง ไม่มีไลบรารี ไม่มีลิขสิทธิ์ต้องซื้อ) · โน้ต คอร์ด เบส กลอง เขียนไว้ในไฟล์นี้ทุกตัว
   · ทุกเพลงอยู่ในตระกูลคีย์ G เมเจอร์ / E ไมเนอร์ (คีย์คู่ขนาน) → เปลี่ยนเพลงแล้วต่อกันเนียน
     explore เดินสำรวจ (G เมเจอร์ 100 bpm มาริมบา) → approach เข้าใกล้ (E ไมเนอร์ 96→114 bpm หัวใจเต้น เครื่องสายย้ำ)
     → encounter/calm เจอตัว (E ไมเนอร์ 126 bpm กลองไทโกะ เครื่องสายสั้น ๆ แตรกระแทก) ยิ่งสงบยิ่งช้าลง กลองหาย คอร์ดเลื่อนไป G เมเจอร์ พิณ เซเลสตา
     → tame เชื่อง (G เมเจอร์ 112 bpm กล่องดนตรี พิซซิกาโต ตบมือ เพลงความรัก ~34 วิ แล้วกลับไปเดินสำรวจเอง) · fail ไม่สำเร็จ (วลีลงเบา ๆ แล้วกลับไปสำรวจ)
   · เปลี่ยนเพลงตรงจังหวะ (ห้อง/จังหวะ) แบบค่อย ๆ จาง ไม่มีเสียงคลิก · level เปลี่ยนแบบค่อย ๆ ไล่
   · เสียงเบากว่าเอฟเฟกต์ใน fx.js (เดินกลางแจ้งต้องได้ยินรถ) · หยุดเมื่อสลับไปแอปอื่น · เปิด/ปิดใน localStorage 'dino_music' (เริ่มหลังผู้ใช้แตะจอเท่านั้น)
   window.DinoMusic = { enabled(), toggle(), unlock(), state(name), level(x), hit(), miss(), stinger(name), current(), duck(on), _render(name | [[วินาที, ช่วงเพลง, level], …], level, seconds) } */
window.DinoMusic = (function () {
  'use strict';
  var noop = function () {}; // ctx.resume() ล้มแบบ promise บน Android ("Failed to start the audio device") — try/catch จับไม่ได้
  var AC = window.AudioContext || window.webkitAudioContext;
  var LOOK = 0.16, TICK = 40, CAP = 60, VOL = 0.28; // เบากว่าเอฟเฟกต์ fx.js ราว 6–8 dB

  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }

  // ── คอร์ด: b = เบส (MIDI), p = เสียงคอร์ดช่วงกลาง ──
  var CH = {
    G: { b: 43, p: [55, 59, 62] }, Em: { b: 40, p: [52, 55, 59] }, C: { b: 36, p: [52, 55, 60] }, D: { b: 38, p: [54, 57, 62] },
    Bm: { b: 47, p: [54, 59, 62] }, Am: { b: 45, p: [52, 57, 60] }, B: { b: 47, p: [51, 54, 59] }
  };
  function arp(c) { return c.p.concat(c.p.map(function (m) { return m + 12; })); }
  // โน้ตทำนอง: [ตำแหน่งในห้อง (1/16), MIDI, ยาว (1/16)]
  function mel(list, i, fn) { if (list) for (var k = 0; k < list.length; k++) if (list[k][0] === i) fn(list[k]); }

  // เดินสำรวจ: 16 ห้อง (A 8 + B 8) · รอบที่ 2 ทำนองขึ้นอ็อกเทฟบนเซเลสตา · รอบที่ 3 พักทำนองเหลือพิณ (ฟังนาน ๆ ไม่เบื่อ)
  var EXP_CH = ['G', 'Em', 'C', 'D', 'G', 'Em', 'C', 'D', 'C', 'D', 'Bm', 'Em', 'C', 'D', 'G', 'G'];
  var EXP_MEL = [
    [[0, 71, 2], [2, 74, 2], [4, 79, 4], [10, 76, 2], [12, 74, 4]],
    [[0, 76, 6], [8, 74, 2], [10, 71, 2], [12, 69, 4]],
    [[0, 67, 2], [2, 69, 2], [4, 71, 4], [8, 76, 4], [12, 74, 4]],
    [[0, 69, 8], [10, 66, 2], [12, 69, 4]],
    [[0, 71, 2], [2, 74, 2], [4, 79, 4], [8, 81, 2], [10, 79, 2], [12, 76, 4]],
    [[0, 79, 4], [4, 76, 4], [8, 74, 6]],
    [[0, 76, 2], [2, 74, 2], [4, 72, 2], [6, 71, 2], [8, 69, 4], [12, 67, 4]],
    [[0, 69, 4], [4, 66, 4], [8, 62, 8]],
    [[0, 64, 4], [4, 67, 4], [8, 72, 8]],
    [[0, 74, 6], [6, 72, 2], [8, 69, 8]],
    [[0, 71, 4], [4, 74, 4], [8, 78, 8]],
    [[0, 79, 6], [6, 78, 2], [8, 76, 8]],
    [[0, 76, 4], [4, 74, 2], [6, 72, 2], [8, 76, 4], [12, 79, 4]],
    [[0, 78, 8], [8, 81, 8]],
    [[0, 79, 4], [4, 74, 4], [8, 71, 4], [12, 74, 4]],
    [[0, 79, 12]]
  ];
  // เข้าใกล้: ไกล = คอร์ดนิ่ง ใกล้ = คอร์ดตึง (B เมเจอร์ = เสียงนำกลับ E ไมเนอร์)
  var APP_A = ['Em', 'Em', 'C', 'D'], APP_B = ['Em', 'C', 'Am', 'B'];
  // เจอตัว/จับ: 3 ระดับ (ตึง · มีหวัง · อบอุ่น) เลือกทุกห้องตามความสงบ แต่ละระดับมีทำนองของตัวเอง
  var BAT = {
    tense: { ch: ['Em', 'C', 'D', 'B', 'Em', 'C', 'Am', 'B'], mel: [
      [[0, 64, 3], [3, 71, 3], [6, 76, 4], [10, 74, 2], [12, 71, 4]], [[0, 72, 6], [6, 71, 2], [8, 67, 4], [12, 69, 4]],
      [[0, 74, 3], [3, 72, 3], [6, 71, 2], [8, 69, 4], [12, 66, 4]], [[0, 71, 8], [8, 75, 4], [12, 78, 4]],
      [[0, 76, 3], [3, 79, 3], [6, 83, 4], [10, 81, 2], [12, 79, 4]], [[0, 79, 6], [6, 76, 2], [8, 72, 8]],
      [[0, 72, 3], [3, 76, 3], [6, 81, 4], [10, 79, 2], [12, 76, 4]], [[0, 75, 8], [8, 71, 8]]] },
    hope: { ch: ['Em', 'C', 'G', 'D', 'C', 'D', 'Em', 'D'], mel: [
      [[0, 71, 8], [8, 74, 4], [12, 76, 4]], [[0, 79, 8], [8, 76, 8]], [[0, 74, 6], [6, 71, 2], [8, 74, 8]], [[0, 78, 8], [8, 81, 8]],
      [[0, 79, 4], [4, 76, 4], [8, 72, 8]], [[0, 74, 4], [4, 78, 4], [8, 81, 8]], [[0, 79, 8], [8, 76, 8]], [[0, 78, 16]]] },
    warm: { ch: ['G', 'D', 'Em', 'C', 'G', 'D', 'C', 'D'], mel: [
      [[0, 79, 4], [4, 78, 2], [6, 79, 2], [8, 83, 8]], [[0, 81, 4], [4, 78, 4], [8, 74, 8]], [[0, 76, 4], [4, 79, 4], [8, 83, 4], [12, 81, 4]], [[0, 79, 8], [8, 76, 8]],
      [[0, 79, 4], [4, 83, 4], [8, 86, 8]], [[0, 81, 4], [4, 78, 4], [8, 81, 8]], [[0, 79, 4], [4, 76, 4], [8, 72, 8]], [[0, 74, 4], [4, 78, 4], [8, 81, 8]]] }
  };
  // กลองไทโกะ: X ใหญ่ x เล็ก · ห้องที่ 4 ของวลี = ไล่กลองส่ง
  var TAIKO = ['X..x..X.X..x..x.', 'X..x..X.X.x.X..x', 'X..x..X.X..x..x.', 'X.x.X.x.X.xxXxXx'];
  // เพลงความรัก (เชื่อง): 8 ห้อง เล่น 2 รอบ รอบสองมีระฆังแก้วอ็อกเทฟบน + พิณสอดทำนอง
  var TAME_CH = ['G', 'Bm', 'C', 'D', 'G', 'Em', 'C', 'G'];
  var TAME_MEL = [
    [[0, 71, 2], [2, 74, 2], [4, 79, 6], [10, 78, 2], [12, 79, 4]], [[0, 78, 4], [4, 74, 4], [8, 71, 8]],
    [[0, 72, 2], [2, 76, 2], [4, 79, 6], [10, 81, 2], [12, 79, 4]], [[0, 78, 8], [8, 74, 4], [12, 76, 4]],
    [[0, 79, 2], [2, 83, 2], [4, 86, 6], [10, 83, 2], [12, 81, 4]], [[0, 79, 4], [4, 76, 4], [8, 83, 8]],
    [[0, 81, 4], [4, 79, 4], [8, 78, 4], [12, 81, 4]], [[0, 79, 12]]
  ];

  // ── เครื่องดนตรี: ตำแหน่งซ้าย-ขวา + ปริมาณเสียงก้อง ──
  var INST = {
    marimba: { pan: -0.22, rev: 0.22 }, celesta: { pan: 0.25, rev: 0.42 }, glock: { pan: 0.32, rev: 0.45 }, harp: { pan: -0.3, rev: 0.4 },
    pizz: { pan: 0.22, rev: 0.22 }, bass: { pan: 0, rev: 0.04 }, pad: { pan: 0, rev: 0.55 }, stac: { pan: -0.18, rev: 0.16 }, stac2: { pan: 0.38, rev: 0.22 },
    lead: { pan: 0.08, rev: 0.32 }, brass: { pan: -0.1, rev: 0.26 }, drum: { pan: 0, rev: 0.14 }, perc: { pan: 0.28, rev: 0.1 }, heart: { pan: 0, rev: 0.04 }, fx: { pan: 0, rev: 0.4 }
  };

  // ── เพลงแต่ละช่วง: step(E, s, t, L, sp) ถูกเรียกทุก 1/16 โน้ต (s = ลำดับในเพลง, L = ระดับที่ไล่แล้ว, sp = วินาทีต่อ 1/16) ──
  var CUES = {
    explore: { key: 'G major', bars: 16, swing: 0.1, trim: 1.0, bpm: function () { return 100; },
      step: function (E, s, t, L, sp) {
        var bar = s >> 4, i = s & 15, c = E.cur = CH[EXP_CH[bar]], v = E.loop % 3, b = E.b.bind(E);
        if (i === 0) E.pad(b('pad'), t, c.p, 16 * sp, 0.045, 1100);
        if (i === 0) E.pluck(b('bass'), t, c.b, 5 * sp, 0.5);
        else if (i === 8) E.pluck(b('bass'), t, c.b + 7, 3 * sp, 0.36);
        else if (i === 14 && (bar & 1)) E.pluck(b('bass'), t, c.b + 12, sp, 0.22);
        if (v === 0) mel(EXP_MEL[bar], i, function (n) { E.marimba(b('marimba'), t, n[1], n[2] * sp, 0.6); });
        else if (v === 1) { mel(EXP_MEL[bar], i, function (n) { if (n[2] >= 4) E.celesta(b('celesta'), t, n[1] + 12, n[2] * sp, 0.34); }); if ((i & 3) === 2) E.marimba(b('marimba'), t, c.p[(i >> 2) % 3] + 12, sp, 0.22); }
        else if (!(i & 1)) E.harp(b('harp'), t, arp(c)[[0, 1, 2, 3, 4, 3, 2, 1][(i >> 1) & 7]], 2 * sp, 0.3);
        if (!(i & 1)) E.shaker(b('perc'), t, (i & 3) === 2 ? 0.42 : 0.2);
        if (i === 0) E.kick(b('drum'), t, 0.55); else if (i === 8 || (i === 10 && (bar & 3) === 3)) E.kick(b('drum'), t, 0.32);
        if ((i === 4 || i === 12) && (bar > 0 || E.loop > 0)) E.click(b('perc'), t, 0.32);
        if ((bar & 3) === 3 && i === 14) E.glock(b('glock'), t, bar & 4 ? 91 : 86, sp, 0.2);
      } },
    approach: { key: 'E minor', bars: 8, trim: 1.0, bpm: function (L) { return 96 + 18 * L; },
      step: function (E, s, t, L, sp) {
        var bar = s >> 4, i = s & 15, c = E.cur = CH[(L < 0.5 ? APP_A : APP_B)[bar & 3]], b = E.b.bind(E), hv = 0.3 + 0.55 * L;
        if (i === 0) E.pad(b('pad'), t, [c.b + 12, c.b + 19, c.p[1] + 12], 16 * sp, 0.04, 650 + 900 * L);
        if (i === 0 || i === 8) E.pluck(b('bass'), t, c.b, 6 * sp, 0.38);
        // หัวใจเต้น ตุบ-ตุบ (ใกล้มาก = เต้นถี่ขึ้นเท่าตัว)
        if (i === 0 || i === 8 || (L > 0.7 && (i === 4 || i === 12))) E.heart(b('heart'), t, hv, false);
        if (i === 2 || i === 10 || (L > 0.7 && (i === 6 || i === 14))) E.heart(b('heart'), t, hv * 0.7, true);
        if (!(i & 1)) E.stac(b('stac'), t, [c.b + 12, c.b + 19, c.b + 24, c.b + 19][(i >> 1) & 3], sp, 0.12 + 0.5 * L, 500 + 2600 * L);
        if (L < 0.45 && (bar === 0 || bar === 4)) mel(EXP_MEL[bar === 0 ? 0 : 1], i, function (n) { E.marimba(b('marimba'), t, n[1], n[2] * sp, 0.5 * (0.45 - L) / 0.45); });
        if (L > 0.6) E.stac(b('stac2'), t, (i & 1 ? c.p[2] : c.p[1]) + 12, sp * 0.8, (L - 0.6) * 0.55, 3200);
        if (L > 0.45 && i === 0 && (bar & 1)) E.taiko(b('drum'), t, (L - 0.45) * 0.8, true);
        if (L > 0.75 && bar === 7 && i === 0) E.riser(b('fx'), t, 16 * sp, (L - 0.75) * 1.1);
      } },
    battle: { key: 'E minor → G major', bars: 8, trim: 0.92, bpm: function (L) { return 126 - 30 * L; },
      step: function (E, s, t, L, sp) {
        var bar = s >> 4, i = s & 15, b = E.b.bind(E), k = L < 0.34 ? 'tense' : L < 0.67 ? 'hope' : 'warm', P = BAT[k], c = E.cur = CH[P.ch[bar]];
        var dr = Math.pow(1 - L, 1.5), ch = TAIKO[bar & 3].charAt(i);
        if (i === 0) E.pad(b('pad'), t, c.p, 16 * sp, 0.022 + 0.06 * L, 900 + 1500 * L);
        // กลองไทโกะ: ดุร้ายเต็มที่ → ค่อย ๆ หายเมื่อจับ
        if (dr > 0.03 && ch !== '.') E.taiko(b('drum'), t, dr * (ch === 'X' ? 0.72 : 0.4), ch === 'X');
        // เครื่องสายสั้น ๆ ย้ำจังหวะ (1/16 → 1/8 เมื่อเริ่มจับ)
        if (L < 0.8 && (L < 0.5 || !(i & 1))) E.stac(b('stac'), t, [c.b + 12, c.b + 12, c.b + 19, c.b + 12, c.b + 24, c.b + 12, c.b + 19, c.b + 12][i & 7], sp, ((1 - L) * 0.5 + 0.05) * ((i & 3) ? 0.7 : 1), 1400 + 1400 * (1 - L));
        // แตรกระแทก
        var bv = Math.max(0, 1 - 1.8 * L);
        if (bv > 0 && k === 'tense') { if ((bar & 3) === 3) { if (i === 0) E.brass(b('brass'), t, c.p.concat([c.p[0] + 12]), 10 * sp, bv * 0.42); } else if (i === 0 || i === 6 || i === 10) E.brass(b('brass'), t, c.p.concat([c.p[0] + 12]), (i === 6 ? 2 : i === 10 ? 4 : 3) * sp, bv * 0.42); }
        else if (bv > 0 && i === 0) E.brass(b('brass'), t, c.p, 6 * sp, bv * 0.32);
        if (k === 'tense' && (bar & 3) === 3 && i === 8) E.swell(b('fx'), t, 8 * sp, 0.3 * (1 - L));
        // ทำนอง: ตึง = แตร/เครื่องสายนำ · มีหวัง = เครื่องสายนุ่ม · อบอุ่น = เซเลสตา + พิณ
        mel(P.mel[bar], i, function (n) {
          if (k === 'tense') E.lead(b('lead'), t, n[1], n[2] * sp, 0.42 * (1 - 0.7 * L), 2600);
          else if (k === 'hope') E.lead(b('lead'), t, n[1], n[2] * sp, 0.38, 1600);
          else { E.celesta(b('celesta'), t, n[1], n[2] * sp, 0.44); E.harp(b('harp'), t, n[1] - 12, n[2] * sp, 0.16); }
        });
        // พิณไล่คอร์ด (เริ่มจับ → ชัดขึ้น)
        var hv = clamp((L - 0.2) / 0.5, 0, 1) * 0.36;
        if (hv > 0.02 && (L > 0.6 || !(i & 1))) E.harp(b('harp'), t, arp(c)[[0, 1, 2, 3, 4, 5, 4, 3][i & 7]], 2 * sp, hv);
        // เบส
        if (k === 'tense') { if (!(i & 1)) E.pluck(b('bass'), t, c.b + (i === 6 || i === 14 ? 12 : 0), 1.5 * sp, 0.42); }
        else if (k === 'hope') { if (i === 0 || i === 6 || i === 8 || i === 12) E.pluck(b('bass'), t, c.b + (i === 12 ? 7 : 0), 2 * sp, 0.4); }
        else if (i === 0) E.bassW(b('bass'), t, c.b, 6 * sp, 0.5); else if (i === 8) E.bassW(b('bass'), t, c.b + 7, 4 * sp, 0.4); else if (i === 14) E.bassW(b('bass'), t, c.b + 12, sp, 0.3);
        // จังหวะสบาย ๆ เมื่อใกล้เชื่อง
        if (L > 0.6) { var wv = (L - 0.6) / 0.4; if (i === 0 || i === 8) E.kick(b('drum'), t, 0.4 * wv); if (!(i & 1)) E.shaker(b('perc'), t, 0.25 * wv); if (L > 0.85 && (i === 4 || i === 12)) E.clap(b('perc'), t, 0.22); }
      } },
    tame: { key: 'G major', bars: 16, swing: 0.08, trim: 1.0, after: { loops: 1, to: 'explore' }, bpm: function () { return 112; },
      step: function (E, s, t, L, sp) {
        var bar = s >> 4, i = s & 15, b = E.b.bind(E), c = E.cur = CH[TAME_CH[bar & 7]], two = bar >= 8;
        if (i === 0) E.pad(b('pad'), t, c.p, 16 * sp, 0.035, 1500);
        mel(TAME_MEL[bar & 7], i, function (n) { E.celesta(b('celesta'), t, n[1], n[2] * sp, 0.5); if (two) E.glock(b('glock'), t, n[1] + 12, n[2] * sp, 0.16); });
        if (two && !(i & 1) && (i & 3) === 2) E.harp(b('harp'), t, arp(c)[(i >> 1) % 6], 2 * sp, 0.18);
        if ((i & 3) === 2) { E.pizz(b('pizz'), t, c.p[1] + 12, sp, 0.3); E.pizz(b('pizz'), t, c.p[2] + 12, sp, 0.24); }
        if (i === 4 || i === 12) E.clap(b('perc'), t, 0.32);
        if (i === 0 || i === 8) E.kick(b('drum'), t, 0.42);
        E.shaker(b('perc'), t, (i & 1) ? 0.1 : 0.2);
        if (i === 0) E.bassW(b('bass'), t, c.b, 4 * sp, 0.5); else if (i === 6) E.bassW(b('bass'), t, c.b + 7, 2 * sp, 0.36); else if (i === 8) E.bassW(b('bass'), t, c.b, 4 * sp, 0.44); else if (i === 12) E.bassW(b('bass'), t, c.b + 12, 2 * sp, 0.32);
        if ((bar & 3) === 3 && (i === 12 || i === 13 || i === 14)) E.glock(b('glock'), t, [86, 91, 95][i - 12], sp, 0.2);
      } },
    fail: { key: 'E minor', bars: 3, trim: 1.1, after: { loops: 1, to: 'explore' }, bpm: function () { return 76; },
      step: function (E, s, t, L, sp) {
        var bar = s >> 4, i = s & 15, b = E.b.bind(E), c = E.cur = CH[['Em', 'C', 'Em'][bar]];
        if (i === 0 && bar < 2) { E.pad(b('pad'), t, c.p, 16 * sp, 0.05, 900); E.bassW(b('bass'), t, c.b, 14 * sp, 0.36); }
        if (bar === 0 && !(i & 3)) E.celesta(b('celesta'), t, [71, 69, 67, 66][i >> 2], 4 * sp, 0.36);
        if (bar === 1 && i === 0) E.celesta(b('celesta'), t, 64, 12 * sp, 0.36);
      } }
  };
  var CUE_OF = { off: null, explore: 'explore', approach: 'approach', encounter: 'battle', calm: 'battle', tame: 'tame', fail: 'fail' };

  // ── เครื่องเสียง 1 ชุดต่อ AudioContext (ใช้ทั้งตอนเล่นจริงและตอนเรนเดอร์ออฟไลน์ทดสอบ) ──
  function Engine(ctx) {
    var E = this; E.ctx = ctx; E.vs = [];
    E.master = ctx.createGain(); E.master.gain.value = VOL;
    E.comp = ctx.createDynamicsCompressor();
    E.comp.threshold.value = -16; E.comp.knee.value = 10; E.comp.ratio.value = 3; E.comp.attack.value = 0.01; E.comp.release.value = 0.25;
    E.mix = ctx.createGain(); E.mix.connect(E.comp); E.comp.connect(E.master); E.master.connect(ctx.destination);
    // เสียงก้อง: impulse response สร้างเอง (สัญญาณรบกวนสเตอริโอค่อย ๆ จาง 1.8 วิ)
    var sr = ctx.sampleRate, n = Math.floor(sr * 1.8), ir = ctx.createBuffer(2, n, sr);
    for (var ch = 0; ch < 2; ch++) { var d = ir.getChannelData(ch); for (var i = 0; i < n; i++) { var k = i / n; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - k, 3.2) * (i < sr * 0.012 ? i / (sr * 0.012) : 1); } }
    // แผนด่วน 25 ต.ค.: บางเครื่องโยน "ConvolverNode sample rate 48000 vs 32000" → ใช้อัตราของเครื่องเสมอ (unlock) และถ้ายังพัง = ไม่มีเสียงก้อง (เพลงยังเล่น)
    E.verb = null; try { E.verb = ctx.createConvolver(); E.verb.buffer = ir; var vo = ctx.createGain(); vo.gain.value = 0.55; E.verb.connect(vo); vo.connect(E.mix); } catch (e) { E.verb = ctx.createGain(); E.verb.gain.value = 0; }
    // สัญญาณรบกวนชุดเดียวใช้ซ้ำทุกเสียงกลอง
    var nn = sr * 4; E.noise = ctx.createBuffer(1, nn, sr); var nd = E.noise.getChannelData(0); for (var j = 0; j < nn; j++) nd[j] = Math.random() * 2 - 1;
    E.state = 'off'; E.cueName = null; E.chain = null; E.pending = null; E.s = 0; E.loop = 0; E.next = 0; E.L = 0; E.target = 0; E.bpm = 100; E.hitN = 0; E.cur = null;
    E.st = E.mkChain(1);
  }
  var P = Engine.prototype;
  P.gain = function (v) { var g = this.ctx.createGain(); g.gain.value = v; return g; };
  P.mkChain = function (v) { var c = { g: this.gain(v), w: this.gain(v), ins: {} }; c.g.connect(this.mix); c.w.connect(this.verb); return c; };
  P.bus = function (c, name) {
    var x = c.ins[name]; if (x) return x;
    var I = INST[name] || { pan: 0, rev: 0.2 }, inp = this.gain(1), p = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (p) { p.pan.value = I.pan; inp.connect(p); p.connect(c.g); } else inp.connect(c.g);
    if (I.rev) { var s = this.gain(I.rev); inp.connect(s); s.connect(c.w); }
    return (c.ins[name] = inp);
  };
  P.b = function (name) { return this.bus(this.chain, name); };
  P.sb = function (name) { return this.bus(this.st, name); };
  // จำกัดจำนวนเสียงพร้อมกัน (มือถือ) · pri 2 = ห้ามตัด
  P.room = function (t, end, pri) {
    var vs = this.vs; if (vs.length > CAP) { for (var i = vs.length - 1; i >= 0; i--) if (vs[i] < t) vs.splice(i, 1); }
    if (vs.length >= CAP && !pri) return false; vs.push(end); return true;
  };
  P.o = function (type, f, t, end, dest) { var o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(dest); o.start(t); o.stop(end); return o; };
  // เปลือกเสียงแบบดีด/ตี (ขึ้นเร็ว จางแบบ exponential) และแบบลากยาว (ค้างถึง end แล้วปล่อย)
  P.g = function (dest, t, a, v, dec) { var g = this.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setTargetAtTime(0, t + a, dec); g.connect(dest); return g; };
  P.gs = function (dest, t, a, v, end, rel) { var g = this.ctx.createGain(), h = Math.max(t + a, end); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, h); g.gain.setTargetAtTime(0, h, rel); g.connect(dest); return g; };
  P.flt = function (dest, type, f, q) { var b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q || 0.7; b.connect(dest); return b; };
  // ฟิลเตอร์ใช้ร่วมต่อเครื่องดนตรี (ไม่สร้างใหม่ทุกโน้ต = เบาเครื่อง)
  P.sf = function (b, type, f, q) { var k = type + f + '|' + (q || 0), c = b._f || (b._f = {}); return c[k] || (c[k] = this.flt(b, type, f === 'var' ? 1800 : f, q)); };
  P.nz = function (t, dur, dest) { var s = this.ctx.createBufferSource(); s.buffer = this.noise; s.connect(dest); s.start(t, Math.random() * 2, dur); return s; };

  // ── เครื่องดนตรีสังเคราะห์ ──
  P.marimba = function (b, t, m, d, v) { if (!this.room(t, t + 1.1)) return; var f = hz(m); this.o('sine', f, t, t + 1.1, this.g(b, t, 0.003, v * 0.5, 0.26)); this.o('sine', f * 3.99, t, t + 0.4, this.g(b, t, 0.002, v * 0.14, 0.045)); };
  P.celesta = function (b, t, m, d, v) {
    var dec = 0.42 + Math.min(0.4, d * 0.3), end = t + dec * 5; if (!this.room(t, end, 1)) return; var f = hz(m);
    this.o('sine', f, t, end, this.g(b, t, 0.002, v * 0.42, dec));
    this.o('sine', f * 2, t, t + 1.0, this.g(b, t, 0.002, v * 0.11, 0.16)); this.o('sine', f * 5.04, t, t + 0.3, this.g(b, t, 0.001, v * 0.045, 0.028));
  };
  P.glock = function (b, t, m, d, v) { if (!this.room(t, t + 1.4)) return; var f = hz(m); this.o('sine', f, t, t + 1.4, this.g(b, t, 0.001, v * 0.38, 0.34)); this.o('sine', f * 2.76, t, t + 0.5, this.g(b, t, 0.001, v * 0.14, 0.07)); };
  P.harp = function (b, t, m, d, v) { if (!this.room(t, t + 1.6)) return; var f = hz(m); this.o('triangle', f, t, t + 1.6, this.g(b, t, 0.004, v * 0.5, 0.38)); this.o('sine', f * 2, t, t + 0.5, this.g(b, t, 0.003, v * 0.1, 0.1)); };
  P.pizz = function (b, t, m, d, v) { if (!this.room(t, t + 0.45)) return; var f = hz(m); this.o('triangle', f, t, t + 0.45, this.g(b, t, 0.003, v * 0.5, 0.085)); this.o('sine', f * 2, t, t + 0.2, this.g(b, t, 0.002, v * 0.12, 0.035)); };
  // เบสดีด (ฟิลเตอร์ปิดเร็ว) / เบสนุ่ม (ไซน์ + ฮาร์มอนิกให้ลำโพงมือถือได้ยิน)
  P.pluck = function (b, t, m, d, v) {
    var dec = Math.max(0.08, Math.min(0.4, d * 0.6)), end = t + 0.005 + dec * 5; if (!this.room(t, end, 1)) return; var f = hz(m), lp = this.flt(b, 'lowpass', f * 9, 2);
    lp.frequency.setValueAtTime(f * 9, t); lp.frequency.exponentialRampToValueAtTime(f * 2.4, t + 0.22); // อัตโนมัติที่มีจุดจบ (ฟิลเตอร์ไม่ต้องคำนวณทุกตัวอย่างตลอดไป)
    this.o('sawtooth', f, t, end, this.g(lp, t, 0.005, v * 0.5, dec));
  };
  P.bassW = function (b, t, m, d, v) { if (!this.room(t, t + d + 0.6, 1)) return; var f = hz(m), g = this.gs(b, t, 0.012, v * 0.5, t + d, 0.09); this.o('sine', f, t, t + d + 0.6, g); this.o('triangle', f * 2, t, t + d + 0.6, this.gs(b, t, 0.012, v * 0.12, t + d, 0.08)); };
  // แพด: ซอว์ 2 ตัวต่อโน้ต จูนต่างกันนิด ผ่านฟิลเตอร์ต่ำ ขึ้นช้า
  P.pad = function (b, t, ms, d, v, cut) {
    if (!this.room(t, t + d + 1.6, 2)) return; var lp = this.flt(b, 'lowpass', cut || 1200, 0.6), g = this.gs(lp, t, Math.min(0.5, d * 0.3), v, t + d, 0.35), e = t + d + 1.6, self = this;
    ms.forEach(function (m) { var f = hz(m); self.o('sawtooth', f * 1.004, t, e, g); self.o('sawtooth', f * 0.996, t, e, g); });
  };
  P.stac = function (b, t, m, d, v, cut) { if (!this.room(t, t + 0.32)) return; var f = hz(m), lp = this.sf(b, 'lowpass', 'var', 0.8), g = this.g(lp, t, 0.005, v * 0.32, 0.065); lp.frequency.setValueAtTime(cut || 1800, t); this.o('sawtooth', f, t, t + 0.32, g); this.o('sawtooth', f * 1.007, t, t + 0.32, g); };
  // เสียงนำ (เครื่องสาย/แตรนำ): ฟิลเตอร์เปิดตอนเริ่มโน้ต + สั่นเสียง (vibrato) เมื่อโน้ตยาว
  P.lead = function (b, t, m, d, v, cut) {
    var stop = t + d + 0.6; if (!this.room(t, stop, 2)) return; var f = hz(m), lp = this.ctx.createBiquadFilter(), c = this.ctx;
    lp.type = 'lowpass'; lp.Q.value = 1; lp.frequency.setValueAtTime(cut * 0.4, t); lp.frequency.linearRampToValueAtTime(cut, t + 0.06); lp.frequency.linearRampToValueAtTime(cut * 0.7, t + 0.4); lp.connect(b);
    var g = this.gs(lp, t, 0.03, v * 0.28, t + d, 0.12), o1 = this.o('sawtooth', f, t, stop, g), o2 = this.o('triangle', f * 1.005, t, stop, g);
    if (d > 0.55) { var lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.007, t + 0.45); lfo.connect(lg); lg.connect(o1.frequency); lfo.start(t + 0.2); lfo.stop(stop); }
  };
  P.brass = function (b, t, ms, d, v) {
    var stop = t + d + 0.4; if (!this.room(t, stop, 1)) return; var lp = this.ctx.createBiquadFilter(), self = this;
    lp.type = 'lowpass'; lp.Q.value = 1.2; lp.frequency.setValueAtTime(350, t); lp.frequency.linearRampToValueAtTime(2600, t + 0.045); lp.frequency.linearRampToValueAtTime(900, t + 0.35); lp.connect(b);
    var g = this.gs(lp, t, 0.02, v * 0.2, t + d, 0.08);
    ms.forEach(function (m) { var f = hz(m); self.o('sawtooth', f, t, stop, g); if (ms.length < 4) self.o('sawtooth', f * 1.004, t, stop, g); });
  };
  // กลอง: ไทโกะ (ไซน์ลดระดับเสียง + เสียงหนังกลอง) · กลองเบานุ่ม · เขย่า · ไม้เคาะ · ตบมือ · ฉาบไล่ขึ้น · เสียงลมไล่ขึ้น · หัวใจ
  P.taiko = function (b, t, v, big) {
    var end = t + (big ? 1.4 : 0.75); if (!this.room(t, end, 2)) return; var o = this.o('sine', big ? 105 : 170, t, end, this.g(b, t, 0.002, v * 0.9, big ? 0.26 : 0.13));
    o.frequency.exponentialRampToValueAtTime(big ? 46 : 85, t + 0.25); this.nz(t, 0.2, this.g(this.sf(b, 'lowpass', 1100), t, 0.001, v * (big ? 0.5 : 0.35), 0.035));
  };
  P.kick = function (b, t, v) { if (!this.room(t, t + 0.6, 1)) return; var o = this.o('sine', 95, t, t + 0.6, this.g(b, t, 0.002, v * 0.8, 0.13)); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); };
  P.shaker = function (b, t, v) { if (!this.room(t, t + 0.15)) return; this.nz(t, 0.12, this.g(this.sf(b, 'highpass', 7000), t, 0.004, v * 0.22, 0.022)); };
  P.click = function (b, t, v) { if (!this.room(t, t + 0.08)) return; this.nz(t, 0.06, this.g(this.sf(b, 'bandpass', 3200, 3), t, 0.001, v * 0.5, 0.012)); };
  P.clap = function (b, t, v) {
    if (!this.room(t, t + 0.4)) return; var g = this.ctx.createGain(), G = g.gain, a = v * 0.6;
    G.setValueAtTime(0, t); G.setValueAtTime(a, t + 0.001); G.setValueAtTime(a * 0.15, t + 0.009); G.setValueAtTime(a, t + 0.012); G.setValueAtTime(a * 0.15, t + 0.02); G.setValueAtTime(a, t + 0.023); G.setTargetAtTime(0, t + 0.025, 0.045);
    g.connect(this.sf(b, 'bandpass', 1300, 0.8)); this.nz(t, 0.3, g);
  };
  P.swell = function (b, t, d, v) { if (!this.room(t, t + d + 0.4, 1)) return; var g = this.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.3, t + d); g.gain.setTargetAtTime(0, t + d, 0.06); g.connect(this.flt(b, 'highpass', 4500)); this.nz(t, Math.min(3.5, d + 0.4), g); };
  P.riser = function (b, t, d, v) {
    if (!this.room(t, t + d + 0.3, 1)) return; var bp = this.flt(b, 'bandpass', 300, 2), g = this.ctx.createGain();
    bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(5000, t + d); // เสียงลมไล่ขึ้น (นาน ๆ ครั้ง)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.5, t + d); g.gain.setTargetAtTime(0, t + d, 0.04); g.connect(bp); this.nz(t, Math.min(3.5, d + 0.3), g);
  };
  P.heart = function (b, t, v, dub) { if (!this.room(t, t + 0.5, 1)) return; var o = this.o('sine', dub ? 62 : 74, t, t + 0.5, this.g(b, t, 0.004, v * 0.9, dub ? 0.07 : 0.09)); o.frequency.exponentialRampToValueAtTime(38, t + 0.12); this.o('triangle', dub ? 124 : 148, t, t + 0.2, this.g(b, t, 0.003, v * 0.16, 0.03)); };

  // ── เสียงสั้นพิเศษ (เล่นทับเพลง) ──
  var STING = {
    found: function (E, t) { var b = E.sb.bind(E); E.taiko(b('drum'), t, 1, true); E.taiko(b('drum'), t + 0.21, 0.55, false); E.brass(b('brass'), t + 0.02, [52, 55, 59, 64], 1.1, 0.75); E.stac(b('stac'), t, 40, 0.3, 0.7, 1500); E.lead(b('lead'), t + 0.02, 76, 0.9, 0.4, 3000); E.swell(b('fx'), t, 0.45, 0.3); },
    sparkle: function (E, t) { var b = E.sb.bind(E); [86, 91, 95, 98, 103].forEach(function (m, i) { E.celesta(b('celesta'), t + i * 0.055, m, 0.3, 0.56 - i * 0.05); E.glock(b('glock'), t + 0.36 + i * 0.05, m - 12, 0.2, 0.24); }); E.swell(b('fx'), t, 0.25, 0.18); },
    levelup: function (E, t) { var b = E.sb.bind(E); E.brass(b('brass'), t, [67, 71, 74], 0.11, 0.6); E.brass(b('brass'), t + 0.14, [67, 71, 74], 0.11, 0.6); E.brass(b('brass'), t + 0.28, [71, 74, 79], 0.75, 0.7); [79, 83, 86, 91].forEach(function (m, i) { E.celesta(b('celesta'), t + i * 0.07, m, 0.4, 0.34); }); E.taiko(b('drum'), t + 0.28, 0.55, false); E.swell(b('fx'), t, 0.28, 0.18); },
    tame: function (E, t) { var b = E.sb.bind(E); [55, 57, 59, 60, 62, 64, 66, 67, 69, 71, 72, 74, 76, 78, 79].forEach(function (m, i) { E.harp(b('harp'), t + i * 0.035, m, 0.3, 0.32); }); E.celesta(b('celesta'), t + 0.55, 79, 1, 0.42); E.celesta(b('celesta'), t + 0.55, 83, 1, 0.34); E.celesta(b('celesta'), t + 0.55, 86, 1, 0.3); E.glock(b('glock'), t + 0.62, 91, 0.6, 0.2); E.pad(b('pad'), t + 0.5, [55, 59, 62, 67], 1.4, 0.06, 1600); }
  };

  // ── ตัวจัดตารางเพลง ──
  P.setState = function (name, now) {
    if (!CUE_OF.hasOwnProperty(name) || name === this.state) return;
    var cue = CUE_OF[name], soft = (cue === 'explore' || cue === 'approach' || cue === null) && (this.cueName === 'explore' || this.cueName === 'approach' || this.cueName === null);
    this.state = name; this.hitN = 0;
    if (cue === this.cueName) { this.pending = null; return; } // เจอตัว ↔ จับ = เพลงเดียวกัน ต่อเนื่อง
    this.pending = { cue: cue, unit: soft ? 'bar' : 'beat' };
    if (!this.cueName) this.next = Math.max(this.next, now + 0.05);
  };
  P.apply = function (t) {
    var p = this.pending, old = this.chain, quick = p.unit === 'beat', self = this; this.pending = null;
    if (old) { old.g.gain.setTargetAtTime(0, t, quick ? 0.12 : 0.4); old.w.gain.setTargetAtTime(0, t, quick ? 0.12 : 0.4); if (!this.offline) setTimeout(function () { try { old.g.disconnect(); old.w.disconnect(); } catch (e) {} }, ((t - self.ctx.currentTime) + 4) * 1000); }
    this.cueName = p.cue; this.s = 0; this.loop = 0; this.L = this.target; // level ของแต่ละเพลงความหมายต่างกัน → เริ่มเพลงใหม่ที่ค่าปัจจุบันทันที (เจอตัว = ดุร้ายเต็มที่ตั้งแต่ห้องแรก)
    if (!p.cue) { this.chain = null; return; }
    var c = this.chain = this.mkChain(0), tr = CUES[p.cue].trim, tau = quick && old ? 0.03 : 0.25;
    c.g.gain.setValueAtTime(0, t); c.g.gain.setTargetAtTime(tr, t, tau); c.w.gain.setValueAtTime(0, t); c.w.gain.setTargetAtTime(tr, t, tau);
  };
  P.pump = function (until) {
    while (this.next < until) {
      if (this.pending && (!this.cueName || (this.pending.unit === 'beat' ? (this.s & 3) === 0 : (this.s & 15) === 0))) this.apply(this.next);
      if (!this.cueName) { this.next = until; return; }
      var C = CUES[this.cueName], sp = 15 / this.bpm;
      this.L += (this.target - this.L) * (1 - Math.exp(-sp / 0.6));
      this.bpm = C.bpm(this.L); sp = 15 / this.bpm;
      var t = this.next + ((this.s & 1) && C.swing ? sp * C.swing : 0);
      try { C.step(this, this.s, t, this.L, sp); } catch (e) {}
      this.next += sp; this.s++;
      if (this.s >= C.bars * 16) { this.s = 0; this.loop++; if (C.after && this.loop >= C.after.loops && !this.pending) this.setState(C.after.to, this.next); }
    }
  };
  P.idle = function () { return !this.cueName && !this.pending; };
  P.stinger = function (name, t) { if (STING[name]) try { STING[name](this, t); } catch (e) {} };
  P.hit = function (t) { var c = this.cur || CH.G, tones = arp(c).concat(arp(c).map(function (m) { return m + 12; })), n = this.hitN++; this.celesta(this.sb('celesta'), t, tones[Math.min(n, tones.length - 1)] + 12, 0.3, 0.26); };
  P.miss = function (t) { var c = this.cur || CH.Em; this.pizz(this.sb('pizz'), t, c.b + 12, 0.2, 0.36); this.taiko(this.sb('drum'), t, 0.22, false); };

  // ── ตัวเล่นจริงในหน้าเกม ──
  var ctx = null, E = null, timer = 0, want = 'off', lvl = 0, ducked = false, sleepT = 0;
  var on = (function () { try { return localStorage.getItem('dino_music') !== '0'; } catch (e) { return true; } })();
  function loop() {
    timer = 0; if (!E || !on || document.hidden) return;
    E.pump(ctx.currentTime + LOOK);
    if (E.idle()) { clearTimeout(sleepT); sleepT = setTimeout(function () { if (E && E.idle() && ctx.state === 'running') ctx.suspend(); }, 2000); return; } // เงียบแล้วพักเครื่องเสียง ประหยัดแบต
    timer = setTimeout(loop, TICK);
  }
  function run() {
    if (!E || !on || document.hidden) return;
    if (ctx.state === 'suspended' && !E.idle()) { try { ctx.resume().catch(noop); } catch (e) {} }
    if (!timer) { E.next = Math.max(E.next, ctx.currentTime + 0.05); loop(); }
  }
  function unlock() {
    if (!AC || !on) return;
    if (!ctx) {
      // (เดิมขอ 32 kHz ให้เบาเครื่อง — เลิกแล้ว: บางเครื่องได้บัฟเฟอร์ 48 kHz ไม่ตรงบริบท ConvolverNode พัง) · latency 'playback' ประหยัดแบตกว่า (เบาเครื่องกว่า 48 kHz ราว 1/3) · Safari รุ่นเก่าไม่รับตัวเลือก → ค่าเริ่มต้น
      try { ctx = new AC({ latencyHint: 'playback' }); } catch (e) { try { ctx = new AC(); } catch (x) { return; } }
      E = new Engine(ctx); E.target = E.L = lvl; E.setState(want, ctx.currentTime);
      if (ducked) E.master.gain.value = VOL * 0.35;
    }
    try { if (ctx.state !== 'running') ctx.resume().catch(noop); var s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0); } catch (e) {} // iOS: เล่นเสียงเงียบในจังหวะที่ผู้ใช้แตะ
    run();
  }
  window.addEventListener('pointerdown', function first() { unlock(); window.removeEventListener('pointerdown', first, true); }, true);
  document.addEventListener('visibilitychange', function () {
    if (!ctx) return;
    if (document.hidden) { clearTimeout(timer); timer = 0; try { ctx.suspend(); } catch (e) {} }
    else run();
  });

  function render(name, level, seconds) {
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext, sr = 44100;
    var oc = new OAC(2, Math.ceil(sr * seconds), sr), e = new Engine(oc), from = level, to = level;
    e.offline = true;
    if (level && typeof level === 'object') { from = level.from; to = level.to; }
    if (Array.isArray(name)) { // ลำดับเหตุการณ์ [[วินาที, ช่วงเพลง, level], …] หรือ [วินาที, 'stinger:x'] / 'hit' / 'miss'
      var ev = name.slice().sort(function (a, b) { return a[0] - b[0]; }), k = 0;
      for (var y = 0; y < seconds; y += 0.05) {
        while (k < ev.length && ev[k][0] <= y) { var q = ev[k++]; if (q[1].indexOf('stinger:') === 0) e.stinger(q[1].slice(8), y + 0.03); else if (q[1] === 'hit' || q[1] === 'miss') e[q[1]](y + 0.01); else { e.setState(q[1], y); if (q[2] != null) e.target = q[2]; } }
        e.pump(y + 0.05 + LOOK);
      }
    }
    else if (name.indexOf('stinger:') === 0) e.stinger(name.slice(8), 0.05);
    else if (name === 'hits') { e.setState('calm', 0); e.target = e.L = from || 0; e.pump(seconds); for (var h = 0; h < 8; h++) e[h % 4 === 3 ? 'miss' : 'hit'](0.5 + h * 0.45); }
    else {
      e.setState(name, 0); e.target = e.L = from || 0;
      for (var x = 0; x < seconds; x += 0.25) { e.target = (from || 0) + ((to || 0) - (from || 0)) * clamp(x / seconds, 0, 1); e.pump(x + 0.25); }
    }
    return oc.startRendering();
  }

  return {
    enabled: function () { return on; },
    toggle: function () {
      on = !on; try { localStorage.setItem('dino_music', on ? '1' : '0'); } catch (e) {}
      // ปิด = ค่อย ๆ เบาลงแล้วพักเครื่องเสียง (จำช่วงเพลงไว้) · เปิด = เล่นช่วงล่าสุดต่อ
      if (!on) { clearTimeout(timer); timer = 0; if (E) { E.master.gain.setTargetAtTime(0, ctx.currentTime, 0.1); setTimeout(function () { if (!on && ctx) ctx.suspend(); }, 700); } }
      else { unlock(); if (E) { try { ctx.resume().catch(noop); } catch (e) {} E.master.gain.cancelScheduledValues(ctx.currentTime); E.master.gain.setTargetAtTime(VOL * (ducked ? 0.35 : 1), ctx.currentTime, 0.1); E.setState(want, ctx.currentTime); run(); } }
      return on;
    },
    unlock: unlock,
    state: function (name) { if (!CUE_OF.hasOwnProperty(name)) return; want = name; if (E && on) { E.setState(name, ctx.currentTime); run(); } },
    level: function (x) { lvl = clamp(+x || 0, 0, 1); if (E) E.target = lvl; },
    hit: function () { if (E && on && E.chain && ctx.state === 'running') E.hit(ctx.currentTime + 0.01); },
    miss: function () { if (E && on && E.chain && ctx.state === 'running') E.miss(ctx.currentTime + 0.01); },
    stinger: function (name) { if (!E || !on || !STING[name]) return; if (ctx.state !== 'running') { try { ctx.resume().catch(noop); } catch (e) {} } E.stinger(name, ctx.currentTime + 0.03); },
    duck: function (d) { ducked = !!d; if (E) E.master.gain.setTargetAtTime(VOL * (ducked ? 0.35 : 1), ctx.currentTime, 0.15); },
    current: function () {
      var s = E ? E.state : want, cue = CUES[E ? E.cueName : CUE_OF[want]];
      return { state: s, level: E ? Math.round(E.L * 100) / 100 : lvl, bpm: E && E.cueName ? Math.round(E.bpm) : 0, key: cue ? cue.key : '', playing: !!(E && on && E.cueName && ctx.state === 'running') };
    },
    _render: render
  };
})();
