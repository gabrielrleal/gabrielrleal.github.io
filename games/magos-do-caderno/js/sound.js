export const Sound = {
  ctx: null,
  muted: false,

  ensure() {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  },

  tone(freq, endFreq, duration = 0.12, type = 'triangle', gainVal = 0.14) {
    const ctx = this.ensure();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    } catch {}
  },

  tap() {
    this.tone(520, 740, 0.06, 'sine', 0.08);
  },

  summon() {
    this.tone(390, 660, 0.1, 'triangle', 0.13);
    setTimeout(() => this.tone(660, 920, 0.09, 'sine', 0.1), 50);
  },

  hit() {
    this.tone(240, 110, 0.09, 'triangle', 0.12);
  },

  crit() {
    this.tone(480, 820, 0.12, 'sawtooth', 0.11);
  },

  pop() {
    this.tone(440, 150, 0.09, 'sine', 0.11);
  },

  explode() {
    this.tone(150, 42, 0.3, 'sawtooth', 0.2);
  },

  hurt() {
    this.tone(170, 95, 0.2, 'square', 0.11);
  },

  error() {
    this.tone(220, 150, 0.15, 'square', 0.08);
  },

  win() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, idx) => {
      setTimeout(() => this.tone(n, n * 1.02, 0.16, 'triangle', 0.14), idx * 95);
    });
  },

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  },

  cleanup() {
    if (this.ctx && typeof this.ctx.close === 'function') {
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
  }
};
