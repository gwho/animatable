/**
 * Slice 13a (Which Parameter Matters Most?): every number in the tutorial,
 * lesson and lab, reproduced against the production physics (contract R13.1).
 * Run:
 *
 *   node --test scripts/__tests__/slice-13a-numbers.test.mjs
 *
 * Production code is the only simulator (src/physics, loaded by
 * scripts/lib/physics-bundle.mjs); parameters go through SimParams (ADR 0007).
 * The "before B9" numbers come from the historical fixture
 * scripts/historical/before-b9-mass-elasticity.json (R20.6), regenerated from
 * a656374 by `npm run verify:historical`. The lesson's embedded
 * ELASTICITY_DATA is rebuilt and compared exactly, and its hand port (between
 * PORT-BEGIN and PORT-END in lesson 0013a) is evaluated here (R16.3).
 *
 * `quoted(actual, expected, halfUnit)` checks a number to half of its last
 * quoted digit, so a later physics change that moves a quoted digit fails.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import { stepUntil, stepsWithin } from '../lib/bounded-loop.mjs';
import { loadPhysics } from '../lib/physics-bundle.mjs';
import {
  CONFIGS,
  KMH_100_MPS,
  PERTURBATIONS,
  RATES_HZ,
  buildElasticityData,
  elasticities,
  evNoLoadQuarterMile,
  readBeforeFixture,
  runMetrics,
} from '../lib/slice-13a-elasticity-data.mjs';

const P = await loadPhysics();
const M0 = P.VEHICLE_PARAMS.massKg;
const FIXTURE = readBeforeFixture();
const NO_LOAD = CONFIGS.noRoadLoad;
const LESSON = await readFile(new URL('../../course/lessons/0013a-which-parameter-matters-most.html', import.meta.url), 'utf8');
const LESSON_DATA = JSON.parse(LESSON.match(/var ELASTICITY_DATA = (\{.*?\});\n/)[1]);

function quoted(actual, expected, halfUnit, label = '') {
  assert.ok(Math.abs(actual - expected) <= halfUnit, `${label} actual ${actual}, quoted ${expected} ± ${halfUnit}`);
}
const central = (up, down, base, h) => (up - down) / (2 * h * base);

/** The three runs of the worked examples: m0(1 − 1 %), m0, m0(1 + 1 %) at 60 Hz, default road load. */
const [DOWN, BASE, UP] = [0.99, 1, 1.01].map((f) => runMetrics(P, { massKg: M0 * f }));
const E1 = elasticities(P, 'massKg', 0.01);
const E1_NO_LOAD = elasticities(P, 'massKg', 0.01, { vehicle: NO_LOAD });

/**
 * Time (s) at which `car`'s state[key] first reaches `target`, full throttle from rest with
 * `vehicle` overrides at `hz`, interpolated linearly inside the crossing step.
 */
function timeTo(physics, { vehicle = {}, hz = 60, car = 'ev', key, target }) {
  const store = physics.createSimulationStore({ params: { vehicle }, initialControls: { throttle: 1 } });
  const s = store.getMutableState()[car];
  const dt = 1 / hz;
  let t = 0;
  let prev = s[key];
  for (let k = 0; k < 120 * hz; k += 1) {
    store.step(dt);
    t += dt;
    if (s[key] >= target) return t - dt + (dt * (target - prev)) / (s[key] - prev);
    prev = s[key];
  }
  throw new Error(`${car} never reached ${key} = ${target}`);
}
const massE = (fn, h = 0.01) => central(fn(M0 * (1 + h)), fn(M0 * (1 - h)), fn(M0), h);

/**
 * The physics with one line changed, from a temporary copy of src/physics (the line must occur
 * exactly once), loaded like the historical fixtures. The working tree is never touched.
 */
