/**
 * Slice 13b lesson data: one-at-a-time (OAT) sensitivities of every SimParams
 * vehicle parameter, for the 0–100 km/h time, the 400 m time (ET) and the
 * 400 m trap speed of the default EV and ICE, measured on today's store.
 * Lesson 0013b embeds this as `var TORNADO_DATA = …;` and
 * scripts/__tests__/slice-13b-numbers.test.mjs rebuilds it and compares, so
 * the page cannot drift from the store.
 *
 * Print it:  node scripts/lib/slice-13b-tornado-data.mjs
 *
 * Three different questions, kept apart:
 *  - `elasticity`: the local, normalised sensitivity at the default (central
 *    difference, h = 1 %, 60 Hz), the quantity Slice 13a built;
 *  - `tornado`: the actual relative change of each output when one parameter
 *    alone moves by −10 % and +10 % (two real runs each, no linearisation);
 *  - `uncertainty`: the actual relative change when one parameter alone moves
 *    to each end of its plausible range for the vehicle class, taken from
 *    research report R2 §9.2 with R2's confidence grade (H, M or I; I means R2
 *    found no source, so those bars are illustrative). R2's bands are for the
 *    whole class and are applied to both cars; R2's per-powertrain bands do
 *    not contain the default car's mass and C_rr, so they would describe a
 *    different car.
 * Nothing is invented to balance the chart: every bar is a store run.
 */
import { fileURLToPath } from 'node:url';
import { loadPhysics } from './physics-bundle.mjs';
import { CARS, METRICS, elasticities, runMetrics } from './slice-13a-elasticity-data.mjs';

/** The six SimParams vehicle parameters (ADR 0007), in the order the store lists them. */
export const PARAMS = [
  { key: 'massKg', label: 'Mass', symbol: 'm', unit: 'kg' },
  { key: 'dragCoefficient', label: 'Drag coefficient', symbol: 'C_d', unit: '1' },
  { key: 'frontalAreaM2', label: 'Frontal area', symbol: 'A', unit: 'm²' },
  { key: 'rollingResistanceCoefficient', label: 'Rolling resistance coefficient', symbol: 'C_rr', unit: '1' },
  { key: 'airDensityKgM3', label: 'Air density', symbol: 'ρ', unit: 'kg/m³' },
  { key: 'gravityMps2', label: 'Gravity', symbol: 'g', unit: 'm/s²' },
];
/** Relative perturbation of the elasticity estimate, and of the ±10 % tornado. */
export const H = 0.01;
export const TORNADO_STEP = 0.1;
/** Perturbation sizes and step rates of the convergence check. */
export const CONV_H = [0.001, 0.01, 0.1];
export const CONV_HZ = [60, 960];

/**
 * Plausible range for the vehicle class, from research report R2 §9.2
 * (docs/research/R2-vehicle-parameter-provenance.md at 378c5c8), with R2's
 * confidence grade: H law or standard value, M read from a file whose
 * authenticity is unchecked, I illustrative (no source found).
 */
export const RANGES = {
  massKg: { low: 1588, high: 2155, confidence: 'M', note: 'EPA equivalent test weight of the 8 references' },
  dragCoefficient: { low: 0.23, high: 0.3, confidence: 'I', note: 'no source found for the split of C_d·A' },
  frontalAreaM2: { low: 2.1, high: 2.4, confidence: 'I', note: 'no source found' },
  rollingResistanceCoefficient: { low: 0.0053, high: 0.0133, confidence: 'M', note: 'EPA f0/(m g); an upper bound on tyre C_rr' },
  airDensityKgM3: { low: 1.164, high: 1.292, confidence: 'H', note: 'ideal gas at 101.325 kPa, 30 °C … 0 °C' },
  gravityMps2: { low: 9.78, high: 9.83, confidence: 'I', note: 'variation with latitude; R2: not sourced' },
};

