/* Estado do cliente: sacola, favoritos e usuário. Persistido em localStorage. */
(function () {
  const CART_KEY = "santo.cart";
  const FAV_KEY = "santo.favs.guest";
  const listeners = new Set();

  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  const state = {
    user: null,
    cart: load(CART_KEY, []),          // [{key, id, slug, name, image, price_cents, variant, qty, stock}]
    favs: new Set(load(FAV_KEY, [])),  // ids de produto
    products: new Map(),               // cache id -> produto
  };

  function emit(what) { listeners.forEach((fn) => fn(what, state)); }
  const lineKey = (id, variant) => `${id}::${variant || ""}`;

  window.Store = {
    state,
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    remember(products) { products.forEach((p) => state.products.set(p.id, p)); },

    // ---------- sacola ----------
    cartCount() { return state.cart.reduce((n, l) => n + l.qty, 0); },
    cartSubtotal() { return state.cart.reduce((n, l) => n + l.price_cents * l.qty, 0); },
    addToCart(p, variant, qty = 1) {
      const key = lineKey(p.id, variant);
      const price = p.promo_price_cents && p.promo_price_cents < p.price_cents ? p.promo_price_cents : p.price_cents;
      const line = state.cart.find((l) => l.key === key);
      const current = line ? line.qty : 0;
      const allowed = Math.max(0, Math.min(qty, p.stock - current));
      if (allowed <= 0) return { ok: false, reason: "stock" };
      if (line) { line.qty += allowed; line.price_cents = price; line.stock = p.stock; }
      else state.cart.push({ key, id: p.id, slug: p.slug, name: p.name, image: (p.images || [])[0], price_cents: price, variant: variant || null, qty: allowed, stock: p.stock });
      save(CART_KEY, state.cart); emit("cart");
      return { ok: true, added: allowed };
    },
    setQty(key, qty) {
      const line = state.cart.find((l) => l.key === key);
      if (!line) return;
      line.qty = Math.max(1, Math.min(qty, line.stock || 20, 20));
      save(CART_KEY, state.cart); emit("cart");
    },
    remove(key) {
      state.cart = state.cart.filter((l) => l.key !== key);
      save(CART_KEY, state.cart); emit("cart");
    },
    clearCart() { state.cart = []; save(CART_KEY, state.cart); emit("cart"); },
    cartPayload() { return state.cart.map((l) => ({ product_id: l.id, variant: l.variant, quantity: l.qty })); },

    // ---------- favoritos ----------
    isFav(id) { return state.favs.has(id); },
    async toggleFav(id) {
      const willLike = !state.favs.has(id);
      willLike ? state.favs.add(id) : state.favs.delete(id);
      emit("favs");
      if (state.user) {
        try { willLike ? await Api.addFavorite(id) : await Api.removeFavorite(id); }
        catch (e) { willLike ? state.favs.delete(id) : state.favs.add(id); emit("favs"); throw e; }
      } else save(FAV_KEY, [...state.favs]);
      return willLike;
    },

    // ---------- usuário ----------
    async setUser(user) {
      state.user = user;
      if (user) {
        // sincroniza favoritos feitos como visitante
        const guest = load(FAV_KEY, []);
        for (const id of guest) { try { await Api.addFavorite(id); } catch {} }
        save(FAV_KEY, []);
        try {
          const f = await Api.favorites();
          state.favs = new Set(f.product_ids);
          window.Store.remember(f.products);
        } catch {}
      } else {
        state.favs = new Set(load(FAV_KEY, []));
      }
      emit("user"); emit("favs");
    },
  };
})();
