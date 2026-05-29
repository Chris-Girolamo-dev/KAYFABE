/// <reference lib="webworker" />

// Kayfabe — basic cache-first service worker for offline PWA support.
// Caches the built app shell on install so the game works without network.

const CACHE_NAME = 'kayfabe-v1';
const SHELL_URLS = ['/', '/index.html'];

declare const self: ServiceWorkerGlobalScope;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_URLS)),
  );
  void self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n))),
    ),
  );
  void self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  // Only cache same-origin GET requests.
  if (req.method !== 'GET' || !req.url.startsWith(self.location.origin)) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      // Return cached response immediately, but also refresh the cache in the background.
      const fetchPromise = fetch(req)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return response;
        })
        .catch(() => cached ?? new Response('Offline', { status: 503 }));

      return cached ?? fetchPromise;
    }),
  );
});
