#!/usr/bin/env node
/**
 * Checks the MathML inside hand-written course HTML. html-validate stops at
 * the <math> element, so a one-child <mfrac>, an unknown element or a <div>
 * inside an equation passes it silently and renders wrongly. This script
 * enforces the MathML Core subset the course uses:
 *
 * - every element is a MathML Core element;
 * - fixed-arity elements have their exact number of children (mfrac 2, ...);
 * - mtable holds only mtr, mtr holds only mtd;
 * - token elements (mi, mn, mo, mtext, ms) hold text only, mspace is empty;
 * - tags are balanced;
 * - attributes MathML Core ignores (columnalign, columnspacing, ...) and
 *   mathvariant values other than "normal" are rejected, with the
 *   CSS or Unicode alternative named in the message.
 *
 * A Phase 2 lesson (lessons/0008-… on) with no <math> at all is also a problem
 * (W4-3), since none of the checks above can see it.
 *
 * Usage: node scripts/validate-mathml.mjs [dir ...]   (default: course)
 * Exit code 1 when any problem is found. No dependencies.
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { phase2LessonNumber } from './lib/course-pages.mjs';

const CORE_ELEMENTS = new Set([
  'math', 'annotation', 'annotation-xml', 'maction', 'merror', 'mfrac', 'mi', 'mmultiscripts', 'mn', 'mo',
  'mover', 'mpadded', 'mphantom', 'mprescripts', 'mroot', 'mrow', 'ms', 'mspace', 'msqrt', 'mstyle', 'msub',
  'msubsup', 'msup', 'mtable', 'mtd', 'mtext', 'mtr', 'munder', 'munderover', 'none', 'semantics',
]);
const ARITY = { mfrac: 2, mroot: 2, msub: 2, msup: 2, msubsup: 3, munder: 2, mover: 2, munderover: 3 };
const TOKENS = new Set(['mi', 'mn', 'mo', 'mtext', 'ms']);
const IGNORED_ATTRS = {
  columnalign: 'use class="align" on mtable (course.css aligns the cells)',
  columnspacing: 'use CSS padding on mtd',
  rowalign: 'use CSS on mtd',
  rowspacing: 'use CSS padding on mtd',
  columnlines: 'use CSS borders on mtd',
  rowlines: 'use CSS borders on mtd',
  frame: 'use a CSS border on mtable',
  fontweight: 'use a Unicode bold letter (for example 𝐱)',
  mathcolor: 'use CSS color',
  mathbackground: 'use CSS background',
};

/**
 * Validates every <math> element in an HTML string.
 * @param {string} html
 * @returns {{ line: number, message: string }[]} problems, empty when valid
 */
export function validateMathml(html) {
  const problems = [];
  const lineOf = (index) => html.slice(0, index).split('\n').length;
  const mathBlock = /<math\b[\s\S]*?<\/math\s*>/gi;
  let block;
  while ((block = mathBlock.exec(html)) !== null) {
    checkBlock(block[0], block.index, lineOf, problems);
  }
  // A <math> opened but never closed is invisible to the block regex above.
  const opens = (html.match(/<math\b/gi) ?? []).length;
  const closes = (html.match(/<\/math\s*>/gi) ?? []).length;
  if (opens !== closes) problems.push({ line: 1, message: `${opens} <math> opened but ${closes} closed` });
  return problems;
}

