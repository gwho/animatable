# Lab 13b: Building and Interpreting a Tornado Chart

> **Pinned commit:** [`378c5c8`](https://github.com/gwho/animatable/tree/378c5c80fe9d7f076bca1b41a61f7c0fca32d526). Line numbers below refer to it. Parameters are injected through `SimParams` ([ADR 0007](https://github.com/gwho/animatable/blob/378c5c80fe9d7f076bca1b41a61f7c0fca32d526/docs/adr/0007-sim-params.md)). The data script `scripts/lib/slice-13b-tornado-data.mjs` is added by this slice, so it is not at the pinned commit.
>
> **Purpose:** build and verify. **Runner:** `node --test` (your scratch test in stage 3 and the course-number script). Nothing here touches `src/`.
>
> **Start clean:** `git status --short scripts` must print nothing. **Rule:** nothing you change here gets committed. When done: `git clean -n scripts`, then delete the scratch files it lists.
>
> **Course map:** [HTML](../index.html#slice-13b) · [Tutorial](../tutorials/13b-building-and-interpreting-a-tornado-chart.md) · [Lesson](../lessons/0013b-building-and-interpreting-a-tornado-chart.html)

About 35 minutes: stages 1–3 are increment 3 (15 min, plus 5 min for check 3) and stage 4 belongs to increment 4 (with the tutorial's §4 and check 4).

The variables are the same as in the tutorial and lesson:

| Symbol | Meaning | SI unit | Code name |
| --- | --- | --- | --- |
| $p_k$ | Parameter $k$: one of the six `SimParams` vehicle keys | as listed | `row.key` |
| $E_k$ | Elasticity of an output to $p_k$ ($h$ = 1 %, 60 Hz) | 1 | `row.e[car][metric]` |
| low, high | Relative change of the output with $p_k$ at its lower and higher value | 1 | `row.tornado.low`, `row.uncertainty.atLow`, … |
| half | Half-width of the chart's symmetric axis | 1 | `half` |

**Sign convention:** a bar to the left of 0 means the output falls. Rankings use $|E|$; the sign is reported, not ranked.

## Stage 1: Prediction (fully worked, then your turn)

**(a) The EV's 0–100 km/h ranking (worked).** From the data (`node scripts/lib/slice-13b-tornado-data.mjs`, field `rows[k].e.ev.t100`):

| Parameter | $E$ |
| --- | --- |
| Mass | 1.023179 |
| Drag coefficient, frontal area, air density | 0.015627 each |
| Rolling resistance coefficient, gravity | 0.022140 each |

By $|E|$: **mass > {rolling resistance = gravity} > {drag coefficient = frontal area = air density}**. Two tied groups, because the model uses each group only as a product (tutorial Equation 2). Write ties as ties: putting "rolling resistance" above "gravity" would claim a difference the store does not have.

**(b) The ICE's trap speed (your turn).** Predict the ranking and the ties before you look, then read `rows[k].e.ice.trap` and check.

<details>
<summary>Answer</summary>

Mass (−0.316795) > {drag coefficient = frontal area = air density} (−0.044902 each) > {rolling resistance = gravity} (−0.016563 each). The same groups as the EV and the same order as the EV's trap speed: the order depends on the output (speed against distance), not on the powertrain. All negative: every parameter that adds resistance or mass lowers the speed at the line.

**Confirm:** `node --test --test-name-pattern="lab stage 1" scripts/__tests__/slice-13b-numbers.test.mjs`.

</details>

## Stage 2: Diagnose (a ranking that says mass matters least)

A colleague's script ranks the parameters like this:

```js
function rankParams(rows, car, metric) {
  return rows.sort((a, b) => b.e[car][metric] - a.e[car][metric]).map((r) => r.key);
}
```

and reports, for the EV's trap speed: *"mass is the least important parameter"*.

**Predict first:** what does it print for the trap speed, and for ET? Is there a second bug that does not change either printed ranking? Then save this as `scripts/lab13b-diagnose.mjs` (do not commit it) and run `node scripts/lab13b-diagnose.mjs`:

```js
import { buildTornadoData } from './lib/slice-13b-tornado-data.mjs';
const D = await buildTornadoData();
function rankParams(rows, car, metric) {
  return rows.sort((a, b) => b.e[car][metric] - a.e[car][metric]).map((r) => r.key);
}
console.log('trap', rankParams(D.rows, 'ev', 'trap').join(' > '));
console.log('rows now', D.rows.map((r) => r.key).join(', '));
console.log('et', rankParams(D.rows, 'ev', 'et').join(' > '));
```

<details>
<summary>Answer</summary>

```text
trap rollingResistanceCoefficient > gravityMps2 > dragCoefficient > frontalAreaM2 > airDensityKgM3 > massKg
rows now rollingResistanceCoefficient, gravityMps2, dragCoefficient, frontalAreaM2, airDensityKgM3, massKg
et massKg > dragCoefficient > frontalAreaM2 > airDensityKgM3 > rollingResistanceCoefficient > gravityMps2
```

**Bug 1, the sign.** It sorts by $E$, largest first. Every trap elasticity is negative, so the largest is the one closest to 0 (rolling, −0.0140) and mass (−0.3036) comes last: the exact opposite of the truth. ET looks right only because all its elasticities are positive, which is why a ranking must be tested on an output with negative values.

**Bug 2, the mutation.** `Array.prototype.sort` sorts **in place**: after the call, `D.rows` itself is reordered ("rows now"). Every later user of `D.rows` (the lesson's tables, a tie order, a chart) sees the colleague's order, not the parameter list. Nothing printed above is wrong because of it, which is what makes it dangerous; only a test that checks the input after the call catches it (stage 3).

The fix is one function: copy, then sort by `Math.abs`. That is `rankBySensitivity` in the data script and the lesson's port.

</details>

## Stage 3: Reconstruct (TDD, red first)

- **Problem:** write `rankBySensitivity(rows, car, metric)` (parameter keys, largest $|E|$ first) and `tornadoBars(items)` (the bars sorted by their longest side, largest first, and `half`, the largest $|$value$|$, so the axis is symmetric about 0 and fits every bar).
- **Starting interface:** create the scratch file `scripts/__tests__/lab13b-ranking.test.mjs` (do not commit it) with this content:

```js
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildTornadoData } from '../lib/slice-13b-tornado-data.mjs';

/**
 * Your functions. Start from these stubs (red first).
 * rankBySensitivity(rows, car, metric): parameter keys, largest |E| first.
 * tornadoBars(items): { bars: items sorted by their longest side, largest first, half: the largest |value| }.
 */
function rankBySensitivity(rows, car, metric) {
  return rows.map((r) => r.key);
}
function tornadoBars(items) {
  return { bars: items, half: 0 };
}

const row = (key, e) => ({ key, e: { ev: { trap: e } } });
const D = await buildTornadoData();

describe('lab 13b: rankBySensitivity', () => {
  it('ranks by size, whatever the sign', () => {
    assert.deepEqual(rankBySensitivity([row('a', 0.1), row('b', -0.5), row('c', 0.3)], 'ev', 'trap'), ['b', 'c', 'a']);
  });

  it('does not reorder the array it was given', () => {
    const rows = [row('a', 0.1), row('b', -0.5), row('c', 0.3)];
    rankBySensitivity(rows, 'ev', 'trap');
    assert.deepEqual(rows.map((r) => r.key), ['a', 'b', 'c']);
  });

  it('keeps tied parameters in their input order', () => {
    assert.deepEqual(rankBySensitivity([row('x', 0.2), row('y', -0.2), row('z', 0.2)], 'ev', 'trap'), ['x', 'y', 'z']);
  });

  it('on the store\'s data: EV trap speed is mass, then the drag group, then the rolling group', () => {
    assert.deepEqual(rankBySensitivity(D.rows, 'ev', 'trap'), [
      'massKg', 'dragCoefficient', 'frontalAreaM2', 'airDensityKgM3', 'rollingResistanceCoefficient', 'gravityMps2',
    ]);
  });
});

describe('lab 13b: tornadoBars', () => {
  it('sorts bars by their longest side and sizes a symmetric axis to fit them', () => {
    const { bars, half } = tornadoBars([
      { key: 'p', low: -0.01, high: 0.02 },
      { key: 'q', low: -0.05, high: 0.01 },
      { key: 'r', low: 0.003, high: -0.004 },
    ]);
    assert.deepEqual(bars.map((b) => b.key), ['q', 'p', 'r']);
    assert.equal(half, 0.05);
  });

  it('an empty chart has no bars and a zero axis', () => {
    assert.deepEqual(tornadoBars([]), { bars: [], half: 0 });
  });
});
```

**Red.** Run `node --test scripts/__tests__/lab13b-ranking.test.mjs`. The stubs fail **3 of 6**: the stubs happen to satisfy "does not reorder", "keeps ties" and "empty chart". A stub that passes a test tells you that test alone pins little.

**Green.** Write both bodies: copy (`[...rows]`), sort with a comparator on `Math.abs`, map to keys; for the bars, compare `Math.max(Math.abs(low), Math.abs(high))` and take the largest absolute value with `reduce`, starting from 0. Both right passes **6 of 6**.

**Break it on purpose.** The first two rows are required; the last three are *optional*. Swap in each wrong body below (keep the right body for the other function), predict first which tests fail, then run:

| Wrong body | Tests failed (measured) |
| --- | --- |
| Rank by signed $E$: `[...rows].sort((a, b) => b.e[car][metric] - a.e[car][metric])…` | 3 of 6: "ranks by size", "keeps ties", "on the store's data" |
| Rank in place: `rows.sort(…Math.abs…)` | 1 of 6: "does not reorder" |
| Rank by text: sort the `Math.abs` values with `.sort().reverse()`, then look each key up with `find` | 2 of 6: "keeps ties", "on the store's data" (`find` returns the first of a tie every time) |
| Bars by signed longest side: `Math.max(b.low, b.high)` | 1 of 6: the bar sort |
| Axis from the spread: `half = Math.max(...bars.map((b) => Math.abs(b.high - b.low)))` | 2 of 6: the bar sort (its half is 0.06) and the empty chart (`Math.max()` of nothing is `-Infinity`) |

**Compare with the lesson's port** (*optional*; contract R16.3): lesson 0013b's script has a block between `PORT-BEGIN` and `PORT-END` with a hand-ported `rankBySensitivity` and `tornadoBars`. The port copies with `rows.slice()`, the pre-2015 spelling of `[...rows]`. The slice's number tests run the port against the data script: `node --test --test-name-pattern="hand port" scripts/__tests__/slice-13b-numbers.test.mjs`.

Keep the scratch file until the Clean up section.

### Check 3 (end of increment 3)

1. **Explain** (objective 4). Why did the in-place bug change no printed ranking in stage 2, and what kind of test catches it?
2. **Hand-calculate** (objective 1). The EV's ET is 13.343745 s at the default and 13.366134 s with $C_d$ +10 %. What is the bar's high side, in percent, and what does Equation 3 predict from $E$ = 0.016781?
3. **Rank** (objective 2). Using the lesson's §4 in uncertainty mode, list the EV's ET bars in order. Which pair changes order compared with the sensitivity ranking, and why?
4. **Predict a change** (objective 2). Drag is already second in the EV's ET ranking. If the run were 800 m, would drag's elasticity grow, and would its gap to rolling resistance widen or narrow? Why?
5. **Spot a wrong implementation** (objective 4). A `tornadoBars` returns `half` = 0.06 for the stage 3 example. Which wrong body is it, and what would the chart look like?
6. **Where the model fails.** Your function ranks the six `SimParams`. What can its output never tell you about the real car's quarter mile?

<details>
<summary>Answers</summary>

1. The ranking it printed was computed before the reorder could matter, and the later ET call sorts again from scratch, so every printed line was right or wrong for the sign alone. (One subtlety: a stable sort keeps tied rows in the order it is given, so after the reorder the ties come out in the mutated order; here that happens to print the same lines.) The damage is to the shared array, which every later reader sees. Only a test that checks the input *after* the call ("does not reorder the array it was given") catches it.
2. $13.366134/13.343745 - 1$ = **+0.1678 %**. Equation 3: $0.016781 \times 10\,\%$ = +0.1678 %. They agree to the last digit because drag enters the ET almost linearly over ±10 %.
3. Mass (+10.882 %), rolling resistance (−0.580 %), drag coefficient (−0.300 %), frontal area (−0.146 %), air density (+0.092 %), gravity (−0.003 %). Rolling resistance moves above the drag group, and both tied groups split: their sensitivities are equal, but their plausible ranges are not (−55.8 % for rolling resistance against about ±0.3 % for gravity; −17.9 %, −8.7 % and ±5 % for the three drag parameters).
4. Grow, and the gap widens. The longer run spends more time at high speed, where drag ($\propto v^2$) grows and rolling does not, so drag's share of the resistance, and with it its elasticity, grows while rolling's shrinks. (A prediction: the slice's metrics stop at 400 m, but you could test it by stepping the store until `distanceM` passes 800 and timing that.)
5. "Axis from the spread": 0.06 is $|0.01 - (-0.05)|$, the length of bar q, not its longest side. The axis would be 20 % too wide, so every bar looks shorter relative to the panel, and with no bars at all it is `-Infinity` and the chart breaks.
6. Whether the parameters that are *not* `SimParams` matter more: motor torque, gearing, efficiency, wheel radius and shift time are constants, so they never appear in the ranking (R2 §11 found motor torque as influential as mass). A ranking is only complete over the parameters it can perturb.

</details>

Reproduced by: *Slice 13b, lab check 3* in `scripts/__tests__/slice-13b-numbers.test.mjs`.

## Stage 4: Transfer (a cloud bill)

A team's monthly cloud bill is $B = n\,t\,c + S\,s$: $n$ = 20 instances running $t$ = 720 h at $c$ = $0.10 per hour, plus $S$ = 5,000 GB of storage at $s$ = $0.02 per GB.

1. **Sensitivity.** Compute the bill and the elasticity of $B$ to each of the five inputs. Which tie, and why?
2. **Identifiability.** From the monthly bill alone, which quantities could you ever learn?
3. **Uncertainty.** Next month, the instance count could be anywhere from 15 to 30, the hours and the hourly price are fixed by contract, and storage could triple. Rank the inputs by their effect on the bill. Does it match the sensitivity ranking?
4. **Interaction.** Both $n$ and $c$ rise by 10 %. Compare the bill's change with the sum of the two one-at-a-time changes.

<details>
<summary>Answer</summary>

1. $B$ = 20 × 720 × 0.10 + 5,000 × 0.02 = 1,440 + 100 = **$1,540**. $E_n = E_t = E_c$ = 1,440/1,540 = **0.935**; $E_S = E_s$ = 100/1,540 = **0.065**. Each group enters only as a product, like $\rho C_d A$.
2. Only the two products $n t c$ and $S s$, and only their sum unless the bill itemises them. Twice the instances at half the price is the same bill.
3. Instance count: $(15 - 20)/20$ = −25 % → $-0.25 \times 1{,}440$ = **−$360 (−23.4 %)**; $(30 - 20)/20$ = +50 % → **+$720 (+46.8 %)**. Storage tripled: $+2 \times 100$ = **+$200 (+13.0 %)**. Hours and price: no bar (no uncertainty). By sensitivity, $n$, $t$ and $c$ tie at 0.935 and storage trails at 0.065; by uncertainty, $n$ dominates, storage is second, and $t$ and $c$ drop out entirely. Same lesson as rolling resistance against air density.
4. Together: $20 \times 1.1 \times 720 \times 0.11 = 1{,}742.40$, a change of **+$302.40**. Separately: +$144 each, **+$288** in sum. The interaction is **+$14.40** ($0.1 \times 0.1 \times 1{,}440$): a product's one-at-a-time changes do not add up.

Reproduced by: *Slice 13b, lab stage 4* in `scripts/__tests__/slice-13b-numbers.test.mjs`.

</details>

**Where else this shape appears:** any output built from products and sums: a revenue forecast (price × volume × conversion), a battery's range (capacity × efficiency ÷ consumption), a project estimate (tasks × hours per task × rate). Three rules carry over: rank by $|E|$ and report the sign; a product's factors tie, and only the product is identifiable from the total; and the input that matters most per percent is not necessarily the one that makes the forecast uncertain.

## Clean up

```sh
git clean -n scripts   # lists your scratch files; delete them, e.g. rm scripts/lab13b-diagnose.mjs scripts/__tests__/lab13b-ranking.test.mjs
git status --short scripts   # must print nothing
```
