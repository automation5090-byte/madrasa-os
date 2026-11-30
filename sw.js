// Minimal service worker: caches the app shell; never caches Supabase API calls.
const CACHE = 'madrasa-shell-v10';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/core.js', 'js/cal.js', 'js/public.js', 'js/shell.js', 'js/admin.js', 'js/connect.js', 'js/p3.js', 'js/import.js', 'js/app.js', 'js/config.js', 'vendor/supabase.js',
  'fonts/cairo-400.ttf', 'fonts/cairo-600.ttf', 'fonts/cairo-700.ttf', 'icons/icon-192.png', 'manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r;
  }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});

// Web Push
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) { d = { title: 'إشعار جديد', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'إشعار جديد', { body: d.body || '', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', dir: 'rtl', lang: 'ar', data: { link: d.link || '#/portal/notifs' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const link = (e.notification.data && e.notification.data.link) || '#/portal/notifs';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    for (const c of cs) { if ('focus' in c) { c.navigate(new URL(link.startsWith('#') ? './' + link : link, self.registration.scope).href).catch(() => {}); return c.focus(); } }
    return self.clients.openWindow(new URL(link.startsWith('#') ? './' + link : link, self.registration.scope).href);
  }));
});
