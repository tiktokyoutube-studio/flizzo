// sw.js — offline shell for Flizzo
const CACHE = 'flizzo-v10';
const SHELL = [
  './', 'index.html', 'css/style.css',
  'js/app.js', 'js/screens.js', 'js/store.js', 'js/db.js', 'js/ui.js', 'js/recs.js', 'js/ctx.js', 'js/config.js', 'js/messages.js', 'js/reports.js', 'js/compose.js', 'js/analytics.js', 'js/sounds.js', 'js/editor.js',
  'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'favicon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.headers.has('range')) return; // let the network handle range requests

  if (req.mode === 'navigate' || url.pathname.endsWith('/index.html')) {
    e.respondWith(fetch(req).catch(() => caches.match('index.html')));
    return;
  }
  // JS/CSS: الشبكة الأول عشان التحديثات توصل، والكاش كخطة بديلة لو مفيش نت
  if (/\.(js|css|webmanifest)$/.test(url.pathname)) {
    e.respondWith(fetch(req).then(res => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy)).catch(() => { });
      }
      return res;
    }).catch(() => caches.match(req)));
    return;
  }
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy)).catch(() => { });
      }
      return res;
    }).catch(() => hit))
  );
});
