import { describe, expect, it } from 'vitest';
import { FIXED_DT, createSimulationStore } from '../../../../physics';
import { QUARTER_MILE_TIME_DECIMALS, formatQuarterMile } from '../quarterMileLabel';

/**
 * B6 (#62, audit F13). At the 60 Hz step the interpolated 400 m time is off
 * by about 4–5 ms (Slice 08 convergence study), so the second decimal is not
 * supported: EV 13.34375 s against a converged 13.34765 s, ICE 14.16028 s
 * against 14.16512 s. Owner decision 2026-12-14: show one decimal.
 */
const EV_60HZ = { timeS: 13.343745139888949, trapSpeedMps: 47.47320716586463 };
const ICE_60HZ = { timeS: 14.160275944783452, trapSpeedMps: 44.16050415720766 };
const EV_CONVERGED_S = 13.34765;
const ICE_CONVERGED_S = 14.16512;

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

  it('regression B6: shows the elapsed time to one decimal', () => {
    expect(QUARTER_MILE_TIME_DECIMALS).toBe(1);
    expect(formatQuarterMile(EV_60HZ)).toBe('13.3 s @ 171 km/h');
    expect(formatQuarterMile(ICE_60HZ)).toBe('14.2 s @ 159 km/h');
  });

  it('regression B6: the shown time agrees with the converged time to every digit it shows', () => {
    for (const [record, convergedS] of [[EV_60HZ, EV_CONVERGED_S], [ICE_60HZ, ICE_CONVERGED_S]] as const) {
      const shown = formatQuarterMile(record).split(' ')[0];
      expect(shown).toBe(convergedS.toFixed(QUARTER_MILE_TIME_DECIMALS));
    }
  });

  it('rounds half-way values up and carries into the units', () => {
    expect(formatQuarterMile({ timeS: 13.25, trapSpeedMps: 47 })).toBe('13.3 s @ 169 km/h');
    expect(formatQuarterMile({ timeS: 13.249999, trapSpeedMps: 47 })).toBe('13.2 s @ 169 km/h');
    expect(formatQuarterMile({ timeS: 9.96, trapSpeedMps: 47 })).toBe('10.0 s @ 169 km/h');
  });

  it('formats the record the 60 Hz store actually produces', () => {
    const store = createSimulationStore({ initialControls: { throttle: 1 } });
    const { ice, ev } = store.getMutableState();
    for (let i = 0; i < 30 * 60 && (ice.quarterMile === null || ev.quarterMile === null); i += 1) store.step(FIXED_DT);
    expect(formatQuarterMile(ev.quarterMile)).toBe('13.3 s @ 171 km/h');
    expect(formatQuarterMile(ice.quarterMile)).toBe('14.2 s @ 159 km/h');
    // Display-only: the stored record keeps full precision (baselines.test.ts pins it to 1e-9 s).
    expect(ev.quarterMile!.timeS).toBe(EV_60HZ.timeS);
  });
});
