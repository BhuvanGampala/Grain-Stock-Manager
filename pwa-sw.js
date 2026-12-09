/**
 * pwa-sw.js — Service Worker for Grain Stock Manager PWA.
 *
 * Caches static assets so the app works offline after first visit.
 * Uses "network first, then cache" so it stays current online and available offline.
 *
 * Register this in app.js after checking 'serviceWorker' in navigator.
 */

const CACHE_NAME = 'grain-stock-v2';
const STATIC_ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './screen-map.js',
  './screens.js',
  './supabase.js',
  './config.js',
  './auth.js',
  './db.js',
  './calculations.js',
  './manifest.json',
  './assets/grain-stock-192.png',
  './assets/grain-stock-512.png',
  './screens/login.html',
  './screens/dashboard.html',
  './screens/dashboard.js',
  './screens/lots.html',
  './screens/lots.js',
  './screens/sales.html',
  './screens/sales.js',
  './screens/receipt-image.js',
  './screens/expenses.html',
  './screens/expenses.js',
  './screens/crops.html',
  './screens/crops.js',
  './screens/payments.html',
  './screens/payments.js',
  './screens/history.html',
  './screens/history.js',
  './screens/more.html',
  './screens/more.js',
  './screens/screen-utils.js'
];

// Install: cache static assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[SW] Caching static assets');
      return cache.addAll(STATIC_ASSETS.map(url => new Request(url, { credentials: 'same-origin' })));
    })
  );
  // Force activation
  self.skipWaiting();
});

// Activate: clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => {
            console.log('[SW] Deleting old cache:', name);
            return caches.delete(name);
          })
      );
    })
  );
  // Claim clients immediately
  event.waitUntil(self.clients.claim());
});

// Fetch: network first, then cache, so a new deployment is picked up promptly.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Only handle same-origin requests
  if (url.origin !== location.origin) {
    return;
  }

  // Skip non-GET requests
  if (request.method !== 'GET') {
    return;
  }

  // Skip Supabase API calls - always go to network
  if (url.pathname.startsWith('/rest/') || url.pathname.startsWith('/auth/') || url.pathname.startsWith('/storage/')) {
    return;
  }

  event.respondWith(
    fetch(request).then(async (networkResponse) => {
      // Don't cache non-success responses.
      if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
        return networkResponse;
      }

      // Clone response (can only be read once).
      await caches.open(CACHE_NAME).then(cache => cache.put(request, networkResponse.clone()));
      return networkResponse;
    }).catch(() => caches.match(request).then(cachedResponse => {
      if (cachedResponse) return cachedResponse;
      // Offline fallback for HTML pages.
      if (request.headers.get('accept')?.includes('text/html')) return caches.match('./index.html');
    }))
  );
});

// Listen for messages from the app (e.g., skipWaiting)
self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') {
    self.skipWaiting();
  }
});
