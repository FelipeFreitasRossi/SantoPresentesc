/*
 * Atualizações em tempo real dos pedidos do cliente (WebSocket).
 * Quando a loja confirma o pagamento ou muda o status, a tela atualiza sozinha e aparece um aviso.
 */
import { router } from "expo-router";
import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from "react";
import { AppState } from "react-native";

import { useAuth } from "@/contexts/AuthContext";
import { useFx } from "@/contexts/FxContext";
import { API_URL } from "@/services/config";
import { haptic } from "@/services/haptics";
import { setupPushHandlers } from "@/services/push";
import { tokenStore } from "@/services/storage";
import type { Order } from "@/types";

export type OrderEventName = "created" | "paid" | "status" | "cancelled" | "late_payment" | "duplicate_payment";
export type RealtimeMessage = { type: "order"; event: OrderEventName; order: Order } | { type: "resync" };

interface Ctx {
  subscribe(fn: (m: RealtimeMessage) => void): () => void;
}
const RealtimeCtx = createContext<Ctx>({ subscribe: () => () => {} });

function messageFor(event: OrderEventName, o: Order): string | null {
  if (event === "paid") return `Pagamento do pedido ${o.number} aprovado!`;
  if (event === "cancelled") return `Pedido ${o.number} cancelado`;
  if (event !== "status") return null;
  switch (o.status) {
    case "preparando":
      return `Seu pedido ${o.number} está sendo preparado`;
    case "enviado":
      return `Seu pedido ${o.number} foi enviado${o.tracking_code ? ` · rastreio ${o.tracking_code}` : ""}`;
    case "saiu_para_entrega":
      return `Seu pedido ${o.number} saiu para entrega`;
    case "entregue":
      return `Pedido ${o.number} entregue. Aproveite!`;
    default:
      return `Pedido ${o.number}: ${o.status_label}`;
  }
}

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user, refresh } = useAuth();
  const fx = useFx();
  const subs = useRef(new Set<(m: RealtimeMessage) => void>());
  const fxRef = useRef(fx);
  fxRef.current = fx;
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  const emit = useCallback((m: RealtimeMessage) => subs.current.forEach((fn) => fn(m)), []);

  // Toque na notificação do celular → abre Meus pedidos
  useEffect(() => {
    let off = () => {};
    setupPushHandlers().then((fn) => (off = fn)).catch(() => {});
    return () => off();
  }, []);
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    let ws: WebSocket | null = null;
    let stopped = false;
    let retry = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;
    let hadConnection = false;

    const connect = async () => {
      const token = await tokenStore.get();
      if (!token || stopped) return;
      ws = new WebSocket(API_URL.replace(/^http/, "ws") + `/ws?token=${encodeURIComponent(token)}`);
      ws.onopen = () => {
        retry = 0;
        if (hadConnection) emit({ type: "resync" }); // pode ter perdido algo enquanto estava desconectado
        hadConnection = true;
        clearInterval(ping);
        ping = setInterval(() => {
          try {
            ws?.send("ping");
          } catch {
            /* reconecta no onclose */
          }
        }, 30000);
      };
      ws.onmessage = (e) => {
        let m: any;
        try {
          m = JSON.parse(String(e.data));
        } catch {
          return;
        }
        if (m?.type !== "order" || !m.order) return;
        emit(m as RealtimeMessage);
        const text = messageFor(m.event, m.order as Order);
        if (text) {
          haptic.success();
          fxRef.current.toast(text, {
            action: { label: "Ver", onPress: () => router.navigate({ pathname: "/profile", params: { tab: "orders" } }) },
          });
        }
        if (m.event === "paid" || m.event === "cancelled") refreshRef.current(); // pontos do Santo Club mudaram
      };
      ws.onclose = (e: any) => {
        clearInterval(ping);
        if (stopped || e?.code === 4401) return;
        retry += 1;
        timer = setTimeout(connect, Math.min(15000, 1000 * 2 ** Math.min(retry, 4)));
      };
      ws.onerror = () => ws?.close();
    };
    connect();

    // App voltou do segundo plano: reconecta na hora (o sistema costuma derrubar a conexão)
    const sub = AppState.addEventListener("change", (st) => {
      if (st === "active" && (!ws || ws.readyState === WebSocket.CLOSED)) {
        clearTimeout(timer);
        retry = 0;
        connect();
      }
    });
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(ping);
      sub.remove();
      ws?.close();
    };
  }, [userId, emit]);

  const subscribe = useCallback((fn: (m: RealtimeMessage) => void) => {
    subs.current.add(fn);
    return () => {
      subs.current.delete(fn);
    };
  }, []);

  return <RealtimeCtx.Provider value={{ subscribe }}>{children}</RealtimeCtx.Provider>;
}

/** Chama `fn` a cada atualização de pedido (ou "resync" depois de reconectar). */
export function useOrderUpdates(fn: (m: RealtimeMessage) => void) {
  const { subscribe } = useContext(RealtimeCtx);
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => subscribe((m) => ref.current(m)), [subscribe]);
}
