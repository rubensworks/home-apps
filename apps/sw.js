// Keeps every app available offline. The deploy workflow (tools/offline.py) fills in
// VERSION and FILES; left empty, as on a local dev server, it falls back to network first.
const VERSION = 'dev';
const FILES = [];

const CACHE = `home-apps-${VERSION}`;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  if (FILES.length) event.waitUntil(precache());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith('home-apps-') && key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith(FILES.length ? cacheFirst(request) : networkFirst(request));
});

// The version query skips stale copies in the browser and CDN caches; the cache key stays clean.
async function precache() {
  const cache = await caches.open(CACHE);
  await Promise.all(FILES.map(async (file) => {
    const response = await fetch(`${file}?v=${VERSION}`, { cache: 'reload' });
    if (!response.ok) throw new Error(`${file}: ${response.status}`);
    await cache.put(file, response);
  }));
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  // A folder typed without its trailing slash, as GitHub Pages would redirect it.
  const folder = new URL(request.url);
  folder.pathname += '/';
  if (request.mode === 'navigate' && await cache.match(folder.href, { ignoreSearch: true })) return Response.redirect(folder.href, 301);
  return fetch(request);
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    throw error;
  }
}
