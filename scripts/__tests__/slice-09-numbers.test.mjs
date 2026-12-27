/**
 * Slice 09 (How wrong is the answer?): every number in the tutorial, lesson
 * and lab is reproduced here (contract R13.1), against the production physics
 * at the slice's pinned commit 9506a8c, loaded from src/ by
 * scripts/lib/physics-bundle.mjs. A later physics change that moves a quoted
 * number fails this file on purpose, and the slice is then re-pinned.
 *
 * B9 (#82) re-pinned the ICE numbers: they are now the current model, with the
 * upshift at its exact time. The ICE numbers from before B9, which the course
 * keeps as "Before B9", are a historical fixture (contract R20.6): they are read
 * from scripts/historical/before-b9-quarter-mile.json (pinned to a656374), never
 * from src/, and every test that uses them says "before B9" in its title.
 *
 * Tolerances: half a unit in the last digit the course quotes (contract R15).
 *
 * Run: npm run test:scripts  (or: node --test scripts/__tests__/slice-09-numbers.test.mjs)
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { simulateUntil, stepUntil, stepsWithin } from '../lib/bounded-loop.mjs';
import { loadPhysics } from '../lib/physics-bundle.mjs';

const P = await loadPhysics();

/** Historical fixture (R20.6): 400 m times at FIXED_DT / 1 … 128 from a656374, before B9. */
const BEFORE_B9 = JSON.parse(readFileSync(new URL('../historical/before-b9-quarter-mile.json', import.meta.url), 'utf8'));
const iceBeforeB9 = BEFORE_B9.results.quarterMileTimeS.ice;
const evBeforeB9 = BEFORE_B9.results.quarterMileTimeS.ev;

// Hand constants, retyped from src/physics/vehicleDynamics.ts and drivetrain.ts
// @9506a8c (the same values Slice 08 checks against the code).
const m = 1650; // kg
const g = 9.81; // m/s²
const k = 0.5 * 1.225 * 0.28 * 2.3; // ½ρC_dA, kg/m
const rollingN = 0.012 * m * g; // C_rr·m·g, N
const r = 0.32; // m

/** |actual − expected| ≤ half a unit of the quoted last digit. */
function quoted(actual, expected, halfUnit, label = '') {
  assert.ok(Math.abs(actual - expected) <= halfUnit, `${label} actual ${actual}, quoted ${expected} ± ${halfUnit}`);
}

/** Order of accuracy from two errors whose steps differ by `ratio`: p = log(e₁/e₂)/log(ratio). */
const order = (eCoarse, eFine, ratio = 2) => Math.log(Math.abs(eCoarse / eFine)) / Math.log(ratio);

/** Richardson correction c = Q* − Q_fine ≈ (fine − coarse)/(ratio^p − 1): what to add to the fine result (= −its signed error). */
const richardsonCorrection = (coarse, fine, p = 1, ratio = 2) => (fine - coarse) / (ratio ** p - 1);

// --- Example A: EV launch against the tanh oracle (T0) -----------------------
const F = (400 * 9 * 0.95) / r; // 10,687.5 N at the tyre
const A = F - rollingN;
const T = 1.5;
const vExact = Math.sqrt(A / k) * Math.tanh((T * Math.sqrt(A * k)) / m);

/** EV speed after exactly T seconds at `hz` steps per second (T·hz must be a whole number). */
function launchSpeed(hz) {
  const steps = T * hz;
  assert.ok(Number.isInteger(steps), `T·hz = ${steps} is not a whole number of steps`);
  const store = P.createSimulationStore({ initialControls: { throttle: 1 } });
  for (let i = 0; i < steps; i += 1) store.step(1 / hz);
  return store.getMutableState().ev.velocityMps;
}

