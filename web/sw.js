const CACHE = '5k-verde-shell-v1004';
const SHELL = [
  '/',
  '/manifest.webmanifest',
  '/img/logo.svg',
  '/img/icon-192.png',
  '/css/fivek-verde.css',
  '/css/print-table.css',
  '/css/print-event-results.css',
  '/css/print-qr.css',
  '/css/offline.css',
  '/js/main.js',
  '/js/theme-init.js',
  '/js/print-auto.js',
  '/js/print-auto-close.js',
  '/js/volunteer-roles.js',
  '/js/event-table.js',
  '/js/qr.js',
  '/js/course-track.js',
  '/js/simulate-event.js',
  '/js/club.js',
  '/js/field-timing.js',
  '/vendor/leaflet/leaflet.css',
  '/vendor/leaflet/leaflet.js',
  '/vendor/jsQR/jsQR.js',
  '/course',
  '/instalar',
  '/offline',
  '/results/',
  '/challenges',
  '/qr',
  '/admin',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.allSettled(SHELL.map(async (u) => {
      try {
        const req = new Request(u, { cache: 'reload' });
        const res = await fetch(req);
        if (res && res.ok) await cache.put(req, res);
      } catch {}
    }));
  })());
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
    // Whitelist only public, unauthenticated GET endpoints. Everything else
    // (me, attendance, volunteer-requests, admin, field, auth) stays network-only.
    const isSafePublicGet = /^\/api\/5k-verde\/(?:health|config|summary|volunteer-roster|news|courses?|course\/[^/]+|results(?:\/(?:latest|\d{4}-\d{2}-\d{2}))?|event-status|events\/\d+|parkrunner\/[^/]+|clubs(?:\/[^/]+)?)\/?$/.test(url.pathname);
    if (isSafePublicGet) {
      // Network-first: always try the server so admin changes (results, news,
      // event status, courses) appear on the next load. Fall back to cache offline.
      event.respondWith((async () => {
        const cache = await caches.open(CACHE);
        const cached = await cache.match(req);
        try {
          const res = await fetch(req, { cache: 'no-cache' });
          if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
          return res;
        } catch {
          if (cached) return cached;
          return new Response(JSON.stringify({ ok: false, error: 'offline' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          });
        }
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
  const isStaticAsset = /\.(?:css|js|mjs|png|jpe?g|webp|gif|svg|ico|woff2?|webmanifest)$/i.test(url.pathname);
  if (url.pathname.startsWith('/') && isStaticAsset) {
    const isCodeAsset = /\.(?:css|js|mjs)$/i.test(url.pathname);
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(req);
      const refresh = fetch(req, { cache: 'no-cache' }).then((res) => {
        if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
        return res;
      });
      if (isCodeAsset) {
        // Network-first for CSS/JS so code updates load on the next refresh; fall back to cache offline.
        try {
          return await refresh;
        } catch {
          return cached || Response.error();
        }
      }
      // Cache-first for images and other shell assets.
      if (cached) {
        refresh.catch(() => {});
        return cached;
      }
      try {
        return await refresh;
      } catch {
        return Response.error();
      }
    })());
    return;
  }
  if (url.pathname.startsWith('/')) {
    event.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(async () => (await caches.match(req)) || (await caches.match('/offline')) || (await caches.match('/')) || Response.error())
    );
  }
});

self.addEventListener('push', (event) => {
  let payload = { title: '5K La Vuelta Verde', body: '', url: '/' };
  try {
    if (event.data) payload = { ...payload, ...event.data.json() };
  } catch {
    try { payload.body = event.data ? event.data.text() : ''; } catch {}
  }
  const url = String(payload.url || '/');
  const safeUrl = url.startsWith('/') ? url : '/';
  const title = String(payload.title || '5K La Vuelta Verde');
  const body = String(payload.body || '');
  const data = { url: safeUrl };
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: '/img/icon-192.png',
    badge: '/img/icon-192.png',
    lang: 'es',
    data,
  }).catch(() => self.registration.showNotification(title, { body, data })));
});

// Firefox (and other browsers) can rotate a push subscription. Re-register it
// with the server so desktop notifications keep working after a rotation.
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    try {
      let applicationServerKey = event.oldSubscription?.options?.applicationServerKey || null;
      if (!applicationServerKey) {
        const cfg = await fetch('/api/5k-verde/config', { credentials: 'same-origin', cache: 'no-store' }).then((r) => r.json()).catch(() => null);
        const key = String(cfg?.config?.webPushPublicKey || '').trim();
        if (!key) return;
        const padding = '='.repeat((4 - (key.length % 4)) % 4);
        const raw = atob((key + padding).replace(/-/g, '+').replace(/_/g, '/'));
        applicationServerKey = Uint8Array.from(raw, (c) => c.charCodeAt(0));
      }
      const sub = event.newSubscription || await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
      const body = sub.toJSON ? sub.toJSON() : { endpoint: sub.endpoint, keys: { p256dh: '', auth: '' } };
      const csrfData = await fetch('/api/auth/csrf', { credentials: 'same-origin', cache: 'no-store' }).then((r) => r.json()).catch(() => null);
      const csrf = csrfData?.csrfToken || '';
      await fetch('/api/5k-verde/me/web-push-subscription', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
        body: JSON.stringify({ subscription: body }),
      });
    } catch { /* subscription will be refreshed when the user opens Mi perfil */ }
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const raw = String(event.notification?.data?.url || '/');
  const target = raw.startsWith('/') ? new URL(raw, self.location.origin).href : self.location.origin + '/';
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clients) {
      if ('focus' in client) { await client.focus(); if ('navigate' in client) { try { await client.navigate(target); } catch {} } return; }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});

self.addEventListener('sync', (event) => {
  if (event.tag === '5k-verde-sync') {
    event.waitUntil((async () => {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clients) client.postMessage({ type: '5k-verde-sync' });
    })());
  }
});
