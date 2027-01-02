/**
 * Shared setup of the traction tests (P3, #141). The constants come from the oracle,
 * which types them again, so a changed constant in the engine makes the tests fail.
 */
import { createSimulationStore, type InertiaParams, type SimulationControls, type SimulationStore, type VehicleParams } from '../index';
import { C_RR, G_GRAVITY, HALF_RHO_CDA, ILLUSTRATIVE, MASS, OVERALL, R } from './inertiaOracle';

/** Weight (N). */
export const W = MASS * G_GRAVITY;
export const ROLLING = C_RR * W;
export const DT = 1 / 60;
/** Half of the four wheels' inertia as mass at the tyre (kg): the driven axle, and the undriven one. */
export const HALF_WHEELS = ILLUSTRATIVE.wheelsKgM2 / 2 / (R * R);
export const CARS = ['ice', 'ev'] as const;
export type Car = (typeof CARS)[number];
export const FIRST = OVERALL[1]!;
/** Air resistance (N), signed like the speed. */
export const drag = (v: number): number => HALF_RHO_CDA * v * Math.abs(v);

export interface Setup {
  controls?: Partial<SimulationControls>;
  inertia?: Partial<InertiaParams>;
  vehicle?: Partial<VehicleParams>;
  friction?: number;
  /** Driven-axle share of both cars, or of each. */
  share?: number | { ice: number; ev: number };
}

/** A store at full throttle with the limit on: friction 0.90 and share 0.50 unless stated. */
export function limited({ controls = {}, inertia = {}, vehicle = {}, friction = 0.9, share = 0.5 }: Setup = {}): SimulationStore {
  const { ice, ev } = typeof share === 'number' ? { ice: share, ev: share } : share;
  return createSimulationStore({
    initialControls: { throttle: 1, ...controls },
    params: { inertia, vehicle, traction: { enabled: true, frictionCoefficient: friction, iceDrivenAxleShare: ice, evDrivenAxleShare: ev } },
  });
}

/** The live view; the limit is on in every store of `limited`. */
export function view(store: SimulationStore, car: Car) {
  const traction = store.getTraction();
  if (traction === null) throw new Error('the traction limit is off');
  return traction[car];
}

/** The representable number `steps` places above (or below) x > 0. */
export function neighbour(x: number, steps: number): number {
  const bits = new DataView(new ArrayBuffer(8));
  bits.setFloat64(0, x);
  bits.setBigInt64(0, bits.getBigInt64(0) + BigInt(steps));
  return bits.getFloat64(0);
}
