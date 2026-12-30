const CACHE = 'jeju-ledger-v17';
const ASSETS = ['./', './js/calc.js?v=17', './js/store.js?v=17', './js/share-image.js?v=17', './js/swipe.js?v=17', './js/app.js?v=17', './manifest.webmanifest', './icon.svg?v=17', './icon-180.png?v=17', './icon-512.png'];
const NETWORK_TIMEOUT_MS = 2500;

// Safari refuses redirected responses for navigations, so store a clean copy.
// A bad response fails the install, so the previous complete cache stays in use.
const mustBeOk = (res) => { if (!res.ok) throw new Error(`${res.status} ${res.url}`); return res; };
const clean = (res) => (res.redirected ? res.blob().then((b) => new Response(b, { headers: res.headers })) : res);

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(ASSETS.map((url) => fetch(url, { cache: 'reload' }).then(mustBeOk).then(clean).then((res) => c.put(url, res)))))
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

// Network first (updates arrive when online), cache fallback (offline or weak signal).
// Only install writes the cache, so the page and its scripts always change together.
function fromNetwork(request) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), NETWORK_TIMEOUT_MS);
    fetch(request).then(clean).then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  const isPage = e.request.mode === 'navigate';
  e.respondWith(
    fromNetwork(e.request).catch(() =>
      caches.match(isPage ? './' : e.request, { ignoreSearch: isPage }).then((hit) => hit || fetch(e.request))
    )
  );
});
