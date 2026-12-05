import type { Category, Coupon, Customer, Dashboard, Order, Product, ProductInput, User } from "./types";

/** Endereço da API: VITE_API_URL no .env, ou o backend local. */
export const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000/api").replace(/\/$/, "");
const API_ORIGIN = API_URL.replace(/\/api$/, "");

/** Imagens enviadas pelo painel ficam como "/api/images/<id>"; as externas já são URLs completas. */
export function imageUrl(uri?: string | null): string | undefined {
  if (!uri) return undefined;
  return uri.startsWith("/") ? API_ORIGIN + uri : uri;
}

const TOKEN_KEY = "sp_admin_token";
export const tokenStore = {
  get: () => {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (t: string | null) => {
    try {
      if (t) localStorage.setItem(TOKEN_KEY, t);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* navegador sem armazenamento: a sessão dura só esta aba */
    }
  },
};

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
  const isForm = body instanceof FormData;
  const headers: Record<string, string> = isForm ? {} : { "Content-Type": "application/json" };
  const token = auth ? tokenStore.get() : null;
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), isForm ? 60000 : 20000);
  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method,
      headers,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    throw new ApiError("Não foi possível conectar ao servidor. Verifique se o backend está rodando.", 0);
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 204) return undefined as T;
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* resposta sem corpo */
  }
  if (!res.ok) {
    let message = "Algo deu errado. Tente novamente.";
    if (data && typeof data.detail === "string") message = data.detail;
    else if (data && Array.isArray(data.detail) && data.detail[0]?.msg) message = String(data.detail[0].msg).replace(/^Value error, /, "");
    if ((res.status === 401 || res.status === 403) && token) {
      tokenStore.set(null);
      onUnauthorized?.();
    }
    throw new ApiError(message, res.status);
  }
  return data as T;
}

function qs(params: Record<string, string | number | undefined | null>) {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return parts.length ? `?${parts.join("&")}` : "";
}

export const api = {
  login: (email: string, password: string) => request<{ token: string; user: User }>("POST", "/auth/login", { email, password }, false),
  me: () => request<User>("GET", "/auth/me"),

  dashboard: () => request<Dashboard>("GET", "/admin/dashboard"),

  products: (q?: string) => request<Product[]>("GET", "/admin/products" + qs({ q })),
  product: (id: string) => request<Product>("GET", `/admin/products/${id}`),
  createProduct: (data: ProductInput) => request<Product>("POST", "/admin/products", data),
  updateProduct: (id: string, data: Partial<ProductInput>) => request<Product>("PATCH", `/admin/products/${id}`, data),
  deactivateProduct: (id: string) => request<void>("DELETE", `/admin/products/${id}`),
  uploadImage: (file: File) => {
    const form = new FormData();
    form.append("file", file, file.name);
    return request<{ id: string; url: string }>("POST", "/admin/images", form);
  },

  categories: () => request<Category[]>("GET", "/admin/categories"),
  createCategory: (data: { slug: string; name: string; tagline: string | null; image: string | null; order: number }) =>
    request<Category>("POST", "/admin/categories", data),
  updateCategory: (slug: string, data: { name?: string; tagline?: string | null; image?: string | null; order?: number }) =>
    request<Category>("PATCH", `/admin/categories/${slug}`, data),

  coupons: () => request<Coupon[]>("GET", "/admin/coupons"),
  createCoupon: (data: { code: string; percent_off: number; min_subtotal_cents: number; max_uses: number | null; expires_at: string | null; active: boolean }) =>
    request<Coupon>("POST", "/admin/coupons", data),
  updateCoupon: (code: string, data: { active?: boolean; max_uses?: number | null; expires_at?: string | null }) =>
    request<Coupon>("PATCH", `/admin/coupons/${code}`, data),

  orders: (status_filter?: string, q?: string) => request<Order[]>("GET", "/admin/orders" + qs({ status_filter, q })),
  order: (id: string) => request<Order>("GET", `/admin/orders/${id}`),
  setStatus: (id: string, status: string, tracking_code?: string | null) =>
    request<Order>("PATCH", `/admin/orders/${id}/status`, { status, tracking_code: tracking_code || null }),
  refreshPayment: (id: string) => request<Order>("POST", `/admin/orders/${id}/payment/refresh`),
  cancelOrder: (id: string) => request<Order>("POST", `/admin/orders/${id}/cancel`),

  customers: (q?: string) => request<Customer[]>("GET", "/admin/customers" + qs({ q })),
  adjustPoints: (id: string, points: number, reason: string) =>
    request<{ points: number }>("POST", `/admin/customers/${id}/points`, { points, reason }),
};
