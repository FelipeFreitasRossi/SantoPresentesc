import type { Product } from "@/types";

export function money(cents: number | null | undefined): string {
  const v = (cents ?? 0) / 100;
  const [int, dec] = v.toFixed(2).split(".");
  return `R$ ${int.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${dec}`;
}

export function num(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function priceOf(p: Pick<Product, "price_cents" | "promo_price_cents">): number {
  return p.promo_price_cents && p.promo_price_cents < p.price_cents ? p.promo_price_cents : p.price_cents;
}

export function discountPct(p: Product): number {
  const price = priceOf(p);
  return price < p.price_cents ? Math.round((1 - price / p.price_cents) * 100) : 0;
}

export function pointsFor(cents: number, perReal = 1): number {
  return Math.floor(Math.floor(cents / 100) * perReal);
}

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export function shortDate(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, "0")} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
export function dateTime(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")} às ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function firstName(name: string) {
  return name.trim().split(/\s+/)[0] ?? name;
}

/** "129,90" | "129.90" | "R$ 1.299,90" → centavos (null se vazio/inválido) */
export function parseMoney(input: string): number | null {
  const clean = input.replace(/[^\d,.]/g, "");
  if (!clean) return null;
  const normalized = clean.includes(",") ? clean.replace(/\./g, "").replace(",", ".") : clean;
  const v = Number(normalized);
  return Number.isFinite(v) ? Math.round(v * 100) : null;
}

/** centavos → "129,90" para campos de edição */
export function centsToInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "";
  return (cents / 100).toFixed(2).replace(".", ",");
}

/** "Oversized Sagrado Coração" → "oversized-sagrado-coracao" */
export function slugify(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}
