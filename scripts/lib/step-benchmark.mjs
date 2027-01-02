/**
 * Decision rules of the step benchmark (debt TD-29, docs/specs/step-benchmark.md).
 * Pure functions on timings, so every rule is tested on made-up numbers.
 *
 * A *process sample* is the list of 20 block times (ns per simulation step) that
 * one fresh process measured. A *build* is one sample per round, in round order.
 * Whether a run is valid is decided from `base`, `control` and `planted` alone;
 * these three are the baseline, never the candidate.
 */
export const RULES = Object.freeze({
  rounds: 80,
  attempts: 3,
  bootstrap: 10_000,
  /** The baseline against itself must lie in 1 ± this. */
  controlError: 0.05,
  /** The baseline with this much extra work must be read within ± plantedError. */
  planted: 0.2,
  plantedError: 0.05,
  /** Safeguards: this much more time lost to slow processes, or to slow blocks, than in the baseline calls for an investigation. */
  processLimit: 0.06,
  blockLimit: 0.05,
  /** A process counts at most this many lower quartiles, and the blocks of a process this many of its medians. */
  cap: 3,
  /** A process is called slow from this many lower quartiles on. Reported only. */
  slow: 1.25,
});
const CONTROLS = ['base', 'control', 'planted'];

/** Repeatable random numbers in [0, 1) from a text seed (FNV-1a into mulberry32). */
export function makeRng(seed) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ascending = (xs) => Float64Array.from(xs).sort();
const mean = (xs) => xs.reduce((a, x) => a + x, 0) / xs.length;
function median(xs) {
  const s = ascending(xs);
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
}
const quantileAt = (xs, q) => ascending(xs)[Math.floor(xs.length * q)];

/** What one process contributes: its median block, and its mean block. */
const reduce = (build) => ({ mid: build.map(median), avg: build.map(mean) });
const q1 = (r) => quantileAt(r.mid, 0.25);
const cappedMean = (r) => {
  const cap = RULES.cap * q1(r);
  return mean(r.avg.map((x) => Math.min(x, cap)));
};
const slowProcesses = (r) => {
  const cap = RULES.cap * q1(r);
  return mean(r.mid.map((x) => Math.min(x, cap))) / q1(r);
};
const slowBlocks = (r) => mean(r.mid.map((x, i) => Math.min(r.avg[i] / x, RULES.cap)));
const excess = (statistic) => (base, build) => statistic(reduce(build)) / statistic(reduce(base)) - 1;

/** Primary estimator: the sorted process medians at index floor(n/4). */
export const lowerQuartile = (build) => q1(reduce(build));
/** Safeguard 1: how much more slow *processes* add to `build` than to `base`. */
export const processExcess = excess(slowProcesses);
/** Safeguard 2: how much more slow *blocks inside* processes add. A process's own speed cancels, so this is steady on a busy machine. */
export const blockExcess = excess(slowBlocks);

/** Value and one-sided 95 % bounds of a statistic; whole rounds are resampled, so a round's samples stay together. */
function interval(base, build, statistic, rng) {
  const n = base.mid.length;
  if (build.mid.length !== n) throw new Error(`the builds must have equal rounds: ${n} and ${build.mid.length}`);
  const draws = new Float64Array(RULES.bootstrap);
  const pick = () => ({ mid: new Float64Array(n), avg: new Float64Array(n) });
  const a = pick();
  const b = pick();
  for (let k = 0; k < draws.length; k++) {
    for (let i = 0; i < n; i++) {
      const j = Math.floor(rng() * n);
      a.mid[i] = base.mid[j]; a.avg[i] = base.avg[j];
      b.mid[i] = build.mid[j]; b.avg[i] = build.avg[j];
    }
    draws[k] = statistic(a, b);
  }
  draws.sort();
  return { value: statistic(base, build), low: draws[Math.floor(0.05 * draws.length)], high: draws[Math.floor(0.95 * draws.length)] };
}
/** Primary statistic: lower quartile of the build over that of the baseline. */
export const compare = (base, build, rng) => interval(reduce(base), reduce(build), (a, b) => q1(b) / q1(a), rng);
const compareMeans = (base, build, rng) => interval(reduce(base), reduce(build), (a, b) => cappedMean(b) / cappedMean(a), rng);

