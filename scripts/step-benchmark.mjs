/**
 * Step benchmark: what a change costs per simulation step (docs/specs/step-benchmark.md).
 *
 *   node scripts/step-benchmark.mjs --baseline DIR --candidate DIR --out FILE [--limit-on]
 *   node scripts/step-benchmark.mjs --baseline DIR --calibrate --out FILE
 *
 * DIR is a checkout (src/physics/index.ts inside it). Options: --scenes a,b  --rounds N  --seed TEXT.
 * Run it on a machine that does nothing else. FILE is never overwritten and keeps every raw
 * block time, also of invalid attempts. Exit code: 0 PASS, 1 anything else, 2 usage.
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { rolldown } from 'rolldown';
import { RULES, evaluate, makeRng, spread } from './lib/step-benchmark.mjs';

const { values: opt } = parseArgs({
  options: {
    baseline: { type: 'string' }, candidate: { type: 'string' }, out: { type: 'string' },
    'limit-on': { type: 'boolean', default: false }, calibrate: { type: 'boolean', default: false },
    scenes: { type: 'string', default: 'launch,launchJ,cruise,cruiseJ,eventsJ' },
    rounds: { type: 'string', default: String(RULES.rounds) }, seed: { type: 'string', default: 'step-benchmark' },
  },
});
if (!opt.baseline || !opt.out || !opt.calibrate === !opt.candidate || existsSync(opt.out)) {
  console.error(existsSync(opt.out ?? '') ? `${opt.out} exists: an evaluation is never overwritten` : 'see the head of scripts/step-benchmark.mjs for usage');
  process.exit(2);
}

const SAMPLER = fileURLToPath(new URL('./lib/step-benchmark-sample.mjs', import.meta.url));
const folder = mkdtempSync(path.join(os.tmpdir(), 'step-benchmark-'));
/** Bundles a checkout's engine once; every process of that build loads the same file. */
async function bundle(name, checkout) {
  const made = await rolldown({ input: path.resolve(checkout, 'src/physics/index.ts'), logLevel: 'silent' });
  const { output } = await made.generate({ format: 'esm' });
  await made.close();
  const file = path.join(folder, `${name}.mjs`);
  writeFileSync(file, output[0].code);
  return file;
}
const sha = (checkout) => execFileSync('git', ['-C', checkout, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();

const base = await bundle('baseline', opt.baseline);
/** Builds: file, limit, extra work, blocks with extra work, share of the processes with extra work. */
const builds = {
  base: { file: base },
  control: { file: await bundle('control', opt.baseline) },
  planted: { file: base, extra: RULES.planted },
};
let budget;
if (opt.calibrate) {
  // Every candidate is the baseline again, so its true cost is known.
  Object.assign(builds, {
    same: { file: await bundle('candidate', opt.baseline) },
    plus10: { file: base, extra: 0.1 }, plus20: { file: base, extra: 0.2 },
    plus35: { file: base, extra: 0.35 }, plus45: { file: base, extra: 0.45 },
    someProcesses: { file: base, extra: 0.8, share: 0.25 }, someBlocks: { file: base, extra: 0.8, blocks: 5 },
  });
  budget = { same: 1.15, plus10: 1.15, plus20: 1.15, plus35: 1.4, plus45: 1.4, someProcesses: 1.15, someBlocks: 1.15 };
} else {
  const file = await bundle('candidate', opt.candidate);
  builds.off = { file };
  budget = { off: 1.15 };
  if (opt['limit-on']) {
    builds.on = { file, limit: 'on' };
    budget.on = 1.4;
  }
}

const rounds = Number(opt.rounds);
const order = makeRng(`${opt.seed}/order`);
const shuffled = (names) => {
  const list = [...names];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(order() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};
function sample({ file, limit = 'off', extra = 0, blocks = 20, share = 1 }, scene) {
  const planted = share < 1 && order() >= share ? 0 : extra;
  return JSON.parse(execFileSync(process.execPath, [SAMPLER, file, scene, limit, String(planted), String(blocks)], { encoding: 'utf8' }));
}

const doc = {
  started: new Date().toISOString(), baseline: sha(opt.baseline), candidate: opt.candidate ? sha(opt.candidate) : null,
  machine: { cpu: os.cpus()[0].model, cores: os.cpus().length, os: `${os.type()} ${os.release()}`, node: process.version, load: os.loadavg() },
  rules: RULES, budget, rounds, seed: opt.seed, scenes: {},
};
const log = `${opt.out}.rounds.jsonl`; // survives an interrupted run
for (const scene of opt.scenes.split(',')) {
  const result = evaluate((attempt) => {
    const raw = Object.fromEntries(Object.keys(builds).map((k) => [k, []]));
    for (let round = 0; round < rounds; round++) {
      const names = shuffled(Object.keys(builds));
      for (const name of names) raw[name].push(sample(builds[name], scene));
      appendFileSync(log, `${JSON.stringify({ scene, attempt, round, order: names, load: os.loadavg()[0], ns: Object.fromEntries(names.map((k) => [k, raw[k][round]])) })}\n`);
    }
    return raw;
  }, budget, `${opt.seed}/${scene}`);
  doc.scenes[scene] = { ...result, spread: result.attempts.map((a) => Object.fromEntries(Object.entries(a.raw).map(([k, v]) => [k, spread(v)]))) };
  writeFileSync(opt.out, JSON.stringify(doc));
  console.log(`\n${scene}: ${result.verdict} at attempt ${result.attempts.length}`);
  result.attempts.forEach((a, i) => {
    if (a.reason) console.log(`  ${i + 1}: ${a.verdict}: ${a.reason}`);
    for (const [name, s] of Object.entries(doc.scenes[scene].spread[i])) {
      const r = a.results?.[name];
      if (!a.results && name in budget) continue; // a void attempt says nothing about the candidate
      console.log(`  ${name.padEnd(14)} ${r ? `${r.value.toFixed(3)} [${r.low.toFixed(3)}, ${r.high.toFixed(3)}] mean ${r.mean.value.toFixed(3)} slow processes ${r.slow.processes.toFixed(3)} blocks ${r.slow.blocks.toFixed(3)}` : ''.padEnd(70)} | ns: lower quartile ${s.lowerQuartileNs.toFixed(0)}, median ${s.medianNs.toFixed(0)}, upper ${s.upperQuartileNs.toFixed(0)}, slow ${(100 * s.slowShare).toFixed(0)} %`);
    }
  });
}
process.exitCode = Object.values(doc.scenes).every((s) => s.verdict === 'PASS') ? 0 : 1;
