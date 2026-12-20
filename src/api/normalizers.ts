import {
  AdminDashboardData,
  AuthUser,
  CafeOffer,
  CafeSettings,
  CustomerCard,
  MenuCategory,
  MenuItem,
  PublicCardPayload,
  StampTransaction,
  UserRole,
} from '../types';
import { resolveMediaUrl } from './client';

type AnyRecord = Record<string, any>;

export function extractArray<T = AnyRecord>(raw: unknown, nestedKey?: string): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (raw && typeof raw === 'object') {
    const obj = raw as AnyRecord;
    if (nestedKey && Array.isArray(obj[nestedKey])) return obj[nestedKey] as T[];
    if (Array.isArray(obj.data)) return obj.data as T[];
    if (obj.data && typeof obj.data === 'object') {
      if (nestedKey && Array.isArray(obj.data[nestedKey])) {
        return obj.data[nestedKey] as T[];
      }
      if (Array.isArray(obj.data.data)) return obj.data.data as T[];
    }
    if (Array.isArray(obj.items)) return obj.items as T[];
  }
  return [];
}

export function normalizeUser(raw: AnyRecord): AuthUser {
  const rawRole = String(raw?.role ?? raw?.roles?.[0]?.name ?? 'barista').toLowerCase();
  const role: UserRole = rawRole === 'owner' || rawRole === 'admin' ? 'owner' : 'barista';
  return {
    id: raw?.id ?? '',
    name: raw?.name ?? '',
    email: raw?.email ?? '',
    role,
  };
}

export function normalizeTransaction(raw: AnyRecord): StampTransaction {
  const type = String(raw?.type ?? raw?.action ?? 'stamp').toLowerCase();
  return {
    id: raw?.id ?? `${raw?.created_at ?? ''}-${Math.random()}`,
    type,
    stamps_delta:
      typeof raw?.stamps_delta === 'number'
        ? raw.stamps_delta
        : type === 'redeem'
        ? -10
        : 1,
    stamps_after: raw?.stamps_after ?? raw?.balance_after,
    note: raw?.note ?? raw?.description ?? null,
    performed_by: raw?.performed_by?.name ?? raw?.performed_by ?? raw?.barista_name ?? null,
    created_at: raw?.created_at ?? '',
  };
}

export function normalizeCustomerCard(raw: AnyRecord): CustomerCard {
  const cardObj = raw?.card && typeof raw.card === 'object' ? { ...raw, ...raw.card } : raw;
  const stampsTarget = Number(cardObj?.stamps_target ?? cardObj?.target_stamps ?? 10) || 10;
  const stampsCount = Math.max(
    0,
    Number(cardObj?.stamps_count ?? cardObj?.current_stamps ?? cardObj?.stamps ?? 0)
  );
  const favItem = cardObj?.favorite_menu_item ?? cardObj?.favorite_item ?? cardObj?.favorite_drink;

  const rawFavIds: Array<number | string> = Array.isArray(cardObj?.favorite_item_ids)
    ? cardObj.favorite_item_ids
    : Array.isArray(cardObj?.favorites)
    ? cardObj.favorites.map((f: AnyRecord) => (typeof f === 'object' ? f.id : f))
    : cardObj?.favorite_menu_item_id || favItem?.id
    ? [cardObj?.favorite_menu_item_id ?? favItem?.id]
    : [];

  const txs = extractArray<AnyRecord>(
    cardObj?.transactions ?? cardObj?.recent_transactions ?? raw?.transactions
  ).map(normalizeTransaction);

  return {
    id: cardObj?.id ?? cardObj?.card_code ?? '',
    card_code: String(cardObj?.card_code ?? cardObj?.code ?? ''),
    name: String(cardObj?.name ?? cardObj?.customer_name ?? 'عميل الكافيه'),
    phone: String(cardObj?.phone ?? cardObj?.customer_phone ?? ''),
    email: cardObj?.email ?? null,
    stamps_count: stampsCount,
    stamps_target: stampsTarget,
    total_visits: Number(cardObj?.total_visits ?? cardObj?.visits_count ?? stampsCount),
    free_redeemed_count: Number(
      cardObj?.free_redeemed_count ?? cardObj?.rewards_redeemed ?? cardObj?.redeemed_count ?? 0
    ),
    can_redeem:
      typeof cardObj?.can_redeem === 'boolean'
        ? cardObj.can_redeem
        : stampsCount >= stampsTarget,
    status: cardObj?.status ?? (cardObj?.is_active === false ? 'suspended' : 'active'),
    tier: cardObj?.tier ?? null,
    favorite_menu_item_id: cardObj?.favorite_menu_item_id ?? favItem?.id ?? null,
    favorite_item_ids: rawFavIds,
    favorite_drink_name:
      cardObj?.favorite_drink_name ??
      (typeof favItem === 'object' ? favItem?.name ?? favItem?.name_ar : favItem) ??
      null,
    google_wallet_url: cardObj?.google_wallet_url ?? cardObj?.wallet_save_url ?? null,
    days_inactive:
      typeof cardObj?.days_inactive === 'number'
        ? cardObj.days_inactive
        : typeof cardObj?.inactive_days === 'number'
        ? cardObj.inactive_days
        : undefined,
    last_visit_at: cardObj?.last_visit_at ?? cardObj?.last_stamped_at ?? null,
    last_winback_sent_at: cardObj?.last_winback_sent_at ?? null,
    created_at: cardObj?.created_at,
    transactions: txs,
  };
}

