/* QAF Specialty Coffee — Cross-Platform Web Push Service Worker (Android Chrome + iOS 16.4+ PWA) */

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = {
        title: 'قاف للقهوة المختصة ☕',
        body: event.data.text(),
      };
    }
  }

  const title = payload.title || 'قاف للقهوة المختصة ☕';
  const options = {
    body: payload.body || 'لديك تحديث جديد على كارت الولاء الخاص بك.',
    icon: payload.icon || '/icons/cafe-logo-512.png',
    badge: payload.badge || '/icons/cafe-logo-512.png',
    dir: payload.dir || 'rtl',
    lang: payload.lang || 'ar',
    tag: payload.tag || 'qaf-cafe-notification',
    renotify: true,
    vibrate: [120, 60, 120],
    data: {
      url: (payload.data && payload.data.url) || payload.url || '/',
    },
  };

  if (payload.image) {
    options.image = payload.image;
  }

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url === targetUrl && 'focus' in client) {
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
