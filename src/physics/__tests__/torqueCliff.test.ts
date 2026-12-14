/**
 * B3 (#40): EV chatter at the torque cliffs.
 *
 * The EV envelope has one jump per mode: 400 N·m → 0 at 4,500 rpm with field
 * weakening off, and P_base/ω_max = 100 N·m → 0 at 18,000 rpm with it on. The
 * explicit Euler step evaluates torque at the start-of-step speed, so near
 * the cliff it alternates between full and zero torque and the car chatters
 * about the boundary speed forever. The continuous system instead has a
 * Filippov sliding equilibrium there: the car holds exactly the boundary
 * speed with net force zero (design: phase-2-planning/b3-sliding-mode-design.md).
 *
 * Analytic references (hand calculation, not read from the code):
 *   v_b = n*·(2π/60)·r/G
 *   base cliff: 4,500 rpm → 4,500·0.1047198·0.32/9 = 16.75516 m/s = 60.3186 km/h
 *   max cliff: 18,000 rpm → 67.02064 m/s = 241.2743 km/h
 */
import { describe, expect, it } from 'vitest';
import {
  createSimulationStore,
  evBoundarySpeedMps,
  evMotorRpm,
  getEvElectromagnetics,
  getEvElectromagneticsAtTorque,
  getEvFullLoadTorque,
  getEvTorque,
  getEvTorqueDiscontinuity,
  type SimulationControls,
} from '../index';

const V_BASE_MPS = (4_500 * ((2 * Math.PI) / 60) * 0.32) / 9;
const V_MAX_MPS = (18_000 * ((2 * Math.PI) / 60) * 0.32) / 9;

interface ChatterMetrics {
  /** Motor speed peak-to-peak after settling (rpm). */
  rpmPeakToPeak: number;
  /** Motor torque peak-to-peak after settling (N·m). */
  torquePeakToPeak: number;
  /** Acceleration sign changes per second after settling. */
  flipsPerS: number;
  /** Mean speed after settling (km/h). */
  meanKmh: number;
}

/** Runs the store at a fixed dt and measures EV chatter after `settleS`. */
function measureChatter(controls: Partial<SimulationControls>, dt: number, totalS: number, settleS: number): ChatterMetrics {
  const store = createSimulationStore({ initialControls: controls });
  const { ev } = store.getMutableState();
  const steps = Math.round(totalS / dt);
  let rpmMin = Infinity;
  let rpmMax = -Infinity;
  let tqMin = Infinity;
  let tqMax = -Infinity;
  let flips = 0;
  let prevSign = 0;
  let sum = 0;
  let n = 0;
  for (let i = 0; i < steps; i += 1) {
    store.step(dt);
    if ((i + 1) * dt <= settleS) continue;
    rpmMin = Math.min(rpmMin, ev.motorRpm);
    rpmMax = Math.max(rpmMax, ev.motorRpm);
    tqMin = Math.min(tqMin, ev.motorTorqueNm);
    tqMax = Math.max(tqMax, ev.motorTorqueNm);
    const s = Math.sign(ev.accelerationMps2);
    if (prevSign !== 0 && s !== 0 && s !== prevSign) flips += 1;
    if (s !== 0) prevSign = s;
    sum += ev.velocityMps;
    n += 1;
  }
  return {
    rpmPeakToPeak: rpmMax - rpmMin,
    torquePeakToPeak: tqMax - tqMin,
    flipsPerS: flips / (totalS - settleS),
    meanKmh: (sum / n) * 3.6,
  };
}

const BASE_CLIFF: Partial<SimulationControls> = { throttle: 1, fieldWeakening: false };
const MAX_CLIFF: Partial<SimulationControls> = { throttle: 1, fieldWeakening: true };

