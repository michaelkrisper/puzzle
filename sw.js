// Precache everything; after that the app needs no network.
// VERSION is stamped with the release tag by CI on deploy
// (tools/stamp-version.mjs), together with APP_VERSION in app.js (shown in the header).
const VERSION = 'v0.5.5';
// The cache name carries the app's prefix and cleanup only touches this
// app's caches (the app used to share an origin, and thus one CacheStorage,
// with other apps).
const PREFIX = 'puzzle-';
const CACHE = PREFIX + VERSION;
const FILES = [
  './',
  'index.html',
  'style.css',
  'app.js',
  'worker.js',
  'core/geom.js',
  'core/piece.js',
  'core/segment.js',
  'core/reference.js',
  'core/match.js',
  'core/fit.js',
  'core/board.js',
  'core/knn.js',
  'core/gpu.js',
  'core/feature.js',
  'core/stitch.js',
  'core/track.js',
  'core/heic.js',
  'core/puzzles.js',
  'core/pipeline.js',
  'vendor/opencv.js',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // The Android app lies under /app/ behind Basic-Auth; a 401 answered by the
  // service worker gets no password prompt, so leave it to the browser.
  if (new URL(e.request.url).pathname.startsWith('/app/')) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
