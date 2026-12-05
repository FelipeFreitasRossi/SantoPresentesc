/** CPF e data de nascimento: máscara e validação local (a validação oficial é feita no servidor). */
export const onlyDigits = (v: string) => v.replace(/\D/g, "");

export function isValidCpf(value: string): boolean {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  for (const size of [9, 10]) {
    let total = 0;
    for (let i = 0; i < size; i++) total += Number(cpf[i]) * (size + 1 - i);
    if (((total * 10) % 11) % 10 !== Number(cpf[size])) return false;
  }
  return true;
}

/** 12345678909 → 123.456.789-09 (enquanto digita) */
export function maskCpf(value: string): string {
  const d = onlyDigits(value).slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2");
}

/** 14111970 → 14/11/1970 (enquanto digita) */
export function maskDate(value: string): string {
  const d = onlyDigits(value).slice(0, 8);
  return d.replace(/^(\d{2})(\d)/, "$1/$2").replace(/^(\d{2})\/(\d{2})(\d)/, "$1/$2/$3");
}

/** "14/11/1970" → "1970-11-14" (ou null se a data não existir) */
export function birthToIso(value: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!m) return null;
  const [, dd, mm, yyyy] = m;
  const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
  if (d.getFullYear() !== Number(yyyy) || d.getMonth() !== Number(mm) - 1 || d.getDate() !== Number(dd)) return null;
  if (d > new Date() || Number(yyyy) < 1900) return null;
  return `${yyyy}-${mm}-${dd}`;
}

export function cpfError(value: string): string | null {
  const d = onlyDigits(value);
  if (!d) return "Informe seu CPF";
  if (d.length < 11) return "CPF incompleto";
  if (!isValidCpf(d)) return "CPF inválido. Confira os números.";
  return null;
}

export function birthError(value: string): string | null {
  if (!value.trim()) return "Informe sua data de nascimento";
  if (!birthToIso(value)) return "Data inválida. Use DD/MM/AAAA";
  return null;
}
