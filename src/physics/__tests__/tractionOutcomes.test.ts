/**
 * P3 (#141): what the limit means for the two cars, and the two B11 counterexamples with
 * it. The times also come out of a separate simulator without any engine code (the wave 6
 * design evidence), so they are fixed here as plain numbers.
 */
import { describe, expect, it } from 'vitest';
import { createSimulationStore, type SimulationStore } from '../index';
import { ILLUSTRATIVE } from './inertiaOracle';
import { CARS, W, limited, view, type Car } from './tractionSetup';

/** Seconds both cars need from rest to `kmh`, interpolated in the step that reaches it. */
function timesTo(store: SimulationStore, kmh: number): { ice: number; ev: number } {
  const goal = kmh / 3.6;
  const dt = 1 / 960;
  const times = { ice: Number.NaN, ev: Number.NaN };
  const { ice, ev } = store.getMutableState();
  const cars = { ice, ev };
  for (let i = 0; i < 12 * 960 && CARS.some((car) => Number.isNaN(times[car])); i++) {
    const before = { ice: ice.velocityMps, ev: ev.velocityMps };
    store.step(dt);
    for (const car of CARS) {
      const now = cars[car].velocityMps;
      if (Number.isNaN(times[car]) && now >= goal) times[car] = (i + (goal - before[car]) / (now - before[car])) * dt;
    }
  }
  return times;
}

describe('0 to 50 km/h: the four teaching cases', () => {
  it.each([
    ['equal shares, ordinary friction: a tie, because the tyres limit both', 0.9, 0.5, 0.5, 3.244, 3.244],
    ['more friction: the EV is limited by its motor from rest, the ICE has more force in first gear', 1.15, 0.6, 0.6, 2.093, 2.189],
    ['R5 counterexample: the ICE wins', 1.2, 0.6, 0.6, 2.026, 2.189],
    ['unequal shares: the car with more load on its driven axle wins', 0.9, 0.5, 0.54, 3.244, 2.997],
  ])('%s', (_, friction, ice, ev, iceS, evS) => {
    const times = timesTo(limited({ friction, share: { ice, ev } }), 50);
    expect(times.ice).toBeCloseTo(iceS, 2);
    expect(times.ev).toBeCloseTo(evS, 2);
  });

  it('while both cars are limited they move together, step by step and to the last bit', () => {
    const store = limited();
    for (let i = 0; i < 190; i++) {
      store.step();
      const { ice, ev } = store.getMutableState();
      expect(CARS.map((car) => view(store, car).isTractionLimited)).toEqual([true, true]);
      expect(ice.velocityMps).toBe(ev.velocityMps);
      expect(ice.distanceM).toBe(ev.distanceM);
    }
  });

  it.each([
    ['forward', 'D', {}, 1, 0, 0.6603, 'ice'],
    ['forward, illustrative inertias', 'D', ILLUSTRATIVE, 1, 0, 0.566, 'ev'],
    ['reverse', 'R', {}, 1, 0, 0.6335, 'ev'],
    ['reverse, illustrative inertias', 'R', ILLUSTRATIVE, 1, 0, 0.5441, 'ev'],
    ['half throttle, to 40 km/h', 'D', {}, 0.5, 0, 0.2561, 'ev'],
    ['half throttle, to 40 km/h, illustrative inertias', 'D', ILLUSTRATIVE, 0.5, 0, 0.2142, 'ev'],
    ['15 %% uphill', 'D', {}, 1, 15, 0.6677, 'ice'],
    ['15 %% uphill, illustrative inertias', 'D', ILLUSTRATIVE, 1, 15, 0.598, 'ev'],
  ] as const)('the tie holds up to a threshold and no further: %s', (_, gearSelector, inertia, throttle, gradePercent, edge, winner) => {
    const goal = (throttle === 1 ? 50 : 40) / 3.6;
    const run = (product: number) => {
      const store = limited({ friction: 1, share: product, inertia, controls: { gearSelector, throttle, gradePercent } });
      let alwaysLimited = true;
      for (let i = 0; i < 30 * 240 && Math.abs(store.getMutableState().ev.velocityMps) < goal; i++) {
        store.step(1 / 240);
        alwaysLimited &&= CARS.every((car) => view(store, car).isTractionLimited);
      }
      const { ice, ev } = store.getMutableState();
      expect(Math.abs(ev.velocityMps)).toBeGreaterThanOrEqual(goal);
      return { alwaysLimited, iceLeadM: Math.abs(ice.distanceM) - Math.abs(ev.distanceM) };
    };
    const below = run(edge - 0.0005);
    expect(below.alwaysLimited).toBe(true);
    expect(Math.abs(below.iceLeadM)).toBeLessThan(1e-5); // the clutch lock-up cuts only the ICE's step, so the last digits may differ
    expect(run(edge + 0.0005).alwaysLimited).toBe(false); // and then only the powertrain sets the pace for a moment
    const lead = run(edge + 0.03).iceLeadM;
    expect(winner === 'ice' ? lead : -lead).toBeGreaterThan(1e-3);
  });

  it('two traction-limited cars are not equal once one of them has no torque left to cut', () => {
    const store = limited({ friction: 0.05, inertia: ILLUSTRATIVE, controls: { gradePercent: 15 } });
    store.setVehicleSpeed(12);
    store.step();
    const { ice, ev } = store.getMutableState();
    expect(CARS.map((car) => view(store, car).isTractionLimited)).toEqual([true, true]);
    expect(ice.engineTorqueNm).toBe(0);
    expect(ev.motorTorqueNm).toBeGreaterThan(10);
    expect(ice.accelerationMps2).toBeCloseTo(-1.3146, 4);
    expect(ev.accelerationMps2).toBeCloseTo(-1.3476, 4);
  });

  it('at any grip the tie ends at the first upshift, 56.2 km/h', () => {
    const store = limited({ share: 0.3 });
    const { ice, ev } = store.getMutableState();
    for (let i = 0; i < 20 * 60 && !ice.isShifting; i++) {
      expect(ice.velocityMps).toBe(ev.velocityMps);
      store.step();
    }
    expect(ice.velocityMps * 3.6).toBeCloseTo(56.2, 1);
    store.step();
    expect(ice.velocityMps).toBeLessThan(ev.velocityMps);
  });
});

