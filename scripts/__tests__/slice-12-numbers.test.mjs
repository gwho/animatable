/**
 * Slice 12 (First-Order Lags Done Right): every number in the tutorial, lesson
 * and lab, reproduced against the production physics (contract R13.1). Run:
 *
 *   node --test scripts/__tests__/slice-12-numbers.test.mjs
 *
 * Production code is the only implementation (src/physics, loaded by
 * scripts/lib/physics-bundle.mjs). The "before B10" numbers come from the
 * historical fixture scripts/historical/before-b10-free-rev.json (R20.6),
 * regenerated from c952614 by `npm run verify:historical`. The lesson's hand
 * port (between PORT-BEGIN and PORT-END in lesson 0012) is evaluated here and
 * compared with the store and with the fixture (R16.3).
 *
 * `quoted(actual, expected, halfUnit)` checks a number to half of its last
 * quoted digit, so a later physics change that moves a quoted digit fails.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import { loadPhysics } from '../lib/physics-bundle.mjs';
import { buildLagData, readBeforeFixture, runNow } from '../lib/slice-12-lag-data.mjs';

const P = await loadPhysics();
const TAU = P.ICE_FREE_REV_TAU_S;
const IDLE = P.ICE_IDLE_RPM;
const U = P.ICE_FREE_REV_MAX_RPM;
const GAP = U - IDLE;
const FIXTURE = readBeforeFixture();
const RATES = FIXTURE.stepsHz;
const before = (hz) => FIXTURE.results.engineRpm.byRate[RATES.indexOf(hz)];

function quoted(actual, expected, halfUnit, label = '') {
  assert.ok(Math.abs(actual - expected) <= halfUnit, `${label} actual ${actual}, quoted ${expected} ± ${halfUnit}`);
}

const exactAlpha = (dt, tau = TAU) => 1 - Math.exp(-dt / tau);
const analytic = (t, n0 = IDLE, u = U, tau = TAU) => u - (u - n0) * Math.exp(-t / tau);
/** The old update (c952614 L209), run from idle at full throttle: rpm after each step. */
function eulerRun(dt, steps, { tau = TAU, clamped = true } = {}) {
  const a = clamped ? Math.min(1, dt / tau) : dt / tau;
  const out = [];
  let n = IDLE;
  for (let k = 0; k < steps; k += 1) {
    n += (U - n) * a;
    out.push(n);
  }
  return out;
}
const atT = (rpm, hz, t) => rpm[Math.round(t * hz) - 1];
const EXACT_03 = analytic(0.3);

const LESSON = await readFile(new URL('../../course/lessons/0012-first-order-lags-done-right.html', import.meta.url), 'utf8');

describe('Slice 12: the model constants the course quotes', () => {
  it('τ = 0.15 s, idle 800 rpm, free-rev target 6,000 rpm, gap 5,200 rpm; the fixture is pinned to c952614', () => {
    assert.equal(TAU, 0.15);
    assert.equal(IDLE, 800);
    assert.equal(U, 6000);
    assert.equal(GAP, 5200);
    assert.equal(FIXTURE.sourceCommit, 'c9526142f84e7a391607fb07f62a604372f23a1a');
    assert.deepEqual(RATES, [10, 30, 60, 120, 240, 480]);
  });
});

describe('Slice 12, the curve (tutorial §1, Equation 2)', () => {
  it('n(τ) = 4,087.03 rpm (63.2 %, 1 − e⁻¹ = 0.632121); n(0.3) = 5,296.26 rpm; 95.0 % after 3τ = 5,741.11 rpm', () => {
    quoted(analytic(TAU), 4087.03, 0.005);
    quoted(1 - Math.exp(-1), 0.632121, 5e-7);
    quoted(100 * (1 - Math.exp(-1)), 63.2, 0.05);
    quoted(EXACT_03, 5296.26, 0.005);
    quoted(100 * (1 - Math.exp(-3)), 95.0, 0.05);
    quoted(analytic(3 * TAU), 5741.11, 0.005);
  });

  it('today\'s store lands on the curve at every step end at every rate (to 1e-9 rpm)', () => {
    for (const hz of RATES) {
      const rpm = runNow(P, hz, 0.6);
      rpm.forEach((n, k) => assert.ok(Math.abs(n - analytic((k + 1) / hz)) < 1e-9, `${hz} Hz step ${k + 1}`));
    }
  });

  it('§4: at the B10 tests\' rates (30, 45, 60, 120 Hz) the measured differences from the curve are below 1e-11 rpm', () => {
    for (const hz of [30, 45, 60, 120]) {
      runNow(P, hz, 0.6).forEach((n, k) => assert.ok(Math.abs(n - analytic((k + 1) / hz)) < 1e-11, `${hz} Hz step ${k + 1}`));
    }
  });
});

