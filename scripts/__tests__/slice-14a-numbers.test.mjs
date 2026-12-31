/**
 * Slice 14a (Why Does First Gear Make the Car Feel Heavier?): every number the
 * course quotes, reproduced against the production physics (contract R13.1).
 * Run:
 *
 *   node --test scripts/__tests__/slice-14a-numbers.test.mjs
 *
 * Expected masses are hand calculations: J·G²/r² with the ratios and the wheel
 * radius retyped here, never `equivalentMassKg`. Effective inertia is the hand calculation M + η·ΣJG²/r²
 * with η retyped, never `driveForceN`. `quoted(actual, expected,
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
const [ETA_ICE, ETA_EV] = [0.88, 0.95];
/** Equation 2: extra mass that resists acceleration, wheels in full and the parts in front of the gears at η. */
const effectiveExtraKg = (wheels, gearedPerG2, eta) => (wheels + eta * gearedPerG2) / R2;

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

describe('Slice 14a: the effective inertia (Equation 2, B11)', () => {
  it('first gear locked: K = 371.40 kg, m_eq = 2,060.46 kg, m_eff = 2,015.89 kg; the data script agrees with M + ηK in every gear', () => {
    quoted((0.215 * RATIOS[0] ** 2) / R2, 371.4, 0.005);
    quoted(M + 4 / R2 + 0.88 * 371.4, 2015.89, 0.005);
    massByGear(P, ILLUSTRATIVE_INERTIA).forEach((row, i) => {
      quoted(row.lockedEffectiveKg, M + effectiveExtraKg(4, 0.215 * RATIOS[i] ** 2, ETA_ICE), 1e-9, `gear ${i + 1}`);
      quoted(row.slippingEffectiveKg, M + effectiveExtraKg(4, 0.015 * RATIOS[i] ** 2, ETA_ICE), 1e-9, `gear ${i + 1}`);
    });
  });

  it('the simulator accelerates by ΣF/m_eff, not ΣF/m_eq: ICE in first gear, clutch locked', () => {
    const store = P.createSimulationStore({ params: { inertia: ILLUSTRATIVE_INERTIA }, initialControls: { throttle: 1 } });
    const { ice } = store.getMutableState();
    for (let n = 0; n < 600 && ice.clutchState !== 'locked'; n += 1) store.step(1 / 60);
    const v = ice.velocityMps;
    store.step(1 / 60);
    assert.equal(ice.gear, 1);
    const roadN = P.computeLongitudinalForces(0, v, 0, P.VEHICLE_PARAMS).netN;
    const sumF = (ETA_ICE * ice.engineTorqueNm * RATIOS[0]) / 0.32 + roadN;
    quoted((ice.velocityMps - v) * 60, sumF / 2015.8944140625, 1e-9);
    assert.ok(Math.abs((ice.velocityMps - v) * 60 - sumF / 2060.46240234375) > 0.05);
  });

  it('where the energy goes: over a launch the gears lose (1/η − 1) of what they deliver, and stored energy uses m_eq', () => {
    const store = P.createSimulationStore({ params: { inertia: ILLUSTRATIVE_INERTIA }, initialControls: { throttle: 1 } });
    const { ev } = store.getMutableState();
    for (let n = 0; n < 60; n += 1) store.step(1 / 60);
    const l = store.getEnergyLedger().ev;
    quoted(l.kineticEnergyJ + l.rotationalKineticEnergyJ, 0.5 * 1720.703125 * ev.velocityMps ** 2, 1e-6);
    // Work reaching the car and wheels: their energy plus what road load took. No production loss formula.
    const deliveredJ = 0.5 * 1689.0625 * ev.velocityMps ** 2 - l.aeroWorkJ - l.rollingWorkJ;
    quoted(l.drivelineLossJ, deliveredJ * (1 / ETA_EV - 1), 1e-6);
  });
});

