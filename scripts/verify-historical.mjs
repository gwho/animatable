#!/usr/bin/env node
/**
 * Historical fixtures (contract R20.6): numbers from an earlier model that the
 * course quotes as "before" next to a fix, frozen in scripts/historical/*.json.
 *
 *   npm run verify:historical            regenerate every fixture from its pinned
 *                                        commit and fail if any number differs
 *   node scripts/verify-historical.mjs --write <id>
 *                                        (re)create one fixture's JSON
 *
 * How: `git archive <sha> src/physics` is unpacked into a temporary directory,
 * bundled with rolldown (scripts/lib/physics-bundle.mjs) and run in this Node
 * process, so the historical engine never mixes with today's src/. The pinned
 * commit must be in the local object store: CI clones at depth 1, so CI does
 * not run this script; it checks the course against the frozen JSON instead
 * (scripts/__tests__/historical-fixtures.test.mjs). Without the commit this
 * script exits 1 and says how to fetch it; it never passes silently.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { simulateUntil, stepUntil, stepsWithin } from './lib/bounded-loop.mjs';
import { loadPhysicsFrom } from './lib/physics-bundle.mjs';

const REPO = fileURLToPath(new URL('..', import.meta.url));
export const FIXTURE_DIR = fileURLToPath(new URL('./historical/', import.meta.url));

/** Quarter-mile sweep: FIXED_DT / 1, 2, 4 … 128 (60 to 7,680 Hz), full throttle from rest. */
const SUBDIVISIONS = [1, 2, 4, 8, 16, 32, 64, 128];

/** Pre-B3 torque-cliff chatter: step rates, the trace window and the statistics window (s). */
const CLIFF_RATES_HZ = [30, 60, 120, 240];
const CLIFF_TRACE_S = [15, 16];
const CLIFF_STATS_S = [15, 20];

/**
 * EV at full throttle, field weakening off, for 20 s at `hz`: the speed after
 * every step in the trace window, and min, max, mean and acceleration sign
 * flips per second over the statistics window. A flip is a change of sign of
 * Δv between consecutive non-zero steps.
 */
function cliffRun(P, hz) {
  const store = P.createSimulationStore({ initialControls: { throttle: 1, fieldWeakening: false } });
  const { ev } = store.getMutableState();
  const trace = [];
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  let n = 0;
  let flips = 0;
  let lastDv = 0;
  for (let k = 1; k <= CLIFF_STATS_S[1] * hz; k += 1) {
    const v0 = ev.velocityMps;
    store.step(1 / hz);
    const v = ev.velocityMps;
    const dv = v - v0;
    if (k > CLIFF_TRACE_S[0] * hz && k <= CLIFF_TRACE_S[1] * hz) trace.push(v);
    if (k > CLIFF_STATS_S[0] * hz) {
      min = Math.min(min, v);
      max = Math.max(max, v);
      sum += v;
      n += 1;
      if (dv !== 0 && lastDv !== 0 && Math.sign(dv) !== Math.sign(lastDv)) flips += 1;
    }
    if (dv !== 0) lastDv = dv;
  }
  return { trace, min, max, mean: sum / n, flipsPerS: flips / (CLIFF_STATS_S[1] - CLIFF_STATS_S[0]) };
}

/** Pre-B10 free-rev: step rates (Hz) and the run length (s). 0.6 s is four time constants. */
const LAG_RATES_HZ = [10, 30, 60, 120, 240, 480];
const LAG_RUN_S = 0.6;

/**
 * ICE in Neutral, throttle 1 from idle, for LAG_RUN_S at `hz`: the engine speed
 * after every step (index k − 1 holds t = k/hz).
 */
function freeRevRun(P, hz) {
  const store = P.createSimulationStore({ initialControls: { throttle: 1, gearSelector: 'N' } });
  const { ice } = store.getMutableState();
  const rpm = [];
  for (let k = 1; k <= Math.round(LAG_RUN_S * hz); k += 1) {
    store.step(1 / hz);
    rpm.push(ice.engineRpm);
  }
  return { startRpm: P.ICE_IDLE_RPM, rpm };
}

/** Mass-elasticity probe: relative mass perturbations h (central difference uses m₀(1 ± h)). */
const MASS_PERTURBATIONS = [0.001, 0.005, 0.01, 0.02, 0.05, 0.1];
const KMH_100_MPS = 100 / 3.6;
/** Longest simulated run (s) of a fixture generator; the 400 m runs take about 14 s and the 100 km/h runs about 6 s (TD-26). */
const RUN_LIMIT_S = 120;