describe('whole runs against a separate simulator', () => {
  // Share 0.60. Seconds to 50 km/h, 100 km/h and 400 m, from the Python simulator of the design
  // evidence (not in the repository): another integration method (Runge-Kutta), its own constants, and a limit found by
  // searching for the torque at which the road force meets the grip. A reviewer's simulator gives the same.
  it.each([
    ['ice', 0.5, false, 4.9429, 10.7032, 17.6235],
    ['ev', 0.5, false, 4.9429, 10.0546, 17.1232],
    ['ice', 0.9, false, 2.6894, 6.8019, 14.8106],
    ['ev', 0.9, false, 2.6894, 5.7037, 13.8878],
    ['ice', 1.15, false, 2.0933, 6.147, 14.2695],
    ['ev', 1.15, false, 2.1892, 5.0299, 13.3477],
    ['ice', 1.2, false, 2.0261, 6.0798, 14.2137],
    ['ev', 1.2, false, 2.1892, 5.0299, 13.3477],
    ['ice', 0.5, true, 5.0015, 10.8217, 17.7427],
    ['ev', 0.5, true, 5.0015, 10.1737, 17.2281],
    ['ice', 0.9, true, 2.7213, 7.126, 15.0539],
    ['ev', 0.9, true, 2.7213, 5.8247, 14.0204],
    ['ice', 1.15, true, 2.2097, 6.6105, 14.6133],
    ['ev', 1.15, true, 2.281, 5.2407, 13.5517],
    ['ice', 1.2, true, 2.2085, 6.6093, 14.6121],
    ['ev', 1.2, true, 2.281, 5.2407, 13.5517],
  ] as [Car, number, boolean, number, number, number][])('%s, friction %f, inertias: %s', (car, friction, inertias, ...expected) => {
    const run = (hz: number): number[] => {
      const store = limited({ friction, share: 0.6, inertia: inertias ? ILLUSTRATIVE : {} });
      const now = store.getMutableState()[car];
      const goals = [() => now.velocityMps - 50 / 3.6, () => now.velocityMps - 100 / 3.6, () => now.distanceM - 400];
      const times: number[] = [];
      for (let i = 0; i < 40 * hz && times.length < 3; i++) {
        const before = goals.map((gap) => gap());
        store.step(1 / hz);
        goals.forEach((gap, k) => {
          if (before[k]! < 0 && gap() >= 0) times[k] = (i - before[k]! / (gap() - before[k]!)) / hz;
        });
      }
      return times;
    };
    // First-order scheme: 2·fine − coarse removes the leading error.
    const [coarse, fine] = [run(480), run(960)];
    expected.forEach((t, k) => expect(Math.abs(2 * fine[k]! - coarse[k]! - t)).toBeLessThan(3e-4));
  });
});

