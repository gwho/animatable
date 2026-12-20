// Checks the expected answers in scripts/__tests__/fixtures/math-start-tag-cases.mjs
// (the listed cases and the generated closing-tag-prefix cases)
// against Chromium's own HTML parser, so the tokenizer in validate-mathml.mjs is held
// to the browser and not to our reading of the spec. Each case is loaded as a page
// (scripting enabled, as for a learner) and the answer is whether any <math> element
// exists, counting template contents. Run by `npm run test:smoke` in CI.
import { fileURLToPath } from 'node:url';
import { MATH_START_TAG_CASES, closingTagPrefixCases } from './__tests__/fixtures/math-start-tag-cases.mjs';
import { hasMathStartTag } from './validate-mathml.mjs';

export async function browserHasMath(page, html) {
  await page.setContent(html, { waitUntil: 'domcontentloaded' });
  return page.evaluate(() => {
    const count = (root) =>
      root.querySelectorAll('math').length +
      [...root.querySelectorAll('template')].reduce((n, t) => n + count(t.content), 0);
    return count(document) > 0;
  });
}

async function main() {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('pageerror', () => {}); // case scripts may be deliberately broken
  let problems = 0;
  const cases = [...MATH_START_TAG_CASES, ...closingTagPrefixCases()];
  for (const c of cases) {
    const seen = await browserHasMath(page, c.html);
    const ours = hasMathStartTag(c.html);
    const ok = seen === c.math && ours === c.math;
    if (!ok) problems += 1;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${c.why}: browser ${seen}, expected ${c.math}, tokenizer ${ours}`);
  }
  await browser.close();
  console.log(`math-tag-browser-check: ${cases.length} case(s) in Chromium, ${problems} problem(s)`);
  return problems ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(await main());
