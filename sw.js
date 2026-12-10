/* Trips: keeps the app and the locked trip data on the phone so it works offline.
   App files: network first (newest version whenever online), cache when offline or slow.
   Data (data.enc.json, keybox.json, docs/): network first, cache when offline. */
const VERSION = 'trips-v10';
const DATA = 'trips-data'; // kept across app updates so offline data survives
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== DATA).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const isData = url => /data\.enc\.json$|keybox\.json$|bonuses\.json$|\/docs\//.test(url.pathname);

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (isData(url)) {
    e.respondWith(fetch(req, { cache: 'no-store' }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(DATA).then(c => c.put(url.pathname, copy)); }
      return res;
    }).catch(() => caches.open(DATA).then(c => c.match(url.pathname)).then(hit => hit || caches.match(url.pathname))));
    return;
  }
  // App files: try the network (3 s limit), fall back to the saved copy.
  const net = fetch(req, { cache: 'no-cache' }).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return res;
  });
  const saved = () => caches.match(req, { ignoreSearch: true }).then(hit => hit || caches.match('./index.html'));
  const timeout = new Promise(r => setTimeout(r, 3000)).then(saved);
  e.respondWith(Promise.race([net.catch(saved), timeout.then(hit => hit || net)]));
});
