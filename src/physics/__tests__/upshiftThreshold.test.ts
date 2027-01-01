import { describe, expect, it } from 'vitest';
import { ICE_GEAR_COUNT, ICE_SHIFT_DURATION_S, createIceDrivetrainState, iceUpshiftSpeedMps, stepIceDrivetrain } from '../drivetrain';
import { createSimulationStore, type SimulationStore } from '../simulationStore';
import { ILLUSTRATIVE, MASS, R, driveAccelMps2, omegaAt, spinEnergyJ } from './inertiaOracle';

/**
 * TD-25: the upshift threshold is one speed, v* = `iceUpshiftSpeedMps(gear)`.
 * A step that starts at or above v* starts the shift at once; one that starts
 * below it does not, and the event search then owns the crossing.
 *
 * The bug: the search compared speeds (v ≥ v*), the drivetrain compared the
 * engine speed it recomputed from v (rpm(v) ≥ 6,200). In exact arithmetic the
 * two agree. In doubles rpm(v*) is 6,199.999999999999 in 2nd and 4th, so at
 * v = v* each side left the shift to the other and the car drove on in the old
 * gear for a whole step, or for good if it was slowing down. In 1st, rpm(v) is
 * exactly 6,200 one double below v*, so a coasting car shifted one double early.
 *
 * "Just below" and "just above" are therefore meant literally here: the next
 * doubles, reached by stepping the bit pattern.
 */

const GEARS = Array.from({ length: ICE_GEAR_COUNT - 1 }, (_, i) => i + 1);
const STEPS_S = [1 / 7_680, 1 / 240, 1 / 60, 1 / 45, 0.1];
const ULPS = [1, 2, 3, 4, 8];

/** The double `n` places above x (below for n < 0), for x > 0. */
function nudge(x: number, n: number): number {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, x);
  view.setBigInt64(0, view.getBigInt64(0) + BigInt(n));
  return view.getFloat64(0);
}

/** A default car in automatic D, in `gear`, at `velocityMps`. */
function carIn(gear: number, velocityMps: number, throttle: number, inertia = {}): SimulationStore {
  const store = createSimulationStore({ initialControls: { throttle }, params: { inertia } });
  const { ice } = store.getMutableState();
  ice.gear = gear;
  ice.targetGear = gear;
  store.setVehicleSpeed(velocityMps);
  return store;
}

/** Asserts that `gear`'s shift started at the start of the step of `dt` just taken from `v0`. */
function expectShiftFromStepStart(store: SimulationStore, gear: number, v0: number, dt: number, inertialMassKg = MASS): void {
  const { ice } = store.getMutableState();
  expect(ice.isShifting).toBe(true);
  expect(ice.targetGear).toBe(gear + 1);
  expect(ice.shiftTimerS).toBeCloseTo(ICE_SHIFT_DURATION_S - dt, 12);
  // No torque reached the wheels at any time in the step: drag and rolling resistance only.
  expect(ice.velocityMps).toBeCloseTo(v0 + driveAccelMps2(inertialMassKg, 0, v0, 0, 1) * dt, 10);
}

describe('TD-25: the speeds under test', () => {
  // (6200·π/30)·0.32/(gearbox·3.5), worked to 12 decimals outside the engine.
  it.each([
    [1, 15.621352944166],
    [2, 24.733808828262],
    [3, 34.918318345782],
    [4, 45.662416298331],
    [5, 59.36114118783],
  ])('gear %i: v* = %f m/s', (gear, expected) => {
    expect(iceUpshiftSpeedMps(gear)).toBeCloseTo(expected, 11);
  });

  it('nudge moves by exactly one double', () => {
    expect(nudge(1, 1)).toBe(1 + Number.EPSILON);
    expect(nudge(1, -1)).toBe(1 - Number.EPSILON / 2);
    expect(nudge(nudge(24.7, 5), -5)).toBe(24.7);
  });
});

