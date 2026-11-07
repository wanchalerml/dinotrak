/* DT-201 (Kelvin 7 Nov 2026, screenshot of the friends window: "หน้านี้และหน้าอื่นๆแนะนำเกมส์อื่นๆใน aaiixz ด้วย"):
   a card at the foot of the friends, shop, zoo, bag, missions and club windows that rotates through the studio's
   other games (same list as aaiixz.com/promo.js) and opens them on aaiixz.com in a new tab.
   Drop <div class="dt-axp" data-aaiixz></div> in a window; text is Thai, i18n.js translates it in English / Lao mode.
   Nothing is sent anywhere: the link carries ?from=promo-dino so aaiixz.com can count visits from DinoTrak. */
(function () {
  'use strict';
  var HOME = 'https://aaiixz.com';
  var GAMES = [
    { id: 'khanom', name: 'Match Pop', th: 'จับคู่ ผลไม้ สัตว์ หรือขนม 150 ด่าน', path: '/khanom/', icon: '/img/matchpop-icon.png', bg: '#ffe3ef' },
    { id: 'bloom', name: 'Block Bloom', th: 'ต่อบล็อกให้เต็มแถว ปลูกดอกไม้ไทย', path: '/bloom/', icon: '/img/bloom-icon.png', bg: '#e4e7ff' },
    { id: 'tsf', name: 'Thai Street Food', th: 'เปิดร้านในตลาดนัดไทย ทำของขาย', path: '/TSF/', icon: '/img/tsf-icon.png', bg: '#fff0d4' }
  ];
  var css = '.dt-axp{margin:14px 0 2px}' +
    '.dt-axp-h{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin:0 2px 6px;font-size:13px;color:#b9c2f0}' +
    '.dt-axp-h b{color:#fff;font-size:14px}.dt-axp-h a{color:#7cf2ff;font-size:12px;text-decoration:none;white-space:nowrap}' +
    '.dt-axp-card{display:flex;gap:10px;align-items:center;text-decoration:none;color:#2a1730;border-radius:16px;padding:8px 10px;border:2.5px solid #1a1f3f;box-shadow:0 3px 0 #1a1f3f;transition:opacity .35s}' +
    '.dt-axp-card img{width:46px;height:46px;border-radius:12px;flex:none;object-fit:cover;background:#fff}' +
    '.dt-axp-card span{min-width:0;flex:1;display:block}' +
    '.dt-axp-card b{display:block;font-size:15px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.dt-axp-card em{display:block;font-style:normal;font-size:12px;opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.dt-axp-card i{font-style:normal;font-weight:700;font-size:13px;background:#2a1730;color:#fff;border-radius:999px;padding:5px 12px;flex:none}' +
    '.dt-axp-card.fade{opacity:0}' +
    '.dt-axp-dots{display:flex;gap:5px;justify-content:center;margin-top:6px}.dt-axp-dots u{width:6px;height:6px;border-radius:50%;background:rgba(185,194,240,.35)}.dt-axp-dots u.on{background:#7cf2ff}' +
    '@media (prefers-reduced-motion:reduce){.dt-axp-card{transition:none}}';
  function addCss() { if (document.getElementById('dt-axp-css')) return; var s = document.createElement('style'); s.id = 'dt-axp-css'; s.textContent = css; document.head.appendChild(s); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function link(g) { return HOME + g.path + '?from=promo-dino'; }

  function mount(box) {
    if (box.getAttribute('data-mounted')) return; box.setAttribute('data-mounted', '1');
    addCss();
    var i = Math.floor(Math.random() * GAMES.length);
    var h = box.appendChild(el('div', 'dt-axp-h'));
    h.appendChild(el('b', '', '🎮 เกมอื่นจาก AaiixZ'));
    var all = h.appendChild(el('a', '', 'ดูทั้งหมด ›')); all.href = HOME + '/?from=promo-dino'; all.target = '_blank'; all.rel = 'noopener';
    var card = box.appendChild(el('a', 'dt-axp-card')); card.target = '_blank'; card.rel = 'noopener';
    var img = card.appendChild(el('img')); img.alt = ''; img.width = 46; img.height = 46; img.loading = 'lazy';
    var sp = card.appendChild(el('span')), nm = sp.appendChild(el('b')), ds = sp.appendChild(el('em'));
    card.appendChild(el('i', '', 'เล่น ›'));
    var dots = box.appendChild(el('div', 'dt-axp-dots')); dots.setAttribute('aria-hidden', 'true');
    GAMES.forEach(function () { dots.appendChild(el('u')); });
    function paint() {
      var g = GAMES[i];
      card.href = link(g); card.style.background = g.bg; card.setAttribute('data-game', g.id);
      img.src = HOME + g.icon; nm.textContent = 'AaiixZ : ' + g.name; ds.textContent = g.th;
      [].forEach.call(dots.children, function (d, k) { d.className = k === i ? 'on' : ''; });
    }
    paint();
    setInterval(function () { // rotate only while the window is open and the tab is in front
      if (document.hidden || !box.isConnected || !box.offsetParent) return;
      card.classList.add('fade');
      setTimeout(function () { i = (i + 1) % GAMES.length; paint(); card.classList.remove('fade'); }, 350);
    }, 4500);
  }
  function scan() { [].forEach.call(document.querySelectorAll('[data-aaiixz]:not([data-mounted])'), mount); }
  window.DinoAaiixz = { scan: scan, GAMES: GAMES };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan); else scan();
})();
