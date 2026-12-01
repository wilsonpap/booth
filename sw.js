// Offline: serve the booth from cache, refresh it in the background when online.
const CACHE = "booth-v4";
const FILES = [
  "./", "index.html", "css/app.css", "manifest.webmanifest",
  "js/main.js", "js/papers.js", "js/icons.js", "js/db.js", "js/camera.js", "js/compose.js",
  "js/fonts.js", "js/stickers.js", "js/frame-art.js", "js/studio.js",
  "assets/fonts/BricolageGrotesque-latin.woff2", "assets/fonts/BricolageGrotesque-latin-ext.woff2",
  "assets/fonts/YoungSerif-latin.woff2", "assets/fonts/PinyonScript-latin.woff2", "assets/fonts/Fredoka-latin.woff2", "assets/fonts/Caveat-latin.woff2",
  "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: true });
      const fresh = fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => null);
      return hit || (await fresh) || new Response("Offline", { status: 503 });
    }),
  );
});