describe('Slice 12, worked example A (10 Hz, before and after B10)', () => {
  it('Euler: α_E = 0.666667; gaps 5,200.00, 1,733.33, 577.78; moves 3,466.67, 1,155.56, 385.19; n 4,266.67, 5,422.22, 5,807.41', () => {
    quoted(0.1 / TAU, 0.666667, 5e-7);
    const n = eulerRun(0.1, 3);
    const gaps = [GAP, U - n[0], U - n[1]];
    [5200.0, 1733.33, 577.78].forEach((g, i) => quoted(gaps[i], g, 0.005, `gap ${i + 1}`));
    [3466.67, 1155.56, 385.19].forEach((m, i) => quoted(gaps[i] * (0.1 / TAU), m, 0.005, `move ${i + 1}`));
    [4266.67, 5422.22, 5807.41].forEach((v, i) => quoted(n[i], v, 0.005, `n ${i + 1}`));
    assert.deepEqual(n, before(10).slice(0, 3)); // the fixture, bit for bit
    quoted(n[0], 4267, 0.5); // §1 "4,267 rpm"
  });

  it('exact: α = 0.486583; 3,330.23, 4,629.29, 5,296.26 rpm (the store, §1 "3,330"); Euler 511.15 rpm ahead at 0.3 s', () => {
    quoted(exactAlpha(0.1), 0.486583, 5e-7);
    const n = runNow(P, 10, 0.3);
    [3330.23, 4629.29, 5296.26].forEach((v, i) => quoted(n[i], v, 0.005, `n ${i + 1}`));
    quoted(n[0], 3330, 0.5);
    quoted(before(10)[2] - EXACT_03, 511.15, 0.005);
  });
});

describe('Slice 12, worked example B (one step at 60 Hz)', () => {
  it('α = 0.105161 (e^(−1/9) = 0.894839); n₁ = 1,346.84; Euler α_E = 0.111111, n₁ = 1,377.78, 30.94 ahead', () => {
    quoted(Math.exp(-1 / 9), 0.894839, 5e-7);
    quoted(exactAlpha(1 / 60), 0.105161, 5e-7);
    quoted(runNow(P, 60, 1 / 60)[0], 1346.84, 0.005);
    quoted(1 / 9, 0.111111, 5e-7);
    quoted(before(60)[0], 1377.78, 0.005);
    quoted(before(60)[0] - runNow(P, 60, 1 / 60)[0], 30.94, 0.005);
  });

  it('the factors differ by 0.005950 ≈ ½(1/9)² = 0.006173; with −⅙(1/9)³ = −0.000229 the series gives 0.005944', () => {
    const x = 1 / 9;
    quoted(x - exactAlpha(1 / 60), 0.00595, 5e-7);
    quoted(0.5 * x * x, 0.006173, 5e-7);
    quoted(-(x ** 3) / 6, -0.000229, 5e-7);
    quoted(0.5 * x * x - x ** 3 / 6, 0.005944, 5e-7);
  });
});

describe('Slice 12, Equation 4: the old update\'s error at t = 0.15 s, from the fixture', () => {
  it('111.49, 54.40, 26.88, 13.36 rpm at 60–480 Hz; ratios 2.049, 2.024, 2.012', () => {
    const err = [60, 120, 240, 480].map((hz) => atT(before(hz), hz, 0.15) - analytic(0.15));
    [111.49, 54.4, 26.88, 13.36].forEach((e, i) => quoted(err[i], e, 0.005, `${[60, 120, 240, 480][i]} Hz`));
    [2.049, 2.024, 2.012].forEach((r, i) => quoted(err[i] / err[i + 1], r, 5e-4));
  });
});

