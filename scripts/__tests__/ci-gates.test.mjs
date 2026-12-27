// Tests for the CI/CD helpers in scripts/ci/ (Wave 4, W4-2): the Pages deploy gate
// and the advisory test-timing report.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { decideDeploy } from '../ci/deploy-gate.mjs';
import { collectTimings, overBudget, summaryMarkdown, toCsv, unmatchedBudgets } from '../ci/test-timings.mjs';

const A = 'a'.repeat(40);
const B = 'b'.repeat(40);
const base = { repository: 'gwho/animatable', defaultBranch: 'master', tipSha: A };
const run = (over = {}) => ({ ...base, eventName: 'workflow_run', run: { conclusion: 'success', event: 'push', headBranch: 'master', headSha: A, headRepository: 'gwho/animatable', ...over } });
// One CI run as the gate reads it from the REST API (a successful push run of master here).
const ci = (over = {}) => ({ headSha: A, event: 'push', conclusion: 'success', headBranch: 'master', headRepository: 'gwho/animatable', ...over });
const dispatch = (over = {}, facts = {}) => ({
  ...base,
  ...facts,
  eventName: 'workflow_dispatch',
  dispatch: { ref: 'refs/heads/master', sha: A, dryRun: false, ciRuns: [ci()], ...over },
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
  assert.equal(decideDeploy(dispatch({ ciRuns: [ci({ conclusion: 'failure' })] })).publish, false);
  assert.equal(decideDeploy(dispatch({ ciRuns: [ci({ headSha: B })] })).publish, false);
  // A PR run's success is not enough for production: master's own push CI must pass.
  assert.equal(decideDeploy(dispatch({ ciRuns: [ci({ event: 'pull_request', headBranch: 'ci/w4-gating' })] })).publish, false);
});

test('deploy gate: a manual run from another branch is refused unless it is a dry run', () => {
  const ref = 'refs/heads/ci/w4-gating';
  assert.match(decideDeploy(dispatch({ ref })).reason, /must run from master/);
  const dry = decideDeploy(dispatch({ ref, dryRun: true, ciRuns: [ci({ event: 'pull_request', headBranch: 'ci/w4-gating' })] }));
  assert.deepEqual([dry.build, dry.publish, dry.sha], [true, false, A]);
});

test('deploy gate: a dry run never publishes, and still needs CI success for its commit', () => {
  assert.equal(decideDeploy(dispatch({ dryRun: true })).publish, false);
  assert.equal(decideDeploy(dispatch({ dryRun: true })).build, true);
  assert.equal(decideDeploy(dispatch({ dryRun: true, ciRuns: [ci({ conclusion: 'cancelled' })] })).build, false);
});

test('deploy gate: a manual run whose commit is no longer the tip is stale', () => {
  assert.match(decideDeploy(dispatch({}, { tipSha: B })).reason, /^stale/);
});

test('deploy gate: any other event never deploys', () => {
  for (const eventName of ['push', 'pull_request', 'schedule', 'pull_request_target']) assert.equal(decideDeploy({ ...base, eventName }).publish, false);
});

test('deploy gate: a manual deploy checks the CI run\'s repository, branch, event and exact SHA', () => {
  assert.equal(decideDeploy(dispatch()).publish, true);
  const refused = {
    'another repository (a fork)': ci({ headRepository: 'someone/animatable' }),
    'another branch': ci({ headBranch: 'feature' }),
    'a pull-request event': ci({ event: 'pull_request' }),
    'a scheduled event': ci({ event: 'schedule' }),
    'another commit': ci({ headSha: B }),
    'an unsuccessful run': ci({ conclusion: 'failure' }),
  };
  for (const [why, run] of Object.entries(refused)) {
    const d = decideDeploy(dispatch({ ciRuns: [run] }));
    assert.equal(d.publish, false, why);
    assert.equal(d.build, false, why);
    assert.match(d.reason, /no successful CI push run on master of gwho\/animatable for aaaaaaa/, why);
  }
  // One good run among bad ones is enough; the gate does not depend on list order.
  assert.equal(decideDeploy(dispatch({ ciRuns: [ci({ headRepository: 'someone/animatable' }), ci()] })).publish, true);
  // A dry run from another branch still refuses another repository's run.
  assert.equal(decideDeploy(dispatch({ ref: 'refs/heads/x', dryRun: true, ciRuns: [ci({ headRepository: 'someone/animatable' })] })).build, false);
});

