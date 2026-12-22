// Newest version when online, saved copy when offline.
const CACHE = 'study-timer';
const FILES = ['/', 'style.css', 'app.js', 'core.js', 'spotify.js', 'vinyl.js', 'nunito.woff2', 'ring.svg', 'scene.svg', 'stars.svg', 'tower.svg', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const key = e.request.mode === 'navigate' ? '/' : e.request;   // never store sign-in links
  e.respondWith(fetch(e.request).then(reply => {
    if (reply.ok) { const copy = reply.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(key, copy))); }
    return reply;
  }).catch(() => caches.match(key)));
});
