import test from 'node:test';
import assert from 'node:assert/strict';
import {
  installPlaneDetectorGuard,
  type PlaneDetectorLike,
} from './planeDetectorGuard';

test('refreshes stale _xrRefSpace when live reference space changes between sessions', () => {
  const spaceA = {id: 'session-A'} as unknown as XRReferenceSpace;
  const spaceB = {id: 'session-B'} as unknown as XRReferenceSpace;
  let liveSpace: XRReferenceSpace = spaceA;
  let seenSpace: XRReferenceSpace | undefined;

  const detector: PlaneDetectorLike = {
    _xrRefSpace: spaceA,
    update() {
      seenSpace = this._xrRefSpace;
    },
  };

  const guard = installPlaneDetectorGuard(detector, () => liveSpace);
  const frame = {} as XRFrame;

  detector.update(0.016, frame);
  assert.equal(seenSpace, spaceA);

  // Switch to a second WebXR session with a new XRReferenceSpace
  liveSpace = spaceB;
  detector.update(0.016, frame);
  assert.equal(seenSpace, spaceB);

  guard.dispose();
});

test('recovers cleanly from InvalidStateError session mismatch and clears cached planes', () => {
  const spaceA = {id: 'stale'} as unknown as XRReferenceSpace;
  const removed: unknown[] = [];
  const plane = {label: 'table'};
  const map = new Map<unknown, unknown>([[plane, {mesh: true}]]);
  let shouldThrow = true;

  const detector: PlaneDetectorLike = {
    _xrRefSpace: spaceA,
    _detectedPlanes: map,
    _removePlaneMesh(key) {
      removed.push(key);
      map.delete(key);
    },
    update() {
      if (shouldThrow) {
        shouldThrow = false;
        throw new Error(
          "InvalidStateError: Failed to execute 'getPose' on 'XRFrame': XRSpace and XRFrame sessions do not match."
        );
      }
    },
  };

  const guard = installPlaneDetectorGuard(detector, () => spaceA);
  assert.doesNotThrow(() => detector.update(0.016, {} as XRFrame));
  assert.equal(detector._xrRefSpace, undefined);
  assert.deepEqual(removed, [plane]);
  guard.dispose();
});

test('resetRefSpace clears cached space and dispose restores original update', () => {
  const original = function (this: PlaneDetectorLike) {};
  const detector: PlaneDetectorLike = {
    _xrRefSpace: {id: 'old'} as unknown as XRReferenceSpace,
    update: original,
  };
  const guard = installPlaneDetectorGuard(detector, () => undefined);
  assert.notEqual(detector.update, original);

  guard.resetRefSpace();
  assert.equal(detector._xrRefSpace, undefined);

  guard.dispose();
  assert.equal(detector.update, original);
});