// --- Example B: the 400 m time, which has no closed form ----------------------
const quarterMileCache = new Map();
/** Memoised: every run is deterministic, and the 1/128 sweep is about 100,000 steps. */
function quarterMile(subdivisions) {
  if (!quarterMileCache.has(subdivisions)) quarterMileCache.set(subdivisions, runQuarterMile(subdivisions));
  return quarterMileCache.get(subdivisions);
}
/** Limit (simulated s) for both cars' 400 m runs, which take about 13–15 s (TD-26). */
const QUARTER_MILE_LIMIT_S = 60;
function describeCars(state) {
  return `EV x ${state.ev.distanceM} m, v ${state.ev.velocityMps} m/s; ICE x ${state.ice.distanceM} m, v ${state.ice.velocityMps} m/s`;
}
function runQuarterMile(subdivisions) {
  const store = P.createSimulationStore({ initialControls: { throttle: 1 } });
  const state = store.getMutableState();
  const { ev, ice } = state;
  simulateUntil(store, P.FIXED_DT / subdivisions, () => ev.quarterMile !== null && ice.quarterMile !== null, {
    limitS: QUARTER_MILE_LIMIT_S,
    what: `both 400 m records at 1/${60 * subdivisions} s`,
    describe: () => describeCars(state),
  });
  return { ev: ev.quarterMile.timeS, ice: ice.quarterMile.timeS };
}

// --- Coast-down from 30 m/s (Slice 08's limitation table) ---------------------
/** The car stops after about 176 s at every dt used here (TD-26). */
const COAST_LIMIT_S = 600;
const xCoastExact = (m / (2 * k)) * Math.log(1 + (k * 30 * 30) / rollingN);
function coastDistance(dt) {
  const s = { velocityMps: 30, distanceM: 0 };
  stepUntil(
    () => !(s.velocityMps > 0),
    () => P.integrateLongitudinal(s, P.computeLongitudinalForces(0, s.velocityMps, 0).accelerationMps2, dt),
    {
      maxSteps: stepsWithin(COAST_LIMIT_S, dt),
      what: `coast-down to rest from 30 m/s at dt = ${dt} s (limit ${COAST_LIMIT_S} s)`,
      describe: () => `v ${s.velocityMps} m/s, x ${s.distanceM} m`,
    },
  );
  return s.distanceM;
}

describe('Slice 09: retyped constants match the code', () => {
  it('mass, k, rolling force and the EV tyre force', () => {
    assert.equal(P.VEHICLE_PARAMS.massKg, m);
    assert.equal(P.VEHICLE_PARAMS.wheelRadiusM, r);
    assert.equal(P.EV_STALL_TORQUE_NM * P.EV_REDUCTION_RATIO * P.EV_DRIVETRAIN_EFFICIENCY, 400 * 9 * 0.95);
    assert.ok(Math.abs(k - 0.39445) < 1e-12);
    assert.equal(P.FIXED_DT, 1 / 60);
  });
});

describe('Slice 09, worked example A: order of accuracy from an exact answer', () => {
  it('exact speed at t = 1.5 s is 9.5284668 m/s (tanh oracle, exact identity)', () => {
    quoted(vExact, 9.5284668, 5e-8);
  });

  const hz = [30, 60, 120, 240];
  const errors = hz.map((h) => launchSpeed(h) - vExact);

  it('errors at 30, 60, 120, 240 Hz: 3.5849e-4, 1.7990e-4, 9.0117e-5, 4.5100e-5 m/s (all positive)', () => {
    const quotedErrors = [3.5849e-4, 1.799e-4, 9.0117e-5, 4.51e-5];
    errors.forEach((e, i) => {
      assert.ok(e > 0, `error at ${hz[i]} Hz is ${e}`);
      quoted(e, quotedErrors[i], 0.5 * 10 ** (Math.floor(Math.log10(quotedErrors[i])) - 4), `${hz[i]} Hz`);
    });
  });

  it('halving ratios 1.9927, 1.9963, 1.9982 and orders 0.9947, 0.9974, 0.9987', () => {
    const ratios = [errors[0] / errors[1], errors[1] / errors[2], errors[2] / errors[3]];
    [1.9927, 1.9963, 1.9982].forEach((q, i) => quoted(ratios[i], q, 5e-5, `ratio ${i}`));
    [0.9947, 0.9974, 0.9987].forEach((q, i) => quoted(Math.log2(ratios[i]), q, 5e-5, `order ${i}`));
  });

  it('the order rises towards 1 as Δt shrinks (asymptotic range)', () => {
    const p = [order(errors[0], errors[1]), order(errors[1], errors[2]), order(errors[2], errors[3])];
    assert.ok(p[0] < p[1] && p[1] < p[2] && p[2] < 1);
  });

  it('pitfall: at 45 Hz, T·hz = 67.5 is not a whole number of steps', () => {
    assert.throws(() => launchSpeed(45), /not a whole number/);
    // A loop `for (i < T*hz)` would take 68 steps and stop at t = 1.5111 s.
    quoted(68 / 45, 1.5111, 5e-5);
  });
});

