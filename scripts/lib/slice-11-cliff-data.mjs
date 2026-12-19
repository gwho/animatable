/**
 * Slice 11 lesson data: the EV at its 4,500 rpm torque cliff (field weakening
 * off), before B3 and now. Lesson 0011 embeds this as `var CLIFF_DATA = …;`
 * and scripts/__tests__/slice-11-numbers.test.mjs rebuilds it and compares,
 * so the page can drift neither from the store nor from the frozen fixture.
 *
 * Print it:  node scripts/lib/slice-11-cliff-data.mjs
 *
 * before: the historical fixture scripts/historical/before-b3-torque-cliff.json
 *   (contract R20.6, the model at 0b0612e), copied as is.
 * now: the same scenario run on today's store: the speed after every step with
 *   15 s < t ≤ 16 s at each rate, and whether every step of 15–20 s was held.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadPhysics } from './physics-bundle.mjs';

const FIXTURE = new URL('../historical/before-b3-torque-cliff.json', import.meta.url);

export function readBeforeFixture() {
  return JSON.parse(readFileSync(FIXTURE, 'utf8'));
}

/** Today's store, same scenario and windows as the fixture. */
export function runNow(P, hz, traceS = [15, 16], statsS = [15, 20]) {
  const store = P.createSimulationStore({ initialControls: { throttle: 1, fieldWeakening: false } });
  const { ev } = store.getMutableState();
  const trace = [];
  let allHeld = true;
  for (let k = 1; k <= statsS[1] * hz; k += 1) {
    store.step(1 / hz);
    if (k > traceS[0] * hz && k <= traceS[1] * hz) trace.push(ev.velocityMps);
    if (k > statsS[0] * hz) allHeld &&= ev.isBoundaryHeld;
  }
  return { trace, allHeld };
}

export async function buildCliffData(P) {
  const physics = P ?? (await loadPhysics());
  const before = readBeforeFixture();
  const r = before.results;
  const now = before.stepsHz.map((hz) => runNow(physics, hz, r.speedTrace.windowS, r.minSpeed.windowS));
  return {
    rates: before.stepsHz,
    boundaryMps: physics.evBoundarySpeedMps(4500),
    traceWindowS: r.speedTrace.windowS,
    before: {
      sourceCommit: before.sourceCommit,
      trace: r.speedTrace.byRate,
      min: r.minSpeed.byRate,
      max: r.maxSpeed.byRate,
      mean: r.meanSpeed.byRate,
      flipsPerS: r.accelerationSignFlips.byRate,
    },
    now: { trace: now.map((n) => n.trace), allHeld: now.map((n) => n.allHeld) },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.stdout.write(JSON.stringify(await buildCliffData()) + '\n');
}
