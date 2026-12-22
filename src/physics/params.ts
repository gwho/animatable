/**
 * Simulation parameters, injected once at store creation (P1, #68; ADR 0007).
 *
 * P1 defines the vehicle group and P2 the inertia group (ADR 0013). Each later
 * feature PR adds the group its slice needs with its own defaults and tests.
 * Pure TypeScript — no React, no DOM.
 */
import { INERTIA_PARAMS, type InertiaParams } from './equivalentMass';
import { VEHICLE_PARAMS, type VehicleParams } from './vehicleDynamics';

export interface SimParams {
  readonly vehicle: Readonly<VehicleParams>;
  /** Rotational inertias, all 0 by default (ADR 0013). */
  readonly inertia: Readonly<InertiaParams>;
}

/**
 * Today's constants. `vehicle` is `VEHICLE_PARAMS` itself (the same frozen
 * object), so the default path runs the same operations on the same values
 * and stays bit-identical to the pre-P1 store.
 */
export const DEFAULT_PARAMS: Readonly<SimParams> = Object.freeze({ vehicle: VEHICLE_PARAMS, inertia: INERTIA_PARAMS });

/**
 * Vehicle fields a caller may override. The wheel radius is excluded: the
 * drivetrain reads `WHEEL_RADIUS_M` directly, so overriding it here alone
 * would desynchronise force and motor speed (ADR 0007).
 */
export type VehicleParamOverrides = Partial<Omit<VehicleParams, 'wheelRadiusM'>>;

export interface SimParamOverrides {
  vehicle?: VehicleParamOverrides;
  inertia?: Partial<InertiaParams>;
}

type Bound = 'positive' | 'non-negative';

const VEHICLE_BOUNDS: Readonly<Record<keyof VehicleParamOverrides, Bound>> = Object.freeze({
  massKg: 'positive',
  dragCoefficient: 'non-negative',
  frontalAreaM2: 'positive',
  rollingResistanceCoefficient: 'non-negative',
  airDensityKgM3: 'non-negative',
  gravityMps2: 'positive',
});

const INERTIA_BOUNDS: Readonly<Record<keyof InertiaParams, Bound>> = Object.freeze({
  wheelsKgM2: 'non-negative',
  gearboxInputKgM2: 'non-negative',
  engineKgM2: 'non-negative',
  evRotorKgM2: 'non-negative',
});

const GROUPS: readonly string[] = ['vehicle', 'inertia'];

function fail(path: string, problem: string): never {
  throw new RangeError(`SimParams: ${path} ${problem}`);
}

/**
 * Numerical safety limits, not physical plausibility: they keep m·g, ½ρC_dA·v²
 * and F/m finite for any speed the store allows, so a valid-looking but
 * extreme value cannot turn the state into NaN or Infinity after one step.
 */
export const SIM_PARAM_MAX = 1e6;
export const SIM_PARAM_MIN_POSITIVE = 1e-6;

function checkValue(path: string, value: unknown, bound: Bound): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    fail(path, `must be a finite number, got ${typeof value === 'number' ? String(value) : typeof value}`);
  }
  if (bound === 'positive' && !(value > 0)) fail(path, `must be > 0, got ${value}`);
  if (bound === 'non-negative' && !(value >= 0)) fail(path, `must be ≥ 0, got ${value}`);
  if (bound === 'positive' && value < SIM_PARAM_MIN_POSITIVE) fail(path, `must be ≥ ${SIM_PARAM_MIN_POSITIVE}, got ${value}`);
  if (value > SIM_PARAM_MAX) fail(path, `must be ≤ ${SIM_PARAM_MAX}, got ${value}`);
  return value;
}

/** A plain object literal: prototype Object.prototype or null, and no arrays, maps, dates or class instances. */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Every own key must be an enumerable string key, so nothing the spread or
 * Object.keys would skip (symbols, non-enumerable properties) can hide.
 */
function checkOwnKeys(path: string, value: object): void {
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key === 'symbol') fail(path, `has a symbol key ${String(key)}, which is not a parameter`);
    if (!Object.prototype.propertyIsEnumerable.call(value, key)) fail(`${path}.${key}`, 'is not enumerable');
  }
}

/** Checks one group and returns its own overrides (empty when the group is absent). */
function checkGroup(group: string, given: unknown, bounds: Readonly<Record<string, Bound>>): Record<string, unknown> {
  if (given === undefined) return {};
  if (!isPlainObject(given)) fail(group, 'must be a plain object');
  checkOwnKeys(group, given);
  const own: Record<string, unknown> = { ...given };
  for (const key of Object.keys(own)) {
    const path = `${group}.${key}`;
    if (path === 'vehicle.wheelRadiusM') fail(path, 'is not overridable: the drivetrain reads WHEEL_RADIUS_M directly (ADR 0007)');
    // Own keys only: `constructor`, `toString` and friends are inherited, not parameters.
    const bound = Object.hasOwn(bounds, key) ? bounds[key] : undefined;
    if (bound === undefined) fail(path, `is an unknown ${group} parameter`);
    checkValue(path, own[key], bound);
  }
  return own;
}

/**
 * Merges `overrides` onto DEFAULT_PARAMS, validates every given field and
 * returns a new deep-frozen object. With no overrides (or empty groups) it
 * returns DEFAULT_PARAMS itself. Throws a RangeError naming the field on an
 * unknown group or key, a group that is not an object, a value that is not a
 * finite number or is outside its range (including SIM_PARAM_MAX and
 * SIM_PARAM_MIN_POSITIVE), or the wheel radius. Never clamps.
 */
export function resolveSimParams(overrides: SimParamOverrides = {}): Readonly<SimParams> {
  if (!isPlainObject(overrides)) fail('params', 'must be a plain object');
  checkOwnKeys('params', overrides);
  for (const group of Object.keys(overrides)) {
    if (!GROUPS.includes(group)) fail(group, `is an unknown parameter group (known: ${GROUPS.join(', ')})`);
  }
  const vehicle = checkGroup('vehicle', overrides.vehicle, VEHICLE_BOUNDS);
  const inertia = checkGroup('inertia', overrides.inertia, INERTIA_BOUNDS);
  if (Object.keys(vehicle).length === 0 && Object.keys(inertia).length === 0) return DEFAULT_PARAMS;

  return Object.freeze({
    vehicle: Object.freeze({ ...VEHICLE_PARAMS, ...vehicle }),
    inertia: Object.freeze({ ...INERTIA_PARAMS, ...inertia }),
  });
}
