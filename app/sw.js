// Păstrează aplicația și pozele deja văzute, ca să meargă și fără internet.
const VERSIUNE = 'meteo-anm-v7';
const APLICATIE = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSIUNE).then((c) => c.addAll(APLICATIE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((chei) => Promise.all(chei.filter((k) => k !== VERSIUNE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;

  // Pozele dintr-o zi nu se mai schimbă: le luăm din memorie dacă le avem.
  if (/\/capturi\/\d{4}-\d{2}-\d{2}\/.+\.png$/.test(url.pathname)) {
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((resp) => {
      if (resp.ok) { const copie = resp.clone(); caches.open(VERSIUNE).then((c) => c.put(e.request, copie)); }
      return resp;
    })));
    return;
  }

  // Restul (lista de zile, aplicația): întâi de pe internet, iar fără internet din memorie.
  e.respondWith(fetch(e.request).then((resp) => {
    if (resp.ok && !/\.(zip|pdf)$/.test(url.pathname)) {
      const copie = resp.clone(); caches.open(VERSIUNE).then((c) => c.put(e.request, copie));
    }
    return resp;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
