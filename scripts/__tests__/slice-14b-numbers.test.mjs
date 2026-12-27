/**
 * Slice 14b (Where Does the Flywheel's Energy Go?): every number the course
 * quotes, reproduced against the production physics (contract R13.1). Run:
 *
 *   node --test scripts/__tests__/slice-14b-numbers.test.mjs
 *
 * Expected energies are hand calculations, ½·J·ω² with the ratios, inertias and
 * threshold speeds retyped here; `equivalentMassKg` is never the oracle.
 * `quoted(actual, expected, halfUnit)` checks a number to half of its last
 * quoted digit, so a physics change that moves a quoted digit fails.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import { simulateUntil, stepUntil } from '../lib/bounded-loop.mjs';
import { loadPhysics } from '../lib/physics-bundle.mjs';
import { ILLUSTRATIVE_INERTIA } from '../lib/slice-14a-equivalent-mass-data.mjs';
import { LATE_RATES_HZ, bookedEvents, buildCouplingData, lateLockUp, launchLedger, loadFaultyPhysics } from '../lib/slice-14b-coupling-work-data.mjs';

const P = await loadPhysics();
const J = { wheels: 4, input: 0.015, engine: 0.2 };
const R = 0.32;
const G1 = 3.8 * 3.5;
const G2 = 2.4 * 3.5;
const G3 = 1.7 * 3.5;
const radPerS = (rpm) => (rpm * 2 * Math.PI) / 60;
const energyJ = (inertia, omega) => 0.5 * inertia * omega ** 2;

const LESSON = await readFile(new URL('../../course/lessons/0014b-where-does-the-flywheels-energy-go.html', import.meta.url), 'utf8');
const LESSON_DATA = JSON.parse(LESSON.match(/var COUPLING_DATA = (\{.*?\});\n/)[1]);
const portSource = LESSON.match(/\/\/ PORT-BEGIN[\s\S]*?\n(\s*var PORT = [\s\S]*?)\n\s*\/\/ PORT-END/)[1];
const PORT = new Function(`${portSource}\nreturn PORT;`)();

/**
 * The launch runs at 1/60 s until the clutch locks (about 1 s in), recording the ICE's
 * speed after each step. Bounded (TD-26): a car whose clutch never locks fails here
 * with its state instead of hanging the run.
 */
const LOCK_UP_LIMIT_S = 10;
function speedsUntilLockUp(store) {
  const ice = store.getMutableState().ice;
  const ledger = store.getEnergyLedger().ice;
  const speeds = [0];
  stepUntil(
    () => ledger.couplingWorkJ !== 0,
    () => {
      store.step(1 / 60);
      speeds.push(ice.velocityMps);
    },
    {
      maxSteps: LOCK_UP_LIMIT_S * 60,
      what: `ICE clutch lock-up, coupling work still 0 J after ${LOCK_UP_LIMIT_S} s at 1/60 s`,
      describe: () => `v ${ice.velocityMps} m/s, clutch ${ice.clutchState}, engine ${ice.engineRpm} rpm`,
    },
  );
  return speeds;
}

/** Full throttle at 1/60 s until the ICE reaches 5.03 m/s (about 0.8 s). Bounded as above. */
const SPEED_LIMIT_S = 10;
function runToSpeed(store, mps) {
  const ice = store.getMutableState().ice;
  simulateUntil(store, 1 / 60, () => !(ice.velocityMps < mps), {
    limitS: SPEED_LIMIT_S,
    what: `ICE speed ${mps} m/s`,
    describe: () => `v ${ice.velocityMps} m/s, a ${ice.accelerationMps2} m/s², clutch ${ice.clutchState}`,
  });
}

function quoted(actual, expected, halfUnit, label = '') {
  assert.ok(Math.abs(actual - expected) <= halfUnit, `${label} actual ${actual}, quoted ${expected} ± ${halfUnit}`);
}

