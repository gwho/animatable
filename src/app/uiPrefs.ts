/**
 * Tiny external store for UI state that lives outside any one component, so
 * guided scenarios (and the overview, which mounts several modules at once)
 * can drive it. Not physics: no simulation state lives here.
 *
 * `motorTargetRpm` may change at slider rate; components read it imperatively
 * (rAF / subscription effects) rather than re-rendering on it.
 */
import { useSyncExternalStore } from 'react';

export type MotorSource = 'manual' | 'live';
export type ReverseTimeScale = 1 | 0.2;

export interface UiPrefs {
  /** Module 3: commanded motor speed for the manual slider (rpm). */
  motorTargetRpm: number;
  /**
   * Module 3: when set, the displayed speed ramps to the target at this
   * constant rate (rpm/s) instead of easing — used for scenario sweeps.
   */
  motorRampRpmPerS: number | null;
  motorSource: MotorSource;
  /** Module 3: bump to snap the displayed motor speed back to 0 (scenario restart). */
  motorResetToken: number;
  /** Module 4: animation time scale. */
  reverseTimeScale: ReverseTimeScale;
  /** Module 4: bump to restart its kinematic model from Drive. */
  reverseResetToken: number;
}

export const DEFAULT_UI_PREFS: Readonly<UiPrefs> = Object.freeze({
  motorTargetRpm: 0,
  motorRampRpmPerS: null,
  motorSource: 'manual',
  motorResetToken: 0,
  reverseTimeScale: 1,
  reverseResetToken: 0,
});

export interface UiPrefsStore {
  get(): Readonly<UiPrefs>;
  set(patch: Partial<UiPrefs>): void;
  subscribe(listener: () => void): () => void;
}

export function createUiPrefsStore(initial: Partial<UiPrefs> = {}): UiPrefsStore {
  let prefs: Readonly<UiPrefs> = Object.freeze({ ...DEFAULT_UI_PREFS, ...initial });
  const listeners = new Set<() => void>();
  return {
    get: () => prefs,
    set(patch) {
      const next = { ...prefs, ...patch };
      if ((Object.keys(next) as (keyof UiPrefs)[]).every((k) => next[k] === prefs[k])) return;
      prefs = Object.freeze(next);
      for (const l of [...listeners]) l();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export const uiPrefs = createUiPrefsStore();

/** Re-renders only when the selected field changes (by Object.is). */
export function useUiPref<K extends keyof UiPrefs>(key: K): UiPrefs[K] {
  return useSyncExternalStore(uiPrefs.subscribe, () => uiPrefs.get()[key]);
}
