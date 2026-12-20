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
  };
  categories: MenuCategory[];
  menu_items: MenuItem[];
  offers: CafeOffer[];
}
