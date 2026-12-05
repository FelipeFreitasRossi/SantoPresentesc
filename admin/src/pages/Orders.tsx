import { useCallback, useEffect, useRef, useState } from "react";

import { Icon } from "../components/Icon";
import { Button, Card, Empty, ErrorBox, Loading, PageHead, StatusPill } from "../components/ui";
import { api } from "../lib/api";
import { dateTime, money } from "../lib/format";
import { useLiveReload, useRealtime } from "../lib/realtime";
import { navigate, useLocation } from "../lib/router";
import type { Order } from "../lib/types";

const FILTERS: [string, string][] = [
  ["", "Todos"],
  ["aguardando_pagamento", "Aguardando pagamento"],
  ["pagamento_aprovado", "Para enviar"],
  ["preparando", "Preparando"],
  ["enviado", "Enviados"],
  ["saiu_para_entrega", "Saiu para entrega"],
  ["entregue", "Entregues"],
  ["cancelado", "Cancelados"],
  ["pago_apos_cancelamento", "Pago após cancelamento"],
];

export default function Orders() {
  const { search } = useLocation();
  const status = search.get("status") ?? "";
  const [q, setQ] = useState("");
  const qRef = useRef("");
  qRef.current = q;
  const [items, setItems] = useState<Order[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setItems(await api.orders(status || undefined, qRef.current.trim() || undefined));
      setError("");
    } catch (e: any) {
      setError(e?.message ?? "Erro ao carregar pedidos");
    }
  }, [status]);

  useEffect(() => {
    setItems(null);
    load();
  }, [load]);

  // Tempo real: a lista se atualiza sozinha e os pedidos novos piscam por alguns segundos
  const { subscribe, clearUnseen } = useRealtime();
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  useEffect(() => {
    clearUnseen();
  }, [clearUnseen, items]);
  useEffect(
    () =>
      subscribe((m) => {
        if (m.type !== "order" || m.event !== "paid") return;
        const id = m.order.id;
        setTimeout(clearUnseen, 0); // já está vendo a lista: não precisa do contador
        setFresh((s) => new Set(s).add(id));
        setTimeout(() => setFresh((s) => {
          const n = new Set(s);
          n.delete(id);
          return n;
        }), 8000);
      }),
    [subscribe, clearUnseen],
  );
  useLiveReload(load);

  const setStatus = (s: string) => navigate(s ? `/pedidos?status=${s}` : "/pedidos", { replace: true });

  return (
    <>
      <PageHead
        title="Pedidos"
        subtitle="Clique num pedido para ver itens, endereço, pagamento e avançar o status."
        actions={
          <Button variant="outline" icon="refresh" onClick={load}>
            Atualizar
          </Button>
        }
      />
      <div className="filters">
        {FILTERS.map(([k, l]) => (
          <button key={k} className={`chip${status === k ? " on" : ""}`} onClick={() => setStatus(k)}>
            {l}
          </button>
        ))}
      </div>
      <form
        className="search"
        onSubmit={(e) => {
          e.preventDefault();
          load();
        }}
      >
        <Icon name="search" />
        <input placeholder="Buscar pelo número do pedido (ex.: SP-1042)" value={q} onChange={(e) => setQ(e.target.value)} />
        {q && (
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              setQ("");
              qRef.current = "";
              load();
            }}
            aria-label="Limpar"
          >
            <Icon name="close" size={16} />
          </button>
        )}
      </form>

      {error && <ErrorBox text={error} onRetry={load} />}
      <Card pad={false}>
        {!items ? (
          <Loading />
        ) : items.length === 0 ? (
          <Empty icon="bag" title="Nenhum pedido aqui" text="Mude o filtro ou a busca." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Pedido</th>
                  <th>Cliente</th>
                  <th>Data</th>
                  <th>Pagamento</th>
                  <th>Status</th>
                  <th className="right">Total</th>
                </tr>
              </thead>
              <tbody>
                {items.map((o) => (
                  <tr key={o.id} className={`row-link${fresh.has(o.id) ? " row-new" : ""}`} onClick={() => navigate(`/pedidos/${o.id}`)}>
                    <td className="strong">
                      {o.number}
                      {o.redeem_points > 0 && (
                        <span className="tag-gold" title="Pedido com resgate de pontos">
                          ★ resgate
                        </span>
                      )}
                    </td>
                    <td>{o.customer_name || "—"}</td>
                    <td className="muted">{dateTime(o.created_at)}</td>
                    <td>{o.payment_method === "pix" ? "Pix" : "Cartão"}</td>
                    <td>
                      <StatusPill order={o} />
                    </td>
                    <td className="right strong">{money(o.total_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
