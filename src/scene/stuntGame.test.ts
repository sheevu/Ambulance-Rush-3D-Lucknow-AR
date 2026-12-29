import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OVERDRIVE_THRESHOLD,
  STUNT_COMBO_WINDOW_S,
  StuntGameEngine,
  classifyStuntCharge,
} from './stuntGame';

test('classifyStuntCharge distinguishes hop, turbo, and overdrive tiers', () => {
  assert.equal(classifyStuntCharge(0.1).tier, 'hop');
  assert.equal(classifyStuntCharge(0.6).tier, 'turbo');
  assert.equal(classifyStuntCharge(OVERDRIVE_THRESHOLD).tier, 'overdrive');
});

test('StuntGameEngine chains combo multipliers within window and resets after expiry', () => {
  const engine = new StuntGameEngine(100);
  const first = engine.launch(0.4, 'rumi');
  assert.equal(first.combo, 1);
  assert.ok(first.pointsAwarded > 80);

  engine.update(1.5, false);
  const second = engine.launch(0.85, 'shaheed');
  assert.equal(second.combo, 2);
  assert.equal(second.tier, 'overdrive');
  assert.ok(second.pointsAwarded > first.pointsAwarded * 2);
  assert.equal(second.isNewBest, true);
  assert.equal(second.bestScore, second.score);

  // Combo does not decay while airborne, then decays once landed
  engine.update(10.0, true);
  assert.equal(engine.getSnapshot().combo, 2);

  engine.update(STUNT_COMBO_WINDOW_S + 0.2, false);
  assert.equal(engine.getSnapshot().combo, 0);
  assert.equal(engine.getSnapshot().comboRemaining01, 0);
});
