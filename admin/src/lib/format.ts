const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const NUM = new Intl.NumberFormat("pt-BR");

export const money = (cents: number | null | undefined) => BRL.format((cents ?? 0) / 100);
export const num = (n: number | null | undefined) => NUM.format(n ?? 0);

export function priceOf(p: { price_cents: number; promo_price_cents: number | null }) {
  return p.promo_price_cents && p.promo_price_cents < p.price_cents ? p.promo_price_cents : p.price_cents;
}

export function shortDate(iso?: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function dateTime(iso?: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** "89,90" / "89.90" / "R$ 1.299,00" → centavos */
export function parseMoney(input: string): number | null {
  const clean = input.replace(/[^\d,.]/g, "");
  if (!clean) return null;
  const normalized = clean.includes(",") ? clean.replace(/\./g, "").replace(",", ".") : clean;
  const v = Number(normalized);
  return Number.isFinite(v) ? Math.round(v * 100) : null;
}

export function centsToInput(cents: number | null | undefined) {
  if (!cents) return "";
  return (cents / 100).toFixed(2).replace(".", ",");
}

export function slugify(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

export const STATUS_LABEL: Record<string, string> = {
  pedido_recebido: "Aguardando pagamento",
  pagamento_aprovado: "Pago",
  preparando: "Preparando",
  enviado: "Enviado",
  saiu_para_entrega: "Saiu para entrega",
  entregue: "Entregue",
  cancelado: "Cancelado",
};

export const NEXT_STATUS: Record<string, { status: string; label: string } | undefined> = {
  pagamento_aprovado: { status: "preparando", label: "Começar a preparar" },
  preparando: { status: "enviado", label: "Marcar como enviado" },
  enviado: { status: "saiu_para_entrega", label: "Saiu para entrega" },
  saiu_para_entrega: { status: "entregue", label: "Marcar como entregue" },
};

export const PAYMENT_LABEL: Record<string, string> = {
  pendente: "Pendente",
  aprovado: "Aprovado",
  cancelado: "Cancelado",
  estornado: "Estornado",
  pago_apos_cancelamento: "Pago após cancelamento",
};

export function formatCpf(cpf?: string | null) {
  const d = (cpf ?? "").replace(/\D/g, "");
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : "—";
}
