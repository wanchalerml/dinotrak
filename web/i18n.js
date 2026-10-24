/* DinoTrak — ภาษาอังกฤษ (DT-100 · Kelvin 24 ต.ค. 2569 "open beta เปิดทั่ว asia") + ภาษาลาว (DT-102 · เปิดในลาว)
   · หน้าเกมเขียนเป็นภาษาไทยเหมือนเดิม · โหมดอังกฤษ/ลาว: ไฟล์นี้เปลี่ยนข้อความไทยทุกชิ้นที่ขึ้นบนจอจาก lang-en.js / lang-lo.js
     (ข้อความในหน้า ข้อความที่สคริปต์ใส่ทีหลัง ชื่อ/คำอธิบายที่เซิร์ฟเวอร์ส่งมา title/aria-label/placeholder กล่อง confirm
     ตัวหนังสือบนภาพแชร์ (canvas) และวันที่) — ไม่ต้องแก้ dino.js ทีละบรรทัด
   · คำค้น: ตรงทั้งข้อความ → แม่แบบ "อยู่ห่าง {0} ม." (ส่วน {n} แปลซ้ำ) → แทนคำที่รู้จักทีละคำ (ข้อความต่อกันหลายท่อน)
   · ภาษาที่ใช้: ?lang=th|en|lo (จำในเครื่อง) > ที่เคยเลือก > ภาษาไทย · ยังไม่เคยเลือก: เซิร์ฟเวอร์บอกประเทศ → auto() ลาว = ลาว, นอกไทย = อังกฤษ
   · รายการข้อความทั้งหมด + ตรวจว่าแปลครบ: worker/scripts/i18n.mjs (เทสต์รันทุกครั้ง)
   window.DT_I18N = { lang, t(text), set(lang), auto(country), apply(root) } */
