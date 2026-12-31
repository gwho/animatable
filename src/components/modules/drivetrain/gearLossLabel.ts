/** Relative room for rounding between the readouts and η. */
const TOLERANCE = 1e-6;

/**
 * What the gears did to the torque they carry, for the torque-flow readout (ADR 0015):
 * `× η` while the machine drives the wheels, `÷ η` while the wheels drive it, and `held`
 * when gear friction holds the car at rest with a wheel torque between the two.
 *
 * Moving, the sign of the power at the wheels decides. A torque ratio could not: a
 * spinning rotor or engine changes it. At rest nothing spins up, so there it can.
 */
export function gearLossLabel(gearTorqueNm: number, wheelTorqueNm: number, velocityMps: number, efficiency: number): string {
  if (velocityMps !== 0) return wheelTorqueNm * velocityMps < 0 ? `÷ ${efficiency}` : `× ${efficiency}`;
  if (gearTorqueNm === 0) return `× ${efficiency}`;
  const factor = Math.abs(wheelTorqueNm / gearTorqueNm);
  if (factor > (1 - TOLERANCE) / efficiency) return `÷ ${efficiency}`;
  return factor > efficiency * (1 + TOLERANCE) ? 'held' : `× ${efficiency}`;
}
