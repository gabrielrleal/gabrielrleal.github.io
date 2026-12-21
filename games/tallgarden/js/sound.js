// Tallgarden — Sintetizador Web Audio Procedural Noir (zero assets externos, zero acesso DOM no top-level)

const MUTE_STORAGE_KEY = 'tallgarden_sound_muted';
let audioCtx = null;
let mutedCache = null;

function readInitialMute() {
  if (mutedCache !== null) return mutedCache;
  if (typeof window === 'undefined') {
    mutedCache = false;
    return false;
  }
  try {
    mutedCache = window.sessionStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    mutedCache = false;
  }
  return mutedCache;
}

export function isSoundMuted() {
  return readInitialMute();
}

export function setSoundMuted(muted) {
  mutedCache = Boolean(muted);
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(MUTE_STORAGE_KEY, mutedCache ? '1' : '0');
    } catch {
      // Fallback silencioso
    }
  }
  return mutedCache;
}

export function toggleSoundMute() {
  return setSoundMuted(!isSoundMuted());
}

function getCtx() {
  if (isSoundMuted() || typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, durationSec, type = 'triangle', gainPeak = 0.08, delaySec = 0, endFreq = null) {
  const ctx = getCtx();
  if (!ctx) return;
  const t0 = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq && endFreq > 0) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + durationSec);
  }
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + durationSec + 0.02);
}

export function playUiTick() {
  playTone(520, 0.045, 'triangle', 0.045, 0, 640);
}

export function playDiceRoll(outcome = 'SUCCESS') {
  playTone(300, 0.04, 'square', 0.035, 0);
  playTone(420, 0.04, 'square', 0.035, 0.05);
  playTone(360, 0.04, 'square', 0.035, 0.1);
  if (outcome === 'CRIT_SUCCESS') {
    playTone(523.25, 0.12, 'triangle', 0.08, 0.16);
    playTone(659.25, 0.14, 'triangle', 0.08, 0.24);
    playTone(783.99, 0.22, 'triangle', 0.09, 0.32);
  } else if (outcome === 'CRIT_FAIL') {
    playTone(220, 0.16, 'sawtooth', 0.075, 0.16, 130);
    playTone(146.83, 0.26, 'sawtooth', 0.08, 0.28, 92);
  } else if (outcome === 'SUCCESS') {
    playTone(440, 0.1, 'triangle', 0.07, 0.16);
    playTone(587.33, 0.16, 'triangle', 0.075, 0.23);
  } else {
    playTone(260, 0.14, 'triangle', 0.06, 0.16, 185);
  }
}

export function playHit() {
  playTone(150, 0.11, 'sawtooth', 0.085, 0, 58);
}

export function playHeal() {
  playTone(392, 0.11, 'sine', 0.07, 0);
  playTone(523.25, 0.18, 'sine', 0.075, 0.09);
}

export function playExplosion() {
  playTone(110, 0.32, 'sawtooth', 0.11, 0, 36);
  playTone(78, 0.38, 'square', 0.07, 0.04, 30);
}

export function playTabooAlert() {
  playTone(311.13, 0.14, 'sawtooth', 0.085, 0);
  playTone(233.08, 0.28, 'sawtooth', 0.09, 0.13);
}

export function playActTransition() {
  playTone(261.63, 0.16, 'triangle', 0.065, 0);
  playTone(329.63, 0.18, 'triangle', 0.07, 0.12);
  playTone(392.0, 0.28, 'triangle', 0.075, 0.24);
}
