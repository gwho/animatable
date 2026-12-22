/**
 * P2 (#117, ADR 0013): the store with rotating parts. Scenario ids T2–T18 are
 * those of the approved design. Expected values come from inertiaOracle.ts and
 * event-time kinematics, never from the production equivalent mass.
 *
 * Closure is checked against the oracle's kinetic energy, ½mv² + Σ½Jω² over the
 * parts the test says are turning, so it fails if the wrong parts are coupled
 * even when production's own books agree with themselves. Tolerance: the
 * approved 1e-6 J plus 1e-12 of Σ|W| for the rounding of long sums.
 */
import { describe, expect, it } from 'vitest';
import { createSimulationStore, type SimulationControls, type SimulationStore } from '../index';
import {
  C_RR,
  EV_RATIO,
  G_GRAVITY,
  HALF_RHO_CDA,
  ILLUSTRATIVE,
  MASS,
  OVERALL,
  OVERALL_REVERSE,
  R,
  evKineticJ,
  iceKineticJ,
  omegaAt,
  radPerS,
  speedAt,
  spinEnergyJ,
  worksJ,
  type IceParts,
  type Inertias,
} from './inertiaOracle';

const tol = (magnitude: number): number => 1e-6 + 1e-12 * magnitude;

function make(controls: Partial<SimulationControls> = {}, inertia: Inertias = ILLUSTRATIVE): SimulationStore {
  return createSimulationStore({ initialControls: controls, params: { inertia } });
}

function expectEvClosed(store: SimulationStore, inertia: Inertias = ILLUSTRATIVE): void {
  const ledger = store.getEnergyLedger().ev;
  const v = store.getMutableState().ev.velocityMps;
  const { sum, magnitude } = worksJ(ledger);
  expect(Math.abs(evKineticJ(inertia, v) - sum)).toBeLessThanOrEqual(tol(magnitude));
  expect(ledger.kineticEnergyJ).toBeCloseTo(0.5 * MASS * v * v, 6);
  expect(ledger.rotationalKineticEnergyJ).toBeCloseTo(evKineticJ(inertia, v) - 0.5 * MASS * v * v, 6);
  expect(ledger.couplingWorkJ).toBe(0); // nothing in the EV ever decouples
}

describe('T2: EV launch', () => {
  it('first step from rest at full throttle: a = (F_t − C_rr·m·g)/m_eq with m_eq = 1,720.703125 kg', () => {
    const store = make({ throttle: 1 });
    store.step(1 / 60);
    const mEq = MASS + (ILLUSTRATIVE.wheelsKgM2 + ILLUSTRATIVE.evRotorKgM2 * EV_RATIO ** 2) / R ** 2;
    expect(mEq).toBeCloseTo(1_720.703125, 9);
    const { ev } = store.getMutableState();
    expect(ev.accelerationMps2).toBeCloseTo((10_687.5 - 0.012 * 1_650 * 9.81) / mEq, 12);
    expect(ev.forces.rollingN).toBeCloseTo(-0.012 * 1_650 * 9.81, 9); // the physical mass, not m_eq
  });

  for (const hz of [30, 45, 60, 240]) {
    it(`the ledger closes at every step, ${hz} Hz, 20 s`, () => {
      const store = make({ throttle: 1 });
      for (let i = 0; i < 20 * hz; i += 1) {
        store.step(1 / hz);
        expectEvClosed(store);
      }
    });
  }
});

describe('T10: the EV rotor turns with the wheels in every selector state', () => {
  it('N on a 10 % grade: a = −g(sin θ − C_rr cos θ)·m/m_eq, and the ledger closes', () => {
    const store = make({ gradePercent: 10, gearSelector: 'N' });
    store.step(1 / 60);
    const theta = Math.atan(0.1);
    const pull = -9.81 * (Math.sin(theta) - 0.012 * Math.cos(theta));
    expect(store.getMutableState().ev.accelerationMps2).toBeCloseTo((pull * 1_650) / 1_720.703125, 12);
    for (let i = 0; i < 300; i += 1) {
      store.step(1 / 60);
      expectEvClosed(store);
    }
  });

  it('a B2 latch (R refused at speed) coasts with the rotor still turning', () => {
    const store = make({ throttle: 1 });
    for (let i = 0; i < 180; i += 1) store.step(1 / 60);
    store.setGearSelector('R');
    const { ev } = store.getMutableState();
    expect(ev.isDirectionInhibited).toBe(true);
    const v0 = ev.velocityMps;
    store.step(1 / 60);
    const road = -0.5 * 1.225 * 0.28 * 2.3 * v0 * v0 - 0.012 * 1_650 * 9.81;
    expect(ev.accelerationMps2).toBeCloseTo(road / 1_720.703125, 12);
    expectEvClosed(store);
  });
});

