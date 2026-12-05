import { useCallback, useEffect, useState } from "react";

import { Icon } from "../components/Icon";
import { Button, Card, ErrorBox, Loading, PageHead, StatusPill } from "../components/ui";
import { api, imageUrl } from "../lib/api";
import { useFeedback } from "../lib/feedback";
import { dateTime, formatCpf, money, NEXT_STATUS, num, PAYMENT_LABEL, STATUS_LABEL } from "../lib/format";
import { useLiveReload } from "../lib/realtime";
import { Link } from "../lib/router";
import type { Order } from "../lib/types";

const PAY: Record<string, string> = { pix: "Pix", credit_card: "Cartão de crédito" };
const FLOW = ["pedido_recebido", "pagamento_aprovado", "preparando", "enviado", "saiu_para_entrega", "entregue"];

export default function OrderDetail({ id }: { id: string }) {
  const { toast, confirm } = useFeedback();
  const [o, setO] = useState<Order | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [tracking, setTracking] = useState("");

  const load = useCallback(async () => {
    try {
      const d = await api.order(id);
      setO(d);
      setTracking(d.tracking_code ?? "");
      setError("");
    } catch (e: any) {
      setError(e?.message ?? "Erro ao carregar o pedido");
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);
  useLiveReload(load, (m) => m.type === "order" && m.order.id === id);

  const run = async (key: string, fn: () => Promise<Order>, ok: string) => {
    setBusy(key);
    try {
      await fn();
      toast(ok);
      await load();
    } catch (e: any) {
      toast(e?.message ?? "Não foi possível concluir", "err");
    } finally {
      setBusy(null);
    }
  };

  const back = (
    <Link to="/pedidos" className="back">
      <Icon name="chevron-left" size={16} /> Pedidos
    </Link>
  );

  if (!o) {
    return (
      <>
        <PageHead title="Pedido" back={back} />
        {error ? <ErrorBox text={error} onRetry={load} /> : <Loading />}
      </>
    );
  }

  const next = NEXT_STATUS[o.status];
  const pending = o.payment_status === "pendente" && o.status !== "cancelado";
  const addr = o.address;
  const showTracking = next?.status === "enviado" || o.status === "enviado" || o.status === "saiu_para_entrega";

  const copyAddress = () => {
    if (!addr) return;
    const text = `${o.customer?.name ?? ""}\n${addr.street}, ${addr.number}${addr.complement ? ` - ${addr.complement}` : ""}\n${addr.district} - ${addr.city}/${addr.state}\nCEP ${addr.cep}`;
    navigator.clipboard?.writeText(text).then(
      () => toast("Endereço copiado"),
      () => toast("Não foi possível copiar", "err"),
    );
  };

  return (
    <>
      <PageHead
        back={back}
        title={
          <span className="title-row">
            {o.number} <StatusPill order={o} />
          </span>
        }
        subtitle={`Criado em ${dateTime(o.created_at)} · ${PAY[o.payment_method] ?? o.payment_method} · pagamento ${PAYMENT_LABEL[o.payment_status]?.toLowerCase() ?? o.payment_status}`}
        actions={
          <Button variant="outline" icon="refresh" onClick={load}>
            Atualizar
          </Button>
        }
      />

      {o.payment_status === "pago_apos_cancelamento" && (
        <div className="alert-bar static">
          <Icon name="alert" size={20} />
          <span>
            <strong>O cliente pagou depois que o pedido foi cancelado.</strong> As peças já voltaram ao estoque. Estorne o pagamento no Mercado Pago ou combine com o cliente.
          </span>
        </div>
      )}

      {!!o.extra_payments?.length && (
        <div className="alert-bar static">
          <Icon name="alert" size={20} />
          <span>
            <strong>Este pedido foi pago mais de uma vez.</strong> Estorne no Mercado Pago o(s) pagamento(s) nº{" "}
            {o.extra_payments.map((p) => `${p.id} (${money(p.amount_cents)})`).join(", ")}.
          </span>
        </div>
      )}

      <div className="grid-2-1">
        <div className="stack">
          <Card title="Peças" pad={false}>
            <table className="table">
              <tbody>
                {o.items.map((l, i) => (
                  <tr key={i}>
                    <td>
                      <div className="prod-cell">
                        {l.image ? <img src={imageUrl(l.image)} alt="" /> : <div className="img-ph" />}
                        <div>
                          <div className="strong">{l.name}</div>
                          <div className="muted small">
                            {l.variant ? `Tamanho ${l.variant} · ` : ""}
                            {l.quantity}× {l.reward ? "resgate com pontos" : money(l.unit_price_cents)}
                          </div>
                        </div>
                        {l.reward && <span className="tag-gold">★ resgate</span>}
                      </div>
                    </td>
                    <td className="right strong">{l.reward ? `${num(l.points_cost ?? 0)} pts` : money(l.total_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="totals">
              <Line label="Subtotal" value={money(o.subtotal_cents)} />
              {o.coupon_discount_cents > 0 && <Line label={`Cupom ${o.coupon?.code ?? ""}`} value={`−${money(o.coupon_discount_cents)}`} />}
              {o.redeem_points > 0 && <Line label="Pontos usados em resgates" value={`${num(o.redeem_points)} pts`} />}
              <Line label={`Frete${o.shipping?.name ? ` · ${o.shipping.name}` : ""}`} value={o.shipping_cents ? money(o.shipping_cents) : "Grátis"} />
              <Line label="Total" value={money(o.total_cents)} big />
              <Line label={o.points_earned ? "Pontos creditados ao cliente" : "Pontos a creditar após o pagamento"} value={`+${num(o.points_earned || o.points_to_earn)} pts`} />
            </div>
          </Card>

          <Card title="Linha do tempo">
            <ol className="timeline">
              {(o.status === "cancelado" ? [...o.timeline.map((t) => t.status)] : FLOW).map((s) => {
                const hit = o.timeline.find((t) => t.status === s);
                return (
                  <li key={s} className={hit ? (s === "cancelado" ? "done err" : "done") : ""}>
                    <span className="dot" />
                    <div>
                      <strong>{STATUS_LABEL[s] ?? s}</strong>
                      <span className="muted small">{hit ? dateTime(hit.at) : "—"}</span>
                    </div>
                  </li>
                );
              })}
            </ol>
          </Card>
        </div>

        <div className="stack">
          <Card title="Ações">
            <div className="stack-sm">
              {pending && (
                <>
                  <Button variant="outline" icon="refresh" loading={busy === "refresh"} onClick={() => run("refresh", () => api.refreshPayment(o.id), "Status do pagamento atualizado")}>
                    Verificar pagamento no Mercado Pago
                  </Button>
                  <Button
                    loading={busy === "approve"}
                    onClick={async () => {
                      if (
                        await confirm({
                          title: "Confirmar pagamento manualmente?",
                          message: "Use só se você conferiu que o valor caiu na sua conta. Os pontos do cliente serão creditados.",
                          confirm: "Confirmar pagamento",
                        })
                      )
                        run("approve", () => api.setStatus(o.id, "pagamento_aprovado"), "Pagamento confirmado");
                    }}
                  >
                    Confirmar pagamento
                  </Button>
                </>
              )}
              {showTracking && (
                <label className="field">
                  <span className="field-label">Código de rastreio</span>
                  <input className="input mono" value={tracking} onChange={(e) => setTracking(e.target.value.toUpperCase())} placeholder="Ex.: AA123456789BR" />
                  {o.status !== "pagamento_aprovado" && o.status !== "preparando" && next && <span className="field-hint">Salvo junto com o próximo status.</span>}
                </label>
              )}
              {next && (
                <Button icon="truck" loading={busy === "next"} onClick={() => run("next", () => api.setStatus(o.id, next.status, tracking), `Pedido atualizado: ${STATUS_LABEL[next.status].toLowerCase()}`)}>
                  {next.label}
                </Button>
              )}
              {o.status === "pedido_recebido" && (
                <Button
                  variant="danger"
                  loading={busy === "cancel"}
                  onClick={async () => {
                    if (
                      await confirm({
                        title: "Cancelar pedido?",
                        message: "O estoque, o cupom e os pontos usados voltam. Esta ação não pode ser desfeita.",
                        confirm: "Cancelar pedido",
                        danger: true,
                      })
                    )
                      run("cancel", () => api.cancelOrder(o.id), "Pedido cancelado");
                  }}
                >
                  Cancelar pedido
                </Button>
              )}
              {!pending && !next && o.status !== "pedido_recebido" && <p className="muted">Nenhuma ação pendente para este pedido.</p>}
            </div>
          </Card>

          <Card title="Cliente">
            <div className="info">
              <strong>{o.customer?.name ?? o.customer_name}</strong>
              {o.customer?.cpf && (
                <span className="mono">
                  CPF {formatCpf(o.customer.cpf)}
                  {o.customer.cpf_verified_by === "receita" && <span className="tag-gold">✓ Receita</span>}
                </span>
              )}
              {o.customer?.email && <a href={`mailto:${o.customer.email}`}>{o.customer.email}</a>}
              {o.customer?.phone && (
                <a href={`https://wa.me/55${o.customer.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">
                  WhatsApp: {o.customer.phone}
                </a>
              )}
              <span className="muted small">{num(o.customer_orders ?? 1)} pedido(s) na loja</span>
            </div>
          </Card>

          {addr && (
            <Card title="Entrega" actions={<Button variant="ghost" small onClick={copyAddress}>Copiar</Button>}>
              <div className="info">
                <strong>
                  {addr.street}, {addr.number}
                  {addr.complement ? ` · ${addr.complement}` : ""}
                </strong>
                <span>
                  {addr.district} · {addr.city}/{addr.state}
                </span>
                <span>CEP {addr.cep}</span>
                <span className="muted small">
                  {o.shipping?.name}
                  {o.shipping?.company ? ` (${o.shipping.company})` : ""}
                  {o.shipping?.days_max ? ` · ${o.shipping.days_min}–${o.shipping.days_max} dias úteis` : ""}
                </span>
                {o.tracking_code && (
                  <span>
                    Rastreio: <strong className="mono">{o.tracking_code}</strong>
                  </span>
                )}
              </div>
            </Card>
          )}

          {o.payment_info && (
            <Card title="Pagamento">
              <div className="info">
                <span>
                  Mercado Pago · {o.payment_info.method} ({o.payment_info.type})
                </span>
                <span className="muted small">Pagamento nº {o.payment_info.id}</span>
                <span>{money(o.payment_info.amount_cents)}</span>
              </div>
            </Card>
          )}

          {o.gift_message && (
            <Card title="Mensagem de presente">
              <p className="gift">“{o.gift_message}”</p>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function Line({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <div className={`line${big ? " line-big" : ""}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
