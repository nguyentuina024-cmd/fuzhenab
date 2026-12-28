/* Eternal Gaming — mode hors connexion.
   Les fichiers de l'appli sont gardés en cache : réseau d'abord (pour toujours avoir la dernière version),
   cache en secours. Les images Wikipédia ne sont pas stockées ici : le navigateur s'en charge. */
const CACHE = 'eternal-gaming-v1';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/core.js', 'js/wiki.js', 'js/app.js',
  'data/consoles.js', 'data/games-1.js', 'data/games-2.js', 'data/games-3.js',
  'data/games-4.js', 'data/games-5.js', 'data/games-6.js', 'data/images.js',
  'assets/fonts/display-500.woff2', 'assets/fonts/display-700.woff2',
  'assets/fonts/body-400.woff2', 'assets/fonts/body-500.woff2', 'assets/fonts/body-700.woff2', 'assets/fonts/fun-400.woff2',
  'assets/logo.svg', 'assets/icons/icon-64.png', 'assets/icons/icon-192.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()).catch(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;   // Wikipédia : on laisse passer
  e.respondWith(
    fetch(req).then(res => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || caches.match('index.html')))
  );
});
