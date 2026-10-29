/* DinoTrak P5 — หน้าตัวเลข (DT-52/53) + P8 แหล่งที่มา การสอนเล่น แจ้งปัญหา (DT-84…86): อ่าน /v1/admin/stats ด้วยล็อกอินเดียวกับหน้าเกม · เฉพาะบัญชีใน ADMIN_IDS ของ dino-api
   เป้า P5 (docs/ROADMAP.md): กลับมาวันที่ 7 ≥ 15% · เปิดหน้าโดยไม่มีข้อผิดพลาด ≥ 99.5% · มีรายได้จริง · ค่าเซิร์ฟเวอร์ต่อผู้เล่นอยู่ในงบ */
(function () {
  'use strict';
  var API = 'https://dino-api.rrevx.com';
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) { var q = new URLSearchParams(location.search); if (q.get('api')) API = q.get('api'); }
  var $ = function (id) { return document.getElementById(id); };
  var say = function (t, err) { $('st-msg').textContent = t || ''; $('st-msg').className = 'dt-msg' + (err ? ' err' : ''); };
  var n = function (x) { return x == null ? '—' : Number(x).toLocaleString('th-TH'); };
  var pct = function (x, d) { return x == null ? '—' : (x * 100).toFixed(d == null ? 1 : d) + '%'; };
  var baht = function (s) { return s == null ? '—' : '฿' + (s / 100).toLocaleString('th-TH', { maximumFractionDigits: 2 }); };
  function cell(tr, v, na) { var td = document.createElement('td'); td.textContent = v; if (na) td.className = 'na'; tr.appendChild(td); }
  function tile(label, value, state) {
    var d = document.createElement('div'); d.className = 'tile' + (state ? ' ' + state : '');
    var b = document.createElement('b'); b.textContent = value; var s = document.createElement('span'); s.textContent = label;
    d.appendChild(b); d.appendChild(s); $('st-tiles').appendChild(d);
  }
  function render(j) {
    var T = j.totals, tg = j.targets, today = j.days[0] || {};
    var rev30 = j.days.reduce(function (a, r) { return a + (r.revenue_satang || 0) - (r.refunds_satang || 0); }, 0);
    $('st-range').textContent = j.from + ' ถึง ' + j.to + ' · ผู้เล่นทั้งหมด ' + n(T.players) + ' คน · ยินยอมแล้ว ' + n(T.consented);
    $('st-tiles').textContent = '';
    tile('เล่นวันนี้', n(today.dau));
    tile('เล่นใน 7 วัน', n(T.wau));
    // Kelvin 25 ต.ค.: ร้านค้าบนเว็บเปิดให้ทุกคนเมื่อผู้เล่นใน 7 วันล่าสุดครบ 1,000 คน (จนกว่านั้น shop_open = admin)
    if (j.shop) tile('ร้านค้าเปิดเมื่อเล่นใน 7 วันครบ ' + n(j.shop.target) + ' · ตอนนี้ ' + (j.shop.open === '1' ? 'เปิดทุกคน' : j.shop.open === 'admin' ? 'เฉพาะแอดมิน' : 'ปิด'), n(j.shop.wau) + ' / ' + n(j.shop.target) + (j.shop.wau >= j.shop.target ? ' ✓ ถึงเกณฑ์' : ''), j.shop.wau >= j.shop.target ? 'ok' : '');
    tile('เล่นใน 30 วัน', n(T.mau));
    tile('กลับมาวันถัดไป (D1)', pct(T.d1));
    tile('กลับมาวันที่ 7 (D7) · เป้า ' + pct(tg.d7, 0), pct(T.d7), T.d7 == null ? '' : T.d7 >= tg.d7 ? 'ok' : 'bad');
    tile('เปิดหน้าไม่มีข้อผิดพลาด · เป้า ' + pct(tg.crash_free), pct(T.crash_free, 2), T.crash_free == null ? '' : T.crash_free >= tg.crash_free ? 'ok' : 'bad');
    tile('รายได้สุทธิช่วงนี้ (รวม VAT)', baht(rev30), rev30 > 0 ? 'ok' : '');
    tile('ผู้ที่เคยซื้อ', n(T.payers));
    tile('ค่า Cloudflare ต่อเดือน (ประมาณ)', j.cost.month_thb == null ? 'ยังไม่มีข้อมูล' : '฿' + j.cost.month_thb.toLocaleString('th-TH'), j.cost.month_thb == null ? 'small' : '');
    tile('ต่อผู้เล่น 30 วัน', j.cost.per_mau_thb == null ? '—' : '฿' + j.cost.per_mau_thb);
    tile('รายงานจุดอันตรายที่ยังเปิด', n(T.reports_open), T.reports_open ? 'bad' : '');
    tile('ช่วงอายุ', Object.keys(T.age_bands || {}).map(function (k) { return ({ u10: '<10', '10_19': '10–19', '20p': '20+', none: 'ยังไม่ตอบ' })[k] + ' ' + T.age_bands[k]; }).join(' · ') || '—', 'small');
    var tb = $('st-days').tBodies[0]; tb.textContent = '';
    j.days.forEach(function (r) {
      var tr = document.createElement('tr');
      cell(tr, r.day); cell(tr, n(r.dau)); cell(tr, n(r.new)); cell(tr, pct(r.d1, 0), r.d1 == null); cell(tr, pct(r.d7, 0), r.d7 == null);
      cell(tr, n(r.sessions)); cell(tr, pct(r.crash_free, 1), r.crash_free == null); cell(tr, n(r.captures)); cell(tr, baht(r.revenue_satang)); cell(tr, n(r.buyers)); cell(tr, r.refunds_satang ? baht(r.refunds_satang) : '—', !r.refunds_satang);
      tb.appendChild(tr);
    });
    pager('st-days', 10);
    var ub = $('st-usage').tBodies[0]; ub.textContent = '';
    (j.usage || []).slice().reverse().forEach(function (u) {
      var tr = document.createElement('tr');
      cell(tr, u.day); cell(tr, n(u.worker_req)); cell(tr, n(u.do_req)); cell(tr, u.do_gbs == null ? '—' : Math.round(u.do_gbs).toLocaleString('th-TH')); cell(tr, n(u.d1_read)); cell(tr, n(u.d1_write)); cell(tr, u.note || '');
      ub.appendChild(tr);
    });
    if (!(j.usage || []).length) { var tr = document.createElement('tr'); cell(tr, 'ยังไม่มีข้อมูล (workflow DinoTrak metrics รันวันละครั้ง)', true); ub.appendChild(tr); }
    var P = j.cost.prices_usd;
    $('st-costnote').textContent = 'ค่าประมาณจาก 7 วันล่าสุด × 30 วัน ที่ราคาส่วนเกินของ Workers Paid (คำขอ Worker $' + (P.worker_req * 1e6).toFixed(2) + '/ล้าน · Durable Objects $' + (P.do_req * 1e6).toFixed(2) + '/ล้าน · D1 เขียน $' + (P.d1_write * 1e6).toFixed(2) + '/ล้านแถว) อัตรา ' + j.cost.usd_thb + ' บาท/ดอลลาร์ · โควตาที่รวมในแผน $5 ใช้ร่วมกับ rrevx.com จึงเป็นตัวเลขกรณีแย่สุด';
    var eb = $('st-errors').tBodies[0]; eb.textContent = '';
    (j.errors || []).forEach(function (e) { var tr = document.createElement('tr'); cell(tr, e.msg); cell(tr, e.src || ''); cell(tr, n(e.n)); cell(tr, new Date(e.last_at).toLocaleString('th-TH')); eb.appendChild(tr); });
    if (!(j.errors || []).length) { var tr2 = document.createElement('tr'); cell(tr2, 'ไม่มีข้อผิดพลาดในช่วงนี้', true); eb.appendChild(tr2); }
    // P8 (DT-84/85/86): แหล่งที่มา · การสอนเล่น · แจ้งปัญหา
    var sbody = $('st-sources').tBodies[0]; sbody.textContent = '';
    (j.sources || []).forEach(function (x) { var tr = document.createElement('tr'); var r = function (k) { return x.n ? n(x[k]) + ' (' + pct(x[k] / x.n, 0) + ')' : '—'; }; cell(tr, SRC[x.source] || x.source); cell(tr, n(x.n)); cell(tr, r('consented')); cell(tr, r('tut_done')); cell(tr, r('d1')); cell(tr, r('d7'));
      var sp = (j.ad_spend || {})[x.source], td = document.createElement('td'), inp = document.createElement('input'); inp.type = 'number'; inp.min = '0'; inp.step = '1'; inp.style.width = '80px'; inp.value = sp != null ? sp : ''; inp.title = 'Enter = บันทึก';
      inp.addEventListener('keydown', function (e) { if (e.key !== 'Enter') return; fetch(API + '/v1/admin/adspend', { method: 'POST', headers: { Authorization: 'Bearer ' + TOK, 'Content-Type': 'application/json' }, body: JSON.stringify({ source: x.source, baht: +inp.value || 0 }) }).then(function (r) { if (!r.ok) throw 0; inp.style.outline = '2px solid #7dffc4'; per(+inp.value || 0); }).catch(function () { inp.style.outline = '2px solid #f66'; }); });
      td.appendChild(inp); tr.appendChild(td); cell(tr, ''); var pc = tr.lastChild;
      var per = function (v) { pc.textContent = v && x.consented ? '฿' + (v / x.consented).toFixed(2) : v ? 'ยังไม่มีคนเข้าระบบ' : '—'; }; per(sp); sbody.appendChild(tr); });
    var STEP = { 0: 'ยังไม่เริ่ม (เปิด GPS)', 1: 'หยุดที่แตะไดโนเสาร์ตัวแรก', 2: 'หยุดที่สงบสัตว์', 3: 'หยุดที่เปิดสวนสัตว์', 4: 'หยุดที่สแกนร่องรอย (แบบเก่า)', 5: 'จบการสอน', 9: 'ข้าม' };
    var tb = $('st-tut').tBodies[0]; tb.textContent = '';
    (j.tutorial || []).forEach(function (x) { var tr = document.createElement('tr'); cell(tr, STEP[x.step] || x.step); cell(tr, n(x.n)); tb.appendChild(tr); });
    $('st-fbcount').textContent = j.feedback ? 'ใหม่ ' + n(j.feedback.new) + ' จาก ' + n(j.feedback.total) : '';
    pager('st-usage', 10);
    $('st-body').hidden = false;
    loadFeedback(); loadBeta(); loadHeat(); loadVisitors(); loadPartners(); loadContest(); loadArena(); loadStickers();
  }
  // Kelvin 27 ต.ค. "แสดง 10 รายการ และสามารถกรอกเลขหน้าได้": ตารางยาวแบ่งหน้า (แถวอยู่ครบ ซ่อนที่ไม่ใช่หน้านี้) · ‹ › + ช่องกรอกเลขหน้า
  function pager(id, size) {
    var t = $(id), rows = [].slice.call(t.tBodies[0].rows), pages = Math.max(1, Math.ceil(rows.length / size)), box = $(id + '-pg');
    if (!box) {
      box = document.createElement('div'); box.className = 'pager'; box.id = id + '-pg';
      box.innerHTML = '<button type="button" data-d="-1" aria-label="หน้าก่อน">‹</button><label>หน้า <input type="number" min="1" inputmode="numeric" aria-label="เลขหน้า"> / <span></span></label><button type="button" data-d="1" aria-label="หน้าถัดไป">›</button>';
      var wrap = t.closest('.wrap') || t; wrap.parentNode.insertBefore(box, wrap.nextSibling);
      box.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) box.go(box.page + +b.dataset.d); });
      var inp = box.querySelector('input');
      inp.addEventListener('change', function () { box.go(+inp.value || 1); });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') box.go(+inp.value || 1); });
    }
    box.go = function (pgn) {
      var rs = [].slice.call(t.tBodies[0].rows), np = Math.max(1, Math.ceil(rs.length / size)), p = Math.min(np, Math.max(1, Math.floor(pgn) || 1));
      box.page = p; rs.forEach(function (r, i) { r.hidden = i < (p - 1) * size || i >= p * size; });
      var inp = box.querySelector('input'); inp.value = p; inp.max = np; box.querySelector('span').textContent = np;
      box.querySelector('[data-d="-1"]').disabled = p <= 1; box.querySelector('[data-d="1"]').disabled = p >= np; box.hidden = np <= 1;
    };
    box.go(1); return pages;
  }
  // แผนด่วน 25 ต.ค. ผู้เข้าชม: แหล่ง → กดเริ่ม → เข้าสู่ระบบ → ยินยอม → จบการสอน · เครื่อง · แอปแชท · รายชั่วโมง
  var SRC = new Proxy({}, { get: function (o, k) { var m = /^(.*)_paid$/.exec(k); return m ? (SRC1[m[1]] || m[1]) + ' · โฆษณา' : SRC1[k]; } });
  var SRC1 = { line: 'LINE', facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', ref: 'ลิงก์ชวนเพื่อน (ref)', direct: 'พิมพ์เอง / ไม่ทราบ', search: 'ค้นหา', app: 'แอปที่ติดตั้ง' };
  var AUTHR = { sent: '✉️ ส่งรหัสอีเมลแล้ว', send_failed: '❌ ส่งอีเมลไม่สำเร็จ', bad_code: '❌ รหัสอีเมลผิด', ok: '✅ สำเร็จ', bad_credential: '❌ token ไม่ผ่าน', bad_nonce: '❌ nonce ไม่ตรง', bad_json: '❌ ข้อมูลเสีย', error: '❌ อื่น ๆ' };
  function loadVisitors() {
    var hrs = $('st-vhours').checked, days = +$('st-vdays').value;
    fetch(API + '/v1/admin/visitors?days=' + days + (hrs ? '&hours=72' : days === 1 ? '&hours=24' : ''), { headers: { Authorization: 'Bearer ' + TOK } }).then(function (r) { return r.json(); }).then(function (j) {
      var f = function (x, k) { return x.visitors ? n(x[k]) + ' (' + pct(x[k] / x.visitors, 0) + ')' : '—'; };
      var fill = function (id, rows, cols) { var b = $(id).tBodies[0]; b.textContent = ''; (rows || []).forEach(function (x) { var tr = document.createElement('tr'); cols.forEach(function (c) { cell(tr, typeof c === 'function' ? c(x) : x[c] == null ? '' : x[c]); }); b.appendChild(tr); }); if (!(rows || []).length) { var tr = document.createElement('tr'); cell(tr, 'ยังไม่มีข้อมูล', true); b.appendChild(tr); } };
      var fun = [function (x) { return n(x.visitors); }, function (x) { return n(x.opens); }, function (x) { return f(x, 'started'); }, function (x) { return f(x, 'signed_in'); }, function (x) { return f(x, 'agreed'); }, function (x) { return f(x, 'tutorial'); }];
      fill('st-vsrc', j.sources, [function (x) { return SRC[x.source] || x.source; }].concat(fun));
      fill('st-vday', j.days, ['day'].concat(fun));
      fill('st-vdev', j.devices, [function (x) { return x.device + (x.os ? ' · ' + x.os : ''); }, function (x) { return n(x.visitors); }, function (x) { return f(x, 'tapped'); }, function (x) { return f(x, 'nogis'); }, function (x) { return f(x, 'stuck'); }, function (x) { return f(x, 'started'); }, function (x) { return f(x, 'signed_in'); }, function (x) { return f(x, 'agreed'); }]);
      fill('st-vauth', j.auth, [function (x) { return (x.os || '') + ' · ' + (x.app === 'browser' ? 'เบราว์เซอร์' : x.app) + ' · ' + (x.via === 'redirect' ? 'ผ่านหน้า Google' : x.via === 'email' ? 'อีเมล (รหัส 6 หลัก)' : 'ปุ่ม Google'); }, function (x) { return AUTHR[x.result] || x.result; }, function (x) { return n(x.n); }]);
      var appName = function (x) { var a = String(x.app || ''), out = /^(.+)>out$/.exec(a); return (a === 'browser' ? 'เบราว์เซอร์ปกติ' : out ? (SRC[out[1]] || out[1]) + ' → ออกมาเบราว์เซอร์' : SRC[a] || a) + (x.os && x.os !== 'other' ? ' · ' + x.os : ''); };
      var nn = function (k) { return function (x) { return n(x[k] || 0); }; };
      fill('st-vtest', j.tests || [], [appName, 'campaign', nn('visitors'), nn('ready'), nn('stay'), nn('demo'), nn('demowin'), nn('outapp'), nn('emailcode'), nn('signed_in'), nn('agreed')]);
      fill('st-vapp', j.apps, [appName, function (x) { return n(x.visitors); }, function (x) { return f(x, 'ready'); }, function (x) { return f(x, 'stay'); }, function (x) { return f(x, 'demo'); }, function (x) { return f(x, 'demowin'); }, function (x) { return f(x, 'outapp'); }, function (x) { return f(x, 'emailcode'); }, function (x) { return f(x, 'signed_in'); }, function (x) { return f(x, 'agreed'); }]);
      fill('st-vcamp', j.campaigns, [function (x) { return SRC[x.source] || x.source; }, 'campaign', 'refdom', function (x) { return n(x.visitors); }]);
      $('st-vhourwrap').hidden = !hrs;
      if (hrs) fill('st-vhour', j.hours, [function (x) { return x.day + ' ' + String(x.hour).padStart(2, '0') + ':00'; }, function (x) { return n(x.visitors); }, function (x) { return f(x, 'started'); }, function (x) { return f(x, 'signed_in'); }, function (x) { return Object.keys(x.sources || {}).map(function (k) { return (SRC[k] || k) + ' ' + x.sources[k]; }).join(' · '); }]);
      $('st-vnote').textContent = j.from + ' ถึง ' + j.to;
      summary(j, days);
    }).catch(function () { $('st-vnote').textContent = 'โหลดไม่ได้'; });
  }
  // สรุปเป็นกราฟ (แบบแท็บผู้เข้าชมของหลังบ้าน rrevx.com): ช่วงเวลา · ตัวเลขหลัก · แท่งรายวัน/รายชั่วโมง · กรวย · แหล่ง · เครื่อง
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function hbars(id, rows, max) { // rows: [label, value, text, title]
    var box = $(id); box.textContent = '';
    if (!rows.length) { box.appendChild(el('p', 'note', 'ยังไม่มีข้อมูล')); return; }
    rows.forEach(function (x) {
      var r = el('div', 'r'), t = el('div', 't'), i = el('i'), v = el('span', 'v');
      r.appendChild(el('span', '', x[0])); i.style.width = (max && x[1] ? Math.max(1, x[1] / max * 100) : 0) + '%'; t.appendChild(i); r.appendChild(t);
      v.appendChild(el('b', '', n(x[1]))); if (x[2]) v.appendChild(document.createTextNode(' ' + x[2])); r.appendChild(v); if (x[3]) r.title = x[3]; box.appendChild(r);
    });
  }
  function summary(j, days) {
    [].forEach.call($('st-schips').children, function (b) { b.classList.toggle('on', +b.dataset.d === days); });
    var sum = function (rows, k) { return (rows || []).reduce(function (a, x) { return a + (+x[k] || 0); }, 0); };
    var V = sum(j.days, 'visitors'), S = sum(j.days, 'signed_in'), share = function (x) { return V ? '(' + pct(x / V, 0) + ')' : ''; };
    var kpi = $('st-skpi'); kpi.textContent = '';
    [[V, 'ผู้เข้าชม (ไม่ซ้ำต่อวัน)'], [sum(j.days, 'opens'), 'ครั้งที่เปิดหน้า'], [S, 'เข้าสู่ระบบได้ ' + share(S)], [sum(j.days, 'agreed'), 'ยินยอมแล้ว (เริ่มเล่น)'], [sum(j.days, 'tutorial'), 'จบการสอนเล่น']]
      .concat(days > 1 ? [[Math.round(V / days * 10) / 10, 'ผู้เข้าชมเฉลี่ยต่อวัน']] : [])
      .forEach(function (x) { var t = el('div', 'tile'); t.appendChild(el('b', '', n(x[0]))); t.appendChild(el('span', '', x[1])); kpi.appendChild(t); });
    // แท่ง: 1 วัน = รายชั่วโมงของวันนี้ (ถึงชั่วโมงปัจจุบัน) · หลายวัน = รายวัน (วันที่ไม่มีใครเข้า = 0)
    var pts = [], by = {};
    if (days === 1) {
      (j.hours || []).forEach(function (x) { if (x.day === j.to) by[x.hour] = x; });
      var now = new Date(Date.now() + 7 * 3600e3).getUTCHours();
      for (var h = 0; h <= now; h++) pts.push({ label: String(h).padStart(2, '0') + ':00', v: (by[h] || {}).visitors || 0, s: (by[h] || {}).signed_in || 0 });
      $('st-sct').textContent = 'ผู้เข้าชมรายชั่วโมง วันนี้ (เวลาไทย)';
    } else {
      (j.days || []).forEach(function (x) { by[x.day] = x; });
      for (var d = new Date(j.from + 'T00:00:00Z'); d.toISOString().slice(0, 10) <= j.to; d.setUTCDate(d.getUTCDate() + 1)) {
        var k = d.toISOString().slice(0, 10), x = by[k] || {};
        pts.push({ label: d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', timeZone: 'UTC' }), v: x.visitors || 0, s: x.signed_in || 0, o: x.opens || 0 });
      }
      $('st-sct').textContent = 'ผู้เข้าชมรายวัน';
    }
    var maxV = Math.max(1, Math.max.apply(null, pts.map(function (p) { return p.v; }))), top = Math.max(4, Math.ceil(maxV / 4) * 4);
    var cols = $('st-scols'); cols.textContent = '';
    [1, 2, 3, 4].forEach(function (i) { var g = el('div', 'grid'); g.style.bottom = i * 25 + '%'; g.appendChild(el('span', '', n(top * i / 4))); cols.appendChild(g); });
    pts.forEach(function (p, i) {
      var c = el('div', 'c'), a = el('i', 'a'), b = el('i', 'b'); c.dataset.i = i; c.title = p.label + ': ' + p.v;
      a.style.height = p.v / top * 100 + '%'; b.style.height = p.s / top * 100 + '%'; c.appendChild(a); c.appendChild(b); cols.appendChild(c);
    });
    var xl = $('st-sxl'); xl.textContent = '';
    [pts[0], pts.length > 2 ? pts[Math.floor(pts.length / 2)] : null, pts.length > 1 ? pts[pts.length - 1] : null].forEach(function (p) { xl.appendChild(el('span', '', p ? p.label : '')); });
    var show = function (i) { var p = pts[i]; if (!p) return; [].forEach.call(cols.querySelectorAll('.c'), function (c, k) { c.classList.toggle('on', k === i); });
      var r = $('st-sread'); r.textContent = ''; r.appendChild(el('b', '', p.label)); r.appendChild(document.createTextNode(' · ผู้เข้าชม ')); r.appendChild(el('b', '', n(p.v)));
      r.appendChild(document.createTextNode(' · เข้าสู่ระบบได้ ')); r.appendChild(el('b', '', n(p.s))); };
    cols.onmouseover = cols.onclick = function (e) { var c = e.target.closest && e.target.closest('.c'); if (c) show(+c.dataset.i); };
    $('st-sread').textContent = 'ชี้หรือแตะที่แท่งเพื่อดูตัวเลข';
    // กรวย (#dino-first60): เปิดหน้า → เล่นตัวอย่าง → สงบตัวแรก → แตะ Google → เข้าสู่ระบบ → ยินยอม → จบการสอน · แยกมือถือ/คอม (จากแถวตามเครื่อง)
    funnelJ = j; funnel();
    var src = (j.sources || []).slice().sort(function (a, b) { return b.visitors - a.visitors; });
    hbars('st-ssrc', src.map(function (x) { return [SRC[x.source] || x.source, x.visitors, '· เข้าระบบ ' + n(x.signed_in)]; }), Math.max.apply(null, [1].concat(src.map(function (x) { return x.visitors; }))));
    var OS = { android: 'Android', ios: 'iPhone/iPad', other: '' }, DEV = { mobile: 'มือถือ', desktop: 'คอมพิวเตอร์' };
    var dev = (j.devices || []).slice().sort(function (a, b) { return b.visitors - a.visitors; });
    hbars('st-sdev', dev.map(function (x) { return [(DEV[x.device] || x.device) + (OS[x.os] ? ' · ' + OS[x.os] : ''), x.visitors, '· เข้าระบบ ' + n(x.signed_in)]; }), Math.max.apply(null, [1].concat(dev.map(function (x) { return x.visitors; }))));
    $('st-snote').textContent = j.from === j.to ? j.to : j.from + ' ถึง ' + j.to;
  }
  var funnelJ = null, funnelK = '';
  function funnel() {
    var j = funnelJ; if (!j) return;
    var rows = (j.devices || []).filter(function (x) { return !funnelK || x.device === funnelK; }), sum = function (k) { return rows.reduce(function (a, x) { return a + (+x[k] || 0); }, 0); };
    var V = sum('visitors'), sh = function (x) { return V ? '(' + pct(x / V, 0) + ')' : ''; };
    hbars('st-sfun', [['เปิดหน้า', V, ''], ['▶ เล่นตัวอย่าง', sum('demo'), sh(sum('demo')), 'กด "เล่นเลย" หรือแตะไดโนเสาร์บนแผนที่ (นับตั้งแต่ 27 ต.ค.)'], ['สงบตัวแรก (ตัวอย่าง)', sum('demowin'), sh(sum('demowin'))],
      ['แตะปุ่ม Google', sum('tapped'), sh(sum('tapped')), 'นับตั้งแต่ 26 ต.ค. ~23:00'], ['เข้าสู่ระบบได้', sum('signed_in'), sh(sum('signed_in'))], ['ยินยอม (เริ่มเล่น)', sum('agreed'), sh(sum('agreed'))], ['จบการสอนเล่น', sum('tutorial'), sh(sum('tutorial'))]], V);
    [].forEach.call($('st-sfundev').children, function (b) { b.classList.toggle('on', b.dataset.k === funnelK); });
  }
  $('st-sfundev').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; funnelK = b.dataset.k; funnel(); });
  $('st-schips').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; $('st-vdays').value = b.dataset.d; loadVisitors(); });
  $('st-vdays').addEventListener('change', loadVisitors); $('st-vhours').addEventListener('change', loadVisitors);
  // งบโฆษณา 26–28 ต.ค.: แข่งชวนเพื่อน (DT-150…152)
  var WHY = { not_new: 'ไม่ใช่ผู้เล่นใหม่', no_first_dino: 'ยังไม่สงบตัวแรก', team: 'บัญชีทีม', banned: 'ถูกตัดสิทธิ์', same_phone_as_inviter: 'เครื่องเดียวกับคนชวน' };
  function why(w) { var m = /^phone_used_by_(\d+)$/.exec(w); return m ? 'เครื่องนี้ใช้ ' + m[1] + ' บัญชี (นับครั้งเดียว)' : WHY[w] || w; }
  function cadmin(body) { return fetch(API + '/v1/admin/contest', body ? { method: 'POST', headers: { Authorization: 'Bearer ' + TOK, 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { headers: { Authorization: 'Bearer ' + TOK } }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || r.status); return j; }); }); }
  function local(iso) { var d = new Date(Date.parse(iso) + 7 * 3600e3); return d.toISOString().slice(0, 16); }
  function btn(t, f) { var b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.addEventListener('click', f); return b; }
  function loadContest(j0) {
    (j0 ? Promise.resolve(j0) : cadmin()).then(function (j) {
      var c = j.config; $('st-cton').checked = !!c.on; $('st-ctfrom').value = local(c.start); $('st-ctto').value = local(c.end);
      $('st-ctnote').textContent = (c.on ? 'แสดงในเกมอยู่' : 'ซ่อนในเกม (นับอยู่)') + ' · ลิงก์ชวนที่ใช้ในช่วงนี้ ' + n(j.invites) + ' ครั้ง · บัญชีทีม ' + j.team.length;
      var b = $('st-cttop').tBodies[0]; b.textContent = '';
      j.top.forEach(function (x) { var tr = document.createElement('tr'); cell(tr, '#' + x.rank); cell(tr, x.name + (x.band === '10_19' ? ' (อายุ < 20)' : '')); cell(tr, n(x.n)); cell(tr, n(x.flagged)); cell(tr, x.id.slice(0, 8) + '…');
        var td = document.createElement('td'); td.appendChild(btn(c.banned.indexOf(x.id) >= 0 ? 'คืนสิทธิ์' : 'ตัดสิทธิ์', function () { if (confirm('ยืนยัน?')) cadmin(c.banned.indexOf(x.id) >= 0 ? { unban: x.id } : { ban: x.id }).then(loadContest); }));
        td.appendChild(btn('บัญชีทีม', function () { if (confirm('ตั้งเป็นบัญชีทีม (ไม่นับทั้งชวนและถูกชวน)?')) cadmin({ team_add: x.id }).then(loadContest); })); tr.appendChild(td); b.appendChild(tr); });
      if (!j.top.length) { var t0 = document.createElement('tr'); cell(t0, 'ยังไม่มีใครนับได้', true); b.appendChild(t0); }
      var f = $('st-ctflag').tBodies[0]; f.textContent = '';
      j.flagged.forEach(function (x) { var tr = document.createElement('tr'); cell(tr, new Date(x.at).toLocaleString('th-TH')); cell(tr, x.inviter_name); cell(tr, x.invitee_name + (x.phone ? '' : ' (ไม่มีรหัสเครื่อง)')); cell(tr, x.why.map(why).join(' · '));
        var td = document.createElement('td'); td.appendChild(btn('ตัดสิทธิ์คนชวน', function () { if (confirm('ตัดสิทธิ์ ' + x.inviter_name + '?')) cadmin({ ban: x.inviter }).then(loadContest); })); tr.appendChild(td); f.appendChild(tr); });
      if (!j.flagged.length) { var t1 = document.createElement('tr'); cell(t1, 'ไม่มี', true); f.appendChild(t1); }
    }).catch(function (e) { $('st-ctnote').textContent = 'โหลดไม่ได้ ' + e.message; });
  }
  $('st-ctsave').addEventListener('click', function () {
    var bkk = function (v) { return new Date(Date.parse(v + ':00Z') - 7 * 3600e3).toISOString(); };
    var on = $('st-cton').checked;
    if (on && !confirm('เปิดตาราง + กติกาให้ผู้เล่นทุกคนเห็น — Kelvin อนุมัติข้อความกติกาแล้วใช่ไหม?')) return;
    cadmin({ on: on, start: bkk($('st-ctfrom').value), end: bkk($('st-ctto').value) }).then(function (j) { $('st-ctmsg').textContent = 'บันทึกแล้ว'; loadContest(j); }).catch(function (e) { $('st-ctmsg').textContent = 'บันทึกไม่ได้: ' + e.message; });
  });
  // #dino-line-store: ปุ่มสติกเกอร์ LINE ในร้านค้าเกม (เปิดได้เมื่อหน้า LINE STORE ขึ้นจริง)
  function kadmin(body, q) { return fetch(API + '/v1/admin/stickers' + (q || ''), body ? { method: 'POST', headers: { Authorization: 'Bearer ' + TOK, 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { headers: { Authorization: 'Bearer ' + TOK } }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || r.status); return j; }); }); }
  function kshow(j) {
    $('st-knote').textContent = j.on ? 'เปิดอยู่ (ผู้เล่นเห็นปุ่ม)' : 'ปิดอยู่';
    var st = (j.store || []).map(function (x) { return x.id + ': ' + (x.status === 200 ? 'ขึ้นแล้ว ✅' : x.status === 404 ? 'ยังไม่พบ ⏳' : 'HTTP ' + x.status); }).join(' · ');
    $('st-kmsg').textContent = j.error === 'store_not_ready' ? 'ยังไม่เปิด: หน้าร้านยังไม่ขึ้นครบ · ' + st : st;
  }
  function loadStickers() { kadmin(null).then(kshow).catch(function () { $('st-knote').textContent = '—'; }); }
  $('st-kcheck').addEventListener('click', function () { $('st-kmsg').textContent = 'กำลังตรวจ…'; kadmin(null, '?check=1').then(kshow).catch(function (e) { $('st-kmsg').textContent = e.message; }); });
  $('st-kon').addEventListener('click', function () { $('st-kmsg').textContent = 'กำลังตรวจหน้าร้าน…'; kadmin({ on: true }).then(kshow).catch(function (e) { $('st-kmsg').textContent = e.message; }); });
  $('st-kforce').addEventListener('click', function () { if (!confirm('เปิดปุ่มเลยโดยไม่รอหน้า LINE STORE? (ถ้าร้านยังไม่ขึ้น ผู้เล่นจะเจอ "ไม่พบรายการ")')) return; kadmin({ on: true, force: true }).then(kshow).catch(function (e) { $('st-kmsg').textContent = e.message; }); });
  $('st-koff').addEventListener('click', function () { kadmin({ on: false }).then(kshow).catch(function (e) { $('st-kmsg').textContent = e.message; }); });
  // P13 อารีน่า (DT-164): ปิด / เฉพาะผู้ทดสอบ / เปิดทุกคน
  function aadmin(body) { return fetch(API + '/v1/admin/arena', body ? { method: 'POST', headers: { Authorization: 'Bearer ' + TOK, 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { headers: { Authorization: 'Bearer ' + TOK } }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || r.status); return j; }); }); }
  function showArena(j) { $('st-amode').value = j.mode; $('st-atesters').value = (j.testers || []).join(', '); $('st-anote').textContent = (j.mode === 'off' ? 'ปิดอยู่' : j.mode === 'testers' ? 'เฉพาะผู้ทดสอบ' : 'เปิดทุกคน') + ' · ไฟต์ทั้งหมด ' + j.matches + ' · จบแล้ว ' + j.finished; }
  function loadArena() { aadmin().then(showArena).catch(function () { $('st-anote').textContent = '—'; }); }
  $('st-asave').addEventListener('click', function () {
    var mode = $('st-amode').value;
    if (mode === 'on' && !confirm('เปิดอารีน่าให้ทุกคน — แก้ privacy + ความยินยอมฉบับใหม่ และ Kelvin ลอง 2 เครื่องแล้วใช่ไหม?')) return;
    aadmin({ mode: mode, testers: $('st-atesters').value }).then(function (j) { $('st-amsg').textContent = 'บันทึกแล้ว'; showArena(j); }).catch(function (e) { $('st-amsg').textContent = e.message === 'unknown_tester' ? 'ไม่พบรหัสผู้เล่นบางตัว (ใส่ 8 ตัวแรกให้ตรง)' : 'บันทึกไม่ได้: ' + e.message; });
  });
  // P14 ร้านพาร์ตเนอร์ + วันไดโน (DT-140…145)
  var PT = { dig: '⛏️ จุดขุด', rift: '🌀 รอยแยก', center: '🛰️ ศูนย์ไดโนเสาร์' }, plist = [];
  function padmin(body) { return fetch(API + '/v1/admin/partners', { method: 'POST', headers: { Authorization: 'Bearer ' + TOK, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || r.status); return j; }); }); }
  function pmsg(t) { $('st-pmsg').textContent = t; }
  function ll(v) { var m = String(v || '').split(/[\s,]+/).map(Number); return m.length >= 2 && isFinite(m[0]) && isFinite(m[1]) ? m : null; }
  function loadPartners() {
    fetch(API + '/v1/admin/partners', { headers: { Authorization: 'Bearer ' + TOK } }).then(function (r) { return r.json(); }).then(function (j) {
      plist = j.partners || []; var pr = j.prices_satang || {};
      ['dig', 'rift', 'center'].forEach(function (k) { $('st-pp-' + k).value = pr[k] != null ? pr[k] / 100 : ''; });
      var b = $('st-plist').tBodies[0]; b.textContent = '';
      plist.forEach(function (p) {
        var tr = document.createElement('tr'), wk = (p.week || []).reduce(function (a, d) { return a + d.n; }, 0);
        cell(tr, p.name); cell(tr, PT[p.tier] || p.tier); cell(tr, p.starts_on + ' → ' + p.ends_on); cell(tr, n(wk) + ' คน-วัน'); cell(tr, p.active ? 'เปิด' : 'ปิด');
        var td = document.createElement('td'), e = document.createElement('button'); e.type = 'button'; e.textContent = 'แก้'; e.addEventListener('click', function () { pfill(p); }); td.appendChild(e);
        var c = document.createElement('button'); c.type = 'button'; c.textContent = 'รายงานสัปดาห์ CSV'; c.addEventListener('click', function () { pcsv(p); }); td.appendChild(c);
        // #dino-partner-portal (DT-146): รหัสเชิญเจ้าของร้าน (ใช้ครั้งเดียว 7 วัน) + บัญชีที่ผูกแล้ว (ถอนได้) · ร้านเปิดที่ dinotrak.com/partner
        var iv = document.createElement('button'); iv.type = 'button'; iv.textContent = 'สร้างรหัสเชิญเจ้าของร้าน'; iv.addEventListener('click', function () {
          padmin({ action: 'invite', id: p.id }).then(function (j) { pmsg('รหัสเชิญร้าน ' + p.name + ': ' + j.code + ' · ใช้ครั้งเดียว หมดอายุ ' + new Date(j.expires_at).toLocaleString('th-TH') + ' · เจ้าของร้านเปิด dinotrak.com/partner แล้วใส่รหัส'); }).catch(function (e) { pmsg('สร้างรหัสไม่ได้: ' + e.message); });
        }); td.appendChild(iv);
        (p.users || []).forEach(function (u) { var rv = document.createElement('button'); rv.type = 'button'; rv.textContent = 'ถอนสิทธิ์ ' + u.player; rv.title = 'ผูกเมื่อ ' + u.added_at;
          rv.addEventListener('click', function () { if (!confirm('ถอนสิทธิ์บัญชี ' + u.player + ' จากร้าน ' + p.name + '?')) return; padmin({ action: 'revoke', id: p.id, player: u.key }).then(function () { loadPartners(); }); }); td.appendChild(rv); });
        tr.appendChild(td); b.appendChild(tr);
      });
      if (!plist.length) { var tr0 = document.createElement('tr'); cell(tr0, 'ยังไม่มีร้าน', true); b.appendChild(tr0); }
      var db = $('st-dlist').tBodies[0]; db.textContent = ''; var now = Date.now();
      (j.dino_days || []).forEach(function (d) { var tr = document.createElement('tr'); cell(tr, d.name); cell(tr, new Date(d.starts_at).toLocaleString('th-TH') + ' → ' + new Date(d.ends_at).toLocaleString('th-TH')); cell(tr, n(d.radius_m) + ' ม.'); cell(tr, '×' + d.rare_mult); cell(tr, !d.active ? 'ปิด' : now < d.starts_at ? 'รอเริ่ม' : now < d.ends_at ? 'กำลังจัด' : 'จบแล้ว'); db.appendChild(tr); });
      $('st-pnote').textContent = plist.filter(function (p) { return p.active; }).length + ' ร้านเปิดอยู่';
    }).catch(function () { $('st-pnote').textContent = 'โหลดไม่ได้'; });
  }
  function pfill(p) {
    $('st-pid0').value = p ? p.id : ''; $('st-pname').value = p ? p.name : ''; $('st-ptier').value = p ? p.tier : 'dig'; $('st-pll').value = p ? p.lat + ', ' + p.lng : '';
    $('st-pfrom').value = p ? p.starts_on : ''; $('st-pto').value = p ? p.ends_on : ''; $('st-prf').value = p && p.rare_from != null ? p.rare_from : ''; $('st-prt').value = p && p.rare_to != null ? p.rare_to : '';
    $('st-praid').value = p && p.raid_hours ? p.raid_hours : ''; $('st-pcoupon').value = p && p.coupon || ''; $('st-pnote2').value = p && p.note || ''; $('st-pactive').checked = !p || !!p.active; pmsg('');
  }
  function psave(confirmed) {
    var c = ll($('st-pll').value); if (!c) { pmsg('ใส่พิกัดแบบ "ละติจูด, ลองจิจูด"'); return; }
    var b = { name: $('st-pname').value, tier: $('st-ptier').value, lat: c[0], lng: c[1], starts_on: $('st-pfrom').value, ends_on: $('st-pto').value, rare_from: $('st-prf').value, rare_to: $('st-prt').value,
      raid_hours: $('st-praid').value, coupon: $('st-pcoupon').value, note: $('st-pnote2').value, active: $('st-pactive').checked, confirm: !!confirmed };
    if ($('st-pid0').value) b.id = +$('st-pid0').value;
    padmin(b).then(function (j) {
      if (!j.ok && j.warnings) { var W = { closed_cell: 'จุดนี้อยู่ในช่องที่ปิด (ถนนใหญ่/โรงเรียน/โรงพยาบาล ฯลฯ)', danger_reports: 'มีรายงานจุดอันตรายใกล้ ๆ' }; if (confirm('คำเตือน: ' + j.warnings.map(function (w) { return W[w] || w; }).join(' · ') + '\nยืนยันบันทึกร้านนี้?')) psave(true); return; }
      pmsg('บันทึกแล้ว'); pfill(null); loadPartners();
    }).catch(function (e) { pmsg('บันทึกไม่ได้: ' + e.message); });
  }
  function pcsv(p) {
    fetch(API + '/v1/admin/partners/report?csv=1&id=' + p.id, { headers: { Authorization: 'Bearer ' + TOK } }).then(function (r) { return r.blob(); }).then(function (bl) {
      var a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = 'dinotrak-shop-' + p.id + '.csv'; document.body.appendChild(a); a.click(); a.remove();
    }).catch(function () { pmsg('ดาวน์โหลดรายงานไม่ได้'); });
  }
  $('st-psave').addEventListener('click', function () { psave(false); }); $('st-pnew').addEventListener('click', function () { pfill(null); });
  $('st-ppsave').addEventListener('click', function () { padmin({ action: 'prices', dig: +$('st-pp-dig').value, rift: +$('st-pp-rift').value, center: +$('st-pp-center').value }).then(function () { pmsg('บันทึกราคาแล้ว'); loadPartners(); }).catch(function (e) { pmsg('บันทึกราคาไม่ได้: ' + e.message); }); });
  $('st-dsave').addEventListener('click', function () {
    var c = ll($('st-dll').value); if (!c) { pmsg('ใส่จุดกลางวันไดโนแบบ "ละติจูด, ลองจิจูด"'); return; }
    var tz = function (v) { return v ? new Date(v + ':00+07:00').toISOString() : ''; };
    padmin({ action: 'dinoday', name: $('st-dname').value, lat: c[0], lng: c[1], radius_m: +$('st-dr').value, starts_at: tz($('st-ds').value), ends_at: tz($('st-de').value), rare_mult: +$('st-dm').value, rift_mult: +$('st-drm').value })
      .then(function () { pmsg('ตั้งวันไดโนแล้ว'); loadPartners(); }).catch(function (e) { pmsg('ตั้งไม่ได้: ' + e.message + ' (ช่วงยาวสุด 7 วัน · รัศมี 50–20,000 ม.)'); });
  });
  var TOK = null, KIND = { bug: '🐞 บั๊ก', idea: '💡 ไอเดีย', other: '💬 อื่น ๆ' };
  function loadFeedback() {
    if (!TOK) return;
    fetch(API + '/v1/admin/feedback', { headers: { Authorization: 'Bearer ' + TOK } }).then(function (r) { return r.json(); }).then(function (j) {
      var b = $('st-fb').tBodies[0]; b.textContent = '';
      (j.items || []).forEach(function (x) {
        var tr = document.createElement('tr'), c = x.ctx || {};
        cell(tr, new Date(x.at).toLocaleString('th-TH')); cell(tr, KIND[x.kind] || x.kind); cell(tr, x.text + (x.note ? ' — ' + x.note : ''));
        cell(tr, [c.os, c.browser, c.app, c.w && c.h ? c.w + '×' + c.h : '', c.gps, 'เลเวล ' + (x.level || '?'), 'สอน ' + (x.tut == null ? '?' : x.tut), c.ver].filter(Boolean).join(' · '));
        var td = document.createElement('td'); ['new', 'seen', 'done'].forEach(function (st) { var btn = document.createElement('button'); btn.type = 'button'; btn.textContent = { new: 'ใหม่', seen: 'อ่านแล้ว', done: 'เสร็จ' }[st]; btn.disabled = x.status === st; btn.setAttribute('data-fb', x.id + ':' + st);
          btn.addEventListener('click', function () { fetch(API + '/v1/admin/feedback', { method: 'POST', headers: { Authorization: 'Bearer ' + TOK, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: x.id, status: st }) }).then(loadFeedback); }); td.appendChild(btn); });
        tr.appendChild(td); b.appendChild(tr);
      });
      if (!(j.items || []).length) { var tr2 = document.createElement('tr'); cell(tr2, 'ยังไม่มี', true); b.appendChild(tr2); }
    }).catch(function () {});
  }
  // P9 (DT-97, Kelvin 24 ต.ค. "เก็บสถิติผู้เล่นว่ามาจากไหนบ้าง แสดงเป็น heatmap ในแผนที่"): นับรวมต่อพื้นที่ ~5 ตร.กม. ต่อวัน ไม่มีรายคน
  var ML = { css: ['https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css', 'sha384-MinO0mNliZ3vwppuPOUnGa+iq619pfMhLVUXfC4LHwSCvF9H+6P/KO4Q7qBOYV5V'],
    js: ['https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js', 'sha384-SYKAG6cglRMN0RVvhNeBY0r3FYKNOJtznwA0v7B5Vp9tr31xAHsZC0DqkQ/pZDmj'] };
  var STYLES = ['https://maps.rrevx.com/style.json', 'https://tiles.openfreemap.org/styles/liberty'];
  var hm = { map: null, data: null, loading: null };
  function loadML() {
    if (window.maplibregl) return Promise.resolve();
    if (hm.loading) return hm.loading;
    hm.loading = new Promise(function (ok, no) {
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = ML.css[0]; l.integrity = ML.css[1]; l.crossOrigin = 'anonymous'; document.head.appendChild(l);
      var sc = document.createElement('script'); sc.src = ML.js[0]; sc.integrity = ML.js[1]; sc.crossOrigin = 'anonymous'; sc.onload = function () { ok(); }; sc.onerror = function () { hm.loading = null; no(new Error('maplibre')); }; document.head.appendChild(sc);
    });
    return hm.loading;
  }
  // แผนที่ชุดเดียวกับเกม (maps.rrevx.com มีไทย + ลาว) → สำรอง OpenFreeMap
  function pickStyle(i) {
    i = i || 0; if (i >= STYLES.length) return Promise.resolve(STYLES[STYLES.length - 1]);
    return fetch(STYLES[i]).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (st) {
      // แผนที่ของเราเป็นไฟล์ PMTiles: ต้องลงทะเบียน pmtiles:// ก่อน (เหมือนหน้าเกม) ไม่งั้นเห็นแต่พื้นว่าง
      if (!/"pmtiles:\/\//.test(JSON.stringify(st.sources || {})) || window.pmtiles) return st;
      return new Promise(function (ok, no) { var sc = document.createElement('script'); sc.src = '/vendor/pmtiles-4.5.0.js'; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); })
        .then(function () { maplibregl.addProtocol('pmtiles', new pmtiles.Protocol().tile); return st; });
    }).catch(function () { return pickStyle(i + 1); });
  }
  // ~5 ตร.กม. = จุดความร้อน · พื้นที่ที่รวมขึ้นไป (~250 / ~12,000 ตร.กม.) = วาดทั้งพื้นที่ (หกเหลี่ยม) ไม่ใช่จุดกลางพื้นที่
  // (Kelvin 24 ต.ค. "Heatmap ขึ้นผิดที่": จุดกลางพื้นที่ระดับจังหวัดดูเหมือนมีคนเล่นที่อำเภออื่นจริง ๆ)
  var AREA = { 7: '~5 ตร.กม.', 5: '~250 ตร.กม.', 3: '~12,000 ตร.กม. (ราวจังหวัด)' };
  function heatGeo(j) {
    return { type: 'FeatureCollection', features: (j.cells || []).map(function (c, i) {
      var props = { n: c.n, res: c.res, rank: i + 1 };
      return c.res === 7 || !c.ring ? { type: 'Feature', geometry: { type: 'Point', coordinates: [c.lng, c.lat] }, properties: props }
        : { type: 'Feature', geometry: { type: 'Polygon', coordinates: [c.ring] }, properties: props };
    }) };
  }
  function drawHeat(j) {
    var m = hm.map; if (!m || !hm.ready) return;
    var max = Math.max(4, (j.cells[0] || {}).n || 0), data = heatGeo(j); // จุดหยุดของสีต้องเรียงขึ้นเสมอ (3 < max)
    var fill = ['interpolate', ['linear'], ['get', 'n'], 3, 'rgba(53,242,255,0.35)', max, 'rgba(255,79,184,0.5)'];
    if (m.getSource('heat')) {
      m.getSource('heat').setData(data); m.setPaintProperty('heat', 'heatmap-weight', ['interpolate', ['linear'], ['get', 'n'], 0, 0, 3, 0.25, max, 1]);
      m.setPaintProperty('heat-pt', 'circle-radius', ['interpolate', ['linear'], ['get', 'n'], 3, 6, max, 18]); m.setPaintProperty('heat-area', 'fill-color', fill);
    } else {
      m.addSource('heat', { type: 'geojson', data: data });
      var PT = ['==', ['geometry-type'], 'Point'], AR = ['==', ['geometry-type'], 'Polygon'];
      m.addLayer({ id: 'heat-area', type: 'fill', source: 'heat', filter: AR, paint: { 'fill-color': fill } });
      m.addLayer({ id: 'heat-edge', type: 'line', source: 'heat', filter: AR, paint: { 'line-color': '#ff4fb8', 'line-width': 2, 'line-dasharray': [2, 1] } });
      m.addLayer({ id: 'heat', type: 'heatmap', source: 'heat', filter: PT, maxzoom: 14, paint: {
        'heatmap-weight': ['interpolate', ['linear'], ['get', 'n'], 0, 0, 3, 0.25, max, 1],
        'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 4, 1, 12, 3],
        'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 4, 16, 8, 30, 12, 70],
        'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(53,242,255,0)', 0.15, 'rgba(53,242,255,0.55)', 0.4, '#7cf2b0', 0.6, '#ffc94d', 0.8, '#ff6a5c', 1, '#ff4fb8'],
        'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 10, 0.9, 14, 0.35] } });
      m.addLayer({ id: 'heat-pt', type: 'circle', source: 'heat', filter: PT, minzoom: 9, paint: {
        'circle-radius': ['interpolate', ['linear'], ['get', 'n'], 3, 6, max, 18], 'circle-color': '#ff4fb8', 'circle-opacity': 0.8, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.5 } });
      ['heat-pt', 'heat-area'].forEach(function (id) {
        m.on('click', id, function (e) { var p = e.features[0].properties; new maplibregl.Popup({ closeButton: false }).setLngLat(e.lngLat).setText('อันดับ ' + p.rank + ' · ' + n(p.n) + ' ผู้เล่น-วัน · พื้นที่ ' + AREA[p.res] + (p.res === 7 ? '' : ' · ไม่รู้ว่าอยู่ตรงไหนในพื้นที่นี้')).addTo(m); });
        m.on('mouseenter', id, function () { m.getCanvas().style.cursor = 'pointer'; }); m.on('mouseleave', id, function () { m.getCanvas().style.cursor = ''; });
      });
    }
    if (j.cells.length) m.fitBounds(cellBounds(j.cells), { padding: 30, maxZoom: 11, duration: 0 });
  }
  function cellBounds(cs) { var b = new maplibregl.LngLatBounds(); cs.forEach(function (c) { (c.ring || [[c.lng, c.lat]]).forEach(function (p) { b.extend(p); }); }); return b; }
  function heatTable(j) {
    var tb = $('st-heattop').tBodies[0]; tb.textContent = '';
    j.cells.slice(0, 15).forEach(function (c, i) {
      var tr = document.createElement('tr'); cell(tr, String(i + 1)); cell(tr, n(c.n)); cell(tr, AREA[c.res]); cell(tr, c.res === 7 ? c.lat.toFixed(3) + ', ' + c.lng.toFixed(3) : 'ทั้งพื้นที่ (กลาง ' + c.lat.toFixed(2) + ', ' + c.lng.toFixed(2) + ')');
      var td = document.createElement('td'), bt = document.createElement('button'); bt.type = 'button'; bt.textContent = 'ดูบนแผนที่';
      bt.addEventListener('click', function () { if (hm.map) { if (c.ring && c.res !== 7) hm.map.fitBounds(cellBounds([c]), { padding: 30 }); else hm.map.flyTo({ center: [c.lng, c.lat], zoom: 12 }); } $('st-heatmap').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
      td.appendChild(bt); tr.appendChild(td); tb.appendChild(tr);
    });
    if (!j.cells.length) { var tr2 = document.createElement('tr'); cell(tr2, 'ยังไม่มีพื้นที่ที่มีผู้เล่นถึง 3 คน', true); tb.appendChild(tr2); }
  }
  function loadHeat() {
    if (!TOK) return;
    var kind = $('st-hkind').value, days = $('st-hdays').value;
    $('st-heatnote').textContent = 'กำลังโหลด…';
    fetch(API + '/v1/admin/heat?days=' + days + '&kind=' + kind, { headers: { Authorization: 'Bearer ' + TOK } }).then(function (r) { return r.json(); }).then(function (j) {
      hm.data = j; if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__stHeat = j;
      $('st-heatnote').textContent = 'รวม ' + n(j.total) + ' ผู้เล่น-วัน · ' + n(j.cells.length) + ' พื้นที่' + (j.hidden ? ' · ไม่แสดง ' + n(j.hidden) + ' (พื้นที่ที่มีผู้เล่นน้อยเกินไป)' : '');
      heatTable(j);
      if (hm.map) { drawHeat(j); return; }
      return loadML().then(function () { return pickStyle(); }).then(function (style) {
        if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__stHm = hm;
        hm.map = new maplibregl.Map({ container: 'st-heatmap', style: style, center: [100.5, 13.75], zoom: 5, attributionControl: { compact: true } });
        hm.map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
        hm.map.on('load', function () { hm.ready = true; drawHeat(hm.data); if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__stHeatMap = hm.map; });
      });
    }).catch(function () { $('st-heatnote').textContent = 'โหลดแผนที่ไม่ได้'; });
  }
  $('st-hkind').addEventListener('change', loadHeat); $('st-hdays').addEventListener('change', loadHeat);

  // P9 (DT-93): ช่วงทดสอบ — โหมด ประเทศ ที่นั่ง โควตาชวนเพื่อน · ทำรหัสเชิญ · รับจากคิว
  var VIA = { early: 'เล่นก่อนปิด', code: 'รหัสเชิญ', friend: 'ลิงก์เพื่อน', waitlist: 'จากคิว', open: 'ช่วงเปิด', admin: 'แอดมิน' };
  function betaPost(body) { return fetch(API + '/v1/admin/beta', { method: 'POST', headers: { Authorization: 'Bearer ' + TOK, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || r.status); return j; }); }); }
  function loadBeta() {
    if (!TOK) return;
    fetch(API + '/v1/admin/beta', { headers: { Authorization: 'Bearer ' + TOK } }).then(function (r) { return r.json(); }).then(function (j) {
      $('st-bmode').value = j.mode; $('st-bcountries').value = (j.countries || []).join(','); $('st-bcap').value = j.cap; $('st-bfriends').value = j.friendInvites;
      $('st-betanote').textContent = 'มีสิทธิ์ ' + n(j.testers) + ' คน (' + Object.keys(j.access || {}).map(function (k) { return (VIA[k] || k) + ' ' + n(j.access[k]); }).join(' · ') + ') · ในคิว ' + n(j.waitlist) + ' คน';
      var b = $('st-bcodelist').tBodies[0]; b.textContent = '';
      (j.codes || []).forEach(function (c) { var tr = document.createElement('tr'); cell(tr, c.code); cell(tr, c.label || '—'); cell(tr, n(c.uses) + ' / ' + n(c.uses_max)); cell(tr, c.expires_at ? new Date(c.expires_at).toLocaleDateString('th-TH') : 'ไม่หมด'); b.appendChild(tr); });
      if (!(j.codes || []).length) { var tr2 = document.createElement('tr'); cell(tr2, 'ยังไม่มีรหัส', true); b.appendChild(tr2); }
    }).catch(function () {});
  }
  function bmsg(t) { $('st-bmsg').textContent = t; }
  $('st-bsave').addEventListener('click', function () {
    betaPost({ action: 'set', mode: $('st-bmode').value, countries: $('st-bcountries').value, cap: +$('st-bcap').value, friend_invites: +$('st-bfriends').value })
      .then(function () { bmsg('บันทึกแล้ว (มีผลภายใน 30 วินาที)'); loadBeta(); }).catch(function (e) { bmsg('บันทึกไม่ได้: ' + e.message); });
  });
  $('st-bcodes').addEventListener('click', function () {
    betaPost({ action: 'codes', n: +$('st-bn').value, uses: +$('st-buses').value, days: +$('st-bdays').value, label: $('st-blabel').value })
      .then(function (j) { bmsg('ทำรหัสแล้ว ' + j.codes.length + ' รหัส: ' + j.codes.join(' ')); loadBeta(); }).catch(function (e) { bmsg('ทำรหัสไม่ได้: ' + e.message); });
  });
  $('st-bgo').addEventListener('click', function () {
    betaPost({ action: 'admit', n: +$('st-badmit').value }).then(function (j) { bmsg('รับเข้าจากคิวแล้ว ' + j.admitted + ' คน'); loadBeta(); }).catch(function (e) { bmsg('รับเข้าไม่ได้: ' + e.message); });
  });
  var sb = null;
  try { sb = window.DTAuth.client(API); } catch (e) { sb = null; } // gauth.js (session เดียวกับหน้าเกม)
  if (!sb) { say('โหลดระบบเข้าสู่ระบบไม่สำเร็จ', true); return; }
  say('กำลังโหลด…');
  sb.auth.getSession().then(function (r) {
    var s = r.data && r.data.session;
    if (!s) { say('เข้าสู่ระบบที่หน้าเกมก่อน แล้วกลับมาที่หน้านี้', true); $('st-range').textContent = ''; return; }
    TOK = s.access_token;
    return fetch(API + '/v1/admin/stats?days=30', { headers: { Authorization: 'Bearer ' + s.access_token } }).then(function (res) {
      return res.json().then(function (j) {
        if (res.status === 403) { say('บัญชีนี้ไม่มีสิทธิ์ดูหน้านี้', true); $('st-range').textContent = ''; return; }
        if (!res.ok) throw new Error(j.error || res.status);
        say(''); render(j);
      });
    });
  }).catch(function () { say('โหลดตัวเลขไม่ได้ ลองใหม่อีกครั้ง', true); });
})();
