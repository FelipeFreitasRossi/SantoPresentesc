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
          cep: options.cep.replace(/\D/g, "").length === 8 ? options.cep : null,
          shipping_service: options.shipping,
          coupon_code: options.coupon || null,
        });
        if (id !== reqId.current) return;
        setQuote(q);
        setError("");
        if (options.coupon) setCouponError("");
      } catch (e: any) {
        if (id !== reqId.current) return;
        const msg: string = e?.message ?? "Erro ao calcular";
        if (options.coupon && /cupo(m|ns)/i.test(msg)) {
          setCouponError(msg);
          setOptions({ coupon: "" });
          return;
        }
        if (options.shipping && /entrega|transportadora|CEP/i.test(msg)) {
          setOptions({ shipping: null });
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
