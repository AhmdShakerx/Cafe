import {
  AdminSalesReport,
  CustomerCard,
  MenuCategory,
  MenuItem,
  PosCreateOrderPayload,
  PosOrder,
} from '../types';
import { apiClient, unwrapResource } from './client';
import {
  extractArray,
  normalizeCategory,
  normalizeCustomerCard,
  normalizeMenuItem,
} from './normalizers';

export async function fetchBaristaMenu(): Promise<{
  categories: MenuCategory[];
  menu_items: MenuItem[];
  tax_enabled: boolean;
  tax_rate: number;
}> {
  const res = await apiClient.get('/barista/menu');
  const raw = unwrapResource<Record<string, any>>(res.data);
  return {
    categories: extractArray(raw?.categories).map(normalizeCategory),
    menu_items: extractArray(raw?.menu_items ?? raw?.items).map(normalizeMenuItem),
    tax_enabled: Boolean(raw?.tax_enabled ?? false),
    tax_rate: Number(raw?.tax_rate ?? 14),
  };
}

export async function createBaristaOrder(
  payload: PosCreateOrderPayload
): Promise<{
  order: PosOrder;
  customer: CustomerCard | null;
}> {
  const res = await apiClient.post('/barista/orders', payload);
  const order = unwrapResource<PosOrder>(res.data);
  const customer = res.data?.customer
    ? normalizeCustomerCard(res.data.customer)
    : null;
  return { order, customer };
}

export async function fetchAdminSales(
  range: 'today' | '7d' | '30d' | 'all' = 'today'
): Promise<AdminSalesReport> {
  const res = await apiClient.get('/admin/sales', { params: { range } });
  return unwrapResource<AdminSalesReport>(res.data);
}

export async function refundAdminOrder(
  orderId: number | string,
  payload: { action: 'refunded' | 'cancelled'; reason: string }
): Promise<PosOrder> {
  const res = await apiClient.post(`/admin/orders/${orderId}/refund`, payload);
  return unwrapResource<PosOrder>(res.data);
}

// Barista Incoming Queue Endpoints
export async function fetchIncomingBaristaOrders(): Promise<PosOrder[]> {
  const res = await apiClient.get('/barista/orders/incoming');
  return extractArray<PosOrder>(res.data);
}

export async function updateBaristaOrderStatus(
  orderId: number | string,
  payload: { status: 'preparing' | 'ready' | 'cancelled'; reason?: string }
): Promise<{
  order: PosOrder;
  preview_payload?: any;
}> {
  const res = await apiClient.patch(`/barista/orders/${orderId}/status`, payload);
  return {
    order: unwrapResource<PosOrder>(res.data),
    preview_payload: res.data?.preview_payload,
  };
}

export async function checkoutBaristaQueuedOrder(
  orderId: number | string,
  payload: {
    payment_method: 'cash' | 'card' | 'instapay' | 'wallet';
    discount_code?: string | null;
    discount_amount?: number;
  }
): Promise<{
  order: PosOrder;
  customer: CustomerCard | null;
}> {
  const res = await apiClient.post(`/barista/orders/${orderId}/checkout`, payload);
  return {
    order: unwrapResource<PosOrder>(res.data),
    customer: res.data?.customer
      ? normalizeCustomerCard(res.data.customer)
      : null,
  };
}
