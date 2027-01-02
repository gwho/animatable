/**
 * P3 (#141, ADR 0014): the traction limit, seen through the public store.
 * Expected values are worked out by hand in the design paper (§8) and repeated in the comments.
 */
import { describe, expect, it } from 'vitest';
import { createSimulationStore, type SimulationStore } from '../index';
import { EV_RATIO, ILLUSTRATIVE, MASS, R, speedAt } from './inertiaOracle';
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

describe('reverse, grades and rolling back', () => {
  it('worked example 6, ICE reverse launch on a 10 % grade: 7,349 N at the wheels and 227.5 N·m', () => {
    const store = limited({ controls: { gearSelector: 'R', gradePercent: 10 }, inertia: ILLUSTRATIVE });
    store.step();
    const ice = view(store, 'ice');
    expect(ice.roadN).toBeCloseTo(-7_247.8, 1);
    expect(ice.gripLimitN).toBeCloseTo(7_247.8, 1);
    expect(Math.round(ice.deliveredN)).toBe(-7_349);
    expect(ice.isTractionLimited).toBe(true);
    expect(store.getMutableState().ice.engineTorqueNm).toBeCloseTo(227.5, 1);
    expect(store.getMutableState().ice.accelerationMps2).toBeCloseTo(-5.19, 3);
  });

  it('on the flat, reverse mirrors drive', () => {
    const stores = (['D', 'R'] as const).map((gearSelector) => {
      const store = limited({ controls: { gearSelector }, inertia: ILLUSTRATIVE });
      store.step();
      return store;
    });
    const [d, r] = stores.map((store) => view(store, 'ev'));
    expect(r!.deliveredN).toBe(-d!.deliveredN);
    expect(r!.isTractionLimited).toBe(true);
    expect(r!.gripLimitN).toBe(d!.gripLimitN);
  });

  it('worked example 7, EV rolling back at 1 m/s in D: the gears carry the car’s own power, so 191.4 N·m already saturate the tyres', () => {
    const store = limited({ friction: 0.7, controls: { throttle: 0.5 } });
    store.setVehicleSpeed(-1);
    store.step();
    const ev = view(store, 'ev');
    expect(store.getMutableState().ev.motorTorqueNm).toBeCloseTo(191.4, 1); // 0.35·W × 0.95 × 0.32 / 9
    expect(ev.roadN).toBeCloseTo(0.35 * W, 6); // 5,665.3 N
    expect(ev.requestedN).toBeCloseTo(5_921.05, 2); // 200 N·m ÷ 0.95
    expect(ev.isTractionLimited).toBe(true);
  });

  it.each([
    ['ev', 11_842.105],
    ['ice', 14_798.77],
  ] as const)('rolling back at full throttle, the %s saturates up to friction × share = %d / W', (car, mostN) => {
    for (const [share, isLimited] of [[mostN / W - 0.001, true], [mostN / W + 0.001, false]] as const) {
      const store = limited({ friction: 1, share, controls: { gearSelector: 'N' } });
      store.setVehicleSpeed(-0.4);
      store.setGearSelector('D');
      store.step(1 / 960);
      expect(view(store, car).isTractionLimited).toBe(isLimited);
      expect(view(store, car).roadN).toBeCloseTo(isLimited ? share * W : mostN, 1);
    }
  });

  describe.each([
    ['no inertias', {}],
    ['illustrative inertias', ILLUSTRATIVE],
  ])('%s: worked example 4, a hill of 15 in 100', (_, inertia) => {
    const cos = Math.cos(Math.atan(0.15));
    const after5s = (share: number, throttle: number) => {
      const store = limited({ friction: 1, share, inertia, controls: { gradePercent: 15, throttle } });
      for (let i = 0; i < 300; i++) store.step();
      return store;
    };

    it.each([
      [0.163, 'climbs', 1],
      [0.161, 'stands', 0],
      [0.139, 'stands', 0],
      [0.137, 'slides back', -1],
    ])('full throttle, friction × share %d: %s', (share, _what, direction) => {
      const store = after5s(share, 1);
      for (const car of CARS) {
        expect(Math.sign(store.getMutableState()[car].velocityMps)).toBe(direction);
        expect(view(store, car).roadN).toBeCloseTo(share * W * cos, 6); // pushing uphill with all the grip there is
        expect(view(store, car).isTractionLimited).toBe(true);
      }
    });

    it('20 % throttle: gear friction helps the motor to hold, but only as far as the tyres can', () => {
      const need = (0.15 - 0.012) * W * cos; // 2,209 N at the tyres stop the slide
      const held = after5s(0.45, 0.2);
      expect(held.getMutableState().ev.velocityMps).toBe(0);
      expect(view(held, 'ev').roadN).toBeCloseTo(need, 6);
      expect(view(held, 'ev').isTractionLimited).toBe(false);
      expect(after5s(0.1385, 0.2).getMutableState().ev.velocityMps).toBe(0);
      expect(after5s(0.1375, 0.2).getMutableState().ev.velocityMps).toBeLessThan(0);
    });

    it('rolling back, the car stops at exactly 0 and then climbs', () => {
      const store = limited({ inertia, controls: { gradePercent: 10 } });
      store.setVehicleSpeed(-0.4);
      const stops = { ice: 0, ev: 0 };
      for (let i = 0; i < 120; i++) {
        store.step();
        for (const car of CARS) {
          if (store.getMutableState()[car].velocityMps === 0) stops[car] += 1;
          expect(view(store, car).roadN).toBeGreaterThan(0);
          expect(view(store, car).roadN).toBeLessThanOrEqual(view(store, car).gripLimitN + 1e-6);
        }
      }
      for (const car of CARS) {
        expect(stops[car]).toBeGreaterThan(0);
        expect(store.getMutableState()[car].velocityMps).toBeGreaterThan(1);
      }
    });
  });
});

