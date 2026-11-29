import { describe, expect, it } from 'vitest';
import {
  STATOR_TEETH,
  dipoleFieldLines,
  easeToward,
  phaseCurrents,
  statorMmf,
  visualRevPerSecond,
} from '../motorView';

describe('PMSM view helpers', () => {
  it('lays out U+ W− V+ U− W+ V− every 60° with opposite coil sides 180° apart', () => {
    expect(STATOR_TEETH.map((t) => t.label)).toEqual(['U+', 'W−', 'V+', 'U−', 'W+', 'V−']);
    for (const t of STATOR_TEETH) {
      const partner = STATOR_TEETH.find((o) => o.phase === t.phase && o.sign === -t.sign)!;
      expect(Math.abs(Math.abs(partner.angleRad - t.angleRad) - Math.PI)).toBeLessThan(1e-12);
    }
  });

  it('produces balanced phase currents whose MMF points along the commanded vector', () => {
    for (const phi of [0, 0.7, 2.2, -1.3, 5.9]) {
      const i = phaseCurrents(600, phi);
      expect(i[0] + i[1] + i[2]).toBeCloseTo(0, 9);
      const m = statorMmf(i);
      expect(Math.hypot(m.x, m.y)).toBeCloseTo(600, 9);
      expect(Math.atan2(m.y, m.x)).toBeCloseTo(Math.atan2(Math.sin(phi), Math.cos(phi)), 9);
    }
  });

  it('maps shaft speed to a monotonic, compressed visual speed', () => {
    expect(visualRevPerSecond(0)).toBe(0);
    expect(visualRevPerSecond(18_000)).toBeCloseTo(1.6, 12);
    expect(visualRevPerSecond(4_500)).toBeGreaterThan(visualRevPerSecond(1_000));
    expect(visualRevPerSecond(Number.NaN)).toBe(0);
  });

  it('eases towards the target and snaps when close', () => {
    let v = 0;
    for (let i = 0; i < 300; i += 1) v = easeToward(v, 14_000, 1 / 60, 0.35);
    expect(v).toBe(14_000);
    expect(easeToward(100, 200, 0, 0.35)).toBe(100);
  });

  it('keeps dipole field lines inside the air-gap annulus', () => {
    const lines = dipoleFieldLines(150, 0.4, 60, 100);
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      for (const p of line) {
        const r = Math.hypot(p.x, p.y);
        expect(r).toBeGreaterThanOrEqual(60 - 1e-9);
        expect(r).toBeLessThanOrEqual(100 + 1e-9);
      }
    }
  });
});
