/** Relative room for rounding between the readouts and η. */
const TOLERANCE = 1e-6;

/**
 * What the gears did to the torque, for the torque-flow readout: `× η` while the
 * machine drives the wheels, `÷ η` while the wheels drive it, and `held` when gear
 * friction holds the car at rest with a wheel torque between the two (ADR 0015).
 */
export function gearLossLabel(gearTorqueNm: number, wheelTorqueNm: number, efficiency: number): string {
  if (gearTorqueNm === 0) return `× ${efficiency}`;
  const factor = wheelTorqueNm / gearTorqueNm;
  if (factor > (1 - TOLERANCE) / efficiency) return `÷ ${efficiency}`;
  return factor > efficiency * (1 + TOLERANCE) ? 'held' : `× ${efficiency}`;
}