async function patchedPhysics(file, line, replacement) {
  const { cpSync, mkdtempSync, rmSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const { loadPhysicsFrom } = await import('../lib/physics-bundle.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'slice13a-'));
  try {
    cpSync(fileURLToPath(new URL('../../src/physics', import.meta.url)), dir, { recursive: true });
    const path = join(dir, file);
    const src = await readFile(path, 'utf8');
    assert.equal(src.split(line).length, 2, `${file}: the patched line must occur exactly once`);
    writeFileSync(path, src.replace(line, replacement));
    return await loadPhysicsFrom(join(dir, 'index.ts'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const SHIFT_LINE = 'export const ICE_SHIFT_DURATION_S = 0.3;';
const withShift = (s) => patchedPhysics('drivetrain.ts', SHIFT_LINE, `export const ICE_SHIFT_DURATION_S = ${s};`);

describe('Slice 13a: the model constants the course quotes', () => {
  const F = (P.EV_STALL_TORQUE_NM * P.EV_REDUCTION_RATIO * P.EV_DRIVETRAIN_EFFICIENCY) / P.WHEEL_RADIUS_M;
  const vb = P.evBoundarySpeedMps(P.EV_BASE_RPM);

  it('m0 = 1,650 kg; F = 400 × 9 × 0.95 / 0.32 = 10,687.5 N; v_b = 16.755161 m/s; P = F·v_b = 179,070.8 W = base power × efficiency', () => {
    assert.equal(M0, 1650);
    assert.equal(P.EV_STALL_TORQUE_NM, 400);
    assert.equal(F, 10687.5);
    quoted(vb, 16.755161, 5e-7);
    quoted(vb, 16.76, 0.005);
    quoted(F * vb, 179070.8, 0.05);
    quoted(P.EV_BASE_POWER_W * P.EV_DRIVETRAIN_EFFICIENCY, F * vb, 1e-6);
    quoted(KMH_100_MPS, 27.7778, 5e-5);
    assert.equal(P.QUARTER_MILE_M, 400);
    assert.equal(P.ICE_SHIFT_DURATION_S, 0.3);
  });

  it('the masses: 1,633.5 and 1,666.5 kg at h = 1 %; the fixture is pinned to a656374', () => {
    quoted(M0 * 0.99, 1633.5, 1e-9);
    quoted(M0 * 1.01, 1666.5, 1e-9);
    assert.equal(FIXTURE.sourceCommit, 'a656374517abafebfff979b9f9672c761b4eb213');
    assert.deepEqual(FIXTURE.params.massPerturbations, [0.001, 0.005, 0.01, 0.02, 0.05, 0.1]);
  });
});

describe('Slice 13a, intuition and worked examples (tutorial §1–§2)', () => {
  it('Example A: EV 0–100 km/h 4.973809 / 5.025222 / 5.076643 s; Δ 0.102834 s; 0.020464; E = 1.023; 0.051 s per 1 %', () => {
    quoted(DOWN.ev.t100, 4.973809, 5e-7);
    quoted(BASE.ev.t100, 5.025222, 5e-7);
    quoted(UP.ev.t100, 5.076643, 5e-7);
    quoted(UP.ev.t100 - DOWN.ev.t100, 0.102834, 1e-6);
    quoted((UP.ev.t100 - DOWN.ev.t100) / BASE.ev.t100, 0.020464, 5e-7);
    quoted(E1.e.ev.t100, 1.023, 5e-4);
    quoted(E1.e.ev.t100 * 0.01 * BASE.ev.t100, 0.051, 5e-4);
  });

  it('Example B: EV ET 13.293002 / 13.343745 / 13.394240 → 0.101238/0.266875 = 0.379; trap 47.618162 / 47.473207 / 47.329872 → −0.288290/0.949464 = −0.304', () => {
    quoted(DOWN.ev.et, 13.293002, 5e-7);
    quoted(BASE.ev.et, 13.343745, 5e-7);
    quoted(UP.ev.et, 13.39424, 5e-7);
    quoted(UP.ev.et - DOWN.ev.et, 0.101238, 1e-6); // differences of rounded quotes: ±1e-6
    quoted(0.02 * BASE.ev.et, 0.266875, 5e-7);
    quoted(E1.e.ev.et, 0.379, 5e-4);
    quoted(DOWN.ev.trap, 47.618162, 5e-7);
    quoted(BASE.ev.trap, 47.473207, 5e-7);
    quoted(UP.ev.trap, 47.329872, 5e-7);
    quoted(UP.ev.trap - DOWN.ev.trap, -0.28829, 1e-6);
    quoted(0.02 * BASE.ev.trap, 0.949464, 5e-7);
    quoted(E1.e.ev.trap, -0.304, 5e-4);
  });

  it('§1: "about 1 %", "about 0.38 %" and "about 0.30 %" for 1 % more mass; ET 13.3 s', () => {
    quoted(E1.e.ev.t100, 1, 0.05);
    quoted(E1.e.ev.et, 0.38, 0.005);
    quoted(-E1.e.ev.trap, 0.3, 0.005);
    quoted(BASE.ev.et, 13.3, 0.05);
  });

  it('Example C: ICE E = 0.921; no road load ICE 5.743589 s, E = 0.896, EV 1.0009; (5.743589 − 0.6)/5.743589 = 0.8955; rolling adds about 0.025', () => {
    quoted(E1.e.ice.t100, 0.921, 5e-4);
    quoted(E1_NO_LOAD.base.ice.t100, 5.743589, 5e-7);
    quoted(E1_NO_LOAD.e.ice.t100, 0.896, 5e-4);
    quoted(E1_NO_LOAD.e.ev.t100, 1.0009, 5e-5);
    const shift = (5.743589 - 2 * P.ICE_SHIFT_DURATION_S) / 5.743589;
    quoted(shift, 0.8955, 5e-5);
    const noDrag = elasticities(P, 'massKg', 0.01, { vehicle: CONFIGS.noDrag });
    quoted(noDrag.e.ice.t100 - E1_NO_LOAD.e.ice.t100, 0.025, 5e-4); // rolling alone: drag off in both
  });
});

describe('Slice 13a, the maths (tutorial §3)', () => {
  it('Equation 2: forward 1.023262, backward 1.023096, central 1.023179 (Example A); one-sided 1.02326 vs central 1.02318', () => {
    const fwd = (UP.ev.t100 - BASE.ev.t100) / (0.01 * BASE.ev.t100);
    const bwd = (BASE.ev.t100 - DOWN.ev.t100) / (0.01 * BASE.ev.t100);
    quoted(fwd, 1.023262, 5e-7);
    quoted(bwd, 1.023096, 5e-7);
    quoted(E1.e.ev.t100, 1.023179, 5e-7);
    quoted(fwd, 1.02326, 5e-6);
    quoted(E1.e.ev.t100, 1.02318, 5e-6);
    assert.ok(Math.abs((fwd + bwd) / 2 - E1.e.ev.t100) < 1e-12, 'the central difference is the mean of the one-sided ones');
  });

  it('Equation 3 hand check: 1,650 × 27.7778 / 10,687.5 = 4.29 s; two-phase closed form 4.848 s; the simulator at 60 Hz with road load off 4.844 s', () => {
    quoted((M0 * 27.7778) / 10687.5, 4.29, 0.005);
    const F = 10687.5;
    const vb = P.evBoundarySpeedMps(P.EV_BASE_RPM);
    quoted((M0 * vb) / F + (M0 * (KMH_100_MPS ** 2 - vb ** 2)) / (2 * F * vb), 4.848, 5e-4);
    quoted(E1_NO_LOAD.base.ev.t100, 4.844, 5e-4);
  });

  it('Equation 3, L3: C_rr·m·g = 194.24 N; 194.24/(10,687.5 − 194.24) = 0.0185; with drag off 1.0225 at 60 Hz, 1.0217 at 960 Hz', () => {
    const R = P.VEHICLE_PARAMS.rollingResistanceCoefficient * M0 * P.VEHICLE_PARAMS.gravityMps2;
    quoted(R, 194.24, 0.005);
    quoted(R / (10687.5 - R), 0.0185, 5e-5);
    quoted(elasticities(P, 'massKg', 0.01, { vehicle: CONFIGS.noDrag }).e.ev.t100, 1.0225, 5e-5);
    quoted(elasticities(P, 'massKg', 0.01, { vehicle: CONFIGS.noDrag, hz: 960 }).e.ev.t100, 1.0217, 5e-5);
  });

  it('the ladder: closed form 0.38869 (ET) and −0.33948 (trap) at h = 1 %, exact derivatives 0.38868 and −0.33946; x1 = 21.67 m; simulator 0.3889 / −0.3396 at 60 Hz', () => {
    const F = 10687.5;
    const vb = P.evBoundarySpeedMps(P.EV_BASE_RPM);
    const cf = (m) => evNoLoadQuarterMile(m, F, vb);
    const e = (h, k) => central(cf(M0 * (1 + h))[k], cf(M0 * (1 - h))[k], cf(M0)[k], h);
    quoted(e(0.01, 'et'), 0.38869, 5e-6);
    quoted(e(0.01, 'trap'), -0.33948, 5e-6);
    quoted(e(1e-5, 'et'), 0.38868, 5e-6);
    quoted(e(1e-5, 'trap'), -0.33946, 5e-6);
    quoted((M0 * vb * vb) / (2 * F), 21.67, 0.005);
    quoted(E1_NO_LOAD.e.ev.et, 0.3889, 5e-5);
    quoted(E1_NO_LOAD.e.ev.trap, -0.3396, 5e-5);
  });

  it('the ladder converges: 0.388694 and −0.339483 at 3,840 Hz, within 4e-6 of the closed form', () => {
    const F = 10687.5;
    const vb = P.evBoundarySpeedMps(P.EV_BASE_RPM);
    const cf = (m) => evNoLoadQuarterMile(m, F, vb);
    const h = 0.01;
    const eEt = central(cf(M0 * (1 + h)).et, cf(M0 * (1 - h)).et, cf(M0).et, h);
    const eTrap = central(cf(M0 * (1 + h)).trap, cf(M0 * (1 - h)).trap, cf(M0).trap, h);
    const sim = elasticities(P, 'massKg', h, { vehicle: NO_LOAD, hz: 3840 });
    quoted(sim.e.ev.et, 0.388694, 5e-7);
    quoted(sim.e.ev.trap, -0.339483, 5e-7);
    assert.ok(Math.abs(sim.e.ev.et - eEt) < 4e-6, `ET ${sim.e.ev.et} vs ${eEt}`);
    assert.ok(Math.abs(sim.e.ev.trap - eTrap) < 4e-6, `trap ${sim.e.ev.trap} vs ${eTrap}`);
  });

  it('the ladder table: 1.001 / 1.023 / 0.921; 0.389 / 0.379 / 0.342; −0.340 / −0.304 / −0.317 (60 Hz, h = 1 %)', () => {
    quoted(E1_NO_LOAD.e.ev.t100, 1.001, 5e-4);
    quoted(E1_NO_LOAD.e.ev.et, 0.389, 5e-4);
    quoted(E1_NO_LOAD.e.ev.trap, -0.34, 5e-4);
    quoted(E1.e.ev.t100, 1.023, 5e-4);
    quoted(E1.e.ev.et, 0.379, 5e-4);
    quoted(E1.e.ev.trap, -0.304, 5e-4);
    quoted(E1.e.ice.t100, 0.921, 5e-4);
    quoted(E1.e.ice.et, 0.342, 5e-4);
    quoted(E1.e.ice.trap, -0.317, 5e-4);
  });
});

describe('Slice 13a, check 1 (tutorial)', () => {
  it('1.1: −0.304 means about 0.14 m/s (0.52 km/h) slower at the line per 1 % of mass', () => {
    const dv = -E1.e.ev.trap * 0.01 * BASE.ev.trap;
    quoted(dv, 0.14, 0.005);
    quoted(dv * 3.6, 0.52, 0.005);
  });

  it('1.2: ICE 5.957634 / 6.013012 / 6.068378 s → 0.110744/0.120260 = 0.921', () => {
    quoted(DOWN.ice.t100, 5.957634, 5e-7);
    quoted(BASE.ice.t100, 6.013012, 5e-7);
    quoted(UP.ice.t100, 6.068378, 5e-7);
    quoted(UP.ice.t100 - DOWN.ice.t100, 0.110744, 1e-6);
    quoted(0.02 * BASE.ice.t100, 0.12026, 5e-7);
  });

  it('1.4: no road load, EV time to 60 km/h has E = 1.000000 (16.667 m/s < v_b); time to 50 m 0.4753 closed form (h = 1 %), 0.4756 at 60 Hz', () => {
    quoted(60 / 3.6, 16.667, 5e-4);
    assert.ok(60 / 3.6 < P.evBoundarySpeedMps(P.EV_BASE_RPM));
    const t60 = (m) => timeTo(P, { vehicle: { ...NO_LOAD, massKg: m }, key: 'velocityMps', target: 60 / 3.6 });
    quoted(massE(t60), 1, 5e-7);
    const t50 = (m) => timeTo(P, { vehicle: { ...NO_LOAD, massKg: m }, key: 'distanceM', target: 50 });
    quoted(massE(t50), 0.4756, 5e-5);
    const vb = P.evBoundarySpeedMps(P.EV_BASE_RPM);
    const cf = (m) => evNoLoadQuarterMile(m, 10687.5, vb, 50).et;
    quoted(massE(cf), 0.4753, 5e-5);
  });

  it('1.5: dividing by h instead of 2h returns 2.046 for Example A', () => {
    quoted((UP.ev.t100 - DOWN.ev.t100) / (0.01 * BASE.ev.t100), 2.046, 5e-4);
  });
});

describe('Slice 13a, choosing h (tutorial Equation 2, Why Not, lesson §4)', () => {
  it('60 Hz: the EV 0–100 km/h E is 1.02259 for h = 0.0001 %–0.1 %, 1.02318 at 1 % (0.0006 apart); 960 Hz: 1.02221–1.02228 for h = 0.0001 %–5 %', () => {
    for (const h of [1e-6, 1e-5, 1e-4, 1e-3]) quoted(elasticities(P, 'massKg', h).e.ev.t100, 1.02259, 5e-6, `60 Hz h ${h}`);
    quoted(E1.e.ev.t100, 1.02318, 5e-6);
    quoted(E1.e.ev.t100 - elasticities(P, 'massKg', 1e-4).e.ev.t100, 0.0006, 5e-5);
    for (const h of [1e-6, 1e-5, 1e-4, 1e-3, 1e-2, 5e-2]) {
      const e = elasticities(P, 'massKg', h, { hz: 960 }).e.ev.t100;
      assert.ok(e >= 1.022205 && e < 1.022285, `960 Hz h ${h}: ${e}`);
    }
  });

  it('lesson §4: with road load, at 60 Hz every estimate moves by at most 0.001 for h = 0.01 %–1 %, and by less at 960 Hz', () => {
    for (const car of ['ev', 'ice'])
      for (const m of ['t100', 'et', 'trap']) {
        const col = (j) => LESSON_DATA.grid.default[car][m].slice(0, 3).map((row) => row[j]);
        const spread = (xs) => Math.max(...xs) - Math.min(...xs);
        assert.ok(spread(col(0)) <= 0.001, `${car} ${m} 60 Hz ${spread(col(0))}`);
        assert.ok(spread(col(4)) < spread(col(0)), `${car} ${m} 960 Hz ${spread(col(4))}`);
      }
  });

  it('lesson §3 notes: drag only keeps 0–100 at 1.001 (as no road load) and lowers ET (0.371 vs 0.389); rolling only raises ET (0.397) and 0–100 (1.023); default ET 0.379', () => {
    const g = (c, car, m) => LESSON_DATA.grid[c][car][m][2][0];
    quoted(g('noRolling', 'ev', 't100'), 1.001, 5e-4);
    quoted(g('noRoadLoad', 'ev', 't100'), 1.001, 5e-4);
    quoted(g('noRolling', 'ev', 'et'), 0.371, 5e-4);
    quoted(g('noRoadLoad', 'ev', 'et'), 0.389, 5e-4);
    quoted(g('noDrag', 'ev', 'et'), 0.397, 5e-4);
    quoted(g('noDrag', 'ev', 't100'), 1.023, 5e-4);
    quoted(g('default', 'ev', 'et'), 0.379, 5e-4);
    for (const car of ['ev', 'ice']) {
      assert.ok(Math.abs(g('noRolling', car, 'trap')) < Math.abs(g('noRoadLoad', car, 'trap')), `${car}: drag pulls the trap towards 0`);
      assert.ok(g('noRolling', car, 'et') < g('noRoadLoad', car, 'et'), `${car}: drag pulls ET towards 0`);
    }
  });

  it('lesson prediction 1: rolling resistance adds 0.022 and step error the last 0.001 to the EV\'s 1.023', () => {
    quoted(E1.e.ev.t100 - E1_NO_LOAD.e.ev.t100, 0.022, 5e-4);
    quoted(E1_NO_LOAD.e.ev.t100 - 1, 0.001, 5e-4);
  });
});

describe('Slice 13a, the shift duration, on patched copies of the model', async () => {
  const [S0, S6] = await Promise.all([withShift(0.001), withShift(0.6)]);
  it('lab stage 1(a): ICE ET E = 0.374 (1 ms shifts, no road load), 0.344 (0.3 s shifts, no road load), 0.342 (default)', () => {
    quoted(elasticities(S0, 'massKg', 0.01, { vehicle: NO_LOAD }).e.ice.et, 0.374, 5e-4);
    quoted(E1_NO_LOAD.e.ice.et, 0.344, 5e-4);
    quoted(E1.e.ice.et, 0.342, 5e-4);
  });

  it('check 4.4: with 0.6 s shifts the no-road-load ICE takes 6.343589 s and E = 0.811; with road load 0.836', () => {
    const off = elasticities(S6, 'massKg', 0.01, { vehicle: NO_LOAD });
    quoted(off.base.ice.t100, 6.343589, 5e-7);
    quoted(off.e.ice.t100, 0.811, 5e-4);
    quoted(elasticities(S6, 'massKg', 0.01).e.ice.t100, 0.836, 5e-4);
  });
});

describe('Slice 13a, tutorial §4, Why Not and limitations', () => {
  it('Why Not: 0.0031 s per kg vs 0.28 s per unit of C_d (90 times); per percent mass 65 times (E 1.023 vs 0.016)', () => {
    const cd = elasticities(P, 'dragCoefficient', 0.01);
    const perKg = (E1.e.ev.t100 * BASE.ev.t100) / M0;
    const perCd = (cd.e.ev.t100 * BASE.ev.t100) / P.VEHICLE_PARAMS.dragCoefficient;
    quoted(perKg, 0.0031, 5e-5);
    quoted(perCd, 0.28, 0.005);
    quoted(perCd / perKg, 90, 0.5);
    quoted(cd.e.ev.t100, 0.016, 5e-4);
    quoted(E1.e.ev.t100 / cd.e.ev.t100, 65, 0.5);
  });

  it('limitations: with road load, every measured elasticity agrees within 0.002 across h = 0.01 %–10 % and 60–960 Hz', () => {
    const D = LESSON_DATA;
    assert.deepEqual(D.perturbations, PERTURBATIONS);
    assert.deepEqual(D.rates, RATES_HZ);
    for (const car of ['ev', 'ice'])
      for (const m of ['t100', 'et', 'trap']) {
        const all = D.grid.default[car][m].flat();
        assert.ok(Math.max(...all) - Math.min(...all) < 0.002, `${car} ${m} spread ${Math.max(...all) - Math.min(...all)}`);
      }
  });

  it('limitations: no-road-load EV 0–100 km/h step error 0.00085 / 0.00021 / 0.00005 at 60 / 240 / 960 Hz (first order)', () => {
    const err = (hz) => elasticities(P, 'massKg', 0.01, { vehicle: NO_LOAD, hz }).e.ev.t100 - 1;
    const e60 = err(60);
    const e240 = err(240);
    const e960 = err(960);
    quoted(e60, 0.00085, 5e-6);
    quoted(e240, 0.00021, 5e-6);
    quoted(e960, 0.00005, 5e-6);
    quoted(e60 / e240, 4, 0.3);
    quoted(e240 / e960, 4, 0.3);
  });

  it('limitations: with drag off, the ICE\'s fourth upshift starts near 387 m; its trap "elasticity" ranges from +0.02 to −0.29', () => {
    const store = P.createSimulationStore({ params: { vehicle: CONFIGS.noDrag }, initialControls: { throttle: 1 } });
    const ice = store.getMutableState().ice;
    let onsets = 0;
    let was = false;
    let at = null;
    const watchOnsets = () => {
      store.step(P.FIXED_DT);
      if (ice.isShifting && !was && ++onsets === 4) at = ice.distanceM;
      was = ice.isShifting;
    };
    stepUntil(() => at !== null, watchOnsets, {
      maxSteps: stepsWithin(60, P.FIXED_DT),
      what: 'fourth ICE upshift (limit 60 s)',
      describe: () => `${onsets} upshifts so far, gear ${ice.gear}, v ${ice.velocityMps} m/s, x ${ice.distanceM} m`,
    });
    quoted(at, 387, 0.5);
    const all = LESSON_DATA.grid.noDrag.ice.trap.flat();
    quoted(Math.max(...all), 0.02, 0.005);
    quoted(Math.min(...all), -0.29, 0.005);
  });
});

describe('Slice 13a, before and after B9 (tutorial §4, lesson §6)', () => {
  it('before B9 (fixture from a656374): ICE 0.937, 0.865, 0.955, 0.910, 0.919, 0.921; EV 1.023 at every h', () => {
    const z = FIXTURE.results.zeroTo100S;
    const e = (c) => FIXTURE.params.massPerturbations.map((h, i) => central(z[c].up[i], z[c].down[i], z[c].base, h));
    [0.937, 0.865, 0.955, 0.91, 0.919, 0.921].forEach((q, i) => quoted(e('ice')[i], q, 5e-4, `ice ${i}`));
    e('ev').forEach((x, i) => quoted(x, 1.023, 5e-4, `ev ${i}`));
  });

  it('now: ICE 0.920 at 0.1 %, then 0.921 at 0.5 %–10 %', () => {
    const now = FIXTURE.params.massPerturbations.map((h) => elasticities(P, 'massKg', h).e.ice.t100);
    [0.92, 0.921, 0.921, 0.921, 0.921, 0.921].forEach((q, i) => quoted(now[i], q, 5e-4, `now ${i}`));
  });
});

describe('Slice 13a, check 4 (tutorial)', () => {
  it('4.2: 1.1^(1/3) = 1.03228 (3.23 %); 1 + 0.1/3 = 1.03333; ln 1.1 = 0.0953; ln(1.1)/3 = 0.0318, e^0.0318 = 1.03228', () => {
    quoted(Math.log(1.1) / 3, 0.0318, 5e-5);
    quoted(Math.exp(Math.log(1.1) / 3), 1.03228, 5e-6);
    quoted(1.1 ** (1 / 3), 1.03228, 5e-6);
    quoted(100 * (1.1 ** (1 / 3) - 1), 3.23, 0.005);
    quoted(1 + 0.1 / 3, 1.03333, 5e-6);
    quoted(Math.log(1.1), 0.0953, 5e-5);
  });

  it('4.4: with 0.6 s shifts, (6.34 − 1.2)/6.34 = 0.81; 5.74 + 0.6 = 6.34', () => {
    quoted(5.743589, 5.74, 0.005);
    quoted(5.74 + 0.6, 6.34, 1e-9);
    quoted((6.34 - 1.2) / 6.34, 0.81, 0.005);
  });

  it('4.5 and lesson check 2: 0.01 % of mass moves the EV 0–100 km/h time by about 0.5 ms, against a 16.7 ms step', () => {
    quoted(E1.e.ev.t100 * 1e-4 * BASE.ev.t100 * 1000, 0.5, 0.05);
    quoted(1000 / 60, 16.7, 0.05);
  });
});


describe('Slice 13a, lesson: ELASTICITY_DATA and the hand port', () => {
  const port = LESSON.match(/\/\/ PORT-BEGIN[\s\S]*?\n(\s*var PORT = [\s\S]*?)\n\s*\/\/ PORT-END/)[1];
  const PORT = new Function(`${port}\nreturn PORT;`)();

  it('the embedded ELASTICITY_DATA equals a fresh build from the store and the fixture, exactly', async () => {
    assert.deepEqual(LESSON_DATA, await buildElasticityData(P));
  });

  it('hand port: centralElasticity equals the data script at every h for every car and metric; logSlope of a power law is its exponent', () => {
    for (const h of [0.001, 0.01, 0.05]) {
      const r = elasticities(P, 'massKg', h);
      const up = runMetrics(P, { massKg: M0 * (1 + h) });
      const down = runMetrics(P, { massKg: M0 * (1 - h) });
      for (const car of ['ev', 'ice'])
        for (const m of ['t100', 'et', 'trap']) assert.equal(PORT.centralElasticity(up[car][m], down[car][m], r.base[car][m], h), r.e[car][m]);
    }
    quoted(PORT.logSlope(3 * 2 ** (1 / 3), 3 * 5 ** (1 / 3), 2, 5), 1 / 3, 1e-12);
    quoted(PORT.logSlope(2 ** -0.5, 8 ** -0.5, 2, 8), -0.5, 1e-12);
  });

  it('lesson quizzes: 1.023 % and 0.379 % for 1 % more mass; 0.8955 vs 0.896; 1.1^(1/3) = 1.03228; 2.046; 0.38869 vs 0.3889 and 0.388694', () => {
    quoted(E1.e.ev.t100, 1.023, 5e-4);
    quoted(E1.e.ev.t100 - 1, 0.023, 5e-4);
    quoted(E1.e.ev.et, 0.379, 5e-4);
    assert.match(LESSON, /0\.8955/);
    assert.match(LESSON, /1\.03228/);
    assert.match(LESSON, /2\.046/);
    assert.match(LESSON, /0\.38869/);
  });

  it('lesson §5: the log–log secant of the EV ET over 0.5 m0–2 m0 is 0.380 against the local 0.379', () => {
    const L = LESSON_DATA.logLog.default;
    const s = PORT.logSlope(L[0].ev.et, L[L.length - 1].ev.et, LESSON_DATA.massFactors[0], LESSON_DATA.massFactors[L.length - 1]);
    quoted(s, 0.38, 5e-4);
  });
});

describe('Slice 13a, lab stage 1', () => {
  it('(a) ICE ET 14.113534 / 14.162139 / 14.210455 s → 0.096921 / 0.283243 = 0.342', () => {
    quoted(DOWN.ice.et, 14.113534, 5e-7);
    quoted(BASE.ice.et, 14.162139, 5e-7);
    quoted(UP.ice.et, 14.210455, 5e-7);
    quoted(UP.ice.et - DOWN.ice.et, 0.096921, 1e-6);
    quoted(0.02 * BASE.ice.et, 0.283243, 5e-7);
    quoted(E1.e.ice.et, 0.342, 5e-4);
  });

  it('(b) ICE trap 44.300403 / 44.159611 / 44.020612 m/s → −0.279791 / 0.883192 = −0.316795', () => {
    quoted(DOWN.ice.trap, 44.300403, 5e-7);
    quoted(BASE.ice.trap, 44.159611, 5e-7);
    quoted(UP.ice.trap, 44.020612, 5e-7);
    quoted(UP.ice.trap - DOWN.ice.trap, -0.279791, 1e-6);
    quoted(0.02 * BASE.ice.trap, 0.883192, 5e-7);
    quoted(E1.e.ice.trap, -0.316795, 5e-7);
  });
});

describe('Slice 13a, lab stage 2', () => {
  it('(a) fixture rows: 6.015460 / 6.010885 / 6.004190, 6.035819 / 5.983798, 6.067196 / 5.952446; E 0.937, 0.865, 0.955; up/down ms', () => {
    const z = FIXTURE.results.zeroTo100S.ice;
    quoted(z.base, 6.010885, 5e-7);
    const rows = [
      [6.01546, 6.00419, 0.937, 4.574, 6.696],
      [6.035819, 5.983798, 0.865, 24.933, 27.087],
      [6.067196, 5.952446, 0.955, 56.311, 58.44],
    ];
    rows.forEach(([up, down, e, upMs, downMs], i) => {
      const h = FIXTURE.params.massPerturbations[i];
      quoted(z.up[i], up, 5e-7);
      quoted(z.down[i], down, 5e-7);
      quoted(central(z.up[i], z.down[i], z.base, h), e, 5e-4);
      quoted((z.up[i] - z.base) * 1000, upMs, 5e-4);
      quoted((z.base - z.down[i]) * 1000, downMs, 5e-4);
    });
    quoted(E1.e.ice.t100 * 0.001 * z.base * 1000, 5.5, 0.05);
  });

  // (b): the store's 400 m record taken at the step end (simulationStore.ts L197), on a patched copy.
  it('(b) ET at the step end: base 13.35 s = 801/60; EV E 0, 0, 0.375, 0.375 and ICE 0, 0.588, 0.353, 0.353 at h = 0.01 %, 0.1 %, 1 %, 5 %; ICE 0.294 at 0.2 %', async () => {
    const S = await patchedPhysics('simulationStore.ts', '    timeS: stepStartS + frac * dt,\n', '    timeS: stepStartS + dt,\n');
    const r = (h) => elasticities(S, 'massKg', h);
    quoted(r(0.01).base.ev.et, 13.35, 1e-9);
    quoted(r(0.01).base.ev.et * 60, 801, 1e-9);
    const expected = { 0.0001: [0, 0], 0.001: [0, 0.588], 0.01: [0.375, 0.353], 0.05: [0.375, 0.353] };
    for (const [h, [ev, ice]] of Object.entries(expected)) {
      const x = r(Number(h));
      quoted(x.e.ev.et, ev, 5e-4, `ev ${h}`);
      quoted(x.e.ice.et, ice, 5e-4, `ice ${h}`);
    }
    quoted(r(0.002).e.ice.et, 0.294118, 5e-7);
    quoted(1 / 60 / (2 * 0.001 * 14.1667), 0.588, 5e-4);
  });
});

describe('Slice 13a, lab check 3', () => {
  // The lab's six tests, run against the right body and each wrong body (the vitest counts
  // in the lab table were measured by hand; this reproduces them without vitest).
  const guard = (run, p0, h) => {
    if (!(h > 0 && h < 1)) throw new RangeError('h');
    const y0 = run(p0);
    if (y0 === 0 || !Number.isFinite(y0)) throw new RangeError('y0');
    return y0;
  };
  const BODIES = {
    right: (run, p0, h) => { const y0 = guard(run, p0, h); return (run(p0 * (1 + h)) - run(p0 * (1 - h))) / (2 * h * y0); },
    noTwo: (run, p0, h) => { const y0 = guard(run, p0, h); return (run(p0 * (1 + h)) - run(p0 * (1 - h))) / (h * y0); },
    forward: (run, p0, h) => { const y0 = guard(run, p0, h); return (run(p0 * (1 + h)) - y0) / (h * y0); },
    derivative: (run, p0, h) => { guard(run, p0, h); return (run(p0 * (1 + h)) - run(p0 * (1 - h))) / (2 * h * p0); },
    unguarded: (run, p0, h) => (run(p0 * (1 + h)) - run(p0 * (1 - h))) / (2 * h * run(p0)),
  };
  const evT100 = (m) => timeTo(P, { vehicle: { massKg: m }, key: 'velocityMps', target: KMH_100_MPS });
  const throws = (f) => { try { f(); return false; } catch (e) { return e instanceof RangeError; } };
  const TESTS = [
    (el) => Math.abs(el((p) => 7 * p, 3, 0.01) - 1) < 1e-12,
    (el) => Math.abs(el((p) => 3 * Math.sqrt(p), 2, 1e-3) - 0.5) < 1e-6,
    (el) => Math.abs(el((p) => p ** (-1 / 3), 5, 1e-3) + 1 / 3) < 1e-6,
    (el) => { const a = el((p) => p * p + 4, 2, 1e-3); const b = el((q) => 100 * ((q / 1000) ** 2 + 4), 2000, 1e-3); return Math.abs(a - b) < 1e-9 && a > 0.5; },
    (el) => throws(() => el((p) => p, 1, 0)) && throws(() => el((p) => p, 1, 1)) && throws(() => el(() => 0, 1, 0.01)),
    (el) => Math.abs(el(evT100, 1650, 0.01) - 1.023179) < 5e-7,
  ];
  const failed = (el) => TESTS.map((t, i) => { try { return t(el) ? null : i; } catch { return i; } }).filter((i) => i !== null);

  it('stage 3 table: right 0 failures; no 2: 4 (tests 1, 2, 3, 6); forward: 3 (2, 3, 6); raw derivative: 5 (all but the guard); unguarded: 1 (the guard)', () => {
    assert.deepEqual(failed(BODIES.right), []);
    assert.deepEqual(failed(BODIES.noTwo), [0, 1, 2, 5]);
    assert.deepEqual(failed(BODIES.forward), [1, 2, 5]);
    assert.deepEqual(failed(BODIES.derivative), [0, 1, 2, 3, 5]);
    assert.deepEqual(failed(BODIES.unguarded), [4]);
    assert.deepEqual(failed(() => 0), [0, 1, 2, 3, 4, 5]);
  });

  it('check 3.3: with y and p both rescaled by 1,000 the raw derivative would pass the dimensionless test (4 failures, not 5)', () => {
    const sameScale = (el) => { const a = el((p) => p * p + 4, 2, 1e-3); const b = el((q) => 1000 * ((q / 1000) ** 2 + 4), 2000, 1e-3); return Math.abs(a - b) < 1e-9 && a > 0.5; };
    assert.ok(sameScale(BODIES.derivative));
    assert.ok(sameScale(BODIES.right));
  });

  it('check 3.1: forward difference of √p at h = 1e-3 is 0.49988; 3.2: the mean 1.023179', () => {
    quoted((Math.sqrt(1.001) - 1) / 0.001, 0.49988, 5e-6);
    quoted((1.023262 + 1.023096) / 2, 1.023179, 1e-9);
  });

  it('check 3.4: one step over 2h·y0 at h = 0.2 %: (1/60)/(0.004 × 14.1667) = 0.294; 3.6: 1.023179 at 60 Hz, 1.022211 at 960 Hz', () => {
    quoted(1 / 60 / (0.004 * 14.1667), 0.294, 5e-4);
    quoted(elasticities(P, 'massKg', 0.01, { hz: 960 }).e.ev.t100, 1.022211, 5e-7);
  });
});

describe('Slice 13a, lab stage 4: the fixed-stops transfer', () => {
  it('120/180 = 0.667; 120/240 = 0.5; batch job 4/6 = 0.667 at 1,000 records, 40/42 = 0.952 at 10,000; 8 × 7.5 = 60 min', () => {
    const E = (a, p0, b, h = 0.01) => central(a * p0 * (1 + h) + b, a * p0 * (1 - h) + b, a * p0 + b, h);
    quoted(8 * 7.5, 60, 0);
    quoted(E(1, 120, 60), 0.667, 5e-4);
    quoted(E(1, 120, 120), 0.5, 5e-12);
    quoted(E(0.004, 1000, 2), 0.667, 5e-4);
    quoted(E(0.004, 10000, 2), 0.952, 5e-4);
  });
});
