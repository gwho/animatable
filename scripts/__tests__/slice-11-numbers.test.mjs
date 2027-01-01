/**
 * Slice 11 (Cliffs, Shifts and Events): every number in the tutorial, lesson
 * and lab, reproduced against the production physics (contract R13.1). Run:
 *
 *   node --test scripts/__tests__/slice-11-numbers.test.mjs
 *
 * Production code is the only implementation (src/physics, loaded by
 * scripts/lib/physics-bundle.mjs). The "before B3" numbers come from the
 * historical fixture scripts/historical/before-b3-torque-cliff.json (R20.6),
 * regenerated from 0b0612e by `npm run verify:historical`. The lesson's hand
 * ports (between PORT-BEGIN and PORT-END in lesson 0011) are evaluated here
 * and compared with production on a grid (R16.3).
 *
 * `quoted(actual, expected, halfUnit)` checks a number to half of its last
 * quoted digit, so a later physics change that moves a quoted digit fails.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import { stepUntil } from '../lib/bounded-loop.mjs';
import { loadPhysics } from '../lib/physics-bundle.mjs';
import { buildCliffData, readBeforeFixture } from '../lib/slice-11-cliff-data.mjs';

const P = await loadPhysics();
const V = P.VEHICLE_PARAMS;

function quoted(actual, expected, halfUnit, label = '') {
  assert.ok(Math.abs(actual - expected) <= halfUnit, `${label} actual ${actual}, quoted ${expected} ± ${halfUnit}`);
}

const m = V.massKg;
const k = 0.5 * V.airDensityKgM3 * V.dragCoefficient * V.frontalAreaM2;
const rollingN = V.rollingResistanceCoefficient * m * V.gravityMps2;
const WHEEL_TORQUE_FULL = 400 * 9 * 0.95; // N·m at the wheel, D, throttle 1
const vb = P.evBoundarySpeedMps(4500);
const kmh = (v) => v * 3.6;
// The EV's gear loss (B11, ADR 0015), as the store passes it with its default parameters.
const GEARS = { efficiency: 0.95, gearedMassKg: 0 };

/**
 * Runs the store and, before each step, repeats the EV's boundary-aware step
 * on a copy with the production functions the store uses, to read the Filippov
 * outcome the store does not expose. The copy must land on the same speed as
 * the store (Object.is), so the outcome is the store's own.
 */
function outcomes(store, steps, h) {
  const st = store.getMutableState();
  const seen = [];
  for (let i = 0; i < steps; i += 1) {
    const c = store.getUiSnapshot().controls;
    const selector = st.ev.isDirectionInhibited ? 'N' : c.gearSelector;
    const input = { velocityMps: st.ev.velocityMps, throttle: c.throttle, fieldWeakening: c.fieldWeakening, gearSelector: selector };
    const torque = P.stepEvDrivetrain(structuredClone(st.ev), input);
    const boundary = P.getEvWheelBoundary(input);
    const copy = { velocityMps: st.ev.velocityMps, distanceM: st.ev.distanceM };
    const v0 = st.ev.velocityMps;
    const res = P.integrateLongitudinalWithBoundary(copy, torque, c.gradePercent, h, boundary, store.getParams().vehicle, undefined, undefined, undefined, m, GEARS);
    store.step(h);
    assert.ok(Object.is(copy.velocityMps, st.ev.velocityMps), `step ${i}: the copy must match the store`);
    if (res.outcome !== 'none') seen.push({ step: i + 1, outcome: res.outcome, side: res.side, tc: res.crossingTimeS, v0, v1: st.ev.velocityMps });
  }
  return seen;
}

describe('Slice 11: retyped constants match the code', () => {
  it('m = 1,650 kg, ½ρC_dA = 0.39445 kg/m, rolling 194.238 N, full wheel torque 3,420 N·m (10,687.5 N)', () => {
    assert.equal(m, 1650);
    quoted(k, 0.39445, 5e-9);
    quoted(rollingN, 194.238, 5e-7);
    assert.equal(WHEEL_TORQUE_FULL / V.wheelRadiusM, 10687.5);
    const b = P.getEvWheelBoundary({ velocityMps: 0, throttle: 1, fieldWeakening: false, gearSelector: 'D' });
    assert.equal(b.insideWheelTorqueNm, WHEEL_TORQUE_FULL);
    assert.equal(b.outsideWheelTorqueNm, 0);
  });
  it('the cliff speed v_b = 4,500 rpm × 2π/60 ÷ 9 × 0.32 m = 16.755161 m/s = 60.3186 km/h', () => {
    quoted(vb, 16.755161, 5e-7);
    assert.equal(vb, (((4500 * 2 * Math.PI) / 60) / 9) * 0.32);
    quoted(kmh(vb), 60.3186, 5e-5);
  });
});

