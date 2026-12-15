import { describe, expect, it } from 'vitest';
import {
  getIceGearRatio,
  ICE_FINAL_DRIVE,
  ICE_GEAR_COUNT,
  ICE_SHIFT_DURATION_S,
  ICE_UPSHIFT_RPM,
  WHEEL_RADIUS_M,
  stepIceDrivetrain,
} from '../drivetrain';
import { createSimulationStore, type SimulationStore } from '../simulationStore';
import { computeLongitudinalForces } from '../vehicleDynamics';

/**
 * B9: the ICE upshift is an event at an exact time, not a step boundary.
 *
 * Onset t*: the instant the coupled engine speed reaches ICE_UPSHIFT_RPM, i.e.
 * the road speed reaches v*(g) = (6,200·2π/60)·r / (i_g·i_final). Within a step
 * the explicit Euler velocity is linear, v(t) = v₀ + a·(t − t₀), with a from the
 * forces at the step start, so t* = t₀ + (v* − v₀)/a (an exact identity of the
 * scheme, not an approximation of the physics). End: t* + 0.3 s.
 *
 * Observable without new state: while the shift runs, `shiftTimerS` is the time
 * left, so t_end = t₁ + shiftTimerS at every step end and t* = t_end − 0.3.
 * Tolerance 1e-9 s: the times are sums of a few dozen doubles near 20 s
 * (ulp ≈ 3.6e-15 s), so rounding stays below 1e-12 s; 1e-9 s leaves margin and
 * is still a million times below the old error (up to one step, ≥ 4 ms).
 */
const TOL_S = 1e-9;
/** Velocities: v ≈ 30 m/s, a few dozen operations, ulp ≈ 3.6e-15 m/s. */
const TOL_V = 1e-9;

function upshiftSpeedMps(gear: number): number {
  return ((ICE_UPSHIFT_RPM * 2 * Math.PI) / 60) * WHEEL_RADIUS_M / (getIceGearRatio(gear) * ICE_FINAL_DRIVE);
}

/** Wheel torque the ICE would deliver this step, from a copy (the store is not touched). */
function probeTorque(store: SimulationStore, dt: number): number {
  const st = store.getMutableState();
  const copy = { ...st.ice };
  return stepIceDrivetrain(copy, {
    velocityMps: st.ice.velocityMps,
    throttle: st.controls.throttle,
    gearMode: st.controls.iceGearMode,
    clutchMode: st.controls.iceClutchMode,
    gearSelector: st.controls.gearSelector,
    dt,
  });
}

interface ShiftRecord {
  fromGear: number;
  predictedOnsetS: number;
  onsetS: number;
  endS: number;
  /** End found in the step where the shift finished: t₀ + time left at that step's start. */
  measuredEndS: number;
  /** That step's bounds, to check the end lies within it. */
  endStep: readonly [number, number];
  restoredTorqueNm: number;
}

/** Full-throttle launch at `hz` for `seconds`; returns every upshift with its times. */
function launch(hz: number, seconds = 20, gradePercent = 0): { shifts: ShiftRecord[]; store: SimulationStore; splitChecks: number } {
  const dt = 1 / hz;
  const store = createSimulationStore({ initialControls: { throttle: 1, gradePercent } });
  const st = store.getMutableState();
  const shifts: ShiftRecord[] = [];
  let current: ShiftRecord | null = null;
  // The latest predicted crossing; kept until a shift starts, so a late onset is measured, not lost.
  let pending = Number.NaN;
  let splitChecks = 0;
  for (let k = 0; k < Math.round(seconds * hz); k += 1) {
    const t0 = st.timeS;
    const v0 = st.ice.velocityMps;
    const gear = st.ice.gear;
    let predicted = Number.NaN;
    if (!st.ice.isShifting && gear < ICE_GEAR_COUNT) {
      const a = computeLongitudinalForces(probeTorque(store, dt), v0, gradePercent).accelerationMps2;
      const vStar = upshiftSpeedMps(gear);
      if (a > 0 && v0 < vStar && v0 + a * dt >= vStar) predicted = t0 + (vStar - v0) / a;
      if (Number.isFinite(predicted)) pending = predicted;
    }
    const wasShifting = st.ice.isShifting;
    const remainingAtStart = st.ice.shiftTimerS;
    store.step(dt);
    const t1 = st.timeS;
    if (!wasShifting && st.ice.isShifting) {
      const endS = t1 + st.ice.shiftTimerS;
      current = {
        fromGear: gear,
        predictedOnsetS: pending,
        onsetS: endS - ICE_SHIFT_DURATION_S,
        endS,
        measuredEndS: Number.NaN,
        endStep: [Number.NaN, Number.NaN],
        restoredTorqueNm: Number.NaN,
      };
      pending = Number.NaN;
      // Split physics: drive torque up to t*, then zero torque from v* to t₁.
      // Only when this step's own prediction found the crossing (the store's case).
      if (Number.isFinite(predicted)) {
        const aZero = computeLongitudinalForces(0, upshiftSpeedMps(gear), gradePercent).accelerationMps2;
        expect(Math.abs(st.ice.velocityMps - (upshiftSpeedMps(gear) + aZero * (t1 - predicted)))).toBeLessThan(TOL_V);
        splitChecks += 1;
      }
    } else if (current && st.ice.isShifting) {
      expect(Math.abs(t1 + st.ice.shiftTimerS - current.endS)).toBeLessThan(TOL_S);
      expect(st.ice.wheelTorqueNm).toBe(0);
    } else if (current && wasShifting && !st.ice.isShifting) {
      // The end falls in this step, at t₀ + (time left at its start).
      current.measuredEndS = t0 + remainingAtStart;
      current.endStep = [t0, t1];
      current.restoredTorqueNm = st.ice.wheelTorqueNm;
      shifts.push(current);
      current = null;
    }
  }
  return { shifts, store, splitChecks };
}

