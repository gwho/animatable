import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RULES, blockExcess, compare, decide, evaluate, lowerQuartile, makeRng, processExcess, spread } from '../lib/step-benchmark.mjs';

/** One process: 20 timed blocks. `slow` gives how many of them are `by` times slower. */
const process_ = (ns, { slow = 0, by = 1 } = {}) => Array.from({ length: 20 }, (_, i) => (i < slow ? ns * by : ns));
/** n processes with a little repeatable noise; every `every`-th is `by` times slower, starting at `from`. */
const build = (ns, { n = 80, every = 0, by = 1, from = 0, noise = 0.02, seed = 1 } = {}) => {
  const rng = makeRng(`${seed}`);
  return Array.from({ length: n }, (_, i) => process_(ns * (1 + noise * (rng() - 0.5)) * (every && i % every === from ? by : 1)));
};
const quiet = (over = {}) => ({ base: build(1000), control: build(1000, { seed: 2 }), planted: build(1200, { seed: 3 }), off: build(1000, { seed: 4 }), ...over });
const verdict = (raw, budget = { off: 1.15 }) => decide(raw, budget, makeRng('t'));

test('lower quartile: the value at index floor(n/4) of the sorted process medians', () => {
  assert.equal(lowerQuartile([9, 1, 8, 2, 7, 3, 6, 4].map((x) => process_(x))), 3);
  assert.equal(lowerQuartile([5, 4, 3, 2, 1].map((x) => process_(x))), 2);
});
test('a process counts by the median of its blocks, so one long pause does not move it', () => {
  assert.equal(lowerQuartile([process_(10, { slow: 1, by: 90 })]), 10);
});
test('the interval holds the true ratio, and a seed makes it repeatable', () => {
  const a = compare(build(1000), build(1100, { seed: 2 }), makeRng('x')), b = compare(build(1000), build(1100, { seed: 2 }), makeRng('x'));
  assert.deepEqual(a, b);
  assert.ok(a.low < 1.1 && a.high > 1.1 && a.high - a.low < 0.02, JSON.stringify(a));
});
test('rounds stay together: a disturbance shared within rounds cancels in the interval', () => {
  const wave = Array.from({ length: 80 }, (_, i) => 1 + (i % 8) * 0.1), base = wave.map((w) => process_(1000 * w)), same = wave.map((w) => process_(1100 * w));
  const r = compare(base, same, makeRng('x'));
  assert.ok(Math.abs(r.low - 1.1) < 1e-9 && Math.abs(r.high - 1.1) < 1e-9, JSON.stringify(r));
});
test('busy neighbours: up to half of the processes slowed in either build does not fake a slowdown', () => {
  const r = verdict(quiet({ base: build(1000, { every: 4, by: 1.5 }), control: build(1000, { every: 4, by: 1.5, seed: 2 }), planted: build(1200, { every: 4, by: 1.5, seed: 3 }), off: build(1000, { every: 2, by: 1.5, seed: 4 }) }));
  assert.equal(r.results.off.value < 1.02, true);
});
test('pass and fail by the upper bound, with the edge inside', () => {
  const flat = (ns) => Array.from({ length: 80 }, () => process_(ns)), raw = (off) => ({ base: flat(1000), control: flat(1000), planted: flat(1200), off: flat(off) });
  assert.equal(verdict(raw(1150)).verdict, 'PASS');
  assert.equal(verdict(raw(1151)).verdict, 'FAIL');
});
test('the two budgets are separate, and +20 % and +45 % are over them', () => {
  const budget = { off: 1.15, on: 1.4 };
  assert.equal(verdict(quiet({ on: build(1350, { seed: 5 }) }), budget).verdict, 'PASS');
  assert.match(verdict(quiet({ on: build(1450, { seed: 5 }) }), budget).reason, /^on /);
  assert.match(verdict(quiet({ off: build(1200, { seed: 5 }), on: build(1350, { seed: 6 }) }), budget).reason, /^off /);
});
test('invalid: the baseline differs from itself, or a planted 20 % is read too low or too high', () => {
  for (const over of [{ control: build(1060, { seed: 2 }) }, { control: build(940, { seed: 2 }) }, { planted: build(1140, { seed: 3 }) }, { planted: build(1260, { seed: 3 }) }]) assert.equal(verdict(quiet(over)).verdict, 'INVALID');
});
test('invalid: the control trips either safeguard, so the safeguard cannot judge the candidate', () => {
  const r = verdict(quiet({ control: build(1000, { every: 4, by: 1.6, seed: 2 }) }));
  assert.equal(r.verdict, 'INVALID'); assert.match(r.reason, /control processes/);
  const pauses = build(1000, { seed: 2 }).map((b) => b.map((x, i) => (i < 3 ? x * 1.5 : x))), p = verdict(quiet({ control: pauses }));
  assert.equal(p.verdict, 'INVALID'); assert.match(p.reason, /control blocks/);
});
test('an invalid attempt never reads or reports the candidate', () => {
  const raw = quiet({ control: build(1100, { seed: 2 }) });
  Object.defineProperty(raw, 'off', { enumerable: true, get() { throw new Error('candidate read'); } });
  const r = verdict(raw);
  assert.equal(r.verdict, 'INVALID'); assert.equal(r.results, null);
});
test('a slowdown in a quarter of the processes passes the quartile but is suspicious', () => {
  const r = verdict(quiet({ off: build(1000, { every: 4, by: 1.6, seed: 4 }) }));
  assert.ok(r.results.off.high < 1.15);
  assert.equal(r.verdict, 'SUSPICIOUS'); assert.match(r.reason, /^off processes/);
});
test('a slowdown in a quarter of the blocks of every process is suspicious too', () => {
  const off = build(1000, { seed: 4 }).map((b) => b.map((x, i) => (i < 5 ? x * 1.6 : x)));
  assert.equal(verdict(quiet({ off })).verdict, 'SUSPICIOUS');
});
test('pauses inside processes are seen apart from slow processes, so noisy neighbours cannot hide them', () => {
  const noisy = (seed, by = 1) => build(1000, { every: 3, by: 1.5, seed }).map((b) => b.map((x, i) => (i < 3 ? x * by : x)));
  const r = verdict({ base: noisy(1), control: noisy(2), planted: noisy(3).map((b) => b.map((x) => x * 1.2)), off: noisy(4, 1.5) });
  assert.equal(r.verdict, 'SUSPICIOUS'); assert.match(r.reason, /^off blocks 0\.07/);
  assert.ok(Math.abs(processExcess(noisy(1), noisy(4, 1.5))) < 0.02);
});
test('the mean alone over the budget is suspicious even when the tail is below its own limit', () => {
  const off = build(1120, { every: 12, by: 1.8, seed: 4 });
  const r = verdict(quiet({ off }));
  assert.ok(processExcess(quiet().base, off) < RULES.processLimit);
  assert.equal(r.verdict, 'SUSPICIOUS'); assert.match(r.reason, /mean/);
});
test('the same share of slow processes in baseline and candidate is not suspicious', () => {
  assert.equal(verdict({ base: build(1000, { every: 4, by: 1.5 }), control: build(1000, { every: 4, by: 1.5, seed: 2 }), planted: build(1200, { every: 4, by: 1.5, seed: 3 }), off: build(1000, { every: 4, by: 1.5, seed: 4 }) }).verdict, 'PASS');
});
test('over budget is FAIL, not SUSPICIOUS', () => {
  assert.equal(verdict(quiet({ off: build(1300, { every: 4, by: 1.6, seed: 4 }) })).verdict, 'FAIL');
});
test('one frozen process or block cannot dominate: each counts three times at most', () => {
  const off = build(1000, { seed: 4 }); off[0] = process_(1e9); off[1] = process_(1000, { slow: 1, by: 1e9 });
  assert.ok(processExcess(build(1000), off) < 0.03); assert.ok(blockExcess(build(1000), off) < 0.03);
});
test('the report names median, quartiles, share of slow processes and time per step', () => {
  const r = spread(build(1000, { every: 4, by: 1.5, noise: 0 }));
  assert.deepEqual(r, { lowerQuartileNs: 1000, medianNs: 1000, upperQuartileNs: 1500, meanNs: 1125, slowShare: 0.25 });
});
test('first valid attempt counts; a valid fail or suspicion is not repeated; three invalid are inconclusive', () => {
  const bad = quiet({ control: build(1100, { seed: 2 }) }), good = quiet(), slow = quiet({ off: build(1300, { seed: 4 }) }), odd = quiet({ off: build(1000, { every: 4, by: 1.6, seed: 4 }) });
  const run = (...list) => { let n = 0; const r = evaluate(() => list[n++], { off: 1.15 }, 's'); return [r.verdict, n, r.attempts.length]; };
  assert.deepEqual(run(bad, good), ['PASS', 2, 2]);
  assert.deepEqual(run(slow, good), ['FAIL', 1, 1]);
  assert.deepEqual(run(odd, good), ['SUSPICIOUS', 1, 1]);
  assert.deepEqual(run(bad, bad, bad, good), ['INCONCLUSIVE', 3, 3]);
});
test('every attempt keeps its raw blocks', () => {
  const bad = quiet({ control: build(1100, { seed: 2 }) }), r = evaluate(() => bad, { off: 1.15 }, 's');
  assert.equal(r.attempts.every((a) => a.raw === bad), true);
});
test('unequal numbers of processes are refused', () => {
  assert.throws(() => compare(build(1000), build(1000, { n: 79 }), makeRng('x')), /80.*79/);
});
