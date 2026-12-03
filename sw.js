const CACHE_NAME = "szigettudas-pwa-60a9ad8391";
const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./apple-touch-icon.png",
  "./app/static/js/web/index-b383c0fecb42f73caefd6327d5fddf89.js"
];

function resolveScopedUrls(urls) {
  return urls.map((u) => new URL(u, self.registration.scope).href);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(resolveScopedUrls(PRECACHE_URLS)))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Strictly leave Google Drive, OAuth, Gemini, Openverse, FlagCDN & Wikimedia untouched
  if (url.origin !== self.location.origin) {
    return;
  }

  // Same-origin versioned static assets (works at / or /<repo>/ subpath): cache-first
  if (
    url.pathname.includes('/app/static/') ||
    url.pathname.includes('/_expo/static/')
  ) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((networkRes) => {
            if (networkRes && networkRes.ok) {
              const copy = networkRes.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return networkRes;
          })
      )
    );
    return;
  }

  const indexUrl = new URL('./index.html', self.registration.scope).href;
  const scopeRootUrl = new URL('./', self.registration.scope).href;

  // App shell & navigation: network-first with instant offline fallback to cached index.html
  if (
    request.mode === 'navigate' ||
    url.href === scopeRootUrl ||
    url.pathname.endsWith('/index.html')
  ) {
    event.respondWith(
      fetch(request)
        .then((networkRes) => {
          if (networkRes && networkRes.ok) {
            const copy = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(indexUrl, copy));
          }
          return networkRes;
        })
        .catch(() =>
          caches.match(indexUrl).then((cached) => cached || caches.match(scopeRootUrl))
        )
    );
    return;
  }

  // Other same-origin files (manifest, icons)
  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request))
  );
});