describe('T11 and T13, EV: outside changes of speed move every coupled part', () => {
  it('setVehicleSpeed is external work ½·m_eq·(v₁² − v₀²), up and down', () => {
    const store = make({ gearSelector: 'N' });
    const ledger = store.getEnergyLedger().ev;
    store.setVehicleSpeed(20);
    expect(ledger.externalWorkJ).toBeCloseTo(0.5 * 1_720.703125 * 400, 6); // 344,140.625 J
    store.setVehicleSpeed(5);
    expect(ledger.externalWorkJ).toBeCloseTo(0.5 * 1_720.703125 * 25, 6);
    expectEvClosed(store);
  });

  it('the park pawl removes −½·m_eq·v₀², rotor included', () => {
    const store = make({ gearSelector: 'N' });
    store.setVehicleSpeed(0.4);
    store.setGearSelector('P');
    store.step(1 / 60);
    expect(store.getEnergyLedger().ev.parkPawlWorkJ).toBeCloseTo(-0.5 * 1_720.703125 * 0.16, 9); // −137.65625 J
    expectEvClosed(store);
  });
});

describe('T18: the EV torque cliff (ADR 0008) with the rotor on', () => {
  it('field weakening off: the car still slides at exactly 4,500 rpm, at the same speed as without inertia', () => {
    const store = make({ throttle: 1, fieldWeakening: false });
    const { ev } = store.getMutableState();
    let held = 0;
    for (let i = 0; i < 20 * 60; i += 1) {
      store.step(1 / 60);
      expectEvClosed(store);
      if (ev.isBoundaryHeld) held += 1;
    }
    expect(held).toBeGreaterThan(600);
    expect(ev.velocityMps).toBeCloseTo((150 * Math.PI * R) / EV_RATIO, 12); // 4,500 rpm = 150π rad/s
  });
});

// ---------------------------------------------------------------------------
// ICE: parts couple and decouple
// ---------------------------------------------------------------------------

const J = ILLUSTRATIVE;
const J_BOTH = J.engineKgM2 + J.gearboxInputKgM2;
/** First gear, clutch slipping or open: wheels and input side (ADR 0013 §1.3). */
const m1st = 1_714.974121;

/** What the test says turns with the wheels now, from discrete public state and the sign of v only. */
function icePartsNow(store: SimulationStore): IceParts {
  const { ice, controls } = store.getMutableState();
  const selector = ice.isDirectionInhibited ? 'N' : controls.gearSelector;
  if (selector === 'N' || selector === 'P' || ice.isShifting) return { ratio: 0, engine: false };
  const forwards = selector === 'D' ? ice.velocityMps > 0 : ice.velocityMps < 0;
  return { ratio: selector === 'R' ? OVERALL_REVERSE : OVERALL[ice.gear]!, engine: ice.clutchState === 'locked' && forwards };
}

function expectIceClosed(store: SimulationStore, inertia: Inertias = J): void {
  const ledger = store.getEnergyLedger().ice;
  const v = store.getMutableState().ice.velocityMps;
  const { sum, magnitude } = worksJ(ledger);
  const kinetic = iceKineticJ(inertia, v, icePartsNow(store));
  expect(Math.abs(kinetic - sum)).toBeLessThanOrEqual(tol(magnitude));
  expect(ledger.rotationalKineticEnergyJ).toBeCloseTo(kinetic - 0.5 * MASS * v * v, 6);
}

/** Steps until `done`, checking closure after every step; fails if it never happens. */
function stepUntil(store: SimulationStore, dt: number, done: () => boolean, limitS = 60): void {
  for (let i = 0; i < limitS / dt; i += 1) {
    store.step(dt);
    expectIceClosed(store);
    if (done()) return;
  }
  throw new Error('the awaited event never happened');
}

const coupling = (store: SimulationStore): number => store.getEnergyLedger().ice.couplingWorkJ;

