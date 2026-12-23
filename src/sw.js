/* Pace offline support. The page is fetched fresh when there's signal and served
   from the saved copy when there isn't, so an old version never sticks.
   Calls to Intervals.icu are never touched or stored here. */
const SHELL = 'pace-shell-__HASH__', PHOTOS = 'pace-photos-v1', FONTS = 'pace-fonts-v1';
const PHOTO_LIST = __PHOTOS__;

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL);
    await c.put('./index.html', await fetch('./index.html', { cache: 'no-cache' }));
    await c.add('./lib/exercises.json').catch(() => {});
    self.skipWaiting();
    // Photos for the plan's own moves; only the missing ones, and a failure here never blocks the app.
    const p = await caches.open(PHOTOS);
    const have = new Set((await p.keys()).map(r => new URL(r.url).pathname));
    await Promise.allSettled(PHOTO_LIST.filter(u => !have.has(new URL(u, self.registration.scope).pathname)).map(u => p.add(u)));
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('pace-') && ![SHELL, PHOTOS, FONTS].includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function page() {
  const c = await caches.open(SHELL), saved = await c.match('./index.html');
  const live = fetch('./index.html', { cache: 'no-cache' }).then(r => { if (r.ok) c.put('./index.html', r.clone()); return r; });
  if (!saved) return live;
  const slow = new Promise(ok => setTimeout(() => ok(saved), 3500)); // weak signal: open the saved copy
  live.catch(() => {});
  return Promise.race([live.then(r => (r.ok ? r : saved)).catch(() => saved), slow]);
}
async function cacheFirst(name, req) {
  const c = await caches.open(name), hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') c.put(req, r.clone());
  return r;
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url), scope = new URL(self.registration.scope);
  if (u.origin === scope.origin && u.pathname.startsWith(scope.pathname)) {
    const path = u.pathname.slice(scope.pathname.length);
    if (req.mode === 'navigate' && (path === '' || path === 'index.html')) e.respondWith(page());
    else if (path.startsWith('img/')) e.respondWith(cacheFirst(PHOTOS, req));
    else if (path.startsWith('lib/')) e.respondWith(cacheFirst(SHELL, req));
  } else if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') e.respondWith(cacheFirst(FONTS, req));
});
