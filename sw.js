// Makes the app work with no connection, once it has been opened.
// - The app itself (index.html, code, styles, rules data) is stored when the
//   service worker installs and served from there: a table with no signal still
//   loads. `npm run build` fills in its files and a hash of their content, so a
//   deploy installs the new version; it is used from the next load on.
// - Images under assets/ are stored too, so the encyclopedia has its art
//   offline: those missing are fetched when it installs (without holding up the
//   app if one fails), and any other is stored the first time it is shown. Their
//   cache is versioned by a hash of assets/, so it survives deploys that change
//   no image.
const VERSION = "dev";
const APP_VERSION = "dev";
const APP_FILES = [];
const IMAGE_FILES = [];
const PREFIX = "smallwow-";
const IMAGES = `${PREFIX}img-${VERSION}`;
const APP = `${PREFIX}app-${APP_VERSION}`;
const IMAGE = /\/assets\/.+\.(webp|png|jpe?g|svg)$/;

const scoped = (file) => new URL(file, self.registration.scope).href;
const APP_URLS = new Set(APP_FILES.map(scoped));
const START = [scoped("./"), scoped("index.html")];

// Straight from the network: the browser's HTTP cache may hold files of the
// previous deploy.
const fresh = (file) => new Request(scoped(file), { cache: "reload" });

async function storeImages() {
  const cache = await caches.open(IMAGES);
  await Promise.all(
    IMAGE_FILES.map(async (file) => {
      if (!(await cache.match(scoped(file))))
        await cache.add(fresh(file)).catch(() => {});
    }),
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    Promise.all([
      caches.open(APP).then((cache) => cache.addAll(APP_FILES.map(fresh))),
      storeImages(),
    ]).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) => key.startsWith(PREFIX) && ![IMAGES, APP].includes(key),
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

/** The stored copy, or the network when there is none. */
async function stored(cacheName, request, key = request) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(key, { ignoreSearch: true });
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok && cacheName === IMAGES) cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const address = url.origin + url.pathname;
  // Opening the app, with or without a shared table in the address (the PDFs
  // are opened from the network).
  if (START.includes(address) && APP_URLS.size)
    return event.respondWith(stored(APP, request, scoped("index.html")));
  if (IMAGE.test(url.pathname))
    return event.respondWith(stored(IMAGES, request));
  if (APP_URLS.has(address)) event.respondWith(stored(APP, request));
});