describe('T3: launch lock-up, auto-slip, full throttle', () => {
  it('while slipping, the wheels and the input side turn, the engine does not: a = ΣF/1,714.974121 kg', () => {
    const store = make({ throttle: 1 });
    store.step(1 / 60);
    const { ice } = store.getMutableState();
    expect(ice.clutchState).toBe('slipping');
    expect(ice.accelerationMps2).toBeCloseTo(ice.forces.netN / 1_714.974121, 8);
    expect(coupling(store)).toBe(0);
    expectIceClosed(store);
  });

  for (const hz of [30, 45, 60, 105, 240]) {
    it(`at ${hz} Hz the engine joins at exactly 2,800 rpm: +½·J_e·ω² = 8,597.52 J`, () => {
      const store = make({ throttle: 1 });
      const { ice } = store.getMutableState();
      stepUntil(store, 1 / hz, () => ice.clutchState === 'locked');
      expect(spinEnergyJ(J.engineKgM2, radPerS(2_800))).toBeCloseTo(8_597.52, 2);
      expect(coupling(store)).toBeCloseTo(spinEnergyJ(J.engineKgM2, radPerS(2_800)), 6);
      store.step(1 / hz);
      expect(ice.accelerationMps2).toBeCloseTo(ice.forces.netN / 2_060.462402, 8);
    });
  }
});

describe('T4: 1→2 upshift', () => {
  /** Runs to just after the first onset, then steps exactly to the completion. */
  function shift(inertia: Inertias, hz = 60) {
    const store = make({ throttle: 1 }, inertia);
    const { ice } = store.getMutableState();
    while (ice.clutchState !== 'locked') store.step(1 / hz);
    const beforeOnset = coupling(store);
    while (!ice.isShifting) store.step(1 / hz);
    const out = coupling(store) - beforeOnset;
    while (ice.shiftTimerS > 1 / hz) store.step(1 / hz);
    store.step(ice.shiftTimerS);
    expect(ice.isShifting).toBe(false);
    return { store, out, afterOnset: beforeOnset + out, vDone: ice.velocityMps };
  }

  it('onset: engine and input side leave at 6,200 rpm, −½(J_e + J_in)·ω²', () => {
    const { out } = shift(J);
    expect(out).toBeCloseTo(-spinEnergyJ(J_BOTH, radPerS(6_200)), 6); // −45,315.74 J
  });

  it('completion: the input side joins at the completion speed in gear 2, the engine when the clutch locks at the same instant', () => {
    const { store, afterOnset, vDone } = shift(J);
    const omega2 = omegaAt(vDone, OVERALL[2]!);
    expect(coupling(store) - afterOnset).toBeCloseTo(spinEnergyJ(J.gearboxInputKgM2, omega2), 6);
    expectIceClosed(store);
    store.step(1 / 60); // locks at the start of this step, at vDone
    expect(coupling(store) - afterOnset).toBeCloseTo(spinEnergyJ(J_BOTH, omega2), 6);
    expectIceClosed(store);
  });

  it('J_in = 0, wheels 3.6: 42,154.18 J out, 16,703.93 J in, 25,450.25 J net, against the exact coast', () => {
    const three = { ...J, wheelsKgM2: 3.6, gearboxInputKgM2: 0 };
    const vStar = speedAt(6_200, OVERALL[1]!); // 15.62135 m/s
    // Exact coast at zero torque for 0.3 s: m_eq·v̇ = −(k·v² + R), m_eq = 1650 + 3.6/0.1024.
    const roll = C_RR * MASS * G_GRAVITY;
    const c = Math.sqrt(roll / HALF_RHO_CDA);
    const vEnd = c * Math.tan(Math.atan(vStar / c) - (Math.sqrt(HALF_RHO_CDA * roll) * 0.3) / 1_685.15625);
    const outExact = spinEnergyJ(0.2, radPerS(6_200));
    const inExact = spinEnergyJ(0.2, omegaAt(vEnd, OVERALL[2]!));
    expect([vEnd, outExact, inExact].map((x) => Number(x.toFixed(2)))).toEqual([15.57, 42_154.18, 16_703.93]);
    // The coast is first order in dt: the error at each rate is measured, and halves with the step.
    const errors = [60, 120, 240, 480].map((hz) => {
      const { store, out, afterOnset } = shift(three, hz);
      expect(out).toBeCloseTo(-outExact, 6);
      store.step(1 / hz);
      return coupling(store) - afterOnset - inExact;
    });
    expect(Math.abs(errors[0]!)).toBeLessThan(0.01);
    expect(Math.abs(errors[3]!)).toBeLessThan(Math.abs(errors[0]!) / 4);
  });

  it('during the shift only the wheels turn: a = ΣF/1,689.0625 kg', () => {
    const store = make({ throttle: 1 });
    const { ice } = store.getMutableState();
    stepUntil(store, 1 / 60, () => ice.isShifting);
    store.step(1 / 60);
    expect(ice.accelerationMps2).toBeCloseTo(ice.forces.netN / 1_689.0625, 10);
  });
});

