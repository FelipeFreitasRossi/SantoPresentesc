import type {
  Address, CardPayResult, Category, InstallmentInfo, LedgerEntry, LoyaltySummary, Order, Paged, PaymentConfig, PaymentMethod, PixCharge, Product, Quote,
  ShippingOption, SizeStock, User,
} from "@/types";
import { API_URL } from "./config";
import { tokenStore } from "./storage";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn;
}

async function request<T>(method: string, path: string, body?: unknown, auth = true): Promise<T> {
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const headers: Record<string, string> = isForm ? {} : { "Content-Type": "application/json" };
  const token = auth ? await tokenStore.get() : null;
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), isForm ? 60000 : 20000);
  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method,
      headers,
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    throw new ApiError("Não foi possível conectar à loja. Verifique sua internet.", 0);
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 204) return undefined as T;
  let data: any = null;
  try {
    data = await res.json();
  } catch {}

  if (!res.ok) {
    let message = "Algo deu errado. Tente novamente.";
    if (data && typeof data.detail === "string") message = data.detail;
    else if (data && Array.isArray(data.detail) && data.detail[0]?.msg) {
      message = String(data.detail[0].msg).replace(/^Value error, /, "");
    }
    if (res.status === 401 && token) {
      await tokenStore.set(null);
      onUnauthorized?.();
    }
    throw new ApiError(message, res.status);
  }
  return data as T;
}

function qs(params: Record<string, string | number | boolean | undefined | null>) {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return parts.length ? `?${parts.join("&")}` : "";
}

export interface ProductQuery {
  category?: string;
  q?: string;
  sort?: "relevance" | "popular" | "newest" | "price_asc" | "price_desc";
  min_price?: number;
  max_price?: number;
  featured?: boolean;
  on_sale?: boolean;
  page?: number;
  limit?: number;
}

export interface CartItemPayload {
  product_id: string;
  variant: string | null;
  quantity: number;
  reward?: boolean;
}

export const api = {
  categories: () => request<Category[]>("GET", "/categories", undefined, false),
  products: (q: ProductQuery = {}) => request<Paged<Product>>("GET", "/products" + qs({ ...q }), undefined, false),
  rewards: () => request<Product[]>("GET", "/rewards", undefined, false),
  product: (slug: string) =>
    request<{ product: Product; related: Product[] }>("GET", `/products/${encodeURIComponent(slug)}`, undefined, false),

  register: (data: { name: string; email: string; password: string; phone?: string | null; cpf: string; birth_date: string }) =>
    request<{ token: string; user: User }>("POST", "/auth/register", data, false),
  login: (data: { email: string; password: string }) =>
    request<{ token: string; user: User }>("POST", "/auth/login", data, false),
  me: () => request<User>("GET", "/auth/me"),
  updateMe: (data: { name?: string; phone?: string | null }) => request<User>("PATCH", "/auth/me", data),
  setPush: (data: { enabled: boolean; token?: string | null; platform?: "ios" | "android" | null }) => request<User>("PUT", "/auth/notifications", data),
  setCpf: (data: { cpf: string; birth_date: string; name?: string }) => request<User>("PUT", "/auth/cpf", data),

  favorites: () => request<{ product_ids: string[]; products: Product[] }>("GET", "/favorites"),
  addFavorite: (id: string) => request<void>("PUT", `/favorites/${id}`),
  removeFavorite: (id: string) => request<void>("DELETE", `/favorites/${id}`),

  loyalty: () => request<LoyaltySummary & { history: LedgerEntry[] }>("GET", "/loyalty"),

  shippingOptions: (data: { cep: string; items: CartItemPayload[] }) =>
    request<{ options: ShippingOption[]; free_shipping_from_cents: number }>("POST", "/shipping/options", data, false),
  quote: (data: { items: CartItemPayload[]; cep: string | null; shipping_service: string | null; coupon_code: string | null }) =>
    request<Quote>("POST", "/checkout/quote", data),
  createOrder: (data: {
    items: CartItemPayload[];
    address: Address;
    shipping_service: string;
    coupon_code: string | null;
    payment_method: PaymentMethod;
    gift_message: string | null;
  }) => request<Order>("POST", "/orders", data),
  paymentConfig: () => request<PaymentConfig>("GET", "/payments/config", undefined, false),
  payPix: (id: string) => request<{ status: "pending" | "approved"; pix?: PixCharge }>("POST", `/orders/${id}/pay/pix`),
  installments: (id: string, bin: string) => request<InstallmentInfo>("GET", `/orders/${id}/installments?bin=${encodeURIComponent(bin)}`),
  payCard: (id: string, data: { token: string; payment_method_id: string; issuer_id: string | null; installments: number; cardholder_cpf: string | null }) =>
    request<CardPayResult>("POST", `/orders/${id}/pay/card`, data),
  refreshPayment: (id: string) => request<Order>("POST", `/orders/${id}/payment/refresh`),
  forgotPassword: (email: string) => request<{ message: string }>("POST", "/auth/forgot-password", { email }, false),
  resetPassword: (data: { email: string; code: string; new_password: string }) =>
    request<{ token: string; user: User }>("POST", "/auth/reset-password", data, false),
  orders: () => request<Order[]>("GET", "/orders"),
  order: (id: string) => request<Order>("GET", `/orders/${id}`),
  cancelOrder: (id: string) => request<Order>("POST", `/orders/${id}/cancel`),
};

/** Busca de CEP pública (ViaCEP). */
export async function lookupCep(cep: string) {
  const clean = cep.replace(/\D/g, "");
  const res = await fetch(`https://viacep.com.br/ws/${clean}/json/`);
  const d = await res.json();
  if (d.erro) throw new Error("CEP não encontrado");
  return { street: d.logradouro as string, district: d.bairro as string, city: d.localidade as string, state: d.uf as string };
}
