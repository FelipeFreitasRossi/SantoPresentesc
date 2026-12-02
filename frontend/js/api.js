/* Cliente HTTP da API. Toda regra de preço/estoque/pontos fica no backend. */
(function () {
  const BASE = (window.SANTO_CONFIG && window.SANTO_CONFIG.API_URL) || "http://localhost:8000/api";
  const TOKEN_KEY = "santo.token";

  class ApiError extends Error {
    constructor(message, status) { super(message); this.status = status; }
  }

  function token() { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } }
  function setToken(t) { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch {} }

  async function request(method, path, body, { auth = true } = {}) {
    const headers = { "Content-Type": "application/json" };
    const t = token();
    if (auth && t) headers.Authorization = `Bearer ${t}`;
    let res;
    try {
      res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    } catch {
      throw new ApiError("Não foi possível conectar à loja. Verifique sua conexão.", 0);
    }
    if (res.status === 204) return null;
    let data = null;
    try { data = await res.json(); } catch {}
    if (!res.ok) {
      let msg = "Algo deu errado. Tente novamente.";
      if (data && typeof data.detail === "string") msg = data.detail;
      else if (data && Array.isArray(data.detail) && data.detail[0]) {
        const d = data.detail[0];
        msg = (d.msg || msg).replace(/^Value error, /, "");
      }
      if (res.status === 401 && t) {
        setToken(null);
        window.dispatchEvent(new CustomEvent("santo:logout", { detail: { expired: true } }));
      }
      throw new ApiError(msg, res.status);
    }
    return data;
  }

  const qs = (o) => {
    const p = new URLSearchParams();
    Object.entries(o).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== "") p.set(k, v); });
    const s = p.toString();
    return s ? `?${s}` : "";
  };

  window.Api = {
    ApiError, token, setToken,
    health: () => request("GET", "/health", null, { auth: false }),
    categories: () => request("GET", "/categories", null, { auth: false }),
    products: (params) => request("GET", "/products" + qs(params || {}), null, { auth: false }),
    product: (slug) => request("GET", `/products/${encodeURIComponent(slug)}`, null, { auth: false }),
    register: (data) => request("POST", "/auth/register", data, { auth: false }),
    login: (data) => request("POST", "/auth/login", data, { auth: false }),
    me: () => request("GET", "/auth/me"),
    updateMe: (data) => request("PATCH", "/auth/me", data),
    favorites: () => request("GET", "/favorites"),
    addFavorite: (id) => request("PUT", `/favorites/${id}`),
    removeFavorite: (id) => request("DELETE", `/favorites/${id}`),
    loyalty: () => request("GET", "/loyalty"),
    quote: (data) => request("POST", "/checkout/quote", data),
    createOrder: (data) => request("POST", "/orders", data),
    orders: () => request("GET", "/orders"),
    cancelOrder: (id) => request("POST", `/orders/${id}/cancel`),
  };
})();
