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
  FIXED_DT,
  createEvDrivetrainState,
  stepEvDrivetrain,
  EV_BASE_RPM,
  EV_DRIVETRAIN_EFFICIENCY,
  EV_MAX_RPM,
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
  ledgerResidualJ,
  ledgerWorkMagnitudeJ,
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

  // Correctness: these failed at 08ddbee (the chatter; see the reproduction commit).
  it('correctness: base cliff (field weakening off) holds v_b with no chatter at 30/60/120 Hz', () => {
    for (const dt of [1 / 30, 1 / 60, 1 / 120]) {
      const m = measureChatter(BASE_CLIFF, dt, 20, 10);
      expect(m.rpmPeakToPeak, `dt ${dt}`).toBe(0);
      expect(m.flipsPerS, `dt ${dt}`).toBe(0);
    }
  });

  it('correctness: max cliff (field weakening on) holds v_b with no chatter at 30/60/120 Hz', () => {
    for (const dt of [1 / 30, 1 / 60, 1 / 120]) {
      const m = measureChatter(MAX_CLIFF, dt, 100, 60);
      expect(m.rpmPeakToPeak, `dt ${dt}`).toBe(0);
      expect(m.flipsPerS, `dt ${dt}`).toBe(0);
    }
  });

  it('correctness: reverse on flat ground mirrors the base cliff at −v_b', () => {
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

  it('correctness: at −v_b the wheels drive the motor, so the side is judged with the torque ÷ 0.95 (#137)', () => {
    // D, 15 %: 0.185 · 3,600 / 0.32 = 2,081.25 N before the gears. The road pulls back with
    // 2,401.1127 − 192.0890 − 110.7363 = 2,098.2874 N. × 0.95 would lose to it, ÷ 0.95 = 2,190.79 N wins.
    const boundary = { speedMps: V_BASE_MPS, insideWheelTorqueNm: wheel(0.185 * 400, 1), outsideWheelTorqueNm: 0 };
    const state = { velocityMps: -V_BASE_MPS, distanceM: 0 };
    const gears = { efficiency: 0.95, gearedMassKg: 0 };
    const res = integrateLongitudinalWithBoundary(state, boundary.insideWheelTorqueNm, 15, DT, boundary, VEHICLE_PARAMS, undefined, undefined, undefined, m, gears);
    expect(res.side).toBe('inside');
    expect((state.velocityMps + V_BASE_MPS) / DT).toBeCloseTo((2_190.7895 - 2_098.2874) / m, 5);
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
      [V_BASE_MPS + 0.002, 0, 0, DT, noJump], // coast inward through v_b, throttle 0 (crosses: a ≈ −0.185 m/s²)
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
    // Find a start speed whose Euler end lands on v_b exactly in floating point.
    const torque = wheel(400, 1);
    const a0 = computeLongitudinalForces(torque, V_BASE_MPS - 0.01, 0).accelerationMps2;
    let v0 = Number.NaN;
    let dt = Number.NaN;
    for (let k = 1; k < 2_000 && Number.isNaN(v0); k += 1) {
      const start = V_BASE_MPS - k * 1e-5;
      const a = computeLongitudinalForces(torque, start, 0).accelerationMps2;
      const h = (V_BASE_MPS - start) / a;
      if (start + a * h === V_BASE_MPS) {
        v0 = start;
        dt = h;
      }
    }
    expect(Number.isNaN(v0), `a0 ≈ ${a0}`).toBe(false);
    const st = { velocityMps: v0, distanceM: 0 };
    const first = integrateLongitudinalWithBoundary(st, torque, 0, dt, baseBoundary(1, 1));
    expect(first.outcome).toBe('none'); // strict sign change: landing on v_b is no crossing
    expect(st.velocityMps).toBe(V_BASE_MPS);
    const second = integrateLongitudinalWithBoundary(st, 0, 0, DT, baseBoundary(1, 1));
    expect(second.outcome).toBe('sliding');
    expect(second.crossingTimeS).toBe(0);
  });

  it('correctness: t_c always lies in [0, dt] (property sweep over crossing steps)', () => {
    // The clamp only absorbs rounding; this sweep checks the bound wherever a crossing occurs.
    let crossings = 0;
    for (let i = 1; i <= 400; i += 1) {
      for (const dt of [1 / 30, 1 / 60, 1 / 120]) {
        const st = { velocityMps: V_BASE_MPS - i * 1e-4, distanceM: 0 };
        const res = integrateLongitudinalWithBoundary(st, wheel(400, 1), 0, dt, baseBoundary(1, 1));
        if (res.outcome === 'none') continue;
        crossings += 1;
        expect(res.crossingTimeS).toBeGreaterThanOrEqual(0);
        expect(res.crossingTimeS).toBeLessThanOrEqual(dt);
      }
    }
    expect(crossings).toBeGreaterThan(100);
  });

  it('correctness: non-finite inputs give finite outputs and no hold', () => {
    const st = { velocityMps: Number.NaN, distanceM: 0 };
    const res = integrateLongitudinalWithBoundary(st, Number.NaN, Number.NaN, DT, baseBoundary(1, 1));
    expect(Number.isFinite(st.velocityMps)).toBe(true);
    expect(Number.isFinite(st.distanceM)).toBe(true);
    expect(res.outcome).not.toBe('sliding');
  });
});

