// Web Audio API 程序化太空艙聲效合成器（無需外部音檔，純即時合成深空環境共鳴與航太遙測音效）

export class SpaceAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.initialized = false;
    this.thrusterGain = null;
    this.ambientGain = null;
    this.lastScanPing = 0;
    this.lastAlarmBeep = 0;
  }

  init() {
    if (this.initialized) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.initialized = true;

    // 1. 深空艙內低頻共鳴背景音 (柔和宇宙氛圍)
    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = this.enabled ? 0.045 : 0;
    this.ambientGain.connect(this.ctx.destination);

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    osc1.type = 'sine';
    osc1.frequency.value = 55; // A1 低頻
    osc2.type = 'triangle';
    osc2.frequency.value = 82.41; // E2 五度共鳴
    filter.type = 'lowpass';
    filter.frequency.value = 180;

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(this.ambientGain);
    osc1.start();
    osc2.start();

    // 2. 離子推進器白噪音濾波聲道
    const bufferSize = this.ctx.sampleRate * 1.5;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.55;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const thrustFilter = this.ctx.createBiquadFilter();
    thrustFilter.type = 'bandpass';
    thrustFilter.frequency.value = 240;
    thrustFilter.Q.value = 1.4;

    this.thrusterGain = this.ctx.createGain();
    this.thrusterGain.gain.value = 0;

    noise.connect(thrustFilter);
    thrustFilter.connect(this.thrusterGain);
    this.thrusterGain.connect(this.ctx.destination);
    noise.start();
  }

  resumeIfNeeded() {
    if (!this.initialized) this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    if (!this.initialized && this.enabled) {
      this.init();
    }
    if (this.ctx && this.ambientGain) {
      this.ambientGain.gain.setTargetAtTime(this.enabled ? 0.045 : 0, this.ctx.currentTime, 0.15);
    }
    if (!this.enabled && this.thrusterGain && this.ctx) {
      this.thrusterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
    return this.enabled;
  }

  setThrusting(active) {
    if (!this.initialized || !this.thrusterGain) return;
    const target = this.enabled && active ? 0.09 : 0;
    this.thrusterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.06);
  }

  playTone(freq, duration = 0.16, type = 'sine', vol = 0.08, endFreq = null) {
    if (!this.enabled) return;
    this.resumeIfNeeded();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }

    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playBurnPulse() {
    this.playTone(170, 0.24, 'triangle', 0.11, 85);
  }

  playScanTick(progress01) {
    const now = performance.now();
    if (now - this.lastScanPing < 340) return;
    this.lastScanPing = now;
    this.playTone(520 + progress01 * 380, 0.09, 'sine', 0.05);
  }

  playScanComplete() {
    this.playTone(587.33, 0.14, 'sine', 0.09);
    setTimeout(() => this.playTone(880, 0.26, 'sine', 0.1), 110);
    setTimeout(() => this.playTone(1174.66, 0.35, 'triangle', 0.08), 220);
  }

  playSlingshotBoost() {
    this.playTone(260, 0.55, 'sine', 0.11, 780);
    setTimeout(() => this.playTone(523.25, 0.35, 'triangle', 0.09, 1046.5), 140);
  }

  playProbeSuccess() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.22, 'sine', 0.08), idx * 90);
    });
  }

  playProbeFail() {
    this.playTone(220, 0.2, 'sawtooth', 0.06, 150);
    setTimeout(() => this.playTone(165, 0.28, 'sawtooth', 0.06, 120), 150);
  }

  playWarningBeep() {
    const now = performance.now();
    if (now - this.lastAlarmBeep < 650) return;
    this.lastAlarmBeep = now;
    this.playTone(740, 0.11, 'square', 0.04, 680);
  }
}
