/* QAF Specialty Coffee — Cross-Platform Web Push Service Worker (Android Chrome + iOS 16.4+ PWA)
 *
 * ASSET GUARDRAIL (keep aligned with src/config/pwaAssets.ts & config/webpush.php):
 * - PUSH_BADGE_URL MUST remain a pure-white monochrome alpha silhouette (cafe-badge-96.png).
 *   NEVER allow a full-color/opaque 512px logo to override `badge`, otherwise Android renders a solid square.
 * - PUSH_ICON_URL is the full-color square brand icon (cafe-logo-512.png).
 */

const SW_VERSION = 'qaf-sw-v2-badge-hardened';
const PUSH_ICON_URL = '/icons/cafe-logo-512.png';
const PUSH_BADGE_URL = '/icons/cafe-badge-96.png';

function resolveSafeBadge(incomingBadge) {
  if (
    typeof incomingBadge === 'string' &&
    incomingBadge.length > 0 &&
    /cafe-badge-(96|192)\.png/i.test(incomingBadge)
  ) {
    return incomingBadge;
  }
  return PUSH_BADGE_URL;
}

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
  const targetUrl = (payload.data && payload.data.url) || payload.url || '/';

  const options = {
    body: payload.body || 'لديك تحديث جديد على كارت الولاء الخاص بك.',
    icon: payload.icon || PUSH_ICON_URL,
    badge: resolveSafeBadge(payload.badge),
    dir: payload.dir || 'rtl',
    lang: payload.lang || 'ar',
    tag: payload.tag || 'qaf-cafe-notification',
    renotify: true,
    vibrate: [120, 60, 120],
    data: {
      url: targetUrl,
      card_code: (payload.data && payload.data.card_code) || null,
      sw_version: SW_VERSION,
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
