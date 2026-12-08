const MUTE_STORAGE_KEY = 'arcana_rinha_muted';
const DEBOUNCE_MS = 45;

let audioCtx = null;
let muted = false;
let activeNodes = new Set();
const lastPlayed = new Map();

try {
  if (typeof localStorage !== 'undefined') {
    muted = localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  }
} catch (e) {}

function getAudioContext() {
  if (muted) return null;
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch (e) {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    try {
      audioCtx.resume();
    } catch (e) {}
  }
  return audioCtx;
}

function canPlay(key) {
  if (muted) return false;
  const now = Date.now();
  const prev = lastPlayed.get(key) || 0;
  if (now - prev < DEBOUNCE_MS) return false;
  lastPlayed.set(key, now);
  return true;
}

function trackNode(node) {
  activeNodes.add(node);
  node.onended = () => activeNodes.delete(node);
}

function playTone(freqStart, freqEnd, duration, type = 'triangle', gainPeak = 0.16, delay = 0, pitchScale = 1) {
  const ctx = getAudioContext();
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  const f1 = Math.max(40, freqStart * pitchScale);
  const f2 = Math.max(40, freqEnd * pitchScale);
  osc.frequency.setValueAtTime(f1, t0);
  if (f2 !== f1) {
    osc.frequency.exponentialRampToValueAtTime(f2, t0 + duration);
  }
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(gainPeak, t0 + Math.min(0.015, duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  trackNode(osc);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

function playNoise(duration, gainPeak = 0.18, delay = 0) {
  const ctx = getAudioContext();
  if (!ctx) return;
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const gain = ctx.createGain();
  const t0 = ctx.currentTime + delay;
  gain.gain.setValueAtTime(gainPeak, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  src.connect(gain);
  gain.connect(ctx.destination);
  trackNode(src);
  src.start(t0);
}

export const RinhaSound = {
  unlockAudio() {
    getAudioContext();
  },

  isMuted() {
    return muted;
  },

  setMuted(next) {
    muted = Boolean(next);
    if (muted) this.stopAll();
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
      }
    } catch (e) {}
    return muted;
  },

  toggleMute() {
    return this.setMuted(!muted);
  },

  stopAll() {
    for (const node of activeNodes) {
      try { node.stop(); } catch (e) {}
      try { node.disconnect(); } catch (e) {}
    }
    activeNodes.clear();
  },

  playWhistle(pitchScale = 1) {
    if (!canPlay('whistle')) return;
    playTone(2350, 2650, 0.09, 'sine', 0.14, 0, pitchScale);
    playTone(2650, 2250, 0.11, 'sine', 0.15, 0.08, pitchScale);
    playTone(2450, 2780, 0.12, 'sine', 0.14, 0.17, pitchScale);
  },

  playCountdown(step = 3, pitchScale = 1) {
    if (!canPlay(`cd-${step}`)) return;
    if (step === 'go' || step === 0) {
      this.playWhistle(pitchScale);
      playTone(440, 880, 0.28, 'sawtooth', 0.15, 0.04, pitchScale);
      return;
    }
    const base = step === 3 ? 440 : step === 2 ? 520 : 620;
    playTone(base, base * 1.05, 0.12, 'triangle', 0.16, 0, pitchScale);
  },

  playGong(pitchScale = 1) {
    if (!canPlay('gong')) return;
    playTone(220, 140, 0.45, 'triangle', 0.22, 0, pitchScale);
    playTone(440, 275, 0.35, 'sine', 0.12, 0, pitchScale);
  },

  playHit(pitchScale = 1) {
    if (!canPlay('hit')) return;
    playTone(260, 110, 0.09, 'square', 0.12, 0, pitchScale);
    playNoise(0.05, 0.08);
  },

  playHeavyHit(pitchScale = 1) {
    if (!canPlay('heavy')) return;
    playTone(190, 62, 0.16, 'sawtooth', 0.18, 0, pitchScale);
    playNoise(0.11, 0.16);
  },

  playExplosion(pitchScale = 1) {
    if (!canPlay('explosion')) return;
    playNoise(0.28, 0.24);
    playTone(130, 38, 0.3, 'sawtooth', 0.2, 0, pitchScale);
  },

  playSlip(pitchScale = 1) {
    if (!canPlay('slip')) return;
    playTone(340, 920, 0.11, 'sine', 0.15, 0, pitchScale);
    playTone(920, 260, 0.14, 'sine', 0.14, 0.11, pitchScale);
  },

  playHeal(pitchScale = 1) {
    if (!canPlay('heal')) return;
    playTone(440, 587, 0.1, 'sine', 0.12, 0, pitchScale);
    playTone(587, 784, 0.14, 'sine', 0.12, 0.09, pitchScale);
  },

  playRedCard(pitchScale = 1) {
    if (!canPlay('redcard')) return;
    this.playWhistle(pitchScale * 1.08);
    playTone(185, 165, 0.22, 'sawtooth', 0.16, 0.1, pitchScale);
  },

  playBribe(pitchScale = 1) {
    if (!canPlay('bribe')) return;
    playTone(1046, 1318, 0.08, 'sine', 0.13, 0, pitchScale);
    playTone(1318, 1568, 0.13, 'sine', 0.14, 0.08, pitchScale);
  },

  playLaser(pitchScale = 1) {
    if (!canPlay('laser')) return;
    playTone(980, 280, 0.22, 'sawtooth', 0.15, 0, pitchScale);
  },

  playLove(pitchScale = 1) {
    if (!canPlay('love')) return;
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, idx) => playTone(n, n, 0.18, 'sine', 0.12, idx * 0.08, pitchScale));
  },

  playKo(pitchScale = 1) {
    if (!canPlay('ko')) return;
    playTone(320, 75, 0.42, 'sawtooth', 0.22, 0, pitchScale);
    playNoise(0.2, 0.18, 0.02);
    playTone(587, 587, 0.24, 'triangle', 0.16, 0.14, pitchScale);
  },

  playChampionFanfare() {
    if (!canPlay('fanfare')) return;
    const notes = [523, 659, 784, 1046, 784, 1046];
    const delays = [0, 0.1, 0.2, 0.32, 0.46, 0.56];
    notes.forEach((n, i) => playTone(n, n, i === notes.length - 1 ? 0.36 : 0.13, 'triangle', 0.16, delays[i], 1));
  },

  playEvent(type, opts = {}) {
    const p = opts.pitchScale || 1;
    switch (type) {
      case 'whistle': return this.playWhistle(p);
      case 'countdown_3': return this.playCountdown(3, p);
      case 'countdown_2': return this.playCountdown(2, p);
      case 'countdown_1': return this.playCountdown(1, p);
      case 'countdown_go': return this.playCountdown('go', p);
      case 'gong': return this.playGong(p);
      case 'hit': return this.playHit(p);
      case 'heavy': return this.playHeavyHit(p);
      case 'explosion': return this.playExplosion(p);
      case 'slip': return this.playSlip(p);
      case 'heal': return this.playHeal(p);
      case 'red_card': return this.playRedCard(p);
      case 'bribe': return this.playBribe(p);
      case 'laser': return this.playLaser(p);
      case 'love': return this.playLove(p);
      case 'ko': return this.playKo(p);
      case 'champion': return this.playChampionFanfare();
      default: return undefined;
    }
  }
};
