/**
 * The gear loss of one geared path with one constant efficiency η (B11, ADR 0015).
 * Pure TypeScript — no React, no DOM.
 *
 * The gears lose power in the direction it crosses them: they pass on η of the
 * force when the machine drives the wheels, and need 1/η of it when the wheels
 * drive the machine. All forces are at the wheel radius (N, positive forward).
 */

/**
 * Drive force (N) of a moving car. `drivingN` is η·F₀, what the drivetrain
 * returns: engine, clutch or motor force F₀ times η. `motion` is the sign of the speed.
 */
export function driveForceN(drivingN: number, motion: number, efficiency: number): number {
  return drivingN * motion >= 0 ? drivingN : drivingN / (efficiency * efficiency);
}

/** Energy (J, never negative) the gears dissipate while they do `wheelWorkJ` on the wheels. */
export function drivelineLossJ(wheelWorkJ: number, efficiency: number): number {
  return wheelWorkJ >= 0 ? wheelWorkJ * (1 / efficiency - 1) : -wheelWorkJ * (1 - efficiency);
}
