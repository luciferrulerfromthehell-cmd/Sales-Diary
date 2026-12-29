// Sales Diary Service Worker v3 (Offline-first shell + Firebase SDK cache + in-app update)
// Never caches live Firestore/Auth API traffic or version.json so data & update checks stay fresh.
const CACHE = "sales-diary-v3";
const SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png"
];
const SDK_FILES = [
  "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js",
  "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js",
  "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js"
];

self.addEventListener("install", e => {
  e.waitUntil(
    caches.open(CACHE).then(async c => {
      await c.addAll(SHELL).catch(() => {});
      // Pre-cache Firebase SDK ES modules so the APK opens offline in Airplane Mode
      for (const u of SDK_FILES) {
        try {
          const res = await fetch(u, { mode: "cors" });
          if (res.ok) await c.put(u, res);
        } catch {}
      }
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", e => {
  if (e.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Always fetch fresh version.json
  if (url.origin === self.location.origin && url.pathname.endsWith("/version.json")) return;

  // Cache-first for pinned Firebase JS SDK CDN modules (so app boots offline)
  if (url.hostname === "www.gstatic.com" && url.pathname.startsWith("/firebasejs/13.5.1/")) {
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      }))
    );
    return;
  }

  // Skip all other cross-origin requests (Firestore/Auth APIs, Google Fonts dynamic CSS, etc.)
  if (url.origin !== self.location.origin) return;

  // Network-first for HTML so updates deploy fast; falls back to cached shell offline
  if (req.mode === "navigate" || req.headers.get("accept")?.includes("text/html")) {
    e.respondWith(
      fetch(req)
        .then(res => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match("./index.html").then(r => r || caches.match("./")))
    );
    return;
  }

  // Cache-first for local static assets (manifest, icons)
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
      }
      return res;
    }))
  );
});
