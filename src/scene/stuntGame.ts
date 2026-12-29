import type {LucknowLocationId} from './dioramaLogic';

export type StuntTier = 'hop' | 'turbo' | 'overdrive';

export interface StuntLaunchResult {
  tier: StuntTier;
  label: string;
  chargeUsed: number;
  pointsAwarded: number;
  combo: number;
  score: number;
  bestScore: number;
  isNewBest: boolean;
}

export interface StuntGameSnapshot {
  score: number;
  bestScore: number;
  combo: number;
  comboRemaining01: number;
  lastCallout: string;
  isOverdriveReady: boolean;
}

export const STUNT_COMBO_WINDOW_S = 5.0;
export const OVERDRIVE_THRESHOLD = 0.72;
export const MIN_TAP_CHARGE = 0.36;
export const CHARGE_FILL_RATE_PER_S = 1.05;
export const BEST_SCORE_STORAGE_KEY = 'lucknow_ar_best_score_v1';

/** Pure helper mapping hold charge 0..1 to stunt tier and base score. */
export function classifyStuntCharge(charge01: number): {
  tier: StuntTier;
  basePoints: number;
  label: string;
} {
  const c = Math.max(MIN_TAP_CHARGE, Math.min(1, charge01));
  if (c >= OVERDRIVE_THRESHOLD) {
    return {tier: 'overdrive', basePoints: 250, label: 'NITRO OVERDRIVE!'};
  }
  if (c >= 0.52) {
    return {tier: 'turbo', basePoints: 140, label: 'TURBO LAUNCH!'};
  }
  return {tier: 'hop', basePoints: 80, label: 'RAMP HOP'};
}

/**
 * Pure stunt-scoring state machine with hold-to-charge, combo window decay,
 * location flair bonus, and safe localStorage persistence.
 */
export class StuntGameEngine {
  private score = 0;
  private bestScore = 0;
  private combo = 0;
  private comboTimerS = 0;
  private lastCallout = '';

  constructor(initialBestScore = 0) {
    this.bestScore = Math.max(0, Math.floor(initialBestScore));
  }

  static loadBestScore(): number {
    try {
      if (typeof localStorage === 'undefined') return 0;
      const raw = localStorage.getItem(BEST_SCORE_STORAGE_KEY);
      const parsed = raw ? Number(raw) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
    } catch {
      return 0;
    }
  }

  static saveBestScore(best: number): void {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(Math.floor(best)));
    } catch {
      // Ignore storage errors in private/restricted browsers
    }
  }

  launch(charge01: number, location: LucknowLocationId): StuntLaunchResult {
    const effectiveCharge = Math.max(MIN_TAP_CHARGE, Math.min(1, charge01));
    const {tier, basePoints, label} = classifyStuntCharge(effectiveCharge);

    this.combo = this.comboTimerS > 0 ? Math.min(8, this.combo + 1) : 1;
    this.comboTimerS = STUNT_COMBO_WINDOW_S;

    const locationBonus = location === 'shaheed' ? 25 : 20;
    const chargeBonus = Math.round(effectiveCharge * 60);
    const pointsAwarded = (basePoints + chargeBonus + locationBonus) * this.combo;

    this.score += pointsAwarded;
    const isNewBest = this.score > this.bestScore;
    if (isNewBest) {
      this.bestScore = this.score;
      StuntGameEngine.saveBestScore(this.bestScore);
    }

    const locationTag = location === 'shaheed' ? 'Metro Flyover' : 'Rumi Arch';
    this.lastCallout =
      this.combo > 1
        ? `${label} · ${locationTag} ×${this.combo} (+${pointsAwarded})`
        : `${label} · ${locationTag} (+${pointsAwarded})`;

    return {
      tier,
      label: this.lastCallout,
      chargeUsed: effectiveCharge,
      pointsAwarded,
      combo: this.combo,
      score: this.score,
      bestScore: this.bestScore,
      isNewBest,
    };
  }

  update(dt: number, isAirborne: boolean): void {
    if (isAirborne || this.comboTimerS <= 0) return;
    this.comboTimerS = Math.max(0, this.comboTimerS - dt);
    if (this.comboTimerS === 0) {
      this.combo = 0;
    }
  }

  resetRun(): void {
    this.score = 0;
    this.combo = 0;
    this.comboTimerS = 0;
    this.lastCallout = '';
  }

  getSnapshot(chargeLevel01 = 0): StuntGameSnapshot {
    return {
      score: this.score,
      bestScore: this.bestScore,
      combo: this.combo,
      comboRemaining01: this.comboTimerS / STUNT_COMBO_WINDOW_S,
      lastCallout: this.lastCallout,
      isOverdriveReady: chargeLevel01 >= OVERDRIVE_THRESHOLD,
    };
  }
}
