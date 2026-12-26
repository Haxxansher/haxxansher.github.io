// Keeps a copy of the public pages so they open without internet. The network always comes first.
const CACHE = 'site-2026-12-27';
const PAGES = ["/", "/ur/", "/overseas/", "/contact/", "/high-court/", "/criminal-bail/", "/property-inheritance/", "/family-guardianship/", "/fia-offloading/", "/passport-visa/", "/interpol/", "/silver-notice/", "/service-consumer/", "/privacy/", "/property-calculator/", "/ur/property-calculator/", "/articles/", "/articles/offloaded-at-airport/", "/articles/pre-arrest-and-post-arrest-bail/", "/articles/property-transfer-cost-punjab/", "/ur/articles/", "/ur/articles/offloaded-at-airport/", "/ur/articles/pre-arrest-and-post-arrest-bail/", "/ur/articles/property-transfer-cost-punjab/"];
const FILES = ['/assets/site.css', '/assets/site.js', '/assets/assistant.js', '/assets/icon.svg', '/assets/hassan-raza-sher.jpg', '/assets/hassan-raza-sher-small.jpg', '/assets/calc-rates.mjs', '/assets/property-calculator.js', '/assets/pages.css'];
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
