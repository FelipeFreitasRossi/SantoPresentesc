/*
 * Tokenização do cartão direto no Mercado Pago, com a chave PÚBLICA da loja.
 * O número do cartão e o CVV vão do aparelho para o Mercado Pago e voltam como um token de uso único;
 * o nosso servidor só recebe esse token. Nada do cartão é salvo no aparelho nem no servidor.
 */
import { onlyDigits } from "./cpf";

const MP_API = "https://api.mercadopago.com";

export interface CardInput {
  number: string;
  holderName: string;
  expiry: string; // MM/AA
  cvv: string;
  holderCpf: string;
}

export class CardError extends Error {}

const TOKEN_ERRORS: Record<string, string> = {
  "205": "Digite o número do cartão.",
  "208": "Escolha o mês de validade.",
  "209": "Escolha o ano de validade.",
  "212": "Informe o CPF do titular.",
  "214": "Informe o CPF do titular.",
  "221": "Digite o nome impresso no cartão.",
  "224": "Digite o código de segurança (CVV).",
  E301: "Número do cartão inválido.",
  E302: "Código de segurança (CVV) inválido.",
  "316": "Nome do titular inválido.",
  "322": "CPF do titular inválido.",
  "324": "CPF do titular inválido.",
  "325": "Mês de validade inválido.",
  "326": "Ano de validade inválido.",
};

export function luhn(num: string): boolean {
  const d = onlyDigits(num);
  if (d.length < 13 || d.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

export function maskCardNumber(v: string): string {
  const d = onlyDigits(v).slice(0, 19);
  // Amex: 4-6-5; demais: grupos de 4
  if (/^3[47]/.test(d)) return d.replace(/^(\d{4})(\d{0,6})(\d{0,5}).*/, (_, a, b, c) => [a, b, c].filter(Boolean).join(" "));
  return d.replace(/(\d{4})(?=\d)/g, "$1 ");
}

export function maskExpiry(v: string): string {
  const d = onlyDigits(v).slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
}

export function parseExpiry(v: string): { month: number; year: number } | null {
  const m = /^(\d{2})\/(\d{2})$/.exec(v);
  if (!m) return null;
  const month = Number(m[1]);
  const year = 2000 + Number(m[2]);
  if (month < 1 || month > 12) return null;
  const now = new Date();
  if (year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1)) return null;
  return { month, year };
}

export async function createCardToken(publicKey: string, card: CardInput): Promise<string> {
  const exp = parseExpiry(card.expiry);
  if (!exp) throw new CardError("Validade inválida ou vencida. Use MM/AA.");
  let res: Response;
  try {
    res = await fetch(`${MP_API}/v1/card_tokens?public_key=${encodeURIComponent(publicKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        card_number: onlyDigits(card.number),
        security_code: onlyDigits(card.cvv),
        expiration_month: exp.month,
        expiration_year: exp.year,
        cardholder: {
          name: card.holderName.trim().toUpperCase(),
          identification: { type: "CPF", number: onlyDigits(card.holderCpf) },
        },
      }),
    });
  } catch {
    throw new CardError("Sem conexão com o Mercado Pago. Verifique a internet e tente de novo.");
  }
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* sem corpo */
  }
  if (!res.ok || !data?.id) {
    const code = String(data?.cause?.[0]?.code ?? "");
    throw new CardError(TOKEN_ERRORS[code] ?? "Confira os dados do cartão e tente de novo.");
  }
  return String(data.id);
}
