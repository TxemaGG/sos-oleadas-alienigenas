// Efectos de sonido sintetizados con Web Audio API: sin archivos de audio.
// El AudioContext solo puede arrancar tras un gesto del usuario, así que se crea en unlock().

export class Sfx {
  constructor(volume = 0.6) {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.volume = volume;
    this.muted = false;
  }

  /** Llamar desde un clic/tecla del usuario. Idempotente. */
  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.#applyVolume();

      // 1 s de ruido blanco reutilizable.
      const len = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setVolume(volume) {
    this.volume = volume;
    this.#applyVolume();
  }

  toggleMute() {
    this.muted = !this.muted;
    this.#applyVolume();
    return this.muted;
  }

  #applyVolume() {
    if (this.master) this.master.gain.value = this.muted ? 0 : this.volume;
  }

  get #ready() {
    return this.ctx && this.ctx.state === 'running' && !this.muted;
  }

  /** Oscilador con barrido de frecuencia y envolvente de caída. */
  #tone({ type = 'sine', freq, freqEnd = freq, duration, gain = 0.3, delay = 0, filter = null }) {
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(freqEnd, 1), t + duration);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + duration);

    let node = osc;
    if (filter) {
      const f = this.ctx.createBiquadFilter();
      f.type = filter.type;
      f.frequency.value = filter.freq;
      node.connect(f);
      node = f;
    }
    node.connect(env).connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  /** Ráfaga de ruido filtrado. */
  #noise({ duration, gain = 0.3, type = 'bandpass', freq = 1000, q = 1, delay = 0 }) {
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(f).connect(env).connect(this.master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + duration + 0.02);
  }

  /** kind: 'rifle' | 'shotgun' | 'sniper'. */
  shoot(kind = 'rifle') {
    if (!this.#ready) return;
    if (kind === 'shotgun') {
      this.#noise({ duration: 0.35, gain: 0.7, type: 'lowpass', freq: 1800, q: 0.5 });
      this.#tone({ type: 'square', freq: 110, freqEnd: 35, duration: 0.2, gain: 0.35, filter: { type: 'lowpass', freq: 600 } });
      this.#noise({ duration: 0.06, gain: 0.3, type: 'highpass', freq: 2500, delay: 0.45 }); // corredera
    } else if (kind === 'sniper') {
      this.#noise({ duration: 0.08, gain: 0.7, type: 'highpass', freq: 2500 });
      this.#tone({ type: 'sawtooth', freq: 220, freqEnd: 40, duration: 0.5, gain: 0.3, filter: { type: 'lowpass', freq: 1200 } });
      this.#noise({ duration: 0.9, gain: 0.15, type: 'lowpass', freq: 500, delay: 0.05 }); // eco
    } else {
      this.#noise({ duration: 0.12, gain: 0.5, freq: 1400, q: 0.7 });
      this.#tone({ type: 'square', freq: 160, freqEnd: 45, duration: 0.09, gain: 0.25, filter: { type: 'lowpass', freq: 900 } });
    }
  }

  weaponSwitch() {
    if (!this.#ready) return;
    this.#noise({ duration: 0.04, gain: 0.3, type: 'highpass', freq: 2000 });
    this.#noise({ duration: 0.05, gain: 0.25, type: 'bandpass', freq: 1200, delay: 0.12 });
  }

  headshot() {
    if (!this.#ready) return;
    this.#tone({ type: 'sine', freq: 1600, freqEnd: 1200, duration: 0.12, gain: 0.22 });
    this.#tone({ type: 'triangle', freq: 2400, duration: 0.08, gain: 0.1, delay: 0.03 });
  }

  empty() {
    if (!this.#ready) return;
    this.#noise({ duration: 0.03, gain: 0.3, type: 'highpass', freq: 3000 });
  }

  reload(duration) {
    if (!this.#ready) return;
    this.#noise({ duration: 0.05, gain: 0.35, type: 'highpass', freq: 2200 });
    this.#tone({ type: 'square', freq: 300, freqEnd: 200, duration: 0.05, gain: 0.1, delay: duration * 0.35 });
    this.#noise({ duration: 0.06, gain: 0.4, type: 'highpass', freq: 1800, delay: duration * 0.8 });
  }

  hit() {
    if (!this.#ready) return;
    this.#tone({ type: 'sine', freq: 950, freqEnd: 420, duration: 0.07, gain: 0.2 });
  }

  kill() {
    if (!this.#ready) return;
    this.#tone({ type: 'sawtooth', freq: 420, freqEnd: 70, duration: 0.35, gain: 0.25, filter: { type: 'lowpass', freq: 1200 } });
    this.#noise({ duration: 0.25, gain: 0.25, type: 'lowpass', freq: 600 });
  }

  hurt() {
    if (!this.#ready) return;
    this.#tone({ type: 'sine', freq: 130, freqEnd: 55, duration: 0.22, gain: 0.55 });
    this.#noise({ duration: 0.15, gain: 0.3, type: 'lowpass', freq: 400 });
  }

  waveStart() {
    if (!this.#ready) return;
    this.#tone({ type: 'triangle', freq: 440, duration: 0.15, gain: 0.25 });
    this.#tone({ type: 'triangle', freq: 660, duration: 0.25, gain: 0.25, delay: 0.14 });
  }

  waveClear() {
    if (!this.#ready) return;
    [523, 659, 784].forEach((freq, i) =>
      this.#tone({ type: 'triangle', freq, duration: 0.22, gain: 0.22, delay: i * 0.11 }),
    );
  }

  spit() {
    if (!this.#ready) return;
    this.#noise({ duration: 0.18, gain: 0.35, type: 'lowpass', freq: 700, q: 4 });
    this.#tone({ type: 'sine', freq: 260, freqEnd: 520, duration: 0.15, gain: 0.15 });
  }

  acidSplash() {
    if (!this.#ready) return;
    this.#noise({ duration: 0.2, gain: 0.25, type: 'bandpass', freq: 900, q: 2 });
  }

  pickup() {
    if (!this.#ready) return;
    this.#tone({ type: 'sine', freq: 660, duration: 0.1, gain: 0.25 });
    this.#tone({ type: 'sine', freq: 990, duration: 0.18, gain: 0.25, delay: 0.08 });
  }

  powerup() {
    if (!this.#ready) return;
    [440, 554, 659, 880].forEach((freq, i) =>
      this.#tone({ type: 'square', freq, duration: 0.12, gain: 0.12, delay: i * 0.06, filter: { type: 'lowpass', freq: 2500 } }),
    );
  }

  explosion() {
    if (!this.#ready) return;
    this.#noise({ duration: 0.9, gain: 0.9, type: 'lowpass', freq: 1100, q: 0.6 });
    this.#tone({ type: 'sine', freq: 95, freqEnd: 28, duration: 0.8, gain: 0.7 });
    this.#noise({ duration: 1.8, gain: 0.3, type: 'lowpass', freq: 260, delay: 0.12 }); // retumbo
  }

  bossRoar() {
    if (!this.#ready) return;
    this.#tone({ type: 'sawtooth', freq: 90, freqEnd: 45, duration: 1.4, gain: 0.45, filter: { type: 'lowpass', freq: 500 } });
    this.#noise({ duration: 1.2, gain: 0.3, type: 'lowpass', freq: 300 });
  }

  streakUp() {
    if (!this.#ready) return;
    this.#tone({ type: 'triangle', freq: 880, freqEnd: 1320, duration: 0.15, gain: 0.2 });
  }

  gameOver() {
    if (!this.#ready) return;
    this.#tone({ type: 'sawtooth', freq: 392, freqEnd: 98, duration: 1.1, gain: 0.25, filter: { type: 'lowpass', freq: 900 } });
  }
}
