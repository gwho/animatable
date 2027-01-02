/**
 * P3 (#141): the energy account with the traction limit on. Torque that is cut is never
 * produced, so it must appear nowhere: not as heat, not as loss, not as a balancing entry.
 */
import { describe, expect, it } from 'vitest';
import type { SimulationStore } from '../index';
import { ILLUSTRATIVE, OVERALL, OVERALL_REVERSE, R, worksJ } from './inertiaOracle';
import { CARS, DT, limited, view, type Car } from './tractionSetup';

const ETA = { ice: 0.88, ev: 0.95 } as const;

describe.each([
  ['no inertias', {}],
  ['illustrative inertias', ILLUSTRATIVE],
])('%s', (_, inertia) => {
  it.each([0.02, 0.3, 0.45, 0.72])('friction × share %d: kinetic energy equals the sum of the works, in D, R, uphill and at the cliff', (share) => {
    for (const controls of [{}, { gearSelector: 'R' }, { gradePercent: 12 }, { fieldWeakening: false }] as const) {
      const store = limited({ friction: 1, share, inertia, controls });
      for (let i = 0; i < 900; i++) {
        if (i === 300) store.setThrottle(0.4);
        if (i === 500) store.setThrottle(1);
        store.step();
      }
      for (const car of CARS) {
        const ledger = store.getEnergyLedger()[car];
        const { sum, magnitude } = worksJ(ledger);
        expect(Math.abs(ledger.kineticEnergyJ + ledger.rotationalKineticEnergyJ - sum)).toBeLessThan(1e-6 + 1e-12 * magnitude);
        expect(ledger.drivelineLossJ).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it.each([
    ['driving forward', 'D', 0.4],
    ['driving backward', 'R', -0.4],
    ['rolling back in D', 'D', -0.4],
    ['rolling forward in R', 'R', 0.4],
  ] as const)('%s: machine work = wheel work + gear loss, from shaft torque and distance', (_case, gearSelector, v0) => {
    const store = limited({ inertia, controls: { gearSelector: 'N' } });
    store.setVehicleSpeed(v0);
    store.setGearSelector(gearSelector);
    store.step(1 / 960);
    const { ice, ev } = store.getMutableState();
    const d = gearSelector === 'D' ? 1 : -1;
    const shaftN: Record<Car, number> = {
      ice: (d * ice.engineTorqueNm * (d > 0 ? OVERALL[1]! : OVERALL_REVERSE)) / R,
      ev: (d * ev.motorTorqueNm * 9) / R,
    };
    const gearedKg: Record<Car, number> = Object.keys(inertia).length === 0 ? { ice: 0, ev: 0 } : { ice: (0.015 * (d > 0 ? OVERALL[1]! : OVERALL_REVERSE) ** 2) / R ** 2, ev: (0.04 * 81) / R ** 2 };
    for (const car of CARS) {
      const { distanceM, forces } = store.getMutableState()[car];
      expect(view(store, car).isTractionLimited).toBe(true);
      const intoGearsJ = (shaftN[car] - gearedKg[car] * forces.accelerationMps2) * distanceM;
      const outOfGearsJ = view(store, car).deliveredN * distanceM;
      expect(Math.sign(outOfGearsJ)).toBe(Math.sign(d * v0));
      expect(outOfGearsJ).toBeCloseTo(intoGearsJ > 0 ? intoGearsJ * ETA[car] : intoGearsJ / ETA[car], 6);
      expect(store.getEnergyLedger()[car].drivelineLossJ).toBeCloseTo(intoGearsJ - outOfGearsJ, 6);
    }
  });
});

describe('work of a limited car', () => {
  it('at the same speed, a limited car gets no more wheel work than the same car without the limit', () => {
    for (const v of [0, 2, 9, 20]) {
      const run = (friction: number, share: number): SimulationStore => {
        const store = limited({ friction, share });
        store.setVehicleSpeed(v);
        store.step(1e-6);
        return store;
      };
      const [cut, free] = [run(0.9, 0.5), run(5, 1)];
      for (const car of CARS) expect(Math.abs(cut.getEnergyLedger()[car].tractiveWorkJ)).toBeLessThanOrEqual(Math.abs(free.getEnergyLedger()[car].tractiveWorkJ));
    }
  });

  it('the wheels turn exactly with the road at any friction: there is no slip, and no slip loss', () => {
    const store = limited({ friction: 0.1, inertia: ILLUSTRATIVE });
    const turned = { ice: 0, ev: 0 };
    const last = { ice: 0, ev: 0 };
    for (let i = 0; i < 300; i++) {
      store.step(DT);
      for (const car of CARS) {
        const angle = store.getMutableState()[car].wheelAngleRad;
        turned[car] += (angle - last[car] + 2 * Math.PI) % (2 * Math.PI);
        last[car] = angle;
      }
    }
    for (const car of CARS) expect(turned[car] * R).toBeCloseTo(store.getMutableState()[car].distanceM, 6);
  });
});
