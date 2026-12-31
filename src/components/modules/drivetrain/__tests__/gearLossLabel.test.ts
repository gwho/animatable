import { describe, expect, it } from 'vitest';
import { EV_REDUCTION_RATIO, createSimulationStore } from '../../../../physics';
import { gearLossLabel } from '../gearLossLabel';

describe('gearLossLabel: which way the gears apply their loss (B11)', () => {
  it('multiplies while the machine drives the wheels, forward and in reverse', () => {
    expect(gearLossLabel(3600, 3420, 5, 0.95)).toBe('× 0.95');
    expect(gearLossLabel(3000, -2640, -2, 0.88)).toBe('× 0.88');
  });

  it('divides while the wheels drive the machine: they push with more than the machine resists', () => {
    expect(gearLossLabel(540, 540 / 0.95, -1, 0.95)).toBe('÷ 0.95');
    expect(gearLossLabel(540, -540 / 0.95, 1, 0.95)).toBe('÷ 0.95');
  });

  it('says that the gears hold a car at rest when the wheel torque lies between the two', () => {
    expect(gearLossLabel(540, 545, 0, 0.95)).toBe('held');
    expect(gearLossLabel(540, 540 * 0.95, 0, 0.95)).toBe('× 0.95');
    expect(gearLossLabel(540, 540 / 0.95, 0, 0.95)).toBe('÷ 0.95');
  });

  it('shows the driving factor when nothing is transmitted', () => {
    expect(gearLossLabel(0, 0, 0, 0.88)).toBe('× 0.88');
    expect(gearLossLabel(0, 0, 3, 0.88)).toBe('× 0.88');
  });

  // The slowing rotor adds to the motor's push, so wheel torque ÷ motor torque lies between η and 1/η.
  it('a moving car is never "held", even when a spinning rotor changes the ratio', () => {
    const store = createSimulationStore({ initialControls: { gearSelector: 'N', gradePercent: 15 }, params: { inertia: { wheelsKgM2: 4, evRotorKgM2: 0.04 } } });
    store.setVehicleSpeed(1);
    store.setGearSelector('D');
    store.setThrottle(0.2);
    store.step(1e-4);
    const { ev } = store.getMutableState();
    expect(ev.wheelTorqueNm / (ev.motorTorqueNm * EV_REDUCTION_RATIO)).toBeGreaterThan(0.951);
    expect(gearLossLabel(ev.motorTorqueNm * EV_REDUCTION_RATIO, ev.wheelTorqueNm, ev.velocityMps, 0.95)).toBe('× 0.95');
  });
});
