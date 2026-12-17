/* Personal Computer: офлайн-кэш страницы — «сначала сеть» (обновления приходят сразу), из кэша — только если сервер
   не ответил. /api/, /term/ и /srv/ не кэшируются вовсе. */
const V = 'personalcomputer-v12';
/* значки и манифесты тем (icons/…) берутся из сети и попадают в кэш при первом запросе — заранее кэшируем только тему по умолчанию */
const CORE = ['./', './index.html', './theme-modern.css', './pet-modern.js', './theme-cosmos.css', './theme-cosmos.js', './theme-cosmos-sky.js', './theme-cosmos-core.js', './manifest.webmanifest',
  './icons/girl-64.png', './icons/girl-192.png', './icons/girl-512.png', './icons/girl-mask-192.png', './icons/girl-mask-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  /* старые версии кэша, в том числе прежние «mochi-…» */
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => /^(personalcomputer|mochi)-/.test(k) && k !== V).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const okToStore = (req, res) => res && res.status === 200 && !req.headers.has('range');

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  /* API, поток событий и терминал — всегда напрямую */
  if (url.origin === location.origin && /\/(api|term|srv)\//.test(url.pathname)) return;

  if (url.origin === location.origin) {
    const cached = () => caches.match(req, { ignoreSearch: true }).then(r => r || (req.mode === 'navigate' ? caches.match('./') : undefined));
    e.respondWith(fetch(req).then(res => {
      if (okToStore(req, res)) { const cp = res.clone(); caches.open(V).then(c => c.put(req, cp)); }
      /* сервер перезапускается (обновление): Caddy отвечает 502 — вместо пустой страницы берём сохранённую,
         её экран загрузки дождётся сервера и обновит страницу сам */
      if (res.status >= 502 && res.status <= 504) return cached().then(r => r || res);
      return res;
    }).catch(() => cached().then(r => r || Response.error())));
    return;
  }
});
