/**
 * Longitudinal vehicle dynamics shared by both (equal-mass) vehicles.
 * Pure TypeScript — no React, no DOM.
 *
 *   F_net = F_drive  −  ½ρC_dAv²  −  m·g·sin θ  −  C_rr·m·g·cos θ
 *
 * F_drive is τ·G·η / r while the machine drives the wheels and nothing geared has
 * inertia; `driveline.ts` has the rule for every other case (B11, ADR 0015).
 *
 * Zero-speed handling: at v = 0 rolling resistance behaves like static
 * friction — it cancels any applied force up to its limit — so a car on flat
 * ground never creeps, and the integrator clamps velocity sign reversals to an
 * exact stop instead of oscillating through zero.
 */
import { clamp, finiteOr, signWithDeadband } from './math';
import { driveForceN, restingForceN, type GearLoad } from './driveline';
import { WHEEL_RADIUS_M } from './drivetrain';
import type { ForceBreakdown } from './types';

export interface VehicleParams {
  massKg: number;
  dragCoefficient: number;
  frontalAreaM2: number;
  rollingResistanceCoefficient: number;
  airDensityKgM3: number;
  gravityMps2: number;
  wheelRadiusM: number;
}

export const VEHICLE_PARAMS: Readonly<VehicleParams> = Object.freeze({
  massKg: 1_650,
  dragCoefficient: 0.28,
  frontalAreaM2: 2.3,
  rollingResistanceCoefficient: 0.012,
  airDensityKgM3: 1.225,
  gravityMps2: 9.81,
  wheelRadiusM: WHEEL_RADIUS_M,
});

export const MAX_GRADE_PERCENT = 15;

export function clampGradePercent(gradePercent: number): number {
  return clamp(gradePercent, 0, MAX_GRADE_PERCENT);
}

/** Converts a road grade (rise/run × 100) to the slope angle θ. */
export function gradePercentToAngleRad(gradePercent: number): number {
  return Math.atan(clampGradePercent(gradePercent) / 100);
}

export function createForceBreakdown(): ForceBreakdown {
  return { tractiveN: 0, aeroN: 0, gradeN: 0, rollingN: 0, netN: 0, accelerationMps2: 0 };
}

const slope = { gradePercent: Number.NaN, m: 0, g: 0, cRr: 0, gradeN: 0, rollingLimitN: 0, cos: 1 };
/**
 * What the slope angle decides: the pull of gravity along the road (N), the most rolling
 * resistance can hold back (N), and cos θ. Worked out again only when an input changes, which
 * saves three trigonometric calls per force sum. The object is shared: read it at once.
 */
export function slopeForces(gradePercent: number, params: Readonly<VehicleParams>): Readonly<typeof slope> {
  const { massKg: m, gravityMps2: g, rollingResistanceCoefficient: cRr } = params;
  if (!Object.is(gradePercent, slope.gradePercent) || // −0 is not 0: it gives gradeN the other zero
      m !== slope.m || g !== slope.g || cRr !== slope.cRr) {
    const theta = gradePercentToAngleRad(gradePercent);
    const gradeN = -m * g * Math.sin(theta);
    const rollingLimitN = params.rollingResistanceCoefficient * m * g * Math.cos(theta);
    Object.assign(slope, { gradePercent, m, g, cRr, gradeN, rollingLimitN, cos: Math.cos(theta) });
  }
  return slope;
}

/**
 * Computes every longitudinal force term for the current state.
 * Writes into `out` when provided (allocation-free hot path).
 * `inertialMassKg` (P2, ADR 0013) divides the net force; weight and rolling
 * resistance always use the physical mass. `wheelTorqueNm` is the drivetrain's
 * τ·G·η; with `gears`, the gear loss follows the power flow (ADR 0015). Without,
 * the torque reaches the wheels as given.
 */