describe('Slice 12, check 1 and check 4 (tutorial)', () => {
  it('check 1.2: at 30 Hz α = 0.199263, n₁ = 1,836.17 rpm (before B10: α_E = 0.222222, 1,955.56 rpm)', () => {
    quoted(exactAlpha(1 / 30), 0.199263, 5e-7);
    quoted(runNow(P, 30, 1 / 30)[0], 1836.17, 0.005);
    quoted(2 / 9, 0.222222, 5e-7);
    quoted(before(30)[0], 1955.56, 0.005);
  });

  it('check 1.4: before B10, 5,807.41 at 10 Hz vs 5,375.89 at 60 Hz at 0.3 s, about 430 rpm apart', () => {
    quoted(atT(before(10), 10, 0.3), 5807.41, 0.005);
    quoted(atT(before(60), 60, 0.3), 5375.89, 0.005);
    quoted(atT(before(10), 10, 0.3) - atT(before(60), 60, 0.3), 430, 5);
  });

  it('check 1.5: α = e^(−dt/τ) at 60 Hz closes 89.5 % and reaches 5,453.16 rpm after one step', () => {
    const wrong = Math.exp(-1 / 60 / TAU);
    quoted(100 * wrong, 89.5, 0.05);
    quoted(IDLE + GAP * wrong, 5453.16, 0.005);
  });

  it('check 4.2: two 0.05 s steps (α = 0.283469: 2,274.04, gap 3,725.96, then 3,330.23) equal one 0.1 s step', () => {
    const a = exactAlpha(0.05);
    quoted(a, 0.283469, 5e-7);
    const n1 = IDLE + a * GAP;
    quoted(n1, 2274.04, 0.005);
    quoted(U - n1, 3725.96, 0.005);
    const n2 = n1 + a * (U - n1);
    quoted(n2, 3330.23, 0.005);
    assert.ok(Math.abs(n2 - (IDLE + exactAlpha(0.1) * GAP)) < 1e-9);
    assert.ok(Math.abs((1 - a) ** 2 - Math.exp(-2 / 3)) < 1e-15);
  });

  it('check 4.3 and §4: the clutch\'s τ = 30 s; Δt/τ ≤ 0.0033; 0.000556 at 60 Hz; factors differ by 1.54e-7; error ≤ 5.6e-6', () => {
    assert.equal(P.CLUTCH_COOLING_TAU_S, 30);
    const tau = 30;
    quoted(P.MAX_STEP_DT / tau, 0.0033, 5e-5);
    quoted(1 / 60 / tau, 0.000556, 5e-7);
    quoted(1 / 60 / tau - exactAlpha(1 / 60, tau), 1.54e-7, 5e-10);
    quoted(0.5 * (P.MAX_STEP_DT / tau) ** 2, 5.6e-6, 5e-8);
  });

  it('check 4.4: τ = 0.05 s at 20 Hz: the clamped Euler factor is 1, n(0.1) = 5,296.26, 703.74 rpm ahead', () => {
    const tau = 0.05;
    assert.equal(Math.min(1, 0.05 / tau), 1);
    const n = eulerRun(0.05, 2, { tau });
    assert.deepEqual(n, [U, U]);
    quoted(analytic(0.1, IDLE, U, tau), 5296.26, 0.005);
    quoted(U - analytic(0.1, IDLE, U, tau), 703.74, 0.005);
  });

  it('check 4.5: 120 Hz and 60 Hz differ at 0.3 s by about 1.8e-12 rpm (not bit-equal, far below the 1e-9 tolerance)', () => {
    const d = Math.abs(atT(runNow(P, 120, 0.3), 120, 0.3) - atT(runNow(P, 60, 0.3), 60, 0.3));
    assert.ok(d > 0 && d < 1e-9);
    quoted(d, 1.8e-12, 5e-13);
  });
});