describe('Slice 14b: the five coupling changes of a full-throttle launch', () => {
  const events = bookedEvents(P);

  it('lock-up in, 1→2 out and in, 2→3 out and in, and nothing else', () => {
    assert.deepEqual(events.map((e) => e.kind), ['lock-up', 'shift starts', 'shift ends', 'shift starts', 'shift ends']);
  });

  it('lock-up at 2,800 rpm: the engine brings 8,597.52 J', () => {
    quoted(energyJ(J.engine, radPerS(2800)), 8597.52, 0.005);
    quoted(events[0].workJ, 8597.52, 0.005);
    quoted(events[0].velocityMps, (radPerS(2800) * R) / G1, 1e-6);
  });

  it('each shift starts at 6,200 rpm: engine and input side take 45,315.74 J out', () => {
    quoted(energyJ(J.engine + J.input, radPerS(6200)), 45315.74, 0.005);
    for (const i of [1, 3]) quoted(events[i].workJ, -45315.74, 0.005);
    quoted(events[1].velocityMps, (radPerS(6200) * R) / G1, 1e-6);
    quoted(events[3].velocityMps, (radPerS(6200) * R) / G2, 1e-6);
  });

  it('each shift ends at the lower engine speed of the next gear: 17,957.00 J and 22,594.77 J in', () => {
    [[2, G2, 17957.0], [4, G3, 22594.77]].forEach(([i, G, expected]) => {
      quoted(events[i].workJ, expected, 0.0051);
      quoted(energyJ(J.engine + J.input, (G * events[i].velocityMps) / R), events[i].workJ, 1e-6);
      assert.ok(events[i].velocityMps < events[i - 1].velocityMps, 'the car coasts during the shift');
    });
  });

  it('the coupled masses before and after each change are J·G²/r² by hand', () => {
    const kg = (perG2, G) => 1650 + (J.wheels + perG2 * G ** 2) / R ** 2;
    const all = J.engine + J.input;
    const expected = [[kg(J.input, G1), kg(all, G1)], [kg(all, G1), kg(0, 0)], [kg(0, 0), kg(all, G2)], [kg(all, G2), kg(0, 0)], [kg(0, 0), kg(all, G3)]];
    events.forEach((e, i) => {
      quoted(e.beforeKg, expected[i][0], 1e-9);
      quoted(e.afterKg, expected[i][1], 1e-9);
    });
  });
});

describe('Slice 14b: the ledger over the launch', () => {
  it('7 s: the works, coupling work −41,482.19 J included, equal both kinetic energies; without it the books are 41 kJ out', () => {
    const l = launchLedger(P);
    const works = l.tractiveWorkJ + l.aeroWorkJ + l.rollingWorkJ + l.couplingWorkJ;
    quoted(works, l.kineticEnergyJ + l.rotationalKineticEnergyJ, 1e-6);
    quoted(l.couplingWorkJ, -41482.19, 0.005);
    quoted(bookedEvents(P).reduce((sum, e) => sum + e.workJ, 0), l.couplingWorkJ, 1e-6);
  });

  it('the EV books no coupling work: its rotor never lets go', () => {
    const store = P.createSimulationStore({ params: { inertia: { wheelsKgM2: 4, evRotorKgM2: 0.04 } }, initialControls: { throttle: 1 } });
    for (let n = 0; n < 420; n += 1) store.step(1 / 60);
    assert.equal(store.getEnergyLedger().ev.couplingWorkJ, 0);
  });
});

describe('Slice 14b: a lock-up noticed at the step end', () => {
  it('books too much, by an amount that depends on where the crossing falls in the step, and still balances', async () => {
    const rows = await lateLockUp();
    assert.deepEqual(rows.map((r) => r.hz), LATE_RATES_HZ);
    const at = (hz) => rows.find((r) => r.hz === hz);
    quoted(at(60).workJ, 8738.66, 0.005);
    quoted(at(15).workJ, 9563.67, 0.005);
    for (const r of rows) {
      quoted(r.locatedJ, 8597.52, 0.005);
      assert.ok(r.workJ > r.locatedJ);
      assert.ok(r.maxResidualJ < 1e-6, `${r.hz} Hz residual ${r.maxResidualJ}`);
    }
  });
});

