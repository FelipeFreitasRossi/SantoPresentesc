import { useCallback, useEffect, useState } from "react";

import { Button, Card, Empty, ErrorBox, Field, Loading, PageHead, Switch } from "../components/ui";
import { api } from "../lib/api";
import { useFeedback } from "../lib/feedback";
import { money, num, parseMoney, shortDate } from "../lib/format";
import type { Coupon } from "../lib/types";

export default function Coupons() {
  const { toast } = useFeedback();
  const [items, setItems] = useState<Coupon[] | null>(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [code, setCode] = useState("");
  const [percent, setPercent] = useState("10");
  const [min, setMin] = useState("");
  const [maxUses, setMaxUses] = useState("");
  const [expires, setExpires] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await api.coupons());
      setError("");
    } catch (e: any) {
      setError(e?.message ?? "Erro ao carregar");
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const create = async () => {
    const c = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{3,20}$/.test(c)) return toast("Código: de 3 a 20 letras e números, sem espaços", "err");
    const p = parseInt(percent, 10);
    if (!p || p < 1 || p > 90) return toast("Desconto entre 1% e 90%", "err");
    setSaving(true);
    try {
      await api.createCoupon({
        code: c,
        percent_off: p,
        min_subtotal_cents: parseMoney(min) ?? 0,
        max_uses: maxUses ? parseInt(maxUses, 10) : null,
        expires_at: expires || null,
        active: true,
      });
      toast(`Cupom ${c} criado`);
      setCreating(false);
      setCode("");
      setPercent("10");
      setMin("");
      setMaxUses("");
      setExpires("");
      load();
    } catch (e: any) {
      toast(e?.message ?? "Erro ao criar cupom", "err");
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (c: Coupon) => {
    setBusy(c.code);
    try {
      const updated = await api.updateCoupon(c.code, { active: !c.active });
      setItems((list) => list?.map((x) => (x.code === c.code ? updated : x)) ?? null);
      toast(updated.active ? `${c.code} ativado` : `${c.code} desativado`);
    } catch (e: any) {
      toast(e?.message ?? "Erro ao atualizar", "err");
    } finally {
      setBusy(null);
    }
  };

  const expired = (c: Coupon) => !!c.expires_at && new Date(c.expires_at) < new Date();
  const exhausted = (c: Coupon) => c.max_uses !== null && c.uses >= c.max_uses;

  return (
    <>
      <PageHead
        title="Cupons"
        subtitle="Descontos em porcentagem sobre as peças pagas. Pontos do Santo Club não viram cupom."
        actions={
          !creating && (
            <Button icon="plus" onClick={() => setCreating(true)}>
              Novo cupom
            </Button>
          )
        }
      />
      {error && <ErrorBox text={error} onRetry={load} />}

      {creating && (
        <Card title="Novo cupom" className="editor">
          <div className="grid-form">
            <Field label="Código" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20))} placeholder="BEMVINDO10" className="input mono" />
            <Field label="Desconto (%)" value={percent} inputMode="numeric" onChange={(e) => setPercent(e.target.value.replace(/\D/g, "").slice(0, 2))} />
            <Field label="Pedido mínimo (R$, opcional)" value={min} inputMode="decimal" placeholder="0,00" onChange={(e) => setMin(e.target.value)} />
            <Field label="Limite de usos (opcional)" value={maxUses} inputMode="numeric" placeholder="Sem limite" onChange={(e) => setMaxUses(e.target.value.replace(/\D/g, ""))} />
            <Field label="Válido até (opcional)" type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
          </div>
          <div className="row-end mt">
            <Button variant="ghost" onClick={() => setCreating(false)}>
              Cancelar
            </Button>
            <Button onClick={create} loading={saving} icon="check">
              Criar cupom
            </Button>
          </div>
        </Card>
      )}

      <Card pad={false}>
        {!items ? (
          <Loading />
        ) : items.length === 0 ? (
          <Empty icon="tag" title="Nenhum cupom criado" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Desconto</th>
                  <th>Pedido mínimo</th>
                  <th>Usos</th>
                  <th>Validade</th>
                  <th>Situação</th>
                  <th className="right">Ativo</th>
                </tr>
              </thead>
              <tbody>
                {items.map((c) => (
                  <tr key={c.id}>
                    <td className="strong mono">{c.code}</td>
                    <td>{c.percent_off}%</td>
                    <td>{c.min_subtotal_cents ? money(c.min_subtotal_cents) : "—"}</td>
                    <td>
                      {num(c.uses)}
                      {c.max_uses !== null ? ` / ${num(c.max_uses)}` : ""}
                    </td>
                    <td>{c.expires_at ? shortDate(c.expires_at) : "Sem validade"}</td>
                    <td>
                      {!c.active ? (
                        <span className="pill pill-neutral">Desativado</span>
                      ) : expired(c) ? (
                        <span className="pill pill-err">Vencido</span>
                      ) : exhausted(c) ? (
                        <span className="pill pill-wait">Esgotado</span>
                      ) : (
                        <span className="pill pill-ok">Valendo</span>
                      )}
                    </td>
                    <td className="right">
                      <div className={busy === c.code ? "dim" : ""}>
                        <Switch label="" checked={c.active} onChange={() => toggle(c)} />
                      </div>
                    </td>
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