describe('Slice 11, worked example A: the sliding equilibrium (hand calculation)', () => {
  const aero = k * vb * vb;
  const road = aero + rollingN;
  it('at v_b the road load is 110.736 N of drag + 194.238 N rolling = 304.974 N', () => {
    quoted(aero, 110.736, 5e-4);
    quoted(road, 304.974, 5e-4);
    const f = P.computeLongitudinalForces(0, vb, 0, V);
    quoted(-f.netN, road, 1e-9);
  });
  it('equilibrium: 97.592 N·m at the wheel, 11.414 N·m at the motor (÷ 9 ÷ 0.95); the store shows the same', () => {
    quoted(road * 0.32, 97.592, 5e-4);
    quoted((road * 0.32) / (9 * 0.95), 11.414, 5e-4);
    const s = P.createSimulationStore({ initialControls: { throttle: 1, fieldWeakening: false } });
    for (let i = 0; i < 600; i += 1) s.step(1 / 60);
    const ev = s.getMutableState().ev;
    assert.equal(ev.velocityMps, vb);
    assert.equal(ev.isBoundaryHeld, true);
    quoted(ev.motorTorqueNm, (road * 0.32) / (9 * 0.95), 1e-9);
    quoted(ev.motorRpm, 4500, 1e-9);
  });
  it('the one-sided accelerations at v_b: inside +6.292 m/s² (400 N·m), outside −0.185 m/s² (0 N·m)', () => {
    quoted((10687.5 - road) / m, 6.292, 5e-4);
    quoted(-road / m, -0.185, 5e-4);
  });
});

describe('Slice 11, worked example B: the crossing step at 60 Hz (partially worked)', () => {
  const h = 1 / 60;
  const s = P.createSimulationStore({ initialControls: { throttle: 1, fieldWeakening: false } });
  const seen = outcomes(s, 200, h);
  const first = seen[0];
  const f0 = P.computeLongitudinalForces(WHEEL_TORQUE_FULL, first.v0, 0, V);
  const a0 = f0.accelerationMps2;
  const tc = (vb - first.v0) / a0;
  it('step 159 (t₀ = 2.633333 s) is the first event: it starts at v₀ = 16.688769 m/s and slides', () => {
    assert.equal(first.step, 159);
    quoted((first.step - 1) * h, 2.633333, 5e-7);
    quoted(first.v0, 16.688769, 5e-7);
    assert.equal(first.outcome, 'sliding');
    assert.equal(first.v1, vb);
  });
  it('forces at v₀: drag −109.860 N, a₀ = 6.292971 m/s²; Euler would end at 16.793651 m/s, past v_b', () => {
    quoted(f0.aeroN, -109.86, 5e-4);
    quoted(a0, 6.292971, 5e-7);
    quoted(first.v0 + a0 * h, 16.793651, 5e-7);
    assert.ok(first.v0 + a0 * h > vb);
  });
  it('t_c = (v_b − v₀)/a₀ = 10.5502 ms; Δx₁ = 0.176420 m; remainder 6.1164 ms at v_b: Δx₂ = 0.102482 m; step Δx = 0.278902 m', () => {
    quoted(tc * 1000, 10.5502, 5e-5);
    assert.equal(first.tc, tc);
    quoted(0.5 * (first.v0 + vb) * tc, 0.17642, 5e-7);
    quoted((h - tc) * 1000, 6.1164, 5e-5);
    quoted(vb * (h - tc), 0.102482, 5e-7);
    quoted(0.5 * (first.v0 + vb) * tc + vb * (h - tc), 0.278902, 5e-7);
  });
  it('every later step is a slide: 42 steps, 159 to 200', () => {
    assert.ok(seen.every((e) => e.outcome === 'sliding'));
    assert.equal(seen.length, 200 - 158);
  });
});

describe('Slice 11: discrete event time vs the continuous model (exact in the scheme, first order in Δt)', () => {
  const A = 10687.5 - rollingN;
  const tTrue = (m / Math.sqrt(A * k)) * Math.atanh(vb * Math.sqrt(k / A));
  const crossing = (hz) => {
    const s = P.createSimulationStore({ initialControls: { throttle: 1, fieldWeakening: false } });
    const e = outcomes(s, 3 * hz, 1 / hz)[0];
    return (e.step - 1) / hz + e.tc;
  };
  const rates = [30, 60, 120, 240];
  const t = rates.map(crossing);
  it('the continuous model reaches v_b at t* = 2.6439715 s (closed form, tanh)', () => {
    quoted(tTrue, 2.6439715, 5e-8);
  });
  it('the scheme locates its own crossing at 2.6437964, 2.6438836, 2.6439274, 2.6439494 s at 30–240 Hz', () => {
    [2.6437964, 2.6438836, 2.6439274, 2.6439494].forEach((q, i) => quoted(t[i], q, 5e-8, `${rates[i]} Hz`));
  });
  it('errors −175.1, −88.0, −44.1, −22.1 µs: halving with Δt: ratios 1.991, 1.995, 1.998 (→ 2, first order)', () => {
    const e = t.map((x) => (x - tTrue) * 1e6);
    [-175.1, -88.0, -44.1, -22.1].forEach((q, i) => quoted(e[i], q, 0.05, `${rates[i]} Hz`));
    // Halving Δt halves the error: the ratio tends to 2 as Δt → 0 (first order).
    [1.991, 1.995, 1.998].forEach((q, i) => quoted(e[i] / e[i + 1], q, 5e-4, `ratio ${i}`));
  });
});