/** What the report shows beside the statistic. */
export function spread(build) {
  const r = reduce(build);
  const lower = q1(r);
  return { lowerQuartileNs: lower, medianNs: median(r.mid), upperQuartileNs: quantileAt(r.mid, 0.75), meanNs: mean(r.avg), slowShare: r.mid.filter((x) => x > RULES.slow * lower).length / r.mid.length };
}

const show = (r) => `${r.value.toFixed(4)} [${r.low.toFixed(4)}, ${r.high.toFixed(4)}]`;

/** Why this attempt is void, or ''. It is handed the baseline's own timings only. */
function whyInvalid({ base, control, planted }, rng) {
  const why = [];
  const check = (name, build, truth, error) => {
    const r = compare(base, build, rng);
    if (r.low < truth - error || r.high > truth + error) why.push(`${name} ${show(r)} leaves ${truth} ± ${error}`);
  };
  check('control', control, 1, RULES.controlError);
  check('planted', planted, 1 + RULES.planted, RULES.plantedError);
  const slow = { processes: processExcess(base, control), blocks: blockExcess(base, control) };
  if (Math.abs(slow.processes) > RULES.processLimit) why.push(`control processes ${slow.processes.toFixed(4)} leaves 0 ± ${RULES.processLimit}`);
  if (Math.abs(slow.blocks) > RULES.blockLimit) why.push(`control blocks ${slow.blocks.toFixed(4)} leaves 0 ± ${RULES.blockLimit}`);
  return why.join('; ');
}

/** Judges one attempt. `budget` maps each candidate build to the largest ratio allowed. */
export function decide(raw, budget, rng) {
  const why = whyInvalid({ base: raw.base, control: raw.control, planted: raw.planted }, rng);
  if (why) return { verdict: 'INVALID', reason: why, results: null };
  const results = {};
  const over = [];
  const odd = [];
  for (const name of Object.keys(raw).filter((k) => k !== 'base')) {
    const r = { ...compare(raw.base, raw[name], rng), mean: compareMeans(raw.base, raw[name], rng), slow: { processes: processExcess(raw.base, raw[name]), blocks: blockExcess(raw.base, raw[name]) } };
    results[name] = r;
    const limit = budget[name];
    if (CONTROLS.includes(name) || limit === undefined) continue;
    if (r.high > limit + 1e-12) over.push(`${name} ${show(r)} > ${limit}`);
    if (r.slow.processes > RULES.processLimit) odd.push(`${name} processes ${r.slow.processes.toFixed(4)} > ${RULES.processLimit}`);
    if (r.slow.blocks > RULES.blockLimit) odd.push(`${name} blocks ${r.slow.blocks.toFixed(4)} > ${RULES.blockLimit}`);
    if (r.mean.low > limit) odd.push(`${name} mean ${show(r.mean)} > ${limit}`);
  }
  if (over.length > 0) return { verdict: 'FAIL', reason: [...over, ...odd].join('; '), results };
  return { verdict: odd.length > 0 ? 'SUSPICIOUS' : 'PASS', reason: odd.join('; '), results };
}

/** At most three attempts. The first valid one is the result, whatever it says. */
export function evaluate(measure, budget, seed) {
  const attempts = [];
  for (let n = 1; n <= RULES.attempts; n++) {
    const raw = measure(n);
    const judged = decide(raw, budget, makeRng(`${seed}/${n}`));
    attempts.push({ ...judged, raw });
    if (judged.verdict !== 'INVALID') return { verdict: judged.verdict, attempts };
  }
  return { verdict: 'INCONCLUSIVE', attempts };
}
