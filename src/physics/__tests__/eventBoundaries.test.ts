import { describe, expect, it } from 'vitest';
import {
  ICE_GEAR_COUNT,
  ICE_SHIFT_DURATION_S,
  iceUpshiftSpeedMps,
  stepIceDrivetrain,
} from '../drivetrain';
import type { IceDrivetrainState } from '../types';
import { createSimulationStore, type SimulationStore } from '../simulationStore';
import { computeLongitudinalForces } from '../vehicleDynamics';

/**
 * Wave 4, W4-1 (debt register TD-1): the two event-loop boundaries Slice 11
 * teaches, each pinned by a behavioural test through the public store API.
 *
 *  1. The onset comparison `s <= input.dt` in `upshiftCrossingS`: a step that
 *     ends exactly on v* must start the shift at that instant (mutant M42).
 *  2. The event cap `MAX_ICE_EVENTS_PER_STEP`: one step can hold two events,
 *     a shift that ends and a new onset (mutant M41). Wave 3's retro first
 *     called this mutant "probably equivalent"; the owner's reproduction on
 *     9732d36 showed it is not, because `setVehicleSpeed` can put the car just
 *     below the next gear's v* while a shift is still running.
 *
 * Neither test uses the whole-state fingerprint, so both stay dedicated kills
 * under `--without-fingerprint` (contract R20.5).
 */

/** Same quantities as the store, so `s` below is bit-identical to the store's own. */
function iceInput(store: SimulationStore, dt: number) {
  const st = store.getMutableState();
  return {
    velocityMps: st.ice.velocityMps,
    throttle: st.controls.throttle,
    gearMode: st.controls.iceGearMode,
    clutchMode: st.controls.iceClutchMode,
    gearSelector: st.controls.gearSelector,
    dt,
  };
}

/** Acceleration the ICE would have over the next step, computed on a copy (the store is untouched). */
function probeAcceleration(store: SimulationStore, dt: number, ice: IceDrivetrainState = { ...store.getMutableState().ice }): number {
  const st = store.getMutableState();
  const torque = stepIceDrivetrain(ice, iceInput(store, dt));
  return computeLongitudinalForces(torque, st.ice.velocityMps, st.controls.gradePercent).accelerationMps2;
}

/** A full-throttle launch at 60 Hz, stopped at the start of the step in which `gear` would cross v*. */
function storeCruisingIn(gear: number): SimulationStore {
  const store = createSimulationStore({ initialControls: { throttle: 1 } });
  const st = store.getMutableState();
  const dt = 1 / 60;
  for (let k = 0; k < 60 * 60; k += 1) {
    const ice = st.ice;
    if (ice.gear === gear && !ice.isShifting && ice.velocityMps < iceUpshiftSpeedMps(gear) && ice.velocityMps + probeAcceleration(store, dt) * dt >= iceUpshiftSpeedMps(gear)) {
      return store;
    }
    store.step(dt);
  }
  throw new Error(`never reached gear ${gear} at 60 Hz`);
}

describe('W4-1: a step that ends exactly on the upshift speed starts the shift at that instant (M42)', () => {
  for (let gear = 1; gear < ICE_GEAR_COUNT; gear += 1) {
    it(`gear ${gear}: step length = (v* − v₀)/a gives an onset at the step end, with the full 0.3 s left`, () => {
      const store = storeCruisingIn(gear);
      const st = store.getMutableState();
      const vStar = iceUpshiftSpeedMps(gear);
      const v0 = st.ice.velocityMps;
      // The store's own formula and operands, so the crossing lands exactly on the step end
      // (the coupled torque does not depend on dt). If upshiftCrossingS is ever rewritten,
      // e.g. as (v* − v₀)·(1/a), rewrite this line the same way or the step may miss v* by an ulp.
      const s = (vStar - v0) / probeAcceleration(store, 1 / 60);
      expect(s).toBeGreaterThan(0);
      expect(s).toBeLessThan(1 / 60);

      store.step(s);

      // `<=` sees the crossing at h = s, starts the shift there, and no time is left
      // in the step: the whole 0.3 s still lies ahead. With `<` the step would end
      // unshifted on v*, and its end state would not show the shift that is due (the next
      // step would start it at the same instant; until TD-25, 2nd and 4th missed it).
      expect(st.ice.isShifting).toBe(true);
      expect(st.ice.targetGear).toBe(gear + 1);
      expect(st.ice.shiftTimerS).toBe(ICE_SHIFT_DURATION_S);
      // The step ended on v* (v ≈ 10–60 m/s, a handful of doubles: rounding ≪ 1e-9 m/s).
      expect(Math.abs(st.ice.velocityMps - vStar)).toBeLessThan(1e-9);
    });
  }
});

