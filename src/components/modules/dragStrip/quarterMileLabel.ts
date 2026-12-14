import type { QuarterMileRecord } from '../../../physics';
import { MPS_TO_KMH } from '../../shared/format';

/**
 * Decimals shown for the quarter-mile elapsed time (B6, #62).
 *
 * The time is the 60 Hz fixed-step run, interpolated to 400 m. Its error
 * against the converged answer is about 4–5 ms (EV 13.34375 s vs 13.34765 s,
 * ICE 14.16028 s vs 14.16512 s; Slice 08 convergence study), so a second
 * decimal would show a digit the step does not support. One decimal is
 * correct for both cars. Slice 09 teaches how to estimate that error.
 */
export const QUARTER_MILE_TIME_DECIMALS = 1;

/**
 * Module 1's quarter-mile readout, e.g. "13.3 s @ 171 km/h", or "—" before
 * the car reaches 400 m. Display only: the record keeps full precision.
 */
export function formatQuarterMile(record: Readonly<QuarterMileRecord> | null): string {
  if (record === null) return '—';
  return `${record.timeS.toFixed(QUARTER_MILE_TIME_DECIMALS)} s @ ${(record.trapSpeedMps * MPS_TO_KMH).toFixed(0)} km/h`;
}
