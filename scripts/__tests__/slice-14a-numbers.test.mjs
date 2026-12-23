/**
 * Slice 14a (Why Does First Gear Make the Car Feel Heavier?): every number the
 * course quotes, reproduced against the production physics (contract R13.1).
 * Run:
 *
 *   node --test scripts/__tests__/slice-14a-numbers.test.mjs
 *
 * Expected masses are hand calculations: J·G²/r² with the ratios and the wheel
 * radius retyped here, never `equivalentMassKg`. `quoted(actual, expected,
 * halfUnit)` checks a number to half of its last quoted digit, so a physics
 * change that moves a quoted digit fails.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadPhysics } from '../lib/physics-bundle.mjs';
import { ILLUSTRATIVE_INERTIA, INERTIA_SETS, buildEquivalentMassData, launch, massByGear, predictIceT100Ratio } from '../lib/slice-14a-equivalent-mass-data.mjs';

const P = await loadPhysics();
const M = 1650;
const R2 = 0.32 * 0.32;
const RATIOS = [3.8, 2.4, 1.7, 1.3, 1.0, 0.8].map((g) => g * 3.5);

function quoted(actual, expected, halfUnit, label = '') {
  assert.ok(Math.abs(actual - expected) <= halfUnit, `${label} actual ${actual}, quoted ${expected} ± ${halfUnit}`);
}
const percent = (ratio) => 100 * (ratio - 1);

describe('Slice 14a: equivalent mass by hand', () => {
  it('the inertias are the illustrative set of research report R4', () => {
    assert.deepEqual(ILLUSTRATIVE_INERTIA, { wheelsKgM2: 4, gearboxInputKgM2: 0.015, engineKgM2: 0.2, evRotorKgM2: 0.04 });
  });

  it('first gear: wheels +39.0625 kg, input side +25.91 kg, engine +345.49 kg', () => {
    quoted(4 / R2, 39.0625, 1e-9);
    quoted((0.015 * RATIOS[0] ** 2) / R2, 25.91, 0.005);
    quoted((0.2 * RATIOS[0] ** 2) / R2, 345.49, 0.005);
  });

  it('every gear, clutch slipping and locked: the store agrees with J·G²/r² by hand', () => {
    const quotedKg = [[1714.97, 2060.46], [1699.4, 1837.21], [1694.25, 1763.39], [1692.1, 1732.53], [1690.86, 1714.78], [1690.21, 1705.52]];
    const rows = massByGear(P, ILLUSTRATIVE_INERTIA);
    assert.equal(rows.length, 6);
    rows.forEach((row, i) => {
      quoted(row.slippingKg, M + (4 + 0.015 * RATIOS[i] ** 2) / R2, 1e-9, `gear ${i + 1}`);
      quoted(row.lockedKg, M + (4 + 0.215 * RATIOS[i] ** 2) / R2, 1e-9, `gear ${i + 1}`);
      quoted(row.slippingKg, quotedKg[i][0], 0.0051);
      quoted(row.lockedKg, quotedKg[i][1], 0.0051);
    });
  });
});

describe('Slice 14a: predicting 0–100 km/h', () => {
  const off = launch(P, {});
  const on = launch(P, ILLUSTRATIVE_INERTIA);

  it('EV: 5.0252 s → 5.2408 s, +4.289 %; the mass factor alone predicts +4.285 %', () => {
    quoted(off.ev.t100, 5.0252, 5e-5);
    quoted(on.ev.t100, 5.2408, 5e-5);
    quoted(percent(on.ev.t100 / off.ev.t100), 4.289, 5e-4);
    quoted(percent((M + (4 + 0.04 * 81) / R2) / M), 4.285, 5e-4);
  });

  it('ICE: 6.0130 s → 6.6684 s, +10.90 %; time per gear × mass factor predicts +10.83 %', () => {
    quoted(off.ice.t100, 6.013, 5e-5);
    quoted(on.ice.t100, 6.6684, 5e-5);
    quoted(percent(on.ice.t100 / off.ice.t100), 10.9, 0.005);
    const factor = (perG2) => (M + (4 + perG2) / R2) / M;
    const t = off.ice.timeS;
    const byHand =
      (t.slipping1 * factor(0.015 * RATIOS[0] ** 2) +
        t.locked1 * factor(0.215 * RATIOS[0] ** 2) +
        t.locked2 * factor(0.215 * RATIOS[1] ** 2) +
        t.locked3 * factor(0.215 * RATIOS[2] ** 2) +
        t.shift) / off.ice.t100;
    quoted(percent(byHand), 10.83, 0.005);
    quoted(predictIceT100Ratio(P, off, ILLUSTRATIVE_INERTIA), byHand, 1e-12);
  });

  it('the time in each state adds up to the 0–100 km/h time', () => {
    const total = Object.values(off.ice.timeS).reduce((a, b) => a + b, 0);
    quoted(total, off.ice.t100, 1e-9);
  });

  it('at 960 Hz the prediction and the simulator agree to 0.02 percentage points', () => {
    const fineOff = launch(P, {}, 960);
    const fineOn = launch(P, ILLUSTRATIVE_INERTIA, 960);
    const measured = percent(fineOn.ice.t100 / fineOff.ice.t100);
    quoted(measured, 10.89, 0.005);
    quoted(percent(predictIceT100Ratio(P, fineOff, ILLUSTRATIVE_INERTIA)), measured, 0.02);
  });
});

describe('Slice 14a: the illustrative values and their range (R4)', () => {
  it('low and high ends: wheels 3.2–6, gearbox input 0.01–0.02, engine 0.12–0.3, rotor 0.03–0.06 kg·m²', () => {
    assert.deepEqual(INERTIA_SETS.low, { wheelsKgM2: 3.2, gearboxInputKgM2: 0.01, engineKgM2: 0.12, evRotorKgM2: 0.03 });
    assert.deepEqual(INERTIA_SETS.illustrative, ILLUSTRATIVE_INERTIA);
    assert.deepEqual(INERTIA_SETS.high, { wheelsKgM2: 6, gearboxInputKgM2: 0.02, engineKgM2: 0.3, evRotorKgM2: 0.06 });
  });

  it('first gear, clutch locked, by hand: mass factor 1.15 to 1.37, 1.25 at the illustrative values', () => {
    const factor = (s) => (M + (s.wheelsKgM2 + (s.gearboxInputKgM2 + s.engineKgM2) * RATIOS[0] ** 2) / R2) / M;
    quoted(factor(INERTIA_SETS.low), 1.155, 5e-5);
    quoted(factor(INERTIA_SETS.illustrative), 1.2488, 5e-5);
    quoted(factor(INERTIA_SETS.high), 1.3705, 5e-5);
  });

  it('0–100 km/h over the range: EV +3.34 to +6.43 %, ICE +7.02 to +16.20 %', () => {
    const off = launch(P, {});
    const change = (set, car) => percent(launch(P, INERTIA_SETS[set])[car].t100 / off[car].t100);
    quoted(change('low', 'ev'), 3.34, 0.0051);
    quoted(change('high', 'ev'), 6.43, 0.0051);
    quoted(change('low', 'ice'), 7.02, 0.0051);
    quoted(change('high', 'ice'), 16.2, 0.0051);
  });

  it('one part at a time, ICE: wheels +2.12 %, gearbox input +0.86 %, engine +7.92 %', () => {
    const off = launch(P, {});
    const alone = (key) => percent(launch(P, { [key]: ILLUSTRATIVE_INERTIA[key] }).ice.t100 / off.ice.t100);
    quoted(alone('wheelsKgM2'), 2.12, 0.005);
    quoted(alone('gearboxInputKgM2'), 0.86, 0.005);
    quoted(alone('engineKgM2'), 7.92, 0.005);
  });
});

describe('Slice 14a: what the lesson embeds', () => {
  it('each inertia set carries its own masses, runs and prediction', async () => {
    const data = await buildEquivalentMassData(P);
    assert.deepEqual(Object.keys(data.sets), ['low', 'illustrative', 'high']);
    quoted(data.sets.illustrative.evKg, 1720.703125, 1e-6);
    quoted(percent(data.sets.illustrative.icePredictedRatio), 10.83, 0.005);
    quoted(data.sets.high.gears[0].lockedKg, M + (6 + 0.32 * 176.89) / R2, 1e-3);
  });

  it('the speed traces start at rest, rise, and pass 100 km/h where the runs say', async () => {
    const { trace, off, sets } = await buildEquivalentMassData(P);
    for (const [key, t100] of [['evOff', off.ev.t100], ['evOn', sets.illustrative.on.ev.t100], ['iceOff', off.ice.t100], ['iceOn', sets.illustrative.on.ice.t100]]) {
      const v = trace[key];
      assert.equal(v[0], 0);
      const i = v.findIndex((x) => x >= 100);
      assert.ok(i * trace.everyS >= t100 - 1e-9 && (i - 1) * trace.everyS < t100, `${key}: 100 km/h between samples ${i - 1} and ${i}, run says ${t100} s`);
    }
  });
});