export function normalizeCategory(raw: AnyRecord): MenuCategory {
  return {
    id: raw?.id ?? '',
    name: String(raw?.name ?? raw?.name_ar ?? ''),
    name_en: raw?.name_en ?? null,
    slug: raw?.slug,
    sort_order: Number(raw?.sort_order ?? raw?.order ?? 0),
    is_active: raw?.is_active !== undefined ? Boolean(raw.is_active) : true,
    items_count:
      typeof raw?.items_count === 'number'
        ? raw.items_count
        : typeof raw?.menu_items_count === 'number'
        ? raw.menu_items_count
        : undefined,
  };
}

export function normalizeMenuItem(raw: AnyRecord): MenuItem {
  const imagePath = raw?.image_url ?? raw?.image ?? raw?.photo_url ?? null;
  return {
    id: raw?.id ?? '',
    category_id: raw?.category_id ?? raw?.category?.id ?? '',
    category_name: raw?.category_name ?? raw?.category?.name ?? undefined,
    name: String(raw?.name ?? raw?.name_ar ?? ''),
    name_en: raw?.name_en ?? null,
    description: raw?.description ?? null,
    tasting_notes: raw?.tasting_notes ?? raw?.notes ?? null,
    price: Number(raw?.price ?? 0),
    calories:
      raw?.calories !== null && raw?.calories !== undefined
        ? Number(raw.calories)
        : null,
    image_url: resolveMediaUrl(imagePath),
    badge: raw?.badge ?? null,
    is_available:
      raw?.is_available !== undefined
        ? Boolean(raw.is_available)
        : raw?.available !== undefined
        ? Boolean(raw.available)
        : true,
    is_drink: raw?.is_drink !== undefined ? Boolean(raw.is_drink) : true,
    sizes: Array.isArray(raw?.sizes)
      ? raw.sizes.map((s: AnyRecord, idx: number) => ({
          id: String(s?.id ?? idx),
          label: String(s?.label ?? s?.name ?? ''),
          price_delta: Number(s?.price_delta ?? s?.extra_price ?? 0),
          calories: s?.calories ?? null,
        }))
      : undefined,
    favorites_count:
      typeof raw?.favorites_count === 'number' ? raw.favorites_count : undefined,
    orders_count:
      typeof raw?.orders_count === 'number' ? raw.orders_count : undefined,
  };
}

export function normalizeOffer(raw: AnyRecord): CafeOffer {
  return {
    id: raw?.id ?? '',
    title: String(raw?.title ?? raw?.name ?? ''),
    description: raw?.description ?? raw?.subtitle ?? null,
    badge: raw?.badge ?? raw?.tag ?? null,
    code: raw?.code ?? raw?.promo_code ?? null,
    discount_text: raw?.discount_text ?? null,
    valid_until: raw?.valid_until ?? raw?.expires_at ?? null,
    is_active: raw?.is_active !== undefined ? Boolean(raw.is_active) : true,
  };
}

