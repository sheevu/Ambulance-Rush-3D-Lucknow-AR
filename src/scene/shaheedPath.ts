import * as THREE from 'three';
import type {ProceduralTextureSet} from './textures';
import {evaluateMetroMotion} from './dioramaLogic';

export interface ShaheedPathAssembly {
  group: THREE.Group;
  update: (elapsedS: number, lampGlowFactor: number) => void;
  dispose: () => void;
}

/**
 * Builds the second Lucknow AR tabletop location matching the Shaheed Path
 * reference poster:
 * - Elevated corridor road with yellow/black chevron crash barriers
 * - Lucknow Metro elevated viaduct with animated silver/red/blue train
 * - Ekana International Cricket Stadium bowl & floodlight towers
 * - Awadhi red-domed institutional building
 * - Modern IT City glass skyscraper skyline
 * - Green SHAHEED PATH & IT CITY overhead highway signboards
 * - Cruising white sedan along the express right lane & swaying trees
 */
export function buildShaheedPathScene(
  textures: ProceduralTextureSet,
  groundY: number,
  plinthW: number,
  plinthD: number
): ShaheedPathAssembly {
  const disposables: Array<{dispose: () => void}> = [];
  const track = <T extends {dispose: () => void}>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const group = new THREE.Group();
  group.name = 'Shaheed Path Elevated Corridor';
  group.visible = false;

  // --- Shared lightweight PBR materials ---
  const grassMat = track(
    new THREE.MeshStandardMaterial({color: 0x4b8744, roughness: 0.92, metalness: 0.0})
  );
  const concreteMat = track(
    new THREE.MeshStandardMaterial({color: 0xb6bcc4, roughness: 0.82, metalness: 0.06})
  );
  const darkConcreteMat = track(
    new THREE.MeshStandardMaterial({color: 0x5c6470, roughness: 0.84, metalness: 0.08})
  );
  const ironMat = track(
    new THREE.MeshStandardMaterial({color: 0x262d38, roughness: 0.44, metalness: 0.7})
  );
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
  const curbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.curbStripe,
      roughness: 0.7,
      metalness: 0.06,
    })
  );
  const sandstoneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdab089,
      roughness: 0.82,
      metalness: 0.04,
    })
  );
  const redDomeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc83f30,
      roughness: 0.48,
      metalness: 0.12,
    })
  );
  const glassTowerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x4f7fa8,
      roughness: 0.22,
      metalness: 0.65,
      emissive: 0x16324f,
      emissiveIntensity: 0.15,
    })
  );
  const glassAccentMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x89bce0,
      roughness: 0.2,
      metalness: 0.7,
      emissive: 0x214c70,
      emissiveIntensity: 0.22,
    })
  );
  const floodGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff8e2,
      emissive: 0xffe49c,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    })
  );

  // --- Base Green Valley Pad ---
  const parkPad = new THREE.Mesh(
    track(new THREE.BoxGeometry(plinthW * 0.96, 0.004, plinthD * 0.94)),
    grassMat
  );
  parkPad.position.set(0, groundY + 0.002, 0);
  parkPad.receiveShadow = true;
  group.add(parkPad);

  // --- Main Shaheed Path Elevated Corridor Deck (aligned with shared ramp!) ---
  const corridorRoad = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.36, 0.006, plinthD * 0.95)),
    roadMat
  );
  corridorRoad.position.set(-0.045, groundY + 0.004, 0);
  corridorRoad.receiveShadow = true;
  group.add(corridorRoad);

  // Yellow & black elevated highway chevron crash barriers
  const railGeo = track(new THREE.BoxGeometry(0.016, 0.019, plinthD * 0.94));
  const leftBarrier = new THREE.Mesh(railGeo, curbMat);
  leftBarrier.position.set(-0.23, groundY + 0.014, 0);
  leftBarrier.castShadow = true;
  const rightBarrier = new THREE.Mesh(railGeo, curbMat);
  rightBarrier.position.set(0.14, groundY + 0.014, 0);
  rightBarrier.castShadow = true;
  group.add(leftBarrier, rightBarrier);

  // Secondary Express Right Slip-Lane Road (echoing the multi-level flyover split)
  const slipRoad = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.15, 0.005, plinthD * 0.94)),
    darkConcreteMat
  );
  slipRoad.position.set(0.24, groundY + 0.004, 0);
  slipRoad.receiveShadow = true;
  group.add(slipRoad);

  const slipLine = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.005, 0.006, plinthD * 0.88)),
    track(new THREE.MeshStandardMaterial({color: 0xf4f4ef, roughness: 0.7}))
  );
  slipLine.position.set(0.24, groundY + 0.005, 0);
  group.add(slipLine);

  // --- Elevated Lucknow Metro Viaduct (Left Side) ---
  const viaductY = groundY + 0.095;
  const viaductDeck = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.068, 0.016, plinthD * 0.94)),
    concreteMat
  );
  viaductDeck.position.set(-0.278, viaductY, 0);
  viaductDeck.castShadow = true;
  viaductDeck.receiveShadow = true;
  group.add(viaductDeck);

  // Viaduct side parapet walls
  const vWallGeo = track(new THREE.BoxGeometry(0.006, 0.014, plinthD * 0.94));
  const vWallL = new THREE.Mesh(vWallGeo, concreteMat);
  vWallL.position.set(-0.31, viaductY + 0.012, 0);
  const vWallR = new THREE.Mesh(vWallGeo, concreteMat);
  vWallR.position.set(-0.246, viaductY + 0.012, 0);
  group.add(vWallL, vWallR);

  // Sleek cylindrical concrete viaduct piers
  const pierGeo = track(new THREE.CylinderGeometry(0.01, 0.013, viaductY - groundY, 10));
  const capGeo = track(new THREE.BoxGeometry(0.06, 0.012, 0.022));
  [-0.2, -0.06, 0.08, 0.21].forEach((pz) => {
    const pier = new THREE.Mesh(pierGeo, darkConcreteMat);
    pier.position.set(-0.278, groundY + (viaductY - groundY) * 0.5, pz);
    pier.castShadow = true;
    const cap = new THREE.Mesh(capGeo, concreteMat);
    cap.position.set(-0.278, viaductY - 0.01, pz);
    group.add(pier, cap);
  });

  // Animated 2-Car Lucknow Metro Train gliding along the viaduct
  const metroTrain = new THREE.Group();
  metroTrain.name = 'Lucknow Metro Train';
  const metroBodyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.metroSide,
      roughness: 0.28,
      metalness: 0.25,
    })
  );
  const metroRoofMat = track(
    new THREE.MeshStandardMaterial({color: 0xcbd2da, roughness: 0.42, metalness: 0.45})
  );
  const metroCabMat = track(
    new THREE.MeshStandardMaterial({color: 0xc82428, roughness: 0.34, metalness: 0.22})
  );
  const carGeo = track(new THREE.BoxGeometry(0.036, 0.03, 0.105));
  const carA = new THREE.Mesh(carGeo, metroBodyMat);
  carA.position.set(0, 0.023, -0.056);
  carA.castShadow = true;
  const carB = new THREE.Mesh(carGeo, metroBodyMat);
  carB.position.set(0, 0.023, 0.056);
  carB.castShadow = true;
  const metroRoof = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.032, 0.005, 0.212)),
    metroRoofMat
  );
  metroRoof.position.set(0, 0.04, 0);
  const metroNoseF = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.034, 0.024, 0.01)),
    metroCabMat
  );
  metroNoseF.position.set(0, 0.021, 0.11);
  const metroNoseB = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.034, 0.024, 0.01)),
    metroCabMat
  );
  metroNoseB.position.set(0, 0.021, -0.11);
  const metroHead = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.02, 0.006, 0.004)),
    floodGlowMat
  );
  metroHead.position.set(0, 0.016, 0.116);
  metroTrain.add(carA, carB, metroRoof, metroNoseF, metroNoseB, metroHead);
  metroTrain.position.set(-0.278, viaductY + 0.008, 0);
  group.add(metroTrain);

  // --- Ekana International Cricket Stadium (Background Left-Center) ---
  const stadium = new THREE.Group();
  stadium.name = 'Ekana Stadium';
  stadium.position.set(-0.155, groundY + 0.006, -0.185);
  stadium.scale.set(1.18, 1, 0.86);

  const bowlOuterMat = track(
    new THREE.MeshStandardMaterial({color: 0xe6e8ec, roughness: 0.45, metalness: 0.24})
  );
  const bowlOuter = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.09, 0.078, 0.044, 24, 1, true)),
    bowlOuterMat
  );
  bowlOuter.position.y = 0.022;
  bowlOuter.castShadow = true;
  const bowlRim = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.088, 0.008, 8, 28)),
    track(new THREE.MeshStandardMaterial({color: 0x3b6ea5, roughness: 0.42, metalness: 0.35}))
  );
  bowlRim.rotation.x = Math.PI / 2;
  bowlRim.position.y = 0.044;
  const pitch = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.074, 0.074, 0.006, 20)),
    track(new THREE.MeshStandardMaterial({color: 0x3b9a47, roughness: 0.88}))
  );
  pitch.position.y = 0.006;
  const strip = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.012, 0.008, 0.036)),
    track(new THREE.MeshStandardMaterial({color: 0xd8c39a, roughness: 0.9}))
  );
  strip.position.y = 0.007;
  stadium.add(bowlOuter, bowlRim, pitch, strip);

  // 4 slender Ekana stadium floodlight masts
  const mastGeo = track(new THREE.CylinderGeometry(0.0022, 0.0032, 0.098, 6));
  const lampHeadGeo = track(new THREE.BoxGeometry(0.018, 0.009, 0.005));
  [
    [-0.075, -0.055],
    [0.075, -0.055],
    [-0.075, 0.055],
    [0.075, 0.055],
  ].forEach(([fx, fz]) => {
    const mast = new THREE.Mesh(mastGeo, ironMat);
    mast.position.set(fx, 0.049, fz);
    const head = new THREE.Mesh(lampHeadGeo, floodGlowMat);
    head.position.set(fx, 0.098, fz);
    head.lookAt(0, 0.02, 0);
    stadium.add(mast, head);
  });
  group.add(stadium);

  // --- Awadhi Red-Domed Institutional Complex (Center-Back) ---
  const civic = new THREE.Group();
  civic.name = 'Awadhi Civic Complex';
  civic.position.set(0.035, groundY + 0.006, -0.185);
  const civicBase = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.145, 0.046, 0.078)),
    sandstoneMat
  );
  civicBase.position.y = 0.023;
  civicBase.castShadow = true;
  civicBase.receiveShadow = true;
  const civicWing = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.082, 0.06, 0.056)),
    sandstoneMat
  );
  civicWing.position.y = 0.03;
  civicWing.castShadow = true;
  civic.add(civicBase, civicWing);

  const domeGeo = track(new THREE.SphereGeometry(0.013, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2));
  const mainDome = new THREE.Mesh(domeGeo, redDomeMat);
  mainDome.scale.set(1.5, 1.35, 1.5);
  mainDome.position.set(0, 0.06, 0);
  civic.add(mainDome);

  [
    [-0.062, -0.028],
    [0.062, -0.028],
    [-0.062, 0.028],
    [0.062, 0.028],
  ].forEach(([dx, dz]) => {
    const turret = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.01, 0.011, 0.056, 8)),
      sandstoneMat
    );
    turret.position.set(dx, 0.028, dz);
    const dome = new THREE.Mesh(domeGeo, redDomeMat);
    dome.scale.set(0.86, 1.05, 0.86);
    dome.position.set(dx, 0.056, dz);
    civic.add(turret, dome);
  });
  group.add(civic);

  // --- IT City Glass Skyscraper Skyline (Right-Back) ---
  const skyline = new THREE.Group();
  skyline.name = 'IT City Skyline';
  skyline.position.set(0.228, groundY + 0.006, -0.185);
  const towers: Array<[number, number, number, number, number, boolean]> = [
    [-0.05, -0.01, 0.042, 0.145, 0.04, false],
    [0.005, -0.022, 0.052, 0.195, 0.048, true],
    [0.058, -0.008, 0.042, 0.162, 0.042, false],
    [0.032, 0.026, 0.038, 0.112, 0.034, true],
    [-0.024, 0.028, 0.034, 0.095, 0.032, false],
  ];
  towers.forEach(([tx, tz, tw, th, td, accent]) => {
    const mesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(tw, th, td)),
      accent ? glassAccentMat : glassTowerMat
    );
    mesh.position.set(tx, th * 0.5, tz);
    mesh.castShadow = true;
    const crown = new THREE.Mesh(
      track(new THREE.BoxGeometry(tw * 0.72, 0.012, td * 0.72)),
      concreteMat
    );
    crown.position.set(tx, th + 0.006, tz);
    skyline.add(mesh, crown);
  });
  group.add(skyline);

  // --- Overhead Green Highway Signage: SHAHEED PATH & IT CITY ---
  const leftSignPole = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.004, 0.005, 0.145, 8)),
    ironMat
  );
  leftSignPole.position.set(-0.222, groundY + 0.072, 0.01);
  const leftSignPanel = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.118, 0.056, 0.005)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.shaheedSign,
        roughness: 0.42,
        metalness: 0.12,
      })
    )
  );
  leftSignPanel.position.set(-0.175, groundY + 0.132, 0.01);
  leftSignPanel.castShadow = true;
  group.add(leftSignPole, leftSignPanel);

  const rightSignPole = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.004, 0.005, 0.13, 8)),
    ironMat
  );
  rightSignPole.position.set(0.175, groundY + 0.065, -0.02);
  const rightSignPanel = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.088, 0.042, 0.005)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.itCitySign,
        roughness: 0.42,
        metalness: 0.12,
      })
    )
  );
  rightSignPanel.position.set(0.145, groundY + 0.118, -0.02);
  rightSignPanel.castShadow = true;
  group.add(rightSignPole, rightSignPanel);

  // --- Cruising Express-Lane White Sedan (Right Lane) ---
  const sedan = new THREE.Group();
  const sedanBodyMat = track(
    new THREE.MeshStandardMaterial({color: 0xf1f4f8, roughness: 0.3, metalness: 0.18})
  );
  const sedanGlassMat = track(
    new THREE.MeshStandardMaterial({color: 0x1d2b3b, roughness: 0.16, metalness: 0.4})
  );
  const sBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.016, 0.082)), sedanBodyMat);
  sBase.position.y = 0.014;
  sBase.castShadow = true;
  const sCab = new THREE.Mesh(track(new THREE.BoxGeometry(0.036, 0.015, 0.046)), sedanGlassMat);
  sCab.position.set(0, 0.028, 0.004);
  const sRoof = new THREE.Mesh(track(new THREE.BoxGeometry(0.034, 0.004, 0.038)), sedanBodyMat);
  sRoof.position.set(0, 0.036, 0.004);
  const sTail = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.032, 0.005, 0.004)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0xe02828,
        emissive: 0xff2626,
        emissiveIntensity: 0.9,
      })
    )
  );
  sTail.position.set(0, 0.016, 0.042);
  sedan.add(sBase, sCab, sRoof, sTail);
  sedan.position.set(0.24, groundY + 0.007, 0.05);
  group.add(sedan);

  // --- Corridor Trees ---
  const trunkMat = track(new THREE.MeshStandardMaterial({color: 0x5c3f29, roughness: 0.94}));
  const leafMat = track(new THREE.MeshStandardMaterial({color: 0x35823b, roughness: 0.85}));
  const tGeo = track(new THREE.CylinderGeometry(0.006, 0.009, 0.06, 7));
  const cGeo = track(new THREE.IcosahedronGeometry(0.026, 1));
  const trees: Array<{crown: THREE.Mesh; phase: number}> = [];
  (
    [
      [-0.315, 0.16],
      [-0.31, -0.09],
      [0.315, 0.14],
      [0.315, -0.05],
    ] as Array<[number, number]>
  ).forEach(([tx, tz], i) => {
    const trunk = new THREE.Mesh(tGeo, trunkMat);
    trunk.position.set(tx, groundY + 0.032, tz);
    const crown = new THREE.Mesh(cGeo, leafMat);
    crown.position.set(tx, groundY + 0.068, tz);
    crown.castShadow = true;
    group.add(trunk, crown);
    trees.push({crown, phase: i * 1.3});
  });

  return {
    group,
    update(elapsedS, lampGlowFactor) {
      const m = evaluateMetroMotion(elapsedS);
      metroTrain.position.z = m.z;

      const sedanPhase = (elapsedS * 0.22 + 0.35) % 1;
      sedan.position.z = 0.2 - sedanPhase * 0.36;

      for (const t of trees) {
        t.crown.rotation.z = Math.sin(elapsedS * 1.2 + t.phase) * 0.03;
      }

      // Floodlights & IT City towers glow softly in dim rooms
      floodGlowMat.emissiveIntensity = 0.35 + lampGlowFactor * 2.1;
      glassTowerMat.emissiveIntensity = 0.12 + lampGlowFactor * 0.65;
      glassAccentMat.emissiveIntensity = 0.18 + lampGlowFactor * 0.8;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
