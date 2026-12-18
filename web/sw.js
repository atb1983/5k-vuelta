const CACHE = '5k-verde-shell-v253';
const SHELL = [
  '/5k-verde/',
  '/5k-verde/css/fivek-verde.css',
  '/5k-verde/js/main.js',
  '/5k-verde/js/event-table.js',
  '/5k-verde/js/qr.js',
  '/5k-verde/js/course-track.js',
  '/5k-verde/js/simulate-event.js',
  '/5k-verde/js/field-timing.js',
  '/5k-verde/vendor/leaflet/leaflet.css',
  '/5k-verde/vendor/leaflet/leaflet.js',
  '/5k-verde/course',
  '/5k-verde/results/',
  '/5k-verde/activities',
  '/5k-verde/challenges',
  '/5k-verde/qr',
  '/5k-verde/admin',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/')) {
    const isSafePublicGet =
      url.pathname.startsWith('/api/5k-verde/') &&
      !url.pathname.startsWith('/api/5k-verde/me') &&
      !url.pathname.startsWith('/api/5k-verde/admin/') &&
      !url.pathname.startsWith('/api/5k-verde/field/') &&
      !url.pathname.startsWith('/api/5k-verde/volunteer-auth');
    if (isSafePublicGet) {
      event.respondWith((async () => {
        const cache = await caches.open(CACHE);
        const cached = await cache.match(req);
        const network = fetch(req).then((res) => {
          if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
          return res;
        }).catch(() => null);
        if (cached) {
          event.waitUntil(network);
          return cached;
        }
        const res = await network;
        return res || new Response(JSON.stringify({ ok: false, error: 'offline' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        });
      })());
      return;
    }
    event.respondWith(
      fetch(req).catch(async () => {
        const cached = await caches.match(req);
        return cached || new Response(JSON.stringify({ ok: false, error: 'offline' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        });
      })
    );
    return;
  }
  if (url.pathname.startsWith('/5k-verde/css/')) {
    event.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(async () => (await caches.match(req)) || Response.error())
    );
    return;
  }
  if (url.pathname.startsWith('/5k-verde/')) {
    event.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(async () => (await caches.match(req)) || (await caches.match('/5k-verde/')) || Response.error())
    );
  }
});

self.addEventListener('sync', (event) => {
  if (event.tag === '5k-verde-sync') {
    event.waitUntil((async () => {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clients) client.postMessage({ type: '5k-verde-sync' });
    })());
  }
});
