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
import { readFile } from 'node:fs/promises';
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
const LESSON = await readFile(new URL('../../course/lessons/0014a-why-does-first-gear-feel-heavier.html', import.meta.url), 'utf8');
const LESSON_DATA = JSON.parse(LESSON.match(/var MASS_DATA = (\{.*?\});\n/)[1]);
const portSource = LESSON.match(/\/\/ PORT-BEGIN[\s\S]*?\n(\s*var PORT = [\s\S]*?)\n\s*\/\/ PORT-END/)[1];
const PORT = new Function(`${portSource}\nreturn PORT;`)();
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
    const predicted = percent(predictIceT100Ratio(P, fineOff, ILLUSTRATIVE_INERTIA));
    quoted(predicted, 10.9, 0.005);
    quoted(predicted - measured, 0.01, 0.005);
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

describe('Slice 14a, lesson: MASS_DATA and the hand port', () => {
  it('the embedded MASS_DATA equals a fresh build from the store, exactly', async () => {
    assert.deepEqual(LESSON_DATA, await buildEquivalentMassData(P));
  });

  it('hand port: every gear, clutch state and inertia set equals the production function', () => {
    const sum = (parts) => Object.values(parts).reduce((a, b) => a + b, 0);
    for (const [name, inertia] of Object.entries(INERTIA_SETS)) {
      const params = P.resolveSimParams({ inertia });
      quoted(M + sum(PORT.evExtraKg(inertia, 9, 0.32)), P.equivalentMassKg(params, 'ev'), 1e-9, name);
      RATIOS.forEach((ratio, i) => {
        for (const state of ['locked', 'slipping', 'shift']) {
          const coupling = { gear: i + 1, isShifting: state === 'shift', clutchState: state === 'shift' ? 'open' : state, velocityMps: 1 };
          quoted(M + sum(PORT.iceExtraKg(inertia, ratio, state, 0.32)), P.equivalentMassKg(params, 'ice', coupling, 'D'), 1e-9, `${name} gear ${i + 1} ${state}`);
        }
      });
    }
  });

  it('lesson §3: the engine is worth 22.6 times more in first gear than in sixth', () => {
    quoted((13.3 / 2.8) ** 2, 22.6, 0.05);
  });

  it('check 2: 39.6 kg, the wrong answers 4.4 and 12.7 kg, and 6.2 % with twice the rotor', () => {
    quoted((0.05 * 81) / R2, 39.6, 0.05);
    quoted((0.05 * 9) / R2, 4.4, 0.05);
    quoted((0.05 * 81) / 0.32, 12.7, 0.05);
    quoted((100 * (4 + 0.08 * 81)) / R2 / M, 6.2, 0.05);
    quoted((0.08 * 81) / R2, 63.3, 0.05);
    const off = launch(P, {}).ev.t100;
    quoted(percent(launch(P, { ...ILLUSTRATIVE_INERTIA, evRotorKgM2: 0.08 }).ev.t100 / off), 6.2, 0.05);
  });
});

describe('Slice 14a, tutorial: worked examples', () => {
  it('Example A: 31.25 rad/s, 1,953.125 J, 39.0625 kg at any speed', () => {
    quoted(10 / 0.32, 31.25, 1e-9);
    quoted(0.5 * 4 * 31.25 ** 2, 1953.125, 1e-9);
    for (const v of [10, 30]) quoted((2 * 0.5 * 4 * (v / 0.32) ** 2) / v ** 2, 39.0625, 1e-9);
  });

  it('Example B: engine at 10 m/s in first and second gear', () => {
    const at = (G) => ({ omega: (G * 10) / 0.32, energyJ: 0.5 * 0.2 * ((G * 10) / 0.32) ** 2 });
    const [first, second] = [at(13.3), at(8.4)];
    quoted(first.omega, 415.625, 1e-9);
    quoted((first.omega * 60) / (2 * Math.PI), 3969, 0.5);
    quoted(first.energyJ, 17274.4, 0.05);
    quoted((2 * first.energyJ) / 100, 345.49, 0.005);
    quoted(second.omega, 262.5, 1e-9);
    quoted(second.energyJ, 6890.6, 0.05);
    quoted((2 * second.energyJ) / 100, 137.81, 0.005);
    quoted(first.energyJ / second.energyJ, 2.507, 5e-4);
    quoted(13.3 / 8.4, 1.583, 5e-4);
  });

  it('Example C: every row of the table', () => {
    const t = launch(P, {}).ice.timeS;
    const rows = [['slipping1', 1.05, 1.03938, 1.0913], ['locked1', 1.1833, 1.24877, 1.4777], ['locked2', 2.1667, 1.11346, 2.4125], ['locked3', 1.013, 1.06872, 1.0826]];
    const masses = massByGear(P, ILLUSTRATIVE_INERTIA);
    let total = t.shift;
    quoted(t.shift, 0.6, 5e-5);
    for (const [key, timeS, factor, predictedS] of rows) {
      const row = masses[Number(key.at(-1)) - 1];
      const f = (key.startsWith('locked') ? row.lockedKg : row.slippingKg) / M;
      quoted(t[key], timeS, 5e-5, key);
      quoted(f, factor, 5e-6, key);
      quoted(t[key] * f, predictedS, 5e-5, key);
      total += t[key] * f;
    }
    quoted(total, 6.6642, 5e-5);
    quoted(1.4777 - 1.1833, 0.294, 5e-4);
    quoted(6.6642 - 6.013, 0.651, 5e-4);
    assert.ok(t.locked1 / 6.013 < 0.2);
  });

  it('Equation 2: the EV\'s first step, 10,493.26 N: 6.0982 m/s² instead of 6.3596', () => {
    const accel = (inertia) => {
      const store = P.createSimulationStore({ params: { inertia }, initialControls: { throttle: 1 } });
      store.step(1 / 60);
      const { ev } = store.getMutableState();
      return { a: ev.velocityMps * 60, netN: ev.forces.netN };
    };
    quoted(accel({}).a, 6.3596, 5e-5);
    quoted(accel(ILLUSTRATIVE_INERTIA).a, 6.0982, 5e-5);
    quoted(accel(ILLUSTRATIVE_INERTIA).netN, 10493.26, 0.005);
  });
});

