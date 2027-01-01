/**
 * The gear loss of one geared path with one constant efficiency η (B11, ADR 0015).
 * Pure TypeScript — no React, no DOM.
 *
 * The gears lose power in the direction it crosses them, on the force they carry.
 * All forces are at the wheel radius (N, positive forward), masses in kg:
 *
 *   F₀ = machine torque·G/r, before any loss;  E = slope + air + rolling resistance
 *   K = ΣJG²/r² of the parts in front of the gears;  M = the car and its wheels; m_eq = M + K
 *
 *   the gears receive   f = F₀ − K·a     (what the machine makes less what its parts absorb)
 *   they pass on        F = e·f          e = η if f·v > 0, 1/η if f·v < 0
 *   the car             M·a = F + E   →  f = (M·F₀ − K·E)/(M + e·K)
 *
 * e only appears in a positive denominator, so the sign of M·F₀ − K·E decides the
 * direction and no iteration is needed. At f = 0 both values of e give the same a.
 */
import type { ForceBreakdown } from './types';

export interface GearLoad {
  /** Constant efficiency, 0 < η ≤ 1. */
  readonly efficiency: number;
  /** K (kg): Reflected Inertia of the parts in front of the gears that turn with the wheels now. */
  gearedMassKg: number;
}

/**
 * Drive force (N) of a moving car: F₀ − (1 − e)·f, so that net force over the physical
 * m_eq is the acceleration and stored rotational energy never meets η.
 *
 * `drivingN` is η·F₀, what the drivetrain returns, and `motion` the sign of the speed.
 * Without geared inertia the result is η·F₀ itself while the machine drives: returned
 * as it came, bit for bit, which keeps the default results unchanged.
 */
export function driveForceN(drivingN: number, motion: number, externalN: number, inertialMassKg: number, gears: Readonly<GearLoad>): number {
  const { efficiency, gearedMassKg: k } = gears;
  if (k === 0) return drivingN * motion >= 0 ? drivingN : drivingN / (efficiency * efficiency);
  const outsideKg = inertialMassKg - k;
  const appliedN = drivingN / efficiency;
  const flow = outsideKg * appliedN - k * externalN; // f times its positive denominator
  const e = flow * motion >= 0 ? efficiency : 1 / efficiency;
  return appliedN - ((1 - e) * flow) / (outsideKg + e * k);
}

/**
 * Drive force (N) at rest. Nothing turns, so no power flows and friction in the
 * gears can hold any wheel force from η·F₀ up to F₀/η against a car the slope would
 * push back. This is the value nearest the driving one that stops the slide.
 * Inertia plays no part. `slideBackN` is what the slope still needs after rolling resistance.
 */
export function restingForceN(drivingN: number, gradeN: number, rollingLimitN: number, efficiency: number): number {
  if (drivingN === 0) return 0;
  const push = Math.sign(drivingN);
  const slideBackN = -push * gradeN - rollingLimitN;
  const driven = Math.abs(drivingN) / (efficiency * efficiency);
  return push * Math.min(driven, Math.max(Math.abs(drivingN), slideBackN));
}

/** Force (N) the gears hand to the wheels, F = e·f: the drive force less what the parts in front of them absorb. */
export function deliveredForceN(forces: Readonly<ForceBreakdown>, gearedMassKg: number): number {
  return gearedMassKg === 0 ? forces.tractiveN : forces.tractiveN - gearedMassKg * forces.accelerationMps2;
}

/** Energy (J, never negative) the gears dissipate while they do `wheelWorkJ` on the wheels. */
export function drivelineLossJ(wheelWorkJ: number, efficiency: number): number {
  return wheelWorkJ >= 0 ? wheelWorkJ * (1 / efficiency - 1) : -wheelWorkJ * (1 - efficiency);
}
