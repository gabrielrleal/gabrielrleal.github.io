const MUTE_KEY = 'arcana_rinha_muted';
let audioCtx = null;
let muted = false;
const activeNodes = new Set();
const lastPlayed = new Map();

try {
  if (typeof localStorage !== 'undefined') muted = localStorage.getItem(MUTE_KEY) === '1';
} catch (e) {}

function getCtx() {
  if (muted || typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try { audioCtx = new Ctx(); } catch (e) { return null; }
  }
  if (audioCtx.state === 'suspended') {
    try { audioCtx.resume(); } catch (e) {}
  }
  return audioCtx;
}

function canPlay(key) {
  if (muted) return false;
  const now = Date.now();
  if (now - (lastPlayed.get(key) || 0) < 45) return false;
  lastPlayed.set(key, now);
  return true;
}

function track(node) {
  activeNodes.add(node);
  node.onended = () => activeNodes.delete(node);
}

function tone(f1, f2, dur, type = 'triangle', peak = 0.16, delay = 0, p = 1) {
  const ctx = getCtx();
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  const a = Math.max(40, f1 * p);
  const b = Math.max(40, f2 * p);
  osc.frequency.setValueAtTime(a, t0);
  if (b !== a) osc.frequency.exponentialRampToValueAtTime(b, t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.015, dur * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  track(osc);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, peak = 0.18, delay = 0) {
  const ctx = getCtx();
  if (!ctx) return;
  const n = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const gain = ctx.createGain();
  const t0 = ctx.currentTime + delay;
  gain.gain.setValueAtTime(peak, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(gain);
  gain.connect(ctx.destination);
  track(src);
  src.start(t0);
}

export const RinhaSound = {
  unlockAudio: () => getCtx(),
  isMuted: () => muted,
  setMuted(next) {
    muted = Boolean(next);
    if (muted) this.stopAll();
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) {}
    return muted;
  },
  toggleMute() { return this.setMuted(!muted); },
  stopAll() {
    for (const n of activeNodes) {
      try { n.stop(); n.disconnect(); } catch (e) {}
    }
    activeNodes.clear();
  },
  playWhistle(p = 1) {
    if (!canPlay('whistle')) return;
    tone(2350, 2650, 0.09, 'sine', 0.14, 0, p);
    tone(2650, 2250, 0.11, 'sine', 0.15, 0.08, p);
    tone(2450, 2780, 0.12, 'sine', 0.14, 0.17, p);
  },
  playChampionFanfare() {
    if (!canPlay('fanfare')) return;
    [523, 659, 784, 1046, 784, 1046].forEach((n, i) =>
      tone(n, n, i === 5 ? 0.36 : 0.13, 'triangle', 0.16, [0, 0.1, 0.2, 0.32, 0.46, 0.56][i], 1)
    );
  },
  playEvent(type, opts = {}) {
    const p = opts.pitchScale || 1;
    if (type === 'whistle') return this.playWhistle(p);
    if (type === 'champion') return this.playChampionFanfare();
    if (!canPlay(type)) return undefined;
    switch (type) {
      case 'countdown_3': return tone(440, 462, 0.12, 'triangle', 0.16, 0, p);
      case 'countdown_2': return tone(520, 546, 0.12, 'triangle', 0.16, 0, p);
      case 'countdown_1': return tone(620, 651, 0.12, 'triangle', 0.16, 0, p);
      case 'countdown_go': this.playWhistle(p); return tone(440, 880, 0.28, 'sawtooth', 0.15, 0.04, p);
      case 'gong': tone(220, 140, 0.45, 'triangle', 0.22, 0, p); return tone(440, 275, 0.35, 'sine', 0.12, 0, p);
      case 'hit': tone(260, 110, 0.09, 'square', 0.12, 0, p); return noise(0.05, 0.08);
      case 'heavy': tone(190, 62, 0.16, 'sawtooth', 0.18, 0, p); return noise(0.11, 0.16);
      case 'explosion': noise(0.28, 0.24); return tone(130, 38, 0.3, 'sawtooth', 0.2, 0, p);
      case 'slip': tone(340, 920, 0.11, 'sine', 0.15, 0, p); return tone(920, 260, 0.14, 'sine', 0.14, 0.11, p);
      case 'heal': tone(440, 587, 0.1, 'sine', 0.12, 0, p); return tone(587, 784, 0.14, 'sine', 0.12, 0.09, p);
      case 'red_card': this.playWhistle(p * 1.08); return tone(185, 165, 0.22, 'sawtooth', 0.16, 0.1, p);
      case 'bribe': tone(1046, 1318, 0.08, 'sine', 0.13, 0, p); return tone(1318, 1568, 0.13, 'sine', 0.14, 0.08, p);
      case 'laser': return tone(980, 280, 0.22, 'sawtooth', 0.15, 0, p);
      case 'love': return [523, 659, 784, 1046].forEach((n, i) => tone(n, n, 0.18, 'sine', 0.12, i * 0.08, p));
      case 'ko': tone(320, 75, 0.42, 'sawtooth', 0.22, 0, p); noise(0.2, 0.18, 0.02); return tone(587, 587, 0.24, 'triangle', 0.16, 0.14, p);
      case 'dodge': return tone(520, 880, 0.09, 'sine', 0.1, 0, p);
      case 'clash': return tone(1280, 920, 0.07, 'triangle', 0.12, 0, p);
      case 'shield': return tone(660, 880, 0.11, 'sine', 0.11, 0, p);
      case 'fury': return tone(260, 620, 0.16, 'sawtooth', 0.12, 0, p);
      case 'cheer': return tone(740, 980, 0.06, 'sine', 0.07, 0, 1);
      default: return undefined;
    }
  }
};
