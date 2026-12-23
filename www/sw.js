const CACHE_NAME = 'epin-v10';
const ASSETS = [
  './', './index.html', './assets/css/styles.css', './assets/js/config.js',
  './assets/js/db.js', './assets/js/export.js', './assets/js/app.js', './manifest.json',
  ...['Regular', 'Medium', 'SemiBold', 'Bold', 'ExtraBold'].map((n) => `./assets/fonts/Inter-${n}.otf`)
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS.map((a) => new Request(a, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const old = (await caches.keys()).filter((k) => k !== CACHE_NAME);
    await Promise.all(old.map((k) => caches.delete(k)));
    await self.clients.claim();
    // Muat ulang sekali bila baru pindah dari versi lama
    if (old.length) (await self.clients.matchAll({ type: 'window' })).forEach((c) => c.navigate(c.url));
  })());
});

// Network-first: pembaruan langsung terpakai, cache hanya untuk offline
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(e.request);
      if (res.ok) (await caches.open(CACHE_NAME)).put(e.request, res.clone());
      return res;
    } catch (err) {
      return (await caches.match(e.request)) || (e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error());
    }
  })());
});
