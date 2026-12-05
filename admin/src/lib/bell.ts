/* Sininho sintetizado com Web Audio (não precisa de arquivo de som). */
let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    return ctx;
  } catch {
    return null;
  }
}

/** Navegadores só liberam som depois de um clique/tecla: chamamos isto na primeira interação. */
export function unlockAudio() {
  const a = audio();
  if (a && a.state === "suspended") a.resume().catch(() => {});
}

function strike(a: AudioContext, freq: number, at: number, volume: number) {
  const out = a.createGain();
  out.gain.setValueAtTime(0.0001, at);
  out.gain.exponentialRampToValueAtTime(volume, at + 0.008);
  out.gain.exponentialRampToValueAtTime(0.0001, at + 1.6);
  out.connect(a.destination);
  // parciais "de sino" (inarmônicos) dão o timbre metálico
  for (const [ratio, gain, decay] of [
    [1, 1, 1.6],
    [2.76, 0.42, 0.9],
    [5.4, 0.18, 0.5],
    [8.93, 0.07, 0.3],
  ] as const) {
    const osc = a.createOscillator();
    const g = a.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq * ratio, at);
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    osc.connect(g).connect(out);
    osc.start(at);
    osc.stop(at + decay + 0.05);
  }
}

/** "Plim-plim": duas batidas de sino. `kind="paid"` toca um pouco mais agudo. */
export function playBell(kind: "new" | "paid" | "alert" = "new") {
  const a = audio();
  if (!a) return;
  if (a.state === "suspended") a.resume().catch(() => {});
  const t = a.currentTime + 0.02;
  if (kind === "alert") {
    strike(a, 740, t, 0.35);
    strike(a, 740, t + 0.22, 0.35);
    strike(a, 740, t + 0.44, 0.3);
    return;
  }
  const base = kind === "paid" ? 1046.5 : 880;
  strike(a, base * 1.5, t, 0.32);
  strike(a, base, t + 0.18, 0.3);
}
