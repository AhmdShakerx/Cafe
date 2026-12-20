export type CafeNotificationTemplateKey =
  | 'stamp_added'
  | 'almost_there'
  | 'reward_unlocked'
  | 'free_drink_redeemed'
  | 'win_back'
  | 'near_cafe'
  | 'general_offer';

export interface NotificationPreviewPayload {
  app_name: string;
  icon: string;
  image?: string | null;
  timestamp: string;
  title: string;
  body: string;
  deep_link: string;
}

export interface CafeTemplateDefinition {
  key: CafeNotificationTemplateKey;
  label: string;
  title: string;
  body: string;
  supports_image: boolean;
}

export const CAFE_NOTIFICATION_TEMPLATES: Record<
  CafeNotificationTemplateKey,
  CafeTemplateDefinition
> = {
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
    label: 'تنبيه القرب من الكافيه (100m)',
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
};

export function interpolateTemplate(
  templateKey: CafeNotificationTemplateKey,
  variables: {
    remaining?: number | string;
    favoriteDrink?: string;
    discount?: number | string;
    offerTitle?: string;
  } = {}
): { title: string; body: string } {
  const tpl = CAFE_NOTIFICATION_TEMPLATES[templateKey];
  const merged: Record<string, string> = {
    remaining: String(variables.remaining ?? 2),
    favoriteDrink: variables.favoriteDrink?.trim() || 'قهوتك المفضلة',
    discount: String(variables.discount ?? 25),
    offerTitle: variables.offerTitle?.trim() || 'مشروب الموسم الجديد',
  };

  let title = tpl.title;
  let body = tpl.body;
  for (const [k, v] of Object.entries(merged)) {
    const token = `{${k}}`;
    title = title.split(token).join(v);
    body = body.split(token).join(v);
  }
  return { title, body };
}

export function buildClientPreviewPayload(params: {
  templateKey: CafeNotificationTemplateKey;
  title?: string;
  body?: string;
  cardCode?: string;
  cafeName?: string;
  image?: string | null;
  offerSection?: boolean;
}): NotificationPreviewPayload {
  const fallback = interpolateTemplate(params.templateKey);
  const deepLink = params.cardCode
    ? `/card/${params.cardCode}${params.offerSection ? '#offers' : ''}`
    : '/card/{cardCode}';

  return {
    app_name: params.cafeName || 'قاف للقهوة المختصة',
    icon: '/cafe-logo-square.svg',
    image: params.image ?? null,
    timestamp: 'الآن',
    title: params.title?.trim() || fallback.title,
    body: params.body?.trim() || fallback.body,
    deep_link: deepLink,
  };
}
