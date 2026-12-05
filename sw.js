/* Offline support. The app's own files are cached on install, so the app opens instantly and works
   without signal. deploy.ps1 stamps VERSION on every deploy; a new VERSION downloads the new files
   in the background and switches over when the app is next on its home screen. */
const VERSION = "20261205-100315";
const CACHE = "azulejo-" + VERSION;
const CORE = ["./", "index.html", "manifest.webmanifest", "data/data.js", "js/common.js", "js/repaso.js", "js/sudoku.js",
  "js/grupos.js", "js/verbos.js", "js/crucigrama.js", "js/prueba.js", "js/home.js", "icons/icon-192.png", "icons/apple-touch-icon.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("azulejo-") && k !== CACHE && k !== "azulejo-media").map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Audio clips and fonts: keep a copy once fetched (clip names change whenever their text changes).
  if (/\/audio\/.+\.mp3$/.test(url.pathname) || /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.open("azulejo-media").then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === "opaque") c.put(req, res.clone());
      return res;
    }));
    return;
  }
  if (url.origin !== location.origin) return;
  // App files: from the cache, falling back to the network.
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req)));
});
