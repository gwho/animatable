// Keeps the exact mutation patches reproducible (Wave 1 retro W1-3): every
// mutant's pattern must still occur exactly once in today's physics source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { EQUIVALENT, FINGERPRINT_TESTS, MUTANTS, PHYSICS_DIR, WITHOUT_FINGERPRINT_PATTERN, applyMutant, classifyRun } from '../mutation-probe.mjs';

const root = new URL('../../', import.meta.url);

test('the probe keeps the 40 original mutants unchanged, then M41–M150, in order', () => {
  assert.equal(MUTANTS.length, 150);
  MUTANTS.forEach(([name], i) => assert.match(name, new RegExp(`^M${i + 1} `)));
  // M1–M40 exactly as at 9732d36 (name, file, find, replace), so kill counts stay comparable.
  const original = createHash('sha256').update(JSON.stringify(MUTANTS.slice(0, 40))).digest('hex');
  assert.equal(original, '81d7431e6a534c9af3566cb10dd50b6e6b68b2786d7feb695445867195e35b25');
});

for (const mutant of MUTANTS) {
  test(`${mutant[0]}: its pattern occurs exactly once and changes the source`, () => {
    const source = readFileSync(new URL(`${PHYSICS_DIR}${mutant[1]}`, root), 'utf8');
    const mutated = applyMutant(source, mutant);
    assert.notEqual(mutated, source);
  });
}

test('applyMutant refuses an ambiguous or missing pattern', () => {
  assert.throws(() => applyMutant('a a', ['Mx', 'f', 'a', 'b']), /found 2 times/);
  assert.throws(() => applyMutant('a', ['Mx', 'f', 'z', 'b']), /found 0 times/);
});

// R20.7 classification (Wave 2 retro W2-3): a crashed or empty run is never a kill.

const file = (name, ...assertions) => ({ name: `/r/src/physics/__tests__/${name}`, status: assertions.some((a) => a.status === 'failed') ? 'failed' : 'passed', assertionResults: assertions });
const pass = (title) => ({ title, fullName: title, status: 'passed' });
const fail = (title) => ({ title, fullName: title, status: 'failed' });

test('classifyRun: no report (runner crashed) is INVALID, not a kill', () => {
  assert.equal(classifyRun('M1 x', null).kind, 'INVALID');
  assert.equal(classifyRun('M1 x', { nope: 1 }).kind, 'INVALID');
});

test('classifyRun: a file that failed to load, with no failing assertion anywhere, is INVALID', () => {
  const report = { numTotalTests: 3, testResults: [{ name: '/r/a.test.ts', status: 'failed', message: 'SyntaxError: x\nstack', assertionResults: [] }, file('b.test.ts', pass('ok'))] };
  const r = classifyRun('M1 x', report);
  assert.equal(r.kind, 'INVALID');
  assert.match(r.reason, /a\.test\.ts: SyntaxError: x/);
});

test('classifyRun: a load failure never counts, but failing assertions elsewhere still kill', () => {
  const report = { numTotalTests: 3, testResults: [{ name: '/r/a.test.ts', status: 'failed', message: 'boom', assertionResults: [] }, file('b.test.ts', fail('real check'))] };
  const r = classifyRun('M1 x', report);
  assert.equal(r.kind, 'DEDICATED');
  assert.deepEqual(r.dedicated, ['b.test.ts > real check']);
  assert.match(r.reason, /not counted/);
});

test('classifyRun: zero tests collected is INVALID', () => {
  assert.equal(classifyRun('M1 x', { numTotalTests: 0, testResults: [] }).kind, 'INVALID');
});

test('classifyRun: all green is SURVIVED, or EQUIVALENT only when justified in EQUIVALENT', () => {
  const report = { numTotalTests: 1, testResults: [file('a.test.ts', pass('ok'))] };
  assert.equal(classifyRun('M99 x', report).kind, 'SURVIVED');
  EQUIVALENT.M99 = 'test-only justification';
  try {
    assert.deepEqual([classifyRun('M99 x', report).kind, classifyRun('M99 x', report).reason], ['EQUIVALENT', 'test-only justification']);
  } finally {
    delete EQUIVALENT.M99;
  }
});

test('classifyRun: only fingerprint tests failing is FINGERPRINT-ONLY; any other failure is DEDICATED', () => {
  const fp = file('params.test.ts', fail(FINGERPRINT_TESTS[0][1]), pass('other'));
  assert.equal(classifyRun('M1 x', { numTotalTests: 2, testResults: [fp] }).kind, 'FINGERPRINT-ONLY');
  const both = { numTotalTests: 3, testResults: [fp, file('kinematicAngles.test.ts', fail('wheel angle follows travel'))] };
  const r = classifyRun('M1 x', both);
  assert.equal(r.kind, 'DEDICATED');
  assert.deepEqual(r.dedicated, ['kinematicAngles.test.ts > wheel angle follows travel']);
});

test('classifyRun: a dedicated test in the fingerprint file still counts as dedicated', () => {
  const r = classifyRun('M1 x', { numTotalTests: 2, testResults: [file('params.test.ts', fail('P1 analytic reference cases aero force'), fail(FINGERPRINT_TESTS[1][1]))] });
  assert.equal(r.kind, 'DEDICATED');
  assert.equal(r.dedicated.length, 1);
});

test('classifyRun: a non-zero exit with no failing assertion (unhandled error) is INVALID, and so is a timeout', () => {
  const green = { numTotalTests: 1, success: false, testResults: [file('a.test.ts', pass('ok'))] };
  const r = classifyRun('M1 x', green, { code: 1, stderr: 'Unhandled error\n at x' });
  assert.equal(r.kind, 'INVALID');
  assert.match(r.reason, /exit 1.*Unhandled error/);
  assert.equal(classifyRun('M1 x', null, { code: -1, timedOut: true }).kind, 'INVALID');
});

test('every listed fingerprint test exists, verbatim, in its file', () => {
  for (const [f, title] of FINGERPRINT_TESTS) {
    const source = readFileSync(new URL(`${PHYSICS_DIR}__tests__/${f}`, root), 'utf8');
    assert.ok(source.includes(`it('${title}'`), `${f}: ${title}`);
  }
});

test('--without-fingerprint skips exactly the fingerprint tests', () => {
  const re = new RegExp(WITHOUT_FINGERPRINT_PATTERN);
  for (const [, title] of FINGERPRINT_TESTS) assert.equal(re.test(`P1 some describe ${title}`), false, title);
  assert.equal(re.test('P1 analytic reference cases aero force at 30 m/s'), true);
  assert.equal(re.test('correctness: creep from rest a = 0.03'), true);
});
