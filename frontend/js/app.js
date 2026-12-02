/* SantoPresentesc — aplicação da loja */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const money = (c) => BRL.format((c || 0) / 100);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const priceOf = (p) => (p.promo_price_cents && p.promo_price_cents < p.price_cents ? p.promo_price_cents : p.price_cents);
  const fmtDate = (iso) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });

  const HEART = '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-9.2-8.6C1.2 8.2 3 4.5 6.6 4.5c2.1 0 3.6 1.2 5.4 3.2 1.8-2 3.3-3.2 5.4-3.2 3.6 0 5.4 3.7 3.8 6.9C19 15.6 12 20 12 20z"/></svg>';
  const CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const BAG = '<svg viewBox="0 0 24 24"><path d="M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 8z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/></svg>';
  const STATUS = [
    ["pedido_recebido", "Pedido recebido"], ["pagamento_aprovado", "Pagamento aprovado"], ["preparando", "Preparando pedido"],
    ["enviado", "Pedido enviado"], ["saiu_para_entrega", "Saiu para entrega"], ["entregue", "Pedido entregue"],
  ];

  const ui = {
    categories: [],
    catName: {},
    filters: { category: "", q: "", sort: "relevance", price: "", page: 1 },
    total: 0,
    checkout: { coupon: "", redeem: 0, shipping: "standard", quote: null, quoteError: "" },
    pendingCheckout: false,
    accountTab: "orders",
  };

  /* =====================================================
     Carregamento inicial
     ===================================================== */
  const loader = {
    pct: 0, target: 0,
    set(v) { this.target = Math.max(this.target, v); },
    run() {
      const bar = $("#loaderBar"), label = $("#loaderPct");
      const step = () => {
        this.pct += (this.target - this.pct) * 0.12 + 0.2;
        if (this.pct > this.target) this.pct = this.target;
        bar.style.width = `${this.pct}%`;
        label.textContent = `${Math.round(this.pct)}%`;
        if (this.pct < 100) requestAnimationFrame(step);
        else this.finish();
      };
      requestAnimationFrame(step);
    },
    finish() {
      const el = $("#loader");
      el.classList.add("done");
      document.body.classList.remove("is-loading");
      setTimeout(() => document.body.classList.add("ready"), 250);
      setTimeout(() => el.classList.add("gone"), 1400);
    },
  };

  async function boot() {
    $("#year").textContent = new Date().getFullYear();
    FX.guardImages();
    loader.run();
    loader.set(15);

    const minTime = new Promise((r) => setTimeout(r, 1300));
    const fonts = (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => loader.set(35));
    const hero = new Promise((r) => {
      const img = $(".hero__media img");
      if (img.complete) return r();
      img.addEventListener("load", r, { once: true });
      img.addEventListener("error", r, { once: true });
      setTimeout(r, 3500);
    }).then(() => loader.set(55));

    const session = restoreSession().then(() => loader.set(65));
    const data = Promise.allSettled([loadCategories(), loadFeatured(), loadProducts(true)]).then(() => loader.set(90));

    await Promise.all([minTime, fonts, hero, session, data]);
    loader.set(100);

    bindScroll();
    FX.observeReveal();
    FX.magnetic();
    observeCounters();
    renderBadges();
    renderClub();
  }

  async function restoreSession() {
    if (!Api.token()) return Store.setUser(null);
    try { await Store.setUser(await Api.me()); }
    catch { Api.setToken(null); await Store.setUser(null); }
  }

  function apiDown(retry) {
    if ($(".api-down")) return;
    const b = document.createElement("div");
    b.className = "api-down";
    b.innerHTML = '<span>Não conseguimos falar com o servidor da loja.</span><button>Tentar de novo</button>';
    b.querySelector("button").addEventListener("click", () => { b.remove(); retry(); });
    document.body.appendChild(b);
  }

  /* =====================================================
     Rolagem: progresso, header, parallax, voltar ao topo
     ===================================================== */
  function bindScroll() {
    const header = $("#header"), bar = $("#scrollProgress"), toTop = $("#toTop");
    const par = $$("[data-parallax]");
    const sections = $$("main section[id]");
    const links = $$(".nav a");
    let lastY = window.scrollY, ticking = false;

    function frame() {
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - innerHeight;
      bar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
      header.classList.toggle("scrolled", y > 40);
      const layerOpen = document.body.classList.contains("lock");
      header.classList.toggle("hide", !layerOpen && y > 500 && y > lastY + 2 && !$("#searchbar").classList.contains("open"));
      if (y < lastY - 2) header.classList.remove("hide");
      toTop.classList.toggle("show", y > 900);
      if (!FX.reduce) par.forEach((el) => {
        const r = el.parentElement.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) return;
        el.style.transform = `translate3d(0, ${(r.top) * -parseFloat(el.dataset.parallax)}px, 0)`;
      });
      let current = "";
      sections.forEach((s) => { if (s.getBoundingClientRect().top < innerHeight * 0.4) current = s.id; });
      links.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === `#${current}`));
      lastY = y; ticking = false;
    }
    window.addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }, { passive: true });
    frame();
    toTop.addEventListener("click", () => window.scrollTo({ top: 0 }));
  }

  function observeCounters() {
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { FX.countUp(e.target, Number(e.target.dataset.count)); io.unobserve(e.target); }
    }), { threshold: 0.6 });
    $$("[data-count]").forEach((el) => io.observe(el));
  }

  /* =====================================================
     Catálogo
     ===================================================== */
  async function loadCategories() {
    const grid = $("#categoryGrid");
    grid.innerHTML = Array.from({ length: 6 }, () => '<div class="cat skel"></div>').join("");
    try {
      ui.categories = await Api.categories();
      ui.categories.forEach((c) => (ui.catName[c.slug] = c.name));
      grid.innerHTML = ui.categories.map((c, i) => `
        <button class="cat reveal" data-delay="${(i % 4) + 1}" data-cat="${esc(c.slug)}">
          <img src="${esc(c.image)}" alt="${esc(c.name)}" data-label="${esc(c.name)}" loading="lazy" />
          <h3>${esc(c.name)}</h3><span>Ver peças</span>
        </button>`).join("");
      $("#categoryChips").innerHTML = `<button class="chip active" data-chip="">Tudo</button>` +
        ui.categories.map((c) => `<button class="chip" data-chip="${esc(c.slug)}">${esc(c.name)}</button>`).join("");
      FX.guardImages(grid); FX.observeReveal(grid);
    } catch (e) {
      grid.innerHTML = "";
      apiDown(() => { loadCategories(); loadFeatured(); loadProducts(true); });
      throw e;
    }
  }

  async function loadFeatured() {
    const rail = $("#featuredRail");
    rail.innerHTML = skeletons(4);
    try {
      const r = await Api.products({ featured: true, limit: 10 });
      Store.remember(r.items);
      rail.innerHTML = r.items.map((p, i) => cardHTML(p, i)).join("") || emptyState("Em breve", "Novos destaques estão sendo escolhidos.");
      hydrateCards(rail);
    } catch {
      rail.innerHTML = errorState(loadFeatured);
    }
  }

  async function loadProducts(reset) {
    const grid = $("#productGrid"), more = $("#loadMore"), info = $("#resultsInfo");
    if (reset) { ui.filters.page = 1; grid.innerHTML = skeletons(8); }
    more.hidden = true;
    const f = ui.filters;
    const [min, max] = (f.price || "-").split("-");
    try {
      const r = await Api.products({ category: f.category, q: f.q, sort: f.sort, min_price: min, max_price: max, page: f.page, limit: 12 });
      Store.remember(r.items);
      ui.total = r.total;
      const html = r.items.map((p, i) => cardHTML(p, i)).join("");
      if (reset) grid.innerHTML = html || emptyState("Nada por aqui", f.q ? `Não encontramos resultados para “${esc(f.q)}”.` : "Nenhum produto com esses filtros.");
      else grid.insertAdjacentHTML("beforeend", html);
      hydrateCards(grid);
      const shown = grid.querySelectorAll(".card").length;
      info.textContent = r.total ? `${shown} de ${r.total} ${r.total === 1 ? "produto" : "produtos"}${f.q ? ` para “${f.q}”` : ""}` : "";
      more.hidden = shown >= r.total;
    } catch (e) {
      if (reset) grid.innerHTML = errorState(() => loadProducts(true));
      else FX.toast(e.message, { type: "err" });
      info.textContent = "";
    }
  }

  function skeletons(n) {
    return Array.from({ length: n }, () => '<div class="skel-card"><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>').join("");
  }
  function emptyState(title, text) { return `<div class="state"><h4>${title}</h4><p>${text}</p></div>`; }
  let retryFns = [];
  function errorState(fn) {
    retryFns.push(fn);
    return `<div class="state"><h4>Não foi possível carregar</h4><p>Verifique se o servidor da loja está ativo.</p><button class="btn btn--outline" data-retry="${retryFns.length - 1}"><span>Tentar novamente</span></button></div>`;
  }

  function pointsPreview(cents) {
    const mult = Store.state.user ? Store.state.user.loyalty.tier.multiplier : 1;
    return Math.floor(Math.floor(cents / 100) * mult);
  }

  function cardHTML(p, i = 0) {
    const price = priceOf(p);
    const onSale = price < p.price_cents;
    const pct = onSale ? Math.round((1 - price / p.price_cents) * 100) : 0;
    const tags = [];
    if (p.stock === 0) tags.push('<span class="tag tag--out">Esgotado</span>');
    else if (onSale) tags.push(`<span class="tag tag--sale">-${pct}%</span>`);
    if (p.stock > 0 && p.stock <= 5) tags.push(`<span class="tag tag--low">Últimas ${p.stock}</span>`);
    const liked = Store.isFav(p.id);
    const needsVariant = (p.variants || []).length > 0;
    return `
      <article class="card" data-id="${p.id}" style="--i:${i % 12}">
        <div class="card__media" data-open="${esc(p.slug)}">
          <img src="${esc((p.images || [])[0] || "")}" alt="${esc(p.name)}" data-label="${esc(p.name)}" loading="lazy" />
          <div class="card__tags">${tags.join("")}</div>
          <div class="card__quick">
            ${p.stock === 0 ? '<button class="add-btn" disabled><span class="lbl">Indisponível</span></button>' : `
            <button class="add-btn" data-add="${p.id}" ${needsVariant ? 'data-choose="1"' : ""}>
              <span class="lbl">${needsVariant ? "Escolher opção" : "Adicionar à sacola"}</span><span class="ok">${CHECK}</span>
            </button>`}
          </div>
        </div>
        <button class="like ${liked ? "on" : ""}" data-like="${p.id}" aria-label="${liked ? "Remover dos" : "Adicionar aos"} favoritos" aria-pressed="${liked}">${HEART}</button>
        <div class="card__body">
          <span class="card__cat">${esc(ui.catName[p.category_slug] || p.category_slug)}</span>
          <h3 class="card__name" data-open="${esc(p.slug)}">${esc(p.name)}</h3>
          <div class="price"><b>${money(price)}</b>${onSale ? `<s>${money(p.price_cents)}</s>` : ""}</div>
          <span class="card__pts">+${pointsPreview(price)} pontos Santo Club</span>
        </div>
      </article>`;
  }

  function hydrateCards(root) {
    FX.guardImages(root);
    root.querySelectorAll(".card:not([data-h])").forEach((c) => { c.dataset.h = 1; FX.tilt(c); });
  }

  function refreshLikeButtons(id) {
    $$(`[data-like="${id}"]`).forEach((b) => {
      const on = Store.isFav(id);
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on);
    });
  }

  /* =====================================================
     Interações: adicionar à sacola / curtir
     ===================================================== */
  async function handleAdd(btn, product, variant, qty = 1) {
    const res = Store.addToCart(product, variant, qty);
    if (!res.ok) {
      FX.toast(`Você já tem todo o estoque de ${product.name} na sacola`, { type: "err" });
      FX.bump(btn, "shake");
      return;
    }
    btn.classList.add("added");
    setTimeout(() => btn.classList.remove("added"), 1600);
    const img = btn.closest(".card, .modal__card, .line-item")?.querySelector("img");
    const cartBtn = $("#cartToggle");
    await FX.flyToCart(img, cartBtn);
    FX.bump(cartBtn, "shake");
    FX.bump($("#cartBadge"), "pop");
    FX.toast(`${product.name} foi para a sacola`, { image: img?.src, action: { label: "Ver sacola", fn: () => openLayer("cartDrawer") } });
  }

  async function handleLike(btn, id) {
    const p = Store.state.products.get(id);
    try {
      const liked = await Store.toggleFav(id);
      refreshLikeButtons(id);
      if (liked) {
        $$(`[data-like="${id}"]`).forEach((b) => FX.bump(b, "burst"));
        FX.burst(btn);
        FX.bump($("#favBadge"), "pop");
        FX.toast(`${p ? p.name : "Produto"} nos seus favoritos`, {
          image: p?.images?.[0],
          action: Store.state.user ? { label: "Ver", fn: () => openLayer("favDrawer") } : { label: "Salvar na conta", fn: () => openAuth("register") },
        });
      } else {
        FX.toast("Removido dos favoritos");
      }
    } catch (e) {
      refreshLikeButtons(id);
      FX.toast(e.message, { type: "err" });
    }
  }

  document.addEventListener("click", (e) => {
    const t = e.target;
    const add = t.closest("[data-add]");
    if (add) {
      e.stopPropagation();
      const p = Store.state.products.get(add.dataset.add);
      if (!p) return;
      if (add.dataset.choose) return openProduct(p.slug);
      return handleAdd(add, p, null, 1);
    }
    const like = t.closest("[data-like]");
    if (like) { e.stopPropagation(); return handleLike(like, like.dataset.like); }
    const open = t.closest("[data-open]");
    if (open) return openProduct(open.dataset.open);
    const cat = t.closest("[data-cat]");
    if (cat) { setCategory(cat.dataset.cat); return $("#loja").scrollIntoView(); }
    const chip = t.closest("[data-chip]");
    if (chip) return setCategory(chip.dataset.chip);
    const retry = t.closest("[data-retry]");
    if (retry) return retryFns[retry.dataset.retry]?.();
    const auth = t.closest("[data-open-auth]");
    if (auth) { e.preventDefault(); return openAuth(auth.dataset.openAuth); }
    const rail = t.closest("[data-rail]");
    if (rail) {
      const r = $("#featuredRail");
      return r.scrollBy({ left: (rail.dataset.rail === "next" ? 1 : -1) * r.clientWidth * 0.8 });
    }
    if (t.closest("[data-close]") || t.id === "overlay" || t.classList.contains("modal")) closeLayers();
  });

  function setCategory(slug) {
    ui.filters.category = slug;
    $$("[data-chip]").forEach((c) => c.classList.toggle("active", c.dataset.chip === slug));
    loadProducts(true);
  }

  $("#sortSelect").addEventListener("change", (e) => { ui.filters.sort = e.target.value; loadProducts(true); });
  $("#priceFilter").addEventListener("change", (e) => { ui.filters.price = e.target.value; loadProducts(true); });
  $("#loadMore").addEventListener("click", () => { ui.filters.page += 1; loadProducts(false); });

  $("#searchToggle").addEventListener("click", () => {
    const sb = $("#searchbar");
    sb.classList.toggle("open");
    $("#header").classList.add("scrolled");
    if (sb.classList.contains("open")) setTimeout(() => $("#searchInput").focus(), 200);
  });
  $("#searchInput").addEventListener("input", debounce((e) => {
    ui.filters.q = e.target.value.trim();
    loadProducts(true);
    const loja = $("#loja");
    if (loja.getBoundingClientRect().top > innerHeight || loja.getBoundingClientRect().bottom < 0) loja.scrollIntoView();
  }, 350));

  /* =====================================================
     Camadas (drawers e modais)
     ===================================================== */
  function openLayer(id) {
    closeLayers(true);
    const el = document.getElementById(id);
    el.classList.add("open");
    el.setAttribute("aria-hidden", "false");
    $("#overlay").classList.add("show");
    document.body.classList.add("lock");
    if (id === "cartDrawer") renderCart();
    if (id === "favDrawer") renderFavs();
    if (id === "accountDrawer") renderAccount();
  }
  function closeLayers(silent) {
    $$(".drawer.open, .modal.open").forEach((el) => { el.classList.remove("open"); el.setAttribute("aria-hidden", "true"); });
    if (!silent) { $("#overlay").classList.remove("show"); document.body.classList.remove("lock"); }
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeLayers(); });
  $("#cartToggle").addEventListener("click", () => openLayer("cartDrawer"));
  $("#favToggle").addEventListener("click", () => openLayer("favDrawer"));
  $("#accountToggle").addEventListener("click", () => (Store.state.user ? openLayer("accountDrawer") : openAuth("login")));

  /* =====================================================
     Visualização do produto
     ===================================================== */
  async function openProduct(slug) {
    const box = $("#productModalBody");
    const cached = [...Store.state.products.values()].find((p) => p.slug === slug);
    if (cached) renderProduct(cached, []);
    else box.innerHTML = `<div class="pv__gallery skel"></div><div class="pv__info"><div class="skel" style="height:40px"></div><div class="skel" style="height:20px;width:40%"></div></div>`;
    openLayer("productModal");
    try {
      const r = await Api.product(slug);
      Store.remember([r.product, ...r.related]);
      if ($("#productModal").classList.contains("open")) renderProduct(r.product, r.related);
    } catch (e) {
      if (!cached) { closeLayers(); FX.toast(e.message, { type: "err" }); }
    }
  }

  function renderProduct(p, related) {
    const box = $("#productModalBody");
    const price = priceOf(p);
    const onSale = price < p.price_cents;
    const variants = p.variants || [];
    let sel = variants.length === 1 ? variants[0] : null;
    let qty = 1;
    const stockCls = p.stock === 0 ? "out" : p.stock <= 5 ? "low" : "";
    const stockTxt = p.stock === 0 ? "Esgotado no momento" : p.stock <= 5 ? `Restam apenas ${p.stock} unidades` : "Em estoque, pronto para envio";
    box.innerHTML = `
      <button class="close" data-close aria-label="Fechar">✕</button>
      <div class="pv__gallery" id="pvGallery"><img src="${esc((p.images || [])[0] || "")}" alt="${esc(p.name)}" data-label="${esc(p.name)}" /></div>
      <div class="pv__info">
        <span class="card__cat">${esc(ui.catName[p.category_slug] || p.category_slug)}</span>
        <h2>${esc(p.name)}</h2>
        <div class="price"><b>${money(price)}</b>${onSale ? `<s>${money(p.price_cents)}</s>` : ""}</div>
        <span class="card__pts">Ganhe +${pointsPreview(price)} pontos Santo Club nesta peça</span>
        <p class="pv__desc">${esc(p.description)}</p>
        ${variants.length ? `<div><p class="co__section" style="margin:6px 0 10px">Opção</p><div class="variants">${variants.map((v) => `<button data-v="${esc(v)}" class="${v === sel ? "sel" : ""}">${esc(v)}</button>`).join("")}</div></div>` : ""}
        <span class="stock-line ${stockCls}">${stockTxt}</span>
        <div class="pv__row">
          <div class="qty"><button data-q="-1" aria-label="Diminuir">−</button><span id="pvQty">1</span><button data-q="1" aria-label="Aumentar">+</button></div>
          <button class="add-btn" id="pvAdd" ${p.stock === 0 ? "disabled" : ""}><span class="lbl">${p.stock === 0 ? "Indisponível" : "Adicionar à sacola"}</span><span class="ok">${CHECK}</span></button>
          <button class="like ${Store.isFav(p.id) ? "on" : ""}" data-like="${p.id}" aria-label="Favoritar">${HEART}</button>
        </div>
        <p class="small-msg err" id="pvMsg"></p>
      </div>
      ${related.length ? `<div class="related"><h4>Você também pode gostar</h4><div class="grid">${related.map((r, i) => cardHTML(r, i)).join("")}</div></div>` : ""}`;
    FX.guardImages(box);
    hydrateCards(box);

    const gal = $("#pvGallery", box);
    gal.addEventListener("mousemove", (e) => {
      const r = gal.getBoundingClientRect();
      gal.querySelector("img").style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`;
    });
    gal.addEventListener("click", () => gal.classList.toggle("zoom"));
    gal.addEventListener("mouseleave", () => gal.classList.remove("zoom"));

    $$("[data-v]", box).forEach((b) => b.addEventListener("click", () => {
      sel = b.dataset.v;
      $$("[data-v]", box).forEach((x) => x.classList.toggle("sel", x === b));
      $("#pvMsg").textContent = "";
    }));
    $$("[data-q]", box).forEach((b) => b.addEventListener("click", () => {
      qty = Math.max(1, Math.min(qty + Number(b.dataset.q), Math.max(1, p.stock), 20));
      const q = $("#pvQty"); q.textContent = qty; FX.bump(q, "bump");
    }));
    $("#pvAdd", box).addEventListener("click", (e) => {
      if (variants.length && !sel) {
        $("#pvMsg").textContent = "Escolha uma opção antes de adicionar.";
        FX.bump($(".variants", box), "shake");
        return;
      }
      handleAdd(e.currentTarget, p, sel, qty);
    });
    $(".modal__card--product").scrollTop = 0;
  }

  /* =====================================================
     Sacola
     ===================================================== */
  function renderBadges() {
    const n = Store.cartCount();
    const cb = $("#cartBadge"); cb.hidden = n === 0; cb.textContent = n;
    const f = Store.state.favs.size;
    const fb = $("#favBadge"); fb.hidden = f === 0; fb.textContent = f;
    $("#accountDot").hidden = !Store.state.user;
  }

  const requestQuote = debounce(async () => {
    const c = ui.checkout;
    if (!Store.state.cart.length) { c.quote = null; return; }
    try {
      c.quote = await Api.quote({ items: Store.cartPayload(), shipping_method: c.shipping, coupon_code: c.coupon || null, redeem_points: c.redeem });
      c.quoteError = "";
      if (c.coupon) c.couponError = "";
      if (c.redeem > c.quote.max_redeem_points) { c.redeem = 0; return requestQuote(); }
    } catch (e) {
      c.quote = null;
      c.quoteError = e.message;
      if (c.coupon && /cupom/i.test(e.message)) { c.coupon = ""; c.couponError = e.message; return requestQuote(); }
      if (c.redeem && /pontos/i.test(e.message)) { c.redeem = 0; return requestQuote(); }
    }
    renderCartFoot();
    if ($("#checkoutModal").classList.contains("open")) renderCheckoutSide();
  }, 250);

  function renderCart() {
    const body = $("#cartBody");
    const cart = Store.state.cart;
    if (!cart.length) {
      body.innerHTML = `<div class="empty">${BAG}<h4>Sua sacola está vazia</h4><p>Que tal escolher um presente especial?</p><a class="btn btn--wine" data-close href="#loja"><span>Ver produtos</span></a></div>`;
      $("#cartFoot").innerHTML = "";
      return;
    }
    body.innerHTML = cart.map((l) => `
      <div class="line-item" data-key="${esc(l.key)}">
        <img src="${esc(l.image || "")}" alt="${esc(l.name)}" data-label="${esc(l.name)}" />
        <div>
          <h4>${esc(l.name)}</h4>
          ${l.variant ? `<small>${esc(l.variant)}</small>` : ""}
          <small>${money(l.price_cents)} cada</small>
          <div class="qty"><button data-lq="-1" aria-label="Diminuir">−</button><span>${l.qty}</span><button data-lq="1" aria-label="Aumentar">+</button></div>
        </div>
        <div class="line-item__right"><b>${money(l.price_cents * l.qty)}</b><button class="rm" data-rm>Remover</button></div>
      </div>`).join("");
    FX.guardImages(body);
    $$(".line-item", body).forEach((row) => {
      const key = row.dataset.key;
      row.querySelectorAll("[data-lq]").forEach((b) => b.addEventListener("click", () => {
        const line = Store.state.cart.find((l) => l.key === key);
        const next = line.qty + Number(b.dataset.lq);
        if (next < 1) return removeLine(row, key);
        if (next > line.stock) { FX.toast(`Só temos ${line.stock} em estoque`, { type: "err" }); return; }
        Store.setQty(key, next);
      }));
      row.querySelector("[data-rm]").addEventListener("click", () => removeLine(row, key));
    });
    renderCartFoot();
    requestQuote();
  }

  function removeLine(row, key) {
    const line = Store.state.cart.find((l) => l.key === key);
    row.classList.add("removing");
    setTimeout(() => {
      Store.remove(key);
      FX.toast(`${line.name} removido`, { action: { label: "Desfazer", fn: () => {
        Store.state.cart.push(line); Store.setQty(line.key, line.qty);
      } } });
    }, 420);
  }

  function renderCartFoot() {
    const foot = $("#cartFoot");
    if (!Store.state.cart.length || !$("#cartDrawer").classList.contains("open")) return;
    const c = ui.checkout, q = c.quote, user = Store.state.user;
    const sub = Store.cartSubtotal();
    const freeFrom = q ? q.free_shipping_from_cents : 29900;
    const missing = Math.max(0, freeFrom - sub);
    const pct = Math.min(100, (sub / freeFrom) * 100);
    const lp = user ? user.loyalty : null;
    const canRedeem = q && q.max_redeem_points > 0;
    foot.innerHTML = `
      <div class="ship-progress">${missing > 0 ? `Faltam <b>${money(missing)}</b> para o frete grátis` : "🎉 Você ganhou <b>frete grátis</b> na entrega padrão"}<div class="bar"><i style="width:${pct}%"></i></div></div>
      <form class="inline-form" id="couponForm"><input id="couponInput" placeholder="Cupom de desconto" value="${esc(c.coupon)}" aria-label="Cupom" /><button>${c.coupon ? "Trocar" : "Aplicar"}</button></form>
      <p class="small-msg ${q && q.coupon ? "ok" : "err"}" id="couponMsg">${q && q.coupon ? `Cupom ${esc(q.coupon.code)} aplicado: ${q.coupon.percent_off}% off` : esc(c.couponError || "")}</p>
      ${user ? `<div class="redeem">
        ${canRedeem ? `<label><input type="checkbox" id="redeemToggle" ${c.redeem ? "checked" : ""}/> Usar pontos Santo Club</label>
          ${c.redeem ? `<input type="range" id="redeemRange" min="${lp.rules.min_redeem}" max="${q.max_redeem_points}" step="10" value="${c.redeem}" /><div>${c.redeem.toLocaleString("pt-BR")} pontos = <b>${money(c.redeem * lp.rules.point_value_cents)}</b> de desconto</div>`
            : `<div>Você tem <b>${lp.points.toLocaleString("pt-BR")} pontos</b> (até ${money(q.max_redeem_points * lp.rules.point_value_cents)} neste pedido)</div>`}`
        : `Você tem <b>${lp.points.toLocaleString("pt-BR")} pontos</b>. ${lp.points < lp.rules.min_redeem ? `O resgate começa em ${lp.rules.min_redeem} pontos.` : "Adicione mais itens para usar seus pontos."}`}
      </div>` : `<div class="redeem">Entre na sua conta para <b>acumular e usar pontos</b>. <button class="link" data-open-auth="login">Entrar</button></div>`}
      <div class="seg" id="shipSeg">
        <label><input type="radio" name="ship" value="standard" ${c.shipping === "standard" ? "checked" : ""}/><b>Padrão</b>5 a 8 dias úteis</label>
        <label><input type="radio" name="ship" value="express" ${c.shipping === "express" ? "checked" : ""}/><b>Expressa</b>1 a 3 dias úteis</label>
      </div>
      <div class="totals">
        ${q ? `
          <div><span>Subtotal</span><span>${money(q.subtotal_cents)}</span></div>
          ${q.coupon_discount_cents ? `<div class="discount"><span>Cupom</span><span>−${money(q.coupon_discount_cents)}</span></div>` : ""}
          ${q.points_discount_cents ? `<div class="discount"><span>Pontos</span><span>−${money(q.points_discount_cents)}</span></div>` : ""}
          <div><span>Frete</span><span>${q.shipping_cents ? money(q.shipping_cents) : "Grátis"}</span></div>
          <div class="grand"><span>Total</span><span>${money(q.total_cents)}</span></div>
          <div class="earn"><span>Você vai ganhar</span><span>+${q.points_to_earn.toLocaleString("pt-BR")} pontos</span></div>`
        : c.quoteError ? `<p class="small-msg err">${esc(c.quoteError)}</p>` : `<div class="skel" style="height:90px"></div>`}
      </div>
      <button class="btn btn--wine btn--block" id="goCheckout" ${q ? "" : "disabled"}><span>Finalizar compra</span></button>`;

    $("#couponForm").addEventListener("submit", (e) => {
      e.preventDefault();
      c.coupon = $("#couponInput").value.trim().toUpperCase();
      c.couponError = "";
      $("#couponMsg").textContent = "";
      requestQuote();
    });
    $("#redeemToggle")?.addEventListener("change", (e) => {
      c.redeem = e.target.checked ? Math.min(q.max_redeem_points, Math.max(lp.rules.min_redeem, q.max_redeem_points)) : 0;
      requestQuote();
    });
    $("#redeemRange")?.addEventListener("change", (e) => { c.redeem = Math.round(Number(e.target.value) / 10) * 10; requestQuote(); });
    $$("#shipSeg input").forEach((r) => r.addEventListener("change", () => { c.shipping = r.value; requestQuote(); }));
    $("#goCheckout").addEventListener("click", () => {
      if (!Store.state.user) { ui.pendingCheckout = true; openAuth("login", "Entre ou crie sua conta para finalizar a compra."); return; }
      openCheckout();
    });
  }

  /* =====================================================
     Checkout
     ===================================================== */
  function openCheckout() {
    const box = $("#checkoutBody");
    const u = Store.state.user;
    box.innerHTML = `
      <button class="close" data-close aria-label="Fechar">✕</button>
      <form class="co__main" id="coForm" novalidate>
        <div class="co__steps"><span class="on">Sacola</span>›<span class="on">Entrega e pagamento</span>›<span>Confirmação</span></div>
        <h2>Finalizar compra</h2>
        <p class="hint" style="color:var(--muted);margin:0">Comprando como <b>${esc(u.name)}</b> · ${esc(u.email)}</p>
        <p class="co__section">Endereço de entrega</p>
        <div class="co__grid">
          <label class="field c2"><input name="cep" required placeholder=" " inputmode="numeric" maxlength="9" /><span>CEP</span></label>
          <label class="field c4"><input name="street" required placeholder=" " /><span>Rua</span></label>
          <label class="field c2"><input name="number" required placeholder=" " /><span>Número</span></label>
          <label class="field c4"><input name="complement" placeholder=" " /><span>Complemento (opcional)</span></label>
          <label class="field c3"><input name="district" required placeholder=" " /><span>Bairro</span></label>
          <label class="field c2"><input name="city" required placeholder=" " /><span>Cidade</span></label>
          <label class="field c1" style="grid-column:span 1"><input name="state" required placeholder=" " maxlength="2" /><span>UF</span></label>
        </div>
        <p class="small-msg" id="cepMsg"></p>
        <p class="co__section">Pagamento</p>
        <div class="seg" style="grid-template-columns:repeat(3,1fr)">
          <label><input type="radio" name="pay" value="pix" checked /><b>Pix</b>Aprovação rápida</label>
          <label><input type="radio" name="pay" value="credit_card" /><b>Cartão</b>Crédito</label>
          <label><input type="radio" name="pay" value="boleto" /><b>Boleto</b>Até 3 dias úteis</label>
        </div>
        <p class="co__section">Cartão de presente</p>
        <label class="field"><textarea name="gift" maxlength="300" placeholder=" "></textarea><span>Mensagem para o cartão escrito à mão (opcional)</span></label>
        <p class="form__error" id="coError" role="alert"></p>
        <button class="btn btn--wine btn--block" id="coSubmit" type="submit"><span>Confirmar pedido</span></button>
      </form>
      <aside class="co__side" id="coSide"></aside>`;
    openLayer("checkoutModal");
    renderCheckoutSide();
    requestQuote();

    const form = $("#coForm");
    const cep = form.cep;
    cep.addEventListener("input", () => {
      let v = cep.value.replace(/\D/g, "").slice(0, 8);
      if (v.length > 5) v = v.slice(0, 5) + "-" + v.slice(5);
      cep.value = v;
      if (v.length === 9) lookupCep(v.replace("-", ""), form);
    });
    form.addEventListener("submit", submitOrder);
  }

  async function lookupCep(cep, form) {
    const msg = $("#cepMsg");
    msg.className = "small-msg"; msg.textContent = "Buscando endereço…";
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const d = await r.json();
      if (d.erro) throw new Error();
      form.street.value = d.logradouro || form.street.value;
      form.district.value = d.bairro || form.district.value;
      form.city.value = d.localidade || "";
      form.state.value = d.uf || "";
      msg.className = "small-msg ok"; msg.textContent = "Endereço encontrado ✓";
      form.number.focus();
    } catch {
      msg.className = "small-msg err"; msg.textContent = "CEP não encontrado. Preencha o endereço manualmente.";
    }
  }

  function renderCheckoutSide() {
    const side = $("#coSide");
    if (!side) return;
    const q = ui.checkout.quote;
    if (!q) { side.innerHTML = `<h3>Resumo</h3>${ui.checkout.quoteError ? `<p class="small-msg err">${esc(ui.checkout.quoteError)}</p>` : '<div class="skel" style="height:200px"></div>'}`; return; }
    side.innerHTML = `
      <h3>Resumo</h3>
      ${q.lines.map((l) => `<div class="co__mini"><img src="${esc(l.image || "")}" alt="" data-label="${esc(l.name)}"/><div><b>${esc(l.name)}</b><br/><small>${l.quantity}× ${money(l.unit_price_cents)}${l.variant ? ` · ${esc(l.variant)}` : ""}</small></div><span>${money(l.total_cents)}</span></div>`).join("")}
      <div class="totals">
        <div><span>Subtotal</span><span>${money(q.subtotal_cents)}</span></div>
        ${q.coupon_discount_cents ? `<div class="discount"><span>Cupom ${esc(q.coupon.code)}</span><span>−${money(q.coupon_discount_cents)}</span></div>` : ""}
        ${q.points_discount_cents ? `<div class="discount"><span>${q.redeem_points} pontos</span><span>−${money(q.points_discount_cents)}</span></div>` : ""}
        <div><span>Frete ${q.shipping_method === "express" ? "expresso" : "padrão"}</span><span>${q.shipping_cents ? money(q.shipping_cents) : "Grátis"}</span></div>
        <div class="grand"><span>Total</span><span>${money(q.total_cents)}</span></div>
        <div class="earn"><span>Pontos a ganhar</span><span>+${q.points_to_earn}</span></div>
      </div>
      <p class="notice">Os pontos entram na sua conta assim que o pagamento for aprovado. Preços e estoque são confirmados no momento do pedido.</p>`;
    FX.guardImages(side);
  }

  async function submitOrder(e) {
    e.preventDefault();
    const form = e.currentTarget, err = $("#coError"), btn = $("#coSubmit");
    err.textContent = "";
    let ok = true;
    ["cep", "street", "number", "district", "city", "state"].forEach((n) => {
      const f = form[n]; const bad = !f.value.trim() || (n === "cep" && !/^\d{5}-?\d{3}$/.test(f.value)) || (n === "state" && f.value.trim().length !== 2);
      f.closest(".field").classList.toggle("invalid", bad);
      if (bad) ok = false;
    });
    if (!ok) { err.textContent = "Confira os campos destacados."; return; }
    const c = ui.checkout;
    btn.classList.add("loading"); btn.disabled = true;
    try {
      const order = await Api.createOrder({
        items: Store.cartPayload(),
        address: {
          cep: form.cep.value, street: form.street.value.trim(), number: form.number.value.trim(),
          complement: form.complement.value.trim() || null, district: form.district.value.trim(),
          city: form.city.value.trim(), state: form.state.value.trim().toUpperCase(),
        },
        shipping_method: c.shipping, coupon_code: c.coupon || null, redeem_points: c.redeem,
        payment_method: form.pay.value, gift_message: form.gift.value.trim() || null,
      });
      Store.clearCart();
      Object.assign(c, { coupon: "", redeem: 0, quote: null });
      showSuccess(order);
      try { await Store.setUser(await Api.me()); } catch {}
    } catch (ex) {
      err.textContent = ex.message;
      btn.classList.remove("loading"); btn.disabled = false;
    }
  }

  function showSuccess(order) {
    const box = $("#checkoutBody");
    box.innerHTML = `
      <button class="close" data-close aria-label="Fechar">✕</button>
      <div class="success" id="successBox">
        <svg class="success__check" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46"/><path d="M30 52l13 13 27-29"/></svg>
        <p class="eyebrow">Pedido ${esc(order.number)}</p>
        <h2>Pedido recebido!</h2>
        <p>Total de <b>${money(order.total_cents)}</b>. Seu pedido está reservado e <b>aguardando o pagamento</b> via ${({ pix: "Pix", credit_card: "cartão", boleto: "boleto" })[order.payment_method]}.</p>
        <p>Quando o pagamento for aprovado, você ganha <b style="color:var(--gold)">+${order.points_to_earn} pontos</b> no Santo Club.</p>
        <div style="max-width:320px;margin:24px auto 0;text-align:left">${timelineHTML(order)}</div>
        <div style="display:flex;gap:12px;justify-content:center;margin-top:24px;flex-wrap:wrap">
          <button class="btn btn--wine" id="seeOrders"><span>Acompanhar pedido</span></button>
          <button class="btn btn--outline" data-close><span>Continuar comprando</span></button>
        </div>
      </div>`;
    FX.confetti($("#successBox"));
    $("#seeOrders").addEventListener("click", () => { ui.accountTab = "orders"; openLayer("accountDrawer"); });
  }

  function timelineHTML(o) {
    if (o.status === "cancelado") {
      return `<ul class="timeline"><li class="done">Pedido recebido</li><li class="cancel done">Pedido cancelado</li></ul>`;
    }
    const idx = STATUS.findIndex(([k]) => k === o.status);
    return `<ul class="timeline">${STATUS.map(([k, label], i) => {
      const at = (o.timeline || []).find((t) => t.status === k);
      const cls = i < idx ? "done" : i === idx ? "done current" : "";
      return `<li class="${cls}">${label}${at ? `<br/><small>${new Date(at.at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</small>` : ""}</li>`;
    }).join("")}</ul>`;
  }

  /* =====================================================
     Favoritos
     ===================================================== */
  function renderFavs() {
    const body = $("#favBody");
    const items = [...Store.state.favs].map((id) => Store.state.products.get(id)).filter(Boolean);
    if (!items.length) {
      body.innerHTML = `<div class="empty">${HEART.replace("<svg", '<svg style="stroke:var(--wine)"')}<h4>Nenhum favorito ainda</h4><p>Toque no coração das peças que você ama para guardá-las aqui.</p></div>`;
      return;
    }
    body.innerHTML = (Store.state.user ? "" : `<div class="redeem" style="margin-bottom:10px">Seus favoritos estão salvos só neste navegador. <button class="link" data-open-auth="register">Crie sua conta</button> para guardá-los.</div>`) +
      items.map((p) => `
      <div class="line-item" data-id="${p.id}">
        <img src="${esc((p.images || [])[0] || "")}" alt="${esc(p.name)}" data-label="${esc(p.name)}" data-open="${esc(p.slug)}" style="cursor:pointer" />
        <div><h4>${esc(p.name)}</h4><small>${money(priceOf(p))}</small>
          ${p.stock > 0 ? `<button class="link" style="margin-top:8px;font-size:13px" ${(p.variants || []).length ? `data-open="${esc(p.slug)}">Escolher opção` : `data-add="${p.id}">Adicionar à sacola`}</button>` : `<small>Esgotado</small>`}
        </div>
        <div class="line-item__right"><button class="like on" style="position:relative;top:auto;right:auto" data-like="${p.id}" aria-label="Remover dos favoritos">${HEART}</button></div>
      </div>`).join("");
    FX.guardImages(body);
  }

  /* =====================================================
     Autenticação
     ===================================================== */
  function openAuth(tab = "login", note) {
    openLayer("authModal");
    switchTab(tab);
    $$("#authModal .form__error").forEach((e) => (e.textContent = note || ""));
  }
  function switchTab(tab) {
    $$(".tab").forEach((t) => t.classList.toggle("is-active", t.dataset.tab === tab));
    $$("#authModal .form").forEach((f) => f.classList.toggle("is-active", f.dataset.pane === tab));
    const active = $(`.tab[data-tab="${tab}"]`), ink = $(".tabs__ink");
    requestAnimationFrame(() => { ink.style.left = `${active.offsetLeft}px`; ink.style.width = `${active.offsetWidth}px`; });
    setTimeout(() => $(`#authModal .form.is-active input`)?.focus(), 300);
  }
  $$(".tab").forEach((t) => t.addEventListener("click", () => switchTab(t.dataset.tab)));
  $$(".field__eye").forEach((b) => b.addEventListener("click", () => {
    const i = b.parentElement.querySelector("input");
    i.type = i.type === "password" ? "text" : "password";
  }));

  const regPass = $("#registerForm [name=password]");
  regPass.addEventListener("input", () => {
    const v = regPass.value;
    let s = 0;
    if (v.length >= 8) s++;
    if (/[a-zA-Z]/.test(v) && /\d/.test(v)) s++;
    if (/[A-Z]/.test(v) && /[a-z]/.test(v)) s++;
    if (/[^a-zA-Z0-9]/.test(v) || v.length >= 12) s++;
    const el = $("#strength");
    el.dataset.score = v ? Math.max(1, s) : 0;
    el.querySelector("small").textContent = v ? ["", "Fraca", "Razoável", "Boa", "Forte"][Math.max(1, s)] : "";
  });

  function validateForm(form) {
    let ok = true;
    $$("input[required]", form).forEach((i) => {
      const bad = !i.value.trim() || (i.type === "email" && !/^\S+@\S+\.\S+$/.test(i.value)) || (i.minLength > 0 && i.value.length < i.minLength);
      i.closest(".field").classList.toggle("invalid", bad);
      if (bad) ok = false;
    });
    return ok;
  }

  async function onAuthed(res, isNew) {
    Api.setToken(res.token);
    await Store.setUser(res.user);
    closeLayers();
    const first = res.user.name.split(" ")[0];
    FX.toast(isNew ? `Bem-vindo(a) ao Santo Club, ${first}! +${res.user.loyalty.rules.welcome_bonus} pontos` : `Olá de novo, ${first}!`);
    if (ui.pendingCheckout) { ui.pendingCheckout = false; setTimeout(() => { openLayer("cartDrawer"); }, 350); }
  }

  $("#loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.currentTarget, btn = f.querySelector("button[type=submit]"), err = f.querySelector(".form__error");
    err.textContent = "";
    if (!validateForm(f)) { err.textContent = "Preencha e-mail e senha."; return; }
    btn.classList.add("loading"); btn.disabled = true;
    try { await onAuthed(await Api.login({ email: f.email.value.trim(), password: f.password.value }), false); f.reset(); }
    catch (ex) { err.textContent = ex.message; FX.bump(f, "shake"); }
    finally { btn.classList.remove("loading"); btn.disabled = false; }
  });

  $("#registerForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.currentTarget, btn = f.querySelector("button[type=submit]"), err = f.querySelector(".form__error");
    err.textContent = "";
    if (!validateForm(f)) { err.textContent = "Confira os campos destacados."; return; }
    if (!(/[a-zA-Z]/.test(f.password.value) && /\d/.test(f.password.value))) { err.textContent = "A senha precisa ter letras e números."; return; }
    btn.classList.add("loading"); btn.disabled = true;
    try {
      await onAuthed(await Api.register({ name: f.name.value.trim(), email: f.email.value.trim(), phone: f.phone.value.trim() || null, password: f.password.value }), true);
      f.reset(); $("#strength").dataset.score = 0; $("#strength small").textContent = "";
    } catch (ex) { err.textContent = ex.message; }
    finally { btn.classList.remove("loading"); btn.disabled = false; }
  });

  window.addEventListener("santo:logout", (e) => {
    Store.setUser(null);
    if (e.detail?.expired) FX.toast("Sua sessão expirou. Entre novamente.", { type: "err" });
  });

  /* =====================================================
     Minha conta + Santo Club
     ===================================================== */
  async function renderAccount() {
    const body = $("#accountBody");
    const u = Store.state.user;
    if (!u) { closeLayers(); return openAuth("login"); }
    const lp = u.loyalty, t = lp.tier;
    body.innerHTML = `
      <div class="member-card">
        <div class="member-card__top"><h4>${esc(u.name)}</h4><span class="tier-pill">${esc(t.name)}</span></div>
        <div class="pts"><span id="ptsCount">0</span><small>pontos</small></div>
        <div class="hint">Valem ${money(lp.points_value_cents)} em descontos · ganho de ${String(t.multiplier).replace(".", ",")}× por real</div>
        <div class="meter"><i id="tierMeter"></i></div>
        <div class="hint">${t.next ? `Faltam <b>${t.next.points_missing.toLocaleString("pt-BR")}</b> pontos acumulados para o nível ${esc(t.next.name)}` : "Você está no nível máximo do clube ✦"}</div>
      </div>
      <div class="acc-tabs">
        <button data-acc="orders">Pedidos</button><button data-acc="points">Extrato de pontos</button><button data-acc="profile">Perfil</button>
      </div>
      <div id="accPane"></div>`;
    FX.countUp($("#ptsCount"), lp.points);
    requestAnimationFrame(() => setTimeout(() => ($("#tierMeter").style.width = `${t.progress}%`), 60));
    $$("[data-acc]", body).forEach((b) => b.addEventListener("click", () => { ui.accountTab = b.dataset.acc; paintAccTab(); }));
    paintAccTab();
  }

  async function paintAccTab() {
    const pane = $("#accPane");
    if (!pane) return;
    $$("[data-acc]").forEach((b) => b.classList.toggle("on", b.dataset.acc === ui.accountTab));
    pane.innerHTML = '<div class="skel" style="height:120px;margin-top:10px"></div>';
    const tab = ui.accountTab;
    try {
      if (tab === "orders") {
        const orders = await Api.orders();
        if (ui.accountTab !== tab) return;
        pane.innerHTML = orders.length ? orders.map((o, i) => `
          <div class="order-card ${i === 0 ? "open" : ""}" data-oid="${o.id}">
            <header><div><b>${esc(o.number)}</b><br/><small style="color:var(--muted)">${fmtDate(o.created_at)} · ${money(o.total_cents)}</small></div><span class="status-pill ${o.status}">${esc(o.status_label)}</span></header>
            <div class="details">
              ${o.items.map((l) => `<div class="co__mini"><img src="${esc(l.image || "")}" alt="" data-label="${esc(l.name)}"/><div>${esc(l.name)}${l.variant ? ` · ${esc(l.variant)}` : ""}<br/><small>${l.quantity}× ${money(l.unit_price_cents)}</small></div></div>`).join("")}
              ${o.payment_status === "pendente" ? `<p class="notice">Aguardando pagamento. Os +${o.points_to_earn} pontos entram após a aprovação.</p>` : o.points_earned ? `<p class="notice">+${o.points_earned} pontos creditados por este pedido.</p>` : ""}
              ${timelineHTML(o)}
              ${o.status === "pedido_recebido" && o.payment_status === "pendente" ? `<button class="link" data-cancel="${o.id}">Cancelar pedido</button>` : ""}
            </div>
          </div>`).join("") : `<div class="empty">${BAG}<h4>Nenhum pedido ainda</h4><p>Quando você comprar, poderá acompanhar tudo por aqui.</p></div>`;
        FX.guardImages(pane);
        $$(".order-card header", pane).forEach((h) => h.addEventListener("click", () => h.parentElement.classList.toggle("open")));
        $$("[data-cancel]", pane).forEach((b) => b.addEventListener("click", async () => {
          if (!confirm("Cancelar este pedido? Estoque, cupom e pontos usados serão devolvidos.")) return;
          try { await Api.cancelOrder(b.dataset.cancel); FX.toast("Pedido cancelado"); await Store.setUser(await Api.me()); renderAccount(); }
          catch (ex) { FX.toast(ex.message, { type: "err" }); }
        }));
      } else if (tab === "points") {
        const l = await Api.loyalty();
        if (ui.accountTab !== tab) return;
        pane.innerHTML = l.history.length ? `<ul class="ledger">${l.history.map((h) => `
          <li><div>${esc(h.description)}<small>${fmtDate(h.created_at)}</small></div><span class="${h.points >= 0 ? "plus" : "minus"}">${h.points >= 0 ? "+" : ""}${h.points.toLocaleString("pt-BR")}</span></li>`).join("")}</ul>`
          : `<p class="notice">Seu extrato aparecerá aqui.</p>`;
        pane.insertAdjacentHTML("beforeend", `<p class="notice">Cada ponto vale ${money(l.rules.point_value_cents)}. Resgate mínimo de ${l.rules.min_redeem} pontos, até ${l.rules.max_redeem_percent}% do valor dos produtos.</p>`);
      } else {
        const u = Store.state.user;
        pane.innerHTML = `
          <form class="profile-form" id="profileForm">
            <label class="field"><input name="name" value="${esc(u.name)}" required minlength="2" placeholder=" "/><span>Nome</span></label>
            <label class="field"><input value="${esc(u.email)}" disabled placeholder=" "/><span>E-mail</span></label>
            <label class="field"><input name="phone" value="${esc(u.phone || "")}" placeholder=" "/><span>Celular</span></label>
            <button class="btn btn--wine"><span>Salvar alterações</span></button>
          </form>
          <button class="btn btn--outline btn--block" id="logoutBtn" style="margin-top:16px"><span>Sair da conta</span></button>`;
        $("#profileForm").addEventListener("submit", async (e) => {
          e.preventDefault();
          const f = e.currentTarget, btn = f.querySelector("button");
          btn.classList.add("loading");
          try { await Store.setUser(await Api.updateMe({ name: f.name.value.trim(), phone: f.phone.value.trim() || null })); FX.toast("Dados atualizados"); }
          catch (ex) { FX.toast(ex.message, { type: "err" }); }
          finally { btn.classList.remove("loading"); }
        });
        $("#logoutBtn").addEventListener("click", () => {
          Api.setToken(null); Store.setUser(null); closeLayers(); FX.toast("Você saiu da sua conta");
        });
      }
    } catch (ex) {
      pane.innerHTML = `<p class="small-msg err">${esc(ex.message)}</p>`;
    }
  }

  function renderClub() {
    const u = Store.state.user;
    $$(".tier").forEach((t) => t.classList.toggle("current", !!u && t.classList.contains(`tier--${u.loyalty.tier.key}`)));
    $("#clubCta").innerHTML = u
      ? `<button class="btn btn--gold" id="myPoints"><span>Ver meus ${u.loyalty.points.toLocaleString("pt-BR")} pontos</span></button>`
      : `<button class="btn btn--gold magnetic" data-open-auth="register">Entrar para o clube</button><button class="btn btn--ghost-light" data-open-auth="login">Já sou membro</button>`;
    $("#myPoints")?.addEventListener("click", () => { ui.accountTab = "points"; openLayer("accountDrawer"); });
  }

  /* Reage a mudanças de estado */
  Store.on((what) => {
    renderBadges();
    if (what === "cart" && $("#cartDrawer").classList.contains("open")) renderCart();
    if (what === "favs") {
      if ($("#favDrawer").classList.contains("open")) renderFavs();
      $$("[data-like]").forEach((b) => refreshLikeButtons(b.dataset.like));
    }
    if (what === "user") {
      renderClub();
      $$(".card__pts").forEach((el) => {
        const card = el.closest(".card"); const p = card && Store.state.products.get(card.dataset.id);
        if (p) el.textContent = `+${pointsPreview(priceOf(p))} pontos Santo Club`;
      });
      if ($("#accountDrawer").classList.contains("open")) renderAccount();
      if ($("#cartDrawer").classList.contains("open")) requestQuote();
    }
  });

  boot();
})();