const round = (x, d = 7) => Number(x.toFixed(d));
const perCar = (f) => Object.fromEntries(CARS.map((c) => [c, Object.fromEntries(METRICS.map((m) => [m, f(c, m)]))]));

/** Relative change (fraction) of every car and metric between two runs. */
function relChange(base, run) {
  return perCar((c, m) => run[c][m] / base[c][m] - 1);
}

/**
 * Parameters ranked by |E| for one car and metric, largest first. Ties (the
 * identifiability groups give exactly equal values) keep the PARAMS order,
 * because Array.prototype.sort is stable.
 */
export function rankBySensitivity(rows, car, metric) {
  return [...rows]
    .sort((a, b) => Math.abs(b.e[car][metric]) - Math.abs(a.e[car][metric]))
    .map((r) => r.key);
}

/** Build the whole data set (about 2 s). */
export async function buildTornadoData(P) {
  const physics = P ?? (await loadPhysics());
  const defaults = physics.VEHICLE_PARAMS;
  const base = runMetrics(physics);
  const rows = PARAMS.map(({ key }) => {
    const p0 = defaults[key];
    const { e } = elasticities(physics, key, H);
    const conv = CONV_H.map((h) => CONV_HZ.map((hz) => elasticities(physics, key, h, { hz }).e));
    const spread = perCar((c, m) => {
      const xs = conv.flat().map((x) => x[c][m]);
      return round(Math.max(...xs) - Math.min(...xs), 6);
    });
    const lo = relChange(base, runMetrics(physics, { [key]: p0 * (1 - TORNADO_STEP) }));
    const hi = relChange(base, runMetrics(physics, { [key]: p0 * (1 + TORNADO_STEP) }));
    const range = RANGES[key];
    const atLow = range && relChange(base, runMetrics(physics, { [key]: range.low }));
    const atHigh = range && relChange(base, runMetrics(physics, { [key]: range.high }));
    const unc = range
      ? {
          low: range.low,
          high: range.high,
          confidence: range.confidence,
          lowRel: round(range.low / p0 - 1, 6),
          highRel: round(range.high / p0 - 1, 6),
          atLow: perCar((c, m) => round(atLow[c][m])),
          atHigh: perCar((c, m) => round(atHigh[c][m])),
        }
      : null;
    return {
      key,
      p0,
      e: perCar((c, m) => round(e[c][m], 6)),
      spread,
      tornado: { low: perCar((c, m) => round(lo[c][m])), high: perCar((c, m) => round(hi[c][m])) },
      uncertainty: unc,
    };
  });
  // Interaction: change mass and C_d by +10 % together, against the sum of the two OAT changes.
  const both = relChange(base, runMetrics(physics, { massKg: defaults.massKg * 1.1, dragCoefficient: defaults.dragCoefficient * 1.1 }));
  const mRow = rows.find((r) => r.key === 'massKg');
  const cRow = rows.find((r) => r.key === 'dragCoefficient');
  const interaction = perCar((c, m) => ({
    together: round(both[c][m]),
    sumOfParts: round(mRow.tornado.high[c][m] + cRow.tornado.high[c][m]),
  }));
  // Identifiability: C_d × 1.1 with A ÷ 1.1 keeps the product C_d·A, so the drag force and every output.
  const compensatedRun = runMetrics(physics, { dragCoefficient: defaults.dragCoefficient * 1.1, frontalAreaM2: defaults.frontalAreaM2 / 1.1 });
  const compensated = perCar((c, m) => compensatedRun[c][m] - base[c][m]);
  const ranking = perCar((c, m) => rankBySensitivity(rows, c, m));
  return {
    h: H,
    tornadoStep: TORNADO_STEP,
    convH: CONV_H,
    convHz: CONV_HZ,
    base: perCar((c, m) => round(base[c][m])),
    params: PARAMS,
    rows,
    ranking,
    interaction,
    compensated,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.stdout.write(JSON.stringify(await buildTornadoData()) + '\n');
}
