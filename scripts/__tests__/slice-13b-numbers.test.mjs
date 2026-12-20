/**
 * Slice 13b (Building and Interpreting a Tornado Chart): every number in the
 * tutorial, lesson and lab, reproduced against the production physics
 * (contract R13.1). Run:
 *
 *   node --test scripts/__tests__/slice-13b-numbers.test.mjs
 *
 * Production code is the only simulator (src/physics, loaded by
 * scripts/lib/physics-bundle.mjs); parameters go through SimParams (ADR 0007).
 * The parameter ranges are R2 §9.2's (scripts/lib/slice-13b-tornado-data.mjs
 * RANGES); every output is a run of today's store. The lesson's embedded
 * TORNADO_DATA is rebuilt and compared exactly, and its hand port (between
 * PORT-BEGIN and PORT-END in lesson 0013b) is evaluated here (R16.3).
 *
 * `quoted(actual, expected, halfUnit)` checks a number to half of its last
 * quoted digit, so a later physics change that moves a quoted digit fails.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import { loadPhysics } from '../lib/physics-bundle.mjs';
import { elasticities, runMetrics } from '../lib/slice-13a-elasticity-data.mjs';
import { PARAMS, RANGES, buildTornadoData, rankBySensitivity } from '../lib/slice-13b-tornado-data.mjs';

const P = await loadPhysics();
const V = P.VEHICLE_PARAMS;
const D = await buildTornadoData(P);
const ROW = Object.fromEntries(D.rows.map((r) => [r.key, r]));
const LESSON = await readFile(new URL('../../course/lessons/0013b-building-and-interpreting-a-tornado-chart.html', import.meta.url), 'utf8');
const LESSON_DATA = JSON.parse(LESSON.match(/var TORNADO_DATA = (\{.*?\});\n/)[1]);
const port = LESSON.match(/\/\/ PORT-BEGIN[\s\S]*?\n(\s*var PORT = [\s\S]*?)\n\s*\/\/ PORT-END/)[1];
const PORT = new Function(`${port}\nreturn PORT;`)();

function quoted(actual, expected, halfUnit, label = '') {
  assert.ok(Math.abs(actual - expected) <= halfUnit, `${label} actual ${actual}, quoted ${expected} ± ${halfUnit}`);
}
const DRAG = ['dragCoefficient', 'frontalAreaM2', 'airDensityKgM3'];
const ROLL = ['rollingResistanceCoefficient', 'gravityMps2'];
const dragN = (v) => 0.5 * V.airDensityKgM3 * V.dragCoefficient * V.frontalAreaM2 * v * v;
const ROLL_N = V.rollingResistanceCoefficient * V.massKg * V.gravityMps2;

describe('Slice 13b: the parameters and ranges the course quotes', () => {
  it('six SimParams vehicle keys (wheel radius excluded); R2 §9.2 class-wide ranges with grades M, I, I, M, H, I; gravity 9.78–9.83', () => {
    assert.deepEqual(PARAMS.map((p) => p.key), ['massKg', 'dragCoefficient', 'frontalAreaM2', 'rollingResistanceCoefficient', 'airDensityKgM3', 'gravityMps2']);
    for (const p of PARAMS) assert.ok(p.key in P.DEFAULT_PARAMS.vehicle, p.key);
    assert.deepEqual(Object.keys(RANGES), PARAMS.map((p) => p.key));
    assert.deepEqual(Object.values(RANGES).map((r) => r.confidence), ['M', 'I', 'I', 'M', 'H', 'I']);
    assert.deepEqual([RANGES.gravityMps2.low, RANGES.gravityMps2.high], [9.78, 9.83]);
    // Class-wide bands, not R2's per-car ones: the per-car bands miss the store's defaults.
    for (const k of Object.keys(RANGES)) assert.ok(RANGES[k].low < V[k] && V[k] < RANGES[k].high, k);
    assert.ok(!(1928 <= V.massKg && V.massKg <= 2155), 'EV per-car mass band excludes the default');
    assert.ok(!(0.0053 <= V.rollingResistanceCoefficient && V.rollingResistanceCoefficient <= 0.0075), 'EV per-car C_rr band excludes the default');
  });

  it('§4 table: ranges relative to the default: m −3.8 … +30.6 %, C_rr −55.8 … +10.8 %, C_d −17.9 … +7.1 %, A −8.7 … +4.3 %, ρ −5.0 … +5.5 %', () => {
    const q = (k, lo, hi) => { quoted(100 * ROW[k].uncertainty.lowRel, lo, 0.05, k); quoted(100 * ROW[k].uncertainty.highRel, hi, 0.05, k); };
    q('massKg', -3.8, 30.6);
    q('rollingResistanceCoefficient', -55.8, 10.8);
    q('dragCoefficient', -17.9, 7.1);
    q('frontalAreaM2', -8.7, 4.3);
    q('airDensityKgM3', -5.0, 5.5);
    q('gravityMps2', -0.31, 0.2);
  });
});

describe('Slice 13b, intuition and worked examples (tutorial §1–§2)', () => {
  it('§1: mass moves the EV ET 0.38 % per 1 %, every other parameter less than 0.02 %; the quarter mile ends near 170 km/h', () => {
    quoted(ROW.massKg.e.ev.et, 0.38, 0.005);
    for (const k of [...DRAG, ...ROLL]) assert.ok(ROW[k].e.ev.et < 0.02, k);
    quoted(D.base.ev.trap * 3.6, 170, 1);
  });

  it('Example A: C_d 0.2772 / 0.28 / 0.2828 → ET 13.341506 / 13.343745 / 13.345984; 0.004478 / 0.266875 = 0.0168; mass 22.6 times more', () => {
    const [lo, mid, hi] = [0.99, 1, 1.01].map((f) => runMetrics(P, { dragCoefficient: V.dragCoefficient * f }).ev.et);
    quoted(V.dragCoefficient * 0.99, 0.2772, 1e-12);
    quoted(V.dragCoefficient * 1.01, 0.2828, 1e-12);
    quoted(lo, 13.341506, 5e-7);
    quoted(mid, 13.343745, 5e-7);
    quoted(hi, 13.345984, 5e-7);
    quoted(13.345984 - 13.341506, 0.004478, 1e-9);
    quoted(0.02 * 13.343745, 0.266875, 5e-7);
    quoted(ROW.dragCoefficient.e.ev.et, 0.0168, 5e-5);
    quoted(ROW.massKg.e.ev.et / ROW.dragCoefficient.e.ev.et, 22.6, 0.05);
  });

  it('Example B: EV table; 0–100 km/h ranks rolling above drag, ET and trap rank drag above rolling', () => {
    const e = (k, m) => ROW[k].e.ev[m];
    [[1.023, 0.379, -0.304, 'massKg', 5e-4], [0.0221, 0.0105, -0.014, 'rollingResistanceCoefficient', 5e-5], [0.0156, 0.0168, -0.0446, 'dragCoefficient', 5e-5]].forEach(
      ([t, et, trap, k, tol]) => { quoted(e(k, 't100'), t, tol, k); quoted(e(k, 'et'), et, tol, k); quoted(e(k, 'trap'), trap, tol, k); },
    );
    const r = D.ranking.ev;
    assert.ok(r.t100.indexOf('rollingResistanceCoefficient') < r.t100.indexOf('dragCoefficient'));
    assert.ok(r.et.indexOf('dragCoefficient') < r.et.indexOf('rollingResistanceCoefficient'));
    assert.ok(r.trap.indexOf('dragCoefficient') < r.trap.indexOf('rollingResistanceCoefficient'));
  });

  it('Example B item 3 and lesson quiz: drag 304 N at 27.8 m/s, 889 N at 47.5 m/s; rolling 194 N; equal at 22.2 m/s (80 km/h); 4.6 times at the line', () => {
    quoted(dragN(100 / 3.6), 304, 0.5);
    quoted(dragN(D.base.ev.trap), 889, 0.5);
    quoted(D.base.ev.trap, 47.5, 0.05);
    quoted(ROLL_N, 194, 0.5);
    const vEq = Math.sqrt(ROLL_N / (0.5 * V.airDensityKgM3 * V.dragCoefficient * V.frontalAreaM2));
    quoted(vEq, 22.2, 0.05);
    quoted(vEq * 3.6, 80, 0.5);
    quoted(dragN(D.base.ev.trap) / ROLL_N, 4.6, 0.05);
  });

  it('Example C: C_d, A and ρ give identical elasticities (EV ET 0.016781), C_rr and g too (0.010467), for every car and output', () => {
    // Unrounded, straight from the estimator: the ties are exact, not an artefact of rounding.
    const raw = Object.fromEntries(PARAMS.map(({ key }) => [key, elasticities(P, key, 0.01).e]));
    for (const car of ['ev', 'ice'])
      for (const m of ['t100', 'et', 'trap']) {
        for (const k of DRAG) assert.equal(raw[k][car][m], raw.dragCoefficient[car][m], `raw ${k} ${car} ${m}`);
        assert.equal(raw.gravityMps2[car][m], raw.rollingResistanceCoefficient[car][m], `raw g ${car} ${m}`);
      }
    for (const car of ['ev', 'ice'])
      for (const m of ['t100', 'et', 'trap']) {
        for (const k of DRAG) assert.equal(ROW[k].e[car][m], ROW.dragCoefficient.e[car][m], `${k} ${car} ${m}`);
        assert.equal(ROW.gravityMps2.e[car][m], ROW.rollingResistanceCoefficient.e[car][m], `g ${car} ${m}`);
        assert.notEqual(ROW.massKg.e[car][m], ROW.rollingResistanceCoefficient.e[car][m]);
      }
    quoted(ROW.dragCoefficient.e.ev.et, 0.016781, 5e-7);
    quoted(ROW.rollingResistanceCoefficient.e.ev.et, 0.010467, 5e-7);
  });

  it('Example C and lesson §5: C_d × 1.1 with A ÷ 1.1 changes no output (here bit for bit)', () => {
    for (const car of ['ev', 'ice']) for (const m of ['t100', 'et', 'trap']) assert.equal(D.compensated[car][m], 0, `${car} ${m}`);
  });
});

describe('Slice 13b, the maths (tutorial §3)', () => {
  it('Equation 2 hand check: D = ½ × 1.225 × 0.644 × 47.473207² = 889.0 N; C_d·A = 0.644', () => {
    quoted(V.dragCoefficient * V.frontalAreaM2, 0.644, 5e-12);
    quoted(dragN(47.473207), 889.0, 0.05);
  });

  it('Equation 3: C_d +10 % predicts +0.168 %, store +0.1678 %; mass +10 % predicts +3.79 %, store +3.708 %', () => {
    quoted(100 * ROW.dragCoefficient.e.ev.et * 0.1, 0.168, 5e-4);
    quoted(100 * ROW.dragCoefficient.tornado.high.ev.et, 0.1678, 5e-5);
    quoted(100 * ROW.massKg.e.ev.et * 0.1, 3.79, 0.005);
    quoted(100 * ROW.massKg.tornado.high.ev.et, 3.708, 5e-4);
  });

  it('Equation 4: mass and C_d +10 % together +3.8653 %; OAT sum +3.8757 %; I = −0.0104 %, about 0.3 % of the change', () => {
    const x = D.interaction.ev.et;
    quoted(100 * x.together, 3.8653, 5e-5);
    quoted(100 * x.sumOfParts, 3.8757, 5e-5);
    quoted(100 * (x.together - x.sumOfParts), -0.0104, 5e-5);
    quoted(Math.abs(x.together - x.sumOfParts) / x.together, 0.003, 5e-4);
    const both = runMetrics(P, { massKg: V.massKg * 1.1, dragCoefficient: V.dragCoefficient * 1.1 });
    quoted(both.ev.et / D.base.ev.et - 1, x.together, 1e-6);
  });
});

describe('Slice 13b, check 1 (tutorial)', () => {
  it('1.1: E = 0.0168 means 2.2 ms on 13.34 s per 1 % of C_d', () => {
    quoted(ROW.dragCoefficient.e.ev.et * 0.01 * D.base.ev.et * 1000, 2.2, 0.05);
  });

  it('1.2: C_rr 0.01188 / 0.012 / 0.01212 → 5.024109 / 5.025222 / 5.026335 s; 0.002226/0.100504 = 0.0221', () => {
    const [lo, mid, hi] = [0.99, 1, 1.01].map((f) => runMetrics(P, { rollingResistanceCoefficient: V.rollingResistanceCoefficient * f }).ev.t100);
    quoted(lo, 5.024109, 5e-7);
    quoted(mid, 5.025222, 5e-7);
    quoted(hi, 5.026335, 5e-7);
    quoted(5.026335 - 5.024109, 0.002226, 1e-9);
    quoted(0.02 * 5.025222, 0.100504, 5e-7);
    quoted(0.002226 / 0.100504, 0.0221, 5e-5);
  });

  it('1.4: ICE 0–100 km/h rolling 0.0258 above drag 0.0217; trap drag −0.0449 above rolling −0.0166', () => {
    quoted(ROW.rollingResistanceCoefficient.e.ice.t100, 0.0258, 5e-5);
    quoted(ROW.dragCoefficient.e.ice.t100, 0.0217, 5e-5);
    quoted(ROW.dragCoefficient.e.ice.trap, -0.0449, 5e-5);
    quoted(ROW.rollingResistanceCoefficient.e.ice.trap, -0.0166, 5e-5);
  });

  it('1.5 and §3: sorting the signed trap elasticities ranks mass last', () => {
    const signed = [...D.rows].sort((a, b) => b.e.ev.trap - a.e.ev.trap).map((r) => r.key);
    assert.equal(signed.at(-1), 'massKg');
  });

  it('1.6: +30 % mass, Equation 3 says +11.4 %; the run at 2,145 kg gives +10.7 %', () => {
    quoted(100 * ROW.massKg.e.ev.et * 0.3, 11.4, 0.05);
    quoted(V.massKg * 1.3, 2145, 1e-9);
    quoted(100 * (runMetrics(P, { massKg: 2145 }).ev.et / D.base.ev.et - 1), 10.7, 0.05);
  });
});

describe('Slice 13b, sensitivity against uncertainty (tutorial §4, lesson §4)', () => {
  it('EV ET at the range ends: m −1.438 / +10.882 %, C_rr −0.580 / +0.114 %, C_d −0.300 / +0.120 %, A −0.146 / +0.073 %, ρ −0.084 / +0.092 %, g −0.003 / +0.002 %', () => {
    const q = (k, lo, hi) => { quoted(100 * ROW[k].uncertainty.atLow.ev.et, lo, 5e-4, k); quoted(100 * ROW[k].uncertainty.atHigh.ev.et, hi, 5e-4, k); };
    q('massKg', -1.438, 10.882);
    q('rollingResistanceCoefficient', -0.58, 0.114);
    q('dragCoefficient', -0.3, 0.12);
    q('frontalAreaM2', -0.146, 0.073);
    q('airDensityKgM3', -0.084, 0.092);
    q('gravityMps2', -0.003, 0.002);
  });

  it('uncertainty order for EV ET: m, C_rr, C_d, A, ρ, g; C_rr reaches about three times further below the default than C_d; g\'s bar is over 100 times shorter than C_rr\'s', () => {
    const side = (k) => Math.max(Math.abs(ROW[k].uncertainty.atLow.ev.et), Math.abs(ROW[k].uncertainty.atHigh.ev.et));
    const order = PORT.tornadoBars(Object.keys(RANGES).map((k) => ({ key: k, low: ROW[k].uncertainty.atLow.ev.et, high: ROW[k].uncertainty.atHigh.ev.et }))).bars.map((b) => b.key);
    assert.deepEqual(order, ['massKg', 'rollingResistanceCoefficient', 'dragCoefficient', 'frontalAreaM2', 'airDensityKgM3', 'gravityMps2']);
    const width = (k) => ROW[k].uncertainty.atHigh.ev.et - ROW[k].uncertainty.atLow.ev.et;
    assert.ok(Math.abs(width('rollingResistanceCoefficient')) > 100 * Math.abs(width('gravityMps2')));
    assert.ok(side('rollingResistanceCoefficient') > side('dragCoefficient'));
    quoted(ROW.rollingResistanceCoefficient.uncertainty.lowRel / ROW.dragCoefficient.uncertainty.lowRel, 3, 0.15);
  });

  it('lesson §4: with mass hidden, its uncertainty bar is 19 times the longest one shown (EV ET)', () => {
    quoted(ROW.massKg.uncertainty.atHigh.ev.et / Math.abs(ROW.rollingResistanceCoefficient.uncertainty.atLow.ev.et), 19, 0.5);
  });

  it('limitations: Equation 3 at +30.6 % mass overstates the run by about 7 %; spreads: mass < 0.002, drag and rolling groups < 0.0001', () => {
    const lin = ROW.massKg.e.ev.et * ROW.massKg.uncertainty.highRel;
    quoted(lin / ROW.massKg.uncertainty.atHigh.ev.et - 1, 0.07, 0.005);
    const max = (k) => Math.max(...['ev', 'ice'].flatMap((c) => ['t100', 'et', 'trap'].map((m) => ROW[k].spread[c][m])));
    assert.ok(max('massKg') < 0.002, `mass ${max('massKg')}`);
    for (const k of [...DRAG, ...ROLL]) assert.ok(max(k) < 0.0001, `${k} ${max(k)}`);
  });
});

describe('Slice 13b, maths reference entry', () => {
  it('mass at +30.6 %: 11.6 % by Equation 3, 10.9 % by the run; for a product the interaction is Δa·Δb', () => {
    quoted(100 * ROW.massKg.e.ev.et * ROW.massKg.uncertainty.highRel, 11.6, 0.05);
    quoted(100 * ROW.massKg.uncertainty.atHigh.ev.et, 10.9, 0.05);
    quoted(1.1 * 1.1 - 1 - 0.1 - 0.1, 0.1 * 0.1, 1e-15);
  });
});

describe('Slice 13b, check 4 (tutorial)', () => {
  it('4.2: 0.01047 × −55.8 % = −0.584 %, store −0.580 %', () => {
    quoted(ROW.rollingResistanceCoefficient.e.ev.et, 0.01047, 5e-6);
    quoted(100 * ROW.rollingResistanceCoefficient.e.ev.et * ROW.rollingResistanceCoefficient.uncertainty.lowRel, -0.584, 5e-4);
    quoted(100 * ROW.rollingResistanceCoefficient.uncertainty.atLow.ev.et, -0.58, 5e-4);
  });

  it('4.4: a range 0.011–0.013 is ±8.3 %; bar about 0.0105 × 8.3 % = 0.09 %, level with ρ\'s ±0.09 %', () => {
    quoted(100 * (0.011 / 0.012 - 1), -8.3, 0.05);
    quoted(100 * (0.013 / 0.012 - 1), 8.3, 0.05);
    quoted(100 * ROW.rollingResistanceCoefficient.e.ev.et * 0.083, 0.09, 0.005);
  });
});

describe('Slice 13b, lesson: TORNADO_DATA and the hand port', () => {
  it('the embedded TORNADO_DATA equals a fresh build from the store, exactly', () => {
    assert.deepEqual(LESSON_DATA, D);
  });

  it('hand port: rankBySensitivity equals the data script for every car and output, and does not mutate its input', () => {
    const before = D.rows.map((r) => r.key);
    for (const car of ['ev', 'ice'])
      for (const m of ['t100', 'et', 'trap']) {
        assert.deepEqual(PORT.rankBySensitivity(D.rows, car, m), rankBySensitivity(D.rows, car, m));
        assert.deepEqual(D.ranking[car][m], rankBySensitivity(D.rows, car, m));
      }
    assert.deepEqual(D.rows.map((r) => r.key), before);
  });

  it('hand port: tornadoBars sorts by the longest side and sizes the axis to the largest |value|; empty gives 0', () => {
    const { bars, half } = PORT.tornadoBars([{ key: 'p', low: -0.01, high: 0.02 }, { key: 'q', low: -0.05, high: 0.01 }, { key: 'r', low: 0.003, high: -0.004 }]);
    assert.deepEqual(bars.map((b) => b.key), ['q', 'p', 'r']);
    assert.equal(half, 0.05);
    assert.deepEqual(PORT.tornadoBars([]), { bars: [], half: 0 });
  });

  it('check 2: −0.0446 is about 0.021 m/s at 47.47 m/s per 1 %; [10, 9].sort() is [10, 9]', () => {
    quoted(-ROW.dragCoefficient.e.ev.trap * 0.01 * D.base.ev.trap, 0.021, 5e-4);
    assert.deepEqual([10, 9].sort(), [10, 9]);
    assert.deepEqual([1.023, 0.0156, -0.304].sort(), [-0.304, 0.0156, 1.023]);
  });
});

describe('Slice 13b, lab stage 1', () => {
  it('(a) EV 0–100 km/h: 1.023179; drag group 0.015627; rolling group 0.022140; order m > rolling > drag', () => {
    quoted(ROW.massKg.e.ev.t100, 1.023179, 5e-7);
    quoted(ROW.dragCoefficient.e.ev.t100, 0.015627, 5e-7);
    quoted(ROW.rollingResistanceCoefficient.e.ev.t100, 0.02214, 5e-7);
    assert.deepEqual(D.ranking.ev.t100, ['massKg', ...ROLL, ...DRAG]);
  });

  it('(b) ICE trap: −0.316795 > drag group −0.044902 > rolling group −0.016563', () => {
    quoted(ROW.massKg.e.ice.trap, -0.316795, 5e-7);
    quoted(ROW.dragCoefficient.e.ice.trap, -0.044902, 5e-7);
    quoted(ROW.rollingResistanceCoefficient.e.ice.trap, -0.016563, 5e-7);
    assert.deepEqual(D.ranking.ice.trap, ['massKg', ...DRAG, ...ROLL]);
  });
});

describe('Slice 13b, lab stage 2: the colleague\'s rankParams', () => {
  it('prints rolling first and mass last for the trap, reorders the shared rows, and gets ET right', async () => {
    const C = await buildTornadoData(P);
    const rankParams = (rows, car, metric) => rows.sort((a, b) => b.e[car][metric] - a.e[car][metric]).map((r) => r.key);
    assert.deepEqual(rankParams(C.rows, 'ev', 'trap'), [...ROLL, ...DRAG, 'massKg']);
    assert.deepEqual(C.rows.map((r) => r.key), [...ROLL, ...DRAG, 'massKg']);
    assert.deepEqual(rankParams(C.rows, 'ev', 'et'), ['massKg', ...DRAG, ...ROLL]);
  });
});

describe('Slice 13b, lab check 3', () => {
  // The lab's six tests against each body (the node --test counts in the lab table were measured by hand;
  // this reproduces them without the runner).
  const RIGHT_RANK = (rows, car, metric) => [...rows].sort((a, b) => Math.abs(b.e[car][metric]) - Math.abs(a.e[car][metric])).map((r) => r.key);
  const RIGHT_BARS = (items) => {
    const bars = [...items].sort((a, b) => Math.max(Math.abs(b.low), Math.abs(b.high)) - Math.max(Math.abs(a.low), Math.abs(a.high)));
    return { bars, half: bars.reduce((h, b) => Math.max(h, Math.abs(b.low), Math.abs(b.high)), 0) };
  };
  const BODIES = {
    stub: [(rows) => rows.map((r) => r.key), (items) => ({ bars: items, half: 0 })],
    right: [RIGHT_RANK, RIGHT_BARS],
    signed: [(rows, car, metric) => [...rows].sort((a, b) => b.e[car][metric] - a.e[car][metric]).map((r) => r.key), RIGHT_BARS],
    inplace: [(rows, car, metric) => rows.sort((a, b) => Math.abs(b.e[car][metric]) - Math.abs(a.e[car][metric])).map((r) => r.key), RIGHT_BARS],
    text: [(rows, car, metric) => rows.map((r) => Math.abs(r.e[car][metric])).sort().reverse().map((x) => rows.find((r) => Math.abs(r.e[car][metric]) === x).key), RIGHT_BARS],
    signedBars: [RIGHT_RANK, (items) => {
      const bars = [...items].sort((a, b) => Math.max(b.low, b.high) - Math.max(a.low, a.high));
      return { bars, half: bars.reduce((h, b) => Math.max(h, Math.abs(b.low), Math.abs(b.high)), 0) };
    }],
    spreadHalf: [RIGHT_RANK, (items) => {
      const bars = RIGHT_BARS(items).bars;
      return { bars, half: Math.max(...bars.map((b) => Math.abs(b.high - b.low))) };
    }],
  };
  const row = (key, e) => ({ key, e: { ev: { trap: e } } });
  const TESTS = [
    ([rank]) => assert.deepEqual(rank([row('a', 0.1), row('b', -0.5), row('c', 0.3)], 'ev', 'trap'), ['b', 'c', 'a']),
    ([rank]) => { const rows = [row('a', 0.1), row('b', -0.5), row('c', 0.3)]; rank(rows, 'ev', 'trap'); assert.deepEqual(rows.map((r) => r.key), ['a', 'b', 'c']); },
    ([rank]) => assert.deepEqual(rank([row('x', 0.2), row('y', -0.2), row('z', 0.2)], 'ev', 'trap'), ['x', 'y', 'z']),
    ([rank]) => assert.deepEqual(rank(structuredClone(D.rows), 'ev', 'trap'), ['massKg', ...DRAG, ...ROLL]),
    ([, bars]) => { const r = bars([{ key: 'p', low: -0.01, high: 0.02 }, { key: 'q', low: -0.05, high: 0.01 }, { key: 'r', low: 0.003, high: -0.004 }]); assert.deepEqual(r.bars.map((b) => b.key), ['q', 'p', 'r']); assert.equal(r.half, 0.05); },
    ([, bars]) => assert.deepEqual(bars([]), { bars: [], half: 0 }),
  ];
  const failed = (body) => TESTS.map((t, i) => { try { t(body); return null; } catch { return i; } }).filter((i) => i !== null);

  it('stage 3 table: stub 3 (1, 4, 5); right 0; signed 3 (1, 3, 4); in place 1 (2); text 2 (3, 4); signed bars 1 (5); spread half 2 (5, 6)', () => {
    assert.deepEqual(failed(BODIES.stub), [0, 3, 4]);
    assert.deepEqual(failed(BODIES.right), []);
    assert.deepEqual(failed(BODIES.signed), [0, 2, 3]);
    assert.deepEqual(failed(BODIES.inplace), [1]);
    assert.deepEqual(failed(BODIES.text), [2, 3]);
    assert.deepEqual(failed(BODIES.signedBars), [4]);
    assert.deepEqual(failed(BODIES.spreadHalf), [4, 5]);
    quoted(BODIES.spreadHalf[1]([{ key: 'p', low: -0.01, high: 0.02 }, { key: 'q', low: -0.05, high: 0.01 }]).half, 0.06, 1e-12);
  });

  it('check 3.2: C_d +10 % gives ET 13.366134 s, +0.1678 %; Equation 3 +0.1678 %', () => {
    const et = runMetrics(P, { dragCoefficient: V.dragCoefficient * 1.1 }).ev.et;
    quoted(et, 13.366134, 5e-7);
    quoted(100 * (et / D.base.ev.et - 1), 0.1678, 5e-5);
    quoted(100 * ROW.dragCoefficient.e.ev.et * 0.1, 0.1678, 5e-5);
  });

  it('check 3.3: the uncertainty bars of EV ET in order m, C_rr, C_d, A, ρ, g; air density +0.092 %, gravity −0.003 %', () => {
    const order = PORT.tornadoBars(D.rows.map((r) => ({ key: r.key, low: r.uncertainty.atLow.ev.et, high: r.uncertainty.atHigh.ev.et }))).bars.map((b) => b.key);
    assert.deepEqual(order, ['massKg', 'rollingResistanceCoefficient', 'dragCoefficient', 'frontalAreaM2', 'airDensityKgM3', 'gravityMps2']);
    quoted(100 * ROW.airDensityKgM3.uncertainty.atHigh.ev.et, 0.092, 5e-4);
    quoted(100 * ROW.gravityMps2.uncertainty.atLow.ev.et, -0.003, 5e-4);
  });
});

describe('Slice 13b, lab stage 4: the cloud bill', () => {
  it('B = $1,540; E = 0.935 (n, t, c) and 0.065 (S, s); −$360 (−23.4 %), +$720 (+46.8 %), +$200 (+13.0 %); together +$302.40 vs +$288, I = +$14.40', () => {
    const bill = ({ n = 20, t = 720, c = 0.1, S = 5000, s = 0.02 } = {}) => n * t * c + S * s;
    const B = bill();
    quoted(B, 1540, 1e-9);
    const E = (k, v) => (bill({ [k]: v * 1.01 }) - bill({ [k]: v * 0.99 })) / (0.02 * B);
    for (const [k, v] of [['n', 20], ['t', 720], ['c', 0.1]]) quoted(E(k, v), 0.935, 5e-4, k);
    for (const [k, v] of [['S', 5000], ['s', 0.02]]) quoted(E(k, v), 0.065, 5e-4, k);
    quoted(bill({ n: 15 }) - B, -360, 1e-9);
    quoted(100 * (bill({ n: 15 }) / B - 1), -23.4, 0.05);
    quoted(bill({ n: 30 }) - B, 720, 1e-9);
    quoted(100 * (bill({ n: 30 }) / B - 1), 46.8, 0.05);
    quoted(bill({ S: 15000 }) - B, 200, 1e-9);
    quoted(100 * (bill({ S: 15000 }) / B - 1), 13.0, 0.05);
    quoted(bill({ n: 22, c: 0.11 }) - B, 302.4, 1e-9);
    quoted(bill({ n: 22 }) - B + (bill({ c: 0.11 }) - B), 288, 1e-9);
    quoted(bill({ n: 22, c: 0.11 }) - B - 288, 14.4, 1e-9);
  });
});
