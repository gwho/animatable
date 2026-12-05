#!/usr/bin/env node
/**
 * Turns Vitest's coverage/coverage-summary.json into a Markdown table.
 * Appends to $GITHUB_STEP_SUMMARY in CI; prints to stdout locally.
 * Rows: overall total, then one row per top-level area (src/physics, src/app, …).
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { relative, sep } from 'node:path';

const METRICS = ['lines', 'statements', 'functions', 'branches'];
const summary = JSON.parse(readFileSync('coverage/coverage-summary.json', 'utf8'));

const areas = new Map();
for (const [file, data] of Object.entries(summary)) {
  if (file === 'total') continue;
  const parts = relative(process.cwd(), file).split(sep);
  const area = parts.slice(0, Math.min(2, parts.length - 1)).join('/');
  const acc = areas.get(area) ?? Object.fromEntries(METRICS.map((m) => [m, { covered: 0, total: 0 }]));
  for (const m of METRICS) {
    acc[m].covered += data[m].covered;
    acc[m].total += data[m].total;
  }
  areas.set(area, acc);
}

const pct = ({ covered, total }) => (total === 0 ? '—' : `${((100 * covered) / total).toFixed(1)}%`);
const row = (name, d) => `| ${name} | ${METRICS.map((m) => pct(d[m])).join(' | ')} |`;

const lines = [
  '## Physics unit tests: coverage',
  '',
  `| Area | ${METRICS.map((m) => m[0].toUpperCase() + m.slice(1)).join(' | ')} |`,
  `| --- | ${METRICS.map(() => '---:').join(' | ')} |`,
  row('**Total**', summary.total),
  ...[...areas.keys()].sort().map((area) => row(`\`${area}\``, areas.get(area))),
  '',
];
const markdown = lines.join('\n');

if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown + '\n');
else console.log(markdown);
