/* Gráfico de barras dos últimos 30 dias, em SVG puro. */
import { useState } from "react";

import { money, num } from "../lib/format";
import type { Dashboard } from "../lib/types";

export function SalesChart({ series }: { series: Dashboard["sales_last_30_days"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...series.map((d) => d.revenue_cents));
  const total = series.reduce((n, d) => n + d.revenue_cents, 0);
  const orders = series.reduce((n, d) => n + d.orders, 0);
  const W = 720;
  const H = 200;
  const gap = 4;
  const bw = (W - gap * (series.length - 1)) / series.length;
  const active = hover !== null ? series[hover] : null;
  const label = (iso: string) => {
    const [, m, d] = iso.split("-");
    return `${d}/${m}`;
  };

  return (
    <div className="chart">
      <div className="chart-head">
        <div>
          <span className="kpi-label">Últimos 30 dias</span>
          <strong className="chart-total">{money(total)}</strong>
          <span className="muted"> · {num(orders)} pedido(s) pago(s)</span>
        </div>
        <div className="chart-tip">
          {active ? (
            <>
              <strong>{label(active.date)}</strong> · {money(active.revenue_cents)} · {num(active.orders)} pedido(s)
            </>
          ) : (
            <span className="muted">Passe o mouse nas barras</span>
          )}
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H + 22}`} className="chart-svg" onMouseLeave={() => setHover(null)} role="img" aria-label="Faturamento por dia">
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <line key={f} x1={0} x2={W} y1={H - H * f} y2={H - H * f} className="chart-grid" />
        ))}
        {series.map((d, i) => {
          const h = d.revenue_cents ? Math.max(3, (d.revenue_cents / max) * (H - 8)) : 2;
          const x = i * (bw + gap);
          return (
            <g key={d.date} onMouseEnter={() => setHover(i)}>
              <rect x={x} y={0} width={bw} height={H} fill="transparent" />
              <rect x={x} y={H - h} width={bw} height={h} rx={3} className={`chart-bar${hover === i ? " on" : ""}${d.revenue_cents ? "" : " zero"}`} />
              {i % 5 === 0 && (
                <text x={x + bw / 2} y={H + 16} textAnchor="middle" className="chart-x">
                  {label(d.date)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
