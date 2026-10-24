// DinoTrak service worker — makes the game installable (📲) and quick on repeat visits.
// Pages always come from the network (the game is live); versioned files (?v=hash) are cached forever;
// the game server, Google sign-in, maps and Stripe are never touched.
const VERSION = 'dinotrak-v1', STATIC = VERSION + '-static', MAX = 150;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (!k.startsWith(VERSION)) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.searchParams.has('v')) return; // only our own ?v= files
  e.respondWith(caches.open(STATIC).then(async (c) => {
    const hit = await c.match(e.request); if (hit) return hit;
    const r = await fetch(e.request);
    if (r.ok) { c.put(e.request, r.clone()); const ks = await c.keys(); for (let i = 0; i < ks.length - MAX; i++) c.delete(ks[i]); }
    return r;
  }));
});
