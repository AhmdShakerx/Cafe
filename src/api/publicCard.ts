import { PosOrder, PosOrderItemModifiers, PublicCardPayload } from '../types';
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

export async function requestGoogleWalletPassUrl(cardCode: string): Promise<{
  configured: boolean;
  save_url?: string;
  message?: string;
}> {
  const cleanCode = encodeURIComponent(cardCode.trim());
  try {
    const res = await apiClient.post(`/cards/${cleanCode}/google-wallet`);
    const data = unwrapResource<Record<string, any>>(res.data) ?? {};
    const saveUrl = String(data?.save_url ?? data?.url ?? data?.google_wallet_url ?? '');
    return {
      configured: data?.configured !== false && Boolean(saveUrl),
      save_url: saveUrl || undefined,
      message: data?.message,
    };
  } catch (err: any) {
    if (err?.response?.status === 503) {
      return {
        configured: false,
        message:
          err.response?.data?.message ||
          'بطاقة Google Wallet قيد التجهيز حالياً. يمكنك استخدام رمز الـ QR المباشر.',
      };
    }
    throw err;
  }
}

export async function createPublicCardOrder(
  cardCode: string,
  payload: {
    items: Array<{
      menu_item_id: number | string;
      quantity: number;
      modifiers_json: PosOrderItemModifiers;
    }>;
    order_type: 'takeaway' | 'hall';
    payment_method: 'cash' | 'instapay' | 'wallet';
    payment_screenshot?: File | null;
    redeem_free_reward?: boolean;
    notes?: string | null;
  }
): Promise<PosOrder> {
  const cleanCode = encodeURIComponent(cardCode.trim());

  const formData = new FormData();
  formData.append('items', JSON.stringify(payload.items));
  formData.append('order_type', payload.order_type);
  formData.append('payment_method', payload.payment_method);
  formData.append('redeem_free_reward', payload.redeem_free_reward ? '1' : '0');
  if (payload.notes) {
    formData.append('notes', payload.notes);
  }
  if (payload.payment_screenshot) {
    formData.append('payment_screenshot', payload.payment_screenshot);
  }

  const res = await apiClient.post(`/cards/${cleanCode}/orders`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  if (res.status !== 200 && res.status !== 201) {
    throw new Error('لم يتم تأكيد إنشاء الطلب من الخادم.');
  }
  return unwrapResource<PosOrder>(res.data);
}

export async function fetchPublicCardActiveOrders(
  cardCode: string
): Promise<PosOrder[]> {
  const cleanCode = encodeURIComponent(cardCode.trim());
  const res = await apiClient.get(`/cards/${cleanCode}/orders/active`);
  return extractArray<PosOrder>(res.data);
}
