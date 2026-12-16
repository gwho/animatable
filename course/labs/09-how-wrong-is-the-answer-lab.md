# Lab 09: How Wrong Is the Answer? Error and Order of Accuracy

> **Pinned commit:** [`9506a8c`](https://github.com/gwho/animatable/tree/9506a8c105c7e742744de79674675140e5be3583). Line numbers below refer to it. Builds on: no feature PR (the integrator and `recordQuarterMile` have been on `master` since Phase 1; B6, #63, changed only the readout).
>
> **Purpose:** build and verify. **Runner:** Vitest for `src/**/__tests__/**/*.test.ts` (your scratch test in stage 3); `node --test` for the course-number script.
>
> **Start clean:** `git status --short src` must print nothing. **Rule:** nothing you change here gets committed. When done: `git checkout -- src && git clean -n src`, then delete the scratch files it lists.
>
> **Course map:** [HTML](../index.html#slice-09) · [Tutorial](../tutorials/09-how-wrong-is-the-answer.md) · [Lesson](../lessons/0009-how-wrong-is-the-answer.html)

About 35 minutes: stages 1–3 are increment 3 (20 min), stage 4 is increment 4 (15 min) with the tutorial's check yourself.

The variables are the same as in the tutorial and lesson:

| Symbol | Meaning | SI unit | Code name |
| --- | --- | --- | --- |
| $\Delta t$ | Length of one step | s | `dt` (`FIXED_DT` = 1/60 s) |
| $Q(\Delta t)$ | A result computed with step $\Delta t$ (a speed, a distance, a time) | the result's unit | e.g. `quarterMile.timeS` |
| $Q^*$ | The exact (converged) value of that result | the result's unit | — |
| $e(\Delta t)$ | Signed global error, $e = Q(\Delta t) - Q^*$: positive when the run is too high | the result's unit | — |
| $c$ | Richardson correction for the finer run, $c = Q^* - Q(\Delta t/r) = -e(\Delta t/r)$: what you **add** to it | the result's unit | `richardsonCorrection` |
| $p$ | Order of accuracy | — (dimensionless) | `order` in the lab |
| $C$ | Error constant in $e \approx C\,\Delta t^p$ | result unit / s$^p$ | — |
| $r$ | Step refinement ratio (2 when halving) | — | `ratio` |

## Stage 1: Prediction (partially worked)

Slice 08's prediction was fully worked. Here the first part is worked and you finish the rest.

**(a) The sign of the launch error (worked).** In the tutorial's Example A the simulated speed at 1.5 s is *above* the exact 9.5284668 m/s. Why?

<details>
<summary>Worked answer</summary>

Below base speed the EV's tyre force is constant (10,687.5 N), while drag grows with $v^2$. So the acceleration *falls* during the launch. Explicit Euler freezes the acceleration at its start-of-step value, which is the largest value in that step. Every step therefore gains a little too much speed, and the errors add up: the simulator runs slightly fast. The coast-down is the mirror image: there the deceleration is largest at the start of the step, so the car is slowed too hard and stops short.

**Rule of thumb (empirical relation, a heuristic rather than a theorem):** for explicit Euler, the error's sign follows whether the rate is falling or rising during the step.

</details>

**(b) The next halving (your turn).** At 60 Hz the launch error is $1.7990 \times 10^{-4}$ m/s. Write down the error you expect at 120 Hz, and the order you will measure.

**(c) The ICE (your turn).** The ICE's 400 m time moves by 1.516 ms when the step goes from 1/60 to 1/120 s. Write down how far you expect it to move from 1/120 to 1/240 s. Then answer a second question: before the B9 fix ([#82](https://github.com/gwho/animatable/issues/82)) the first move was 1.184 ms and the second was 2.073 ms, *larger*. What would make the second move larger than the first?

<details>
<summary>Answers to (b) and (c)</summary>

**(b)** First order: half, about $9.0 \times 10^{-5}$ m/s. The store gives $9.0117 \times 10^{-5}$ m/s, ratio 1.9963, order 0.9974.

**(c)** Half, about 0.758 ms. The store moves **0.762 ms** (ratio 1.988). Before B9 the halving rule failed: each upshift started at the first step boundary after the 6,200 rpm crossing, late by a part of a step that jumped about as $\Delta t$ changed, so each run's time moved by a different amount. The halving rule needs the result to change smoothly with $\Delta t$; then it did not until $\Delta t$ was very small. B9 starts the shift at the crossing itself, found by interpolating inside the step (tutorial, Model Assumptions and Limitations).

**Confirm:** `node --test --test-name-pattern="lab stage 1" scripts/__tests__/slice-09-numbers.test.mjs` runs these numbers: today's against the production code, the before-B9 ones against the historical record pinned to `a656374`.

</details>

## Stage 2: Diagnose (sabotage)

Apply this one-line change to `src/physics/simulationStore.ts` (do not commit it):

```diff
-    timeS: stepStartS + frac * dt,
+    timeS: stepStartS + dt,
```

**Predict first:** what does Module 1's one-decimal readout show for the EV now? Which tests fail, and which *kind* of test is each one (oracle, convergence or characterisation)?

Then run `npx vitest run`.

**Symptom:** the EV records the end of the step that crossed 400 m, and the readout shows **13.4 s** instead of 13.3 s.

**Failing tests (reproduced at 9506a8c with `npx vitest run`, by hand: the count is not in the number tests):** 3 of 186.

- `baselines.test.ts` › `characterisation: quarter-mile (400 m) elapsed time and trap speed`
- `physics.test.ts` › `records each vehicle once per run, interpolated, and clears on reset`
- `quarterMileLabel.test.ts` › `formats the record the 60 Hz store actually produces`

On a later `master` more tests fail, not only these three. P1 (#69, merged as `6b0772d`) added whole-state fingerprint tests that hash every state value after every step, including the quarter-mile record, so they catch this sabotage too. Reproduced at `6b0772d`: **5 of 227** fail, the three above plus:

- `params.test.ts` › `characterisation: no params reproduces the pre-P1 fingerprint of every state leaf after every step`
- `params.test.ts` › `params: {} and every default spelled out give the same fingerprint`

On `master` the line is L169, not L160 (P1 moved it); the `diff` above matches the text, so it still applies.

<details>
<summary>Answer</summary>

**Root cause, L160:** without `frac`, the recorded time is the end of the crossing step, so it jumps in whole steps of 1/60 s. The EV crosses 400 m during step 801, and the step's end is $801 \times 1/60 = 13.35$ s. In floating point, adding 1/60 801 times lands a hair above that (13.350000000000243), so `toFixed(1)` rounds it up to **13.4**. The true time is about 13.3477 s. The sabotage moved the time later by about 6 ms, more than the 4 ms integration error, and in the opposite direction.

**What the failures teach.**

- The **characterisation** test (`baselines.test.ts`) says the time moved. It cannot say which value is right.
- The **unit test of the behaviour** (`physics.test.ts`, L432) checks that the time is *not* on the 1/60 s grid. It names the cause directly.
- The **label test** catches it only because the display happens to tip over a rounding boundary.
- The **fingerprint** tests on later `master` are characterisation tests too, only wider: they say *something* in the trace changed, not what or why.
- **No oracle** fails: there is no formula for the 400 m time. A **convergence** check would have failed too, if one existed for the quarter mile: the sabotaged time is 13.35 s at 60, 120 and 240 Hz, so it does not move when you halve the step.

Revert now with `git checkout -- src/physics/simulationStore.ts`: stage 3's last test needs the real interpolation. (Stretch exercise: after stage 3 goes green, add a convergence check for the 400 m time to your scratch file, re-apply the sabotage, watch that check fail, and revert again.)

</details>

## Stage 3: Reconstruct (TDD, red first)

- **Problem:** write `estimateOrder(coarseError, fineError, ratio)`, which takes two signed errors $e = Q - Q^*$, and `richardsonCorrection(coarse, fine, order, ratio)`, which returns the correction $c = Q^* - Q_{\text{fine}}$ to add to the fine run, then use them on the real store.
- **Starting interface:** create the scratch file `src/physics/__tests__/lab09-error.test.ts` (Vitest collects it; do not commit it) with this content:

```ts
import { describe, expect, it } from 'vitest';
import { createSimulationStore, FIXED_DT } from '../index';

// Your two estimators. Start from these stubs; they are wrong on purpose (red first).
// The underscores keep `npm run typecheck` quiet about the unused stub parameters;
// drop them when you use the parameters.
function estimateOrder(_coarseError: number, _fineError: number, _ratio = 2): number {
  return 0;
}

function richardsonCorrection(_coarse: number, _fine: number, _order = 1, _ratio = 2): number {
  return 0;
}

/** The EV's 400 m time with the step FIXED_DT / subdivisions. */
function quarterMileEv(subdivisions: number): number {
  const store = createSimulationStore({ initialControls: { throttle: 1 } });
  const { ev } = store.getMutableState();
  while (ev.quarterMile === null) store.step(FIXED_DT / subdivisions);
  return ev.quarterMile.timeS;
}

describe('lab 09: estimateOrder', () => {
  it('an error that quarters when the step halves is second order', () => {
    expect(estimateOrder(0.08, 0.02)).toBeCloseTo(2, 12);
  });

  it('the coast-down shortfalls (negative errors) are first order', () => {
    expect(estimateOrder(-0.3092, -0.1546)).toBeCloseTo(1, 3);
  });

  it('works when the step is divided by 3, not 2', () => {
    expect(estimateOrder(0.09, 0.01, 3)).toBeCloseTo(2, 12);
  });
});

describe('lab 09: richardsonCorrection', () => {
  it('first order, halved step: the correction equals the last move', () => {
    expect(richardsonCorrection(50, 50.6)).toBeCloseTo(0.6, 12);
  });

  it('second order: a third of the last move', () => {
    expect(richardsonCorrection(50, 50.6, 2)).toBeCloseTo(0.2, 12);
  });

  it('EV quarter mile: the 60/120 Hz estimate agrees with the finest pair to 2.5 µs', () => {
    const t60 = quarterMileEv(1);
    const t120 = quarterMileEv(2);
    const fromCoarse = t120 + richardsonCorrection(t60, t120);
    const fromFinest = quarterMileEv(128) + richardsonCorrection(quarterMileEv(64), quarterMileEv(128));
    expect(Math.abs(fromCoarse - fromFinest)).toBeLessThan(2.5e-6);
  });
});
```

- **Expected inputs and outputs:**

  | Call | Output | Why |
  | --- | --- | --- |
  | `estimateOrder(0.08, 0.02)` | 2 | Ratio 4 = 2² (tutorial check yourself 2) |
  | `estimateOrder(-0.3092, -0.1546)` | 1.000 | The coast-down: the ratio of two shortfalls is positive |
  | `estimateOrder(0.09, 0.01, 3)` | 2 | Ratio 9 = 3² |
  | `richardsonCorrection(50, 50.6)` | 0.6 | $(50.6 - 50)/(2^1 - 1)$ |
  | `richardsonCorrection(50, 50.6, 2)` | 0.2 | $(50.6 - 50)/(2^2 - 1)$ |
  | `richardsonCorrection(13.343745, 13.345709)` | 0.0019644 s | Tutorial Example B |

- **First failing test:** run `npx vitest run src/physics/__tests__/lab09-error.test.ts`. All 6 tests fail (reproduced): the stubs return 0, so the first test reads 0 where 2 is expected. The last test takes about a second: four runs, about 156,000 store steps, most of them at the two finest steps.

<details>
<summary>Hint 1: estimateOrder</summary>

From $e_1/e_2 = r^p$, take logarithms of both sides: $\ln(e_1/e_2) = p \ln r$. JavaScript has `Math.log` (natural log) and `Math.log2`. Either works, as long as you use the same one for both logarithms: $p = \log(e_1/e_2)/\log r$ in any base.

</details>

<details>
<summary>Hint 2: richardsonCorrection's sign</summary>

The correction $c = Q^* - Q_{\text{fine}}$ is *added* to the fine result to get $Q^*$. It is the negative of the fine run's signed error $e = Q_{\text{fine}} - Q^*$. If the runs move up as the step shrinks (the EV), the correction must be positive: `fine - coarse`, not `coarse - fine`. The lesson's check yourself question 5 shows what the swapped version does to the rounding-interval test.

</details>

<details>
<summary>Hint 3: why the last test is slow, and why that is fine</summary>

`FIXED_DT / 128` is 1/7,680 s; 13.35 s needs about 102,500 steps. That is the cost of a convergence test, and why the store's own tests run it only at 60 and 120 Hz (`oracles.test.ts` L74–75).

</details>

<details>
<summary>Reference solution</summary>

```ts
function estimateOrder(coarseError: number, fineError: number, ratio = 2): number {
  return Math.log(coarseError / fineError) / Math.log(ratio);
}

function richardsonCorrection(coarse: number, fine: number, order = 1, ratio = 2): number {
  return (fine - coarse) / (ratio ** order - 1);
}
```

With it, all 6 tests pass, and `npm run typecheck` and `npm run lint` stay clean (reproduced at 9506a8c).

</details>

**Compare with the merged implementation.** There is none on purpose: production code does not need these estimators, only tests do. The closest is the convergence check in [`oracles.test.ts` L74–75](https://github.com/gwho/animatable/blob/9506a8c105c7e742744de79674675140e5be3583/src/physics/__tests__/oracles.test.ts#L74-L75), which asserts the ratio $e_{60}/e_{120}$ lies in [1.8, 2.2] rather than computing $p$. Compare the two styles. A ratio band is easy to read in a failure message, while an order is easier to compare across methods. Neither is wrong; choose the one your reviewers will understand.

**One more test, for a case the six tests do not cover.** Call your `estimateOrder(0.1, -0.05)`: errors of opposite sign. It returns `NaN` (the logarithm of a negative number). That is the right answer: when the error changes sign between runs, you are not in the asymptotic range, and no order exists. Decide whether your function should throw instead, and write the test for your choice.

Keep the scratch file: stage 4 adds to it, and the Clean up section removes it.

## Stage 4: Transfer (financial modelling)

Slice 08's savings account grew by explicit Euler: $B_{n+1} = B_n(1 + r\,\Delta t)$ with $r$ = 5 % a year. Now pretend you do not know $e^{0.05}$.

1. **Compute** the balance after one year with monthly crediting (12 steps) and semi-monthly crediting (24 steps), starting from 1,000.
2. **Estimate** the continuous-growth balance with `richardsonCorrection`, assuming first order.
3. **Check** your estimate against the exact $1{,}000\,e^{0.05}$, and compare that gap with the semi-monthly figure's own error.
4. **Decide** with the rounding-interval test how many decimals of the semi-monthly balance you could quote as the continuous value.

<details>
<summary>Answer</summary>

1. Monthly: 1,051.161898. Semi-monthly: 1,051.216420.
2. Move 0.054522, so the estimate is $1{,}051.216420 + 0.054522 = 1{,}051.270942$.
3. Exact: 1,051.271096. The estimate is off by $1.5 \times 10^{-4}$, while the semi-monthly figure on its own is short by 0.0547: Richardson removed 99.7 % of the error with two cheap runs. (**Numerical approximation**: what is left is the next term of the error, $O(\Delta t^2)$.)
4. The interval [1,051.216420, 1,051.270942] gives 1,051.22 vs 1,051.27 at 2 dp and 1,051.2 vs 1,051.3 at 1 dp: of the semi-monthly figure, only the whole currency unit, 1,051, is safe. The extrapolated value is better, but two runs give no bound on *its* error. A third run settles it: 48 steps give 1,051.243739, a move of 0.027319, half the previous one (ratio 1.996), so $p = 1$ holds; extrapolating that pair gives 1,051.271058, within $1.2 \times 10^{-4}$ of the two-run estimate. Only with that check would you quote 1,051.27.

Reproduced by: *Slice 09: transfer* in `scripts/__tests__/slice-09-numbers.test.mjs`.

</details>

**Where else this shape appears:** any number produced by stepping a rate forward. In inventory, a stock forecast simulated at daily and half-daily steps. In data processing, a queue length stepped per second and per half-second from arrival and service rates. In financial modelling, an accrual computed per month and per half-month, as here. In each case, run at least three step sizes, check the moves halve, and quote only the digits that survive the rounding-interval test. (This does not apply to random sampling error, such as a metric estimated from 10,000 and then 20,000 sampled rows: that error is random, not a smooth $C\,\Delta t^p$, and needs statistics (the maths reference's probability and uncertainty topic), not Richardson.)

## Clean up

```sh
git checkout -- src
git clean -n src   # lists your scratch files; delete them, e.g. rm src/physics/__tests__/lab09-error.test.ts
git status --short src   # must print nothing
```