describe('Slice 14a, tutorial: wrong approaches, limits and checks', () => {
  const first = M + (4 + 0.215 * 13.3 ** 2) / R2;

  it('G once gives 1,717 kg; first gear\'s factor for the whole run +24.9 %; factors 1.02 to 1.25', () => {
    quoted(M + (4 + 0.215 * 13.3) / R2, 1717, 0.5);
    quoted(percent(first / M), 24.9, 0.05);
    quoted((M + 4 / R2) / M, 1.02, 0.005);
    quoted(first / M, 1.25, 0.005);
  });

  it('first gear pushes 1.58 times harder than second at 1.12 times the mass: about 1.4 times the acceleration', () => {
    const second = M + (4 + 0.215 * 8.4 ** 2) / R2;
    quoted(13.3 / 8.4, 1.58, 0.005);
    quoted(first / second, 1.12, 0.005);
    quoted((13.3 / 8.4) * (second / first), 1.4, 0.05);
  });

  it('limits: charging the 12 % gearbox loss on the reflected engine side lowers first gear\'s factor by 0.027', () => {
    quoted((0.12 * 0.215 * 13.3 ** 2) / R2 / M, 0.027, 5e-4);
  });

  it('L3: the best ratio is 28.4', () => {
    const accel = (G) => G / (M + 4 / R2 + (0.215 * G * G) / R2);
    const best = 0.32 * Math.sqrt((M + 4 / R2) / 0.215);
    quoted(best, 28.4, 0.05);
    assert.ok(accel(best) > accel(best - 0.1) && accel(best) > accel(best + 0.1));
  });

  it('checks 1 and 4: 16 kg behind the gearbox in sixth, 21 %, high-end EV 106.05 kg and +6.43 %, wheels alone 1,689.06 kg', () => {
    quoted((0.215 * 2.8 ** 2) / R2, 16, 0.5);
    quoted((100 * 345.49) / M, 21, 0.5);
    quoted((6 + 0.06 * 81) / R2, 106.05, 0.005);
    quoted((100 * 106.05) / M, 6.43, 0.005);
    quoted(M + 4 / R2, 1689.06, 0.005);
  });
});

describe('Slice 14a, lab', () => {
  it('lab stage 1: third gear slipping 1,694.25 kg, reverse locked 1,986.39 kg', () => {
    const params = P.resolveSimParams({ inertia: ILLUSTRATIVE_INERTIA });
    quoted(P.equivalentMassKg(params, 'ice', { gear: 3, isShifting: false, clutchState: 'slipping', velocityMps: 5 }, 'D'), 1694.25, 0.0051);
    const reverse = P.equivalentMassKg(params, 'ice', { gear: 1, isShifting: false, clutchState: 'locked', velocityMps: -5 }, 'R');
    quoted(reverse, 1986.39, 0.005);
    quoted(M + (4 + 0.215 * 11.9 ** 2) / R2, reverse, 1e-9);
  });

  it('lab stage 2: with G once, the geared parts are worth 27.92 kg instead of 371.40', () => {
    quoted((0.215 * 13.3) / R2, 27.92, 0.005);
    quoted((0.215 * 13.3 ** 2) / R2, 371.4, 0.005);
    quoted(M + (4 + 0.015 * 13.3) / R2, 1691.01, 0.005);
    quoted(M + (4 + 0.215 * 13.3) / R2, 1716.99, 0.005);
  });

  it('lab check 3: sixth gear 1,694.94 kg (10.58 kg short, 343.48 in first); 1,675.98 and 1,671.44 kg', () => {
    const short = (G) => (0.215 * (G * G - G)) / R2;
    quoted(M + (4 + 0.215 * 2.8) / R2, 1694.94, 0.005);
    quoted(short(2.8), 10.58, 0.005);
    quoted(short(13.3), 343.48, 0.0051);
    quoted(M + (0.2 * 13.3) / R2, 1675.98, 0.005);
    quoted(M + (4 + 0.215 * 13.3) / 0.32, 1671.44, 0.005);
  });

  it('lab stage 4: variance 38,900 kg², sd 197.2 kg; weight once 116.8; without pumps 128.1', () => {
    const products = [[100, 1], [40, 2], [3, 50]];
    const total = (rows, power) => rows.reduce((sum, [sd, w]) => sum + sd ** 2 * w ** power, 0);
    assert.equal(total(products, 2), 38900);
    quoted(Math.sqrt(38900), 197.2, 0.05);
    quoted(22500 / 38900, 0.58, 0.005);
    assert.equal(total(products, 1), 13650);
    quoted(Math.sqrt(13650), 116.8, 0.05);
    quoted(Math.sqrt(total(products.slice(0, 2), 2)), 128.1, 0.05);
  });
});