describe('EV torque cliff (field weakening off): both sides of it are limited', () => {
  const CLIFF = speedAt(4_500, EV_RATIO); // 16.755 m/s; 400 N·m up to it, nothing beyond
  const ROTOR = (0.04 * 9 ** 2) / R ** 2;

  it.each([
    ['no inertias', {}, 0, 0],
    ['illustrative inertias', ILLUSTRATIVE, HALF_WHEELS, ROTOR],
  ])('%s, slowing down through it on a hill of 15 in 100: the motor comes back at the grip limit, not at 400 N·m', (_, inertia, half, rotor) => {
    const store = limited({ friction: 1, share: 0.1, inertia, controls: { gradePercent: 15, fieldWeakening: false } });
    store.setVehicleSpeed(CLIFF + 0.005);
    store.step();
    const cos = Math.cos(Math.atan(0.15));
    const grip = 0.1 * W * cos;
    const against = drag(CLIFF) + (0.012 + 0.15) * W * cos;
    const a = (grip - against) / (MASS + half);
    const ev = view(store, 'ev');
    expect(ev.intervalS).toBeGreaterThan(0);
    expect(ev.intervalS).toBeLessThan(DT); // the step was cut at the cliff
    expect(ev.roadN).toBeCloseTo(grip, 3);
    expect(ev.deliveredN).toBeCloseTo(grip + half * a, 3);
    expect(ev.isTractionLimited).toBe(true);
    const { ev: car } = store.getMutableState();
    expect(car.motorTorqueNm).toBeCloseTo(((grip + half * a) / 0.95 + rotor * a) * (R / 9), 6);
    expect(car.em.torqueNm).toBe(car.motorTorqueNm);
    expect(car.requestedTorqueNm).toBe(400);
    expect(ev.requestedTorqueNm).toBe(400);
    // Uncut: 11,250 N before the gears, of which the rotor keeps its share.
    const free = (0.95 * 11_250 - against) / (MASS + 2 * half + 0.95 * rotor);
    expect(ev.requestedN).toBeCloseTo(0.95 * (11_250 - rotor * free), 6);
  });

  it.each([
    ['too little grip for the motor’s pull', 0.5],
    ['grip to spare', 1],
  ])('held at it with %s: the motor, not the tyres, sets the force, so the car is not traction-limited', (_, share) => {
    const store = limited({ share, inertia: ILLUSTRATIVE, controls: { fieldWeakening: false } });
    store.setVehicleSpeed(CLIFF - 0.02);
    store.step();
    store.step();
    const ev = view(store, 'ev');
    expect(store.getMutableState().ev.isBoundaryHeld).toBe(true);
    expect(ev.isTractionLimited).toBe(false);
    expect(ev.deliveredN).toBeCloseTo(drag(CLIFF) + ROLLING, 6);
    expect(ev.roadN).toBeCloseTo(drag(CLIFF) + ROLLING, 6);
    const free = (0.95 * 11_250 - drag(CLIFF) - ROLLING) / (MASS + 2 * HALF_WHEELS + 0.95 * ROTOR);
    expect(ev.requestedN).toBeCloseTo(0.95 * (11_250 - ROTOR * free), 6); // still asking for 400 N·m
    expect(ev.requestedTorqueNm).toBe(400);
  });

  it('with no friction both sides give nothing, so there is no cliff to hold at and the car coasts through', () => {
    const store = limited({ friction: 0, controls: { fieldWeakening: false } });
    store.setVehicleSpeed(CLIFF + 0.001);
    store.step();
    expect(store.getMutableState().ev.velocityMps).toBeCloseTo(CLIFF + 0.001 - ((drag(CLIFF + 0.001) + ROLLING) / MASS) * DT, 9);
    expect(store.getMutableState().ev.isBoundaryHeld).toBe(false);
    expect(view(store, 'ev').intervalS).toBe(DT);
  });
});

