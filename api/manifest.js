export default function handler(req, res) {
  const rawCard = typeof req.query?.card === 'string' ? req.query.card.trim() : '';
  const safeCard = rawCard.replace(/[^A-Za-z0-9._-]/g, '');
  const startUrl = safeCard ? `/card/${encodeURIComponent(safeCard)}` : '/';

  const manifest = {
    id: safeCard ? `/card/${safeCard}` : '/',
    name: safeCard
      ? `قاف للقهوة المختصة · كارت ${safeCard}`
      : 'قاف للقهوة المختصة · كارت الولاء والمنيو',
    short_name: 'قاف للقهوة',
    description:
      'بطاقة الولاء الرقمية والمنيو التفاعلي والطلب السريع لـ قاف للقهوة المختصة',
    start_url: startUrl,
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    dir: 'rtl',
    lang: 'ar',
    theme_color: '#2C1E16',
    background_color: '#F8F5F0',
    icons: [
      {
        src: '/icons/cafe-logo-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any maskable',
      },
      {
        src: '/icons/apple-touch-icon.png',
        sizes: '180x180',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/cafe-badge-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'monochrome',
      },
      {
        src: '/icons/cafe-badge-96.png',
        sizes: '96x96',
        type: 'image/png',
        purpose: 'monochrome',
      },
    ],
  };

  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.status(200).send(JSON.stringify(manifest));
}
