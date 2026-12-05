import { useCallback, useEffect, useRef, useState } from "react";

import { Icon } from "../components/Icon";
import { Button, Card, Empty, ErrorBox, Loading, PageHead } from "../components/ui";
import { api } from "../lib/api";
import { useFeedback } from "../lib/feedback";
import { formatCpf, money, num, shortDate } from "../lib/format";
import type { Customer } from "../lib/types";

export default function Customers() {
  const [q, setQ] = useState("");
  const qRef = useRef("");
  qRef.current = q;
  const [items, setItems] = useState<Customer[] | null>(null);
  const [error, setError] = useState("");
  const [adjusting, setAdjusting] = useState<Customer | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await api.customers(qRef.current.trim() || undefined));
      setError("");
    } catch (e: any) {
      setError(e?.message ?? "Erro ao carregar clientes");
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  return (
    <>
      <PageHead title="Clientes" subtitle={items ? `${num(items.length)} cliente(s)${items.length >= 200 ? " (mostrando os 200 mais recentes)" : ""}` : undefined} />
      <form
        className="search"
        onSubmit={(e) => {
          e.preventDefault();
          load();
        }}
      >
        <Icon name="search" />
        <input placeholder="Buscar por nome, e-mail ou CPF e tecle Enter" value={q} onChange={(e) => setQ(e.target.value)} />
      </form>
      {error && <ErrorBox text={error} onRetry={load} />}
      <Card pad={false}>
        {!items ? (
          <Loading />
        ) : items.length === 0 ? (
          <Empty icon="users" title="Nenhum cliente encontrado" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Contato</th>
                  <th>CPF</th>
                  <th>Desde</th>
                  <th className="right">Pedidos pagos</th>
                  <th className="right">Total gasto</th>
                  <th className="right">Pontos</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {items.map((c) => (
                  <tr key={c.id}>
                    <td className="strong">{c.name}</td>
                    <td>
                      <div className="contact">
                        <a href={`mailto:${c.email}`}>{c.email}</a>
                        {c.phone && (
                          <a href={`https://wa.me/55${c.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">
                            {c.phone}
                          </a>
                        )}
                      </div>
                    </td>
                    <td className="mono">
                      {formatCpf(c.cpf)}
                      {c.cpf_verified_by === "receita" && <span className="tag-gold" title="Conferido na Receita Federal">✓ Receita</span>}
                    </td>
                    <td className="muted">{shortDate(c.created_at)}</td>
                    <td className="right">{num(c.paid_orders)}</td>
                    <td className="right strong">{money(c.spent_cents)}</td>
                    <td className="right">
                      <span className="tag-gold">★ {num(c.points)}</span>
                    </td>
                    <td className="right">
                      <Button variant="ghost" small onClick={() => setAdjusting(c)}>
                        Ajustar pontos
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {adjusting && (
        <AdjustPoints
          customer={adjusting}
          onClose={() => setAdjusting(null)}
          onDone={(points) => {
            setItems((list) => list?.map((x) => (x.id === adjusting.id ? { ...x, points } : x)) ?? null);
            setAdjusting(null);
          }}
        />
      )}
    </>
  );
}

/** Crédito/débito manual (cortesia, correção). Fica registrado no extrato do cliente. */
function AdjustPoints({ customer, onClose, onDone }: { customer: Customer; onClose: () => void; onDone: (points: number) => void }) {
  const { toast } = useFeedback();
  const [mode, setMode] = useState<1 | -1>(1);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const n = parseInt(amount || "0", 10);
  const after = customer.points + mode * n;

  const submit = async () => {
    if (!n) return toast("Informe a quantidade de pontos", "err");
    if (reason.trim().length < 3) return toast("Informe o motivo (aparece no extrato do cliente)", "err");
    if (after < 0) return toast("O cliente não tem pontos suficientes para esse débito", "err");
    setBusy(true);
    try {
      const r = await api.adjustPoints(customer.id, mode * n, reason.trim());
      toast(`Saldo de ${customer.name}: ${num(r.points)} pontos`);
      onDone(r.points);
    } catch (e: any) {
      toast(e?.message ?? "Erro ao ajustar pontos", "err");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-back" onMouseDown={onClose}>
      <div className="modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
        <h3>Ajustar pontos</h3>
        <p>
          {customer.name} tem <strong>{num(customer.points)} pontos</strong>. O ajuste fica registrado no extrato do cliente com o motivo informado.
        </p>
        <div className="seg">
          <button className={mode === 1 ? "on" : ""} onClick={() => setMode(1)}>
            Creditar
          </button>
          <button className={mode === -1 ? "on" : ""} onClick={() => setMode(-1)}>
            Debitar
          </button>
        </div>
        <div className="stack-sm mt">
          <label className="field">
            <span className="field-label">Pontos</span>
            <input className="input" inputMode="numeric" autoFocus value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 7))} placeholder="Ex.: 100" />
          </label>
          <label className="field">
            <span className="field-label">Motivo</span>
            <input className="input" maxLength={120} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: Cortesia de aniversário" />
          </label>
          {n > 0 && (
            <p className={after < 0 ? "form-err" : "muted small"}>
              Saldo depois do ajuste: <strong>{num(after)}</strong> pontos
            </p>
          )}
        </div>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <Button variant={mode === 1 ? "primary" : "danger"} loading={busy} onClick={submit}>
            {mode === 1 ? "Creditar pontos" : "Debitar pontos"}
          </Button>
        </div>
      </div>
    </div>
  );
}