describe('Slice 14b: what the lesson embeds', () => {
  it('traces: rotational energy and running coupling work every 0.1 s for 7 s', async () => {
    const { trace, events } = await buildCouplingData();
    assert.equal(trace.rotationalJ.length, 71);
    assert.equal(trace.couplingJ.length, 71);
    assert.equal(trace.couplingJ[0], 0);
    quoted(trace.couplingJ[70], -41482.19, 0.06);
    assert.equal(events.length, 5);
  });
});

describe('Slice 14b, lesson: COUPLING_DATA, the hand port and check 2', () => {
  it('the embedded COUPLING_DATA equals a fresh build from the store, exactly', async () => {
    assert.deepEqual(LESSON_DATA, await buildCouplingData());
  });

  it('hand port: every entry equals the ledger of the simulator', () => {
    for (const e of bookedEvents(P)) quoted(PORT.couplingWorkJ(e.velocityMps, e.beforeKg, e.afterKg), e.workJ, 1e-6, e.kind);
  });

  it('section 3: the engine comes back at 3,903 and 4,378 rpm', () => {
    const events = bookedEvents(P);
    quoted((((G2 * events[2].velocityMps) / R) * 60) / (2 * Math.PI), 3903, 0.5);
    quoted((((G3 * events[4].velocityMps) / R) * 60) / (2 * Math.PI), 4378, 0.5);
  });

  it('check 2: 12,896 J, the wrong answers 25,793 J and 87.97, and 35 % less energy at 5,000 rpm', () => {
    quoted(energyJ(0.3, radPerS(2800)), 12896, 0.5);
    quoted(2 * energyJ(0.3, radPerS(2800)), 25793, 0.5);
    quoted(0.3 * 293.215, 87.97, 0.01);
    quoted(1 - (5000 / 6200) ** 2, 0.35, 0.005);
    quoted(1 - 5000 / 6200, 0.19, 0.005);
  });
});

