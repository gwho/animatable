/**
 * P3 (#141): the slope's share of the forces is kept while its inputs stay the same.
 * What must not happen: a value from another grade or another car.
 */
import { describe, expect, it } from 'vitest';
import { VEHICLE_PARAMS, computeLongitudinalForces } from '../index';

describe('forces on a slope', () => {
  const at = (grade: number, change: object = {}) => {
    const { gradeN, rollingN } = computeLongitudinalForces(0, 10, grade, { ...VEHICLE_PARAMS, ...change });
    return { gradeN, rollingN };
  };
  const byHand = (grade: number, { m = 1_650, g = 9.81, c = 0.012 } = {}) => {
    const angle = Math.atan(grade / 100);
    return { gradeN: -m * g * Math.sin(angle), rollingN: -(c * m * g * Math.cos(angle)) };
  };

  it('follow every change of grade, mass, gravity and rolling resistance, in any order', () => {
    for (let round = 0; round < 2; round++) {
      expect(at(10)).toEqual(byHand(10));
      expect(at(10)).toEqual(byHand(10));
      expect(at(3)).toEqual(byHand(3));
      expect(at(3, { massKg: 1_800 })).toEqual(byHand(3, { m: 1_800 }));
      expect(at(3, { gravityMps2: 1.62 })).toEqual(byHand(3, { g: 1.62 }));
      expect(at(3, { rollingResistanceCoefficient: 0.02 })).toEqual(byHand(3, { c: 0.02 }));
    }
  });

  it('keep the sign of a zero slope, whatever another car asked before', () => {
    for (const grade of [0, -0, 0]) expect(Object.is(at(grade).gradeN, -1_650 * 9.81 * grade)).toBe(true);
  });
});
