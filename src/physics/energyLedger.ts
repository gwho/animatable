/**
 * Energy ledger (S2): where every joule goes, per integration sub-interval.
 * Pure TypeScript — no React, no DOM. ADR 0011.
 *
 * Two boundaries, never summed together:
 *  - Vehicle (longitudinal): the car body as a point mass on the road.
 *    Balance: KE = Σ vehicle works since reset (KE = 0 at reset).
 *  - Upstream (drivetrain): driveline loss and clutch heat, reported only. The
 *    wheel tractive work is the hand-over, so neither is in the vehicle balance.
 *
 * Sign convention: every `…WorkJ` is work done ON the vehicle (J); positive adds
 * kinetic energy. Upstream fields are energy dissipated (J).
 *
 * Within one sub-interval of length h the scheme is v₁ᵘ = v₀ + a·h (Euler),
 * v₁ = constrain(v₁ᵘ), Δx = ½(v₀ + v₁)·h (trapezoid). Each force does Fᵢ·Δx.
 * Since ΣFᵢ = m·a, ΔKE − ΣFᵢΔx = ½m(v₀ + v₁)(v₁ − v₁ᵘ) exactly (an identity of
 * the scheme in real arithmetic): the work of the velocity constraints (the
 * zero-speed stop, the deadband snap, the B3 snap to v_b), computed from that
 * closed form and never as a residual.
 */
import type { ForceBreakdown } from './types';

export interface VehicleEnergyLedger {
  /** ½·m·v² now (J). */
  readonly kineticEnergyJ: number;
  /** ∫ F_tractive dx (J). */
  readonly tractiveWorkJ: number;
  /** ∫ F_aero dx (J), ≤ 0. */
  readonly aeroWorkJ: number;
  /** ∫ F_rolling dx (J), ≤ 0. */
  readonly rollingWorkJ: number;
  /** ∫ F_grade dx (J) = −ΔPE: negative while climbing. */
  readonly gradeWorkJ: number;
  /** Work of the integrator's velocity constraints, Σ ½m(v₀ + v₁)(v₁ − v₁ᵘ) (J). */
  readonly constraintWorkJ: number;
  /** Kinetic energy removed by the park pawl, −½·m·v₀² per engagement (J). */
  readonly parkPawlWorkJ: number;
  /** Energy set from outside the physics (setVehicleSpeed), ½m(v² − v₀²) (J). */
  readonly externalWorkJ: number;
  /**
   * Upstream: gearbox / reduction loss, Σ ΔW_tractive·(1/η − 1) (J). Signed:
   * it decreases when the wheel drives the shaft (W_tractive < 0, e.g. a
   * roll-back against drive), a fidelity limit of the constant-η model.
   */
  readonly drivelineLossJ: number;
  /** Upstream: heat dumped into the launch clutch (J); always 0 for the EV. */
  readonly clutchHeatJ: number;
}

/** The store's own writable view of a ledger. */
export type MutableVehicleEnergyLedger = { -readonly [K in keyof VehicleEnergyLedger]: number };

export interface EnergyLedgers {
  readonly ice: Readonly<VehicleEnergyLedger>;
  readonly ev: Readonly<VehicleEnergyLedger>;
}

export function createVehicleEnergyLedger(): MutableVehicleEnergyLedger {
  return {
    kineticEnergyJ: 0,
    tractiveWorkJ: 0,
    aeroWorkJ: 0,
    rollingWorkJ: 0,
    gradeWorkJ: 0,
    constraintWorkJ: 0,
    parkPawlWorkJ: 0,
    externalWorkJ: 0,
    drivelineLossJ: 0,
    clutchHeatJ: 0,
  };
}

/** Zeroes a ledger in place (store reset). */
export function resetVehicleEnergyLedger(ledger: MutableVehicleEnergyLedger): void {
  Object.assign(ledger, createVehicleEnergyLedger());
}

/**
 * Books one integration sub-interval. `forces` are the forces that acted over
 * it (not the end-of-step telemetry), `v1Unconstrained` the Euler velocity
 * before any clamp or snap, `v1` the velocity the integrator wrote.
 */
export function addSubIntervalWork(
  ledger: MutableVehicleEnergyLedger,
  forces: Readonly<ForceBreakdown>,
  v0: number,
  v1Unconstrained: number,
  v1: number,
  h: number,
  massKg: number,
  drivelineEfficiency: number,
): void {
  const dx = 0.5 * (v0 + v1) * h;
  const tractiveJ = forces.tractiveN * dx;
  ledger.tractiveWorkJ += tractiveJ;
  ledger.aeroWorkJ += forces.aeroN * dx;
  ledger.rollingWorkJ += forces.rollingN * dx;
  ledger.gradeWorkJ += forces.gradeN * dx;
  if (v1 !== v1Unconstrained) ledger.constraintWorkJ += 0.5 * massKg * (v0 + v1) * (v1 - v1Unconstrained);
  ledger.drivelineLossJ += tractiveJ * (1 / drivelineEfficiency - 1);
  ledger.kineticEnergyJ = 0.5 * massKg * v1 * v1;
}

