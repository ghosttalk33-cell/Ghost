// VERSIE, MAP en APP worden door WordPress boven dit bestand gezet.
const OPSLAG = 'pcb-' + VERSIE;
const BESTANDEN = [APP, MAP + 'app.css?v=' + VERSIE, MAP + 'app.js?v=' + VERSIE, MAP + 'icoon-192.png?i=3',
  ...['400', '600', '700'].map(w => MAP + 'fonts/outfit-' + w + '.woff2')];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(OPSLAG).then(c => c.addAll(BESTANDEN.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(k => Promise.all(k.filter(n => n.startsWith('pcb-') && n !== OPSLAG).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

// Alleen de lege app wordt bewaard, nooit berichten of gegevens van leden.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (e.request.mode === 'navigate' && e.request.url.split(/[?#]/)[0] === APP && !e.request.url.includes('pp=')) {
    e.respondWith(fetch(e.request).catch(() => caches.match(APP)));
  } else if (e.request.url.startsWith(MAP)) {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
  }
});

/** Kenmerk van dit apparaat, zodat een eigen melding bij het juiste apparaat terechtkomt. */
async function eigennummer() {
  const a = await self.registration.pushManager.getSubscription().catch(() => null);
  if (!a) return '';
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(a.endpoint));
  return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join('');
}

self.addEventListener('push', e => {
  e.waitUntil((async () => {
    let m = { titel: 'Nieuw bericht', tekst: 'Open de app om het te lezen.', chat: 0 };
    try { m = await (await fetch(APP + '?pp=laatste&e=' + await eigennummer(), { credentials: 'include', cache: 'no-store' })).json(); } catch (_) {}
    // App open in beeld: laat de app zelf een popup tonen. iPhones eisen altijd een echte melding.
    if (!m.test && !/iPhone|iPad|Macintosh/.test(navigator.userAgent)) {
      const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(c => c.url.startsWith(APP) && c.visibilityState === 'visible');
      if (open.length) return open.forEach(c => c.postMessage({ melding: m }));
    }
    await self.registration.showNotification(m.titel, {
      body: m.tekst, icon: MAP + 'icoon-192.png?i=3', badge: MAP + 'badge.png?i=3', vibrate: [120, 60, 120], timestamp: m.tijd || Date.now(),
      tag: m.pad ? 'pad-' + m.pad : 'chat-' + m.chat, renotify: true, data: { url: APP + (m.chat ? '#/chat/' + m.chat : m.pad ? '#' + m.pad : '') },
    });
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = e.notification.data.url;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async l => {
    const w = l.find(c => c.url.startsWith(APP));
    if (!w) return self.clients.openWindow(url);
    await w.focus();
    w.postMessage({ open: url.split('#')[1] || '/' });
  }));
});
