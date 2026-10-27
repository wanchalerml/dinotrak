/* AaiixZ : DinoTrak · สำหรับร้านพาร์ตเนอร์ (#dino-partner-portal · Kelvin 27 ต.ค. 2569 06:00 · DT-146…149)
   ล็อกอิน Google (gauth.js ระบบเดียวกับเกม) → ใส่รหัสเชิญครั้งแรก → ดูยอดร้านตัวเอง (เซิร์ฟเวอร์ตรวจสิทธิ์ทุกคำขอ) · ตัวเลขรวมเท่านั้น · ดูอย่างเดียว */
(function () {
  'use strict';
  var API = 'https://dino-api.rrevx.com';
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) { var q0 = new URLSearchParams(location.search); if (q0.get('api')) API = q0.get('api'); }
  var $ = function (id) { return document.getElementById(id); };
  var n = function (x) { return x == null ? '<3' : Number(x).toLocaleString('th-TH'); };
  var say = function (t, err) { $('pt-msg').textContent = t || ''; $('pt-msg').className = 'dt-msg' + (err ? ' err' : ''); };
  var TIER = { dig: 'ขุดฟอสซิล', rift: 'รอยแยกประจำร้าน', center: 'ศูนย์ติดตามปรากฏการณ์' };
  var ERR = { bad_code: 'รหัสเชิญไม่ถูกต้อง', code_used: 'รหัสนี้ถูกใช้แล้ว ขอรหัสใหม่จากทีมงาน', code_expired: 'รหัสหมดอายุแล้ว (7 วัน) ขอรหัสใหม่จากทีมงาน', shop_full: 'ร้านนี้มีบัญชีครบ 3 บัญชีแล้ว',
    adults_only: 'หน้านี้สำหรับบัญชีผู้ใหญ่ (อายุ 20 ปีขึ้นไป) เท่านั้น', consent_required: 'เปิดหน้าเกมแล้วกดยินยอมก่อน 1 ครั้ง แล้วกลับมาที่หน้านี้', not_your_shop: 'บัญชีนี้ไม่ได้ผูกกับร้านนี้',
    package_over: 'แพ็กเกจหมดอายุเกิน 90 วันแล้ว ต่ออายุ ติดต่อทีมงาน' };
  var TOK = null, shops = [], cur = null;
  function api(path, body) {
    var o = { headers: { Authorization: 'Bearer ' + TOK } }; if (body) { o.method = 'POST'; o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch(API + path, o).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || r.status); e.code = j.error; throw e; } return j; }); });
  }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function loadMine() {
    return api('/v1/partner/mine').then(function (j) {
      shops = j.shops || []; $('pt-login').hidden = true;
      if (!shops.length) { $('pt-join').hidden = false; $('pt-body').hidden = true; say(''); return; }
      $('pt-join').hidden = true; $('pt-body').hidden = false;
      var sel = $('pt-shop'); sel.textContent = ''; shops.forEach(function (s) { var o = el('option', '', s.name); o.value = s.id; sel.appendChild(o); });
      var want = cur && shops.some(function (s) { return s.id === cur; }) ? cur : shops[0].id; sel.value = want; report(want);
    }).catch(function (e) { say(ERR[e.code] || 'โหลดไม่ได้ ลองใหม่อีกครั้ง', true); });
  }
  function report(id) {
    cur = +id; say('กำลังโหลด…');
    api('/v1/partner/report?id=' + cur).then(function (j) {
      say(''); var s = j.shop, c = j.counts, w = j.week;
      var pk = $('pt-pack'); pk.textContent = '';
      pk.appendChild(el('b', '', s.name)); pk.appendChild(el('div', 'note', 'แพ็กเกจ: ' + (TIER[s.tier] || s.tier) + ' · ' + s.starts_on + ' ถึง ' + s.ends_on));
      pk.appendChild(el('div', s.expired ? 'warn' : '', s.expired ? 'แพ็กเกจหมดอายุแล้ว (ดูย้อนหลังได้ 90 วัน) · ต่ออายุ ติดต่อทีมงาน' : 'เหลืออีก ' + s.days_left + ' วัน'));
      var t = $('pt-tiles'); t.textContent = '';
      var diff = w.last ? Math.round((w.this - w.last) / w.last * 100) : null;
      [[c.today, 'วันนี้'], [c.d7, '7 วันล่าสุด'], [c.d30, '30 วันล่าสุด'], [c.package, 'ทั้งแพ็กเกจ'], [w.this, '7 วันนี้ เทียบ 7 วันก่อน ' + (diff == null ? '(—)' : '(' + (diff >= 0 ? '+' : '') + diff + '%)')]]
        .forEach(function (x) { var d = el('div', 'tile'); d.appendChild(el('b', '', n(x[0]))); d.appendChild(el('span', '', x[1] + ' (คน-วัน)')); t.appendChild(d); });
      bars(j.daily);
      var hb = $('pt-hours').tBodies[0]; hb.textContent = '';
      j.hours.filter(function (h) { return h.n !== 0; }).forEach(function (h) { var tr = el('tr'); tr.appendChild(el('td', '', String(h.hour).padStart(2, '0') + ':00–' + String((h.hour + 1) % 24).padStart(2, '0') + ':00')); tr.appendChild(el('td', '', n(h.n))); hb.appendChild(tr); });
      if (!hb.rows.length) { var tr0 = el('tr'); tr0.appendChild(el('td', '', 'ยังไม่มีผู้เล่นมาที่ร้าน')); tr0.appendChild(el('td', '', '')); hb.appendChild(tr0); }
      var su = $('pt-setup'), st = j.setup; su.textContent = '';
      su.appendChild(el('div', '', 'ชั่วโมงตัวหายาก: ' + (st.rare_from != null ? String(st.rare_from).padStart(2, '0') + ':00–' + String(st.rare_to).padStart(2, '0') + ':00' : 'ไม่ได้ตั้ง')));
      su.appendChild(el('div', '', 'รอยแยกใหญ่: ' + (st.raid_hours ? st.raid_hours.split(',').map(function (h) { return h + ':00'; }).join(', ') : 'ไม่ได้ตั้ง')));
      su.appendChild(el('div', '', 'คูปอง (ผู้เล่น 20 ปีขึ้นไปเห็น): ' + (st.coupon || 'ไม่ได้ตั้ง')));
      $('pt-note').textContent = j.note || '';
    }).catch(function (e) { say(ERR[e.code] || 'โหลดไม่ได้ ลองใหม่อีกครั้ง', true); });
  }
  function bars(days) {
    var max = Math.max(1, Math.max.apply(null, days.map(function (d) { return d.n; }))), top = Math.max(4, Math.ceil(max / 4) * 4), cols = $('pt-cols'); cols.textContent = '';
    [1, 2, 3, 4].forEach(function (i) { var g = el('div', 'grid'); g.style.bottom = i * 25 + '%'; g.appendChild(el('span', '', n(top * i / 4))); cols.appendChild(g); });
    days.forEach(function (d, i) { var c = el('div', 'c'), b = el('i'); c.dataset.i = i; b.style.height = d.n / top * 100 + '%'; c.title = d.day + ': ' + d.n; c.appendChild(b); cols.appendChild(c); });
    var lab = function (d) { return d ? new Date(d.day + 'T00:00:00Z').toLocaleDateString('th-TH', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : ''; };
    var xl = $('pt-xl'); xl.textContent = ''; [days[0], days[Math.floor(days.length / 2)], days[days.length - 1]].forEach(function (d) { xl.appendChild(el('span', '', lab(d))); });
    cols.onmouseover = cols.onclick = function (e) { var c = e.target.closest && e.target.closest('.c'); if (!c) return; var d = days[+c.dataset.i];
      [].forEach.call(cols.querySelectorAll('.c'), function (x) { x.classList.toggle('on', x === c); }); $('pt-read').textContent = lab(d) + ' · ' + n(d.n) + ' คน'; };
  }
  $('pt-shop').addEventListener('change', function () { report($('pt-shop').value); });
  $('pt-addshop').addEventListener('click', function () { $('pt-join').hidden = false; $('pt-code').focus(); });
  $('pt-joingo').addEventListener('click', function () {
    var code = $('pt-code').value.trim(); if (!code) { say('ใส่รหัสเชิญก่อน', true); return; }
    say('กำลังตรวจรหัส…');
    api('/v1/partner/join', { code: code }).then(function (j) { $('pt-code').value = ''; cur = j.partner_id; say('ผูกบัญชีกับร้านแล้ว'); return loadMine(); }).catch(function (e) { say(ERR[e.code] || 'ลองใหม่อีกครั้ง', true); });
  });
  $('pt-code').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('pt-joingo').click(); });
  $('pt-csv').addEventListener('click', function () {
    fetch(API + '/v1/partner/report?csv=1&id=' + cur, { headers: { Authorization: 'Bearer ' + TOK } }).then(function (r) { if (!r.ok) throw new Error(); return r.blob(); }).then(function (b) {
      var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'dinotrak-shop-' + cur + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 500);
    }).catch(function () { say('ดาวน์โหลดไม่ได้ ลองใหม่อีกครั้ง', true); });
  });
  // รอบแรกดูอย่างเดียว: "ขอแก้ไข" = ส่งข้อความถึงทีมงาน (กล่องแจ้งปัญหาเดิมของเกม) ให้แอดมินแก้ใน /stats
  $('pt-ask').addEventListener('click', function () { $('pt-askbox').hidden = !$('pt-askbox').hidden; });
  $('pt-asksend').addEventListener('click', function () {
    var t = $('pt-asktext').value.trim(); if (!t) { $('pt-askmsg').textContent = 'พิมพ์ข้อความก่อน'; return; }
    var s = shops.filter(function (x) { return x.id === cur; })[0] || {};
    api('/v1/feedback', { kind: 'other', text: '[ร้านพาร์ตเนอร์ #' + cur + ' ' + (s.name || '') + '] ' + t, ctx: { app: 'partner', ver: 'partner' } })
      .then(function () { $('pt-asktext').value = ''; $('pt-askmsg').textContent = 'ส่งแล้ว ทีมงานจะติดต่อกลับ'; }).catch(function (e) { $('pt-askmsg').textContent = ERR[e.code] || 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง'; });
  });
  var ls = $('pt-lang'); ls.value = (window.DT_I18N && DT_I18N.lang) || 'th'; ls.addEventListener('change', function () { if (window.DT_I18N) DT_I18N.set(ls.value); });
  var sb = null; try { sb = window.DTAuth.client(API); } catch (e) { sb = null; }
  if (!sb) { say('โหลดระบบเข้าสู่ระบบไม่สำเร็จ', true); return; }
  function showLogin() {
    $('pt-login').hidden = false; $('pt-join').hidden = true; $('pt-body').hidden = true; say('');
    if (window.DTAuth) DTAuth.mount($('pt-google'), { onStart: function () { say('กำลังเข้าสู่ระบบ…'); }, onError: function (m) { say(m, true); } });
  }
  $('pt-google').addEventListener('click', function () { sb.auth.signInWithOAuth().catch(function () { say('ยังเข้าสู่ระบบด้วย Google ไม่ได้ ลองใหม่ภายหลัง', true); }); });
  sb.auth.onAuthStateChange(function (ev, s) { if (ev === 'SIGNED_IN' && s) { TOK = s.access_token; loadMine(); } });
  sb.auth.getSession().then(function (r) { var s = r.data && r.data.session; if (!s) { showLogin(); return; } TOK = s.access_token; loadMine(); });
})();
