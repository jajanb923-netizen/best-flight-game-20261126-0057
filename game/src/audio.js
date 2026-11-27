// audio.js — all sound is synthesised WebAudio: no files, no network.
// Engine hum (oscillator pitch/gain follow throttle), wind (filtered noise
// gain follows speed), ring chime, touchdown thud, crash noise, UI click.
// AudioContext is created only after the first user gesture.
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.windGain = null;
    this.windFilter = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;

    // Engine: two detuned saws through a lowpass.
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'sawtooth';
    this.engineOsc2.frequency.value = 83;
    const g2 = ctx.createGain();
    g2.gain.value = 0.5;
    this.engineOsc.connect(lp);
    this.engineOsc2.connect(g2);
    g2.connect(lp);
    lp.connect(this.engineGain);
    this.engineGain.connect(ctx.destination);
    this.engineOsc.start();
    this.engineOsc2.start();

    // Wind: looped noise buffer through a bandpass.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 700;
    this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    src.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(ctx.destination);
    src.start();
  }

  // Called every frame while flying.
  update(throttle, speedMs, flying) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const eng = flying ? 0.05 + throttle * 0.16 : 0;
    this.engineGain.gain.setTargetAtTime(eng, t, 0.1);
    this.engineOsc.frequency.setTargetAtTime(42 + throttle * 78, t, 0.1);
    this.engineOsc2.frequency.setTargetAtTime(63 + throttle * 115, t, 0.1);
    const wind = flying ? Math.min(0.22, (speedMs / 78) * 0.22) : 0;
    this.windGain.gain.setTargetAtTime(wind, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(500 + speedMs * 12, t, 0.15);
  }

  setMuted(m) {
    this.muted = m;
    if (this.ctx) {
      this.ctx.destination.gain?.setTargetAtTime?.(m ? 0 : 1, this.ctx.currentTime, 0.05);
      if (this.engineGain) this.engineGain.gain.value = m ? 0 : this.engineGain.gain.value;
      if (this.windGain) this.windGain.gain.value = m ? 0 : this.windGain.gain.value;
    }
  }

  _tone(freq, dur, type, vol, when = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  chime() {
    this._tone(880, 0.5, 'sine', 0.22);
    this._tone(1318, 0.6, 'sine', 0.18, 0.09);
    this._tone(1760, 0.7, 'sine', 0.12, 0.18);
  }

  thud() {
    this._tone(70, 0.25, 'sine', 0.5);
    this._tone(45, 0.35, 'triangle', 0.4, 0.02);
  }

  click() {
    this._tone(1200, 0.06, 'square', 0.08);
  }

  crash() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const len = ctx.sampleRate * 0.7;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    const g = ctx.createGain();
    g.gain.value = 0.5;
    src.connect(lp);
    lp.connect(g);
    g.connect(ctx.destination);
    src.start();
    this._tone(55, 0.6, 'sine', 0.5);
  }
}
