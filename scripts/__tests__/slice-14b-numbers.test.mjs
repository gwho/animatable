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
import { describe, it } from 'node:test';
import { loadPhysics } from '../lib/physics-bundle.mjs';
import { LATE_RATES_HZ, bookedEvents, buildCouplingData, lateLockUp, launchLedger } from '../lib/slice-14b-coupling-work-data.mjs';

const P = await loadPhysics();
const J = { wheels: 4, input: 0.015, engine: 0.2 };
const R = 0.32;
const G1 = 3.8 * 3.5;
const G2 = 2.4 * 3.5;
const G3 = 1.7 * 3.5;
const radPerS = (rpm) => (rpm * 2 * Math.PI) / 60;
const energyJ = (inertia, omega) => 0.5 * inertia * omega ** 2;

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
      // Late by at most one step: Δm·v·a·h, with a rounded up to 6.1 m/s².
      assert.ok(r.workJ - r.locatedJ < (energyJ(J.engine, (G1 * (7.0548 + 6.1 / r.hz)) / R) - 8597.52) + 0.01);
    }
  });
});

describe('Slice 14b: what the lesson embeds', () => {
  it('traces: rotational energy and running coupling work every 0.1 s for 7 s', async () => {
    const { trace, events } = await buildCouplingData(P);
    assert.equal(trace.rotationalJ.length, 71);
    assert.equal(trace.couplingJ.length, 71);
    assert.equal(trace.couplingJ[0], 0);
    quoted(trace.couplingJ[70], -41482.19, 0.06);
    assert.equal(events.length, 5);
  });
});
