// Bounded waits (Wave 6, W6-1; pays TD-26): the helper itself, the waits that use it,
// and a guard that stops a new unbounded loop entering the test code.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { simulateUntil, stepUntil, stepsWithin } from '../lib/bounded-loop.mjs';
import { runMetrics } from '../lib/slice-13a-elasticity-data.mjs';
import { FIXTURES } from '../verify-historical.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));

describe('stepUntil', () => {
  /** Counts to `target`, recording every call, so the order of checks and steps is visible. */
  const counter = (target) => {
    const calls = [];
    let n = 0;
    return { calls, done: () => (calls.push('check'), n >= target), step: (i) => (calls.push(i), (n += 1)) };
  };

  it('makes the same checks and steps, in the same order, as `while (!done()) step()`', () => {
    const bounded = counter(3);
    assert.equal(stepUntil(bounded.done, bounded.step, { maxSteps: 10, what: 'three' }), 3);
    assert.deepEqual(bounded.calls, ['check', 0, 'check', 1, 'check', 2, 'check']);
  });

  it('takes no step when the wait is already over', () => {
    const c = counter(0);
    assert.equal(stepUntil(c.done, c.step, { maxSteps: 1, what: 'none' }), 0);
    assert.deepEqual(c.calls, ['check']);
  });

  it('succeeds when the last allowed step ends the wait, and fails when one more is needed', () => {
    const last = counter(5);
    assert.equal(stepUntil(last.done, last.step, { maxSteps: 5, what: 'five' }), 5);
    const over = counter(6);
    assert.throws(() => stepUntil(over.done, over.step, { maxSteps: 5, what: 'six' }), { message: 'six: not reached within 5 steps' });
    assert.equal(over.calls.filter((c) => c !== 'check').length, 5);
  });

  it('reports the state at the end of the wait, not at its start', () => {
    let v = 0;
    assert.throws(() => stepUntil(() => false, () => (v += 2), { maxSteps: 4, what: 'never', describe: () => `v ${v}` }), {
      message: 'never: not reached within 4 steps; v 8',
    });
  });

  it('refuses a limit that would not bound the loop', () => {
    for (const maxSteps of [undefined, 0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.throws(() => stepUntil(() => true, () => {}, { maxSteps, what: 'x' }), RangeError, String(maxSteps));
    }
  });
});

describe('stepsWithin and simulateUntil', () => {
  it('covers the limit: 10 s is 600 steps at 1/60 s, and a part step counts as one', () => {
    assert.equal(stepsWithin(10, 1 / 60), 600);
    assert.equal(stepsWithin(1, 0.3), 4);
    for (const hz of [15, 30, 60, 240, 7680]) for (const s of [1, 10, 60, 600]) assert.equal(stepsWithin(s, 1 / hz), s * hz, `${s} s at ${hz} Hz`);
  });

  it('refuses a step or limit that is zero, negative or not a number', () => {
    for (const [limitS, dtS] of [[0, 1], [1, 0], [-1, 1], [1, -1], [Number.NaN, 1], [1, Number.NaN]]) {
      assert.throws(() => stepsWithin(limitS, dtS), RangeError);
      assert.throws(() => simulateUntil({ step() {} }, dtS, () => true, { limitS, what: 'x' }), RangeError);
    }
  });

  it('steps the store by dt and names the limit and the state when it gives up', () => {
    const steps = [];
    assert.throws(() => simulateUntil({ step: (dt) => steps.push(dt) }, 0.5, () => false, { limitS: 2, what: 'never', describe: () => `${steps.length} steps` }), {
      message: 'never (limit 2 s of simulated time at dt = 0.5 s): not reached within 4 steps; 4 steps',
    });
    assert.deepEqual(steps, [0.5, 0.5, 0.5, 0.5]);
  });
});

describe('shared waits fail, naming the car, when the event never happens', () => {
  // A planted engine whose cars never move. Without a limit each of these ran for ever.
  const car = () => ({ velocityMps: 0, distanceM: 0, quarterMile: null });
  const state = { ev: car(), ice: car() };
  const stuck = { FIXED_DT: 1 / 60, VEHICLE_PARAMS: {}, createSimulationStore: () => ({ getMutableState: () => state, step() {} }) };

  it('runMetrics (Slice 13a data)', () => {
    assert.throws(() => runMetrics(stuck), /both 400 m records with vehicle \{\} at 60 Hz .*not reached within 7200 steps; ev x 0 m, v 0 m\/s; ice x 0 m/);
  });

  for (const [id, message] of [
    ['before-b9-quarter-mile', /both 400 m records .*not reached within 7200 steps; EV x 0 m, ICE x 0 m/],
    ['before-b9-mass-elasticity', /both cars to 100 km\/h at .* kg .*not reached within 7200 steps; EV v 0 m\/s, ICE v 0 m\/s/],
  ]) {
    it(`fixture generator ${id}`, () => {
      const fixture = FIXTURES.find((f) => f.id === id);
      assert.ok(fixture, id);
      assert.throws(() => fixture.generate({ ...stuck, VEHICLE_PARAMS: { massKg: 1650 } }), message);
    });
  }
});

// --- Guard -------------------------------------------------------------------
//
// Every loop with no counter in its header must either go through the helper or say
// why it ends, in a `// bounded: <reason>` comment on its line or the line above.
// The reason is for the reviewer: this check cannot tell a true one from a false one,
// and it does not see a counted `for` whose counter never moves.
//
// Not scanned: scripts/validate-mathml.mjs, an HTML tokenizer. Its loops move an index
// through a string of fixed length and wait for no simulated event.
const NOT_SCANNED = new Set(['scripts/validate-mathml.mjs']);

const OPEN_LOOP = /\bwhile\s*\(|\bdo\s*\{|\bfor\s*\([^;()]*;(?:[^;]*);\s*\)/;
const REASON = /\/\/ bounded: \S/;

/** The 1-based lines of `source` that open an unexplained loop. Comment lines are skipped. */
function unexplainedLoops(source) {
  const lines = source.split('\n');
  return lines.flatMap((line, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line) || !OPEN_LOOP.test(line.replace(/\/\/ .*$/, ''))) return [];
    return REASON.test(line) || REASON.test(lines[i - 1] ?? '') ? [] : [i + 1];
  });
}

function testSources() {
  const walk = (dir) => readdirSync(join(REPO, dir), { recursive: true, withFileTypes: true });
  const files = [];
  for (const e of walk('scripts')) if (e.isFile() && e.name.endsWith('.mjs')) files.push(join(e.parentPath, e.name));
  for (const e of walk('src')) if (e.isFile() && /__tests__/.test(e.parentPath) && /\.tsx?$/.test(e.name)) files.push(join(e.parentPath, e.name));
  return files;
}

describe('guard: no unexplained open loop in test code', () => {
  it('finds each loop form, and accepts a reason only next to the loop', () => {
    const found = (s) => unexplainedLoops(s).length;
    for (const s of ['while (v > 0) step();', '  while(true) {', 'do {', 'for (;;) {', 'for (let i = 0; i < n; ) {']) assert.equal(found(s), 1, s);
    for (const s of ['for (let i = 0; i < n; i += 1) {', 'for (const x of xs) {', '// while (v > 0) step();', ' * `while (!done()) step()`', 'const meanwhile = f(x);']) assert.equal(found(s), 0, s);
    assert.equal(found('// bounded: at most 12 events\nfor (;;) {'), 0);
    assert.equal(found('while (i < n) i += 1; // bounded: i rises to n'), 0);
    assert.equal(found('// bounded:\nwhile (x) {'), 1, 'an empty reason');
    assert.equal(found('// bounded: at most 12\n\nwhile (x) {'), 1, 'a reason two lines up');
  });

  it('scripts/ and every src __tests__ folder', () => {
    const files = testSources();
    assert.ok(files.length > 60, `only ${files.length} files scanned`);
    const open = files.map((f) => relative(REPO, f)).filter((f) => !NOT_SCANNED.has(f) && !f.endsWith('bounded-loop.test.mjs'))
      .flatMap((f) => unexplainedLoops(readFileSync(join(REPO, f), 'utf8')).map((line) => `${f}:${line}`));
    assert.deepEqual(open, [], 'use stepUntil/simulateUntil (scripts/lib/bounded-loop.mjs) or runUntil (inertiaOracle.ts), or add `// bounded: <reason>`');
  });
});
