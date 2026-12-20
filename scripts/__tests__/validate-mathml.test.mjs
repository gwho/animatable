import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { hasMathStartTag, missingMathProblem, validateMathml } from '../validate-mathml.mjs';
import { phase2LessonNumber } from '../lib/course-pages.mjs';

const wrap = (inner, attrs = 'display="block"') => `<p>x</p>\n<math ${attrs}>${inner}</math>`;
const messages = (html) => validateMathml(html).map((p) => p.message);

test('the course MathML reference set is valid', () => {
  const html = readFileSync(new URL('../../course/math/mathml-reference.html', import.meta.url), 'utf8');
  assert.deepEqual(validateMathml(html), []);
});

test('a well-formed fraction, sub/superscript, table and token text pass', () => {
  const ok = wrap(
    '<mfrac><mi>a</mi><mrow><mi>b</mi><mo>+</mo><mn>1</mn></mrow></mfrac>' +
      '<msubsup><mo>∫</mo><mn>0</mn><mi>T</mi></msubsup><mspace width="1em"></mspace>' +
      '<mtable class="align"><mtr><mtd><mi mathvariant="normal">Δ</mi></mtd></mtr></mtable>',
  );
  assert.deepEqual(validateMathml(ok), []);
});

test('fixed-arity elements must have exactly their number of children', () => {
  assert.match(messages(wrap('<mfrac><mi>a</mi></mfrac>'))[0], /<mfrac> needs exactly 2 children, found 1/);
  assert.match(messages(wrap('<msub><mi>a</mi><mi>b</mi><mi>c</mi></msub>'))[0], /<msub> needs exactly 2 children, found 3/);
  assert.match(messages(wrap('<munderover><mo>∑</mo><mi>k</mi></munderover>'))[0], /needs exactly 3/);
});

test('unknown elements and HTML inside math are rejected', () => {
  assert.match(messages(wrap('<mfenced><mi>a</mi></mfenced>'))[0], /<mfenced> is not a MathML Core element/);
  assert.match(messages(wrap('<div>a</div>')).join('\n'), /<div> is not a MathML Core element/);
});

test('mtable may hold only mtr, and mtr only mtd', () => {
  assert.match(messages(wrap('<mtable><mtd><mi>a</mi></mtd></mtable>'))[0], /<mtable> may contain only <mtr>/);
  assert.match(messages(wrap('<mtable><mtr><mi>a</mi></mtr></mtable>'))[0], /<mtr> may contain only <mtd>/);
});

test('tokens hold text only and bare text needs a token', () => {
  assert.match(messages(wrap('<mi><mn>1</mn></mi>'))[0], /inside token element <mi>/);
  assert.match(messages(wrap('<mrow>x</mrow>'))[0], /text "x" directly inside <mrow>/);
  assert.match(messages(wrap('<mi></mi>'))[0], /<mi> is empty/);
});

test('unbalanced tags are reported', () => {
  assert.match(messages(wrap('<mrow><mi>a</mi>'))[0], /<mrow> is never closed|does not match/);
  assert.match(messages('<math display="block"><mi>a</mi>').join('\n'), /1 <math> opened but 0 closed/);
});

test('attributes MathML Core ignores are rejected with the alternative', () => {
  assert.match(messages(wrap('<mtable columnalign="right left"><mtr><mtd><mi>a</mi></mtd></mtr></mtable>'))[0], /class="align"/);
  assert.match(messages(wrap('<mi mathvariant="bold">x</mi>'))[0], /Unicode letter/);
  assert.match(messages(wrap('<mi>x</mi>', 'display="sideways"'))[0], /must be "block" or "inline"/);
});

test('problems carry the line number in the page', () => {
  const [problem] = validateMathml('<p>a</p>\n<p>b</p>\n<math><mfrac><mi>a</mi></mfrac></math>');
  assert.equal(problem.line, 3);
});

// W4-3 (Wave 3 retro W3-8): a Phase 2 lesson with no <math> must fail, not be skipped.

