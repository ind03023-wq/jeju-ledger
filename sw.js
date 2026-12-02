const CACHE = 'jeju-ledger-v10';
const ASSETS = ['./', './calc.js', './share-image.js', './manifest.webmanifest', './icon.svg', './icon-180.png', './icon-512.png'];
const NETWORK_TIMEOUT_MS = 2500;

// Safari refuses redirected responses for navigations, so store a clean copy.
const clean = (res) => (res.redirected ? res.blob().then((b) => new Response(b, { headers: res.headers })) : res);

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(ASSETS.map((url) => fetch(url, { cache: 'reload' }).then(clean).then((res) => c.put(url, res)))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first (so updates arrive when online), cache fallback (so it works offline or on weak signal).
function fromNetwork(request) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), NETWORK_TIMEOUT_MS);
    fetch(request).then(clean).then((res) => {
      clearTimeout(timer);
      if (res.ok) {
        const key = request.mode === 'navigate' ? './' : request;
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(key, copy));
      }
      resolve(res);
    }, (err) => { clearTimeout(timer); reject(err); });
  });
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  const isPage = e.request.mode === 'navigate';
  e.respondWith(
    fromNetwork(e.request).catch(() =>
      caches.match(isPage ? './' : e.request, { ignoreSearch: true }).then((hit) => hit || Response.error())
    )
  );
});
