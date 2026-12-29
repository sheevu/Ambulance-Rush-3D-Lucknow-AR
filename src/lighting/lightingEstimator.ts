import * as THREE from 'three';
import * as xb from 'xrblocks';
import {
  LIGHTING_PRESETS,
  type LightingEstimateInput,
  type LightingPresetId,
  type LightingRigTargets,
  computeDampingAlpha,
  computeLightingRigTargets,
  directionFromAngles,
  scaleEstimateByRoomBrightness,
} from './lightingMath';

export interface LightingTelemetry {
  preset: LightingPresetId;
  source: 'live-xr' | 'simulated-preset';
  roomCondition: LightingRigTargets['roomCondition'];
  ambientPercent: number;
  shadowSoftness: number;
  shadowOpacity: number;
  lampGlowFactor: number;
}

/**
 * Lightweight real-time AR lighting and soft-shadow estimator.
 * Reads live WebXR `light-estimation` data from `xb.core.lighting` when running
 * on supported mobile AR / headset devices, and smoothly falls back to
 * selectable room-lighting presets on desktop / unsupported browsers.
 * Avoids PMREMGenerator cubemap baking so mobile AR and preview iframes stay
 * fast and immune to WebGL context loss.
 */
export class RealtimeLightingEstimator {
  readonly keyLight = new THREE.DirectionalLight(0xfff5e0, 2.0);
  readonly hemiLight = new THREE.HemisphereLight(0xc2dcff, 0x765c48, 0.95);
  readonly fillLight = new THREE.DirectionalLight(0xaed0ff, 0.42);
  readonly group = new THREE.Group();

  private currentPreset: LightingPresetId = 'auto';
  private roomBrightness = 1.0;
  private azimuthOffsetDeg = 0;
  private hasLiveXrEstimate = false;

  // Smoothed runtime state (avoids abrupt pops when room light changes)
  private currentTargets: LightingRigTargets;
  private smoothedKeyPos = new THREE.Vector3(0.9, 1.4, 0.9);
  private smoothedKeyColor = new THREE.Color(0xfff5e0);
  private smoothedSkyColor = new THREE.Color(0xc2dcff);
  private smoothedGroundColor = new THREE.Color(0x765c48);
  private targetVec = new THREE.Vector3();
  private targetColor = new THREE.Color();
  private anchorPos = new THREE.Vector3();
  private readonly shadowDistance = 1.85;
  private readonly isSoftwareGl: boolean;
  private readonly isMobile: boolean;

  constructor(isSoftwareGl: boolean, isMobile = false) {
    this.isSoftwareGl = isSoftwareGl;
    this.isMobile = isMobile;
    this.group.name = 'Estimated Lighting Rig';

    const initialInput: LightingEstimateInput = {
      ambientRgb: LIGHTING_PRESETS.daylight.ambientRgb,
      keyColor: LIGHTING_PRESETS.daylight.keyColor,
      keyIntensity: LIGHTING_PRESETS.daylight.keyIntensity,
      keyDirection: directionFromAngles(
        LIGHTING_PRESETS.daylight.azimuthDeg,
        LIGHTING_PRESETS.daylight.elevationDeg
      ),
      source: 'simulated-preset',
    };
    this.currentTargets = computeLightingRigTargets(initialInput);

    // Desktop uses a single tight 512x512 PCFShadowMap.
    // Mobile skips the offscreen DepthTexture render target to prevent Android
    // WebGL2 driver crashes / context loss, using dynamic directional soft
    // contact shadows driven by the exact same light-estimation math.
    this.keyLight.castShadow = !this.isMobile;
    if (!this.isMobile) {
      const shadowSize = this.isSoftwareGl ? 256 : 512;
      this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
      this.keyLight.shadow.camera.near = 0.25;
      this.keyLight.shadow.camera.far = 4.8;
      const frustum = 0.62;
      this.keyLight.shadow.camera.left = -frustum;
      this.keyLight.shadow.camera.right = frustum;
      this.keyLight.shadow.camera.top = frustum;
      this.keyLight.shadow.camera.bottom = -frustum;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.015;
      this.keyLight.shadow.radius = this.currentTargets.shadowRadius;
    }

    this.fillLight.position.set(-1.1, 0.75, -0.85);
    this.fillLight.visible = !this.isMobile;
    this.group.add(this.hemiLight, this.keyLight, this.keyLight.target, this.fillLight);
  }

