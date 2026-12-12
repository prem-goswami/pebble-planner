// Pebble Planner's offline support. It keeps the app itself (the page, its icons and
// fonts) so it opens without a connection. It never stores your data: requests to
// Supabase pass straight through, and the planner keeps its own offline copy.
const VERSION = '1266aee1ddc6';
const SHELL = `pebble-shell-${VERSION}`;
const FONTS = 'pebble-fonts-1';
const FILES = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('pebble-shell-') && k !== SHELL) await caches.delete(k);
    await self.clients.claim();
  })());
});

const fromCache = async (req) => (await caches.match(req, { ignoreSearch: true })) || caches.match('./index.html');

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // The page: the newest version when online (so updates arrive), the kept one when not.
  if (req.mode === 'navigate' && url.origin === location.origin) {
    e.respondWith((async () => {
      try {
        const res = await fetch(req, { cache: 'no-store' });
        if (res.ok) { const c = await caches.open(SHELL); c.put('./index.html', res.clone()); }
        return res;
      } catch { return fromCache(req); }
    })());
    return;
  }
  // The app's own files: kept copy first.
  if (url.origin === location.origin) {
    e.respondWith((async () => (await caches.match(req)) || fetch(req))());
    return;
  }
  // Fonts: kept once loaded, refreshed in the background.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith((async () => {
      const c = await caches.open(FONTS);
      const hit = await c.match(req);
      const fresh = fetch(req).then((res) => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || fresh;
    })());
  }
  // Everything else (your data, sign-in, files) goes to the network untouched.
});
