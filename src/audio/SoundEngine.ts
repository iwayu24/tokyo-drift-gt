import { CarTelemetry, PoliceState } from '../types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  private oscMain: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private oscHarm: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private tireGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private turboGain: GainNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenFilter: BiquadFilterNode | null = null;
  private sirenGain: GainNode | null = null;

  public enabled = true;
  private initialized = false;

  public initOnGesture(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = this.enabled ? 0.34 : 0;
    master.connect(ctx.destination);
    this.masterGain = master;

    // 1. Multi-oscillator GT Flat-6 / Inline-6 Engine Synth
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 320;
    engineFilter.Q.value = 2.4;

    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 256 - 1;
      curve[i] = ((3 + 12) * x * 20 * (Math.PI / 180)) / (Math.PI + 12 * Math.abs(x));
    }
    shaper.curve = curve;

    const engineGain = ctx.createGain();
    engineGain.gain.value = 0.22;

    const oscMain = ctx.createOscillator();
    oscMain.type = 'sawtooth';
    oscMain.frequency.value = 55;

    const oscSub = ctx.createOscillator();
    oscSub.type = 'triangle';
    oscSub.frequency.value = 27.5;

    const oscHarm = ctx.createOscillator();
    oscHarm.type = 'sawtooth';
    oscHarm.frequency.value = 110;

    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.28;

    oscMain.connect(shaper);
    oscSub.connect(shaper);
    oscHarm.connect(harmGain);
    harmGain.connect(shaper);
    shaper.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);

    oscMain.start();
    oscSub.start();
    oscHarm.start();

    this.oscMain = oscMain;
    this.oscSub = oscSub;
    this.oscHarm = oscHarm;
    this.engineFilter = engineFilter;
    this.engineGain = engineGain;

    // 2. Turbo Spool Whistle
    const turboOsc = ctx.createOscillator();
    turboOsc.type = 'sine';
    turboOsc.frequency.value = 1800;
    const turboGain = ctx.createGain();
    turboGain.gain.value = 0;
    turboOsc.connect(turboGain);
    turboGain.connect(master);
    turboOsc.start();
    this.turboOsc = turboOsc;
    this.turboGain = turboGain;

    // 3. Shared Noise Buffer for Tire Screech & Wind Rush
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    // Tire Screech
    const tireSrc = ctx.createBufferSource();
    tireSrc.buffer = noiseBuf;
    tireSrc.loop = true;
    const tireFilter = ctx.createBiquadFilter();
    tireFilter.type = 'bandpass';
    tireFilter.frequency.value = 1450;
    tireFilter.Q.value = 4.8;
    const tireGain = ctx.createGain();
    tireGain.gain.value = 0;
    tireSrc.connect(tireFilter);
    tireFilter.connect(tireGain);
    tireGain.connect(master);
    tireSrc.start();
    this.tireFilter = tireFilter;
    this.tireGain = tireGain;

    // High-speed Wind Rush
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'highpass';
    windFilter.frequency.value = 520;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windSrc.start();
    this.windGain = windGain;

    // 4. Proximity Police Siren Synth
    const sirenOsc = ctx.createOscillator();
    sirenOsc.type = 'sawtooth';
    sirenOsc.frequency.value = 780;
    const sirenFilter = ctx.createBiquadFilter();
    sirenFilter.type = 'bandpass';
    sirenFilter.frequency.value = 920;
    sirenFilter.Q.value = 2.6;
    const sirenGain = ctx.createGain();
    sirenGain.gain.value = 0;
    sirenOsc.connect(sirenFilter);
    sirenFilter.connect(sirenGain);
    sirenGain.connect(master);
    sirenOsc.start();
    this.sirenOsc = sirenOsc;
    this.sirenFilter = sirenFilter;
    this.sirenGain = sirenGain;

    this.initialized = true;
  }

  public toggleMute(): boolean {
    this.enabled = !this.enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.enabled ? 0.34 : 0, this.ctx.currentTime, 0.05);
    }
    return this.enabled;
  }

  public playShiftPop(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.12);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playImpact(intensity: number): void {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.22);
    const vol = Math.min(0.65, 0.15 + intensity * 0.03);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playCrash(intensity: number): void {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.85, 0.35 + intensity * 0.015);

    // 1. Sub-bass heavy impact punch
    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(145, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.38);
    subG.gain.setValueAtTime(vol, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    sub.connect(subG);
    subG.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.44);

    // 2. Metallic crunch + shattering debris noise burst
    const len = Math.floor(this.ctx.sampleRate * 0.45);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, now);
    bp.frequency.exponentialRampToValueAtTime(380, now + 0.4);
    bp.Q.value = 1.2;

    const nG = this.ctx.createGain();
    nG.gain.setValueAtTime(vol * 0.9, now);
    nG.gain.exponentialRampToValueAtTime(0.001, now + 0.44);

    noise.connect(bp);
    bp.connect(nG);
    nG.connect(this.masterGain);
    noise.start(now);
  }

  public playTakedown(): void {
    this.playCrash(45);
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(1040, now + 0.16);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  public playEscaped(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 783.99];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t0 = now + idx * 0.11;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.22, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.32);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.34);
    });
  }

  public playBusted(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.55);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  public playBoostPad(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(1480, now + 0.28);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playLanding(impactVy: number): void {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.2);
    const vol = Math.min(0.45, 0.14 + impactVy * 0.015);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playCannonFire(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;

    // 1. Massive 120mm sub-bass cannon punch
    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(115, now);
    sub.frequency.exponentialRampToValueAtTime(22, now + 0.45);
    subG.gain.setValueAtTime(0.75, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    sub.connect(subG);
    subG.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.5);

    // 2. Concussive high-pressure muzzle blast burst
    const len = Math.floor(this.ctx.sampleRate * 0.38);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.2));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2200, now);
    lp.frequency.exponentialRampToValueAtTime(160, now + 0.36);
    const nG = this.ctx.createGain();
    nG.gain.setValueAtTime(0.62, now);
    nG.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    noise.connect(lp);
    lp.connect(nG);
    nG.connect(this.masterGain);
    noise.start(now);
  }

  public update(t: CarTelemetry, isPlaying: boolean, police?: PoliceState): void {
    if (!this.initialized || !this.ctx || !this.oscMain || !this.oscSub || !this.oscHarm) return;
    const now = this.ctx.currentTime;

    if (!isPlaying || !this.enabled) {
      this.engineGain?.gain.setTargetAtTime(0.03, now, 0.1);
      this.tireGain?.gain.setTargetAtTime(0, now, 0.08);
      this.windGain?.gain.setTargetAtTime(0, now, 0.08);
      this.turboGain?.gain.setTargetAtTime(0, now, 0.08);
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const rpmNorm = (t.rpm - 900) / 8300;
    const pitchFactor =
      t.vehicleId === 'tank'
        ? 0.56
        : t.vehicleId === 'monster'
          ? 0.72
          : t.vehicleId === 'formula'
            ? 1.48
            : 1.0;
    const baseFreq = (46 + rpmNorm * 185) * pitchFactor;

    this.oscMain.frequency.setTargetAtTime(baseFreq, now, 0.03);
    this.oscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.03);
    this.oscHarm.frequency.setTargetAtTime(baseFreq * 1.5, now, 0.03);

    const cutoff = 260 + rpmNorm * 1950 + t.throttle * 820;
    this.engineFilter?.frequency.setTargetAtTime(cutoff, now, 0.04);
    this.engineGain?.gain.setTargetAtTime(0.18 + t.throttle * 0.16 + (t.isBoosting ? 0.1 : 0), now, 0.05);

    // High-RPM intake / turbo whine
    const turboAmt = Math.max(0, (rpmNorm - 0.45) * t.throttle) * (t.isBoosting ? 0.085 : 0.035);
    this.turboOsc?.frequency.setTargetAtTime(1600 + rpmNorm * 2600, now, 0.06);
    this.turboGain?.gain.setTargetAtTime(turboAmt, now, 0.08);

    // Tire screech during drift or heavy brake lock
    const screech = t.isDrifting
      ? Math.min(0.24, (t.driftAngleDeg / 45) * 0.18 * Math.min(1, t.speedKmh / 65))
      : 0;
    this.tireFilter?.frequency.setTargetAtTime(1250 + Math.min(800, t.speedKmh * 4), now, 0.05);
    this.tireGain?.gain.setTargetAtTime(screech, now, 0.05);

    // Wind rush up to 520+ km/h
    const windAmt = t.speedKmh > 80 ? Math.min(0.24, ((t.speedKmh - 80) / 440) * 0.24) : 0;
    this.windGain?.gain.setTargetAtTime(windAmt, now, 0.1);

    // Police siren wail scaled by closest pursuer proximity
    if (
      police &&
      (police.status === 'pursuit' || police.status === 'evading') &&
      police.activeUnits > 0
    ) {
      const sirenFreq = 900 + Math.sin(now * 4.2) * 280;
      const prox = Math.max(0, 1 - police.closestDist / 170);
      const targetSiren =
        police.status === 'evading' ? prox * 0.065 : 0.02 + prox * 0.105;
      this.sirenOsc?.frequency.setTargetAtTime(sirenFreq, now, 0.04);
      this.sirenFilter?.frequency.setTargetAtTime(sirenFreq * 1.05, now, 0.05);
      this.sirenGain?.gain.setTargetAtTime(targetSiren, now, 0.08);
    } else {
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.1);
    }
  }
}
