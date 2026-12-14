import type { QuarterMileRecord } from '../../../physics';
import { MPS_TO_KMH } from '../../shared/format';

/**
 * Module 1's quarter-mile readout, e.g. "13.34 s @ 171 km/h", or "—" before
 * the car reaches 400 m. Pure: the record itself keeps full precision.
 */
export function formatQuarterMile(record: Readonly<QuarterMileRecord> | null): string {
  if (record === null) return '—';
  return `${record.timeS.toFixed(2)} s @ ${(record.trapSpeedMps * MPS_TO_KMH).toFixed(0)} km/h`;
}