describe('Slice 14a: equivalent mass depends on the coupled set, not on speed', () => {
  const params = P.resolveSimParams({ inertia: ILLUSTRATIVE_INERTIA });
  const lockUpMps = (2800 * 2 * Math.PI * 0.32) / (60 * 8.4); // launch hold speed 2,800 rpm through second gear

  it('counterexample: second gear from 10 to 20 m/s at full throttle, the clutch locks on the way and 137.8125 kg join', () => {
    const store = P.createSimulationStore({ params: { inertia: ILLUSTRATIVE_INERTIA }, initialControls: { throttle: 1 } });
    const { ice } = store.getMutableState();
    const ledger = store.getEnergyLedger().ice;
    for (let n = 0; n < 600 && (ice.gear !== 2 || ice.isShifting); n += 1) store.step(1 / 60);
    store.setVehicleSpeed(10);
    store.step(1 / 60);
    assert.equal(ice.clutchState, 'slipping');

    const seen = [];
    let lockUpWorkJ = 0;
    for (let n = 0; n < 600 && ice.velocityMps < 20; n += 1) {
      assert.equal(ice.gear, 2);
      assert.equal(ice.isShifting, false);
      const kg = P.equivalentMassKg(params, 'ice', ice, 'D');
      if (seen.at(-1)?.kg !== kg) seen.push({ kg, clutch: ice.clutchState });
      const before = ledger.couplingWorkJ;
      store.step(1 / 60);
      lockUpWorkJ += ledger.couplingWorkJ - before;
    }
    assert.ok(ice.velocityMps >= 20);
    assert.deepEqual(seen, [{ kg: 1699.3984375, clutch: 'slipping' }, { kg: 1837.2109375, clutch: 'locked' }]);
    // By hand: the engine's 0.20 kg·m² through G = 8.4, joining at the located lock-up speed.
    quoted((0.2 * 8.4 ** 2) / R2, 137.8125, 1e-9);
    quoted(lockUpMps, 11.1701072, 5e-8);
    quoted(Math.sqrt((2 * lockUpWorkJ) / 137.8125), lockUpMps, 1e-6);
  });

  it('with the clutch locked throughout, speed cancels: every gear has one mass from 10 to 20 m/s', () => {
    for (let gear = 1; gear <= 6; gear += 1) {
      const at = (velocityMps) => P.equivalentMassKg(params, 'ice', { gear, isShifting: false, clutchState: 'locked', velocityMps }, 'D');
      for (const v of [12.5, 15, 20]) assert.equal(at(v), at(10));
    }
  });

  it('the opening quiz fixes the coupled set, and its follow-up quotes the counterexample', () => {
    const text = LESSON.replace(/\s+/g, ' ');
    assert.ok(text.includes('in the same gear, with the clutch locked throughout and the same rotating parts coupled to the wheels. Its equivalent mass…'));
    for (const figure of ['1,699.40 kg', '1,837.21 kg', '137.81 kg', '11.17 m/s']) assert.ok(text.includes(figure), figure);
  });
});

describe('Slice 14a: launch loop and course map', () => {
  it('launch stops with a named car when 100 km/h is out of reach', () => {
    assert.throws(() => launch(P, { evRotorKgM2: 1000 }), /launch: ev did not reach 100 km\/h within 60 s/);
    assert.throws(() => launch(P, { wheelsKgM2: 1e5 }), /launch: ev and ice did not reach 100 km\/h within 60 s/);
  });

  it('the old #slice-14 anchor still lands on the 14a card', async () => {
    const map = await readFile(new URL('../../course/index.html', import.meta.url), 'utf8');
    const card = map.match(/<article class="card" id="slice-14a"[\s\S]*?<\/article>/)[0];
    assert.equal(map.split('id="slice-14"').length, 2);
    assert.ok(card.includes('id="slice-14"'));
  });
});
