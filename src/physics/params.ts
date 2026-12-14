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

function checkValue(path: string, value: unknown, bound: Bound): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    fail(path, `must be a finite number, got ${typeof value === 'number' ? String(value) : typeof value}`);
  }
  if (bound === 'positive' && !(value > 0)) fail(path, `must be > 0, got ${value}`);
  if (bound === 'non-negative' && !(value >= 0)) fail(path, `must be ≥ 0, got ${value}`);
  return value;
}

/**
 * Merges `overrides` onto DEFAULT_PARAMS, validates every given field and
 * returns a new deep-frozen object. With no overrides (or empty groups) it
 * returns DEFAULT_PARAMS itself. Throws a RangeError naming the field on an
 * unknown group or key, a non-finite or out-of-range value, or the wheel
 * radius. Never clamps.
 */
export function resolveSimParams(overrides: SimParamOverrides = {}): Readonly<SimParams> {
  if (overrides === null || typeof overrides !== 'object') fail('params', 'must be an object');
  for (const group of Object.keys(overrides)) {
    if (!GROUPS.includes(group)) fail(group, `is an unknown parameter group (P1 has: ${GROUPS.join(', ')})`);
  }

  const vehicleOverrides: Record<string, unknown> = { ...overrides.vehicle };
  const keys = Object.keys(vehicleOverrides);
  if (keys.length === 0) return DEFAULT_PARAMS;

  for (const key of keys) {
    const path = `vehicle.${key}`;
    if (key === 'wheelRadiusM') fail(path, 'is not overridable: the drivetrain reads WHEEL_RADIUS_M directly (ADR 0007)');
    const bound = VEHICLE_BOUNDS[key as keyof VehicleParamOverrides];
    if (bound === undefined) fail(path, 'is an unknown vehicle parameter');
    checkValue(path, vehicleOverrides[key], bound);
  }

  const vehicle: VehicleParams = Object.freeze({ ...VEHICLE_PARAMS, ...(vehicleOverrides as VehicleParamOverrides) });
  return Object.freeze({ vehicle });
}
