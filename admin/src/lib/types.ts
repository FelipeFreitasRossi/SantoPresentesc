export interface SizeStock {
  size: string;
  stock: number;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  tagline?: string | null;
  image?: string | null;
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
  sizes: SizeStock[];
  stock: number;
  weight_g?: number;
  points_price?: number | null;
  featured: boolean;
  active?: boolean;
  sold_count?: number;
}

export interface ProductInput {
  name: string;
  slug: string;
  description: string;
  category_slug: string;
  price_cents: number;
  promo_price_cents: number | null;
  images: string[];
  sizes: SizeStock[];
  stock: number;
  weight_g: number;
  points_price: number | null;
  featured: boolean;
  active: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: "customer" | "admin";
}

export type OrderStatus =
  | "pedido_recebido"
  | "pagamento_aprovado"
  | "preparando"
  | "enviado"
  | "saiu_para_entrega"
  | "entregue"
  | "cancelado";

export type PaymentStatus = "pendente" | "aprovado" | "cancelado" | "estornado" | "pago_apos_cancelamento";

export interface OrderLine {
  product_id: string;
  name: string;
  slug?: string;
  image?: string;
  variant: string | null;
  quantity: number;
  unit_price_cents: number;
  total_cents: number;
  reward?: boolean;
  points_cost?: number;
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

export interface Order {
  id: string;
  number: string;
  items: OrderLine[];
  subtotal_cents: number;
  coupon_discount_cents: number;
  coupon?: { code: string; percent_off: number } | null;
  redeem_points: number;
  shipping_cents: number;
  total_cents: number;
  points_to_earn: number;
  points_earned?: number;
  payment_method: "pix" | "credit_card";
  payment_status: PaymentStatus;
  payment_info?: { provider: string; id: string; method: string; type: string; amount_cents: number } | null;
  shipping?: { id: string; name: string; company?: string; days_min?: number; days_max?: number; price_cents: number } | null;
  tracking_code?: string | null;
  address?: Address;
  gift_message?: string | null;
  status: OrderStatus;
  status_label: string;
  timeline: { status: OrderStatus; at: string }[];
  created_at: string;
  customer_name?: string;
  customer?: { id: string; name: string; email: string; phone: string | null; created_at: string; cpf?: string | null; cpf_verified_by?: string | null };
  extra_payments?: { id: string; method: string; amount_cents: number }[];
  customer_orders?: number;
}

export interface Coupon {
  id: string;
  code: string;
  percent_off: number;
  min_subtotal_cents: number;
  max_uses: number | null;
  uses: number;
  expires_at: string | null;
  active: boolean;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  cpf?: string | null;
  cpf_verified_by?: "receita" | "digitos" | null;
  created_at: string;
  points: number;
  paid_orders: number;
  spent_cents: number;
}

export interface Dashboard {
  club: { redeemed_points: number; reward_orders: number; outstanding_points: number; reward_products: number };
  revenue_cents: number;
  paid_orders: number;
  orders_total: number;
  pending_payment: number;
  to_ship: number;
  customers: number;
  late_payments: number;
  sales_last_30_days: { date: string; revenue_cents: number; orders: number }[];
  low_stock: { id: string; name: string; stock: number; sizes: SizeStock[] }[];
  top_products: { id: string; name: string; sold_count: number; images?: string[] }[];
}