describe('Slice 14b, tutorial', () => {
  it('Example A: 293.215 rad/s, 7.0548 m/s, Δm 345.488 kg, 8,597.5 J both ways', () => {
    const v = (radPerS(2800) * R) / G1;
    const dm = (J.engine * G1 ** 2) / R ** 2;
    quoted(radPerS(2800), 293.215, 5e-4);
    quoted(v, 7.0548, 5e-5);
    quoted(dm, 345.488, 5e-4);
    quoted(0.5 * dm * v ** 2, 8597.5, 0.05);
  });

  it('Example B: 649.262 rad/s out, 408.71 rad/s (3,903 rpm) in, net −27,358.7 J; the engine alone loses 25,450 J', () => {
    const [, out, back] = bookedEvents(P);
    quoted(radPerS(6200), 649.262, 5e-4);
    quoted(out.velocityMps, 15.6214, 5e-5);
    quoted(back.velocityMps, 15.5698, 5e-5);
    const omega = (G2 * back.velocityMps) / R;
    quoted(omega, 408.71, 0.005);
    quoted(back.workJ + out.workJ, -27358.7, 0.05);
    quoted(energyJ(J.engine, radPerS(6200)) - energyJ(J.engine, omega), 25450, 0.5);
  });

  it('Example C: the ledger table, to 1 J', () => {
    const l = launchLedger(P);
    const table = { tractiveWorkJ: 812392, aeroWorkJ: -22385, rollingWorkJ: -23310, couplingWorkJ: -41482, kineticEnergyJ: 678581, rotationalKineticEnergyJ: 46635 };
    for (const [key, value] of Object.entries(table)) quoted(l[key], value, 0.5, key);
  });

  it('Equation 2: matched speeds leave 7.0548 m/s; an engine at rest gives 5.8719 m/s and dissipates 7,156 J', () => {
    const v = (radPerS(2800) * R) / G1;
    const m1 = 1650 + (J.wheels + J.input * G1 ** 2) / R ** 2;
    const dm = (J.engine * G1 ** 2) / R ** 2;
    const after = (omegaE) => (m1 * v + ((J.engine * G1) / R) * omegaE) / (m1 + dm);
    quoted(after((G1 * v) / R), v, 1e-12);
    quoted(after(0), 5.8719, 5e-5);
    quoted(v - after(0), 1.18, 0.005);
    quoted(0.5 * m1 * v ** 2 - 0.5 * (m1 + dm) * after(0) ** 2, 7156, 0.5);
  });

  it('checks 1 and 4, limits: 2,149.4 J at 1,400 rpm; 33,556.7 J into the engine; 5.2 to 12.9 kJ', () => {
    quoted(radPerS(1400), 146.608, 5e-4);
    quoted(energyJ(J.engine, radPerS(1400)), 2149.4, 0.05);
    quoted(energyJ(J.engine, radPerS(6200)), 42154.2, 0.05);
    quoted(energyJ(J.engine, radPerS(6200)) - energyJ(J.engine, radPerS(2800)), 33556.7, 0.05);
    quoted(energyJ(0.12, radPerS(2800)) / 1000, 5.2, 0.05);
    quoted(energyJ(0.3, radPerS(2800)) / 1000, 12.9, 0.05);
  });

  it('L3 bound: 6.56 m/s² before the lock-up gives at most 269 J at 60 Hz, and no late lock-up from 15 to 300 Hz exceeds it', async () => {
    const store = P.createSimulationStore({ params: { inertia: ILLUSTRATIVE_INERTIA }, initialControls: { throttle: 1 } });
    const speeds = speedsUntilLockUp(store);
    // The last step contains the lock-up; the one before it is all slip.
    const a = (speeds.at(-2) - speeds.at(-3)) * 60;
    quoted(a, 6.56, 0.005);
    const dm = (J.engine * G1 ** 2) / R ** 2;
    const v = (radPerS(2800) * R) / G1;
    const boundJ = (hz) => 0.5 * dm * ((v + 6.56 / hz) ** 2 - v ** 2);
    quoted(boundJ(60), 269, 0.5);
    quoted((dm * v * 6.56) / 60, 266, 0.5);
    const rows = await lateLockUp(Array.from({ length: 286 }, (_, i) => 15 + i));
    for (const { hz, locatedJ, workJ } of rows) assert.ok(workJ - locatedJ < boundJ(hz) + 1e-6, `${hz} Hz: ${workJ - locatedJ}`);
    // The bound is tight, and the acceleration after the lock-up (about 5.5 m/s²) would not be one.
    assert.ok(rows.some(({ hz, locatedJ, workJ }) => workJ - locatedJ > 0.99 * boundJ(hz)));
  });

  it('limits: lifting to 0.2 at 5.035 m/s sets the engine from 2,800 to 1,998 rpm and books only 4,379.1 J', () => {
    const store = P.createSimulationStore({ params: { inertia: ILLUSTRATIVE_INERTIA }, initialControls: { throttle: 1 } });
    const ice = store.getMutableState().ice;
    const ledger = store.getEnergyLedger().ice;
    runToSpeed(store, 5.03);
    quoted(ice.velocityMps, 5.035, 5e-4);
    quoted(ice.engineRpm, 2800, 1e-6);
    quoted((((G1 * ice.velocityMps) / R) * 60) / (2 * Math.PI), 1998, 0.5);
    store.setControls({ throttle: 0.2 });
    store.step(1 / 60);
    quoted(ledger.couplingWorkJ, 4379.1, 0.05);
    quoted(energyJ(J.engine, radPerS(2800)) - ledger.couplingWorkJ, 4218.4, 0.05);
  });
});

