import * as THREE from 'three';
import {
  clampSirenPitch,
  computeSirenFrequencies,
  computeTireScreechParams,
} from './dioramaLogic';

/**
 * Spatial procedural Web Audio engine for the Lucknow tabletop diorama.
 * Zero external audio files — synthesizes:
 * - 108 ambulance dual-tone siren & ambient breeze bed
 * - Continuous burnout tire screech while charging nitro
 * - Nitro boost afterburner whoosh + overdrive plasma riser on launch
 * - Heavy suspension thud & gravel chirp on jump landing impact
 */
export class DioramaSpatialAudio {
  private listener: THREE.AudioListener | null = null;
  private sirenSource: THREE.PositionalAudio | null = null;
  private sirenOscA: OscillatorNode | null = null;
  private sirenOscB: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenFilter: BiquadFilterNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientSource: AudioBufferSourceNode | null = null;

  // Persistent tire-screech synthesis chain
  private screechSource: AudioBufferSourceNode | null = null;
  private screechFilterA: BiquadFilterNode | null = null;
  private screechFilterB: BiquadFilterNode | null = null;
  private screechLfo: OscillatorNode | null = null;
  private screechLfoGain: GainNode | null = null;
  private screechGain: GainNode | null = null;

  private ctx: AudioContext | null = null;
  private isEnabled = false;
  private modPhase = 0;
  private sirenPitch = 1.0;

  /**
   * Attaches the positional listener to the camera and mounts the spatial
   * emitter on the ambulance group. Safe to call before user gesture.
   */
  attach(camera: THREE.Camera, ambulanceTarget: THREE.Object3D): void {
    if (this.listener) return;
    try {
      this.listener = new THREE.AudioListener();
      camera.add(this.listener);
      this.sirenSource = new THREE.PositionalAudio(this.listener);
      this.sirenSource.setRefDistance(0.55);
      this.sirenSource.setRolloffFactor(1.8);
      this.sirenSource.setDistanceModel('inverse');
      this.sirenSource.setDirectionalCone(220, 320, 0.55);
      ambulanceTarget.add(this.sirenSource);
    } catch {
      // Headless or audio-restricted environments degrade silently.
    }
  }

