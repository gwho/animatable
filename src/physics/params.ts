/**
 * Simulation parameters, injected once at store creation (P1, #68; ADR 0007).
 *
 * P1 defines only the vehicle group. Each later feature PR adds the group its
 * slice needs (inertias, battery, motor) with its own defaults and tests.
 * Pure TypeScript — no React, no DOM.
 */
import { VEHICLE_PARAMS, type VehicleParams } from './vehicleDynamics';

export interface SimParams {
  readonly vehicle: Readonly<VehicleParams>;
}

/**
 * Today's constants. `vehicle` is `VEHICLE_PARAMS` itself (the same frozen
 * object), so the default path runs the same operations on the same values
 * and stays bit-identical to the pre-P1 store.
 */
export const DEFAULT_PARAMS: Readonly<SimParams> = Object.freeze({ vehicle: VEHICLE_PARAMS });

/**
 * Vehicle fields a caller may override. The wheel radius is excluded: the
 * drivetrain reads `WHEEL_RADIUS_M` directly, so overriding it here alone
 * would desynchronise force and motor speed (ADR 0007).
 */
export type VehicleParamOverrides = Partial<Omit<VehicleParams, 'wheelRadiusM'>>;

export interface SimParamOverrides {
  vehicle?: VehicleParamOverrides;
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

const GROUPS: readonly string[] = ['vehicle'];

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
    if (!GROUPS.includes(group)) fail(group, `is an unknown parameter group (P1 has: ${GROUPS.join(', ')})`);
  }
  if (overrides.vehicle !== undefined) {
    if (!isPlainObject(overrides.vehicle)) fail('vehicle', 'must be a plain object');
    checkOwnKeys('vehicle', overrides.vehicle);
  }

  const vehicleOverrides: Record<string, unknown> = { ...overrides.vehicle };
  const keys = Object.keys(vehicleOverrides);
  if (keys.length === 0) return DEFAULT_PARAMS;

  for (const key of keys) {
    const path = `vehicle.${key}`;
    if (key === 'wheelRadiusM') fail(path, 'is not overridable: the drivetrain reads WHEEL_RADIUS_M directly (ADR 0007)');
    // Own keys only: `constructor`, `toString` and friends are inherited, not parameters.
    if (!Object.hasOwn(VEHICLE_BOUNDS, key)) fail(path, 'is an unknown vehicle parameter');
    checkValue(path, vehicleOverrides[key], VEHICLE_BOUNDS[key as keyof VehicleParamOverrides]);
  }

  const vehicle: VehicleParams = Object.freeze({ ...VEHICLE_PARAMS, ...(vehicleOverrides as VehicleParamOverrides) });
  return Object.freeze({ vehicle });
}
