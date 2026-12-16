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
import { loadPhysicsFrom } from './lib/physics-bundle.mjs';

const REPO = fileURLToPath(new URL('..', import.meta.url));
export const FIXTURE_DIR = fileURLToPath(new URL('./historical/', import.meta.url));

/** Quarter-mile sweep: FIXED_DT / 1, 2, 4 … 128 (60 to 7,680 Hz), full throttle from rest. */
const SUBDIVISIONS = [1, 2, 4, 8, 16, 32, 64, 128];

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
        while (ev.quarterMile === null || ice.quarterMile === null) store.step(P.FIXED_DT / n);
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
      'npm run verify:historical regenerates this file from sourceCommit and fails on any difference (needs the commit locally: git fetch origin <sourceCommit>).',
      'CI checks the course quotes against this file in scripts/__tests__/historical-fixtures.test.mjs, without the commit or the network.',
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