  private ensureContext(): AudioContext | null {
    if (!this.listener) return null;
    try {
      if (!this.ctx) {
        this.ctx = this.listener.context;
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (!this.sirenOscA && this.sirenSource && this.ctx) {
        const ctx = this.ctx;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 1480;
        filter.Q.value = 1.6;

        const gain = ctx.createGain();
        gain.gain.value = 0;

        const oscA = ctx.createOscillator();
        oscA.type = 'triangle';
        oscA.frequency.value = 660;

        const oscB = ctx.createOscillator();
        oscB.type = 'sine';
        oscB.frequency.value = 880;
        const subGain = ctx.createGain();
        subGain.gain.value = 0.25;

        oscA.connect(filter);
        oscB.connect(subGain);
        subGain.connect(filter);
        filter.connect(gain);
        gain.connect(this.sirenSource.getOutput());

        oscA.start();
        oscB.start();

        this.sirenOscA = oscA;
        this.sirenOscB = oscB;
        this.sirenFilter = filter;
        this.sirenGain = gain;

        // Gentle ambient Gomti water/breeze noise bed
        const bufLen = ctx.sampleRate * 2;
        const buffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < bufLen; i++) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.02 * white) / 1.02;
          data[i] = lastOut * 2.2;
        }
        const noise = ctx.createBufferSource();
        noise.buffer = buffer;
        noise.loop = true;

        const ambFilter = ctx.createBiquadFilter();
        ambFilter.type = 'bandpass';
        ambFilter.frequency.value = 340;
        ambFilter.Q.value = 0.7;

        const ambGain = ctx.createGain();
        ambGain.gain.value = 0;

        noise.connect(ambFilter);
        ambFilter.connect(ambGain);
        ambGain.connect(ctx.destination);
        noise.start();

        this.ambientSource = noise;
        this.ambientGain = ambGain;

        // Looping white-noise source -> dual resonant bandpass filters for tire screech
        const screechLen = ctx.sampleRate;
        const screechBuf = ctx.createBuffer(1, screechLen, ctx.sampleRate);
        const sData = screechBuf.getChannelData(0);
        for (let i = 0; i < screechLen; i++) {
          sData[i] = Math.random() * 2 - 1;
        }
        const screechSrc = ctx.createBufferSource();
        screechSrc.buffer = screechBuf;
        screechSrc.loop = true;

        const filterA = ctx.createBiquadFilter();
        filterA.type = 'bandpass';
        filterA.frequency.value = 1150;
        filterA.Q.value = 8.0;

        const filterB = ctx.createBiquadFilter();
        filterB.type = 'bandpass';
        filterB.frequency.value = 2280;
        filterB.Q.value = 6.5;

        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 26;
        const lfoGain = ctx.createGain();
        lfoGain.gain.value = 95;
        lfo.connect(lfoGain);
        lfoGain.connect(filterA.frequency);
        lfoGain.connect(filterB.frequency);

        const sGain = ctx.createGain();
        sGain.gain.value = 0;

        screechSrc.connect(filterA);
        screechSrc.connect(filterB);
        filterA.connect(sGain);
        filterB.connect(sGain);
        sGain.connect(this.sirenSource.getOutput());

        screechSrc.start();
        lfo.start();

        this.screechSource = screechSrc;
        this.screechFilterA = filterA;
        this.screechFilterB = filterB;
        this.screechLfo = lfo;
        this.screechLfoGain = lfoGain;
        this.screechGain = sGain;
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  get enabled(): boolean {
    return this.isEnabled;
  }

  setEnabled(enabled: boolean): void {
    this.isEnabled = enabled;
    if (enabled) {
      const ctx = this.ensureContext();
      if (ctx && this.sirenGain && this.ambientGain) {
        const now = ctx.currentTime;
        this.sirenGain.gain.cancelScheduledValues(now);
        this.sirenGain.gain.setTargetAtTime(0.085, now, 0.12);
        this.ambientGain.gain.cancelScheduledValues(now);
        this.ambientGain.gain.setTargetAtTime(0.032, now, 0.2);
      }
    } else if (this.ctx && this.sirenGain && this.ambientGain) {
      const now = this.ctx.currentTime;
      this.sirenGain.gain.cancelScheduledValues(now);
      this.sirenGain.gain.setTargetAtTime(0, now, 0.08);
      this.ambientGain.gain.cancelScheduledValues(now);
      this.ambientGain.gain.setTargetAtTime(0, now, 0.1);
    }
  }

  toggle(): boolean {
    this.setEnabled(!this.isEnabled);
    return this.isEnabled;
  }

  /** Sets the 108 ambulance siren pitch multiplier (clamped 0.65..1.65). */
  setSirenPitch(multiplier: number): void {
    this.sirenPitch = clampSirenPitch(multiplier);
  }

  getSirenPitch(): number {
    return this.sirenPitch;
  }

  /** Drives the burnout tire screech Web Audio effect while nitro is charging. */
  setTireScreech(active: boolean, charge01 = 0): void {
    if (!active) {
      if (this.ctx && this.screechGain) {
        const now = this.ctx.currentTime;
        this.screechGain.gain.cancelScheduledValues(now);
        this.screechGain.gain.setTargetAtTime(0, now, 0.045);
      }
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.screechGain || !this.screechFilterA || !this.screechFilterB) {
      return;
    }
    const {freqA, freqB, gain} = computeTireScreechParams(charge01);
    const now = ctx.currentTime;
    this.screechFilterA.frequency.setTargetAtTime(freqA, now, 0.04);
    this.screechFilterB.frequency.setTargetAtTime(freqB, now, 0.04);
    this.screechGain.gain.setTargetAtTime(gain, now, 0.04);
  }

  /** Triggers nitro boost turbine roar, sub-bass punch & overdrive riser on jump launch. */
  playNitroJump(power01 = 0.5, combo = 1): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const power = Math.max(0.3, Math.min(1, power01));
    const now = ctx.currentTime;

    // 1. Sub launch punch
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135 + power * 90, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.32);
    oscGain.gain.setValueAtTime(0.16 + power * 0.08, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);

    // 2. Overdrive plasma turbine riser when boosted hard
    if (power >= 0.65) {
      const turboOsc = ctx.createOscillator();
      const turboFilter = ctx.createBiquadFilter();
      const turboGain = ctx.createGain();
      turboOsc.type = 'sawtooth';
      turboOsc.frequency.setValueAtTime(160, now);
      turboOsc.frequency.exponentialRampToValueAtTime(520 + power * 240, now + 0.28);
      turboFilter.type = 'lowpass';
      turboFilter.frequency.setValueAtTime(750, now);
      turboFilter.frequency.exponentialRampToValueAtTime(2400, now + 0.24);
      turboGain.gain.setValueAtTime(0.065, now);
      turboGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      turboOsc.connect(turboFilter);
      turboFilter.connect(turboGain);
      turboGain.connect(this.sirenSource ? this.sirenSource.getOutput() : ctx.destination);
      turboOsc.start(now);
      turboOsc.stop(now + 0.38);
    }