// ---------------------------------------------------------------------------
// Store wiring
// ---------------------------------------------------------------------------

function storeAt(controls: Partial<SimulationControls>) {
  const store = createSimulationStore({ initialControls: controls });
  return { store, ev: store.getMutableState().ev };
}
const steps = (store: ReturnType<typeof createSimulationStore>, n: number): void => {
  for (let i = 0; i < n; i += 1) store.step();
};

describe('B3: the store holds the EV at its torque cliff', () => {
  it('correctness: base cliff — held at exactly v_b, motor reads 4,500 rpm and the equilibrium torque', () => {
    const { store, ev } = storeAt(BASE_CLIFF);
    steps(store, 20 * 60);
    expect(ev.velocityMps).toBe(evBoundarySpeedMps(EV_BASE_RPM));
    expect(ev.isBoundaryHeld).toBe(true);
    expect(ev.motorRpm).toBe(EV_BASE_RPM);
    expect(ev.accelerationMps2).toBe(0);
    const tauEq = (-road(V_BASE_MPS, 0) * r) / (9 * 0.95);
    expect(Math.abs(ev.motorTorqueNm - tauEq) / tauEq).toBeLessThan(1e-9);
    // §6 telemetry invariants while held.
    expect(ev.motorTorqueNm).toBeLessThanOrEqual(ev.requestedTorqueNm);
    expect(ev.requestedTorqueNm).toBeLessThanOrEqual(ev.availableTorqueNm);
    expect(Math.abs(ev.wheelTorqueNm - wheel(ev.motorTorqueNm, 1))).toBeLessThan(1e-9);
    expect(Math.abs(ev.forces.tractiveN * r - ev.wheelTorqueNm)).toBeLessThan(1e-9);
    expect(ev.em.torqueNm).toBe(ev.motorTorqueNm);
    expect(ev.em.backEmfV).toBe(800);
  });

  it('correctness: max cliff — held at exactly 241.2743 km/h with field weakening on', () => {
    const { store, ev } = storeAt(MAX_CLIFF);
    steps(store, 100 * 60);
    expect(ev.velocityMps).toBe(evBoundarySpeedMps(EV_MAX_RPM));
    expect(ev.velocityMps * 3.6).toBeCloseTo(241.2743, 4);
    expect(ev.isBoundaryHeld).toBe(true);
    expect(ev.em.isFieldWeakeningActive).toBe(true);
    expect(ev.em.backEmfV).toBe(800);
  });

  it('correctness: the held speed is the same at 30, 60 and 120 Hz (timestep spread 0)', () => {
    for (const [controls, totalS, rpm] of [[BASE_CLIFF, 20, EV_BASE_RPM], [MAX_CLIFF, 100, EV_MAX_RPM]] as const) {
      for (const dt of [1 / 30, 1 / 60, 1 / 120]) {
        const { store, ev } = storeAt(controls);
        for (let i = 0; i < Math.round(totalS / dt); i += 1) store.step(dt);
        expect(ev.velocityMps, `dt ${dt}`).toBe(evBoundarySpeedMps(rpm));
      }
    }
  });

  it('correctness: runs that never reach a cliff are bit-identical to the plain Euler step', () => {
    // Reference: the same drivetrain + force model integrated with integrateLongitudinal only.
    for (const controls of [
      { throttle: 0.02, fieldWeakening: false },
      { throttle: 1, fieldWeakening: true },
      { throttle: 0.3, fieldWeakening: true, gradePercent: 6 },
    ]) {
      const { store, ev } = storeAt(controls);
      const ref = { velocityMps: 0, distanceM: 0 };
      const refDrive = createEvDrivetrainState();
      const input = { throttle: controls.throttle, fieldWeakening: controls.fieldWeakening, gearSelector: 'D' as const };
      for (let i = 0; i < 14 * 60; i += 1) {
        store.step();
        const torque = stepEvDrivetrain(refDrive, { ...input, velocityMps: ref.velocityMps });
        integrateLongitudinal(ref, computeLongitudinalForces(torque, ref.velocityMps, controls.gradePercent ?? 0).accelerationMps2, FIXED_DT);
        expect(ev.isBoundaryHeld).toBe(false);
      }
      expect(Object.is(ev.velocityMps, ref.velocityMps)).toBe(true);
      expect(Object.is(ev.distanceM, ref.distanceM)).toBe(true);
    }
  });

  it('correctness: max cliff, partial throttle — 0.8 holds at v_b, 0.7 (below u* = 0.736) never does and is bit-identical to plain Euler', () => {
    const held = storeAt({ throttle: 0.8, fieldWeakening: true });
    steps(held.store, 200 * 60);
    expect(held.ev.velocityMps).toBe(evBoundarySpeedMps(EV_MAX_RPM));
    const tauEq = (-road(V_MAX_MPS, 0) * r) / (9 * 0.95);
    expect(Math.abs(held.ev.motorTorqueNm - tauEq) / tauEq).toBeLessThan(1e-9);
    const free = storeAt({ throttle: 0.7, fieldWeakening: true });
    const ref = { velocityMps: 0, distanceM: 0 };
    const refDrive = createEvDrivetrainState();
    for (let i = 0; i < 200 * 60; i += 1) {
      free.store.step();
      const torque = stepEvDrivetrain(refDrive, { throttle: 0.7, fieldWeakening: true, gearSelector: 'D', velocityMps: ref.velocityMps });
      integrateLongitudinal(ref, computeLongitudinalForces(torque, ref.velocityMps, 0).accelerationMps2, FIXED_DT);
    }
    expect(free.ev.isBoundaryHeld).toBe(false);
    expect(Object.is(free.ev.velocityMps, ref.velocityMps)).toBe(true);
    expect(free.ev.velocityMps).toBeLessThan(V_MAX_MPS);
  });

  it('correctness: a throttle-0 coast from above the cliff through v_b is bit-identical to plain Euler', () => {
    const { store, ev } = storeAt({ throttle: 0, fieldWeakening: false });
    store.setVehicleSpeed(25);
    const ref = { velocityMps: 25, distanceM: 0 };
    for (let i = 0; i < 60 * 60; i += 1) {
      store.step();
      integrateLongitudinal(ref, computeLongitudinalForces(0, ref.velocityMps, 0).accelerationMps2, FIXED_DT);
    }
    expect(ev.velocityMps).toBeLessThan(V_BASE_MPS); // it did coast through the cliff
    expect(Object.is(ev.velocityMps, ref.velocityMps)).toBe(true);
    expect(Object.is(ev.distanceM, ref.distanceM)).toBe(true);
  });

  it('correctness: max cliff — a 5 % grade releases the hold (threshold ≈ 4.37 %)', () => {
    const { store, ev } = storeAt(MAX_CLIFF);
    steps(store, 100 * 60);
    expect(ev.isBoundaryHeld).toBe(true);
    store.setGrade(5);
    store.step();
    expect(ev.isBoundaryHeld).toBe(false);
    expect(ev.velocityMps).toBeLessThan(V_MAX_MPS);
  });

  it('correctness: approach from outside at full throttle decelerates to v_b and is held', () => {
    const { store, ev } = storeAt(BASE_CLIFF);
    store.setVehicleSpeed(25);
    steps(store, 120 * 60);
    expect(ev.velocityMps).toBe(V_BASE_EXACT());
    expect(ev.isBoundaryHeld).toBe(true);
  });

  it('correctness: starting exactly on v_b is held from the first step when the conditions hold', () => {
    const { store, ev } = storeAt(BASE_CLIFF);
    store.setVehicleSpeed(V_BASE_EXACT());
    store.step();
    expect(ev.isBoundaryHeld).toBe(true);
    expect(ev.velocityMps).toBe(V_BASE_EXACT());
  });

  it('correctness: no latch — releasing the throttle, toggling field weakening or selecting N leaves the cliff next step', () => {
    const coastDecel = (-road(V_BASE_MPS, 0)) / m; // positive magnitude
    for (const change of ['throttle', 'fw', 'neutral'] as const) {
      const { store, ev } = storeAt(BASE_CLIFF);
      steps(store, 20 * 60);
      expect(ev.isBoundaryHeld).toBe(true);
      if (change === 'throttle') store.setThrottle(0);
      if (change === 'fw') store.setFieldWeakening(true);
      if (change === 'neutral') store.setGearSelector('N');
      store.step();
      expect(ev.isBoundaryHeld, change).toBe(false);
      if (change === 'fw') {
        expect(ev.velocityMps).toBeGreaterThan(V_BASE_MPS); // full torque again: accelerates
      } else {
        expect(ev.velocityMps).toBeLessThan(V_BASE_MPS);
      }
      if (change === 'throttle' || change === 'neutral') {
        expect(Math.abs(ev.accelerationMps2 + coastDecel)).toBeLessThan(1e-9);
      }
    }
  });

  it('correctness: toggling field weakening off mid-run recomputes v_b and slides at the new cliff', () => {
    const { store, ev } = storeAt({ throttle: 1, fieldWeakening: true });
    steps(store, 30 * 60); // well above 60 km/h
    store.setFieldWeakening(false);
    store.setThrottle(1);
    steps(store, 170 * 60);
    expect(ev.velocityMps).toBe(V_BASE_EXACT());
    expect(ev.isBoundaryHeld).toBe(true);
  });

  it('correctness: deterministic — two runs give bit-identical EV state', () => {
    const a = storeAt(BASE_CLIFF);
    const b = storeAt(BASE_CLIFF);
    for (let i = 0; i < 1_500; i += 1) {
      a.store.step();
      b.store.step();
      if (i === 700) {
        a.store.setGrade(8);
        b.store.setGrade(8);
      }
    }
    expect(Object.is(a.ev.velocityMps, b.ev.velocityMps)).toBe(true);
    expect(Object.is(a.ev.distanceM, b.ev.distanceM)).toBe(true);
    expect(Object.is(a.ev.motorTorqueNm, b.ev.motorTorqueNm)).toBe(true);
  });

  it('correctness: a transversal step reports end-of-step rpm with the destination torque', () => {
    const { store, ev } = storeAt({ ...BASE_CLIFF, gearSelector: 'R', gradePercent: 15 });
    store.setVehicleSpeed(-1);
    let seen = false;
    for (let i = 0; i < 12 * 60; i += 1) {
      const before = ev.velocityMps;
      store.step();
      if (before > -V_BASE_MPS && ev.velocityMps < -V_BASE_MPS) {
        seen = true;
        expect(Math.abs(ev.motorRpm)).toBeGreaterThan(EV_BASE_RPM);
        expect(ev.motorTorqueNm).toBe(0);
        expect(ev.availableTorqueNm).toBe(0);
      }
    }
    expect(seen).toBe(true);
  });

  it('correctness: the ICE is untouched by the EV boundary step (quarter-mile baselines still pass separately)', () => {
    const { store } = storeAt(BASE_CLIFF);
    steps(store, 20 * 60);
    expect(store.getMutableState().ice.velocityMps).toBeGreaterThan(V_BASE_MPS);
  });
});

