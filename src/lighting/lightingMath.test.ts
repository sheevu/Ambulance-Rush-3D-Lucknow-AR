import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LIGHTING_PRESETS,
  computeDampingAlpha,
  computeLightingRigTargets,
  directionFromAngles,
  rgbLuminance,
  scaleEstimateByRoomBrightness,
} from './lightingMath';

test('rgbLuminance follows Rec.709 weights and clamps negatives', () => {
  assert.ok(Math.abs(rgbLuminance({r: 1, g: 1, b: 1}) - 1) < 1e-6);
  assert.equal(rgbLuminance({r: -1, g: 0, b: 0}), 0);
  assert.ok(rgbLuminance({r: 0, g: 1, b: 0}) > rgbLuminance({r: 1, g: 0, b: 0}));
  assert.ok(rgbLuminance({r: 1, g: 0, b: 0}) > rgbLuminance({r: 0, g: 0, b: 1}));
});

test('bright directional daylight produces crisper, stronger shadows than dim indoor lighting', () => {
  const day = computeLightingRigTargets({
    ambientRgb: LIGHTING_PRESETS.daylight.ambientRgb,
    keyColor: LIGHTING_PRESETS.daylight.keyColor,
    keyIntensity: LIGHTING_PRESETS.daylight.keyIntensity,
    keyDirection: directionFromAngles(38, 58),
    source: 'simulated-preset',
  });
  const indoor = computeLightingRigTargets({
    ambientRgb: LIGHTING_PRESETS.indoor.ambientRgb,
    keyColor: LIGHTING_PRESETS.indoor.keyColor,
    keyIntensity: LIGHTING_PRESETS.indoor.keyIntensity,
    keyDirection: directionFromAngles(24, 64),
    source: 'simulated-preset',
  });

  assert.equal(day.roomCondition, 'Bright');
  assert.equal(indoor.roomCondition, 'Dim');
  assert.ok(day.keyIntensity > indoor.keyIntensity);
  assert.ok(day.shadowOpacity > indoor.shadowOpacity);
  assert.ok(indoor.lampGlowFactor > day.lampGlowFactor);
  assert.ok(day.exposure >= indoor.exposure);
});

test('sunset preset yields Golden Hour warmth and softer low-angle shadows', () => {
  const sunset = computeLightingRigTargets({
    ambientRgb: LIGHTING_PRESETS.sunset.ambientRgb,
    keyColor: LIGHTING_PRESETS.sunset.keyColor,
    keyIntensity: LIGHTING_PRESETS.sunset.keyIntensity,
    keyDirection: directionFromAngles(
      LIGHTING_PRESETS.sunset.azimuthDeg,
      LIGHTING_PRESETS.sunset.elevationDeg
    ),
    source: 'simulated-preset',
  });

  assert.equal(sunset.roomCondition, 'Golden Hour');
  assert.ok(sunset.keyColor.r > sunset.keyColor.b);
  assert.ok(sunset.shadowRadius > 2.5);
});

test('zero key light degrades cleanly without NaN and clamps shadow radius', () => {
  const out = computeLightingRigTargets({
    ambientRgb: {r: 0.1, g: 0.1, b: 0.1},
    keyColor: {r: 0, g: 0, b: 0},
    keyIntensity: 0,
    keyDirection: {x: 0, y: -5, z: 0},
    source: 'live-xr',
  });

  assert.ok(Number.isFinite(out.shadowRadius));
  assert.ok(Number.isFinite(out.shadowOpacity));
  assert.ok(out.keyDirection.y >= 0.28);
  assert.ok(out.shadowOpacity >= 0.16 && out.shadowOpacity <= 0.54);
  assert.ok(out.lampGlowFactor > 0.9);
});

test('scaleEstimateByRoomBrightness scales ambient and key safely', () => {
  const base = {
    ambientRgb: LIGHTING_PRESETS.daylight.ambientRgb,
    keyColor: LIGHTING_PRESETS.daylight.keyColor,
    keyIntensity: LIGHTING_PRESETS.daylight.keyIntensity,
    keyDirection: {x: 0.3, y: 0.8, z: 0.5},
    source: 'simulated-preset' as const,
  };
  const dim = scaleEstimateByRoomBrightness(base, 0.2);
  const bright = scaleEstimateByRoomBrightness(base, 1.4);

  assert.ok(dim.ambientRgb.g < base.ambientRgb.g);
  assert.ok(bright.ambientRgb.g > base.ambientRgb.g);
  assert.ok(dim.keyIntensity < bright.keyIntensity);
});

test('computeDampingAlpha is bounded in [0, 1]', () => {
  assert.equal(computeDampingAlpha(6, 0), 0);
  const mid = computeDampingAlpha(6, 0.016);
  assert.ok(mid > 0 && mid < 1);
  assert.ok(computeDampingAlpha(10, 5) < 1);
});
