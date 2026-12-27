/**
 * Slice 13a lesson data: mass elasticities of the 0–100 km/h time, the 400 m
 * time (ET) and the 400 m trap speed, for the default EV and ICE, measured on
 * today's store through SimParams. Lesson 0013a embeds this as
 * `var ELASTICITY_DATA = …;` and scripts/__tests__/slice-13a-numbers.test.mjs
 * rebuilds it and compares, so the page cannot drift from the store.
 *
 * Print it:  node scripts/lib/slice-13a-elasticity-data.mjs
 *
 * Elasticity E = (Δy/y)/(Δp/p), estimated by the central difference
 * (y(p(1+h)) − y(p(1−h))) / (2h·y(p)). Every run starts from rest at full
 * throttle, all other settings default; `vehicle` overrides go through
 * createSimulationStore({ params: { vehicle } }) (ADR 0007).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { stepUntil, stepsWithin } from './bounded-loop.mjs';
import { loadPhysics } from './physics-bundle.mjs';

export const KMH_100_MPS = 100 / 3.6;
export const METRICS = ['t100', 'et', 'trap'];
export const CARS = ['ev', 'ice'];
/** Relative perturbation sizes h for the convergence study. */
export const PERTURBATIONS = [0.0001, 0.001, 0.01, 0.05, 0.1];
/** Step rates (Hz) for the step-size study: FIXED_DT / 1, 2, 4, 8, 16. */
export const RATES_HZ = [60, 120, 240, 480, 960];
/** Road-load switches: the simulator with some of the theory's assumptions made true. */
export const CONFIGS = {
  default: {},
  noRolling: { rollingResistanceCoefficient: 0 },
  noDrag: { dragCoefficient: 0 },
  noRoadLoad: { dragCoefficient: 0, rollingResistanceCoefficient: 0 },
};
/** Mass factors for the log–log plot: 2^(k/3), k = −3 … 3 (0.5 m₀ to 2 m₀). */
export const MASS_FACTORS = [-3, -2, -1, 0, 1, 2, 3].map((k) => 2 ** (k / 3));

const FIXTURE = new URL('../historical/before-b9-mass-elasticity.json', import.meta.url);
export function readBeforeFixture() {
  return JSON.parse(readFileSync(FIXTURE, 'utf8'));
}

/** Longest simulated run (s): a full-throttle 400 m takes about 11 to 18 s over every parameter set here (TD-26). */
const RUN_LIMIT_S = 120;

/**
 * Both cars from rest at full throttle with `vehicle` overrides, stepped at `hz` until both
 * have a 400 m record: { ev: { t100, et, trap }, ice: { … } }. t100 is interpolated linearly
 * inside the step that crosses 100 km/h, like the store's own 400 m record.
 */
export function runMetrics(P, vehicle = {}, hz = 60) {
  const store = P.createSimulationStore({ params: { vehicle }, initialControls: { throttle: 1 } });
  const state = store.getMutableState();
  const dt = 1 / hz;
  const out = { ev: {}, ice: {} };
  const prev = { ev: 0, ice: 0 };
  let t = 0;
  const stepAndTime = () => {
    store.step(dt);
    t += dt;
    for (const car of CARS) {
      const v = state[car].velocityMps;
      if (out[car].t100 === undefined && v >= KMH_100_MPS) out[car].t100 = t - dt + (dt * (KMH_100_MPS - prev[car])) / (v - prev[car]);
      prev[car] = v;
    }
  };
  stepUntil(() => state.ev.quarterMile !== null && state.ice.quarterMile !== null, stepAndTime, {
    maxSteps: stepsWithin(RUN_LIMIT_S, dt),
    what: `both 400 m records with vehicle ${JSON.stringify(vehicle)} at ${hz} Hz (limit ${RUN_LIMIT_S} s)`,
    describe: () => CARS.map((car) => `${car} x ${state[car].distanceM} m, v ${state[car].velocityMps} m/s`).join('; '),
  });
  for (const car of CARS) {
    out[car].et = state[car].quarterMile.timeS;
    out[car].trap = state[car].quarterMile.trapSpeedMps;
  }
  return out;
}

