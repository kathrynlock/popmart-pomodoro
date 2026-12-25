// The switch-off for public/sw.js. Copy this file over public/sw.js and deploy: the next time
// someone opens the app online, it replaces the service worker, deletes what it stored and
// unregisters, so every later opening goes to the network as before the service worker existed.
// Chrome keeps the registration while server/client/main.tsx registers it, but with this worker it
// answers nothing. Keep that registration call: its update() is what brings this file in on the next
// visit. Don't use `Clear-Site-Data: "storage"` instead: it would also delete guests' tasks.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) await caches.delete(key);
      await self.registration.unregister();
    })(),
  ),
);
