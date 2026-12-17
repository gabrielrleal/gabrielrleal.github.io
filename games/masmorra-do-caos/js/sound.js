let audioCtx = null;

function getCtx() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, duration = 0.12, type = 'triangle', gainVal = 0.08, delay = 0) {
  if (Sound.muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(gainVal, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration);
}

export const Sound = {
  muted: false,

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  },

  plop() {
    playTone(520, 0.09, 'sine', 0.07);
    playTone(680, 0.08, 'sine', 0.05, 0.05);
  },

  pageTurn() {
    playTone(300, 0.06, 'triangle', 0.04);
    playTone(460, 0.08, 'sine', 0.05, 0.05);
  },

  tick() {
    playTone(840, 0.04, 'sine', 0.035);
  },

  emoji() {
    playTone(760, 0.07, 'sine', 0.05);
    playTone(980, 0.07, 'sine', 0.04, 0.04);
  },

  react(vibe, stepIndex = 0) {
    // Escala levemente o tom conforme avança a revelação (antecipação crescente!)
    const pitchBoost = 1 + Math.min(4, Math.max(0, stepIndex)) * 0.06;
    if (vibe === 'caos') {
      playTone(220 * pitchBoost, 0.12, 'sawtooth', 0.07);
      playTone(165 * pitchBoost, 0.18, 'square', 0.06, 0.08);
    } else if (vibe === 'charme') {
      playTone(523 * pitchBoost, 0.1, 'sine', 0.06);
      playTone(659 * pitchBoost, 0.12, 'sine', 0.06, 0.08);
      playTone(784 * pitchBoost, 0.15, 'sine', 0.06, 0.16);
    } else if (vibe === 'fuga') {
      playTone(620 * pitchBoost, 0.07, 'triangle', 0.05);
      playTone(480 * pitchBoost, 0.07, 'triangle', 0.05, 0.06);
      playTone(360 * pitchBoost, 0.09, 'triangle', 0.04, 0.12);
    } else if (vibe === 'drama') {
      playTone(440 * pitchBoost, 0.12, 'triangle', 0.07);
      playTone(554 * pitchBoost, 0.12, 'triangle', 0.07, 0.09);
      playTone(659 * pitchBoost, 0.22, 'triangle', 0.08, 0.18);
    } else {
      this.plop();
    }
  },

  fanfare() {
    playTone(523, 0.12, 'triangle', 0.08, 0);
    playTone(659, 0.12, 'triangle', 0.08, 0.1);
    playTone(784, 0.22, 'triangle', 0.09, 0.2);
  },

  diceRoll(tier = 'ok') {
    playTone(420, 0.04, 'triangle', 0.05, 0);
    playTone(560, 0.04, 'triangle', 0.05, 0.05);
    playTone(490, 0.04, 'triangle', 0.05, 0.1);
    if (tier === 'fail' || tier === 'crit_fail') {
      playTone(260, 0.14, 'sawtooth', 0.07, 0.18);
      playTone(190, 0.24, 'sawtooth', 0.07, 0.3);
    } else if (tier === 'crit') {
      playTone(659, 0.11, 'sine', 0.08, 0.18);
      playTone(784, 0.11, 'sine', 0.08, 0.28);
      playTone(1046, 0.24, 'triangle', 0.09, 0.38);
    } else {
      this.fanfare();
    }
  }
};