export function computeLongitudinalForces(
  wheelTorqueNm: number,
  velocityMps: number,
  gradePercent: number,
  params: Readonly<VehicleParams> = VEHICLE_PARAMS,
  out: ForceBreakdown = createForceBreakdown(),
  inertialMassKg: number = params.massKg,
  gears?: Readonly<GearLoad>,
): ForceBreakdown {
  const v = finiteOr(velocityMps, 0);
  const { massKg: m } = params;
  const { gradeN, rollingLimitN } = slopeForces(gradePercent, params);

  let tractiveN = finiteOr(wheelTorqueNm, 0) / params.wheelRadiusM;
  const aeroN = -0.5 * params.airDensityKgM3 * params.dragCoefficient * params.frontalAreaM2 * v * Math.abs(v);

  const motionSign = signWithDeadband(v);
  let rollingN: number;
  if (motionSign !== 0) {
    rollingN = -motionSign * rollingLimitN;
    if (gears) tractiveN = driveForceN(tractiveN, motionSign, aeroN + gradeN + rollingN, inertialMassKg, gears);
  } else {
    const drivingN = tractiveN;
    if (gears) tractiveN = restingForceN(drivingN, gradeN, rollingLimitN, gears.efficiency);
    // Static: friction opposes the impending motion, never exceeding its limit.
    const appliedN = tractiveN + gradeN;
    rollingN = -Math.sign(appliedN) * Math.min(Math.abs(appliedN), rollingLimitN);
    if (gears && gears.gearedMassKg > 0 && Math.abs(appliedN) > rollingLimitN) {
      // Breaking away: the parts in front of the gears must be spun up too. Held exactly at a
      // limit, rounding alone can exceed it; the moving force then points back, and the car stays.
      const motion = Math.sign(appliedN);
      const movingN = driveForceN(drivingN, motion, gradeN + rollingN, inertialMassKg, gears);
      if ((movingN + gradeN + rollingN) * motion > 0) tractiveN = movingN;
      else rollingN = -appliedN;
    }
  }

  const netN = tractiveN + aeroN + gradeN + rollingN;
  out.tractiveN = tractiveN;
  out.aeroN = aeroN;
  out.gradeN = gradeN;
  out.rollingN = rollingN;
  out.netN = netN;
  out.accelerationMps2 = netN / m;
  if (inertialMassKg !== m) out.accelerationMps2 = netN / inertialMassKg; // rotating parts coupled
  return out;
}

/**
 * The explicit Euler velocity v₀ + a·h before any stop or snap: the one
 * definition shared by the integrators and the energy ledger's v₁ᵘ.
 */
export function eulerVelocity(v0: number, accelerationMps2: number, step: number): number {
  return v0 + finiteOr(accelerationMps2, 0) * step;
}

export interface LongitudinalState {
  velocityMps: number;
  distanceM: number;
}

/**
 * One fixed time step. Velocity uses an explicit (forward) Euler update with
 * the acceleration evaluated at the start of the step; distance uses the
 * trapezoid of the old and new velocities, which is exact while the
 * acceleration is constant across the step. Because the acceleration is not
 * re-evaluated, the scheme is first order overall (global error O(dt)); it is
 * not the semi-implicit (symplectic) Euler method, which would advance
 * position with the new velocity alone (Hairer, Lubich & Wanner, Geometric
 * Numerical Integration, 2nd ed., Springer 2006, §I.1.2).
 *
 * If the velocity would change sign in one step the vehicle is brought to an
 * exact stop; the next step then re-evaluates from rest using the
 * static-friction rule above.
 */
export function integrateLongitudinal(
  state: LongitudinalState,
  accelerationMps2: number,
  dt: number,
): LongitudinalState {
  const v0 = finiteOr(state.velocityMps, 0);
  const step = Math.max(0, finiteOr(dt, 0));
  let v1 = eulerVelocity(v0, accelerationMps2, step);

  const s0 = signWithDeadband(v0);
  if (s0 !== 0 && signWithDeadband(v1) !== s0) v1 = 0;
  if (signWithDeadband(v1) === 0) v1 = 0;

  state.distanceM = finiteOr(state.distanceM + 0.5 * (v0 + v1) * step, 0);
  state.velocityMps = v1;
  return state;
}

