import { useEffect, useRef, useState } from "react";

import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { api } from "@/services/api";
import type { Quote } from "@/types";

/**
 * Pede ao servidor o cálculo oficial da sacola (preços, cupom, pontos, frete).
 * Se o cupom ou o resgate de pontos ficar inválido, desfaz a opção e recalcula.
 */
export function useQuote() {
  const { lines, options, setOptions, payload } = useCart();
  const { user } = useAuth();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState("");
  const [couponError, setCouponError] = useState("");
  const [loading, setLoading] = useState(false);
  const reqId = useRef(0);

  const signature = JSON.stringify([lines.map((l) => [l.key, l.qty]), options, user?.id, user?.loyalty.points]);

  useEffect(() => {
    if (!lines.length) {
      setQuote(null);
      setError("");
      return;
    }
    const id = ++reqId.current;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const q = await api.quote({
          items: payload(),
          shipping_method: options.shipping,
          coupon_code: options.coupon || null,
          redeem_points: options.redeem,
        });
        if (id !== reqId.current) return;
        setQuote(q);
        setError("");
        if (options.coupon) setCouponError("");
      } catch (e: any) {
        if (id !== reqId.current) return;
        const msg: string = e?.message ?? "Erro ao calcular";
        if (options.coupon && /cupom/i.test(msg)) {
          setCouponError(msg);
          setOptions({ coupon: "" });
          return;
        }
        if (options.redeem && /pontos/i.test(msg)) {
          setOptions({ redeem: 0 });
          return;
        }
        setQuote(null);
        setError(msg);
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return { quote, error, couponError, setCouponError, loading };
}
