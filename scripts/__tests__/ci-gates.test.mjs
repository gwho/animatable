// Tests for the CI/CD helpers in scripts/ci/ (Wave 4, W4-2): the Pages deploy gate
// and the advisory test-timing report.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decideDeploy } from '../ci/deploy-gate.mjs';
import { collectTimings, overBudget, summaryMarkdown, toCsv } from '../ci/test-timings.mjs';

const A = 'a'.repeat(40);
const B = 'b'.repeat(40);
const base = { repository: 'gwho/animatable', defaultBranch: 'master', tipSha: A };
const run = (over = {}) => ({ ...base, eventName: 'workflow_run', run: { conclusion: 'success', event: 'push', headBranch: 'master', headSha: A, headRepository: 'gwho/animatable', ...over } });
const dispatch = (over = {}, facts = {}) => ({
  ...base,
  ...facts,
  eventName: 'workflow_dispatch',
  dispatch: { ref: 'refs/heads/master', sha: A, dryRun: false, ciRuns: [{ headSha: A, event: 'push', conclusion: 'success' }], ...over },
});

test('deploy gate: a successful CI push run for the tip of master publishes exactly that commit', () => {
  assert.deepEqual(decideDeploy(run()), { build: true, publish: true, sha: A, reason: 'CI passed for aaaaaaa, the tip of master' });
});

for (const conclusion of ['failure', 'cancelled', 'skipped', 'timed_out', 'neutral', 'action_required', 'stale', null]) {
  test(`deploy gate: a CI run that concluded "${conclusion}" never builds or publishes`, () => {
    const d = decideDeploy(run({ conclusion }));
    assert.equal(d.build, false);
    assert.equal(d.publish, false);
    assert.match(d.reason, /not "success"/);
  });
}

test('deploy gate: pull-request runs, forks and other branches never publish', () => {
  assert.equal(decideDeploy(run({ event: 'pull_request' })).publish, false);
  // A fork's PR from its own `master` has head_branch "master": the repository check stops it.
  assert.equal(decideDeploy(run({ event: 'push', headRepository: 'evil/animatable' })).publish, false);
  assert.equal(decideDeploy(run({ headBranch: 'slice/12-first-order-lags' })).publish, false);
  assert.equal(decideDeploy(run({ headSha: 'not-a-sha' })).publish, false);
});

test('deploy gate: a late CI completion for an older commit is stale and cannot overwrite the newer one', () => {
  const d = decideDeploy({ ...run({ headSha: B }), tipSha: A });
  assert.equal(d.publish, false);
  assert.equal(d.build, false);
  assert.match(d.reason, /^stale: CI passed for bbbbbbb but master is now at aaaaaaa/);
});

test('deploy gate: a manual redeploy from master needs a successful CI push run for that exact commit', () => {
  assert.deepEqual(decideDeploy(dispatch()), { build: true, publish: true, sha: A, reason: 'manual redeploy: CI passed for aaaaaaa, the tip of master' });
  assert.equal(decideDeploy(dispatch({ ciRuns: [] })).publish, false);
  assert.equal(decideDeploy(dispatch({ ciRuns: [{ headSha: A, event: 'push', conclusion: 'failure' }] })).publish, false);
  assert.equal(decideDeploy(dispatch({ ciRuns: [{ headSha: B, event: 'push', conclusion: 'success' }] })).publish, false);
  // A PR run's success is not enough for production: master's own push CI must pass.
  assert.equal(decideDeploy(dispatch({ ciRuns: [{ headSha: A, event: 'pull_request', conclusion: 'success' }] })).publish, false);
});

test('deploy gate: a manual run from another branch is refused unless it is a dry run', () => {
  const ref = 'refs/heads/ci/w4-gating';
  assert.match(decideDeploy(dispatch({ ref })).reason, /must run from master/);
  const dry = decideDeploy(dispatch({ ref, dryRun: true, ciRuns: [{ headSha: A, event: 'pull_request', conclusion: 'success' }] }));
  assert.deepEqual([dry.build, dry.publish, dry.sha], [true, false, A]);
});

test('deploy gate: a dry run never publishes, and still needs CI success for its commit', () => {
  assert.equal(decideDeploy(dispatch({ dryRun: true })).publish, false);
  assert.equal(decideDeploy(dispatch({ dryRun: true })).build, true);
  assert.equal(decideDeploy(dispatch({ dryRun: true, ciRuns: [{ headSha: A, event: 'push', conclusion: 'cancelled' }] })).build, false);
});

test('deploy gate: a manual run whose commit is no longer the tip is stale', () => {
  assert.match(decideDeploy(dispatch({}, { tipSha: B })).reason, /^stale/);
});

test('deploy gate: any other event never deploys', () => {
  for (const eventName of ['push', 'pull_request', 'schedule', 'pull_request_target']) assert.equal(decideDeploy({ ...base, eventName }).publish, false);
});

// --- test timings

const report = {
  testResults: [
    { name: '/r/src/physics/__tests__/shiftEvent.test.ts', assertionResults: [{ title: 'sweep', fullName: 'B9 sweep', duration: 16000, status: 'passed' }, { title: 'quick', fullName: 'B9 quick', duration: 3, status: 'passed' }] },
    { name: '/r/src/physics/__tests__/params.test.ts', assertionResults: [{ title: 'fp', fullName: 'P1 fp', duration: 2600, status: 'passed' }] },
  ],
};

test('timings: slowest first, with file names; a listed test uses its own budget, others the default', () => {
  const rows = collectTimings(report);
  assert.deepEqual(rows.map((r) => r.durationMs), [16000, 2600, 3]);
  const budgets = { defaultBudgetMs: 2500, tests: [{ file: 'shiftEvent.test.ts', title: 'sweep', budgetMs: 15000 }] };
  assert.deepEqual(overBudget(rows, budgets).map((r) => [r.file, r.budgetMs]), [['shiftEvent.test.ts', 15000], ['params.test.ts', 2500]]);
  assert.deepEqual(overBudget(rows, { ...budgets, tests: [{ file: 'shiftEvent.test.ts', title: 'sweep', budgetMs: 20000 }] }).length, 1);
  assert.match(toCsv(rows).split('\n')[1], /^"shiftEvent\.test\.ts","B9 sweep",16000\.0,passed$/);
  assert.match(summaryMarkdown(rows, []), /3 tests, 18\.6 s summed\. No test is over its budget\./);
});

test('timings: every listed budget names a real test with that explicit timeout, budget = half of it', () => {
  const budgets = JSON.parse(readFileSync(new URL('../ci/test-timing-budgets.json', import.meta.url), 'utf8'));
  assert.equal(budgets.defaultBudgetMs, 2500); // half of Vitest's default 5,000 ms
  for (const t of budgets.tests) {
    const source = readFileSync(new URL(`../../src/physics/__tests__/${t.file}`, import.meta.url), 'utf8');
    assert.ok(source.includes(`it('${t.title}'`), t.title);
    assert.ok(source.includes(`}, ${t.timeoutMs.toLocaleString('en-US').replaceAll(',', '_')});`), `${t.file}: timeout ${t.timeoutMs}`);
    assert.equal(t.budgetMs, t.timeoutMs / 2);
  }
});