/**
 * Both default cars at full throttle from rest with the vehicle mass set to `massKg`, stepped at
 * FIXED_DT: the 0–100 km/h time of each, interpolated linearly inside the step that crosses 100 km/h.
 */
function zeroTo100(P, massKg) {
  const store = P.createSimulationStore({ params: { vehicle: { massKg } }, initialControls: { throttle: 1 } });
  const state = store.getMutableState();
  const out = {};
  const prev = { ev: 0, ice: 0 };
  let t = 0;
  const stepAndTime = () => {
    store.step(P.FIXED_DT);
    t += P.FIXED_DT;
    for (const car of ['ev', 'ice']) {
      const v = state[car].velocityMps;
      if (out[car] === undefined && v >= KMH_100_MPS) out[car] = t - P.FIXED_DT + (P.FIXED_DT * (KMH_100_MPS - prev[car])) / (v - prev[car]);
      prev[car] = v;
    }
  };
  stepUntil(() => out.ev !== undefined && out.ice !== undefined, stepAndTime, {
    maxSteps: stepsWithin(RUN_LIMIT_S, P.FIXED_DT),
    what: `both cars to 100 km/h at ${massKg} kg (limit ${RUN_LIMIT_S} s)`,
    describe: () => `EV v ${state.ev.velocityMps} m/s, ICE v ${state.ice.velocityMps} m/s`,
  });
  return out;
}

