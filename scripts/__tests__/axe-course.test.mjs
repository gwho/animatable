// The pure parts of the course accessibility gate (W3-7, #49). The browser run
// itself is a CI step (`npm run test:a11y`); these tests keep its page list and
// its request mapping honest without launching a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { AXE_TAGS, BASE_PATH, COURSE_DIR, ORIGIN, WIDTHS, contentType, formatViolations, listCoursePages, parseArgs, resolveCourseFile } from '../axe-course.mjs';

test('every course HTML page is in the gate, and nothing else', () => {
  // Independent of listCoursePages's own walk: Node's recursive readdir.
  const all = readdirSync(COURSE_DIR, { recursive: true }).map(String)
    .filter((p) => p.endsWith('.html')).map((p) => p.split('\\').join('/')).sort();
  assert.ok(all.length >= 12, 'course map, nine lessons, maths and helper reference');
  assert.deepEqual(listCoursePages(), all);
  assert.ok(listCoursePages().includes('index.html'));
  assert.ok(listCoursePages().includes('lessons/0002-pure-solvers-zero-speed.html'));
});

test('the gate checks a phone width and a desktop width with WCAG 2.1 AA and best practice', () => {
  assert.deepEqual(WIDTHS, [320, 1280]);
  for (const tag of ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']) assert.ok(AXE_TAGS.includes(tag), tag);
});

test('requests under the Pages subpath map to files in course/', () => {
  assert.equal(resolveCourseFile(`${ORIGIN}${BASE_PATH}lessons/0001-types-constants-invariants.html`), join(COURSE_DIR, 'lessons/0001-types-constants-invariants.html'));
  assert.equal(resolveCourseFile(`${ORIGIN}${BASE_PATH}assets/course.css?v=1`), join(COURSE_DIR, 'assets/course.css'));
  assert.equal(resolveCourseFile(`${ORIGIN}${BASE_PATH}`), join(COURSE_DIR, 'index.html'), 'a directory serves its index, as Pages does');
  assert.equal(resolveCourseFile(`${ORIGIN}${BASE_PATH}math`), join(COURSE_DIR, 'math/index.html'), 'no trailing slash: Pages redirects to the index');
});

test('anything outside the subpath is refused, so a CDN or a root-absolute path fails the page', () => {
  assert.equal(resolveCourseFile('https://cdn.jsdelivr.net/npm/mathjax/es5/tex-mml-chtml.js'), null);
  assert.equal(resolveCourseFile(`${ORIGIN}/assets/course.css`), null, 'root-absolute /assets breaks under /animatable/');
  assert.equal(resolveCourseFile(`${ORIGIN}/animatable/workbench.html`), null);
  assert.equal(resolveCourseFile(`${ORIGIN}${BASE_PATH}..%2F..%2Fpackage.json`), null, 'no escaping course/');
  assert.equal(resolveCourseFile(`${ORIGIN}${BASE_PATH}assets/x%E0.css`), null, 'a malformed escape is refused, not thrown');
});

test('content types match what GitHub Pages serves for the course assets', () => {
  assert.equal(contentType('a/b.html'), 'text/html; charset=utf-8');
  assert.equal(contentType('x.CSS'), 'text/css; charset=utf-8');
  assert.equal(contentType('f.woff2'), 'font/woff2');
  assert.equal(contentType('unknown.bin'), 'application/octet-stream');
});

test('violations are reported per page, width and rule, with at most three targets', () => {
  const lines = formatViolations('lessons/x.html', 320, [
    { id: 'scrollable-region-focusable', impact: 'serious', nodes: [1, 2, 3, 4].map((i) => ({ target: [`pre:nth-of-type(${i})`] })) },
  ]);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^lessons\/x\.html @320px: scrollable-region-focusable \(serious\) 4 node\(s\): /);
  assert.equal(lines[0].split(' | ').length, 3);
});

test('the engine defaults to Chromium and only Playwright engines are accepted', () => {
  assert.deepEqual(parseArgs([]), { engine: 'chromium', filters: [] });
  assert.deepEqual(parseArgs(['--browser=webkit', '0005']), { engine: 'webkit', filters: ['0005'] });
  assert.throws(() => parseArgs(['--browser=edge']), /unknown browser/);
});
