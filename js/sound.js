// Kurze Klick- und Fehlertöne per WebAudio (kein Download nötig).
let ctx = null;
let enabled = true;

export function setSound(on) { enabled = !!on; }

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    try { ctx = new C(); } catch { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function blip(freq, dur, type, gain) {
  if (!enabled) return;
  const c = ac();
  if (!c) return;
  const t = c.currentTime;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sound = {
  key() { blip(1800 + Math.random() * 300, 0.025, 'square', 0.025); },
  error() { blip(170, 0.12, 'sawtooth', 0.05); },
  done() { blip(660, 0.09, 'sine', 0.07); setTimeout(() => blip(990, 0.14, 'sine', 0.07), 90); },
};
