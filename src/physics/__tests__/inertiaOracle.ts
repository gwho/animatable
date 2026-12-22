/**
 * Independent oracle for the P2 tests (#117; ADR 0013 §6.1).
 *
 * Every constant is retyped here and nothing is imported from the physics
 * engine, so a wrong ratio, a missing square or a wrong coupling rule in
 * production cannot be repeated by the test that should catch it. A
 * source-text test in equivalentMass.test.ts enforces the "no import" rule.
 * Speeds come from kinematics at the event (road speed × ratio / radius),
 * never from telemetry such as `engineRpm`, which describes a whole sub-interval.
 */

export const MASS = 1_650;
export const R = 0.32;
export const G_GRAVITY = 9.81;
export const C_RR = 0.012;
/** ½·ρ·C_d·A (kg/m). */
export const HALF_RHO_CDA = 0.5 * 1.225 * 0.28 * 2.3;
/** Overall ratios, gearbox × final drive 3.5, worked by hand. Index = gear. */
export const OVERALL: readonly number[] = [Number.NaN, 13.3, 8.4, 5.95, 4.55, 3.5, 2.8];
export const OVERALL_REVERSE = 11.9;
export const EV_RATIO = 9;

/** Illustrative inertias (R4), kg·m²: unsourced teaching values, not vehicle data. */
export const ILLUSTRATIVE = { wheelsKgM2: 4.0, gearboxInputKgM2: 0.015, engineKgM2: 0.2, evRotorKgM2: 0.04 };

export const radPerS = (rpm: number): number => (rpm * Math.PI) / 30;
/** ½·J·ω² (J). */
export const spinEnergyJ = (j: number, omega: number): number => 0.5 * j * omega * omega;
/** Speed (rad/s) of a part geared to the wheels at `ratio`, at road speed v. */
export const omegaAt = (v: number, ratio: number): number => (v / R) * ratio;
/** Road speed (m/s) at which `ratio` turns the part at `rpm`. */
export const speedAt = (rpm: number, ratio: number): number => (radPerS(rpm) * R) / ratio;

export interface Inertias {
  wheelsKgM2: number;
  gearboxInputKgM2: number;
  engineKgM2: number;
  evRotorKgM2: number;
}

/** Works on the vehicle boundary, retyped: a field missing from production's own sum would show up here. */
const WORKS = ['tractiveWorkJ', 'aeroWorkJ', 'rollingWorkJ', 'gradeWorkJ', 'constraintWorkJ', 'parkPawlWorkJ', 'externalWorkJ', 'couplingWorkJ'] as const;
export type OracleLedger = Readonly<Record<(typeof WORKS)[number] | 'kineticEnergyJ' | 'rotationalKineticEnergyJ', number>>;

/** Kinetic energy (J) of the body plus each part that turns, from the road speed alone. */
export function evKineticJ(j: Inertias, v: number, mass = MASS): number {
  return 0.5 * mass * v * v + spinEnergyJ(j.wheelsKgM2, omegaAt(v, 1)) + spinEnergyJ(j.evRotorKgM2, omegaAt(v, EV_RATIO));
}

/** What turns with the ICE's wheels, stated by the test (not derived from production). `ratio` 0 = no gear engaged. */
export interface IceParts {
  ratio: number;
  engine: boolean;
}

export function iceKineticJ(j: Inertias, v: number, parts: IceParts, mass = MASS): number {
  const omega = omegaAt(v, parts.ratio);
  return (
    0.5 * mass * v * v +
    spinEnergyJ(j.wheelsKgM2, omegaAt(v, 1)) +
    spinEnergyJ(j.gearboxInputKgM2, omega) +
    (parts.engine ? spinEnergyJ(j.engineKgM2, omega) : 0)
  );
}

/** Σ works (J) and Σ|works|, from the ledger's public fields. */
export function worksJ(ledger: OracleLedger): { sum: number; magnitude: number } {
  let sum = 0;
  let magnitude = 0;
  for (const key of WORKS) {
    sum += ledger[key];
    magnitude += Math.abs(ledger[key]);
  }
  return { sum, magnitude };
}

/** Steps until `done`; throws after `limitS`, so a broken physics fails a test instead of hanging it. */
export function runUntil(store: { step(dt: number): void }, dt: number, done: () => boolean, limitS = 60): void {
  for (let i = 0; i < limitS / dt && !done(); i += 1) store.step(dt);
  if (!done()) throw new Error(`the awaited event did not happen within ${limitS} s`);
}
