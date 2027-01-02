/**
 * The traction limit (P3, ADR 0014): ideal, instant control that cuts the machine's
 * torque until the driven tyres, pushing in the direction asked for, need no more than
 * friction × load. It can only cut torque. On very low friction, rotating parts can still ask
 * more of the tyres than they have: when no torque is left to cut, or when a slope speeds the
 * car up and the tyres must spin its parts up backwards, which more torque would ease. The wheels never slip, so there is no slip state; the
 * cut torque is simply not produced.
 * Pure TypeScript — no React, no DOM.
 */
import { deliveredForceN } from './driveline';
import { signWithDeadband } from './math';
import { EV_DRIVETRAIN_EFFICIENCY, ICE_DRIVETRAIN_EFFICIENCY } from './drivetrain';
import type { SimParams } from './params';
import type { ForceBreakdown } from './types';
import { computeLongitudinalForces, createForceBreakdown, slopeForces } from './vehicleDynamics';

/**
 * Forces at one car's driven wheels over the last sub-interval of the last step, `intervalS`
 * long. Forces in N, signed like the speed. An event can cut a step, so never multiply them by the
 * whole step: energy comes from the ledger alone.
 */
export interface TractionReading {
  /** What the gears would hand to the wheels if the machine made all that was asked. */
  readonly requestedN: number;
  /** What the gears hand to the wheels: `wheelTorqueNm` / r. */
  readonly deliveredN: number;
  /**
   * What the tyres pass to the road: `deliveredN` less what the driven wheels themselves need.
   * Can exceed `gripLimitN` in size only through rotating parts (see the top of this file).
   * Park's lock is not modelled as a tyre force: in P this is 0, also on a slope.
   */
  readonly roadN: number;
  /** The most the tyres can pass to the road (≥ 0). */
  readonly gripLimitN: number;
  /** Engine or motor torque asked for (N·m). */
  readonly requestedTorqueNm: number;
  /**
   * The torque asked for reached the most the tyres let through, also when it met it exactly and
   * nothing was cut. Compares torques: where gear friction helps to hold the car at rest, `roadN`
   * can equal `gripLimitN` with a smaller torque, and this stays false.
   */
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
  velocityMps: number;
  isLimited: boolean;
}

export const createTractionAnswer = (): TractionAnswer => ({ requestedNm: 0, velocityMps: 0, isLimited: false });

export interface TractionLimiter {
  readonly reading: TractionReading;
  /**
   * The wheel torque (N·m) the tyres let through: the sign of `requestedNm` and never more. `gearedMassKg`
   * is the Reflected Inertia in front of the gears (`driveline.ts`). Fills in `answer`.
   */
  limit(requestedNm: number, velocityMps: number, gradePercent: number, gearedMassKg: number, answer: TractionAnswer): number;
  /** Empties the view: no sub-interval has ended in the present state. */
  clear(): void;
  /**
   * Makes the view describe a sub-interval, after its forces are known. `isHeld`: a torque cliff
   * set the force (B3), so the tyres did not, though less than `answer` asked for was delivered.
   */
  record(answer: Readonly<TractionAnswer>, requestedTorqueNm: number, forces: Readonly<ForceBreakdown>, gradePercent: number, gearedMassKg: number, intervalS: number, isHeld?: boolean): void;
}

const NOTHING_MEASURED: TractionReading = { requestedN: 0, deliveredN: 0, roadN: 0, gripLimitN: 0, requestedTorqueNm: 0, isTractionLimited: false, intervalS: 0 };

/** A frozen object that shows the current values of `source` (or works them out when read) and has no way to change them. */
function readOnlyView<T extends object>(source: T, computed: Partial<{ [K in keyof T]: () => T[K] }>): Readonly<T> {
  const view = {} as T;
  for (const key of Object.keys(source) as (keyof T)[]) Object.defineProperty(view, key, { enumerable: true, get: computed[key] ?? (() => source[key]) });
  return Object.freeze(view);
}