describe('Slice 09: coast-down order (from Slice 08)', () => {
  it('shortfalls 0.3092, 0.1546, 0.0773 m at 1/30, 1/60, 1/120 s; order 1.000', () => {
    const e = [1 / 30, 1 / 60, 1 / 120].map((dt) => coastDistance(dt) - xCoastExact);
    [-0.3092, -0.1546, -0.0773].forEach((q, i) => quoted(e[i], q, 5e-5, `shortfall ${i}`));
    quoted(order(e[0], e[1]), 1, 5e-4);
    quoted(order(e[1], e[2]), 1, 5e-4);
  });
});

describe('Slice 09, worked example B: Richardson on the EV quarter mile', () => {
  const runs = [1, 2, 4, 8, 16, 32, 64, 128].map((s) => quarterMile(s));
  const ev = runs.map((x) => x.ev);
  const ice = runs.map((x) => x.ice);

  it('EV times at Δt = 1/60, 1/120: 13.343745 s and 13.345709 s', () => {
    quoted(ev[0], 13.343745, 5e-7);
    quoted(ev[1], 13.345709, 5e-7);
  });

  it('difference 1.9644 ms; Richardson estimate 13.347674 s; error of the 60 Hz time 3.929 ms', () => {
    const diff = ev[1] - ev[0];
    quoted(diff * 1000, 1.9644, 5e-5);
    const errFine = richardsonCorrection(ev[0], ev[1]);
    quoted(ev[1] + errFine, 13.347674, 5e-7);
    quoted((ev[1] + errFine - ev[0]) * 1000, 3.929, 5e-4);
  });

  it('successive differences shrink by 2.00 each halving (EV is in the asymptotic range)', () => {
    const d = ev.slice(1).map((t, i) => t - ev[i]);
    for (let i = 1; i < d.length; i += 1) quoted(d[i - 1] / d[i], 2.0, 0.005, `EV ratio ${i}`);
  });

  it('check against the finest pair: 13.347676 s; the two estimates agree to 2 µs', () => {
    const fine = ev[7] + richardsonCorrection(ev[6], ev[7]);
    quoted(fine, 13.347676, 5e-7);
    const coarse = ev[1] + richardsonCorrection(ev[0], ev[1]);
    assert.ok(Math.abs(fine - coarse) < 2e-6, `|Δ| = ${Math.abs(fine - coarse)}`);
  });

  it('rounding interval: 2 dp is ambiguous (13.34 vs 13.35), 1 dp is not (13.3 both)', () => {
    const lo = ev[0];
    const hi = ev[1] + richardsonCorrection(ev[0], ev[1]);
    assert.equal(lo.toFixed(2), '13.34');
    assert.equal(hi.toFixed(2), '13.35');
    assert.equal(lo.toFixed(1), '13.3');
    assert.equal(hi.toFixed(1), '13.3');
  });

  it('ICE before B9 (fixture): differences 1.184, 2.073, 0.934 ms give ratios 0.571 then 2.22: not yet asymptotic', () => {
    const d = iceBeforeB9.slice(1).map((t, i) => t - iceBeforeB9[i]);
    [1.184, 2.073, 0.934].forEach((q, i) => quoted(d[i] * 1000, q, 5e-4, `ICE diff ${i}`));
    quoted(d[0] / d[1], 0.571, 5e-4);
    quoted(d[1] / d[2], 2.22, 5e-3);
  });

  it('ICE before B9 (fixture): a two-run estimate (60/120 Hz) is off by 2.5 ms; the finest pair gives 14.165154 s', () => {
    const twoRun = iceBeforeB9[1] + richardsonCorrection(iceBeforeB9[0], iceBeforeB9[1]);
    quoted(twoRun, 14.162644, 5e-7);
    const fine = iceBeforeB9[7] + richardsonCorrection(iceBeforeB9[6], iceBeforeB9[7]);
    quoted(fine, 14.165154, 5e-7);
    quoted((fine - twoRun) * 1000, 2.5, 0.05);
  });

  it('the EV is the same before and after B9: the fixture equals the store bit for bit', () => {
    ev.forEach((t, i) => assert.equal(t, evBeforeB9[i], `EV ${i}`));
  });

  it('ICE after B9: differences 1.516, 0.762, 0.382 ms give ratios 1.988 then 1.996: asymptotic from the start', () => {
    const d = ice.slice(1).map((t, i) => t - ice[i]);
    [1.516, 0.762, 0.382].forEach((q, i) => quoted(d[i] * 1000, q, 5e-4, `ICE diff ${i}`));
    quoted(d[0] / d[1], 1.988, 5e-4);
    quoted(d[1] / d[2], 1.996, 5e-4);
  });

  it('ICE after B9: the 60/120 Hz estimate 14.165171 s is 0.011 ms from the finest pair\'s 14.165182 s', () => {
    const twoRun = ice[1] + richardsonCorrection(ice[0], ice[1]);
    quoted(twoRun, 14.165171, 5e-7);
    const fine = ice[7] + richardsonCorrection(ice[6], ice[7]);
    quoted(fine, 14.165182, 5e-7);
    quoted((fine - twoRun) * 1000, 0.011, 5e-4);
    quoted(ice[0], 14.162139, 5e-7);
  });
});

