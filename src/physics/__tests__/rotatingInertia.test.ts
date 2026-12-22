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
import { ILLUSTRATIVE, MASS, R, EV_RATIO, evKineticJ, worksJ, type Inertias } from './inertiaOracle';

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
