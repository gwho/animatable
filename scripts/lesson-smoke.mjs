// Browser smoke test for the Phase 2 lessons (Wave 4, W4-3; Wave 3 retro W3-9,
// Track A audit TA-3). Until now the lessons' interactive behaviour was checked by
// scripts kept outside the repository; this one is committed and runs in CI.
//
// Every Phase 2 lesson (course/lessons/0008-… on) is served under the Pages subpath
// /animatable/course/ by request interception, exactly as the axe gate does, and at
// 320 and 1280 px the script checks, by the course's own markup conventions:
//   1. load: no console error, no uncaught exception, no request outside the
//      course subpath, no missing file;
//   2. every quiz ([data-quiz], course/assets/quiz.js): all right answers give
//      "Score: N / N", "Try again" clears every question, all wrong answers give
//      "Score: 0 / N", and "Try again" clears it again;
//   0. the lesson has at least one quiz, and every quiz at least one question;
//   3. every preset button ([data-preset]): clicked after each other preset in its
//      section (or, for a lone preset, after the section is disturbed), it changes
//      the section at least once, and the presets' results are not all the same;
//   4. every reset button (an id ending in "reset", not a quiz's "Try again"): its
//      section is disturbed, the disturbance is confirmed, and the button must
//      restore the section's initial state (text, input values, checked states).
//      A button labelled exactly "Reset" restores everything, so the section is
//      disturbed through all its controls (ranges, radios, checkboxes, selects,
//      number inputs, other buttons). Any other label (e.g. 0008's "Back to rest")
//      restarts a run but keeps the learner's chosen inputs: the inputs are moved
//      off their defaults first and must survive the reset, then only the section's
//      other buttons (e.g. "Step") disturb it. A "Reset" button without such an id
//      is reported, so it cannot be skipped silently.
// No error leaves the page unreported: every page and width is checked, then all
// problems are printed and the exit code is 1.
//
// Usage: node scripts/lesson-smoke.mjs [--browser=chromium|firefox|webkit] [page-substring ...]
//        node scripts/lesson-smoke.mjs --self-test   (planted-defect fixtures: each must
//        report its defect, valid.html must pass; scripts/__tests__/fixtures/lesson-smoke/)
// Needs that Playwright browser (CI: `npx playwright install --with-deps chromium`).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE_PATH, ORIGIN, WIDTHS, contentType, listCoursePages, parseArgs, resolveCourseFile } from './axe-course.mjs';
import { phase2LessonNumber } from './lib/course-pages.mjs';

/** The Phase 2 lesson pages under course/, as paths relative to it, sorted. */
export function listPhase2Lessons(pages = listCoursePages()) {
  return pages.filter((p) => phase2LessonNumber(p) !== null);
}

/** True for a widget Reset button: id ends in "reset" and it is not a quiz's "Try again". */
export function isResetButton({ id, isQuizReset }) {
  return !isQuizReset && /(^|-)reset$/i.test(id ?? '');
}

/**
 * Runs in the page. A string describing the state of `section`: its visible text
 * plus every form control's value and checked state. Canvas pixels are not included.
 */
function sectionState(section) {
  const controls = [...section.querySelectorAll('input, select, textarea')]
    .map((el) => `${el.id || el.name}=${el.type === 'radio' || el.type === 'checkbox' ? el.checked : el.value}`);
  return `${section.innerText}\n--controls--\n${controls.join('\n')}`;
}

/** Runs in the page: only the form controls' values and checked states. */
function controlsState(section) {
  return [...section.querySelectorAll('input, select, textarea')]
    .map((el) => `${el.id || el.name}=${el.type === 'radio' || el.type === 'checkbox' ? el.checked : el.value}`)
    .join('\n');
}

/**
 * Runs in the page: moves every control in `section` away from its current value,
 * then clicks its action buttons. With `buttonsOnly` it only clicks the buttons;
 * with `inputsOnly` it only moves the controls.
 */
