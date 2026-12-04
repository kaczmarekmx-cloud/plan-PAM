// Plan Zajęć — service worker: praca offline i powiadomienia o zmianach.
const VERSION = 'test-plan-v1'; // wersja testowa: osobne pliki w pamięci podręcznej
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('test-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Strona: najpierw sieć (maks. 3 s), potem ostatnia zapisana wersja — działa też bez internetu.
// Zapytania do serwera planu (inna domena) NIE przechodzą przez service workera: aplikacja sama
// trzyma ostatni plan w pamięci telefonu.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    const key = './index.html';
    const net = fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(key, copy)); }
      return res;
    });
    e.waitUntil(net.catch(() => {}));
    const timeout = new Promise((resolve) => setTimeout(resolve, 3000));
    e.respondWith(Promise.race([net.catch(() => null), timeout]).then((res) => res || caches.match(key)).then((res) => res || net));
    return;
  }
  if (url.pathname.endsWith('/data.json')) return;
  e.respondWith(caches.match(req).then((r) => r || fetch(req)));
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { title: 'Zmiana w planie', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Zmiana w planie', {
    body: d.body || '',
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    tag: d.tag || 'plan',
    data: { url: d.url || './#zmiany' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = new URL(e.notification.data && e.notification.data.url || './#zmiany', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) {
      if (c.url.startsWith(self.registration.scope)) { c.postMessage({ type: 'open', url: target }); return c.focus(); }
    }
    return self.clients.openWindow(target);
  }));
});
