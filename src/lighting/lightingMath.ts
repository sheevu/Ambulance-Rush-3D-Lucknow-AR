export type LightingPresetId = 'auto' | 'daylight' | 'sunset' | 'indoor';

export type LightingSourceKind = 'live-xr' | 'simulated-preset';

export interface RGBTuple {
  r: number;
  g: number;
  b: number;
}

export interface LightingEstimateInput {
  /** Ambient RGB irradiance estimate (linear, typical range 0.05..2.0). */
  ambientRgb: RGBTuple;
  /** Primary directional light RGB color (linear, 0..1 per channel). */
  keyColor: RGBTuple;
  /** Primary directional light intensity (linear, typical range 0.2..5.0). */
  keyIntensity: number;
  /** Normalized world direction FROM origin TOWARD the dominant light. */
  keyDirection: {x: number; y: number; z: number};
  /** Origin of this estimate. */
  source: LightingSourceKind;
}

export interface LightingRigTargets {
  /** Effective scalar ambient luminance (Rec.709). */
  ambientLuminance: number;
  /** Effective scalar key luminance. */
  keyLuminance: number;
  /** Ratio ambient / key clamped for shadow-softness calibration. */
  ambientToKeyRatio: number;
  /** Shadow blur radius for PCFShadowMap / PCFSoftShadowMap. */
  shadowRadius: number;
  /** Opacity for the transparent tabletop ShadowMaterial catcher. */
  shadowOpacity: number;
  /** Scaled key directional light intensity matching room brightness. */
  keyIntensity: number;
  /** Key directional light color (normalized linear RGB). */
  keyColor: RGBTuple;
  /** Normalized direction toward the key light (y guaranteed >= 0.28). */
  keyDirection: {x: number; y: number; z: number};
  /** Hemisphere sky fill intensity. */
  hemiIntensity: number;
  /** Hemisphere sky color (linear RGB). */
  hemiSkyColor: RGBTuple;
  /** Hemisphere warm ground bounce color (linear RGB). */
  hemiGroundColor: RGBTuple;
  /** Scene IBL environment reflection intensity. */
  envIntensity: number;
  /** 0 (bright day) to 1 (dark room) factor driving headlights & street lamps. */
  lampGlowFactor: number;
  /** Tone mapping exposure compensating gently for dark vs bright rooms. */
  exposure: number;
  /** Human-readable lighting band for compact HUD readout. */
  roomCondition: 'Bright' | 'Balanced' | 'Golden Hour' | 'Dim';
}

export const LIGHTING_PRESETS: Record<
  Exclude<LightingPresetId, 'auto'>,
  {
    label: string;
    ambientRgb: RGBTuple;
    keyColor: RGBTuple;
    keyIntensity: number;
    azimuthDeg: number;
    elevationDeg: number;
  }
> = {
  daylight: {
    label: 'Daylight',
    ambientRgb: {r: 0.36, g: 0.42, b: 0.52},
    keyColor: {r: 1.0, g: 0.94, b: 0.84},
    keyIntensity: 1.85,
    azimuthDeg: 42,
    elevationDeg: 52,
  },
  sunset: {
    label: 'Sunset',
    ambientRgb: {r: 0.34, g: 0.22, b: 0.21},
    keyColor: {r: 1.0, g: 0.58, b: 0.28},
    keyIntensity: 1.75,
    azimuthDeg: -56,
    elevationDeg: 26,
  },
  indoor: {
    label: 'Dim Desk',
    ambientRgb: {r: 0.14, g: 0.16, b: 0.2},
    keyColor: {r: 1.0, g: 0.82, b: 0.62},
    keyIntensity: 0.82,
    azimuthDeg: 28,
    elevationDeg: 62,
  },
};

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function rgbLuminance(rgb: RGBTuple): number {
  return Math.max(0, 0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b);
}

export function directionFromAngles(
  azimuthDeg: number,
  elevationDeg: number
): {x: number; y: number; z: number} {
  const az = (azimuthDeg * Math.PI) / 180;
  const el = (clamp(elevationDeg, 16, 85) * Math.PI) / 180;
  const cosEl = Math.cos(el);
  return {
    x: Math.sin(az) * cosEl,
    y: Math.sin(el),
    z: Math.cos(az) * cosEl,
  };
}

export function normalizeSafeDirection(dir: {
  x: number;
  y: number;
  z: number;
}): {x: number; y: number; z: number} {
  // Clamp vertical component so shadows always project downward onto the table.
  const y = Math.max(0.28, Number.isFinite(dir.y) ? dir.y : 0.7);
  const x = Number.isFinite(dir.x) ? dir.x : 0.45;
  const z = Number.isFinite(dir.z) ? dir.z : 0.45;
  const len = Math.hypot(x, y, z) || 1;
  return {x: x / len, y: y / len, z: z / len};
}

