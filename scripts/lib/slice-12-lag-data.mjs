/**
 * Slice 12 lesson data: the ICE free-revving in Neutral at full throttle,
 * before B10 and now. Lesson 0012 embeds this as `var LAG_DATA = …;` and
 * scripts/__tests__/slice-12-numbers.test.mjs rebuilds it and compares, so the
 * page can drift neither from the store nor from the frozen fixture.
 *
 * Print it:  node scripts/lib/slice-12-lag-data.mjs
 *
 * before: from the historical fixture scripts/historical/before-b10-free-rev.json
 *   (contract R20.6, the model at c952614): the engine speed at t = 0.15 s and
 *   t = 0.3 s where a step ends there (null otherwise), and after the first step.
 * now: the same scenario on today's store, at the same instants.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadPhysics } from './physics-bundle.mjs';

const FIXTURE = new URL('../historical/before-b10-free-rev.json', import.meta.url);
export const CHECK_TIMES_S = [0.15, 0.3];

export function readBeforeFixture() {
  return JSON.parse(readFileSync(FIXTURE, 'utf8'));
}

/** Today's store: ICE in Neutral, throttle 1 from idle, `seconds` at `hz`; engine speed after every step. */
export function runNow(P, hz, seconds = 0.6) {
  const store = P.createSimulationStore({ initialControls: { throttle: 1, gearSelector: 'N' } });
  const { ice } = store.getMutableState();
  const rpm = [];
  for (let k = 1; k <= Math.round(seconds * hz); k += 1) {
    store.step(1 / hz);
    rpm.push(ice.engineRpm);
  }
  return rpm;
}

/** The entry for t = k/hz when a step ends exactly at t (k an integer), else null. */
export function atTime(rpm, hz, t) {
  const k = Math.round(t * hz);
  return Math.abs(k - t * hz) < 1e-9 && k >= 1 && k <= rpm.length ? rpm[k - 1] : null;
}

export async function buildLagData(P) {
  const physics = P ?? (await loadPhysics());
  const before = readBeforeFixture();
  const byRate = before.results.engineRpm.byRate;
  const now = before.stepsHz.map((hz) => runNow(physics, hz, before.results.engineRpm.runS));
  const pick = (runs) => ({
    first: runs.map((r) => r[0]),
    ...Object.fromEntries(CHECK_TIMES_S.map((t) => [`t${t}`, runs.map((r, i) => atTime(r, before.stepsHz[i], t))])),
  });
  return {
    rates: before.stepsHz,
    tauS: physics.ICE_FREE_REV_TAU_S,
    idleRpm: physics.ICE_IDLE_RPM,
    targetRpm: physics.ICE_FREE_REV_MAX_RPM,
    before: { sourceCommit: before.sourceCommit, ...pick(byRate) },
    now: pick(now),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.stdout.write(JSON.stringify(await buildLagData()) + '\n');
}