test('phase2LessonNumber: lessons 0008 on, any separator; everything else is null', () => {
  assert.equal(phase2LessonNumber('course/lessons/0008-stepping-time-forward.html'), 8);
  assert.equal(phase2LessonNumber('/abs/course/lessons/0012-first-order-lags.html'), 12);
  assert.equal(phase2LessonNumber('course\\lessons\\0011-x.html'), 11);
  assert.equal(phase2LessonNumber('course/lessons/0007-ci-cd-review-gates.html'), null);
  assert.equal(phase2LessonNumber('course/tutorials/0008-x.html'), null);
  assert.equal(phase2LessonNumber('course/lessons/0008-x.md'), null);
  assert.equal(phase2LessonNumber('course/lessons/notes.html'), null);
  // A slice split under contract R3.4 keeps its number with a letter suffix (13a, 13b).
  assert.equal(phase2LessonNumber('course/lessons/0013a-which-parameter-matters-most.html'), 13);
  assert.equal(phase2LessonNumber('course/lessons/0013b-x.html'), 13);
  assert.equal(phase2LessonNumber('course/lessons/0013ab-x.html'), null);
  assert.equal(phase2LessonNumber('course/lessons/0013A-x.html'), null);
});

test('missingMathProblem: a Phase 2 lesson with no <math> is a problem; with <math>, or Phase 1, it is not', () => {
  assert.match(missingMathProblem('course/lessons/0009-how-wrong.html', '<p>no maths</p>'), /0009 has no <math> element.*R17\.2/);
  assert.equal(missingMathProblem('course/lessons/0009-how-wrong.html', '<math display="block"><mi>x</mi></math>'), null);
  assert.equal(missingMathProblem('course/lessons/0003-seam.html', '<p>no maths</p>'), null);
  assert.equal(missingMathProblem('course/index.html', '<p>no maths</p>'), null);
  // Commented-out or quoted MathML is not a math element.
  assert.match(missingMathProblem('course/lessons/0009-how-wrong.html', '<!-- <math><mi>x</mi></math> -->'), /no <math> element/);
  assert.match(missingMathProblem('course/lessons/0009-how-wrong.html', '<script>const s = "<math>";</script>'), /no <math> element/);
  assert.equal(missingMathProblem('course/lessons/0009-how-wrong.html', '<!-- note --><math><mi>x</mi></math>'), null);
});

test('every Phase 2 lesson on disk passes the presence rule', () => {
  const dir = new URL('../../course/lessons/', import.meta.url);
  const lessons = readdirSync(dir).filter((f) => phase2LessonNumber(`lessons/${f}`) !== null);
  assert.ok(lessons.length >= 4, `found ${lessons.length}`);
  for (const f of lessons) assert.equal(missingMathProblem(`lessons/${f}`, readFileSync(new URL(f, dir), 'utf8')), null, f);
});

test('hasMathStartTag: finds a real <math> start tag the way the HTML tokenizer would', () => {
  const yes = {
    'plain': '<p>x</p><math><mi>x</mi></math>',
    'with attributes': '<math display="block"><mi>x</mi></math>',
    'upper case': '<MATH><mi>x</mi></MATH>',
    '"<!--" inside a script string, then real MathML': '<script>const marker = "<!--";</script><math><mi>x</mi></math>',
    'abbreviated comment <!--> before MathML': '<!--><math><mi>x</mi></math>',
    'abbreviated comment <!---> before MathML': '<!---><math><mi>x</mi></math>',
    'comment closed by --!>': '<!-- note --!><math><mi>x</mi></math>',
    'text that touches a removed comment': 'a<!-- x --><math><mi>x</mi></math>',
  };
  for (const [why, html] of Object.entries(yes)) assert.equal(hasMathStartTag(html), true, why);
  const no = {
    'no maths': '<p>no maths</p>',
    'inside a comment': '<!-- <math><mi>x</mi></math> -->',
    'inside a script string': '<script>const s = "<math>";</script>',
    'inside a style block': '<style>/* <math> */</style>',
    'inside a textarea': '<textarea><math></math></textarea>',
    'inside the title': '<title><math></title>',
    'inside an attribute value': '<p title="<math>">x</p>',
    'inside a single-quoted attribute': "<p data-x='<math>'>x</p>",
    'a longer tag name': '<math-x></math-x>',
    'an end tag only': '</math>',
    'an unterminated comment': '<!-- <math>',
  };
  for (const [why, html] of Object.entries(no)) assert.equal(hasMathStartTag(html), false, why);
});
