import { useCallback, useEffect, useState } from "react";

import { Icon } from "../components/Icon";
import { SalesChart } from "../components/SalesChart";
import { Button, Card, Empty, ErrorBox, Loading, PageHead } from "../components/ui";
import { api, imageUrl } from "../lib/api";
import { money, num } from "../lib/format";
import { useLiveReload } from "../lib/realtime";
import { Link, navigate } from "../lib/router";
import type { Dashboard as D } from "../lib/types";

export default function Dashboard() {
  const [data, setData] = useState<D | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      setData(await api.dashboard());
      setError("");
    } catch (e: any) {
      setError(e?.message ?? "Erro ao carregar");
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  useLiveReload(load); // números atualizam sozinhos a cada pedido

  return (
    <>
      <PageHead
        title="Visão geral"
        subtitle="Vendas, pedidos para separar e o Santo Club num só lugar."
        actions={
          <Button variant="outline" icon="refresh" onClick={load} loading={busy && !!data}>
            Atualizar
          </Button>
        }
      />
      {error && <ErrorBox text={error} onRetry={load} />}
      {!data && !error && <Loading />}
      {data && (
        <>
          {data.late_payments > 0 && (
            <button className="alert-bar" onClick={() => navigate("/pedidos?status=pago_apos_cancelamento")}>
              <Icon name="alert" size={20} />
              <span>
                <strong>{data.late_payments} pagamento(s) recebido(s) depois do cancelamento.</strong> Estorne no Mercado Pago ou combine com o cliente.
              </span>
              <span className="alert-go">Ver pedidos →</span>
            </button>
          )}

          <div className="kpis">
            <Kpi label="Faturamento (pago)" value={money(data.revenue_cents)} dark />
            <Kpi label="Pedidos pagos" value={num(data.paid_orders)} />
            <Kpi label="Para enviar" value={num(data.to_ship)} highlight={data.to_ship > 0} to="/pedidos?status=pagamento_aprovado" />
            <Kpi label="Aguardando pagamento" value={num(data.pending_payment)} to="/pedidos?status=aguardando_pagamento" />
            <Kpi label="Clientes" value={num(data.customers)} to="/clientes" />
            <Kpi label="Pedidos no total" value={num(data.orders_total)} to="/pedidos" />
          </div>

          <div className="grid-2-1">
            <Card title="Vendas">
              <SalesChart series={data.sales_last_30_days} />
            </Card>
            <Card title="Santo Club" className="club-card">
              <div className="club-stats">
                <div>
                  <span className="kpi-label">Pontos em circulação</span>
                  <strong>{num(data.club.outstanding_points)}</strong>
                </div>
                <div>
                  <span className="kpi-label">Pontos resgatados</span>
                  <strong>{num(data.club.redeemed_points)}</strong>
                </div>
                <div>
                  <span className="kpi-label">Pedidos com resgate</span>
                  <strong>{num(data.club.reward_orders)}</strong>
                </div>
                <div>
                  <span className="kpi-label">Peças resgatáveis</span>
                  <strong>{num(data.club.reward_products)}</strong>
                </div>
              </div>
              <p className="club-note">Pontos são trocados apenas por peças. Defina o “preço em pontos” na edição de cada produto.</p>
            </Card>
          </div>

          <div className="grid-2">
            <Card title="Estoque baixo" pad={false}>
              {data.low_stock.length === 0 ? (
                <Empty icon="check" title="Tudo certo" text="Nenhum produto com estoque baixo." />
              ) : (
                <table className="table">
                  <tbody>
                    {data.low_stock.map((p) => (
                      <tr key={p.id} className="row-link" onClick={() => navigate(`/produtos/${p.id}`)}>
                        <td>{p.name}</td>
                        <td className="right">
                          {p.sizes.length ? (
                            p.sizes.map((s) => (
                              <span key={s.size} className={`size-chip${s.stock === 0 ? " out" : ""}`}>
                                {s.size}: {s.stock}
                              </span>
                            ))
                          ) : (
                            <span className={`size-chip${p.stock === 0 ? " out" : ""}`}>{p.stock} un.</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
            <Card title="Mais vendidos" pad={false}>
              {data.top_products.filter((p) => p.sold_count > 0).length === 0 ? (
                <Empty icon="star" title="Sem vendas ainda" text="Os mais vendidos aparecem depois dos primeiros pedidos pagos." />
              ) : (
                <table className="table">
                  <tbody>
                    {data.top_products
                      .filter((p) => p.sold_count > 0)
                      .map((p, i) => (
                        <tr key={p.id} className="row-link" onClick={() => navigate(`/produtos/${p.id}`)}>
                          <td className="rank">{i + 1}</td>
                          <td>
                            <div className="prod-cell">
                              {p.images?.[0] && <img src={imageUrl(p.images[0])} alt="" />}
                              {p.name}
                            </div>
                          </td>
                          <td className="right strong">{num(p.sold_count)} vendidos</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              )}
            </Card>
          </div>
        </>
      )}
    </>
  );
}

function Kpi({ label, value, dark, highlight, to }: { label: string; value: string; dark?: boolean; highlight?: boolean; to?: string }) {
  const body = (
    <>
      <span className="kpi-label">{label}</span>
      <strong className="kpi-value">{value}</strong>
    </>
  );
  const cls = `kpi${dark ? " kpi-dark" : ""}${highlight ? " kpi-hi" : ""}`;
  return to ? (
    <Link to={to} className={`${cls} kpi-link`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