/** The limiter of one car, or null while the limit is off. */
export function createTractionLimiter(params: Readonly<SimParams>, car: 'ice' | 'ev'): TractionLimiter | null {
  const { traction, vehicle } = params;
  if (!traction.enabled) return null;
  const r = vehicle.wheelRadiusM;
  const flatGripN = traction.frictionCoefficient * (car === 'ev' ? traction.evDrivenAxleShare : traction.iceDrivenAxleShare) * vehicle.massKg * vehicle.gravityMps2;
  // The wheels' inertia, half on the driven and half on the undriven axle, as mass at the tyre.
  const drivenWheelsKg = params.inertia.wheelsKgM2 / 2 / (r * r);
  const undrivenWheelsKg = drivenWheelsKg;
  const outsideKg = vehicle.massKg + undrivenWheelsKg + drivenWheelsKg;
  const gears = { efficiency: car === 'ev' ? EV_DRIVETRAIN_EFFICIENCY : ICE_DRIVETRAIN_EFFICIENCY, gearedMassKg: 0 };
  const scratch = createForceBreakdown();
  const now = { ...NOTHING_MEASURED };
  // What `requestedN` needs: it is worked out only when somebody reads it.
  const asked = { isCut: false, requestedNm: 0, velocityMps: 0, gradePercent: 0, gearedMassKg: 0 };

  // The last ceiling and all it depends on. The ICE's event search asks about the same moment as its step.
  const last = { direction: 0, v: 0, gradePercent: 0, gearedMassKg: 0, ceilingNm: 0 };

  /** The most wheel torque (N·m) the tyres let through in `direction`; `v` is exactly 0 at rest. */
  function torqueCeilingNm(direction: number, v: number, gradePercent: number, gearedMassKg: number): number {
    if (direction === last.direction && v === last.v && gradePercent === last.gradePercent && gearedMassKg === last.gearedMassKg) return last.ceilingNm;
    const { efficiency } = gears;
    // At the limit the road force is the grip, so the acceleration follows without the drivetrain.
    // From here on everything counts positive in the direction asked for.
    const gripN = flatGripN * slopeForces(gradePercent, vehicle).cos;
    const a = direction * computeLongitudinalForces(direction * gripN * r, v, gradePercent, vehicle, scratch, vehicle.massKg + undrivenWheelsKg).accelerationMps2;
    // Back through the car: the gears hand over what the road and the driven wheels need …
    const wheelsN = gripN + drivenWheelsKg * a;
    // … lose power in the direction it crosses them (ADR 0015; at rest, the way the car is about to move) …
    const motion = direction * v || a;
    const drivingN = motion >= 0 ? wheelsN : wheelsN * efficiency * efficiency;
    // … and the machine also spins up its own parts. All as the drivetrain's τ·G·η, hence the one η.
    last.ceilingNm = Math.max(0, drivingN + efficiency * gearedMassKg * a) * r;
    last.direction = direction;
    last.v = v;
    last.gradePercent = gradePercent;
    last.gearedMassKg = gearedMassKg;
    return last.ceilingNm;
  }

  /** What the gears would hand over if nothing were cut. */
  function uncutForceN(answer: Readonly<Pick<TractionAnswer, 'requestedNm' | 'velocityMps'>>, gradePercent: number, gearedMassKg: number): number {
    gears.gearedMassKg = gearedMassKg;
    return deliveredForceN(computeLongitudinalForces(answer.requestedNm, answer.velocityMps, gradePercent, vehicle, scratch, outsideKg + gearedMassKg, gears), gearedMassKg);
  }

  return {
    reading: readOnlyView(now, { requestedN: () => (asked.isCut ? uncutForceN(asked, asked.gradePercent, asked.gearedMassKg) : now.deliveredN) }),
    limit(requestedNm, velocityMps, gradePercent, gearedMassKg, answer) {
      answer.requestedNm = requestedNm;
      answer.velocityMps = velocityMps;
      answer.isLimited = false;
      const direction = Math.sign(requestedNm);
      if (direction === 0) return requestedNm; // nothing asked for is never limited
      // At rest no trace of air resistance may pick a direction.
      const v = signWithDeadband(velocityMps) === 0 ? 0 : velocityMps;
      const ceilingNm = torqueCeilingNm(direction, v, gradePercent, gearedMassKg);
      // The one comparison, without a tolerance: it sets both the torque and the flag.
      answer.isLimited = direction * requestedNm >= ceilingNm;
      return answer.isLimited ? direction * ceilingNm : requestedNm;
    },
    clear() {
      asked.isCut = false;
      Object.assign(now, NOTHING_MEASURED);
    },
    record(answer, requestedTorqueNm, forces, gradePercent, gearedMassKg, intervalS, isHeld = false) {
      now.deliveredN = deliveredForceN(forces, gearedMassKg);
      asked.isCut = answer.isLimited || isHeld;
      asked.requestedNm = answer.requestedNm;
      asked.velocityMps = answer.velocityMps;
      asked.gradePercent = gradePercent;
      asked.gearedMassKg = gearedMassKg;
      now.roadN = now.deliveredN - drivenWheelsKg * forces.accelerationMps2 + 0; // + 0 turns −0 into 0
      now.gripLimitN = flatGripN * slopeForces(gradePercent, vehicle).cos;
      now.requestedTorqueNm = requestedTorqueNm;
      now.isTractionLimited = answer.isLimited && !isHeld;
      now.intervalS = intervalS;
    },
  };
}
