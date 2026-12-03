/* ============================================================
   sw.js · 让手机把应用“装”起来（离线可用 / 加到主屏幕）
   策略：静态资源走「先用缓存、同时后台更新」，HTML 走「先联网、失败再用缓存」
   ============================================================ */
const CACHE = 'mtw-shell-v44';

const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './js/core.js',
  './js/model.js',
  './js/ui.js',
  './js/room.js',
  './js/manual.js',
  './js/app.js',
  './js/views/home.js',
  './js/views/space.js',
  './js/views/items.js',
  './js/views/plans.js',
  './js/views/calendar.js',
  './js/views/timeline.js',
  './js/views/settings.js',
  './assets/icon-180.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/guide/01-home.jpg',
  './assets/guide/02-add-item.jpg',
  './assets/guide/03-items.jpg',
  './assets/guide/04-plan.jpg',
  './assets/guide/05-edit.jpg',
  './assets/guide/06-furniture.jpg',
  './assets/guide/07-room.jpg',
  './assets/guide/08-plans.jpg',
  './assets/guide/09-calendar.jpg',
  './assets/guide/10-settings.jpg',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ASSETS))
      .catch(() => { })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/api/') >= 0) return;

  // 联网优先：只要在线就一定拿到最新文件；断网才用缓存。
  // （以前是缓存优先，导致手机上一直看到旧版本）
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res && res.ok && res.type !== 'opaque') cache.put(req, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const idx = await cache.match('./index.html');
        if (idx) return idx;
      }
      return new Response('离线中', { status: 503 });
    }
  })());
});
