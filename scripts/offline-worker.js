// The build injects version, coreAssets, and runtimeAssets.
// Core shell assets are precached; heavy 3D .glb models are cached on demand.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(version)
      .then((cache) => cache.addAll(coreAssets.map((path) => new Request(path, { cache: 'reload' }))))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('baygym-shell-') && key !== version) await caches.delete(key);
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  const path = url.pathname === '/' ? '/index.html' : url.pathname;

  if (event.request.mode === 'navigate') {
    event.respondWith(
      caches.open(version).then(async (cache) => {
        try {
          const response = await fetch(event.request);
          if (response.ok) return response;
        } catch {
          /* offline fallback below */
        }
        return (await cache.match('/index.html')) || Response.error();
      })
    );
    return;
  }

  if (coreAssets.includes(path)) {
    event.respondWith(
      caches.open(version).then(async (cache) => (await cache.match(path)) || fetch(event.request))
    );
    return;
  }

  if (runtimeAssets.includes(path)) {
    event.respondWith(
      caches.open(version).then(async (cache) => {
        const hit = await cache.match(path);
        if (hit) return hit;
        const response = await fetch(event.request);
        if (response.ok) {
          void cache.put(path, response.clone()).catch(() => {});
        }
        return response;
      })
    );
  }
});