// A step of 0.1 s from rest past 16.8 m/s takes about 170 m/s²: only with gravity far above the
// Earth's, which the settings allow. Found by both early reviewers (#141).
describe('from rest past the torque cliff in one step', () => {
  const light = { massKg: 12, gravityMps2: 70, dragCoefficient: 50 };

  it.each([0.05, 0.08, 0.1])('reverse mirrors drive on the flat, step %s s', (dt) => {
    const [drive, reverse] = (['D', 'R'] as const).map((gearSelector) => {
      const store = limited({ vehicle: light, inertia: { evRotorKgM2: 0.004 }, friction: 5, controls: { gearSelector, fieldWeakening: false } });
      store.step(dt);
      const { velocityMps, motorTorqueNm } = store.getMutableState().ev;
      const { requestedN, deliveredN, roadN, gripLimitN, isTractionLimited, intervalS } = view(store, 'ev');
      return { velocityMps, motorTorqueNm, requestedN, deliveredN, roadN, gripLimitN, isTractionLimited, intervalS };
    });
    const { velocityMps, requestedN, deliveredN, roadN, motorTorqueNm } = reverse!;
    // + 0 turns −0 into 0
    expect({ ...reverse, velocityMps: -velocityMps, requestedN: -requestedN + 0, deliveredN: -deliveredN + 0, roadN: -roadN + 0, motorTorqueNm: Math.abs(motorTorqueNm) })
      .toEqual({ ...drive, motorTorqueNm: Math.abs(drive!.motorTorqueNm) });
    if (dt === 0.1) expect(Math.abs(velocityMps)).toBeGreaterThan(speedAt(4_500, EV_RATIO)); // the case does cross it
  });

  it('sliding back from rest in D to the cliff: the limit there follows the way the cut torque sends the car', () => {
    const store = limited({ vehicle: { massKg: 12, gravityMps2: 2_000, dragCoefficient: 8 }, friction: 0.02, controls: { gradePercent: 15, fieldWeakening: false } });
    store.step(0.1);
    const { ev } = store.getMutableState();
    expect(ev.velocityMps).toBeCloseTo(-16.4004, 4);
    expect(ev.motorTorqueNm).toBeCloseTo(8.017, 3);
    expect(view(store, 'ev').roadN).toBeCloseTo(view(store, 'ev').gripLimitN, 6);
  });

  it('sliding back from rest in D past the cliff, the motor has nothing left and nothing is limited', () => {
    const store = limited({ vehicle: { massKg: 12, gravityMps2: 2_000 }, friction: 0.02, controls: { gradePercent: 15, fieldWeakening: false } });
    store.step(0.1);
    expect(store.getMutableState().ev.velocityMps).toBeLessThan(-speedAt(4_500, EV_RATIO));
    expect(view(store, 'ev')).toMatchObject({ requestedN: 0, deliveredN: 0, roadN: 0, requestedTorqueNm: 0, isTractionLimited: false });
  });
});

