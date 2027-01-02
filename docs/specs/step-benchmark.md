# Step benchmark: what a change costs per simulation step

Method specification for `scripts/step-benchmark.mjs` (debt TD-29, first used for P3, ADR 0014). The rules live in `scripts/lib/step-benchmark.mjs` and are tested on made-up timings in `scripts/__tests__/step-benchmark.test.mjs`.

## Question and budgets

How much longer does one simulation step (both cars) take than on the baseline commit? The upper bound of the answer must be at most **+15 %** with the traction limit off and **+40 %** with it on, in every one of five scenarios. Budgets are never relaxed by the person who measures.

## Sampling

| Term | Definition |
| --- | --- |
| Build | A checkout's `src/physics/index.ts`, bundled once into one file. `base` and `control` are separate files although they are the same code; the other builds may share a file, because every sample is a new process |
| Process sample | One fresh Node process loads **one** build, runs 60,000 warm-up steps and then times 20 blocks of 6,000 steps. Result: 20 times in ns per step |
| Round | Every build once, in an order drawn anew for each round from a fixed seed. 80 rounds per scenario |
| Scenario | `launch`, `launchJ`, `cruise`, `cruiseJ`, `eventsJ`. `J` = with the illustrative inertias. Launch: full throttle from rest, Reset every 600 steps. Cruise: 45 m/s, throttle 0.2. Events: every 3 steps the cars are placed 0.02 m/s below lock-up, upshift or the torque cliff in turn. Limit on: friction 0.9, share 0.50 |
| Builds in every run | `base` and `control` (both the baseline), `planted` (the baseline running 20 % more steps per timed block), and the candidates |

## Statistics

Let $m_{b,i}$ be the **median** of the 20 block times of build $b$ in round $i$, and $\bar m_{b,i}$ their **mean**.

| Name | Calculation |
| --- | --- |
| Lower quartile $Q_b$ | Sort $m_{b,1} … m_{b,80}$; take the value at index $\lfloor n/4 \rfloor$, counted from 0. For 80 rounds: the 21st smallest. No interpolation |
| **Primary: cost ratio** | $Q_b / Q_{base}$ |
| Capped mean $A_b$ | Mean over the rounds of $\min(\bar m_{b,i},\ 3 Q_b)$ |
| Mean ratio (safeguard) | $A_b / A_{base}$ |
| Process excess (safeguard) | Time that slow **processes** add: $P_b$ = mean over the rounds of $\min(m_{b,i},\ 3Q_b)/Q_b$. Excess = $P_b/P_{base} - 1$ |
| Block excess (safeguard) | Time that slow **blocks inside** processes add: $B_b$ = mean over the rounds of $\min(\bar m_{b,i}/m_{b,i},\ 3)$. Excess = $B_b/B_{base} - 1$. A process's own speed cancels here |
| Bounds | One-sided 95 %: draw 80 **whole rounds** with replacement, 10,000 times, and work out the statistic each time. Lower and upper bound are the values at index $\lfloor 0.05·10{,}000 \rfloor$ and $\lfloor 0.95·10{,}000 \rfloor$ of the sorted results |
| Pairing | By round, and only in the resampling: samples taken together stay together. The ratio is **not** a mean or median of paired ratios, because samples of one round are almost uncorrelated on the machines we use |
| Slow-run proportion | Share of processes with $m_{b,i} > 1.25\,Q_b$. Reported only |

**Why the lower quartile.** A whole process runs at one of two speeds, about 1.5 times apart, depending on what else the processor does. A median jumps when about half of the processes are slowed; the lower quartile does not until about three quarters are. It answers: how fast is the code when the processor is free?

**What the lower quartile cannot see**, and why there are safeguards beside it: a slowdown in fewer than three quarters of the processes, or in fewer than half of the blocks of a process.

## Verdicts, in this order

1. **INVALID** (attempt void): judged from `base`, `control` and `planted` **alone**. The code that judges validity is not handed the candidate's timings, and the report leaves them out.
   - Control: both bounds of the cost ratio within 1.00 ± 0.05.
   - Planted slowdown: both bounds within **1.20 ± 0.05**. This is the acceptable measurement error, fixed in advance.
   - Control: process excess within ± 0.06 and block excess within ± 0.05, otherwise the safeguards could not judge the candidate.
2. **FAIL**: the upper bound of a candidate's cost ratio is above its budget.
3. **SUSPICIOUS**: the cost ratio is within budget, but the candidate's process excess is above 0.06, its block excess is above 0.05, or the lower bound of its mean ratio is above the budget.
4. **PASS**: none of these.

At most three attempts per scenario. The first one that is not INVALID is the result, whatever it says. Three invalid attempts are **INCONCLUSIVE**. Every raw block time is kept, also of void attempts.

**SUSPICIOUS is not a pass.** It is never repeated in the hope of a better answer. It starts an investigation: compare the distributions of the blocks and processes, look for a cause in the code (allocation, deoptimised functions, rare branches), and take the findings to the owner, who decides. FAIL and INCONCLUSIVE go to the owner as well.

## Calibration

`--calibrate` runs the baseline as its own candidate with known extra work, so every true answer is known. These criteria were written down **before** the calibration results were read.