describe('Slice 11: every lesson scenario produces its intended classification (ADR 0008)', () => {
  const h = 1 / 60;
  it('attracting: full throttle from rest slides at +v_b (both sides push onto it)', () => {
    const s = P.createSimulationStore({ initialControls: { throttle: 1, fieldWeakening: false } });
    const seen = outcomes(s, 300, h);
    assert.deepEqual([seen[0].outcome, seen[0].side], ['sliding', 'equilibrium']);
  });
  it('transversal inward: from 20 m/s at throttle 0.02 the car coasts down through v_b at step 982', () => {
    const s = P.createSimulationStore({ initialControls: { throttle: 0.02, fieldWeakening: false } });
    s.setVehicleSpeed(20);
    const seen = outcomes(s, 1200, h);
    assert.equal(seen.length, 1);
    assert.deepEqual([seen[0].step, seen[0].outcome, seen[0].side], [982, 'transversal', 'inside']);
    assert.ok(seen[0].v1 < vb);
  });
  it('departure: releasing the throttle to 0.02 while held leaves v_b inward on the next step', () => {
    const s = P.createSimulationStore({ initialControls: { throttle: 1, fieldWeakening: false } });
    for (let i = 0; i < 600; i += 1) s.step(h);
    s.setThrottle(0.02);
    const seen = outcomes(s, 5, h);
    assert.deepEqual([seen[0].step, seen[0].outcome, seen[0].side], [1, 'departure', 'inside']);
    assert.equal(seen.length, 1);
  });
  it('transversal outward: in D at throttle 0.15 on a 15 % grade the car rolls back through −v_b at step 4,223 (B11; 2,926 before)', () => {
    const s = P.createSimulationStore({ initialControls: { throttle: 0.15, fieldWeakening: false, gradePercent: 15, gearSelector: 'D' } });
    const seen = outcomes(s, 4300, h);
    assert.equal(seen.length, 1);
    assert.deepEqual([seen[0].step, seen[0].outcome, seen[0].side], [4223, 'transversal', 'outside']);
    assert.ok(seen[0].v1 < -vb);
  });
  it('repelling: at −v_b in D, throttle 1, 15 % grade, both sides push away; the integrator picks inside (tie-break)', () => {
    const b = P.getEvWheelBoundary({ velocityMps: -vb, throttle: 1, fieldWeakening: false, gearSelector: 'D' });
    const road = P.computeLongitudinalForces(0, -vb, 15, V).netN;
    // The wheels drive the motor here, so the motor's 400 × 9 N·m resist as 3,600 / 0.95 (B11).
    const fIn = (3600 / 0.95 / 0.32 + road) / m;
    const fOut = (b.outsideWheelTorqueNm / 0.32 + road) / m;
    // s = −1: s·f_in < 0 (inside pushes inward) and s·f_out > 0 (outside pushes outward).
    assert.ok(-fIn < 0 && -fOut > 0);
    quoted(fIn, 5.905, 5e-4);
    quoted((b.insideWheelTorqueNm / 0.32 + road) / m, 5.206, 5e-4, 'before B11');
    quoted(fOut, -1.272, 5e-4);
    const copy = { velocityMps: -vb, distanceM: 0 };
    const res = P.integrateLongitudinalWithBoundary(copy, b.insideWheelTorqueNm, 15, h, b, V, undefined, undefined, undefined, V.massKg, GEARS);
    assert.deepEqual([res.outcome, res.side], ['departure', 'inside']);
    quoted((copy.velocityMps + vb) / h, 5.905, 5e-4, 'the integrator leaves v_b at f_in');
  });
  it('repelling: the lesson cannot teleport onto −v_b in D, because B2 latches neutral (no lesson scenario reaches it)', () => {
    const s = P.createSimulationStore({ initialControls: { throttle: 1, fieldWeakening: false, gradePercent: 15, gearSelector: 'D' } });
    s.setVehicleSpeed(-vb);
    assert.equal(s.getMutableState().ev.isDirectionInhibited, true);
    assert.equal(outcomes(s, 30, h).length, 0);
  });
});

describe('Slice 11: before B3 (historical fixture, 0b0612e) vs now', () => {
  const before = readBeforeFixture().results;
  const rates = [30, 60, 120, 240];
  it('before: the speed band over 15–20 s is 0.775, 0.381, 0.194, 0.097 km/h at 30–240 Hz (halving: numerical)', () => {
    const band = before.maxSpeed.byRate.map((mx, i) => kmh(mx - before.minSpeed.byRate[i]));
    [0.775, 0.381, 0.194, 0.097].forEach((q, i) => quoted(band[i], q, 5e-4, `${rates[i]} Hz`));
  });
  it('before: acceleration sign flips 2, 3.6, 6.8, 13.6 per second: the frequency follows the step rate', () => {
    assert.deepEqual(before.accelerationSignFlips.byRate, [2, 3.6, 6.8, 13.6]);
  });
  it('before: max 61.073 km/h at 30 Hz, and the mean sits 0.377, 0.187, 0.091, 0.046 km/h above v_b', () => {
    quoted(kmh(before.maxSpeed.byRate[0]), 61.073, 5e-4);
    const above = before.meanSpeed.byRate.map((v) => kmh(v - vb));
    [0.377, 0.187, 0.091, 0.046].forEach((q, i) => quoted(above[i], q, 5e-4, `${rates[i]} Hz`));
  });
  it('before: at 30 Hz the speed even dips to 60.298 km/h, below v_b', () => {
    quoted(kmh(before.minSpeed.byRate[0]), 60.298, 5e-4);
    assert.ok(before.minSpeed.byRate[0] < vb);
  });
  it('now: held at exactly v_b at every step of 15–20 s at every rate (band 0, no flips)', async () => {
    const data = await buildCliffData(P);
    assert.deepEqual(data.now.allHeld, [true, true, true, true]);
    for (const trace of data.now.trace) assert.ok(trace.every((v) => v === vb));
  });
});

