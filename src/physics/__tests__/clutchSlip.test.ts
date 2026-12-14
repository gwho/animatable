/**
 * B1 (#39) regression: clutch slip power must use the gearbox input shaft's
 * signed speed. Found at 960fbb1: the slip speed was taken from the clamped
 * engine-side speed max(0, direction·v), so a car moving against the selected
 * gear (R at +100 km/h, or rolling back in D) reported the slip as if the input
 * shaft were stationary. Clutch dissipation is P = τ_c·(ω_engine − ω_input),
 * with ω_input signed (relative speed of the two clutch faces).
 *
 * Every expected number below is hand-calculated from the published constants
 * (drivetrain.ts, powertrains.ts), never read back from the code under test.
 */
import { describe, expect, it } from 'vitest';
import {
  FIXED_DT,
  createIceDrivetrainState,
  createSimulationStore,
  stepIceDrivetrain,
  type IceDrivetrainInput,
} from '../index';

const TWO_PI_OVER_60 = (2 * Math.PI) / 60;

/**
 * Hand check, R selected at +100 km/h, full throttle, auto-slip clutch:
 *   slip target       = 800 + 1·(2,800 − 800) (idle + throttle·span) = 2,800 rpm
 *   engine torque     = 180 + 180·smoothstep(800, 3,800, 2,800)
 *                     = 180 + 180·(3·(2/3)² − 2·(2/3)³) = 180 + 180·20/27 = 313.333… N·m
 *   wheel speed       = (100/3.6 m/s) / 0.32 m                    = 86.8056 rad/s
 *   input shaft       = −86.8056 · 3.4 · 3.5 = −1,032.99 rad/s    = −9,864.3 rpm
 *   slip power (true) = 313.333 · (293.215 + 1,032.99) rad/s      ≈ 415.5 kW
 *   slip power (bug)  = 313.333 · 293.215 rad/s                    ≈ 91.9 kW
 */
const SLIP_TARGET_RPM = 2_800;
const TORQUE_AT_2800_NM = 180 + (180 * 20) / 27;
const R_AT_100_INPUT_RPM = -((100 / 3.6 / 0.32) * 3.4 * 3.5) / TWO_PI_OVER_60;
const R_AT_100_SLIP_W = TORQUE_AT_2800_NM * (SLIP_TARGET_RPM - R_AT_100_INPUT_RPM) * TWO_PI_OVER_60;

function input(overrides: Partial<IceDrivetrainInput>): IceDrivetrainInput {
  return {
    velocityMps: 0,
    throttle: 1,
    gearMode: 'auto',
    clutchMode: 'auto-slip',
    gearSelector: 'D',
    dt: FIXED_DT,
    ...overrides,
  };
}