describe('Slice 09: transfer (compound interest, Richardson without e)', () => {
  const balance = (n) => 1000 * (1 + 0.05 / n) ** n;
  const exact = 1000 * Math.exp(0.05);

  it('monthly 1,051.161898 and semi-monthly 1,051.216420; exact 1,051.271096', () => {
    quoted(balance(12), 1051.161898, 5e-7);
    quoted(balance(24), 1051.21642, 5e-7);
    quoted(exact, 1051.271096, 5e-7);
  });

  it('Richardson estimate 1,051.270942, off by 1.5e-4 (shortfall of the semi-monthly figure 0.0547)', () => {
    const est = balance(24) + richardsonCorrection(balance(12), balance(24));
    quoted(est, 1051.270942, 5e-7);
    quoted(exact - est, 1.5e-4, 5e-6);
    quoted(exact - balance(24), 0.0547, 5e-5);
  });
});

describe('Slice 09: B9 limitation prose (tutorial)', () => {
  it('0.3 s is a whole number of steps at all eight rates; at 45 Hz it takes 14 steps, 311 ms', () => {
    for (const hz of [60, 120, 240, 480, 960, 1920, 3840, 7680]) assert.ok(Number.isInteger(0.3 * hz), `${hz} Hz`);
    assert.equal(Math.ceil(0.3 * 45), 14);
    quoted((14 / 45) * 1000, 311, 0.5);
  });

  it('before B9 (fixture) the ratios were near 2 only for steps of 0.52 ms (1/1,920 s) or less', () => {
    const d = iceBeforeB9.slice(1).map((t, i) => t - iceBeforeB9[i]);
    const near = d.slice(1).map((x, i) => Math.abs(d[i] / x - 2) <= 0.05);
    // The only passing ratio uses the 1/1,920, 1/3,840 and 1/7,680 s runs.
    assert.deepEqual(near, [false, false, false, false, false, true]);
    quoted(1000 / 1920, 0.52, 0.005);
  });
});