/** Every fixture: id, pinned commit, what it is, and how to regenerate its results from a physics module. */
export const FIXTURES = [
  {
    id: 'before-b9-quarter-mile',
    sourceCommit: 'a656374517abafebfff979b9f9672c761b4eb213',
    description:
      'Slice 09 "Before B9": the 400 m times of the default EV and ICE at eight step sizes, from the model before B9 (#82), ' +
      'when the ICE upshift started at the next step boundary and lasted a whole number of steps.',
    scenario:
      'createSimulationStore({ initialControls: { throttle: 1 } }) with default params: flat road, gear selector D, ICE auto ' +
      'gearbox and auto-slip clutch, EV field weakening on; step(FIXED_DT / n) until both cars have a quarterMile record.',
    generate(P) {
      const runs = SUBDIVISIONS.map((n) => {
        const store = P.createSimulationStore({ initialControls: { throttle: 1 } });
        const { ev, ice } = store.getMutableState();
        simulateUntil(store, P.FIXED_DT / n, () => ev.quarterMile !== null && ice.quarterMile !== null, {
          limitS: RUN_LIMIT_S,
          what: 'both 400 m records',
          describe: () => `EV x ${ev.distanceM} m, ICE x ${ice.distanceM} m`,
        });
        return { ev: ev.quarterMile.timeS, ice: ice.quarterMile.timeS };
      });
      return {
        params: { vehicle: { ...P.VEHICLE_PARAMS } },
        stepsHz: SUBDIVISIONS.map((n) => Math.round(n / P.FIXED_DT)),
        dtS: SUBDIVISIONS.map((n) => P.FIXED_DT / n),
        results: {
          quarterMileTimeS: { unit: 's', ev: runs.map((r) => r.ev), ice: runs.map((r) => r.ice) },
        },
      };
    },
  },
  {
    id: 'before-b3-torque-cliff',
    sourceCommit: '0b0612e2145a0683a70edfd6152342ffff35fc96',
    description:
      'Slice 11 "Before B3": the EV at its 4,500 rpm torque cliff (field weakening off) from the model before B3 (#40), ' +
      'when the explicit Euler step chattered across the cliff speed instead of sliding on it.',
    scenario:
      'createSimulationStore({ initialControls: { throttle: 1, fieldWeakening: false } }) with default params: flat road, gear ' +
      'selector D; step(1 / hz) for 20 s at each rate. Trace: the EV speed after every step with 15 s < t ≤ 16 s. Statistics ' +
      'over 15 s < t ≤ 20 s; a flip is a change of sign of Δv between consecutive steps with Δv ≠ 0.',
    generate(P) {
      const runs = CLIFF_RATES_HZ.map((hz) => cliffRun(P, hz));
      return {
        params: { vehicle: { ...P.VEHICLE_PARAMS } },
        stepsHz: CLIFF_RATES_HZ,
        dtS: CLIFF_RATES_HZ.map((hz) => 1 / hz),
        results: {
          speedTrace: { unit: 'm/s', windowS: CLIFF_TRACE_S, byRate: runs.map((r) => r.trace) },
          minSpeed: { unit: 'm/s', windowS: CLIFF_STATS_S, byRate: runs.map((r) => r.min) },
          maxSpeed: { unit: 'm/s', windowS: CLIFF_STATS_S, byRate: runs.map((r) => r.max) },
          meanSpeed: { unit: 'm/s', windowS: CLIFF_STATS_S, byRate: runs.map((r) => r.mean) },
          accelerationSignFlips: { unit: '1/s', windowS: CLIFF_STATS_S, byRate: runs.map((r) => r.flipsPerS) },
        },
      };
    },
  },
  {
    id: 'before-b10-free-rev',
    sourceCommit: 'c9526142f84e7a391607fb07f62a604372f23a1a',
    description:
      'Slice 12 "Before B10": the ICE free-revving in Neutral from the model before B10 (#80), when the first-order lag ' +
      'used the explicit Euler factor min(1, dt/τ) and so revved faster at a bigger step.',
    scenario:
      "createSimulationStore({ initialControls: { throttle: 1, gearSelector: 'N' } }) with default params: engine at idle, " +
      'throttle held at 1 (target 6,000 rpm, τ = 0.15 s); step(1 / hz) for 0.6 s at each rate. Result: engineRpm after every ' +
      'step; entry k − 1 of each list is the speed at t = k / hz.',
    generate(P) {
      const runs = LAG_RATES_HZ.map((hz) => freeRevRun(P, hz));
      return {
        params: { vehicle: { ...P.VEHICLE_PARAMS }, iceFreeRevTauS: P.ICE_FREE_REV_TAU_S, iceFreeRevMaxRpm: P.ICE_FREE_REV_MAX_RPM, iceIdleRpm: P.ICE_IDLE_RPM },
        stepsHz: LAG_RATES_HZ,
        dtS: LAG_RATES_HZ.map((hz) => 1 / hz),
        results: {
          engineRpm: { unit: 'rpm', startRpm: runs[0].startRpm, runS: LAG_RUN_S, byRate: runs.map((r) => r.rpm) },
        },
      };
    },
  },
  {
    id: 'before-b9-mass-elasticity',
    sourceCommit: 'a656374517abafebfff979b9f9672c761b4eb213',
    description:
      'Slice 13a "Before B9": the 0–100 km/h times of the default EV and ICE at perturbed masses, from the model before B9 ' +
      '(#82), when the ICE upshift started at the next step boundary. The ICE mass elasticity computed from them depends on ' +
      'the perturbation size (research report R2 quoted 0.955, the 1 % value).',
    scenario:
      'createSimulationStore({ params: { vehicle: { massKg } }, initialControls: { throttle: 1 } }), all else default; ' +
      'step(FIXED_DT) from rest until both cars pass 100 km/h; time interpolated linearly inside the crossing step. ' +
      'Masses: the default m0, then m0(1 + h) and m0(1 − h) for each h in perturbations.',
    generate(P) {
      const m0 = P.VEHICLE_PARAMS.massKg;
      const base = zeroTo100(P, m0);
      const up = MASS_PERTURBATIONS.map((h) => zeroTo100(P, m0 * (1 + h)));
      const down = MASS_PERTURBATIONS.map((h) => zeroTo100(P, m0 * (1 - h)));
      const series = (car) => ({ unit: 's', base: base[car], up: up.map((r) => r[car]), down: down.map((r) => r[car]) });
      return {
        params: { vehicle: { ...P.VEHICLE_PARAMS }, massPerturbations: MASS_PERTURBATIONS },
        stepsHz: [Math.round(1 / P.FIXED_DT)],
        dtS: [P.FIXED_DT],
        results: { zeroTo100S: { unit: 's', ev: series('ev'), ice: series('ice') } },
      };
    },
  },
];

export function fixturePath(id) {
  return join(FIXTURE_DIR, `${id}.json`);
}

