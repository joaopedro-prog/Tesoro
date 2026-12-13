// Service Worker - Meu Financeiro / Tesoro PWA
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

// Web Push Notification listener (works on PC & Mobile PWA even when app is closed)
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Tesoro',
    body: 'Você tem um novo lembrete financeiro.',
    icon: '/icons/icon-192x192.png',
    badge: '/icons/icon-192x192.png',
    tag: 'tesoro-notification',
    url: '/',
    data: { url: '/' },
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  const targetUrl = payload.url || payload.data?.url || '/';

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon || '/icons/icon-192x192.png',
      badge: payload.badge || '/icons/icon-192x192.png',
      tag: payload.tag || 'tesoro-notification',
      vibrate: [150, 50, 150],
      data: {
        url: targetUrl,
        ...(payload.data || {}),
      },
    })
  );
});

// Notification click: focus existing tab or open target URL
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || '/';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            if (client.url.includes(targetUrl)) {
              return client.focus();
            }
          }
        }
        if (clientList.length > 0 && 'navigate' in clientList[0]) {
          return clientList[0].navigate(targetUrl).then((c) => c && c.focus());
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      })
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

  // Icons & manifest: network-first with cache fallback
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
            '<h1>Tesoro (Modo Offline)</h1><p>Você está desconectado. Reconecte para carregar seus dados atualizados.</p>',
            {
              status: 200,
              headers: { 'Content-Type': 'text/html; charset=utf-8' },
            }
          )
      )
    );
  }
});
