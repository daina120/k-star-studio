// =========================================================
// sw.js – service worker: offline režim
// Stratégia: network-first (najprv sieť, aby sa vždy načítala
// najnovšia verzia), pri výpadku siete fallback na cache.
// Pri zmene zoznamu súborov zvýš CACHE_VERSION.
// =========================================================

const CACHE_VERSION = 'kstar-v7';

// Základ appky – uloží sa hneď pri inštalácii, aby fungovala offline
// aj keď niektorú obrazovku ešte nikto neotvoril.
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './css/style.css',
  './js/main.js',
  './js/store.js',
  './js/ui/ui.js',
  './js/audio/beats.js',
  './js/data/korean.js',
  './js/screens/home.js',
  './js/screens/beatlab.js',
  './js/screens/group.js',
  './js/group/avatar.js',
  './js/group/lightstick.js',
  './js/screens/dance.js',
  './js/dance/figure.js',
  './js/dance/moves.js',
  './js/dance/game.js',
  './js/dance/pose.js',
  './js/dance/choreo.js',
  './js/screens/vocal.js',
  './js/audio/pitch.js',
  './js/vocal/melodies.js',
  './js/vocal/effects.js',
  './js/screens/show.js',
  './js/show/rewards.js',
  './js/dance/camera.js',
  // vendor/ (MediaPipe ~27 MB) sa neukladá hneď – uloží sa pri prvom
  // otvorení Dance Practice (network-first ukladá každú úspešnú odpoveď).
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(APP_SHELL.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  // zmažeme staré verzie cache
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // len GET požiadavky z vlastnej domény (nič cudzie sa necachuje)
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  event.respondWith(networkFirst(req));
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE_VERSION);
  try {
    // cache: 'no-cache' = vždy sa opýtaj servera, či nie je novšia verzia
    // (inak by prehliadač mohol potichu použiť starú kópiu zo svojej HTTP cache)
    const fresh = await fetch(req, { cache: 'no-cache' });
    // ukladáme len úspešné odpovede (aj súbory z vendor/ a modely pri prvom použití)
    if (fresh.ok) cache.put(req, fresh.clone());
    return fresh;
  } catch (err) {
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) return cached;
    // pri navigácii offline vrátime hlavnú stránku
    if (req.mode === 'navigate') {
      const shell = await cache.match('./index.html');
      if (shell) return shell;
    }
    throw err;
  }
}
