/**
 * P2 (#117, ADR 0013): the store with rotating parts. Scenario ids T2–T18 are
 * those of the approved design. Expected values come from inertiaOracle.ts and
 * event-time kinematics, never from the production equivalent mass.
 */
import { describe, expect, it } from 'vitest';
import { createSimulationStore } from '../index';
import { ILLUSTRATIVE, MASS, R, EV_RATIO } from './inertiaOracle';

describe('T2: an inertia slows the car, weight and rolling resistance do not grow with it', () => {
  it('EV, first step from rest at full throttle: a = (F_t − C_rr·m·g)/m_eq with m_eq = 1,720.703125 kg', () => {
    const store = createSimulationStore({ initialControls: { throttle: 1 }, params: { inertia: ILLUSTRATIVE } });
    store.step(1 / 60);
    const mEq = MASS + (ILLUSTRATIVE.wheelsKgM2 + ILLUSTRATIVE.evRotorKgM2 * EV_RATIO ** 2) / R ** 2;
    expect(mEq).toBeCloseTo(1_720.703125, 9);
    const { ev } = store.getMutableState();
    expect(ev.accelerationMps2).toBeCloseTo((10_687.5 - 0.012 * 1_650 * 9.81) / mEq, 12);
    expect(ev.forces.rollingN).toBeCloseTo(-0.012 * 1_650 * 9.81, 9);
  });
});
