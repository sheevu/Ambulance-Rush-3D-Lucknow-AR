import * as THREE from 'three';
import type {ProceduralTextureSet} from './textures';
import {
  type LucknowLocationId,
  evaluateAutoRickshawMotion,
} from './dioramaLogic';
import {buildShaheedPathScene} from './shaheedPath';

export interface EnvironmentAssembly {
  /** Compact tabletop diorama base group pivoted at bottom-center (y = 0). */
  group: THREE.Group;
  /** Large transparent ShadowMaterial catcher extending onto the real desk/table. */
  shadowCatcher: THREE.Mesh<THREE.PlaneGeometry, THREE.ShadowMaterial>;
  setLocation: (location: LucknowLocationId) => void;
  getLocation: () => LucknowLocationId;
  update: (
    elapsedS: number,
    lampGlowFactor: number,
    ambulanceHeightOffset?: number
  ) => void;
  setShadowState: (
    opacity: number,
    radius: number,
    keyDirection: {x: number; y: number; z: number}
  ) => void;
  dispose: () => void;
}

/**
 * Constructs the compact Lucknow tabletop diorama:
 * - Chamfered dark-slate plinth with brass trim & engraved title plaque
 * - Asphalt roadway with white lane arrows & yellow/black hazard curb
 * - Wooden A-frame stunt ramp with yellow/black diagonal stripes & cones
 * - Iconic Rumi Darwaza sandstone arch landmark (scalloped parapet & chhatri domes)
 * - Gomti Riverfront animated water strip, stone balustrade & heritage street lamps
 * - Overhead emerald-green RUMI DARWAZA / HAZRATGANJ highway sign
 * - Green-and-yellow Indian auto-rickshaw cruising along the side lane
 * - Swaying multi-cluster green Lucknow trees
 */