window.DT_I18N = (function () {
  'use strict';
  var TH = /[\u0e01-\u0e3a\u0e40-\u0e5b]/, KEY = 'dino_lang';
  function stored() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  var LANGS = { en: { html: 'en', locale: 'en-GB' }, lo: { html: 'lo', locale: 'lo-LA' } }; // + ไทย = ต้นฉบับ
  function pick() {
    var q = (location.search.match(/[?&]lang=(th|en|lo)\b/) || [])[1];
    if (q) { try { localStorage.setItem(KEY, q); } catch (e) {} return q; }
    var s = stored(); return LANGS[s] ? s : 'th';
  }
  var lang = pick(), dict = null, tpls = [], subs = [], cache = new Map();
  function set(l) { try { localStorage.setItem(KEY, l); } catch (e) {} var u = new URL(location.href); u.searchParams.delete('lang'); (window.DT_AFTER_NAV || function (f) { f(); })(function () { location.replace(u.href); }); } // รอปุ่มย้อนของหน้าต่างถอยเสร็จก่อน (dino.js)
  // a tracker who never chose: Lao in Laos, English outside Thailand (the server says where the network is)
  function auto(country) { if (!stored() && country && country !== 'TH' && lang === 'th') set(country === 'LA' ? 'lo' : 'en'); }
  var api = { lang: lang, t: function (s) { return s; }, set: set, auto: auto, apply: function () {}, keep: function () {}, kept: function () { return []; } };
  if (!LANGS[lang]) return api;
  // the dictionary (~60–90 KB) is fetched only in that language: index.html names it in a script tag the browser does not run
  var dl = document.getElementById('dt-lang-' + lang);
  if (dl && !(window.DT_LANG && window.DT_LANG[lang])) document.write('<script src="' + dl.getAttribute('src') + '"><\/script>');

  function load() {
    if (dict) return true;
    var L = window.DT_LANG && window.DT_LANG[lang]; if (!L) return false;
    dict = {};
    Object.keys(L).forEach(function (k) {
      if (/\{\d\}/.test(k)) {
        var src = '^' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{(\d)\\\}/g, '(.+?)') + '$';
        var order = (k.match(/\{\d\}/g) || []).map(function (x) { return +x[1]; });
        tpls.push({ re: new RegExp(src), out: L[k], order: order, w: k.replace(/\{\d\}/g, '').length });
      } else { dict[k] = L[k]; if (k.length >= 2) subs.push(k); }
    });
    (window.DT_LANG[lang + 'Rx'] || []).forEach(function (r) { tpls.push({ re: new RegExp(r[0]), out: r[1], order: null, w: 999 }); });
    tpls.sort(function (a, b) { return b.w - a.w; });
    subs.sort(function (a, b) { return b.length - a.length; });
    return true;
  }
  function core(k) {
    if (Object.prototype.hasOwnProperty.call(dict, k)) return dict[k];
    for (var i = 0; i < tpls.length; i++) {
      var m = k.match(tpls[i].re); if (!m) continue;
      var x = tpls[i];
      return x.out.replace(/\{(\d)\}/g, function (_, n) { var j = x.order ? x.order.indexOf(+n) : +n; return t(m[j + 1] == null ? '' : m[j + 1]); });
    }
    // text joined from several pieces: swap every known piece (longest first)
    var out = k;
    for (var s = 0; s < subs.length && TH.test(out); s++) if (out.indexOf(subs[s]) >= 0) out = out.split(subs[s]).join(dict[subs[s]]);
    return out;
  }
  // names of real places (traces, stations) are proper nouns: hidden behind ⟦n⟧ while the rest is translated
  var kept = [];
  api.keep = function (names) {
    var add = (names || []).filter(function (n) { return typeof n === 'string' && n.length > 1 && TH.test(n) && kept.indexOf(n) < 0; });
    if (!add.length) return; kept = kept.concat(add).sort(function (a, b) { return b.length - a.length; }); cache.clear(); apply(document.body);
  };
  api.kept = function () { return kept.slice(); };
  function t(s) {
    if (typeof s !== 'string' || !TH.test(s) || !load()) return s;
    var c = cache.get(s); if (c !== undefined) return c;
    var lead = s.match(/^\s*/)[0], trail = s.match(/\s*$/)[0], k = s.replace(/\s+/g, ' ').trim(), held = [];
    for (var i = 0; i < kept.length; i++) if (k.indexOf(kept[i]) >= 0) { k = k.split(kept[i]).join('⟦' + held.length + '⟧'); held.push(kept[i]); }
    var mid = held.length && !TH.test(k) ? k : core(k);
    var out = lead + mid.replace(/⟦(\d+)⟧/g, function (_, n) { return held[+n]; }) + trail;
    if (cache.size > 5000) cache.clear();
    cache.set(s, out); return out;
  }
  api.t = t;

  var ATTRS = ['title', 'aria-label', 'placeholder', 'alt'];
  function skip(n) { var p = n.parentNode; return !p || p.nodeName === 'SCRIPT' || p.nodeName === 'STYLE' || (p.closest && p.closest('[data-noi18n]')); }
  function text(n) { if (TH.test(n.data) && !skip(n)) { var v = t(n.data); if (v !== n.data) n.data = v; } }
  function attrs(e) { if (e.closest && e.closest('[data-noi18n]')) return; for (var i = 0; i < ATTRS.length; i++) { var a = e.getAttribute && e.getAttribute(ATTRS[i]); if (a && TH.test(a)) { var v = t(a); if (v !== a) e.setAttribute(ATTRS[i], v); } } } // ตั้งเฉพาะเมื่อเปลี่ยน (ไม่งั้นวนไม่จบ)
  function apply(root) {
    if (!root) return;
    if (root.nodeType === 3) { text(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9) return;
    if (root.nodeType === 1) attrs(root);
    var w = document.createTreeWalker(root, 5, null), n; // SHOW_ELEMENT | SHOW_TEXT
    while ((n = w.nextNode())) { if (n.nodeType === 3) text(n); else attrs(n); }
  }
  api.apply = apply;
  document.documentElement.setAttribute('lang', LANGS[lang].html);
  new MutationObserver(function (list) {
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.type === 'characterData') text(m.target);
      else if (m.type === 'attributes') attrs(m.target);
      else for (var j = 0; j < m.addedNodes.length; j++) apply(m.addedNodes[j]);
    }
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  document.addEventListener('DOMContentLoaded', function () { apply(document.documentElement); });
  // what the observer cannot see: confirm boxes, the share picture (canvas), dates and money in Thai format
  var conf = window.confirm; window.confirm = function (m) { return conf.call(window, t(String(m))); };
  ['fillText', 'strokeText', 'measureText'].forEach(function (f) {
    var C = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype; if (!C || !C[f]) return;
    var o = C[f]; C[f] = function (s) { var a = Array.prototype.slice.call(arguments); a[0] = t(String(s)); return o.apply(this, a); };
  });
  function loc(o) { return function (l) { var a = Array.prototype.slice.call(arguments); if (typeof l === 'string' && /^th/i.test(l)) a[0] = LANGS[lang].locale; return o.apply(this, a); }; }
  Date.prototype.toLocaleDateString = loc(Date.prototype.toLocaleDateString);
  Date.prototype.toLocaleTimeString = loc(Date.prototype.toLocaleTimeString);
  Date.prototype.toLocaleString = loc(Date.prototype.toLocaleString);
  Number.prototype.toLocaleString = loc(Number.prototype.toLocaleString);
  return api;
})();
