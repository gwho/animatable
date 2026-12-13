import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateMathml } from '../validate-mathml.mjs';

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
