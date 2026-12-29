import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SIREN_PITCH_MAX,
  SIREN_PITCH_MIN,
  STUNT_JUMP_DURATION_S,
  clampSirenPitch,
  computeSirenFrequencies,
  computeTireEffectState,
  computeTireScreechParams,
  evaluateAmbulancePose,
  evaluateAutoRickshawMotion,
  evaluateCinematicOrbit,
  evaluateMetroMotion,
  evaluateSirenBar,
} from './dioramaLogic';

test('ambulance idle pose hovers gently without sparks', () => {
  const p = evaluateAmbulancePose(1.2, null);
  assert.equal(p.isJumping, false);
  assert.equal(p.sparkIntensity, 0);
  assert.ok(Math.abs(p.heightOffset) < 0.01);
  assert.ok(p.flameBoost > 0.5);
});

test('ambulance stunt jump peaks airborne and finishes cleanly', () => {
  const takeoff = evaluateAmbulancePose(2.0, 0.05);
  const apex = evaluateAmbulancePose(2.0, STUNT_JUMP_DURATION_S * 0.36);
  const landing = evaluateAmbulancePose(2.0, STUNT_JUMP_DURATION_S * 0.78);
  const done = evaluateAmbulancePose(2.0, STUNT_JUMP_DURATION_S + 0.1);

  assert.equal(takeoff.isJumping, true);
  assert.ok(takeoff.sparkIntensity > 0);
  assert.ok(takeoff.flameBoost > 1.5);
  assert.ok(apex.heightOffset > 0.06);
  assert.ok(landing.isJumping);
  assert.equal(done.isJumping, false);
});

test('auto-rickshaw motion stays inside tabletop bounds', () => {
  for (let t = 0; t < 12; t += 0.7) {
    const m = evaluateAutoRickshawMotion(t);
    assert.ok(m.z >= -0.16 && m.z <= 0.2);
    assert.ok(m.yBounce >= 0 && m.yBounce < 0.01);
  }
});

test('siren bar alternates red and blue cleanly', () => {
  const a = evaluateSirenBar(0.05, true);
  const b = evaluateSirenBar(0.4, true);
  assert.ok(a.red > a.blue || b.blue > b.red);
});

test('siren pitch clamps bounds and scales dual-tone frequencies cleanly', () => {
  assert.equal(clampSirenPitch(0.1), SIREN_PITCH_MIN);
  assert.equal(clampSirenPitch(3.0), SIREN_PITCH_MAX);
  assert.equal(clampSirenPitch(Number.NaN), 1);

  const low = computeSirenFrequencies(0.5, 0.75);
  const high = computeSirenFrequencies(0.5, 1.5);
  assert.ok(high.freqA > low.freqA * 1.9);
  assert.ok(high.freqB > low.freqB * 1.9);
  assert.ok(high.filterCutoff > low.filterCutoff);
});

test('cinematic orbit progresses smoothly and metro train stays on viaduct', () => {
  const o0 = evaluateCinematicOrbit(0);
  const o1 = evaluateCinematicOrbit(2.5);
  assert.ok(o1.yawRad > o0.yawRad);
  assert.ok(o1.tiltRad > 0 && o1.tiltRad < 0.2);
  assert.ok(o1.zoomScale >= 1.0 && o1.zoomScale <= 1.12);

  for (let t = 0; t < 12; t += 0.8) {
    const m = evaluateMetroMotion(t);
    assert.ok(m.z >= -0.145 && m.z <= 0.145);
  }
});

test('tire trail and smoke stay off at idle and ignite on nitro charge and mid-air jump', () => {
  const idle = computeTireEffectState(0, false, 0, 0.5);
  assert.equal(idle.active, false);
  assert.equal(idle.trailIntensity, 0);
  assert.equal(idle.smokeIntensity, 0);

  const charging = computeTireEffectState(0.85, false, 0, 0.5);
  assert.equal(charging.active, true);
  assert.ok(charging.trailIntensity > 0.7);
  assert.ok(charging.smokeIntensity > 0.5);
  assert.equal(charging.overdriveBlend, 1);

  const midAir = computeTireEffectState(0, true, 0.35, 0.9);
  assert.equal(midAir.active, true);
  assert.ok(midAir.trailIntensity > 0.85);
  assert.ok(midAir.trailLength > 0.18);
  assert.ok(midAir.smokeIntensity > 0.55);
});

test('tire screech parameters scale smoothly and clamp input bounds', () => {
  const low = computeTireScreechParams(-0.5);
  const high = computeTireScreechParams(1.5);
  assert.ok(low.freqA >= 1000 && high.freqA > low.freqA);
  assert.ok(high.freqB > low.freqB);
  assert.ok(high.gain > low.gain && high.gain < 0.12);
});
