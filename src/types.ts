export type UserRole = 'owner' | 'barista';

export interface AuthUser {
  id: number | string;
  name: string;
  email: string;
  role: UserRole;
}

export interface AuthLoginResponse {
  token: string;
  user: AuthUser;
}

export interface MenuCategory {
  id: number | string;
  name: string;
  name_en?: string | null;
  slug?: string;
  sort_order: number;
  is_active: boolean;
  items_count?: number;
}

export interface MenuSizeOption {
  id: string;
  label: string;
  price_delta: number;
  calories?: number | null;
}

export interface MenuItem {
  id: number | string;
  category_id: number | string;
  category_name?: string;
  name: string;
  name_en?: string | null;
  description?: string | null;
  tasting_notes?: string | null;
  price: number;
  calories?: number | null;
  image_url?: string | null;
  badge?: string | null;
  is_available: boolean;
  is_drink: boolean;
  sizes?: MenuSizeOption[];
  favorites_count?: number;
  orders_count?: number;
}

export interface StampTransaction {
  id: number | string;
  type: 'stamp' | 'redeem' | string;
  stamps_delta: number;
  stamps_after?: number;
  note?: string | null;
  performed_by?: string | null;
  created_at: string;
}

export interface CustomerCard {
  id: number | string;
  card_code: string;
  name: string;
  phone: string;
  email?: string | null;
  stamps_count: number;
  stamps_target: number;
  total_visits: number;
  free_redeemed_count: number;
  can_redeem: boolean;
  status: 'active' | 'inactive' | 'suspended' | string;
  tier?: string | null;
  favorite_menu_item_id?: number | string | null;
  favorite_item_ids?: Array<number | string>;
  favorite_drink_name?: string | null;
  google_wallet_url?: string | null;
  days_inactive?: number;
  last_visit_at?: string | null;
  last_winback_sent_at?: string | null;
  created_at?: string;
  transactions?: StampTransaction[];
}

export interface CafeOffer {
  id: number | string;
  title: string;
  description?: string | null;
  badge?: string | null;
  code?: string | null;
  discount_text?: string | null;
  valid_until?: string | null;
  is_active: boolean;
}

export interface CafeSettings {
  cafe_name: string;
  cafe_name_en?: string;
  branch_name?: string;
  stamps_target: number;
  reward_title: string;
  inactivity_days: number;
  winback_default_message: string;
  google_wallet_enabled: boolean;
  google_wallet_issuer_id?: string;
  google_wallet_class_id?: string;
  tax_enabled: boolean;
  tax_rate: number;
  instapay_handle?: string;
  wallet_number?: string;
}

export interface DashboardPeakHourPoint {
  hour: string;
  scans: number;
  redeems?: number;
}

export interface DashboardTopItemPoint {
  name: string;
  favorites: number;
  scans?: number;
}

export interface AdminDashboardData {
  kpis: {
    scans_today: number;
    active_cards: number;
    free_redeemed_today: number;
    retention_rate: number;
    total_customers: number;
    inactive_customers_count: number;
  };
  peak_hours: DashboardPeakHourPoint[];
  top_items: DashboardTopItemPoint[];
  recent_transactions: Array<
    StampTransaction & {
      customer_name?: string;
      card_code?: string;
    }
  >;
}

export interface PublicCardPayload {
  card: CustomerCard;
  cafe: {
    name: string;
    branch_name?: string;
    stamps_target: number;
    reward_title: string;
    google_wallet_enabled: boolean;
    tax_enabled?: boolean;
    tax_rate?: number;
    instapay_handle?: string;
    wallet_number?: string;
  };
  categories: MenuCategory[];
  menu_items: MenuItem[];
  offers: CafeOffer[];
}

export type PosOrderType = 'takeaway' | 'hall' | 'dine_in' | 'pickup' | 'table';
export type PosPaymentMethod = 'cash' | 'card' | 'instapay' | 'wallet';
export type PosOrderSource = 'barista_pos' | 'client_card';
export type PosOrderStatus =
  | 'open'
  | 'pending_barista'
  | 'preparing'
  | 'ready'
  | 'paid'
  | 'completed'
  | 'refunded'
  | 'cancelled';

export interface PosOrderItemModifiers {
  size?: string | null;
  milk?: string | null;
  sugar?: string | null;
  extra_shot?: boolean;
  notes?: string | null;
}

export interface PosOrderItem {
  id: number | string;
  menu_item_id: number | string | null;
  name: string;
  unit_price: number;
  quantity: number;
  modifiers: PosOrderItemModifiers;
  modifiers_extra: number;
  is_free_reward: boolean;
  line_total: number;
}

export interface PosOrder {
  id: number | string;
  invoice_number: string;
  order_number?: string;
  source?: PosOrderSource;
  cafe_name: string;
  branch_name?: string;
  customer_id?: number | string | null;
  card_code?: string | null;
  customer_name?: string | null;
  customer_stamps_count?: number | null;
  customer_stamps_target?: number | null;
  barista_name: string;
  order_type: PosOrderType;
  table_number?: string | null;
  table_label?: string | null;
  client_pickup_note?: string | null;
  accepted_at?: string | null;
  ready_at?: string | null;
  subtotal: number;
  discount_code?: string | null;
  discount_amount: number;
  service_amount: number;
  tax_amount: number;
  total: number;
  payment_method: PosPaymentMethod;
  payment_proof_url?: string | null;
  status: PosOrderStatus;
  refund_reason?: string | null;
  refunded_at?: string | null;
  refunded_by?: string | null;
  free_reward_applied: boolean;
  stamps_before?: number | null;
  stamps_after?: number | null;
  stamps_target?: number | null;
  created_at: string;
  items: PosOrderItem[];
}

export interface PosCreateOrderItemInput {
  menu_item_id: number | string;
  quantity: number;
  size_label?: string | null;
  size_price_delta?: number;
  milk?: string | null;
  sugar?: string | null;
  extra_shot?: boolean;
  notes?: string | null;
}

export interface PosCreateOrderPayload {
  card_code?: string | null;
  order_type: PosOrderType;
  table_number?: string | null;
  items: PosCreateOrderItemInput[];
  discount_code?: string | null;
  discount_amount?: number;
  payment_method: PosPaymentMethod;
  apply_free_reward?: boolean;
}

export interface PaymentMethodSplit {
  method: PosPaymentMethod;
  count: number;
  amount: number;
  percentage: number;
}

export interface AdminSalesReport {
  range: string;
  summary: {
    daily_revenue: number;
    refunded_total: number;
    order_count: number;
    refunded_count: number;
    average_order_value: number;
    redeemed_free_drinks: number;
    tax_collected: number;
    service_collected: number;
    discounts_total: number;
  };
  payment_split: PaymentMethodSplit[];
  orders: PosOrder[];
}
