// Service worker: runs in the background, separate from the page.
// Its job here: receive a push message and show a notification, even when the
// app's tab is closed. Tapping the notification opens the order status page.
//
// (No offline caching on purpose: it keeps the prototype simple and avoids stale pages.)

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: event.data?.text() }; }

  const title = data.title || 'Your order is ready!';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || 'Go to the stall and show your order number.',
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      tag: data.tag || 'order',
      renotify: true,
      requireInteraction: true, // stays on screen until tapped
      vibrate: [200, 100, 200],
      data: { url: data.url || '/' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = tabs.find((t) => t.url === url) || tabs[0];
    if (existing) {
      await existing.focus();
      if (existing.url !== url && 'navigate' in existing) await existing.navigate(url);
      return;
    }
    await self.clients.openWindow(url);
  })());
});
