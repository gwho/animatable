# Slice 09: How Wrong Is the Answer? Error and Order of Accuracy

> **Pinned commit:** every code link below points at [`9506a8c`](https://github.com/gwho/animatable/tree/9506a8c105c7e742744de79674675140e5be3583) on `master`, the merge of B6 (#63). The code on `master` may have moved since; the links will not. Contract revision: [`9506a8c`](https://github.com/gwho/animatable/blob/9506a8c105c7e742744de79674675140e5be3583/docs/specs/phase-2-course-contract.md).
>
> **B9 update ([#82](https://github.com/gwho/animatable/issues/82)):** B9 moved the ICE upshift to its exact time. The ICE numbers marked "after B9" come from today's model; those marked "before B9" are a historical record of the model at [`a656374`](https://github.com/gwho/animatable/tree/a656374517abafebfff979b9f9672c761b4eb213), frozen in `scripts/historical/before-b9-quarter-mile.json` (contract R20.6). The EV numbers did not change.
>
> **Course map:** [HTML](../index.html#slice-09) · Previous: [Slice 08](../index.html#slice-08) · Next: [Slice 10](../index.html#slice-10)

This tutorial is for **reading and deriving**: you measure how fast the workbench's error shrinks, and you use that to estimate an error you cannot look up. The lesson lets you explore and predict; the lab has you build the two estimators test-first. The central engineering question is: **how wrong is the displayed quarter-mile time, and how can you tell when there is no exact answer to compare with?**

**Prerequisites:** [Slice 08](../index.html#slice-08) (the explicit Euler step, the coast-down table and "first order"). New maths: a logarithm answers "2 to what power gives this number?". The [maths reference](../math/README.md) gains this slice's entries.

**Related:** B6 (#62, merged in #63) changed the readout to one decimal. T0's oracle tests (`oracles.test.ts`) and golden baselines (`baselines.test.ts`). Glossary: Truncation Error, Order of Accuracy, Asymptotic Range, Richardson Extrapolation, Convergence Test, Rounding-Interval Test, Characterisation Test, Analytic Oracle.

## Learning objectives

After this slice you can:

1. **Compute** the global error of a run against an exact answer, the ratio when $\Delta t$ is halved, and the order $p$ to 3 significant figures.
2. **Estimate** the error of a result that has no exact answer from two runs (Richardson), and **decide** how many decimals the result supports with the rounding-interval test.
3. **Predict** when an order estimate cannot be trusted: before the asymptotic range, or when a discrete event moves with $\Delta t$.
4. **Write test-first** `estimateOrder` and `richardsonCorrection`, and say which kind of test (oracle, characterisation or convergence) catches a planted bug.

**Fading** (contract R8.2), the starting stage of each objective: 1 fully worked (Example A); 2 partially worked (Example B); 3 independent prediction (lab stage 1, parts b and c); 4 implement and debug (lab stages 2 and 3). Lab stage 4 is the transfer.

## Plan and time

| Increment | What you do | Arc steps | Estimate |
| --- | --- | --- | --- |
| 1 | Tutorial §1–§3: intuition, two worked examples, the maths | Understand, Calculate | 20 min |
| 2 | Tutorial §4 code walkthrough, lesson (step-size explorer, predictions) | Predict, Implement | 20 min |
| 3 | Lab stages 1–3: prediction, sabotage, reconstruction | Verify, Diagnose | 20 min |
| 4 | Lab stage 4 transfer, check yourself | Transfer | 15 min |
| | **Required total** (the L3 note is optional) | | **75 min** |

**Section map** (contract R5.1):

| # | Section | Where |
| --- | --- | --- |
| 1 | Objectives | Tutorial, above |
| 2 | Prerequisites | Tutorial, above |
| 3 | Physical intuition | Tutorial §1 |
| 4 | Worked numeric example | Tutorial §2 |
| 5 | Maths explanation | Tutorial §3 |
| 6 | Pinned code walkthrough | Tutorial §4 |
| 7 | Why Not the Obvious Way? | Tutorial |
| 8 | Common Misconceptions | Tutorial |
| 9 | Model Assumptions and Limitations | Tutorial |
| 10 | Prediction | Lesson §2–§3, lab stage 1 |
| 11 | Verification exercise | Lab stages 1–3 |
| 12 | Transfer task | Lab stage 4 |
| 13 | Check yourself | Tutorial (end) and lesson |

Every number below is reproduced by `node --test scripts/__tests__/slice-09-numbers.test.mjs` (part of `npm run test:scripts`). It runs against the current `src/physics/`, so a later physics change that moves one of these numbers makes the test fail and forces the slice to be re-pinned.

## 1. Physical intuition

Slice 08 ended with a warning: the step freezes the acceleration for $\Delta t$, so whenever the acceleration changes inside a step the answer is slightly off. Module 1 shows the EV's quarter mile as **13.3 s**. Before B6 it showed **13.34 s**, and that second decimal was wrong. How could anyone have known?

There are two situations.

- **You know the exact answer.** For a few simple motions there is a formula: the EV's launch from rest below base speed, or a coast-down. You run the simulator, subtract, and you have the error.
- **You do not.** The quarter mile crosses base speed and has no formula. You cannot subtract the truth.

The way out of the second situation comes from the first. If you learn *how* the error shrinks when you make the step smaller (halve $\Delta t$, and the error halves), you can run the simulator twice, at $\Delta t$ and $\Delta t/2$, and work out how far the answer still is from where it is heading. The distance between the two runs tells you the error. That is Richardson extrapolation, and it is how you decide how many digits to show.

## 2. Worked numeric examples

### Example A: the EV launch, where the exact answer is known (fully worked)

Below base speed the EV pushes a constant force, and the speed from rest has an exact formula (T0's oracle, Slice 08):

$$v(t) = \sqrt{A/k}\,\tanh\!\left(\frac{t\sqrt{A k}}{m}\right), \qquad A = 10{,}687.5 - 194.238 = 10{,}493.262\ \text{N}, \quad k = 0.39445\ \text{kg/m}$$

At $t = 1.5$ s this gives $v = 9.5284668$ m/s (**exact identity** for this model). Now run the store at four step rates, each for exactly 1.5 s, and subtract:

| Step rate | $\Delta t$ (s) | Simulated $v$ (m/s) | Error $e = v_{\text{sim}} - v$ (m/s) | Ratio $e(\Delta t)/e(\Delta t/2)$ | Order $p = \log_2(\text{ratio})$ |
| --- | --- | --- | --- | --- | --- |
| 30 Hz | 1/30 | 9.5288253 | 3.5849e-4 | 1.9927 | 0.9947 |
| 60 Hz | 1/60 | 9.5286467 | 1.7990e-4 | 1.9963 | 0.9974 |
| 120 Hz | 1/120 | 9.5285570 | 9.0117e-5 | 1.9982 | 0.9987 |
| 240 Hz | 1/240 | 9.5285119 | 4.5100e-5 | | |

Step by step for the first row:

1. **Error.** $e(1/30) = 9.5288253 - 9.5284668 = 3.585 \times 10^{-4}$ m/s. Positive: the simulator is slightly fast (Example A's question in the lab explains why).
2. **Ratio.** Halve the step: $3.5849 \times 10^{-4} / 1.7990 \times 10^{-4} = 1.9927$.
3. **Order.** "2 to what power gives 1.9927?" $p = \log_2 1.9927 = 0.9947$.

Relative to the exact speed, the 60 Hz error is $1.9 \times 10^{-5}$. The order creeps up to 1 as the step shrinks: 0.9947, 0.9974, 0.9987. That is what "first order" means, measured rather than claimed: the error is proportional to $\Delta t$, *once $\Delta t$ is small enough*. The region where the ratio has settled is called the **asymptotic range**.

### Example B: the EV quarter mile, where it is not (partially worked)

The 400 m time has no formula. Run the store twice:

| $\Delta t$ (s) | EV 400 m time (s) |
| --- | --- |
| 1/60 | 13.343745 |
| 1/120 | 13.345709 |

Halving the step moved the answer by $13.345709 - 13.343745 = 1.9644$ ms. If the method is first order, the correction the finer run still needs is about the same size as that move, because every further halving moves the answer half as far as the one before: $m/2 + m/4 + m/8 + \dots$ adds up to the move $m$ you just saw. Fill in the rest, then open the answer.

1. What is the estimated converged time?
2. What is the estimated signed error $e$ of the 60 Hz time?
3. Which digits of 13.343745 can you trust?

<details>
<summary>Answers</summary>

1. The Richardson correction for the 120 Hz run is $c = +1.9644$ ms, so $Q^* \approx 13.345709 + 0.0019644 = 13.347674$ s.
2. $e(1/60) = Q(1/60) - Q^* \approx 13.343745 - 13.347674 = -3.929$ ms. Negative: the 60 Hz time is short by about 4 ms, a relative error of $-2.9 \times 10^{-4}$.
3. The truth lies between the 60 Hz value and the estimate: $[13.343745,\ 13.347674]$. Round both ends. To 2 dp they give 13.34 and 13.35: the second decimal is **not** settled. To 1 dp both give 13.3: that digit is safe. This is the **rounding-interval test**. It agrees with B6's choice of 13.3 s, which B6 made from Slice 08's convergence study.

Is the estimate any good? Running all the way to $\Delta t = 1/7{,}680$ and extrapolating the finest pair gives 13.347676 s. The two-run estimate was within 2 µs of it.

</details>

## 3. The maths

One idea carries the whole slice: **if the error is proportional to $\Delta t^p$, two runs tell you $p$, and two runs tell you the error.**

### Variable table

The same table appears in the lesson and the lab (contract R6.2).

| Symbol | Meaning | SI unit | Code name |
| --- | --- | --- | --- |
| $\Delta t$ | Length of one step | s | `dt` (`FIXED_DT` = 1/60 s) |
| $Q(\Delta t)$ | A result computed with step $\Delta t$ (a speed, a distance, a time) | the result's unit | e.g. `quarterMile.timeS` |
| $Q^*$ | The exact (converged) value of that result | the result's unit | — |
| $e(\Delta t)$ | Signed global error, $e = Q(\Delta t) - Q^*$: positive when the run is too high | the result's unit | — |
| $c$ | Richardson correction for the finer run, $c = Q^* - Q(\Delta t/r) = -e(\Delta t/r)$: what you **add** to it | the result's unit | `richardsonCorrection` in the lab |
| $p$ | Order of accuracy | — (dimensionless) | `order` in the lab |
| $C$ | Error constant in $e \approx C\,\Delta t^p$ | result unit / s$^p$ | — |
| $r$ | Step refinement ratio (2 when halving) | — | `ratio` |

**Sign convention.** The error $e$ and the correction $c$ are the same size with opposite signs. The error says how far the run is from the truth ($Q - Q^*$); the correction says what to add to the run to reach it ($Q^* - Q$). Equation 1 uses errors; Equation 2 gives a correction. The EV's 60 Hz quarter mile has $e < 0$ (too short) and needs $c > 0$.

### Equation 1: order from an exact answer

1. **Intuition.** If halving the step halves the error, the error is proportional to the step; if it quarters it, to the step squared.
2. **Engineering question.** How fast does the simulator's error shrink when I spend more steps?
3. **Minimal example.** The coast-down from Slice 08: shortfalls 0.3092, 0.1546, 0.0773 m at $\Delta t$ = 1/30, 1/60, 1/120 s. Each is half the one before, so $p = 1$.
4. **Variables.** $e$, $\Delta t$, $p$, $C$, $r$ from the table.
5. **Equation.**

   $$e(\Delta t) \approx C\,\Delta t^p \quad\Longrightarrow\quad p \approx \frac{\ln\!\big(e(\Delta t)/e(\Delta t/r)\big)}{\ln r} \quad\text{and, for } r = 2,\quad p \approx \log_2\frac{e(\Delta t)}{e(\Delta t/2)}$$

   **Units:** the ratio of two errors in the same unit is dimensionless, and so is its logarithm ✓.
6. **Hand calculation.** Example A, 60 → 120 Hz: $\log_2(1.7990 \times 10^{-4} / 9.0117 \times 10^{-5}) = \log_2 1.9963 = 0.9974$.
7. **Derivation.** Write the error model for both runs: $e_1 = C\,\Delta t^p$ and $e_2 = C\,(\Delta t/r)^p$. Divide: $e_1/e_2 = r^p$; $C$ and $\Delta t$ cancel. Take the logarithm: $p = \ln(e_1/e_2)/\ln r$. The model $e \approx C\,\Delta t^p$ is a **numerical approximation**: it is the first term of the error's expansion in powers of $\Delta t$, and it holds only when $\Delta t$ is small enough for the next term to be negligible.
8. **Implementation.** T0's oracle already checks it: §4.
9. **Limits.** A log–log plot of $e$ against $\Delta t$ is a straight line of slope $p$ only in the asymptotic range. Outside it, or when the result jumps as $\Delta t$ changes, the "order" you compute is meaningless (Model Assumptions and Limitations).

### Equation 2: a correction without an exact answer (Richardson)

1. **Intuition.** If each halving removes half the remaining error, then the move between the last two runs tells you how much correction is still needed.
2. **Engineering question.** How wrong is the 400 m time, given only the simulator?
3. **Minimal example.** Example B: the move was +1.9644 ms, so the finer run needs a correction of about +1.96 ms (its signed error is about −1.96 ms).
4. **Variables.** $Q(\Delta t)$, $Q(\Delta t/r)$, $Q^*$, $c$, $p$, $r$.
5. **Equation.**

   $$c = Q^* - Q(\Delta t/r) \approx \frac{Q(\Delta t/r) - Q(\Delta t)}{r^p - 1}$$

   For $r = 2$, $p = 1$ the denominator is 1: the correction equals the last move, sign included. **Units:** a difference of two results divided by a pure number has the result's unit ✓.
6. **Hand calculation.** Example B: $c = (13.345709 - 13.343745)/(2^1 - 1) = +1.9644$ ms, so $Q^* \approx 13.345709 + 0.0019644 = 13.347674$ s.
7. **Derivation.** From the error model, $Q(\Delta t) = Q^* + C\Delta t^p$ and $Q(\Delta t/r) = Q^* + C\Delta t^p/r^p$. Subtract: $Q(\Delta t) - Q(\Delta t/r) = C\Delta t^p(1 - r^{-p})$. The fine run's signed error is $e(\Delta t/r) = C\Delta t^p/r^p$. Divide one by the other and simplify: $e(\Delta t/r) = -\big(Q(\Delta t/r) - Q(\Delta t)\big)/(r^p - 1)$. The correction is its negative, $c = -e(\Delta t/r)$, which is the equation. Same **numerical approximation** as Equation 1, now used the other way round: it assumes $p$ is known and you are in the asymptotic range.
8. **Implementation.** You write it in the lab, stage 3.
9. **Limits.** Garbage in, garbage out: if $p$ is wrong, or the runs are not yet in the asymptotic range, the estimate is wrong. Check $p$ first with a third run (the ICE in Model Assumptions and Limitations).

### Decision rule: the rounding-interval test

Report a digit only if it is the same at both ends of the interval between your result and the Richardson estimate. For the EV at 60 Hz the interval is $[13.343745,\ 13.347674]$: 2 dp is ambiguous (13.34 vs 13.35), 1 dp is not (13.3). This is an **engineering assumption**: it trusts the error estimate. It also does not mean "one decimal is always safe". A converged time that sat 2 ms above an $x.x5$ boundary would still show the wrong tenth at 60 Hz.

Reproduced by: *Slice 09, worked example A*, *coast-down order* and *worked example B* in `scripts/__tests__/slice-09-numbers.test.mjs`.

## 4. Code walkthrough

The quarter-mile time is recorded inside the step that crosses 400 m, by [`recordQuarterMile`, `simulationStore.ts` L154–163](https://github.com/gwho/animatable/blob/9506a8c105c7e742744de79674675140e5be3583/src/physics/simulationStore.ts#L154-L163):

```ts
/** Records the first 400 m crossing, interpolated within the step that made it. */
function recordQuarterMile(vehicle: VehicleKinematics, prevDistanceM: number, prevVelocityMps: number, stepStartS: number, dt: number): void {
  if (vehicle.quarterMile !== null || prevDistanceM >= QUARTER_MILE_M || vehicle.distanceM < QUARTER_MILE_M) return;
  const span = vehicle.distanceM - prevDistanceM;
  const frac = span > 0 ? (QUARTER_MILE_M - prevDistanceM) / span : 1;
  vehicle.quarterMile = {
    timeS: stepStartS + frac * dt,
    trapSpeedMps: prevVelocityMps + (vehicle.velocityMps - prevVelocityMps) * frac,
  };
}
```

- **L156** records only the *first* crossing in a run (reset clears it), and only in the step whose start is short of 400 m and whose end is past it.
- **L157–158** `frac` is how far through the step the car reached 400 m, assuming distance grows in a straight line inside the step.
- **L160** the time is the step's start time plus that fraction of the step. Without this line the recorded time would jump in whole steps of 1/60 s = 16.7 ms, four times the integration error (lab stage 2).
- **L161** the trap speed is interpolated the same way.

It is called right after each car is integrated, with the distance and speed from *before* the step ([`stepOnce`, L316–318 and L329–332](https://github.com/gwho/animatable/blob/9506a8c105c7e742744de79674675140e5be3583/src/physics/simulationStore.ts#L316-L332)), and `state.timeS` advances only after both cars (L335). So `stepStartS` really is $t_n$.

The readout rounds it: [`quarterMileLabel.ts` L13–22](https://github.com/gwho/animatable/blob/9506a8c105c7e742744de79674675140e5be3583/src/components/modules/dragStrip/quarterMileLabel.ts#L13-L22) sets `QUARTER_MILE_TIME_DECIMALS = 1` and formats `timeS.toFixed(1)`. The stored record keeps full precision; only the display is rounded (B6).

Three kinds of test already guard these numbers, and this slice adds names for them:

| Kind | What it compares | Example | What a failure means |
| --- | --- | --- | --- |
| **Analytic oracle** | Simulator vs an exact formula | [`oracles.test.ts` L52–76](https://github.com/gwho/animatable/blob/9506a8c105c7e742744de79674675140e5be3583/src/physics/__tests__/oracles.test.ts#L52-L76): the tanh launch | The model is **wrong** |
| **Convergence** | Simulator vs itself at a smaller step | The same test, L74–75: `e60 / e120` must be in [1.8, 2.2] | The method is **not** converging at the claimed order |
| **Characterisation** | Simulator vs its own past output | [`baselines.test.ts` L46–57](https://github.com/gwho/animatable/blob/9506a8c105c7e742744de79674675140e5be3583/src/physics/__tests__/baselines.test.ts#L46-L57): 13.343745139888949 s to 1e-9 | The output **moved**; it does not say which value is right |

The convergence check is the one you can always write, even when no formula exists: run twice and check the ratio. That is this slice's software idea.

<details>
<summary>L3 (optional): why the straight-line interpolation does not spoil first order</summary>

Inside one step the acceleration is frozen, so distance is a parabola in time, not a straight line. Interpolating it linearly misplaces the crossing by at most about $a\,\Delta t^2/(8v)$: with the EV's $a = 1.63$ m/s² and $v = 47.5$ m/s at 400 m and $\Delta t = 1/60$ s, that is $1.2 \times 10^{-6}$ s, about one three-thousandth of the 3.9 ms integration error. It shrinks with $\Delta t^2$, so it never sets the order. That is why the EV differences halve so cleanly in the lesson's table (ratios 2.00 all the way down).

</details>

## Why Not the Obvious Way?

| Obvious approach | What goes wrong here | What the codebase does instead | Where (file:lines) |
| --- | --- | --- | --- |
| Show every digit the computer has | The last digits are integration error. Before B6 the second decimal was wrong for both cars | Show only the digits the rounding-interval test supports | `quarterMileLabel.ts` L13–22 |
| Use a tiny step everywhere so the error vanishes | Cutting the EV's 3.9 ms error to 0.03 ms costs 128 times the steps, every frame. Real-time play would stall | Keep 1/60 s for play; measure the error offline and round the display | `simulationStore.ts` L59 (`FIXED_DT`) |
| Trust one run at a smaller step as "the truth" | It still has error: half of it, for a first-order method | Extrapolate from two runs, and check the ratio with a third | Lab stage 3 |
| Compare runs at a step that does not divide the end time | 1.5 s at 45 Hz is 67.5 steps; the loop runs 68 and stops at 1.5111 s. That error is 0.07 m/s, hundreds of times the integration error | Choose steps that land exactly on the end time, or interpolate to it like L160 does | `slice-09-numbers.test.mjs` (the `launchSpeed` guard) |
| Golden baselines only | They catch any change but cannot say whether the change is a fix or a bug | Pair each baseline with an oracle or a convergence check (T0's split) | `baselines.test.ts`, `oracles.test.ts` |

## Common Misconceptions

- **"A smaller step gives the exact answer."** It gives a *less wrong* answer: at 1/120 s the EV time is still 1.96 ms short. Only the extrapolated limit is (nearly) exact.
- **"First order means the error is small."** It says how the error *changes* with $\Delta t$, not how big it is. A first-order method can be very accurate (the coast-down, 0.155 m in 2.2 km) or not.
- **"If the order comes out near 1, the method is first order."** Only if the runs are in the asymptotic range and nothing jumps with $\Delta t$. Before B9 the ICE's first ratio was 0.571, which would give a negative "order".
- **"A smaller step fixes a misplaced event."** It only makes the misplacement smaller, by an amount that jumps about from one $\Delta t$ to the next. Before B9 the ICE ratios settled near 2 only for steps of 0.52 ms (1/1,920 s) or less. Locating the event inside the step (B9) fixed it at every step size.
- **"One decimal is always safe for the quarter mile now."** It is safe for today's parameters. A different car whose converged time sat just above an $x.x5$ boundary could still round wrong at 60 Hz.
- **"Characterisation tests check correctness."** They check *sameness*. A wrong value pinned to 1e-9 stays wrong.

## Model Assumptions and Limitations

- **Valid range:** $\Delta t$ from 1/60 s down to about 1/7,680 s (here, 128 subdivisions). Below that, floating-point round-off grows with the number of steps and eventually competes with the truncation error (an **engineering assumption** for this model; not tested in this slice).
- **Sign conventions:** $e = Q(\Delta t) - Q^*$, so a run that is too fast or too long has $e > 0$. The EV launch overshoots ($e > 0$); the coast-down and the 400 m time fall short ($e < 0$).
- **Boundary conditions:** every run starts from the same state (rest, full throttle, flat road, default parameters). Runs compared for order must end at the same time or the same event.
- **Asymptotic range:** Richardson assumes $e \approx C\,\Delta t^p$ with a known $p$. Check it with three runs: the two successive differences must have a ratio near $2^p$.
- **Where it stops being reliable:** a discrete event whose timing depends on the step. The ICE upshift was one until B9 ([#82](https://github.com/gwho/animatable/issues/82)). The store noticed the 6,200 rpm crossing only at the start of the next step, so every shift began late by up to one step, a different part of a step for each shift and each $\Delta t$. The 300 ms length was a whole number of steps, but at these eight rates 0.3 s *is* a whole number of steps, so the length was right; the late onset did all the damage. (At 45 Hz the length would have been wrong too: 14 steps, 311 ms.) The quarter-mile differences show it.

  **Before B9** (historical record, model at `a656374`):

  | Halving | ICE difference (ms) | Ratio to the next |
  | --- | --- | --- |
  | 1/60 → 1/120 s | 1.184 | 0.571 |
  | 1/120 → 1/240 s | 2.073 | 2.22 |
  | 1/240 → 1/480 s | 0.934 | |

  A two-run Richardson estimate from 1/60 and 1/120 s gave 14.162644 s; the finest pair gives 14.165154 s, **2.5 ms** away. The first ratio, 0.571, was the warning sign: not 2, so not in the asymptotic range.

  **After B9** (today's model): the store finds the crossing inside the step, the same way `recordQuarterMile` finds 400 m (linear interpolation: within a step the explicit Euler speed is a straight line). It splits the step there, and again exactly 0.3 s later (ADR 0010).

  | Halving | ICE difference (ms) | Ratio to the next |
  | --- | --- | --- |
  | 1/60 → 1/120 s | 1.516 | 1.988 |
  | 1/120 → 1/240 s | 0.762 | 1.996 |
  | 1/240 → 1/480 s | 0.382 | |

  Every ICE ratio up to 1/7,680 s is now within 0.012 of 2. The two-run estimate from 1/60 and 1/120 s is 14.165171 s, 0.011 ms from the finest pair's 14.165182 s. The 1-decimal display (14.2 s) was correct before and after, because the converged time is 15 ms above the 14.15 boundary.

Reproduced by: *Slice 09, worked example B* (ICE rows) in `scripts/__tests__/slice-09-numbers.test.mjs`.

## Check yourself

Six skills: explain, hand-calculate, read code, predict a change, spot a wrong implementation, say where the model fails. The objective each question checks is in brackets.

1. **Explain** (objective 1). Why do $C$ and $\Delta t$ cancel when you divide two errors, and what is left?
2. **Hand-calculate** (objective 1). A method's errors at $\Delta t$ = 0.1 and 0.05 s are 0.08 m and 0.02 m. What is its order?
3. **Read code** (objective 4). Which line of `recordQuarterMile` stops the recorded time from jumping in whole steps, and what assumption does it make about distance inside the step?
4. **Predict a change** (objective 2). The EV time is 13.343745 s at 1/60 s and 13.345709 s at 1/120 s. Without running anything, predict the time at 1/240 s to 4 decimals.
5. **Spot a wrong implementation** (objective 4). A colleague replaces L160 with `timeS: stepStartS + dt`. Of the three kinds of test (oracle, convergence, characterisation), which would fail, and what would the old 2-dp readout have shown at 60 Hz?
6. **Where the model fails** (objective 3). Before B9, why was a two-run Richardson estimate unreliable for the ICE quarter mile, and what would you have run to find out?

<details>
<summary>Answers</summary>

1. Both errors are modelled as $C\,\Delta t^p$ with the same $C$; the finer one has $\Delta t/2$ in place of $\Delta t$. Dividing leaves $2^p$, which depends only on the order. That is why one ratio measures $p$ without knowing $C$.
2. Ratio $0.08/0.02 = 4 = 2^2$, so $p = 2$: second order.
3. L160, `timeS: stepStartS + frac * dt`, with `frac` from L158. It assumes distance grows in a straight line within the step; in fact it is a parabola, but the resulting error is $O(\Delta t^2)$ (L3 note), far below the integration error.
4. Each halving halves the move: the next move is about $1.9644/2 = 0.98$ ms, so about 13.3467 s. (The store gives 13.346693 s.)
5. Characterisation fails (`baselines.test.ts`: the time moves from 13.343745 s). No oracle covers the 400 m time. A convergence check would also fail: the time no longer changes when you halve the step (13.35 s at 1/60, 1/120 and 1/240 s, then 13.347917 at 1/480 s). Two other tests fail too (lab stage 2): a unit test of the interpolation itself (`physics.test.ts` L432) and the readout test, because today's 1-dp label tips over to 13.4 s. Ironically the old 2-dp readout would have shown **13.35**, the right digits, for the wrong reason: rounding the crossing up to the step's end moved the time 6.25 ms later, overshooting the 3.9 ms the integrator lost by 2.3 ms but landing in the right hundredth.
6. Its successive differences did not halve (ratio 0.571, then 2.22), because each upshift started at the first step boundary after the crossing, late by a part of a step that changed with $\Delta t$ in jumps. Run at three or more step sizes and check that the ratios settle near 2 before extrapolating; before B9 they settled at 2.00 only for the 1/1,920, 1/3,840 and 1/7,680 s runs. After B9 every ratio is within 0.012 of 2.

</details>

Reproduced by: *Slice 09: tutorial check yourself* in `scripts/__tests__/slice-09-numbers.test.mjs`.
