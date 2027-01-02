/**
 * What the limiter remembers must not show (#141). It keeps its last answer, and works out
 * `requestedN` only when somebody reads it: neither may change a number.
 */
import { describe, expect, it } from 'vitest';
import { createTractionAnswer, createTractionLimiter } from '../traction';
import { resolveSimParams } from '../params';
import type { SimulationControls } from '../types';
import { ILLUSTRATIVE, OVERALL, R } from './inertiaOracle';
import { CARS, limited, view } from './tractionSetup';

const params = resolveSimParams({ inertia: ILLUSTRATIVE, traction: { enabled: true, frictionCoefficient: 0.4, iceDrivenAxleShare: 0.5, evDrivenAxleShare: 0.5 } });

describe('a limiter that has been asked before', () => {
  // [asked N·m, speed m/s, grade %, geared mass kg]: from each to the next, exactly one thing changes.
  const asks: [number, number, number, number][] = [
    [9_000, 10, 0, 30], [9_000, 10, 15, 30], [9_000, 10, 15, 90], [-9_000, 10, 15, 90], [-9_000, -10, 15, 90],
    [-9_000, 0, 15, 90], [9_000, 0, 15, 90], [9_000, 0, 0, 90], [9_000, 0, 0, 0], [9_000, 1e-10, 0, 0], [100, 1e-10, 0, 0], [0, 1e-10, 0, 0], [9_000, 1e-10, 0, 0],
  ];
  it.each(CARS)('answers like a new one, whichever single thing changed since (%s)', (car) => {
    const used = createTractionLimiter(params, car)!;
    for (const [nm, v, grade, kg] of asks) {
      const [a, b] = [createTractionAnswer(), createTractionAnswer()];
      expect(used.limit(nm, v, grade, kg, a)).toBe(createTractionLimiter(params, car)!.limit(nm, v, grade, kg, b));
      expect(a).toEqual(b);
    }
    const seen = new Set(asks.slice(0, 9).map(([nm, v, grade, kg]) => used.limit(nm, v, grade, kg, createTractionAnswer())));
    expect(seen.size).toBeGreaterThanOrEqual(8); // the changes matter, so an answer kept too long would show
  });
});

describe('the Equivalent Mass the store keeps', () => {
  // ½·J·(G/r)²·v² of the wheels and of what turns in front of the gears (kg·m²), at 5 m/s.
  const rotationalJ = (frontKgM2: number, ratio: number) => 0.5 * ((ILLUSTRATIVE.wheelsKgM2 + frontKgM2 * ratio ** 2) / R ** 2) * 25;
  const { gearboxInputKgM2: input, engineKgM2: engine } = ILLUSTRATIVE;
  it('follows gear and selector at an unchanged speed', () => {
    const store = limited({ inertia: ILLUSTRATIVE, friction: 1, controls: { throttle: 0 } });
    const after = (controls: Partial<SimulationControls>): number => {
      store.setControls(controls);
      store.setVehicleSpeed(5);
      store.step(1e-12);
      return store.getEnergyLedger().ice.rotationalKineticEnergyJ;
    };
    expect(after({})).toBeCloseTo(rotationalJ(input + engine, OVERALL[1]!), 6); // 1,985 rpm: clutch locked
    expect(after({ iceGearMode: 'locked-4th' })).toBeCloseTo(rotationalJ(input, OVERALL[4]!), 6); // below the slip target
    expect(after({ gearSelector: 'N' })).toBeCloseTo(rotationalJ(0, 0), 6);
    expect(after({ gearSelector: 'D' })).toBeCloseTo(rotationalJ(input, OVERALL[4]!), 6);
  });
});

describe('the view describes the last sub-interval, however late it is read', () => {
  it('requested force: unchanged by new controls', () => {
    const make = () => limited({ inertia: ILLUSTRATIVE, controls: { gradePercent: 5 } });
    const [now, later] = [make(), make()];
    for (const store of [now, later]) {
      store.setVehicleSpeed(3);
      store.step();
    }
    const atOnce = CARS.map((car) => ({ ...view(now, car) }));
    later.setGrade(15);
    later.setThrottle(0.1);
    later.setGearSelector('N');
    expect(CARS.map((car) => ({ ...view(later, car) }))).toEqual(atOnce);
    for (const { requestedN, deliveredN } of atOnce) expect(requestedN).toBeGreaterThan(deliveredN + 1_000);
  });
});
