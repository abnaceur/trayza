export type FulfillmentMode = "table_delivery" | "pickup";
export type FoodModifier = {
  id: string;
  name: string;
  name_ar: string;
  min: number;
  max: number;
  options: {
    id: string;
    name: string;
    name_ar: string;
    price_fils: number;
    available: boolean;
  }[];
};
export type PublicFoodItem = {
  id: string;
  vendor_id: string;
  category_id: string;
  name: string;
  name_ar: string;
  description: string;
  description_ar: string;
  price_fils: number;
  vat_bps: number;
  price_includes_vat: boolean;
  modifiers: FoodModifier[];
  allergens: string[];
  dietary: string[];
  image: string | null;
  available: boolean;
  version: number;
};
export type PublicVendor = {
  theme?: "fresh" | "street" | "signature" | "cafe";
  accent_color?: string | null;
  cover?: string | null;
  review_status?: string;
  id: string;
  name: string;
  name_ar: string;
  description: string;
  description_ar: string;
  cuisine: string;
  cuisine_ar: string;
  logo: string | null;
  status: "open" | "busy" | "closed";
  accepting_orders: boolean;
  payment_ready?: boolean;
  payment_method?: "cashier" | "online";
  prep_minutes: number;
  table_delivery: boolean;
  pickup: boolean;
  pickup_instructions: string;
  pickup_instructions_ar: string;
};
export type PublicCatalog = {
  venue: {
    id?: string;
    name: string;
    name_ar: string;
    logo?: string | null;
    accent_color?: string;
  };
  table: { label: string; label_ar: string };
  ordering_open: boolean;
  vendors: PublicVendor[];
  categories: {
    id: string;
    vendor_id: string;
    name: string;
    name_ar: string;
    position: number;
  }[];
  items: PublicFoodItem[];
  references?: { id: string; vendor_id: string; name: string; category: string }[];
};
export type CartInputLine = {
  line_id: string;
  item_id: string;
  quantity: number;
  selected: Record<string, string[]>;
  notes: string;
};
export type CartQuotedLine = CartInputLine & {
  vendor_id: string;
  name: string;
  name_ar: string;
  modifiers: { name: string; name_ar: string; price_fils: number }[];
  unit_fils: number;
  subtotal_fils: number;
  vat_fils: number;
  total_fils: number;
  item_version: number;
  image: string | null;
  issues: string[];
};
export type CartQuote = {
  payment_method?: "cashier" | "online";
  payment_configuration_id?: string | null;
  service_fee_vat_fils?: number;
  policy?: {
    version: string;
    terms_en: string;
    terms_ar: string;
    refund_en: string;
    refund_ar: string;
    privacy_en: string;
    privacy_ar: string;
    merchant: string;
    support_email: string;
  } | null;
  currency: string;
  lines: CartQuotedLine[];
  vendors: {
    id: string;
    name: string;
    name_ar: string;
    prep_minutes: number;
    table_delivery: boolean;
    pickup: boolean;
    total_fils: number;
    line_ids: string[];
  }[];
  subtotal_fils: number;
  vat_fils: number;
  service_fee_fils: number;
  total_fils: number;
  fulfillment: FulfillmentMode;
  fulfillment_options: FulfillmentMode[];
  issues: string[];
  valid: boolean;
  eta_difference: boolean;
  quote_hash: string;
  changed: boolean;
};
export type GuestCartView = {
  cart: {
    id: string;
    version: number;
    status: "open" | "locked" | "converted" | "expired";
    items: CartInputLine[];
    fulfillment: FulfillmentMode;
    quote: CartQuote;
    contact: { name: string; phone: string; email: string };
    locale: "en" | "ar";
    prepared: boolean;
    expires_at: string;
  };
  venue: {
    name: string;
    name_ar: string;
    logo?: string | null;
    accent_color?: string;
  };
  table: { label: string; label_ar: string };
};
