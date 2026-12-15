// Accessibility gate for the static course (Wave 3, W3-7; Wave 0 retro F-5, #49).
//
// Serves every course/**/*.html under the Pages subpath /animatable/course/ by
// Playwright request interception (no HTTP server, no network), then runs axe-core
// (WCAG 2.1 A/AA + best-practice, as CLAUDE.md invariant 6 requires) at a phone
// width and a desktop width. At the phone width it also fails on page-level
// horizontal overflow. Any request outside the course subpath fails the page, so a
// CDN or fetch() dependency cannot slip in (contract §17).
//
// Usage: node scripts/axe-course.mjs [--browser=chromium|firefox|webkit] [page-substring ...]
// Needs that Playwright browser (CI: `npx playwright install --with-deps chromium`).
// CI runs Chromium; Firefox and WebKit are for one-off checks (ADR 0006, #60).
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const COURSE_DIR = fileURLToPath(new URL('../course/', import.meta.url));
export const ORIGIN = 'http://course.test';
export const BASE_PATH = '/animatable/course/';
export const WIDTHS = [320, 1280];
export const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'];

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

/** Every HTML page under course/, as POSIX paths relative to it, sorted. */
export function listCoursePages(dir = COURSE_DIR) {
  const out = [];
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const full = join(d, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (extname(name) === '.html') out.push(relative(dir, full).split(sep).join('/'));
    }
  };
  walk(dir);
  return out.sort();
}

export function contentType(path) {
  return CONTENT_TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream';
}

/**
 * Maps a request URL to a file under course/, or null when it is outside the
 * served subpath (which the gate treats as a forbidden external request).
 * A directory URL serves its index.html, as GitHub Pages does.
 */
export function resolveCourseFile(url, dir = COURSE_DIR) {
  const u = new URL(url);
  if (u.origin !== ORIGIN || !u.pathname.startsWith(BASE_PATH)) return null;
  let rel;
  try {
    rel = decodeURIComponent(u.pathname.slice(BASE_PATH.length));
  } catch {
    return null; // a malformed escape is refused, never left unsettled
  }
  if (rel === '' || rel.endsWith('/')) rel += 'index.html';
  let full = join(dir, rel);
  if (relative(dir, full).startsWith('..')) return null;
  // Pages serves a directory's index.html (it redirects /dir to /dir/ first).
  if (existsSync(full) && statSync(full).isDirectory()) full = join(full, 'index.html');
  return full;
}

/** One-line summary per violation: page, width, rule, node count. */
export function formatViolations(page, width, violations) {
  return violations.map((v) => `${page} @${width}px: ${v.id} (${v.impact ?? 'n/a'}) ${v.nodes.length} node(s): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
}

export function parseArgs(argv) {
  const engine = (argv.find((a) => a.startsWith('--browser=')) ?? '--browser=chromium').slice('--browser='.length);
  if (!['chromium', 'firefox', 'webkit'].includes(engine)) throw new Error(`unknown browser: ${engine}`);
  return { engine, filters: argv.filter((a) => !a.startsWith('--')) };
}

async function main(argv) {
  const { engine, filters } = parseArgs(argv);
  const require = createRequire(import.meta.url);
  const playwright = await import('playwright');
  const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
  const pages = listCoursePages().filter((p) => filters.length === 0 || filters.some((f) => p.includes(f)));
  if (pages.length === 0) throw new Error('no course pages matched');

  const browser = await playwright[engine].launch();
  const failures = [];
  try {
    for (const width of WIDTHS) {
      const context = await browser.newContext({ viewport: { width, height: 900 } });
      for (const pagePath of pages) {
        const page = await context.newPage();
        const external = [];
        const missing = [];
        const consoleErrors = [];
        page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
        page.on('pageerror', (e) => consoleErrors.push(String(e)));
        await page.route('**/*', async (route) => {
          const url = route.request().url();
          if (url.startsWith('data:')) return route.continue();
          const file = resolveCourseFile(url);
          if (file === null) {
            external.push(url);
            return route.abort();
          }
          if (!existsSync(file)) {
            missing.push(url);
            return route.fulfill({ status: 404, body: 'not found' });
          }
          return route.fulfill({ status: 200, contentType: contentType(file), body: readFileSync(file) });
        });
        await page.goto(`${ORIGIN}${BASE_PATH}${pagePath}`, { waitUntil: 'load' });
        await page.evaluate(() => document.fonts.ready);
        await page.addScriptTag({ content: axeSource });
        const result = await page.evaluate((tags) => globalThis.axe.run(document, { runOnly: { type: 'tag', values: tags } }), AXE_TAGS);
        const before = failures.length;
        failures.push(...formatViolations(pagePath, width, result.violations));
        if (width <= 320) {
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          if (overflow > 0) failures.push(`${pagePath} @${width}px: page-level horizontal overflow of ${overflow}px`);
        }
        for (const url of external) failures.push(`${pagePath} @${width}px: request outside ${BASE_PATH}: ${url}`);
        for (const url of missing) failures.push(`${pagePath} @${width}px: missing file (404): ${url}`);
        for (const text of consoleErrors) failures.push(`${pagePath} @${width}px: console error: ${text}`);
        console.log(`${failures.length === before ? 'ok  ' : 'FAIL'} ${pagePath} @${width}px (${result.passes.length} rules passed)`);
        await page.close();
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }
  console.log(`\n${engine}: ${pages.length} pages x ${WIDTHS.length} widths, axe-core tags: ${AXE_TAGS.join(', ')}`);
  if (failures.length > 0) {
    console.error(`\n${failures.length} problem(s):\n${failures.join('\n')}`);
    process.exitCode = 1;
  } else {
    console.log('0 violations');
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error);
    process.exitCode = 2;
  });
}
