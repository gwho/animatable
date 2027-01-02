/**
 * P3 (#141): the limit where something happens inside a step: the clutch's slip target,
 * the EV's torque cliff, two events at once, and the accuracy of whole runs.
 */
import { describe, expect, it } from 'vitest';
import { createSimulationStore, type SimulationStore } from '../index';
import { EV_RATIO, ILLUSTRATIVE, MASS, R, speedAt } from './inertiaOracle';
import { CARS, DT, FIRST, ROLLING, W, drag, limited, neighbour, view } from './tractionSetup';

const LOCK = speedAt(2_800, FIRST);
const CLIFF = speedAt(4_500, EV_RATIO);

describe('clutch starts on the slip target', () => {
  const offsets = [-8, -4, -2, -1, 0, 1, 2, 4, 8];

  // 0.30 cuts on both sides; 0.72 on neither; 0.66 is where first gear's own pull ends.
  it.each([0.3, 0.6603, 0.72])('friction × share %f: 1 to 8 numbers away from it, the clutch locks once and stays locked', (product) => {
    for (const inertia of [{}, ILLUSTRATIVE]) {
      for (const steps of offsets) {
        const store = limited({ friction: 1, share: product, inertia });
        store.setVehicleSpeed(neighbour(LOCK, steps));
        const { ice } = store.getMutableState();
        store.step();
        for (let i = 0; i < 10; i++) {
          const before = ice.velocityMps;
          store.step();
          expect(ice.clutchState).toBe('locked');
          expect(ice.velocityMps).toBeGreaterThan(before);
          const { roadN, gripLimitN, isTractionLimited } = view(store, 'ice');
          expect(isTractionLimited ? roadN : Math.min(roadN, gripLimitN)).toBeCloseTo(isTractionLimited ? product * W : roadN, 6);
        }
      }
    }
  });

  it('the limited pull is the same force on both sides of it', () => {
    const road = offsets.map((steps) => {
      const store = limited({ inertia: ILLUSTRATIVE });
      store.setVehicleSpeed(neighbour(LOCK, steps));
      store.step(1e-6);
      return view(store, 'ice').roadN;
    });
    for (const force of road) expect(force).toBeCloseTo(0.45 * W, 6);
  });

  it('too little grip for the hill: from just above it the car slows down through it and the clutch lets go', () => {
    const store = limited({ friction: 0.2, inertia: ILLUSTRATIVE, controls: { gradePercent: 15 } });
    store.setVehicleSpeed(LOCK + 0.01);
    const { ice } = store.getMutableState();
    const states: string[] = [];
    for (let i = 0; i < 10; i++) {
      store.step();
      if (states.at(-1) !== ice.clutchState) states.push(ice.clutchState);
    }
    expect(states).toEqual(['slipping']); // released inside the first step, and never locked again
    expect(ice.velocityMps).toBeLessThan(LOCK);
  });
});

describe('the torque cliffs: 4,500 rpm with field weakening off, 18,000 rpm with it on', () => {
  /** Filippov by hand: below the cliff the motor pulls with what the tyres take, above it with nothing. */
  const cases = [
    ['grip above what the road resists: the car is held at the cliff', 1.2, true],
    ['grip just above it: still held', 1.001, true],
    ['grip just below it: the car cannot even reach the cliff', 0.999, false],
  ] as const;

  it.each(cases.flatMap((c) => ([false, true] as const).map((on) => [...c, on] as const)))('%s (friction × %f, held %s, field weakening %s)', (_, times, held, fieldWeakening) => {
    const CLIFF = speedAt(fieldWeakening ? 18_000 : 4_500, EV_RATIO);
    const resistance = ROLLING + drag(CLIFF);
    // A store cannot be placed beyond 60 m/s backwards, so the 18,000 rpm cliff (67 m/s) only forwards.
    for (const gearSelector of fieldWeakening ? (['D'] as const) : (['D', 'R'] as const)) {
      const sign = gearSelector === 'D' ? 1 : -1;
      const store = limited({ friction: (times * resistance) / W, share: 1, controls: { fieldWeakening, gearSelector } });
      if (sign === 1) store.setVehicleSpeed(CLIFF);
      else {
        store.setGearSelector('N'); // a gear against the speed would be refused
        store.setVehicleSpeed(-CLIFF);
        store.setGearSelector('R');
      }
      const { ev } = store.getMutableState();
      for (let i = 0; i < 20; i++) store.step();
      expect(ev.isBoundaryHeld).toBe(held);
      if (held) {
        expect(ev.velocityMps).toBe(sign * CLIFF);
        expect(view(store, 'ev')).toMatchObject({ isTractionLimited: false });
        expect(view(store, 'ev').roadN).toBeCloseTo(sign * resistance, 6);
      } else {
        expect(sign * ev.velocityMps).toBeLessThan(CLIFF);
        expect(view(store, 'ev').isTractionLimited).toBe(true);
        expect(view(store, 'ev').roadN).toBeCloseTo(sign * times * resistance, 6);
      }
    }
  });

  it('switching field weakening on at the cliff lets the limited car go on at once', () => {
    const store = limited({ controls: { fieldWeakening: false } });
    store.setVehicleSpeed(CLIFF);
    store.step();
    const { ev } = store.getMutableState();
    expect(ev.isBoundaryHeld).toBe(true);
    store.setFieldWeakening(true);
    store.step();
    expect(ev.isBoundaryHeld).toBe(false);
    expect(ev.accelerationMps2).toBeCloseTo((0.45 * W - ROLLING - drag(CLIFF)) / MASS, 6);
    expect(view(store, 'ev').isTractionLimited).toBe(true);
  });

  it('slowing down from above it on a hill, the car meets the limited pull below', () => {
    const store = limited({ friction: 0.2, controls: { fieldWeakening: false, gradePercent: 15 } });
    store.setVehicleSpeed(CLIFF + 0.02);
    const { ev } = store.getMutableState();
    store.step();
    expect(ev.velocityMps).toBeLessThan(CLIFF);
    const { roadN, gripLimitN, isTractionLimited, intervalS } = view(store, 'ev');
    expect(isTractionLimited).toBe(true);
    expect(roadN).toBeCloseTo(gripLimitN, 6);
    expect(intervalS).toBeLessThan(DT);
    expect(ev.motorTorqueNm).toBeCloseTo((gripLimitN * R) / (EV_RATIO * 0.95), 6);
  });
});

