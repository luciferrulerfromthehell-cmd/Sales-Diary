// Sales Diary v2.3.8 — Online-Only Cleanup Service Worker
// Removes old sales-diary-* offline caches and unregisters itself so browsers always load fresh online code.
self.addEventListener("install", () => {
  self.skipWaiting();
});
self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("sales-diary-")).map(k => caches.delete(k))))
      .then(() => self.registration.unregister())
  );
});
