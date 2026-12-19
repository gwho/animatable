# Lab 12: First-Order Lags Done Right

> **Pinned commit:** [`913173f`](https://github.com/gwho/animatable/tree/913173f21c209e802620af8ea210718bad0310ea). Line numbers below refer to it. Builds on: B10's exact free-rev lag ([#81](https://github.com/gwho/animatable/pull/81), issue [#80](https://github.com/gwho/animatable/issues/80), merged at `7694ca4`). "Before B10" is the model at `c952614`, frozen in the historical fixture `scripts/historical/before-b10-free-rev.json`.
>
> **Purpose:** build and verify. **Runner:** Vitest for `src/**/__tests__/**/*.test.ts` (your scratch test in stage 3); `node --test` for the course-number script.
>
> **Start clean:** `git status --short src` must print nothing. **Rule:** nothing you change here gets committed. When done: `git checkout -- src && git clean -n src`, then delete the scratch files it lists.
>
> **Course map:** [HTML](../index.html#slice-12) · [Tutorial](../tutorials/12-first-order-lags-done-right.md) · [Lesson](../lessons/0012-first-order-lags-done-right.html)

About 35 minutes: stages 1–3 are increment 3 (15 min, plus 5 min for check 3) and stage 4 belongs to increment 4 (15 min), followed by the tutorial's check 4.

The variables are the same as in the tutorial and lesson:

| Symbol | Meaning | SI unit | Code name |
| --- | --- | --- | --- |
| $n$ | Engine speed | rpm | `state.engineRpm` |
| $n_0$ | Engine speed at the start of a step | rpm | `state.engineRpm` before the step |
| $u$ | Target speed: 800 rpm at throttle 0, 6,000 rpm at throttle 1 | rpm | `target` |
| $\tau$ | Time constant, 0.15 s | s | `ICE_FREE_REV_TAU_S` |
| $\Delta t$ | Length of the step | s | `dt` |
| $\alpha$ | Fraction of the gap closed in one step: exact $1 - e^{-\Delta t/\tau}$ | 1 | `alpha` |
| $\alpha_E$ | The old Euler factor, $\min(1, \Delta t/\tau)$ | 1 | `alpha` at `c952614` |

**Sign convention:** the gap $u - n$ is positive while the engine revs up and negative while it decays; the same $\alpha$ serves both.

## Stage 1: Prediction (fully worked, then your turn)

**(a) Before B10 at 30 Hz (worked).** $\Delta t = 1/30$ s, so $\alpha_E = (1/30)/0.15 = 2/9$ = 0.222222. Every step leaves $1 - \alpha_E = 7/9$ of the gap, so after the 9 steps that reach $t$ = 0.3 s the gap is $5{,}200 \times (7/9)^9$ and the engine is at $6{,}000 - 5{,}200 \times (7/9)^9$ = **5,458.37 rpm**: the fixture's 30 Hz entry. The curve is at 5,296.26 rpm, so the old update was **162.11 rpm ahead**.

**(b) Halve the step (your turn).** Before you calculate, predict: how far ahead was the old update at 60 Hz and at 120 Hz, at the same instant? Then check with the same formula (18 and 36 steps).

<details>
<summary>Answer</summary>

60 Hz: $6{,}000 - 5{,}200 \times (8/9)^{18}$ = **5,375.89 rpm**, **79.64 rpm** ahead. 120 Hz: $6{,}000 - 5{,}200 \times (17/18)^{36}$ = **5,335.72 rpm**, **39.46 rpm** ahead. The error ratios are 162.11/79.64 = **2.036** and 79.64/39.46 = **2.018**: about 2 each time the step halves, the signature of a first-order method (Slice 09), tending to 2 as the step shrinks. With the exact update all three rates give 5,296.26 rpm.

**Confirm:** `node --test --test-name-pattern="lab stage 1" scripts/__tests__/slice-12-numbers.test.mjs`.

</details>

## Stage 2: Diagnose (put the bug back)

Apply this one-line change to [`src/physics/drivetrain.ts` L212](https://github.com/gwho/animatable/blob/913173f21c209e802620af8ea210718bad0310ea/src/physics/drivetrain.ts#L212) (do not commit it):

```diff
-      const alpha = 1 - Math.exp(-dt / ICE_FREE_REV_TAU_S);
+      const alpha = Math.min(1, dt / ICE_FREE_REV_TAU_S);
```

**Predict first:** which test files fail, and roughly how many tests? Will the whole-state fingerprint (`params.test.ts`) notice? Will anything outside the ICE's Neutral branch move? Then:

1. Run `npx vitest run` and read the names of the failing tests.
2. Print the lesson data from your sabotaged tree: `node scripts/lib/slice-12-lag-data.mjs`. Compare `now.first` with `before.first`.
3. Revert with `git checkout -- src/physics/drivetrain.ts`.

**Failing tests (reproduced at 913173f with `npx vitest run`, by hand: the count is not in the number tests):** 13 of 330:

- `freeRevLag.test.ts` (10): the dedicated B10 tests: agreement with the analytic curve at every step at 30, 45, 60 and 120 Hz (4); the 63 % after $\tau$; one step of $\tau$; a step far longer than $\tau$; two steps of $\Delta t$ equal one of $2\Delta t$; the decay with the throttle closed; every positive step moves strictly towards the target;
- `params.test.ts` (2): the whole-state fingerprint;
- `directionInhibit.test.ts` (1): the B2 characterisation that compares a whole run with `master` at `1018038`, apart from one value that B10 re-baselined.

<details>
<summary>Answer</summary>

`now.first` becomes **4,266.67, 1,955.56, 1,377.78, 1,088.89, 944.44, 872.22 rpm**: bit for bit `before.first`, the fixture rebuilt from `c952614`. The old bug is exactly one line, and the fixture proves it (the number tests apply the same sabotage to a copy of `src/physics` and compare every step with the fixture).

**What the failures teach.**

- The **dedicated** tests in `freeRevLag.test.ts` say *what* broke: "two steps of dt equal one step of 2·dt" fails, which names the property, step-size independence.
- The **fingerprint** says only *that* something moved. It hashes every state leaf of several scenarios, so it would fail for any change to any leaf; on its own it cannot tell you whether the change is a bug or a fix.
- The B2 test fails because it is a characterisation test: it pins whole-run values, and one of them is a free-rev speed that B10 already re-baselined once. A characterisation test pins a value; a property test pins a reason.

Nothing outside the Neutral branch moves: in gear the engine speed comes from the wheels, not from the lag.

</details>

## Stage 3: Reconstruct (TDD, red first)

- **Problem:** write `firstOrderLag(y, u, tau, dt)`: the value of a first-order lag after one step of `dt` towards a target `u` held over the step, starting from `y`.
- **Starting interface:** create the scratch file `src/physics/__tests__/lab12-lag.test.ts` (Vitest collects it; do not commit it) with this content:

```ts
import { describe, expect, it } from 'vitest';
import { createSimulationStore } from '../simulationStore';

/** Your function: the engine speed after one step of `dt` towards a held target `u`. */
// The underscores keep `npm run typecheck` quiet about the unused stub parameters;
// drop them when you use the parameters.
function firstOrderLag(y: number, _u: number, _tau: number, _dt: number): number {
  return y; // TODO: replace this stub (red first: run the tests before you write the body)
}

const TAU = 0.15; // s, ICE_FREE_REV_TAU_S
const TOL = 1e-9; // rpm: a few dozen operations on numbers below 10⁴ round to ~1e-12

describe('lab 12: firstOrderLag', () => {
  it('one step at 60 Hz from idle towards 6,000 rpm gives 1,346.835553 rpm (tutorial Example B)', () => {
    expect(Math.abs(firstOrderLag(800, 6000, TAU, 1 / 60) - 1346.835552565277)).toBeLessThan(TOL);
  });

  it('step-size independence: two steps of 0.05 s equal one step of 0.1 s', () => {
    const two = firstOrderLag(firstOrderLag(800, 6000, TAU, 0.05), 6000, TAU, 0.05);
    const one = firstOrderLag(800, 6000, TAU, 0.1);
    expect(Math.abs(two - one)).toBeLessThan(TOL);
    expect(one).toBeGreaterThan(800); // and it moved
  });

  it('agrees with the store at every step of a 0.6 s free-rev at 45 Hz (differential test)', () => {
    const store = createSimulationStore({ initialControls: { throttle: 1, gearSelector: 'N' } });
    const ice = store.getMutableState().ice;
    let mine = ice.engineRpm;
    for (let k = 0; k < 27; k += 1) {
      store.step(1 / 45);
      mine = firstOrderLag(mine, 6000, TAU, 1 / 45);
      expect(Math.abs(mine - ice.engineRpm)).toBeLessThan(TOL);
    }
  });

  it('a step far longer than τ moves towards the target but never reaches or passes it', () => {
    const n = firstOrderLag(800, 6000, TAU, 3); // 20 τ
    expect(n).toBeGreaterThan(5999);
    expect(n).toBeLessThan(6000);
  });

  it('a target below the current speed decays down towards it (u − y < 0)', () => {
    const n = firstOrderLag(6000, 800, TAU, 0.15);
    expect(Math.abs(n - (800 + 5200 / Math.E))).toBeLessThan(TOL);
  });

  it('dt = 0 leaves the speed unchanged', () => {
    expect(firstOrderLag(1234.5, 6000, TAU, 0)).toBe(1234.5);
  });
});
```

**Red.** Run `npx vitest run src/physics/__tests__/lab12-lag.test.ts`. The stub fails **5 of 6**; only "dt = 0" passes.

**Green.** Write the body from the tutorial's Equation 3 (rename the parameters as you use them). The exact update passes **6 of 6**.

**Break it on purpose.** Try each wrong body below, predict first which tests it fails, then run:

| Body | Tests failed (measured) |
| --- | --- |
| `y + (u - y) * Math.min(1, dt / tau)` (before B10) | 5 of 6: all but "dt = 0" |
| `y + (u - y) * (dt / tau)` (Euler without the clamp) | 5 of 6: all but "dt = 0" |
| `y + (u - y) * Math.exp(-dt / tau)` (the fraction left, not closed) | 6 of 6 |

**Compare with the lesson's port** (contract R16.3): lesson 0012's script has a block between `PORT-BEGIN` and `PORT-END` with a hand-ported `exactAlpha`, `eulerAlpha` and `step`, citing `drivetrain.ts` L47, L48, L208, L212–213 at 913173f and L209 at c952614. Read it next to your function: which of your four parameters does the port fix as constants, and why is that safe for the lesson? The slice's number tests run the port against the store and against the fixture: `node --test --test-name-pattern="hand port" scripts/__tests__/slice-12-numbers.test.mjs`.

Keep the scratch file until the Clean up section.

### Check 3 (end of increment 3)

1. **Explain** (objective 1). Why does the old update's error at $t$ = 0.3 s halve when the step halves, while the exact update's error does not change at all?
2. **Hand-calculate** (objective 2). At 120 Hz, compute $\alpha$ and the engine speed after the first step from idle at full throttle (6 significant figures).
3. **Read code** (objective 4). The stub `return y;` passes "dt = 0 leaves the speed unchanged". What does that tell you about that test on its own?
4. **Predict a change** (objective 3). Before B10, how far ahead of the curve was the engine at $t$ = 0.3 s at 20 Hz? Predict from the stage 1 errors first, then calculate.
5. **Spot a wrong implementation** (objective 4). Why does "dt = 0" catch `Math.exp(-dt / tau)` when it caught neither Euler body?
6. **Where the model fails.** Your differential test shows your function agrees with the store at every step. What can it not tell you?

<details>
<summary>Answers</summary>

1. Each old step's factor is too big by about $\tfrac12(\Delta t/\tau)^2$; over the $0.3/\Delta t$ steps to $t$ = 0.3 s these add up to an error proportional to $\Delta t$, so halving the step halves it. The exact update lands on the curve at every step end, whatever $\Delta t$: there is no discretisation error to halve, only round-off (about 1e-12 rpm).
2. $\alpha = 1 - e^{-(1/120)/0.15} = 1 - e^{-1/18}$ = **0.0540405**; $n_1 = 800 + 0.0540405 \times 5{,}200$ = **1,081.01 rpm** (the old update: 1,088.89 rpm).
3. It pins only the case where nothing happens, which "do nothing" satisfies. A test that a stub passes protects against a crash, not against a wrong value; it needs the company of tests that pin values.
4. Between 30 Hz's 162 rpm and 10 Hz's 511 rpm, roughly 250 rpm. Calculated: $\alpha_E = 1/3$, six steps: $6{,}000 - 5{,}200 \times (2/3)^6$ = 5,543.48 rpm, **247.23 rpm** ahead.
5. $e^{0} = 1$: with `dt = 0` it closes the whole gap and jumps to 6,000 rpm. Both Euler bodies have factor $0$ at `dt = 0`, the right value there, so only tests with $\Delta t > 0$ can tell them apart from the exact update. Edge cases catch different bugs; no single one is enough.
6. Whether the store is right. Your function and the store could share a mistake (the stage 2 sabotage agrees with the old Euler body bit for bit). Agreement with the equation needs another oracle: the analytic curve (tutorial Equation 2) or the step-size-independence property. And no test here can say whether one time constant describes a real engine (tutorial, Model Assumptions and Limitations).

</details>

Reproduced by: *Slice 12, lab stage 1 and check 3* and *Slice 12, lab stage 2* in `scripts/__tests__/slice-12-numbers.test.mjs`.

## Stage 4: Transfer (a smoothed dashboard metric)

A dashboard smooths a daily metric with an exponentially weighted moving average (EWMA): once a day, $s \leftarrow s + 0.2\,(x - s)$, where $x$ is that day's value. That is the same line as `lerp(state.engineRpm, target, alpha)` with $\alpha$ = 0.2 and $\Delta t$ = 1 day.

1. **The time constant.** Treat the EWMA as the exact update of a first-order lag with the day's value held over the day. What $\tau$ (in days) gives $\alpha$ = 0.2 per day?
2. **A weekly feed.** The data now arrives once a week, one value per week, and the team wants the same smoothing. A colleague proposes $\alpha = 7 \times 0.2$. What is wrong with that, and what $\alpha$ should a weekly update use?
3. **Check it.** Start at $s = 0$ with a constant $x = 100$. Compare $s$ after seven daily updates, one weekly update with your $\alpha$, and one weekly update with the colleague's.
4. **Missing days.** Some days have no data, so the gaps between updates vary. What should the update use for a 3-day gap?

<details>
<summary>Answer</summary>

1. $1 - e^{-1/\tau} = 0.2$, so $\tau = -1/\ln 0.8$ = **4.4814 days**: after about 4.5 days of a new level, the average has covered 63 % of the change.
2. $7 \times 0.2 = 1.4$ scales the daily factor linearly with the interval, the same mistake as Euler's $\Delta t/\tau$ (which would even give $7/4.4814 = 1.562$), and it is above 1: each update closes 140 % of the gap, overshooting the data and swinging back (the multiplier on the gap is $1 - 1.4 = -0.4$). The exact weekly factor is $1 - 0.8^7$ = **0.790285**, because seven daily steps leave $0.8^7$ of the gap.
3. Seven daily updates: $100 \times (1 - 0.8^7)$ = **79.0285**. One weekly update with 0.790285: **79.0285**, the same. With 1.4: **140**, above every value the metric ever had.
4. $\alpha = 1 - 0.8^{\Delta t}$ with $\Delta t$ in days: $1 - 0.8^3$ = **0.488** for a 3-day gap. Equivalently $\alpha = 1 - e^{-\Delta t/\tau}$ with $\tau$ = 4.4814 days: the factor follows the gap, so the average no longer depends on how often data arrives.

Reproduced by: *Slice 12, lab stage 4* in `scripts/__tests__/slice-12-numbers.test.mjs`.

</details>

**Where else this shape appears:** any quantity that relaxes towards a set value at a rate proportional to the distance: a sensor's low-pass filter, a thermometer settling, a capacitor charging through a resistor, a cache's decaying hit-rate average, an autoscaler's smoothed load. Two rules carry over: compute the factor from the elapsed time as $1 - e^{-\Delta t/\tau}$ rather than $\Delta t/\tau$, and remember it is exact only while the input is held over the interval.

## Clean up

```sh
git checkout -- src
git clean -n src   # lists your scratch files; delete them, e.g. rm src/physics/__tests__/lab12-lag.test.ts
git status --short src   # must print nothing
```