// ---------------------------------------------------------------------------
// Boundary-aware step for a tractive force with one jump discontinuity (B3)
// ---------------------------------------------------------------------------

/**
 * A jump in the tractive force at the road speeds ±`speedMps`. "Inside" is
 * |v| ≤ v_b, "outside" is |v| > v_b. The wheel torques are signed with the
 * selected direction, exactly as the drivetrain would return them on each
 * side of the boundary. This integrator knows nothing about motors.
 */
export interface TractiveBoundary {
  /** Boundary speed magnitude v_b > 0 (m/s). */
  speedMps: number;
  /** Wheel torque on the inside limit, |v| → v_b from below (Nm). */
  insideWheelTorqueNm: number;
  /** Wheel torque on the outside limit, |v| → v_b from above (Nm). */
  outsideWheelTorqueNm: number;
  /**
   * Called only when the step has reached the boundary at the signed speed `vb`, before its wheel
   * torques are used: it may still cut them (traction limit, ADR 0014).
   */
  onReached?: ((vb: number) => void) | undefined;
}

/**
 * - `none`: no boundary event; today's Euler step, unchanged in every bit.
 * - `transversal`: crossed ±v_b inside the step and kept going (split at t_c).
 * - `sliding`: held exactly at ±v_b with the equilibrium force.
 * - `departure`: started exactly on ±v_b and left it.
 */
export type BoundaryStepOutcome = 'none' | 'transversal' | 'sliding' | 'departure';

/** Which force acted over the final sub-interval of the step. */
export type BoundaryForceSide = 'start' | 'inside' | 'outside' | 'equilibrium';

export interface BoundaryStepResult {
  outcome: BoundaryStepOutcome;
  /** Force applied over the final sub-interval. `start` = the start-of-step torque. */
  side: BoundaryForceSide;
  /** Wheel torque applied over the final sub-interval (Nm). */
  wheelTorqueNm: number;
  /** Time from the start of the step to the crossing (s); 0 without a crossing. */
  crossingTimeS: number;
  /** Tractive work over the whole step, summed over its sub-intervals (J). */
  tractiveWorkJ: number;
  /** Road-load work (aero + grade + rolling) over the whole step (J). */
  roadWorkJ: number;
}

export function createBoundaryStepResult(): BoundaryStepResult {
  return { outcome: 'none', side: 'start', wheelTorqueNm: 0, crossingTimeS: 0, tractiveWorkJ: 0, roadWorkJ: 0 };
}

/**
 * Receives every integration sub-interval the boundary-aware step takes, with
 * the forces that acted over it, the start speed, the Euler end speed before
 * any snap or clamp, the speed actually written, and the length (energy
 * ledger, ADR 0011). Called synchronously; `forces` is only valid during the call.
 */
export type SubIntervalSink = (forces: Readonly<ForceBreakdown>, v0: number, v1Unconstrained: number, v1: number, h: number) => void;

type BoundaryRule = 'slide' | 'inside' | 'outside';

/**
 * Filippov classification at the boundary point `vb` (signed). With
 * s = sign(vb) the outward direction and f± the one-sided accelerations:
 *   1. s·f_in ≥ 0 and s·f_out ≤ 0  → slide (both sides push onto the boundary);
 *   2. s·f_in < 0 and s·f_out > 0  → inside (repulsive: non-unique, tie-break
 *      matches the closed `<=` interval of the envelope);
 *   3. s·f_out > 0                 → outside;
 *   4. otherwise                   → inside.
 * `roadN` is the road load at vb (aero + grade + rolling), which does not
 * depend on the tractive force because vb ≠ 0. Reflected inertia changes the size
 * of f_in and f_out but never their sign (ADR 0015), so the class does not
 * depend on `inertialMassKg`.
 */
