// Tiny procedural sound bank: impacts, core shatters and rocket hiss, all made in WebAudio.

export class SoundBank {
  constructor() {
    this.context = null;
    this.enabled = true;
  }

  unlock() {
    if (!this.context) {
      const AudioCtor = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (AudioCtor) this.context = new AudioCtor();
    }
    if (this.context?.state === 'suspended') this.context.resume();
  }

  tone(frequency, duration, type = 'sine', gain = 0.08, slide = 0) {
    if (!this.enabled || !this.context) return;
    const now = this.context.currentTime;
    const osc = this.context.createOscillator();
    const volume = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, frequency + slide), now + duration);
    volume.gain.setValueAtTime(gain, now);
    volume.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(volume).connect(this.context.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  noise(duration, gain = 0.08) {
    if (!this.enabled || !this.context) return;
    const frames = Math.floor(this.context.sampleRate * duration);
    const buffer = this.context.createBuffer(1, frames, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const volume = this.context.createGain();
    source.buffer = buffer;
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    volume.gain.value = gain;
    source.connect(filter).connect(volume).connect(this.context.destination);
    source.start();
  }

  impact(power) {
    this.tone(110 + power * 16, 0.2, 'triangle', Math.min(0.16, 0.03 + power * 0.006), -60);
    this.noise(0.12, Math.min(0.12, power * 0.005));
  }

  shatter() {
    this.tone(760, 0.35, 'sawtooth', 0.07, -590);
    this.noise(0.3, 0.09);
  }

  launch() {
    this.tone(190, 0.35, 'square', 0.05, 220);
  }

  win() {
    [392, 523, 659, 784].forEach((f, i) => setTimeout(() => this.tone(f, 0.28, 'triangle', 0.07), i * 110));
  }
}
