import * as THREE from 'three';

export interface ProceduralTextureSet {
  ambulanceSide: THREE.CanvasTexture;
  ambulanceRear: THREE.CanvasTexture;
  ambulanceFront: THREE.CanvasTexture;
  rampHazard: THREE.CanvasTexture;
  roadAsphalt: THREE.CanvasTexture;
  curbStripe: THREE.CanvasTexture;
  sandstoneColor: THREE.CanvasTexture;
  signBoard: THREE.CanvasTexture;
  shaheedSign: THREE.CanvasTexture;
  itCitySign: THREE.CanvasTexture;
  metroSide: THREE.CanvasTexture;
  plaque: THREE.CanvasTexture;
  waterColor: THREE.CanvasTexture;
  smokePuff: THREE.CanvasTexture;
  glowOrb: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor: boolean,
  repeat?: [number, number]
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.needsUpdate = true;
  return tex;
}

function drawStarOfLife(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color = '#1254b8'
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    const w = radius * 0.44;
    ctx.fillRect(-w / 2, -radius, w, radius * 2);
    ctx.restore();
  }
  // Minimal white staff motif
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-radius * 0.06, -radius * 0.65, radius * 0.12, radius * 1.3);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.5, radius * 0.07);
  ctx.beginPath();
  ctx.arc(0, -radius * 0.25, radius * 0.18, 0.3, Math.PI * 1.5);
  ctx.stroke();
  ctx.restore();
}

function buildAmbulanceSideTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 512);

  // Pearl white base coat
  ctx.fillStyle = '#f6f7f9';
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle vertical body gradient for realism
  const grad = ctx.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, 'rgba(255,255,255,0.22)');
  grad.addColorStop(0.55, 'rgba(220,226,235,0.0)');
  grad.addColorStop(1, 'rgba(180,188,200,0.22)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);

  // Top red hairline stripe
  ctx.fillStyle = '#cf2420';
  ctx.fillRect(0, 34, c.width, 16);

  // Bold mid-lower red wrap band
  ctx.fillStyle = '#d62420';
  ctx.fillRect(0, 352, c.width, 46);
  ctx.fillRect(0, 444, c.width, 68);

  // Royal blue KGMU TRAUMA band
  ctx.fillStyle = '#1854a8';
  ctx.fillRect(0, 398, c.width, 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('KGMU TRAUMA  ·  LUCKNOW', 490, 422);

  // Iconic yellow & red checkered emergency band across upper side
  const tileW = 44;
  const bandY = 278;
  const bandH = 38;
  for (let x = 0; x < c.width; x += tileW) {
    const idx = Math.floor(x / tileW);
    ctx.fillStyle = idx % 2 === 0 ? '#f6c81e' : '#d62420';
    ctx.fillRect(x, bandY, tileW, bandH / 2);
    ctx.fillStyle = idx % 2 === 0 ? '#d62420' : '#f6c81e';
    ctx.fillRect(x, bandY + bandH / 2, tileW, bandH / 2);
  }

  // Bold AMBULANCE lettering below window line
  ctx.fillStyle = '#cf2420';
  ctx.font = '900 72px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('AMBULANCE', 110, 240);

  // Big 108 badge on left rear
  ctx.fillStyle = '#1a202c';
  ctx.font = '900 94px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('108', 655, 224);

  // Hindi subtitle
  ctx.fillStyle = '#cf2420';
  ctx.font = 'bold 34px "Noto Sans Devanagari", "Segoe UI", Arial, sans-serif';
  ctx.fillText('एम्बुलेंस', 688, 336);

  // Blue Star of Life emblem
  drawStarOfLife(ctx, 900, 200, 56, '#1455b8');

  // Subtle side door seams & body vents
  ctx.strokeStyle = 'rgba(40,48,60,0.28)';
  ctx.lineWidth = 4;
  ctx.strokeRect(210, 80, 4, 380);
  ctx.strokeRect(590, 80, 4, 380);
  ctx.fillStyle = '#22262e';
  ctx.fillRect(235, 260, 42, 12);
  ctx.fillRect(540, 260, 42, 12);

  // Dark red stripe accent near wheel arches
  ctx.fillStyle = '#1f2329';
  ctx.fillRect(102, 470, 80, 12);
  ctx.fillRect(838, 470, 80, 12);

  return finalizeTexture(c, anisotropy, true);
}

function buildAmbulanceRearTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#f5f6f8';
  ctx.fillRect(0, 0, 512, 512);

  // Door split line
  ctx.fillStyle = '#1f242c';
  ctx.fillRect(253, 30, 6, 450);

  // Top & lower red strips
  ctx.fillStyle = '#d62420';
  ctx.fillRect(0, 28, 512, 22);
  ctx.fillRect(0, 390, 512, 52);

  // Yellow/red chevron safety bar
  const tile = 32;
  for (let x = 0; x < 512; x += tile) {
    ctx.fillStyle = (x / tile) % 2 === 0 ? '#f6c81e' : '#d62420';
    ctx.fillRect(x, 344, tile, 28);
  }

  // Blue strip + AMBULANCE
  ctx.fillStyle = '#1854a8';
  ctx.fillRect(0, 442, 512, 28);
  ctx.fillStyle = '#d62420';
  ctx.font = '900 50px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('AMBULANCE', 256, 305);

  // 108 number
  ctx.fillStyle = '#1b2029';
  ctx.font = '900 58px "Segoe UI", Arial, sans-serif';
  ctx.fillText('108', 120, 418);

  // Plate UP 32 G 0108
  ctx.fillStyle = '#f8d23a';
  ctx.fillRect(300, 404, 152, 32);
  ctx.strokeStyle = '#1e1e1e';
  ctx.lineWidth = 3;
  ctx.strokeRect(300, 404, 152, 32);
  ctx.fillStyle = '#141414';
  ctx.font = 'bold 18px "Segoe UI", monospace';
  ctx.fillText('UP32 G 0108', 376, 421);

  return finalizeTexture(c, anisotropy, true);
}

function buildAmbulanceFrontTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#f6f7f9';
  ctx.fillRect(0, 0, 512, 256);

  // Red hood stripe + mirrored AMBULANCE
  ctx.fillStyle = '#d62420';
  ctx.fillRect(0, 178, 512, 42);
  ctx.save();
  ctx.translate(256, 108);
  ctx.scale(-1, 1);
  ctx.fillStyle = '#d62420';
  ctx.font = '900 62px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('AMBULANCE', 0, 0);
  ctx.restore();

  // Blue strip
  ctx.fillStyle = '#1854a8';
  ctx.fillRect(0, 220, 512, 36);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('108 EMERGENCY  ·  KGMU', 256, 240);

  return finalizeTexture(c, anisotropy, true);
}

function buildRampHazardTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#f2b714';
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = '#1c1d20';
  const stripeW = 48;
  for (let i = -512; i < 1024; i += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + stripeW, 0);
    ctx.lineTo(i + stripeW - 512, 512);
    ctx.lineTo(i - 512, 512);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle scuff marks for realism
  ctx.strokeStyle = 'rgba(255,245,200,0.16)';
  ctx.lineWidth = 6;
  for (let k = 0; k < 14; k++) {
    const x = 40 + ((k * 37) % 430);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (k % 2 ? 12 : -8), 512);
    ctx.stroke();
  }

  // Steel-edged top border strip
  ctx.fillStyle = 'rgba(30,30,32,0.55)';
  ctx.fillRect(0, 0, 512, 18);
  ctx.fillRect(0, 494, 512, 18);

  return finalizeTexture(c, anisotropy, true);
}

function buildRoadAsphaltTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 1024);

  ctx.fillStyle = '#3c4048';
  ctx.fillRect(0, 0, 512, 1024);

  // Aggregate mineral speckle
  for (let i = 0; i < 6500; i++) {
    const x = (i * 197 + (i % 7) * 29) % 512;
    const y = (i * 353 + (i % 13) * 17) % 1024;
    const v = 45 + (i % 38);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Tire wear lanes
  const laneGrad = ctx.createLinearGradient(0, 0, 512, 0);
  laneGrad.addColorStop(0.0, 'rgba(0,0,0,0.12)');
  laneGrad.addColorStop(0.25, 'rgba(20,22,26,0.18)');
  laneGrad.addColorStop(0.5, 'rgba(255,255,255,0.03)');
  laneGrad.addColorStop(0.75, 'rgba(20,22,26,0.18)');
  laneGrad.addColorStop(1.0, 'rgba(0,0,0,0.12)');
  ctx.fillStyle = laneGrad;
  ctx.fillRect(0, 0, 512, 1024);

  // Edge solid white markings
  ctx.fillStyle = 'rgba(242,242,238,0.88)';
  ctx.fillRect(22, 0, 12, 1024);
  ctx.fillRect(478, 0, 12, 1024);

  // Dashed lane divider
  ctx.fillStyle = 'rgba(245,210,80,0.92)';
  for (let y = 30; y < 1024; y += 116) {
    ctx.fillRect(250, y, 12, 68);
  }

  // Forward white road arrows
  ctx.fillStyle = 'rgba(245,245,240,0.84)';
  const drawArrow = (cx: number, cy: number) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 58);
    ctx.lineTo(cx + 30, cy - 10);
    ctx.lineTo(cx + 12, cy - 10);
    ctx.lineTo(cx + 12, cy + 52);
    ctx.lineTo(cx - 12, cy + 52);
    ctx.lineTo(cx - 12, cy - 10);
    ctx.lineTo(cx - 30, cy - 10);
    ctx.closePath();
    ctx.fill();
  };
  drawArrow(135, 320);
  drawArrow(375, 760);

  return finalizeTexture(c, anisotropy, true);
}

function buildCurbStripeTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 64);
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#f2ba18' : '#1e2024';
    ctx.fillRect(i * 64, 0, 64, 64);
  }
  return finalizeTexture(c, anisotropy, true, [4, 1]);
}

function buildSandstoneTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);

  // Warm Lucknow Awadhi sandstone ochre (rich saturation avoids daylight washout)
  ctx.fillStyle = '#b97c46';
  ctx.fillRect(0, 0, 512, 512);

  // Masonry courses
  const rows = 16;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const offset = r % 2 === 0 ? 0 : 40;
    for (let x = -offset; x < 512; x += 80) {
      const shade = ((r * 17 + x * 3) % 28) - 14;
      const rr = Math.min(255, Math.max(0, 186 + shade));
      const gg = Math.min(255, Math.max(0, 126 + shade * 0.85));
      const bb = Math.min(255, Math.max(0, 72 + shade * 0.7));
      ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
      ctx.fillRect(x + 2, y + 2, 76, rowH - 4);
    }
  }

  // Carved subtle weathering speckles
  for (let i = 0; i < 1500; i++) {
    const x = (i * 131) % 512;
    const y = (i * 257) % 512;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(244,204,158,0.16)' : 'rgba(84,48,22,0.22)';
    ctx.fillRect(x, y, 3, 2);
  }

  return finalizeTexture(c, anisotropy, true, [2, 2]);
}

function buildHighwaySignTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#0f6b48';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, 488, 232);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('RUMI DARWAZA', 42, 86);
  ctx.fillText('↑', 436, 84);

  ctx.fillRect(36, 128, 440, 4);

  ctx.font = 'bold 40px "Segoe UI", Arial, sans-serif';
  ctx.fillText('HAZRATGANJ', 42, 180);
  ctx.fillText('→', 434, 178);

  return finalizeTexture(c, anisotropy, true);
}

function buildShaheedSignTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#0f6b48';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, 488, 232);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('SHAHEED PATH', 38, 86);
  ctx.fillText('↑', 436, 84);

  ctx.fillRect(34, 128, 444, 4);

  ctx.font = 'bold 31px "Segoe UI", Arial, sans-serif';
  ctx.fillText('EKANA STADIUM · METRO', 38, 182);

  return finalizeTexture(c, anisotropy, true);
}

function buildItCitySignTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#0f6b48';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 240, 112);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 38px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('IT CITY  ↑', 128, 66);
  return finalizeTexture(c, anisotropy, true);
}

function buildMetroSideTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#e8edf2';
  ctx.fillRect(0, 0, 512, 128);

  // Lucknow Metro signature crimson & blue stripe bands
  ctx.fillStyle = '#c82428';
  ctx.fillRect(0, 84, 512, 16);
  ctx.fillStyle = '#1b5eb8';
  ctx.fillRect(0, 100, 512, 20);
  ctx.fillStyle = '#8b96a3';
  ctx.fillRect(0, 120, 512, 8);

  // Panoramic coach windows & doors
  for (let i = 0; i < 6; i++) {
    const x = 22 + i * 80;
    ctx.fillStyle = '#1c2b3d';
    ctx.fillRect(x, 22, 54, 48);
    ctx.fillStyle = 'rgba(135, 198, 255, 0.24)';
    ctx.fillRect(x + 4, 26, 20, 40);
  }
  ctx.strokeStyle = '#a0abb8';
  ctx.lineWidth = 3;
  ctx.strokeRect(166, 14, 34, 106);
  ctx.strokeRect(326, 14, 34, 106);

  return finalizeTexture(c, anisotropy, true);
}

function buildPlaqueTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#1d222b';
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = '#d4a84f';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#f2d282';
  ctx.font = 'bold 28px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('AMBULANCE RUSH 3D  ·  LUCKNOW 108', 256, 64);

  return finalizeTexture(c, anisotropy, true);
}

function buildWaterTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);

  // Horizontal gradient from river bank shallows to mid-stream deep Gomti blue
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, '#145f9c');
  grad.addColorStop(0.55, '#1e82c4');
  grad.addColorStop(1.0, '#3ab0de');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Tileable wavy current bands
  for (let i = 0; i < 28; i++) {
    const y = (i / 28) * 256;
    ctx.strokeStyle =
      i % 3 === 0 ? 'rgba(218, 244, 255, 0.34)' : 'rgba(130, 212, 248, 0.2)';
    ctx.lineWidth = i % 4 === 0 ? 4 : 2;
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const waveY = y + Math.sin((x / 256) * Math.PI * 4 + i * 0.9) * 5;
      if (x === 0) ctx.moveTo(x, waveY);
      else ctx.lineTo(x, waveY);
    }
    ctx.stroke();
  }

  // Soft sunlit water sparkles
  for (let i = 0; i < 90; i++) {
    const x = (i * 73 + 19) % 256;
    const y = (i * 137 + 41) % 256;
    const r = 1.5 + (i % 3) * 1.1;
    ctx.fillStyle = 'rgba(240, 252, 255, 0.35)';
    ctx.beginPath();
    ctx.ellipse(x, y, r * 2.2, r * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(c, anisotropy, true, [1, 2]);
}

function buildSmokePuffTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, 'rgba(245,240,232,0.85)');
  g.addColorStop(0.55, 'rgba(220,215,208,0.42)');
  g.addColorStop(1, 'rgba(200,196,192,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return finalizeTexture(c, anisotropy, true);
}

function buildGlowOrbTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.32, 'rgba(255,245,210,0.85)');
  g.addColorStop(0.7, 'rgba(255,200,120,0.28)');
  g.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return finalizeTexture(c, anisotropy, true);
}

function buildContactShadowTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 22, 128, 128, 124);
  g.addColorStop(0, 'rgba(10,12,18,0.58)');
  g.addColorStop(0.58, 'rgba(10,12,18,0.22)');
  g.addColorStop(1, 'rgba(10,12,18,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return finalizeTexture(c, anisotropy, true);
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const set: ProceduralTextureSet = {
    ambulanceSide: buildAmbulanceSideTexture(maxAnisotropy),
    ambulanceRear: buildAmbulanceRearTexture(maxAnisotropy),
    ambulanceFront: buildAmbulanceFrontTexture(maxAnisotropy),
    rampHazard: buildRampHazardTexture(maxAnisotropy),
    roadAsphalt: buildRoadAsphaltTexture(maxAnisotropy),
    curbStripe: buildCurbStripeTexture(maxAnisotropy),
    sandstoneColor: buildSandstoneTexture(maxAnisotropy),
    signBoard: buildHighwaySignTexture(maxAnisotropy),
    shaheedSign: buildShaheedSignTexture(maxAnisotropy),
    itCitySign: buildItCitySignTexture(maxAnisotropy),
    metroSide: buildMetroSideTexture(maxAnisotropy),
    plaque: buildPlaqueTexture(maxAnisotropy),
    waterColor: buildWaterTexture(maxAnisotropy),
    smokePuff: buildSmokePuffTexture(maxAnisotropy),
    glowOrb: buildGlowOrbTexture(maxAnisotropy),
    contactShadow: buildContactShadowTexture(maxAnisotropy),
    dispose() {
      this.ambulanceSide.dispose();
      this.ambulanceRear.dispose();
      this.ambulanceFront.dispose();
      this.rampHazard.dispose();
      this.roadAsphalt.dispose();
      this.curbStripe.dispose();
      this.sandstoneColor.dispose();
      this.signBoard.dispose();
      this.shaheedSign.dispose();
      this.itCitySign.dispose();
      this.metroSide.dispose();
      this.plaque.dispose();
      this.waterColor.dispose();
      this.smokePuff.dispose();
      this.glowOrb.dispose();
      this.contactShadow.dispose();
    },
  };
  return set;
}
