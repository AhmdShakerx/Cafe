import { CustomerCard } from '../types';
import { apiClient, unwrapResource } from './client';
import { normalizeCustomerCard } from './normalizers';

/**
 * Extract clean `card_code` whether the scanned QR string is:
 * - A full card URL: `${origin}/card/QAF-8842`
 * - Or a direct code: `QAF-8842`
 */
export function extractCardCodeFromQr(rawValue: string): string {
  const trimmed = rawValue.trim();
  if (!trimmed) return '';
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const url = new URL(trimmed);
      const match = url.pathname.match(/\/card\/([^/?#]+)/i);
      if (match?.[1]) return decodeURIComponent(match[1]);
      const segments = url.pathname.split('/').filter(Boolean);
      if (segments.length > 0) {
        return decodeURIComponent(segments[segments.length - 1]);
      }
    }
  } catch {
    // Fallback to regex extraction below
  }
  const pathMatch = trimmed.match(/\/card\/([^/?#\s]+)/i);
  if (pathMatch?.[1]) return decodeURIComponent(pathMatch[1]);
  return trimmed;
}

export async function fetchBaristaCard(cardCode: string): Promise<CustomerCard> {
  const cleanCode = encodeURIComponent(cardCode.trim());
  const res = await apiClient.get(`/barista/cards/${cleanCode}`);
  return normalizeCustomerCard(unwrapResource(res.data));
}

export async function addBaristaStamp(
  cardCode: string,
  note?: string
): Promise<CustomerCard> {
  const cleanCode = encodeURIComponent(cardCode.trim());
  const res = await apiClient.post(`/barista/cards/${cleanCode}/stamp`, {
    note,
  });
  return normalizeCustomerCard(unwrapResource(res.data));
}

export async function redeemBaristaFreeDrink(
  cardCode: string,
  note?: string
): Promise<CustomerCard> {
  const cleanCode = encodeURIComponent(cardCode.trim());
  const res = await apiClient.post(`/barista/cards/${cleanCode}/redeem`, {
    note,
  });
  return normalizeCustomerCard(unwrapResource(res.data));
}
