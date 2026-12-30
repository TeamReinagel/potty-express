// Network first, so updates arrive right away; the saved copy is used when offline.
const CACHE = 'potty-express-4';
const FILES = ['/', '/styles.css', '/app.js', '/core.js', '/art.js', '/play.js', '/follow.html', '/follow.js', '/manifest.webmanifest', '/icon-192.png', '/fonts/overpass-latin-wght-normal.woff2', '/fonts/bungee-latin-400-normal.woff2'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' ? caches.match('/') : Response.error())));
});

self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data.json(); } catch { /* use the defaults */ }
  e.waitUntil(self.registration.showNotification(m.title || 'Potty time!', {
    body: m.body || 'Tap to log how it goes.', tag: m.tag || 'potty', renotify: true, icon: '/icon-192.png', vibrate: [200, 100, 200, 100, 400],
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((all) => {
    const app = all.find((c) => new URL(c.url).pathname === '/');
    return app ? app.focus() : self.clients.openWindow('/');
  }));
});