function classifyBoundary(vb: number, boundary: Readonly<TractiveBoundary>, roadN: number, params: Readonly<VehicleParams>, inertialMassKg: number, gears: Readonly<GearLoad> | undefined): BoundaryRule {
  const s = Math.sign(vb);
  const drive = (torqueNm: number): number => {
    const drivingN = torqueNm / params.wheelRadiusM;
    return gears ? driveForceN(drivingN, s, roadN, inertialMassKg, gears) : drivingN;
  };
  const fIn = (drive(boundary.insideWheelTorqueNm) + roadN) / inertialMassKg;
  const fOut = (drive(boundary.outsideWheelTorqueNm) + roadN) / inertialMassKg;
  if (s * fIn >= 0 && s * fOut <= 0) return 'slide';
  if (s * fIn < 0 && s * fOut > 0) return 'inside';
  if (s * fOut > 0) return 'outside';
  return 'inside';
}

function sideTorque(boundary: Readonly<TractiveBoundary>, rule: 'inside' | 'outside'): number {
  return rule === 'inside' ? boundary.insideWheelTorqueNm : boundary.outsideWheelTorqueNm;
}

/** Tells the boundary that the car has reached it at `vb`, which may cut its torques. Returns whether a jump is left. */
function reachBoundary(boundary: TractiveBoundary, vb: number): boolean {
  boundary.onReached?.(vb);
  return boundary.insideWheelTorqueNm !== boundary.outsideWheelTorqueNm;
}

/** Road load at a non-zero speed: every force term except traction (N). */
function roadLoadN(velocityMps: number, gradePercent: number, params: Readonly<VehicleParams>, out: ForceBreakdown): number {
  return computeLongitudinalForces(0, velocityMps, gradePercent, params, out).netN;
}

/** Fills `forces` for the held state: F_t = F_eq = −road, net force and acceleration exactly 0. */
function writeHeldForces(vb: number, gradePercent: number, params: Readonly<VehicleParams>, forces: ForceBreakdown): number {
  const roadN = roadLoadN(vb, gradePercent, params, forces);
  forces.tractiveN = -roadN;
  forces.netN = 0;
  forces.accelerationMps2 = 0;
  return -roadN;
}

/**
 * One step of {@link integrateLongitudinal} that respects a jump in the
 * tractive force at ±v_b (B3, #40; design: b3-sliding-mode-design.md §4a).
 *
 * Within a step, explicit Euler treats the acceleration as constant, so the
 * crossing time t_c = (v_b − v₀)/a₀ is the exact crossing time of that model
 * (an engineering assumption, not an identity; its error is O(dt²) locally).
 * The step is split at t_c and the remainder follows the Filippov rule at
 * v_b: hold v_b with the equilibrium force, or continue with the destination
 * side's force. A step that starts exactly on v_b (the integrator writes v_b
 * itself, so exact equality is reachable) is classified before it moves.
 *
 * Runs only when the jump is non-zero; otherwise, and in every step without a
 * crossing, it is exactly `integrateLongitudinal`. No tolerances: crossing is
 * a strict sign change, "on the boundary" is exact equality, and t_c is
 * clamped into [0, dt] only to absorb rounding.
 *
 * `wheelTorqueNm` is the torque at the start-of-step speed. `forces` receives
 * the forces over the final sub-interval. `inertialMassKg` (ADR 0013) is held
 * for the whole call. The boundary speed is passed in
 * every step; callers must not cache it across a mode change.
 */
