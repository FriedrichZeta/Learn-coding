// Tiny synthesized sound effects (Web Audio API), no audio files needed.
import { state } from "./store.js";

let ctx = null;

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq, start, dur, { type = "sine", gain = 0.18, slideTo = null } = {}) {
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + start;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

const SOUNDS = {
  tap: () => tone(660, 0, 0.05, { type: "triangle", gain: 0.06 }),
  correct: () => {
    tone(784, 0, 0.12, { type: "triangle" });
    tone(1175, 0.09, 0.22, { type: "triangle" });
  },
  wrong: () => {
    tone(220, 0, 0.18, { type: "square", gain: 0.06, slideTo: 160 });
    tone(196, 0.12, 0.22, { type: "square", gain: 0.05, slideTo: 140 });
  },
  match: () => tone(988, 0, 0.09, { type: "triangle", gain: 0.1 }),
  complete: () => {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.25, { type: "triangle", gain: 0.14 }));
  },
  badge: () => {
    [880, 1109, 1319].forEach((f, i) => tone(f, i * 0.08, 0.3, { type: "sine", gain: 0.12 }));
  },
};

export function play(name) {
  if (!state.settings.sound) return;
  try { SOUNDS[name]?.(); } catch { /* audio blocked */ }
}
