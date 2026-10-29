/* DinoTrak — ฟ้าจริงของผู้เล่นบนหน้าหลัก (Kelvin 29 ต.ค. 2569 "ดึงสภาพอากาศจริงของผู้เล่นและกลางวันกลางคืนมาไว้ในหน้าหลักด้วย")
   · กลางวัน/กลางคืน = มุมดวงอาทิตย์จริงที่ตำแหน่งผู้เล่น (คำนวณในเครื่อง ไม่ส่งตำแหน่งไปไหน) · กลางคืนแผนที่มืดลง · เช้าตรู่ชมพู · ใกล้ค่ำส้ม
   · อากาศ = อากาศจริงที่เซิร์ฟเวอร์ส่งมากับ /v1/rifts (MET Norway, ช่องละ ~50 กม. ต่อชั่วโมง) · ฝน = เม็ดฝนตกบนแผนที่ · เมฆมาก = ฟ้าหม่น · แดด = แสงจ้ามุมจอ
   · สีทาทับเฉพาะภาพแผนที่ + ตัว 3 มิติ (ชั้นอยู่ใต้หมุดและปุ่ม) · ฝนอยู่เหนือหมุด ใต้แผงและปุ่ม · ประหยัดแบต/ลดการเคลื่อนไหว = ฝนไม่ขยับ
   window.DinoSky = { attach(map), set({ lat, lng, wx }), sunAlt(lat, lng, ms), phase(lat, lng, ms), state() } */
window.DinoSky = (function () {
  'use strict';
  var R = Math.PI / 180, J2000 = 946728000000;
  // มุมเงยดวงอาทิตย์ (องศา) แบบย่อของ NOAA — คลาดไม่เกิน ~1° พอสำหรับบอกเช้า/ค่ำ
  function sunAlt(lat, lng, ms) {
    var n = (ms - J2000) / 86400000, L = (280.46 + 0.9856474 * n) % 360, g = ((357.528 + 0.9856003 * n) % 360) * R;
    var lam = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R, eps = (23.439 - 4e-7 * n) * R;
    var ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)), dec = Math.asin(Math.sin(eps) * Math.sin(lam));
    var gmst = (18.697374558 + 24.06570982441908 * n) % 24, ha = (gmst * 15 + lng) * R - ra;
    return Math.asin(Math.sin(lat * R) * Math.sin(dec) + Math.cos(lat * R) * Math.cos(dec) * Math.cos(ha)) / R;
  }
  function phase(lat, lng, ms) {
    var a = sunAlt(lat, lng, ms);
    if (a >= 8) return 'day';
    if (a < -4) return 'night';
    return sunAlt(lat, lng, ms + 600000) > a ? 'dawn' : 'dusk';
  }
  var LABEL = { day: '☀️ กลางวันที่นี่', dawn: '🌅 เช้าตรู่ที่นี่', dusk: '🌇 ใกล้ค่ำแล้วที่นี่', night: '🌙 กลางคืนที่นี่' };
  var WX = { rain: '🌧️ ฝนตก', sun: '☀️ ฟ้าโปร่ง', cloud: '⛅ เมฆมาก' };
  var st = { lat: null, lng: null, wx: null, ph: null, map: null }, timer = 0;
  function clock() { var m = /[?&]clock=([^&]+)/.exec(location.search); var t = m ? Date.parse(decodeURIComponent(m[1])) : NaN; return isNaN(t) ? Date.now() : t; } // ?clock= ใช้ในเทสต์/ถ่ายภาพ
  function $(id) { return document.getElementById(id); }
  function el(tag, cls) { var e = document.createElement(tag); e.className = cls; e.setAttribute('aria-hidden', 'true'); return e; }
  function apply() {
    if (st.lat == null) return;
    var ph = phase(st.lat, st.lng, clock()), b = document.body, w = st.wx && st.wx.kind;
    st.ph = ph;
    ['day', 'dawn', 'dusk', 'night'].forEach(function (p) { b.classList.toggle('sky-' + p, p === ph); });
    ['rain', 'sun', 'cloud'].forEach(function (k) { b.classList.toggle('wx-' + k, k === w); });
    var h = $('dt-skyhud'); if (!h) return;
    h.hidden = false;
    $('dt-skyph').textContent = LABEL[ph];
    var t = $('dt-skywx');
    if (w) { t.hidden = false; $('dt-skywxk').textContent = WX[w]; $('dt-skytemp').textContent = st.wx.temp != null ? ' ' + Math.round(st.wx.temp) + '°C' : ''; } else t.hidden = true; // อุณหภูมิแยกช่อง: ข้อความแปลต้องตรงทั้งก้อน
    var n = $('dt-skynote'); if (n) n.textContent = st.wx && st.wx.note ? st.wx.note : '';
  }
  function attach(map) {
    st.map = map;
    var cc = map.getCanvasContainer && map.getCanvasContainer(), cv = map.getCanvas && map.getCanvas();
    if (cc && cv && !cc.querySelector('.dt-sky')) cc.insertBefore(el('div', 'dt-sky'), cv.nextSibling); // ใต้หมุด: ทาสีเฉพาะแผนที่ + 3 มิติ
    var box = $('dt-map'); if (box && !box.querySelector('.dt-rain')) box.appendChild(el('div', 'dt-rain'));
    apply();
  }
  function set(o) {
    if (o.lat != null && o.lng != null) { st.lat = o.lat; st.lng = o.lng; }
    if ('wx' in o) st.wx = o.wx || null;
    apply();
    if (!timer) timer = setInterval(apply, 60000); // พระอาทิตย์ขึ้น/ตกระหว่างเล่น
  }
  document.addEventListener('click', function (e) { var h = e.target && e.target.closest && e.target.closest('#dt-skyhud'); if (h) h.classList.toggle('open'); });
  return { attach: attach, set: set, sunAlt: sunAlt, phase: phase, state: function () { return { ph: st.ph, wx: st.wx && st.wx.kind, lat: st.lat, lng: st.lng }; } };
})();