describe('Slice 14a: predicting 0–100 km/h', () => {
  const off = launch(P, {});
  const on = launch(P, ILLUSTRATIVE_INERTIA);

  it('EV: 5.0252 s → 5.2359 s, +4.193 %; the factor m_eff/m alone predicts +4.189 %', () => {
    quoted(off.ev.t100, 5.0252, 5e-5);
    quoted(on.ev.t100, 5.2359, 5e-5);
    quoted(percent(on.ev.t100 / off.ev.t100), 4.193, 5e-4);
    quoted(M + effectiveExtraKg(4, 0.04 * 81, ETA_EV), 1719.12, 0.005);
    quoted((100 * effectiveExtraKg(4, 0.04 * 81, ETA_EV)) / M, 4.189, 5e-4);
  });

  it('ICE: 6.0130 s → 6.6050 s, +9.85 %; time per gear × factor predicts +9.79 % (with m_eq: +10.83 %)', () => {
    quoted(off.ice.t100, 6.013, 5e-5);
    quoted(on.ice.t100, 6.605, 5e-5);
    quoted(percent(on.ice.t100 / off.ice.t100), 9.85, 0.005);
    const t = off.ice.timeS;
    const byHand = (eta) => {
      const factor = (perG2) => 1 + effectiveExtraKg(4, perG2, eta) / M;
      return (
        (t.slipping1 * factor(0.015 * RATIOS[0] ** 2) +
          t.locked1 * factor(0.215 * RATIOS[0] ** 2) +
          t.locked2 * factor(0.215 * RATIOS[1] ** 2) +
          t.locked3 * factor(0.215 * RATIOS[2] ** 2) +
          t.shift) / off.ice.t100
      );
    };
    quoted(percent(byHand(ETA_ICE)), 9.79, 0.005);
    quoted(percent(byHand(1)), 10.83, 0.005, 'ΣF/m_eq, the wrong approach');
    quoted(predictIceT100Ratio(P, off, ILLUSTRATIVE_INERTIA), byHand(ETA_ICE), 1e-12);
  });

  it('the time in each state adds up to the 0–100 km/h time', () => {
    const total = Object.values(off.ice.timeS).reduce((a, b) => a + b, 0);
    quoted(total, off.ice.t100, 1e-9);
  });

  it('at 960 Hz the prediction and the simulator agree to 0.02 percentage points', () => {
    const fineOff = launch(P, {}, 960);
    const fineOn = launch(P, ILLUSTRATIVE_INERTIA, 960);
    const measured = percent(fineOn.ice.t100 / fineOff.ice.t100);
    quoted(measured, 9.84, 0.005);
    const predicted = percent(predictIceT100Ratio(P, fineOff, ILLUSTRATIVE_INERTIA));
    quoted(predicted, 9.85, 0.005);
    quoted(predicted - measured, 0.01, 0.005);
  });
});

describe('Slice 14a: the illustrative values and their range (R4)', () => {
  it('low and high ends: wheels 3.2–6, gearbox input 0.01–0.02, engine 0.12–0.3, rotor 0.03–0.06 kg·m²', () => {
    assert.deepEqual(INERTIA_SETS.low, { wheelsKgM2: 3.2, gearboxInputKgM2: 0.01, engineKgM2: 0.12, evRotorKgM2: 0.03 });
    assert.deepEqual(INERTIA_SETS.illustrative, ILLUSTRATIVE_INERTIA);
    assert.deepEqual(INERTIA_SETS.high, { wheelsKgM2: 6, gearboxInputKgM2: 0.02, engineKgM2: 0.3, evRotorKgM2: 0.06 });
  });

  it('first gear, clutch locked, by hand: factor m_eff/m 1.139 to 1.330, 1.222 at the illustrative values', () => {
    const factor = (s) => 1 + effectiveExtraKg(s.wheelsKgM2, (s.gearboxInputKgM2 + s.engineKgM2) * RATIOS[0] ** 2, ETA_ICE) / M;
    quoted(factor(INERTIA_SETS.low), 1.1387, 5e-5);
    quoted(factor(INERTIA_SETS.illustrative), 1.2218, 5e-5);
    quoted(factor(INERTIA_SETS.high), 1.3303, 5e-5);
  });

  it('0–100 km/h over the range: EV +3.26 to +6.29 %, ICE +6.38 to +14.64 %', () => {
    const off = launch(P, {});
    const change = (set, car) => percent(launch(P, INERTIA_SETS[set])[car].t100 / off[car].t100);
    quoted(change('low', 'ev'), 3.26, 0.0051);
    quoted(change('high', 'ev'), 6.29, 0.0051);
    quoted(change('low', 'ice'), 6.38, 0.0051);
    quoted(change('high', 'ice'), 14.64, 0.0051);
  });

  it('one part at a time, ICE: wheels +2.12 %, gearbox input +0.76 %, engine +6.97 %', () => {
    const off = launch(P, {});
    const alone = (key) => percent(launch(P, { [key]: ILLUSTRATIVE_INERTIA[key] }).ice.t100 / off.ice.t100);
    quoted(alone('wheelsKgM2'), 2.12, 0.005);
    quoted(alone('gearboxInputKgM2'), 0.76, 0.005);
    quoted(alone('engineKgM2'), 6.97, 0.005);
  });
});