describe('B3: torque-cliff chatter (reproduction)', () => {
  it('correctness: the analytic boundary speeds (hand check)', () => {
    expect(V_BASE_MPS * 3.6).toBeCloseTo(60.3186, 4);
    expect(V_MAX_MPS * 3.6).toBeCloseTo(241.2743, 4);
  });

  // Correctness: these fail at 08ddbee (the chatter) and pass after the fix.
  it.fails('correctness: base cliff (field weakening off) holds v_b with no chatter at 30/60/120 Hz', () => {
    for (const dt of [1 / 30, 1 / 60, 1 / 120]) {
      const m = measureChatter(BASE_CLIFF, dt, 20, 10);
      expect(m.rpmPeakToPeak, `dt ${dt}`).toBe(0);
      expect(m.flipsPerS, `dt ${dt}`).toBe(0);
    }
  });

  it.fails('correctness: max cliff (field weakening on) holds v_b with no chatter at 30/60/120 Hz', () => {
    for (const dt of [1 / 30, 1 / 60, 1 / 120]) {
      const m = measureChatter(MAX_CLIFF, dt, 100, 60);
      expect(m.rpmPeakToPeak, `dt ${dt}`).toBe(0);
      expect(m.flipsPerS, `dt ${dt}`).toBe(0);
    }
  });

  it.fails('correctness: reverse on flat ground mirrors the base cliff at −v_b', () => {
    const store = createSimulationStore({ initialControls: { ...BASE_CLIFF, gearSelector: 'R' } });
    for (let i = 0; i < 20 * 60; i += 1) store.step();
    expect(Math.abs(store.getMutableState().ev.velocityMps + V_BASE_MPS)).toBeLessThan(1e-12);
  });
});

describe('B3: the envelope describes its own discontinuity', () => {
  it('correctness: field weakening off — 400 N·m inside 4,500 rpm, 0 outside', () => {
    const d = getEvTorqueDiscontinuity(false);
    expect(d).toEqual({ boundaryRpm: 4_500, insideTorqueNm: 400, outsideTorqueNm: 0 });
    expect(getEvFullLoadTorque(d.boundaryRpm, false)).toBe(d.insideTorqueNm);
    expect(getEvFullLoadTorque(4_500.000001, false)).toBe(d.outsideTorqueNm);
  });

  it('correctness: field weakening on — P_base/ω_max = 400·4,500/18,000 = 100 N·m inside 18,000 rpm, 0 outside', () => {
    const d = getEvTorqueDiscontinuity(true);
    expect(d.boundaryRpm).toBe(18_000);
    expect(Math.abs(d.insideTorqueNm - 100)).toBeLessThan(1e-12);
    // Bit-identical to the envelope itself on the closed inside limit.
    expect(Object.is(getEvFullLoadTorque(d.boundaryRpm, true), d.insideTorqueNm)).toBe(true);
    expect(getEvFullLoadTorque(18_000.000001, true)).toBe(d.outsideTorqueNm);
  });

  it('correctness: evBoundarySpeedMps inverts evMotorRpm', () => {
    expect(Math.abs(evBoundarySpeedMps(4_500) - V_BASE_MPS) / V_BASE_MPS).toBeLessThan(1e-15);
    expect(Math.abs(evBoundarySpeedMps(18_000) - V_MAX_MPS) / V_MAX_MPS).toBeLessThan(1e-15);
    for (const rpm of [4_500, 18_000]) {
      expect(Math.abs(evMotorRpm(evBoundarySpeedMps(rpm)) - rpm)).toBeLessThan(1e-9);
    }
  });

  it('correctness: getEvElectromagnetics delegates to getEvElectromagneticsAtTorque bit for bit', () => {
    for (const fw of [false, true]) {
      for (let rpm = -20_000; rpm <= 30_000; rpm += 250) {
        for (const throttle of [0, 0.3, 1]) {
          const a = getEvElectromagnetics(rpm, throttle, fw);
          const b = getEvElectromagneticsAtTorque(rpm, getEvTorque(Math.abs(rpm), throttle, fw), fw);
          for (const key of Object.keys(a) as (keyof typeof a)[]) {
            expect(Object.is(a[key], b[key]), `${key} at ${rpm} rpm, u=${throttle}, fw=${fw}`).toBe(true);
          }
        }
      }
    }
  });
});
