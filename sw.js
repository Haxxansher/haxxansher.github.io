// Keeps a copy of the public pages so they open without internet. The network always comes first.
const CACHE = 'site-2026-12-26';
const PAGES = ["/", "/ur/", "/overseas/", "/contact/", "/high-court/", "/criminal-bail/", "/property-inheritance/", "/family-guardianship/", "/fia-offloading/", "/passport-visa/", "/interpol/", "/silver-notice/", "/service-consumer/", "/privacy/"];
const FILES = ['/assets/site.css', '/assets/site.js', '/assets/assistant.js', '/assets/icon.svg', '/assets/hassan-raza-sher.jpg', '/assets/hassan-raza-sher-small.jpg'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll([...PAGES, ...FILES])).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request);
      if (res.status === 200 && !url.search) e.waitUntil(cache.put(e.request, res.clone()));
      return res;
    } catch (err) {
      const kept = await cache.match(e.request, { ignoreSearch: true });
      if (kept) return kept;
      if (e.request.mode === 'navigate') return cache.match('/');
      throw err;
    }
  })());
});
