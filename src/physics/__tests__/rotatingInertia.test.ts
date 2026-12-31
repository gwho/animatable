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
import { traceFingerprint } from './defaultTrace';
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
  runUntil,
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

/**
 * Characterisation: TRACE_SCENARIOS with the illustrative inertias. Re-pinned by
 * B11 (#137) from b31e07f6…: the gear loss now acts on the force the gears carry.
 * The first step of the first launch already differs (EV 6.09824 → 6.10385 m/s²).
 * A separately written simulator matched the store in 324 cases before the pin. A PR
 * that moves it follows contract R20.5. The default pin in params.test.ts is separate.
 */
const FINGERPRINT_WITH_INERTIA = '2d91da63f531c84bc56958bb83eefb78118310153820fe85bc5d710034f76e20';

describe('P2 trace', () => {
  it('characterisation: the illustrative inertias reproduce their pinned fingerprint', () => {
    expect(traceFingerprint(() => make())).toBe(FINGERPRINT_WITH_INERTIA);
  });
});

describe('T2: EV launch', () => {
  it('first step from rest at full throttle: a = (η·F₀ − C_rr·m·g)/(M + η·K); the energy still uses m_eq = 1,720.703125 kg', () => {
    const store = make({ throttle: 1 });
    store.step(1 / 60);
    const mEq = MASS + (ILLUSTRATIVE.wheelsKgM2 + ILLUSTRATIVE.evRotorKgM2 * EV_RATIO ** 2) / R ** 2;
    expect(mEq).toBeCloseTo(1_720.703125, 9);
    const { ev } = store.getMutableState();
    expect(ev.accelerationMps2).toBeCloseTo((10_687.5 - 0.012 * 1_650 * 9.81) / (1_689.0625 + 0.95 * 31.640625), 12);
    expect(ev.accelerationMps2).toBeCloseTo(ev.forces.netN / mEq, 12); // what `tractiveN` means (ADR 0015)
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
  it('N on a 10 % grade: the wheels spin the rotor up through the gears, a = −g(sin θ − C_rr cos θ)·m/(M + K/η), and the ledger closes', () => {
    const store = make({ gradePercent: 10, gearSelector: 'N' });
    store.step(1 / 60);
    const theta = Math.atan(0.1);
    const pull = -9.81 * (Math.sin(theta) - 0.012 * Math.cos(theta));
    expect(store.getMutableState().ev.accelerationMps2).toBeCloseTo((pull * 1_650) / (1_689.0625 + 31.640625 / 0.95), 12);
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
    expect(ev.accelerationMps2).toBeCloseTo(road / (1_689.0625 + 0.95 * 31.640625), 12); // the slowing rotor drives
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
    runUntil(store, 1 / hz, () => ice.clutchState === 'locked');
    const beforeOnset = coupling(store);
    runUntil(store, 1 / hz, () => ice.isShifting);
    const out = coupling(store) - beforeOnset;
    runUntil(store, 1 / hz, () => ice.shiftTimerS <= 1 / hz);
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

// ---------------------------------------------------------------------------
// Release, setters, downshift, selectors, pawl, rollback
// ---------------------------------------------------------------------------

describe('T5: the clutch releases while the car slows', () => {
  /** Locked 4th at 11 m/s on a 10 % grade, throttle 0.3: the slip target is 800 + 0.3·2,000 = 1,400 rpm. */
  const slowing = (): SimulationStore => {
    const store = make({ throttle: 0.3, gradePercent: 10, iceGearMode: 'locked-4th' });
    store.setVehicleSpeed(11);
    return store;
  };
  const target = speedAt(1_400, OVERALL[4]!); // 10.31087 m/s

  for (const hz of [30, 60, 105, 480]) {
    it(`at ${hz} Hz the engine leaves at exactly 1,400 rpm: −½·J_e·ω² = −2,149.38 J`, () => {
      const store = slowing();
      const { ice } = store.getMutableState();
      store.step(1 / hz);
      expect(ice.clutchState).toBe('locked');
      expect(ice.forces.netN).toBeLessThan(-1_000);
      const c0 = coupling(store);
      let v0 = ice.velocityMps;
      stepUntil(store, 1 / hz, () => {
        if (ice.clutchState === 'slipping') return true;
        v0 = ice.velocityMps;
        return false;
      });
      expect(v0).toBeGreaterThanOrEqual(target); // released in the step that crossed the target, not the one after
      expect(spinEnergyJ(J.engineKgM2, radPerS(1_400))).toBeCloseTo(2_149.38, 2);
      expect(coupling(store) - c0).toBeCloseTo(-spinEnergyJ(J.engineKgM2, radPerS(1_400)), 6);
    });
  }

  it('once released it stays released: one transfer, no chatter, and the force does not jump', () => {
    const store = slowing();
    const { ice } = store.getMutableState();
    let force = Number.NaN;
    stepUntil(store, 1 / 240, () => {
      if (ice.clutchState === 'slipping') return true;
      force = ice.forces.netN;
      return false;
    });
    expect(Math.abs(ice.forces.netN - force)).toBeLessThan(5); // N, out of ~1,100
    const c = coupling(store);
    for (let i = 0; i < 240; i += 1) {
      store.step(1 / 240);
      expect(ice.clutchState).toBe('slipping');
    }
    expect(coupling(store)).toBe(c);
  });
});

describe('T6, T7: pedal and clutch changes are booked at the next step, at the road speed', () => {
  /** In 1st at 5 m/s, where the wheels turn the input shaft at 1,984 rpm. */
  const at5 = (throttle: number, controls: Partial<SimulationControls> = {}): SimulationStore => {
    const store = make({ throttle, ...controls });
    store.setVehicleSpeed(5);
    store.step(1 / 60);
    return store;
  };

  it('T6: closing the pedal lowers the target below the wheels, and the engine joins; opening it again releases', () => {
    const store = at5(1); // 5 m/s = 1,984 rpm < 2,800: slipping
    const { ice } = store.getMutableState();
    expect(ice.clutchState).toBe('slipping');
    let v = ice.velocityMps;
    let c = coupling(store);
    store.setThrottle(0.1); // target 1,000 rpm
    expect(coupling(store)).toBe(c); // nothing is booked by the setter itself
    store.step(1 / 60);
    expect(ice.clutchState).toBe('locked');
    // The engine is taken at the wheels' speed; its imposed drop from 2,800 rpm is not booked (S3).
    expect(coupling(store) - c).toBeCloseTo(spinEnergyJ(J.engineKgM2, omegaAt(v, 13.3)), 6);
    expectIceClosed(store);
    v = ice.velocityMps;
    c = coupling(store);
    store.setThrottle(1);
    store.step(1 / 60);
    expect(ice.clutchState).toBe('slipping');
    expect(coupling(store) - c).toBeCloseTo(-spinEnergyJ(J.engineKgM2, omegaAt(v, 13.3)), 6);
    expectIceClosed(store);
  });

  it('T7: auto-slip → locked-clutch below the target joins the engine at the road speed (S1)', () => {
    const store = at5(1);
    const { ice } = store.getMutableState();
    const [v, c] = [ice.velocityMps, coupling(store)];
    store.setIceClutchMode('locked-clutch');
    store.step(1 / 60);
    expect(ice.clutchState).toBe('locked');
    expect(coupling(store) - c).toBeCloseTo(spinEnergyJ(J.engineKgM2, omegaAt(v, 13.3)), 6);
    expectIceClosed(store);
  });

  it('T7: a stall changes nothing (the dead engine is still dragged); releasing the clutch lets it go (S9)', () => {
    const store = make({ throttle: 0, gradePercent: 10, iceClutchMode: 'locked-clutch' });
    store.setVehicleSpeed(3);
    store.step(1 / 60);
    const { ice } = store.getMutableState();
    expect([ice.isStalled, ice.clutchState]).toEqual([false, 'locked']);
    const c = coupling(store);
    stepUntil(store, 1 / 60, () => ice.isStalled);
    expect(ice.velocityMps).toBeGreaterThan(0.5);
    expect(coupling(store)).toBe(c);
    const v = ice.velocityMps;
    store.setIceClutchMode('auto-slip');
    store.step(1 / 60);
    expect(ice.clutchState).toBe('open');
    expect(coupling(store) - c).toBeCloseTo(-spinEnergyJ(J.engineKgM2, omegaAt(v, 13.3)), 6);
    expectIceClosed(store);
  });
});

describe('S9: letting the clutch out of a stalled car that already rolls above the slip target', () => {
  it('the engine restarts on the wheels, the clutch stays locked and nothing is transferred', () => {
    const store = make({ gradePercent: 15, gearSelector: 'R', iceClutchMode: 'locked-clutch' });
    for (let i = 0; i < 180; i += 1) store.step(1 / 60);
    const { ice } = store.getMutableState();
    expect(ice.isStalled).toBe(true);
    const c = coupling(store);
    store.setIceClutchMode('auto-slip');
    store.step(1 / 60);
    expect([ice.isStalled, ice.clutchState]).toEqual([false, 'locked']);
    expect(coupling(store)).toBe(c);
    expectIceClosed(store);
  });
});

describe('T8, T9: gear changes without an interrupt', () => {
  it('T8: each automatic downshift of a coast-down raises the coupled parts to the lower gear, ½(J_e + J_in)(ω₂² − ω₁²)', () => {
    const store = make({ throttle: 0 });
    store.setVehicleSpeed(30);
    const { ice } = store.getMutableState();
    stepUntil(store, 1 / 60, () => ice.gear >= 3 && !ice.isShifting && ice.clutchState === 'locked');
    const seen: number[] = [];
    for (let i = 0; i < 240 * 60 && ice.gear > 1; i += 1) {
      const before = { gear: ice.gear, v: ice.velocityMps, c: coupling(store) };
      store.step(1 / 60);
      expectIceClosed(store);
      const booked = coupling(store) - before.c;
      if (ice.gear === before.gear) {
        expect(booked).toBe(0);
        continue;
      }
      seen.push(before.gear);
      const [w1, w2] = [omegaAt(before.v, OVERALL[before.gear]!), omegaAt(before.v, OVERALL[ice.gear]!)];
      expect(booked).toBeCloseTo(spinEnergyJ(J_BOTH, w2) - spinEnergyJ(J_BOTH, w1), 6);
      expect(booked).toBeGreaterThan(0);
    }
    expect(seen.length).toBeGreaterThanOrEqual(2);
    expect(ice.gear).toBe(1);
  });

  it('T8: a downshift that also locks the clutch: the input side changes gear, and the engine joins at 1st gear’s speed', () => {
    const store = make({ throttle: 1 });
    const { ice } = store.getMutableState();
    stepUntil(store, 1 / 60, () => ice.gear === 2 && ice.clutchState === 'locked');
    store.setThrottle(0.9); // target 2,600 rpm
    store.setVehicleSpeed(8.5); // 2nd turns 2,131 rpm: slipping, no downshift yet
    store.step(1 / 60);
    expect([ice.gear, ice.clutchState]).toEqual([2, 'slipping']);
    store.setVehicleSpeed(7.95); // 1,993 rpm: down to 1st, 3,155 rpm
    const c = coupling(store);
    store.step(1 / 60);
    expect([ice.gear, ice.clutchState]).toEqual([1, 'locked']);
    const [w1, w2] = [omegaAt(7.95, 13.3), omegaAt(7.95, 8.4)];
    expect(coupling(store) - c).toBeCloseTo(spinEnergyJ(J_BOTH, w1) - spinEnergyJ(J.gearboxInputKgM2, w2), 6); // 11,410.07 J
    expectIceClosed(store);
  });

  it('T9: locked-4th in mid-shift cancels the shift; engine and input side rejoin in 4th at the road speed (S5)', () => {
    const store = make({ throttle: 1 });
    const { ice } = store.getMutableState();
    stepUntil(store, 1 / 60, () => ice.isShifting);
    store.step(1 / 60);
    const [v, c] = [ice.velocityMps, coupling(store)];
    store.setControls({ iceGearMode: 'locked-4th', throttle: 0.2 }); // target 1,200 rpm; 4th at 15.6 m/s turns 2,119 rpm
    store.step(1 / 60);
    expect([ice.gear, ice.isShifting, ice.clutchState]).toEqual([4, false, 'locked']);
    expect(coupling(store) - c).toBeCloseTo(spinEnergyJ(J_BOTH, omegaAt(v, OVERALL[4]!)), 6);
    expectIceClosed(store);
  });

  it('T9: cancelled from 3→4, where the gear reached is also the shift target: the parts are in for the whole step', () => {
    const store = make({ throttle: 1 });
    const { ice } = store.getMutableState();
    stepUntil(store, 1 / 60, () => ice.isShifting && ice.gear === 3);
    store.setIceGearMode('locked-4th');
    store.step(1 / 60);
    expect([ice.gear, ice.isShifting, ice.clutchState]).toEqual([4, false, 'locked']);
    const mEq = 1_689.0625 + (J_BOTH * 4.55 * 4.55) / 0.1024;
    expect(ice.accelerationMps2).toBeCloseTo(ice.forces.netN / mEq, 10);
    expectIceClosed(store);
  });
});

describe('T10: selector changes and the B2 latch, ICE', () => {
  it('D → N → D while locked: both parts leave, then rejoin at the speed the car has by then', () => {
    const store = make({ throttle: 0.3 });
    const { ice } = store.getMutableState();
    store.setVehicleSpeed(8);
    store.step(1 / 60);
    expect(ice.clutchState).toBe('locked');
    for (const [selector, sign] of [['N', -1], ['D', 1]] as const) {
      const [v, c] = [ice.velocityMps, coupling(store)];
      store.setGearSelector(selector);
      store.step(1 / 60);
      expect(coupling(store) - c).toBeCloseTo(sign * spinEnergyJ(J_BOTH, omegaAt(v, 13.3)), 6);
      expectIceClosed(store);
      for (let i = 0; i < 30; i += 1) store.step(1 / 60);
      expectIceClosed(store);
    }
  });

  it('R refused at speed (B2 latch): the selector shows R, but nothing geared turns with the wheels', () => {
    const store = make({ throttle: 0.3 });
    const { ice } = store.getMutableState();
    store.setVehicleSpeed(8);
    store.step(1 / 60);
    const [v, c] = [ice.velocityMps, coupling(store)];
    store.setGearSelector('R');
    store.step(1 / 60);
    expect(ice.isDirectionInhibited).toBe(true);
    expect(coupling(store) - c).toBeCloseTo(-spinEnergyJ(J_BOTH, omegaAt(v, 13.3)), 6);
    expect(ice.accelerationMps2).toBeCloseTo(ice.forces.netN / 1_689.0625, 10);
    expectIceClosed(store);
  });

  it('D → R below the threshold: the input side changes from 13.3 to 11.9 at the road speed (S11)', () => {
    const store = make({ throttle: 0 });
    store.setVehicleSpeed(0.4);
    store.step(1 / 60);
    const { ice } = store.getMutableState();
    const [v, c] = [ice.velocityMps, coupling(store)];
    store.setGearSelector('R');
    store.step(1 / 60);
    expect(ice.isDirectionInhibited).toBe(false);
    expect(coupling(store) - c).toBeCloseTo(spinEnergyJ(0.015, omegaAt(v, 11.9)) - spinEnergyJ(0.015, omegaAt(v, 13.3)), 9);
    expectIceClosed(store);
  });
});

describe('T11: park pawl, ICE', () => {
  it('D → P: the input side leaves first, then the pawl stops car and wheels, −½·1,689.0625·v²', () => {
    const store = make({ throttle: 0 });
    store.setVehicleSpeed(0.4);
    store.setGearSelector('P');
    store.step(1 / 60);
    const ledger = store.getEnergyLedger().ice;
    expect(ledger.couplingWorkJ).toBeCloseTo(-spinEnergyJ(0.015, omegaAt(0.4, 13.3)), 9);
    expect(ledger.parkPawlWorkJ).toBeCloseTo(-0.5 * 1_689.0625 * 0.16, 9); // −135.125 J
    expect(ledger.rotationalKineticEnergyJ).toBe(0);
    expectIceClosed(store);
  });
});

describe('T12: signed kinematics on a 10 % grade', () => {
  const theta = Math.atan(0.1);
  /** Net force at rest with no torque: gravity less rolling resistance, physical mass (N, down the hill). */
  const pull = -MASS * G_GRAVITY * (Math.sin(theta) - C_RR * Math.cos(theta)); // −1,417.34 N
  const signedInputRadPerS = (v: number): number => omegaAt(v, 13.3); // D: + forwards, − backwards

  /** Closure with the parts named by the test, not by icePartsNow. */
  function expectRollback(store: SimulationStore): void {
    const { ice } = store.getMutableState();
    const ledger = store.getEnergyLedger().ice;
    const v = ice.velocityMps;
    expect(v).toBeLessThan(0);
    const omegaIn = signedInputRadPerS(v);
    expect(omegaIn).toBeLessThan(0); // the shaft really turns backwards
    const spinning = spinEnergyJ(J.gearboxInputKgM2, omegaIn) + spinEnergyJ(J.wheelsKgM2, omegaAt(v, 1));
    expect(ledger.rotationalKineticEnergyJ).toBeCloseTo(spinning, 8); // nothing from the engine
    expect(ledger.couplingWorkJ).toBe(0);
    expect(0.5 * MASS * v * v + spinning - worksJ(ledger).sum).toBeCloseTo(0, 6);
  }

  it('(a) rolling back in D, locked clutch: the engine is stalled at 0 rpm and stores nothing; the input side turns backwards, from the first interval', () => {
    const store = make({ gradePercent: 10, iceClutchMode: 'locked-clutch' });
    const { ice } = store.getMutableState();
    store.step(1 / 60);
    const kg = 1_689.0625 + 25.91162109375 / 0.88; // the wheels turn the input side through the gears (B11)
    expect(ice.accelerationMps2).toBeCloseTo(pull / kg, 8);
    expect(ice.velocityMps).toBeCloseTo(pull / kg / 60, 9);
    for (let i = 0; i < 180; i += 1) {
      expect([ice.isStalled, ice.engineRpm, ice.clutchState]).toEqual([true, 0, 'locked']);
      expectRollback(store);
      store.step(1 / 60);
    }
  });

  for (const [throttle, clutch, rpm] of [[0, 'open', 800], [0.05, 'slipping', 900]] as const) {
    it(`(b) rolling back in D, auto-slip, throttle ${throttle}: the engine runs at ${rpm} rpm behind an ${clutch} clutch; the input side turns backwards, from the first interval`, () => {
      const store = make({ throttle, gradePercent: 10 });
      const { ice } = store.getMutableState();
      store.step(1 / 60);
      expect(ice.accelerationMps2).toBeCloseTo(ice.forces.netN / 1_714.974121, 8);
      if (throttle === 0) expect(ice.accelerationMps2).toBeCloseTo(pull / (1_689.0625 + 25.91162109375 / 0.88), 8);
      for (let i = 0; i < 180; i += 1) {
        expect([ice.isStalled, ice.engineRpm, ice.clutchState]).toEqual([false, rpm, clutch]);
        expectRollback(store);
        const vStart = ice.velocityMps;
        store.step(1 / 60);
        // The readout is the shaft speed at the start of the sub-interval: same sign, same kinematics.
        expect(radPerS(ice.inputShaftRpm)).toBeCloseTo(signedInputRadPerS(vStart), 9);
      }
    });
  }

  it('(c) reversing down the grade under power: both parts turn through the reverse ratio, and gravity does positive work', () => {
    const store = make({ throttle: 0.3, gradePercent: 10, gearSelector: 'R' });
    const { ice } = store.getMutableState();
    for (let i = 0; i < 180; i += 1) {
      store.step(1 / 60);
      expectIceClosed(store);
    }
    expect(ice.clutchState).toBe('locked');
    expect(ice.velocityMps).toBeLessThan(-5);
    const ledger = store.getEnergyLedger().ice;
    const v = ice.velocityMps;
    expect(ledger.rotationalKineticEnergyJ).toBeCloseTo(spinEnergyJ(J_BOTH, omegaAt(v, 11.9)) + spinEnergyJ(4, omegaAt(v, 1)), 6);
    // Weight uses the physical mass: W = −m·g·sinθ·x, with x < 0.
    expect(ledger.gradeWorkJ).toBeCloseTo(-MASS * G_GRAVITY * Math.sin(theta) * ice.distanceM, 6);
    expect(ledger.gradeWorkJ).toBeGreaterThan(0);
    expect(ledger.tractiveWorkJ).toBeGreaterThan(0);
  });

  it('(d) rolling back in N: only the wheels turn', () => {
    const store = make({ gradePercent: 10, gearSelector: 'N' });
    const { ice } = store.getMutableState();
    for (let i = 0; i < 180; i += 1) store.step(1 / 60);
    expect(ice.accelerationMps2).toBeCloseTo(ice.forces.netN / 1_689.0625, 10);
    expect(store.getEnergyLedger().ice.rotationalKineticEnergyJ).toBeCloseTo(spinEnergyJ(4, omegaAt(ice.velocityMps, 1)), 8);
  });

  it('forwards, to rest, and back: crossing zero transfers nothing', () => {
    const store = make({ gradePercent: 10, iceClutchMode: 'locked-clutch' });
    store.setVehicleSpeed(1.5);
    store.step(1 / 60);
    const { ice } = store.getMutableState();
    expect(ice.isStalled).toBe(true);
    const c = coupling(store);
    expect(c).toBeCloseTo(spinEnergyJ(J.engineKgM2, omegaAt(1.5, 13.3)), 6); // the setter's own change (S1)
    stepUntil(store, 1 / 60, () => ice.velocityMps < -1);
    expect(coupling(store)).toBe(c);
  });
});

describe('a stalled car that starts to roll in the selected direction (ADR 0013 §1.3, a known late detection)', () => {
  it('R on a 10 % grade, locked clutch: the engine joins one sub-interval late, for 0.026 J, and the ledger still closes', () => {
    const store = make({ gradePercent: 10, gearSelector: 'R', iceClutchMode: 'locked-clutch' });
    const { ice } = store.getMutableState();
    store.step(1 / 60);
    expect(ice.isStalled).toBe(true);
    const v1 = ice.velocityMps;
    expect(coupling(store)).toBe(0);
    store.step(1 / 60);
    expect(coupling(store)).toBeCloseTo(spinEnergyJ(J.engineKgM2, omegaAt(v1, 11.9)), 9);
    expect(coupling(store)).toBeLessThan(0.03);
    expectIceClosed(store);
  });
});

describe('rolling resistance and coasting use the physical mass', () => {
  it('flat coast in N without drag: a = −C_rr·m·g/(M + ηK), and the friction force does not grow with inertia', () => {
    const store = createSimulationStore({
      initialControls: { gearSelector: 'N' },
      params: { inertia: J, vehicle: { dragCoefficient: 0 } },
    });
    store.setVehicleSpeed(20);
    store.step(1 / 60);
    const { ice, ev } = store.getMutableState();
    expect(ice.forces.rollingN).toBeCloseTo(-C_RR * MASS * G_GRAVITY, 9);
    expect(ice.accelerationMps2).toBeCloseTo((-C_RR * MASS * G_GRAVITY) / 1_689.0625, 12);
    expect(ev.accelerationMps2).toBeCloseTo((-C_RR * MASS * G_GRAVITY) / (1_689.0625 + 0.95 * 31.640625), 12);
  });
});