/** Central-difference elasticity of every car and metric to `param`, at relative step h. */
export function elasticities(P, param, h, { vehicle = {}, hz = 60 } = {}) {
  const p0 = { ...P.VEHICLE_PARAMS, ...vehicle }[param];
  const base = runMetrics(P, vehicle, hz);
  const up = runMetrics(P, { ...vehicle, [param]: p0 * (1 + h) }, hz);
  const down = runMetrics(P, { ...vehicle, [param]: p0 * (1 - h) }, hz);
  const e = {};
  for (const car of CARS) {
    e[car] = {};
    for (const m of METRICS) e[car][m] = (up[car][m] - down[car][m]) / (2 * h * base[car][m]);
  }
  return { base, e };
}

/**
 * Continuous-time EV with no road load: constant wheel force F up to the base speed v_b, then
 * constant power F·v_b. Returns the 400 m time and trap speed for mass m (closed form).
 */
export function evNoLoadQuarterMile(m, F, vb, X = 400) {
  const t1 = (m * vb) / F;
  const x1 = (m * vb * vb) / (2 * F);
  if (x1 >= X) {
    const t = Math.sqrt((2 * m * X) / F);
    return { et: t, trap: (F * t) / m };
  }
  const P = F * vb;
  const v = Math.cbrt(vb ** 3 + (3 * P * (X - x1)) / m);
  return { et: t1 + (m * (v * v - vb * vb)) / (2 * P), trap: v };
}

const round = (x, d = 7) => Number(x.toFixed(d));

export async function buildElasticityData(P) {
  const physics = P ?? (await loadPhysics());
  const m0 = physics.VEHICLE_PARAMS.massKg;
  // Grid: E[config][car][metric][perturbation][rate]
  const grid = {};
  const bases = {};
  for (const [name, vehicle] of Object.entries(CONFIGS)) {
    grid[name] = Object.fromEntries(CARS.map((c) => [c, Object.fromEntries(METRICS.map((m) => [m, []]))]));
    bases[name] = [];
    PERTURBATIONS.forEach((h, i) => {
      RATES_HZ.forEach((hz, j) => {
        const { base, e } = elasticities(physics, 'massKg', h, { vehicle, hz });
        if (i === 0) bases[name][j] = Object.fromEntries(CARS.map((c) => [c, Object.fromEntries(METRICS.map((m) => [m, round(base[c][m])]))]));
        for (const c of CARS) for (const m of METRICS) (grid[name][c][m][i] ??= [])[j] = round(e[c][m], 6);
      });
    });
  }
  const logLog = Object.fromEntries(
    ['default', 'noRoadLoad'].map((name) => [
      name,
      MASS_FACTORS.map((k) => {
        const r = runMetrics(physics, { ...CONFIGS[name], massKg: m0 * k }, 60);
        return Object.fromEntries(CARS.map((c) => [c, Object.fromEntries(METRICS.map((m) => [m, round(r[c][m])]))]));
      }),
    ]),
  );
  const before = readBeforeFixture();
  const z = before.results.zeroTo100S;
  const beforeE = Object.fromEntries(
    CARS.map((c) => [c, before.params.massPerturbations.map((h, i) => round((z[c].up[i] - z[c].down[i]) / (2 * h * z[c].base), 6))]),
  );
  const nowIceT100 = before.params.massPerturbations.map((h) => round(elasticities(physics, 'massKg', h).e.ice.t100, 6));
  return {
    massKg: m0,
    perturbations: PERTURBATIONS,
    rates: RATES_HZ,
    configs: Object.keys(CONFIGS),
    bases,
    grid,
    massFactors: MASS_FACTORS.map((k) => round(k, 9)),
    logLog,
    before: { sourceCommit: before.sourceCommit, perturbations: before.params.massPerturbations, iceT100: beforeE.ice, evT100: beforeE.ev },
    nowIceT100,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.stdout.write(JSON.stringify(await buildElasticityData()) + '\n');
}