export function normalizeSettings(raw: AnyRecord): CafeSettings {
  return {
    cafe_name: String(raw?.cafe_name ?? raw?.name ?? 'قاف للقهوة المختصة'),
    cafe_name_en: raw?.cafe_name_en ?? raw?.name_en ?? 'QAF Specialty Coffee',
    branch_name: raw?.branch_name ?? '',
    stamps_target: Number(raw?.stamps_target ?? 10) || 10,
    reward_title: String(
      raw?.reward_title ?? 'المشروب الـ 11 مجاناً (Free)'
    ),
    inactivity_days: Number(raw?.inactivity_days ?? 14) || 14,
    winback_default_message: String(
      raw?.winback_default_message ?? 'وحشتنا! قهوتك الجاية بخصم 25% عند زيارتك هذا الأسبوع ☕'
    ),
    google_wallet_enabled: Boolean(raw?.google_wallet_enabled ?? false),
    google_wallet_issuer_id: raw?.google_wallet_issuer_id ?? '',
    google_wallet_class_id: raw?.google_wallet_class_id ?? '',
    tax_enabled: Boolean(raw?.tax_enabled ?? false),
    tax_rate: Number(raw?.tax_rate ?? 14),
  };
}

export function normalizeDashboard(raw: AnyRecord): AdminDashboardData {
  const kpisObj = raw?.kpis ?? raw?.stats ?? raw ?? {};
  const peakHoursRaw = extractArray<AnyRecord>(
    raw?.peak_hours ?? raw?.charts?.peak_hours
  );
  const topItemsRaw = extractArray<AnyRecord>(
    raw?.top_items ?? raw?.popular_items ?? raw?.charts?.top_items
  );
  const recentTxRaw = extractArray<AnyRecord>(
    raw?.recent_transactions ?? raw?.latest_activity
  );

  return {
    kpis: {
      scans_today: Number(kpisObj?.scans_today ?? kpisObj?.stamps_today ?? 0),
      active_cards: Number(kpisObj?.active_cards ?? kpisObj?.active_customers ?? 0),
      free_redeemed_today: Number(
        kpisObj?.free_redeemed_today ?? kpisObj?.redeems_today ?? kpisObj?.rewards_redeemed ?? 0
      ),
      retention_rate: Number(kpisObj?.retention_rate ?? 0),
      total_customers: Number(kpisObj?.total_customers ?? kpisObj?.active_cards ?? 0),
      inactive_customers_count: Number(
        kpisObj?.inactive_customers_count ?? kpisObj?.inactive_count ?? 0
      ),
    },
    peak_hours: peakHoursRaw.map((p) => ({
      hour: String(p?.hour ?? p?.label ?? ''),
      scans: Number(p?.scans ?? p?.stamps ?? p?.count ?? 0),
      redeems: p?.redeems !== undefined ? Number(p.redeems) : undefined,
    })),
    top_items: topItemsRaw.map((t) => ({
      name: String(t?.name ?? t?.title ?? ''),
      favorites: Number(t?.favorites ?? t?.favorites_count ?? 0),
      scans: t?.scans !== undefined ? Number(t.scans) : Number(t?.orders_count ?? 0),
    })),
    recent_transactions: recentTxRaw.map((tx) => ({
      ...normalizeTransaction(tx),
      customer_name: tx?.customer_name ?? tx?.customer?.name,
      card_code: tx?.card_code ?? tx?.customer?.card_code,
    })),
  };
}

export function normalizePublicCardPayload(raw: AnyRecord): PublicCardPayload {
  const cardSource = raw?.card ?? raw?.customer ?? raw;
  const card = normalizeCustomerCard(cardSource);
  const cafeObj = raw?.cafe ?? raw?.settings ?? {};

  return {
    card,
    cafe: {
      name: String(cafeObj?.cafe_name ?? cafeObj?.name ?? 'قاف للقهوة المختصة'),
      branch_name: cafeObj?.branch_name ?? '',
      stamps_target: Number(cafeObj?.stamps_target ?? card.stamps_target ?? 10) || 10,
      reward_title: String(
        cafeObj?.reward_title ?? `المشروب الـ ${(card.stamps_target || 10) + 1} مجاناً`
      ),
      google_wallet_enabled:
        cafeObj?.google_wallet_enabled !== undefined
          ? Boolean(cafeObj.google_wallet_enabled)
          : true,
      tax_enabled: Boolean(cafeObj?.tax_enabled ?? false),
      tax_rate: Number(cafeObj?.tax_rate ?? 14),
      instapay_handle: cafeObj?.instapay_handle ?? 'qaf.coffee@instapay',
      wallet_number: cafeObj?.wallet_number ?? '01004829130',
    },
    categories: extractArray<AnyRecord>(raw?.categories).map(normalizeCategory),
    menu_items: extractArray<AnyRecord>(raw?.menu_items ?? raw?.menu ?? raw?.items).map(
      normalizeMenuItem
    ),
    offers: extractArray<AnyRecord>(raw?.offers ?? raw?.active_offers).map(normalizeOffer),
  };
}
