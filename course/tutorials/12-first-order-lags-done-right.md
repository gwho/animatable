# Slice 12: First-Order Lags Done Right

> **Pinned commit:** every code link below points at [`913173f`](https://github.com/gwho/animatable/tree/913173f21c209e802620af8ea210718bad0310ea) on `master`, the merge of the Wave 3 closure docs ([#93](https://github.com/gwho/animatable/pull/93)). The fix this slice teaches is B10 ([#81](https://github.com/gwho/animatable/pull/81), issue [#80](https://github.com/gwho/animatable/issues/80), merged at `7694ca4`). The "before B10" numbers come from `c952614`, the `master` commit just before that merge, through the historical fixture [`before-b10-free-rev.json`](../../scripts/historical/before-b10-free-rev.json) (added by this slice, so it is not at the pinned commit). The code on `master` may have moved since; the links will not. Contract revision: [`162eb84`](https://github.com/gwho/animatable/blob/162eb84ce19952e1b65052f918cd2dd1d747b0b4/docs/specs/phase-2-course-contract.md).
>
> **Course map:** [HTML](../index.html#slice-12) · Previous: [Slice 11](../index.html#slice-11)

This tutorial is for **reading and deriving**: you find out why the engine in Neutral used to rev up faster when the simulator took bigger steps, solve the equation behind it exactly, and see the one-line fix that makes the answer the same at every frame rate. The lesson lets you explore and predict; the lab has you break the fix on purpose and rebuild it test-first. The central engineering question is: **why did the engine rev faster when the step was bigger, and what update gives the same answer at every step size?**

**Prerequisites:** [Slice 08](../index.html#slice-08) (the explicit Euler step and its stability limit), [Slice 09](../index.html#slice-09) (error, order of accuracy and the convergence test) and [Slice 11](../index.html#slice-11) (a quantity held constant within a step). New maths: the exponential solution of a first-order linear differential equation, and its exact update over one step. The [maths reference](../math/README.md) gains this slice's entries.

**Related:** issue [#80](https://github.com/gwho/animatable/issues/80) (the B10 bug record) and its fix [#81](https://github.com/gwho/animatable/pull/81). Glossary: First-Order Lag, Time Constant, Exact Discretisation, Step-Size Independence.

## Learning objectives

After this slice you can:

1. **Explain** why the explicit Euler factor $\Delta t/\tau$ makes a lag run ahead at a bigger step, and **quantify** it from the "before B10" record: +511.15 rpm at $t = 0.3$ s at 10 Hz.
2. **Hand-calculate** the exact factor $\alpha = 1 - e^{-\Delta t/\tau}$ and one step of the engine speed (to 6 significant figures), and compare it with Euler's.
3. **Predict** the engine speed at a shared instant for several step sizes, and **measure** the old update's order of accuracy from its errors (ratios near 2 when $\Delta t$ halves).
4. **Implement test-first** a `firstOrderLag(y, u, tau, dt)` function with a step-size-independence test, and **diagnose** a planted regression back to $\Delta t/\tau$: name its symptom and the tests that catch it.

**Fading** (contract R8.2), the starting stage of each objective: 1 fully worked (Example A); 2 partially worked (Example B); 3 independent prediction (lesson §1 and §3); 4 implement and debug (Example C, lab stages 2 and 3). Lab stage 4 is the transfer.

**Assessment map** (contract R12.2), as check.item: objective 1 → 1.1, 2.1, 3.1, 4.1; objective 2 → 1.2, 2.2, 3.2, 4.2; objective 3 → 1.4, 2.4, 3.4, 4.4; objective 4 → 1.3, 1.5, 2.3, 2.5, 3.3, 3.5, 4.3, 4.5. Item 6 of every check asks where the model stops being reliable. Checks 1 and 4 are in this tutorial, check 2 in the lesson (§5), check 3 in the lab (end of stage 3).

## Plan and time

| Increment | What you do | Arc steps | Ends with | Estimate |
| --- | --- | --- | --- | --- |
| 1 | Tutorial §1–§3: intuition, three worked examples, the maths | Understand, Calculate | Check 1 (tutorial, end of §3) | 20 min |
| 2 | Lesson: predict, then compare Euler with the exact update at any step | Predict, Verify | Check 2 (lesson §5) | 20 min |
| 3 | Lab stages 1–3: predict, break the fix, rebuild `firstOrderLag` test-first | Implement, Diagnose | Check 3 (lab, end of stage 3) | 15 min |
| 4 | Tutorial §4 and the limits; lab stage 4, the transfer | Transfer | Check 4 (end of this tutorial) | 15 min |
| | **Required track** | | | **70 min** |

Optional depth (L3), outside the budget: the series behind the error and the Phase 3 bridge, in closed `<details>` blocks in §3 and §4.

**Section map** (contract R5.1): objectives, prerequisites, intuition (§1), worked examples (§2), maths (§3), code walkthrough (§4), Why Not the Obvious Way?, Common Misconceptions and Model Assumptions and Limitations are here; prediction and check 2 are in the lesson; verification, check 3 and the transfer are in the lab; checks 1 and 4 are here.

## 1. Physical intuition

Put the ICE in **Neutral** and floor the throttle. Nothing holds the engine back except its own inertia and friction, so it spins up from idle (800 rpm) towards the free-rev ceiling (6,000 rpm). It does not jump there: it closes the gap quickly at first and then more and more slowly, because the push that drives it shrinks as the gap shrinks. That is a **first-order lag**: the rate of change is proportional to the distance still to go.

One number describes how fast: the **time constant** $\tau$. In this model $\tau$ = 0.15 s. After one $\tau$ the engine has covered about 63 % of the gap; after three, 95 %; it never quite arrives.

Now the bug. A simulator does not see a smooth curve; it takes steps of $\Delta t$ and asks "how far does the engine move in this step?". Before B10 the answer was "the gap times $\Delta t/\tau$". That is the speed of approach *at the start of the step*, held for the whole step: a straight line along the tangent. But the true curve bends away from that tangent, so the straight line overshoots it. A bigger step means a longer straight line and a bigger overshoot. At 10 Hz the engine reached 4,267 rpm after one step, when the real curve says 3,330: **the engine revved faster when the step was bigger**. Nothing physical changed; only the step did.

The cure is not a smaller step. For this equation we can solve the step exactly, whatever its length, as long as the target is held still during the step. The update then lands *on* the curve at every step end, at every frame rate.

## 2. Worked numeric examples

All three examples use the same run: Neutral, throttle 1, engine at idle at $t = 0$. Target $u$ = 6,000 rpm, start $n_0$ = 800 rpm, gap 5,200 rpm, $\tau$ = 0.15 s. Every number is reproduced by `node --test scripts/__tests__/slice-12-numbers.test.mjs`.

### Example A: three steps at 10 Hz, before and after B10 (fully worked)

$\Delta t$ = 0.1 s, so $\Delta t/\tau = 2/3$.

**Before B10 (Euler factor):** each step moves the engine $\alpha_E = \Delta t/\tau = 0.666667$ of the remaining gap.

| Step | $t$ (s) | Gap before (rpm) | Move $= \alpha_E \times$ gap (rpm) | $n$ (rpm) |
| --- | --- | --- | --- | --- |
| 1 | 0.1 | 5,200.00 | 3,466.67 | 4,266.67 |
| 2 | 0.2 | 1,733.33 | 1,155.56 | 5,422.22 |
| 3 | 0.3 | 577.78 | 385.19 | 5,807.41 |

**Exact (since B10):** each step moves $\alpha = 1 - e^{-2/3} = 0.486583$ of the gap: 3,330.23, 4,629.29 and 5,296.26 rpm.

**The curve itself:** $n(t) = u - (u - n_0)\,e^{-t/\tau}$ gives $n(0.3) = 6{,}000 - 5{,}200\,e^{-2}$ = **5,296.26 rpm**. The exact update is on it to round-off. Euler is **511.15 rpm ahead** at $t$ = 0.3 s: the "before B10" record says the same (5,807.41 rpm at 10 Hz).

### Example B: one step at 60 Hz (partially worked)

$\Delta t = 1/60$ s, so $\Delta t/\tau = 1/9 = 0.111111$.

1. Exact factor: $\alpha = 1 - e^{-1/9} = 1 - 0.894839$ = **0.105161**.
2. One step from idle: $n_1 = 800 + 0.105161 \times 5{,}200$ = **1,346.84 rpm**.
3. Euler's step: $n_1 = 800 + 0.111111 \times 5{,}200$ = ____ rpm.
4. The difference of the factors, $0.111111 - 0.105161$ = ____, is close to $\tfrac12(\Delta t/\tau)^2$ = ____.

<details><summary>Answers</summary>

- **Item 3:** 1,377.78 rpm, 30.94 rpm ahead of the exact step.
- **Item 4:** 0.005950; $\tfrac12 (1/9)^2$ = 0.006173. The next term of the series, $-\tfrac16 (1/9)^3 = -0.000229$, brings it to 0.005944: the factors differ, to first order, by half the square of $\Delta t/\tau$ (§3, L3).

</details>

### Example C: putting the bug back (implement and debug)

In a scratch copy, replace the exact factor with the old one ([`drivetrain.ts` L212 at `913173f`](https://github.com/gwho/animatable/blob/913173f21c209e802620af8ea210718bad0310ea/src/physics/drivetrain.ts#L212)):

```diff
-      const alpha = 1 - Math.exp(-dt / ICE_FREE_REV_TAU_S);
+      const alpha = Math.min(1, dt / ICE_FREE_REV_TAU_S);
```

**Symptom:** the free-rev curve depends on the step again. At 10 Hz the copy gives 4,266.67, 5,422.22 and 5,807.41 rpm, bit for bit the "before B10" fixture from `c952614`. **Which tests fail** (Vitest at `913173f`): 13 of 330. Ten are the dedicated B10 tests in `freeRevLag.test.ts`; two are the whole-state fingerprints in `params.test.ts`; one is the B2 characterisation in `directionInhibit.test.ts` that pins a B10 re-baseline. The lab (stage 2) has you reproduce this and say why the dedicated tests are the ones that explain the failure.

## 3. The maths

### Variable table

| Symbol | Meaning | SI unit | Code name |
| --- | --- | --- | --- |
| $n$ | Engine speed | rpm (1 rpm = $2\pi/60$ rad/s) | `state.engineRpm` |
| $n_0$, $n_1$ | Engine speed at the start and end of a step | rpm | `state.engineRpm` before and after |
| $u$ | Target speed: $n_{\text{idle}} + \text{throttle}\,(n_{\max} - n_{\text{idle}})$ | rpm | `target` |
| $\tau$ | Time constant | s | `ICE_FREE_REV_TAU_S` (0.15) |
| $\Delta t$ | Step length | s | `dt` |
| $\alpha$ | Fraction of the gap closed in one step | 1 | `alpha` |
| $t$ | Time since the throttle step | s | `store.getMutableState().timeS` |

Speeds are in rpm on both sides of every equation below, so the conversion to rad/s cancels.

### Equation 1: the first-order lag

**Engineering question:** how fast does the engine close the gap to its target?

$$\tau\,\frac{\mathrm{d}n}{\mathrm{d}t} = u - n$$

The rate is proportional to the gap, and $\tau$ sets the proportion. **Dimensional check:** s × rpm/s = rpm on the left; rpm on the right. **Label:** an **engineering assumption** about the engine (a real engine's spin-up depends on torque, inertia and friction that vary with speed); within the model it is the definition.

### Equation 2: its exact solution

**Engineering question:** where is the engine at time $t$ if the target is held at $u$?

$$n(t) = u - (u - n_0)\,e^{-t/\tau}$$

**Hand check:** at $t = 0$, $e^0 = 1$ and $n = n_0$. At $t = \tau$, $n = u - (u - n_0)/e$: 63.2 % of the gap covered ($1 - e^{-1} = 0.632121$), 4,087.03 rpm here. **Dimensional check:** $t/\tau$ is s/s, so the exponent is dimensionless, as it must be; $n$ is in rpm.

**Derivation (accessible):** write the gap as $g = u - n$. Because $u$ is constant, $\mathrm{d}g/\mathrm{d}t = -\mathrm{d}n/\mathrm{d}t = -g/\tau$. A quantity whose rate is a fixed negative fraction of itself decays exponentially: $g(t) = g_0\,e^{-t/\tau}$ (differentiate to check: $\mathrm{d}g/\mathrm{d}t = -g_0 e^{-t/\tau}/\tau = -g/\tau$). Then $n = u - g$. **Label:** an **exact identity** of Equation 1 with a constant target.

### Equation 3: the exact update over one step

**Engineering question:** what single step takes the engine from $n_0$ to where Equation 2 puts it after $\Delta t$?

$$n_1 = n_0 + \alpha\,(u - n_0), \qquad \alpha = 1 - e^{-\Delta t/\tau}$$

Set $t = \Delta t$ in Equation 2 and rearrange: $n_1 = u - (u - n_0)e^{-\Delta t/\tau} = n_0 + (1 - e^{-\Delta t/\tau})(u - n_0)$. **Label:** an **exact identity**, provided the target is held constant over the step (an **engineering assumption** about the input, called a zero-order hold). Because each step lands exactly on the curve, two steps of $\Delta t$ give the same result as one step of $2\Delta t$: $(1 - \alpha_{\Delta t})^2 = e^{-2\Delta t/\tau} = 1 - \alpha_{2\Delta t}$. That is **step-size independence**.

For $\Delta t > 0$, $0 < \alpha < 1$: the engine always moves towards the target and never reaches or passes it, at any step size. **Dimensional check:** $\alpha$ is dimensionless; $\alpha\,(u - n_0)$ is in rpm.

### Equation 4: the old Euler update, and its error

Before B10 the code used Slice 08's explicit Euler step on Equation 1: rate at the start of the step, held for the step:

$$n_1 = n_0 + \alpha_E\,(u - n_0), \qquad \alpha_E = \min\!\left(1, \frac{\Delta t}{\tau}\right)$$

**Label:** a **numerical approximation** of Equation 3, first order in $\Delta t$. Because $e^{-x} > 1 - x$ for every $x > 0$, $\alpha_E > \alpha$ at every step size: Euler always closes **more** of the gap than the truth, so the engine always runs **ahead**. The global error at a fixed time halves when $\Delta t$ halves. Measured at $t = 0.15$ s from the fixture: 111.49, 54.40, 26.88 and 13.36 rpm at 60, 120, 240 and 480 Hz; ratios 2.049, 2.024 and 2.012, tending to 2 (order 1). The `min(1, …)` clamp stopped the worst case: with $\Delta t \ge \tau$ the engine jumped straight to the target in one step.

<details><summary>L3 (optional): where the error comes from</summary>

The series $e^{-x} = 1 - x + \tfrac{x^2}{2} - \tfrac{x^3}{6} + \dots$ gives $\alpha = x - \tfrac{x^2}{2} + \tfrac{x^3}{6} - \dots$ with $x = \Delta t/\tau$. Euler keeps only the first term, so each step's factor is too big by $\tfrac{x^2}{2} + O(x^3)$: a local error of order $\Delta t^2$. Over a fixed time there are $T/\Delta t$ steps, so the errors add up to order $\Delta t$: first order, as measured. Without the clamp, Euler's per-step multiplier on the gap, $1 - \Delta t/\tau$, turns negative for $\Delta t > \tau$ (the engine overshoots the target and comes back) and falls below −1 for $\Delta t > 2\tau$ (each overshoot is bigger than the last: unstable). That is the stability limit of [Slice 08](../index.html#slice-08) with $\lambda = 1/\tau$: $\Delta t < 2\tau$ = 0.3 s. The exact multiplier $e^{-\Delta t/\tau}$ is between 0 and 1 for every $\Delta t > 0$.
</details>

### Check 1 (end of increment 1)

1. *Physical meaning.* What does $\tau$ = 0.15 s tell you about the engine, in one sentence?
2. *Hand calculation.* At 30 Hz, compute $\alpha$ and the engine speed after the first step from idle at full throttle (to 6 significant figures).
3. *Read the code.* In [`drivetrain.ts` L208–213 at `913173f`](https://github.com/gwho/animatable/blob/913173f21c209e802620af8ea210718bad0310ea/src/physics/drivetrain.ts#L208-L213), which line would you change to make the engine target 4,000 rpm at full throttle, and which to make it respond twice as fast?
4. *Predict.* Before B10, was the 10 Hz engine ahead of or behind the 60 Hz engine at $t$ = 0.3 s? By roughly how much?
5. *Spot the bug.* A colleague writes `const alpha = Math.exp(-dt / ICE_FREE_REV_TAU_S);`. What does the engine do at 60 Hz?
6. *Where it stops being reliable.* Equation 3 is exact "for a target held over the step". Name a situation in the workbench where that is not true.

<details><summary>Answers</summary>

1. After 0.15 s at a fixed throttle the engine has covered 63.2 % of the gap to its target speed (it is the time scale of its spin-up).
2. $\alpha = 1 - e^{-(1/30)/0.15} = 1 - e^{-2/9}$ = 0.199263; $n_1 = 800 + 0.199263 \times 5{,}200$ = 1,836.17 rpm (before B10: $\alpha_E$ = 0.222222, 1,955.56 rpm).
3. The target is computed at L208 from `ICE_FREE_REV_MAX_RPM`, so change the target by editing that constant's definition (L48: 6,000 → 4,000), not L208. Responding twice as fast means halving `ICE_FREE_REV_TAU_S` (defined at L47), which L212 reads; L212 itself stays as it is. Both answers lead outside L208–213: the lines that use a constant are not where it is set.
4. Ahead: 5,807.41 rpm at 10 Hz against 5,375.89 rpm at 60 Hz, about 430 rpm. Both are ahead of the true 5,296.26 rpm.
5. That is $1 - \alpha$, the fraction *left*, not the fraction closed: at 60 Hz it closes 89.5 % of the gap in one step (5,453.16 rpm after the first step), so the engine reaches the target almost instantly, and faster still at higher frame rates.
6. In this store the throttle changes only between steps, so it holds. It fails where the target itself moves continuously, for example if the target followed a ramp or another lagging quantity: then a zero-order hold is an approximation of order $\Delta t$ again (see Model Assumptions and Limitations).

</details>

## 4. Code walkthrough

The whole fix is one line. Here is the Neutral branch of the drivetrain step at the pinned commit, [`drivetrain.ts` L205–214 at `913173f`](https://github.com/gwho/animatable/blob/913173f21c209e802620af8ea210718bad0310ea/src/physics/drivetrain.ts#L205-L214):

```ts
if (state.isStalled) {
  state.engineRpm = 0;
} else {
  const target = ICE_IDLE_RPM + throttle * (ICE_FREE_REV_MAX_RPM - ICE_IDLE_RPM);
  // Exact first-order lag for a target held over the step (B10, #80):
  // τ·dn/dt = u − n gives n₁ = n₀ + (1 − e^(−dt/τ))·(u − n₀) for any dt.
  // For dt > 0, 0 < α < 1: the engine moves towards u and never passes it.
  const alpha = 1 - Math.exp(-dt / ICE_FREE_REV_TAU_S);
  state.engineRpm = lerp(state.engineRpm, target, alpha);
}
```

Line by line:

- **L205–206:** a stalled engine stays at 0 rpm; the lag applies only to a running engine.
- **L208:** the target $u$. Throttle 0 gives idle (800 rpm), throttle 1 the ceiling (6,000 rpm), linear in between. It is read once per step, which is exactly the zero-order hold Equation 3 needs.
- **L212:** the exact factor. `Math.exp(-dt / ICE_FREE_REV_TAU_S)` is $e^{-\Delta t/\tau}$, the fraction of the gap left after the step; one minus it is the fraction closed.
- **L213:** [`lerp(a, b, t) = a + (b − a)·t`](https://github.com/gwho/animatable/blob/913173f21c209e802620af8ea210718bad0310ea/src/physics/math.ts#L20-L22), so this is $n_1 = n_0 + \alpha(u - n_0)$ term for term.

Before B10 the same branch read ([`drivetrain.ts` L208–210 at `c952614`](https://github.com/gwho/animatable/blob/c9526142f84e7a391607fb07f62a604372f23a1a/src/physics/drivetrain.ts#L208-L210)):

```ts
const target = ICE_IDLE_RPM + throttle * (ICE_FREE_REV_MAX_RPM - ICE_IDLE_RPM);
const alpha = Math.min(1, dt / ICE_FREE_REV_TAU_S);
state.engineRpm = lerp(state.engineRpm, target, alpha);
```

### How the fix is tested: step-size independence

The B10 tests in [`freeRevLag.test.ts`](https://github.com/gwho/animatable/blob/913173f21c209e802620af8ea210718bad0310ea/src/physics/__tests__/freeRevLag.test.ts) do not compare against a stored "golden" trace. They compare the store with Equation 2 at every step end, at 30, 45, 60 and 120 Hz, and they check the property that makes the fix right: **two steps of $\Delta t$ equal one step of $2\Delta t$**. That is a **step-size-independence test**: run the same physics at different step sizes and compare at instants they share. For an exact update the answers agree to round-off (the tests allow 1e-9 rpm; the measured differences are below 1e-11 rpm). For Euler they disagree by an amount that halves with the step, which is how the bug shows itself.

This pattern is worth keeping for any update that claims to be exact: it needs no reference data, only the claim itself.

### What still uses Euler

The clutch temperature, [`updateClutchTemperature`, `drivetrain.ts` L332–340 at `913173f`](https://github.com/gwho/animatable/blob/913173f21c209e802620af8ea210718bad0310ea/src/physics/drivetrain.ts#L332-L340), is also a first-order lag (cooling towards ambient with $\tau$ = 30 s), and it still uses an Euler step, by decision (the B10 scope note in L335–337). With $\Delta t = 1/60$ s, $\Delta t/\tau$ = 0.000556 and the two factors differ by 1.54e-7: far below anything the clutch model can claim. Heating and cooling act together there, so the exact form would also need the heating input held over the step. Being exact where it matters and approximate where the error is negligible is an engineering choice; the course states it instead of hiding it.

<details><summary>L3 (optional): the Phase 3 bridge, exact discretisation of a linear system</summary>

Equation 3 is the scalar case of a general result. A linear system $\dot{\mathbf{x}} = \mathbf{A}\mathbf{x} + \mathbf{B}\mathbf{u}$ with the input held over the step (zero-order hold) has the exact update $\mathbf{x}_{k+1} = e^{\mathbf{A}\Delta t}\mathbf{x}_k + \mathbf{A}^{-1}(e^{\mathbf{A}\Delta t} - \mathbf{I})\mathbf{B}\mathbf{u}_k$. With $\mathbf{A} = -1/\tau$ and $\mathbf{B} = 1/\tau$ it is $n_1 = e^{-\Delta t/\tau}n_0 + (1 - e^{-\Delta t/\tau})u$, Equation 3. Phase 3 uses the matrix form for the motor's current loops and for state estimators, where the step size is fixed by a controller and the time constants can be shorter than it. **Concepts prepared:** the matrix exponential, zero-order hold. **Maths carried forward:** exponential decay, the series of $e^x$. **Interface:** an update that takes $\Delta t$ and is exact for held inputs. **Motivating limitation:** an Euler controller model goes unstable when $\Delta t > 2\tau$. **The experiment that shows it:** the lesson's "remove the clamp" switch at $\Delta t$ = 0.4 s.
</details>

## Why Not the Obvious Way?

| Obvious approach | What goes wrong | What the code does instead |
| --- | --- | --- |
| Use Euler and take smaller steps | The error only halves when the step halves (order 1), and the store's step is set by the frame rate, not by the lag; at 10 Hz the engine is still 511 rpm ahead at 0.3 s | Solve the step exactly: $\alpha = 1 - e^{-\Delta t/\tau}$ is right at any step |
| Keep `min(1, dt/τ)`: the clamp prevents overshoot | It prevents overshoot but not the run-ahead: below $\Delta t = \tau$ the clamp never acts, and above it the engine jumps to the target in one step (infinitely fast) | The exact factor is always between 0 and 1, so no clamp is needed |
| Sub-step the lag internally (many small Euler steps per frame) | Costs a loop per frame and still leaves an O(sub-step) error; it treats the symptom | One `Math.exp` per step, error at round-off |
| Fit a correction factor to match 60 Hz | It is right at one frame rate only, and it hides the dependence on $\Delta t$ the tests should expose | An update whose step-size independence is a tested property |

## Common Misconceptions

- **"The exact update is more accurate because it uses a smaller error tolerance."** No tolerance is involved: for a held target it *is* the solution, at any step size. Its only error is floating-point round-off.
- **"Euler is wrong, so the engine model is wrong."** The model (Equation 1) did not change in B10; only how a step solves it did. The fixture and today's store run the same equation.
- **"A bigger step should make the engine slower, because it is updated less often."** The opposite: Euler extends the start-of-step rate over the whole step, and that rate is the fastest the step ever sees.
- **"After $3\tau$ the engine has arrived."** It has covered 95.0 % of the gap; the exponential never reaches the target in finite time, and neither does the exact update.
- **"The fix makes the whole store step-size independent."** Only this lag. The vehicle's speed and distance still use explicit Euler and the trapezoid (Slice 08), which are first-order; the events of Slice 11 are located exactly within that scheme.

## Model Assumptions and Limitations

- **Valid operating range:** a running engine in Neutral or Park, throttle 0 to 1, so $u$ between 800 and 6,000 rpm; any $\Delta t > 0$ (the store's steps are at most 0.1 s, `MAX_STEP_DT`).
- **Sign conventions:** $n$ and $u$ are non-negative engine speeds in rpm; the gap $u - n$ is positive while revving up and negative while the engine decays after the throttle is closed. Equation 3 handles both signs: with $u < n$ the same $\alpha$ moves the engine down towards $u$ (checked by the test "closing the throttle decays back towards idle").
- **Boundary conditions:** at $t = 0$ the engine starts where the previous step left it (idle in the examples). A stalled engine stays at 0 rpm.
- **Numerical stability:** the exact update is stable at every step size ($0 < e^{-\Delta t/\tau} < 1$). Euler without its clamp oscillates for $\Delta t > \tau$ and diverges for $\Delta t > 2\tau$ = 0.3 s (lesson §2 shows it).
- **Where it stops being reliable:** Equation 3 is exact only while the target is held over the step (zero-order hold, an **engineering assumption** that is true in this store because the throttle changes only between steps). If the target moved within the step, for example a throttle ramp computed inside the physics, the update would again carry an error of order $\Delta t$. **Demonstration** (reproduced in the numbers test): a target that ramps from 800 to 6,000 rpm over 0.3 s, held at its start-of-step value, gives 2,919.84 rpm at 0.3 s at 10 Hz and 3,624.66 rpm at 60 Hz, against 3,751.87 rpm for the ramp solved continuously. The error is back (−832.03 and −127.21 rpm: the held target lags the ramp, so the engine falls behind), and it halves with the step (−63.03 rpm at 120 Hz, −31.37 rpm at 240 Hz): first order again.
- **Fidelity:** a single time constant for the whole rev range is a simplification. A real engine's spin-up depends on its torque curve and inertia; no measurement of this engine's free-rev response exists, so the model makes no claim to match one (contract R14.2).

## Check 4 (end of increment 4): check yourself

1. *Physical meaning.* Why does a first-order lag never reach its target, and why is that not a problem for the workbench?
2. *Hand calculation.* With the exact update, what is the engine speed after two steps of 0.05 s from idle at full throttle? Show that it equals one step of 0.1 s.
3. *Read the code.* Why can [`updateClutchTemperature`](https://github.com/gwho/animatable/blob/913173f21c209e802620af8ea210718bad0310ea/src/physics/drivetrain.ts#L332-L340) keep its Euler step without hurting the course's numbers?
4. *Predict.* If $\tau$ were 0.05 s (a lighter flywheel), how far ahead would the old Euler update have been at $t$ = 0.1 s at 20 Hz? (Use Example A's method.)
5. *Spot the bug.* A test asserts `expect(rpmAt60Hz).toBe(rpmAt120Hz)` at $t$ = 0.3 s. Why can it fail even with the exact update, and what should it assert instead?
6. *Where it stops being reliable.* Name the assumption that makes Equation 3 exact, and one change to the store that would break it.

<details><summary>Answers</summary>

1. The gap shrinks by a fixed fraction every instant, so it decays exponentially and is never zero in finite time. After $3\tau$ = 0.45 s only 5 % of the gap is left (5,741.11 rpm), below the resolution anyone reads off a rev counter.
2. $\alpha_{0.05} = 1 - e^{-1/3}$ = 0.283469. Step 1: $800 + 0.283469 \times 5{,}200$ = 2,274.04 rpm. Step 2: gap 3,725.96 rpm, $n_2 = 2{,}274.04 + 0.283469 \times 3{,}725.96$ = 3,330.23 rpm, the same as one step of 0.1 s ($800 + 0.486583 \times 5{,}200$), because $(1 - 0.283469)^2 = e^{-2/3}$.
3. Its time constant is 30 s, so at the store's step sizes $\Delta t/\tau \le 0.0033$ and the factor's error, about $\tfrac12(\Delta t/\tau)^2$, is at most 5.6e-6 of the gap per step; the course quotes no clutch temperature that fine.
4. $\Delta t/\tau = 1$, so the clamped Euler factor is 1: the engine jumps to 6,000 rpm on the first step, while the true $n(0.1) = 6{,}000 - 5{,}200\,e^{-2}$ = 5,296.26 rpm: 703.74 rpm ahead after two steps (it is at 6,000 from the first step on).
5. Two different chains of floating-point operations rarely give the same bits: 120 Hz reaches $t$ = 0.3 s in 36 steps, 60 Hz in 18. The measured difference is 1.8e-12 rpm. Assert agreement within a justified tolerance (the B10 tests use 1e-9 rpm, a thousand times above the round-off), not exact equality.
6. The zero-order hold: the target is constant over the step. It would break if the target were computed from a quantity that changes within the step, for example a throttle that ramps inside `stepIceDrivetrain` or a target that follows another lag.

</details>
