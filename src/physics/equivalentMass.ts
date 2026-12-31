/**
 * Rotating parts as an equivalent mass (P2, #117; ADR 0013).
 * Pure TypeScript — no React, no DOM.
 */
import { EV_REDUCTION_RATIO, iceOverallRatio, selectorDirection } from './drivetrain';
import type { SimParams } from './params';
import type { ClutchState, GearSelector } from './types';

/** Rotational inertias of the whole car (kg·m²), each about its own axis. 0 = not modelled. */
export interface InertiaParams {
  /** Wheels, hubs, brakes, axles; anything turning at wheel speed. Both cars. */
  wheelsKgM2: number;
  /** ICE clutch disc and gearbox input shaft: turns with the wheels while a gear is engaged. */
  gearboxInputKgM2: number;
  /** ICE crank, flywheel and pressure plate: turns with the wheels only through a locked clutch. */
  engineKgM2: number;
  /** EV rotor: always geared to the wheels. */
  evRotorKgM2: number;
}

/** Opt-in (policy Q1): with every inertia 0 the car is the point mass it was before P2. */
export const INERTIA_PARAMS: Readonly<InertiaParams> = Object.freeze({
  wheelsKgM2: 0,
  gearboxInputKgM2: 0,
  engineKgM2: 0,
  evRotorKgM2: 0,
});

/** What decides whether the ICE's rotating parts turn with the wheels. An `IceVehicleState` satisfies it. */
export interface IceCoupling {
  gear: number;
  isShifting: boolean;
  clutchState: ClutchState;
  velocityMps: number;
}

/**
 * The mass that has the same kinetic energy as the car and every part turning
 * with its wheels: m_eq = m + Σ J·G²/r², G the part's speed ratio to the wheels.
 * Only the inertial term uses it; weight and rolling resistance keep m.
 *
 * ICE coupling (`selector` is the Effective Gear: N while a direction change is inhibited):
 *  - wheels: always;
 *  - input side: a gear engaged and no shift running, for any sign of the speed
 *    (rolling against the gear really turns the shaft backwards), clutch open or not;
 *  - engine: also needs a locked clutch and motion in the selected direction,
 *    because the model holds an engine driven backwards at 0 rpm.
 *
 * This is stored energy, so no efficiency enters it. How the gear loss acts on the
 * force that spins these parts up is `driveForceN`'s business (B11, ADR 0015).
 */
export function equivalentMassKg(params: Readonly<SimParams>, car: 'ev'): number;
export function equivalentMassKg(params: Readonly<SimParams>, car: 'ice', coupling: Readonly<IceCoupling>, selector: GearSelector): number;
export function equivalentMassKg(
  params: Readonly<SimParams>,
  car: 'ice' | 'ev',
  coupling?: Readonly<IceCoupling>,
  selector: GearSelector = 'N',
): number {
  const { massKg, wheelRadiusM: r } = params.vehicle;
  const { wheelsKgM2, gearboxInputKgM2, engineKgM2, evRotorKgM2 } = params.inertia;
  if (car === 'ev') return massKg + (wheelsKgM2 + evRotorKgM2 * EV_REDUCTION_RATIO * EV_REDUCTION_RATIO) / (r * r);

  const direction = selectorDirection(selector);
  let gearedKgM2 = 0;
  if (coupling && direction !== 0 && !coupling.isShifting) {
    const engineTurns = coupling.clutchState === 'locked' && direction * coupling.velocityMps > 0;
    const ratio = iceOverallRatio(coupling.gear, direction);
    gearedKgM2 = (gearboxInputKgM2 + (engineTurns ? engineKgM2 : 0)) * ratio * ratio;
  }
  return massKg + (wheelsKgM2 + gearedKgM2) / (r * r);
}

/** The part of m_eq in front of the gears (kg): m_eq less the car and its wheels. */
export function gearedMassKg(params: Readonly<SimParams>, inertialMassKg: number): number {
  const { massKg, wheelRadiusM: r } = params.vehicle;
  return inertialMassKg - (massKg + params.inertia.wheelsKgM2 / (r * r));
}
