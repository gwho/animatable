/**
 * P3 (#141): the traction settings (ADR 0014). Off, or on with all three numbers
 * stated: each can decide which car wins, so a missing one is an error, never a default.
 */
import { describe, expect, it } from 'vitest';
import { DEFAULT_PARAMS, TRACTION_FRICTION_MAX, createSimulationStore, resolveSimParams, type SimParamOverrides, type TractionParams } from '../index';
import { neighbour } from './tractionSetup';

const ON = { enabled: true, frictionCoefficient: 1.2, evDrivenAxleShare: 0.6, iceDrivenAxleShare: 0.6 } as const;
const NUMBERS = ['frictionCoefficient', 'evDrivenAxleShare', 'iceDrivenAxleShare'] as const;
const maxOf = (name: string) => (name === 'frictionCoefficient' ? TRACTION_FRICTION_MAX : 1);
const without = (...names: string[]) => Object.fromEntries(Object.entries(ON).filter(([k]) => !names.includes(k)));

/** Resolves settings of any shape, as a JavaScript caller or a JSON file could send them. */
const resolve = (traction: unknown) => resolveSimParams({ traction } as SimParamOverrides).traction;
function refusal(traction: unknown): string {
  try {
    resolve(traction);
  } catch (error) {
    expect(error).toBeInstanceOf(RangeError);
    return (error as RangeError).message;
  }
  throw new Error(`accepted ${JSON.stringify(traction)}`);
}

describe('traction settings: off', () => {
  it('left out or switched off, the store keeps the very default object', () => {
    expect({ ...DEFAULT_PARAMS.traction }).toEqual({ enabled: false });
    expect(createSimulationStore().getParams()).toBe(DEFAULT_PARAMS);
    expect(resolveSimParams({ traction: { enabled: false } })).toBe(DEFAULT_PARAMS);
  });

  it.each(NUMBERS)('refuses %s beside enabled: false, because it would be ignored', (name) => {
    expect(refusal({ enabled: false, [name]: 0.5 })).toMatch(new RegExp(`traction\\.${name}.*ignored`));
    expect(refusal({ enabled: false, [name]: undefined })).toContain('ignored');
  });
});

describe('traction settings: on', () => {
  it('takes all three numbers, copied and frozen', () => {
    const mine = { ...ON };
    const traction = resolve(mine);
    expect(traction).toEqual(ON);
    expect(traction).not.toBe(mine);
    expect(Object.isFrozen(traction)).toBe(true);
    expect(Object.isFrozen(mine)).toBe(false);
  });

  it.each(NUMBERS)('names %s, and only it, when it is missing or undefined', (name) => {
    for (const given of [without(name), { ...ON, [name]: undefined }]) {
      const message = refusal(given);
      expect(message).toContain(`traction.${name}`);
      expect(message).toContain('no default');
      for (const other of NUMBERS) if (other !== name) expect(message).not.toContain(other);
    }
  });

  it('names every missing number at once', () => {
    const message = refusal({ enabled: true });
    for (const name of NUMBERS) expect(message).toContain(`traction.${name}`);
  });

  it.each(NUMBERS)('%s: both edges are valid, the next representable number outside is refused, nothing is clamped', (name) => {
    const max = maxOf(name);
    for (const value of [0, Number.MIN_VALUE, neighbour(max, -1), max]) expect(resolve({ ...ON, [name]: value })).toMatchObject({ [name]: value });
    for (const value of [-Number.MIN_VALUE, neighbour(max, 1), max + 1]) expect(refusal({ ...ON, [name]: value })).toContain(`traction.${name}`);
  });

  it('friction goes up to 5, so 90 typed for 0.90 is refused', () => {
    expect(TRACTION_FRICTION_MAX).toBe(5);
    expect(refusal({ ...ON, frictionCoefficient: 90 })).toMatch(/frictionCoefficient must be ≤ 5, got 90/);
  });

  it.each(NUMBERS)('%s must be a finite number', (name) => {
    for (const value of [Number.NaN, Infinity, -Infinity, '0.6', null, true, [0.6], {}]) {
      expect(refusal({ ...ON, [name]: value })).toMatch(new RegExp(`traction\\.${name} must be a finite number`));
    }
  });

  it('combines with the other groups and leaves them as given', () => {
    const params = resolveSimParams({ traction: ON, vehicle: { massKg: 1_800 }, inertia: { wheelsKgM2: 4 } });
    expect(params).toMatchObject({ traction: ON, vehicle: { massKg: 1_800, dragCoefficient: 0.28 }, inertia: { wheelsKgM2: 4, engineKgM2: 0 } });
    expect(resolveSimParams({ traction: ON }).vehicle).toEqual(DEFAULT_PARAMS.vehicle);
    expect(Object.isFrozen(params)).toBe(true);
  });
});

describe('traction settings: shape', () => {
  it('enabled must be stated and be a boolean', () => {
    for (const given of [without('enabled'), {}, { ...ON, enabled: 'true' }, { ...ON, enabled: 1 }]) expect(refusal(given)).toContain('traction.enabled');
  });

  it('refuses unknown names, inherited names, hidden keys and anything that is not a plain object', () => {
    expect(refusal({ ...ON, friction: 1 })).toContain('traction.friction is an unknown');
    expect(refusal({ enabled: false, friction: 1 })).toContain('traction.friction is an unknown');
    expect(refusal({ ...ON, constructor: 1 })).toContain('traction.constructor');
    expect(refusal({ ...ON, [Symbol('x')]: 1 })).toContain('symbol');
    for (const given of [null, 1, 'on', [], new Map()]) expect(refusal(given)).toContain('traction must be a plain object');
  });

  it('checks settings read from JSON in the same way', () => {
    expect(resolve(JSON.parse(JSON.stringify(ON)))).toEqual(ON);
    expect(refusal(JSON.parse('{"enabled":true,"frictionCoefficient":1.2,"evDrivenAxleShare":0.6}'))).toContain('iceDrivenAxleShare');
    expect(refusal(JSON.parse('{"enabled":false,"iceDrivenAxleShare":null}'))).toContain('ignored');
  });
});

describe('traction settings: what TypeScript refuses (checked by npm run typecheck)', () => {
  it('compiles', () => {
    const loose = { enabled: false as const, frictionCoefficient: 1 };
    const refused: TractionParams[] = [
      // @ts-expect-error a number is missing
      { enabled: true, evDrivenAxleShare: 0.5, iceDrivenAxleShare: 0.5 },
      // @ts-expect-error a number is missing
      { enabled: true, frictionCoefficient: 1, iceDrivenAxleShare: 0.5 },
      // @ts-expect-error a number is missing
      { enabled: true, frictionCoefficient: 1, evDrivenAxleShare: 0.5 },
      // @ts-expect-error a number that would be ignored
      { enabled: false, frictionCoefficient: 1 },
      // @ts-expect-error the same through a variable, where excess-property checks do not look
      loose,
      // @ts-expect-error a plain boolean does not say which of the two shapes this is
      { enabled: Boolean(1) },
    ];
    expect(refused).toHaveLength(6);
  });
});
