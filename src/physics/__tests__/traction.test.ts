/**
 * P3 (#141, ADR 0014): the traction limit, seen through the public store.
 * Expected values are worked out by hand in the design paper (§8) and repeated in the comments.
 */
import { describe, expect, it } from 'vitest';
import { createSimulationStore } from '../index';
import { MASS, speedAt } from './inertiaOracle';
import { CARS, DT, FIRST, ROLLING, W, drag, limited, neighbour, view } from './tractionSetup';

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

describe('exactly at the limit', () => {
  // At rest on the flat the EV asks for 10,687.5 N. Friction × 0.6 × W meets that at friction 1.10046…
  const edge = 10_687.5 / (W * 0.6);

  it('friction one representable number at a time: limited from equality on, cut only beyond it', () => {
    const seen = new Set<string>();
    let limitedSoFar = true;
    for (let n = -8; n <= 8; n++) {
      const store = limited({ friction: neighbour(edge, n), share: 0.6 });
      store.step();
      const { isTractionLimited, requestedTorqueNm } = view(store, 'ev');
      const isCut = store.getMutableState().ev.motorTorqueNm < requestedTorqueNm;
      expect(isTractionLimited && !limitedSoFar).toBe(false); // it ends once, and never comes back
      limitedSoFar = isTractionLimited;
      seen.add(`${isTractionLimited ? 'limited' : 'free'}, ${isCut ? 'cut' : 'whole'}`);
    }
    expect([...seen].sort()).toEqual(['free, whole', 'limited, cut', 'limited, whole']);
  });

  it('asking for nothing is never limited, not even without friction', () => {
    for (const friction of [0, 0.9]) {
      const store = limited({ friction, controls: { throttle: 0 } });
      store.step();
      expect(view(store, 'ev')).toMatchObject({ isTractionLimited: false, requestedN: 0, deliveredN: 0 });
    }
  });

  it('without friction a request is limited and nothing is delivered', () => {
    const store = limited({ friction: 0 });
    store.step();
    expect(view(store, 'ev')).toMatchObject({ isTractionLimited: true, deliveredN: 0, gripLimitN: 0 });
    expect(view(store, 'ev').requestedN).toBeCloseTo(10_687.5, 9);
    expect(store.getMutableState().ev).toMatchObject({ velocityMps: 0, motorTorqueNm: 0 });
  });
});

describe('ICE launch, worked example 2', () => {
  it('the engine is cut to 199.15 N·m while the clutch slips, and both cars pull equally hard', () => {
    const store = limited();
    store.step();
    const { ice, ev } = store.getMutableState();
    expect(ice.clutchState).toBe('slipping');
    expect(ice.engineTorqueNm).toBeCloseTo((7_283.925 * 0.32) / (13.3 * 0.88), 9); // 199.15
    expect(view(store, 'ice').requestedTorqueNm).toBeCloseTo(313.3333, 3); // 180 + 180·(3x² − 2x³) at 2,800 rpm, x = 2/3
    expect(view(store, 'ice').requestedN).toBeCloseTo((313.3333 * 13.3 * 0.88) / 0.32, 1); // 11,460 N
    expect(ice.accelerationMps2).toBe(ev.accelerationMps2);
    expect(view(store, 'ice').deliveredN).toBeCloseTo(7_283.925, 9);
    expect(view(store, 'ice').isTractionLimited).toBe(true);
  });

  it('the clutch heats up by the torque it passes, not by the torque asked for', () => {
    const store = limited();
    store.step();
    const passedNm = (7_283.925 * 0.32) / (13.3 * 0.88);
    const slip = (2_800 * Math.PI) / 30; // the engine turns at 2,800 rpm, the input shaft stands still
    expect(store.getMutableState().ice.clutchSlipPowerW).toBeCloseTo(passedNm * slip, 6);
    expect(store.getEnergyLedger().ice.clutchHeatJ).toBeCloseTo(passedNm * slip * DT, 6);
  });

  it('each car is limited by its own share', () => {
    const store = limited({ friction: 1, share: { ice: 0.3, ev: 0.6 } });
    store.step();
    expect(view(store, 'ice').deliveredN).toBeCloseTo(0.3 * W, 9);
    expect(view(store, 'ev').deliveredN).toBeCloseTo(0.6 * W, 9);
  });

  it('only the ICE, both or neither can be limited in one step', () => {
    // At rest the EV asks for 10,687.5 N = 0.660 W and the ICE for 11,460 N = 0.708 W.
    const states = [0.5, 0.68, 0.72].map((share) => {
      const store = limited({ friction: 1, share });
      store.step();
      return CARS.map((car) => view(store, car).isTractionLimited);
    });
    expect(states).toEqual([[true, true], [true, false], [false, false]]);
  });

  it('a limited car upshifts at the instant it reaches 6,200 rpm: the event search sees the cut torque', () => {
    const store = limited();
    const shift = speedAt(6_200, FIRST);
    const v0 = shift - 0.02;
    store.setVehicleSpeed(v0);
    store.step();
    const pull = (7_283.925 - drag(v0) - ROLLING) / MASS;
    const coast = -(drag(shift) + ROLLING) / MASS;
    expect(store.getMutableState().ice.isShifting).toBe(true);
    expect(store.getMutableState().ice.velocityMps).toBeCloseTo(shift + coast * (DT - 0.02 / pull), 9);
  });

  it('with enough friction the ICE drives the unlimited run, bit for bit', () => {
    const grippy = limited({ friction: 5, share: 1 });
    const free = createSimulationStore({ initialControls: { throttle: 1 } });
    for (let i = 0; i < 600; i++) {
      grippy.step();
      free.step();
      expect(grippy.getMutableState().ice).toEqual(free.getMutableState().ice);
    }
  });
});