export function buildLucknowEnvironment(
  textures: ProceduralTextureSet,
  isMobile = false
): EnvironmentAssembly {
  const disposables: Array<{dispose: () => void}> = [];
  const track = <T extends {dispose: () => void}>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const group = new THREE.Group();
  group.name = 'Lucknow Tabletop Diorama';

  const plinthW = 0.72;
  const plinthD = 0.56;
  const plinthH = 0.026;
  const groundY = plinthH;

  // --- Transparent Tabletop Shadow Catcher (spills soft shadows onto the real desk) ---
  const catcherGeo = track(new THREE.PlaneGeometry(2.2, 2.2));
  catcherGeo.rotateX(-Math.PI / 2);
  const catcherMat = track(
    new THREE.ShadowMaterial({
      color: 0x0b101a,
      opacity: 0.42,
      transparent: true,
    })
  );
  const shadowCatcher = new THREE.Mesh(catcherGeo, catcherMat);
  shadowCatcher.name = 'Tabletop Shadow Catcher';
  shadowCatcher.position.set(0, 0.0005, 0);
  shadowCatcher.receiveShadow = !isMobile;
  shadowCatcher.visible = !isMobile;
  shadowCatcher.xb = {pointerEvents: 'none'};

  // Soft contact-shadow grounding disc directly beneath the plinth
  const contactGeo = track(new THREE.PlaneGeometry(plinthW * 1.24, plinthD * 1.26));
  contactGeo.rotateX(-Math.PI / 2);
  const contactMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: isMobile ? 0.62 : 0.52,
      depthWrite: false,
    })
  );
  const contactDisc = new THREE.Mesh(contactGeo, contactMat);
  contactDisc.position.set(0, 0.001, 0);
  contactDisc.xb = {pointerEvents: 'none'};
  group.add(contactDisc);

  // Dynamic soft shadow disc beneath the jumping ambulance (used on mobile without ShadowMap)
  const ambShadowGeo = track(new THREE.PlaneGeometry(0.18, 0.3));
  ambShadowGeo.rotateX(-Math.PI / 2);
  const ambShadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: isMobile ? 0.45 : 0.24,
      depthWrite: false,
    })
  );
  const ambShadowDisc = new THREE.Mesh(ambShadowGeo, ambShadowMat);
  ambShadowDisc.position.set(-0.045, groundY + 0.009, 0.095);
  ambShadowDisc.xb = {pointerEvents: 'none'};
  group.add(ambShadowDisc);

  let latestShadowOpacity = 0.42;
  let latestAmbHeight = 0;

  // --- Chamfered Collector Plinth ---
  const slateMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x252a34,
      roughness: 0.72,
      metalness: 0.16,
    })
  );
  const brassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd8aa4c,
      roughness: 0.28,
      metalness: 0.85,
    })
  );

  const plinthShape = new THREE.Shape();
  const hw = plinthW / 2;
  const hd = plinthD / 2;
  const r = 0.032;
  plinthShape.moveTo(-hw + r, -hd);
  plinthShape.lineTo(hw - r, -hd);
  plinthShape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  plinthShape.lineTo(hw, hd - r);
  plinthShape.quadraticCurveTo(hw, hd, hw - r, hd);
  plinthShape.lineTo(-hw + r, hd);
  plinthShape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  plinthShape.lineTo(-hw, -hd + r);
  plinthShape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const plinthGeo = track(
    new THREE.ExtrudeGeometry(plinthShape, {
      depth: plinthH - 0.004,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.003,
      bevelSegments: 2,
    })
  );
  plinthGeo.rotateX(Math.PI / 2);
  plinthGeo.translate(0, plinthH - 0.002, 0);
  const plinth = new THREE.Mesh(plinthGeo, slateMat);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // Brass edge accent band
  const trimGeo = track(new THREE.BoxGeometry(plinthW * 0.94, 0.003, 0.003));
  const trimFront = new THREE.Mesh(trimGeo, brassMat);
  trimFront.position.set(0, plinthH * 0.72, hd + 0.0025);
  group.add(trimFront);

  // Front engraved brass/dark plaque
  const plaqueMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.plaque,
      roughness: 0.35,
      metalness: 0.35,
    })
  );
  const plaque = new THREE.Mesh(track(new THREE.PlaneGeometry(0.28, 0.021)), plaqueMat);
  plaque.position.set(0, plinthH * 0.5, hd + 0.0042);
  group.add(plaque);

  // Location container: Rumi Darwaza & Gomti Riverfront (toggled against Shaheed Path)
  const rumiSceneGroup = new THREE.Group();
  rumiSceneGroup.name = 'Rumi Darwaza & Gomti Scene';
  group.add(rumiSceneGroup);

  const shaheed = buildShaheedPathScene(textures, groundY, plinthW, plinthD);
  group.add(shaheed.group);
  let activeLocation: LucknowLocationId = 'rumi';

  // --- Ground surfaces (Asphalt Roadway + Park Grass + Riverfront) ---
  const grassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x4e8a42,
      roughness: 0.92,
      metalness: 0.0,
    })
  );
  const parkPad = new THREE.Mesh(
    track(new THREE.BoxGeometry(plinthW * 0.96, 0.004, plinthD * 0.94)),
    grassMat
  );
  parkPad.position.set(0, groundY + 0.002, 0);
  parkPad.receiveShadow = true;
  rumiSceneGroup.add(parkPad);

  // Asphalt Road running from front center toward Rumi Darwaza
  const roadMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.roadAsphalt,
      roughness: 0.88,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const roadMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.41, 0.006, plinthD * 0.95)), roadMat);
  roadMesh.position.set(-0.075, groundY + 0.004, 0);
  roadMesh.receiveShadow = true;
  rumiSceneGroup.add(roadMesh);

  // Yellow & black striped Lucknow road divider curb
  const curbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.curbStripe,
      roughness: 0.72,
      metalness: 0.05,
    })
  );
  const leftCurb = new THREE.Mesh(track(new THREE.BoxGeometry(0.016, 0.012, plinthD * 0.94)), curbMat);
  leftCurb.position.set(-0.285, groundY + 0.009, 0);
  leftCurb.castShadow = true;
  leftCurb.receiveShadow = true;
  rumiSceneGroup.add(leftCurb);

  const rightCurb = new THREE.Mesh(track(new THREE.BoxGeometry(0.016, 0.012, plinthD * 0.94)), curbMat);
  rightCurb.position.set(0.135, groundY + 0.009, 0);
  rightCurb.castShadow = true;
  rightCurb.receiveShadow = true;
  rumiSceneGroup.add(rightCurb);

  // --- Gomti Riverfront Embankment (right side) ---
  const walkwayMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc5a888,
      roughness: 0.84,
      metalness: 0.02,
    })
  );
  const walkway = new THREE.Mesh(track(new THREE.BoxGeometry(0.068, 0.014, plinthD * 0.94)), walkwayMat);
  walkway.position.set(0.175, groundY + 0.007, 0);
  walkway.receiveShadow = true;
  rumiSceneGroup.add(walkway);

  // Animated Gomti water strip (lightweight PBR MeshStandardMaterial with scrolling ripple texture)
  const waterMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.waterColor,
      roughness: 0.18,
      metalness: 0.25,
      emissive: 0x0b426a,
      emissiveIntensity: 0.18,
    })
  );
  const waterGeo = track(new THREE.PlaneGeometry(0.142, plinthD * 0.92, 1, 1));
  waterGeo.rotateX(-Math.PI / 2);
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(0.278, groundY + 0.007, 0);
  waterMesh.receiveShadow = true;
  rumiSceneGroup.add(waterMesh);

  // Stone balustrade posts + dark iron railing along riverfront
  const ironMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x22262c,
      roughness: 0.42,
      metalness: 0.72,
    })
  );
  const sandstoneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.sandstoneColor,
      roughness: 0.86,
      metalness: 0.04,
    })
  );
  const postGeo = track(new THREE.BoxGeometry(0.012, 0.032, 0.012));
  const railGeo = track(new THREE.BoxGeometry(0.004, 0.004, plinthD * 0.86));
  const railTop = new THREE.Mesh(railGeo, ironMat);
  railTop.position.set(0.205, groundY + 0.038, 0);
  const railMid = new THREE.Mesh(railGeo, ironMat);
  railMid.position.set(0.205, groundY + 0.025, 0);
  rumiSceneGroup.add(railTop, railMid);

  for (let i = 0; i < 6; i++) {
    const pz = -0.22 + i * 0.088;
    const post = new THREE.Mesh(postGeo, sandstoneMat);
    post.position.set(0.205, groundY + 0.028, pz);
    post.castShadow = true;
    rumiSceneGroup.add(post);
  }

  // --- Heritage Riverfront Street Lamps (auto-brighten in dim room light!) ---
  const lampBulbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff5d4,
      emissive: 0xffc668,
      emissiveIntensity: 0.35,
      roughness: 0.2,
    })
  );
  const lampPoleGeo = track(new THREE.CylinderGeometry(0.0032, 0.005, 0.11, 10));
  const lampGlobeGeo = track(new THREE.SphereGeometry(0.0095, 12, 10));
  const lampCapGeo = track(new THREE.ConeGeometry(0.012, 0.009, 10));
  const lampPositions: Array<[number, number]> = [
    [0.188, -0.11],
    [0.188, 0.12],
    [-0.295, 0.09],
  ];
  for (const [lx, lz] of lampPositions) {
    const pole = new THREE.Mesh(lampPoleGeo, ironMat);
    pole.position.set(lx, groundY + 0.068, lz);
    pole.castShadow = true;
    const globe = new THREE.Mesh(lampGlobeGeo, lampBulbMat);
    globe.position.set(lx, groundY + 0.126, lz);
    const cap = new THREE.Mesh(lampCapGeo, ironMat);
    cap.position.set(lx, groundY + 0.136, lz);
    rumiSceneGroup.add(pole, globe, cap);
  }

  // --- Wooden-Framed Yellow & Black Hazard Stunt Ramp ---
  const rampGroup = new THREE.Group();
  rampGroup.name = 'Hazard Stunt Ramp';
  rampGroup.position.set(-0.045, groundY + 0.007, 0.14);

  const rampW = 0.145;
  const rampD = 0.125;
  const rampH = 0.056;

  // Triangular side wedge shape
  const wedgeShape = new THREE.Shape();
  wedgeShape.moveTo(0, 0);
  wedgeShape.lineTo(rampD, 0);
  wedgeShape.lineTo(0, rampH);
  wedgeShape.closePath();

  const woodMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x8b623b,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const wedgeGeo = track(
    new THREE.ExtrudeGeometry(wedgeShape, {
      depth: rampW,
      bevelEnabled: false,
    })
  );
  wedgeGeo.translate(-rampD / 2, 0, -rampW / 2);
  wedgeGeo.rotateY(Math.PI / 2);
  const rampCore = new THREE.Mesh(wedgeGeo, woodMat);
  rampCore.castShadow = true;
  rampCore.receiveShadow = true;
  rampGroup.add(rampCore);

  // Diagonal hazard stripe top deck plate
  const slopeLen = Math.hypot(rampD, rampH);
  const slopeAngle = Math.atan2(rampH, rampD);
  const deckMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.rampHazard,
      roughness: 0.56,
      metalness: 0.12,
    })
  );
  const deck = new THREE.Mesh(
    track(new THREE.BoxGeometry(rampW + 0.004, 0.005, slopeLen + 0.004)),
    deckMat
  );
  deck.position.set(0, rampH / 2 + 0.002, 0);
  deck.rotation.x = slopeAngle;
  deck.castShadow = true;
  deck.receiveShadow = true;
  rampGroup.add(deck);

  // Timber A-frame side struts
  const strutGeo = track(new THREE.BoxGeometry(0.008, rampH * 0.92, 0.009));
  [-rampW / 2 - 0.002, rampW / 2 + 0.002].forEach((sx) => {
    const s1 = new THREE.Mesh(strutGeo, woodMat);
    s1.position.set(sx, rampH * 0.45, -rampD * 0.35);
    const s2 = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.008, rampH * 0.46, 0.009)),
      woodMat
    );
    s2.position.set(sx, rampH * 0.22, 0.01);
    rampGroup.add(s1, s2);
  });

  // Orange traffic cones flanking the ramp base
  const coneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xff5a18,
      roughness: 0.48,
      metalness: 0.02,
    })
  );
  const coneStripeMat = track(
    new THREE.MeshStandardMaterial({color: 0xffffff, roughness: 0.4})
  );
  const coneBaseGeo = track(new THREE.BoxGeometry(0.022, 0.004, 0.022));
  const coneBodyGeo = track(new THREE.ConeGeometry(0.0085, 0.024, 12));
  const coneRingGeo = track(new THREE.CylinderGeometry(0.0048, 0.0062, 0.006, 12));
  [
    [-0.105, 0.03],
    [0.105, 0.02],
  ].forEach(([cx, cz]) => {
    const cg = new THREE.Group();
    cg.position.set(cx, 0, cz);
    const base = new THREE.Mesh(coneBaseGeo, coneMat);
    base.position.y = 0.002;
    const body = new THREE.Mesh(coneBodyGeo, coneMat);
    body.position.y = 0.014;
    body.castShadow = true;
    const ring = new THREE.Mesh(coneRingGeo, coneStripeMat);
    ring.position.y = 0.016;
    cg.add(base, body, ring);
    rampGroup.add(cg);
  });

  group.add(rampGroup);

  // --- Iconic Rumi Darwaza Sandstone Arch Landmark ---
  const rumi = new THREE.Group();
  rumi.name = 'Rumi Darwaza';
  rumi.position.set(-0.075, groundY + 0.007, -0.205);

  const sandstoneTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc98c53,
      roughness: 0.82,
      metalness: 0.04,
    })
  );
  const carvedRecessMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x6a4324,
      roughness: 0.94,
    })
  );

  // Main gate facade extruded with central pointed Mughal arch cutout!
  const gateW = 0.34;
  const gateH = 0.215;
  const archW = 0.14;
  const archSpringY = 0.095;
  const archPeakY = 0.158;

  const gateShape = new THREE.Shape();
  gateShape.moveTo(-gateW / 2, 0);
  gateShape.lineTo(-archW / 2, 0);
  gateShape.lineTo(-archW / 2, archSpringY);
  gateShape.quadraticCurveTo(-archW * 0.42, archPeakY * 0.88, 0, archPeakY);
  gateShape.quadraticCurveTo(archW * 0.42, archPeakY * 0.88, archW / 2, archSpringY);
  gateShape.lineTo(archW / 2, 0);
  gateShape.lineTo(gateW / 2, 0);
  gateShape.lineTo(gateW / 2, gateH);
  gateShape.lineTo(-gateW / 2, gateH);
  gateShape.closePath();

  const gateGeo = track(
    new THREE.ExtrudeGeometry(gateShape, {
      depth: 0.058,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.003,
      bevelSegments: 2,
    })
  );
  gateGeo.translate(0, 0, -0.029);
  const gateMesh = new THREE.Mesh(gateGeo, sandstoneMat);
  gateMesh.castShadow = true;
  gateMesh.receiveShadow = true;
  rumi.add(gateMesh);

  // Subtle carved Mughal spandrel accent niches flanking the central arch
  [-1, 1].forEach((side) => {
    const upperNiche = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.036, 0.048, 0.008)),
      carvedRecessMat
    );
    upperNiche.position.set(side * 0.118, 0.145, 0.031);
    const lowerNiche = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.034, 0.054, 0.008)),
      carvedRecessMat
    );
    lowerNiche.position.set(side * 0.118, 0.055, 0.031);
    rumi.add(upperNiche, lowerNiche);
  });

  // Flanking lower arcade wings
  const wingGeo = track(new THREE.BoxGeometry(0.088, 0.125, 0.044));
  const wingCapGeo = track(new THREE.BoxGeometry(0.096, 0.012, 0.052));
  [-1, 1].forEach((side) => {
    const wing = new THREE.Mesh(wingGeo, sandstoneMat);
    wing.position.set(side * (gateW / 2 + 0.042), 0.0625, -0.008);
    wing.castShadow = true;
    wing.receiveShadow = true;
    const cap = new THREE.Mesh(wingCapGeo, sandstoneTrimMat);
    cap.position.set(side * (gateW / 2 + 0.042), 0.128, -0.008);
    rumi.add(wing, cap);

    // Decorative dark recessed arches on wings
    const recess = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.026, 0.046, 0.006)),
      carvedRecessMat
    );
    recess.position.set(side * (gateW / 2 + 0.042), 0.036, 0.015);
    rumi.add(recess);
  });

  // Grand cornice molding across top
  const cornice = new THREE.Mesh(
    track(new THREE.BoxGeometry(gateW + 0.028, 0.014, 0.074)),
    sandstoneTrimMat
  );
  cornice.position.set(0, gateH + 0.007, 0);
  cornice.castShadow = true;
  rumi.add(cornice);

  // Iconic scalloped floral merlon crest parapet teeth along the Rumi Darwaza crown
  const merlonGeo = track(new THREE.ConeGeometry(0.011, 0.024, 6));
  const merlonCount = 11;
  for (let i = 0; i < merlonCount; i++) {
    const mx = -gateW * 0.44 + (i / (merlonCount - 1)) * (gateW * 0.88);
    const m = new THREE.Mesh(merlonGeo, sandstoneTrimMat);
    m.position.set(mx, gateH + 0.025, 0.022);
    m.castShadow = true;
    rumi.add(m);
  }

  // Twin side minarets + ribbed onion Chhatri domes (LatheGeometry)
  const domePoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.022, 0.0),
    new THREE.Vector2(0.028, 0.014),
    new THREE.Vector2(0.026, 0.028),
    new THREE.Vector2(0.015, 0.042),
    new THREE.Vector2(0.004, 0.055),
    new THREE.Vector2(0.0, 0.068),
  ];
  const domeGeo = track(new THREE.LatheGeometry(domePoints, 16));
  const minaretGeo = track(new THREE.CylinderGeometry(0.019, 0.024, gateH + 0.032, 8));
  const cupolaBaseGeo = track(new THREE.CylinderGeometry(0.023, 0.023, 0.018, 8));
  const centerDome = new THREE.Mesh(domeGeo, sandstoneTrimMat);
  centerDome.scale.set(1.25, 1.08, 1.25);
  centerDome.position.set(0, gateH + 0.016, 0);
  centerDome.castShadow = true;
  rumi.add(centerDome);

  [-gateW / 2 - 0.004, gateW / 2 + 0.004].forEach((mx) => {
    const tower = new THREE.Mesh(minaretGeo, sandstoneMat);
    tower.position.set(mx, (gateH + 0.032) / 2, 0);
    tower.castShadow = true;
    const base = new THREE.Mesh(cupolaBaseGeo, sandstoneTrimMat);
    base.position.set(mx, gateH + 0.04, 0);
    const dome = new THREE.Mesh(domeGeo, sandstoneTrimMat);
    dome.position.set(mx, gateH + 0.048, 0);
    dome.castShadow = true;
    rumi.add(tower, base, dome);
  });

  rumiSceneGroup.add(rumi);

  // --- Emerald Green Overhead Highway Signboard (RUMI DARWAZA / HAZRATGANJ) ---
  const signGroup = new THREE.Group();
  signGroup.position.set(0.095, groundY + 0.006, -0.055);
  const signPoleGeo = track(new THREE.CylinderGeometry(0.0045, 0.0055, 0.165, 10));
  const signPole = new THREE.Mesh(signPoleGeo, ironMat);
  signPole.position.set(0.055, 0.082, 0);
  signPole.castShadow = true;
  const signArmGeo = track(new THREE.BoxGeometry(0.115, 0.006, 0.006));
  const signArm = new THREE.Mesh(signArmGeo, ironMat);
  signArm.position.set(0.0, 0.155, 0);
  const signBoardMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.signBoard,
      roughness: 0.42,
      metalness: 0.12,
    })
  );
  const signPanel = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.115, 0.056, 0.005)),
    signBoardMat
  );
  signPanel.position.set(-0.008, 0.145, 0.004);
  signPanel.castShadow = true;
  signGroup.add(signPole, signArm, signPanel);
  rumiSceneGroup.add(signGroup);

  // --- Compact Green-and-Yellow Indian Auto-Rickshaw (Tuk-Tuk) ---
  const autoGroup = new THREE.Group();
  autoGroup.name = 'Auto-Rickshaw';
  const autoGreenMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0b7f3f,
      roughness: 0.34,
      metalness: 0.12,
    })
  );
  const autoYellowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4c418,
      roughness: 0.56,
      metalness: 0.04,
    })
  );
  const autoTireMat = track(
    new THREE.MeshStandardMaterial({color: 0x1e2024, roughness: 0.9})
  );
  const autoGlassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e2e3d,
      roughness: 0.14,
      metalness: 0.3,
      transparent: true,
      opacity: 0.85,
    })
  );

  const tub = new THREE.Mesh(track(new THREE.BoxGeometry(0.048, 0.026, 0.084)), autoGreenMat);
  tub.position.set(0, 0.022, 0);
  tub.castShadow = true;
  const canopy = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.046, 0.028, 0.068)),
    autoYellowMat
  );
  canopy.position.set(0, 0.049, 0.006);
  canopy.castShadow = true;
  const autoWind = new THREE.Mesh(track(new THREE.PlaneGeometry(0.04, 0.02)), autoGlassMat);
  autoWind.position.set(0, 0.046, -0.029);
  autoWind.rotation.y = Math.PI;
  const autoHead = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.005, 0.005, 0.004, 10)),
    lampBulbMat
  );
  autoHead.rotation.x = Math.PI / 2;
  autoHead.position.set(0, 0.022, -0.043);
  const awGeo = track(new THREE.CylinderGeometry(0.01, 0.01, 0.008, 12));
  awGeo.rotateZ(Math.PI / 2);
  const autoWheels: THREE.Mesh[] = [];
  (
    [
      [0, 0.01, -0.032],
      [-0.022, 0.01, 0.024],
      [0.022, 0.01, 0.024],
    ] as Array<[number, number, number]>
  ).forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(awGeo, autoTireMat);
    w.position.set(wx, wy, wz);
    w.castShadow = true;
    autoGroup.add(w);
    autoWheels.push(w);
  });
  const autoTailMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd92626,
      emissive: 0xff2626,
      emissiveIntensity: 0.75,
      roughness: 0.3,
    })
  );
  const autoStripe = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.05, 0.005, 0.086)),
    autoYellowMat
  );
  autoStripe.position.set(0, 0.032, 0);
  const autoTailL = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.008, 0.005, 0.004)),
    autoTailMat
  );
  autoTailL.position.set(-0.017, 0.022, 0.043);
  const autoTailR = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.008, 0.005, 0.004)),
    autoTailMat
  );
  autoTailR.position.set(0.017, 0.022, 0.043);
  autoGroup.add(tub, canopy, autoStripe, autoWind, autoHead, autoTailL, autoTailR);
  autoGroup.position.set(-0.21, groundY + 0.007, 0.06);
  rumiSceneGroup.add(autoGroup);

  // --- Lush Multi-Cluster Lucknow Trees (gentle breeze sway) ---
  const trunkMat = track(
    new THREE.MeshStandardMaterial({color: 0x62422b, roughness: 0.94})
  );
  const foliageMats = [
    track(new THREE.MeshStandardMaterial({color: 0x2e7a34, roughness: 0.84})),
    track(new THREE.MeshStandardMaterial({color: 0x3d8e3f, roughness: 0.82})),
    track(new THREE.MeshStandardMaterial({color: 0x4ea148, roughness: 0.86})),
  ];
  const trunkGeo = track(new THREE.CylinderGeometry(0.007, 0.011, 0.072, 8));
  const puffGeo = track(new THREE.IcosahedronGeometry(0.032, 1));

  const treeCrowns: Array<{group: THREE.Group; phase: number}> = [];
  const treeSpecs: Array<[number, number, number]> = [
    [-0.315, -0.115, 1.05],
    [-0.305, 0.165, 0.82],
    [0.165, -0.195, 0.92],
    [-0.275, -0.225, 0.88],
  ];
  treeSpecs.forEach(([tx, tz, sc], idx) => {
    const tGroup = new THREE.Group();
    tGroup.position.set(tx, groundY + 0.006, tz);
    tGroup.scale.setScalar(sc);

    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 0.036;
    trunk.castShadow = true;
    tGroup.add(trunk);

    const crown = new THREE.Group();
    crown.position.y = 0.076;
    const offsets: Array<[number, number, number, number]> = [
      [0, 0.014, 0, 1.0],
      [-0.022, 0, 0.014, 0.78],
      [0.022, 0.002, -0.012, 0.76],
      [0.01, 0.026, 0.012, 0.68],
      [-0.012, -0.002, -0.018, 0.72],
    ];
    offsets.forEach(([ox, oy, oz, rsc], j) => {
      const m = new THREE.Mesh(puffGeo, foliageMats[(idx + j) % foliageMats.length]);
      m.position.set(ox, oy, oz);
      m.scale.setScalar(rsc);
      m.castShadow = true;
      m.receiveShadow = true;
      crown.add(m);
    });
    tGroup.add(crown);
    rumiSceneGroup.add(tGroup);
    treeCrowns.push({group: crown, phase: idx * 1.4});
  });

  return {
    group,
    shadowCatcher,
    setLocation(location) {
      activeLocation = location;
      rumiSceneGroup.visible = location === 'rumi';
      shaheed.group.visible = location === 'shaheed';
    },
    getLocation() {
      return activeLocation;
    },
    update(elapsedS, lampGlowFactor, ambulanceHeightOffset = 0) {
      latestAmbHeight = ambulanceHeightOffset;

      if (activeLocation === 'rumi') {
        textures.waterColor.offset.y = (elapsedS * 0.08) % 1;
        textures.waterColor.offset.x = Math.sin(elapsedS * 0.45) * 0.02;
        waterMat.emissiveIntensity = 0.14 + Math.sin(elapsedS * 1.9) * 0.04;

        // Auto-rickshaw gentle cruising along the left side lane
        const auto = evaluateAutoRickshawMotion(elapsedS);
        autoGroup.position.set(-0.205, groundY + 0.007 + auto.yBounce, auto.z);
        autoGroup.rotation.x = auto.pitch;
        for (const w of autoWheels) w.rotation.x = auto.wheelAngle;

        // Trees gently sway in the Gomti breeze
        for (const t of treeCrowns) {
          t.group.rotation.z = Math.sin(elapsedS * 1.3 + t.phase) * 0.028;
          t.group.rotation.x = Math.cos(elapsedS * 1.0 + t.phase) * 0.018;
        }

        // Heritage street lamps brighten automatically in dim room ambient light
        lampBulbMat.emissiveIntensity = 0.25 + lampGlowFactor * 2.4;
      } else {
        shaheed.update(elapsedS, lampGlowFactor);
      }

      // Soften & fade ambulance shadow as it leaps higher off the ramp
      const liftFade = Math.max(0.35, 1 - latestAmbHeight * 3.8);
      ambShadowMat.opacity =
        Math.min(0.62, latestShadowOpacity * (isMobile ? 1.1 : 0.55)) * liftFade;
    },
    setShadowState(opacity, radius, keyDirection) {
      latestShadowOpacity = opacity;
      catcherMat.opacity = opacity;
      contactMat.opacity = Math.min(0.76, opacity * (isMobile ? 1.45 : 1.25));
      // Shift soft contact discs opposite the primary room light direction
      const safeY = Math.max(0.35, Math.abs(keyDirection.y));
      const shiftScale = Math.min(0.095, 0.046 / safeY);
      contactDisc.position.x = -keyDirection.x * shiftScale;
      contactDisc.position.z = -keyDirection.z * shiftScale;
      const spread = 1 + Math.max(0, (radius - 2.0) * 0.04);
      contactDisc.scale.set(spread, 1, spread);

      ambShadowDisc.position.x = -0.045 - keyDirection.x * shiftScale * 0.55;
      ambShadowDisc.position.z = 0.095 - keyDirection.z * shiftScale * 0.55;
      const jumpExpand = 1 + Math.max(0, latestAmbHeight * 2.2);
      ambShadowDisc.scale.set(spread * jumpExpand, 1, spread * jumpExpand);
    },
    dispose() {
      shaheed.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}
