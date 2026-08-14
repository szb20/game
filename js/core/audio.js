/* TD.Audio — procedural sci-fi sound effects via WebAudio. No assets. */
(function (global) {
  'use strict';

  class AudioFX {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.noiseBuf = null;
      this.muted = false;
      this._ambient = null;
    }

    init() {
      if (this.ctx) return;
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.75;
      this.master.connect(this.ctx.destination);
      // pre-render 1s white noise
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this._startAmbient();
    }

    resume() {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    }

    setMuted(m) {
      this.muted = m;
      if (this.master) this.master.gain.value = m ? 0 : 0.75;
    }

    _now() { return this.ctx.currentTime; }

    _env(gain, t0, a, peak, decay, sus, dur) {
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(peak, t0 + a);
      gain.gain.linearRampToValueAtTime(sus, t0 + a + decay);
      gain.gain.linearRampToValueAtTime(0.0001, t0 + dur);
    }

    _tone(type, f0, f1, dur, peak, when, glide) {
      if (!this.ctx || this.muted) return;
      const t0 = this._now() + (when || 0);
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t0);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      this._env(g, t0, 0.004, peak, Math.max(0.01, dur * 0.55), 0.0001, dur);
      o.connect(g); g.connect(this.master);
      o.start(t0); o.stop(t0 + dur + 0.05);
    }

    _noise(dur, peak, filterType, f0, f1, when) {
      if (!this.ctx || this.muted) return;
      const t0 = this._now() + (when || 0);
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = filterType;
      f.frequency.setValueAtTime(f0, t0);
      f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
      f.Q.value = 0.8;
      const g = this.ctx.createGain();
      this._env(g, t0, 0.005, peak, Math.max(0.01, dur * 0.6), 0.0001, dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t0); src.stop(t0 + dur + 0.05);
    }

    _startAmbient() {
      if (!this.ctx) return;
      const t0 = this._now();
      const g = this.ctx.createGain();
      g.gain.value = 0.035;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 220;
      const o1 = this.ctx.createOscillator();
      o1.type = 'sawtooth'; o1.frequency.value = 55;
      const o2 = this.ctx.createOscillator();
      o2.type = 'sine'; o2.frequency.value = 110.5;
      const o3 = this.ctx.createOscillator();
      o3.type = 'sine'; o3.frequency.value = 55.7;
      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 0.08;
      const lfoG = this.ctx.createGain();
      lfoG.gain.value = 0.012;
      lfo.connect(lfoG); lfoG.connect(g.gain);
      o1.connect(lp); o2.connect(lp); o3.connect(lp);
      lp.connect(g); g.connect(this.master);
      o1.start(t0); o2.start(t0); o3.start(t0); lfo.start(t0);
      this._ambient = { o1, o2, o3, lfo, g };
    }

    uiClick() { this._tone('triangle', 620, 440, 0.07, 0.1); }
    uiHover() { this._tone('sine', 520, 580, 0.05, 0.04); }

    build() {
      this._tone('triangle', 180, 300, 0.16, 0.2);
      this._tone('sine', 440, 660, 0.14, 0.12, 0.05);
      this._noise(0.1, 0.08, 'bandpass', 700, 1200, 0);
    }

    upgrade() {
      [0, 0.07, 0.14].forEach((d, i) =>
        this._tone('triangle', 520 + i * 180, 680 + i * 220, 0.1, 0.15, d));
      this._tone('sine', 1560, 1980, 0.16, 0.06, 0.12);
    }

    denied() { this._tone('triangle', 200, 120, 0.18, 0.2); }

    pulseShot() {
      // arrow whoosh
      this._noise(0.12, 0.09, 'bandpass', 2200, 600, 0);
      this._tone('sine', 900, 300, 0.08, 0.06);
    }

    ionShot() {
      // arcane shimmer
      this._tone('sine', 520, 1240, 0.2, 0.14);
      this._tone('triangle', 260, 130, 0.22, 0.12, 0.01);
      this._noise(0.16, 0.07, 'bandpass', 1800, 2400, 0.02);
    }

    phaseShot() {
      // ballista thunk
      this._tone('triangle', 160, 90, 0.14, 0.22);
      this._noise(0.14, 0.1, 'bandpass', 1600, 500, 0);
      this._tone('sine', 800, 400, 0.1, 0.06, 0.02);
    }

    hit() {
      this._noise(0.07, 0.1, 'bandpass', 1400, 500, 0);
      this._tone('sine', 320, 140, 0.08, 0.12);
    }

    explosion(big) {
      const s = big ? 1 : 0.55;
      this._noise(0.42 * s, 0.3 * s, 'lowpass', 1400, 60, 0);
      this._tone('sine', 120, 32, 0.4 * s, 0.3 * s);
      this._noise(0.12, 0.12 * s, 'bandpass', 1200, 400, 0.01);
    }

    coreHit() {
      this._tone('sawtooth', 90, 38, 0.6, 0.28);
      this._noise(0.5, 0.2, 'lowpass', 700, 50, 0);
      this._tone('sine', 52, 26, 0.8, 0.18, 0.05);
    }

    beep() {
      this._tone('triangle', 660, 660, 0.08, 0.1);
    }

    waveAlarm() {
      // war horn: low fifth + rumble
      this._tone('sawtooth', 196, 196, 0.5, 0.16);
      this._tone('sawtooth', 147, 147, 0.5, 0.13, 0.01);
      this._tone('triangle', 392, 392, 0.4, 0.09, 0.05);
      this._noise(0.4, 0.06, 'lowpass', 500, 200, 0);
    }

    victory() {
      [392, 523, 659, 784].forEach((f, i) =>
        this._tone('triangle', f, f, 0.32, 0.16, i * 0.14));
      this._tone('sine', 1568, 1568, 0.7, 0.07, 0.56);
    }

    defeat() {
      [330, 262, 196, 131].forEach((f, i) =>
        this._tone('triangle', f, f * 0.97, 0.45, 0.14, i * 0.18));
      this._noise(1.2, 0.2, 'lowpass', 600, 40, 0.1);
    }
  }

  global.TD = global.TD || {};
  global.TD.Audio = AudioFX;
  if (typeof module !== 'undefined') module.exports = AudioFX;
})(typeof window !== 'undefined' ? window : globalThis);