  init(scene: THREE.Scene, renderer: THREE.WebGLRenderer): void {
    scene.add(this.group);

    renderer.shadowMap.enabled = !this.isMobile;
    if (!this.isMobile) {
      renderer.shadowMap.type = THREE.PCFShadowMap;
    }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
  }

  setPreset(preset: LightingPresetId): void {
    this.currentPreset = preset;
  }

  getPreset(): LightingPresetId {
    return this.currentPreset;
  }

  setRoomBrightness(multiplier: number): void {
    this.roomBrightness = Math.max(0.15, Math.min(1.6, multiplier));
  }

  getRoomBrightness(): number {
    return this.roomBrightness;
  }

  setAzimuthOffset(deg: number): void {
    this.azimuthOffsetDeg = deg;
  }

  getAzimuthOffset(): number {
    return this.azimuthOffsetDeg;
  }

  getTelemetry(): LightingTelemetry {
    return {
      preset: this.currentPreset,
      source:
        this.currentTargets.ambientLuminance > 0 &&
        this.hasLiveXrEstimate &&
        this.currentPreset === 'auto'
          ? 'live-xr'
          : 'simulated-preset',
      roomCondition: this.currentTargets.roomCondition,
      ambientPercent: Math.round(
        Math.min(200, (this.currentTargets.ambientLuminance / 0.42) * 100)
      ),
      shadowSoftness: Number(this.currentTargets.shadowRadius.toFixed(1)),
      shadowOpacity: Number(this.currentTargets.shadowOpacity.toFixed(2)),
      lampGlowFactor: this.currentTargets.lampGlowFactor,
    };
  }

  update(
    dt: number,
    dioramaWorldPos: THREE.Vector3,
    _scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    onShadowState: (
      opacity: number,
      radius: number,
      keyDirection: {x: number; y: number; z: number}
    ) => void
  ): LightingRigTargets {
    const estimate = this.readCurrentEstimate();
    const scaled = scaleEstimateByRoomBrightness(estimate, this.roomBrightness);
    const desired = computeLightingRigTargets(scaled);

    const alpha = computeDampingAlpha(6.5, dt);

    this.currentTargets = {
      ...desired,
      shadowRadius: THREE.MathUtils.lerp(
        this.currentTargets.shadowRadius,
        desired.shadowRadius,
        alpha
      ),
      shadowOpacity: THREE.MathUtils.lerp(
        this.currentTargets.shadowOpacity,
        desired.shadowOpacity,
        alpha
      ),
      keyIntensity: THREE.MathUtils.lerp(
        this.currentTargets.keyIntensity,
        desired.keyIntensity,
        alpha
      ),
      hemiIntensity: THREE.MathUtils.lerp(
        this.currentTargets.hemiIntensity,
        desired.hemiIntensity,
        alpha
      ),
      envIntensity: THREE.MathUtils.lerp(
        this.currentTargets.envIntensity,
        desired.envIntensity,
        alpha
      ),
      lampGlowFactor: THREE.MathUtils.lerp(
        this.currentTargets.lampGlowFactor,
        desired.lampGlowFactor,
        alpha
      ),
      exposure: THREE.MathUtils.lerp(
        this.currentTargets.exposure,
        desired.exposure,
        alpha
      ),
    };

    // Position light relative to anchored diorama so soft shadows stay tight
    this.anchorPos.copy(dioramaWorldPos);
    this.targetVec
      .set(desired.keyDirection.x, desired.keyDirection.y, desired.keyDirection.z)
      .multiplyScalar(this.shadowDistance)
      .add(this.anchorPos);
    this.smoothedKeyPos.lerp(this.targetVec, alpha);

    this.keyLight.position.copy(this.smoothedKeyPos);
    this.keyLight.target.position.copy(this.anchorPos);
    this.keyLight.target.updateMatrixWorld();

    this.targetColor.setRGB(desired.keyColor.r, desired.keyColor.g, desired.keyColor.b);
    this.smoothedKeyColor.lerp(this.targetColor, alpha);
    this.keyLight.color.copy(this.smoothedKeyColor);
    this.keyLight.intensity = this.currentTargets.keyIntensity * 1.15;
    this.keyLight.shadow.radius = this.currentTargets.shadowRadius;

    this.targetColor.setRGB(
      desired.hemiSkyColor.r,
      desired.hemiSkyColor.g,
      desired.hemiSkyColor.b
    );
    this.smoothedSkyColor.lerp(this.targetColor, alpha);
    this.hemiLight.color.copy(this.smoothedSkyColor);

    this.targetColor.setRGB(
      desired.hemiGroundColor.r,
      desired.hemiGroundColor.g,
      desired.hemiGroundColor.b
    );
    this.smoothedGroundColor.lerp(this.targetColor, alpha);
    this.hemiLight.groundColor.copy(this.smoothedGroundColor);
    // Slightly fuller hemisphere + fill compensates smoothly for skipping PMREM bake
    this.hemiLight.intensity = this.currentTargets.hemiIntensity * (this.isMobile ? 1.56 : 1.38);
    if (!this.isMobile) {
      this.fillLight.intensity = 0.24 + this.currentTargets.ambientLuminance * 0.48;
    }

    renderer.toneMappingExposure = this.currentTargets.exposure;
    onShadowState(
      this.currentTargets.shadowOpacity,
      this.currentTargets.shadowRadius,
      desired.keyDirection
    );

    return this.currentTargets;
  }

