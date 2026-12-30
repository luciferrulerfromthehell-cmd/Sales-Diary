// Sales Diary Service Worker v9 (Offline-first shell + Firebase SDK cache + scoped cleanup + manual update activation)
// Never caches live Firestore/Auth API traffic, non-GET requests, or version.json.
const CACHE_PREFIX = "sales-diary-";
const CACHE = "sales-diary-v9";
const ESSENTIAL_SHELL = ["./", "./index.html", "./manifest.json"];
const OPTIONAL_SHELL = ["./icon-192.png", "./icon-512.png"];
const SDK_FILES = [
  "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js",
  "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js",
  "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js"
];

self.addEventListener("install", e => {
  e.waitUntil(
    caches.open(CACHE).then(async c => {
      // Essential shell must succeed so offline launch is never silently broken
      await c.addAll(ESSENTIAL_SHELL);
      for (const u of OPTIONAL_SHELL) {
        await c.add(u).catch(() => {});
      }
      // Pre-cache pinned Firebase SDK ES modules so APK/PWA opens offline in Airplane Mode
      for (const u of SDK_FILES) {
        try {
          const res = await fetch(u, { mode: "cors" });
          if (res.ok) await c.put(u, res);
        } catch {}
      }
    })
    // H6 fix: Do NOT call skipWaiting() here — wait for explicit SKIP_WAITING message when user clicks Update Now.
  );
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      // S17 fix: Only delete caches belonging to Sales Diary — NEVER wipe unrelated origin caches!
      .then(keys => Promise.all(
        keys.filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE).map(k => caches.delete(k))
      ))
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

  // Always bypass cache for version.json
  if (url.origin === self.location.origin && url.pathname.endsWith("/version.json")) return;

  // Cache-first for pinned Firebase JS SDK CDN modules (never Auth/Firestore API hosts)
  if (url.hostname === "www.gstatic.com" && url.pathname.startsWith("/firebasejs/13.5.1/")) {
    e.respondWith(
      caches.open(CACHE).then(c =>
        c.match(req).then(hit => hit || fetch(req).then(res => {
          if (res.ok) c.put(req, res.clone());
          return res;
        }))
      )
    );
    return;
  }

  // Skip all other cross-origin requests (Firestore, Auth, Gemini Worker, Fonts, Nominatim, ipwho.is)
  if (url.origin !== self.location.origin) return;

  // Network-first for HTML navigations; falls back to cached shell offline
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
        .catch(() => caches.open(CACHE).then(c =>
          c.match("./index.html", { ignoreSearch: true }).then(r => r || c.match("./", { ignoreSearch: true }))
        ))
    );
    return;
  }

  // Cache-first for local static assets (manifest, icons)
  e.respondWith(
    caches.open(CACHE).then(c =>
      c.match(req).then(hit => hit || fetch(req).then(res => {
        if (res.ok) c.put(req, res.clone());
        return res;
      }))
    )
  );
});
