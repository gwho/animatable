// Unit tests for the pure parts of scripts/lesson-smoke.mjs (W4-3). The browser run
// itself is `npm run test:smoke`, in the course-accessibility CI job.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { FIXTURE_DIR, SELF_TEST_FIXTURES, firstDifference, isResetButton, listPhase2Lessons } from '../lesson-smoke.mjs';

test('listPhase2Lessons keeps lessons 0008 on and nothing else', () => {
  const pages = ['index.html', 'lessons/0007-ci-cd-review-gates.html', 'lessons/0008-stepping-time-forward.html', 'lessons/0012-first-order-lags.html', 'tutorials/08.html'];
  assert.deepEqual(listPhase2Lessons(pages), ['lessons/0008-stepping-time-forward.html', 'lessons/0012-first-order-lags.html']);
});

test('the real course has at least the four Track A lessons 0008–0011', () => {
  const lessons = listPhase2Lessons();
  for (const n of ['0008', '0009', '0010', '0011']) assert.ok(lessons.some((p) => p.startsWith(`lessons/${n}-`)), n);
});

test('isResetButton: ids ending in "reset" count; a quiz "Try again" and lookalikes do not', () => {
  assert.equal(isResetButton({ id: 'reset', isQuizReset: false }), true);
  assert.equal(isResetButton({ id: 'chatter-reset', isQuizReset: false }), true);
  assert.equal(isResetButton({ id: 'chatter-reset', isQuizReset: true }), false);
  assert.equal(isResetButton({ id: 'presets', isQuizReset: false }), false);
  assert.equal(isResetButton({ id: 'unreset-x', isQuizReset: false }), false);
  assert.equal(isResetButton({ id: null, isQuizReset: false }), false);
});

test('firstDifference names the first line that changed', () => {
  assert.equal(firstDifference('a\nb\nc', 'a\nB\nc'), '"b" became "B"');
  assert.equal(firstDifference('a', 'a\nextra'), '"∅" became "extra"');
  assert.equal(firstDifference('same', 'same'), 'none');
});

test('the self-test lists every planted-defect fixture on disk, the valid fixtures, and an expected problem for the rest', () => {
  const onDisk = readdirSync(FIXTURE_DIR).filter((f) => f.endsWith('.html')).sort();
  assert.deepEqual(SELF_TEST_FIXTURES.map(([f]) => f).sort(), onDisk);
  assert.deepEqual(SELF_TEST_FIXTURES.filter(([, e]) => e === null).map(([f]) => f), ['valid.html', 'two-unlabelled-preset-sections.html']);
  assert.ok(SELF_TEST_FIXTURES.length >= 8);
});
