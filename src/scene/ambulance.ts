import * as THREE from 'three';
import type {ProceduralTextureSet} from './textures';
import {
  computeTireEffectState,
  evaluateAmbulancePose,
  evaluateSirenBar,
} from './dioramaLogic';

export interface AmbulanceAssembly {
  /** Root group pivoted near rear axle / mid-chassis for realistic jump pitch. */
  group: THREE.Group;
  /** Invisible simplified bounding proxy or hull name for ray selection. */
  hitTarget: THREE.Mesh;
  update: (
    elapsedS: number,
    dt: number,
    jumpElapsedS: number | null,
    sirenActive: boolean,
    lampGlowFactor: number,
    chargeLevel01?: number,
    launchPower?: number
  ) => void;
  dispose: () => void;
}

/**
 * Builds a collector-grade miniature Force Traveller 108 Ambulance (~0.24m long)
 * matching the reference posters: pearl white body, red/yellow/blue KGMU livery,
 * Star of Life, flashing red/blue LED roof bar, glossy tinted windows,
 * spinning alloy wheels, twin chrome exhaust pipes, nitro afterburners,
 * drifting smoke puffs, and launch sparks.
 */
export function buildAmbulance108(textures: ProceduralTextureSet): AmbulanceAssembly {
  const disposables: Array<{dispose: () => void}> = [];
  const track = <T extends {dispose: () => void}>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const group = new THREE.Group();
  group.name = 'Ambulance 108';

  // Local orientation: ambulance faces -Z (toward Rumi Darwaza)
  // Scale: length ~0.245m, width ~0.105m, height ~0.118m
  const L = 0.245;
  const W = 0.102;
  const bodyH = 0.082;
  const chassisY = 0.025;

  // Shared PBR materials (lightweight MeshStandardMaterial avoids heavy clearcoat uber-shaders)
  const whitePaintMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xeaeef3,
      roughness: 0.28,
      metalness: 0.14,
    })
  );

  const redPaintMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd42622,
      roughness: 0.3,
      metalness: 0.12,
    })
  );

  const sideLiveryMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.ambulanceSide,
      roughness: 0.3,
      metalness: 0.08,
    })
  );

  const rearLiveryMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.ambulanceRear,
      roughness: 0.32,
      metalness: 0.08,
    })
  );

  const frontLiveryMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.ambulanceFront,
      roughness: 0.32,
      metalness: 0.08,
    })
  );

  const glassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x162230,
      roughness: 0.12,
      metalness: 0.35,
      transparent: true,
      opacity: 0.88,
    })
  );

  const rubberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1b1d22,
      roughness: 0.9,
      metalness: 0.04,
    })
  );

  const chromeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdde3ec,
      roughness: 0.22,
      metalness: 0.88,
    })
  );

  const darkTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x262a31,
      roughness: 0.65,
      metalness: 0.22,
    })
  );

  const headlightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff8df,
      emissive: 0xffe4a0,
      emissiveIntensity: 0.8,
      roughness: 0.15,
      metalness: 0.1,
    })
  );

  const taillightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd82020,
      emissive: 0xff2218,
      emissiveIntensity: 1.1,
      roughness: 0.2,
      metalness: 0.05,
    })
  );

  const indicatorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffaa18,
      emissive: 0xff8800,
      emissiveIntensity: 0.4,
      roughness: 0.25,
    })
  );

  const redBeaconMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xff2824,
      emissive: 0xff1e1e,
      emissiveIntensity: 1.4,
      roughness: 0.16,
      metalness: 0.1,
      transparent: true,
      opacity: 0.94,
    })
  );

  const blueBeaconMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e88ff,
      emissive: 0x1d7dff,
      emissiveIntensity: 1.4,
      roughness: 0.16,
      metalness: 0.1,
      transparent: true,
      opacity: 0.94,
    })
  );

  // Chassis base (underbody + frame rails)
  const chassisGeo = track(new THREE.BoxGeometry(W * 0.88, 0.014, L * 0.92));
  const chassis = new THREE.Mesh(chassisGeo, darkTrimMat);
  chassis.position.set(0, chassisY, 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  // Main van silhouette via beveled side-profile ExtrudeGeometry
  const sideShape = new THREE.Shape();
  // X maps to vehicle Z (+ = rear, - = front), Y maps to height
  const backZ = L * 0.5;
  const frontZ = -L * 0.5;
  sideShape.moveTo(backZ, 0);
  sideShape.lineTo(backZ, bodyH - 0.006);
  sideShape.quadraticCurveTo(backZ, bodyH, backZ - 0.008, bodyH);
  sideShape.lineTo(frontZ + 0.052, bodyH);
  // Sloped windshield transition to short hood
  sideShape.lineTo(frontZ + 0.025, bodyH * 0.56);
  sideShape.lineTo(frontZ + 0.003, bodyH * 0.45);
  sideShape.quadraticCurveTo(frontZ, bodyH * 0.42, frontZ, bodyH * 0.36);
  sideShape.lineTo(frontZ, 0);
  sideShape.closePath();

  const bodyExtrude = track(
    new THREE.ExtrudeGeometry(sideShape, {
      depth: W - 0.01,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.004,
      bevelSegments: 2,
    })
  );
  // Center along X (extrusion depth) and align shape X to world Z
  bodyExtrude.translate(0, 0, -(W - 0.01) / 2);
  bodyExtrude.rotateY(-Math.PI / 2);

  const mainBody = new THREE.Mesh(bodyExtrude, whitePaintMat);
  mainBody.position.set(0, chassisY + 0.002, 0);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  group.add(mainBody);

  // Livery side panels (slightly offset to avoid z-fighting)
  const sidePanelGeo = track(new THREE.PlaneGeometry(L * 0.78, bodyH * 0.88));
  const leftPanel = new THREE.Mesh(sidePanelGeo, sideLiveryMat);
  leftPanel.position.set(-W / 2 - 0.0008, chassisY + bodyH * 0.48, 0.022);
  leftPanel.rotation.y = -Math.PI / 2;
  leftPanel.receiveShadow = true;
  group.add(leftPanel);

  const rightPanel = new THREE.Mesh(sidePanelGeo, sideLiveryMat);
  rightPanel.position.set(W / 2 + 0.0008, chassisY + bodyH * 0.48, 0.022);
  rightPanel.rotation.y = Math.PI / 2;
  rightPanel.receiveShadow = true;
  group.add(rightPanel);

  // Rear doors livery panel (clears extruded bevel cleanly)
  const rearPanelGeo = track(new THREE.PlaneGeometry(W * 0.92, bodyH * 0.88));
  const rearPanel = new THREE.Mesh(rearPanelGeo, rearLiveryMat);
  rearPanel.position.set(0, chassisY + bodyH * 0.48, backZ + 0.0072);
  rearPanel.receiveShadow = true;
  group.add(rearPanel);

  // Front hood livery panel
  const frontPanelGeo = track(new THREE.PlaneGeometry(W * 0.88, bodyH * 0.36));
  const frontPanel = new THREE.Mesh(frontPanelGeo, frontLiveryMat);
  frontPanel.position.set(0, chassisY + bodyH * 0.28, frontZ - 0.0056);
  frontPanel.rotation.y = Math.PI;
  group.add(frontPanel);

  // Raised roof air-conditioning unit (iconic Indian 108 ambulance detail)
  const acUnitGeo = track(new THREE.BoxGeometry(W * 0.56, 0.014, 0.056));
  const acUnit = new THREE.Mesh(acUnitGeo, whitePaintMat);
  acUnit.position.set(0, chassisY + bodyH + 0.01, 0.045);
  acUnit.castShadow = true;
  group.add(acUnit);
  const acVentGeo = track(new THREE.BoxGeometry(W * 0.44, 0.004, 0.036));
  const acVent = new THREE.Mesh(acVentGeo, darkTrimMat);
  acVent.position.set(0, chassisY + bodyH + 0.0175, 0.045);
  group.add(acVent);

  // Red roof cross badge
  const crossArmA = track(new THREE.BoxGeometry(0.028, 0.0025, 0.008));
  const crossArmB = track(new THREE.BoxGeometry(0.008, 0.0025, 0.028));
  const rc1 = new THREE.Mesh(crossArmA, redPaintMat);
  const rc2 = new THREE.Mesh(crossArmB, redPaintMat);
  rc1.position.set(0, chassisY + bodyH + 0.0058, -0.012);
  rc2.position.set(0, chassisY + bodyH + 0.0058, -0.012);
  group.add(rc1, rc2);

  // Front windshield glass
  const windGeo = track(new THREE.PlaneGeometry(W * 0.86, 0.034));
  const windshield = new THREE.Mesh(windGeo, glassMat);
  windshield.position.set(0, chassisY + bodyH * 0.72, frontZ + 0.038);
  windshield.rotation.x = -0.62;
  windshield.rotation.y = Math.PI;
  group.add(windshield);

  // Side cab & patient bay windows
  const bayWinGeo = track(new THREE.BoxGeometry(W + 0.003, 0.021, 0.038));
  const cabWinGeo = track(new THREE.BoxGeometry(W + 0.003, 0.022, 0.036));
  const cabWin = new THREE.Mesh(cabWinGeo, glassMat);
  cabWin.position.set(0, chassisY + bodyH * 0.72, -0.046);
  group.add(cabWin);

  const bayWin1 = new THREE.Mesh(bayWinGeo, glassMat);
  bayWin1.position.set(0, chassisY + bodyH * 0.72, 0.016);
  group.add(bayWin1);

  const bayWin2 = new THREE.Mesh(bayWinGeo, glassMat);
  bayWin2.position.set(0, chassisY + bodyH * 0.72, 0.068);
  group.add(bayWin2);

  // Rear twin door windows framed cleanly over the rear livery panel
  const rearWinGeo = track(new THREE.PlaneGeometry(W * 0.34, 0.022));
  const rearWinL = new THREE.Mesh(rearWinGeo, glassMat);
  rearWinL.position.set(-W * 0.21, chassisY + bodyH * 0.72, backZ + 0.0085);
  const rearWinR = new THREE.Mesh(rearWinGeo, glassMat);
  rearWinR.position.set(W * 0.21, chassisY + bodyH * 0.72, backZ + 0.0085);
  group.add(rearWinL, rearWinR);

  // Wing side mirrors
  const mirrorArmGeo = track(new THREE.BoxGeometry(0.018, 0.003, 0.003));
  const mirrorPodGeo = track(new THREE.BoxGeometry(0.007, 0.018, 0.012));
  [-1, 1].forEach((side) => {
    const arm = new THREE.Mesh(mirrorArmGeo, darkTrimMat);
    arm.position.set(side * (W / 2 + 0.009), chassisY + bodyH * 0.65, -0.068);
    const pod = new THREE.Mesh(mirrorPodGeo, darkTrimMat);
    pod.position.set(side * (W / 2 + 0.016), chassisY + bodyH * 0.65, -0.068);
    pod.castShadow = true;
    group.add(arm, pod);
  });

  // Front chrome grille & red bumper
  const grilleGeo = track(new THREE.BoxGeometry(W * 0.56, 0.018, 0.008));
  const grille = new THREE.Mesh(grilleGeo, chromeMat);
  grille.position.set(0, chassisY + 0.024, frontZ - 0.005);
  group.add(grille);

  const frontBumperGeo = track(new THREE.BoxGeometry(W * 1.04, 0.016, 0.016));
  const frontBumper = new THREE.Mesh(frontBumperGeo, redPaintMat);
  frontBumper.position.set(0, chassisY + 0.007, frontZ - 0.007);
  frontBumper.castShadow = true;
  group.add(frontBumper);

  const rearBumper = new THREE.Mesh(frontBumperGeo, darkTrimMat);
  rearBumper.position.set(0, chassisY + 0.007, backZ + 0.006);
  rearBumper.castShadow = true;
  group.add(rearBumper);

  // Headlights & amber indicators + subtle light cones visible in dim rooms
  const headGeo = track(new THREE.BoxGeometry(0.019, 0.012, 0.006));
  const indGeo = track(new THREE.BoxGeometry(0.007, 0.009, 0.006));
  const beamGeo = track(new THREE.ConeGeometry(0.036, 0.14, 16, 1, true));
  beamGeo.rotateX(Math.PI / 2);
  beamGeo.translate(0, 0, -0.07);
  const beamMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffe8b0,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  [-1, 1].forEach((side) => {
    const hl = new THREE.Mesh(headGeo, headlightMat);
    hl.position.set(side * (W * 0.34), chassisY + 0.024, frontZ - 0.006);
    const ind = new THREE.Mesh(indGeo, indicatorMat);
    ind.position.set(side * (W * 0.45), chassisY + 0.024, frontZ - 0.005);
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(side * (W * 0.34), chassisY + 0.022, frontZ - 0.01);
    beam.xb = {pointerEvents: 'none'};
    group.add(hl, ind, beam);
  });

  // Rear taillights
  const tailGeo = track(new THREE.BoxGeometry(0.011, 0.022, 0.006));
  [-1, 1].forEach((side) => {
    const tl = new THREE.Mesh(tailGeo, taillightMat);
    tl.position.set(side * (W * 0.43), chassisY + 0.025, backZ + 0.006);
    group.add(tl);
  });

  // Roof-mounted Emergency LED Lightbar (Red Left / Blue Right)
  const barGroup = new THREE.Group();
  barGroup.position.set(0, chassisY + bodyH + 0.011, -0.052);
  const barBaseGeo = track(new THREE.BoxGeometry(W * 0.72, 0.006, 0.018));
  const barBase = new THREE.Mesh(barBaseGeo, chromeMat);
  barGroup.add(barBase);

  const domeGeo = track(new THREE.BoxGeometry(W * 0.31, 0.013, 0.02));
  const redDome = new THREE.Mesh(domeGeo, redBeaconMat);
  redDome.position.set(-W * 0.18, 0.008, 0);
  const blueDome = new THREE.Mesh(domeGeo, blueBeaconMat);
  blueDome.position.set(W * 0.18, 0.008, 0);
  const barCenter = new THREE.Mesh(
    track(new THREE.BoxGeometry(W * 0.09, 0.0135, 0.0205)),
    whitePaintMat
  );
  barCenter.position.set(0, 0.008, 0);
  barGroup.add(redDome, blueDome, barCenter);
  group.add(barGroup);

  // Subtle siren glow point lights (1 single alternating local light for mobile performance)
  const sirenLight = new THREE.PointLight(0xff2e2e, 0.25, 0.42, 2);
  sirenLight.position.set(0, chassisY + bodyH + 0.036, -0.052);
  group.add(sirenLight);

  // 4 Multi-part Wheels (Rubber tire + silver alloy rim + hub cap)
  const wheelR = 0.022;
  const wheelW = 0.015;
  const tireGeo = track(new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 20));
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = track(new THREE.CylinderGeometry(wheelR * 0.62, wheelR * 0.62, wheelW + 0.002, 16));
  rimGeo.rotateZ(Math.PI / 2);
  const hubGeo = track(new THREE.CylinderGeometry(wheelR * 0.25, wheelR * 0.25, wheelW + 0.004, 10));
  hubGeo.rotateZ(Math.PI / 2);
  const spokeGeo = track(new THREE.BoxGeometry(wheelW + 0.003, wheelR * 1.1, 0.0035));

  const wheelRefs: THREE.Group[] = [];
  const wheelPositions: Array<[number, number, number]> = [
    [-W * 0.49, wheelR, -0.068],
    [W * 0.49, wheelR, -0.068],
    [-W * 0.49, wheelR, 0.072],
    [W * 0.49, wheelR, 0.072],
  ];
  for (const [wx, wy, wz] of wheelPositions) {
    const wg = new THREE.Group();
    wg.position.set(wx, wy, wz);
    const tire = new THREE.Mesh(tireGeo, rubberMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, chromeMat);
    const hub = new THREE.Mesh(hubGeo, darkTrimMat);
    const spokeA = new THREE.Mesh(spokeGeo, darkTrimMat);
    const spokeB = new THREE.Mesh(spokeGeo, darkTrimMat);
    spokeB.rotation.x = Math.PI / 2;
    wg.add(tire, rim, hub, spokeA, spokeB);
    group.add(wg);
    wheelRefs.push(wg);
  }

  // Twin rear chrome exhaust pipes + multi-layer Nitro Afterburner flame cones
  const pipeGeo = track(new THREE.CylinderGeometry(0.0052, 0.0062, 0.022, 12));
  pipeGeo.rotateX(Math.PI / 2);
  const outerFlameGeo = track(new THREE.ConeGeometry(0.011, 0.072, 14, 1, true));
  outerFlameGeo.rotateX(Math.PI / 2);
  outerFlameGeo.translate(0, 0, 0.036);
  const innerFlameGeo = track(new THREE.ConeGeometry(0.0065, 0.044, 12, 1, true));
  innerFlameGeo.rotateX(Math.PI / 2);
  innerFlameGeo.translate(0, 0, 0.022);

  const outerFlameMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xff5a08,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const innerFlameMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x26b4ff,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  const flameGroups: THREE.Group[] = [];
  [-0.026, 0.026].forEach((ex) => {
    const pipe = new THREE.Mesh(pipeGeo, chromeMat);
    pipe.position.set(ex, chassisY + 0.001, backZ + 0.014);
    group.add(pipe);

    const fg = new THREE.Group();
    fg.position.set(ex, chassisY + 0.001, backZ + 0.022);
    const outer = new THREE.Mesh(outerFlameGeo, outerFlameMat);
    const inner = new THREE.Mesh(innerFlameGeo, innerFlameMat);
    outer.xb = {pointerEvents: 'none'};
    inner.xb = {pointerEvents: 'none'};
    fg.add(outer, inner);
    group.add(fg);
    flameGroups.push(fg);
  });

  // Drifting exhaust smoke puff sprites behind the rear bumper
  const smokeSprites: Array<{
    sprite: THREE.Sprite;
    phase: number;
    offsetX: number;
    spreadY: number;
  }> = [];
  const smokeMatBase = track(
    new THREE.SpriteMaterial({
      map: textures.smokePuff,
      color: 0xf4efe8,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    })
  );
  for (let i = 0; i < 6; i++) {
    const mat = track(smokeMatBase.clone());
    const sp = new THREE.Sprite(mat);
    sp.xb = {pointerEvents: 'none'};
    group.add(sp);
    smokeSprites.push({
      sprite: sp,
      phase: i / 6,
      offsetX: (i % 2 === 0 ? -1 : 1) * (0.024 + (i % 3) * 0.008),
      spreadY: 0.008 + (i % 3) * 0.008,
    });
  }

  // Launch spark particles (burst during ramp takeoff & landing)
  const sparkCount = 18;
  const sparkGeo = track(new THREE.BufferGeometry());
  const sparkPositions = new Float32Array(sparkCount * 3);
  const sparkVelocities: Array<[number, number, number]> = [];
  for (let i = 0; i < sparkCount; i++) {
    const ang = (i / sparkCount) * Math.PI * 2;
    sparkVelocities.push([
      Math.cos(ang) * (0.03 + (i % 3) * 0.015),
      0.015 + (i % 4) * 0.012,
      0.06 + (i % 5) * 0.022,
    ]);
  }
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
  const sparkMat = track(
    new THREE.PointsMaterial({
      color: 0xffd24a,
      size: 0.012,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const sparks = new THREE.Points(sparkGeo, sparkMat);
  sparks.position.set(0, 0.012, backZ * 0.7);
  sparks.xb = {pointerEvents: 'none'};
  group.add(sparks);

  // --- Rear-Tire Glowing Particle Trail (charges & mid-air jump wake) ---
  const tireTrailCount = 36; // 18 particles trailing behind each rear tire
  const tireTrailGeo = track(new THREE.BufferGeometry());
  const tireTrailPos = new Float32Array(tireTrailCount * 3);
  const tireTrailCol = new Float32Array(tireTrailCount * 3);
  tireTrailGeo.setAttribute('position', new THREE.BufferAttribute(tireTrailPos, 3));
  tireTrailGeo.setAttribute('color', new THREE.BufferAttribute(tireTrailCol, 3));

  const tireTrailMat = track(
    new THREE.PointsMaterial({
      size: 0.024,
      map: textures.glowOrb,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const tireTrailPoints = new THREE.Points(tireTrailGeo, tireTrailMat);
  tireTrailPoints.xb = {pointerEvents: 'none'};
  tireTrailPoints.frustumCulled = false;
  group.add(tireTrailPoints);

  // --- Rear-Tire Burnout & Mid-Air Smoke Billows ---
  const tireSmokeSprites: Array<{
    sprite: THREE.Sprite;
    side: -1 | 1;
    phase: number;
    swirlOffset: number;
  }> = [];
  for (let i = 0; i < 10; i++) {
    const mat = track(smokeMatBase.clone());
    mat.opacity = 0;
    const sp = new THREE.Sprite(mat);
    sp.xb = {pointerEvents: 'none'};
    sp.visible = false;
    group.add(sp);
    tireSmokeSprites.push({
      sprite: sp,
      side: i % 2 === 0 ? -1 : 1,
      phase: Math.floor(i / 2) / 5,
      swirlOffset: ((i % 5) - 2) * 0.0055,
    });
  }

  // Invisible generous hit proxy so tapping the ambulance feels crisp on mobile & desktop
  const hitGeo = track(new THREE.BoxGeometry(W + 0.04, bodyH + 0.05, L + 0.04));
  const hitMat = track(
    new THREE.MeshBasicMaterial({transparent: true, opacity: 0, depthWrite: false})
  );
  const hitTarget = new THREE.Mesh(hitGeo, hitMat);
  hitTarget.name = 'Ambulance 108 Hit Target';
  hitTarget.position.set(0, chassisY + bodyH * 0.5, 0);
  group.add(hitTarget);

  // Base resting height right above the hazard ramp lip
  const basePos = new THREE.Vector3(-0.045, 0.088, 0.095);
  group.position.copy(basePos);

  return {
    group,
    hitTarget,
    update(
      elapsedS,
      dt,
      jumpElapsedS,
      sirenActive,
      lampGlowFactor,
      chargeLevel01 = 0,
      launchPower = 0.5
    ) {
      const pose = evaluateAmbulancePose(
        elapsedS,
        jumpElapsedS,
        chargeLevel01,
        launchPower
      );
      group.position.set(basePos.x, basePos.y + pose.heightOffset, basePos.z);
      group.rotation.set(pose.pitchRad, 0.14, pose.rollRad);

      // Spin wheels
      for (const wg of wheelRefs) {
        wg.rotation.x -= dt * pose.wheelSpeed;
      }

      // Scale dual nitro flames dynamically
      for (let i = 0; i < flameGroups.length; i++) {
        const fg = flameGroups[i];
        const jitter = 0.92 + Math.sin(elapsedS * 44.0 + i * 2.1) * 0.1;
        const zScale = pose.flameBoost * jitter;
        const xyScale = 0.85 + pose.flameBoost * 0.22;
        fg.scale.set(xyScale, xyScale, zScale);
      }

      // Update siren lightbar alternating red/blue glow
      const bar = evaluateSirenBar(elapsedS, sirenActive);
      redBeaconMat.emissiveIntensity = 0.2 + bar.red * (1.8 + lampGlowFactor * 0.8);
      blueBeaconMat.emissiveIntensity = 0.2 + bar.blue * (1.8 + lampGlowFactor * 0.8);
      const redWins = bar.red >= bar.blue;
      sirenLight.color.setHex(redWins ? 0xff2b28 : 0x248dff);
      sirenLight.intensity = (0.14 + lampGlowFactor * 0.34) * (sirenActive ? 1.3 : 0.85);
      sirenLight.position.x = redWins ? -0.022 : 0.022;

      // Headlights & beam auto-brighten when room ambient light drops
      headlightMat.emissiveIntensity = 0.45 + lampGlowFactor * 2.1;
      beamMat.opacity = 0.02 + lampGlowFactor * 0.24;

      // Smoke puffs trail backward behind the exhaust pipes
      for (const s of smokeSprites) {
        const age = (elapsedS * (pose.isJumping ? 1.6 : 0.95) + s.phase) % 1;
        const dist = age * (pose.isJumping ? 0.145 : 0.1);
        s.sprite.position.set(
          s.offsetX * (1 + age * 1.15),
          0.02 + age * s.spreadY,
          backZ + 0.055 + dist
        );
        const sc = 0.026 + age * (pose.isJumping ? 0.058 : 0.044);
        s.sprite.scale.set(sc, sc, 1);
        (s.sprite.material as THREE.SpriteMaterial).opacity =
          (1 - age) * (pose.isJumping ? 0.48 : 0.26);
      }

      // Sparks burst right at takeoff & landing
      sparkMat.opacity = pose.sparkIntensity;
      if (pose.sparkIntensity > 0.01) {
        const attr = sparkGeo.getAttribute('position') as THREE.BufferAttribute;
        const burst = 1 - pose.sparkIntensity;
        for (let i = 0; i < sparkCount; i++) {
          const [vx, vy, vz] = sparkVelocities[i];
          attr.setXYZ(
            i,
            vx * burst,
            Math.max(-0.02, vy * burst - burst * burst * 0.04),
            vz * burst
          );
        }
        attr.needsUpdate = true;
      }

      // Rear-tire glowing particle trail & tire smoke (active during nitro charge & mid-air jumps)
      const tireFx = computeTireEffectState(
        chargeLevel01,
        pose.isJumping,
        pose.progress,
        launchPower
      );
      if (tireFx.active) {
        tireTrailPoints.visible = true;
        tireTrailMat.opacity = tireFx.trailIntensity;
        tireTrailMat.size = 0.02 + tireFx.trailIntensity * 0.012;

        const posAttr = tireTrailGeo.getAttribute('position') as THREE.BufferAttribute;
        const colAttr = tireTrailGeo.getAttribute('color') as THREE.BufferAttribute;
        const rearX = W * 0.49;
        const rearZ = 0.074;
        const perTire = tireTrailCount / 2;

        for (let i = 0; i < tireTrailCount; i++) {
          const side = i < perTire ? -1 : 1;
          const idx = i % perTire;
          const age = (elapsedS * tireFx.streamSpeed + idx / perTire) % 1;
          const spreadAngle = elapsedS * 10.0 + idx * 1.7 + side;
          const px =
            side * rearX +
            Math.sin(spreadAngle) * (0.004 + age * 0.014) +
            side * age * 0.008;
          const py = 0.01 + age * (pose.isJumping ? 0.018 : 0.026) + Math.cos(spreadAngle) * 0.004;
          const pz = rearZ + age * tireFx.trailLength;
          posAttr.setXYZ(i, px, py, pz);

          // Blend warm nitro ember -> electric overdrive cyan, fading along tail
          const fade = (1 - age) * (1 - age * 0.35);
          const od = tireFx.overdriveBlend;
          const r = ((1.0 - od * 0.72) * (1.0 - age * 0.15)) * fade;
          const g = ((0.55 + od * 0.35) * (1.0 - age * 0.25)) * fade;
          const b = ((0.12 + od * 0.88)) * fade;
          colAttr.setXYZ(i, r, g, b);
        }
        posAttr.needsUpdate = true;
        colAttr.needsUpdate = true;

        for (const ts of tireSmokeSprites) {
          ts.sprite.visible = true;
          const age = (elapsedS * (tireFx.streamSpeed * 0.58) + ts.phase) % 1;
          const px =
            ts.side * (rearX + 0.004 + age * 0.024) + ts.swirlOffset * (1 + age);
          const py = 0.012 + age * (pose.isJumping ? 0.024 : 0.044);
          const pz = rearZ + 0.012 + age * (tireFx.trailLength * 1.05);
          ts.sprite.position.set(px, py, pz);
          const sc = 0.022 + age * (0.048 + tireFx.smokeIntensity * 0.02);
          ts.sprite.scale.set(sc, sc, 1);
          const mat = ts.sprite.material as THREE.SpriteMaterial;
          mat.color.setRGB(
            0.96 - tireFx.overdriveBlend * 0.22,
            0.93 - tireFx.overdriveBlend * 0.03,
            0.9 + tireFx.overdriveBlend * 0.1
          );
          mat.opacity = Math.sin(age * Math.PI) * tireFx.smokeIntensity * 0.78;
        }
      } else {
        tireTrailPoints.visible = false;
        tireTrailMat.opacity = 0;
        for (const ts of tireSmokeSprites) {
          ts.sprite.visible = false;
          (ts.sprite.material as THREE.SpriteMaterial).opacity = 0;
        }
      }
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