  private readCurrentEstimate(): LightingEstimateInput {
    if (
      this.currentPreset === 'auto' &&
      xb.core.lighting &&
      !xb.core.lighting.simulatorRunning
    ) {
      const xrAmb = xb.core.lighting.ambientLight;
      const xrDir = xb.core.lighting.dirLight;
      const lum = xrAmb.x + xrAmb.y + xrAmb.z;
      if (Number.isFinite(lum) && lum > 0.01 && xrDir.intensity > 0.01) {
        this.hasLiveXrEstimate = true;
        const len = xrDir.position.length() || 1;
        return {
          ambientRgb: {
            r: Math.max(0.05, xrAmb.x),
            g: Math.max(0.05, xrAmb.y),
            b: Math.max(0.05, xrAmb.z),
          },
          keyColor: {
            r: xrDir.color.r,
            g: xrDir.color.g,
            b: xrDir.color.b,
          },
          keyIntensity: xrDir.intensity,
          keyDirection: this.applyAzimuthOffset({
            x: xrDir.position.x / len,
            y: xrDir.position.y / len,
            z: xrDir.position.z / len,
          }),
          source: 'live-xr',
        };
      }
    }

    this.hasLiveXrEstimate = false;
    const presetKey = this.currentPreset === 'auto' ? 'daylight' : this.currentPreset;
    const p = LIGHTING_PRESETS[presetKey];
    return {
      ambientRgb: p.ambientRgb,
      keyColor: p.keyColor,
      keyIntensity: p.keyIntensity,
      keyDirection: directionFromAngles(p.azimuthDeg + this.azimuthOffsetDeg, p.elevationDeg),
      source: 'simulated-preset',
    };
  }

  private applyAzimuthOffset(dir: {x: number; y: number; z: number}): {
    x: number;
    y: number;
    z: number;
  } {
    if (Math.abs(this.azimuthOffsetDeg) < 0.01) return dir;
    const rad = (this.azimuthOffsetDeg * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    return {
      x: dir.x * c - dir.z * s,
      y: dir.y,
      z: dir.x * s + dir.z * c,
    };
  }

  get softwareGl(): boolean {
    return this.isSoftwareGl;
  }

  dispose(): void {
    this.group.removeFromParent();
  }
}
