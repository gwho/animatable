/**
 * B2 (#41): a selector request that opposes the direction of travel must not
 * engage at speed. Found at 960fbb1 (still present at 1018038): R selected at
 * +100 km/h engages at once in both cars. The ICE drives −3,281 N·m into the
 * wheels through a slipping clutch (415.5 kW of slip power after B1), and the
 * EV swaps its phase sequence to A → C → B, plugging the motor at speed.
 *
 * Decision (Jesse, 2026-12-14, option B-2 of research report R3 at cf708f6):
 * the request is refused and the car drops to a latched neutral; the driver
 * must make a new selection once slow. Thresholds are simulator modelling
 * assumptions: ICE 0.5 m/s, EV 8 km/h (R3 §10, §12).
 *
 * Expected numbers are hand-calculated from the published constants
 * (vehicleDynamics.ts VEHICLE_PARAMS), never read back from the code.
 */
import { describe, expect, it } from 'vitest';
import {
  createSimulationStore,
  effectiveSelector,
  EV_DIRECTION_INHIBIT_MPS,
  FIXED_DT,
  ICE_DIRECTION_INHIBIT_MPS,
  isDirectionChangeInhibited,
  type SimulationStore,
} from '../index';
import { runUntil } from './inertiaOracle';

const KMH_100 = 100 / 3.6;

/**
 * Coast in neutral on flat ground: m·dv/dt = −(k·v² + c), k = ½ρC_dA, c = C_rr·m·g.
 * With a² = c/k, t(v0 → v1) = m/(k·a)·[atan(v0/a) − atan(v1/a)] (exact for this ODE).
 *   k = 0.5·1.225·0.28·2.3 = 0.39445 kg/m; c = 0.012·1,650·9.81 = 194.238 N; a = 22.1907 m/s
 *   100 km/h → 8 km/h  : 150.226 s (EV may reselect from here)
 *   100 km/h → 0.5 m/s : 164.794 s (ICE may reselect from here)
 */
const M = 1650;
const K = 0.5 * 1.225 * 0.28 * 2.3;
const C = 0.012 * M * 9.81;
const A = Math.sqrt(C / K);
const coastTimeS = (v0: number, v1: number): number => (M / (K * A)) * (Math.atan(v0 / A) - Math.atan(v1 / A));

function atSpeed(v: number, selector: 'D' | 'R' = 'D'): SimulationStore {
  const store = createSimulationStore();
  store.setGearSelector(selector === 'D' ? 'N' : 'D');
  store.setGearSelector(selector);
  store.setVehicleSpeed(v);
  return store;
}

describe('B2 reproduction: reverse requested at 100 km/h', () => {
  it('correctness: R selected at +100 km/h does not drive either car backwards', () => {
    const store = createSimulationStore();
    store.setVehicleSpeed(KMH_100);
    store.setThrottle(1);
    store.setGearSelector('R');
    store.step();
    const s = store.getMutableState();
    // Bug, measured at 1018038: ICE −3,281.23 N·m through the slipping clutch
    // (415.5 kW slip), EV −2,062.90 N·m (field weakening, 7,460 rpm) with the
    // phase sequence already swapped to ACB, both still at 100 km/h forward.
    expect(s.ice.wheelTorqueNm).toBe(0);
    expect(s.ev.wheelTorqueNm).toBe(0);
    expect(s.ev.phaseSequence).toBe('ABC');
  });
});