it('a speed inside the zero deadband is rest to the limiter too, whatever the grip', () => {
  for (const v of [-1e-9, 0, 1e-9]) {
    const store = limited({ friction: 1.5e-6, share: 0.11 });
    store.setVehicleSpeed(v);
    store.step(0.001);
    const { roadN, gripLimitN } = view(store, 'ev');
    expect(Math.abs(roadN - gripLimitN)).toBeLessThan(1e-9 * gripLimitN);
  }
});

describe('what the view describes, and when', () => {
  const SHIFT = speedAt(6_200, FIRST);
  const nothingAsked = { requestedTorqueNm: 0, isTractionLimited: false };

  it('before the first step: length 0 and all zero', () => {
    for (const car of CARS) {
      expect({ ...view(limited(), car) }).toEqual({ requestedN: 0, deliveredN: 0, roadN: 0, gripLimitN: 0, requestedTorqueNm: 0, isTractionLimited: false, intervalS: 0 });
    }
  });

  it.each([
    ['Reset', (s: SimulationStore) => s.reset()],
    ['a speed jump', (s: SimulationStore) => s.setVehicleSpeed(3)],
  ])('%s clears it, also for listeners, until the next step', (_, act) => {
    const store = limited({ inertia: ILLUSTRATIVE });
    for (let i = 0; i < 5; i++) store.step();
    const heard: number[] = [];
    store.subscribeStep(() => heard.push(view(store, 'ev').intervalS));
    act(store);
    for (const car of CARS) expect({ ...view(store, car) }).toEqual({ ...view(limited(), car) });
    store.step();
    expect(heard.at(-1)).toBe(DT);
    expect(heard.slice(0, -1).every((length) => length === 0)).toBe(true);
  });

  it('a control change leaves it alone until the next step', () => {
    const store = limited();
    store.step();
    const before = CARS.map((car) => ({ ...view(store, car) }));
    store.setThrottle(0.05);
    store.setGrade(12);
    store.setGearSelector('N');
    expect(CARS.map((car) => ({ ...view(store, car) }))).toEqual(before);
    store.step();
    expect(view(store, 'ev')).toMatchObject(nothingAsked);
    expect(view(store, 'ev').gripLimitN).toBeCloseTo((0.45 * W) / Math.hypot(1, 0.12), 6);
  });

  it('an upshift that starts inside the step: it shows the shift, not the pull before it', () => {
    const store = limited({ inertia: ILLUSTRATIVE });
    store.setVehicleSpeed(SHIFT - 0.02);
    store.step();
    const ice = view(store, 'ice');
    expect(store.getMutableState().ice.isShifting).toBe(true);
    expect(ice).toMatchObject({ ...nothingAsked, requestedN: 0, deliveredN: 0 });
    expect(ice.intervalS).toBeLessThan(DT);
    expect(ice.roadN).toBeCloseTo((HALF_WHEELS * (drag(SHIFT) + ROLLING)) / (MASS + 2 * HALF_WHEELS), 3); // the slowing wheels push
    expect(store.getEnergyLedger().ice.tractiveWorkJ).toBeGreaterThan(100); // the pull is in the ledger
  });

  it('during the shift nothing is asked for; when it ends the limit is back', () => {
    const store = limited({ share: 0.2 });
    store.setVehicleSpeed(SHIFT - 0.02);
    const during: boolean[] = [];
    for (let i = 0; i < 40; i++) {
      store.step();
      if (store.getMutableState().ice.gear === 2) break;
      during.push(view(store, 'ice').isTractionLimited);
    }
    expect(during.length).toBeGreaterThan(15);
    expect(during).not.toContain(true);
    expect(view(store, 'ice').isTractionLimited).toBe(true);
    expect(view(store, 'ice').roadN).toBeCloseTo(0.18 * W, 6);
  });

  it.each(['N', 'P'] as const)('%s asks for nothing', (gearSelector) => {
    const store = limited({ friction: 0.1, controls: { gearSelector, gradePercent: 10 } });
    store.step();
    for (const car of CARS) expect(view(store, car)).toMatchObject({ ...nothingAsked, requestedN: 0, deliveredN: 0, intervalS: DT });
  });

  it('a refused gear and a stalled engine ask for nothing', () => {
    const refused = limited({ friction: 0.1 });
    refused.setVehicleSpeed(20);
    refused.setGearSelector('R');
    refused.step();
    for (const car of CARS) expect(view(refused, car)).toMatchObject(nothingAsked);

    const stalled = limited({ friction: 0.1, controls: { iceClutchMode: 'locked-clutch' } });
    stalled.setVehicleSpeed(1);
    stalled.step();
    expect(stalled.getMutableState().ice.isStalled).toBe(true);
    expect(view(stalled, 'ice')).toMatchObject(nothingAsked);
  });

  it.each([
    ['upshift onset', 'ice', SHIFT - 0.02, {}],
    ['clutch lock-up', 'ice', speedAt(2_800, FIRST) - 0.02, {}],
    ['torque cliff', 'ev', speedAt(4_500, EV_RATIO) - 0.02, { fieldWeakening: false }],
  ] as const)('%s inside a step: same view as stepping to the event and then the rest', (_, car, speed, controls) => {
    const build = () => {
      const store = limited({ inertia: ILLUSTRATIVE, controls });
      store.setVehicleSpeed(speed);
      return store;
    };
    const whole = build();
    whole.step();
    const rest = view(whole, car).intervalS;
    expect(rest).toBeGreaterThan(0);
    expect(rest).toBeLessThan(DT);
    const twoSteps = build();
    twoSteps.step(DT - rest);
    twoSteps.step(rest);
    for (const field of ['requestedN', 'deliveredN', 'roadN', 'gripLimitN', 'requestedTorqueNm', 'intervalS'] as const) {
      expect(Math.abs(view(whole, car)[field] - view(twoSteps, car)[field])).toBeLessThan(1e-5 * (1 + Math.abs(view(twoSteps, car)[field])));
    }
    expect(view(whole, car).isTractionLimited).toBe(view(twoSteps, car).isTractionLimited);
  });

  it('two stores never share a reading', () => {
    const run = (store: SimulationStore) => {
      for (let i = 0; i < 60; i++) store.step();
      return CARS.map((car) => ({ ...view(store, car) }));
    };
    const settings = [{ share: 0.3 }, { share: 0.6, inertia: ILLUSTRATIVE, controls: { gradePercent: 14 } }];
    const alone = settings.map((setup) => run(limited(setup)));
    const pair = settings.map((setup) => limited(setup));
    for (let i = 0; i < 60; i++) for (const store of pair) store.step();
    expect(pair.map((store) => CARS.map((car) => ({ ...view(store, car) })))).toEqual(alone);
  });
});
