import { describe, expect, it } from 'vitest';
import { gearLossLabel } from '../gearLossLabel';

describe('gearLossLabel: which way the gears apply their loss (B11)', () => {
  it('multiplies while the machine drives the wheels', () => {
    expect(gearLossLabel(3600, 3420, 0.95)).toBe('× 0.95');
    expect(gearLossLabel(-3000, -2640, 0.88)).toBe('× 0.88');
  });

  it('divides while the wheels drive the machine: they push with more than the machine resists', () => {
    expect(gearLossLabel(540, 540 / 0.95, 0.95)).toBe('÷ 0.95');
  });

  it('says that the gears hold when the wheel torque lies between the two', () => {
    expect(gearLossLabel(540, 545, 0.95)).toBe('held');
  });

  it('shows the driving factor when nothing is transmitted', () => {
    expect(gearLossLabel(0, 0, 0.88)).toBe('× 0.88');
  });
});
