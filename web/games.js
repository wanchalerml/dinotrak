/* DinoTrak — มินิเกมสแกนร่องรอย + ประจำการศูนย์ (Kelvin 25 ต.ค. "ทำ minigame การแสกน การประจำการ ให้มีแอฟเฟคสุดอลังการ เหมือนแนว RPG
   ภาพและเสียง เครื่องสั่นสุดมันส์")
   · เกมเป็นด่านก่อนเรียก API เท่านั้น — ของที่ได้ยังมาจากเซิร์ฟเวอร์ตามกติกาเดิม (ระยะ เวลารอ) เล่นไม่ผ่านก็ลองใหม่ได้ไม่เสียอะไร
   · DinoGames.scan(o) = จูนคลื่นร่องรอย: เข็มเรดาร์หมุน แตะตอนเข็มผ่านสัญลักษณ์ 3 อัน (เร็วขึ้นทุกครั้ง) ภายใน 25 วินาที
   · DinoGames.sync(o) = ซิงค์ดาวเทียม: กดค้างชาร์จพลัง ปล่อยตอนพลังอยู่ในแถบเขียว 3 รอบ (แถบแคบลง เร็วขึ้น)
   · ทั้งสองคืน Promise<boolean> (ชนะ = true · ปิดหน้าต่าง = false) แล้ว DinoGames.reveal(...) โชว์ของที่ได้ในหน้าต่างเดียวกัน */