export function integrateLongitudinalWithBoundary(
  state: LongitudinalState,
  wheelTorqueNm: number,
  gradePercent: number,
  dt: number,
  boundary: TractiveBoundary,
  params: Readonly<VehicleParams> = VEHICLE_PARAMS,
  forces: ForceBreakdown = createForceBreakdown(),
  out: BoundaryStepResult = createBoundaryStepResult(),
  sink?: SubIntervalSink,
  inertialMassKg: number = params.massKg,
  gears?: Readonly<GearLoad>,
): BoundaryStepResult {
  const v0 = finiteOr(state.velocityMps, 0);
  const step = Math.max(0, finiteOr(dt, 0));
  const vbAbs = boundary.speedMps;
  const f0 = computeLongitudinalForces(wheelTorqueNm, state.velocityMps, gradePercent, params, forces, inertialMassKg, gears);
  out.outcome = 'none';
  out.side = 'start';
  out.wheelTorqueNm = wheelTorqueNm;
  out.crossingTimeS = 0;

  const hasJump =
    step > 0 &&
    Number.isFinite(vbAbs) &&
    vbAbs > 0 &&
    Number.isFinite(boundary.insideWheelTorqueNm) &&
    Number.isFinite(boundary.outsideWheelTorqueNm) &&
    boundary.insideWheelTorqueNm !== boundary.outsideWheelTorqueNm;

  if (hasJump) {
    // Both boundaries, +v_b and −v_b, checked without allocating (hot path).
    if ((v0 === vbAbs || v0 === -vbAbs) && reachBoundary(boundary, v0)) {
      return stepFromBoundary(state, v0, gradePercent, step, boundary, params, forces, out, sink, inertialMassKg, gears);
    }
    const a0 = f0.accelerationMps2;
    if (a0 !== 0 && Number.isFinite(a0)) {
      const v1 = v0 + a0 * step;
      // At most one crossing per step: crossing both needs |Δv| > 2·v_b.
      const vb = (v0 - vbAbs) * (v1 - vbAbs) < 0 ? vbAbs : (v0 + vbAbs) * (v1 + vbAbs) < 0 ? -vbAbs : 0;
      // Turning round stops the car at 0 first, so it cannot reach the far cliff in this step (#137).
      if (vb !== 0 && signWithDeadband(v0) * vb >= 0 && reachBoundary(boundary, vb)) return splitAtCrossing(state, v0, a0, vb, gradePercent, step, boundary, params, forces, out, sink, inertialMassKg, gears);
    }
  }

  const tractiveN = f0.tractiveN;
  const roadN = f0.netN - f0.tractiveN;
  // Work fields assume the plain Euler update; in a step where integrateLongitudinal
  // clamps a sign reversal to an exact stop they no longer sum to ΔKE.
  integrateLongitudinal(state, f0.accelerationMps2, dt);
  sink?.(f0, v0, eulerVelocity(v0, f0.accelerationMps2, step), state.velocityMps, step);
  const dx = 0.5 * (v0 + state.velocityMps) * step;
  out.tractiveWorkJ = tractiveN * dx;
  out.roadWorkJ = roadN * dx;
  return out;
}

function stepFromBoundary(
  state: LongitudinalState,
  vb: number,
  gradePercent: number,
  step: number,
  boundary: Readonly<TractiveBoundary>,
  params: Readonly<VehicleParams>,
  forces: ForceBreakdown,
  out: BoundaryStepResult,
  sink: SubIntervalSink | undefined,
  inertialMassKg: number,
  gears: Readonly<GearLoad> | undefined,
): BoundaryStepResult {
  const rule = classifyBoundary(vb, boundary, roadLoadN(vb, gradePercent, params, forces), params, inertialMassKg, gears);
  if (rule === 'slide') {
    const eqN = writeHeldForces(vb, gradePercent, params, forces);
    sink?.(forces, vb, vb, vb, step);
    const dx = vb * step;
    state.velocityMps = vb;
    state.distanceM = finiteOr(state.distanceM + dx, 0);
    out.outcome = 'sliding';
    out.side = 'equilibrium';
    out.wheelTorqueNm = eqN * params.wheelRadiusM;
    out.tractiveWorkJ = eqN * dx;
    out.roadWorkJ = -eqN * dx;
    return out;
  }
  const torque = sideTorque(boundary, rule);
  const f = computeLongitudinalForces(torque, vb, gradePercent, params, forces, inertialMassKg, gears);
  integrateLongitudinal(state, f.accelerationMps2, step);
  sink?.(f, vb, eulerVelocity(vb, f.accelerationMps2, step), state.velocityMps, step);
  const dx = 0.5 * (vb + state.velocityMps) * step;
  out.outcome = 'departure';
  out.side = rule;
  out.wheelTorqueNm = torque;
  out.tractiveWorkJ = f.tractiveN * dx;
  out.roadWorkJ = (f.netN - f.tractiveN) * dx;
  return out;
}

