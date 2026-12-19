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
//   3. every preset button ([data-preset]): clicking it changes its section, and
//      the presets do not all leave the section in the same state;
//   4. every reset button (an id ending in "reset", not a quiz's "Try again"): its
//      section is disturbed, the disturbance is confirmed, and the button must
//      restore the section's initial state (text, input values, checked states).
//      A button labelled exactly "Reset" restores everything, so the section is
//      disturbed through all its controls (ranges, radios, checkboxes, selects,
//      number inputs, other buttons). Any other label (e.g. 0008's "Back to rest")
//      restarts a run but keeps the learner's chosen inputs, so only the section's
//      other buttons (e.g. "Step") disturb it.
// No error leaves the page unreported: every page and width is checked, then all
// problems are printed and the exit code is 1.
//
// Usage: node scripts/lesson-smoke.mjs [--browser=chromium|firefox|webkit] [page-substring ...]
// Needs that Playwright browser (CI: `npx playwright install --with-deps chromium`).
import { existsSync, readFileSync } from 'node:fs';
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

/**
 * Runs in the page: moves every control in `section` away from its current value,
 * or with `buttonsOnly` just clicks the section's action buttons.
 */
function disturbSection(section, buttonsOnly) {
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
  clickButtons(section);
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
  for (const [qi, quiz] of quizzes.entries()) {
    const name = `${label} quiz ${qi + 1}`;
    const questions = await quiz.locator('.question').all();
    const n = questions.length;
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
    const cleared = async () => {
      for (const q of questions) {
        if ((await q.getAttribute('data-result')) !== null) return false;
        if ((await q.locator('button[data-choice]:disabled').count()) > 0) return false;
      }
      return true;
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
  const statesBySection = new Map();
  for (const btn of presets) {
    const name = `${label} preset "${(await btn.textContent())?.trim()}"`;
    const section = btn.locator('xpath=ancestor::section[1]');
    const key = await section.evaluate((s) => s.getAttribute('aria-labelledby') ?? s.id ?? '');
    const before = await section.evaluate(sectionState);
    await btn.click({ timeout: CLICK_TIMEOUT_MS });
    await page.waitForTimeout(50);
    const after = await section.evaluate(sectionState);
    if (!statesBySection.has(key)) statesBySection.set(key, new Set([before]));
    statesBySection.get(key).add(after);
    // A preset may match the state it starts from (e.g. the default scenario), so
    // "changed" is judged over the whole set below, not click by click.
  }
  for (const [key, states] of statesBySection) {
    if (states.size < 2) problems.push(`${label} presets in section "${key}": no preset changed the section`);
  }
  return { problems, count: presets.length };
}

/** Checks every widget Reset button; returns problem strings. */
async function checkResets(page, label) {
  const problems = [];
  const buttons = await page.locator('button[id]').all();
  let count = 0;
  for (const btn of buttons) {
    const id = await btn.getAttribute('id');
    const isQuizReset = (await btn.getAttribute('data-quiz-reset')) !== null;
    if (!isResetButton({ id, isQuizReset })) continue;
    count += 1;
    const fullReset = (await btn.textContent())?.trim() === 'Reset';
    const name = `${label} #${id}${fullReset ? '' : ' (run reset: inputs kept)'}`;
    const section = btn.locator('xpath=ancestor::section[1]');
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

async function main(argv) {
  const { engine, filters } = parseArgs(argv);
  const playwright = await import('playwright');
  const pages = listPhase2Lessons().filter((p) => filters.length === 0 || filters.some((f) => p.includes(f)));
  if (pages.length === 0) throw new Error('no Phase 2 lessons matched');
  const browser = await playwright[engine].launch();
  const failures = [];
  try {
    for (const width of WIDTHS) {
      const context = await browser.newContext({ viewport: { width, height: 900 } });
      for (const pagePath of pages) {
        const label = `${pagePath} @${width}px`;
        const page = await context.newPage();
        const errors = [];
        page.on('console', (m) => { if (m.type() === 'error') errors.push(`console error: ${m.text()}`); });
        page.on('pageerror', (e) => errors.push(`uncaught: ${String(e)}`));
        await page.route('**/*', async (route) => {
          const url = route.request().url();
          if (url.startsWith('data:')) return route.continue();
          const file = resolveCourseFile(url);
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
        await page.goto(`${ORIGIN}${BASE_PATH}${pagePath}`, { waitUntil: 'load' });
        const before = failures.length;
        const quizzes = await checkQuizzes(page, label);
        const presets = await checkPresets(page, label);
        const resets = await checkResets(page, label);
        failures.push(...quizzes.problems, ...presets.problems, ...resets.problems);
        failures.push(...errors.map((e) => `${label}: ${e}`));
        const ok = failures.length === before;
        console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}: ${quizzes.count} quiz(zes), ${presets.count} preset(s), ${resets.count} reset(s)`);
        await page.close();
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }
  console.log(`\n${engine}: ${pages.length} Phase 2 lesson(s) x ${WIDTHS.length} widths`);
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