it('a shift that ends and an upshift that starts inside one step: the view shows the last piece, and nothing is asked for', () => {
  const store = limited({ controls: { throttle: 1 } });
  store.setVehicleSpeed(speedAt(6_200, FIRST) - 0.001);
  const { ice } = store.getMutableState();
  store.step(); // first to second starts inside this step
  expect(ice.isShifting).toBe(true);
  for (let i = 0; i < 5; i++) store.step((ice.shiftTimerS - 0.001) / (5 - i)); // to one millisecond before it ends
  store.setVehicleSpeed(speedAt(6_200, 2.4 * 3.5) - 0.02);
  store.step(0.05);
  expect([ice.gear, ice.targetGear]).toEqual([2, 3]);
  expect(ice.isShifting).toBe(true);
  expect(view(store, 'ice')).toMatchObject({ requestedN: 0, deliveredN: 0, requestedTorqueNm: 0, isTractionLimited: false });
  expect(view(store, 'ice').intervalS).toBeGreaterThan(0);
  expect(view(store, 'ice').intervalS).toBeLessThan(0.049);
});

it('slowing down through the 18,000 rpm cliff, the motor readout is the limited torque too', () => {
  const store = limited({ friction: 0.2, controls: { gradePercent: 15 } });
  store.setVehicleSpeed(speedAt(18_000, EV_RATIO) + 0.01);
  store.step();
  const { ev } = store.getMutableState();
  expect(ev.velocityMps).toBeLessThan(speedAt(18_000, EV_RATIO));
  expect(ev.motorTorqueNm).toBeCloseTo((0.1 * W * Math.cos(Math.atan(0.15)) * R) / (EV_RATIO * 0.95), 6); // 59.91 of 100 N·m
  expect(view(store, 'ev').requestedTorqueNm).toBeCloseTo(100, 9);
  expect(view(store, 'ev').isTractionLimited).toBe(true);
});

describe('halving the step halves the error', () => {
  const speeds = (build: () => SimulationStore, seconds: number, car: 'ice' | 'ev'): number[] =>
    [240, 480, 960, 1_920].map((hz) => {
      const store = build();
      for (let i = 0; i < seconds * hz; i++) store.step(1 / hz);
      return store.getMutableState()[car].velocityMps;
    });

  it.each([
    ['ICE, limited through the clutch lock-up', 'ice', 2, {}],
    ['ICE, limited, then no longer', 'ice', 2, { friction: 1.05, share: 0.6 }],
    ['EV, limited, then no longer', 'ev', 4, { friction: 1, share: 0.62 }],
    ['ICE without inertias, free, then limited in first gear', 'ice', 2, { friction: 1, share: 0.75, inertia: {} }],
    ['EV in reverse on a hill', 'ev', 2, { controls: { gearSelector: 'R', gradePercent: 10 } }],
  ] as const)('%s', (name, car, seconds, setup) => {
    const once = limited({ inertia: ILLUSTRATIVE, ...setup });
    const flags: boolean[] = [];
    for (let i = 0; i < seconds * 240; i++) {
      once.step(1 / 240);
      const flag = view(once, car).isTractionLimited;
      if (flags.at(-1) !== flag) flags.push(flag);
    }
    // The run must really pass through the change it is named after.
    expect(flags.slice(0, 2)).toEqual(name.includes('no longer') ? [true, false] : name.includes('free, then') ? [false, true] : [true]);
    const v = speeds(() => limited({ inertia: ILLUSTRATIVE, ...setup }), seconds, car);
    const order = Math.log2((v[0]! - v[1]!) / (v[1]! - v[2]!));
    const finer = Math.log2((v[1]! - v[2]!) / (v[2]! - v[3]!));
    for (const p of [order, finer]) expect(Math.abs(p - 1)).toBeLessThan(0.1);
  });
});