describe('T13: setVehicleSpeed moves whatever is coupled; the next step re-judges at the new speed', () => {
  const m = { wheels: 1_689.0625, slipping: 1_714.974121, locked: 2_060.462402 };

  it('before any step, D: wheels and input side are already coupled, so external work is ½·1,714.974·v²', () => {
    const store = make({ throttle: 1 });
    store.setVehicleSpeed(5);
    expect(store.getEnergyLedger().ice.externalWorkJ).toBeCloseTo(0.5 * m.slipping * 25, 4);
    expect(coupling(store)).toBe(0);
    store.step(1 / 60);
    expect(coupling(store)).toBeCloseTo(0, 6); // 5 m/s is below 2,800 rpm: still slipping
    expectIceClosed(store);
  });

  it('before any step, N: wheels only', () => {
    const store = make({ gearSelector: 'N' });
    store.setVehicleSpeed(5);
    expect(store.getEnergyLedger().ice.externalWorkJ).toBeCloseTo(0.5 * m.wheels * 25, 4);
    store.step(1 / 60);
    expect(coupling(store)).toBe(0);
    expectIceClosed(store);
  });

  it('locked → below the target: external work with the engine in, then −½·J_e·ω² at the new speed', () => {
    const store = make({ throttle: 1 });
    const { ice } = store.getMutableState();
    stepUntil(store, 1 / 60, () => ice.clutchState === 'locked');
    const [v0, x0, c0] = [ice.velocityMps, store.getEnergyLedger().ice.externalWorkJ, coupling(store)];
    store.setVehicleSpeed(4);
    expect(store.getEnergyLedger().ice.externalWorkJ - x0).toBeCloseTo(0.5 * m.locked * (16 - v0 * v0), 3);
    store.step(1 / 60);
    expect(coupling(store) - c0).toBeCloseTo(-spinEnergyJ(J.engineKgM2, omegaAt(4, 13.3)), 6);
    expectIceClosed(store);
  });

  it('during a shift: wheels only', () => {
    const store = make({ throttle: 1 });
    const { ice } = store.getMutableState();
    stepUntil(store, 1 / 60, () => ice.isShifting);
    const [v0, x0] = [ice.velocityMps, store.getEnergyLedger().ice.externalWorkJ];
    store.setVehicleSpeed(18);
    expect(store.getEnergyLedger().ice.externalWorkJ - x0).toBeCloseTo(0.5 * m.wheels * (324 - v0 * v0), 4);
    stepUntil(store, 1 / 60, () => !ice.isShifting);
  });
});

describe('T14: reset and isolation', () => {
  it('reset mid-shift: the ledger is zero and the next launch repeats the first one exactly', () => {
    const run = (store: SimulationStore): string => {
      for (let i = 0; i < 200; i += 1) store.step(1 / 60);
      return JSON.stringify([store.getMutableState(), store.getEnergyLedger()]);
    };
    const used = make({ throttle: 1 });
    const { ice } = used.getMutableState();
    stepUntil(used, 1 / 60, () => ice.isShifting);
    used.reset();
    expect(Object.values(JSON.parse(JSON.stringify(used.getEnergyLedger().ice)) as object).every((x) => x === 0)).toBe(true);
    expect(run(used)).toBe(run(make({ throttle: 1 })));
  });

  it('reset, then setVehicleSpeed: the external work is that of a fresh store', () => {
    const used = make({ throttle: 1 });
    for (let i = 0; i < 100; i += 1) used.step(1 / 60);
    used.reset();
    used.setVehicleSpeed(5);
    expect(used.getEnergyLedger().ice.externalWorkJ).toBeCloseTo(0.5 * m1st * 25, 4);
  });

  it('two stores with different inertias do not affect each other', () => {
    const alone = make({ throttle: 1 });
    const [a, b] = [make({ throttle: 1 }), make({ throttle: 1 }, { ...J, engineKgM2: 0.3 })];
    for (let i = 0; i < 300; i += 1) {
      alone.step();
      a.step();
      b.step();
    }
    expect(a.getMutableState().ice.velocityMps).toBe(alone.getMutableState().ice.velocityMps);
    expect(b.getMutableState().ice.velocityMps).toBeLessThan(a.getMutableState().ice.velocityMps);
  });
});
