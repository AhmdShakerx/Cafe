<?php

namespace App\Support;

use InvalidArgumentException;

/**
 * Centralized warm specialty-coffeehouse push notification templates
 * for Web Push, Google Wallet pass updates, and Apple Wallet change messages.
 */
final class CafeNotificationTemplates
{
    public const STAMP_ADDED = 'stamp_added';
    public const ALMOST_THERE = 'almost_there';
    public const REWARD_UNLOCKED = 'reward_unlocked';
    public const FREE_DRINK_REDEEMED = 'free_drink_redeemed';
    public const WIN_BACK = 'win_back';
    public const NEAR_CAFE = 'near_cafe';
    public const GENERAL_OFFER = 'general_offer';
    public const ORDER_READY = 'order_ready';

    /**
     * All 7 curated Arabic RTL lock-screen templates.
     *
     * @return array<string, array{key: string, label: string, title: string, body: string, supports_image: bool}>
     */
    public static function all(): array
    {
        return [
            self::STAMP_ADDED => [
                'key' => self::STAMP_ADDED,
                'label' => 'إضافة ختم جديد (أختام 1–8)',
                'title' => 'قهوتك عليك وختمنا علينا ☕',
                'body' => 'أضفنا لك ختماً جديداً! باقي لك {remaining} مشروبات وتستمتع بمشروبك الـ 11 مجاناً.',
                'supports_image' => false,
            ],
            self::ALMOST_THERE => [
                'key' => self::ALMOST_THERE,
                'label' => 'باقي خطوة واحدة (وصل 9/10)',
                'title' => 'باقي خطوة واحدة ✨',
                'body' => 'كأس واحد كمان ومشروبك الجاي علينا هدية. مستنينك تنورنا!',
                'supports_image' => false,
            ],
            self::REWARD_UNLOCKED => [
                'key' => self::REWARD_UNLOCKED,
                'label' => 'فتح المشروب الـ 11 المجاني (10/10)',
                'title' => 'مبروك! مشروبك الجاي علينا 🤍',
                'body' => 'كملت الـ 10 أختام. ورّي الباريستا كارتك واستمتع بمشروبك المفضل مجاناً.',
                'supports_image' => false,
            ],
            self::FREE_DRINK_REDEEMED => [
                'key' => self::FREE_DRINK_REDEEMED,
                'label' => 'صرف المشروب المجاني',
                'title' => 'بالهنا والشفا ☕',
                'body' => 'يا رب يكون عجبك! بدأنا معاك كارت جديد، وأول ختم في انتظارك.',
                'supports_image' => false,
            ],
            self::WIN_BACK => [
                'key' => self::WIN_BACK,
                'label' => 'استرجاع العميل بعد غياب 14 يوماً',
                'title' => 'وحشتنا قهوتنا سوا 🤍',
                'body' => 'بقالك شوية مجيتش.. {favoriteDrink} بتاعتك مستنياك النهاردة بخصم {discount}%!',
                'supports_image' => true,
            ],
            self::NEAR_CAFE => [
                'key' => self::NEAR_CAFE,
                'label' => 'تنبيه القرب من الكافيه (Geofence 100m)',
                'title' => 'ريحتها وصلتك؟ ☕',
                'body' => 'إحنا جنبك بـ دقيقتين! عدي علينا وخد لك فنجان يظبط يومك.',
                'supports_image' => false,
            ],
            self::GENERAL_OFFER => [
                'key' => self::GENERAL_OFFER,
                'label' => 'عرض جديد أو مشروب موسمي',
                'title' => 'حاجة جديدة هتدوقها ✨',
                'body' => 'نزلنا {offerTitle} اليوم. افتح كارتك وشوف المنيو!',
                'supports_image' => true,
            ],
            self::ORDER_READY => [
                'key' => self::ORDER_READY,
                'label' => 'الطلب جاهز للاستلام على البار',
                'title' => 'طلبك جاهز ☕',
                'body' => 'مشروبك مستنيك على البار الآن، بالهنا والشفا!',
                'supports_image' => false,
            ],
        ];
    }

    /**
     * Resolve the appropriate stamp template based on current stamps vs target.
     */
    public static function resolveStampTemplateKey(int $stampsCount, int $stampsTarget = 10): string
    {
        if ($stampsCount >= $stampsTarget) {
            return self::REWARD_UNLOCKED;
        }
        if ($stampsCount === max(1, $stampsTarget - 1)) {
            return self::ALMOST_THERE;
        }
        return self::STAMP_ADDED;
    }

