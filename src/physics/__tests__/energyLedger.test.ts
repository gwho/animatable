import { describe, expect, it } from 'vitest';
import { EV_DRIVETRAIN_EFFICIENCY, ICE_DRIVETRAIN_EFFICIENCY } from '../drivetrain';
import { ENERGY_LEDGER_FIELDS, addSubIntervalWork, createVehicleEnergyLedger, ledgerResidualJ, ledgerWorkMagnitudeJ, type VehicleEnergyLedger } from '../energyLedger';
import { PARK_PAWL_ENGAGE_MPS, createSimulationStore, type SimulationStore, type SimulationStoreOptions } from '../simulationStore';
import {
  computeLongitudinalForces,
  gradePercentToAngleRad,
  integrateLongitudinalWithBoundary,
  VEHICLE_PARAMS,
  type SubIntervalSink,
  type TractiveBoundary,
} from '../vehicleDynamics';
import type { SimulationControls } from '../types';

/**
 * Energy ledger (S2): every joule that changes the car's kinetic energy, per
 * integration sub-interval. Sign convention: each `…WorkJ` is work done ON the
 * vehicle (J). Vehicle balance: KE = Σ works since reset (KE₀ = 0 at reset).
 *
 * Closure tolerance: 1e-6 J absolute plus 1e-12 × Σ|W|. The works are sums of
 * up to ~10⁵ products, each rounded to ½ ulp (relative 1.1e-16); the
 * accumulated relative error is far below 1e-12 for any run here, and 1e-6 J is
 * the approved absolute floor for small totals.
 */
const M = VEHICLE_PARAMS.massKg;
const RATES = [30, 45, 60, 120, 240] as const;

function closureTolJ(ledger: Readonly<VehicleEnergyLedger>): number {
  return 1e-6 + 1e-12 * ledgerWorkMagnitudeJ(ledger);
}

function expectClosed(ledger: Readonly<VehicleEnergyLedger>): void {
  expect(Math.abs(ledgerResidualJ(ledger))).toBeLessThanOrEqual(closureTolJ(ledger));
}

function storeWith(controls: Partial<SimulationControls>, params?: SimulationStoreOptions['params']): SimulationStore {
  return createSimulationStore(params ? { initialControls: controls, params } : { initialControls: controls });
}

/** Steps `n` times, checking closure of both cars after every step. */
function runClosed(store: SimulationStore, dt: number, n: number): void {
  const { ice, ev } = store.getEnergyLedger();
  for (let i = 0; i < n; i += 1) {
    store.step(dt);
    expectClosed(ice);
    expectClosed(ev);
  }
}

describe('energy ledger: hand-calculated first step (ADR 0011 worked example)', () => {
  it('EV from rest, flat, full throttle, h = 1/60 s', () => {
    const store = storeWith({ throttle: 1 });
    store.step(1 / 60);
    const ev = store.getEnergyLedger().ev;
    const ft = (400 * 9 * 0.95) / 0.32; // 10,687.5 N
    const roll = 0.012 * 1650 * 9.81; // 194.238 N, static: opposes the applied force
    const a = (ft - roll) / 1650;
    const v1 = a / 60;
    const dx = 0.5 * v1 / 60;
    expect(ev.tractiveWorkJ).toBeCloseTo(ft * dx, 12); // 9.439961 J
    expect(ev.rollingWorkJ).toBeCloseTo(-roll * dx, 12); // −0.171565 J
    expect(ev.aeroWorkJ).toBe(0); // v₀ = 0, so the start-of-step drag is 0
    expect(ev.gradeWorkJ).toBe(0);
    expect(ev.kineticEnergyJ).toBeCloseTo(0.5 * 1650 * v1 * v1, 12); // 9.268396 J
    expect(ev.drivelineLossJ).toBeCloseTo(ft * dx * (1 / 0.95 - 1), 12);
  });
});

