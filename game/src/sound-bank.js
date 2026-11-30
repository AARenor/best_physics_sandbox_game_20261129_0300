// Procedural Web Audio: no sound files, no network, no autoplay before a click.

export class SoundBank {
  constructor() {
    this.context = null;
    this.enabled = true;
  }

  unlock() {
    if (!this.enabled) return;
    if (!this.context) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (Context) this.context = new Context();
    }
    if (this.context?.state === 'suspended') this.context.resume();
  }

  toggle() {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  tone(frequency, duration, type = 'sine', gain = 0.08, slide = 0) {
    if (!this.enabled || !this.context) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const amp = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (slide) oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, frequency + slide), now + duration);
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(amp).connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  noise(duration = 0.2, gain = 0.09, cutoff = 1400) {
    if (!this.enabled || !this.context) return;
    const frames = Math.floor(this.context.sampleRate * duration);
    const buffer = this.context.createBuffer(1, frames, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const amp = this.context.createGain();
    amp.gain.value = gain;
    source.connect(filter).connect(amp).connect(this.context.destination);
    source.start();
  }

  click() { this.tone(480, 0.07, 'square', 0.035, -160); }
  thud(power) { this.noise(0.12 + Math.min(0.2, power / 90), 0.05 + power / 400, 700); this.tone(96, 0.19, 'triangle', 0.07, -45); }
  crack() { this.noise(0.24, 0.1, 2800); this.tone(220, 0.15, 'sawtooth', 0.045, -130); }
  chime() { this.tone(740, 0.2, 'sine', 0.07, 260); this.tone(1110, 0.3, 'sine', 0.045, 120); }
  fanfare() {
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.34, 'triangle', 0.07, f * 0.08), i * 115));
  }
  fail() { this.tone(220, 0.5, 'sawtooth', 0.06, -120); }
}