describe('Slice 11: chatter vs physical oscillation (tutorial §1)', () => {
  // A quarter-car bounce, 400 kg on 40,000 N/m: a physical oscillation, f = √(k/m)/2π = 1.59 Hz.
  const flipsPerS = (hz) => {
    const mass = 400;
    const spring = 40000;
    let x = 0.05;
    let v = 0;
    let flips = 0;
    let last = 0;
    for (let i = 0; i < 5 * hz; i += 1) {
      const a = (-spring * x) / mass;
      v += a / hz; // semi-implicit Euler: keeps the amplitude bounded
      x += v / hz;
      if (last !== 0 && Math.sign(a) !== Math.sign(last)) flips += 1;
      last = a;
    }
    return flips / 5;
  };
  it('the bounce frequency is 1.59 Hz; its acceleration flips 3.2 times a second at 30, 60, 120 and 240 Hz alike', () => {
    quoted(Math.sqrt(40000 / 400) / (2 * Math.PI), 1.59, 0.005);
    for (const hz of [30, 60, 120, 240]) quoted(flipsPerS(hz), 3.2, 0.05, `${hz} Hz`);
  });
});

describe('Slice 11: the quarter mile and B9 in the event table', () => {
  it('quarter mile, EV, 60 Hz: the store interpolates x linearly (13.343745 s); the scheme crosses 400 m 1.12 µs later', () => {
    const s = P.createSimulationStore({ initialControls: { throttle: 1 } });
    const st = s.getMutableState();
    let t = 0;
    let scheme = null;
    const recordStep = () => {
      const x0 = st.ev.distanceM;
      const v0 = st.ev.velocityMps;
      s.step(1 / 60);
      if (st.ev.quarterMile !== null) {
        const a = (st.ev.velocityMps - v0) * 60;
        scheme = t + (-v0 + Math.sqrt(v0 * v0 + 2 * a * (400 - x0))) / a;
      }
      t += 1 / 60;
    };
    stepUntil(() => st.ev.quarterMile !== null, recordStep, {
      maxSteps: 60 * 60,
      what: 'EV 400 m record at 1/60 s (limit 60 s)',
      describe: () => `x ${st.ev.distanceM} m, v ${st.ev.velocityMps} m/s`,
    });
    quoted(st.ev.quarterMile.timeS, 13.343745, 5e-7);
    quoted((scheme - st.ev.quarterMile.timeS) * 1e6, 1.12, 0.005);
  });
  it('B9 onset at the step end: rpm recomputed from v* is 9.1e-13 below 6,200 in gears 2 and 4, so a check on the recomputed rpm would miss it (the drivetrain\'s own, until TD-25)', () => {
    const diff = [1, 2, 3, 4, 5].map((g) => P.wheelCoupledRpm(P.iceUpshiftSpeedMps(g), 1, P.getIceGearRatio(g) * P.ICE_FINAL_DRIVE) - P.ICE_UPSHIFT_RPM);
    assert.ok(diff[1] < 0 && diff[3] < 0, `gears 2, 4: ${diff}`);
    assert.ok(diff[0] >= 0 && diff[2] >= 0 && diff[4] >= 0, `gears 1, 3, 5: ${diff}`);
    quoted(-diff[1], 9.1e-13, 5e-15);
    quoted(-diff[3], 9.1e-13, 5e-15);
  });
  it('the ICE event loop is bounded at 4 events a step; a 0.3 s shift and a step of at most 0.1 s need at most 2', async () => {
    // MAX_ICE_EVENTS_PER_STEP is private: read it from the source the lesson cites.
    const src = await readFile(new URL('../../src/physics/simulationStore.ts', import.meta.url), 'utf8');
    assert.match(src, /^const MAX_ICE_EVENTS_PER_STEP = 4;$/m);
    // A shift lasts 0.3 s and the store never steps more than 0.1 s, so one step holds at most
    // one shift end and one new onset: 2 events, half the cap. The cap is a safeguard, not a budget.
    assert.equal(P.ICE_SHIFT_DURATION_S, 0.3);
    assert.equal(P.MAX_STEP_DT, 0.1);
    assert.ok(P.MAX_STEP_DT < P.ICE_SHIFT_DURATION_S);
    // A full-throttle ICE run at the longest step goes through several upshifts and every step returns.
    const s = P.createSimulationStore({ initialControls: { throttle: 1 } });
    let shifts = 0;
    let wasShifting = false;
    for (let i = 0; i < 200; i += 1) {
      s.step(P.MAX_STEP_DT);
      const now = s.getMutableState().ice.isShifting;
      if (now && !wasShifting) shifts += 1;
      wasShifting = now;
    }
    assert.ok(shifts >= 3, `shifts ${shifts}`);
  });
});