describe('Slice 14a: what the lesson embeds', () => {
  it('each inertia set carries its own masses, runs and prediction', async () => {
    const data = await buildEquivalentMassData(P);
    assert.deepEqual(Object.keys(data.sets), ['low', 'illustrative', 'high']);
    quoted(data.sets.illustrative.evKg, 1720.703125, 1e-6);
    quoted(percent(data.sets.illustrative.icePredictedRatio), 9.79, 0.005);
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
      quoted(PORT.effectiveExtraKg(PORT.evExtraKg(inertia, 9, 0.32), 'ev'), effectiveExtraKg(inertia.wheelsKgM2, inertia.evRotorKgM2 * 81, ETA_EV), 1e-9, name);
      RATIOS.forEach((ratio, i) => {
        for (const state of ['locked', 'slipping', 'shift']) {
          const coupling = { gear: i + 1, isShifting: state === 'shift', clutchState: state === 'shift' ? 'open' : state, velocityMps: 1 };
          const extra = PORT.iceExtraKg(inertia, ratio, state, 0.32);
          const label = `${name} gear ${i + 1} ${state}`;
          quoted(M + sum(extra), P.equivalentMassKg(params, 'ice', coupling, 'D'), 1e-9, label);
          const gearedKgM2 = state === 'shift' ? 0 : inertia.gearboxInputKgM2 + (state === 'locked' ? inertia.engineKgM2 : 0);
          quoted(PORT.effectiveExtraKg(extra, 'ice'), effectiveExtraKg(inertia.wheelsKgM2, gearedKgM2 * ratio ** 2, ETA_ICE), 1e-9, label);
        }
      });
    }
  });

  it('lesson §3: the engine is worth 22.6 times more in first gear than in sixth', () => {
    quoted((13.3 / 2.8) ** 2, 22.6, 0.05);
  });

  it('check 2: 39.6 kg, the wrong answers 4.4 and 12.7 kg, and 6.0 % with twice the rotor', () => {
    quoted((0.05 * 81) / R2, 39.6, 0.05);
    quoted((0.05 * 9) / R2, 4.4, 0.05);
    quoted((0.05 * 81) / 0.32, 12.7, 0.05);
    quoted(effectiveExtraKg(4, 0.08 * 81, ETA_EV), 99.2, 0.05);
    quoted((100 * effectiveExtraKg(4, 0.08 * 81, ETA_EV)) / M, 6, 0.05);
    quoted((0.95 * 0.08 * 81) / R2, 60.1, 0.05);
    quoted((0.08 * 81) / R2, 63.3, 0.05);
    const off = launch(P, {}).ev.t100;
    quoted(percent(launch(P, { ...ILLUSTRATIVE_INERTIA, evRotorKgM2: 0.08 }).ev.t100 / off), 6, 0.05);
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
    const rows = [['slipping1', 1.05, 1711.86, 1.03749, 1.0894], ['locked1', 1.1833, 2015.89, 1.22175, 1.4457], ['locked2', 2.1667, 1819.43, 1.10269, 2.3892], ['locked3', 1.013, 1754.47, 1.06332, 1.0772]];
    const masses = massByGear(P, ILLUSTRATIVE_INERTIA);
    let total = t.shift;
    quoted(t.shift, 0.6, 5e-5);
    for (const [key, timeS, kg, factor, predictedS] of rows) {
      const row = masses[Number(key.at(-1)) - 1];
      const effectiveKg = key.startsWith('locked') ? row.lockedEffectiveKg : row.slippingEffectiveKg;
      const f = effectiveKg / M;
      quoted(effectiveKg, kg, 0.0051, key);
      quoted(t[key], timeS, 5e-5, key);
      quoted(f, factor, 5e-6, key);
      quoted(t[key] * f, predictedS, 5e-5, key);
      total += t[key] * f;
    }
    quoted(total, 6.6014, 5e-5);
    quoted(1.4457 - 1.1833, 0.262, 5e-4);
    quoted(6.6014 - 6.013, 0.588, 5e-4);
    assert.ok(t.locked1 / 6.013 < 0.2);
  });

  it('Equation 2: the EV\'s first step, 10,493.26 N on 1,719.12 kg: 6.1039 m/s² instead of 6.3596', () => {
    const accel = (inertia) => {
      const store = P.createSimulationStore({ params: { inertia }, initialControls: { throttle: 1 } });
      store.step(1 / 60);
      const { ev } = store.getMutableState();
      return { a: ev.velocityMps * 60, netN: ev.forces.netN };
    };
    quoted(accel({}).a, 6.3596, 5e-5);
    quoted(accel({}).netN, 10493.26, 0.005);
    quoted((0.04 * 81) / R2, 31.64, 0.005);
    quoted(10493.26 / (M + effectiveExtraKg(4, 0.04 * 81, ETA_EV)), 6.1039, 5e-5);
    quoted(accel(ILLUSTRATIVE_INERTIA).a, 6.1039, 5e-5);
    // §4: the simulator's netN is m_eq·a, a little more than ΣF.
    quoted(accel(ILLUSTRATIVE_INERTIA).netN, 1720.703125 * accel(ILLUSTRATIVE_INERTIA).a, 1e-6);
  });
});

