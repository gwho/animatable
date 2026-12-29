import { describe, expect, it } from 'vitest';
import { createSimulationStore, type SimulationControls, type SimulationStore } from '../index';
import { C_RR, G_GRAVITY, HALF_RHO_CDA, ILLUSTRATIVE, MASS, OVERALL, OVERALL_REVERSE, R, engineTorqueNm, omegaAt, speedAt, spinEnergyJ } from './inertiaOracle';

/**
 * #133: a step that starts on, or a few doubles either side of, the clutch's slip target.
 *
 * The store's event search compares speeds and the drivetrain compares rpm, so
 * within rounding of the target the two can disagree about which side the car is
 * on. The search then finds a crossing a hair in the past. It must clamp that
 * time to 0 and let the clutch change at the step start; dropping the crossing
 * would leave the clutch as it was for a whole step (a TD-25-style fault).
 *
 * Expected values are worked here from ADR 0010 and ADR 0013 with constants
 * retyped in inertiaOracle.ts. Nothing is compared with a production helper.
 */

const DT = 0.1;
/** Doubles away from the target: on it, and 1 to 8 either side. */
const OFFSETS = Array.from({ length: 17 }, (_, i) => i - 8);

interface Drive {
  name: string;
  ratio: number;
  direction: 1 | -1;
  controls: Partial<SimulationControls>;
}
const DRIVES: readonly Drive[] = [
  { name: 'automatic D, 1st', ratio: OVERALL[1]!, direction: 1, controls: { gearSelector: 'D', iceGearMode: 'auto' } },
  { name: 'locked 4th', ratio: OVERALL[4]!, direction: 1, controls: { gearSelector: 'D', iceGearMode: 'locked-4th' } },
  { name: 'reverse', ratio: OVERALL_REVERSE, direction: -1, controls: { gearSelector: 'R' } },
];

/** The double `n` places above x (below for n < 0), for x > 0. */
function nudge(x: number, n: number): number {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, x);
  view.setBigInt64(0, view.getBigInt64(0) + BigInt(n));
  return view.getFloat64(0);
}

const targetRpm = (throttle: number): number => 800 + 2_000 * throttle;

/** Everything that turns with the wheels, as an equivalent mass (kg). */
function massKg(ratio: number, engine: boolean): number {
  const geared = (ILLUSTRATIVE.gearboxInputKgM2 + (engine ? ILLUSTRATIVE.engineKgM2 : 0)) * ratio * ratio;
  return MASS + (ILLUSTRATIVE.wheelsKgM2 + geared) / (R * R);
}

/** Net force (N) in the selected direction at the slip target. Uphill opposes D only, so R is tested on the flat. */
function netForceN(drive: Drive, throttle: number, speed: number, gradePercent: number): number {
  const theta = Math.atan(gradePercent / 100);
  const driveN = (engineTorqueNm(targetRpm(throttle), throttle) * drive.ratio * 0.88) / R;
  return driveN - HALF_RHO_CDA * speed * speed - MASS * G_GRAVITY * (Math.sin(theta) + C_RR * Math.cos(theta));
}

function carAt(drive: Drive, throttle: number, gradePercent: number, speed: number): SimulationStore {
  const store = createSimulationStore({ initialControls: { ...drive.controls, throttle, gradePercent }, params: { inertia: ILLUSTRATIVE } });
  store.step(1e-9); // selects the gear at rest, so the gearbox shaft's own change of gear is not in the booked work
  store.setVehicleSpeed(drive.direction * speed);
  return store;
}

const percents = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => (from + i) / 100);

it('the worked example: 0.56 throttle in 1st, engine inertia 0.2 kg·m² only', () => {
  // Target 800 + 2,000 · 0.56 = 1,920 rpm, so v = 201.062 · 0.32 / 13.3 = 4.837580266580 m/s.
  // The engine joins with ½ · 0.2 · 201.062² = 4,042.59 J, and the car reaches 5.070164 m/s.
  const store = createSimulationStore({ initialControls: { throttle: 0.56 }, params: { inertia: { engineKgM2: 0.2 } } });
  store.setVehicleSpeed(4.837580266580374); // one double above the target
  store.step(DT);
  const { ice } = store.getMutableState();
  expect(ice.clutchState).toBe('locked');
  expect(ice.velocityMps).toBeCloseTo(5.070164, 6);
  expect(store.getEnergyLedger().ice.couplingWorkJ).toBeCloseTo(4_042.59, 2);
});

describe.each(DRIVES)('slip target, $name', (drive) => {
  it('a car gaining speed has the engine locked on from the step start', () => {
    for (const throttle of percents(10, 100)) {
      const target = speedAt(targetRpm(throttle), drive.ratio);
      const net = netForceN(drive, throttle, target, 0);
      expect(net).toBeGreaterThan(0); // the case under test
      for (const n of OFFSETS) {
        const store = carAt(drive, throttle, 0, nudge(target, n));
        store.step(DT);
        const { ice } = store.getMutableState();
        const label = `throttle ${throttle}, ${n} doubles`;
        expect(ice.clutchState, label).toBe('locked');
        expect(drive.direction * ice.velocityMps, label).toBeCloseTo(target + (net / massKg(drive.ratio, true)) * DT, 10);
        expect(store.getEnergyLedger().ice.couplingWorkJ, label).toBeCloseTo(spinEnergyJ(ILLUSTRATIVE.engineKgM2, omegaAt(target, drive.ratio)), 6);
      }
    }
  });

  it('a car losing speed has let the engine go from the step start', () => {
    const grade = drive.direction > 0 ? 15 : 0;
    // The largest pedal that still loses speed: a 15 % hill in D, rolling resistance alone in R.
    for (const throttle of drive.direction > 0 ? percents(1, 25) : Array.from({ length: 30 }, (_, i) => (i + 1) / 2_000)) {
      const target = speedAt(targetRpm(throttle), drive.ratio);
      const net = netForceN(drive, throttle, target, grade);
      expect(net).toBeLessThan(0); // the case under test
      for (const n of OFFSETS) {
        const store = carAt(drive, throttle, grade, target * 1.01);
        store.step(1e-9); // well above the target: locks, and couples the engine
        expect(store.getMutableState().ice.clutchState).toBe('locked');
        store.setVehicleSpeed(drive.direction * nudge(target, n));
        const before = store.getEnergyLedger().ice.couplingWorkJ;
        store.step(DT);
        const { ice } = store.getMutableState();
        const label = `throttle ${throttle}, ${n} doubles`;
        expect(ice.clutchState, label).toBe('slipping');
        expect(drive.direction * ice.velocityMps, label).toBeCloseTo(target + (net / massKg(drive.ratio, false)) * DT, 10);
        expect(store.getEnergyLedger().ice.couplingWorkJ - before, label).toBeCloseTo(-spinEnergyJ(ILLUSTRATIVE.engineKgM2, omegaAt(target, drive.ratio)), 6);
      }
    }
  });
});
