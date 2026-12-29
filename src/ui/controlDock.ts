import type {LightingPresetId} from '../lighting/lightingMath';
import type {LightingTelemetry} from '../lighting/lightingEstimator';
import {
  type LucknowLocationId,
  SIREN_PITCH_MAX,
  SIREN_PITCH_MIN,
} from '../scene/dioramaLogic';
import type {StuntGameSnapshot} from '../scene/stuntGame';

export interface ControlDockCallbacks {
  onChargeStart: () => void;
  onChargeRelease: () => void;
  onToggleAudio: () => boolean;
  onSirenPitchChange: (pitch: number) => void;
  onToggleOrbit: () => boolean;
  onTogglePlaceMode: () => boolean;
  onSnapToTable: () => void;
  onScaleChange: (scale: number) => void;
  onYawDegChange: (deg: number) => void;
  onResetPose: () => void;
  onSelectLocation: (location: LucknowLocationId) => void;
  onSelectPreset: (preset: LightingPresetId) => void;
  onBrightnessChange: (value: number) => void;
  onAzimuthChange: (deg: number) => void;
}

export interface ControlDockHandle {
  updateStatus: (telemetry: LightingTelemetry, anchorStatus: string) => void;
  updateGameHud: (
    snapshot: StuntGameSnapshot,
    charge01: number,
    isCharging: boolean
  ) => void;
  showCallout: (text: string, tier: 'hop' | 'turbo' | 'overdrive') => void;
  syncTransformSliders: (scale: number, yawDeg: number) => void;
  setAudioState: (enabled: boolean) => void;
  setOrbitState: (active: boolean) => void;
  setPlaceModeState: (active: boolean) => void;
  setLocationActive: (location: LucknowLocationId) => void;
  setPresetActive: (preset: LightingPresetId) => void;
  setVisible: (visible: boolean) => void;
  toggleDrawer: () => void;
  dispose: () => void;
}

const PRESET_ITEMS: Array<{id: LightingPresetId; label: string}> = [
  {id: 'auto', label: 'Auto'},
  {id: 'daylight', label: 'Daylight'},
  {id: 'sunset', label: 'Sunset'},
  {id: 'indoor', label: 'Dim Desk'},
];

const LOCATION_ITEMS: Array<{id: LucknowLocationId; label: string; eyebrow: string}> = [
  {id: 'rumi', label: 'Rumi Darwaza', eyebrow: 'LUCKNOW · RUMI DARWAZA AR'},
  {id: 'shaheed', label: 'Shaheed Path', eyebrow: 'LUCKNOW · SHAHEED PATH AR'},
];

/**
 * Minimal top-left Score + Title badge paired with a slim single-row Action Bar
 * and an expandable Settings Drawer (closed by default so AR camera & diorama stay open).
 */
