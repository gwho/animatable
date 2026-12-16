/**
 * Characterisation tests: golden baselines that pin what the model does
 * today (measured at 960fbb1), not what the physics says it should do.
 *
 * A justified physics fix MAY re-baseline any number here. The fix PR must
 * state the old value, the new value and why the change is correct; a
 * baseline never blocks a justified fix. Correctness lives in oracles.test.ts.
 *
 * Tolerance 1e-9 s / 1e-9 m: same-engine reproducibility. Runs are
 * bit-identical within one JavaScript engine (ADR 0002; the determinism
 * scope is spelled out in D3, #27); the margin only absorbs a future harmless reordering of
 * floating-point operations, which moves results by ~1e-12, far below 1e-9.
 */
import { describe, expect, it } from 'vitest';
import { FIXED_DT, createSimulationStore, type SimulationControls } from '../index';

const SAME_ENGINE_TOL = 1e-9;
const KMH_100_MPS = 100 / 3.6;

function closeTo(actual: number, expected: number, tol: number): void {
  expect(Math.abs(actual - expected), `actual ${actual}, expected ${expected}`).toBeLessThanOrEqual(tol);
}

/** Full-throttle run at 60 Hz; returns each car's interpolated 0–100 km/h time. */
function zeroTo100(controls: Partial<SimulationControls> = {}): { ice: number; ev: number } {
  const store = createSimulationStore({ initialControls: { throttle: 1, ...controls } });
  const state = store.getMutableState();
  const out = { ice: Number.NaN, ev: Number.NaN };
  const prev = { ice: 0, ev: 0 };
  for (let i = 0; i < 30 * 60 && (Number.isNaN(out.ice) || Number.isNaN(out.ev)); i += 1) {
    const t0 = state.timeS;
    store.step(FIXED_DT);
    for (const car of ['ice', 'ev'] as const) {
      const v = state[car].velocityMps;
      if (Number.isNaN(out[car]) && v >= KMH_100_MPS) {
        // Linear interpolation inside the crossing step.
        out[car] = t0 + ((KMH_100_MPS - prev[car]) / (v - prev[car])) * FIXED_DT;
      }
      prev[car] = v;
    }
  }
  return out;
}

describe('characterisation: drag-strip baselines at 60 Hz (measured at 960fbb1)', () => {
  // ICE values re-baselined in B9 (#82). Before (960fbb1 … 229b6cb) the upshift
  // started at the next step after the 6,200 rpm crossing, so the car kept full
  // torque a little longer: 14.160275944783452 s and 44.16050415720766 m/s. B9
  // starts each interrupt at the crossing itself: +1.863275 ms (+0.0132 %) and
  // −0.000893 m/s (−0.0020 %). The EV values are unchanged (bit-identical).
  // Correctness lives in shiftEvent.test.ts.
  it('characterisation: quarter-mile (400 m) elapsed time and trap speed', () => {
    const store = createSimulationStore({ initialControls: { throttle: 1 } });
    const { ice, ev } = store.getMutableState();
    for (let i = 0; i < 30 * 60 && (ice.quarterMile === null || ev.quarterMile === null); i += 1) {
      store.step(FIXED_DT);
    }
    expect(ice.quarterMile).not.toBeNull();
    expect(ev.quarterMile).not.toBeNull();
    closeTo(ev.quarterMile!.timeS, 13.343745139888949, SAME_ENGINE_TOL);
    closeTo(ice.quarterMile!.timeS, 14.162139219740432, SAME_ENGINE_TOL);
    closeTo(ev.quarterMile!.trapSpeedMps, 47.47320716586463, SAME_ENGINE_TOL);
    closeTo(ice.quarterMile!.trapSpeedMps, 44.15961140240405, SAME_ENGINE_TOL);
  });

  // ICE re-baselined in B9 (#82): 6.010885442351664 s → 6.013012252457216 s
  // (+2.126810 ms, +0.0354 %): the 1→2 upshift (at 2.24 s) now starts at the
  // crossing. EV unchanged.
  it('characterisation: 0–100 km/h time, interpolated inside the crossing step', () => {
    const t = zeroTo100();
    closeTo(t.ev, 5.025221808105237, SAME_ENGINE_TOL);
    closeTo(t.ice, 6.013012252457216, SAME_ENGINE_TOL);
  });

  // Re-baselined in B3 (#40). At 960fbb1/08ddbee the field-weakening-off cliff
  // chattered: v = 16.81836787947793 m/s, 4,517.805507476575 rpm, x = 313.8739466578122 m.
  // B3 holds the car at the cliff speed with the equilibrium torque, so v is
  // exactly v_b = 16.755160819145566 m/s (Δv = −0.0632 m/s, −0.376 %), the motor
  // reads exactly 4,500 rpm (−17.8 rpm) and x = 312.9927736744263 m
  // (Δx = −0.8812 m, −0.281 %). Correctness lives in torqueCliff.test.ts.
  it('characterisation: EV speed envelope with field weakening off, after 20 s (re-baselined in B3)', () => {
    const store = createSimulationStore({ initialControls: { throttle: 1, fieldWeakening: false } });
    for (let i = 0; i < 20 * 60; i += 1) store.step(FIXED_DT);
    const { ev } = store.getMutableState();
    closeTo(ev.velocityMps, 16.755160819145566, SAME_ENGINE_TOL);
    closeTo(ev.motorRpm, 4_500, 1e-6); // rpm ≈ 270 × v: same relative tolerance
    closeTo(ev.distanceM, 312.9927736744263, SAME_ENGINE_TOL);
  });
});