function disturbSection(section, buttonsOnly, inputsOnly = false) {
  const fire = (el) => {
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  if (buttonsOnly) return clickButtons(section);
  for (const el of section.querySelectorAll('input[type="range"]')) {
    const min = Number(el.min || 0);
    const max = Number(el.max || 100);
    el.value = String(Number(el.value) === max ? min : max);
    fire(el);
  }
  // Text-like inputs and textareas: an empty default must change too, or a reset that
  // clears the learner's text would look like it kept it.
  for (const el of section.querySelectorAll('textarea, input:not([type]), input[type="text"], input[type="search"], input[type="email"], input[type="url"], input[type="tel"]')) {
    el.value = `${el.value}~smoke`;
    fire(el);
  }
  for (const el of section.querySelectorAll('input[type="number"]')) {
    el.value = String(Number(el.value || 0) + 1.5);
    fire(el);
  }
  const radioGroups = new Map();
  for (const el of section.querySelectorAll('input[type="radio"]')) {
    if (!radioGroups.has(el.name)) radioGroups.set(el.name, []);
    radioGroups.get(el.name).push(el);
  }
  for (const group of radioGroups.values()) {
    const next = group.find((el) => !el.checked);
    if (next) next.click();
  }
  for (const el of section.querySelectorAll('input[type="checkbox"]')) el.click();
  for (const el of section.querySelectorAll('select')) {
    el.selectedIndex = (el.selectedIndex + 1) % el.options.length;
    fire(el);
  }
  if (!inputsOnly) clickButtons(section);
}

/** Runs in the page: clicks every enabled action button that is not a reset, quiz or preset. */
function clickButtons(section) {
  for (const el of section.querySelectorAll('button')) {
    const isReset = !el.hasAttribute('data-quiz-reset') && /(^|-)reset$/i.test(el.id);
    if (isReset || el.hasAttribute('data-choice') || el.hasAttribute('data-quiz-reset') || el.hasAttribute('data-preset') || el.disabled) continue;
    el.click();
  }
}

/** A control that cannot be clicked within this is a failure, not a 30 s hang. */
const CLICK_TIMEOUT_MS = 2000;

const DISTURB_SOURCE = `${clickButtons}\n${disturbSection}`;

/** Checks every quiz on the page; returns problem strings. */
async function checkQuizzes(page, label) {
  const problems = [];
  const quizzes = await page.locator('[data-quiz]').all();
  // Every Phase 2 lesson ends its increments with a retrieval quiz (contract R12.1),
  // so finding none means the markup lost its data-quiz hook and quiz.js bound nothing.
  if (quizzes.length === 0) problems.push(`${label}: no [data-quiz] section found; a Phase 2 lesson must have at least one quiz`);
  for (const [qi, quiz] of quizzes.entries()) {
    const name = `${label} quiz ${qi + 1}`;
    const questions = await quiz.locator('.question').all();
    const n = questions.length;
    if (n === 0) {
      problems.push(`${name}: no .question inside the quiz, so "Score: 0 / 0" would pass`);
      continue;
    }
    const answerAll = async (pickRight) => {
      for (const q of questions) {
        const answer = await q.getAttribute('data-answer');
        const choice = pickRight ? q.locator(`button[data-choice="${answer}"]`) : q.locator(`button[data-choice]:not([data-choice="${answer}"])`).first();
        if ((await choice.count()) === 0) {
          problems.push(`${name}: a question has no ${pickRight ? 'right' : 'wrong'} choice to click (data-answer="${answer}")`);
          continue;
        }
        await choice.click({ timeout: CLICK_TIMEOUT_MS });
      }
    };
    const score = async () => (await quiz.locator('[data-score]').textContent())?.trim();
    // quiz.js's reset: no result, every choice enabled and unmarked, feedback empty and
    // unclassed, explanation hidden, and the score back to its unanswered text.
    const cleared = async () => {
      for (const q of questions) {
        if ((await q.getAttribute('data-result')) !== null) return false;
        if ((await q.locator('button[data-choice]:disabled').count()) > 0) return false;
        if ((await q.locator('button[data-choice].correct, button[data-choice].incorrect').count()) > 0) return false;
        const feedback = q.locator('.feedback');
        if ((await feedback.count()) > 0) {
          if (((await feedback.first().textContent()) ?? '').trim() !== '') return false;
          if ((await q.locator('.feedback.ok, .feedback.bad').count()) > 0) return false;
        }
        const explain = q.locator('.explain');
        if ((await explain.count()) > 0 && !(await explain.first().evaluate((el) => el.hidden))) return false;
      }
      return (await score()) === `0 correct so far · 0 of ${n} answered`;
    };
    await answerAll(true);
    if ((await score()) !== `Score: ${n} / ${n}`) problems.push(`${name}: all right answers scored "${await score()}", expected "Score: ${n} / ${n}"`);
    await quiz.locator('[data-quiz-reset]').click({ timeout: CLICK_TIMEOUT_MS });
    if (!(await cleared())) {
      problems.push(`${name}: "Try again" did not clear every question`);
      continue; // the wrong-answer pass needs enabled buttons
    }
    await answerAll(false);
    if ((await score()) !== `Score: 0 / ${n}`) problems.push(`${name}: all wrong answers scored "${await score()}", expected "Score: 0 / ${n}"`);
    await quiz.locator('[data-quiz-reset]').click({ timeout: CLICK_TIMEOUT_MS });
    if (!(await cleared())) problems.push(`${name}: "Try again" did not clear every question after wrong answers`);
  }
  return { problems, count: quizzes.length };
}

/** Checks every preset button; returns problem strings. */
async function checkPresets(page, label) {
  const problems = [];
  const presets = await page.locator('button[data-preset]').all();
  const bySection = new Map();
  for (const btn of presets) {
    const section = btn.locator('xpath=ancestor::section[1]');
    // Keyed by the section's position, so two unlabelled sections never share a group.
    const key = await section.evaluate((s) => [...document.querySelectorAll('section')].indexOf(s));
    if (!bySection.has(key)) bySection.set(key, { section, buttons: [] });
    bySection.get(key).buttons.push(btn);
  }
  const click = async (btn, section) => {
    await btn.click({ timeout: CLICK_TIMEOUT_MS });
    await page.waitForTimeout(50);
    return section.evaluate(sectionState);
  };
  for (const [key, { section, buttons }] of bySection) {
    const names = await Promise.all(buttons.map(async (b) => `${label} preset "${(await b.textContent())?.trim()}"`));
    if (buttons.length === 1) {
      // One preset: move the section away first (it may already show the preset's
      // state, e.g. a default scenario), then the preset must change it.
      await section.evaluate((s, src) => new Function('s', `${src}\nreturn disturbSection(s, false);`)(s), DISTURB_SOURCE);
      await page.waitForTimeout(50);
      const away = await section.evaluate(sectionState);
      if ((await click(buttons[0], section)) === away) problems.push(`${names[0]}: clicking it did not change its section`);
      continue;
    }
    // Several presets: each is clicked from the state each other preset leaves, and
    // it works if it changes the section from at least one of them. So one dead
    // preset cannot hide behind working ones (it changes nothing from any state), a
    // working preset is not blamed for a dead neighbour, and a preset that matches
    // the starting state still counts. Diversity uses post-click states only.
    const results = [];
    for (let i = 0; i < buttons.length; i += 1) {
      let changed = false;
      for (let j = 0; j < buttons.length && !changed; j += 1) {
        if (j === i) continue;
        const from = await click(buttons[j], section);
        const to = await click(buttons[i], section);
        changed = to !== from;
        results.push(to);
      }
      if (!changed) problems.push(`${names[i]}: clicking it after each other preset in its section changed nothing`);
    }
    if (new Set(results).size < 2) problems.push(`${label} presets in section #${key}: every preset leaves the section in the same state`);
  }
  return { problems, count: presets.length };
}

/** Checks every widget Reset button; returns problem strings. */
async function checkResets(page, label) {
  const problems = [];
  const buttons = await page.locator('button[id]').all();
  // A button labelled "Reset" without a reset id would be skipped below, and the
  // page would report "0 reset(s)" as a pass, so name it.
  const undiscovered = await page.locator('button').evaluateAll((els) =>
    els.filter((el) => el.textContent.trim() === 'Reset' && !el.hasAttribute('data-quiz-reset') && !/(^|-)reset$/i.test(el.id))
      .map((el) => el.id || el.outerHTML.slice(0, 60)));
  for (const b of undiscovered) problems.push(`${label}: a button labelled "Reset" (${b}) has no id ending in "reset", so the smoke test cannot find and check it`);
  let count = 0;
  for (const btn of buttons) {
    const id = await btn.getAttribute('id');
    const isQuizReset = (await btn.getAttribute('data-quiz-reset')) !== null;
    if (!isResetButton({ id, isQuizReset })) continue;
    count += 1;
    const fullReset = (await btn.textContent())?.trim() === 'Reset';
    const name = `${label} #${id}${fullReset ? '' : ' (run reset: inputs kept)'}`;
    const section = btn.locator('xpath=ancestor::section[1]');
    if (!fullReset) {
      // A run reset must keep the learner's inputs, so first move them off their
      // defaults (without pressing any button) and check that the reset keeps them.
      await section.evaluate((s, src) => new Function('s', `${src}\nreturn disturbSection(s, false, true);`)(s), DISTURB_SOURCE);
      await page.waitForTimeout(50);
      const chosen = await section.evaluate(controlsState);
      await btn.click({ timeout: CLICK_TIMEOUT_MS });
      await page.waitForTimeout(50);
      const kept = await section.evaluate(controlsState);
      if (kept !== chosen) problems.push(`${name}: it changed the learner's inputs (first difference: ${firstDifference(chosen, kept)})`);
    }
    // Reset first, so the reference is the state Reset itself produces (some
    // widgets start mid-animation or with a computed table), then disturb.
    await btn.click({ timeout: CLICK_TIMEOUT_MS });
    await page.waitForTimeout(50);
    const initial = await section.evaluate(sectionState);
    // disturbSection calls clickButtons, so both are sent to the page as source.
    await section.evaluate((s, { src, buttonsOnly }) => new Function('s', 'b', `${src}\nreturn disturbSection(s, b);`)(s, buttonsOnly), {
      src: DISTURB_SOURCE,
      buttonsOnly: !fullReset,
    });
    await page.waitForTimeout(50);
    const disturbed = await section.evaluate(sectionState);
    if (disturbed === initial) {
      problems.push(`${name}: its section's controls changed nothing, so Reset was not exercised`);
      continue;
    }
    await btn.click({ timeout: CLICK_TIMEOUT_MS });
    await page.waitForTimeout(50);
    const restored = await section.evaluate(sectionState);
    if (restored !== initial) problems.push(`${name}: Reset did not restore the section (first difference: ${firstDifference(initial, restored)})`);
  }
  return { problems, count };
}

export function firstDifference(a, b) {
  const la = a.split('\n');
  const lb = b.split('\n');
  for (let i = 0; i < Math.max(la.length, lb.length); i += 1) {
    if (la[i] !== lb[i]) return `"${la[i] ?? '∅'}" became "${lb[i] ?? '∅'}"`;
  }
  return 'none';
}

/** Serves `${BASE_PATH}…` from course/ (or a fixture directory for the self-test), recording errors. */
async function routeCourse(page, errors, fixtureDir = null) {
  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.startsWith('data:')) return route.continue();
    const fixture = fixtureDir && new URL(url).pathname.startsWith(`${BASE_PATH}fixtures/`)
      ? join(fixtureDir, new URL(url).pathname.slice(`${BASE_PATH}fixtures/`.length))
      : null;
    const file = fixture ?? resolveCourseFile(url);
    if (file === null) {
      errors.push(`request outside ${BASE_PATH}: ${url}`);
      return route.abort();
    }
    if (!existsSync(file)) {
      errors.push(`missing file (404): ${url}`);
      return route.fulfill({ status: 404, body: 'not found' });
    }
    return route.fulfill({ status: 200, contentType: contentType(file), body: readFileSync(file) });
  });
}

