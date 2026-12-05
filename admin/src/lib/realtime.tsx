/*
 * Tempo real no painel: conecta no WebSocket da API e avisa as páginas quando um pedido muda.
 * Só PAGAMENTO APROVADO toca o sininho e avisa (pedido criado e ainda sem pagamento atualiza a tela em silêncio).
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

import { API_URL, tokenStore } from "./api";
import { useAuth } from "./auth";
import { playBell, unlockAudio } from "./bell";
import { useFeedback } from "./feedback";
import { money } from "./format";
import { navigate } from "./router";

export interface OrderEvent {
  type: "order";
  event: "created" | "paid" | "status" | "cancelled" | "late_payment" | "duplicate_payment";
  title: string;
  order: {
    id: string;
    number: string;
    total_cents: number;
    status: string;
    status_label?: string;
    payment_status: string;
    payment_method?: string;
    customer_name: string;
    redeem_points?: number;
  };
}
export type RealtimeMessage = OrderEvent | { type: "resync" };
type Status = "connecting" | "online" | "offline";

interface Ctx {
  status: Status;
  unseen: number;
  clearUnseen: () => void;
  sound: boolean;
  setSound: (v: boolean) => void;
  notifyPermission: NotificationPermission | "unsupported";
  askNotifications: () => void;
  subscribe: (fn: (m: RealtimeMessage) => void) => () => void;
}

const RealtimeCtx = createContext<Ctx | null>(null);
const SOUND_KEY = "sp_admin_sound";
const BASE_TITLE = "Painel · SantoPresentesc";

const readSound = () => {
  try {
    return localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
};

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { toast } = useFeedback();
  const [status, setStatus] = useState<Status>("connecting");
  const [unseen, setUnseen] = useState(0);
  const [sound, setSoundState] = useState(readSound);
  const [notifyPermission, setPerm] = useState<NotificationPermission | "unsupported">(
    typeof Notification === "undefined" ? "unsupported" : Notification.permission,
  );
  const subs = useRef(new Set<(m: RealtimeMessage) => void>());
  const soundRef = useRef(sound);
  soundRef.current = sound;

  const emit = useCallback((m: RealtimeMessage) => subs.current.forEach((fn) => fn(m)), []);

  const setSound = (v: boolean) => {
    setSoundState(v);
    try {
      localStorage.setItem(SOUND_KEY, v ? "on" : "off");
    } catch {
      /* ignore */
    }
    if (v) {
      unlockAudio();
      playBell("new");
    }
  };

  const askNotifications = () => {
    if (typeof Notification === "undefined") return;
    unlockAudio();
    Notification.requestPermission().then(setPerm).catch(() => {});
  };

  // Libera o som na primeira interação (exigência dos navegadores)
  useEffect(() => {
    const once = () => unlockAudio();
    window.addEventListener("pointerdown", once, { once: true });
    window.addEventListener("keydown", once, { once: true });
    return () => {
      window.removeEventListener("pointerdown", once);
      window.removeEventListener("keydown", once);
    };
  }, []);

  // Título da aba com contador: "(2) Painel…"
  useEffect(() => {
    document.title = unseen ? `(${unseen}) ${BASE_TITLE}` : BASE_TITLE;
  }, [unseen]);

  const handle = useCallback(
    (m: OrderEvent) => {
      const o = m.order;
      // Avisa só quando o dinheiro entra (e nos alertas de pagamento: após cancelamento ou em dobro)
      const loud = m.event === "paid" || m.event === "late_payment" || m.event === "duplicate_payment";
      if (!loud) return;
      if (m.event === "paid") setUnseen((n) => n + 1);
      if (soundRef.current) playBell(m.event === "paid" ? "new" : "alert");
      const text =
        m.event === "paid"
          ? `Pagamento aprovado! ${o.number} · ${o.customer_name} · ${money(o.total_cents)}`
          : `${m.title}: ${o.number}. Confira no painel.`;
      toast(text, m.event === "late_payment" || m.event === "duplicate_payment" ? "err" : "ok");
      if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) {
        try {
          const n = new Notification(m.title, { body: text, icon: "/favicon.png", tag: `${o.id}-${m.event}` });
          n.onclick = () => {
            window.focus();
            navigate(`/pedidos/${o.id}`);
            n.close();
          };
        } catch {
          /* alguns navegadores só permitem notificação via service worker */
        }
      }
    },
    [toast],
  );

  // Conexão com reconexão automática
  useEffect(() => {
    if (!user) return;
    let ws: WebSocket | null = null;
    let stopped = false;
    let retry = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let hadConnection = false;

    const connect = () => {
      const token = tokenStore.get();
      if (!token || stopped) return;
      setStatus("connecting");
      const url = API_URL.replace(/^http/, "ws") + `/ws?token=${encodeURIComponent(token)}`;
      ws = new WebSocket(url);
      ws.onopen = () => {
        retry = 0;
        setStatus("online");
        if (hadConnection) emit({ type: "resync" }); // perdeu algo enquanto estava fora: recarrega
        hadConnection = true;
      };
      ws.onmessage = (e) => {
        let m: any;
        try {
          m = JSON.parse(e.data);
        } catch {
          return;
        }
        if (m?.type === "order") {
          handle(m as OrderEvent);
          emit(m as OrderEvent);
        }
      };
      ws.onclose = (e) => {
        setStatus("offline");
        if (stopped || e.code === 4401) return;
        retry += 1;
        timer = setTimeout(connect, Math.min(15000, 1000 * 2 ** Math.min(retry, 4)));
      };
      ws.onerror = () => ws?.close();
    };
    connect();

    // volta da suspensão do computador / aba: reconecta na hora
    const wake = () => {
      if (document.visibilityState === "visible" && (!ws || ws.readyState === WebSocket.CLOSED)) {
        clearTimeout(timer);
        connect();
      }
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      ws?.close();
    };
  }, [user, emit, handle]);

  const clearUnseen = useCallback(() => setUnseen(0), []);

  const subscribe = useCallback((fn: (m: RealtimeMessage) => void) => {
    subs.current.add(fn);
    return () => {
      subs.current.delete(fn);
    };
  }, []);

  return (
    <RealtimeCtx.Provider value={{ status, unseen, clearUnseen, sound, setSound, notifyPermission, askNotifications, subscribe }}>
      {children}
    </RealtimeCtx.Provider>
  );
}

export function useRealtime() {
  const c = useContext(RealtimeCtx);
  if (!c) throw new Error("useRealtime fora do RealtimeProvider");
  return c;
}

/** Recarrega os dados da página quando chega um evento que interessa (com um pequeno atraso para agrupar). */
export function useLiveReload(reload: () => void, filter: (m: RealtimeMessage) => boolean = () => true) {
  const { subscribe } = useRealtime();
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const filterRef = useRef(filter);
  filterRef.current = filter;
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const off = subscribe((m) => {
      if (m.type !== "resync" && !filterRef.current(m)) return;
      clearTimeout(t);
      t = setTimeout(() => reloadRef.current(), 250);
    });
    return () => {
      off();
      clearTimeout(t);
    };
  }, [subscribe]);
}
