import * as THREE from 'three';
import * as xb from 'xrblocks';
import {buildAmbulance108, type AmbulanceAssembly} from './scene/ambulance';
import {
  buildLucknowEnvironment,
  type EnvironmentAssembly,
} from './scene/environment';
import {
  createProceduralTextures,
  type ProceduralTextureSet,
} from './scene/textures';
import {DioramaSpatialAudio} from './scene/audio';
import {RealtimeLightingEstimator} from './lighting/lightingEstimator';
import type {LightingPresetId} from './lighting/lightingMath';
import {createControlDock, type ControlDockHandle} from './ui/controlDock';
import {
  type LucknowLocationId,
  evaluateCinematicOrbit,
} from './scene/dioramaLogic';
import {
  installPlaneDetectorGuard,
  type PlaneDetectorGuardHandle,
  type PlaneDetectorLike,
} from './scene/planeDetectorGuard';
import {
  CHARGE_FILL_RATE_PER_S,
  STUNT_COMBO_WINDOW_S,
  StuntGameEngine,
} from './scene/stuntGame';
import {STUNT_JUMP_DURATION_S} from './scene/dioramaLogic';
import {
  buildSurfaceReticle,
  type SurfaceReticleAssembly,
} from './scene/surfaceReticle';

const BASE_DIORAMA_YAW = -0.26;
const BASE_DIORAMA_SCALE = 1.15;
const BASE_DIORAMA_POS = new THREE.Vector3(0, 0.87, -1.14);

const PRESET_ORDER: LightingPresetId[] = ['auto', 'daylight', 'sunset', 'indoor'];

function detectMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

