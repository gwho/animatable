// Tests for the numeric core of course/assets/phase2.js. The file is a classic
// browser script, so it runs here in a vm context with a stand-in `window`,
// the same way a lesson loads it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../../course/assets/phase2.js', import.meta.url), 'utf8');
const sandbox = { window: {} };
vm.runInNewContext(source, sandbox, { filename: 'phase2.js' });
const P = sandbox.window.Phase2;
// Arrays made inside the vm context have that context's Array prototype, so
// copy results into this realm before deepEqual compares them.
const plain = (value) => JSON.parse(JSON.stringify(value));

test('linearScale maps the domain onto the range and inverts it', () => {
  const s = P.linearScale([0, 10], [0, 200]);
  assert.equal(s(0), 0);
  assert.equal(s(5), 100);
  assert.equal(s(10), 200);
  assert.equal(s.invert(150), 7.5);
});

test('linearScale handles an inverted range (SVG y grows downwards) and negative domains', () => {
  const y = P.linearScale([-5, 5], [100, 0]);
  assert.equal(y(-5), 100);
  assert.equal(y(0), 50);
  assert.equal(y(5), 0);
});

test('linearScale with a zero-range domain maps every value to the middle of the range', () => {
  const s = P.linearScale([3, 3], [0, 200]);
  assert.equal(s(3), 100);
  assert.equal(s(99), 100);
});

test('linearScale returns NaN for non-finite input instead of a bogus coordinate', () => {
  const s = P.linearScale([0, 1], [0, 1]);
  assert.ok(Number.isNaN(s(Number.NaN)));
  assert.ok(Number.isNaN(s(Infinity)));
});

test('extent spans every finite point of every series and skips non-finite values', () => {
  const series = [
    { points: [[0, 1], [1, Number.NaN], [2, -3]] },
    { points: [[-1, 4], [Infinity, 0]] },
  ];
  assert.deepEqual(plain(P.extent(series)), { x: [-1, 2], y: [-3, 4] });
});

test('extent of empty or all-non-finite data is null', () => {
  assert.equal(P.extent([]), null);
  assert.equal(P.extent([{ points: [] }]), null);
  assert.equal(P.extent([{ points: [[Number.NaN, 1]] }]), null);
});

test('padExtent widens a zero-range interval so a single point is plottable', () => {
  assert.deepEqual(plain(P.padExtent([5, 5])), [4.5, 5.5]);
  assert.deepEqual(plain(P.padExtent([0, 0])), [-1, 1]);
  assert.deepEqual(plain(P.padExtent([-2, -2])), [-2.2, -1.8]);
  assert.deepEqual(plain(P.padExtent([0, 10])), [0, 10]);
});

test('niceTicks returns round, evenly spaced values covering the interval', () => {
  assert.deepEqual(plain(P.niceTicks(0, 10, 5)), [0, 2, 4, 6, 8, 10]);
  assert.deepEqual(plain(P.niceTicks(0, 1, 5)), [0, 0.2, 0.4, 0.6, 0.8, 1]);
  assert.deepEqual(plain(P.niceTicks(-3, 7, 5)), [-2, 0, 2, 4, 6]);
  assert.deepEqual(plain(P.niceTicks(0.1, 0.35, 3)), [0.1, 0.2, 0.3]);
});

test('niceTicks of a zero or non-finite interval returns at most one tick', () => {
  assert.deepEqual(plain(P.niceTicks(2, 2, 5)), [2]);
  assert.deepEqual(plain(P.niceTicks(Number.NaN, 1, 5)), []);
});

test('formatNumber rounds for display only, uses a true minus sign and never shows −0', () => {
  assert.equal(P.formatNumber(9.528646742805192, 3), '9.529');
  assert.equal(P.formatNumber(-0.00001, 2), '0.00');
  assert.equal(P.formatNumber(-1.5, 1), '−1.5');
  assert.equal(P.formatNumber(1234.5, 0), '1,235');
  assert.equal(P.formatNumber(Number.NaN, 2), '—');
  assert.equal(P.formatNumber(Infinity, 2), '—');
});

test('formatNumber switches to scientific notation for very small or large magnitudes when asked', () => {
  assert.equal(P.formatNumber(1.8e-4, 2, { sci: true }), '1.80 × 10⁻⁴');
  assert.equal(P.formatNumber(5.7e-14, 1, { sci: true }), '5.7 × 10⁻¹⁴');
  assert.equal(P.formatNumber(0, 2, { sci: true }), '0.00');
});

test('formatting never changes the value used for computation', () => {
  const x = 1 / 3;
  P.formatNumber(x, 2);
  assert.equal(x, 1 / 3);
});

test('polylineSegments transforms points to pixels and breaks the line at non-finite values', () => {
  const sx = P.linearScale([0, 2], [0, 100]);
  const sy = P.linearScale([0, 1], [50, 0]);
  const segs = P.polylineSegments([[0, 0], [1, 1], [1.5, Number.NaN], [2, 0.5]], sx, sy);
  assert.deepEqual(plain(segs), ['0,50 50,0', '100,25']);
  assert.deepEqual(plain(P.polylineSegments([], sx, sy)), []);
});

test('polylineSegments rounds pixel coordinates to 0.01 px to keep SVG small', () => {
  const s = P.linearScale([0, 3], [0, 1]);
  assert.deepEqual(plain(P.polylineSegments([[1, 1]], s, s)), ['0.33,0.33']);
});

test('niceTicks never hangs or explodes on extreme input (review findings)', () => {
  // Beyond 2^53 the loop counter could not advance; fall back to the two ends.
  assert.deepEqual(plain(P.niceTicks(1e16, 1e16 + 2, 5)), [1e16, 1e16 + 2]);
  // A range that overflows to Infinity falls back to the ends too.
  assert.deepEqual(plain(P.niceTicks(-Number.MAX_VALUE, Number.MAX_VALUE, 5)), [-Number.MAX_VALUE, Number.MAX_VALUE]);
  // A huge requested count is capped at 50 intervals.
  assert.ok(P.niceTicks(0, 1, 1e7).length <= 51);
  // count 0 means one interval, not the default.
  assert.deepEqual(plain(P.niceTicks(0, 10, 0)), [0, 10]);
  // Tiny ranges must not throw from toFixed.
  const tiny = P.niceTicks(0, 1e-101, 5);
  assert.ok(tiny.length >= 2 && tiny.every(Number.isFinite));
});

test('formatNumber handles subnormals, bad digit counts and decides sci after rounding', () => {
  assert.equal(P.formatNumber(5e-324, 2, { sci: true }), '4.94 × 10⁻³²⁴');
  assert.equal(P.formatNumber(1, -1), '1');
  assert.equal(P.formatNumber(1.5, 2.7), '1.50');
  assert.equal(P.formatNumber(0.00099996, 2, { sci: true }), '1.00 × 10⁻³');
  assert.equal(P.formatNumber(999999.7, 0, { sci: true }), '1 × 10⁶');
});
