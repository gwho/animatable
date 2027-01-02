/**
 * P3 (#141): what the limit means for the two cars, and the two B11 counterexamples with
 * it. The times also come out of a separate simulator without any engine code (the wave 6
 * design evidence), so they are fixed here as plain numbers.
 */
import { describe, expect, it } from 'vitest';
import { createSimulationStore, type SimulationStore } from '../index';
import { ILLUSTRATIVE } from './inertiaOracle';
import { CARS, W, limited, view } from './tractionSetup';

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
    ['forward', 'D', {}, 0.6603],
    ['forward, illustrative inertias', 'D', ILLUSTRATIVE, 0.566],
    ['reverse', 'R', {}, 0.6335],
    ['reverse, illustrative inertias', 'R', ILLUSTRATIVE, 0.5441],
  ] as const)('the tie to 50 km/h holds up to friction × share %s', (_, gearSelector, inertia, edge) => {
    const run = (product: number) => {
      const store = limited({ friction: 1, share: product, inertia, controls: { gearSelector } });
      let alwaysLimited = true;
      for (let i = 0; i < 12 * 240 && Math.abs(store.getMutableState().ev.velocityMps) < 50 / 3.6; i++) {
        store.step(1 / 240);
        alwaysLimited &&= CARS.every((car) => view(store, car).isTractionLimited);
      }
      const { ice, ev } = store.getMutableState();
      return { alwaysLimited, gapM: Math.abs(ice.distanceM - ev.distanceM) };
    };
    const below = run(edge - 0.0005);
    expect(below.alwaysLimited).toBe(true);
    expect(below.gapM).toBeLessThan(1e-6); // the clutch lock-up cuts only the ICE's step, so the last digits may differ
    expect(run(edge + 0.0005).alwaysLimited).toBe(false); // and then only the powertrain sets the pace for a moment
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
