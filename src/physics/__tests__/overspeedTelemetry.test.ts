/**
 * B4 (#29) regression: above the 18,000 rpm mechanical limit with field
 * weakening on, the electromagnetics fell into the non-weakened branch and
 * reported the magnets' unweakened back-EMF (3,218 V at 18,100 rpm) as if the
 * inverter had stopped weakening the field. These readouts are telemetry
 * only: torqueNm is the sole value that reaches the vehicle dynamics, so it
 * must stay bit-identical (see the sweep below).
 */
import { describe, expect, it } from 'vitest';
import {
  EV_BASE_RPM,
  EV_DC_BUS_VOLTAGE_V,
  EV_MAX_RPM,
  getEvElectromagnetics,
  getPmsmOperatingPoint,
} from '../index';

const sweep = (from: number, to: number, step: number): number[] => {
  const out: number[] = [];
  for (let rpm = from; rpm <= to; rpm += step) out.push(rpm);
  return out;
};

describe('B4: over-speed telemetry with field weakening on', () => {
  it('correctness: back-EMF never exceeds the DC bus above 18,000 rpm', () => {
    for (const rpm of [EV_MAX_RPM + 1e-6, 18_100, 20_000, 25_000, 30_000]) {
      expect(getEvElectromagnetics(rpm, 1, true).backEmfV, `${rpm} rpm`).toBeLessThanOrEqual(EV_DC_BUS_VOLTAGE_V);
    }
  });

  it('correctness: back-EMF, net flux and Id are continuous across 18,000 rpm', () => {
    const below = getEvElectromagnetics(EV_MAX_RPM, 1, true);
    const above = getEvElectromagnetics(EV_MAX_RPM + 1e-6, 1, true);
    expect(Math.abs(above.backEmfV - below.backEmfV)).toBeLessThan(1e-6);
    expect(Math.abs(above.netFluxRatio - below.netFluxRatio)).toBeLessThan(1e-9);
    expect(Math.abs(above.idA - below.idA)).toBeLessThan(1e-6);
  });

  it('correctness: torque still follows the hand-written v1 envelope over 0–30,000 rpm, FW on and off', () => {
    // Independent oracle (not getEvTorque): 400 Nm up to base speed; above it
    // P_base/ω = 400·4,500/rpm with field weakening up to 18,000 rpm; 0 beyond,
    // and 0 above base speed without field weakening. Exact arithmetic in the
    // production code uses rpmToRadPerS on both sides, so compare to 1e-9 N·m.
    const envelope = (rpm: number, fw: boolean): number => {
      if (rpm <= EV_BASE_RPM) return 400;
      if (!fw || rpm > EV_MAX_RPM) return 0;
      return (400 * EV_BASE_RPM) / rpm;
    };
    for (const fw of [true, false]) {
      for (const rpm of sweep(0, 30_000, 25)) {
        for (const throttle of [0, 0.5, 1]) {
          const torque = getEvElectromagnetics(rpm, throttle, fw).torqueNm;
          expect(Math.abs(torque - envelope(rpm, fw) * throttle), `${rpm} rpm, FW ${fw}, throttle ${throttle}`).toBeLessThan(1e-9);
        }
      }
    }
    expect(getEvElectromagnetics(18_100, 1, true).torqueNm).toBe(0);
  });

  it('characterisation: field weakening off keeps the idealised unweakened reading', () => {
    // Intended v1 behaviour (voltage-limited regime), not part of this fix.
    const em = getEvElectromagnetics(18_100, 1, false);
    expect(em.backEmfV).toBeCloseTo((EV_DC_BUS_VOLTAGE_V * 18_100) / EV_BASE_RPM, 9);
    expect(em.netFluxRatio).toBe(1);
  });

  it('characterisation: the PMSM regime above the limit is still over-speed', () => {
    expect(getPmsmOperatingPoint(18_100, 1, true).regime).toBe('over-speed');
  });
});
