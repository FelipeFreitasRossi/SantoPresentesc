/* Efeitos visuais e microinterações reutilizáveis. */
(function () {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Imagem reserva elegante quando a foto não carrega */
  const PALETTES = [["#5a1630", "#b98b4e"], ["#3d0f21", "#dcb97f"], ["#7a2343", "#f0e7db"], ["#1d1418", "#b98b4e"]];
  function placeholder(label = "", seed = 0) {
    const [a, b] = PALETTES[Math.abs(seed) % PALETTES.length];
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 500'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${a}'/><stop offset='1' stop-color='${b}'/></linearGradient></defs><rect width='400' height='500' fill='url(#g)'/><g fill='none' stroke='rgba(255,255,255,.55)' stroke-width='3' transform='translate(150 170) scale(1.6)'><rect x='10' y='24' width='44' height='32' rx='3'/><rect x='7' y='17' width='50' height='9' rx='2'/><path d='M32 17v39'/><path d='M32 17c-4-9-15-10-15-3 0 4 8 3 15 3zm0 0c4-9 15-10 15-3 0 4-8 3-15 3z'/></g></svg>`;
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }
  function hash(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }
  function guardImages(root = document) {
    root.querySelectorAll("img:not([data-guarded])").forEach((img) => {
      img.dataset.guarded = "1";
      const swap = () => {
        if (img.dataset.swapped) return;
        img.dataset.swapped = "1";
        img.src = placeholder(img.dataset.label || "", hash(img.alt || img.dataset.fallback || ""));
      };
      img.addEventListener("error", swap);
      if (img.complete && img.naturalWidth === 0 && img.src) swap();
    });
  }

  /* Revelar ao rolar */
  const revealIO = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); revealIO.unobserve(e.target); } });
  }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }) : null;
  function observeReveal(root = document) {
    root.querySelectorAll(".reveal:not(.in)").forEach((el) => revealIO ? revealIO.observe(el) : el.classList.add("in"));
  }

  /* Contadores animados */
  function countUp(el, to, ms = 1400) {
    if (reduce) { el.textContent = to.toLocaleString("pt-BR"); return; }
    const from = Number(String(el.textContent).replace(/\D/g, "")) || 0;
    const t0 = performance.now();
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / ms);
      const v = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 4)));
      el.textContent = v.toLocaleString("pt-BR");
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* Produto voando até a sacola */
  function flyToCart(img, target) {
    if (!img || !target || reduce) return Promise.resolve();
    const a = img.getBoundingClientRect();
    const b = target.getBoundingClientRect();
    const fly = img.cloneNode();
    fly.className = "flyer";
    fly.removeAttribute("loading");
    const size = Math.min(a.width, 160);
    Object.assign(fly.style, { left: `${a.left + a.width / 2 - size / 2}px`, top: `${a.top + a.height / 2 - size / 2}px`, width: `${size}px`, height: `${size * 1.2}px` });
    document.body.appendChild(fly);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2);
    const dy = b.top + b.height / 2 - (a.top + a.height / 2);
    const anim = fly.animate([
      { transform: "translate(0,0) scale(1) rotate(0)", opacity: 1, borderRadius: "14px" },
      { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 140}px) scale(.55) rotate(-12deg)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(.08) rotate(12deg)`, opacity: 0.4, borderRadius: "50%" },
    ], { duration: 900, easing: "cubic-bezier(.5,0,.3,1)" });
    return anim.finished.then(() => fly.remove()).catch(() => fly.remove());
  }

  function bump(el, cls = "shake") {
    if (!el) return;
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), 700);
  }

  /* Explosão de partículas (curtir) */
  function burst(el, colors = ["#5a1630", "#b98b4e", "#dcb97f", "#7a2343"]) {
    if (reduce || !el) return;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    for (let i = 0; i < 14; i++) {
      const p = document.createElement("span");
      p.className = "particle";
      const ang = (Math.PI * 2 * i) / 14 + Math.random() * 0.3;
      const dist = 34 + Math.random() * 26;
      const size = 4 + Math.random() * 5;
      Object.assign(p.style, { left: `${cx - size / 2}px`, top: `${cy - size / 2}px`, width: `${size}px`, height: `${size}px`, background: colors[i % colors.length] });
      document.body.appendChild(p);
      p.animate([
        { transform: "translate(0,0) scale(1)", opacity: 1 },
        { transform: `translate(${Math.cos(ang) * dist}px, ${Math.sin(ang) * dist}px) scale(0)`, opacity: 0 },
      ], { duration: 650 + Math.random() * 250, easing: "cubic-bezier(.2,.8,.3,1)" }).finished.then(() => p.remove()).catch(() => p.remove());
    }
  }

  /* Confete (compra confirmada) */
  function confetti(container, n = 90) {
    if (reduce) return;
    const colors = ["#5a1630", "#b98b4e", "#dcb97f", "#2f7a4f", "#f0e7db", "#7a2343"];
    for (let i = 0; i < n; i++) {
      const c = document.createElement("i");
      c.className = "confetti";
      Object.assign(c.style, {
        left: `${Math.random() * 100}%`, background: colors[i % colors.length],
        animationDuration: `${1.8 + Math.random() * 1.8}s`, animationDelay: `${Math.random() * 0.5}s`,
        transform: `rotate(${Math.random() * 360}deg)`,
      });
      container.appendChild(c);
      setTimeout(() => c.remove(), 4200);
    }
  }

  /* Botões magnéticos */
  function magnetic(root = document) {
    if (reduce || window.matchMedia("(hover: none)").matches) return;
    root.querySelectorAll(".magnetic").forEach((el) => {
      el.addEventListener("mousemove", (e) => {
        const r = el.getBoundingClientRect();
        el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.25}px, ${(e.clientY - r.top - r.height / 2) * 0.35}px)`;
      });
      el.addEventListener("mouseleave", () => { el.style.transform = ""; });
    });
  }

  /* Inclinação 3D suave nos cards */
  function tilt(card) {
    if (reduce || window.matchMedia("(hover: none)").matches) return;
    const media = card.querySelector(".card__media");
    if (!media) return;
    media.addEventListener("mousemove", (e) => {
      const r = media.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      media.style.transform = `perspective(900px) rotateY(${x * 6}deg) rotateX(${-y * 6}deg) translateY(-4px)`;
    });
    media.addEventListener("mouseleave", () => { media.style.transform = ""; });
  }

  /* Toasts */
  function toast(msg, { type = "ok", image, action } = {}) {
    const box = document.getElementById("toasts");
    const t = document.createElement("div");
    t.className = `toast ${type === "err" ? "err" : ""}`;
    const icon = image ? `<img src="${image}" alt="" />` : `<span class="ic">${type === "err" ? "!" : "✓"}</span>`;
    t.innerHTML = `${icon}<span></span>`;
    t.querySelector("span:last-child").textContent = msg;
    if (action) {
      const b = document.createElement("button");
      b.textContent = action.label;
      b.addEventListener("click", () => { action.fn(); close(); });
      t.appendChild(b);
    }
    box.appendChild(t);
    guardImages(t);
    while (box.children.length > 3) box.firstChild.remove();
    let closed = false;
    function close() { if (closed) return; closed = true; t.classList.add("out"); setTimeout(() => t.remove(), 400); }
    setTimeout(close, type === "err" ? 5000 : 3200);
  }

  window.FX = { placeholder, guardImages, observeReveal, countUp, flyToCart, bump, burst, confetti, magnetic, tilt, toast, reduce };
})();
