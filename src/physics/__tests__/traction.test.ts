/**
 * P3 (#141, ADR 0014): the traction limit, seen through the public store.
 * Expected values are worked out by hand in the design paper (§8) and repeated in the comments.
 */
import { describe, expect, it } from 'vitest';
import { createSimulationStore } from '../index';
import { DT, W, limited, view } from './tractionSetup';

describe('EV launch, worked example 1', () => {
  // Grip 0.9 × 0.50 × 16,186.5 = 7,283.925 N, below the 400 × 9 × 0.95 / 0.32 = 10,687.5 N asked for.
  it('the tyres pass on 7,283.9 N and the motor is cut to 272.6 N·m', () => {
    const store = limited();
    store.step();
    const { ev } = store.getMutableState();
    expect(ev.motorTorqueNm).toBeCloseTo(272.615, 3);
    expect(ev.requestedTorqueNm).toBe(400);
    expect(ev.wheelTorqueNm).toBeCloseTo(7_283.925 * 0.32, 9);
    expect(ev.accelerationMps2).toBeCloseTo((7_283.925 - 194.238) / 1_650, 9);
    expect(ev.em.torqueNm).toBe(ev.motorTorqueNm);
  });

  it('the view shows what was asked, delivered and possible over the step', () => {
    const store = limited();
    store.step();
    const ev = view(store, 'ev');
    expect(ev.requestedN).toBeCloseTo(10_687.5, 9);
    expect(ev.deliveredN).toBeCloseTo(7_283.925, 9);
    expect(ev.roadN).toBeCloseTo(7_283.925, 9);
    expect(ev.gripLimitN).toBeCloseTo(7_283.925, 9);
    expect(ev.requestedTorqueNm).toBe(400);
    expect(ev.isTractionLimited).toBe(true);
    expect(ev.intervalS).toBe(DT);
  });

  it('with enough friction nothing is cut and the run is the unlimited one, bit for bit', () => {
    const grippy = limited({ friction: 5, share: 1 });
    const free = createSimulationStore({ initialControls: { throttle: 1 } });
    for (let i = 0; i < 300; i++) {
      grippy.step();
      free.step();
      expect(grippy.getMutableState().ev).toEqual(free.getMutableState().ev);
      expect(view(grippy, 'ev').isTractionLimited).toBe(false);
      expect(view(grippy, 'ev').requestedN).toBe(view(grippy, 'ev').deliveredN);
    }
    expect(view(grippy, 'ev').gripLimitN).toBeCloseTo(5 * W, 9);
  });
});

describe('the view', () => {
  it('is null while the limit is off', () => expect(createSimulationStore().getTraction()).toBeNull());

  it('is live and cannot be written to', () => {
    const store = limited();
    const ev = view(store, 'ev');
    store.step();
    expect(ev.deliveredN).toBeGreaterThan(0);
    expect(() => Object.assign(ev, { deliveredN: 1 })).toThrow(TypeError);
    expect(() => Object.assign(store.getTraction()!, { ev: null })).toThrow(TypeError);
    expect(JSON.parse(JSON.stringify(ev))).toEqual({ ...ev });
  });
});
