/**
 * P2 (#117, ADR 0013 §1.3): the coupling predicate and the equivalent mass.
 *
 * Expected masses are typed from the hand calculation in the ADR
 * (m + Σ J·G²/r², r² = 0.1024 m²), not recomputed with production helpers.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { equivalentMassKg, resolveSimParams, type IceCoupling } from '../index';
import { EV_RATIO, ILLUSTRATIVE, MASS, OVERALL, OVERALL_REVERSE } from './inertiaOracle';

const params = resolveSimParams({ inertia: ILLUSTRATIVE });
const WHEELS = 1_689.0625; // 1650 + 4/0.1024
const WHEELS_AND_INPUT_1ST = 1_714.974121; // + 0.015·13.3²/0.1024
const LOCKED_1ST = 2_060.462402; // + 0.2·13.3²/0.1024

const driving: IceCoupling = { gear: 1, isShifting: false, clutchState: 'locked', velocityMps: 5 };
const mass = (patch: Partial<IceCoupling>, selector: 'P' | 'R' | 'N' | 'D' = 'D'): number =>
  equivalentMassKg(params, 'ice', { ...driving, ...patch }, selector);

describe('equivalent mass: ICE coupling table, first gear', () => {
  const rows: [string, Partial<IceCoupling>, 'P' | 'R' | 'N' | 'D', number][] = [
    ['locked, moving in the selected direction: everything', {}, 'D', LOCKED_1ST],
    ['slipping: wheels and input side', { clutchState: 'slipping' }, 'D', WHEELS_AND_INPUT_1ST],
    ['open: wheels and input side', { clutchState: 'open' }, 'D', WHEELS_AND_INPUT_1ST],
    ['shifting: wheels only', { isShifting: true, clutchState: 'open' }, 'D', WHEELS],
    ['N: wheels only', { clutchState: 'open' }, 'N', WHEELS],
    ['P: wheels only', { clutchState: 'open' }, 'P', WHEELS],
    ['locked, rolling back in D: the engine is held at 0 rpm, the input shaft turns backwards', { velocityMps: -5 }, 'D', WHEELS_AND_INPUT_1ST],
    ['open, rolling back in D: the input side stays in', { velocityMps: -5, clutchState: 'open' }, 'D', WHEELS_AND_INPUT_1ST],
    ['locked at standstill: no engine', { velocityMps: 0 }, 'D', WHEELS_AND_INPUT_1ST],
  ];
  for (const [name, patch, selector, expected] of rows) {
    it(name, () => expect(mass(patch, selector)).toBeCloseTo(expected, 5));
  }
});

describe('equivalent mass: ratios', () => {
  it('every forward gear reflects the inertias with its own ratio squared', () => {
    // J·G²/0.1024 with J = 0.215: G = 13.3, 8.4, 5.95, 4.55, 3.5, 2.8.
    const byHand = [371.399902, 148.148438, 74.331421, 43.467163, 25.720215, 16.460938];
    byHand.forEach((extra, i) => expect(mass({ gear: i + 1 }), `gear ${i + 1}`).toBeCloseTo(WHEELS + extra, 5));
  });

  it('reverse uses the reverse ratio (11.9), whatever forward gear is remembered', () => {
    const expected = WHEELS + (0.215 * 11.9 * 11.9) / 0.1024; // 1,986.388184
    for (const gear of [1, 2, 6]) expect(mass({ gear, velocityMps: -5 }, 'R')).toBeCloseTo(expected, 9);
    expect(mass({ gear: 2, velocityMps: 5 }, 'R')).toBeCloseTo(WHEELS + (0.015 * 11.9 * 11.9) / 0.1024, 9);
  });

  it('the hand ratios are gearbox × 3.5', () => {
    [3.8, 2.4, 1.7, 1.3, 1.0, 0.8].forEach((g, i) => expect(OVERALL[i + 1]).toBeCloseTo(g * 3.5, 12));
    expect(OVERALL_REVERSE).toBeCloseTo(3.4 * 3.5, 12);
  });
});

describe('equivalent mass: EV', () => {
  it('wheels and rotor are always in: 1650 + (4 + 0.04·81)/0.1024 = 1,720.703125 kg', () => {
    expect(EV_RATIO * EV_RATIO).toBe(81);
    expect(equivalentMassKg(params, 'ev')).toBeCloseTo(1_720.703125, 9);
  });
});

describe('equivalent mass: opt-in', () => {
  it('with every inertia 0 it is the physical mass, bit for bit, in every state', () => {
    const zero = resolveSimParams({ vehicle: { massKg: 1_777.7 } });
    expect(equivalentMassKg(zero, 'ice', driving, 'D')).toBe(1_777.7);
    expect(equivalentMassKg(zero, 'ice', driving, 'N')).toBe(1_777.7);
    expect(equivalentMassKg(zero, 'ev')).toBe(1_777.7);
    expect(MASS).toBe(1_650);
  });
});

describe('the oracle is independent of production (ADR 0013 §6.1)', () => {
  it('inertiaOracle.ts imports nothing', () => {
    const source = readFileSync(new URL('./inertiaOracle.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/^\s*import\b|\brequire\(|\bimport\(/m);
  });

  for (const file of ['rotatingInertia.test.ts', 'rotatingInertiaEvents.test.ts', 'rotatingInertiaConvergence.test.ts']) {
    it(`${file} uses neither the production equivalent mass nor its ratios`, () => {
      const source = readFileSync(new URL(file, import.meta.url), 'utf8');
      expect(source).not.toMatch(/equivalentMassKg|IceCoupling/);
      expect(source).not.toMatch(/getIceGearRatio|iceOverallRatio|ICE_GEAR_RATIOS|ICE_FINAL_DRIVE|ICE_REVERSE_RATIO|EV_REDUCTION_RATIO|WHEEL_RADIUS_M/);
    });
  }
});
