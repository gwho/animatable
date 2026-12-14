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
  EV_DRIVETRAIN_EFFICIENCY,
  EV_REDUCTION_RATIO,
  VEHICLE_PARAMS,
  computeLongitudinalForces,
  createSimulationStore,
  integrateLongitudinal,
  integrateLongitudinalWithBoundary,
  type TractiveBoundary,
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

// ---------------------------------------------------------------------------
// Pure boundary-aware integrator (no store)
// ---------------------------------------------------------------------------

const { massKg: m, gravityMps2: g, wheelRadiusM: r } = VEHICLE_PARAMS;
const K_AERO = 0.5 * 1.225 * 0.28 * 2.3; // ½ρC_dA = 0.394450 kg/m
const DT = 1 / 60;

/** Wheel torque for a motor torque, in the drivetrain's own operation order. */
const wheel = (motorNm: number, direction: number): number => motorNm * EV_REDUCTION_RATIO * EV_DRIVETRAIN_EFFICIENCY * direction;

function baseBoundary(throttle: number, direction: 1 | -1): TractiveBoundary {
  return { speedMps: V_BASE_MPS, insideWheelTorqueNm: wheel(400 * throttle, direction), outsideWheelTorqueNm: wheel(0, direction) };
}
function maxBoundary(throttle: number, direction: 1 | -1): TractiveBoundary {
  return { speedMps: V_MAX_MPS, insideWheelTorqueNm: wheel(100 * throttle, direction), outsideWheelTorqueNm: wheel(0, direction) };
}
/** Hand-written road load at a non-zero speed (N), independent of computeLongitudinalForces. */
function road(v: number, gradePercent: number): number {
  const th = Math.atan(gradePercent / 100);
  return -K_AERO * v * Math.abs(v) - m * g * Math.sin(th) - Math.sign(v) * 0.012 * m * g * Math.cos(th);
}

