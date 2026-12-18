/**
 * Slice 10 lesson data: the real store's energy ledgers for three scenarios at
 * five step rates, sampled every 1 s for 20 s (every rate is a whole number of steps per second). Lesson 0010 embeds this as
 * `var LEDGER_DATA = …;` and scripts/__tests__/slice-10-numbers.test.mjs
 * rebuilds it from src/physics and compares, so the page can never drift from
 * the production ledger (the one authoritative implementation, ADR 0011).
 *
 * Print it:  node scripts/lib/slice-10-ledger-data.mjs
 *
 * Per sample and car: k = kinetic energy, t = tractive, a = aero, r = rolling,
 * g = grade, c = constraint work (J, work done ON the car). For the ICE, n is
 * the residual of the end-of-step estimate KE − Σ(end-of-step forces × Δx) (J):
 * the wrong ledger Slice 10 keeps as a worked diagnostic. Values are rounded to
 * 4 decimals (0.1 mJ) for size; the test allows half of that.
 */
import { fileURLToPath } from 'node:url';
import { loadPhysics } from './physics-bundle.mjs';

export const SCENARIOS = {
  launch: { label: 'Full-throttle launch, flat road', controls: { throttle: 1 } },
  cliff: { label: 'Launch with field weakening off (EV torque cliff)', controls: { throttle: 1, fieldWeakening: false } },
  hill: { label: 'Full-throttle launch up an 8 % grade', controls: { throttle: 1, gradePercent: 8 } },
};
export const RATES_HZ = [30, 45, 60, 120, 240];
export const DURATION_S = 20;
export const SAMPLE_S = 1;

const round4 = (x) => Math.round(x * 1e4) / 1e4;

function carSample(l) {
  // The lesson's ΣW sums these five works only; the other two vehicle works must stay zero here.
  if (l.parkPawlWorkJ !== 0 || l.externalWorkJ !== 0) throw new Error('park-pawl or external work in a lesson run');
  return [l.kineticEnergyJ, l.tractiveWorkJ, l.aeroWorkJ, l.rollingWorkJ, l.gradeWorkJ, l.constraintWorkJ].map(round4);
}

/** One run: samples at t = 0, 1, …, 20 s of [ev[6], ice[6], iceNaiveResidual]. */
export function runScenario(P, controls, hz) {
  const h = 1 / hz;
  const store = P.createSimulationStore({ initialControls: controls });
  const st = store.getMutableState();
  const L = store.getEnergyLedger();
  const perSample = SAMPLE_S * hz;
  if (!Number.isInteger(perSample)) throw new Error(`${hz} Hz is not a whole number of steps per sample`);
  const samples = [[...carSample(L.ev), ...carSample(L.ice), 0]];
  let naiveWork = 0;
  for (let k = 1; k <= DURATION_S * hz; k += 1) {
    const x0 = st.ice.distanceM;
    store.step(h);
    const f = st.ice.forces;
    naiveWork += (f.tractiveN + f.aeroN + f.rollingN + f.gradeN) * (st.ice.distanceM - x0);
    if (k % perSample === 0) samples.push([...carSample(L.ev), ...carSample(L.ice), round4(L.ice.kineticEnergyJ - naiveWork)]);
  }
  return samples;
}

export async function buildLedgerData(P) {
  const physics = P ?? (await loadPhysics());
  const data = { rates: RATES_HZ, sampleS: SAMPLE_S, fields: ['k', 't', 'a', 'r', 'g', 'c'], scenarios: {} };
  for (const [key, s] of Object.entries(SCENARIOS)) {
    data.scenarios[key] = { label: s.label, runs: RATES_HZ.map((hz) => runScenario(physics, s.controls, hz)) };
  }
  return data;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.stdout.write(JSON.stringify(await buildLedgerData()) + '\n');
}