describe('Slice 11, check answers and the maths section', () => {
  const road = k * vb * vb + rollingN;
  it('Equation 1: the acceleration jumps by 10,687.5 / 1,650 = 6.477 m/s² at v_b; crossing both cliffs needs 2·v_b = 33.5 m/s', () => {
    quoted(10687.5 / m, 6.477, 5e-4);
    quoted(2 * vb, 33.5, 0.05);
  });
  it('Equation 2: A = 10,687.5 − 194.238 = 10,493.262 N', () => {
    quoted(10687.5 - rollingN, 10493.262, 5e-4);
  });
  it('L3: α = F_eq / F_full = 0.02854 (2.854 %); the held motor gives 11.414 / 400 = 2.9 % of its torque', () => {
    quoted(road / 10687.5, 0.02854, 5e-6);
    quoted((100 * road) / 10687.5, 2.854, 5e-4);
    quoted((100 * (road * 0.32)) / (9 * 0.95) / 400, 2.9, 0.05);
    // Filippov's convex combination gives the same α from the one-sided accelerations.
    const fIn = (10687.5 - road) / m;
    const fOut = -road / m;
    // Same quantity by two routes (about 0.0285): 1e-15 allows a few ulp of rounding in the divisions.
    quoted(-fOut / (fIn - fOut), road / 10687.5, 1e-15);
  });
  it('check 1.2 and 4.2: at throttle 0.02, f_in = −0.0553 m/s² at +v_b: transversal inward', () => {
    const b = P.getEvWheelBoundary({ velocityMps: vb, throttle: 0.02, fieldWeakening: false, gearSelector: 'D' });
    const roadN = P.computeLongitudinalForces(0, vb, 0, V).netN;
    const fIn = (b.insideWheelTorqueNm / 0.32 + roadN) / m;
    const fOut = (b.outsideWheelTorqueNm / 0.32 + roadN) / m;
    quoted(fIn, -0.0553, 5e-5);
    quoted(fOut, -0.185, 5e-4);
    assert.ok(fIn < 0 && fOut <= 0);
  });
  it('lesson §2 and check 2.4: one-sided accelerations for the four presets (m/s²)', () => {
    const f = (v, grade, throttle) => {
      const roadN = P.computeLongitudinalForces(0, v, grade, V).netN;
      // The wheels drive the motor while it pushes against the motion (B11): divide by η² = 0.95².
      const driveN = (throttle * WHEEL_TORQUE_FULL) / 0.32 / (v < 0 ? 0.95 ** 2 : 1);
      return [(driveN + roadN) / m, roadN / m];
    };
    // Full throttle up a 15 % grade, forwards: still attracting.
    const [a, b] = f(vb, 15, 1);
    quoted(a, 4.839, 5e-4);
    quoted(b, -1.639, 5e-4);
    // D at throttle 0.15 rolling back down 15 % at −v_b: s = −1, s·f_in ≥ 0 and s·f_out > 0, transversal outward.
    const [c, d] = f(-vb, 15, 0.15);
    quoted(c, -0.195, 5e-4);
    quoted(d, -1.272, 5e-4);
    assert.ok(-c >= 0 && -d > 0);
  });
  it('check 4.4: at 1/30 s from Example B\'s v₀ and a₀, t_c is still 10.5502 ms and the slide lasts 22.7831 ms', () => {
    const v0 = 16.68876860276806;
    const a0 = P.computeLongitudinalForces(WHEEL_TORQUE_FULL, v0, 0, V).accelerationMps2;
    const res = P.integrateLongitudinalWithBoundary({ velocityMps: v0, distanceM: 0 }, WHEEL_TORQUE_FULL, 0, 1 / 30, {
      speedMps: vb,
      insideWheelTorqueNm: WHEEL_TORQUE_FULL,
      outsideWheelTorqueNm: 0,
    });
    assert.equal(res.outcome, 'sliding');
    quoted(res.crossingTimeS * 1000, 10.5502, 5e-5);
    quoted((1 / 30 - (vb - v0) / a0) * 1000, 22.7831, 5e-5);
  });
});

describe('Slice 11, lab stage 1 and check 3: crossing steps at other rates', () => {
  const crossingStep = (hz) => {
    const s = P.createSimulationStore({ initialControls: { throttle: 1, fieldWeakening: false } });
    const e = outcomes(s, 3 * hz, 1 / hz)[0];
    const a0 = P.computeLongitudinalForces(WHEEL_TORQUE_FULL, e.v0, 0, V).accelerationMps2;
    return { step: e.step, t0: (e.step - 1) / hz, v0: e.v0, a0, tc: e.tc };
  };
  it('30 Hz: step 80 starts at the same instant as 60 Hz step 159 (2.633333 s), at 16.689317 m/s; t_c = 10.4631 ms', () => {
    const c = crossingStep(30);
    assert.equal(c.step, 80);
    quoted(c.t0, 2.633333, 5e-7);
    quoted(c.v0, 16.689317, 5e-7);
    quoted(c.a0, 6.292966, 5e-7);
    quoted(c.tc * 1000, 10.4631, 5e-5);
    // The 30 Hz run arrives 0.55 mm/s faster than the 60 Hz run at the same instant.
    quoted((c.v0 - 16.68876860276806) * 1000, 0.55, 0.005);
  });
  it('120 Hz: step 318 starts at 2.641667 s at 16.740935 m/s with a₀ = 6.292554 m/s²; t_c = 2.2607 ms, crossing at 2.6439274 s', () => {
    const c = crossingStep(120);
    assert.equal(c.step, 318);
    quoted(c.t0, 2.641667, 5e-7);
    quoted(c.v0, 16.740935, 5e-7);
    quoted(c.a0, 6.292554, 5e-7);
    quoted(c.tc * 1000, 2.2607, 5e-5);
    quoted(c.t0 + c.tc, 2.6439274, 5e-8);
    // Lab check 3.2 quotes the inputs to 9 decimals (6 decimals lose a digit of t_c: 2.2608 ms, 2.6439278 s).
    quoted(c.t0, 2.641666667, 5e-10);
    quoted(c.v0, 16.740934933, 5e-10);
    quoted(vb, 16.755160819, 5e-10);
    const tcRounded = (16.755161 - 16.740935) / 6.292554;
    quoted(tcRounded * 1000, 2.2608, 5e-5);
    quoted(2.641667 + tcRounded, 2.6439278, 5e-8);
  });
  it('check 3.4: at throttle 0.5 on a flat road f_in = +3.054 m/s² at +v_b: still attracting', () => {
    const roadN = P.computeLongitudinalForces(0, vb, 0, V).netN;
    quoted((0.5 * WHEEL_TORQUE_FULL / 0.32 + roadN) / m, 3.054, 5e-4);
  });
});