describe('Slice 14b, lab', () => {
  it('lab stage 1: the 2→3 shift nets −22,721 J and the 3→4 shift −18,998 J', () => {
    const [, , , out3, back3, out4, back4] = bookedEvents(P, 60, 12);
    quoted(out3.workJ + back3.workJ, -22721, 0.5);
    quoted(out4.workJ, -45315.7, 0.05);
    quoted(back4.velocityMps, 34.7987, 5e-5);
    quoted((4.55 * back4.velocityMps) / R, 494.79, 0.005);
    quoted(back4.workJ, 26318, 0.5);
    quoted(out4.workJ + back4.workJ, -18998, 0.5);
  });

  it('lab stage 2: fault A doubles the entry; fault B gives 9,009.5, 8,738.7 and 8,604.8 J', async () => {
    quoted(2 * energyJ(J.engine, radPerS(2800)), 17195.0, 0.05);
    const rows = await lateLockUp();
    for (const [hz, workJ] of [[30, 9009.5], [60, 8738.7], [120, 8604.8]]) quoted(rows.find((r) => r.hz === hz).workJ, workJ, 0.05);
  });

  it('lab check 3: an upshift noticed late books −45,823.9, −45,328.1 and −45,544.6 J at 30, 60 and 120 Hz', async () => {
    const late = await loadFaultyPhysics('lateUpshift');
    for (const [hz, workJ] of [[30, -45823.9], [60, -45328.1], [120, -45544.6]]) quoted(bookedEvents(late, hz)[1].workJ, workJ, 0.05);
  });

  it('lab stage 4: the delivery is $4,200 and gains $1,200; booked late, $4,400 and $1,000, and both balance', () => {
    const close = 1400 * 11 - 1000 * 10;
    assert.equal(close, 5400);
    assert.equal(400 * 10.5 + 1000 * 0.5 + 1400 * 0.5, close);
    assert.equal(400 * 10.5, 4200);
    assert.equal(400 * 11 + 1000 * 1, close);
  });
});

describe('Slice 14b: the launch waits are bounded (TD-26)', () => {
  // Planted cars that never get there: with the throttle closed the car stays at rest,
  // so the clutch never locks and 5.03 m/s is never reached. Each wait must fail with
  // the car's state after its limit instead of running for ever.
  const parked = () => P.createSimulationStore({ params: { inertia: ILLUSTRATIVE_INERTIA }, initialControls: { throttle: 0 } });

  it('a clutch that never locks fails after 10 s of simulated time, naming the clutch state', () => {
    const store = parked();
    assert.throws(() => speedsUntilLockUp(store), /ICE clutch lock-up, coupling work still 0 J after 10 s at 1\/60 s: not reached within 600 steps; v 0 m\/s, clutch \w+/);
    assert.ok(Math.abs(store.getMutableState().timeS - 10) < 1e-9, `stopped at ${store.getMutableState().timeS} s`);
  });

  it('a car that never reaches 5.03 m/s fails after 10 s of simulated time, naming its speed', () => {
    const store = parked();
    assert.throws(() => runToSpeed(store, 5.03), /ICE speed 5\.03 m\/s \(limit 10 s of simulated time at dt = 0\.016666666666666666 s\): not reached within 600 steps; v 0 m\/s/);
    assert.ok(Math.abs(store.getMutableState().timeS - 10) < 1e-9, `stopped at ${store.getMutableState().timeS} s`);
  });

  it('the real launch uses a small part of each limit', () => {
    const store = P.createSimulationStore({ params: { inertia: ILLUSTRATIVE_INERTIA }, initialControls: { throttle: 1 } });
    assert.ok(speedsUntilLockUp(store).length - 1 < 0.2 * LOCK_UP_LIMIT_S * 60);
    const second = P.createSimulationStore({ params: { inertia: ILLUSTRATIVE_INERTIA }, initialControls: { throttle: 1 } });
    runToSpeed(second, 5.03);
    assert.ok(second.getMutableState().timeS < 0.2 * SPEED_LIMIT_S);
  });
});
