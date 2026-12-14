import { describe, expect, it } from 'vitest';
import { formatQuarterMile } from '../quarterMileLabel';

describe('formatQuarterMile', () => {
  it('shows a dash before the car reaches 400 m', () => {
    expect(formatQuarterMile(null)).toBe('—');
  });

  it('shows the trap speed in whole km/h', () => {
    expect(formatQuarterMile({ timeS: 13.343745139888949, trapSpeedMps: 47.47320716586463 })).toMatch(/ s @ 171 km\/h$/);
    expect(formatQuarterMile({ timeS: 14.160275944783452, trapSpeedMps: 44.16050415720766 })).toMatch(/ s @ 159 km\/h$/);
  });

  it('does not change the record it formats', () => {
    const record = Object.freeze({ timeS: 13.343745139888949, trapSpeedMps: 47.47320716586463 });
    formatQuarterMile(record);
    expect(record).toEqual({ timeS: 13.343745139888949, trapSpeedMps: 47.47320716586463 });
  });
});