describe('B3: integrateLongitudinalWithBoundary (pure)', () => {
  it('correctness: hand check — equilibrium motor torque at the base cliff on flat ground is 11.41 N·m', () => {
    // F_eq = k·v_b² + C_rr·m·g = 0.39445·16.7552² + 194.238 = 304.97 N; τ = F·r/(G·η) = 304.97·0.32/8.55
    const fEq = -road(V_BASE_MPS, 0);
    expect(fEq).toBeCloseTo(304.97, 2);
    expect((fEq * r) / (9 * 0.95)).toBeCloseTo(11.414, 3);
  });

  it('correctness: approaching from below at full throttle, the crossing step ends exactly on v_b, held', () => {
    const st = { velocityMps: V_BASE_MPS - 0.05, distanceM: 0 };
    const res = integrateLongitudinalWithBoundary(st, wheel(400, 1), 0, DT, baseBoundary(1, 1));
    expect(res.outcome).toBe('sliding');
    expect(st.velocityMps).toBe(V_BASE_MPS);
    expect(res.crossingTimeS).toBeGreaterThan(0);
    expect(res.crossingTimeS).toBeLessThan(DT);
    expect(Math.abs(res.wheelTorqueNm - -road(V_BASE_MPS, 0) * r) / res.wheelTorqueNm).toBeLessThan(1e-12);
  });

  it('correctness: held — a step from v_b stays on v_b, advances x by v_b·dt, net force exactly 0', () => {
    const st = { velocityMps: V_BASE_MPS, distanceM: 10 };
    const forces = computeLongitudinalForces(0, 0, 0);
    const res = integrateLongitudinalWithBoundary(st, 0, 0, DT, baseBoundary(1, 1), VEHICLE_PARAMS, forces);
    expect(res.outcome).toBe('sliding');
    expect(st.velocityMps).toBe(V_BASE_MPS);
    expect(st.distanceM).toBe(10 + V_BASE_MPS * DT);
    expect(forces.netN).toBe(0);
    expect(forces.accelerationMps2).toBe(0);
    expect(res.tractiveWorkJ + res.roadWorkJ).toBe(0);
  });

  it('correctness: partial throttle above the threshold (0.5) holds with the same equilibrium torque', () => {
    const st = { velocityMps: V_BASE_MPS, distanceM: 0 };
    const res = integrateLongitudinalWithBoundary(st, 0, 0, DT, baseBoundary(0.5, 1));
    expect(res.outcome).toBe('sliding');
    expect(Math.abs(res.wheelTorqueNm - -road(V_BASE_MPS, 0) * r) / res.wheelTorqueNm).toBeLessThan(1e-12);
  });

  it('correctness: throttle below u* = F_road·r/(τ·G·η) = 0.0285 never holds: departs inward', () => {
    const uStar = (-road(V_BASE_MPS, 0) * r) / (400 * 9 * 0.95);
    expect(uStar).toBeCloseTo(0.0285, 4);
    const st = { velocityMps: V_BASE_MPS, distanceM: 0 };
    const res = integrateLongitudinalWithBoundary(st, 0, 0, DT, baseBoundary(0.02, 1));
    expect(res.outcome).toBe('departure');
    expect(res.side).toBe('inside');
    expect(st.velocityMps).toBeLessThan(V_BASE_MPS);
  });

  it('correctness: max cliff — held on a 3 % grade, not on 5 % (threshold ≈ 4.37 %)', () => {
    const held = { velocityMps: V_MAX_MPS, distanceM: 0 };
    expect(integrateLongitudinalWithBoundary(held, 0, 3, DT, maxBoundary(1, 1)).outcome).toBe('sliding');
    const falls = { velocityMps: V_MAX_MPS, distanceM: 0 };
    const res = integrateLongitudinalWithBoundary(falls, 0, 5, DT, maxBoundary(1, 1));
    expect(res.outcome).toBe('departure');
    expect(res.side).toBe('inside');
    // Threshold grade: 100·tan θ where m·g·(sin θ + C_rr cos θ) = F_in − k·v_b²
    const fIn = wheel(100, 1) / r;
    let lo = 0;
    let hi = 15;
    for (let i = 0; i < 60; i += 1) {
      const mid = (lo + hi) / 2;
      if (fIn + road(V_MAX_MPS, mid) >= 0) lo = mid;
      else hi = mid;
    }
    expect(lo).toBeCloseTo(4.37, 2);
  });

  it('correctness: R on a 15 % grade (downhill in the travel direction) crosses −v_b transversally, never held', () => {
    const st = { velocityMps: -V_BASE_MPS + 0.01, distanceM: 0 };
    const res = integrateLongitudinalWithBoundary(st, wheel(400, -1), 15, DT, baseBoundary(1, -1));
    expect(res.outcome).toBe('transversal');
    expect(res.side).toBe('outside');
    expect(res.wheelTorqueNm).toBe(wheel(0, -1));
    expect(st.velocityMps).toBeLessThan(-V_BASE_MPS);
  });

  it('correctness: approach from outside at throttle 0.02 crosses inward transversally, never held', () => {
    const st = { velocityMps: V_BASE_MPS + 0.002, distanceM: 0 };
    const res = integrateLongitudinalWithBoundary(st, wheel(0, 1), 0, DT, baseBoundary(0.02, 1));
    expect(res.outcome).toBe('transversal');
    expect(res.side).toBe('inside');
    expect(st.velocityMps).toBeLessThan(V_BASE_MPS);
  });

  it('correctness: repulsive tie-break picks inside (D, 10 % uphill, rolling back at exactly −v_b)', () => {
    const st = { velocityMps: -V_BASE_MPS, distanceM: 0 };
    const res = integrateLongitudinalWithBoundary(st, 0, 10, DT, baseBoundary(1, 1));
    expect(res.outcome).toBe('departure');
    expect(res.side).toBe('inside');
    expect(st.velocityMps).toBeCloseTo(-16.6604, 4); // design §4a, prototype value
  });

  it('correctness: the equilibrium never brakes and never exceeds the envelope', () => {
    for (const direction of [1, -1] as const) {
      for (const grade of [0, 2, 4, 8, 15]) {
        for (const throttle of [0.05, 0.3, 1]) {
          for (const make of [baseBoundary, maxBoundary]) {
            const b = make(throttle, direction);
            const st = { velocityMps: direction * b.speedMps, distanceM: 0 };
            const res = integrateLongitudinalWithBoundary(st, 0, grade, DT, b);
            if (res.outcome !== 'sliding') continue;
            expect(Math.sign(res.wheelTorqueNm)).toBe(direction);
            expect(Math.abs(res.wheelTorqueNm)).toBeLessThanOrEqual(Math.abs(b.insideWheelTorqueNm));
          }
        }
      }
    }
  });

  it('correctness: work over the sub-intervals equals ΔKE in crossing steps (round-off only)', () => {
    const cases: [number, number, number, TractiveBoundary][] = [
      [V_BASE_MPS - 0.05, wheel(400, 1), 0, baseBoundary(1, 1)], // slide
      [-V_BASE_MPS + 0.01, wheel(400, -1), 15, baseBoundary(1, -1)], // transversal out
      [V_BASE_MPS + 0.002, 0, 0, baseBoundary(0.02, 1)], // transversal in
    ];
    for (const [v0, torque, grade, b] of cases) {
      const st = { velocityMps: v0, distanceM: 0 };
      const res = integrateLongitudinalWithBoundary(st, torque, grade, DT, b);
      const dKE = 0.5 * m * (st.velocityMps ** 2 - v0 ** 2);
      expect(Math.abs(res.tractiveWorkJ + res.roadWorkJ - dKE)).toBeLessThan(1e-9);
    }
  });

  it('correctness: no jump, no crossing, zero dt or zero acceleration → exactly integrateLongitudinal', () => {
    const noJump: TractiveBoundary = { speedMps: V_BASE_MPS, insideWheelTorqueNm: 0, outsideWheelTorqueNm: 0 };
    const cases: [number, number, number, number, TractiveBoundary][] = [
      [V_BASE_MPS - 0.01, 0, 0, DT, noJump], // coast through v_b, throttle 0
      [10, wheel(400, 1), 0, DT, baseBoundary(1, 1)], // far from the cliff
      [V_BASE_MPS - 0.05, wheel(400, 1), 0, 0, baseBoundary(1, 1)], // dt = 0
      [0, 0, 0, DT, baseBoundary(1, 1)], // standstill, a = 0
      [V_BASE_MPS - 0.05, wheel(400, 1), 0, Number.NaN, baseBoundary(1, 1)], // invalid dt
    ];
    for (const [v0, torque, grade, dt, b] of cases) {
      const a = { velocityMps: v0, distanceM: 3 };
      const res = integrateLongitudinalWithBoundary(a, torque, grade, dt, b);
      const ref = { velocityMps: v0, distanceM: 3 };
      integrateLongitudinal(ref, computeLongitudinalForces(torque, v0, grade).accelerationMps2, dt);
      expect(res.outcome).toBe('none');
      expect(Object.is(a.velocityMps, ref.velocityMps)).toBe(true);
      expect(Object.is(a.distanceM, ref.distanceM)).toBe(true);
    }
  });

  it('correctness: a step ending exactly on v_b is not an event; the next step classifies it', () => {
    // Choose dt so that v0 + a0·dt lands on v_b exactly is impractical; instead
    // check the strict inequality directly: starting on v_b is never a crossing.
    const st = { velocityMps: V_BASE_MPS, distanceM: 0 };
    const res = integrateLongitudinalWithBoundary(st, wheel(400, 1), 0, DT, baseBoundary(1, 1));
    expect(res.crossingTimeS).toBe(0);
    expect(res.outcome).toBe('sliding');
  });

  it('correctness: non-finite inputs give finite outputs and no hold', () => {
    const st = { velocityMps: Number.NaN, distanceM: 0 };
    const res = integrateLongitudinalWithBoundary(st, Number.NaN, Number.NaN, DT, baseBoundary(1, 1));
    expect(Number.isFinite(st.velocityMps)).toBe(true);
    expect(Number.isFinite(st.distanceM)).toBe(true);
    expect(res.outcome).not.toBe('sliding');
  });
});
