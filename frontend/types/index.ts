export interface Category {
  id: string;
  slug: string;
  name: string;
  tagline?: string;
  image: string;
  order: number;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  description: string;
  category_slug: string;
  price_cents: number;
  promo_price_cents: number | null;
  images: string[];
  variants: string[];
  stock: number;
  featured: boolean;
  sold_count?: number;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface LoyaltySummary {
  points: number;
  lifetime_points: number;
  points_value_cents: number;
  /** Cartão Santo Club — único para todos os clientes, sem níveis. */
  card: { number: string; holder: string; member_since: string | null };
  rules: { point_value_cents: number; min_redeem: number; max_redeem_percent: number; welcome_bonus: number; points_per_real: number };
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: "customer" | "admin";
  loyalty: LoyaltySummary;
}

export interface LedgerEntry {
  id: string;
  type: "earn" | "bonus" | "redeem" | "refund";
  points: number;
  description: string;
  created_at: string;
}

export interface CartLine {
  key: string;
  id: string;
  slug: string;
  name: string;
  image?: string;
  price_cents: number;
  variant: string | null;
  qty: number;
  stock: number;
}

export type ShippingMethod = "standard" | "express";
export type PaymentMethod = "pix" | "credit_card";

export interface QuoteLine {
  product_id: string;
  name: string;
  slug: string;
  image: string | null;
  variant: string | null;
  quantity: number;
  unit_price_cents: number;
  total_cents: number;
}

export interface Quote {
  lines: QuoteLine[];
  subtotal_cents: number;
  coupon: { code: string; percent_off: number } | null;
  coupon_discount_cents: number;
  redeem_points: number;
  points_discount_cents: number;
  max_redeem_points: number;
  shipping_method: ShippingMethod;
  shipping_cents: number;
  free_shipping_from_cents: number;
  total_cents: number;
  points_to_earn: number;
}

export type OrderStatus =
  | "pedido_recebido"
  | "pagamento_aprovado"
  | "preparando"
  | "enviado"
  | "saiu_para_entrega"
  | "entregue"
  | "cancelado";

export interface Order {
  id: string;
  number: string;
  items: QuoteLine[];
  subtotal_cents: number;
  coupon_discount_cents: number;
  points_discount_cents: number;
  redeem_points: number;
  shipping_cents: number;
  total_cents: number;
  points_to_earn: number;
  points_earned?: number;
  payment_method: PaymentMethod;
  payment_status: "pendente" | "aprovado" | "cancelado";
  status: OrderStatus;
  status_label: string;
  timeline: { status: OrderStatus; at: string }[];
  created_at: string;
}

export interface Address {
  cep: string;
  street: string;
  number: string;
  complement: string | null;
  district: string;
  city: string;
  state: string;
}
