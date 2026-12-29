import * as THREE from 'three';

export interface SurfaceReticleAssembly {
  group: THREE.Group;
  setActive: (active: boolean) => void;
  setLocked: (locked: boolean) => void;
  update: (elapsedS: number) => void;
  dispose: () => void;
}

/**
 * Lightweight tabletop AR surface placement & transform reticle.
 * Renders a crisp glowing ring, 4 corner alignment brackets, and a forward
 * heading chevron around the diorama base while Place / Adjust mode is active.
 * Uses simple MeshBasicMaterial primitives (mobile WebGL2 safe).
 */
export function buildSurfaceReticle(): SurfaceReticleAssembly {
  const disposables: Array<{dispose: () => void}> = [];
  const track = <T extends {dispose: () => void}>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const group = new THREE.Group();
  group.name = 'AR Surface Placement Reticle';
  group.visible = false;

  const ringMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf4c855,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  const bracketMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  // Outer dashed/solid surface alignment ring framing the 0.72 x 0.56m plinth
  const ringGeo = track(new THREE.RingGeometry(0.455, 0.474, 48));
  ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.004;
  ring.xb = {pointerEvents: 'none'};
  group.add(ring);

  // Inner subtle rotation tick ring
  const tickGeo = track(new THREE.RingGeometry(0.425, 0.432, 32));
  tickGeo.rotateX(-Math.PI / 2);
  const tickRing = new THREE.Mesh(tickGeo, bracketMat);
  tickRing.position.y = 0.004;
  tickRing.xb = {pointerEvents: 'none'};
  group.add(tickRing);

  // 4 corner alignment brackets sized around the plinth
  const armLong = track(new THREE.PlaneGeometry(0.085, 0.012));
  armLong.rotateX(-Math.PI / 2);
  const armShort = track(new THREE.PlaneGeometry(0.012, 0.085));
  armShort.rotateX(-Math.PI / 2);

  const cx = 0.39;
  const cz = 0.31;
  const corners: Array<[number, number, number, number]> = [
    [-cx, -cz, 1, 1],
    [cx, -cz, -1, 1],
    [-cx, cz, 1, -1],
    [cx, cz, -1, -1],
  ];
  for (const [x, z, sx, sz] of corners) {
    const h = new THREE.Mesh(armLong, bracketMat);
    h.position.set(x + sx * 0.036, 0.005, z);
    h.xb = {pointerEvents: 'none'};
    const v = new THREE.Mesh(armShort, bracketMat);
    v.position.set(x, 0.005, z + sz * 0.036);
    v.xb = {pointerEvents: 'none'};
    group.add(h, v);
  }

  // Forward heading indicator arrow at +Z (front of plinth)
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(0, 0.034);
  arrowShape.lineTo(-0.028, 0);
  arrowShape.lineTo(0.028, 0);
  arrowShape.closePath();
  const arrowGeo = track(new THREE.ShapeGeometry(arrowShape));
  arrowGeo.rotateX(Math.PI / 2);
  const arrow = new THREE.Mesh(arrowGeo, ringMat);
  arrow.position.set(0, 0.005, 0.36);
  arrow.xb = {pointerEvents: 'none'};
  group.add(arrow);

  let isActive = false;
  let isLocked = true;

  const syncColors = () => {
    if (isLocked) {
      ringMat.color.setHex(0x34d399);
      bracketMat.color.setHex(0xf4c855);
    } else {
      ringMat.color.setHex(0xf4c855);
      bracketMat.color.setHex(0x38bdf8);
    }
  };
  syncColors();

  return {
    group,
    setActive(active) {
      isActive = active;
      group.visible = active;
    },
    setLocked(locked) {
      isLocked = locked;
      syncColors();
    },
    update(elapsedS) {
      if (!isActive) return;
      const pulse = 1 + Math.sin(elapsedS * 3.8) * 0.015;
      ring.scale.set(pulse, 1, pulse);
      ringMat.opacity = 0.65 + Math.sin(elapsedS * 3.8) * 0.16;
      tickRing.rotation.y = elapsedS * 0.32;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
