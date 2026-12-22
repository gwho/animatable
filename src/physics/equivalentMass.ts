/**
 * Rotating parts as an equivalent mass (P2, #117; ADR 0013).
 * Pure TypeScript — no React, no DOM.
 */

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
