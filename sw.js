// Network-first service worker: always serves the latest version when online,
// falls back to the last good copy so the clock still launches without Wi-Fi.
const CACHE = 'aod-clock-v10';
const ASSETS = [
  './',
  'index.html',
  'css/app.css',
  'js/app.js',
  'js/util.js',
  'js/sun.js',
  'js/font5x7.js',
  'js/weather.js',
  'js/messages.js',
  'js/sensors.js',
  'js/styles/float.js',
  'js/styles/matrix.js',
  'js/styles/board.js',
  'js/styles/ambient.js',
  'manifest.webmanifest',
  'fonts/nunito-black-digits.woff2',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    // Sub-resources revalidate with the server (cheap 304s) so a new deploy shows up on the
    // next launch. Navigations must be fetched as-is: a navigate Request can't take options.
    (req.mode === 'navigate' ? fetch(req) : fetch(req.url, { cache: 'no-cache' }))
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./'))),
  );
});
