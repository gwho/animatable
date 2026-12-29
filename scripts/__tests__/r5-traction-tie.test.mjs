/**
 * R5's launch tie holds only up to a traction threshold (docs/research/R5-traction-limit.md §8).
 * The experiment holds the checks; this keeps them running in CI and proves they can fail. Run:
 *
 *   node --test scripts/__tests__/r5-traction-tie.test.mjs
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const EXPERIMENT = join(REPO, 'docs/research/experiments/R5-traction-limit.mjs');
const RUN_LIMIT_MS = 60_000;

let dir;
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'r5-tie-'));
});
after(() => rm(dir, { recursive: true, force: true }));

/** Runs the experiment and returns its exit status and the labels of its passed and failed checks. */
function runExperiment(file) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [file], { cwd: REPO, encoding: 'utf8', timeout: RUN_LIMIT_MS });
  const labels = (word) => [...stdout.matchAll(new RegExp(`^${word} {2}(.*?): expected`, 'gm'))].map((m) => m[1]);
  return { status, stderr, passed: labels('PASS'), failed: labels('FAIL') };
}

/** A copy of the experiment with one planted error, which must change exactly one place. */
async function planted(name, from, to) {
  const source = await readFile(EXPERIMENT, 'utf8');
  assert.equal(source.split(from).length, 2, `"${from}" must occur once`);
  const rooted = source.replace("dirname(fileURLToPath(import.meta.url)), '../../..'", JSON.stringify(REPO));
  assert.notEqual(rooted, source, 'the copy must still find the repository');
  const file = join(dir, `${name}.mjs`);
  await writeFile(file, rooted.replace(from, to));
  return file;
}

describe('R5: the launch tie and its threshold', () => {
  it('passes every check, the counterexample and both sides of the threshold included', () => {
    const { status, stderr, passed, failed } = runExperiment(EXPERIMENT);
    assert.deepEqual(failed, []);
    assert.equal(status, 0, stderr);
    for (const label of [
      'tie: counterexample, EV 0-50 km/h (s)',
      'tie: counterexample, ICE 0-50 km/h (s)',
      'tie: product 0.65977, difference in time',
      'tie broken: product 0.66077, difference in time',
      'tie: grid cases where the threshold predicts the wrong result',
    ]) assert.ok(passed.includes(label), `missing check: ${label}`);
  });

  it('fails if both cars are always held at the grip limit, which is what "equal grip means a tie" assumes', async () => {
    const { status, failed } = runExperiment(await planted('always-limited', 'const limited = force > 0 && aFree > aCap;', 'const limited = force > 0 && o.mu !== undefined;'));
    assert.equal(status, 1);
    assert.ok(failed.includes('tie: counterexample, ICE 0-50 km/h (s)'), failed.join('\n'));
    assert.ok(failed.includes('tie broken: product 0.66077, difference in time'), failed.join('\n'));
  });

  it('fails if the threshold ignores the rotating parts', async () => {
    const { status, failed } = runExperiment(await planted('no-inertia-term', 'const x = drivenKg(car, v, inertia) / (C.m + undrivenKg(inertia));', 'const x = 0;'));
    assert.equal(status, 1);
    assert.ok(failed.includes('tie with inertias: ICE threshold, now the lower one'), failed.join('\n'));
  });
});
