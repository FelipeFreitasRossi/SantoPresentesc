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
  /** Estoque por tamanho. Vazio = peça sem tamanho (usa `stock`). */
  sizes: SizeStock[];
  /** Soma do estoque de todos os tamanhos */
  stock: number;
  weight_g?: number;
  /** Preço em pontos para resgate no Santo Club (vazio = não resgatável) */
  points_price?: number | null;
  featured: boolean;
  active?: boolean;
  sold_count?: number;
}

export interface SizeStock {
  size: string;
  stock: number;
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
  /** Cartão Santo Club — único para todos os clientes, sem níveis. */
  card: { number: string; holder: string; member_since: string | null };
  /** Pontos são trocados apenas por produtos (nunca por desconto). */
  rules: { welcome_bonus: number; points_per_real: number; redeem: "products_only" };
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: "customer" | "admin";
  /** CPF mascarado (***.456.789-**) */
  cpf: string | null;
  /** CPF completo (só do próprio usuário), para preencher o titular do cartão */
  cpf_number?: string | null;
  has_cpf: boolean;
  /** Notificações de pedido ativas em algum celular */
  notify_orders?: boolean;
  /** "receita" = conferido na Receita Federal; "digitos" = só dígitos verificadores */
  cpf_verified_by?: "receita" | "digitos" | null;
  loyalty: LoyaltySummary;
}

export interface LedgerEntry {
  id: string;
  type: "earn" | "bonus" | "redeem" | "refund" | "adjust";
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
  /** Peça resgatada com pontos (preço R$ 0) */
  reward?: boolean;
  /** Pontos por unidade, quando reward */
  points_price?: number;
}

export interface ShippingOption {
  id: string;
  name: string;
  company: string;
  price_cents: number;
  original_price_cents?: number;
  free?: boolean;
  days_min: number;
  days_max: number;
}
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
  reward?: boolean;
  points_cost?: number;
}

export interface Quote {
  lines: QuoteLine[];
  subtotal_cents: number;
  coupon: { code: string; percent_off: number } | null;
  coupon_discount_cents: number;
  /** Pontos que os resgates desta sacola vão consumir */
  reward_points: number;
  /** Saldo atual do cliente */
  points_balance: number;
  shipping: ShippingOption | null;
  /** true enquanto o cliente não escolheu CEP + entrega */
  shipping_pending: boolean;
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
  /** Pontos usados em resgates neste pedido */
  redeem_points: number;
  shipping_cents: number;
  total_cents: number;
  points_to_earn: number;
  points_earned?: number;
  payment_method: PaymentMethod;
  payment_status: "pendente" | "aprovado" | "cancelado" | "estornado" | "pago_apos_cancelamento";
  payment_info?: { provider: string; id: string; method: string; type: string; amount_cents: number } | null;
  shipping?: ShippingOption | null;
  tracking_code?: string;
  /** Pix gerado para este pedido (enquanto aguarda pagamento) */
  pix?: PixCharge | null;
  address?: Address;
  gift_message?: string | null;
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

export interface PixCharge {
  payment_id: string;
  qr_code: string;
  qr_code_base64: string | null;
  ticket_url: string | null;
  expires_at: string;
}

export interface PaymentConfig {
  pix_enabled: boolean;
  card_enabled: boolean;
  public_key: string | null;
  max_installments: number;
  test_mode: boolean;
}

export interface InstallmentInfo {
  payment_method_id: string;
  issuer_id: string | null;
  issuer_name?: string;
  thumbnail?: string | null;
  payer_costs: { installments: number; installment_amount: number; total_amount: number; rate: number; message: string | null }[];
}

export interface CardPayResult {
  status: "approved" | "pending" | "rejected";
  message: string;
  order: Order;
}