/** The park pawl stops the car without moving it (Δx = 0): −½·m·v₀² (J). */
export function addParkPawlStop(ledger: MutableVehicleEnergyLedger, v0: number, massKg: number): void {
  ledger.parkPawlWorkJ += 0.5 * massKg * (0 - v0 * v0);
  ledger.kineticEnergyJ = 0;
}

/** A speed set from outside the physics (setVehicleSpeed): ½·m·(v₁² − v₀²) (J). */
export function addExternalSpeedChange(ledger: MutableVehicleEnergyLedger, v0: number, v1: number, massKg: number): void {
  ledger.externalWorkJ += 0.5 * massKg * (v1 * v1 - v0 * v0);
  ledger.kineticEnergyJ = 0.5 * massKg * v1 * v1;
}

/** Every field the vehicle balance sums. Upstream losses are not among them. */
export const VEHICLE_WORK_FIELDS = Object.freeze([
  'tractiveWorkJ',
  'aeroWorkJ',
  'rollingWorkJ',
  'gradeWorkJ',
  'constraintWorkJ',
  'parkPawlWorkJ',
  'externalWorkJ',
] as const satisfies readonly (keyof VehicleEnergyLedger)[]);

/** Sum of every vehicle-boundary work (J). */
export function ledgerWorkSumJ(l: Readonly<VehicleEnergyLedger>): number {
  let sum = 0;
  for (const key of VEHICLE_WORK_FIELDS) sum += l[key];
  return sum;
}

/** Σ|W| over the vehicle works: the scale for a relative closure tolerance (J). */
export function ledgerWorkMagnitudeJ(l: Readonly<VehicleEnergyLedger>): number {
  let sum = 0;
  for (const key of VEHICLE_WORK_FIELDS) sum += Math.abs(l[key]);
  return sum;
}

/** Every ledger field, in display order. Views have no own enumerable fields: iterate this list. */
export const ENERGY_LEDGER_FIELDS = Object.freeze([
  'kineticEnergyJ',
  ...VEHICLE_WORK_FIELDS,
  'drivelineLossJ',
  'clutchHeatJ',
] as const satisfies readonly (keyof VehicleEnergyLedger)[]);

/**
 * A read-only view of one ledger. The getters live once on the class
 * prototype and are shared by every view, so a view costs one small object
 * however many fields it has. The ledger sits in a private field (#ledger),
 * the instance is frozen, and there are no setters: a write fails the type
 * check and throws at run time. Reads are live and allocation-free.
 */
class EnergyLedgerView implements VehicleEnergyLedger {
  readonly #ledger: Readonly<MutableVehicleEnergyLedger>;

  constructor(ledger: Readonly<MutableVehicleEnergyLedger>) {
    this.#ledger = ledger;
    Object.freeze(this);
  }

  get kineticEnergyJ(): number { return this.#ledger.kineticEnergyJ; }
  get tractiveWorkJ(): number { return this.#ledger.tractiveWorkJ; }
  get aeroWorkJ(): number { return this.#ledger.aeroWorkJ; }
  get rollingWorkJ(): number { return this.#ledger.rollingWorkJ; }
  get gradeWorkJ(): number { return this.#ledger.gradeWorkJ; }
  get constraintWorkJ(): number { return this.#ledger.constraintWorkJ; }
  get parkPawlWorkJ(): number { return this.#ledger.parkPawlWorkJ; }
  get externalWorkJ(): number { return this.#ledger.externalWorkJ; }
  get drivelineLossJ(): number { return this.#ledger.drivelineLossJ; }
  get clutchHeatJ(): number { return this.#ledger.clutchHeatJ; }

  /** JSON.stringify sees prototype getters only through this. */
  toJSON(): VehicleEnergyLedger {
    return { ...this.#ledger };
  }
}

export function createEnergyLedgerView(ledger: Readonly<MutableVehicleEnergyLedger>): Readonly<VehicleEnergyLedger> {
  return new EnergyLedgerView(ledger);
}

/** Discrete-conservation residual KE − ΣW (J). Near zero proves bookkeeping, not physics. */
export function ledgerResidualJ(l: Readonly<VehicleEnergyLedger>): number {
  return l.kineticEnergyJ - ledgerWorkSumJ(l);
}
