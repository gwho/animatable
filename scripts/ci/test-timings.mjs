// Per-test timings from a Vitest JSON report (Wave 4, W4-2; Wave 3 retro: track
// slow-test trends, separate them from correctness, never raise timeouts globally).
//
//   node scripts/ci/test-timings.mjs <vitest-report.json> [--budgets=scripts/ci/test-timing-budgets.json]
//
// Writes the slowest tests as a Markdown table to $GITHUB_STEP_SUMMARY (or stdout),
// writes test-results/timings.csv next to the report for the artifact, and prints a
// GitHub `::warning::` annotation for every test over its budget (half its timeout).
// Advisory: always exits 0 unless the report itself cannot be read.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_BUDGETS = fileURLToPath(new URL('./test-timing-budgets.json', import.meta.url));

/** Flattens a Vitest JSON report to { file, title, durationMs, status }, slowest first. */
export function collectTimings(report) {
  const rows = [];
  for (const f of report?.testResults ?? []) {
    for (const a of f.assertionResults ?? []) {
      rows.push({ file: basename(f.name), title: a.fullName ?? a.title, shortTitle: a.title, durationMs: Number(a.duration ?? 0), status: a.status });
    }
  }
  return rows.sort((x, y) => y.durationMs - x.durationMs);
}

/** Every test over its budget: a listed test's own budget, otherwise the default. */
export function overBudget(rows, budgets) {
  const listed = new Map((budgets.tests ?? []).map((t) => [`${t.file}\u0000${t.title}`, t.budgetMs]));
  return rows
    .map((r) => ({ ...r, budgetMs: listed.get(`${r.file}\u0000${r.shortTitle}`) ?? budgets.defaultBudgetMs }))
    .filter((r) => r.durationMs > r.budgetMs);
}

/** Listed budgets that match no test in the report: a renamed test would silently fall back to the default. */
export function unmatchedBudgets(rows, budgets) {
  const seen = new Set(rows.map((r) => `${r.file}\u0000${r.shortTitle}`));
  return (budgets.tests ?? []).filter((t) => !seen.has(`${t.file}\u0000${t.title}`));
}

export function toCsv(rows) {
  const q = (s) => `"${String(s).replaceAll('"', '""')}"`;
  return ['file,title,duration_ms,status', ...rows.map((r) => [q(r.file), q(r.title), r.durationMs.toFixed(1), r.status].join(','))].join('\n') + '\n';
}

export function summaryMarkdown(rows, slow, top = 10) {
  const total = rows.reduce((s, r) => s + r.durationMs, 0);
  const lines = [
    '### Test timings (advisory)',
    '',
    `${rows.length} tests, ${(total / 1000).toFixed(1)} s summed. ${slow.length === 0 ? 'No test is over its budget.' : `**${slow.length} over budget** (see warnings).`}`,
    '',
    '| ms | Test |',
    '| ---: | --- |',
    ...rows.slice(0, top).map((r) => `| ${r.durationMs.toFixed(0)} | ${r.file} › ${r.title.replaceAll('|', '\\|')} |`),
  ];
  return lines.join('\n') + '\n';
}

function main(argv) {
  const reportPath = argv.find((a) => !a.startsWith('--'));
  if (!reportPath) throw new Error('usage: node scripts/ci/test-timings.mjs <vitest-report.json> [--budgets=file]');
  const budgetsPath = argv.find((a) => a.startsWith('--budgets='))?.slice('--budgets='.length) ?? DEFAULT_BUDGETS;
  const rows = collectTimings(JSON.parse(readFileSync(reportPath, 'utf8')));
  const budgets = JSON.parse(readFileSync(budgetsPath, 'utf8'));
  const slow = overBudget(rows, budgets);
  writeFileSync(join(dirname(reportPath), 'timings.csv'), toCsv(rows));
  for (const r of slow) {
    console.log(`::warning title=Slow test (advisory)::${r.file} › ${r.title} took ${r.durationMs.toFixed(0)} ms, budget ${r.budgetMs} ms (half its timeout)`);
  }
  for (const t of unmatchedBudgets(rows, budgets)) {
    console.log(`::warning title=Unused timing budget (advisory)::${t.file} › ${t.title} is listed but did not run`);
  }
  const md = summaryMarkdown(rows, slow);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  else console.log(md);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