describe('Slice 09: tutorial L3 note and check yourself', () => {
  it('L3: at 400 m the EV has a ≈ 1.63 m/s², v ≈ 47.5 m/s; a·Δt²/(8v) ≈ 1.2e-6 s', () => {
    const store = P.createSimulationStore({ initialControls: { throttle: 1 } });
    const state = store.getMutableState();
    const { ev } = state;
    simulateUntil(store, P.FIXED_DT, () => ev.quarterMile !== null, { limitS: QUARTER_MILE_LIMIT_S, what: 'EV 400 m record', describe: () => describeCars(state) });
    quoted(ev.accelerationMps2, 1.63, 5e-3);
    quoted(ev.velocityMps, 47.5, 0.05);
    quoted((ev.accelerationMps2 * P.FIXED_DT ** 2) / (8 * ev.velocityMps), 1.2e-6, 5e-8);
  });

  it('Q4: the EV time at 1/240 s is 13.346693 s (≈ 13.3467 predicted)', () => {
    quoted(quarterMile(4).ev, 13.346693, 5e-7);
  });

  it('Q6 before B9 (fixture): ICE difference ratios settle at 2.00 only from the 1/1,920 → 1/3,840 → 1/7,680 s runs', () => {
    const d = iceBeforeB9.slice(1).map((t, i) => t - iceBeforeB9[i]);
    const ratios = d.slice(1).map((x, i) => d[i] / x);
    quoted(ratios[ratios.length - 1], 2.0, 0.005);
    assert.ok(ratios.slice(0, -1).every((q) => Math.abs(q - 2) > 0.005), `ratios ${ratios.map((q) => q.toFixed(3))}`);
  });

  it('Q6 after B9: every ICE ratio is within 0.012 of 2 (1.988 to 2.001)', () => {
    const ice = [1, 2, 4, 8, 16, 32, 64, 128].map((s) => quarterMile(s).ice);
    const d = ice.slice(1).map((t, i) => t - ice[i]);
    const ratios = d.slice(1).map((x, i) => d[i] / x);
    assert.ok(ratios.every((q) => Math.abs(q - 2) < 0.012), `ratios ${ratios.map((q) => q.toFixed(3))}`);
    quoted(Math.min(...ratios), 1.988, 5e-4);
    quoted(Math.max(...ratios), 2.001, 5e-4);
  });

  it('Q5 / lab stage 2: recording the end of the crossing step gives 13.35, 13.35, 13.35, 13.347917 s', () => {
    // Same as replacing simulationStore.ts L160 with `stepStartS + dt`: the
    // time at the end of the first step whose end is past 400 m.
    const endOfStep = (subdivisions) => {
      const store = P.createSimulationStore({ initialControls: { throttle: 1 } });
      const st = store.getMutableState();
      simulateUntil(store, P.FIXED_DT / subdivisions, () => !(st.ev.distanceM < P.QUARTER_MILE_M), {
        limitS: QUARTER_MILE_LIMIT_S,
        what: `EV past ${P.QUARTER_MILE_M} m`,
        describe: () => describeCars(st),
      });
      return st.timeS;
    };
    [13.35, 13.35, 13.35, 13.347917].forEach((q, i) => quoted(endOfStep(2 ** i), q, 5e-7, `k=${2 ** i}`));
    assert.equal(endOfStep(1).toFixed(2), '13.35');
    // Lab stage 2: 801 additions of 1/60 land just above 13.35, so today's 1-dp readout shows 13.4.
    assert.equal(endOfStep(1), 13.350000000000243);
    assert.equal(endOfStep(1).toFixed(1), '13.4');
    quoted(13.35 * 60, 801, 1e-9);
  });

  it('lab stage 1: ICE moves 1.516 ms (60 → 120 Hz), half of that is 0.758 ms, the store moves 0.762 ms', () => {
    const [a, b, c] = [1, 2, 4].map((s) => quarterMile(s).ice);
    quoted((b - a) * 1000, 1.516, 5e-4);
    quoted(((b - a) * 1000) / 2, 0.758, 5e-4);
    quoted((c - b) * 1000, 0.762, 5e-4);
  });

  it('lab stage 1 before B9 (fixture): ICE moved 1.184 ms then 2.073 ms, the second larger', () => {
    const [a, b, c] = iceBeforeB9.slice(0, 3);
    quoted((b - a) * 1000, 1.184, 5e-4);
    quoted((c - b) * 1000, 2.073, 5e-4);
    assert.ok(c - b > b - a);
  });

  it('lab stage 1: launch error at 120 Hz predicted 9.0e-5 from 1.7990e-4 / 2; store 9.0117e-5', () => {
    quoted(launchSpeed(120) - vExact, 9.0117e-5, 5e-10);
    quoted(1.799e-4 / 2, 9.0e-5, 5e-7);
  });
});