export function computeDampingAlpha(lambda: number, dt: number): number {
  const safeDt = clamp(dt, 0, 0.1);
  return 1 - Math.exp(-Math.max(0, lambda) * safeDt);
}

export function scaleEstimateByRoomBrightness(
  base: LightingEstimateInput,
  roomBrightnessMultiplier: number
): LightingEstimateInput {
  const scale = clamp(roomBrightnessMultiplier, 0.15, 1.6);
  return {
    ...base,
    ambientRgb: {
      r: base.ambientRgb.r * scale,
      g: base.ambientRgb.g * scale,
      b: base.ambientRgb.b * scale,
    },
    keyIntensity: base.keyIntensity * (0.42 + 0.58 * scale),
  };
}

export function computeLightingRigTargets(
  input: LightingEstimateInput
): LightingRigTargets {
  const ambientLuminance = rgbLuminance(input.ambientRgb);
  const keyLumRaw = rgbLuminance(input.keyColor) * Math.max(0, input.keyIntensity);
  const keyLuminance = Math.max(0, keyLumRaw);
  const keyDirection = normalizeSafeDirection(input.keyDirection);

  // Ratio of diffuse room bounce to direct key illumination drives shadow softness.
  const ambientToKeyRatio =
    keyLuminance > 1e-4 ? clamp(ambientLuminance / keyLuminance, 0.05, 2.5) : 2.5;

  // Diffuse / overcast / dim environments produce softer, wider shadow penumbrae.
  const elevationSoftness = (1 - keyDirection.y) * 1.8;
  const shadowRadius = clamp(1.8 + ambientToKeyRatio * 7.5 + elevationSoftness, 1.8, 10.5);

  // Strong directional light yields deeper contact shadow; diffuse room softens opacity.
  const rawOpacity = 0.6 - ambientToKeyRatio * 0.22;
  const brightnessWeight = clamp(0.45 + keyLuminance * 0.22, 0.22, 1.0);
  const shadowOpacity = clamp(rawOpacity * brightnessWeight, 0.16, 0.54);

  // Balanced PBR lighting preventing blown-out white paint & sandstone highlights.
  const keyIntensity = clamp(input.keyIntensity, 0.35, 3.2);
  const hemiIntensity = clamp(0.28 + ambientLuminance * 1.05, 0.22, 1.25);
  const envIntensity = clamp(0.22 + ambientLuminance * 0.62, 0.18, 0.85);

  // Gentle auto-exposure adaptation (preserves warm sandstone & crisp shadows).
  const totalLight = ambientLuminance * 0.6 + keyLuminance * 0.26;
  const exposure = clamp(0.76 + totalLight * 0.2, 0.74, 1.04);

  // Normalize key tint slightly toward ambient temperature while keeping vibrant warmth.
  const keyMax = Math.max(input.keyColor.r, input.keyColor.g, input.keyColor.b, 0.001);
  const keyColor: RGBTuple = {
    r: clamp(input.keyColor.r / keyMax, 0.2, 1),
    g: clamp(input.keyColor.g / keyMax, 0.2, 1),
    b: clamp(input.keyColor.b / keyMax, 0.2, 1),
  };

  // Sky tint leans toward estimated ambient chromaticity; ground stays warm sandstone bounce.
  const ambMax = Math.max(input.ambientRgb.r, input.ambientRgb.g, input.ambientRgb.b, 0.001);
  const hemiSkyColor: RGBTuple = {
    r: clamp(0.42 + 0.58 * (input.ambientRgb.r / ambMax), 0.28, 1),
    g: clamp(0.45 + 0.55 * (input.ambientRgb.g / ambMax), 0.28, 1),
    b: clamp(0.5 + 0.5 * (input.ambientRgb.b / ambMax), 0.34, 1),
  };
  const hemiGroundColor: RGBTuple = {
    r: 0.42,
    g: 0.31,
    b: 0.22,
  };

  // Auto-brighten headlights & Lucknow heritage street lamps as ambient light drops.
  const lampGlowFactor = clamp(1 - (ambientLuminance - 0.13) / 0.27, 0.08, 1.0);

  let roomCondition: LightingRigTargets['roomCondition'] = 'Balanced';
  const warmth = keyColor.r - keyColor.b;
  if (ambientLuminance < 0.2) {
    roomCondition = 'Dim';
  } else if (warmth > 0.35 && keyDirection.y < 0.62) {
    roomCondition = 'Golden Hour';
  } else if (ambientLuminance >= 0.36) {
    roomCondition = 'Bright';
  }

  return {
    ambientLuminance,
    keyLuminance,
    ambientToKeyRatio,
    shadowRadius,
    shadowOpacity,
    keyIntensity,
    keyColor,
    keyDirection,
    hemiIntensity,
    hemiSkyColor,
    hemiGroundColor,
    envIntensity,
    lampGlowFactor,
    exposure,
    roomCondition,
  };
}
