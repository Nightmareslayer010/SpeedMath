const CACHE_NAME = "speedmath-v12"; // Set one higher than your current version (e.g., v11 -> v12)
const BASE_URL = new URL("./", self.location.href);
const INDEX_URL = new URL("./index.html", self.location.href).href;
const CORE_ASSETS = [
  "./index.html",
  "./manifest.json",
  // Copy in any icon or local JS/CSS filenames listed in your existing sw.js
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.all(
          CORE_ASSETS.map((asset) => {
            const assetUrl = new URL(asset, self.location.href).href;
            return fetch(new Request(assetUrl, { cache: "no-cache" })).then(
              (res) => {
                if (!res.ok)
                  throw new Error(`Failed to cache ${asset}: ${res.status}`);
                return cache.put(assetUrl, res);
              },
            );
          }),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  // Leave external requests (e.g., GitHub Gist API) straight to the network
  if (url.origin !== self.location.origin) return;

  const isAppShell =
    req.mode === "navigate" ||
    url.href === INDEX_URL ||
    url.pathname === BASE_URL.pathname;

  if (isAppShell) {
    event.respondWith(
      fetch(new Request(INDEX_URL, { cache: "no-cache" }))
        .then((res) => {
          if (res.ok && !res.redirected) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(INDEX_URL, copy));
          }
          return res;
        })
        .catch(async () => (await caches.match(INDEX_URL)) || Response.error()),
    );
    return;
  }

  // Other same-origin assets (manifest, icons, local scripts): network-first with cache fallback
  event.respondWith(
    fetch(new Request(req.url, { cache: "no-cache" }))
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req.url, copy));
        }
        return res;
      })
      .catch(async () => (await caches.match(req.url)) || Response.error()),
  );
});