describe('Slice 09: lab 09 quoted numbers', () => {
  it('stage 2: the sabotaged time is 6.25 ms after the interpolated 60 Hz time', () => {
    quoted((13.35 - quarterMile(1).ev) * 1000, 6.25, 5e-3);
  });

  it('stage 3: about 102,500 steps at 1/7,680 s; opposite-sign errors give NaN', () => {
    quoted(13.35 * 7680, 102500, 50);
    quoted((1 + 2 + 64 + 128) * 13.35 * 60, 156000, 500);
    assert.ok(Number.isNaN(Math.log(0.1 / -0.05) / Math.log(2)));
  });

  it('stage 4: move 0.054522, 99.7 % of the error removed, only 1,051 survives rounding', () => {
    const b12 = 1000 * (1 + 0.05 / 12) ** 12;
    const b24 = 1000 * (1 + 0.05 / 24) ** 24;
    const exact = 1000 * Math.exp(0.05);
    const est = b24 + richardsonCorrection(b12, b24);
    quoted(b24 - b12, 0.054522, 5e-7);
    quoted(100 * (1 - (exact - est) / (exact - b24)), 99.7, 0.05);
    assert.deepEqual([b24.toFixed(2), est.toFixed(2)], ['1051.22', '1051.27']);
    assert.deepEqual([b24.toFixed(1), est.toFixed(1)], ['1051.2', '1051.3']);
    assert.equal(b24.toFixed(0), est.toFixed(0));
  });
});

describe('Slice 09: tutorial prose numbers', () => {
  it('Why Not table: 128× the steps cuts 3.93 ms to 0.03 ms; 45 Hz overrun error 0.07 m/s', () => {
    const ev = [1, 128].map((s) => quarterMile(s).ev);
    const star = 13.347676;
    quoted((star - ev[1]) * 1000, 0.03, 5e-3);
    const overrun = (() => {
      const store = P.createSimulationStore({ initialControls: { throttle: 1 } });
      for (let i = 0; i < 68; i += 1) store.step(1 / 45);
      return store.getMutableState().ev.velocityMps - vExact;
    })();
    quoted(overrun, 0.07, 5e-3);
    assert.ok(overrun / 1.799e-4 > 100, 'hundreds of times the 60 Hz integration error');
  });

  it('16.7 ms step is about four times the 3.9 ms error; the ICE sits 15 ms above 14.15 (before and after B9)', () => {
    quoted(1000 / 60, 16.7, 0.05);
    quoted(16.667 / 3.929, 4, 0.5);
    quoted((14.165154 - 14.15) * 1000, 15, 0.5);
    quoted((14.165182 - 14.15) * 1000, 15, 0.5);
  });

  it('L3: the interpolation error is about one three-thousandth of the 3.9 ms error', () => {
    quoted(3.929e-3 / 1.2e-6, 3000, 500);
  });
});