describe('B1: clutch slip power against the selected direction', () => {
  it('correctness: the hand check itself (−9,864 rpm input shaft, ≈ 415.5 kW)', () => {
    expect(R_AT_100_INPUT_RPM).toBeCloseTo(-9_864.3, 1);
    expect(R_AT_100_SLIP_W / 1000).toBeCloseTo(415.5, 1);
  });

  it('correctness: R at +100 km/h, full throttle — input shaft is signed and slip power ≈ 415.5 kW', () => {
    const s = createIceDrivetrainState();
    stepIceDrivetrain(s, input({ velocityMps: 100 / 3.6, gearSelector: 'R' }));
    expect(s.clutchState).toBe('slipping');
    expect(s.engineRpm).toBe(SLIP_TARGET_RPM);
    expect(Math.abs(s.inputShaftRpm - R_AT_100_INPUT_RPM)).toBeLessThan(1e-9);
    // Relative 1e-12: same arithmetic in a different order.
    expect(Math.abs(s.clutchSlipPowerW - R_AT_100_SLIP_W) / R_AT_100_SLIP_W).toBeLessThan(1e-12);
    expect(Math.abs(s.clutchEnergyJ - R_AT_100_SLIP_W * FIXED_DT) / (R_AT_100_SLIP_W * FIXED_DT)).toBeLessThan(1e-12);
  });

  it('correctness: rolling back at −2 m/s in D, 1st gear, half throttle', () => {
    // slip target = 800 + 0.5·(2,800 − 800) = 1,800 rpm; torque = 0.5·(180 + 180·smoothstep(800, 3,800, 1,800))
    //             = 0.5·(180 + 180·0.25926) = 113.333 N·m; input = −(2/0.32)·3.8·3.5 rad/s = −793.8 rpm
    //   slip power = 113.333 · (1,800 + 793.8) rpm · 2π/60 ≈ 30.78 kW (bug: 113.333 · 1,800 rpm ≈ 21.36 kW)
    const t = (1_800 - 800) / 3_000;
    const torque = 0.5 * (180 + 180 * (3 * t * t - 2 * t * t * t));
    const inputRpm = -((2 / 0.32) * 3.8 * 3.5) / TWO_PI_OVER_60; // −793.8 rpm
    const s = createIceDrivetrainState();
    stepIceDrivetrain(s, input({ velocityMps: -2, throttle: 0.5 }));
    expect(s.clutchState).toBe('slipping');
    expect(s.engineRpm).toBe(1_800);
    expect(Math.abs(s.inputShaftRpm - inputRpm)).toBeLessThan(1e-9);
    const expected = torque * (1_800 - inputRpm) * TWO_PI_OVER_60;
    expect(Math.abs(s.clutchSlipPowerW - expected) / expected).toBeLessThan(1e-12);
  });

  it('correctness: a stationary car in R reports +0 rpm on the input shaft, never −0', () => {
    const s = createIceDrivetrainState();
    stepIceDrivetrain(s, input({ velocityMps: 0, gearSelector: 'R' }));
    expect(Object.is(s.inputShaftRpm, 0)).toBe(true);
  });

  it('correctness: a locked clutch keeps both faces at one speed when moving against the gear', () => {
    // Locked clutch + R at +100 km/h: the clamped engine side reads 0 rpm, the
    // engine stalls, and the input shaft must report the same 0 rpm, not −9,864.
    const s = createIceDrivetrainState();
    stepIceDrivetrain(s, input({ velocityMps: 100 / 3.6, gearSelector: 'R', clutchMode: 'locked-clutch' }));
    expect(s.clutchState).toBe('locked');
    expect(s.inputShaftRpm).toBe(s.engineRpm);
    expect(s.isStalled).toBe(true);
    stepIceDrivetrain(s, input({ velocityMps: 100 / 3.6, gearSelector: 'R', clutchMode: 'locked-clutch' }));
    expect(s.clutchState).toBe('locked');
    expect(s.engineRpm).toBe(0);
    expect(s.inputShaftRpm).toBe(s.engineRpm);
    expect(s.clutchSlipPowerW).toBe(0);
  });

  it('correctness: a stalled engine with the clutch released leaves the input shaft to the wheels (signed)', () => {
    const s = createIceDrivetrainState();
    s.isStalled = true;
    stepIceDrivetrain(s, input({ velocityMps: 100 / 3.6, gearSelector: 'R' }));
    expect(s.clutchState).toBe('open');
    expect(s.engineRpm).toBe(0);
    expect(Math.abs(s.inputShaftRpm - R_AT_100_INPUT_RPM)).toBeLessThan(1e-9);
  });

  it('correctness: forward launch unchanged — slip power still τ·(ω_target − ω_input) with ω_input ≥ 0', () => {
    const store = createSimulationStore({ initialControls: { throttle: 1 } });
    const { ice } = store.getMutableState();
    let energy = 0;
    for (let i = 0; i < 120; i += 1) {
      store.step(FIXED_DT);
      expect(ice.inputShaftRpm).toBeGreaterThanOrEqual(0);
      if (ice.clutchState === 'slipping') {
        const expected = ice.engineTorqueNm * (ice.engineRpm - ice.inputShaftRpm) * TWO_PI_OVER_60;
        expect(Math.abs(ice.clutchSlipPowerW - expected)).toBeLessThanOrEqual(1e-9 * Math.max(1, expected));
      }
      energy += ice.clutchSlipPowerW * FIXED_DT;
    }
    expect(Math.abs(ice.clutchEnergyJ - energy)).toBeLessThan(1e-6);
  });
});
