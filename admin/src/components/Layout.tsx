import { useEffect, useState, type ReactNode } from "react";

import { useAuth } from "../lib/auth";
import { useFeedback } from "../lib/feedback";
import { useRealtime } from "../lib/realtime";
import { Link, useLocation } from "../lib/router";
import { Icon, type IconName } from "./Icon";

const NAV: { to: string; label: string; icon: IconName }[] = [
  { to: "/", label: "Visão geral", icon: "home" },
  { to: "/pedidos", label: "Pedidos", icon: "bag" },
  { to: "/produtos", label: "Produtos", icon: "shirt" },
  { to: "/categorias", label: "Categorias", icon: "folder" },
  { to: "/cupons", label: "Cupons", icon: "tag" },
  { to: "/clientes", label: "Clientes", icon: "users" },
];

const STORE_URL = import.meta.env.VITE_STORE_URL;

export function Layout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { confirm } = useFeedback();
  const { path } = useLocation();
  const [open, setOpen] = useState(false);
  const live = useRealtime();

  useEffect(() => setOpen(false), [path]);

  const isActive = (to: string) => (to === "/" ? path === "/" : path === to || path.startsWith(to + "/"));

  const doLogout = async () => {
    if (await confirm({ title: "Sair do painel?", message: "Você precisará entrar de novo com e-mail e senha.", confirm: "Sair" })) logout();
  };

  return (
    <div className="shell">
      <aside className={`side${open ? " open" : ""}`}>
        <div className="side-brand">
          <img src="/logo-light.png" alt="SantoPresentesc" />
          <div>
            <strong>SantoPresentesc</strong>
            <span>Painel administrativo</span>
          </div>
        </div>
        <nav className="side-nav">
          {NAV.map((n) => (
            <Link key={n.to} to={n.to} className={`side-link${isActive(n.to) ? " active" : ""}`}>
              <Icon name={n.icon} size={18} />
              {n.label}
              {n.to === "/pedidos" && live.unseen > 0 && <span className="nav-badge">{live.unseen}</span>}
            </Link>
          ))}
        </nav>
        <div className="side-foot">
          <div className="live-box">
            <div className={`live-status ${live.status}`}>
              <span className="live-dot" />
              {live.status === "online" ? "Ao vivo" : live.status === "connecting" ? "Conectando…" : "Sem conexão — tentando de novo"}
            </div>
            <label className="live-row">
              <span>Som de pagamento aprovado</span>
              <button type="button" role="switch" aria-checked={live.sound} className={`switch switch-sm${live.sound ? " on" : ""}`} onClick={() => live.setSound(!live.sound)}>
                <span />
              </button>
            </label>
            {live.notifyPermission === "default" && (
              <button type="button" className="live-link" onClick={live.askNotifications}>
                Ativar avisos do navegador
              </button>
            )}
            {live.notifyPermission === "denied" && <span className="live-hint">Avisos do navegador bloqueados (libere no cadeado da barra de endereço).</span>}
          </div>
          {STORE_URL && (
            <a className="side-link" href={STORE_URL} target="_blank" rel="noreferrer">
              <Icon name="external" size={18} />
              Abrir a loja
            </a>
          )}
          <div className="side-user">
            <div className="avatar">{user?.name?.[0]?.toUpperCase() ?? "A"}</div>
            <div className="side-user-info">
              <strong>{user?.name}</strong>
              <span>{user?.email}</span>
            </div>
            <button className="icon-btn" onClick={doLogout} title="Sair" aria-label="Sair">
              <Icon name="logout" size={18} />
            </button>
          </div>
        </div>
      </aside>
      {open && <div className="side-back" onClick={() => setOpen(false)} />}
      <div className="main">
        <header className="topbar">
          <button className="icon-btn" onClick={() => setOpen(true)} aria-label="Abrir menu">
            <Icon name="menu" size={20} />
          </button>
          <img src="/logo.png" alt="" className="topbar-logo" />
          <strong>Painel</strong>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
