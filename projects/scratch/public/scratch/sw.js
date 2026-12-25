// Offline support. The page is always fetched fresh when online, so updates need no version bump.
// Other apps share this domain, so only ever touch caches named scratch-*.
const CACHE = 'scratch-1', PAGE = '/scratch/';
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE), r = await fetch(PAGE, { cache: 'reload' });
  if (!r.ok) throw new Error('page not available');
  const html = await r.clone().text(); await c.put(PAGE, r);
  const fonts = [...new Set(html.match(/\/cf-fonts\/[^)"']+?\/latin\/[^)"']+?\.woff2/g) || [])];
  await Promise.allSettled(['icon.svg', 'icon-192.png', 'manifest.webmanifest'].map(f => PAGE + f).concat(fonts).map(u => c.add(u)));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('scratch-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  if (e.request.mode === 'navigate') {
    if (u.pathname !== PAGE) return;
    e.respondWith((async () => {
      const c = await caches.open(CACHE), saved = await c.match(PAGE);
      const net = fetch(e.request).then(r => { if (r.ok) e.waitUntil(c.put(PAGE, r.clone())); return r; });
      if (!saved) return net;
      net.catch(() => {});
      const slow = new Promise(ok => setTimeout(ok, 4000, saved)); // weak signal: show the saved copy
      return Promise.race([net.catch(() => saved), slow]);
    })()); return;
  }
  const font = u.pathname.startsWith('/cf-fonts/') || u.hostname === 'fonts.gstatic.com' || u.hostname === 'fonts.googleapis.com';
  if (!font && !(u.origin === location.origin && u.pathname.startsWith(PAGE) && u.pathname !== PAGE + 'sw.js')) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), hit = await c.match(e.request);
    const net = fetch(e.request).then(r => { if (r.ok) e.waitUntil(c.put(e.request, r.clone())); return r; });
    if (!hit) return net;
    e.waitUntil(net.catch(() => {})); return hit;
  })());
});
