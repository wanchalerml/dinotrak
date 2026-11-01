/* DinoTrak — เสียง การสั่น และเอฟเฟกต์ (Kelvin 24 ต.ค.: "เอาสไตล์ปุ่มเมนูและความสวยงามแบบ aaiixz มาใช้ … ตัวการ์ตูนขยับได้ มีเอฟเฟกต์ต่าง ๆ")
   แนวเดียวกับ site/aaiixz/fx.js แต่เป็นไฟล์ของเกมนี้เอง: เสียงสังเคราะห์ด้วย Web Audio (ไม่มีไฟล์เสียง) · ดนตรีประกอบอยู่ที่ music.js (Kelvin 24 ต.ค. ขอเพิ่ม · ช่วงเดินเบาที่สุด เพราะเดินกลางแจ้งต้องได้ยินรถ · ปิดได้ที่ 🎵)
   ตั้งค่าเปิด/ปิดใน localStorage (dino_fx) · เสียงเริ่มหลังผู้ใช้แตะจอครั้งแรก (กฎเบราว์เซอร์) · prefers-reduced-motion = ไม่มีพลุ/อนุภาค */
window.DinoFX = (function () {
  if (/[?&]api=/.test(location.search)) window.__dtFx = { beams: 0 }; // เทสต์ในเครื่อง
  'use strict';
  var ctx = null, out = null;
  var pref = (function () { var d = { sfx: true, vib: true }; try { return Object.assign(d, JSON.parse(localStorage.getItem('dino_fx') || '{}')); } catch (e) { return d; } })();
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function save() { try { localStorage.setItem('dino_fx', JSON.stringify(pref)); } catch (e) {} }
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') { try { ctx.resume().catch(function () {}); } catch (e) {} } return ctx; } // Android: "Failed to start the audio device" = promise ล้ม (#dino-android-login)
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    try { ctx = new AC(); } catch (e) { return null; }
    out = ctx.createGain(); out.gain.value = 0.5; out.connect(ctx.destination);
    return ctx;
  }
  function tone(f, t, dur, type, vol, slide) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.4, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  function mallet(f, t, d, v) { tone(f, t, d, 'sine', v); tone(f * 2.01, t, d * 0.45, 'triangle', (v || 0.4) * 0.3); }
  function noise(t, dur, freq, vol) {
    var n = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol; s.connect(f); f.connect(g); g.connect(out); s.start(t);
  }
  var S = {
    tap: function (t) { tone(760, t, 0.05, 'triangle', 0.15); },
    beat: function (t) { tone(80, t, 0.16, 'sine', 0.6, 50); tone(120, t + 0.12, 0.12, 'sine', 0.35, 70); },        // หัวใจไดโนเสาร์ ตุบ-ตุบ
    hit: function (t) { mallet(988, t, 0.18, 0.3); },
    miss: function (t) { tone(200, t, 0.1, 'triangle', 0.12); },
    win: function (t) { [523, 659, 784, 1046, 1318].forEach(function (f, i) { mallet(f, t + i * 0.09, 0.4, 0.42); }); },
    lose: function (t) { tone(330, t, 0.18, 'triangle', 0.2, 220); tone(247, t + 0.16, 0.3, 'triangle', 0.18, 165); },
    dig: function (t) { noise(t, 0.12, 900, 0.5); tone(140, t, 0.06, 'square', 0.08); },
    crack: function (t) { noise(t, 0.08, 2600, 0.7); tone(520, t, 0.05, 'square', 0.1, 300); },
    scan: function (t) { [1318, 1568, 1976, 2637].forEach(function (f, i) { tone(f, t + i * 0.06, 0.2, 'sine', 0.18); }); },  // ประกายร่องรอย
    coin: function (t) { tone(988, t, 0.07, 'square', 0.12); tone(1319, t + 0.06, 0.22, 'square', 0.12); },
    gift: function (t) { [784, 988, 1175, 1568].forEach(function (f, i) { mallet(f, t + i * 0.08, 0.35, 0.36); }); },
    hatch: function (t) { noise(t, 0.1, 1800, 0.5); noise(t + 0.18, 0.1, 1500, 0.5); [659, 880, 1175].forEach(function (f, i) { mallet(f, t + 0.32 + i * 0.1, 0.4, 0.4); }); },
    roar: function (t) { tone(90, t, 0.9, 'sawtooth', 0.12, 55); tone(135, t, 0.8, 'sawtooth', 0.08, 70); noise(t, 0.8, 400, 0.35); },  // รอยแยกใหญ่เปิด
    portal: function (t) { tone(220, t, 0.6, 'sine', 0.2, 880); tone(330, t + 0.05, 0.6, 'triangle', 0.08, 1320); },
    // ── RPG (Kelvin 25 ต.ค. "มินิเกม … แอฟเฟคสุดอลังการ เหมือนแนว RPG ภาพและเสียง เครื่องสั่นสุดมันส์") ──
    perfect: function (t) { mallet(1568, t, 0.25, 0.32); mallet(2093, t + 0.05, 0.3, 0.26); noise(t, 0.08, 6000, 0.2); },
    great: function (t) { mallet(1175, t, 0.2, 0.3); },
    impact: function (t) { tone(70, t, 0.35, 'sine', 0.7, 40); noise(t, 0.18, 300, 0.6); },
    combo: function (t) { [784, 988, 1175, 1568, 1976].forEach(function (f, i) { tone(f, t + i * 0.045, 0.18, 'square', 0.09); }); },
    phase: function (t) { tone(98, t, 1.6, 'sine', 0.55, 92); tone(147, t, 1.4, 'triangle', 0.2); noise(t, 1.2, 180, 0.35); tone(220, t + 0.2, 0.9, 'sawtooth', 0.06, 880); },
    skill: function (t) { noise(t, 0.5, 1200, 0.5); tone(330, t, 0.45, 'sawtooth', 0.12, 1320); [523, 659, 784].forEach(function (f) { tone(f, t + 0.3, 0.5, 'square', 0.07); }); },
    charge: function (t) { tone(180, t, 0.9, 'sawtooth', 0.08, 900); tone(360, t, 0.9, 'sine', 0.1, 1800); },
    lock: function (t) { tone(1760, t, 0.06, 'square', 0.12); tone(2349, t + 0.07, 0.12, 'square', 0.12); },
    victory: function (t) {
      [[523, 659, 784], [587, 740, 880], [659, 831, 988], [784, 988, 1175, 1568]].forEach(function (ch, i) { ch.forEach(function (f) { tone(f, t + i * 0.22, i === 3 ? 1.4 : 0.26, 'square', 0.07); mallet(f, t + i * 0.22, i === 3 ? 1.2 : 0.3, 0.16); }); });
      tone(65, t + 0.66, 1.4, 'sine', 0.5, 60); noise(t + 0.66, 0.6, 5000, 0.2);
    },
    defeat: function (t) { [392, 330, 262, 196].forEach(function (f, i) { tone(f, t + i * 0.25, 0.4, 'triangle', 0.18, f * 0.94); }); tone(55, t + 0.9, 1, 'sine', 0.4); },
    error: function (t) { tone(220, t, 0.12, 'sawtooth', 0.08); tone(165, t + 0.1, 0.18, 'sawtooth', 0.08); }
  };
  function sfx(name) { if (!pref.sfx || !S[name] || !ensure()) return; try { S[name](ctx.currentTime + 0.01); } catch (e) {} }
  function vib(p) { if (pref.vib && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) {} } }
  // หลังแตะครั้งแรกเท่านั้นที่เบราว์เซอร์ยอมให้มีเสียง
  window.addEventListener('pointerdown', function first() { ensure(); window.removeEventListener('pointerdown', first, true); }, true);

  function at(elOrXY) {
    if (elOrXY && elOrXY.getBoundingClientRect) { var r = elOrXY.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
    return elOrXY || { x: innerWidth / 2, y: innerHeight * 0.4 };
  }
  // ข้อความ/ตัวเลขลอยขึ้น เช่น "+10 💎"
  function float(where, text, color) {
    var p = at(where), d = document.createElement('div');
    d.className = 'fx-float'; d.textContent = text; d.style.left = p.x + 'px'; d.style.top = p.y + 'px'; if (color) d.style.color = color;
    document.body.appendChild(d); setTimeout(function () { d.remove(); }, 1400);
  }
  // ประกายวงรอบจุด (สแกน แตะตรงจังหวะ ประจำการ)
  function burst(where, color, n) {
    if (still) return;
    var p = at(where), wrap = document.createElement('div'); wrap.className = 'fx-burst'; wrap.style.left = p.x + 'px'; wrap.style.top = p.y + 'px';
    for (var i = 0; i < (n || 10); i++) { var s = document.createElement('i'), a = (i / (n || 10)) * Math.PI * 2; s.style.setProperty('--dx', Math.cos(a) * 46 + 'px'); s.style.setProperty('--dy', Math.sin(a) * 46 + 'px'); if (color) s.style.background = color; wrap.appendChild(s); }
    document.body.appendChild(wrap); setTimeout(function () { wrap.remove(); }, 700);
  }
  // พลุกระดาษ + ใบเฟิร์นร่วง (ฝึกสำเร็จ ฟักไข่ รอยแยกใหญ่)
  function confetti(n) {
    if (still) return;
    var c = document.createElement('canvas'); c.className = 'fx-confetti'; document.body.appendChild(c);
    var W = c.width = innerWidth, H = c.height = innerHeight, g = c.getContext('2d'), cols = ['#f2c14e', '#e8512f', '#2fb3a8', '#7bc47f', '#9b4fc4', '#f28ab2'];
    var ps = []; for (var i = 0; i < (n || 110); i++) ps.push({ x: W / 2 + (Math.random() - 0.5) * 60, y: H * 0.38, vx: (Math.random() - 0.5) * 12, vy: -Math.random() * 13 - 3, r: Math.random() * 6 + 3, c: cols[i % cols.length], a: Math.random() * 6, leaf: i % 5 === 0 });
    var t0 = performance.now();
    (function f(t) {
      var k = (t - t0) / 1000; g.clearRect(0, 0, W, H);
      ps.forEach(function (p) {
        p.vy += 0.4; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += 0.18;
        g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.leaf ? '#5aa463' : p.c;
        if (p.leaf) { g.beginPath(); g.ellipse(0, 0, p.r * 1.6, p.r * 0.7, 0, 0, Math.PI * 2); g.fill(); } else g.fillRect(-p.r, -p.r / 2, p.r * 2, p.r);
        g.restore();
      });
      if (k < 2.3) requestAnimationFrame(f); else c.remove();
    })(t0);
  }
  // เลเวลอัป (Kelvin 26 ต.ค. "Level up เปลี่ยนเป็นมีลำแสงขึ้นสู่ท้องฟ้า"): ลำแสงพุ่งจากตัวผู้เล่นขึ้นฟ้า
  // เส้นแสงพุ่งขึ้น → ลำแสงกว้าง (แกนขาว + เรืองฟ้า/ทอง ระยิบ) · วงคลื่นแสงที่พื้น + รังสีหมุน · ประกายลอยวนขึ้นตามลำ · แสงแตกที่ปลายฟ้า → จางหาย
  function skybeam(where, o) {
    o = o || {};
    var p = at(where);
    if (still) { flash(o.color || '#ffd36e', 500); return; }
    var c = document.createElement('canvas'); c.className = 'fx-confetti fx-beam'; document.body.appendChild(c);
    var dpr = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight; c.width = W * dpr; c.height = H * dpr; c.style.width = W + 'px'; c.style.height = H + 'px';
    var g = c.getContext('2d'); g.scale(dpr, dpr);
    var gold = o.color || '#ffd36e', cyan = '#7ff6ff', dur = o.ms || 3200, x0 = p.x, y0 = p.y, sparks = [];
    for (var i = 0; i < 70; i++) sparks.push({ t: Math.random() * 0.7, a: Math.random() * Math.PI * 2, r: 6 + Math.random() * 26, v: 260 + Math.random() * 420, s: 1 + Math.random() * 2.6, c: i % 3 ? gold : cyan });
    var t0 = performance.now();
    (function f(t) {
      var k = (t - t0) / dur; if (k >= 1) { c.remove(); return; }
      g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
      var rise = Math.min(1, k / 0.12), top = y0 - (y0 + 40) * (1 - Math.pow(1 - rise, 3)), fade = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
      var wide = k < 0.12 ? 4 : 4 + Math.min(1, (k - 0.12) / 0.15) * 46, shim = 1 + Math.sin(t / 45) * 0.08;
      // ลำแสง: เรืองนอก → แกนขาว
      [[wide * 2.6 * shim, 'rgba(127,246,255,', 0.18], [wide * 1.5 * shim, 'rgba(255,211,110,', 0.35], [wide * 0.5, 'rgba(255,255,255,', 0.95]].forEach(function (L) {
        var gr = g.createLinearGradient(x0 - L[0] / 2, 0, x0 + L[0] / 2, 0);
        gr.addColorStop(0, L[1] + '0)'); gr.addColorStop(0.5, L[1] + (L[2] * fade) + ')'); gr.addColorStop(1, L[1] + '0)');
        g.fillStyle = gr; g.fillRect(x0 - L[0] / 2, top, L[0], y0 - top);
      });
      // หัวลำแสงตอนพุ่ง + แสงแตกที่ปลายฟ้า
      if (rise < 1) { var hg = g.createRadialGradient(x0, top, 0, x0, top, 40); hg.addColorStop(0, 'rgba(255,255,255,.95)'); hg.addColorStop(1, 'rgba(255,211,110,0)'); g.fillStyle = hg; g.fillRect(x0 - 40, top - 40, 80, 80); }
      else { var bk = Math.min(1, (k - 0.12) / 0.3), br = 60 + bk * 180, sg = g.createRadialGradient(x0, 0, 0, x0, 0, br); sg.addColorStop(0, 'rgba(255,255,255,' + 0.8 * fade + ')'); sg.addColorStop(0.4, 'rgba(255,211,110,' + 0.4 * fade + ')'); sg.addColorStop(1, 'rgba(127,246,255,0)'); g.fillStyle = sg; g.fillRect(x0 - br, 0, br * 2, br); }
      // พื้น: แสงเรือง + วงคลื่น 2 วง + รังสีหมุน
      var bg = g.createRadialGradient(x0, y0, 0, x0, y0, 90); bg.addColorStop(0, 'rgba(255,255,255,' + 0.9 * fade + ')'); bg.addColorStop(0.3, 'rgba(255,211,110,' + 0.5 * fade + ')'); bg.addColorStop(1, 'rgba(255,211,110,0)');
      g.fillStyle = bg; g.beginPath(); g.ellipse(x0, y0, 90, 34, 0, 0, Math.PI * 2); g.fill();
      [0, 0.18].forEach(function (d) { var q = (k - d) / 0.5; if (q <= 0 || q >= 1) return; g.strokeStyle = 'rgba(127,246,255,' + (1 - q) * fade + ')'; g.lineWidth = 3 + (1 - q) * 4; g.beginPath(); g.ellipse(x0, y0, 20 + q * 170, 8 + q * 62, 0, 0, Math.PI * 2); g.stroke(); });
      g.save(); g.translate(x0, y0); g.scale(1, 0.38); g.rotate(t / 900);
      for (var j = 0; j < 12; j++) { g.rotate(Math.PI / 6); var rg = g.createLinearGradient(0, 0, 0, -130); rg.addColorStop(0, 'rgba(255,230,160,' + 0.35 * fade + ')'); rg.addColorStop(1, 'rgba(255,230,160,0)'); g.fillStyle = rg; g.beginPath(); g.moveTo(-6, 0); g.lineTo(6, 0); g.lineTo(0, -130); g.closePath(); g.fill(); }
      g.restore();
      // ประกายลอยวนขึ้นตามลำแสง
      var sec = (t - t0) / 1000;
      sparks.forEach(function (sp) {
        var u = sec - sp.t; if (u < 0) return; var y = y0 - u * sp.v; if (y < top - 10) return;
        var ang = sp.a + u * 5, x = x0 + Math.cos(ang) * sp.r * (0.6 + wide / 60);
        g.fillStyle = sp.c; g.globalAlpha = fade * Math.max(0, 1 - u / 1.6); g.beginPath(); g.arc(x, y, sp.s, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
      });
      g.globalCompositeOperation = 'source-over';
      requestAnimationFrame(f);
    })(t0);
    if (window.__dtFx) window.__dtFx.beams++;
  }
  // จอสั่นเบา ๆ (รอยแยกใหญ่คำราม กระดูกร้าว)
  // แสงวาบทั้งจอ (PERFECT ข้ามด่าน ชนะ) · ป้ายใหญ่กลางจอแบบ RPG (ชื่อด่าน คอมโบ ชนะ)
  function flash(color, ms) {
    if (still) return;
    var d = document.createElement('div'); d.className = 'fx-flash'; d.style.background = color || '#fff'; d.style.animationDuration = (ms || 350) + 'ms';
    (document.querySelector('dialog[open]') || document.body).appendChild(d); setTimeout(function () { d.remove(); }, (ms || 350) + 50);
  }
  function banner(title, sub, color, ms) {
    var d = document.createElement('div'); d.className = 'fx-banner'; if (color) d.style.setProperty('--bc', color);
    var b = document.createElement('b'); b.textContent = title; d.appendChild(b);
    if (sub) { var s2 = document.createElement('small'); s2.textContent = sub; d.appendChild(s2); }
    d.style.animationDuration = (ms || 1800) + 'ms';
    (document.querySelector('dialog[open]') || document.body).appendChild(d); setTimeout(function () { d.remove(); }, (ms || 1800) + 50);
    return d;
  }
  // จังหวะสั่นสำเร็จรูป
  var RUMBLE = { perfect: [12, 25, 12], great: 18, miss: 70, combo: [20, 30, 20, 30, 60], phase: [60, 40, 60, 40, 200], skill: [30, 20, 30, 20, 30, 20, 120], victory: [80, 60, 80, 60, 120, 60, 400], defeat: [200, 100, 300], lock: [15, 30, 40], impact: [40, 30, 120] };
  function rumble(name) { vib(RUMBLE[name] || name); }
  function shake(el) { if (still || !el) return; el.classList.remove('fx-shake'); void el.offsetWidth; el.classList.add('fx-shake'); setTimeout(function () { el.classList.remove('fx-shake'); }, 500); }

  return {
    pref: pref, sfx: sfx, vib: vib, float: float, burst: burst, confetti: confetti, skybeam: skybeam, shake: shake, flash: flash, banner: banner, rumble: rumble,
    quake: function (el) { if (still || !el) return; el.classList.remove('fx-quake'); void el.offsetWidth; el.classList.add('fx-quake'); setTimeout(function () { el.classList.remove('fx-quake'); }, 700); },
    toggle: function (k) { pref[k] = !pref[k]; save(); if (k === 'sfx' && pref.sfx) sfx('tap'); return pref[k]; },
    // งานสำเร็จ: เสียง + สั่น + พลุ + ข้อความลอย
    celebrate: function (where, text) { sfx('win'); vib([30, 40, 60]); confetti(); if (text) float(where, text); }
  };
})();