window.DinoGames = (function () {
  'use strict';
  var FX = window.DinoFX, $ = function (id) { return document.getElementById(id); };
  var cur = null, again = null; // เกมที่เล่นอยู่ { kind, done, resolve, raf, timer } · again = เริ่มเกมเดิมใหม่ (ปุ่ม "ลองอีกครั้ง")
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function dlg() { return $('dt-game'); }
  function open(title, tip, color) {
    var d = dlg(); d.style.setProperty('--gc', color || '#35f2ff');
    $('dt-gametitle').textContent = title; $('dt-gametip').textContent = tip; $('dt-gamefb').textContent = ''; $('dt-gamefb').className = 'dt-feedback';
    $('dt-gameresult').textContent = ''; $('dt-gameresult').className = 'dt-calmresult'; $('dt-gameagain').hidden = true; $('dt-gamereward').textContent = '';
    $('dt-gamestage').textContent = ''; $('dt-gameclose').textContent = 'ปิด';
    if (!d.open) d.showModal();
    return $('dt-gamestage');
  }
  function stop() { if (!cur) return; cur.done = true; cancelAnimationFrame(cur.raf); clearInterval(cur.timer); }
  function end(win, text) {
    if (!cur || cur.done) return; var c = cur; stop();
    $('dt-gameresult').textContent = text; $('dt-gameresult').className = 'dt-calmresult ' + (win ? 'win' : 'lose');
    if (win) { FX.sfx('victory'); FX.rumble('victory'); FX.flash('#fff6c8', 500); FX.confetti(90); }
    else { FX.sfx('defeat'); FX.rumble('defeat'); FX.quake(dlg()); $('dt-gameagain').hidden = false; }
    c.resolve(win);
  }
  function fb(text, cls) { var f = $('dt-gamefb'); f.textContent = text; f.className = 'dt-feedback ' + (cls || ''); }
  function timeBar(stage, ms) { var bar = stage.appendChild(el('div', 'dt-gtime')), fill = bar.appendChild(el('span')); return function (left) { fill.style.transform = 'scaleX(' + Math.max(0, left / ms) + ')'; }; }

  // ── จูนคลื่นร่องรอย (สแกน) ──
  function scan(o) {
    o = o || {};
    return new Promise(function (resolve) {
      stop();
      var stage = open('🔍 ถอดรหัสร่องรอย · ' + (o.name || ''), 'แตะตอนเข็มเรดาร์กวาดผ่านสัญลักษณ์เรืองแสง ให้ครบ 3 อัน', o.color);
      var radar = stage.appendChild(el('div', 'dt-radar')), sweep = radar.appendChild(el('i', 'sweep')), core = radar.appendChild(el('b', 'core', o.sym || '✨'));
      var MS = 25000, tbar = timeBar(stage, MS), marks = [], need = 3, got = 0, speed = 150, ang = 0, last = performance.now(), t0 = last;
      for (var i = 0; i < need; i++) {
        var a = Math.round((i * 120 + 40 + Math.random() * 60) % 360), m = radar.appendChild(el('span', 'mark', ['ᚠ', 'ᛟ', 'ᛉ', '✦', '☍'][Math.floor(Math.random() * 5)]));
        m.style.setProperty('--a', a + 'deg'); marks.push({ a: a, el: m, on: false });
      }
      var c = cur = { kind: 'scan', done: false, resolve: resolve };
      FX.sfx('portal'); FX.rumble('lock');
      function frame(t) {
        if (c.done) return;
        ang = (ang + speed * (t - last) / 1000) % 360; last = t; sweep.style.transform = 'rotate(' + ang + 'deg)';
        marks.forEach(function (m) { var d = Math.abs(((ang - m.a + 540) % 360) - 180); m.el.classList.toggle('near', !m.on && d < 16); });
        var left = MS - (t - t0); tbar(left);
        if (left <= 0) return end(false, 'สัญญาณหลุด! ร่องรอยยังไม่ยอมเปิด ลองใหม่ได้เลย (ไม่เสียอะไร)');
        c.raf = requestAnimationFrame(frame);
      }
      c.raf = requestAnimationFrame(frame);
      c.tap = function () {
        if (c.done) return;
        var hit = null;
        marks.forEach(function (m) { if (!m.on && Math.abs(((ang - m.a + 540) % 360) - 180) < 16) hit = m; });
        if (hit) {
          hit.on = true; hit.el.classList.add('on'); got++; speed *= 1.35;
          FX.sfx('lock'); FX.rumble('lock'); FX.burst(hit.el, o.color || '#7cf2ff', 12); FX.float(hit.el, 'LOCK!', '#7cf2ff');
          fb('ล็อกแล้ว ' + got + '/' + need + (got < need ? ' · เข็มเร็วขึ้น!' : ''), 'hit');
          if (got >= need) { radar.classList.add('open'); FX.sfx('skill'); FX.flash(o.color || '#7cf2ff', 500); FX.banner('ถอดรหัสสำเร็จ!', 'รอยแยกเวลาเปิดออก…', o.color || '#7cf2ff', 1400); setTimeout(function () { end(true, 'ถอดรหัสสำเร็จ! กำลังดึงของจากรอยแยก…'); }, 650); }
        } else { FX.sfx('miss'); FX.rumble('miss'); FX.shake(radar); fb('พลาด! รอให้เข็มผ่านสัญลักษณ์ก่อน', 'miss'); }
      };
    });
  }

  // ── ซิงค์ดาวเทียม (ประจำการ) ──
  function sync(o) {
    o = o || {};
    return new Promise(function (resolve) {
      stop();
      var col = o.color || '#ffc94d', stage = open('🛰️ ซิงค์ดาวเทียม · ' + (o.name || ''), 'กดค้างที่ปุ่มเพื่อชาร์จพลัง แล้วปล่อยตอนพลังอยู่ในแถบเขียว ให้ผ่าน 3 รอบ', col);
      var wrap = stage.appendChild(el('div', 'dt-sync')), meter = wrap.appendChild(el('div', 'meter')), zone = meter.appendChild(el('i', 'zone')), fill = meter.appendChild(el('span', 'fill'));
      var dish = wrap.appendChild(el('div', 'dish', '🛰️')), btn = stage.appendChild(el('button', 'dt-btn dt-syncbtn', 'กดค้างเพื่อชาร์จ ⚡')); btn.type = 'button';
      var MS = 30000, tbar = timeBar(stage, MS), round = 0, need = 3, pow = 0, holding = false, zc = 0.5, zw = 0.3, zdir = 1, last = performance.now(), t0 = last;
      var c = cur = { kind: 'sync', done: false, resolve: resolve };
      function place() { zone.style.bottom = Math.round((zc - zw / 2) * 100) + '%'; zone.style.height = Math.round(zw * 100) + '%'; }
      place(); FX.sfx('portal'); FX.rumble('lock');
      function frame(t) {
        if (c.done) return;
        var dt = (t - last) / 1000; last = t;
        zc += zdir * dt * (0.18 + round * 0.12); if (zc > 1 - zw / 2) { zc = 1 - zw / 2; zdir = -1; } if (zc < zw / 2 + 0.1) { zc = zw / 2 + 0.1; zdir = 1; } place();
        pow = holding ? Math.min(1, pow + dt * (0.55 + round * 0.15)) : Math.max(0, pow - dt * 1.2);
        fill.style.height = Math.round(pow * 100) + '%'; wrap.classList.toggle('charging', holding);
        var inZ = Math.abs(pow - zc) <= zw / 2; meter.classList.toggle('inzone', holding && inZ);
        var left = MS - (t - t0); tbar(left);
        if (left <= 0) return end(false, 'ดาวเทียมหลุดวงโคจร! ลองใหม่ได้เลย (ไม่เสียอะไร)');
        c.raf = requestAnimationFrame(frame);
      }
      c.raf = requestAnimationFrame(frame);
      function down(ev) { if (c.done) return; if (ev) ev.preventDefault(); holding = true; FX.sfx('charge'); FX.vib(20); }
      function up(ev) {
        if (c.done || !holding) return; if (ev) ev.preventDefault(); holding = false;
        if (Math.abs(pow - zc) <= zw / 2) {
          round++; zw = Math.max(0.12, zw * 0.72);
          FX.sfx(round >= need ? 'skill' : 'lock'); FX.rumble(round >= need ? 'skill' : 'lock'); FX.burst(dish, col, 16); FX.flash(col, 300); FX.float(dish, 'SYNC ' + round + '/' + need, col);
          dish.classList.remove('beam'); void dish.offsetWidth; dish.classList.add('beam');
          fb('ซิงค์รอบ ' + round + '/' + need + (round < need ? ' · แถบแคบลง!' : ''), 'hit');
          if (round >= need) { FX.banner('📡 เชื่อมดาวเทียมสำเร็จ!', 'ส่งพลังเข้าศูนย์…', col, 1400); setTimeout(function () { end(true, 'เชื่อมดาวเทียมสำเร็จ! กำลังประจำการ…'); }, 650); }
        } else { FX.sfx('miss'); FX.rumble('miss'); FX.shake(meter); fb(pow > zc ? 'พลังล้น! ปล่อยเร็วขึ้นอีกนิด' : 'พลังไม่พอ! กดค้างนานขึ้น', 'miss'); }
        pow = 0;
      }
      btn.addEventListener('pointerdown', down); btn.addEventListener('pointerup', up); btn.addEventListener('pointerleave', up); btn.addEventListener('pointercancel', up);
      btn.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) down(e); });
      btn.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') up(e); });
      c.tap = function () { down(); pow = zc; up(); }; // ใช้ในเทสต์เท่านั้น (ผ่านรอบนี้ทันที)
    });
  }

  // ── เล่นตัวอย่าง (แผนด่วน 25 ต.ค. "ไม่เปิด GPS ก็เล่นตัวอย่างได้แล้วค่อยขอ GPS") ──
  // ฝึกไดโนเสาร์ตัวอย่างในเครื่อง ~15 วิ: แตะตอนหัวใจเต้น ให้ตรง 6 ครั้ง · ไม่เรียกเซิร์ฟเวอร์ ไม่ได้ของ ไม่บันทึกอะไร
  function practice(o) {
    o = o || {};
    return new Promise(function (resolve) {
      stop();
      var stage = open('🦖 ลองฝึกไดโนเสาร์ (ตัวอย่าง)', 'แตะจอตอนหัวใจเต้น ให้ตรงจังหวะ 6 ครั้ง · ไม่ต้องเปิด GPS', '#ff4fb8');
      var box = stage.appendChild(el('div', 'dt-practice')), pic = box.appendChild(el('div', 'pic')), heart = box.appendChild(el('b', 'heart', '❤'));
      if (o.art) pic.innerHTML = o.art; else pic.textContent = '🦖';
      var MS = 15000, tbar = timeBar(stage, MS), gap = 750, tol = 230, t0 = performance.now() + 900, need = 6, got = 0, lastBeat = -1;
      var c = cur = { kind: 'practice', done: false, resolve: resolve };
      fb('เตรียมตัว… หัวใจจะเริ่มเต้น');
      function frame(t) {
        if (c.done) return;
        var k = Math.floor((t - t0) / gap);
        if (t >= t0 && k !== lastBeat) { lastBeat = k; heart.classList.remove('beat'); void heart.offsetWidth; heart.classList.add('beat'); FX.sfx('beat'); FX.vib(12); }
        var left = MS - (t - t0 + 900); tbar(left);
        if (left <= 0) return end(false, 'ยังฝึกไม่สำเร็จ ลองอีกครั้งได้เลย (ตัวอย่าง ไม่เสียอะไร)');
        c.raf = requestAnimationFrame(frame);
      }
      c.raf = requestAnimationFrame(frame);
      c.tap = function () {
        if (c.done) return;
        var t = performance.now(); if (t < t0 - tol) return;
        var off = (t - t0) % gap, d = Math.min(off, gap - off);
        if (d <= tol) {
          got++; FX.sfx(d <= tol * 0.45 ? 'perfect' : 'great'); FX.rumble('great'); pic.classList.remove('calm'); void pic.offsetWidth; pic.classList.add('calm');
          fb((d <= tol * 0.45 ? 'PERFECT! ' : 'GREAT! ') + got + '/' + need, 'hit');
          if (got >= need) { FX.banner('🥰 ฝึกสำเร็จแล้ว!', 'ตัวจริงรออยู่รอบตัวคุณ', '#ff4fb8', 1500); end(true, 'เก่งมาก! ไดโนเสาร์ตัวจริงหลุดมาอยู่รอบตัวคุณ เปิด GPS แล้วไปตามหาได้เลย'); }
        } else { FX.sfx('miss'); FX.rumble('miss'); FX.shake(pic); fb('พลาดจังหวะ! รอหัวใจเต้นแล้วแตะ', 'miss'); }
      };
    });
  }

  // ของที่ได้: การ์ดเด้งทีละใบ (ไข่ = แสงทอง) · ข้อความสรุปใต้การ์ด
  function reveal(cards, text, big) {
    var box = $('dt-gamereward'); box.textContent = '';
    cards.forEach(function (c, i) {
      var k = box.appendChild(el('div', 'dt-gcard' + (c.gold ? ' gold' : '')));
      k.style.animationDelay = (i * 0.18) + 's';
      if (c.html) { var ic = k.appendChild(el('span', 'ic')); ic.innerHTML = c.html; } else k.appendChild(el('span', 'ic', c.icon || '✨'));
      k.appendChild(el('b', '', c.label));
      setTimeout(function () { FX.sfx(c.gold ? 'gift' : 'coin'); FX.vib(c.gold ? [30, 30, 80] : 15); if (c.gold) FX.flash('rgba(255,215,106,.5)', 400); }, i * 180 + 120);
    });
    if (big) FX.banner(big, '', '#ffc94d', 1800);
    $('dt-gameresult').textContent = text || ''; $('dt-gameresult').className = 'dt-calmresult win'; $('dt-gameclose').textContent = 'เยี่ยม!';
  }
  function fail(text) { $('dt-gameresult').textContent = text; $('dt-gameresult').className = 'dt-calmresult lose'; $('dt-gameclose').textContent = 'ปิด'; }

  document.addEventListener('DOMContentLoaded', init); if (document.readyState !== 'loading') init();
  var inited = false;
  function init() {
    if (inited || !$('dt-game')) return; inited = true;
    // #dino-inapp-tap (Kelvin 27 ต.ค. มือถือจริง: "กดถูกจังหวะแต่ไม่ขึ้นอะไร" — เคยรับแตะเฉพาะรูปไดโนเสาร์ แตะที่ว่างในจอไม่นับ)
    // → แตะตรงไหนก็ได้ในหน้าต่างเกม (ยกเว้นปุ่ม/ลิงก์) = นับ ตรงกับคำบอก "แตะจอตอนหัวใจเต้น"
    dlg().addEventListener('pointerdown', function (e) { if (cur && (cur.kind === 'scan' || cur.kind === 'practice') && !cur.done && !(e.target.closest && e.target.closest('button, a, input, select, textarea'))) { e.preventDefault(); cur.tap(); } });
    $('dt-gameclose').addEventListener('click', function () { dlg().close(); });
    dlg().addEventListener('close', function () { if (cur && !cur.done) { stop(); cur.resolve(false); } cur = null; });
    $('dt-gameagain').addEventListener('click', function () { if (again) again(); });
  }
  return {
    // o.onAgain = ทำอะไรเมื่อกด "ลองอีกครั้ง" หลังแพ้ (ปกติ = เรียกเกมเดิมอีกรอบพร้อมขั้นต่อไป)
    scan: function (o) { again = o && o.onAgain; return scan(o); },
    sync: function (o) { again = o && o.onAgain; return sync(o); },
    practice: function (o) { again = function () { practice(o).then(o && o.then); }; return practice(o); },
    reveal: reveal, fail: fail,
    close: function () { if (dlg() && dlg().open) dlg().close(); },
    // ทดสอบในเครื่องเท่านั้น: ผ่านเกมที่เล่นอยู่ทันที
    _win: function () { if (!cur || cur.done) return false; var c = cur; c.done = true; cancelAnimationFrame(c.raf); c.resolve(true); return true; }
  };
})();
