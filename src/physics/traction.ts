/**
 * The traction limit (P3, ADR 0014): ideal, instant control that cuts the machine's
 * torque until the driven tyres need no more than friction × load. The wheels never
 * slip, so there is no slip state; the cut torque is simply not produced.
 * Pure TypeScript — no React, no DOM.
 */
import type { SimParams } from './params';
import type { ForceBreakdown } from './types';
import { slopeForces } from './vehicleDynamics';

/**
 * Forces at one car's driven wheels over the last sub-interval of the last step, `intervalS`
 * long. Signed like the speed, in N. An event can cut a step, so never multiply them by the
 * whole step: energy comes from the ledger alone.
 */
export interface TractionReading {
  /** What the gears would hand to the wheels if the machine made all that was asked. */
  readonly requestedN: number;
  /** What the gears hand to the wheels: `wheelTorqueNm` / r. */
  readonly deliveredN: number;
  /** What the tyres pass to the road: `deliveredN` less what the driven wheels themselves need. */
  readonly roadN: number;
  /** The most the tyres can pass to the road (≥ 0). */
  readonly gripLimitN: number;
  /** Engine or motor torque asked for (N·m). */
  readonly requestedTorqueNm: number;
  /** The request reached the grip limit, also when it met it exactly and nothing was cut. */
  readonly isTractionLimited: boolean;
  /** 0 until a step has been taken. */
  readonly intervalS: number;
}

/** Live, read-only views of both cars. */
export interface TractionView {
  readonly ice: TractionReading;
  readonly ev: TractionReading;
}

/** What the limiter was asked and how it answered; `record` completes the view from it. */
export interface TractionAnswer {
  /** Wheel torque asked for (N·m), the drivetrain's τ·G·η. */
  requestedNm: number;
  isLimited: boolean;
}

export const createTractionAnswer = (): TractionAnswer => ({ requestedNm: 0, isLimited: false });

export interface TractionLimiter {
  readonly reading: TractionReading;
  /** The wheel torque (N·m) the tyres let through, never more than `requestedNm`. Fills in `answer`. */
  limit(requestedNm: number, gradePercent: number, answer: TractionAnswer): number;
  /** Makes the view describe a sub-interval, after its forces are known. */
  record(answer: Readonly<TractionAnswer>, requestedTorqueNm: number, forces: Readonly<ForceBreakdown>, gradePercent: number, intervalS: number): void;
}

/** A frozen object that shows the current values of `source` and has no way to change them. */
function readOnlyView<T extends object>(source: T): Readonly<T> {
  const view = {} as T;
  for (const key of Object.keys(source) as (keyof T)[]) Object.defineProperty(view, key, { enumerable: true, get: () => source[key] });
  return Object.freeze(view);
}

/** The limiter of one car, or null while the limit is off. */
export function createTractionLimiter(params: Readonly<SimParams>, car: 'ice' | 'ev'): TractionLimiter | null {
  const { traction, vehicle } = params;
  if (!traction.enabled) return null;
  const r = vehicle.wheelRadiusM;
  const flatGripN = traction.frictionCoefficient * (car === 'ev' ? traction.evDrivenAxleShare : traction.iceDrivenAxleShare) * vehicle.massKg * vehicle.gravityMps2;
  const now = { requestedN: 0, deliveredN: 0, roadN: 0, gripLimitN: 0, requestedTorqueNm: 0, isTractionLimited: false, intervalS: 0 };

  return {
    reading: readOnlyView(now),
    limit(requestedNm, gradePercent, answer) {
      const ceilingNm = flatGripN * slopeForces(gradePercent, vehicle).cos * r;
      answer.requestedNm = requestedNm;
      // The one comparison, without a tolerance: it sets both the torque and the flag.
      answer.isLimited = requestedNm !== 0 && requestedNm >= ceilingNm;
      return answer.isLimited ? ceilingNm : requestedNm;
    },
    record(answer, requestedTorqueNm, forces, gradePercent, intervalS) {
      now.deliveredN = forces.tractiveN;
      now.requestedN = answer.isLimited ? answer.requestedNm / r : now.deliveredN;
      now.roadN = now.deliveredN;
      now.gripLimitN = flatGripN * slopeForces(gradePercent, vehicle).cos;
      now.requestedTorqueNm = requestedTorqueNm;
      now.isTractionLimited = answer.isLimited;
      now.intervalS = intervalS;
    },
  };
}
