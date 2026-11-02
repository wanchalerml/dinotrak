// RRevX PWA — registers the service worker and offers "install app".
// Android / desktop Chrome & Edge: native install prompt (beforeinstallprompt).
// iPhone / iPad Safari: short how-to (Share → Add to Home Screen).
// Any element with [data-pwa-install] becomes an install link once installing is possible.
(function(){
  // ── Android app (TWA, Google Play): first page has ?app=<package> or referrer android-app://<package>.
  // Kept in sessionStorage = only this app's tab (a TWA shares localStorage with Chrome, so the flag
  // must not leak into normal browsing). Adds html.in-app → CSS hides [data-noapp] (e.g. buying Tokens:
  // digital goods need Google Play Billing, so they are sold on the website only).
  const APPKEY = 'rrev_app';
  let app = null;
  try {
    const q = new URLSearchParams(location.search).get('app');
    const ref = /^android-app:\/\/([\w.]+)/.exec(document.referrer || '');
    app = (q && /^[\w.]{3,80}$/.test(q) ? q : null) || (ref && ref[1]) || sessionStorage.getItem(APPKEY);
    if(app) sessionStorage.setItem(APPKEY, app);
  } catch {}
  window.rrevApp = app;
  if(app){
    document.documentElement.classList.add('in-app');
    const st = document.createElement('style');
    st.textContent = 'html.in-app [data-noapp]{display:none!important}';
    (document.head || document.documentElement).appendChild(st);
  }

  if('serviceWorker' in navigator){
    const reg = () => navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {});
    if(document.readyState === 'complete') reg(); else window.addEventListener('load', reg);
  }

  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ss = (k, v) => { try { if(v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch { return null; } };
  if(!ss('rrev_launch')) ss('rrev_launch', location.pathname);
  if(app){ window.rrevPwa = { canInstall: () => false, install: () => {} }; return; } // already a Play app: no install banner / hints
  if(standalone){
    document.documentElement.classList.add('pwa-standalone');
    // a Ride page opened inside another installed app (e.g. the main RRevX app): explain how to get the separate app
    const scope = { '/ride/driver': /^\/ride\/driver/, '/ride/admin': /^\/ride\/admin/, '/ride/': /^\/ride\/(?!driver|admin)/ };
    const here = /^\/ride\/driver/.test(location.pathname) ? '/ride/driver' : /^\/ride\/admin/.test(location.pathname) ? '/ride/admin' : /^\/ride\//.test(location.pathname) ? '/ride/' : null;
    window.rrevPwa = { canInstall: () => false, install: () => {} };
    if(here && !scope[here].test(ss('rrev_launch') || '') && !ss('rrev_pwa_other_hint')){
      ss('rrev_pwa_other_hint', '1');
      setTimeout(() => alert('หน้านี้เปิดอยู่ในแอป RRevX หลัก\nถ้าต้องการแอปแยก ให้เปิด rrevx.com' + here.replace(/\/$/, '') + ' ใน Chrome หรือ Safari แล้วกด "ติดตั้งแอป"'), 2500);
    }
    return;
  }

  const ua = navigator.userAgent;
  const isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // in-app browsers (LINE, Facebook, Instagram…) can't add to the home screen
  const inApp = /Line\/|FBAN|FBAV|FB_IAB|Instagram|MicroMessenger|TikTok/i.test(ua);
  const iosCanInstall = isIOS && !inApp;
  const android = /android/i.test(ua);
  const DOTS = '<b style="display:inline;font-size:inherit">⋮</b>';
  // the banner only shows on the pages people actually use
  const ride = /^\/ride\/(?:$|index(?:\.html)?$|driver|admin)/.test(location.pathname);
  const bannerPage = ride || /^\/(?:$|index(?:\.html)?$|owner|car\/)/.test(location.pathname);
  // each Ride page is its own installable app (own manifest, name and icon)
  const meta = (n) => (document.querySelector(`meta[name="${n}"]`) || {}).content;
  const NAME = meta('apple-mobile-web-app-title') || 'RRevX'; // #dino-inapp-fix: dinotrak.com = "DinoTrak AaiixZ" (was RRevX outside /ride)
  const ICON_SRC = ((document.querySelector('link[rel="apple-touch-icon"]') || {}).getAttribute?.('href')) || '/icons/icon-192.png';

  const KEY = 'rrev_pwa_dismissed' + (ride ? '_' + NAME.replace(/\W+/g, '_').toLowerCase() : '');
  const snoozed = () => { try { return Date.now() - (+localStorage.getItem(KEY) || 0) < 14 * 864e5; } catch { return false; } };
  const snooze = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch {} };

  let deferred = null, banner = null;
  const ICON = `<img src="${ICON_SRC}" alt="" width="44" height="44">`;
  const SHARE = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" style="vertical-align:-3px"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function css(){
    if(document.getElementById('pwa-css')) return;
    const s = document.createElement('style'); s.id = 'pwa-css';
    s.textContent = `
.pwa-bar{position:fixed; left:12px; right:12px; bottom:calc(12px + env(safe-area-inset-bottom)); z-index:9; max-width:440px; margin:0 auto;
  display:flex; align-items:center; gap:12px; padding:12px 12px 12px 14px; border-radius:16px; color:#E6EDF7;
  background:linear-gradient(180deg,#0F1A2F,#0A1020); border:1px solid rgba(255,255,255,.12); box-shadow:0 12px 32px rgba(10,16,32,.35);
  font-family:'Kanit',system-ui,sans-serif; font-weight:300; transform:translateY(140%); transition:transform .35s ease;}
.pwa-bar.show{transform:none;}
.pwa-bar img{width:44px; height:44px; border-radius:11px; flex:none;}
.pwa-bar .tx{flex:1; min-width:0; line-height:1.35;}
.pwa-bar b{display:block; font-weight:500; font-size:15px; color:#F2F6FC;}
.pwa-bar span{font-size:13px; color:#9FB0C8;}
.pwa-bar .go{flex:none; font:inherit; font-weight:500; font-size:14px; border:0; border-radius:10px; padding:9px 16px; cursor:pointer; color:#0A1020; background:linear-gradient(92deg,#22D3EE,#A3E635);}
.pwa-bar .x{flex:none; width:30px; height:30px; border:0; border-radius:50%; background:rgba(255,255,255,.08); color:#9FB0C8; font-size:18px; line-height:1; cursor:pointer; padding:0;}
/* Ride pages: the bottom sheet holds the main buttons, so the bar drops in from the top */
.pwa-bar.top{bottom:auto; top:calc(10px + env(safe-area-inset-top)); z-index:30; transform:translateY(-160%);}
.pwa-bar.top.show{transform:none;}
@media (prefers-reduced-motion: reduce){ .pwa-bar{transition:none;} }`;
    document.head.appendChild(s);
  }

  function hide(){ if(!banner) return; banner.classList.remove('show'); const b = banner; banner = null; setTimeout(() => b.remove(), 400); }

  function show(forced){
    if(banner || (!forced && (snoozed() || !bannerPage))) return;
    css();
    banner = document.createElement('div');
    banner.className = 'pwa-bar' + (ride ? ' top' : ''); banner.setAttribute('role', 'dialog'); banner.setAttribute('aria-label', 'ติดตั้งแอป ' + NAME);
    banner.innerHTML = inApp
      ? `${ICON}<div class="tx"><b>เปิดในเบราว์เซอร์ก่อน</b><span>แตะ ${DOTS} หรือ ••• แล้วเลือก “เปิดใน Chrome / Safari” จากนั้นกดติดตั้ง ${NAME}</span></div><button type="button" class="x" aria-label="ปิด">×</button>`
      : deferred
      ? `${ICON}<div class="tx"><b>ติดตั้งแอป ${NAME}</b><span>เปิดเร็ว เต็มจอ ไม่ต้องพิมพ์เว็บ</span></div><button type="button" class="go">ติดตั้ง</button><button type="button" class="x" aria-label="ปิด">×</button>`
      : isIOS
      ? `${ICON}<div class="tx"><b>เพิ่ม ${NAME} ลงหน้าจอโฮม</b><span>${/CriOS/i.test(ua) ? `แตะ ${SHARE} ที่แถบที่อยู่ด้านบน แล้วเลือก “เพิ่มลงในหน้าจอโฮม” — เปิดจากไอคอนจะเข้า Chrome` : `แตะ ${SHARE} แล้วเลือก “เพิ่มไปยังหน้าจอโฮม”`}</span></div><button type="button" class="x" aria-label="ปิด">×</button>`
      : `${ICON}<div class="tx"><b>ติดตั้ง ${NAME}</b><span>แตะ ${DOTS} มุมขวาบนของ ${android ? 'Chrome' : 'เบราว์เซอร์'} แล้วเลือก “ติดตั้งแอป” หรือ “เพิ่มลงในหน้าจอหลัก”</span></div><button type="button" class="x" aria-label="ปิด">×</button>`;
    banner.querySelector('.x').onclick = () => { snooze(); hide(); };
    const go = banner.querySelector('.go'); if(go) go.onclick = install;
    document.body.appendChild(banner);
    requestAnimationFrame(() => requestAnimationFrame(() => banner && banner.classList.add('show')));
  }

  async function install(){
    if(!deferred){ show(true); return; }
    const p = deferred; deferred = null; hide();
    p.prompt();
    const { outcome } = await p.userChoice.catch(() => ({}));
    if(outcome === 'dismissed') snooze();
    links();
  }

  function links(){
    const ok = true; // without a native prompt the button shows how to install for this browser
    document.querySelectorAll('[data-pwa-install]').forEach(a => {
      a.hidden = !ok;
      if(a.dataset.pwaReady) return; a.dataset.pwaReady = '1';
      a.addEventListener('click', e => { e.preventDefault(); install(); });
    });
  }

  // for menus built after load (e.g. the Ride ☰ menu)
  window.rrevPwa = { canInstall: () => true, install };

  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); deferred = e; links();
    setTimeout(() => show(false), 4000);
  });
  window.addEventListener('appinstalled', () => { deferred = null; hide(); links(); snooze(); });

  const ready = () => { links(); if(iosCanInstall) setTimeout(() => show(false), 5000); };
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
