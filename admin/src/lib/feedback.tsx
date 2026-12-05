/* Avisos (toast) e caixa de confirmação do painel. */
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

type Toast = { id: number; text: string; type: "ok" | "err" };
type ConfirmReq = { title: string; message: string; confirm: string; danger?: boolean; resolve: (v: boolean) => void };

interface FeedbackCtx {
  toast: (text: string, type?: "ok" | "err") => void;
  confirm: (opts: { title: string; message: string; confirm?: string; danger?: boolean }) => Promise<boolean>;
}

const Ctx = createContext<FeedbackCtx | null>(null);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [req, setReq] = useState<ConfirmReq | null>(null);
  const seq = useRef(0);

  const toast = useCallback((text: string, type: "ok" | "err" = "ok") => {
    const id = ++seq.current;
    setToasts((t) => [...t, { id, text, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), type === "err" ? 5200 : 3200);
  }, []);

  const confirm = useCallback(
    (o: { title: string; message: string; confirm?: string; danger?: boolean }) =>
      new Promise<boolean>((resolve) => setReq({ title: o.title, message: o.message, confirm: o.confirm ?? "Confirmar", danger: o.danger, resolve })),
    [],
  );

  const close = (v: boolean) => {
    req?.resolve(v);
    setReq(null);
  };

  return (
    <Ctx.Provider value={{ toast, confirm }}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.type}`}>
            {t.text}
          </div>
        ))}
      </div>
      {req && (
        <div className="modal-back" onMouseDown={() => close(false)}>
          <div className="modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
            <h3>{req.title}</h3>
            <p>{req.message}</p>
            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => close(false)}>
                Voltar
              </button>
              <button className={`btn ${req.danger ? "btn-danger" : "btn-primary"}`} onClick={() => close(true)} autoFocus>
                {req.confirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

export function useFeedback() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useFeedback fora do FeedbackProvider");
  return c;
}