/** Loads one page and runs every check on it; returns { problems, summary }. */
async function checkPage(context, urlPath, label, fixtureDir = null) {
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console error: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`uncaught: ${String(e)}`));
  await routeCourse(page, errors, fixtureDir);
  await page.goto(`${ORIGIN}${BASE_PATH}${urlPath}`, { waitUntil: 'load' });
  const quizzes = await checkQuizzes(page, label);
  const presets = await checkPresets(page, label);
  const resets = await checkResets(page, label);
  await page.close();
  return {
    problems: [...quizzes.problems, ...presets.problems, ...resets.problems, ...errors.map((e) => `${label}: ${e}`)],
    summary: `${quizzes.count} quiz(zes), ${presets.count} preset(s), ${resets.count} reset(s)`,
  };
}

/**
 * The planted-defect fixtures (scripts/__tests__/fixtures/lesson-smoke/): each is a
 * small lesson with one known defect and the problem text the gate must report.
 * `valid.html` and `two-unlabelled-preset-sections.html` have none and must pass, so the
 * checks are not simply failing everything.
 */
export const SELF_TEST_FIXTURES = [
  ['valid.html', null],
  ['no-quiz.html', 'no [data-quiz] section found'],
  ['empty-quiz.html', 'no .question inside the quiz'],
  ['sticky-quiz-reset.html', '"Try again" did not clear every question'],
  ['dead-preset.html', 'preset "Dead": clicking it after each other preset in its section changed nothing'],
  ['identical-presets.html', 'every preset leaves the section in the same state'],
  ['unfound-reset.html', 'a button labelled "Reset" (wipe) has no id ending in "reset"'],
  ['run-reset-reverts-input.html', 'it changed the learner\'s inputs'],
  ['two-unlabelled-preset-sections.html', null],
  ['run-reset-clears-text.html', 'it changed the learner\'s inputs'],
];
export const FIXTURE_DIR = fileURLToPath(new URL('./__tests__/fixtures/lesson-smoke/', import.meta.url));