describe('energy ledger: full-throttle launches close at every step', () => {
  for (const hz of RATES) {
    it(`EV and ICE, ${hz} Hz, 20 s`, () => {
      const store = storeWith({ throttle: 1 });
      runClosed(store, 1 / hz, 20 * hz);
      const { ice, ev } = store.getEnergyLedger();
      for (const l of [ice, ev]) {
        expect(l.tractiveWorkJ).toBeGreaterThan(0);
        expect(l.aeroWorkJ).toBeLessThan(0);
        expect(l.rollingWorkJ).toBeLessThan(0);
      }
      expect(ice.clutchHeatJ).toBeGreaterThan(0);
      expect(ev.clutchHeatJ).toBe(0);
    });
  }

  it('non-aligned step 0.0173 s', () => {
    runClosed(storeWith({ throttle: 1 }), 0.0173, 1200);
  });

  it('the kinetic energy field is ½mv² of the live state', () => {
    const store = storeWith({ throttle: 1 });
    for (let i = 0; i < 300; i += 1) store.step(1 / 60);
    const s = store.getMutableState();
    const l = store.getEnergyLedger();
    expect(l.ice.kineticEnergyJ).toBe(0.5 * M * s.ice.velocityMps * s.ice.velocityMps);
    expect(l.ev.kineticEnergyJ).toBe(0.5 * M * s.ev.velocityMps * s.ev.velocityMps);
  });
});