describe('the bound on acceleration, d·a ≤ μλg', () => {
  const bound = 0.45 * 9.81;
  const most = (setup: Parameters<typeof limited>[0], startMps = 0): number => {
    const store = limited(setup);
    store.setVehicleSpeed(startMps);
    const d = setup?.controls?.gearSelector === 'R' ? -1 : 1;
    let top = -Infinity;
    for (let i = 0; i < 120; i++) {
      store.step();
      for (const car of CARS) top = Math.max(top, d * store.getMutableState()[car].accelerationMps2);
    }
    return top;
  };

  it('holds forwards on the flat and uphill, and in reverse on the flat', () => {
    for (const inertia of [{}, ILLUSTRATIVE]) {
      expect(most({ inertia })).toBeLessThan(bound);
      expect(most({ inertia, controls: { gradePercent: 15 } })).toBeLessThan(bound);
      expect(most({ inertia, controls: { gearSelector: 'R' } })).toBeLessThan(bound);
    }
  });

  it('not in reverse on a slope, where gravity helps', () => {
    expect(most({ controls: { gearSelector: 'R', gradePercent: 15 } })).toBeGreaterThan(bound);
  });

  it('not while rolling against the gear, where the road’s resistance helps', () => {
    expect(most({}, -0.45)).toBeGreaterThan(bound);
  });
});

describe('the B11 counterexamples stay solved', () => {
  const rollingBack = (traction: boolean) => {
    const controls = { throttle: 0.5 } as const;
    const store = traction ? limited({ friction: 0.7, controls }) : createSimulationStore({ initialControls: controls });
    store.setVehicleSpeed(-1);
    store.step(1 / 960);
    return store;
  };

  it('1, EV in D rolling back at 1 m/s: the gears lose energy, with and without the limit', () => {
    const free = rollingBack(false);
    expect(free.getMutableState().ev.forces.tractiveN).toBeCloseTo(5_921.05, 2);
    const cut = rollingBack(true);
    expect(cut.getMutableState().ev.forces.tractiveN).toBeCloseTo(0.35 * W, 6);
    for (const store of [free, cut]) {
      const { tractiveWorkJ, drivelineLossJ } = store.getEnergyLedger().ev;
      expect(tractiveWorkJ).toBeLessThan(0);
      expect(drivelineLossJ).toBeCloseTo(-tractiveWorkJ * 0.05, 9);
    }
  });

  it('1, in numbers: +4.78 J over one 1/60 s step without the limit', () => {
    const store = createSimulationStore({ initialControls: { throttle: 0.5 } });
    store.setVehicleSpeed(-1);
    store.step();
    expect(store.getEnergyLedger().ev.drivelineLossJ).toBeCloseTo(4.78, 2);
  });

  it('2, ICE in first at 8 m/s with inertias: 6.0567 m/s² free; limited, the tyres alone decide', () => {
    const free = createSimulationStore({ initialControls: { throttle: 1 }, params: { inertia: ILLUSTRATIVE } });
    free.setVehicleSpeed(8);
    free.step(1 / 960);
    expect(free.getMutableState().ice.accelerationMps2).toBeCloseTo(6.0567, 4);

    const cut = limited({ friction: 1.05, share: 0.6, inertia: ILLUSTRATIVE });
    cut.setVehicleSpeed(8);
    cut.step(1 / 960);
    expect(view(cut, 'ice').isTractionLimited).toBe(true);
    expect(view(cut, 'ice').roadN).toBeCloseTo(0.63 * W, 6);
    expect(cut.getMutableState().ice.accelerationMps2).toBeCloseTo((0.63 * W - 0.012 * W - 0.39445 * 64) / (1_650 + 19.53125), 6);
  });
});
