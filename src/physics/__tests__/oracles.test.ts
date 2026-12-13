/**
 * Correctness tests: analytic oracles. Each expected value comes from a
 * closed-form solution or a hand calculation, never from running the code.
 * If one of these fails, the model is wrong (or the oracle's assumptions no
 * longer hold, which the failing test must explain). Contrast with the
 * characterisation tests in baselines.test.ts, which only pin today's output.
 */
import { describe, expect, it } from 'vitest';
import {
  EV_DRIVETRAIN_EFFICIENCY,
  EV_REDUCTION_RATIO,
  EV_STALL_TORQUE_NM,
  FIXED_DT,
  ICE_DRIVETRAIN_EFFICIENCY,
  ICE_FINAL_DRIVE,
  ICE_LOCKED_GEAR,
  ICE_PEAK_TORQUE_NM,
  ICE_PEAK_TORQUE_RPM,
  VEHICLE_PARAMS,
  computeLongitudinalForces,
  createEvDrivetrainState,
  createIceDrivetrainState,
  createSimulationStore,
  getIceGearRatio,
  integrateLongitudinal,
  rpmToRadPerS,
  stepEvDrivetrain,
  stepIceDrivetrain,
} from '../index';

const { massKg: m, gravityMps2: g, rollingResistanceCoefficient: crr, wheelRadiusM: r } = VEHICLE_PARAMS;
/** Aerodynamic coefficient k in F_aero = −k·v·|v|: ½ρC_dA = 0.39445 kg/m. */
const k = 0.5 * VEHICLE_PARAMS.airDensityKgM3 * VEHICLE_PARAMS.dragCoefficient * VEHICLE_PARAMS.frontalAreaM2;
/** Kinetic rolling resistance on flat ground, C_rr·m·g = 194.238 N. */
const rollingN = crr * m * g;

function closeTo(actual: number, expected: number, tol: number): void {
  expect(Math.abs(actual - expected), `actual ${actual}, expected ${expected}`).toBeLessThanOrEqual(tol);
}

describe('correctness: integrator against closed-form motion', () => {
  it('correctness: constant 2 m/s² for 5 s from rest covers x = ½at² = 25 m', () => {
    // The trapezoidal distance update is exact for constant acceleration, so
    // only rounding remains: 300 additions of ~1e-15 relative error each.
    // Tolerance 1e-9 m.
    const s = { velocityMps: 0, distanceM: 0 };
    for (let i = 0; i < 300; i += 1) integrateLongitudinal(s, 2, FIXED_DT);
    closeTo(s.velocityMps, 10, 1e-9);
    closeTo(s.distanceM, 25, 1e-9);
  });

  it('correctness: EV launch matches v(t) = √(A/k)·tanh(t√(Ak)/m) and the error halves with dt (first order)', () => {
    // Below base speed the EV pushes a constant F = τ·G·η/r = 400·9·0.95/0.32
    // = 10,687.5 N. With A = F − C_rr·m·g, m·dv/dt = A − k·v², whose solution
    // from rest is the tanh above. At t = 1.5 s the car is at ≈9.53 m/s,
    // well under base speed (≈16.76 m/s), so the force really is constant.
    const F = (EV_STALL_TORQUE_NM * EV_REDUCTION_RATIO * EV_DRIVETRAIN_EFFICIENCY) / r;
    const A = F - rollingN;
    const T = 1.5;
    const vExact = Math.sqrt(A / k) * Math.tanh((T * Math.sqrt(A * k)) / m);
    closeTo(vExact, 9.5284668, 1e-6); // hand value, guards the oracle itself

    const errorAt = (hz: number): number => {
      const store = createSimulationStore({ initialControls: { throttle: 1 } });
      for (let i = 0; i < T * hz; i += 1) store.step(1 / hz);
      return store.getMutableState().ev.velocityMps - vExact;
    };
    const e60 = errorAt(60);
    const e120 = errorAt(120);
    // Explicit Euler on a concave v(t) overshoots by O(dt): measured +1.8e-4 m/s.
    expect(e60).toBeGreaterThan(0);
    expect(e60).toBeLessThan(2e-4);
    // First-order convergence: halving dt halves the error (ratio 2 ± 10 %).
    expect(e60 / e120).toBeGreaterThanOrEqual(1.8);
    expect(e60 / e120).toBeLessThanOrEqual(2.2);
  });

  it('correctness: coast-down from 30 m/s stops at x = (m/2k)·ln(1 + k·v₀²/(C_rr·m·g)) ≈ 2,174.04 m', () => {
    // m·v·dv/dx = −(C_rr·m·g + k·v²) integrates to the closed form above.
    // The O(dt) global error is 0.155 m at 60 Hz (measured), so tolerance 0.2 m.
    const xExact = (m / (2 * k)) * Math.log(1 + (k * 30 * 30) / rollingN);
    closeTo(xExact, 2174.0444, 1e-3); // hand value
    const store = createSimulationStore({ initialControls: { throttle: 0 } });
    store.setVehicleSpeed(30);
    const { ev } = store.getMutableState();
    for (let i = 0; i < 400 * 60 && ev.velocityMps > 0; i += 1) store.step(FIXED_DT);
    expect(ev.velocityMps).toBe(0);
    closeTo(ev.distanceM, xExact, 0.2);
  });
});