describe('energy ledger: B9 shift splits', () => {
  /**
   * The Slice 10 prototype built the ICE ledger from end-of-step telemetry
   * (forces × Δx) and missed up to 857 J at 30 Hz, because after a split the
   * stored forces describe only the last sub-interval. The store ledger must
   * close in exactly those steps, and must differ from the naive estimate there.
   */
  for (const hz of [30, 45, 60] as const) {
    it(`closes in every onset and end step at ${hz} Hz, where end-of-step forces do not`, () => {
      const store = storeWith({ throttle: 1 });
      const st = store.getMutableState();
      const led = store.getEnergyLedger().ice;
      let splitSteps = 0;
      let naiveMismatchSteps = 0;
      for (let i = 0; i < 25 * hz; i += 1) {
        const wasShifting = st.ice.isShifting;
        const gear = st.ice.gear;
        const before = { x: st.ice.distanceM, wt: led.tractiveWorkJ };
        store.step(1 / hz);
        expectClosed(led);
        const onset = !wasShifting && st.ice.isShifting;
        const end = wasShifting && st.ice.gear !== gear;
        if (onset || end) {
          splitSteps += 1;
          const naive = st.ice.forces.tractiveN * (st.ice.distanceM - before.x);
          if (Math.abs(naive - (led.tractiveWorkJ - before.wt)) > 1) naiveMismatchSteps += 1;
        }
      }
      expect(splitSteps).toBeGreaterThanOrEqual(8); // 4 upshifts, each an onset and an end
      expect(naiveMismatchSteps).toBeGreaterThanOrEqual(4);
    });
  }

  it('no tractive work is done while the shift interrupt runs (zero torque)', () => {
    const store = storeWith({ throttle: 1 });
    const st = store.getMutableState();
    const led = store.getEnergyLedger().ice;
    let checked = 0;
    for (let i = 0; i < 25 * 60; i += 1) {
      const fullyInside = st.ice.isShifting && st.ice.shiftTimerS > 1 / 60;
      const wt = led.tractiveWorkJ;
      store.step(1 / 60);
      if (fullyInside) {
        expect(led.tractiveWorkJ).toBe(wt);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(40);
  });
});

describe('energy ledger: B3 torque-cliff crossings (EV, field weakening off)', () => {
  for (const hz of [45, 60, 120] as const) {
    it(`closes through the crossing and the sliding hold at ${hz} Hz`, () => {
      const store = storeWith({ throttle: 1, fieldWeakening: false });
      const st = store.getMutableState();
      let held = 0;
      const led = store.getEnergyLedger().ev;
      for (let i = 0; i < 20 * hz; i += 1) {
        store.step(1 / hz);
        expectClosed(led);
        if (st.ev.isBoundaryHeld) held += 1;
      }
      expect(held).toBeGreaterThan(0);
    });
  }

  it('a held step does no net work: tractive and road work cancel', () => {
    const store = storeWith({ throttle: 1, fieldWeakening: false });
    const st = store.getMutableState();
    const led = store.getEnergyLedger().ev;
    for (let i = 0; i < 20 * 60; i += 1) {
      const wasHeld = st.ev.isBoundaryHeld;
      const ke = led.kineticEnergyJ;
      const sum = led.tractiveWorkJ + led.aeroWorkJ + led.rollingWorkJ + led.gradeWorkJ;
      store.step(1 / 60);
      if (wasHeld && st.ev.isBoundaryHeld) {
        expect(led.kineticEnergyJ).toBe(ke);
        expect(Math.abs(led.tractiveWorkJ + led.aeroWorkJ + led.rollingWorkJ + led.gradeWorkJ - sum)).toBeLessThan(1e-9);
      }
    }
  });
});

describe('energy ledger: the B3 integrator reports every sub-interval to the sink', () => {
  // Same cases as torqueCliff.test.ts; the B3 result's own work fields are the independent reference.
  const vb = (4_500 * ((2 * Math.PI) / 60) * 0.32) / 9;
  const wheel = (motorNm: number, d: number): number => motorNm * 9 * 0.95 * d;
  const cliff = (throttle: number, d: 1 | -1): TractiveBoundary => ({
    speedMps: vb,
    insideWheelTorqueNm: wheel(400 * throttle, d),
    outsideWheelTorqueNm: wheel(0, d),
  });
  const cases: [string, number, number, number, TractiveBoundary, string, number][] = [
    ['crossing into a hold', vb - 0.05, wheel(400, 1), 0, cliff(1, 1), 'sliding', 2],
    ['held all step', vb, wheel(400, 1), 0, cliff(1, 1), 'sliding', 1],
    ['transversal outward, reverse, 15 %', -vb + 0.01, wheel(400, -1), 15, cliff(1, -1), 'transversal', 2],
    ['transversal inward', vb + 0.002, 0, 0, cliff(0.02, 1), 'transversal', 2],
    ['departure from v_b, inward', vb, wheel(8, 1), 0, cliff(0.02, 1), 'departure', 1],
    ['no event', 5, wheel(400, 1), 0, cliff(1, 1), 'none', 1],
  ];
  for (const [name, v0, torque, grade, b, outcome, calls] of cases) {
    it(name, () => {
      let n = 0;
      let tractive = 0;
      let road = 0;
      let h = 0;
      const sink: SubIntervalSink = (f, _v0, _v1u, _v1, len) => {
        n += 1;
        tractive += f.tractiveN * 0.5 * (_v0 + _v1) * len;
        road += (f.aeroN + f.rollingN + f.gradeN) * 0.5 * (_v0 + _v1) * len;
        h += len;
      };
      const st = { velocityMps: v0, distanceM: 0 };
      const res = integrateLongitudinalWithBoundary(st, torque, grade, 1 / 60, b, VEHICLE_PARAMS, undefined, undefined, sink);
      expect(res.outcome).toBe(outcome);
      expect(n).toBe(calls);
      expect(h).toBeCloseTo(1 / 60, 15);
      expect(tractive).toBeCloseTo(res.tractiveWorkJ, 9);
      expect(road).toBeCloseTo(res.roadWorkJ, 9);
    });
  }
});

describe('energy ledger: grade', () => {
  it('uphill: grade work is −m·g·sinθ·x (the potential energy gained, with a minus sign)', () => {
    const store = storeWith({ throttle: 1, gradePercent: 8 });
    runClosed(store, 1 / 45, 15 * 45);
    const st = store.getMutableState();
    const sin = Math.sin(gradePercentToAngleRad(8));
    for (const car of ['ice', 'ev'] as const) {
      const w = store.getEnergyLedger()[car].gradeWorkJ;
      const expected = -M * 9.81 * sin * st[car].distanceM;
      expect(Math.abs(w - expected)).toBeLessThanOrEqual(1e-9 * Math.abs(expected));
      expect(w).toBeLessThan(0);
    }
  });

  it('downhill: a car rolling back down the grade gains energy from gravity', () => {
    const store = storeWith({ throttle: 0, gradePercent: 12, gearSelector: 'N' });
    runClosed(store, 1 / 60, 10 * 60);
    const st = store.getMutableState();
    for (const car of ['ice', 'ev'] as const) {
      const l = store.getEnergyLedger()[car];
      expect(st[car].velocityMps).toBeLessThan(0);
      expect(l.gradeWorkJ).toBeGreaterThan(0);
      expect(l.tractiveWorkJ).toBe(0);
      expect(l.rollingWorkJ).toBeLessThan(0);
      expect(l.aeroWorkJ).toBeLessThan(0);
    }
  });
});

describe('energy ledger: reverse, direction changes and B2', () => {
  it('reverse launch: negative force over negative distance is positive work', () => {
    const store = storeWith({ throttle: 1, gearSelector: 'R' });
    runClosed(store, 1 / 60, 6 * 60);
    const st = store.getMutableState();
    for (const car of ['ice', 'ev'] as const) {
      expect(st[car].velocityMps).toBeLessThan(0);
      expect(store.getEnergyLedger()[car].tractiveWorkJ).toBeGreaterThan(0);
    }
  });

  it('a refused direction change (B2) does no tractive work and still closes', () => {
    const store = storeWith({ throttle: 1, gearSelector: 'R' });
    runClosed(store, 1 / 60, 4 * 60);
    store.setGearSelector('D'); // both cars well above their thresholds
    const st = store.getMutableState();
    expect(st.ice.isDirectionInhibited && st.ev.isDirectionInhibited).toBe(true);
    const l = store.getEnergyLedger();
    const wt = { ice: l.ice.tractiveWorkJ, ev: l.ev.tractiveWorkJ };
    for (let i = 0; i < 60; i += 1) {
      store.step(1 / 60);
      expectClosed(l.ice);
      expectClosed(l.ev);
    }
    expect(l.ice.tractiveWorkJ).toBe(wt.ice);
    expect(l.ev.tractiveWorkJ).toBe(wt.ev);
  });

  it('reverse to stop to forward: closes through the zero crossing', () => {
    const store = storeWith({ throttle: 1, gearSelector: 'R' });
    runClosed(store, 1 / 45, 2 * 45);
    store.setThrottle(0);
    store.setGearSelector('N');
    const st = store.getMutableState();
    let coastSteps = 0;
    // bounded: at most 13,500 passes; the two checks after it fail if the cars still roll
    while ((st.ice.velocityMps !== 0 || st.ev.velocityMps !== 0) && coastSteps < 300 * 45) {
      runClosed(store, 1 / 45, 1);
      coastSteps += 1;
    }
    expect(st.ice.velocityMps).toBe(0);
    expect(st.ev.velocityMps).toBe(0);
    store.setGearSelector('D');
    store.setThrottle(1);
    runClosed(store, 1 / 45, 5 * 45);
    expect(store.getMutableState().ev.velocityMps).toBeGreaterThan(0);
  });
});

describe('energy ledger: coasting, stopping and standing still', () => {
  it('a teleport is external work ½m(v² − v₀²)', () => {
    const store = storeWith({ throttle: 0, gearSelector: 'N' });
    store.setVehicleSpeed(20);
    const l = store.getEnergyLedger();
    expect(l.ev.externalWorkJ).toBe(0.5 * M * 400);
    expect(l.ice.externalWorkJ).toBe(0.5 * M * 400);
    store.setVehicleSpeed(5);
    expect(l.ev.externalWorkJ).toBeCloseTo(0.5 * M * 25, 9);
    expectClosed(l.ev);
  });

  it('the zero-speed stop is constraint work ½m(v₀ + v₁)(v₁ − v₁ᵘ), from its own formula', () => {
    const store = storeWith({ throttle: 0, gearSelector: 'N' });
    store.setVehicleSpeed(2);
    const st = store.getMutableState();
    const l = store.getEnergyLedger().ev;
    const dt = 1 / 30;
    let stops = 0;
    for (let i = 0; i < 30 * 60 && st.ev.velocityMps !== 0; i += 1) {
      const v0 = st.ev.velocityMps;
      const a = computeLongitudinalForces(0, v0, 0).accelerationMps2;
      const c0 = l.constraintWorkJ;
      store.step(dt);
      expectClosed(l);
      if (st.ev.velocityMps === 0) {
        stops += 1;
        const v1u = v0 + a * dt;
        expect(v1u).toBeLessThan(0); // the Euler step would have reversed the car
        const expected = 0.5 * M * v0 * (0 - v1u);
        // Positive: the forces' work over the recorded Δx overstates the loss, and the stop gives it back.
        expect(expected).toBeGreaterThan(0);
        expect(l.constraintWorkJ - c0).toBeCloseTo(expected, 12);
      } else {
        expect(l.constraintWorkJ).toBe(c0);
      }
    }
    expect(stops).toBe(1);
  });

  it('the deadband snap (|v| ≤ 1e-9 m/s → 0) is constraint work too', () => {
    const store = storeWith({ throttle: 0, gearSelector: 'N' });
    store.setVehicleSpeed(5e-10); // inside the deadband: treated as rest, no force applied on the flat
    const l = store.getEnergyLedger().ev;
    store.step(1 / 60);
    expect(store.getMutableState().ev.velocityMps).toBe(0);
    // ½m(v₀ + 0)(0 − v₁ᵘ) with v₁ᵘ = v₀: ≈ −2.06e-16 J, booked even though it is tiny
    expect(l.constraintWorkJ).toBeCloseTo(0.5 * M * 5e-10 * (0 - 5e-10), 25);
    expect(l.constraintWorkJ).toBeLessThan(0);
    expectClosed(l);
  });

  it('standing still: every increment is exactly zero', () => {
    const store = storeWith({ throttle: 0 });
    store.step(1 / 60);
    const l = store.getEnergyLedger();
    const snap = JSON.stringify(l);
    for (let i = 0; i < 120; i += 1) store.step(1 / 60);
    expect(JSON.stringify(l)).toBe(snap);
    expect(l.ev.kineticEnergyJ).toBe(0);
  });
});

describe('energy ledger: park pawl', () => {
  it('engagement removes ½m·v₀² with the default mass', () => {
    const store = storeWith({ throttle: 0, gearSelector: 'N' });
    store.setVehicleSpeed(0.4);
    store.setGearSelector('P');
    store.step(1 / 60);
    const l = store.getEnergyLedger();
    expect(l.ev.parkPawlWorkJ).toBeCloseTo(-0.5 * M * 0.4 * 0.4, 12); // −132 J
    expect(l.ice.parkPawlWorkJ).toBeCloseTo(-0.5 * M * 0.4 * 0.4, 12);
    expectClosed(l.ev);
    expectClosed(l.ice);
  });

  it('uses the P1 mass override', () => {
    const store = storeWith({ throttle: 0, gearSelector: 'N' }, { vehicle: { massKg: 1000 } });
    store.setVehicleSpeed(0.4);
    store.setGearSelector('P');
    store.step(1 / 60);
    expect(store.getEnergyLedger().ev.parkPawlWorkJ).toBeCloseTo(-0.5 * 1000 * 0.4 * 0.4, 12); // −80 J
    expectClosed(store.getEnergyLedger().ev);
  });

  it('does not engage at or above the engage speed', () => {
    const store = storeWith({ throttle: 0, gearSelector: 'N' });
    store.setVehicleSpeed(PARK_PAWL_ENGAGE_MPS + 0.1);
    store.setGearSelector('P');
    store.step(1 / 60);
    expect(store.getEnergyLedger().ev.parkPawlWorkJ).toBe(0);
  });
});

describe('energy ledger: upstream boundary', () => {
  it('driveline loss per step is (F_t·Δx)(1/η − 1) from the telemetry, for steps without a split', () => {
    // Field weakening on and below base speed: no EV cliff event, so the end-of-step
    // forces did act over the whole step and Δx is the distance telemetry.
    const store = storeWith({ throttle: 1 });
    const st = store.getMutableState();
    const l = store.getEnergyLedger();
    let checked = 0;
    for (let i = 0; i < 5 * 60; i += 1) {
      const x0 = { ev: st.ev.distanceM, ice: st.ice.distanceM };
      const loss0 = { ev: l.ev.drivelineLossJ, ice: l.ice.drivelineLossJ };
      const shifting = st.ice.isShifting;
      const gear = st.ice.gear;
      store.step(1 / 60);
      const evExpected = st.ev.forces.tractiveN * (st.ev.distanceM - x0.ev) * (1 / EV_DRIVETRAIN_EFFICIENCY - 1);
      expect(Math.abs(l.ev.drivelineLossJ - loss0.ev - evExpected)).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(evExpected)));
      if (shifting === st.ice.isShifting && gear === st.ice.gear) {
        const iceExpected = st.ice.forces.tractiveN * (st.ice.distanceM - x0.ice) * (1 / ICE_DRIVETRAIN_EFFICIENCY - 1);
        expect(Math.abs(l.ice.drivelineLossJ - loss0.ice - iceExpected)).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(iceExpected)));
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(250);
  });

  it('clutch heat per step is the slip power × dt, and the vehicle balance closes without it', () => {
    const store = storeWith({ throttle: 1 });
    const st = store.getMutableState();
    const l = store.getEnergyLedger().ice;
    let slipping = 0;
    for (let i = 0; i < 3 * 60; i += 1) {
      const q0 = l.clutchHeatJ;
      store.step(1 / 60);
      expect(l.clutchHeatJ - q0).toBeCloseTo(st.ice.clutchSlipPowerW / 60, 9);
      if (st.ice.clutchSlipPowerW > 0) slipping += 1;
      expectClosed(l); // KE = Σ vehicle works, with clutch heat and driveline loss outside it
    }
    expect(slipping).toBeGreaterThan(10);
    expect(l.clutchHeatJ).toBeGreaterThan(1000);
  });

  it('a roll-back against drive still loses energy in the gears: every increment is positive (B11, #137)', () => {
    const store = storeWith({ throttle: 0.05, gradePercent: 15 });
    const st = store.getMutableState();
    const l = store.getEnergyLedger().ev;
    let rolling = 0;
    for (let i = 0; i < 5 * 60; i += 1) {
      const [loss0, x0] = [l.drivelineLossJ, st.ev.distanceM];
      store.step(1 / 60);
      if (st.ev.distanceM === x0) continue;
      rolling += 1;
      // The wheels do F·Δx on the gears, and 5 % of it is lost.
      expect(l.drivelineLossJ - loss0).toBeCloseTo(0.05 * st.ev.forces.tractiveN * (x0 - st.ev.distanceM), 9);
      expect(l.drivelineLossJ).toBeGreaterThan(loss0);
    }
    expect(rolling).toBeGreaterThan(250);
  });
});