describe('Slice 11, lab stage 2: the two sabotages, applied to a copy of src/physics', async () => {
  // Each sabotage replaces one exact line of vehicleDynamics.ts in a temporary copy of
  // src/physics (the line must occur exactly once), then loads that copy like the
  // historical fixtures do. The working tree is never touched.
  const { cpSync, mkdtempSync, rmSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const { loadPhysicsFrom } = await import('../lib/physics-bundle.mjs');
  const SRC = fileURLToPath(new URL('../../src/physics', import.meta.url));
  const sabotage = async (line, replacement) => {
    const dir = mkdtempSync(join(tmpdir(), 'slice11-'));
    try {
      cpSync(SRC, dir, { recursive: true });
      const file = join(dir, 'vehicleDynamics.ts');
      const src = await readFile(file, 'utf8');
      assert.equal(src.split(line).length, 2, `the sabotaged line must occur exactly once: ${line}`);
      writeFileSync(file, src.replace(line, replacement));
      return await loadPhysicsFrom(join(dir, 'index.ts'));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  const S1 = await sabotage('  const tc = clamp((vb - v0) / a0, 0, step);\n', '  const tc = step;\n');
  const S2 = await sabotage("  if (s * fIn >= 0 && s * fOut <= 0) return 'slide';\n", "  if (false) return 'slide';\n");

  /** Full throttle, field weakening off; statistics over 15 s < t ≤ 20 s. */
  const cliffRun = (Q, hz) => {
    const store = Q.createSimulationStore({ initialControls: { throttle: 1, fieldWeakening: false } });
    const ev = store.getMutableState().ev;
    let min = Infinity;
    let max = -Infinity;
    let held = 0;
    let flips = 0;
    let last = 0;
    let worstResidual = 0;
    for (let k = 1; k <= 20 * hz; k += 1) {
      store.step(1 / hz);
      worstResidual = Math.max(worstResidual, Math.abs(Q.ledgerResidualJ(store.getEnergyLedger().ev)));
      if (k <= 15 * hz) continue;
      min = Math.min(min, ev.velocityMps);
      max = Math.max(max, ev.velocityMps);
      if (ev.isBoundaryHeld) held += 1;
      const a = ev.forces.accelerationMps2;
      if (a !== 0 && last !== 0 && Math.sign(a) !== Math.sign(last)) flips += 1;
      if (a !== 0) last = a;
    }
    return { min, max, held, flipsPerS: flips / 5, x: ev.distanceM, worstResidual };
  };
  const crossingStepDx = (Q) => {
    const store = Q.createSimulationStore({ initialControls: { throttle: 1, fieldWeakening: false } });
    const ev = store.getMutableState().ev;
    for (let k = 1; k < 159; k += 1) store.step(1 / 60);
    const x0 = ev.distanceM;
    store.step(1 / 60);
    return ev.distanceM - x0;
  };
  const coastSpeedAfter982 = (Q) => {
    const store = Q.createSimulationStore({ initialControls: { throttle: 0.02, fieldWeakening: false } });
    store.setVehicleSpeed(20);
    for (let k = 1; k <= 982; k += 1) store.step(1 / 60);
    return store.getMutableState().ev.velocityMps;
  };

  it('S1 (t_c replaced by the step end): still held at v_b over 15–20 s at 30, 60 and 120 Hz; no chatter', () => {
    for (const hz of [30, 60, 120]) {
      const r = cliffRun(S1, hz);
      assert.equal(r.held, 5 * hz, `${hz} Hz`);
      assert.equal(r.min, vb);
      assert.equal(r.max, vb);
    }
  });
  it('S1: the crossing step at 60 Hz moves 0.278699 m instead of 0.278902 m (0.203 mm short), and the car stays behind', () => {
    quoted(crossingStepDx(S1), 0.278699, 5e-7);
    quoted(crossingStepDx(P), 0.278902, 5e-7);
    quoted((crossingStepDx(P) - crossingStepDx(S1)) * 1000, 0.203, 5e-4);
    quoted(cliffRun(S1, 60).x, 312.9926, 5e-5);
    quoted(cliffRun(P, 60).x, 312.9928, 5e-5);
  });
  it('S1: coasting down through v_b, step 982 ends on v_b (16.755161 m/s) instead of below it (16.754779 m/s)', () => {
    quoted(coastSpeedAfter982(S1), 16.755161, 5e-7);
    quoted(coastSpeedAfter982(P), 16.754779, 5e-7);
  });
  it('S2 (no slide rule): never held; chatter returns at 2.8, 6, 12.8 flips/s at 30, 60, 120 Hz; band tops 61.029, 60.649, 60.502 km/h', () => {
    const expected = [
      [30, 2.8, 61.029],
      [60, 6, 60.649],
      [120, 12.8, 60.502],
    ];
    for (const [hz, flips, topKmh] of expected) {
      const r = cliffRun(S2, hz);
      assert.equal(r.held, 0, `${hz} Hz`);
      quoted(r.flipsPerS, flips, 1e-9, `${hz} Hz flips`);
      quoted(kmh(r.max), topKmh, 5e-4, `${hz} Hz max`);
      assert.ok(r.min > vb, `${hz} Hz: S2 chatters above v_b only`);
      quoted(kmh(r.min), 60.32, 5e-3, `${hz} Hz min`);
    }
  });
  it('S1 closes the ledger only by booking the snap to v_b as constraint work: −3,971.0, −1,062.0, −1,056.0 J at 30, 60, 120 Hz (now: none)', () => {
    const wc = (Q, hz) => {
      const store = Q.createSimulationStore({ initialControls: { throttle: 1, fieldWeakening: false } });
      for (let k = 1; k <= 20 * hz; k += 1) store.step(1 / hz);
      return store.getEnergyLedger().ev.constraintWorkJ;
    };
    [[30, -3971.0], [60, -1062.0], [120, -1056.0]].forEach(([hz, q]) => {
      quoted(wc(S1, hz), q, 0.05, `S1 ${hz} Hz`);
      assert.ok(Math.abs(wc(P, hz)) < 1e-6, `now ${hz} Hz`);
      assert.ok(Math.abs(wc(S2, hz)) < 1e-6, `S2 ${hz} Hz`);
    });
  });
  it('the energy ledger closes under both sabotages (|r| ≤ 1e-6 J, the ADR 0011 tolerance, at 30–120 Hz): conservation cannot see either bug', () => {
    for (const Q of [P, S1, S2]) for (const hz of [30, 60, 120]) assert.ok(cliffRun(Q, hz).worstResidual <= 1e-6);
  });
});

describe('Slice 11, lab stage 4: transfer to a stock level at a reorder point', () => {
  // Demand 40 units/h always; replenishment 60 units/h while stock < 500; start 620.
  const DEMAND = 40;
  const SUPPLY = 60;
  const REORDER = 500;
  const rate = (stock) => (stock < REORDER ? SUPPLY : 0) - DEMAND;
  it('continuous model: the stock falls at 40/h and reaches 500 at t = 3 h', () => {
    assert.equal((620 - REORDER) / DEMAND, 3);
  });
  it('at 500 both sides push onto it (+20/h below, −40/h above): a slide; replenishing 2/3 of the time holds it, 40/h', () => {
    assert.equal(rate(REORDER - 1e-9), 20);
    assert.equal(rate(REORDER), -40);
    const alpha = DEMAND / SUPPLY;
    // Exact rational arithmetic in doubles: these tolerances only allow for rounding (a few ulp).
    quoted(alpha, 2 / 3, 1e-15);
    quoted(alpha * 20 + (1 - alpha) * -40, 0, 1e-12);
    quoted(alpha * SUPPLY, 40, 1e-12);
  });
  it('an hourly batch chatters 500 → 460 → 480 → 500 … and replenishes in 2 hours of every 3: the slide is the chatter\'s average', () => {
    let stock = 620;
    const seen = [];
    let replenishHours = 0;
    for (let hour = 1; hour <= 12; hour += 1) {
      if (hour > 3 && stock < REORDER) replenishHours += 1;
      stock += rate(stock);
      seen.push(stock);
    }
    assert.deepEqual(seen, [580, 540, 500, 460, 480, 500, 460, 480, 500, 460, 480, 500]);
    assert.equal(replenishHours, 6);
    assert.equal((replenishHours * SUPPLY) / 9, 40);
  });
  it('question 6: from 630 the stock reaches 500 at 3.25 h; the batch ends hour 4 at 470; split at t_c = 0.25 h it ends at 500', () => {
    assert.equal((630 - REORDER) / DEMAND, 3.25);
    let stock = 630;
    for (let hour = 1; hour <= 4; hour += 1) stock += rate(stock);
    assert.equal(stock, 470);
    const start = 630 - 3 * DEMAND;
    assert.equal(start, 510);
    const tc = (REORDER - start) / -DEMAND;
    assert.equal(tc, 0.25);
    assert.equal(start - DEMAND * tc + (DEMAND - DEMAND) * (1 - tc), 500);
  });
  it('with "replenish at or below 500" (<=) the batch chatters 500 → 520 → 480 → 500 … instead, still 2 hours in 3', () => {
    const rateLe = (stock) => (stock <= REORDER ? SUPPLY : 0) - DEMAND;
    let stock = 620;
    const seen = [];
    for (let hour = 1; hour <= 9; hour += 1) {
      stock += rateLe(stock);
      seen.push(stock);
    }
    assert.deepEqual(seen, [580, 540, 500, 520, 480, 500, 520, 480, 500]);
  });
});

describe('Slice 11: lesson 0011 embedded data and hand port', async () => {
  const html = await readFile(new URL('../../course/lessons/0011-cliffs-shifts-and-events.html', import.meta.url), 'utf8').catch(() => '');

  it('the embedded CLIFF_DATA is the historical fixture plus a fresh run of today\'s store, exactly', async () => {
    const match = html.match(/var CLIFF_DATA = (\{.*\});/);
    assert.ok(match, 'CLIFF_DATA literal not found in the lesson');
    assert.deepEqual(JSON.parse(match[1]), await buildCliffData(P));
  });

  // The lesson's hand port sits between the PORT-BEGIN and PORT-END comments and defines `var PORT`.
  const port = (() => {
    const m = html.match(/\/\/ PORT-BEGIN[^\n]*\n([\s\S]*?)\/\/ PORT-END/);
    return m ? new Function(`${m[1]}\nreturn PORT;`)() : null;
  })();
  const grades = [0, 6, 15]; // the store clamps the grade to 0–15 %
  const speeds = [-30, -16.755, -3, -0.5, 0.5, 3, 16.755, 30];

  it('PORT.roadLoadN equals computeLongitudinalForces(0, v, grade).netN on a grid of speeds and grades', () => {
    assert.ok(port, 'PORT block not found in the lesson');
    for (const g of grades) for (const v of speeds) {
      quoted(port.roadLoadN(v, g), P.computeLongitudinalForces(0, v, g, V).netN, 1e-9, `v ${v} grade ${g}`);
    }
  });

  it('PORT.classify agrees with the integrator\'s rule (slide / inside / outside) for every boundary on a grid', () => {
    assert.ok(port, 'PORT block not found in the lesson');
    const h = 1 / 60;
    const torques = [-3420, -400, -97.592, 0, 97.592, 400, 3420];
    let cases = 0;
    for (const g of grades) for (const sgn of [1, -1]) for (const tIn of torques) for (const tOut of torques) {
      if (tIn === tOut) continue; // no jump: the integrator does not classify (hasJump, L274–280)
      const vb = sgn * 16.755161;
      const boundary = { speedMps: Math.abs(vb), insideWheelTorqueNm: tIn, outsideWheelTorqueNm: tOut };
      const state = { velocityMps: vb, distanceM: 0 };
      const res = P.integrateLongitudinalWithBoundary(state, tIn, g, h, boundary, V, undefined, undefined, undefined, V.massKg, GEARS);
      const expected = res.outcome === 'sliding' ? 'slide' : res.side;
      assert.equal(port.classify(vb, tIn, tOut, g), expected, `vb ${vb} in ${tIn} out ${tOut} grade ${g}`);
      cases += 1;
    }
    assert.equal(cases, 252);
  });

  it('PORT.FULL_WHEEL_TORQUE_NM is the store\'s full-throttle wheel torque, and PORT.crossingStep matches a sliding crossing step exactly', () => {
    assert.ok(port, 'PORT block not found in the lesson');
    const b = P.getEvWheelBoundary({ velocityMps: 0, throttle: 1, fieldWeakening: false, gearSelector: 'D' });
    assert.equal(port.FULL_WHEEL_TORQUE_NM, b.insideWheelTorqueNm);
    const boundary = { speedMps: vb, insideWheelTorqueNm: b.insideWheelTorqueNm, outsideWheelTorqueNm: 0 };
    let cases = 0;
    for (const hz of [30, 45, 60, 120, 240]) for (const gap of [1e-6, 0.01, 0.05, 0.3]) {
      const h = 1 / hz;
      const v0 = vb - gap;
      const a0 = P.computeLongitudinalForces(b.insideWheelTorqueNm, v0, 0, V).accelerationMps2;
      const st = { velocityMps: v0, distanceM: 0 };
      const res = P.integrateLongitudinalWithBoundary(st, b.insideWheelTorqueNm, 0, h, boundary);
      const mine = port.crossingStep(v0, a0, vb, h);
      if (res.outcome === 'none') {
        assert.equal(mine.crossing, null, `${hz} Hz gap ${gap}`);
        continue;
      }
      assert.equal(res.outcome, 'sliding');
      assert.equal(mine.crossing.tc, res.crossingTimeS);
      assert.equal(0 + mine.crossing.dx1 + mine.crossing.dx2, st.distanceM, `${hz} Hz gap ${gap}`);
      cases += 1;
    }
    assert.ok(cases >= 12, `cases ${cases}`);
  });

  it('PORT.crossingTime equals the integrator\'s crossingTimeS bit for bit on crossing steps from 30 to 240 Hz', () => {
    assert.ok(port, 'PORT block not found in the lesson');
    const vb = 16.755161;
    const boundary = { speedMps: vb, insideWheelTorqueNm: 3420, outsideWheelTorqueNm: 0 };
    let cases = 0;
    for (const hz of [30, 45, 60, 120, 240]) for (const gap of [1e-6, 0.01, 0.05]) {
      const h = 1 / hz;
      const v0 = vb - gap;
      const a0 = P.computeLongitudinalForces(3420, v0, 0, V).accelerationMps2;
      if (v0 + a0 * h <= vb) continue;
      const res = P.integrateLongitudinalWithBoundary({ velocityMps: v0, distanceM: 0 }, 3420, 0, h, boundary);
      assert.equal(port.crossingTime(v0, a0, vb, h), res.crossingTimeS, `${hz} Hz gap ${gap}`);
      cases += 1;
    }
    assert.ok(cases >= 12, `cases ${cases}`);
  });
});
