// Serves images under assets/ from a cache, fetching each one only once.
// `npm run build` replaces the version with a hash of assets/, so a deploy that
// changes any image starts a fresh cache and drops the old one.
const VERSION = "dev";
const CACHE = `smallwow-img-${VERSION}`;
const PREFIX = "smallwow-img-";
const IMAGE = /\/assets\/.+\.(webp|png|jpe?g|svg)$/;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(PREFIX) && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !IMAGE.test(url.pathname)) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(request, { ignoreSearch: true });
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) cache.put(request, response.clone());
      return response;
    }),
  );
});
