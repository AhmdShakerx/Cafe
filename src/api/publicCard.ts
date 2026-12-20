import { PublicCardPayload } from '../types';
import { apiClient, unwrapResource } from './client';
import {
  extractArray,
  normalizeCategory,
  normalizeMenuItem,
  normalizeOffer,
  normalizePublicCardPayload,
} from './normalizers';

export async function fetchPublicCardPage(cardCode: string): Promise<PublicCardPayload> {
  const cleanCode = encodeURIComponent(cardCode.trim());
  const res = await apiClient.get(`/cards/${cleanCode}`);
  const payload = normalizePublicCardPayload(unwrapResource(res.data));

  // If the Laravel endpoint separates `/cards/:cardCode` and `/menu`, fetch `/menu` automatically
  if (payload.menu_items.length === 0) {
    try {
      const menuRes = await apiClient.get('/menu');
      const rawMenu = unwrapResource<Record<string, any>>(menuRes.data);
      const categories = extractArray(rawMenu?.categories ?? menuRes.data?.categories).map(
        normalizeCategory
      );
      const items = extractArray(
        rawMenu?.menu_items ?? rawMenu?.items ?? menuRes.data,
        'menu_items'
      ).map(normalizeMenuItem);
      const offers = extractArray(rawMenu?.offers).map(normalizeOffer);

      if (categories.length > 0 && payload.categories.length === 0) {
        payload.categories = categories;
      }
      if (items.length > 0) {
        payload.menu_items = items;
      }
      if (offers.length > 0 && payload.offers.length === 0) {
        payload.offers = offers;
      }
    } catch {
      // If `/menu` is not separate or empty, return `payload` as-is
    }
  }

  return payload;
}

export async function togglePublicCardFavorite(
  cardCode: string,
  menuItemId: number | string
): Promise<{
  is_favorite?: boolean;
  favorite_menu_item_id?: number | string | null;
  favorite_item_ids?: Array<number | string>;
}> {
  const cleanCode = encodeURIComponent(cardCode.trim());
  const res = await apiClient.patch(`/cards/${cleanCode}/favorite`, {
    menu_item_id: menuItemId,
  });
  return unwrapResource(res.data) ?? {};
}

export async function requestGoogleWalletPassUrl(cardCode: string): Promise<string> {
  const cleanCode = encodeURIComponent(cardCode.trim());
  try {
    const res = await apiClient.post(`/cards/${cleanCode}/google-wallet`);
    const data = unwrapResource<Record<string, any>>(res.data);
    return String(data?.save_url ?? data?.url ?? data?.google_wallet_url ?? '');
  } catch {
    const res = await apiClient.get(`/cards/${cleanCode}/google-wallet`);
    const data = unwrapResource<Record<string, any>>(res.data);
    return String(data?.save_url ?? data?.url ?? data?.google_wallet_url ?? '');
  }
}
