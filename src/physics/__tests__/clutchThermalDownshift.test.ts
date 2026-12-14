/**
 * W1-2 (Wave 1 retro): hand oracles for the clutch temperature model and the
 * auto-downshift threshold, which no test covered (mutants M21, M22 and M38
 * survived the probe at b47965f; see scripts/mutation-probe.mjs once #65 merges).
 *
 * Clutch model (drivetrain.ts, updateClutchTemperature), explicit Euler:
 *   T ← T + (P/C − (T − T_amb)/τ)·dt,  C = 2,500 J/K, τ = 30 s, T_amb = 40 °C.
 */
import { describe, expect, it } from 'vitest';
import {
  CLUTCH_AMBIENT_C,
  CLUTCH_COOLING_TAU_S,
  CLUTCH_HEAT_CAPACITY_J_PER_K,
  ICE_DOWNSHIFT_RPM,
  ICE_FINAL_DRIVE,
  WHEEL_RADIUS_M,
  createIceDrivetrainState,
  getIceGearRatio,
  getIceTorque,
  stepIceDrivetrain,
  type IceDrivetrainInput,
} from '../index';

const DT = 1 / 60;

function input(patch: Partial<IceDrivetrainInput>): IceDrivetrainInput {
  return { velocityMps: 0, throttle: 0, gearMode: 'auto', clutchMode: 'slip-clutch', gearSelector: 'D', dt: DT, ...patch };
}

describe('correctness: clutch temperature (hand oracles)', () => {
  it('the retyped constants are the ones in the code', () => {
    expect([CLUTCH_HEAT_CAPACITY_J_PER_K, CLUTCH_COOLING_TAU_S, CLUTCH_AMBIENT_C]).toEqual([2_500, 30, 40]);
  });

  it('correctness: with no slip a hot clutch cools toward ambient: 140 °C → 136.666… °C after one 1 s step', () => {
    // dT = −(140 − 40)/30 · 1 = −3.3333 K. In N the clutch is open, so slip power is 0.
    const s = createIceDrivetrainState();
    s.clutchTempC = 140;
    stepIceDrivetrain(s, input({ gearSelector: 'N', dt: 1 }));
    expect(s.clutchSlipPowerW).toBe(0);
    expect(s.clutchTempC).toBeCloseTo(140 - 100 / 30, 12);
  });

  it('correctness: after 30 s of cooling at 60 Hz the excess is 100·(1 − 1/1800)^1800 ≈ 36.778 K, near 100/e', () => {
    // Euler on dT/dt = −(T − T_amb)/τ multiplies the excess by (1 − dt/τ) each step.
    const s = createIceDrivetrainState();
    s.clutchTempC = 140;
    for (let i = 0; i < 1_800; i += 1) stepIceDrivetrain(s, input({ gearSelector: 'N' }));
    const expected = 100 * (1 - DT / 30) ** 1_800;
    expect(s.clutchTempC - 40).toBeCloseTo(expected, 9);
    expect(expected).toBeCloseTo(36.778, 3);
    expect(Math.abs(expected - 100 / Math.E)).toBeLessThan(0.02); // first-order error of the step
  });

  it('correctness: the first slipping step from rest heats by P·dt/C, with P = τ(2,800 rpm)·ω(2,800 rpm)', () => {
    // Full throttle from rest: the engine is held at the slip target 800 + 1·(2,800 − 800) = 2,800 rpm while
    // the input shaft is at 0, so slip speed = 2,800 rpm = 293.215 rad/s. Ambient start, so no cooling term.
    const s = createIceDrivetrainState();
    stepIceDrivetrain(s, input({ throttle: 1 }));
    const omega = (2_800 * 2 * Math.PI) / 60;
    const power = getIceTorque(2_800, 1) * omega;
    expect(s.clutchState).toBe('slipping');
    expect(s.clutchSlipPowerW).toBeCloseTo(power, 6);
    expect(s.clutchTempC - 40).toBeCloseTo((power * DT) / 2_500, 12);
  });
});

describe('correctness: auto downshift threshold (2,000 rpm)', () => {
  /** Road speed at which gear `g` turns the engine at `rpm`. */
  const speedFor = (g: number, rpm: number): number => ((rpm * 2 * Math.PI) / 60) * (WHEEL_RADIUS_M / (getIceGearRatio(g) * ICE_FINAL_DRIVE));

  it('the threshold constant is 2,000 rpm', () => {
    expect(ICE_DOWNSHIFT_RPM).toBe(2_000);
  });

  it('correctness: in 3rd at 1,990 rpm the gearbox drops to 2nd (2nd would turn 2,809 rpm, below the 5,500 ceiling)', () => {
    const s = createIceDrivetrainState();
    s.gear = 3;
    s.targetGear = 3;
    stepIceDrivetrain(s, input({ velocityMps: speedFor(3, 1_990), throttle: 0.2 }));
    expect(s.gear).toBe(2);
    expect(1_990 * (getIceGearRatio(2) / getIceGearRatio(3))).toBeCloseTo(2_809.41, 2);
  });

  it('correctness: in 3rd at 2,010 rpm it stays in 3rd', () => {
    const s = createIceDrivetrainState();
    s.gear = 3;
    s.targetGear = 3;
    stepIceDrivetrain(s, input({ velocityMps: speedFor(3, 2_010), throttle: 0.2 }));
    expect(s.gear).toBe(3);
  });

  it('correctness: in 3rd at 1,600 rpm (between 1,500 and 2,000) it still drops to 2nd', () => {
    const s = createIceDrivetrainState();
    s.gear = 3;
    s.targetGear = 3;
    stepIceDrivetrain(s, input({ velocityMps: speedFor(3, 1_600), throttle: 0.2 }));
    expect(s.gear).toBe(2);
  });
});