function checkBlock(source, offset, lineOf, problems) {
  const tag = /<(\/?)([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)/g;
  const stack = []; // { name, children, line, hasText }
  let match;
  const report = (index, message) => problems.push({ line: lineOf(offset + index), message });
  while ((match = tag.exec(source)) !== null) {
    const [, closing, rawName, attrs = '', selfClosing, text] = match;
    const top = stack[stack.length - 1];
    if (text !== undefined) {
      if (text.trim() !== '' && top) {
        if (!TOKENS.has(top.name) && top.name !== 'annotation') {
          report(match.index, `text "${text.trim().slice(0, 20)}" directly inside <${top.name}>; wrap it in <mi>, <mn>, <mo> or <mtext>`);
        }
        top.hasText = true;
      }
      continue;
    }
    const name = rawName.toLowerCase();
    if (closing) {
      if (!top || top.name !== name) {
        report(match.index, `</${name}> does not match ${top ? `<${top.name}> opened on line ${top.line}` : 'any open element'}`);
        continue;
      }
      stack.pop();
      finish(top, match.index, report);
      const parent = stack[stack.length - 1];
      if (parent) parent.children.push(name);
      continue;
    }
    if (!CORE_ELEMENTS.has(name)) report(match.index, `<${name}> is not a MathML Core element`);
    if (top && TOKENS.has(top.name)) report(match.index, `<${name}> inside token element <${top.name}>; tokens hold text only`);
    if (top?.name === 'mspace') report(match.index, `<mspace> must be empty`);
    if (top?.name === 'mtable' && name !== 'mtr') report(match.index, `<mtable> may contain only <mtr>, found <${name}>`);
    if (top?.name === 'mtr' && name !== 'mtd') report(match.index, `<mtr> may contain only <mtd>, found <${name}>`);
    checkAttributes(name, attrs, match.index, report);
    const node = { name, children: [], line: lineOf(offset + match.index), hasText: false };
    if (selfClosing) {
      finish(node, match.index, report);
      if (top) top.children.push(name);
    } else {
      stack.push(node);
    }
  }
  for (const open of stack) problems.push({ line: open.line, message: `<${open.name}> is never closed` });
}

function finish(node, index, report) {
  const arity = ARITY[node.name];
  if (arity !== undefined && node.children.length !== arity) {
    report(index, `<${node.name}> needs exactly ${arity} children, found ${node.children.length}; group extra items in <mrow>`);
  }
  if (TOKENS.has(node.name) && !node.hasText && node.name !== 'mo') {
    report(index, `<${node.name}> is empty`);
  }
}

function checkAttributes(name, attrs, index, report) {
  const attr = /([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let a;
  while ((a = attr.exec(attrs)) !== null) {
    const key = a[1].toLowerCase();
    const value = a[2] ?? a[3] ?? a[4] ?? '';
    if (key in IGNORED_ATTRS) report(index, `${key} on <${name}> is ignored by MathML Core; ${IGNORED_ATTRS[key]}`);
    if (key === 'mathvariant' && !(name === 'mi' && value === 'normal')) {
      report(index, `mathvariant="${value}" on <${name}> is ignored by MathML Core except "normal" on <mi>; use a Unicode letter (for example 𝐱 or 𝑥)`);
    }
    if (name === 'math' && key === 'display' && value !== 'block' && value !== 'inline') {
      report(index, `display="${value}" on <math> must be "block" or "inline"`);
    }
  }
}

/**
 * A page with no <math> is invisible to the checks above, so a Phase 2 lesson that
 * lost its MathML would pass (Wave 3 retro W3-8). Every Phase 2 lesson must contain
 * at least one <math> element (contract R17.2). Returns the problem, or null.
 */
/**
 * True when `html` has a real <math> start tag, found the way an HTML tokenizer
 * would: comments (including the abbreviated `<!-->` and `<!--->`) and the text of
 * raw-text elements (script, style, textarea, title) are skipped, attribute values
 * are skipped (so `title="<math>"` is not a tag), and the tag name must be exactly
 * `math` (so `<math-x>` is not one).
 */
export function hasMathStartTag(html) {
  const RAW = new Set(['script', 'style', 'textarea', 'title']);
  const lower = html.toLowerCase();
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt < 0) return false;
    if (html.startsWith('<!--', lt)) {
      // Comment: `<!-->` and `<!--->` close at once; otherwise the first `-->` or `--!>`.
      if (html.startsWith('<!-->', lt)) { i = lt + 5; continue; }
      if (html.startsWith('<!--->', lt)) { i = lt + 6; continue; }
      const m = /--!?>/g;
      m.lastIndex = lt + 4;
      const close = m.exec(html);
      if (!close) return false;
      i = close.index + close[0].length;
      continue;
    }
    if (html[lt + 1] === '!' || html[lt + 1] === '?' || html[lt + 1] === '/') {
      // Doctype, processing instruction or end tag: skip to its `>`.
      const gt = html.indexOf('>', lt);
      if (gt < 0) return false;
      i = gt + 1;
      continue;
    }
    const name = /^[a-z][^\s/>]*/i.exec(html.slice(lt + 1, lt + 64))?.[0]?.toLowerCase();
    if (!name) { i = lt + 1; continue; }
    if (name === 'math') return true;
    // Skip the rest of the start tag, honouring quoted attribute values.
    let j = lt + 1 + name.length;
    let quote = null;
    while (j < html.length) {
      const c = html[j];
      if (quote) { if (c === quote) quote = null; } else if (c === '"' || c === "'") quote = c; else if (c === '>') break;
      j += 1;
    }
    i = j + 1;
    if (RAW.has(name)) {
      // Raw text runs to the matching end tag; nothing inside it is markup.
      const end = lower.indexOf(`</${name}`, i);
      if (end < 0) return false;
      i = end;
    }
  }
  return false;
}

export function missingMathProblem(path, html) {
  const n = phase2LessonNumber(path);
  if (n === null || hasMathStartTag(html)) return null;
  return `Phase 2 lesson ${String(n).padStart(4, '0')} has no <math> element: its equations must be native MathML (contract R17.2)`;
}

function htmlFiles(dir) {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.html') && !f.split(/[\\/]/).includes('node_modules'))
    .map((f) => join(dir, f))
    .filter((f) => statSync(f).isFile());
}

function main(argv) {
  const dirs = (argv.length ? argv : ['course']).filter((d) => existsSync(d));
  let files = 0;
  let mathFiles = 0;
  let total = 0;
  for (const file of dirs.flatMap(htmlFiles)) {
    files += 1;
    const html = readFileSync(file, 'utf8');
    const missing = missingMathProblem(file, html);
    if (missing) {
      total += 1;
      console.error(`${relative(process.cwd(), file)}:1  ${missing}`);
      continue;
    }
    if (!/<math\b/i.test(html)) continue;
    mathFiles += 1;
    for (const p of validateMathml(html)) {
      total += 1;
      console.error(`${relative(process.cwd(), file)}:${p.line}  ${p.message}`);
    }
  }
  console.log(`validate-mathml: ${files} HTML file(s), ${mathFiles} with MathML, ${total} problem(s).`);
  return total === 0 ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(main(process.argv.slice(2)));
