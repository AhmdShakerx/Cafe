import {
  AdminDashboardData,
  CafeOffer,
  CafeSettings,
  CustomerCard,
  MenuCategory,
  MenuItem,
} from '../types';
import { apiClient, unwrapResource } from './client';
import {
  extractArray,
  normalizeCategory,
  normalizeCustomerCard,
  normalizeDashboard,
  normalizeMenuItem,
  normalizeOffer,
  normalizeSettings,
} from './normalizers';

// 1. Overview Dashboard
export async function fetchAdminDashboard(): Promise<AdminDashboardData> {
  const res = await apiClient.get('/admin/dashboard');
  return normalizeDashboard(unwrapResource(res.data));
}

// 2. Customers & QR Manager
export async function fetchAdminCustomers(params?: {
  search?: string;
  status?: string;
}): Promise<CustomerCard[]> {
  const res = await apiClient.get('/admin/customers', { params });
  return extractArray(res.data, 'customers').map(normalizeCustomerCard);
}

export async function createAdminCustomer(payload: {
  name: string;
  phone: string;
  email?: string;
}): Promise<CustomerCard> {
  const res = await apiClient.post('/admin/customers', payload);
  return normalizeCustomerCard(unwrapResource(res.data));
}

export async function updateAdminCustomerStatus(
  customerId: number | string,
  status: 'active' | 'suspended'
): Promise<CustomerCard> {
  const res = await apiClient.patch(`/admin/customers/${customerId}`, { status });
  return normalizeCustomerCard(unwrapResource(res.data));
}

// 3. Inactive Win-Back Engine
export async function fetchInactiveCustomers(days?: number): Promise<CustomerCard[]> {
  const res = await apiClient.get('/admin/customers/inactive', {
    params: days ? { days } : undefined,
  });
  return extractArray(res.data, 'customers').map(normalizeCustomerCard);
}

export async function sendSingleWinBack(
  customerId: number | string,
  payload?: {
    title?: string;
    message?: string;
    discount?: number;
    image_url?: string | null;
  }
): Promise<{ preview_payload?: any }> {
  const res = await apiClient.post(`/admin/customers/${customerId}/winback`, payload || {});
  return res.data;
}

export async function sendBulkWinBack(
  customerIds: Array<number | string>,
  payload?: {
    title?: string;
    message?: string;
    discount?: number;
    image_url?: string | null;
  }
): Promise<{ sent_count?: number; preview_payload?: any }> {
  const res = await apiClient.post('/admin/customers/inactive/winback', {
    customer_ids: customerIds,
    ...(payload || {}),
  });
  return res.data;
}

export async function sendBroadcastNotification(payload: {
  template_key: string;
  offer_title?: string;
  title?: string;
  body?: string;
  image_url?: string | null;
}): Promise<{ sent_count?: number; preview_payload?: any }> {
  const res = await apiClient.post('/admin/notifications/broadcast', payload);
  return res.data;
}

export interface PushPlatformStats {
  sent: number;
  failed: number;
  expired_cleaned: number;
}

export interface PushDeliveryStats {
  configured: boolean;
  total_targeted: number;
  sent: number;
  failed: number;
  expired_cleaned: number;
  by_platform: {
    android: PushPlatformStats;
    ios: PushPlatformStats;
    desktop: PushPlatformStats;
    unknown: PushPlatformStats;
  };
}

export interface ManualPushResponse {
  message: string;
  target: 'customer' | 'inactive' | 'all';
  customers_matched: number;
  delivery: PushDeliveryStats;
}

export async function sendAdminManualPush(payload: {
  target: 'customer' | 'inactive' | 'all';
  customer_id?: number | string;
  card_code?: string;
  inactive_days?: number;
  title: string;
  body: string;
  url?: string;
  image?: string | null;
}): Promise<ManualPushResponse> {
  const res = await apiClient.post('/admin/notifications/send', payload);
  return res.data;
}

// 4. Categories CRUD
export async function fetchAdminCategories(): Promise<MenuCategory[]> {
  const res = await apiClient.get('/admin/categories');
  return extractArray(res.data, 'categories').map(normalizeCategory);
}

export async function createAdminCategory(payload: {
  name: string;
  name_en?: string;
  sort_order?: number;
  is_active?: boolean;
}): Promise<MenuCategory> {
  const res = await apiClient.post('/admin/categories', payload);
  return normalizeCategory(unwrapResource(res.data));
}

export async function updateAdminCategory(
  id: number | string,
  payload: {
    name: string;
    name_en?: string;
    sort_order?: number;
    is_active?: boolean;
  }
): Promise<MenuCategory> {
  const res = await apiClient.put(`/admin/categories/${id}`, payload);
  return normalizeCategory(unwrapResource(res.data));
}

export async function deleteAdminCategory(id: number | string): Promise<void> {
  await apiClient.delete(`/admin/categories/${id}`);
}

// 5. Menu Items CRUD + Availability Toggle + Multipart Image Upload
export async function fetchAdminMenuItems(): Promise<MenuItem[]> {
  const res = await apiClient.get('/admin/menu-items');
  return extractArray(res.data, 'menu_items').map(normalizeMenuItem);
}

export async function createAdminMenuItem(formData: FormData): Promise<MenuItem> {
  const res = await apiClient.post('/admin/menu-items', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return normalizeMenuItem(unwrapResource(res.data));
}

export async function updateAdminMenuItem(
  id: number | string,
  formData: FormData
): Promise<MenuItem> {
  // Laravel multipart PUT best practice: POST with _method=PUT
  if (!formData.has('_method')) {
    formData.append('_method', 'PUT');
  }
  const res = await apiClient.post(`/admin/menu-items/${id}`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return normalizeMenuItem(unwrapResource(res.data));
}

export async function toggleAdminMenuItemAvailability(
  id: number | string,
  isAvailable: boolean
): Promise<MenuItem> {
  const res = await apiClient.patch(`/admin/menu-items/${id}/availability`, {
    is_available: isAvailable,
  });
  return normalizeMenuItem(unwrapResource(res.data));
}

export async function deleteAdminMenuItem(id: number | string): Promise<void> {
  await apiClient.delete(`/admin/menu-items/${id}`);
}

// 6. Offers CRUD & Café Settings
export async function fetchAdminOffers(): Promise<CafeOffer[]> {
  const res = await apiClient.get('/admin/offers');
  return extractArray(res.data, 'offers').map(normalizeOffer);
}

export async function createAdminOffer(payload: {
  title: string;
  description?: string;
  badge?: string;
  code?: string;
  valid_until?: string;
  is_active?: boolean;
}): Promise<CafeOffer> {
  const res = await apiClient.post('/admin/offers', payload);
  return normalizeOffer(unwrapResource(res.data));
}

export async function updateAdminOffer(
  id: number | string,
  payload: Partial<CafeOffer>
): Promise<CafeOffer> {
  const res = await apiClient.put(`/admin/offers/${id}`, payload);
  return normalizeOffer(unwrapResource(res.data));
}

export async function deleteAdminOffer(id: number | string): Promise<void> {
  await apiClient.delete(`/admin/offers/${id}`);
}

export async function fetchCafeSettings(): Promise<CafeSettings> {
  const res = await apiClient.get('/admin/settings');
  return normalizeSettings(unwrapResource(res.data));
}

export async function updateCafeSettings(
  payload: Partial<CafeSettings>
): Promise<CafeSettings> {
  const res = await apiClient.put('/admin/settings', payload);
  return normalizeSettings(unwrapResource(res.data));
}
