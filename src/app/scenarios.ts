/**
 * Guided scenarios: one click configures the simulation + UI prefs and jumps
 * to the module that shows the effect. Built as a factory over injected
 * stores and timers so it is unit-testable without a browser.
 */
import type { SimulationStore, ViewId } from '../physics';
import type { UiPrefsStore } from './uiPrefs';

export type ScenarioId = 'A' | 'B' | 'C' | 'D';

export interface ScenarioInfo {
  id: ScenarioId;
  title: string;
  detail: string;
  module: ViewId;
}

export const SCENARIOS: readonly ScenarioInfo[] = [
  {
    id: 'A',
    title: 'Standing Launch (0–100 km/h)',
    detail: '100% throttle, flat road, both cars from rest. Watch the ICE shift interrupts.',
    module: 'drag-strip',
  },
  {
    id: 'B',
    title: 'Why ICE Stalls Without a Clutch',
    detail: 'Clutch locked at 5 km/h: the wheels drag the crank below 750 rpm.',
    module: 'drivetrain',
  },
  {
    id: 'C',
    title: 'Breaking the 4,500 RPM Voltage Ceiling',
    detail: 'Sweep the motor to 16,000 rpm without field weakening, then switch it on.',
    module: 'magnetic-field',
  },
  {
    id: 'D',
    title: 'Instant Electronic Reverse',
    detail: 'D → R in 0.2× slow motion: idler interlock vs. firmware phase swap (refused while the cars are moving fast).',
    module: 'reverse',
  },
];

/** Scenario B: road speed at which the locked clutch drops the engine below stall. */
export const STALL_DEMO_SPEED_MPS = 5 / 3.6;
/** Scenario C: sweep target and rate (rpm, rpm/s), and when field weakening switches on (ms). */
export const SWEEP_TARGET_RPM = 16_000;
export const SWEEP_RATE_RPM_PER_S = 5_000;
export const FW_ENABLE_DELAY_MS = 4_200;
/** Scenario D: how long Drive runs before the selector is moved to Reverse (ms). */
export const REVERSE_DELAY_MS = 1_500;

export interface TimerApi {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export interface ScenarioRunner {
  run(id: ScenarioId): void;
  /** Cancels any pending scenario steps (e.g. when another scenario starts). */
  cancel(): void;
}

export function createScenarioRunner(store: SimulationStore, prefs: UiPrefsStore, timers: TimerApi): ScenarioRunner {
  let pending: unknown[] = [];
  const later = (ms: number, fn: () => void): void => {
    pending.push(timers.setTimeout(fn, ms));
  };
  const cancel = (): void => {
    pending.forEach((h) => timers.clearTimeout(h));
    pending = [];
  };

  return {
    cancel,
    run(id) {
      cancel();
      switch (id) {
        case 'A':
          store.pause();
          store.reset();
          store.setControls({
            throttle: 1,
            gradePercent: 0,
            gearSelector: 'D',
            iceGearMode: 'auto',
            iceClutchMode: 'auto-slip',
            fieldWeakening: true,
            timeScale: 1,
          });
          store.setActiveModule('drag-strip');
          store.play();
          break;
        case 'B':
          store.pause();
          store.reset();
          store.setControls({
            throttle: 0.15,
            gradePercent: 0,
            gearSelector: 'D',
            iceGearMode: 'auto',
            iceClutchMode: 'locked-clutch',
            timeScale: 1,
          });
          store.setVehicleSpeed(STALL_DEMO_SPEED_MPS);
          store.setActiveModule('drivetrain');
          store.play();
          break;
        case 'C':
          store.pause();
          store.setFieldWeakening(false);
          // Restart the motor from standstill even if Module 3 is already spinning,
          // so every run visibly climbs through the 4,500 rpm ceiling.
          prefs.set({
            motorSource: 'manual',
            motorTargetRpm: 0,
            motorRampRpmPerS: SWEEP_RATE_RPM_PER_S,
            motorResetToken: prefs.get().motorResetToken + 1,
          });
          store.setActiveModule('magnetic-field');
          // Next tick: start the sweep from standstill so the climb through 4,500 rpm is visible.
          later(0, () => prefs.set({ motorTargetRpm: SWEEP_TARGET_RPM }));
          later(FW_ENABLE_DELAY_MS, () => store.setFieldWeakening(true));
          break;
        case 'D':
          store.pause();
          store.setGearSelector('D');
          prefs.set({ reverseTimeScale: 0.2, reverseResetToken: prefs.get().reverseResetToken + 1 });
          store.setActiveModule('reverse');
          later(REVERSE_DELAY_MS, () => store.setGearSelector('R'));
          break;
      }
    },
  };
}