describe('Slice 12, Model Assumptions and Limitations: a ramping target held per step', () => {
  // Target ramps 800 → 6,000 rpm over 0.3 s; each step holds the start-of-step target
  // and applies the exact factor. Continuous: τ·dn/dt = r(t) − n with r(t) = 800 + (5200/0.3)·t,
  // whose solution from n(0) = 800 is n(t) = r(t) − kτ(1 − e^(−t/τ)), k = 5200/0.3 rpm/s.
  const k = GAP / 0.3;
  const continuous = (t) => IDLE + k * t - k * TAU * (1 - Math.exp(-t / TAU));
  const held = (hz) => {
    const dt = 1 / hz;
    let n = IDLE;
    for (let s = 0; s < Math.round(0.3 * hz); s += 1) n += (IDLE + k * s * dt - n) * exactAlpha(dt);
    return n;
  };
  it('3,751.87 continuous; 2,919.84 / 3,624.66 at 10 / 60 Hz; errors −832.03, −127.21, −63.03 (120 Hz), −31.37 (240 Hz)', () => {
    quoted(continuous(0.3), 3751.87, 0.005);
    quoted(held(10), 2919.84, 0.005);
    quoted(held(60), 3624.66, 0.005);
    [[10, -832.03], [60, -127.21], [120, -63.03], [240, -31.37]].forEach(([hz, e]) =>
      quoted(held(hz) - continuous(0.3), e, 0.005, `${hz} Hz`));
  });
});

describe('Slice 12, lesson: LAG_DATA and the hand port', () => {
  const LAG_DATA = JSON.parse(LESSON.match(/var LAG_DATA = (\{.*?\});\n/)[1]);
  const port = LESSON.match(/\/\/ PORT-BEGIN[\s\S]*?\n(\s*var PORT = [\s\S]*?)\n\s*\/\/ PORT-END/)[1];
  const PORT = new Function(`${port}\nreturn PORT;`)();

  it('the embedded LAG_DATA equals a fresh build from the store and the fixture, exactly', async () => {
    assert.deepEqual(LAG_DATA, await buildLagData(P));
  });

  it('hand port: constants equal production; the exact run equals the store and the Euler run equals the fixture at every rate', () => {
    assert.equal(PORT.TAU_S, TAU);
    assert.equal(PORT.IDLE_RPM, IDLE);
    assert.equal(PORT.MAX_RPM, U);
    assert.equal(PORT.target(1), U);
    assert.equal(PORT.target(0), IDLE);
    for (const hz of RATES) {
      const steps = Math.round(0.6 * hz);
      const store = runNow(P, hz, 0.6);
      PORT.run('exact', 1 / hz, steps).forEach((n, i) => assert.ok(Math.abs(n - store[i]) < 1e-9, `${hz} Hz exact ${i}`));
      assert.deepEqual(PORT.run('euler', 1 / hz, steps), before(hz), `${hz} Hz Euler`);
    }
  });

  it('§2 and check 2: unclamped Euler at Δt = 0.2 s: α = 1.333, 7,733.33, 5,422.22, 6,192.59 rpm; clamped jumps to 6,000; exact 4,629.29', () => {
    quoted(0.2 / TAU, 1.333, 5e-4);
    const un = PORT.run('unclamped', 0.2, 3);
    [7733.33, 5422.22, 6192.59].forEach((v, i) => quoted(un[i], v, 0.005));
    assert.equal(PORT.run('euler', 0.2, 1)[0], U);
    quoted(PORT.run('exact', 0.2, 1)[0], 4629.29, 0.005);
  });

  it('§5 split: at 50 ms Euler\'s two steps leave (Δt/τ)² = 0.111111 of the gap more than one step of 2Δt (577.78 rpm); the identity holds up to 75 ms (2Δt = τ)', () => {
    const x = 0.05 / TAU;
    quoted((1 - x) ** 2 - (1 - 2 * x), 0.111111, 5e-7);
    quoted(((1 - x) ** 2 - (1 - 2 * x)) * GAP, 577.78, 0.005);
    assert.ok(Math.abs(2 * (0.075 / TAU) - 1) < 1e-15);
    assert.ok(Math.abs(Math.exp(-x) ** 2 - Math.exp(-2 * x)) < 1e-15);
  });

  it('check 2.4: with τ = 0.3 s, n(0.3) = 4,087.03 rpm', () => {
    quoted(PORT.analytic(0.3, IDLE, U, 0.3), 4087.03, 0.005);
  });
});