describe('Slice 09: sign convention, signed error e = Q − Q* vs correction c = Q* − Q_fine', () => {
  it('EV: c(120 Hz) = +1.9644 ms; e(60 Hz) = −3.929 ms; e(120 Hz) = −c', () => {
    const [q60, q120] = [quarterMile(1).ev, quarterMile(2).ev];
    const c = richardsonCorrection(q60, q120);
    const qStar = q120 + c;
    quoted(c * 1000, 1.9644, 5e-5);
    quoted((q60 - qStar) * 1000, -3.929, 5e-4);
    assert.equal(q120 - qStar, -c);
    quoted((q60 - qStar) / qStar, -2.9e-4, 5e-6);
  });
});

describe('Slice 09: relative errors (R15.2)', () => {
  it('launch 60 Hz error relative 1.9e-5; quarter-mile 60 Hz error relative 2.9e-4', () => {
    quoted((launchSpeed(60) - vExact) / vExact, 1.9e-5, 5e-7);
    const ev60 = quarterMile(1).ev;
    const est = quarterMile(2).ev + richardsonCorrection(ev60, quarterMile(2).ev);
    quoted((est - ev60) / est, 2.9e-4, 5e-6);
  });
});

describe('Slice 09: lesson verdict band', () => {
  it('with |ratio − 2| ≤ 0.05, every EV and every ICE pair passes; before B9 (fixture) only the ICE 1,920/3,840 Hz pair did', () => {
    const subs = [1, 2, 4, 8, 16, 32, 64, 128];
    const runs = subs.map((s) => quarterMile(s));
    const verdicts = (t) => {
      const d = t.slice(1).map((x, i) => x - t[i]);
      return d.slice(0, -1).map((x, i) => Math.abs(x / d[i + 1] - 2) <= 0.05);
    };
    for (const car of ['ev', 'ice']) {
      const pass = verdicts(runs.map((x) => x[car]));
      assert.ok(pass.every(Boolean), `${car} ${pass}`);
    }
    assert.deepEqual(verdicts(iceBeforeB9), [false, false, false, false, false, true]);
  });

  it('stage 4 third run: 48 steps 1,051.243739, ratio 1.996, estimate 1,051.271058', () => {
    const b = (n) => 1000 * (1 + 0.05 / n) ** n;
    quoted(b(48), 1051.243739, 5e-7);
    quoted((b(24) - b(12)) / (b(48) - b(24)), 1.996, 5e-4);
    quoted(b(48) + richardsonCorrection(b(24), b(48)), 1051.271058, 5e-7);
    quoted(b(48) - b(24), 0.027319, 5e-7);
  });
});

