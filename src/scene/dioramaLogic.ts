export interface JumpPose {
  /** Extra height above resting mid-ramp poise (meters). */
  heightOffset: number;
  /** Pitch angle in radians (positive lifts nose upward). */
  pitchRad: number;
  /** Subtle roll sway in radians. */
  rollRad: number;
  /** Nitro flame length multiplier (1 = idle cruise, ~2.3 = launch burst). */
  flameBoost: number;
  /** Wheel spin speed multiplier. */
  wheelSpeed: number;
  /** 0..1 spark burst intensity emitted right at ramp takeoff & landing. */
  sparkIntensity: number;
  /** Active jump progress 0..1, or 0 while idling. */
  progress: number;
  /** Whether a stunt jump animation is currently active. */
  isJumping: boolean;
}

export const STUNT_JUMP_DURATION_S = 1.45;
export const STUNT_JUMP_PEAK_HEIGHT_M = 0.085;

/**
 * Evaluates the hero 108 Ambulance pose both during idle mid-launch poise
 * and during a triggered parabolic stunt jump + suspension landing settle.
 */
export function evaluateAmbulancePose(
  elapsedS: number,
  jumpElapsedS: number | null,
  chargeLevel01 = 0,
  launchPower = 0.5
): JumpPose {
  const charge = Math.max(0, Math.min(1, chargeLevel01));
  const power = Math.max(0.3, Math.min(1, launchPower));
  const isCharging = charge > 0.01 && jumpElapsedS === null;

  const revJitter = isCharging ? Math.sin(elapsedS * 48.0) * 0.0018 * charge : 0;
  const idleBob =
    (isCharging ? -0.0045 * charge + revJitter : Math.sin(elapsedS * 2.2) * 0.0045);
  const idlePitch =
    0.24 +
    (isCharging ? 0.065 * charge : Math.sin(elapsedS * 2.2 - 0.6) * 0.014);
  const idleRoll = isCharging
    ? Math.sin(elapsedS * 36.0) * 0.018 * charge
    : Math.sin(elapsedS * 1.45) * 0.012;
  const idleFlame =
    0.92 +
    charge * 1.25 +
    Math.sin(elapsedS * (isCharging ? 34.0 : 18.0)) * 0.14 +
    Math.sin(elapsedS * 31.0) * 0.08;

  if (jumpElapsedS === null || jumpElapsedS < 0 || jumpElapsedS >= STUNT_JUMP_DURATION_S) {
    return {
      heightOffset: idleBob,
      pitchRad: idlePitch,
      rollRad: idleRoll,
      flameBoost: idleFlame,
      wheelSpeed: isCharging ? 18.0 + charge * 18.0 : 7.5,
      sparkIntensity: isCharging && charge >= 0.72 ? 0.35 + Math.sin(elapsedS * 40) * 0.2 : 0,
      progress: 0,
      isJumping: false,
    };
  }

  const t = jumpElapsedS / STUNT_JUMP_DURATION_S;
  const heightScale = 0.78 + power * 0.68;
  const isOverdrive = power >= 0.72;

  // Parabolic airborne phase (0..0.72), damped suspension landing bounce (0.72..1.0)
  let heightOffset = 0;
  let pitchRad = idlePitch;
  let rollRad = idleRoll;
  let flameBoost = idleFlame;
  let sparkIntensity = 0;
  let wheelSpeed = 18.0;

  if (t < 0.72) {
    const airT = t / 0.72;
    heightOffset = Math.sin(airT * Math.PI) * STUNT_JUMP_PEAK_HEIGHT_M * heightScale;
    // Nose flares up sharply at launch, levels at apex, dips slightly before landing
    pitchRad = 0.24 + Math.cos(airT * Math.PI) * (0.2 + power * 0.1);
    // Overdrive charge triggers a crisp 360-degree mid-air barrel roll
    rollRad = isOverdrive
      ? airT * Math.PI * 2
      : Math.sin(airT * Math.PI * 2) * 0.045;
    flameBoost =
      1.15 +
      power * 0.65 +
      Math.pow(1 - airT, 1.4) * 1.25 +
      Math.sin(elapsedS * 38.0) * 0.16;
    sparkIntensity = airT < 0.26 ? 1 - airT / 0.26 : 0;
    wheelSpeed = 22.0 + power * 8.0 - airT * 6.0;
  } else {
    const landT = (t - 0.72) / 0.28;
    // Damped spring settle
    heightOffset = -Math.sin(landT * Math.PI * 2.0) * Math.exp(-landT * 3.8) * 0.015;
    pitchRad = 0.24 - Math.sin(landT * Math.PI * 1.5) * Math.exp(-landT * 3.5) * 0.085;
    rollRad = Math.sin(landT * Math.PI * 2) * Math.exp(-landT * 4.0) * 0.025;
    flameBoost = 0.85 + Math.sin(elapsedS * 24.0) * 0.12;
    sparkIntensity = landT < 0.35 ? (1 - landT / 0.35) * 0.9 : 0;
    wheelSpeed = 10.0 - landT * 2.5;
  }

  return {
    heightOffset,
    pitchRad,
    rollRad,
    flameBoost,
    wheelSpeed,
    sparkIntensity,
    progress: t,
    isJumping: true,
  };
}

/**
 * Evaluates the compact green-and-yellow auto-rickshaw loop along the side lane.
 * Returns position offset along Z, subtle engine vibration Y, and facing rotation.
 */