const RATES = [30, 45, 60, 120, 240];

describe('B9: the upshift interrupt starts and ends at its exact times', () => {
  it.each(RATES)('onset is the in-step crossing of 6,200 rpm, not the next step start, at %i Hz', (hz) => {
    const { shifts, splitChecks } = launch(hz);
    expect(shifts.length).toBe(4);
    expect(splitChecks).toBe(4); // the speed check after each onset step really ran
    for (const s of shifts) {
      expect(Number.isFinite(s.predictedOnsetS)).toBe(true);
      expect(Math.abs(s.onsetS - s.predictedOnsetS)).toBeLessThan(TOL_S);
    }
  });

  it.each(RATES)('the interrupt lasts 0.300 s from the predicted crossing, not a whole number of steps, at %i Hz', (hz) => {
    for (const s of launch(hz).shifts) {
      // Measured where it happens (the step it finished in), against the independent onset.
      expect(Math.abs(s.measuredEndS - s.predictedOnsetS - ICE_SHIFT_DURATION_S)).toBeLessThan(TOL_S);
      expect(s.measuredEndS).toBeGreaterThan(s.endStep[0]);
      expect(s.measuredEndS).toBeLessThanOrEqual(s.endStep[1] + TOL_S);
    }
  });

  it('at 45 Hz the end falls inside a step, and the new gear drives for the rest of it', () => {
    const dt = 1 / 45;
    for (const s of launch(45).shifts) {
      expect(s.endStep[1] - s.measuredEndS).toBeGreaterThan(1e-6); // inside, not on a boundary
      expect(s.endStep[1] - s.endStep[0]).toBeCloseTo(dt, 12);
      expect(s.restoredTorqueNm).toBeGreaterThan(0);
    }
  });

  it('no event is skipped or applied twice: same shifts, same order, at every rate from 30 to 7,680 Hz', () => {
    for (const hz of [30, 45, 60, 120, 240, 480, 960, 1920, 3840, 7680]) {
      const { shifts, store } = launch(hz, 16);
      expect(shifts.map((s) => s.fromGear)).toEqual([1, 2, 3, 4]);
      expect(store.getMutableState().ice.gear).toBe(5);
    }
  });

  it('onset times converge smoothly, first order, as dt halves (no step-sized jitter left)', () => {
    // Before B9 the onset was late by a random part of a step, so successive
    // differences did not halve. Now only the trajectory before the shift moves it,
    // and explicit Euler is first order: each halving should halve the difference.
    const onsets = [60, 120, 240, 480].map((hz) => launch(hz, 16).shifts.map((s) => s.onsetS));
    for (let i = 0; i < 4; i += 1) {
      const t = onsets.map((run) => run[i] ?? Number.NaN);
      const d1 = (t[0] ?? 0) - (t[1] ?? 0);
      const d2 = (t[1] ?? 0) - (t[2] ?? 0);
      const d3 = (t[2] ?? 0) - (t[3] ?? 0);
      // Measured ratios 1.96–2.00; ±0.1 band around 2 (contract R13.5 style trust band).
      expect(Math.abs(d1 / d2 - 2)).toBeLessThan(0.1);
      expect(Math.abs(d2 / d3 - 2)).toBeLessThan(0.1);
    }
  });

  it('uphill (5 %) the split holds too: exact onset and 0.300 s duration at 45 Hz', () => {
    const { shifts } = launch(45, 25, 5);
    expect(shifts.length).toBeGreaterThan(0);
    for (const s of shifts) {
      expect(Math.abs(s.onsetS - s.predictedOnsetS)).toBeLessThan(TOL_S);
      expect(Math.abs(s.measuredEndS - s.predictedOnsetS - ICE_SHIFT_DURATION_S)).toBeLessThan(TOL_S);
    }
  });
});