describe('energy ledger: lifetime and isolation', () => {
  it('reset zeroes every field', () => {
    const store = storeWith({ throttle: 1 });
    for (let i = 0; i < 120; i += 1) store.step(1 / 60);
    store.reset();
    const { ice, ev } = store.getEnergyLedger();
    for (const l of [ice, ev]) {
      for (const key of ENERGY_LEDGER_FIELDS) expect(l[key], key).toBe(0);
    }
  });

  it('independent stores keep independent ledgers', () => {
    const a = storeWith({ throttle: 1 });
    const b = storeWith({ throttle: 1 });
    a.step(1 / 60);
    expect(b.getEnergyLedger().ev.tractiveWorkJ).toBe(0);
    expect(a.getEnergyLedger().ev).not.toBe(b.getEnergyLedger().ev);
  });

  it('every field is readable through the view, and the field list matches the stored ledger', () => {
    const store = storeWith({ throttle: 1 });
    for (let i = 0; i < 90; i += 1) store.step(1 / 60);
    const ice = store.getEnergyLedger().ice;
    const stored = JSON.parse(JSON.stringify(ice)) as Record<string, number>;
    expect(Object.keys(stored).sort()).toEqual([...ENERGY_LEDGER_FIELDS].sort());
    for (const key of ENERGY_LEDGER_FIELDS) expect(ice[key], key).toBe(stored[key]);
    expect(ice.clutchHeatJ).toBeGreaterThan(0);
  });

  it('views share their getters (no per-view copies)', () => {
    const a = storeWith({}).getEnergyLedger();
    const b = storeWith({}).getEnergyLedger();
    expect(Object.getPrototypeOf(a.ice)).toBe(Object.getPrototypeOf(b.ev));
    expect(Object.getOwnPropertyNames(a.ice)).toEqual([]);
  });

  it('is read-only at compile time and at run time', () => {
    const store = storeWith({ throttle: 1 });
    store.step(1 / 60);
    const l = store.getEnergyLedger();
    const before = l.ev.tractiveWorkJ;
    expect(() => {
      // @ts-expect-error the ledger is a read-only view
      l.ev.tractiveWorkJ = 1;
    }).toThrow(TypeError);
    expect(l.ev.tractiveWorkJ).toBe(before);
    expect(() => {
      // @ts-expect-error the container is read-only too
      l.ev = l.ice;
    }).toThrow(TypeError);
  });
});

