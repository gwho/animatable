/**
 * P3 (#141, ADR 0014): the traction limit, seen through the public store.
 * Expected values are worked out by hand in the design paper (§8) and repeated in the comments.
 */
import { describe, expect, it } from 'vitest';
import { createSimulationStore } from '../index';
import { ILLUSTRATIVE, MASS, R, speedAt } from './inertiaOracle';
import { CARS, DT, FIRST, HALF_WHEELS, ROLLING, W, drag, limited, neighbour, view } from './tractionSetup';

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

describe('with illustrative inertias', () => {
  const GRIP = 7_283.925;
  /** Parts in front of the gears as mass at the tyre (kg): rotor; gearbox input and engine in first. */
  const ROTOR = (0.04 * 9 ** 2) / R ** 2;
  const LOCKED_FIRST = (0.215 * 13.3 ** 2) / R ** 2;

  it('worked example 3, ICE just after lock-up at 7.06 m/s: the wheels get 7,366.6 N and the engine makes 239.3 N·m', () => {
    const store = limited({ inertia: ILLUSTRATIVE });
    store.setVehicleSpeed(7.06);
    store.step();
    const a = (GRIP - drag(7.06) - ROLLING) / (MASS + HALF_WHEELS);
    expect(a).toBeCloseTo(4.235, 3);
    const { ice } = store.getMutableState();
    expect(ice.clutchState).toBe('locked');
    expect(ice.accelerationMps2).toBeCloseTo(a, 9);
    expect(view(store, 'ice').roadN).toBeCloseTo(GRIP, 6);
    expect(view(store, 'ice').deliveredN).toBeCloseTo(GRIP + HALF_WHEELS * a, 6);
    expect(view(store, 'ice').deliveredN).toBeCloseTo(7_366.6, 1);
    // What spins up the engine and the gearbox input never crosses the gears, so it pays no gear loss.
    expect(ice.engineTorqueNm).toBeCloseTo(((GRIP + HALF_WHEELS * a) / 0.88 + LOCKED_FIRST * a) * (R / 13.3), 6);
    expect(ice.engineTorqueNm).toBeCloseTo(239.3, 1);
  });

  it('worked example 5, the same car with grip to spare: 9,642 N at the wheels, 9,533 N at the road', () => {
    const store = limited({ inertia: ILLUSTRATIVE, friction: 5, share: 1 });
    store.setVehicleSpeed(7.06);
    store.step();
    const ice = view(store, 'ice');
    expect(ice.isTractionLimited).toBe(false);
    expect(Math.round(ice.deliveredN)).toBe(9_642);
    expect(Math.round(ice.roadN)).toBe(9_533);
    expect(ice.requestedN).toBe(ice.deliveredN);
  });

  it('EV launch: the motor also spins up its rotor, and the tyres still pass on exactly the grip', () => {
    const store = limited({ inertia: ILLUSTRATIVE });
    store.step();
    const a = (GRIP - ROLLING) / (MASS + HALF_WHEELS);
    expect(view(store, 'ev').roadN).toBeCloseTo(GRIP, 6);
    expect(store.getMutableState().ev.motorTorqueNm).toBeCloseTo(((GRIP + HALF_WHEELS * a) / 0.95 + ROTOR * a) * (R / 9), 6);
    expect(store.getMutableState().ice.accelerationMps2).toBeCloseTo(a, 9); // no wheel difference between limited cars
  });

  it('what was asked is the force the unlimited car would have had at the wheels', () => {
    for (const v of [0, 3, 7.06, 11]) {
      const store = limited({ inertia: ILLUSTRATIVE });
      const free = createSimulationStore({ initialControls: { throttle: 1 }, params: { inertia: ILLUSTRATIVE } });
      for (const s of [store, free]) {
        s.setVehicleSpeed(v);
        s.step();
      }
      for (const car of CARS) expect(view(store, car).requestedN).toBeCloseTo(free.getMutableState()[car].wheelTorqueNm / R, 6);
    }
  });

  it('inertia alone can overload the tyres: the torque is cut to zero, never below, and the view says so', () => {
    // At 30 m/s the slowing wheels and rotor push harder than friction 0.001 allows.
    const store = limited({ inertia: ILLUSTRATIVE, friction: 0.001, controls: { throttle: 0.2 } });
    store.setVehicleSpeed(30);
    store.step();
    const ev = view(store, 'ev');
    expect(store.getMutableState().ev.motorTorqueNm).toBe(0);
    expect(ev.isTractionLimited).toBe(true);
    expect(ev.roadN).toBeGreaterThan(ev.gripLimitN);
  });
});
