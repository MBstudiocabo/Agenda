// Guarda la app en el teléfono para que abra sin internet, y muestra las notificaciones.
// Al cambiar cualquier archivo, sube el número de versión.
const V = 'agenda-v13';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'logo.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== 'GET') return; // clima, servidor de avisos, fuentes: directo a internet
  e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(V).then(c => c.put(e.request, cp)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});

// Fase 2: notificación que manda el servidor de avisos
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch { d = {title: 'MB Studio', body: e.data ? e.data.text() : ''}; }
  e.waitUntil(self.registration.showNotification(d.title || 'MB Studio', {body: d.body || '', tag: d.tag, renotify: true, data: {url: d.url || ''}, icon: 'icon-192.png', badge: 'icon-192.png'}));
});
// Al tocarla: abre la app con el mensaje listo para enviar
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const ir = e.notification.data?.url || '';
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(ws => {
    for (const w of ws) { w.postMessage({ir}); return w.focus(); }
    return self.clients.openWindow(new URL('./' + ir, self.registration.scope).href);
  }));
});
