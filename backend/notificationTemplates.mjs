/**
 * Centralized warm specialty-coffeehouse push notification templates
 * mirroring App\Support\CafeNotificationTemplates for the live local Node/SQLite API.
 */

export const NOTIFICATION_TEMPLATES = {
  stamp_added: {
    key: 'stamp_added',
    label: 'إضافة ختم جديد (أختام 1–8)',
    title: 'قهوتك عليك وختمنا علينا ☕',
    body: 'أضفنا لك ختماً جديداً! باقي لك {remaining} مشروبات وتستمتع بمشروبك الـ 11 مجاناً.',
    supports_image: false,
  },
  almost_there: {
    key: 'almost_there',
    label: 'باقي خطوة واحدة (وصل 9/10)',
    title: 'باقي خطوة واحدة ✨',
    body: 'كأس واحد كمان ومشروبك الجاي علينا هدية. مستنينك تنورنا!',
    supports_image: false,
  },
  reward_unlocked: {
    key: 'reward_unlocked',
    label: 'فتح المشروب الـ 11 المجاني (10/10)',
    title: 'مبروك! مشروبك الجاي علينا 🤍',
    body: 'كملت الـ 10 أختام. ورّي الباريستا كارتك واستمتع بمشروبك المفضل مجاناً.',
    supports_image: false,
  },
  free_drink_redeemed: {
    key: 'free_drink_redeemed',
    label: 'صرف المشروب المجاني',
    title: 'بالهنا والشفا ☕',
    body: 'يا رب يكون عجبك! بدأنا معاك كارت جديد، وأول ختم في انتظارك.',
    supports_image: false,
  },
  win_back: {
    key: 'win_back',
    label: 'استرجاع العميل بعد غياب 14 يوماً',
    title: 'وحشتنا قهوتنا سوا 🤍',
    body: 'بقالك شوية مجيتش.. {favoriteDrink} بتاعتك مستنياك النهاردة بخصم {discount}%!',
    supports_image: true,
  },
  near_cafe: {
    key: 'near_cafe',
    label: 'تنبيه القرب من الكافيه (Geofence 100m)',
    title: 'ريحتها وصلتك؟ ☕',
    body: 'إحنا جنبك بـ دقيقتين! عدي علينا وخد لك فنجان يظبط يومك.',
    supports_image: false,
  },
  general_offer: {
    key: 'general_offer',
    label: 'عرض جديد أو مشروب موسمي',
    title: 'حاجة جديدة هتدوقها ✨',
    body: 'نزلنا {offerTitle} اليوم. افتح كارتك وشوف المنيو!',
    supports_image: true,
  },
  order_ready: {
    key: 'order_ready',
    label: 'الطلب جاهز للاستلام على البار',
    title: 'طلبك جاهز ☕',
    body: 'مشروبك مستنيك على البار الآن، بالهنا والشفا!',
    supports_image: false,
  },
};

export function resolveStampTemplateKey(stampsCount, stampsTarget = 10) {
  if (stampsCount >= stampsTarget) return 'reward_unlocked';
  if (stampsCount === Math.max(1, stampsTarget - 1)) return 'almost_there';
  return 'stamp_added';
}

export function renderNotificationTemplate(templateKey, variables = {}) {
  const tpl = NOTIFICATION_TEMPLATES[templateKey] || NOTIFICATION_TEMPLATES.general_offer;
  const merged = {
    remaining: '2',
    favoriteDrink: 'قهوتك المفضلة',
    discount: '25',
    offerTitle: 'مشروب الموسم الجديد',
    ...Object.fromEntries(
      Object.entries(variables).filter(([, v]) => v !== undefined && v !== null && v !== '')
    ),
  };

  let title = tpl.title;
  let body = tpl.body;
  for (const [k, v] of Object.entries(merged)) {
    const token = `{${k}}`;
    title = title.split(token).join(String(v));
    body = body.split(token).join(String(v));
  }
  return { title, body };
}

export function buildNotificationPayloads(templateKey, variables = {}, options = {}) {
  const rendered = renderNotificationTemplate(templateKey, variables);
  const title = (options.custom_title || '').trim() || rendered.title;
  const body = (options.custom_body || '').trim() || rendered.body;

  const frontendOrigin = (options.frontend_url || 'http://localhost:5173').replace(/\/+$/, '');
  const cardCode = options.card_code || null;
  let deepLinkPath = cardCode ? `/card/${encodeURIComponent(cardCode)}` : '/';
  if (options.offer_section && cardCode) {
    deepLinkPath += '#offers';
  }
  const deepLinkUrl = `${frontendOrigin}${deepLinkPath}`;

  const cafeName = options.cafe_name || 'قاف للقهوة المختصة';
  const iconUrl = options.icon_url || `${frontendOrigin}/cafe-logo-square.svg`;
  const imageUrl = options.image_url || null;

  return {
    template_key: templateKey,
    deep_link: deepLinkPath,
    web_push: {
      title,
      body,
      icon: iconUrl,
      badge: iconUrl,
      ...(imageUrl ? { image: imageUrl } : {}),
      dir: 'rtl',
      lang: 'ar',
      data: {
        url: deepLinkUrl,
        path: deepLinkPath,
        card_code: cardCode,
        template: templateKey,
      },
    },
    google_wallet: {
      header: title,
      body,
      messageType: 'TEXT_AND_NOTIFY',
      actionUri: {
        uri: deepLinkUrl,
        description: 'افتح كارت الولاء',
      },
    },
    apple_wallet: {
      aps: {
        alert: { title, body },
        sound: 'default',
      },
      changeMessage: body,
      relevantText: templateKey === 'near_cafe' ? body : title,
      deepLink: deepLinkUrl,
    },
    preview_payload: {
      app_name: cafeName,
      icon: iconUrl,
      image: imageUrl,
      timestamp: 'الآن',
      title,
      body,
      deep_link: deepLinkPath,
    },
  };
}