| | Criterion |
| --- | --- |
| K1 | Identical code in a separately loaded file reads 1.00 ± 0.05 in every scenario |
| K2 | The planted 20 % reads 1.20 ± 0.05 in every scenario |
| K3 | +20 % fails the 15 % budget and +45 % fails the 40 % budget, in every scenario; +10 % and +35 % pass |
| K4 | +80 % in a quarter of the processes, and +80 % in a quarter of the blocks, are never PASS |
| K5 | Loading order: each process loads one build only, so there is none within a process. A second copy of the same code in another file must satisfy K1 |
| K6 | Execution order: samples taken in the first half of a round and in the second half agree within ± 5 % (ratio of their lower quartiles), per scenario |
| K7 | With two other programs keeping the processor busy, K1 to K4 still hold in every valid attempt |
| K8 | Evaluations redrawn from the recorded rounds: among valid ones, identical code fails in at most 1 %, +20 % and +45 % pass in at most 5 %, identical code is called suspicious in at most 5 %, and the two intermittent slowdowns of K4 pass in at most 10 % |

### Corrections during calibration

No timing of a P3 candidate existed at any of these points. Every calibration uses baseline code only.

| Run | Rules | Result |
| --- | --- | --- |
| `calibration-1`, quiet | One safeguard: capped mean over lower quartile, relative to the baseline, limit 0.10 | K1 to K6 met. **K8 missed:** redrawn evaluations passed the slowdown in a quarter of the blocks in 31 % (`eventsJ`) and the one in a quarter of the processes in 13 % (`launchJ`) |
| `calibration-2`, two other programs running, `launch` and `eventsJ` only | As above; judged again with the two safeguards of `calibration-3` | **K7 met.** `launch`: three invalid attempts, so INCONCLUSIVE, as intended. `eventsJ`: valid at the first attempt, and every planted slowdown was judged correctly |
| `calibration-3`, quiet | Two safeguards, limits 0.08 and 0.05, fixed before the run | K1 to K6 met. **K8 missed in one scenario:** the slowdown in a quarter of the processes passed in 16.9 % of 538 valid redraws (`cruiseJ`); at most 6.2 % in the others |
| `calibration-4`, quiet | Process limit 0.06, fixed before the run | **All criteria met**, every scenario valid at the first attempt |

- The first safeguard mixed two things: how fast a whole process happened to run, which varies a lot, and slow blocks within a process, which hardly vary. Hence two.
- The process limit went from 0.08 to 0.06 after both earlier runs were redrawn with limits from 0.04 to 0.10. At 0.06 identical code was called suspicious in at most 1.9 % (allowed: 5 %) and the slowdown passed in at most 4.5 % (allowed: 10 %).
- A limit chosen with data in view is not confirmed by that data. That is what `calibration-4` is for. **If it misses a criterion, the limits are not changed again: the decision goes to the owner.**

## Calibration results

`calibration-4`, 2027-01-02, 80 rounds in each of five scenarios, nothing else running, Node 22.24.

| | Criterion | Result |
| --- | --- | --- |
| K1, K5 | Identical code reads 1.00 ± 0.05 | 0.990 to 1.024; the widest bounds are 0.971 and 1.039 |
| K2 | The planted 20 % reads 1.20 ± 0.05 | 1.179 to 1.215; widest bounds 1.156 and 1.234 |
| K3 | +20 % and +45 % fail; +10 % and +35 % pass | In all five |
| K4 | Intermittent slowdowns are never PASS | SUSPICIOUS in all five. Process excess 0.145 to 0.254 (limit 0.06), block excess 0.187 to 0.193 (limit 0.05) |
| K6 | First and second half of a round agree within 5 % | 0.993 to 1.013 |
| K7 | Holds on a busy machine, in every valid attempt | `calibration-2`: one valid attempt, all verdicts correct |
| K8 | Redrawn evaluations, 400 per scenario, 270 to 391 of them valid | Identical code: never FAIL, SUSPICIOUS in at most 0.3 %. +20 % and +45 %: never PASS. Slow quarter of the processes: PASS in at most 0.3 %. Slow quarter of the blocks: never PASS |

### What remains uncertain

- A cost just below a budget can fail. Among the redraws, a true +35 % was called FAIL in up to 38.5 % (`cruise`). The rule errs towards failing, never towards passing.
- All of this describes one kind of cloud machine on one day. The control and the planted slowdown are measured again in every run for that reason.
- A redraw repeats some rounds and leaves others out, so it varies more than new measurements would.
- K7 rests on one valid attempt.
- The safeguards detect a slowdown of 80 % in a quarter of the processes or blocks. Much rarer or smaller ones can pass.

## Evaluations

| Date | Candidate | Limit off | Limit on |
| --- | --- | --- | --- |
| 2027-01-02 | P3, first version, `e5bc177` | PASS in all five | **FAIL** in `launch`, `launchJ`, `eventsJ`; PASS in `cruise`, `cruiseJ` (the latter at the second attempt) |
| 2027-01-02 | P3 after the speed-up, `6f9ae87`, one evaluation allowed by the owner | PASS in all five | PASS in all five, each at the first attempt |

The second evaluation used the same rules, budgets, scenarios and baseline (`891e5d2`). Both results stand. In its `eventsJ` the machine was restless: 26 % of the baseline's processes were slow, and the control's process excess was −0.059, just inside the ± 0.06 that makes an attempt valid. The bounds are in [ADR 0014](../adr/0014-traction-limit.md).

## Frozen

Frozen on 2027-01-02, **before any P3 code was timed**. The rules are those of commit `e4e4e77`; `calibration-4` ran them unchanged at `e13cb94`. Git blob ids, to be compared before an evaluation (`git rev-parse HEAD:<file>`):

| File | Blob |
| --- | --- |
| `scripts/step-benchmark.mjs` | `5d03c7efd45b8acac4c862ba68af44b079ccf97e` |
| `scripts/lib/step-benchmark.mjs` | `f9d8da8dc96c85984140e49a4088452fa1e2cbb0` |
| `scripts/lib/step-benchmark-sample.mjs` | `7d072100135885fa806b092637e981829e4f815e` |

Any later change to these files needs a new calibration.
