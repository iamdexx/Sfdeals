// SF Deals service worker.
// Bump VERSION on any change to this file or to the precached shell; the
// activate step deletes every older cache, so users can't be pinned to an old build.
const VERSION = 'v4-2026-12-11-billing';
const SHELL = 'sfdeals-shell-' + VERSION;
const DATA = 'sfdeals-data-' + VERSION;
// vercel.json has cleanUrls, so /index.html and /offline.html redirect; cache the clean URLs.
// Billing: the pricing page and the billing scripts are precached so the plan screen and /pricing work offline.
// Each is added individually and failures are ignored (below), so a gated or missing file can never fail the install.
const PRECACHE = ['/', '/offline', '/manifest.json', '/icon-192.png', '/icon-512.png',
  '/pricing', '/billing/config.json', '/billing/billing.css', '/billing/meter.js', '/billing/checkout.js', '/billing/sfd-billing.js'];

self.addEventListener('install', e => {
  // Cache shell files one by one so one missing file can't block the update.
  e.waitUntil(caches.open(SHELL)
    .then(c => Promise.all(PRECACHE.map(u => c.add(new Request(u, {cache: 'reload'})).catch(() => {}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== SHELL && k !== DATA).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

// Data: always network first. One cached copy per path (query string ignored, so
// cache-busting ?timestamps don't pile up). The cached copy is used only when the
// network fails; the JSON carries its own "updated" time, which the app shows.
async function dataFirst(req) {
  const url = new URL(req.url);
  const key = url.origin + url.pathname;
  const cache = await caches.open(DATA);
  try {
    const res = await fetch(req, {cache: 'no-store'});
    if (res.ok && res.status === 200) cache.put(key, res.clone()).catch(() => {});
    return res;
  } catch (err) {
    const hit = await cache.match(key);
    if (hit) return hit;
    throw err;
  }
}

// Pages: while online the browser loads pages itself (no respondWith), so the Vercel login prompt
// (middleware.js, HTTP Basic) and every new deploy always come straight from the network. Only when
// the device is offline do we answer from the cached shell, then the offline page.
const OFFLINE_HTML = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<title>Offline</title><body style="margin:0;background:#0f1115;color:#f2f4f8;font:17px system-ui;padding:40px 24px;text-align:center">' +
  '<h1 style="font-size:22px">You\'re offline</h1><p style="color:#9aa3b2">Reconnect to load fresh lead data.</p>' +
  '<button onclick="location.reload()" style="min-height:48px;padding:12px 24px;border:0;border-radius:10px;background:#3ddc84;font-size:17px">Try again</button>';
async function offlinePage(req) {
  const cache = await caches.open(SHELL);
  const path = new URL(req.url).pathname;
  const shell = (path === '/' || path === '/index.html') ? await cache.match('/')
    : (path === '/pricing' || path === '/pricing.html') ? await cache.match('/pricing') : null;
  return shell || (await cache.match('/offline')) ||
    new Response(OFFLINE_HTML, {headers: {'content-type': 'text/html; charset=utf-8'}});
}
async function refreshShell() {
  // Keep the cached shell current after an online page load (ignored if the login gate answers 401).
  try {
    const res = await fetch('/', {cache: 'no-cache', credentials: 'same-origin'});
    if (res.ok && !res.redirected) (await caches.open(SHELL)).put('/', res);
  } catch (e) {}
}

// Other same-origin static files: serve cached copy fast, refresh it in the background.
async function staleWhileRevalidate(req, e) {
  const cache = await caches.open(SHELL);
  const hit = await cache.match(req);
  const net = fetch(req).then(res => { if (res.ok) cache.put(req, res.clone()).catch(() => {}); return res; });
  if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
  return net;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;           // third-party: browser default
  if (url.pathname === '/sw.js') return;
  if (url.pathname.startsWith('/data/') || url.pathname.startsWith('/api/')) { e.respondWith(dataFirst(req)); return; }
  if (req.mode === 'navigate') {
    if (self.navigator && self.navigator.onLine === false) e.respondWith(offlinePage(req));
    else if (url.pathname === '/') e.waitUntil(refreshShell());
    return;
  }
  if (/\.(?:css|js|png|svg|ico|webp|woff2?)$/.test(url.pathname) || url.pathname === '/manifest.json' || url.pathname.startsWith('/billing/')) {
    e.respondWith(staleWhileRevalidate(req, e));
  }
});
