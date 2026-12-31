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

/** Engine torque (Nm) between 800 and 3,800 rpm: a smoothstep 3x² − 2x³ from 180 to 360 Nm, scaled by the pedal. */
export function engineTorqueNm(rpm: number, throttle: number): number {
  const x = (rpm - 800) / 3_000;
  return throttle * (180 + 180 * (3 * x * x - 2 * x * x * x));
}

/** One geared path, all forces at the wheel radius (N, positive forward), masses in kg. */
export interface GearedPath {
  /** The car and its wheels: everything the gears do not turn. */
  outsideKg: number;
  /** ΣJG²/r² of the parts in front of the gears that turn now. */
  gearedKg: number;
  /** Machine force at the wheels before any loss: τ·G/r. */
  appliedN: number;
  /** Slope, air and rolling resistance. */
  externalN: number;
  /** Sign of the speed. */
  motion: number;
  efficiency: number;
}

/**
 * The moving car of ADR 0015, solved without production's sign rule: assume each
 * direction of flow in turn, solve the three equations, and keep the assumption
 * that agrees with its own answer. Throws unless one does.
 */
export function solveGearedPath({ outsideKg, gearedKg, appliedN, externalN, motion, efficiency }: GearedPath): { a: number; receivedN: number; passedN: number } {
  for (const factor of [efficiency, 1 / efficiency]) {
    // receives f = F₀ − K·a; passes on F = e·f; car: M·a = F + E
    const a = (factor * appliedN + externalN) / (outsideKg + factor * gearedKg);
    const receivedN = appliedN - gearedKg * a;
    const flow = receivedN * motion;
    if (factor === efficiency ? flow >= 0 : flow <= 0) return { a, receivedN, passedN: factor * receivedN };
  }
  throw new Error(`no direction of flow is self-consistent for F₀ = ${appliedN} N, E = ${externalN} N`);
}

/** Air and rolling resistance and slope (N) for a car moving at v. The weight is the car's own mass. */
export function roadForceN(v: number, gradePercent = 0, mass = MASS): number {
  const theta = Math.atan(gradePercent / 100);
  return -HALF_RHO_CDA * v * Math.abs(v) - Math.sign(v) * C_RR * mass * G_GRAVITY * Math.cos(theta) - mass * G_GRAVITY * Math.sin(theta);
}

/** The car and its wheels (kg). */
export const outsideKg = (wheelsKgM2 = ILLUSTRATIVE.wheelsKgM2, mass = MASS): number => mass + wheelsKgM2 / (R * R);
/** J·G²/r² (kg). */
export const reflectedKg = (j: number, ratio: number): number => (j * ratio * ratio) / (R * R);

/** The ICE driving forward on the flat: `torque` at the engine side of `ratio`, `gearedKgM2` in front of the gears. */
export function driveAccelMps2(outside: number, gearedKgM2: number, v: number, torque: number, ratio: number, mass = MASS): number {
  return solveGearedPath({ outsideKg: outside, gearedKg: reflectedKg(gearedKgM2, ratio), appliedN: (torque * ratio) / R, externalN: roadForceN(v, 0, mass), motion: 1, efficiency: 0.88 }).a;
}

/** Time (s) to coast from v0 down to v1 on the flat with mass mEq, from m_eq·v̇ = −(k·v² + R) solved exactly. */
export function coastTimeS(mEq: number, v0: number, v1: number): number {
  const rolling = C_RR * MASS * G_GRAVITY; // weight uses the car's own mass
  const c = Math.sqrt(rolling / HALF_RHO_CDA);
  return (mEq / Math.sqrt(HALF_RHO_CDA * rolling)) * (Math.atan(v0 / c) - Math.atan(v1 / c));
}

/** Speed (m/s) after coasting for t seconds: the same solution, solved for v. */
export function coastSpeedMps(mEq: number, v0: number, t: number): number {
  const rolling = C_RR * MASS * G_GRAVITY;
  const c = Math.sqrt(rolling / HALF_RHO_CDA);
  return c * Math.tan(Math.atan(v0 / c) - (Math.sqrt(HALF_RHO_CDA * rolling) / mEq) * t);
}

/**
 * Exact time (s) of a closed-throttle coast v0 → v1 in automatic D, starting in
 * 1st with a locked clutch (v1 above 2 m/s, where 1st would fall below the 800 rpm
 * slip target). Upshifts chain while the gear just reached turns the engine at
 * 6,200 rpm or more; each takes 0.3 s with only the wheels turning. Then each gear
 * lasts until 2,000 rpm, and the next one down takes over at that very instant.
 * The slowing engine drives the wheels, so ADR 0015's M + η·K resists the coast;
 * `efficiency` 1 gives the lossless reflection of ADR 0013.
 */
export function autoCoastS(j: Inertias, v0: number, v1: number, efficiency = 0.88): number {
  const wheelsOnly = MASS + j.wheelsKgM2 / (R * R);
  const inGear = (gear: number): number => wheelsOnly + efficiency * reflectedKg(j.gearboxInputKgM2 + j.engineKgM2, OVERALL[gear]!);
  let [gear, v, t] = [1, v0, 0];
  // bounded: `gear` rises by one each pass, to 6
  while (gear < 6 && v >= speedAt(6_200, OVERALL[gear]!)) {
    v = coastSpeedMps(wheelsOnly, v, 0.3);
    t += 0.3;
    gear += 1;
  }
  // bounded: each pass goes down one gear, and gear 1 ends at v1
  for (; v > v1; gear -= 1) {
    const until = gear > 1 ? Math.max(v1, speedAt(2_000, OVERALL[gear]!)) : v1;
    t += coastTimeS(inGear(gear), v, until);
    v = until;
  }
  return t;
}

/** The parts of a store that `runUntil` needs. */
interface Steppable {
  step(dt: number): void;
  getMutableState(): Readonly<{
    timeS: number;
    ice: Readonly<{ velocityMps: number; gear: number; clutchState: string; isShifting: boolean }>;
    ev: Readonly<{ velocityMps: number }>;
  }>;
}

/** Both cars in one line, for the message of a wait that failed. */
export function describeState(store: Steppable): string {
  const { timeS, ice, ev } = store.getMutableState();
  return `t ${timeS} s; ICE v ${ice.velocityMps} m/s, gear ${ice.gear}, clutch ${ice.clutchState}${ice.isShifting ? ', shifting' : ''}; EV v ${ev.velocityMps} m/s`;
}

/** Steps until `done`; throws after `limitS` with the cars' state, so a broken physics fails a test instead of hanging it. */
export function runUntil(store: Steppable, dt: number, done: () => boolean, limitS = 60): void {
  for (let i = 0; i < limitS / dt && !done(); i += 1) store.step(dt);
  if (!done()) throw new Error(`the awaited event did not happen within ${limitS} s (${describeState(store)})`);
}