describe('correctness: force terms by hand', () => {
  it('correctness: at rest on a 10 % grade the car rolls back at a = −g(sin θ − C_rr cos θ) = −0.858996 m/s²', () => {
    // θ = atan(0.10); sin θ = 0.0995037, cos θ = 0.9950372.
    // Static friction opposes the grade up to its limit C_rr·m·g·cos θ, which
    // is smaller than m·g·sin θ, so the car accelerates backwards.
    // Hand value to 6 significant figures, so tolerance 1e-5 m/s².
    const f = computeLongitudinalForces(0, 0, 10);
    closeTo(f.accelerationMps2, -0.858996, 1e-5);
  });

  it('correctness: aerodynamic drag opposes motion in both directions, F = −k·v·|v|', () => {
    // k·20² = 0.39445 · 400 = 157.78 N. Tolerance 1e-9 N (one multiplication chain).
    closeTo(computeLongitudinalForces(0, 20, 0).aeroN, -157.78, 1e-9);
    closeTo(computeLongitudinalForces(0, -20, 0).aeroN, 157.78, 1e-9);
  });

  it('correctness: EV wheel torque below base speed is τ·G·η = 400 · 9 · 0.95 = 3,420 N·m', () => {
    const state = createEvDrivetrainState();
    const wheel = stepEvDrivetrain(state, { velocityMps: 5, throttle: 1, fieldWeakening: true, gearSelector: 'D' });
    closeTo(wheel, 3420, 1e-9);
    closeTo(wheel / r, 10687.5, 1e-9); // F = τ·G·η / r
  });

  it('correctness: ICE wheel torque at peak torque in locked 4th is 360 · 1.3 · 3.5 · 0.88 = 1,441.44 N·m', () => {
    // Choose the road speed that puts the crank exactly at 3,800 rpm.
    const overall = getIceGearRatio(ICE_LOCKED_GEAR) * ICE_FINAL_DRIVE;
    const v = (rpmToRadPerS(ICE_PEAK_TORQUE_RPM) / overall) * r;
    const state = createIceDrivetrainState();
    const wheel = stepIceDrivetrain(state, {
      velocityMps: v,
      throttle: 1,
      gearMode: 'locked-4th',
      clutchMode: 'locked-clutch',
      gearSelector: 'D',
      dt: FIXED_DT,
    });
    closeTo(state.engineRpm, 3800, 1e-9);
    closeTo(wheel, ICE_PEAK_TORQUE_NM * overall * ICE_DRIVETRAIN_EFFICIENCY, 1e-9);
    closeTo(wheel, 1441.44, 1e-9);
  });
});