it('over a whole limited launch, clutch heat is delivered torque × slip speed × time', () => {
  const store = limited();
  const { ice } = store.getMutableState();
  let heatJ = 0;
  let steps = 0;
  for (; steps < 240 * 3; steps++) {
    const inputRadPerS = (ice.velocityMps / R) * FIRST;
    const dt = 1 / 240;
    store.step(dt);
    if (ice.clutchState !== 'slipping') break; // without an engine inertia, lock-up waits for a step's start
    const deliveredNm = (view(store, 'ice').deliveredN * R) / (FIRST * 0.88);
    heatJ += deliveredNm * ((2_800 * Math.PI) / 30 - inputRadPerS) * dt;
  }
  expect(steps).toBeGreaterThan(300);
  expect(heatJ).toBeGreaterThan(40_000);
  expect(Math.abs(store.getEnergyLedger().ice.clutchHeatJ - heatJ)).toBeLessThan(1e-9 * heatJ);
});

it('an upshift that begins exactly at the end of a step: the view still shows the pull, and the next step the shift', () => {
  const start = () => {
    const store = limited();
    store.setVehicleSpeed(speedAt(6_200, FIRST) - 0.02);
    return store;
  };
  const probe = start();
  probe.step();
  const untilShift = DT - view(probe, 'ice').intervalS;
  // The step that ends on the event to the last bit: rounding decides which of the nearest lengths it is.
  const store = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, 6, 7, 8]
    .map((steps) => {
      const candidate = start();
      candidate.step(neighbour(untilShift, steps));
      return candidate;
    })
    .find((candidate) => candidate.getMutableState().ice.isShifting && view(candidate, 'ice').isTractionLimited)!;
  expect(store).toBeDefined();
  const { ice } = store.getMutableState();
  expect([ice.isShifting, ice.engineTorqueNm]).toEqual([true, 0]);
  expect(view(store, 'ice').isTractionLimited).toBe(true);
  expect(view(store, 'ice').roadN).toBeCloseTo(0.45 * W, 6);
  expect(view(store, 'ice').requestedN).toBeCloseTo((view(store, 'ice').requestedTorqueNm * FIRST * 0.88) / R, 6);
  expect(view(store, 'ice').requestedTorqueNm).toBeCloseTo(278.06, 1); // the curve just below 6,200 rpm
  store.step();
  expect(view(store, 'ice')).toMatchObject({ requestedTorqueNm: 0, isTractionLimited: false });
});

it('the flag changes without a new UI snapshot', () => {
  const store = limited({ friction: 1, share: 0.66, controls: { throttle: 1 } });
  store.step();
  let snapshots = 0;
  store.subscribe(() => snapshots++);
  const seen = new Set<string>();
  for (let i = 0; i < 4; i++) {
    for (const throttle of [1, 0.2]) {
      store.setThrottle(throttle);
      const afterControl = snapshots;
      const before = CARS.map((car) => view(store, car).isTractionLimited).join();
      store.step();
      const now = CARS.map((car) => view(store, car).isTractionLimited).join();
      seen.add(`${before}>${now}`);
      expect(snapshots).toBe(afterControl);
    }
  }
  expect(seen).toContain('true,true>false,false');
  expect(seen).toContain('false,false>true,true');
});

it('limit switched off in words or left out: the same run, and no view', () => {
  const off = createSimulationStore({ initialControls: { throttle: 1 }, params: { traction: { enabled: false } } });
  const plain = createSimulationStore({ initialControls: { throttle: 1 } });
  for (let i = 0; i < 300; i++) for (const store of [off, plain]) store.step();
  expect(off.getTraction()).toBeNull();
  expect(off.getMutableState()).toEqual(plain.getMutableState());
  expect(off.getEnergyLedger()).toEqual(plain.getEnergyLedger());
});
