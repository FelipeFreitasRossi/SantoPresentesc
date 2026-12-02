/** Avisa quando a tela de carregamento terminou, para as animações de entrada começarem visíveis. */
let booted = false;
const waiting = new Set<() => void>();

export function markBooted() {
  booted = true;
  waiting.forEach((fn) => fn());
  waiting.clear();
}

export function whenBooted(fn: () => void): () => void {
  if (booted) {
    fn();
    return () => {};
  }
  waiting.add(fn);
  return () => waiting.delete(fn);
}