describe.each(GEARS)('TD-25: gear %i, a step that starts at v*', (gear) => {
  const vStar = iceUpshiftSpeedMps(gear);

  it.each(STEPS_S)('starts the shift at the step start, step %f s, any throttle', (dt) => {
    for (const throttle of [0, 0.3, 1]) {
      const store = carIn(gear, vStar, throttle);
      store.step(dt);
      expectShiftFromStepStart(store, gear, vStar, dt);
    }
  });

  it('starts it for every double just above v* too', () => {
    for (const n of ULPS) {
      const v0 = nudge(vStar, n);
      const store = carIn(gear, v0, 1);
      store.step(0.1);
      expectShiftFromStepStart(store, gear, v0, 0.1);
    }
  });

  it('starts it with rotating inertias as well', () => {
    const store = carIn(gear, vStar, 1, ILLUSTRATIVE);
    store.step(0.1);
    // Only the wheels turn with the car while the clutch is open.
    const wheelsOnlyKg = MASS + (2 * spinEnergyJ(ILLUSTRATIVE.wheelsKgM2, omegaAt(1, 1)));
    expect(wheelsOnlyKg).toBeCloseTo(MASS + ILLUSTRATIVE.wheelsKgM2 / (R * R), 9);
    expectShiftFromStepStart(store, gear, vStar, 0.1, wheelsOnlyKg);
  });

  it('the drivetrain on its own agrees', () => {
    const ice = { ...createIceDrivetrainState(), gear, targetGear: gear };
    const torque = stepIceDrivetrain(ice, { velocityMps: vStar, throttle: 1, gearMode: 'auto', clutchMode: 'auto-slip', gearSelector: 'D', dt: 0.1 });
    expect(torque).toBe(0);
    expect(ice.isShifting).toBe(true);
  });
});

describe.each(GEARS)('TD-25: gear %i, a step that starts just below v*', (gear) => {
  const vStar = iceUpshiftSpeedMps(gear);

  it('does not shift while the car slows down', () => {
    for (const n of ULPS) {
      for (const dt of STEPS_S) {
        const store = carIn(gear, nudge(vStar, -n), 0);
        store.step(dt);
        const { ice } = store.getMutableState();
        expect([n, dt, ice.isShifting, ice.gear]).toEqual([n, dt, false, gear]);
        expect(ice.velocityMps).toBeLessThan(vStar);
      }
    }
  });

  it('shifts at the crossing, a moment later, while it speeds up', () => {
    for (const n of ULPS) {
      for (const dt of STEPS_S) {
        const store = carIn(gear, nudge(vStar, -n), 1);
        store.step(dt);
        const { ice } = store.getMutableState();
        expect([n, dt, ice.isShifting, ice.targetGear]).toEqual([n, dt, true, gear + 1]);
        // 8 doubles are at most 5.7e-14 m/s and the car gains over 0.5 m/s²: under 1.2e-13 s.
        expect(Math.abs(ice.shiftTimerS - (ICE_SHIFT_DURATION_S - dt))).toBeLessThan(1e-12);
      }
    }
  });
});

describe.each(GEARS)('TD-25: gear %i, an ordinary step that rounds onto v*', (gear) => {
  it('never leaves the shift waiting for another whole step', () => {
    const vStar = iceUpshiftSpeedMps(gear);
    const v0 = vStar - 0.001;
    const probe = carIn(gear, v0, 1);
    probe.step(1e-4);
    const accel = (probe.getMutableState().ice.velocityMps - v0) / 1e-4;
    // Step lengths within 2e-13 s of the crossing time, 5e-17 s apart: some end below v*,
    // some start the shift inside the step, and some end on v* by rounding with no shift
    // started. The last kind needs v₀ + a·dt within half a double of v*, a window from
    // about 1.5e-16 s (1st) to 5e-15 s (5th) wide, so the scan is finer than that. It is
    // wider than the error in `accel`, which moves the crossing by under 1e-13 s.
    let landings = 0;
    for (let n = -4_000; n <= 4_000; n += 1) {
      const store = carIn(gear, v0, 1);
      const { ice } = store.getMutableState();
      store.step((vStar - v0) / accel + n * 5e-17);
      const landed = ice.velocityMps;
      if (ice.isShifting || landed < vStar) continue;
      landings += 1;
      store.step(1 / 60);
      expectShiftFromStepStart(store, gear, landed, 1 / 60);
    }
    expect(landings).toBeGreaterThan(0); // the case under test really occurred
  });
});

describe('TD-25: speeds that must never start an upshift', () => {
  it.each([Number.NaN, Infinity, -Infinity, -40])('%f m/s', (velocityMps) => {
    for (const gear of GEARS) {
      const ice = { ...createIceDrivetrainState(), gear, targetGear: gear };
      stepIceDrivetrain(ice, { velocityMps, throttle: 1, gearMode: 'auto', clutchMode: 'auto-slip', gearSelector: 'D', dt: 0.1 });
      expect(ice.isShifting).toBe(false);
    }
  });

  // The API clamps speeds to −60…120 m/s, so only a direct write can put one in.
  it('an infinite speed in the store is standstill to the event search as well', () => {
    for (const gear of GEARS) {
      const store = carIn(gear, 0, 1);
      const { ice } = store.getMutableState();
      ice.velocityMps = Infinity;
      store.step(1 / 60);
      expect(ice.isShifting).toBe(false);
      expect(ice.distanceM).toBeLessThan(0.01); // a launch from rest: ½·8·(1/60)² ≈ 0.001 m
    }
  });
});
