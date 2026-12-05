import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import type { CartItemPayload } from "@/services/api";
import { priceOf } from "@/services/format";
import { localStore } from "@/services/storage";
import type { CartLine, Order, Product } from "@/types";

const CART_KEY = "santo.cart";

export interface CheckoutOptions {
  coupon: string;
  /** CEP de entrega (preenchido no checkout) */
  cep: string;
  /** id da opção de entrega escolhida */
  shipping: string | null;
}

const EMPTY_OPTIONS: CheckoutOptions = { coupon: "", cep: "", shipping: null };

/** Estoque disponível da peça no tamanho escolhido. */
export function stockFor(p: Product, size: string | null): number {
  if (p.sizes?.length) return p.sizes.find((s) => s.size === size)?.stock ?? 0;
  return p.stock;
}

interface CartContextValue {
  lines: CartLine[];
  ready: boolean;
  count: number;
  subtotal: number;
  /** reward = resgatar com pontos do Santo Club (peça sai por R$ 0) */
  add(product: Product, variant: string | null, qty?: number, reward?: boolean): { ok: boolean; added: number };
  /** Pontos que os resgates da sacola vão consumir */
  rewardPoints: number;
  setQty(key: string, qty: number): void;
  remove(key: string): CartLine | undefined;
  restore(line: CartLine): void;
  clear(): void;
  payload(): CartItemPayload[];
  options: CheckoutOptions;
  setOptions(patch: Partial<CheckoutOptions>): void;
  lastOrder: Order | null;
  setLastOrder(o: Order | null): void;
}

const CartContext = createContext<CartContextValue | null>(null);
const lineKey = (id: string, variant: string | null, reward = false) => `${id}::${variant ?? ""}${reward ? "::pts" : ""}`;

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  const [options, setOpts] = useState<CheckoutOptions>(EMPTY_OPTIONS);
  const [lastOrder, setLastOrder] = useState<Order | null>(null);
  const linesRef = useRef(lines);
  linesRef.current = lines;

  useEffect(() => {
    localStore.get<CartLine[]>(CART_KEY, []).then((saved) => {
      setLines(saved);
      setReady(true);
    });
  }, []);

  const commit = useCallback((next: CartLine[]) => {
    linesRef.current = next;
    setLines(next);
    localStore.set(CART_KEY, next);
  }, []);

  const add = useCallback(
    (p: Product, variant: string | null, qty = 1, reward = false) => {
      const key = lineKey(p.id, variant, reward);
      const current = linesRef.current;
      const existing = current.find((l) => l.key === key);
      const available = stockFor(p, variant);
      // mesma peça e tamanho, comprada e/ou resgatada, dividem o mesmo estoque
      const inCart = current.filter((l) => l.id === p.id && l.variant === variant).reduce((n, l) => n + l.qty, 0);
      const mine = existing ? existing.qty : 0;
      const allowed = Math.max(0, Math.min(qty, available - inCart, 20 - mine));
      if (allowed <= 0) return { ok: false, added: 0 };
      const price = reward ? 0 : priceOf(p);
      const next = existing
        ? current.map((l) => (l.key === key ? { ...l, qty: l.qty + allowed, price_cents: price, stock: available } : l))
        : [
            ...current,
            {
              key, id: p.id, slug: p.slug, name: p.name, image: p.images?.[0], price_cents: price, variant, qty: allowed, stock: available,
              ...(reward ? { reward: true, points_price: p.points_price ?? 0 } : {}),
            },
          ];
      commit(next);
      return { ok: true, added: allowed };
    },
    [commit],
  );

  const setQty = useCallback(
    (key: string, qty: number) => {
      commit(linesRef.current.map((l) => (l.key === key ? { ...l, qty: Math.max(1, Math.min(qty, l.stock, 20)) } : l)));
    },
    [commit],
  );

  const remove = useCallback(
    (key: string) => {
      const line = linesRef.current.find((l) => l.key === key);
      commit(linesRef.current.filter((l) => l.key !== key));
      return line;
    },
    [commit],
  );

  const restore = useCallback(
    (line: CartLine) => {
      if (linesRef.current.some((l) => l.key === line.key)) return;
      commit([...linesRef.current, line]);
    },
    [commit],
  );

  const clear = useCallback(() => {
    commit([]);
    setOpts(EMPTY_OPTIONS);
  }, [commit]);

  const payload = useCallback(
    () => linesRef.current.map((l) => ({ product_id: l.id, variant: l.variant, quantity: l.qty, reward: !!l.reward })),
    [],
  );

  const setOptions = useCallback((patch: Partial<CheckoutOptions>) => setOpts((o) => ({ ...o, ...patch })), []);

  const value = useMemo(
    () => ({
      lines,
      ready,
      count: lines.reduce((n, l) => n + l.qty, 0),
      subtotal: lines.reduce((n, l) => n + l.qty * l.price_cents, 0),
      rewardPoints: lines.reduce((n, l) => n + (l.reward ? l.qty * (l.points_price ?? 0) : 0), 0),
      add,
      setQty,
      remove,
      restore,
      clear,
      payload,
      options,
      setOptions,
      lastOrder,
      setLastOrder,
    }),
    [lines, ready, add, setQty, remove, restore, clear, payload, options, setOptions, lastOrder],
  );
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart precisa estar dentro de CartProvider");
  return ctx;
}