describe('Slice 12, lab stage 1 and check 3', () => {
  it('stage 1: before B10 at 30 / 60 / 120 Hz: 5,458.37 / 5,375.89 / 5,335.72 rpm, ahead by 162.11 / 79.64 / 39.46; ratios 2.036, 2.018', () => {
    const errs = [];
    for (const [hz, n, e] of [[30, 5458.37, 162.11], [60, 5375.89, 79.64], [120, 5335.72, 39.46]]) {
      const fixture = atT(before(hz), hz, 0.3);
      const closed = U - GAP * (1 - 1 / (hz * TAU)) ** Math.round(0.3 * hz);
      assert.ok(Math.abs(fixture - closed) < 1e-9, `${hz} Hz closed form`);
      quoted(fixture, n, 0.005, `${hz} Hz`);
      quoted(fixture - EXACT_03, e, 0.005, `${hz} Hz error`);
      errs.push(fixture - EXACT_03);
    }
    quoted(errs[0] / errs[1], 2.036, 5e-4);
    quoted(errs[1] / errs[2], 2.018, 5e-4);
  });

  it('check 3.2: at 120 Hz α = 0.0540405, n₁ = 1,081.01 rpm (old update 1,088.89)', () => {
    quoted(exactAlpha(1 / 120), 0.0540405, 5e-8);
    quoted(runNow(P, 120, 1 / 120)[0], 1081.01, 0.005);
    quoted(before(120)[0], 1088.89, 0.005);
  });

  it('check 3.4: before B10 at 20 Hz: 5,543.48 rpm at 0.3 s, 247.23 rpm ahead', () => {
    const n = atT(eulerRun(0.05, 6), 20, 0.3);
    quoted(n, 5543.48, 0.005);
    quoted(n - EXACT_03, 247.23, 0.005);
  });
});

describe('Slice 12, lab stage 2 and tutorial example C: the old line, applied to a copy of src/physics', async () => {
  // The sabotage replaces drivetrain.ts L212 in a temporary copy of src/physics (the line
  // must occur exactly once), then loads that copy like the historical fixtures do.
  // The working tree is never touched.
  const { cpSync, mkdtempSync, rmSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const { loadPhysicsFrom } = await import('../lib/physics-bundle.mjs');
  const SRC = fileURLToPath(new URL('../../src/physics', import.meta.url));
  const LINE = '      const alpha = 1 - Math.exp(-dt / ICE_FREE_REV_TAU_S);\n';
  const dir = mkdtempSync(join(tmpdir(), 'slice12-'));
  let S;
  try {
    cpSync(SRC, dir, { recursive: true });
    const file = join(dir, 'drivetrain.ts');
    const src = await readFile(file, 'utf8');
    assert.equal(src.split(LINE).length, 2, 'the sabotaged line must occur exactly once');
    writeFileSync(file, src.replace(LINE, '      const alpha = Math.min(1, dt / ICE_FREE_REV_TAU_S);\n'));
    S = await loadPhysicsFrom(join(dir, 'index.ts'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  it('the sabotaged copy reproduces the "before B10" fixture bit for bit at every rate and every step', () => {
    for (const hz of RATES) assert.deepEqual(runNow(S, hz, FIXTURE.results.engineRpm.runS), before(hz), `${hz} Hz`);
  });

  it('its first steps are 4,266.67, 1,955.56, 1,377.78, 1,088.89, 944.44, 872.22 rpm', () => {
    [4266.67, 1955.56, 1377.78, 1088.89, 944.44, 872.22].forEach((v, i) => quoted(runNow(S, RATES[i], 1 / RATES[i])[0], v, 0.005));
  });
});

describe('Slice 12, lab stage 4: the EWMA transfer', () => {
  it('τ = 4.4814 days; weekly α = 0.790285 (not 1.4); 79.0285 after a week either way, 140 with 1.4; 3-day gap α = 0.488', () => {
    const tau = -1 / Math.log(0.8);
    quoted(tau, 4.4814, 5e-5);
    quoted(exactAlpha(1, tau), 0.2, 1e-15);
    const week = 1 - 0.8 ** 7;
    quoted(week, 0.790285, 5e-7);
    quoted(exactAlpha(7, tau), week, 1e-12);
    let s = 0;
    for (let d = 0; d < 7; d += 1) s += 0.2 * (100 - s);
    quoted(s, 79.0285, 5e-5);
    quoted(0 + week * (100 - 0), 79.0285, 5e-5);
    quoted(0 + 7 * 0.2 * (100 - 0), 140, 1e-9);
    quoted(1 - 7 * 0.2, -0.4, 1e-12);
    quoted(1 - 0.8 ** 3, 0.488, 5e-4);
    quoted(7 / tau, 1.562, 5e-4); // Euler's Δt/τ for a week
  });
});