export function evaluateAutoRickshawMotion(elapsedS: number): {
  z: number;
  yBounce: number;
  pitch: number;
  wheelAngle: number;
} {
  const speed = 0.18;
  // Gentle back-and-forth or smooth wrapping lane pass between foreground and mid-arch
  const phase = (elapsedS * speed) % 1;
  // Wrap smoothly from +0.20 (front) to -0.14 (towards Rumi Darwaza)
  const z = 0.19 - phase * 0.34;
  const yBounce = Math.abs(Math.sin(elapsedS * 14.0)) * 0.0014;
  const pitch = Math.sin(elapsedS * 9.5) * 0.012;
  const wheelAngle = -elapsedS * 10.5;
  return {z, yBounce, pitch, wheelAngle};
}

/**
 * Returns alternating dual-LED siren lightbar intensities (0..1) matching
 * an authentic high-visibility emergency lightbar strobe pattern.
 */
export function evaluateSirenBar(
  elapsedS: number,
  sirenActive: boolean
): {red: number; blue: number} {
  const rate = sirenActive ? 6.5 : 3.2;
  const cycle = Math.floor(elapsedS * rate) % 4;
  const subFlash = Math.sin(elapsedS * rate * Math.PI * 2) * 0.5 + 0.5;
  const boost = sirenActive ? 1.0 : 0.72;
  if (cycle < 2) {
    return {red: (0.25 + 0.75 * subFlash) * boost, blue: 0.08 * boost};
  }
  return {red: 0.08 * boost, blue: (0.25 + 0.75 * subFlash) * boost};
}

export type LucknowLocationId = 'rumi' | 'shaheed';

export const SIREN_PITCH_MIN = 0.65;
export const SIREN_PITCH_MAX = 1.65;

/** Clamps the 108 ambulance siren pitch multiplier safely within audible bounds. */
export function clampSirenPitch(multiplier: number): number {
  if (!Number.isFinite(multiplier)) return 1;
  return Math.max(SIREN_PITCH_MIN, Math.min(SIREN_PITCH_MAX, multiplier));
}

/** Computes the dual-tone 108 siren oscillator frequencies scaled by pitch multiplier. */
export function computeSirenFrequencies(
  modPhase: number,
  pitchMultiplier: number
): {freqA: number; freqB: number; filterCutoff: number} {
  const pitch = clampSirenPitch(pitchMultiplier);
  const wave = Math.sin(modPhase * Math.PI);
  const freqA = (650 + wave * 195) * pitch;
  const freqB = (wave > 0 ? 890 : 665) * pitch;
  const filterCutoff = Math.min(4200, Math.max(700, 1420 * pitch));
  return {freqA, freqB, filterCutoff};
}

/**
 * Computes a smooth turntable cinematic orbit around the tabletop diorama jump.
 * Rotates the diorama cleanly (instead of fighting headset/phone AR tracking).
 */
export function evaluateCinematicOrbit(
  orbitElapsedS: number,
  baseYawRad = -0.26
): {yawRad: number; tiltRad: number; zoomScale: number} {
  const angularSpeed = 0.52; // ~12s full hero showcase revolution
  const yawRad = baseYawRad + orbitElapsedS * angularSpeed;
  const tiltRad = 0.08 + Math.sin(orbitElapsedS * 0.75) * 0.05;
  const zoomScale = 1.06 + Math.sin(orbitElapsedS * 0.9) * 0.04;
  return {yawRad, tiltRad, zoomScale};
}

/**
 * Smoothly glides the Lucknow Metro blue-and-silver train back and forth
 * strictly inside the viaduct deck bounds ([-0.14, +0.14]) with no overhang.
 */
export function evaluateMetroMotion(elapsedS: number): {z: number} {
  return {z: Math.sin(elapsedS * 0.55) * 0.14};
}

export interface TireEffectState {
  active: boolean;
  trailIntensity: number;
  smokeIntensity: number;
  trailLength: number;
  streamSpeed: number;
  overdriveBlend: number;
}

/**
 * Computes rear-tire glowing particle trail and tire smoke parameters
 * when nitro is charging on the ramp or during mid-air jumps.
 */
export function computeTireEffectState(
  chargeLevel01: number,
  isJumping: boolean,
  jumpProgress: number,
  launchPower = 0.5
): TireEffectState {
  const charge = Math.max(0, Math.min(1, chargeLevel01));
  const power = Math.max(0.3, Math.min(1, launchPower));

  if (isJumping) {
    const p = Math.max(0, Math.min(1, jumpProgress));
    const envelope = p < 0.72 ? 1.0 : Math.max(0.15, 1 - (p - 0.72) / 0.28);
    const overdriveBlend = Math.max(0, Math.min(1, (power - 0.45) / 0.3));
    return {
      active: true,
      trailIntensity: (0.72 + power * 0.28) * envelope,
      smokeIntensity: (0.45 + power * 0.28) * envelope,
      trailLength: 0.125 + power * 0.1,
      streamSpeed: 2.7 + power * 1.6,
      overdriveBlend,
    };
  }

  if (charge > 0.02) {
    const overdriveBlend = Math.max(0, Math.min(1, (charge - 0.5) / 0.3));
    return {
      active: true,
      trailIntensity: 0.25 + charge * 0.72,
      smokeIntensity: 0.32 + charge * 0.42,
      trailLength: 0.065 + charge * 0.095,
      streamSpeed: 1.5 + charge * 2.2,
      overdriveBlend,
    };
  }

  return {
    active: false,
    trailIntensity: 0,
    smokeIntensity: 0,
    trailLength: 0,
    streamSpeed: 0,
    overdriveBlend: 0,
  };
}

export interface TireScreechParams {
  freqA: number;
  freqB: number;
  gain: number;
}

/** Computes dual-bandpass tire screech frequencies and gain from nitro hold charge 0..1. */
export function computeTireScreechParams(charge01: number): TireScreechParams {
  const c = Math.max(0, Math.min(1, charge01));
  return {
    freqA: 1080 + c * 740,
    freqB: 2150 + c * 980,
    gain: 0.032 + c * 0.052,
  };
}