function V_BASE_EXACT(): number {
  return evBoundarySpeedMps(EV_BASE_RPM);
}

// ---------------------------------------------------------------------------
// Convergence against an independent reference (design §4c)
// ---------------------------------------------------------------------------

interface RefCase {
  fw: boolean;
  throttle: number;
  dir: 1 | -1;
  grade: number;
  v0: number;
  totalS: number;
  /** Throttle set to 0 at this time (s), if given. */
  releaseAtS?: number;
}

/**
 * Reference: classical RK4 at a fine step with bisection event location and
 * the same Filippov rule, written from the hand constants only (no production
 * import). Its step h and h/2 are compared as a self-check.
 */
function reference(c: RefCase, h: number): { v: number; x: number } {
  const G = 9;
  const eta = 0.95;
  const rpmOf = (v: number): number => ((v / 0.32) * G * 60) / (2 * Math.PI);
  const nStar = c.fw ? 18_000 : 4_500;
  const vb = (nStar * 2 * Math.PI * 0.32) / (60 * G);
  const pBase = 400 * 4_500 * ((2 * Math.PI) / 60);
  const env = (rpm: number): number => {
    const s = Math.abs(rpm);
    if (s <= 4_500) return 400;
    if (!c.fw || s > 18_000) return 0;
    return pBase / ((s * 2 * Math.PI) / 60);
  };
  let u = c.throttle;
  const force = (v: number, side: 'in' | 'out'): number =>
    side === 'out' ? 0 : (c.dir * u * env(Math.min(Math.abs(rpmOf(v)), nStar)) * G * eta) / 0.32;
  const acc = (v: number, side: 'in' | 'out'): number => {
    const f = force(v, side);
    if (v !== 0) return (f + road(v, c.grade)) / m;
    // At rest, rolling resistance is static friction: it cancels the applied force up to its limit.
    const th = Math.atan(c.grade / 100);
    const applied = f - m * g * Math.sin(th);
    return (applied - Math.sign(applied) * Math.min(Math.abs(applied), 0.012 * m * g * Math.cos(th))) / m;
  };
  const rule = (b: number): 'slide' | 'in' | 'out' => {
    const s = Math.sign(b);
    const fin = (force(b, 'in') + road(b, c.grade)) / m;
    const fout = road(b, c.grade) / m;
    if (s * fin >= 0 && s * fout <= 0 && force(b, 'in') !== 0) return 'slide';
    if (s * fin < 0 && s * fout > 0) return 'in';
    return s * fout > 0 ? 'out' : 'in';
  };
  const rk4 = (v: number, side: 'in' | 'out', dt: number): [number, number] => {
    const k1 = acc(v, side);
    const k2 = acc(v + (dt / 2) * k1, side);
    const k3 = acc(v + (dt / 2) * k2, side);
    const k4 = acc(v + dt * k3, side);
    const vn = v + (dt / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    const dx = (dt / 6) * (v + 2 * (v + (dt / 2) * k1) + 2 * (v + (dt / 2) * k2) + (v + dt * k3));
    return [vn, dx];
  };
  let v = c.v0;
  let x = 0;
  let held: number | null = null;
  const n = Math.round(c.totalS / h);
  for (let i = 0; i < n; i += 1) {
    if (c.releaseAtS !== undefined && i * h >= c.releaseAtS - 1e-12) u = 0;
    if (held !== null) {
      const k = u === 0 ? 'in' : rule(held);
      if (k === 'slide') {
        x += held * h;
        continue;
      }
      held = null;
      const [vn, dx] = rk4(v, k, h);
      v = vn;
      x += dx;
      continue;
    }
    const side = Math.abs(v) <= vb ? 'in' : 'out';
    const [vn, dx] = rk4(v, side, h);
    const crossed = (v - vb) * (vn - vb) < 0 ? vb : (v + vb) * (vn + vb) < 0 ? -vb : null;
    if (crossed === null || u === 0) {
      v = vn;
      x += dx;
      continue;
    }
    let lo = 0;
    let hi = h;
    for (let j = 0; j < 80; j += 1) {
      const mid = (lo + hi) / 2;
      if ((v - crossed) * (rk4(v, side, mid)[0] - crossed) > 0) lo = mid;
      else hi = mid;
    }
    x += rk4(v, side, hi)[1];
    const k = rule(crossed);
    if (k === 'slide') {
      held = crossed;
      v = crossed;
      x += crossed * (h - hi);
    } else {
      const [v2, dx2] = rk4(crossed, k, h - hi);
      v = v2;
      x += dx2;
    }
  }
  return { v, x };
}

function runStore(c: RefCase, dt: number): { v: number; x: number } {
  const store = createSimulationStore({
    initialControls: { throttle: c.throttle, fieldWeakening: c.fw, gradePercent: c.grade, gearSelector: c.dir > 0 ? 'D' : 'R' },
  });
  store.setVehicleSpeed(c.v0);
  const { ev } = store.getMutableState();
  const n = Math.round(c.totalS / dt);
  for (let i = 0; i < n; i += 1) {
    if (c.releaseAtS !== undefined && i * dt >= c.releaseAtS - 1e-12) store.setThrottle(0);
    store.step(dt);
  }
  return { v: ev.velocityMps, x: ev.distanceM };
}

describe('B3: first-order convergence restored at 30/60/120/240 Hz (event error O(dt²), global O(dt))', () => {
  const cases: [string, RefCase][] = [
    ['S4 R, 15 % downhill in travel direction, transversal outward', { fw: false, throttle: 1, dir: -1, grade: 15, v0: -1, totalS: 12 }],
    ['S10 throttle released at 10 s, departure inward', { fw: false, throttle: 1, dir: 1, grade: 0, v0: 0, totalS: 20, releaseAtS: 10 }],
    ['R at the 18,000 rpm cliff, held', { fw: true, throttle: 1, dir: -1, grade: 0, v0: -60, totalS: 60 }],
    ['S12-equivalent: approach from outside at throttle 0.02, transversal inward', { fw: false, throttle: 0.02, dir: 1, grade: 0, v0: 25, totalS: 20 }],
    ['S1 base cliff, held (distance ratio)', { fw: false, throttle: 1, dir: 1, grade: 0, v0: 0, totalS: 20 }],
  ];
  // Not reachable in the store: an outward crossing in D needs a downhill road,
  // and gradePercent is clamped to 0–15 % uphill (for forward travel). The R
  // case S4 is its mirror image and exercises the same branch of the split.
  // S12 in the design used a 90 % grade; with the 15 % clamp the inward
  // transversal is reached instead by a throttle below u* = 0.0285.

  it.each(cases)('correctness: %s — error ratios in [1.9, 2.1] or exactly 0', (_name, c) => {
    const ref = reference(c, 1 / 4_000);
    const half = reference(c, 1 / 8_000);
    // Reference self-check: halving its step moves it far less than any tested error
    // (the smallest tested |dx| is ~1.8e-5 m, the smallest non-zero |dv| ~2.7e-5 m/s).
    expect(Math.abs(ref.v - half.v)).toBeLessThan(1e-9);
    expect(Math.abs(ref.x - half.x)).toBeLessThan(1e-7);
    const errs = [1 / 30, 1 / 60, 1 / 120, 1 / 240].map((dt) => {
      const s = runStore(c, dt);
      return { dv: Math.abs(s.v - ref.v), dx: Math.abs(s.x - ref.x) };
    });
    for (let i = 0; i + 1 < errs.length; i += 1) {
      const a = errs[i]!;
      const b = errs[i + 1]!;
      if (a.dv < 1e-9 && b.dv < 1e-9) {
        // Held at v_b at both step sizes: velocity error is exactly the reference's own.
      } else {
        const rv = a.dv / b.dv;
        expect(rv, `dv ratio ${i}`).toBeGreaterThanOrEqual(1.9);
        expect(rv, `dv ratio ${i}`).toBeLessThanOrEqual(2.1);
      }
      const rx = a.dx / b.dx;
      expect(rx, `dx ratio ${i}`).toBeGreaterThanOrEqual(1.9);
      expect(rx, `dx ratio ${i}`).toBeLessThanOrEqual(2.1);
    }
  });

  it('correctness: work–energy ledger closes over 60 s at the base cliff (held) and in a transversal run', () => {
    for (const [torqueGrade, dir, v0] of [[0, 1, 0], [15, -1, -1]] as const) {
      const st = { velocityMps: v0, distanceM: 0 };
      const drive = createEvDrivetrainState();
      const input = { throttle: 1, fieldWeakening: false, gearSelector: dir > 0 ? ('D' as const) : ('R' as const) };
      let work = 0;
      const ke0 = 0.5 * m * v0 * v0;
      for (let i = 0; i < 60 * 60; i += 1) {
        const torque = stepEvDrivetrain(drive, { ...input, velocityMps: st.velocityMps });
        const b = dir > 0 ? baseBoundary(1, 1) : baseBoundary(1, -1);
        const res = integrateLongitudinalWithBoundary(st, torque, torqueGrade, DT, b);
        work += res.tractiveWorkJ + res.roadWorkJ;
      }
      const dKE = 0.5 * m * st.velocityMps * st.velocityMps - ke0;
      expect(Math.abs(work - dKE), `grade ${torqueGrade}`).toBeLessThan(1e-6);
    }
  });
});

/**
 * #137, approved as a separate correction: the integrator stops a car whose speed
 * changes sign, because on the other side of 0 rolling resistance and the gear loss
 * act the other way. The cliff's split step skipped that stop. A car light enough to
 * turn round within one step then kept the old force through 0, and gained energy.
 */
describe('#137: a car that turns round in the step of a cliff stops at 0', () => {
  /** Rolls back past the cliff with closed throttle, then coasts on the flat to just outside −v_b. */
  function justOutside(massKg: number) {
    const store = createSimulationStore({
      initialControls: { throttle: 0, fieldWeakening: false, gradePercent: 15 },
      params: { vehicle: { massKg, dragCoefficient: 0.01 } },
    });
    const { ev } = store.getMutableState();
    for (let i = 0; i < 60_000 && ev.velocityMps > -17; i += 1) store.step(1 / 960);
    store.setGrade(0);
    for (let i = 0; i < 60_000 && ev.velocityMps < -V_BASE_MPS - 1e-3; i += 1) store.step(1 / 960);
    expect(ev.velocityMps).toBeLessThan(-V_BASE_MPS);
    expect(ev.velocityMps).toBeGreaterThan(-V_BASE_MPS - 2e-3);
    return store;
  }

  it.each([10, 40, 60])('%i kg, full throttle from just outside −4,500 rpm, one step of 0.1 s: at most 0, and no energy gained', (massKg) => {
    const store = justOutside(massKg);
    const { ev } = store.getMutableState();
    const ledger = store.getEnergyLedger().ev;
    const [energy, x0] = [ledger.kineticEnergyJ, ev.distanceM];
    store.setThrottle(1);
    store.step(0.1);
    expect(ev.velocityMps).toBeLessThanOrEqual(0);
    expect(ev.distanceM).toBeLessThan(x0);
    expect(ledger.kineticEnergyJ).toBeLessThan(energy);
    expect(Math.abs(ledgerResidualJ(ledger))).toBeLessThan(1e-6);
  });

  it.each([
    ['10 kg, −1 m/s, D', 10, 9.81, -1, 'D' as const, 0],
    ['1,000 kg under gravity of 1,100 m/s², +0.3 m/s, R, 15 %', 1_000, 1_100, 0.3, 'R' as const, 15],
  ])('%s: it stops at 0 instead of crossing the cliff on the other side', (_, massKg, gravityMps2, v, gearSelector, gradePercent) => {
    const store = createSimulationStore({
      initialControls: { gearSelector: 'N', throttle: 0, fieldWeakening: false, gradePercent },
      params: { vehicle: { massKg, gravityMps2 } },
    });
    store.setVehicleSpeed(v);
    store.setGearSelector(gearSelector);
    store.setThrottle(1);
    store.step(0.1);
    expect(store.getMutableState().ev.velocityMps).toBe(0);
    expect(Math.abs(ledgerResidualJ(store.getEnergyLedger().ev))).toBeLessThan(1e-6);
  });

  // The ends of the range that `resolveSimParams` accepts: 1e-6 kg to 1e6 kg.
  it.each([1e-6, 1e-3, 1e6])('%d kg: up to the cliff and turned round beside it, the loss never falls and the books close', (massKg) => {
    for (const [v, gradePercent] of [[V_BASE_MPS - 1e-3, 0], [V_BASE_MPS + 1e-3, 15], [-1, 0], [-1, 15]] as const) {
      const store = createSimulationStore({
        initialControls: { gearSelector: 'N', throttle: 0, fieldWeakening: false, gradePercent },
        params: { vehicle: { massKg } },
      });
      store.setVehicleSpeed(v);
      store.setGearSelector('D');
      store.setThrottle(1);
      const { ev } = store.getMutableState();
      const ledger = store.getEnergyLedger().ev;
      let loss = ledger.drivelineLossJ;
      for (let i = 0; i < 100; i += 1) {
        store.step(0.1);
        expect(Number.isFinite(ev.velocityMps)).toBe(true);
        expect(ledger.drivelineLossJ).toBeGreaterThanOrEqual(loss);
        loss = ledger.drivelineLossJ;
      }
      expect(Math.abs(ledgerResidualJ(ledger))).toBeLessThanOrEqual(1e-9 * (1 + ledgerWorkMagnitudeJ(ledger)));
      if (massKg < 1 && v > 0) expect(ev.velocityMps).toBeCloseTo(V_BASE_MPS, 9); // held at the cliff
    }
  });

  it('a heavy car is not affected: 1,650 kg crosses −4,500 rpm in one step and keeps rolling back', () => {
    const store = justOutside(1_650);
    const { ev } = store.getMutableState();
    store.setThrottle(1);
    store.step(0.1);
    expect(ev.velocityMps).toBeGreaterThan(-V_BASE_MPS);
    expect(ev.velocityMps).toBeLessThan(-V_BASE_MPS + 1);
  });
});
