// Keeps the game for when there is no net. The newest one is always preferred when it can be had in time.
const KEPT = 'lysningen',
  FILES = ['./', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-mask.png'],
  PATIENCE = 4000;

addEventListener('install', (e) => {
  skipWaiting();
  e.waitUntil(caches.open(KEPT).then((c) => c.addAll(FILES)));
});
addEventListener('activate', (e) => e.waitUntil(clients.claim()));
addEventListener('fetch', (e) => {
  const url = new URL(e.request.url),
    page = e.request.mode === 'navigate';
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const key = page ? './' : e.request;
  // ask whether there is a newer one, whatever the browser has kept for itself
  const fresh = fetch(page ? new Request(url, { cache: 'no-cache' }) : e.request).then(async (r) => {
    if (r.ok) await (await caches.open(KEPT)).put(key, r.clone());
    return r;
  });
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith(
    Promise.race([fresh.catch(() => null), new Promise((done) => setTimeout(done, PATIENCE))]).then(
      async (r) => r || (await caches.match(key)) || fresh,
    ),
  );
});