describe('Slice 14a, tutorial: wrong approaches, limits and checks', () => {
  const first = M + (4 + 0.215 * 13.3 ** 2) / R2;

  it('G once gives 1,717 kg; first gear\'s factor for the whole run +22.2 %; factors 1.02 to 1.22', () => {
    quoted(M + (4 + 0.215 * 13.3) / R2, 1717, 0.5);
    quoted((100 * effectiveExtraKg(4, 0.215 * 13.3 ** 2, ETA_ICE)) / M, 22.2, 0.05);
    quoted((M + 4 / R2) / M, 1.02, 0.005);
    quoted(1 + effectiveExtraKg(4, 0.215 * 13.3 ** 2, ETA_ICE) / M, 1.22, 0.005);
  });

  it('first gear pushes 1.58 times harder than second at 1.11 times the effective inertia: about 1.4 times the acceleration', () => {
    const [one, two] = [13.3, 8.4].map((G) => M + effectiveExtraKg(4, 0.215 * G * G, ETA_ICE));
    quoted(13.3 / 8.4, 1.58, 0.005);
    quoted(one / two, 1.11, 0.005);
    quoted((13.3 / 8.4) * (two / one), 1.4, 0.05);
  });

  it('limits: before B11 first gear\'s factor was 1.249, now 1.222', () => {
    quoted(first / M, 1.249, 5e-4);
    quoted(1 + effectiveExtraKg(4, 0.215 * 13.3 ** 2, ETA_ICE) / M, 1.222, 5e-4);
  });

  it('L3: the best ratio is 30.2', () => {
    const accel = (G) => G / (M + effectiveExtraKg(4, 0.215 * G * G, ETA_ICE));
    const best = 0.32 * Math.sqrt((M + 4 / R2) / (0.88 * 0.215));
    quoted(best, 30.2, 0.05);
    assert.ok(accel(best) > accel(best - 0.1) && accel(best) > accel(best + 0.1));
  });

  it('checks 1 and 4: 16 kg behind the gearbox in sixth, 21 %, high-end EV 103.68 kg and +6.28 %, wheels alone 1,689.06 kg', () => {
    quoted((0.215 * 2.8 ** 2) / R2, 16, 0.5);
    quoted((100 * 345.49) / M, 21, 0.5);
    quoted((6 + 0.06 * 81) / R2, 106.05, 0.005);
    quoted((100 * 106.05) / M, 6.43, 0.005, 'from stored energy');
    quoted(effectiveExtraKg(6, 0.06 * 81, ETA_EV), 103.68, 0.005);
    quoted((100 * 103.68) / M, 6.28, 0.005);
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
