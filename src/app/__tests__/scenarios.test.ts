import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ICE_STALL_RPM, createSimulationStore } from '../../physics';
import {
  FW_ENABLE_DELAY_MS,
  REVERSE_DELAY_MS,
  STALL_DEMO_SPEED_MPS,
  SWEEP_RATE_RPM_PER_S,
  SWEEP_TARGET_RPM,
  createScenarioRunner,
} from '../scenarios';
import { createUiPrefsStore } from '../uiPrefs';

function setup() {
  const store = createSimulationStore();
  const prefs = createUiPrefsStore();
  const runner = createScenarioRunner(store, prefs, {
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  });
  return { store, prefs, runner };
}

describe('guided scenarios', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('A: standing launch — full throttle, flat, from rest, playing on Module 1', () => {
    const { store, runner } = setup();
    store.setControls({ throttle: 0.3, gradePercent: 9 });
    store.step();
    runner.run('A');
    const s = store.getMutableState();
    expect(s.controls).toMatchObject({ throttle: 1, gradePercent: 0, gearSelector: 'D', iceClutchMode: 'auto-slip' });
    expect(s.timeS).toBe(0);
    expect(s.isPlaying).toBe(true);
    expect(s.activeModule).toBe('drag-strip');
  });

  it('B: locked clutch at 5 km/h drags the engine below 750 rpm and stalls it, on Module 2', () => {
    const { store, runner } = setup();
    runner.run('B');
    const s = store.getMutableState();
    expect(s.activeModule).toBe('drivetrain');
    expect(s.controls.iceClutchMode).toBe('locked-clutch');
    expect(s.ice.velocityMps).toBeCloseTo(STALL_DEMO_SPEED_MPS, 12);
    store.step();
    expect(s.ice.isStalled).toBe(true);
    expect(s.ice.engineRpm).toBeLessThan(ICE_STALL_RPM);
    expect(s.ice.engineRpm).toBeGreaterThan(0); // the wheels are still turning the crank
  });

  it('C: sweeps to 16,000 rpm without field weakening, then enables it, on Module 3', () => {
    const { store, prefs, runner } = setup();
    runner.run('C');
    expect(store.getMutableState().activeModule).toBe('magnetic-field');
    expect(store.getMutableState().controls.fieldWeakening).toBe(false);
    expect(prefs.get()).toMatchObject({ motorSource: 'manual', motorTargetRpm: 0, motorRampRpmPerS: SWEEP_RATE_RPM_PER_S, motorResetToken: 1 });
    vi.advanceTimersByTime(1);
    expect(prefs.get().motorTargetRpm).toBe(SWEEP_TARGET_RPM);
    // The sweep reaches 16,000 rpm before field weakening switches on.
    expect((SWEEP_TARGET_RPM / SWEEP_RATE_RPM_PER_S) * 1000).toBeLessThan(FW_ENABLE_DELAY_MS);
    vi.advanceTimersByTime(FW_ENABLE_DELAY_MS);
    expect(store.getMutableState().controls.fieldWeakening).toBe(true);
  });

  it('C: every run signals a motor reset, even when the motor is already spinning', () => {
    const { prefs, runner } = setup();
    prefs.set({ motorTargetRpm: 14_000 });
    runner.run('C');
    runner.run('C');
    expect(prefs.get().motorResetToken).toBe(2);
    expect(prefs.get().motorTargetRpm).toBe(0);
  });

  it('D: D → R in 0.2× slow motion with a fresh model, on Module 4', () => {
    const { store, prefs, runner } = setup();
    store.setGearSelector('R');
    runner.run('D');
    expect(store.getMutableState().controls.gearSelector).toBe('D');
    expect(prefs.get().reverseTimeScale).toBe(0.2);
    expect(prefs.get().reverseResetToken).toBe(1);
    expect(store.getMutableState().activeModule).toBe('reverse');
    vi.advanceTimersByTime(REVERSE_DELAY_MS);
    expect(store.getMutableState().controls.gearSelector).toBe('R');
  });

  it('D at 100 km/h (B2): the paused store refuses R in both cars at selection time, with no step', () => {
    const { store, runner } = setup();
    store.setVehicleSpeed(100 / 3.6);
    runner.run('D');
    vi.advanceTimersByTime(REVERSE_DELAY_MS);
    const ui = store.getUiSnapshot();
    expect(ui.controls.gearSelector).toBe('R');
    expect(ui.ice.isDirectionInhibited).toBe(true);
    expect(ui.ev.isDirectionInhibited).toBe(true);
    expect(store.getMutableState().stepCount).toBe(0);
  });

  it('D from rest (B2): R engages normally', () => {
    const { store, runner } = setup();
    runner.run('D');
    vi.advanceTimersByTime(REVERSE_DELAY_MS);
    expect(store.getUiSnapshot().ice.isDirectionInhibited).toBe(false);
    expect(store.getUiSnapshot().ev.isDirectionInhibited).toBe(false);
  });

  it('starting another scenario cancels the previous one’s pending steps', () => {
    const { store, prefs, runner } = setup();
    runner.run('C');
    runner.run('D');
    vi.advanceTimersByTime(10_000);
    expect(prefs.get().motorTargetRpm).toBe(0); // C's sweep never fired
    expect(store.getMutableState().controls.fieldWeakening).toBe(false); // C's FW enable never fired
    expect(store.getMutableState().controls.gearSelector).toBe('R'); // D's own step still ran
  });
});
