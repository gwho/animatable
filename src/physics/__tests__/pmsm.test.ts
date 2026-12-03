import { describe, expect, it } from 'vitest';
import { EV_BASE_POWER_W, EV_DC_BUS_VOLTAGE_V, getPmsmOperatingPoint } from '../index';

const deg = (rad: number): number => (rad * 180) / Math.PI;

describe('PMSM operating point', () => {
  it('delivers full torque at 0 rpm with the current vector locked at 90°', () => {
    const op = getPmsmOperatingPoint(0, 1, true);
    expect(op.regime).toBe('standstill');
    expect(op.torqueNm).toBe(400);
    expect(op.idA).toBe(0);
    expect(deg(op.currentAngleRad)).toBeCloseTo(90, 9);
    expect(op.backEmfV).toBe(0);
    expect(op.powerKw).toBe(0);
  });

  it('holds γ = 90° and 100% torque through the constant-torque region', () => {
    for (const rpm of [500, 2_000, 4_500]) {
      const op = getPmsmOperatingPoint(rpm, 1, true);
      expect(op.regime).toBe('constant-torque');
      expect(deg(op.currentAngleRad)).toBeCloseTo(90, 9);
      expect(op.torqueFraction).toBe(1);
    }
    expect(getPmsmOperatingPoint(4_500, 1, true).backEmfV).toBeCloseTo(EV_DC_BUS_VOLTAGE_V, 9);
  });

  it('advances γ past 90° and shrinks net flux under field weakening, holding back-EMF at the bus', () => {
    let lastAngle = Math.PI / 2;
    let lastFlux = 1;
    for (const rpm of [5_000, 9_000, 14_000, 18_000]) {
      const op = getPmsmOperatingPoint(rpm, 1, true);
      expect(op.regime).toBe('field-weakening');
      expect(op.idA).toBeLessThan(0);
      expect(op.currentAngleRad).toBeGreaterThan(lastAngle);
      expect(op.netFluxRatio).toBeLessThan(lastFlux);
      expect(op.backEmfV).toBeLessThanOrEqual(EV_DC_BUS_VOLTAGE_V);
      expect(op.powerKw * 1000).toBeCloseTo(EV_BASE_POWER_W, 3);
      expect(op.isCurrentBlocked).toBe(false);
      lastAngle = op.currentAngleRad;
      lastFlux = op.netFluxRatio;
    }
    const highway = getPmsmOperatingPoint(14_000, 1, true);
    expect(highway.netFluxRatio).toBeCloseTo(4_500 / 14_000, 9);
    expect(deg(highway.currentAngleRad)).toBeGreaterThan(110);
  });

  it('blocks current and torque once back-EMF reaches the bus without field weakening', () => {
    const op = getPmsmOperatingPoint(9_000, 1, false);
    expect(op.regime).toBe('voltage-limited');
    expect(op.isCurrentBlocked).toBe(true);
    expect(op.currentMagnitudeA).toBe(0);
    expect(op.torqueNm).toBe(0);
    expect(op.backEmfV).toBeCloseTo(1_600, 9);
    expect(op.voltageHeadroomV).toBeCloseTo(-800, 9);
  });

  it('never returns NaN', () => {
    const op = getPmsmOperatingPoint(Number.NaN, Number.NaN, true);
    for (const v of [op.torqueNm, op.powerKw, op.currentAngleRad, op.currentMagnitudeA, op.backEmfV]) {
      expect(Number.isFinite(v)).toBe(true);
    }
  });
});
