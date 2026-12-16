// Cycle Chart's service worker, scoped to /cyclechart/ so the app opens with no signal.
// Network first, so a new deploy shows up straight away; the cached copy is only for offline.
// The chart itself lives in the phone's localStorage, never in this cache or on the server.
const CACHE = 'cyclechart-v1'; // bump when the icons or manifest change
const SHELL = ['/cyclechart/', '/cyclechart/manifest.webmanifest', '/cyclechart/icon-192.png', '/cyclechart/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('cyclechart-') && k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || !url.pathname.startsWith('/cyclechart/')) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('/cyclechart/')))
  );
});