describe('B2: isDirectionChangeInhibited and effectiveSelector', () => {
  it('thresholds are the R3 modelling assumptions: ICE 0.5 m/s, EV 8 km/h', () => {
    expect(ICE_DIRECTION_INHIBIT_MPS).toBe(0.5);
    expect(EV_DIRECTION_INHIBIT_MPS).toBe(8 / 3.6);
  });

  it('inhibits only a D or R selection against the travel direction above the threshold', () => {
    const th = 0.5;
    expect(isDirectionChangeInhibited('R', 10, th)).toBe(true);
    expect(isDirectionChangeInhibited('D', -10, th)).toBe(true);
    expect(isDirectionChangeInhibited('R', -10, th)).toBe(false);
    expect(isDirectionChangeInhibited('D', 10, th)).toBe(false);
    for (const sel of ['N', 'P'] as const) {
      expect(isDirectionChangeInhibited(sel, 10, th)).toBe(false);
      expect(isDirectionChangeInhibited(sel, -10, th)).toBe(false);
    }
  });

  it('boundary: exactly at the threshold engages; 1e-6 m/s above it inhibits', () => {
    expect(isDirectionChangeInhibited('R', 0.5, 0.5)).toBe(false);
    expect(isDirectionChangeInhibited('R', 0.5 + 1e-6, 0.5)).toBe(true);
    expect(isDirectionChangeInhibited('D', -0.5, 0.5)).toBe(false);
    expect(isDirectionChangeInhibited('D', -0.5 - 1e-6, 0.5)).toBe(true);
  });

  it('NaN speed counts as standstill; infinite speed against the selection fails closed', () => {
    expect(isDirectionChangeInhibited('R', Number.NaN, 0.5)).toBe(false);
    expect(isDirectionChangeInhibited('R', Number.POSITIVE_INFINITY, 0.5)).toBe(true);
    expect(isDirectionChangeInhibited('D', Number.NEGATIVE_INFINITY, 0.5)).toBe(true);
    expect(isDirectionChangeInhibited('D', Number.POSITIVE_INFINITY, 0.5)).toBe(false);
  });

  it('effective selector is N while inhibited, the commanded selector otherwise', () => {
    expect(effectiveSelector('R', true)).toBe('N');
    expect(effectiveSelector('R', false)).toBe('R');
    expect(effectiveSelector('D', false)).toBe('D');
  });
});

