// The old offline app registered a service worker at this path. This replacement removes it from every browser that
// still has it: it clears the old caches, unregisters itself and reloads open tabs so they get the new site.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) await caches.delete(k);
    await self.registration.unregister();
    for (const c of await self.clients.matchAll({ type: "window" })) c.navigate(c.url);
  })());
});