    // 3. Combo chime ping for chained stunts
    if (combo > 1 || power >= 0.72) {
      const ping = ctx.createOscillator();
      const pingGain = ctx.createGain();
      ping.type = 'triangle';
      const baseNote = 520 + Math.min(6, combo - 1) * 95;
      ping.frequency.setValueAtTime(baseNote, now + 0.04);
      ping.frequency.exponentialRampToValueAtTime(baseNote * 1.45, now + 0.22);
      pingGain.gain.setValueAtTime(0.075, now + 0.04);
      pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      ping.connect(pingGain);
      pingGain.connect(ctx.destination);
      ping.start(now + 0.04);
      ping.stop(now + 0.28);
    }

    // 4. Filtered nitro jet whoosh
    const dur = 0.5 + power * 0.22;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 0.85);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(280, now);
    bp.frequency.exponentialRampToValueAtTime(1250 + power * 820, now + 0.2);
    bp.frequency.exponentialRampToValueAtTime(260, now + dur);
    bp.Q.value = 1.3;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.16 + power * 0.1, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.sirenSource ? this.sirenSource.getOutput() : ctx.destination);
    noise.start(now);
  }

  /** Synthesizes heavy suspension thump, spring clack, and rubber chirp on jump landing. */
  playLandingImpact(power01 = 0.5): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const power = Math.max(0.3, Math.min(1, power01));
    const now = ctx.currentTime;

    // 1. Heavy chassis thud
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(98 + power * 26, now);
    thud.frequency.exponentialRampToValueAtTime(30, now + 0.24);
    thudGain.gain.setValueAtTime(0.2 + power * 0.1, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    thud.connect(thudGain);
    thudGain.connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.28);

    // 2. Suspension metallic clack
    const spring = ctx.createOscillator();
    const springGain = ctx.createGain();
    spring.type = 'triangle';
    spring.frequency.setValueAtTime(320 + power * 60, now);
    spring.frequency.exponentialRampToValueAtTime(125, now + 0.11);
    springGain.gain.setValueAtTime(0.09 + power * 0.04, now);
    springGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    spring.connect(springGain);
    springGain.connect(this.sirenSource ? this.sirenSource.getOutput() : ctx.destination);
    spring.start(now);
    spring.stop(now + 0.13);

    // 3. Short tire touchdown chirp / gravel crunch
    const dur = 0.14;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.4);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(1150, now);
    lp.frequency.exponentialRampToValueAtTime(540, now + dur);
    lp.Q.value = 2.2;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.14 + power * 0.06, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(lp);
    lp.connect(nGain);
    nGain.connect(this.sirenSource ? this.sirenSource.getOutput() : ctx.destination);
    noise.start(now);
  }

  update(dt: number, isJumping: boolean): void {
    if (!this.isEnabled || !this.ctx || !this.sirenOscA || !this.sirenOscB) return;
    this.modPhase += dt * (isJumping ? 2.8 : 1.7);
    const {freqA, freqB, filterCutoff} = computeSirenFrequencies(
      this.modPhase,
      this.sirenPitch
    );
    const now = this.ctx.currentTime;
    this.sirenOscA.frequency.setTargetAtTime(freqA, now, 0.04);
    this.sirenOscB.frequency.setTargetAtTime(freqB, now, 0.04);
    if (this.sirenFilter) {
      this.sirenFilter.frequency.setTargetAtTime(
        isJumping ? Math.min(4400, filterCutoff * 1.25) : filterCutoff,
        now,
        0.08
      );
    }
  }

  dispose(): void {
    try {
      this.sirenOscA?.stop();
      this.sirenOscB?.stop();
      this.ambientSource?.stop();
      this.screechSource?.stop();
      this.screechLfo?.stop();
      this.sirenOscA?.disconnect();
      this.sirenOscB?.disconnect();
      this.ambientSource?.disconnect();
      this.screechSource?.disconnect();
      this.screechLfo?.disconnect();
      this.screechLfoGain?.disconnect();
      this.screechFilterA?.disconnect();
      this.screechFilterB?.disconnect();
      this.screechGain?.disconnect();
      this.sirenGain?.disconnect();
      this.ambientGain?.disconnect();
      this.sirenSource?.removeFromParent();
      if (this.listener && this.listener.parent) {
        this.listener.parent.remove(this.listener);
      }
    } catch {
      // Ignore cleanup errors on unstarted AudioContext
    }
    this.sirenOscA = null;
    this.sirenOscB = null;
    this.ambientSource = null;
    this.screechSource = null;
    this.screechLfo = null;
    this.screechLfoGain = null;
    this.screechFilterA = null;
    this.screechFilterB = null;
    this.screechGain = null;
    this.sirenGain = null;
    this.ambientGain = null;
    this.sirenSource = null;
    this.listener = null;
    this.ctx = null;
  }
}