export function createControlDock(callbacks: ControlDockCallbacks): ControlDockHandle {
  const root = document.createElement('div');
  root.className = 'ar-hud-root';
  root.setAttribute('data-state', 'active');

  // --- Top-Left Compact Title + Stunt Score Badge ---
  const badgeWrap = document.createElement('div');
  badgeWrap.className = 'ar-badge-stack';

  const badge = document.createElement('header');
  badge.className = 'ar-title-badge';
  const eyebrow = document.createElement('span');
  eyebrow.className = 'ar-badge-eyebrow';
  eyebrow.textContent = LOCATION_ITEMS[0].eyebrow;

  const titleRow = document.createElement('div');
  titleRow.className = 'ar-badge-title-row';
  const titleEl = document.createElement('span');
  titleEl.className = 'ar-badge-title';
  titleEl.textContent = 'Ambulance Rush 3D';

  const comboPill = document.createElement('span');
  comboPill.className = 'ar-combo-pill';
  comboPill.hidden = true;
  comboPill.textContent = '×1';
  titleRow.append(titleEl, comboPill);

  const scoreRow = document.createElement('div');
  scoreRow.className = 'ar-score-row';
  const scoreEl = document.createElement('span');
  scoreEl.className = 'ar-score-val';
  scoreEl.textContent = 'Score 0';
  const bestEl = document.createElement('span');
  bestEl.className = 'ar-best-val';
  bestEl.textContent = 'Best 0';
  scoreRow.append(scoreEl, bestEl);

  const comboBarTrack = document.createElement('div');
  comboBarTrack.className = 'ar-combo-track';
  comboBarTrack.hidden = true;
  const comboBarFill = document.createElement('div');
  comboBarFill.className = 'ar-combo-fill';
  comboBarTrack.appendChild(comboBarFill);

  badge.append(eyebrow, titleRow, scoreRow, comboBarTrack);

  const calloutEl = document.createElement('div');
  calloutEl.className = 'ar-callout';
  calloutEl.hidden = true;

  badgeWrap.append(badge, calloutEl);
  root.appendChild(badgeWrap);

  // --- Slim Action Bar + Toggleable Settings Drawer ---
  const dockWrap = document.createElement('section');
  dockWrap.className = 'ar-dock-wrap is-drawer-closed';
  dockWrap.setAttribute('aria-label', 'Diorama controls');

  const slimBar = document.createElement('div');
  slimBar.className = 'ar-slim-bar';

  // Primary Hold-to-Charge Nitro Stunt Button with integrated charge fill
  const nitroBtn = document.createElement('button');
  nitroBtn.type = 'button';
  nitroBtn.className = 'ar-btn ar-btn-nitro';
  nitroBtn.setAttribute('aria-label', 'Hold to charge nitro boost and release to jump');
  const nitroLabel = document.createElement('span');
  nitroLabel.className = 'ar-nitro-label';
  nitroLabel.textContent = 'Hold Nitro';
  const chargeTrack = document.createElement('span');
  chargeTrack.className = 'ar-charge-track';
  const chargeFill = document.createElement('span');
  chargeFill.className = 'ar-charge-fill';
  chargeTrack.appendChild(chargeFill);
  nitroBtn.append(nitroLabel, chargeTrack);

  let activePointerId: number | null = null;
  const beginHold = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (activePointerId !== null) return;
    activePointerId = e.pointerId;
    try {
      nitroBtn.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors in synthetic test events
    }
    callbacks.onChargeStart();
  };
  const endHold = (e: PointerEvent) => {
    if (activePointerId !== e.pointerId) return;
    activePointerId = null;
    try {
      if (nitroBtn.hasPointerCapture(e.pointerId)) {
        nitroBtn.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    callbacks.onChargeRelease();
  };
  nitroBtn.addEventListener('pointerdown', beginHold);
  nitroBtn.addEventListener('pointerup', endHold);
  nitroBtn.addEventListener('pointercancel', endHold);
  // Keyboard Enter/Space fallback on focused button
  nitroBtn.addEventListener('click', (e) => {
    if (e.detail === 0) {
      callbacks.onChargeStart();
      callbacks.onChargeRelease();
    }
  });

  const placeBtn = document.createElement('button');
  placeBtn.type = 'button';
  placeBtn.className = 'ar-btn';
  placeBtn.setAttribute('aria-pressed', 'false');
  placeBtn.setAttribute('aria-label', 'Toggle AR surface reticle and drag scale rotate');
  placeBtn.textContent = 'Place';
  placeBtn.addEventListener('click', () => {
    const active = callbacks.onTogglePlaceMode();
    setPlaceModeVisual(active);
  });

  const orbitBtn = document.createElement('button');
  orbitBtn.type = 'button';
  orbitBtn.className = 'ar-btn';
  orbitBtn.setAttribute('aria-pressed', 'false');
  orbitBtn.setAttribute('aria-label', 'Toggle cinematic orbit camera');
  orbitBtn.textContent = 'Orbit';
  orbitBtn.addEventListener('click', () => {
    const active = callbacks.onToggleOrbit();
    setOrbitVisual(active);
  });

  const audioBtn = document.createElement('button');
  audioBtn.type = 'button';
  audioBtn.className = 'ar-btn';
  audioBtn.setAttribute('aria-pressed', 'false');
  audioBtn.setAttribute('aria-label', 'Toggle spatial siren audio');
  audioBtn.textContent = 'Siren';
  audioBtn.addEventListener('click', () => {
    const active = callbacks.onToggleAudio();
    setAudioVisual(active);
  });

  const drawerBtn = document.createElement('button');
  drawerBtn.type = 'button';
  drawerBtn.className = 'ar-btn ar-btn-drawer';
  drawerBtn.setAttribute('aria-expanded', 'false');
  drawerBtn.setAttribute('aria-label', 'Toggle settings drawer');
  drawerBtn.textContent = '⚙ Settings';

  slimBar.append(nitroBtn, placeBtn, orbitBtn, audioBtn, drawerBtn);

  // --- Expandable Settings Drawer ---
  const drawer = document.createElement('div');
  drawer.className = 'ar-drawer';

  // Section 1: Lucknow Location + Siren Pitch
  const sceneRow = document.createElement('div');
  sceneRow.className = 'ar-dock-row';

  const locationGroup = document.createElement('div');
  locationGroup.className = 'ar-preset-group';
  locationGroup.setAttribute('role', 'group');
  locationGroup.setAttribute('aria-label', 'Lucknow location');

  const locationButtons = new Map<LucknowLocationId, HTMLButtonElement>();
  for (const item of LOCATION_ITEMS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = item.id === 'rumi' ? 'ar-chip ar-chip-active' : 'ar-chip';
    b.textContent = item.label;
    b.setAttribute('aria-pressed', item.id === 'rumi' ? 'true' : 'false');
    b.setAttribute('aria-label', `Switch scene to ${item.label}`);
    b.addEventListener('click', () => {
      setLocationActive(item.id);
      callbacks.onSelectLocation(item.id);
    });
    locationGroup.appendChild(b);
    locationButtons.set(item.id, b);
  }

  const pitchWrap = document.createElement('label');
  pitchWrap.className = 'ar-slider-wrap';
  const pitchLabel = document.createElement('span');
  pitchLabel.textContent = 'Pitch 1.00×';
  const pitchInput = document.createElement('input');
  pitchInput.type = 'range';
  pitchInput.min = SIREN_PITCH_MIN.toFixed(2);
  pitchInput.max = SIREN_PITCH_MAX.toFixed(2);
  pitchInput.step = '0.05';
  pitchInput.value = '1.00';
  pitchInput.setAttribute('aria-label', '108 ambulance siren pitch frequency');
  pitchInput.addEventListener('input', () => {
    const pitch = Number(pitchInput.value);
    pitchLabel.textContent = `Pitch ${pitch.toFixed(2)}×`;
    document.body.dataset.sirenPitch = pitch.toFixed(2);
    callbacks.onSirenPitchChange(pitch);
  });
  document.body.dataset.sirenPitch = '1.00';
  pitchWrap.append(pitchLabel, pitchInput);
  sceneRow.append(locationGroup, pitchWrap);

  // Section 2: AR Surface Placement, Scale & Rotate
  const transformRow = document.createElement('div');
  transformRow.className = 'ar-dock-row ar-drawer-divider';

  const scaleWrap = document.createElement('label');
  scaleWrap.className = 'ar-slider-wrap';
  const scaleLabel = document.createElement('span');
  scaleLabel.textContent = 'Scale 1.15×';
  const scaleInput = document.createElement('input');
  scaleInput.type = 'range';
  scaleInput.min = '0.55';
  scaleInput.max = '2.20';
  scaleInput.step = '0.05';
  scaleInput.value = '1.15';
  scaleInput.setAttribute('aria-label', 'Diorama scale');
  scaleInput.addEventListener('input', () => {
    const sc = Number(scaleInput.value);
    scaleLabel.textContent = `Scale ${sc.toFixed(2)}×`;
    callbacks.onScaleChange(sc);
  });
  scaleWrap.append(scaleLabel, scaleInput);

  const yawWrap = document.createElement('label');
  yawWrap.className = 'ar-slider-wrap';
  const yawLabel = document.createElement('span');
  yawLabel.textContent = 'Rotate -15°';
  const yawInput = document.createElement('input');
  yawInput.type = 'range';
  yawInput.min = '-180';
  yawInput.max = '180';
  yawInput.step = '3';
  yawInput.value = '-15';
  yawInput.setAttribute('aria-label', 'Diorama rotation');
  yawInput.addEventListener('input', () => {
    const deg = Number(yawInput.value);
    yawLabel.textContent = `Rotate ${deg}°`;
    callbacks.onYawDegChange(deg);
  });
  yawWrap.append(yawLabel, yawInput);

  const poseBtns = document.createElement('div');
  poseBtns.className = 'ar-preset-group';
  const snapBtn = document.createElement('button');
  snapBtn.type = 'button';
  snapBtn.className = 'ar-chip';
  snapBtn.textContent = 'Snap Table';
  snapBtn.setAttribute('aria-label', 'Snap diorama to detected horizontal table');
  snapBtn.addEventListener('click', () => callbacks.onSnapToTable());

  const resetPoseBtn = document.createElement('button');
  resetPoseBtn.type = 'button';
  resetPoseBtn.className = 'ar-chip';
  resetPoseBtn.textContent = 'Reset Pose';
  resetPoseBtn.setAttribute('aria-label', 'Reset diorama position, scale, and rotation');
  resetPoseBtn.addEventListener('click', () => callbacks.onResetPose());
  poseBtns.append(snapBtn, resetPoseBtn);

  transformRow.append(scaleWrap, yawWrap, poseBtns);

  // Section 3: Lighting & Shadow Controls + Readout
  const lightRow = document.createElement('div');
  lightRow.className = 'ar-dock-row ar-drawer-divider';

  const presetGroup = document.createElement('div');
  presetGroup.className = 'ar-preset-group';
  presetGroup.setAttribute('role', 'group');
  presetGroup.setAttribute('aria-label', 'Room lighting presets');

  const presetButtons = new Map<LightingPresetId, HTMLButtonElement>();
  for (const item of PRESET_ITEMS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = item.id === 'auto' ? 'ar-chip ar-chip-active' : 'ar-chip';
    b.textContent = item.label;
    b.setAttribute('aria-pressed', item.id === 'auto' ? 'true' : 'false');
    b.setAttribute('aria-label', `Lighting mode: ${item.label}`);
    b.addEventListener('click', () => {
      setPresetActive(item.id);
      callbacks.onSelectPreset(item.id);
    });
    presetGroup.appendChild(b);
    presetButtons.set(item.id, b);
  }

  const brightWrap = document.createElement('label');
  brightWrap.className = 'ar-slider-wrap';
  const brightLabel = document.createElement('span');
  brightLabel.textContent = 'Ambient 100%';
  const brightInput = document.createElement('input');
  brightInput.type = 'range';
  brightInput.min = '20';
  brightInput.max = '150';
  brightInput.step = '5';
  brightInput.value = '100';
  brightInput.setAttribute('aria-label', 'Room ambient light brightness');
  brightInput.addEventListener('input', () => {
    const v = Number(brightInput.value);
    brightLabel.textContent = `Ambient ${v}%`;
    callbacks.onBrightnessChange(v / 100);
  });
  brightWrap.append(brightLabel, brightInput);

  const angleWrap = document.createElement('label');
  angleWrap.className = 'ar-slider-wrap';
  const angleLabel = document.createElement('span');
  angleLabel.textContent = 'Angle 0°';
  const angleInput = document.createElement('input');
  angleInput.type = 'range';
  angleInput.min = '-120';
  angleInput.max = '120';
  angleInput.step = '5';
  angleInput.value = '0';
  angleInput.setAttribute('aria-label', 'Light direction angle');
  angleInput.addEventListener('input', () => {
    const deg = Number(angleInput.value);
    angleLabel.textContent = `Angle ${deg}°`;
    callbacks.onAzimuthChange(deg);
  });
  angleWrap.append(angleLabel, angleInput);

  const lightReadout = document.createElement('div');
  lightReadout.className = 'ar-readout';
  lightReadout.setAttribute('aria-live', 'polite');
  lightReadout.textContent = 'Bright · 100% · Shadow 0.34 · Desk Preview';

  lightRow.append(presetGroup, brightWrap, angleWrap, lightReadout);

  drawer.append(sceneRow, transformRow, lightRow);
  dockWrap.append(slimBar, drawer);
  root.appendChild(dockWrap);
  document.body.appendChild(root);

  let drawerOpen = false;
  let calloutTimer: number | null = null;

  const setDrawerOpen = (open: boolean) => {
    drawerOpen = open;
    dockWrap.classList.toggle('is-drawer-closed', !drawerOpen);
    drawerBtn.setAttribute('aria-expanded', String(drawerOpen));
    drawerBtn.classList.toggle('ar-btn-active', drawerOpen);
    document.body.dataset.drawer = drawerOpen ? 'open' : 'closed';
  };
  document.body.dataset.drawer = 'closed';
  drawerBtn.addEventListener('click', () => setDrawerOpen(!drawerOpen));

  const setAudioVisual = (enabled: boolean) => {
    audioBtn.textContent = enabled ? 'Siren: On' : 'Siren';
    audioBtn.setAttribute('aria-pressed', String(enabled));
    audioBtn.classList.toggle('ar-btn-active', enabled);
  };

  const setOrbitVisual = (active: boolean) => {
    orbitBtn.textContent = active ? 'Orbit: On' : 'Orbit';
    orbitBtn.setAttribute('aria-pressed', String(active));
    orbitBtn.classList.toggle('ar-btn-active', active);
  };

  const setPlaceModeVisual = (active: boolean) => {
    placeBtn.textContent = active ? 'Done Place' : 'Place';
    placeBtn.setAttribute('aria-pressed', String(active));
    placeBtn.classList.toggle('ar-btn-place-active', active);
  };

  const setLocationActive = (location: LucknowLocationId) => {
    for (const [id, btn] of locationButtons) {
      const active = id === location;
      btn.classList.toggle('ar-chip-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    const meta = LOCATION_ITEMS.find((i) => i.id === location);
    if (meta) {
      eyebrow.textContent = meta.eyebrow;
    }
    document.body.dataset.location = location;
  };

  const setPresetActive = (preset: LightingPresetId) => {
    for (const [id, btn] of presetButtons) {
      const active = id === preset;
      btn.classList.toggle('ar-chip-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
  };

  return {
    updateStatus(telemetry, anchorStatus) {
      const modeTag = telemetry.source === 'live-xr' ? 'Live XR' : telemetry.roomCondition;
      lightReadout.textContent = `${modeTag} · ${telemetry.ambientPercent}% · Shadow ${telemetry.shadowOpacity.toFixed(2)} · ${anchorStatus}`;
      document.body.dataset.roomCondition = telemetry.roomCondition.toLowerCase();
      document.body.dataset.ambientPercent = String(telemetry.ambientPercent);
      document.body.dataset.shadowOpacity = telemetry.shadowOpacity.toFixed(2);
      document.body.dataset.anchorStatus = anchorStatus;
    },
    updateGameHud(snapshot, charge01, isCharging) {
      scoreEl.textContent = `Score ${snapshot.score.toLocaleString()}`;
      bestEl.textContent = `Best ${snapshot.bestScore.toLocaleString()}`;
      document.body.dataset.score = String(snapshot.score);
      document.body.dataset.bestScore = String(snapshot.bestScore);
      document.body.dataset.combo = String(snapshot.combo);

      if (snapshot.combo > 1) {
        comboPill.hidden = false;
        comboPill.textContent = `×${snapshot.combo}`;
        comboBarTrack.hidden = false;
        comboBarFill.style.width = `${Math.round(snapshot.comboRemaining01 * 100)}%`;
      } else {
        comboPill.hidden = true;
        comboBarTrack.hidden = snapshot.combo === 0;
        if (snapshot.combo === 1) {
          comboBarTrack.hidden = false;
          comboBarFill.style.width = `${Math.round(snapshot.comboRemaining01 * 100)}%`;
        }
      }

      const pct = Math.round(charge01 * 100);
      chargeFill.style.width = `${pct}%`;
      nitroBtn.classList.toggle('is-charging', isCharging);
      nitroBtn.classList.toggle('is-overdrive', isCharging && snapshot.isOverdriveReady);
      nitroLabel.textContent = isCharging
        ? snapshot.isOverdriveReady
          ? 'OVERDRIVE!'
          : `Boost ${pct}%`
        : 'Hold Nitro';
    },
    showCallout(text, tier) {
      calloutEl.textContent = text;
      calloutEl.dataset.tier = tier;
      calloutEl.hidden = false;
      if (calloutTimer !== null) {
        window.clearTimeout(calloutTimer);
      }
      calloutTimer = window.setTimeout(() => {
        calloutEl.hidden = true;
        calloutTimer = null;
      }, 2200);
    },
    syncTransformSliders(scale, yawDeg) {
      const clampedScale = Math.max(0.55, Math.min(2.2, scale));
      scaleInput.value = clampedScale.toFixed(2);
      scaleLabel.textContent = `Scale ${clampedScale.toFixed(2)}×`;
      const normDeg = Math.round((((yawDeg + 180) % 360) + 360) % 360 - 180);
      yawInput.value = String(normDeg);
      yawLabel.textContent = `Rotate ${normDeg}°`;
    },
    setAudioState: setAudioVisual,
    setOrbitState: setOrbitVisual,
    setPlaceModeState: setPlaceModeVisual,
    setLocationActive,
    setPresetActive,
    setVisible(visible: boolean) {
      root.classList.toggle('is-hidden', !visible);
    },
    toggleDrawer() {
      setDrawerOpen(!drawerOpen);
    },
    dispose() {
      if (calloutTimer !== null) {
        window.clearTimeout(calloutTimer);
      }
      root.remove();
    },
  };
}