    /**
     * Interpolate dynamic placeholders ({remaining}, {favoriteDrink}, {discount}, {offerTitle}).
     *
     * @param array<string, scalar|null> $variables
     * @return array{title: string, body: string}
     */
    public static function render(string $templateKey, array $variables = []): array
    {
        $templates = self::all();
        if (!isset($templates[$templateKey])) {
            throw new InvalidArgumentException("Unknown notification template: {$templateKey}");
        }

        $defaults = [
            'remaining' => '2',
            'favoriteDrink' => 'قهوتك المفضلة',
            'discount' => '25',
            'offerTitle' => 'مشروب الموسم الجديد',
        ];

        $merged = array_merge($defaults, array_filter($variables, static fn ($v) => $v !== null && $v !== ''));
        $title = $templates[$templateKey]['title'];
        $body = $templates[$templateKey]['body'];

        foreach ($merged as $key => $value) {
            $placeholder = '{' . $key . '}';
            $title = str_replace($placeholder, (string) $value, $title);
            $body = str_replace($placeholder, (string) $value, $body);
        }

        return [
            'title' => $title,
            'body' => $body,
        ];
    }

    /**
     * Build unified payloads for Web Push, Google Wallet, Apple Wallet, and Admin iPhone Lock Screen Preview.
     *
     * @param array<string, scalar|null> $variables
     * @param array{
     *   card_code?: string|null,
     *   cafe_name?: string|null,
     *   frontend_url?: string|null,
     *   icon_url?: string|null,
     *   image_url?: string|null,
     *   custom_title?: string|null,
     *   custom_body?: string|null,
     *   offer_section?: bool
     * } $options
     * @return array<string, mixed>
     */
    public static function buildPayloads(string $templateKey, array $variables = [], array $options = []): array
    {
        $rendered = self::render($templateKey, $variables);
        $title = trim((string) ($options['custom_title'] ?? '')) ?: $rendered['title'];
        $body = trim((string) ($options['custom_body'] ?? '')) ?: $rendered['body'];

        $frontendUrl = rtrim((string) ($options['frontend_url'] ?? config('app.frontend_url', 'http://localhost:5173')), '/');
        $cardCode = $options['card_code'] ?? null;
        $deepLinkPath = $cardCode ? '/card/' . rawurlencode((string) $cardCode) : '/';
        if (!empty($options['offer_section']) && $cardCode) {
            $deepLinkPath .= '#offers';
        }
        $deepLinkUrl = $frontendUrl . $deepLinkPath;

        $cafeName = (string) ($options['cafe_name'] ?? 'قاف للقهوة المختصة');
        $iconUrl = (string) ($options['icon_url'] ?? ($frontendUrl . '/cafe-logo-square.svg'));
        $imageUrl = $options['image_url'] ?? null;

        return [
            'template_key' => $templateKey,
            'deep_link' => $deepLinkPath,
            'web_push' => array_filter([
                'title' => $title,
                'body' => $body,
                'icon' => $iconUrl,
                'badge' => $iconUrl,
                'image' => $imageUrl,
                'dir' => 'rtl',
                'lang' => 'ar',
                'data' => [
                    'url' => $deepLinkUrl,
                    'path' => $deepLinkPath,
                    'card_code' => $cardCode,
                    'template' => $templateKey,
                ],
            ], static fn ($v) => $v !== null),
            'google_wallet' => [
                'header' => $title,
                'body' => $body,
                'messageType' => 'TEXT_AND_NOTIFY',
                'actionUri' => [
                    'uri' => $deepLinkUrl,
                    'description' => 'افتح كارت الولاء',
                ],
            ],
            'apple_wallet' => [
                'aps' => [
                    'alert' => [
                        'title' => $title,
                        'body' => $body,
                    ],
                    'sound' => 'default',
                ],
                'changeMessage' => $body,
                'relevantText' => $templateKey === self::NEAR_CAFE ? $body : $title,
                'deepLink' => $deepLinkUrl,
            ],
            'preview_payload' => [
                'app_name' => $cafeName,
                'icon' => $iconUrl,
                'image' => $imageUrl,
                'timestamp' => 'الآن',
                'title' => $title,
                'body' => $body,
                'deep_link' => $deepLinkPath,
            ],
        ];
    }
}
