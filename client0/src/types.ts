// ----------------- Каталог / позиции -----------------

export type ItemPhoto = {
  id: number;
  path: string;
  is_main: boolean;
  type?: 'CARD' | 'DETAIL';
  position?: number | null;
};

export type Section = { id: number; name: string };
export type Category = { id: number; name: string; section_id: number };
export type Subcategory = { id: number; name: string; category_id: number };

// FE-статусы вещи, допускаем любые строки (бэкенд может вернуть любое)
export type ItemStatusFE = 'draft' | 'published' | 'moderation' | 'archived' | (string & {});

export type Item = {
  id: number;
  owner_id?: number;

  title: string;
  description?: string | null;
  address?: string;

  price_hour?: number | null;
  price_day?: number | null;
  price_month?: number | null;

  condition?: 'new' | 'used';
  deposit?: boolean;

  tags?: string[] | null;
  brand?: string | null;
  serial_number?: string | null;
  equipment_list?: string[] | null;

  // на бэке: damage_description
  damage_description?: string | null;

  photos?: ItemPhoto[] | null;

  status?: ItemStatusFE;

  // любой произвольный payload не ломает UI
  [key: string]: any;
};

export type GeocodeResult = {
  address: string;
  latitude: number;
  longitude: number;
  city?: string | null;
  [key: string]: any;
};

// ----------------- Сделки -----------------

export type DealStatus =
  | 'requested'
  | 'await_owner_decision'
  | 'kyc_required'
  | 'contract_drafted'
  | 'waiting_signature'
  | 'pre_handover'
  | 'in_rent'
  | 'amendment_pending'
  | 'amendment_waiting_signature'
  | 'waiting_return'
  | 'return_check'
  | 'completed'
  | 'cancelled_before_sign'
  | 'cancelled_after_sign'
  | 'dispute_opened'
  | 'negotiation_in_progress'
  | (string & {});

export type DealPriceOfferStatus = 'pending' | 'accepted' | 'rejected' | (string & {});

export type DealPriceOfferRole = 'owner' | 'renter' | (string & {});

export type DealPriceOfferCreate = {
  proposed_price_total: number;
  comment?: string | null;
};

export type DealPriceOffer = {
  id: number;
  deal_id: number;
  proposed_price_total: number;
  currency: string;
  created_by_role: DealPriceOfferRole;
  status: DealPriceOfferStatus;
  comment?: string | null;
  created_at: string;
};

export type SignMethod = 'manual' | 'edo';

export type Deal = {
  id: number;

  owner_id: number;
  renter_id: number;

  item_id: number;
  item_title?: string | null;
  item?: Item | null;

  status: DealStatus | string;

  // даты
  start_at?: string | null;
  end_at?: string | null;

  // финансы
  price_total?: number | null;

  // тех данные
  chat_id?: number | null; // теперь строго number|null, без string
  created_at?: string | null;
  updated_at?: string | null;
  last_action_at?: string | null;

  // подписания
  sign_method?: SignMethod | string | null;

  owner?: UserProfile | null;
  renter?: UserProfile | null;

  [key: string]: any;
};

export type DealListItem = Deal;

export type DealListResponse = {
  total: number;
  items: DealListItem[];
};

// ----------------- Settlement -----------------

export type SettlementStep = {
  key: string; // "requested", "signing", ...
  label: string;
  active: boolean; // текущий шаг (в backend — active)
  done: boolean; // завершён ли шаг
};

export type SettlementActionVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

export type SettlementAction = {
  key: string;
  label: string;
  variant?: SettlementActionVariant;

  [key: string]: any;
};

export type SettlementSummary = {
  status?: string;
  item_id?: number;
  chat_id?: number | null;

  period?: {
    start_at?: string | null;
    end_at?: string | null;
    agreed_start_at?: string | null;
    agreed_end_at?: string | null;
  };

  price?: {
    total?: number | null;
    currency?: string | null;
    basis?: string | null;
    breakdown?: Record<string, any>;
  };

  signing?: {
    method?: string | null;
    contract_document_id?: number | null;
    chooser_role?: 'renter';
  };

  [key: string]: any;
};

export type DealSettlementResponse = {
  deal_id: number;
  role: 'owner' | 'renter' | 'admin';
  steps: SettlementStep[];
  actions: SettlementAction[];
  summary: SettlementSummary;
};

// ----------------- Пользователь -----------------

export type UserProfile = {
  id: number;
  name?: string;
  email?: string;
  phone?: string;

  is_active?: boolean;
  is_verified?: boolean;
  is_admin?: boolean;

  [key: string]: any;
};