/** True when `sha` is a commit in the local object store. */
export function hasCommit(sha, cwd = REPO) {
  try {
    execFileSync('git', ['cat-file', '-e', `${sha}^{commit}`], { cwd, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** Unpacks the commit's src/physics into a temp dir and loads it. */
async function loadPhysicsAt(sha) {
  const dir = mkdtempSync(join(tmpdir(), 'historical-'));
  try {
    const tar = execFileSync('git', ['archive', '--format=tar', sha, 'src/physics'], { cwd: REPO, maxBuffer: 64 * 1024 * 1024 });
    execFileSync('tar', ['-x', '-C', dir], { input: tar });
    return await loadPhysicsFrom(join(dir, 'src/physics/index.ts'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The JSON record for a fixture, generated from its pinned commit. */
export async function buildRecord(fixture) {
  const P = await loadPhysicsAt(fixture.sourceCommit);
  const generated = fixture.generate(P);
  return {
    id: fixture.id,
    kind: 'historical fixture (contract R20.6): not the current model',
    description: fixture.description,
    sourceCommit: fixture.sourceCommit,
    scenario: fixture.scenario,
    ...generated,
    generation: `node scripts/verify-historical.mjs --write ${fixture.id} (git archive ${fixture.sourceCommit.slice(0, 7)} src/physics, bundled by scripts/lib/physics-bundle.mjs, Node ${process.versions.node})`,
    verification: [
      'npm run verify:historical regenerates this file from sourceCommit and fails on any difference in results, params, dtS or sourceCommit; descriptive text (description, scenario) is not compared (needs the commit locally: git fetch origin <sourceCommit>).',
      "CI checks this file's structure in scripts/__tests__/historical-fixtures.test.mjs and the course quotes in the slice's number tests, without the commit or the network.",
    ],
  };
}

/** Exact comparison of the numbers; returns a list of differences. */
export function compareResults(frozen, fresh, path = 'results') {
  const diffs = [];
  if (typeof frozen === 'number' || typeof fresh === 'number') {
    if (!Object.is(frozen, fresh)) diffs.push(`${path}: frozen ${frozen}, regenerated ${fresh}`);
    return diffs;
  }
  if (frozen === null || fresh === null || typeof frozen !== 'object' || typeof fresh !== 'object') {
    if (frozen !== fresh) diffs.push(`${path}: frozen ${JSON.stringify(frozen)}, regenerated ${JSON.stringify(fresh)}`);
    return diffs;
  }
  for (const key of new Set([...Object.keys(frozen), ...Object.keys(fresh)])) {
    diffs.push(...compareResults(frozen[key], fresh[key], `${path}.${key}`));
  }
  return diffs;
}

/** Runs the check (or --write); returns the exit code. `fixtures` is injectable for tests. */
export async function main(argv, fixtures = FIXTURES) {
  const writeIndex = argv.indexOf('--write');
  const selected = writeIndex >= 0 ? fixtures.filter((f) => f.id === argv[writeIndex + 1]) : fixtures;
  if (writeIndex >= 0 && selected.length === 0) {
    console.error(`verify:historical: unknown fixture "${argv[writeIndex + 1]}"; known: ${fixtures.map((f) => f.id).join(', ')}`);
    return 1;
  }
  let failed = 0;
  for (const fixture of selected) {
    if (!hasCommit(fixture.sourceCommit)) {
      console.error(
        `verify:historical: ${fixture.id}: commit ${fixture.sourceCommit} is not available locally. ` +
          `Run: git fetch origin ${fixture.sourceCommit}`,
      );
      failed += 1;
      continue;
    }
    const record = await buildRecord(fixture);
    if (writeIndex >= 0) {
      writeFileSync(fixturePath(fixture.id), `${JSON.stringify(record, null, 2)}\n`);
      console.log(`verify:historical: wrote ${fixturePath(fixture.id)}`);
      continue;
    }
    const frozen = JSON.parse(readFileSync(fixturePath(fixture.id), 'utf8'));
    const diffs = [
      ...compareResults(frozen.results, record.results),
      ...compareResults(frozen.params, record.params, 'params'),
      ...compareResults(frozen.dtS, record.dtS, 'dtS'),
    ];
    if (frozen.sourceCommit !== fixture.sourceCommit) diffs.push(`sourceCommit: frozen ${frozen.sourceCommit}, script ${fixture.sourceCommit}`);
    if (diffs.length > 0) {
      console.error(`verify:historical: ${fixture.id}: ${diffs.length} difference(s)\n  ${diffs.join('\n  ')}`);
      failed += 1;
    } else {
      console.log(`verify:historical: ${fixture.id}: reproduced exactly from ${fixture.sourceCommit.slice(0, 7)}`);
    }
  }
  return failed === 0 ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = await main(process.argv.slice(2));
}
