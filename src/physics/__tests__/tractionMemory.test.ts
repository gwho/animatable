/**
 * What the limiter remembers must not show (#141). It keeps its last answer, and works out
 * `requestedN` only when somebody reads it: neither may change a number.
 */
import { describe, expect, it } from 'vitest';
import { createTractionAnswer, createTractionLimiter } from '../traction';
import { resolveSimParams } from '../params';
import { ILLUSTRATIVE } from './inertiaOracle';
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

describe('the view describes the last sub-interval, however late it is read', () => {
  it('requested force: unchanged by new controls and by further questions', () => {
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