describe('Slice 09: lesson 0009 widgets and quoted numbers', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../../course/lessons/0009-how-wrong-is-the-answer.html', import.meta.url), 'utf8');
  const match = html.match(/var QUARTER_MILE = (\{.*\});/);

  it('the embedded QUARTER_MILE table is the store at FIXED_DT / 1 … 128 (EV, ICE) and the fixture (ICE before B9), to 1e-9 s', () => {
    assert.ok(match, 'QUARTER_MILE literal not found in the lesson');
    const table = JSON.parse(match[1]);
    const subdivisions = [1, 2, 4, 8, 16, 32, 64, 128];
    assert.deepEqual(table.hz, subdivisions.map((s) => 60 * s));
    assert.deepEqual(BEFORE_B9.stepsHz, table.hz);
    subdivisions.forEach((s, i) => {
      const q = quarterMile(s);
      quoted(table.ev[i], q.ev, 1e-9, `EV ${s}`);
      quoted(table.ice[i], q.ice, 1e-9, `ICE ${s}`);
      quoted(table.iceBeforeB9[i], iceBeforeB9[i], 1e-9, `ICE before B9 ${s}`);
    });
  });

  // The lesson's hand port (retyped here as in Slice 08): explicit Euler, trapezoid, Zero-Speed Clamp.
  const launchAccel = (v) => (F - k * v * Math.abs(v) - (v === 0 ? Math.min(F, rollingN) : Math.sign(v) * rollingN)) / m;
  const handLaunch = (hz) => {
    let v = 0;
    for (let i = 0; i < T * hz; i += 1) v += launchAccel(v) / hz;
    return v;
  };

  it('the hand-ported launch equals the store exactly from 16 Hz to 1,024 Hz', () => {
    [16, 32, 64, 128, 256, 512, 1024].forEach((hz) => assert.equal(handLaunch(hz), launchSpeed(hz), `${hz} Hz`));
  });

  it('the hand-ported coast-down equals integrateLongitudinal + computeLongitudinalForces from 16 Hz up', () => {
    const coastAccel = (v) => (v === 0 ? 0 : (-k * v * Math.abs(v) - Math.sign(v) * rollingN) / m);
    const handCoast = (dt) => {
      let v = 30;
      let x = 0;
      stepUntil(
        () => !(v > 0),
        () => {
          let v1 = v + coastAccel(v) * dt;
          if (Math.sign(v1) !== Math.sign(v)) v1 = 0;
          x += 0.5 * (v + v1) * dt;
          v = v1;
        },
        { maxSteps: stepsWithin(COAST_LIMIT_S, dt), what: `hand-ported coast-down to rest at dt = ${dt} s (limit ${COAST_LIMIT_S} s)`, describe: () => `v ${v} m/s, x ${x} m` },
      );
      return x;
    };
    [16, 32, 64, 128, 256, 512, 1024].forEach((hz) => assert.equal(handCoast(1 / hz), coastDistance(1 / hz), `${hz} Hz`));
  });

  it('section 3: launch order rises from 0.913 (2 → 4 Hz) to 0.9997 (512 → 1,024 Hz); coast order 1.000', () => {
    const rates = [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024];
    const e = rates.map((hz) => handLaunch(hz) - vExact);
    quoted(order(e[0], e[1]), 0.913, 5e-4);
    quoted(order(e[8], e[9]), 0.9997, 5e-5);
    const ec = rates.slice(4).map((hz) => coastDistance(1 / hz) - xCoastExact);
    for (let i = 1; i < ec.length; i += 1) quoted(order(ec[i - 1], ec[i]), 1, 5e-4, `coast ${i}`);
  });

  it('check yourself Q5: swapped operands put the estimate on the coarse run (13.343745 s, shown 13.34)', () => {
    const [ev60, ev120] = [quarterMile(1).ev, quarterMile(2).ev];
    const swapped = ev120 + (ev60 - ev120) / (2 ** 1 - 1);
    assert.equal(swapped, ev60);
    assert.equal(swapped.toFixed(2), '13.34');
    const right = ev120 + richardsonCorrection(ev60, ev120);
    quoted(right, 13.347674, 5e-7);
    assert.equal(right.toFixed(2), '13.35');
  });

  it('section 4 before B9 (fixture): the ICE 60/120 Hz pair passed at 2 dp with 14.16, but the finest pair shows 14.17', () => {
    const [i60, i120] = iceBeforeB9;
    const twoRun = i120 + richardsonCorrection(i60, i120);
    assert.equal(i60.toFixed(2), '14.16');
    assert.equal(twoRun.toFixed(2), '14.16');
    const finest = iceBeforeB9[7] + richardsonCorrection(iceBeforeB9[6], iceBeforeB9[7]);
    quoted(finest, 14.165154, 5e-7);
    assert.equal(finest.toFixed(2), '14.17');
  });

  it('section 4 after B9: the ICE 60/120 Hz pair is ambiguous at 2 dp (14.16 vs 14.17) and safe at 1 dp (14.2)', () => {
    const ice = [1, 2].map((s) => quarterMile(s).ice);
    const twoRun = ice[1] + richardsonCorrection(ice[0], ice[1]);
    assert.equal(ice[0].toFixed(2), '14.16');
    assert.equal(twoRun.toFixed(2), '14.17');
    assert.equal(ice[0].toFixed(1), '14.2');
    assert.equal(twoRun.toFixed(1), '14.2');
  });

  it('check yourself Q2: 50.00 and 50.60 m at p = 1 give 51.20 m', () => {
    quoted(50.6 + richardsonCorrection(50, 50.6), 51.2, 5e-3);
  });
});
