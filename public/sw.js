// Service Worker - Meu Financeiro PWA
const CACHE_NAME = 'meu-financeiro-v2';

// Install event: activate immediately
self.addEventListener('install', () => {
  self.skipWaiting();
});

// Activate event: Clean up all old caches (including meu-financeiro-v1)
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter((name) => name !== CACHE_NAME)
            .map((name) => caches.delete(name))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Fetch event: never cache localhost or Next.js JS/CSS chunks; network-first for pages
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Never intercept localhost/dev, cross-origin, non-GET, API, or Next.js bundles
  if (
    self.location.hostname === 'localhost' ||
    self.location.hostname === '127.0.0.1' ||
    event.request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/_next/')
  ) {
    return;
  }

  // Icons & manifest: stale-while-revalidate / network-first
  if (url.pathname.startsWith('/icons/') || url.pathname === '/manifest.json') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // Page navigations: Network-first with offline fallback
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(
        () =>
          new Response(
            '<h1>Meu Financeiro (Modo Offline)</h1><p>Você está desconectado. Reconecte para carregar seus dados atualizados.</p>',
            {
              status: 200,
              headers: { 'Content-Type': 'text/html; charset=utf-8' },
            }
          )
      )
    );
  }
});