/** Runs the gate on each fixture; returns failure strings (empty when every fixture behaves as expected). */
async function selfTest(browser) {
  const failures = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  try {
    for (const [file, expected] of SELF_TEST_FIXTURES) {
      const { problems } = await checkPage(context, `fixtures/${file}`, file, FIXTURE_DIR);
      const ok = expected === null ? problems.length === 0 : problems.some((p) => p.includes(expected));
      console.log(`${ok ? 'ok  ' : 'FAIL'} self-test ${file}: ${expected === null ? 'must pass' : `must report "${expected}"`}${problems.length ? ` (reported: ${problems[0]}${problems.length > 1 ? ` … +${problems.length - 1}` : ''})` : ' (reported nothing)'}`);
      if (!ok) failures.push(`self-test ${file}: expected ${expected === null ? 'no problems' : `"${expected}"`}, got ${problems.length ? problems.join(' | ') : 'none'}`);
    }
  } finally {
    await context.close();
  }
  return failures;
}

async function main(argv) {
  const self = argv.includes('--self-test');
  const { engine, filters } = parseArgs(argv.filter((a) => a !== '--self-test'));
  const playwright = await import('playwright');
  const browser = await playwright[engine].launch();
  const failures = [];
  try {
    if (self) {
      failures.push(...(await selfTest(browser)));
      console.log(`\n${engine}: ${SELF_TEST_FIXTURES.length} planted-defect fixture(s)`);
    } else {
      const pages = listPhase2Lessons().filter((p) => filters.length === 0 || filters.some((f) => p.includes(f)));
      if (pages.length === 0) throw new Error('no Phase 2 lessons matched');
      for (const width of WIDTHS) {
        const context = await browser.newContext({ viewport: { width, height: 900 } });
        for (const pagePath of pages) {
          const label = `${pagePath} @${width}px`;
          const { problems, summary } = await checkPage(context, pagePath, label);
          failures.push(...problems);
          console.log(`${problems.length === 0 ? 'ok  ' : 'FAIL'} ${label}: ${summary}`);
        }
        await context.close();
      }
      console.log(`\n${engine}: ${pages.length} Phase 2 lesson(s) x ${WIDTHS.length} widths`);
    }
  } finally {
    await browser.close();
  }
  if (failures.length > 0) {
    console.error(`\n${failures.length} problem(s):\n${failures.join('\n')}`);
    process.exitCode = 1;
  } else {
    console.log('0 problems');
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error);
    process.exitCode = 2;
  });
}
