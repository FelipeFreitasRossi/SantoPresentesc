import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

import { STATUS_LABEL } from "../lib/format";
import type { Order } from "../lib/types";
import { Icon, type IconName } from "./Icon";

type BtnVariant = "primary" | "ghost" | "outline" | "danger" | "dark";

export function Button({
  variant = "primary", icon, loading, small, children, className = "", ...rest
}: { variant?: BtnVariant; icon?: IconName; loading?: boolean; small?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button className={`btn btn-${variant}${small ? " btn-sm" : ""} ${className}`} disabled={loading || rest.disabled} {...rest}>
      {loading ? <span className="spinner" /> : icon ? <Icon name={icon} size={small ? 15 : 17} /> : null}
      {children}
    </button>
  );
}

export function Field({ label, hint, error, ...rest }: { label: string; hint?: ReactNode; error?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <input className={`input${error ? " input-err" : ""}`} {...rest} />
      {error ? <span className="field-err">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

export function TextArea({ label, hint, ...rest }: { label: string; hint?: ReactNode } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <textarea className="input textarea" {...rest} />
      {hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

export function Select({ label, children, ...rest }: { label: string; children: ReactNode } & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <select className="input" {...rest}>
        {children}
      </select>
    </label>
  );
}

export function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="switch-row">
      <span>
        <span className="switch-label">{label}</span>
        {hint && <span className="field-hint">{hint}</span>}
      </span>
      <button type="button" role="switch" aria-checked={checked} className={`switch${checked ? " on" : ""}`} onClick={() => onChange(!checked)}>
        <span />
      </button>
    </label>
  );
}

export function Card({ title, actions, children, className = "", pad = true }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="card-head">
          {title && <h2>{title}</h2>}
          {actions && <div className="card-actions">{actions}</div>}
        </header>
      )}
      <div className={pad ? "card-body" : ""}>{children}</div>
    </section>
  );
}

export function PageHead({ title, subtitle, actions, back }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; back?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        {back}
        <h1>{title}</h1>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function StatusPill({ order }: { order: Pick<Order, "status" | "payment_status"> }) {
  let cls = "pill-neutral";
  let label = STATUS_LABEL[order.status] ?? order.status;
  if (order.payment_status === "pago_apos_cancelamento") {
    cls = "pill-alert";
    label = "Pago após cancelamento";
  } else if (order.status === "cancelado") cls = "pill-err";
  else if (order.status === "entregue") cls = "pill-ok";
  else if (order.status === "pedido_recebido") cls = "pill-wait";
  else if (order.status === "pagamento_aprovado") cls = "pill-go";
  return <span className={`pill ${cls}`}>{label}</span>;
}

export function Loading({ text = "Carregando…" }: { text?: string }) {
  return (
    <div className="loading">
      <span className="spinner spinner-dark" /> {text}
    </div>
  );
}

export function Empty({ icon = "search", title, text, action }: { icon?: IconName; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon name={icon} size={22} />
      </div>
      <strong>{title}</strong>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function ErrorBox({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <div className="error-box">
      <Icon name="alert" size={18} />
      <span>{text}</span>
      {onRetry && (
        <Button variant="outline" small onClick={onRetry}>
          Tentar de novo
        </Button>
      )}
    </div>
  );
}
