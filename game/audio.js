export class FlightAudio {
  constructor() { this.ctx = null; this.enabled = true; this.lastImpact = 0; }
  unlock() { if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)(); if (this.ctx.state === 'suspended') this.ctx.resume(); }
  tone(freq, duration, type = 'sine', volume = .035, slide = 1) {
    if (!this.enabled) return; this.unlock(); const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain(); osc.type = type; osc.frequency.setValueAtTime(freq, t); osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + duration);
    gain.gain.setValueAtTime(volume, t); gain.gain.exponentialRampToValueAtTime(.0001, t + duration); osc.connect(gain); gain.connect(this.ctx.destination); osc.start(t); osc.stop(t + duration);
  }
  place() { this.tone(420, .06, 'triangle', .025, 1.3); setTimeout(() => this.tone(690, .08, 'triangle', .02, .9), 45); }
  erase() { this.tone(170, .09, 'sawtooth', .018, .45); }
  launch() { this.tone(110, .6, 'sawtooth', .045, 3); setTimeout(() => this.tone(330, .35, 'triangle', .035, 1.8), 130); }
  impact(speed) { const now = performance.now(); if (now - this.lastImpact < 160) return; this.lastImpact = now; this.tone(70 + speed * 4, .18, 'square', Math.min(.05, .015 + speed * .004), .35); }
  win() { [392, 523, 659, 784].forEach((n, i) => setTimeout(() => this.tone(n, .5, 'sine', .045, 1), i * 140)); }
  fail() { this.tone(190, .8, 'triangle', .04, .4); }
}