describe('energy ledger: numerical accuracy (not closure)', () => {
  /**
   * Closure says the bookkeeping matches the scheme; it says nothing about how
   * close each contribution is to the continuous-time value. The scheme is
   * first order, so halving h should roughly halve the change in each work:
   * ratio (W_h − W_h/2)/(W_h/2 − W_h/4) ≈ 2.
   */
  it('EV drag work to 10 s converges at first order', () => {
    const drag = (hz: number): number => {
      const store = storeWith({ throttle: 1 });
      for (let i = 0; i < 10 * hz; i += 1) store.step(1 / hz);
      return store.getEnergyLedger().ev.aeroWorkJ;
    };
    const [w1, w2, w4] = [drag(60), drag(120), drag(240)];
    const ratio = (w1 - w2) / (w2 - w4);
    expect(Math.abs(ratio - 2)).toBeLessThan(0.1);
  });
});

describe('energy ledger: addSubIntervalWork called without an inertial mass', () => {
  it('nothing turns with the wheels: finite, no rotational energy (Lab 10 calls it this way)', () => {
    const ledger = createVehicleEnergyLedger();
    const forces = { tractiveN: 0, aeroN: 0, rollingN: -200, gradeN: 0, netN: -200, accelerationMps2: -0.125 };
    addSubIntervalWork(ledger, forces, 0.001, -0.0115, 0, 0.1, 1_600, 0.88); // stopped by the zero-speed clamp
    expect(ledger.rotationalKineticEnergyJ).toBe(0);
    expect(ledger.constraintWorkJ).toBeCloseTo(0.5 * 1_600 * 0.001 * 0.0115, 12);
    expect(ledger.kineticEnergyJ).toBe(0);
  });
});
