// Bounded waits (Wave 6, W6-1; pays TD-26): the helper itself, the waits that use it,
// and a guard that stops a new unbounded loop entering the test code.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseAst } from 'rolldown/parseAst';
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
// Every loop that no counter limits must either go through a helper or say why it ends,
// in a `// bounded: <reason>` comment on its line or the line above. A `for` counts as
// limited when its condition compares, with < or >, a variable that its update changes;
// `for (let n = 0; !done(); n += 1)` counts, but limits nothing, so it is reported.
//
// What this cannot see: whether a reason is true (that is for the reviewer), a counter
// that the body resets, recursion or callbacks that reschedule themselves, helpers in
// src/ outside __tests__, and loops inside the course pages, where the smoke test's own
// timeouts apply.
//
// Not scanned: scripts/validate-mathml.mjs, an HTML tokenizer. Its loops move an index
// through a string of fixed length and wait for no simulated event.
const NOT_SCANNED = new Set(['scripts/validate-mathml.mjs']);
const REASON = /\/\/ bounded: \S/;

/** Calls `visit` on every syntax-tree node under `node`. */
function walkTree(node, visit) {
  if (Array.isArray(node)) for (const n of node) walkTree(n, visit);
  else if (node && typeof node === 'object') {
    if (typeof node.type === 'string') visit(node);
    for (const value of Object.values(node)) walkTree(value, visit);
  }
}

function namesIn(node) {
  const names = new Set();
  walkTree(node, (n) => n.type === 'Identifier' && names.add(n.name));
  return names;
}

/** True when the condition of a `for` compares (< or >) a variable that its update changes. */
function isCounted({ test, update }) {
  if (!test || !update) return false;
  const changed = new Set();
  walkTree(update, (n) => {
    if (n.type === 'UpdateExpression') for (const name of namesIn(n.argument)) changed.add(name);
    if (n.type === 'AssignmentExpression') for (const name of namesIn(n.left)) changed.add(name);
  });
  // The counter itself, or arithmetic on it such as `k + 1`; not `a[k]` or `f(k)`, which need not rise.
  const usesCounter = (n) => (n.type === 'BinaryExpression' ? usesCounter(n.left) || usesCounter(n.right) : n.type === 'Identifier' && changed.has(n.name));
  // Every way to stay in the loop must include the comparison: `a && b` needs one side, `a || b` both.
  const limits = (n) => {
    if (n.type === 'ParenthesizedExpression') return limits(n.expression);
    if (n.type === 'LogicalExpression') return n.operator === '&&' ? limits(n.left) || limits(n.right) : limits(n.left) && limits(n.right);
    if (n.type !== 'BinaryExpression' || !/^[<>]=?$/.test(n.operator)) return false;
    return [n.left, n.right].some(usesCounter);
  };
  return limits(test);
}

/** The 1-based lines of `source` that open a loop which is neither counted nor explained. */
function unexplainedLoops(source, lang = 'js') {
  const lines = source.split('\n');
  const found = [];
  walkTree(parseAst(source, { lang }), (n) => {
    const open = n.type === 'WhileStatement' || n.type === 'DoWhileStatement' || (n.type === 'ForStatement' && !isCounted(n));
    if (!open) return;
    const i = source.slice(0, n.start).split('\n').length - 1;
    if (!REASON.test(lines[i]) && !/^\s*\/\/ bounded: \S/.test(lines[i - 1] ?? '')) found.push(i + 1);
  });
  return found;
}

function testSources() {
  const files = [];
  for (const dir of ['scripts', 'src']) {
    for (const e of readdirSync(join(REPO, dir), { recursive: true, withFileTypes: true })) {
      const path = relative(REPO, join(e.parentPath, e.name));
      if (e.isFile() && /\.[cm]?[jt]sx?$/.test(e.name) && (dir === 'scripts' || path.includes('__tests__'))) files.push(path);
    }
  }
  return files.filter((f) => !NOT_SCANNED.has(f));
}

describe('guard: no unexplained open loop in test code', () => {
  const count = (s) => unexplainedLoops(s).length;

  it('reports every loop that nothing limits, however it is written', () => {
    for (const s of [
      'while (v > 0) step();', 'while\n(v > 0) step();', '/* x */ while (true) { }', 'do { step(); } while (v > 0)', 'do\n{ step(); }\nwhile (v > 0)',
      'for (;;) { }', 'for (;; n += 1) { }', 'for (let i = f(); i < n; ) { }', 'for (let n = 0; !done(); n += 1) step();',
      'for (let n = 0; pending().length > 0; n += 1) step();', 'for (let i = 0; i < n || !done(); i += 1) step();', 'for (let i = 0; a[i] > 0; i += 1) { }', 'const f = () => { while (x) y(); };',
    ]) assert.equal(count(s), 1, s);
    assert.deepEqual(unexplainedLoops('const a = 1;\nwhile (a) {\n  for (;;) {}\n}'), [2, 3]);
    assert.deepEqual(unexplainedLoops('let v: number = 1;\nwhile (v! > 0) v -= 1;', 'ts'), [2]);
  });

  it('accepts counted loops, loops over a list, and text that only looks like a loop', () => {
    for (const s of [
      'for (let i = 0; i < n; i += 1) { }', 'for (let i = 9; i >= 0; i--) { }', 'for (let i = 0; i < limitS / dt && !done(); i += 1) step();', 'for (const x of xs) { }',
      'for (let k = 1; k + 1 < n; k += 1) { }',
      '// while (v > 0) step();', 'const s = "while (v > 0)";', 'const meanwhile = f(x);',
    ]) assert.equal(count(s), 0, s);
  });

  it('accepts a reason only next to the loop, and only if it says something', () => {
    assert.equal(count('// bounded: at most 12 events\nfor (;;) { }'), 0);
    assert.equal(count('while (i < n) i += 1; // bounded: i rises to n'), 0);
    assert.equal(count('// bounded:\nwhile (x) { }'), 1);
    assert.equal(count('// bounded: at most 12\n\nwhile (x) { }'), 1);
    assert.equal(count('while (a) a -= 1; // bounded: a falls\nwhile (x) { }'), 1, 'one reason does not cover the next loop');
  });

  it('scripts/ and every src __tests__ folder', () => {
    const files = testSources();
    assert.ok(files.length > 60, `only ${files.length} files scanned`);
    const open = files.flatMap((f) => unexplainedLoops(readFileSync(join(REPO, f), 'utf8'), f.split('.').at(-1).replace(/^[cm]/, '')).map((line) => `${f}:${line}`));
    assert.deepEqual(open, [], 'use stepUntil/simulateUntil (scripts/lib/bounded-loop.mjs) or runUntil (inertiaOracle.ts), or add `// bounded: <reason>`');
  });
});