function splitAtCrossing(
  state: LongitudinalState,
  v0: number,
  a0: number,
  vb: number,
  gradePercent: number,
  step: number,
  boundary: Readonly<TractiveBoundary>,
  params: Readonly<VehicleParams>,
  forces: ForceBreakdown,
  out: BoundaryStepResult,
  sink: SubIntervalSink | undefined,
  inertialMassKg: number,
  gears: Readonly<GearLoad> | undefined,
): BoundaryStepResult {
  // First sub-interval: the start-of-step force carries the car to v_b.
  const tractive0N = forces.tractiveN;
  const road0N = forces.netN - forces.tractiveN;
  const tc = clamp((vb - v0) / a0, 0, step);
  // Booked before `forces` is reused: the snap to v_b is a (rounding-sized) constraint.
  sink?.(forces, v0, v0 + a0 * tc, vb, tc);
  const dx1 = 0.5 * (v0 + vb) * tc;
  const rem = step - tc;
  out.crossingTimeS = tc;

  const rule = classifyBoundary(vb, boundary, roadLoadN(vb, gradePercent, params, forces), params, inertialMassKg, gears);
  if (rule === 'slide') {
    const eqN = writeHeldForces(vb, gradePercent, params, forces);
    sink?.(forces, vb, vb, vb, rem);
    const dx2 = vb * rem;
    state.velocityMps = vb;
    state.distanceM = finiteOr(state.distanceM + dx1 + dx2, 0);
    out.outcome = 'sliding';
    out.side = 'equilibrium';
    out.wheelTorqueNm = eqN * params.wheelRadiusM;
    out.tractiveWorkJ = tractive0N * dx1 + eqN * dx2;
    out.roadWorkJ = road0N * dx1 - eqN * dx2;
    return out;
  }

  // Second sub-interval: the destination side's force, evaluated at v_b (the
  // readouts report this value, per the "final sub-interval" meaning). If the
  // Euler step overshot outward but the rule says inside, the car bounces back
  // from v_b; that is still reported as 'transversal' (an event at t_c).
  // A car light enough to turn round inside this sub-interval stops at 0, as in
  // integrateLongitudinal: beyond 0 this side's force no longer holds (#137).
  const torque = sideTorque(boundary, rule);
  const f = computeLongitudinalForces(torque, vb, gradePercent, params, forces, inertialMassKg, gears);
  const v2Unconstrained = eulerVelocity(vb, f.accelerationMps2, rem);
  const v2 = v2Unconstrained * vb < 0 ? 0 : v2Unconstrained;
  const dx2 = 0.5 * (vb + v2) * rem;
  state.velocityMps = finiteOr(v2, 0);
  state.distanceM = finiteOr(state.distanceM + dx1 + dx2, 0);
  // finiteOr keeps a NaN out of the ledger.
  sink?.(f, vb, finiteOr(v2Unconstrained, 0), state.velocityMps, rem);
  out.outcome = 'transversal';
  out.side = rule;
  out.wheelTorqueNm = torque;
  out.tractiveWorkJ = tractive0N * dx1 + f.tractiveN * dx2;
  out.roadWorkJ = road0N * dx1 + (f.netN - f.tractiveN) * dx2;
  return out;
}