function readSoftwareGlFromRenderer(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    if (!gl || gl.isContextLost?.()) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

let webglBannerEl: HTMLDivElement | null = null;

function showWebglNotice(title: string, message: string): void {
  if (!webglBannerEl) {
    webglBannerEl = document.createElement('div');
    webglBannerEl.className = 'ar-webgl-notice';
    webglBannerEl.setAttribute('role', 'alert');
    document.body.appendChild(webglBannerEl);
  }
  webglBannerEl.replaceChildren();
  const heading = document.createElement('strong');
  heading.textContent = title;
  const body = document.createElement('p');
  body.textContent = message;
  const retryBtn = document.createElement('button');
  retryBtn.type = 'button';
  retryBtn.className = 'ar-btn ar-btn-primary';
  retryBtn.textContent = 'Reload Preview';
  retryBtn.addEventListener('click', () => window.location.reload());
  webglBannerEl.append(heading, body, retryBtn);
  webglBannerEl.hidden = false;
}

function hideWebglNotice(): void {
  if (webglBannerEl) {
    webglBannerEl.hidden = true;
  }
}

class LucknowTabletopAR extends xb.Script {
  private isSoftwareGl = false;
  private isMobile = detectMobileDevice();
  private textures!: ProceduralTextureSet;
  private environment!: EnvironmentAssembly;
  private ambulance!: AmbulanceAssembly;
  private audio = new DioramaSpatialAudio();
  private lightingEstimator!: RealtimeLightingEstimator;
  private dock!: ControlDockHandle;
  private reticle!: SurfaceReticleAssembly;
  private planeGuard: PlaneDetectorGuardHandle | null = null;
  private canvasEl: HTMLCanvasElement | null = null;

  private dioramaRoot = new THREE.Group();
  private stuntGame = new StuntGameEngine(StuntGameEngine.loadBestScore());
  private clockElapsed = 0;
  private lastTimeMs = 0;
  private jumpElapsedS: number | null = null;
  private landingImpactPlayed = false;
  private isCharging = false;
  private chargeLevel01 = 0;
  private activeLaunchPower = 0.5;
  private lastHudUpdateMs = 0;
  private anchorId: string | null = null;
  private anchorStatus = 'Placing...';
  private inSession = false;
  private hasPlacedOnPlane = false;
  private orbitActive = false;
  private orbitElapsedS = 0;
  private placeModeActive = false;
  private userDioramaScale = BASE_DIORAMA_SCALE;
  private userDioramaYaw = BASE_DIORAMA_YAW;
  private currentLocation: LucknowLocationId = 'rumi';

  // Touch & mouse placement gesture state (active only in Place Mode)
  private gestureActive = false;
  private lastTouchCount = 0;
  private lastSingleX = 0;
  private lastSingleY = 0;
  private lastPinchDist = 0;
  private lastTwistAngle = 0;
  private mouseDragActive = false;

  // Pre-allocated scratch vectors (zero GC in update loop)
  private worldPos = new THREE.Vector3();
  private anchorPosScratch = new THREE.Vector3();
  private camForwardScratch = new THREE.Vector3();
  private camRightScratch = new THREE.Vector3();

  private isContextLost = false;

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.isContextLost = true;
    showWebglNotice(
      '3D graphics context paused',
      'Your browser temporarily reset WebGL. Close and reopen the preview tab or reload to resume.'
    );
  };

  private handleContextRestored = () => {
    this.isContextLost = false;
    hideWebglNotice();
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
      return;
    }
    const key = e.key.toLowerCase();
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) {
        this.beginNitroCharge();
      }
    } else if (key === 's') {
      this.toggleAudio();
    } else if (key === 'c') {
      this.toggleOrbit();
    } else if (key === 'p') {
      this.togglePlaceMode();
    } else if (key === 'm') {
      this.setLocation(this.currentLocation === 'rumi' ? 'shaheed' : 'rumi');
    } else if (key === 'h') {
      this.dock?.toggleDrawer();
    } else if (key === 'l') {
      const cur = this.lightingEstimator.getPreset();
      const next = PRESET_ORDER[(PRESET_ORDER.indexOf(cur) + 1) % PRESET_ORDER.length];
      this.lightingEstimator.setPreset(next);
      this.dock?.setPresetActive(next);
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'Space' && this.isCharging) {
      e.preventDefault();
      this.releaseNitroCharge();
    }
  };

  private handleTouchStart = (e: TouchEvent) => {
    if (!this.placeModeActive) return;
    if (e.touches.length === 1) {
      this.gestureActive = true;
      this.lastTouchCount = 1;
      this.lastSingleX = e.touches[0].clientX;
      this.lastSingleY = e.touches[0].clientY;
      this.reticle.setLocked(false);
    } else if (e.touches.length >= 2) {
      this.gestureActive = true;
      this.lastTouchCount = 2;
      const dx = e.touches[1].clientX - e.touches[0].clientX;
      const dy = e.touches[1].clientY - e.touches[0].clientY;
      this.lastPinchDist = Math.hypot(dx, dy);
      this.lastTwistAngle = Math.atan2(dy, dx);
      this.reticle.setLocked(false);
    }
  };

  private handleTouchMove = (e: TouchEvent) => {
    if (!this.placeModeActive || !this.gestureActive) return;
    e.preventDefault();
    if (e.touches.length === 1 && this.lastTouchCount === 1) {
      const dx = e.touches[0].clientX - this.lastSingleX;
      const dy = e.touches[0].clientY - this.lastSingleY;
      this.lastSingleX = e.touches[0].clientX;
      this.lastSingleY = e.touches[0].clientY;
      this.panDioramaFromScreenDelta(dx, dy);
    } else if (e.touches.length >= 2) {
      const dx = e.touches[1].clientX - e.touches[0].clientX;
      const dy = e.touches[1].clientY - e.touches[0].clientY;
      const dist = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      if (this.lastTouchCount >= 2 && this.lastPinchDist > 8) {
        const scaleFactor = dist / this.lastPinchDist;
        this.applyUserScale(this.userDioramaScale * scaleFactor);
        let dAngle = angle - this.lastTwistAngle;
        if (dAngle > Math.PI) dAngle -= Math.PI * 2;
        if (dAngle < -Math.PI) dAngle += Math.PI * 2;
        this.applyUserYaw(this.userDioramaYaw - dAngle);
      }
      this.lastTouchCount = 2;
      this.lastPinchDist = dist;
      this.lastTwistAngle = angle;
    }
  };

  private handleTouchEnd = (e: TouchEvent) => {
    if (!this.gestureActive) return;
    if (e.touches.length === 0) {
      this.gestureActive = false;
      this.lastTouchCount = 0;
      this.reticle.setLocked(true);
      void this.persistCurrentPoseAnchor();
    } else if (e.touches.length === 1) {
      this.lastTouchCount = 1;
      this.lastSingleX = e.touches[0].clientX;
      this.lastSingleY = e.touches[0].clientY;
    }
  };

  private handleCanvasPointerDown = (e: PointerEvent) => {
    if (!this.placeModeActive || e.pointerType === 'touch' || e.button !== 0) return;
    this.mouseDragActive = true;
    this.lastSingleX = e.clientX;
    this.lastSingleY = e.clientY;
    this.reticle.setLocked(false);
  };

  private handleCanvasPointerMove = (e: PointerEvent) => {
    if (!this.placeModeActive || !this.mouseDragActive || e.pointerType === 'touch') return;
    const dx = e.clientX - this.lastSingleX;
    const dy = e.clientY - this.lastSingleY;
    this.lastSingleX = e.clientX;
    this.lastSingleY = e.clientY;
    if (e.shiftKey) {
      this.applyUserYaw(this.userDioramaYaw + dx * 0.01);
      this.applyUserScale(this.userDioramaScale * (1 - dy * 0.004));
    } else {
      this.panDioramaFromScreenDelta(dx, dy);
    }
  };

  private handleCanvasPointerUp = () => {
    if (!this.mouseDragActive) return;
    this.mouseDragActive = false;
    this.reticle.setLocked(true);
    void this.persistCurrentPoseAnchor();
  };

  private handleCanvasWheel = (e: WheelEvent) => {
    if (!this.placeModeActive) return;
    e.preventDefault();
    if (e.shiftKey) {
      this.applyUserYaw(this.userDioramaYaw + e.deltaY * 0.0025);
    } else {
      const factor = e.deltaY > 0 ? 0.95 : 1.05;
      this.applyUserScale(this.userDioramaScale * factor);
    }
  };

  constructor() {
    super();
    this.dioramaRoot.name = 'Lucknow AR Diorama Root';
  }

  init() {
    document.body.dataset.state = 'entry';

    const renderer = xb.core.renderer as THREE.WebGLRenderer;
    this.isSoftwareGl = this.isMobile ? false : readSoftwareGlFromRenderer(renderer);
    const lowGpuProfile = this.isSoftwareGl || this.isMobile;
    const maxAnisotropy = lowGpuProfile
      ? 1
      : Math.min(4, renderer.capabilities.getMaxAnisotropy?.() ?? 1);
    const targetDpr = lowGpuProfile
      ? 1
      : Math.min(window.devicePixelRatio || 1, 1.5);
    if (renderer.getPixelRatio() !== targetDpr) {
      renderer.setPixelRatio(targetDpr);
    }

    if (renderer.domElement) {
      this.canvasEl = renderer.domElement;
      this.canvasEl.addEventListener('webglcontextlost', this.handleContextLost);
      this.canvasEl.addEventListener('webglcontextrestored', this.handleContextRestored);
      this.canvasEl.addEventListener('touchstart', this.handleTouchStart, {passive: true});
      this.canvasEl.addEventListener('touchmove', this.handleTouchMove, {passive: false});
      this.canvasEl.addEventListener('touchend', this.handleTouchEnd);
      this.canvasEl.addEventListener('touchcancel', this.handleTouchEnd);
      this.canvasEl.addEventListener('pointerdown', this.handleCanvasPointerDown);
      window.addEventListener('pointermove', this.handleCanvasPointerMove);
      window.addEventListener('pointerup', this.handleCanvasPointerUp);
      this.canvasEl.addEventListener('wheel', this.handleCanvasWheel, {passive: false});
    }

    // 1. Build procedural textures, reticle & composite 3D diorama
    this.textures = createProceduralTextures(maxAnisotropy);
    this.environment = buildLucknowEnvironment(this.textures, this.isMobile);
    this.ambulance = buildAmbulance108(this.textures);
    this.reticle = buildSurfaceReticle();

    this.dioramaRoot.add(this.environment.group);
    this.environment.group.add(this.ambulance.group);
    // Keep the large transparent shadow catcher & surface reticle flush at y = 0
    this.dioramaRoot.add(this.environment.shadowCatcher);
    this.dioramaRoot.add(this.reticle.group);

    // Natural collector's 3/4 hero framing sized cleanly for a desk or coffee table
    this.dioramaRoot.scale.setScalar(this.userDioramaScale);
    this.dioramaRoot.position.copy(BASE_DIORAMA_POS);
    this.dioramaRoot.rotation.set(0, this.userDioramaYaw, 0);
    // Native XR hand/ray translation, Y-axis rotation & two-hand scaling
    this.dioramaRoot.xb = {
      manipulation: {
        actions: {
          translate: true,
          rotate: {axis: 'y'},
          scale: {minScale: 0.55, maxScale: 2.2},
        },
      },
    };
    this.add(this.dioramaRoot);

    // 2. Real-time lighting & soft shadow estimation rig
    this.lightingEstimator = new RealtimeLightingEstimator(this.isSoftwareGl, this.isMobile);
    this.lightingEstimator.init(xb.core.scene, renderer);

    // 3. Spatial positional audio attached to the 108 Ambulance
    this.audio.attach(xb.core.camera, this.ambulance.group);

    // 4. Slim action bar + expandable Settings Drawer + Score badge
    document.body.dataset.orbit = 'off';
    document.body.dataset.placeMode = 'off';
    document.body.dataset.location = 'rumi';
    this.dock = createControlDock({
      onChargeStart: () => this.beginNitroCharge(),
      onChargeRelease: () => this.releaseNitroCharge(),
      onToggleAudio: () => this.toggleAudio(),
      onSirenPitchChange: (pitch) => {
        this.audio.setSirenPitch(pitch);
      },
      onToggleOrbit: () => this.toggleOrbit(),
      onTogglePlaceMode: () => this.togglePlaceMode(),
      onSnapToTable: () => {
        void this.anchorToDetectedSurface();
      },
      onScaleChange: (sc) => this.applyUserScale(sc),
      onYawDegChange: (deg) => this.applyUserYaw((deg * Math.PI) / 180),
      onResetPose: () => this.resetDioramaPose(),
      onSelectLocation: (location) => this.setLocation(location),
      onSelectPreset: (preset) => {
        this.lightingEstimator.setPreset(preset);
        this.pushHudTelemetry(performance.now(), true);
      },
      onBrightnessChange: (value) => {
        this.lightingEstimator.setRoomBrightness(value);
        this.pushHudTelemetry(performance.now(), true);
      },
      onAzimuthChange: (deg) => {
        this.lightingEstimator.setAzimuthOffset(deg);
      },
    });
    this.dock.setVisible(false);
    this.dock.updateGameHud(this.stuntGame.getSnapshot(0), 0, false);

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    // Guard XR Blocks PlaneDetector against stale XRReferenceSpace across sessions
    this.planeGuard = installPlaneDetectorGuard(
      xb.core.world?.planes as unknown as PlaneDetectorLike | undefined,
      () => xb.core.renderer.xr.getReferenceSpace?.()
    );

    // Restore any previously persisted anchor or create an initial fallback anchor
    void this.initializeAnchors();
  }

  onSimulatorStarted() {
    this.planeGuard?.resetRefSpace();
    this.enterActiveView();
    // On desktop simulator, frame the larger 1.15x diorama cleanly on the table
    this.dioramaRoot.scale.setScalar(this.userDioramaScale);
    this.dioramaRoot.position.copy(BASE_DIORAMA_POS);
    this.dioramaRoot.rotation.set(0, this.userDioramaYaw, 0);
    this.anchorStatus = 'Desk Preview';
    this.pushHudTelemetry(performance.now(), true);
  }

  onXRSessionStarted() {
    this.planeGuard?.resetRefSpace();
    this.enterActiveView();
    this.hasPlacedOnPlane = false;
    void this.anchorToDetectedSurface();
  }

  onXRSessionEnded() {
    this.planeGuard?.resetRefSpace();
    this.hasPlacedOnPlane = false;
  }

  private enterActiveView() {
    this.inSession = true;
    document.body.dataset.state = 'ready';
    this.dock.setVisible(true);
    this.pushHudTelemetry(performance.now(), true);
  }

  onObjectSelectStart(event: xb.SelectEvent) {
    // Holding/tapping the 108 Ambulance charges nitro and launches on release
    if (event.target === this.ambulance.hitTarget) {
      event.stopGlobalPropagation();
      event.stopPropagation();
      this.beginNitroCharge();
    }
  }

  onObjectSelectEnd(event: xb.SelectEvent) {
    if (event.target === this.ambulance.hitTarget && this.isCharging) {
      event.stopGlobalPropagation();
      event.stopPropagation();
      this.releaseNitroCharge();
      return;
    }
    // After dragging/moving the diorama, re-anchor at its new desk location
    if (event.target === this.dioramaRoot || this.isDescendant(event.target, this.dioramaRoot)) {
      if (event.target !== this.ambulance.hitTarget) {
        this.syncUserPoseFromRoot();
        void this.persistCurrentPoseAnchor();
      }
    }
  }

  onObjectManipulate(event: xb.ManipulationEvent) {
    if (event.owner !== this.dioramaRoot) return;
    if (event.phase === 'start') {
      this.reticle.setLocked(false);
    } else if (event.phase === 'update') {
      this.syncUserPoseFromRoot();
    } else if (event.phase === 'end' || event.phase === 'cancel') {
      this.syncUserPoseFromRoot();
      this.reticle.setLocked(true);
      void this.persistCurrentPoseAnchor();
    }
  }

  private isDescendant(obj: THREE.Object3D | null | undefined, parent: THREE.Object3D): boolean {
    let cur = obj;
    while (cur) {
      if (cur === parent) return true;
      cur = cur.parent;
    }
    return false;
  }

  private panDioramaFromScreenDelta(dx: number, dy: number) {
    const cam = xb.core.camera;
    if (!cam) return;
    cam.getWorldDirection(this.camForwardScratch);
    this.camForwardScratch.y = 0;
    if (this.camForwardScratch.lengthSq() < 1e-4) {
      this.camForwardScratch.set(0, 0, -1);
    }
    this.camForwardScratch.normalize();
    this.camRightScratch.set(
      -this.camForwardScratch.z,
      0,
      this.camForwardScratch.x
    );
    const speed = 0.0024;
    this.dioramaRoot.position.addScaledVector(this.camRightScratch, dx * speed);
    this.dioramaRoot.position.addScaledVector(this.camForwardScratch, -dy * speed);
  }

  private applyUserScale(nextScale: number) {
    this.userDioramaScale = Math.max(0.55, Math.min(2.2, nextScale));
    if (!this.orbitActive) {
      this.dioramaRoot.scale.setScalar(this.userDioramaScale);
    }
    this.dock?.syncTransformSliders(
      this.userDioramaScale,
      (this.userDioramaYaw * 180) / Math.PI
    );
  }

  private applyUserYaw(nextYawRad: number) {
    this.userDioramaYaw = nextYawRad;
    if (!this.orbitActive) {
      this.dioramaRoot.rotation.y = this.userDioramaYaw;
    }
    this.dock?.syncTransformSliders(
      this.userDioramaScale,
      (this.userDioramaYaw * 180) / Math.PI
    );
  }

  private syncUserPoseFromRoot() {
    this.userDioramaScale = Math.max(0.55, Math.min(2.2, this.dioramaRoot.scale.x));
    this.userDioramaYaw = this.dioramaRoot.rotation.y;
    this.dock?.syncTransformSliders(
      this.userDioramaScale,
      (this.userDioramaYaw * 180) / Math.PI
    );
  }

  private resetDioramaPose() {
    this.userDioramaScale = BASE_DIORAMA_SCALE;
    this.userDioramaYaw = BASE_DIORAMA_YAW;
    this.dioramaRoot.position.copy(BASE_DIORAMA_POS);
    this.dioramaRoot.scale.setScalar(this.userDioramaScale);
    this.dioramaRoot.rotation.set(0, this.userDioramaYaw, 0);
    this.dock?.syncTransformSliders(
      this.userDioramaScale,
      (this.userDioramaYaw * 180) / Math.PI
    );
    void this.persistCurrentPoseAnchor();
  }

  private beginNitroCharge() {
    if (this.jumpElapsedS !== null) return;
    this.isCharging = true;
    this.chargeLevel01 = Math.max(this.chargeLevel01, 0.12);
    document.body.dataset.state = 'charging';
    this.audio.setTireScreech(true, this.chargeLevel01);
  }

  private releaseNitroCharge() {
    if (!this.isCharging) return;
    const charged = this.chargeLevel01;
    this.isCharging = false;
    this.chargeLevel01 = 0;
    this.audio.setTireScreech(false);
    this.triggerJump(charged);
  }

  private triggerJump(charge01 = 0.45) {
    this.activeLaunchPower = Math.max(0.36, Math.min(1, charge01));
    this.jumpElapsedS = 0;
    this.landingImpactPlayed = false;
    document.body.dataset.state = 'jumping';

    const result = this.stuntGame.launch(this.activeLaunchPower, this.currentLocation);
    this.audio.playNitroJump(result.chargeUsed, result.combo);
    this.dock?.showCallout(result.label, result.tier);
    this.dock?.updateGameHud(this.stuntGame.getSnapshot(0), 0, false);

    // Auto-clear jump state attribute right after landing
    window.setTimeout(() => {
      if (this.jumpElapsedS === null && this.inSession && !this.isCharging) {
        document.body.dataset.state = 'ready';
      }
    }, 1550);
  }

  private toggleAudio(): boolean {
    const enabled = this.audio.toggle();
    this.dock.setAudioState(enabled);
    return enabled;
  }

  private toggleOrbit(): boolean {
    this.orbitActive = !this.orbitActive;
    if (this.orbitActive) {
      this.orbitElapsedS = 0;
    }
    document.body.dataset.orbit = this.orbitActive ? 'on' : 'off';
    this.dock?.setOrbitState(this.orbitActive);
    return this.orbitActive;
  }

  private togglePlaceMode(): boolean {
    this.placeModeActive = !this.placeModeActive;
    document.body.dataset.placeMode = this.placeModeActive ? 'on' : 'off';
    this.reticle.setActive(this.placeModeActive);
    this.reticle.setLocked(!this.placeModeActive);
    this.dock?.setPlaceModeState(this.placeModeActive);
    if (!this.placeModeActive) {
      this.syncUserPoseFromRoot();
      void this.persistCurrentPoseAnchor();
    }
    return this.placeModeActive;
  }

  private setLocation(location: LucknowLocationId): void {
    this.currentLocation = location;
    this.environment.setLocation(location);
    this.dock?.setLocationActive(location);
    document.body.dataset.location = location;
  }

  private async initializeAnchors() {
    const anchors = xb.core.world?.anchors;
    if (!anchors) {
      this.anchorStatus = 'Local Pose';
      return;
    }
    try {
      const results = await anchors.restoreAll();
      const restored = results.find((r) => r.status === 'restored' && r.anchor);
      if (restored?.anchor) {
        this.anchorId = restored.anchor.id;
        this.anchorStatus =
          anchors.capability === 'simulated' ? 'Anchored (Sim)' : 'Anchored';
      } else {
        this.anchorStatus =
          anchors.capability === 'simulated'
            ? 'Desk Preview'
            : anchors.capability === 'unsupported'
              ? 'Local Pose'
              : 'Ready to Anchor';
      }
    } catch {
      this.anchorStatus = 'Local Pose';
    }
  }

  private async anchorToDetectedSurface() {
    this.anchorStatus = 'Scanning...';
    this.pushHudTelemetry(performance.now(), true);

    try {
      // One-time placement onto a detected horizontal table/desk plane if available
      if (xb.core.world && typeof xb.core.world.placeOnHorizontalSurface === 'function') {
        const placed = await xb.core.world.placeOnHorizontalSurface(this.dioramaRoot, {
          seconds: 2.5,
        });
        if (placed) {
          this.hasPlacedOnPlane = true;
          this.dioramaRoot.rotation.x = 0;
          this.dioramaRoot.rotation.z = 0;
        }
      }
      await this.persistCurrentPoseAnchor();
    } catch {
      this.anchorStatus = 'Desk Preview';
    }
    this.pushHudTelemetry(performance.now(), true);
  }

  private async persistCurrentPoseAnchor() {
    const anchors = xb.core.world?.anchors;
    if (!anchors) {
      this.anchorStatus = 'Local Pose';
      return;
    }
    try {
      if (this.anchorId) {
        await anchors.delete(this.anchorId);
        this.anchorId = null;
      }
      this.dioramaRoot.getWorldPosition(this.anchorPosScratch);
      const q = this.dioramaRoot.quaternion;
      const pose = new XRRigidTransform(
        {
          x: this.anchorPosScratch.x,
          y: this.anchorPosScratch.y,
          z: this.anchorPosScratch.z,
          w: 1,
        },
        {x: q.x, y: q.y, z: q.z, w: q.w}
      );
      const created = await anchors.create(pose, 'lucknow-tabletop');
      if (created) {
        this.anchorId = created.id;
        const persisted = await anchors.persist(created.id);
        if (anchors.capability === 'simulated') {
          this.anchorStatus = 'Anchored (Sim)';
        } else if (persisted) {
          this.anchorStatus = this.hasPlacedOnPlane ? 'Table Anchored' : 'Anchored';
        } else {
          this.anchorStatus = 'Session Anchor';
        }
      } else {
        this.anchorStatus = 'Local Pose';
      }
    } catch {
      this.anchorStatus = 'Local Pose';
    }
    this.pushHudTelemetry(performance.now(), true);
  }

  private pushHudTelemetry(nowMs: number, force = false) {
    if (!this.dock) return;
    if (!force && nowMs - this.lastHudUpdateMs < 220) return;
    this.lastHudUpdateMs = nowMs;
    const telemetry = this.lightingEstimator.getTelemetry();
    this.dock.updateStatus(telemetry, this.anchorStatus);
  }

  update(timeMs: number, frame?: XRFrame) {
    if (this.isContextLost) return;
    const rawDt = this.lastTimeMs === 0 ? 0.016 : (timeMs - this.lastTimeMs) / 1000;
    this.lastTimeMs = timeMs;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.clockElapsed += dt;

    // Follow active WebXR spatial anchor pose for drift-free tabletop stability
    if (this.anchorId && frame && xb.core.world?.anchors) {
      const refSpace = xb.core.renderer.xr.getReferenceSpace?.();
      if (refSpace) {
        const pose = xb.core.world.anchors.getPose(this.anchorId, refSpace);
        if (pose) {
          this.dioramaRoot.position.set(
            pose.transform.position.x,
            pose.transform.position.y,
            pose.transform.position.z
          );
          if (!this.orbitActive) {
            this.dioramaRoot.quaternion.set(
              pose.transform.orientation.x,
              pose.transform.orientation.y,
              pose.transform.orientation.z,
              pose.transform.orientation.w
            );
          }
        }
      }
    }

    // Smooth turntable cinematic orbit around the tabletop jump
    if (this.orbitActive) {
      this.orbitElapsedS += dt;
      const orbit = evaluateCinematicOrbit(this.orbitElapsedS, this.userDioramaYaw);
      this.dioramaRoot.rotation.y = orbit.yawRad;
      this.dioramaRoot.rotation.x += (orbit.tiltRad - this.dioramaRoot.rotation.x) * Math.min(1, dt * 4.0);
      const targetScale = this.userDioramaScale * orbit.zoomScale;
      const nextScale =
        this.dioramaRoot.scale.x + (targetScale - this.dioramaRoot.scale.x) * Math.min(1, dt * 4.0);
      this.dioramaRoot.scale.setScalar(nextScale);
      document.body.dataset.orbitYaw = orbit.yawRad.toFixed(2);
    } else if (
      Math.abs(this.dioramaRoot.rotation.x) > 0.0005 ||
      Math.abs(this.dioramaRoot.scale.x - this.userDioramaScale) > 0.0005
    ) {
      const k = Math.min(1, dt * 5.0);
      this.dioramaRoot.rotation.x += (0 - this.dioramaRoot.rotation.x) * k;
      this.dioramaRoot.scale.setScalar(
        this.dioramaRoot.scale.x + (this.userDioramaScale - this.dioramaRoot.scale.x) * k
      );
    }

    // While Place Mode is active inside an XR session, gently align Y onto nearest horizontal plane
    if (this.placeModeActive && frame && xb.core.world?.planes) {
      const planes = xb.core.world.planes.get();
      let bestY: number | null = null;
      let bestDistSq = Infinity;
      for (const p of planes) {
        if ((p.orientation || '').toLowerCase() !== 'horizontal') continue;
        const dSq =
          Math.pow(p.position.x - this.dioramaRoot.position.x, 2) +
          Math.pow(p.position.z - this.dioramaRoot.position.z, 2);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestY = p.position.y;
        }
      }
      if (bestY !== null) {
        this.dioramaRoot.position.y += (bestY - this.dioramaRoot.position.y) * Math.min(1, dt * 8.0);
      }
    }

    // Advance hold-to-charge boost & stunt jump animation clock
    if (this.isCharging && this.jumpElapsedS === null) {
      this.chargeLevel01 = Math.min(1, this.chargeLevel01 + dt * CHARGE_FILL_RATE_PER_S);
      this.audio.setTireScreech(true, this.chargeLevel01);
    }

    if (this.jumpElapsedS !== null) {
      this.jumpElapsedS += dt;
      if (!this.landingImpactPlayed && this.jumpElapsedS >= STUNT_JUMP_DURATION_S * 0.72) {
        this.landingImpactPlayed = true;
        this.audio.playLandingImpact(this.activeLaunchPower);
      }
      if (this.jumpElapsedS >= STUNT_JUMP_DURATION_S) {
        this.jumpElapsedS = null;
        if (this.inSession && !this.isCharging) {
          document.body.dataset.state = 'ready';
        }
      }
    }

    this.stuntGame.update(dt, this.jumpElapsedS !== null);

    // Update real-time lighting & soft shadow estimation tightly around the diorama
    this.dioramaRoot.getWorldPosition(this.worldPos);
    const rigTargets = this.lightingEstimator.update(
      dt,
      this.worldPos,
      xb.core.scene,
      xb.core.renderer as THREE.WebGLRenderer,
      (opacity, radius, keyDir) =>
        this.environment.setShadowState(opacity, radius, keyDir)
    );

    // Animate Lucknow diorama, AR reticle & 108 Ambulance
    this.ambulance.update(
      this.clockElapsed,
      dt,
      this.jumpElapsedS,
      this.audio.enabled,
      rigTargets.lampGlowFactor,
      this.chargeLevel01,
      this.activeLaunchPower
    );
    this.environment.update(
      this.clockElapsed,
      rigTargets.lampGlowFactor,
      Math.max(0, this.ambulance.group.position.y - 0.088)
    );
    this.reticle.update(this.clockElapsed);
    this.audio.update(dt, this.jumpElapsedS !== null || this.isCharging);

    if (this.inSession) {
      this.dock.updateGameHud(
        this.stuntGame.getSnapshot(this.chargeLevel01),
        this.chargeLevel01,
        this.isCharging
      );
      this.pushHudTelemetry(timeMs);
    }
  }

  dispose() {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('pointermove', this.handleCanvasPointerMove);
    window.removeEventListener('pointerup', this.handleCanvasPointerUp);
    if (this.canvasEl) {
      this.canvasEl.removeEventListener('webglcontextlost', this.handleContextLost);
      this.canvasEl.removeEventListener('webglcontextrestored', this.handleContextRestored);
      this.canvasEl.removeEventListener('touchstart', this.handleTouchStart);
      this.canvasEl.removeEventListener('touchmove', this.handleTouchMove);
      this.canvasEl.removeEventListener('touchend', this.handleTouchEnd);
      this.canvasEl.removeEventListener('touchcancel', this.handleTouchEnd);
      this.canvasEl.removeEventListener('pointerdown', this.handleCanvasPointerDown);
      this.canvasEl.removeEventListener('wheel', this.handleCanvasWheel);
      this.canvasEl = null;
    }
    this.planeGuard?.dispose();
    this.planeGuard = null;
    this.reticle?.dispose();
    this.audio.dispose();
    this.lightingEstimator?.dispose();
    this.ambulance?.dispose();
    this.environment?.dispose();
    this.textures?.dispose();
    this.dock?.dispose();
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const options = new xb.Options();

  options.setAppTitle('Ambulance Rush 3D — Lucknow AR');
  options.setAppDescription(
    'Place the 108 Ambulance stunt diorama at Rumi Darwaza & Gomti Riverfront on your desk with real-time lighting, soft table shadows, and spatial siren audio.'
  );

  // Disable MSAA backbuffer on mobile Android to avoid WebGL2 alpha+shadow crashes
  options.antialias = !detectMobileDevice();

  // Keep XR Blocks' XREstimatedLight sensor active for live mobile AR
  // light-estimation without injecting duplicate lights into the scene graph.
  options.lighting.enabled = true;
  options.lighting.useAmbientSH = false;
  options.lighting.useDirectionalLight = false;
  options.lighting.castDirectionalLightShadow = false;
  options.lighting.useDynamicSoftShadow = false;

  // Detected table surface placement & persistent spatial anchoring
  options.enablePlaneDetection();
  options.world.enableAnchorPersistence();
  options.world.anchors.simulatorFallback = true;

  // Allow direct ?autostart=1 preview jumping straight into the tabletop simulator
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1') {
    options.xrButton.alwaysAutostartSimulator = true;
  }

  xb.add(new LucknowTabletopAR());
  void Promise.resolve(xb.init(options)).catch((err: unknown) => {
    const detail = err instanceof Error ? err.message : String(err);
    const blocked = /context|WebGL/i.test(detail);
    showWebglNotice(
      blocked ? 'WebGL is blocked in this tab' : 'Unable to start AR view',
      blocked
        ? 'Your browser paused WebGL after a previous context loss. Open this app in a fresh tab or enable hardware acceleration and reload.'
        : 'Please reload the page to try starting the 3D scene again.'
    );
  });
});
