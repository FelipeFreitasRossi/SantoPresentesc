import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import type { CartItemPayload } from "@/services/api";
import { priceOf } from "@/services/format";
import { localStore } from "@/services/storage";
import type { CartLine, Order, Product, ShippingMethod } from "@/types";

const CART_KEY = "santo.cart";

export interface CheckoutOptions {
  coupon: string;
  redeem: number;
  shipping: ShippingMethod;
}

interface CartContextValue {
  lines: CartLine[];
  ready: boolean;
  count: number;
  subtotal: number;
  add(product: Product, variant: string | null, qty?: number): { ok: boolean; added: number };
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
const lineKey = (id: string, variant: string | null) => `${id}::${variant ?? ""}`;

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  const [options, setOpts] = useState<CheckoutOptions>({ coupon: "", redeem: 0, shipping: "standard" });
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
    (p: Product, variant: string | null, qty = 1) => {
      const key = lineKey(p.id, variant);
      const current = linesRef.current;
      const existing = current.find((l) => l.key === key);
      const inCart = current.filter((l) => l.id === p.id).reduce((n, l) => n + l.qty, 0);
      const allowed = Math.max(0, Math.min(qty, p.stock - inCart));
      if (allowed <= 0) return { ok: false, added: 0 };
      const price = priceOf(p);
      const next = existing
        ? current.map((l) => (l.key === key ? { ...l, qty: l.qty + allowed, price_cents: price, stock: p.stock } : l))
        : [
            ...current,
            { key, id: p.id, slug: p.slug, name: p.name, image: p.images?.[0], price_cents: price, variant, qty: allowed, stock: p.stock },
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
    setOpts({ coupon: "", redeem: 0, shipping: "standard" });
  }, [commit]);

  const payload = useCallback(
    () => linesRef.current.map((l) => ({ product_id: l.id, variant: l.variant, quantity: l.qty })),
    [],
  );

  const setOptions = useCallback((patch: Partial<CheckoutOptions>) => setOpts((o) => ({ ...o, ...patch })), []);

  const value = useMemo(
    () => ({
      lines,
      ready,
      count: lines.reduce((n, l) => n + l.qty, 0),
      subtotal: lines.reduce((n, l) => n + l.qty * l.price_cents, 0),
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
