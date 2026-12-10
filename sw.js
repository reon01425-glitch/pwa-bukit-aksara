const CACHE_VERSION = 'cekgizi-pwa-v10';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './js/tinydb.js',
  './js/nutrition.js',
  './js/clouddb.js',
  './js/cloud-config.js',
  './js/imt-anak-lms.js',
  './js/chart.js',
  './js/ui.js',
  './js/app.js',
  './assets/logo_bukit_aksara.png',
  './assets/logo_cekgizi.png',
  './assets/IMG_0837.png',
  './icons/favicon-32.png',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' = ambil langsung dari server, bukan dari cache HTTP browser yang mungkin versi lama.
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE_ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('cekgizi-pwa-') && k !== CACHE_VERSION)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    const isGuruPage = url.pathname === '/guru.html' || url.pathname.endsWith('/guru.html');
    const cacheKey = isGuruPage ? './guru.html' : './index.html';
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(cacheKey, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(cacheKey);
          return cached || Response.error();
        })
    );
    return;
  }

  // Stale-while-revalidate for static app shell & assets
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request, { cache: 'no-cache' })
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