describe('W4-1: one step can hold two events, a shift end and a new onset (M41)', () => {
  /**
   * The owner's reproduction (Jesse, 2026-12-19, on 9732d36), through the public API:
   * default store at full throttle, 16 m/s, steps of 0.1, 0.1 and 0.05 s; then the
   * speed is set 0.02 m/s below v*(2) while the 1→2 shift still has 0.05 s to run,
   * and one more 0.1 s step is taken.
   */
  function reproduce(): { store: SimulationStore; before: IceDrivetrainState; v0: number } {
    const store = createSimulationStore({ initialControls: { throttle: 1 } });
    store.setVehicleSpeed(16);
    store.step(0.1);
    store.step(0.1);
    store.step(0.05);
    store.setVehicleSpeed(iceUpshiftSpeedMps(2) - 0.02);
    const st = store.getMutableState();
    return { store, before: { ...st.ice }, v0: st.ice.velocityMps };
  }

  it('the set-up: the 1→2 shift is still running, with less than one step left', () => {
    const { before } = reproduce();
    expect(before.isShifting).toBe(true);
    expect(before.targetGear).toBe(2);
    expect(before.shiftTimerS).toBeGreaterThan(0);
    expect(before.shiftTimerS).toBeLessThan(0.1);
  });

  it('the 2→3 shift starts inside the same 0.1 s step, at the time an independent split predicts', () => {
    const { store, before, v0 } = reproduce();
    const st = store.getMutableState();
    const dt = 0.1;

    // Prediction independent of the event loop (it reuses the force and drivetrain
    // functions, which other tests cover), sub-interval by sub-interval, explicit Euler:
    // 1. zero torque until the running shift ends, h₁ = time left;
    const h1 = before.shiftTimerS;
    const vEnd = v0 + computeLongitudinalForces(0, v0, st.controls.gradePercent).accelerationMps2 * h1;
    // 2. gear 2's torque from there until v*(2), s = (v* − v_end)/a₂;
    const gear2: IceDrivetrainState = { ...before, gear: 2, isShifting: false, shiftTimerS: 0 };
    const torque2 = stepIceDrivetrain(gear2, { ...iceInput(store, dt - h1), velocityMps: vEnd });
    const a2 = computeLongitudinalForces(torque2, vEnd, st.controls.gradePercent).accelerationMps2;
    const s = (iceUpshiftSpeedMps(2) - vEnd) / a2;
    expect(h1 + s).toBeLessThan(dt); // both events fall inside this one step
    // 3. the new shift then runs for the rest of the step.
    const expectedLeft = ICE_SHIFT_DURATION_S - (dt - h1 - s);

    store.step(dt);

    expect(st.ice.isShifting).toBe(true);
    expect(st.ice.gear).toBe(2);
    expect(st.ice.targetGear).toBe(3);
    // Owner's figure, 6 decimals. Recomputed from the raw constants alone in the R13.5
    // review: h₁ = 0.05 s, v_end = 24.700622 m/s, a₂ = 3.629432 m/s², s = 9.1437 ms,
    // left = 0.3 − (0.1 − 0.05 − 0.0091437) = 0.2591437 s. Then the split, to rounding.
    expect(st.ice.shiftTimerS).toBeCloseTo(0.259144, 6);
    expect(Math.abs(st.ice.shiftTimerS - expectedLeft)).toBeLessThan(1e-9);
    expect(st.ice.wheelTorqueNm).toBe(0);
  });

  it('the same step split at the shift end gives the same onset (the cap must not change the answer)', () => {
    const one = reproduce();
    one.store.step(0.1);
    const two = reproduce();
    two.store.step(two.before.shiftTimerS);
    two.store.step(0.1 - two.before.shiftTimerS);
    const a = one.store.getMutableState().ice;
    const b = two.store.getMutableState().ice;
    expect(b.isShifting).toBe(true);
    expect(a.isShifting).toBe(b.isShifting);
    expect(a.targetGear).toBe(b.targetGear);
    expect(Math.abs(a.shiftTimerS - b.shiftTimerS)).toBeLessThan(1e-9);
  });
});