// --- deploy.yml concurrency (revised 2026-12-20, ADR 0012 "Concurrency")
//
// GitHub's rule (docs: "Control the concurrency of workflows and jobs"): a run or job
// that enters a concurrency group cancels the group's in-progress member only when
// `cancel-in-progress` is true; otherwise it waits. So what matters is which runs can
// enter a group and with what setting. These tests read the workflow file itself.

const DEPLOY_YML = readFileSync(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8');
/** The workflow's top-level keys, and each job's own block of lines. */
function workflowShape(text) {
  const lines = text.split('\n');
  const topLevel = lines.filter((l) => /^[a-z_-]+:/i.test(l)).map((l) => l.split(':')[0]);
  const jobs = {};
  let current = null;
  let inJobs = false;
  for (const l of lines) {
    if (/^jobs:/.test(l)) { inJobs = true; continue; }
    if (inJobs && /^[^\s#]/.test(l)) inJobs = false;
    if (!inJobs) continue;
    const m = l.match(/^ {2}([a-z_-]+):\s*$/i);
    if (m) { current = m[1]; jobs[current] = []; continue; }
    if (current) jobs[current].push(l);
  }
  return { topLevel, jobs };
}
/** A job's own concurrency setting (4-space key), or null. */
function jobConcurrency(block) {
  const i = block.findIndex((l) => /^ {4}concurrency:/.test(l));
  if (i < 0) return null;
  const group = block.slice(i + 1, i + 3).join('\n').match(/group:\s*(\S+)/)?.[1];
  const cancel = block.slice(i + 1, i + 3).join('\n').match(/cancel-in-progress:\s*(\S+)/)?.[1];
  return { group, cancelInProgress: cancel === 'true' };
}
const jobIf = (block) => block.find((l) => /^ {4}if:/.test(l))?.replace(/^ {4}if:\s*/, '') ?? '';
const SHAPE = workflowShape(DEPLOY_YML);

test('deploy.yml: no workflow-level concurrency, so no run (rejected, stale, dry) can cancel another run', () => {
  assert.deepEqual(SHAPE.topLevel.filter((k) => k === 'concurrency'), []);
  assert.deepEqual(Object.keys(SHAPE.jobs), ['gate', 'build', 'deploy']);
  // The gate and the build run for every completion and dry run; they join no group.
  assert.equal(jobConcurrency(SHAPE.jobs.gate), null);
  assert.equal(jobConcurrency(SHAPE.jobs.build), null);
});

test('deploy.yml: only the deploy job joins "pages", only when the gate said publish, and it queues instead of cancelling', () => {
  assert.deepEqual(jobConcurrency(SHAPE.jobs.deploy), { group: 'pages', cancelInProgress: false });
  assert.match(jobIf(SHAPE.jobs.deploy), /needs\.gate\.outputs\.publish == 'true'/);
  // Nothing else in the file names the group.
  assert.equal((DEPLOY_YML.match(/group:/g) ?? []).length, 1);
});

test('deploy.yml: the cases the owner listed, from the gate decision and the concurrency rule above', () => {
  const deploy = jobConcurrency(SHAPE.jobs.deploy);
  // Which runs can enter the "pages" group at all: exactly those the gate lets publish.
  const enters = (decision) => decision.publish;
  const interrupts = (incomingDecision) => enters(incomingDecision) && deploy.cancelInProgress;
  const cases = {
    'a failed push CI completion': run({ conclusion: 'failure' }),
    'a cancelled push CI completion': run({ conclusion: 'cancelled' }),
    'a pull-request CI completion': run({ event: 'pull_request', headBranch: 'feature' }),
    'a late completion for an older commit (stale)': { ...run({ headSha: B }), tipSha: A },
    'a manual dry run': dispatch({ dryRun: true }),
    'a manual dry run from another branch': dispatch({ ref: 'refs/heads/x', dryRun: true }),
  };
  for (const [why, facts] of Object.entries(cases)) {
    const d = decideDeploy(facts);
    assert.equal(enters(d), false, `${why} must not enter the pages group`);
    assert.equal(interrupts(d), false, `${why} must not interrupt an eligible deployment`);
  }
  // Even an eligible newer run waits for the one in progress rather than cancelling it;
  // the in-progress run's last-moment tip check then stops it if it has become stale.
  assert.equal(interrupts(decideDeploy(run())), false);
});

test('deploy.yml: the deploy job re-verifies the default-branch tip before publishing, and builds the verified SHA', () => {
  const steps = SHAPE.jobs.deploy.join('\n');
  const tip = steps.indexOf('Still the tip of the default branch?');
  const publish = steps.indexOf('actions/deploy-pages@');
  assert.ok(tip > 0 && publish > tip, 'tip check comes before deploy-pages');
  assert.match(steps, /test "\$\{tip\}" = "\$\{SHA\}"/);
  assert.match(steps, /BRANCH: \$\{\{ github\.event\.repository\.default_branch \}\}/);
  const build = SHAPE.jobs.build.join('\n');
  assert.match(build, /ref: \$\{\{ needs\.gate\.outputs\.sha \}\}/);
  assert.match(build, /test "\$\(git rev-parse HEAD\)" = "\$\{\{ needs\.gate\.outputs\.sha \}\}"/);
  // A dry run uploads nothing, so it cannot be published even by mistake.
  assert.match(build, /if: \$\{\{ needs\.gate\.outputs\.publish == 'true' \}\}\n\s+uses: actions\/upload-pages-artifact/);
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

/**
 * Every test in `source` that sets its own timeout, as { title, timeoutMs }. Reads the repository's
 * one style: `it('title', () => {` … `}, 30_000);`. A template title is returned as written.
 */
function explicitTimeouts(source) {
  const found = [];
  let title = null;
  for (const line of source.split('\n')) {
    title = /^\s*it\((['`])(.*)\1, /.exec(line)?.[2] ?? title;
    const ms = /^\s*\}, ([\d_]+)\);/.exec(line)?.[1];
    if (ms) found.push({ title, timeoutMs: Number(ms.replaceAll('_', '')) });
  }
  return found;
}
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** True when `title` is `written`, or fills in the `${…}` holes of a template title. */
const titleMatches = (written, title) => new RegExp(`^${written.split(/\$\{[^}]*\}/).map(escapeRegExp).join('.+')}$`).test(title);

const PHYSICS_TESTS = new URL('../../src/physics/__tests__/', import.meta.url);

test('timings: the budgets list every test with its own timeout, and no other, at half of it (TD-26)', () => {
  const budgets = JSON.parse(readFileSync(new URL('../ci/test-timing-budgets.json', import.meta.url), 'utf8'));
  assert.equal(budgets.defaultBudgetMs, 2500); // half of Vitest's default 5,000 ms
  const files = readdirSync(PHYSICS_TESTS).filter((f) => f.endsWith('.test.ts'));
  const declared = files.flatMap((file) => explicitTimeouts(readFileSync(new URL(file, PHYSICS_TESTS), 'utf8')).map((t) => ({ file, ...t })));
  assert.ok(declared.length >= 8, `only ${declared.length} explicit timeouts found`);
  for (const d of declared) {
    assert.ok(budgets.tests.some((t) => t.file === d.file && titleMatches(d.title, t.title)), `${d.file}: "${d.title}" sets ${d.timeoutMs} ms but has no budget`);
  }
  for (const t of budgets.tests) {
    const d = declared.find((x) => x.file === t.file && titleMatches(x.title, t.title));
    assert.ok(d, `${t.file}: "${t.title}" has a budget but no timeout of its own`);
    assert.equal(t.timeoutMs, d.timeoutMs, t.title);
    assert.equal(t.budgetMs, t.timeoutMs / 2, t.title);
  }
});

test('timings: the reader of explicit timeouts sees plain and template titles, and only those tests', () => {
  const source = "  it('plain', () => {\n  });\n  it('slow', () => {\n  }, 30_000);\n    it(`at ${x} s`, () => {\n    }, 9000);\n";
  assert.deepEqual(explicitTimeouts(source), [{ title: 'slow', timeoutMs: 30000 }, { title: 'at ${x} s', timeoutMs: 9000 }]);
  assert.ok(titleMatches('at ${x} s (a)', 'at 0.2 s (a)'));
  assert.ok(!titleMatches('at ${x} s (a)', 'at 0.2 s a'));
});

test('timings: no global timeout, so one slow test cannot raise the limit of the rest', () => {
  const config = readFileSync(new URL('../../vitest.config.ts', import.meta.url), 'utf8');
  const { scripts } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
  assert.doesNotMatch(config + JSON.stringify(scripts) + readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8'), /testTimeout|hookTimeout/i);
});

test('timings: a listed budget that no test in the report uses is named', () => {
  const rows = [{ file: 'a.test.ts', shortTitle: 'kept' }];
  const tests = [{ file: 'a.test.ts', title: 'kept' }, { file: 'a.test.ts', title: 'renamed' }];
  assert.deepEqual(unmatchedBudgets(rows, { tests }).map((t) => t.title), ['renamed']);
});

// --- actionlint in static-checks (Wave 5, W5-5, #113; pays TD-21)
//
// The workflow linter runs from a pinned release whose archive is checked against a
// SHA-256 recorded in ci.yml before it is unpacked or run. These tests keep that true.

const CI_YML = readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8');
const CI_SHAPE = workflowShape(CI_YML);
/** The `static-checks` step whose name mentions actionlint, as one block of text. */
function actionlintStep() {
  const block = CI_SHAPE.jobs['static-checks'] ?? [];
  const start = block.findIndex((l) => /^ {6}- name: .*actionlint/i.test(l));
  if (start < 0) return null;
  const rest = block.slice(start + 1);
  const end = rest.findIndex((l) => /^ {6}- /.test(l));
  return [block[start], ...(end < 0 ? rest : rest.slice(0, end))].join('\n');
}

test('actionlint: static-checks lints the workflows, before npm ci', () => {
  const step = actionlintStep();
  assert.ok(step, 'static-checks has a step named after actionlint');
  const block = CI_SHAPE.jobs['static-checks'].join('\n');
  assert.ok(block.indexOf(step) < block.indexOf('run: npm ci'), 'cheapest failure first: actionlint runs before npm ci');
});

test('actionlint: an exact release version and a 64-hex SHA-256 are pinned, never "latest"', () => {
  const step = actionlintStep() ?? '';
  assert.match(step, /ACTIONLINT_VERSION: \d+\.\d+\.\d+\s*$/m);
  assert.match(step, /ACTIONLINT_SHA256: [0-9a-f]{64}\s*$/m);
  assert.doesNotMatch(step, /latest/);
  assert.match(step, /https:\/\/github\.com\/rhysd\/actionlint\/releases\/download\/v\$\{ACTIONLINT_VERSION\}\//);
});

test('actionlint: the archive is checksum-verified (strict) before it is unpacked or run, and failures stop the step', () => {
  const step = actionlintStep() ?? '';
  assert.match(step, /set -euo pipefail/);
  const check = step.search(/sha256sum --check --strict/);
  const untar = step.search(/tar -xzf/);
  const runIt = step.search(/actionlint" -no-color/);
  assert.ok(check > 0 && untar > check && runIt > untar, 'order: verify, unpack, run');
});

test('actionlint: the shellcheck and pyflakes integrations are off (unpinned runner tools would make results drift)', () => {
  const step = actionlintStep() ?? '';
  assert.match(step, /-shellcheck= /);
  assert.match(step, /-pyflakes=(\s|$)/);
});