describe('B2: store behaviour (latched neutral, deliberate reselection)', () => {
  it('correctness: R at +100 km/h, full throttle: both cars coast in N, ICE clutch open, EV keeps ABC', () => {
    const store = atSpeed(KMH_100);
    store.setThrottle(1);
    store.setGearSelector('R');
    const ui = store.getUiSnapshot();
    expect(ui.controls.gearSelector).toBe('R'); // commanded gear is kept
    expect(ui.ice.isDirectionInhibited).toBe(true);
    expect(ui.ev.isDirectionInhibited).toBe(true);
    for (let i = 0; i < 600; i += 1) {
      store.step();
      const s = store.getMutableState();
      expect(s.ice.wheelTorqueNm).toBe(0);
      expect(s.ev.wheelTorqueNm).toBe(0);
      expect(s.ice.clutchState).toBe('open');
      expect(s.ice.clutchSlipPowerW).toBe(0);
      expect(s.ev.phaseSequence).toBe('ABC');
      expect(s.ev.motorTorqueNm).toBe(0);
    }
  });

  it('correctness: the inhibited coast-down follows the closed form to within one step', () => {
    const store = atSpeed(KMH_100);
    store.setGearSelector('R');
    let tEv: number | null = null;
    let tIce: number | null = null;
    for (let i = 1; i <= 200 * 60 && tIce === null; i += 1) {
      store.step();
      const s = store.getMutableState();
      if (tEv === null && s.ev.velocityMps <= EV_DIRECTION_INHIBIT_MPS) tEv = i * FIXED_DT;
      if (tIce === null && s.ice.velocityMps <= ICE_DIRECTION_INHIBIT_MPS) tIce = i * FIXED_DT;
    }
    // Explicit Euler with a frozen-acceleration step: the crossing time agrees
    // with the closed form to within one 1/60 s step.
    expect(Math.abs((tEv ?? Infinity) - coastTimeS(KMH_100, 8 / 3.6))).toBeLessThanOrEqual(FIXED_DT);
    expect(Math.abs((tIce ?? Infinity) - coastTimeS(KMH_100, 0.5))).toBeLessThanOrEqual(FIXED_DT);
    expect(coastTimeS(KMH_100, 8 / 3.6)).toBeCloseTo(150.226, 3);
    expect(coastTimeS(KMH_100, 0.5)).toBeCloseTo(164.794, 3);
  });

  it('correctness: the latch holds through rest; R never engages by itself', () => {
    const store = atSpeed(KMH_100);
    store.setThrottle(1);
    store.setGearSelector('R');
    for (let i = 0; i < 200 * 60; i += 1) store.step();
    const s = store.getMutableState();
    expect(s.ice.velocityMps).toBe(0);
    expect(s.ev.velocityMps).toBe(0);
    expect(s.ice.isDirectionInhibited).toBe(true);
    expect(s.ev.isDirectionInhibited).toBe(true);
    expect(s.ice.wheelTorqueNm).toBe(0);
    expect(s.ev.wheelTorqueNm).toBe(0);
  });

  it('correctness: a deliberate N → R reselection once slow engages R and the car reverses', () => {
    const store = atSpeed(KMH_100);
    store.setThrottle(1);
    store.setGearSelector('R');
    for (let i = 0; i < 200 * 60; i += 1) store.step();
    store.setGearSelector('N');
    store.setGearSelector('R');
    expect(store.getUiSnapshot().ice.isDirectionInhibited).toBe(false);
    expect(store.getUiSnapshot().ev.isDirectionInhibited).toBe(false);
    store.step();
    const s = store.getMutableState();
    expect(s.ice.wheelTorqueNm).toBeLessThan(0);
    expect(s.ev.wheelTorqueNm).toBeLessThan(0);
    expect(s.ev.phaseSequence).toBe('ACB');
    for (let i = 0; i < 60; i += 1) store.step();
    expect(store.getMutableState().ice.velocityMps).toBeLessThan(0);
    expect(store.getMutableState().ev.velocityMps).toBeLessThan(0);
  });

  it('reselecting R while still too fast stays inhibited', () => {
    const store = atSpeed(KMH_100);
    store.setGearSelector('R');
    store.setGearSelector('N');
    store.setGearSelector('R');
    expect(store.getUiSnapshot().ice.isDirectionInhibited).toBe(true);
    expect(store.getUiSnapshot().ev.isDirectionInhibited).toBe(true);
  });

  it('per car: between 0.5 m/s and 8 km/h the EV engages R while the ICE is inhibited', () => {
    const store = atSpeed(1);
    store.setThrottle(1);
    store.setGearSelector('R');
    expect(store.getUiSnapshot().ice.isDirectionInhibited).toBe(true);
    expect(store.getUiSnapshot().ev.isDirectionInhibited).toBe(false);
    store.step();
    expect(store.getMutableState().ice.wheelTorqueNm).toBe(0);
    expect(store.getMutableState().ev.wheelTorqueNm).toBeLessThan(0);
  });

  it('boundary in the store: R at exactly 0.5 m/s engages both cars; at 0.5 + 1e-6 the ICE is inhibited', () => {
    const exact = atSpeed(0.5);
    exact.setGearSelector('R');
    expect(exact.getUiSnapshot().ice.isDirectionInhibited).toBe(false);
    expect(exact.getUiSnapshot().ev.isDirectionInhibited).toBe(false);
    const above = atSpeed(0.5 + 1e-6);
    above.setGearSelector('R');
    expect(above.getUiSnapshot().ice.isDirectionInhibited).toBe(true);
    expect(above.getUiSnapshot().ev.isDirectionInhibited).toBe(false);
  });

  it('symmetry: D selected while reversing at 5 m/s is inhibited in both cars and latches', () => {
    const store = atSpeed(-5, 'R');
    store.setThrottle(1);
    store.step(); // R engaged while reversing: phase sequence ACB
    expect(store.getMutableState().ev.phaseSequence).toBe('ACB');
    store.setGearSelector('D');
    expect(store.getUiSnapshot().ice.isDirectionInhibited).toBe(true);
    expect(store.getUiSnapshot().ev.isDirectionInhibited).toBe(true);
    for (let i = 0; i < 60; i += 1) {
      store.step();
      expect(store.getMutableState().ice.wheelTorqueNm).toBe(0);
      expect(store.getMutableState().ev.wheelTorqueNm).toBe(0);
    }
    expect(store.getMutableState().ev.phaseSequence).toBe('ACB');
  });

  it('same-direction operation is unchanged: D while moving forward and R while reversing engage at any speed', () => {
    // 5 m/s: the ICE's first gear is within its rev range right after a teleport.
    const fwd = atSpeed(5, 'R');
    fwd.setGearSelector('D');
    fwd.setThrottle(1);
    expect(fwd.getUiSnapshot().ice.isDirectionInhibited).toBe(false);
    expect(fwd.getUiSnapshot().ev.isDirectionInhibited).toBe(false);
    fwd.step();
    expect(fwd.getMutableState().ice.wheelTorqueNm).toBeGreaterThan(0);
    expect(fwd.getMutableState().ev.wheelTorqueNm).toBeGreaterThan(0);
    const back = atSpeed(-5, 'D');
    back.setGearSelector('R');
    back.setThrottle(1);
    expect(back.getUiSnapshot().ice.isDirectionInhibited).toBe(false);
    expect(back.getUiSnapshot().ev.isDirectionInhibited).toBe(false);
    back.step();
    expect(back.getMutableState().ice.wheelTorqueNm).toBeLessThan(0);
    expect(back.getMutableState().ev.wheelTorqueNm).toBeLessThan(0);
  });

  it('characterisation: a run that never selects against travel matches master 1018038 (before B2), apart from one B10 re-baseline', () => {
    // D launch, N coast, D again, reset, R from rest, FW off + 15 % grade + P.
    // Final state recorded by running the same script on 1018038 (before B2).
    // B10 (#80) re-baselined one value: ice.engineRpm 3920.000000000002 →
    // 3920.000000000006 (+4.09e-12 rpm, 9 ulps, rounding of the exact free-rev lag
    // converged on its 3,920 rpm target in P). Every other value is unchanged.
    const s = createSimulationStore();
    s.setThrottle(1);
    for (let i = 0; i < 600; i += 1) s.step();
    s.setGearSelector('N');
    for (let i = 0; i < 300; i += 1) s.step();
    s.setThrottle(0);
    s.setGearSelector('D');
    for (let i = 0; i < 300; i += 1) s.step();
    s.reset();
    s.setGearSelector('R');
    s.setThrottle(0.6);
    for (let i = 0; i < 300; i += 1) s.step();
    s.setFieldWeakening(false);
    s.setGrade(15);
    s.setGearSelector('P');
    for (let i = 0; i < 300; i += 1) s.step();
    const st = s.getMutableState();
    expect([st.ice.velocityMps, st.ice.distanceM, st.ice.engineRpm, st.ice.clutchEnergyJ]).toEqual([
      -22.70354148590983, -136.34217434043475, 3920.000000000006, 31265.957409151168,
    ]);
    expect([st.ev.velocityMps, st.ev.distanceM, st.ev.motorRpm]).toEqual([
      -24.728321855423978, -155.36781198819372, -6636.043992317589,
    ]);
  });

  it('setControls with the gear already shown is also a deliberate reselection', () => {
    const store = atSpeed(KMH_100);
    store.setGearSelector('R');
    store.setVehicleSpeed(0.3);
    store.setControls({ gearSelector: 'R', throttle: 0.5 });
    expect(store.getUiSnapshot().ice.isDirectionInhibited).toBe(false);
    expect(store.getUiSnapshot().ev.isDirectionInhibited).toBe(false);
  });

  it('timestep: the refusal and the coast are the same flag at 1/60 s and 1/120 s', () => {
    for (const dt of [1 / 60, 1 / 120]) {
      const store = atSpeed(KMH_100);
      store.setGearSelector('R');
      for (let t = 0; t < 10; t += dt) store.step(dt);
      expect(store.getMutableState().ice.isDirectionInhibited).toBe(true);
      expect(store.getMutableState().ev.wheelTorqueNm).toBe(0);
    }
  });

  it('a gear engaged at low speed stays engaged when the car is pushed against it (inhibit acts on selection)', () => {
    // D engaged at rest on a 15 % grade (the maximum) with no throttle:
    // the car rolls back in D; the gear stays engaged, it is not a new selection.
    const store = createSimulationStore();
    store.setGrade(15);
    for (let i = 0; i < 300; i += 1) store.step();
    const s = store.getMutableState();
    expect(s.ice.velocityMps).toBeLessThan(-ICE_DIRECTION_INHIBIT_MPS);
    expect(s.ice.isDirectionInhibited).toBe(false);
    expect(s.ev.isDirectionInhibited).toBe(false);
  });

  it('pressing the engaged D again while rolling back keeps D: a reselection only ends a latch', () => {
    // Review finding (2026-12-14): re-judging an unchanged gear in full would
    // refuse a gear that is already engaged, dropping a rolling car to N.
    const store = createSimulationStore();
    store.setGrade(15);
    for (let i = 0; i < 300; i += 1) store.step();
    const s = store.getMutableState();
    expect(s.ice.velocityMps).toBeLessThan(-ICE_DIRECTION_INHIBIT_MPS);
    expect(s.ev.velocityMps).toBeLessThan(-EV_DIRECTION_INHIBIT_MPS);
    store.setGearSelector('D');
    store.setControls({ gearSelector: 'D', throttle: 0 });
    expect(s.ice.isDirectionInhibited).toBe(false);
    expect(s.ev.isDirectionInhibited).toBe(false);
    // A different gear is a new selection and is judged in full.
    store.setGearSelector('N');
    store.setGearSelector('D');
    expect(s.ice.isDirectionInhibited).toBe(true);
  });

  it('a speed teleport against an engaged gear latches the inhibit (never recreates the B2 state)', () => {
    const store = createSimulationStore();
    store.setGearSelector('R'); // engaged at rest
    store.setVehicleSpeed(KMH_100);
    store.setThrottle(1);
    expect(store.getUiSnapshot().ice.isDirectionInhibited).toBe(true);
    expect(store.getUiSnapshot().ev.isDirectionInhibited).toBe(true);
    store.step();
    expect(store.getMutableState().ice.wheelTorqueNm).toBe(0);
    expect(store.getMutableState().ev.wheelTorqueNm).toBe(0);
    expect(store.getMutableState().ev.phaseSequence).toBe('ABC');
  });

  it('a teleport never clears a latch: dropping to rest after a refused R still needs a new selection', () => {
    const store = atSpeed(KMH_100);
    store.setGearSelector('R');
    store.setVehicleSpeed(0);
    expect(store.getUiSnapshot().ice.isDirectionInhibited).toBe(true);
    expect(store.getUiSnapshot().ev.isDirectionInhibited).toBe(true);
  });

  it('pressing the already-selected R again once slow is a deliberate reselection', () => {
    const store = atSpeed(KMH_100);
    store.setGearSelector('R');
    store.setVehicleSpeed(0.3);
    store.setGearSelector('R');
    expect(store.getUiSnapshot().ice.isDirectionInhibited).toBe(false);
    expect(store.getUiSnapshot().ev.isDirectionInhibited).toBe(false);
  });

  it('decision (Jesse, 2026-12-14): a latched car that gravity rolls the other way stays in N in both cars', () => {
    // R refused at 3 m/s forward on a 15 % grade (uphill forwards): both cars
    // stop and roll back. R now matches the travel direction, but the latch
    // still holds N: engaging it would be an automatic engagement. Only
    // renewed driver intent (a new selection) ends the latch.
    const store = atSpeed(3);
    store.setGrade(15);
    store.setGearSelector('R');
    for (let i = 0; i < 300; i += 1) store.step();
    const s = store.getMutableState();
    for (const car of [s.ice, s.ev]) {
      expect(car.velocityMps).toBeLessThan(0);
      expect(car.isDirectionInhibited).toBe(true);
      expect(car.wheelTorqueNm).toBe(0);
    }
    // The renewed intent: R is now the direction of travel, so it engages.
    store.setGearSelector('R');
    expect(store.getUiSnapshot().ice.isDirectionInhibited).toBe(false);
    expect(store.getUiSnapshot().ev.isDirectionInhibited).toBe(false);
  });

  it('only a selection ends the latch: steps, reads, subscribers and other controls do not', () => {
    // The store-level counterpart of "a React re-render is not a reselection":
    // a render only reads the snapshot and the mutable state; the other
    // controls go through setControls without naming gearSelector.
    const store = atSpeed(1);
    store.setGearSelector('R'); // ICE refused at 1 m/s, EV engaged
    for (let i = 0; i < 60 * 60; i += 1) store.step(); // well below 0.5 m/s now
    const unsubscribe = store.subscribe(() => undefined);
    for (let i = 0; i < 100; i += 1) {
      store.getUiSnapshot();
      store.getMutableState();
      store.setThrottle(i % 2);
      store.setGrade(0);
      store.setIceGearMode('auto');
      store.setIceClutchMode('auto-slip');
      store.setFieldWeakening(true);
      store.setActiveModule('reverse');
      store.setControls({ throttle: 0.5 });
      store.play();
      store.pause();
      store.step();
    }
    unsubscribe();
    expect(Math.abs(store.getMutableState().ice.velocityMps)).toBeLessThanOrEqual(ICE_DIRECTION_INHIBIT_MPS);
    expect(store.getUiSnapshot().ice.isDirectionInhibited).toBe(true);
    expect(store.getUiSnapshot().controls.gearSelector).toBe('R');
  });

  it('ICE and EV latches are independent: each ends only when its own limit permits', () => {
    const store = atSpeed(KMH_100);
    store.setGearSelector('R');
    expect(store.getUiSnapshot().ice.isDirectionInhibited).toBe(true);
    expect(store.getUiSnapshot().ev.isDirectionInhibited).toBe(true);
    // Coast to between the limits: below 8 km/h, above 0.5 m/s.
    const s = store.getMutableState();
    runUntil(store, FIXED_DT, () => !(s.ev.velocityMps > 1.5 || s.ice.velocityMps > 1.5), 600, () => `both cars below 1.5 m/s: EV ${s.ev.velocityMps}, ICE ${s.ice.velocityMps} m/s`);
    store.setGearSelector('R');
    expect(store.getUiSnapshot().ev.isDirectionInhibited).toBe(false); // EV may reselect
    expect(store.getUiSnapshot().ice.isDirectionInhibited).toBe(true); // ICE still too fast
    // The EV now reverses under power; the ICE keeps coasting in N.
    store.setThrottle(1);
    runUntil(store, FIXED_DT, () => !(s.ice.velocityMps > ICE_DIRECTION_INHIBIT_MPS), 600, () => `ICE below its reselection limit: ${s.ice.velocityMps} m/s`);
    expect(s.ev.velocityMps).toBeLessThan(0);
    expect(s.ice.isDirectionInhibited).toBe(true);
    // The EV going backwards does not touch the ICE latch, and the ICE
    // reselection does not touch the EV, which keeps R.
    store.setGearSelector('R');
    expect(store.getUiSnapshot().ice.isDirectionInhibited).toBe(false);
    expect(store.getUiSnapshot().ev.isDirectionInhibited).toBe(false);
  });

  it('paused: the flag is set at selection time, before any step (Scenario D at speed)', () => {
    const store = atSpeed(KMH_100);
    store.pause();
    store.setGearSelector('R');
    expect(store.getMutableState().stepCount).toBe(0);
    expect(store.getUiSnapshot().ice.isDirectionInhibited).toBe(true);
    expect(store.getUiSnapshot().ev.isDirectionInhibited).toBe(true);
  });

  it('reset: both cars at rest with clear flags, controls kept, exactly a fresh store with those controls', () => {
    // Reset restarts the physics and keeps the controls (Phase 1 behaviour).
    // At rest no selection opposes the travel direction, so the kept R is
    // the effective gear: the same state as choosing R in a fresh store.
    const store = atSpeed(KMH_100);
    store.setGearSelector('R');
    for (let i = 0; i < 120; i += 1) store.step();
    store.reset();
    expect(store.getUiSnapshot().ice.isDirectionInhibited).toBe(false);
    expect(store.getUiSnapshot().ev.isDirectionInhibited).toBe(false);
    const fresh = createSimulationStore();
    fresh.setControls(store.getUiSnapshot().controls);
    expect(store.getMutableState()).toEqual(fresh.getMutableState());
    expect(store.getUiSnapshot()).toEqual(fresh.getUiSnapshot());
  });

  it('determinism: two identical inhibited runs give identical state', () => {
    const run = () => {
      const store = atSpeed(KMH_100);
      store.setThrottle(0.7);
      store.setGearSelector('R');
      for (let i = 0; i < 600; i += 1) store.step();
      const s = store.getMutableState();
      return [s.ice.velocityMps, s.ice.distanceM, s.ice.engineRpm, s.ev.velocityMps, s.ev.distanceM, s.ev.motorRpm];
    };
    expect(run()).toEqual(run());
  });

  it('backward compatibility: R from rest still inverts the EV phase sequence and drives backwards', () => {
    const store = createSimulationStore();
    store.setGearSelector('R');
    store.setThrottle(1);
    for (let i = 0; i < 60; i += 1) store.step();
    const s = store.getMutableState();
    expect(s.ev.isDirectionInhibited).toBe(false);
    expect(s.ev.phaseSequence).toBe('ACB');
    expect(s.ev.velocityMps).toBeLessThan(0);
    expect(s.ice.velocityMps).toBeLessThan(0);
  });
});
