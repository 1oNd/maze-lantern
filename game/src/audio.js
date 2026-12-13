// Tiny WebAudio synth for Maze Lantern: no assets, no network.
// Sounds are short oscillator phrases — a key chime, a firefly plink, a wisp
// sting, a gate fanfare — created lazily on the first user gesture so the
// browser autoplay policy is never fought.

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  wake() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  tone(freq, start, dur, type = 'sine', gain = 0.18, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + start;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp);
    amp.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  step() {
    this.tone(190 + Math.random() * 40, 0, 0.07, 'triangle', 0.035);
  }

  firefly(combo = 0) {
    const base = 880 * Math.pow(2, Math.min(combo, 8) / 12);
    this.tone(base, 0, 0.16, 'sine', 0.12);
    this.tone(base * 1.5, 0.05, 0.2, 'sine', 0.07);
  }

  key() {
    this.tone(659.25, 0, 0.18, 'triangle', 0.16);
    this.tone(987.77, 0.09, 0.24, 'triangle', 0.16);
    this.tone(1318.5, 0.18, 0.34, 'sine', 0.12);
  }

  unlock() {
    this.tone(392, 0, 0.2, 'triangle', 0.16);
    this.tone(523.25, 0.1, 0.2, 'triangle', 0.16);
    this.tone(783.99, 0.2, 0.42, 'sine', 0.14);
  }

  locked() {
    this.tone(220, 0, 0.14, 'square', 0.05);
    this.tone(196, 0.1, 0.18, 'square', 0.05);
  }

  sting() {
    this.tone(740, 0, 0.32, 'sawtooth', 0.09, 180);
    this.tone(110, 0, 0.3, 'triangle', 0.14, 70);
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    notes.forEach((freq, i) => this.tone(freq, i * 0.13, 0.4, 'triangle', 0.15));
    this.tone(1318.5, 0.82, 0.7, 'sine', 0.1);
  }

  lose() {
    const notes = [392, 329.63, 261.63, 196];
    notes.forEach((freq, i) => this.tone(freq, i * 0.17, 0.42, 'triangle', 0.13));
  }

  click() {
    this.tone(620, 0, 0.08, 'triangle', 0.08);
  }
}
