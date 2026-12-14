# Lab 08: Stepping Time Forward: from F = ma to Code

> **Pinned commit:** [`08ddbee`](https://github.com/gwho/animatable/tree/08ddbee786ccf4f3c7fb1e9aa74ca26440450fca). Line numbers below refer to it. Builds on: no feature PR (the integrator has been on `master` since Phase 1; its wording was corrected in D1, #42).
>
> **Purpose:** build and verify. **Runner:** Vitest for `src/**/__tests__/**/*.test.ts` (your scratch test in stage 3); `node --test` for the course-number script.
>
> **Start clean:** `git status --short src` must print nothing. **Rule:** nothing you change here gets committed. When done: `git checkout -- src && git clean -n src`, then delete the scratch files it lists.
>
> **Course map:** [HTML](../index.html#slice-08) · [Tutorial](../tutorials/08-stepping-time-forward.md) · [Lesson](../lessons/0008-stepping-time-forward.html)

About 35 minutes: stages 1–3 are increment 3 (20 min), stage 4 is increment 4 (15 min) with the tutorial's check yourself.

The variables are the same as in the tutorial and lesson:

| Symbol | Meaning | SI unit | Code name |
| --- | --- | --- | --- |
| $\Delta t$ | Length of one step | s | `dt` (`FIXED_DT` = 1/60 s) |
| $n$ | Step number (0, 1, 2, …) | — | `stepCount` |
| $t_n$ | Time at the start of step $n$, $t_n = n\,\Delta t$ | s | `timeS` |
| $m$ | Vehicle mass | kg | `VEHICLE_PARAMS.massKg` |
| $F_n$ | Net longitudinal force at the start of step $n$ | N | `forces.netN` |
| $a_n$ | Acceleration at the start of step $n$, $a_n = F_n/m$ | m/s² | `accelerationMps2` |
| $v_n$, $v_{n+1}$ | Velocity at the start and end of the step (positive forward) | m/s | `velocityMps`; `v0`, `v1` inside the function |
| $x_n$, $x_{n+1}$ | Distance travelled at the start and end of the step | m | `distanceM` |

## Stage 1: Prediction (fully worked)

**Input.** A stationary car with the brakes released, selector in N, on a 10 % uphill grade, at rest. No drive force. One step of $\Delta t = 1/60$ s.

**Write down first:** the sign and size of $a_0$, then $v_1$ and $x_1$.

<details>
<summary>Worked answer</summary>

1. **Forces at $v = 0$** (`computeLongitudinalForces`, L55–89). Grade angle $\theta = \arctan(0.10) = 0.09967$ rad. Grade force $= -m g \sin\theta = -1{,}650 \times 9.81 \times 0.099504 = -1{,}610.62$ N (negative: down the slope, backwards). The rolling limit is $C_{rr} m g \cos\theta = 193.27$ N. At rest, rolling resistance acts as static friction against the impending motion, so it pushes **forwards** by its full limit (L76–78). Drag is 0.
2. **Acceleration.** Net $= -1{,}610.62 + 193.27 = -1{,}417.34$ N, so $a_0 = -1{,}417.34 / 1{,}650 = -0.858996$ m/s². Friction cannot hold the car; it rolls back.
3. **Velocity.** $v_1 = 0 + (-0.858996)(1/60) = -0.0143166$ m/s.
4. **Distance.** $x_1 = 0 + \tfrac12(0 - 0.0143166)(1/60) = -0.000119305$ m. Negative: the car moved backwards.
5. **Check the signs.** Positive is forward (tutorial, "Model Assumptions and Limitations"), so a car rolling back has negative $v$ and $x$. The Zero-Speed Clamp does not stop it, because $v_0 = 0$ has no sign to reverse.

**Confirm:** `node --test --test-name-pattern="Stage 1" scripts/__tests__/slice-08-numbers.test.mjs` runs these numbers against the production functions. T0's oracle `correctness: at rest on a 10 % grade the car rolls back at a = −g(sin θ − C_rr cos θ) = −0.858996 m/s²` checks the same acceleration.

</details>

## Stage 2: Diagnose (sabotage)

Apply this one-line change to `src/physics/vehicleDynamics.ts` (do not commit it):

```diff
-  state.distanceM = finiteOr(state.distanceM + 0.5 * (v0 + v1) * step, 0);
+  state.distanceM = finiteOr(state.distanceM + v1 * step, 0);
```

**Predict first:** which of Examples A and B in the tutorial change, and by how much in Example A after 5 steps? Which tests fail?

Then run `npx vitest run`.

**Symptom:** every accelerating run covers more distance than before; Example A gives 30 m instead of 25 m after 5 s.

**Failing tests (reproduced at 08ddbee):** 4 of 89.

- `oracles.test.ts` › `correctness: constant 2 m/s² for 5 s from rest covers x = ½at² = 25 m`
- `oracles.test.ts` › `correctness: coast-down from 30 m/s stops at x = (m/2k)·ln(1 + k·v₀²/(C_rr·m·g)) ≈ 2,174.04 m`
- `baselines.test.ts` › `characterisation: quarter-mile (400 m) elapsed time and trap speed`
- `baselines.test.ts` › `characterisation: EV speed envelope with field weakening off, after 20 s (expected to change in B3)`

On a later `master` the total grows as fixes add tests, and B3 (#57) renames the last one to `… after 20 s (re-baselined in B3)`; the same four tests fail (checked with B1 #56 and B3 #57 merged in: 4 of 139).

<details>
<summary>Answer</summary>

**Root cause, L123:** the distance now uses the end-of-step speed for the whole step ("semi-implicit Euler"), so each accelerating step over-counts by $\tfrac12 a\,\Delta t^2$. In Example A that is $\tfrac12 \times 2 \times 1^2 = 1$ m per step: 5 m over 5 steps, so 30 m. Velocity is untouched, so Example B's speeds are unchanged; its distances grow.

**What the failures teach.** The two `correctness:` tests are analytic oracles: they prove the model is wrong. The two `characterisation:` tests only say the output moved; on their own they could not tell you whether the old or the new number is right (contract R15.3).

Revert with `git checkout -- src/physics/vehicleDynamics.ts`.

</details>

## Stage 3: Reconstruct (TDD, red first)

- **Problem:** write your own `eulerStep(state, a, dt)` that advances a `{ velocityMps, distanceM }` state by one step, and prove it equals the production `integrateLongitudinal` on the tutorial's examples.
- **Starting interface:** create the scratch file `src/physics/__tests__/lab08-euler.test.ts` (Vitest collects it; do not commit it) with this content:

```ts
import { describe, expect, it } from 'vitest';
import { computeLongitudinalForces, integrateLongitudinal, type LongitudinalState } from '../index';

// Your step function. Start from this stub; it is wrong on purpose (red first).
// The underscores keep `npm run typecheck` quiet about the unused stub parameters;
// drop them when you use the parameters.
function eulerStep(state: LongitudinalState, _accelerationMps2: number, _dt: number): LongitudinalState {
  return state;
}

describe('lab 08: eulerStep', () => {
  it('Example A: three hand-traced steps at 2 m/s², Δt = 1 s', () => {
    const s = { velocityMps: 0, distanceM: 0 };
    const expected = [[2, 1], [4, 4], [6, 9]];
    for (const [v, x] of expected) {
      eulerStep(s, 2, 1);
      expect([s.velocityMps, s.distanceM]).toEqual([v, x]);
    }
  });

  it('Example B: three EV launch steps equal integrateLongitudinal bit for bit', () => {
    const mine = { velocityMps: 0, distanceM: 0 };
    const real = { velocityMps: 0, distanceM: 0 };
    for (let i = 0; i < 3; i += 1) {
      const a = computeLongitudinalForces(3420, mine.velocityMps, 0).accelerationMps2;
      eulerStep(mine, a, 1 / 60);
      integrateLongitudinal(real, a, 1 / 60);
      expect(Object.is(mine.velocityMps, real.velocityMps)).toBe(true);
      expect(Object.is(mine.distanceM, real.distanceM)).toBe(true);
    }
  });

  it('a coasting car that would overshoot zero stops exactly at 0', () => {
    const s = eulerStep({ velocityMps: 0.01, distanceM: 0 }, -1, 1 / 60);
    expect(s.velocityMps).toBe(0);
    expect(s.distanceM).toBeCloseTo(0.5 * 0.01 * (1 / 60), 15);
  });
});
```

- **Expected inputs and outputs:**

  | Input ($v_n$, $x_n$, $a$, $\Delta t$) | Output ($v_{n+1}$, $x_{n+1}$) | Why |
  | --- | --- | --- |
  | 0, 0, 2, 1 | 2, 1 | Example A, step 1 |
  | 4, 4, 2, 1 | 6, 9 | Example A, step 3 |
  | 0, 0, 6.35955273, 1/60 | 0.105992545, 0.000883271212 | Example B, step 1 (3,420 N·m at the wheels is the EV at full throttle) |
  | 0.01, 0, −1, 1/60 | 0, 0.0000833333 | Would reverse in one step: stops at exactly 0, covering only the area down to zero |

- **First failing test:** run `npx vitest run src/physics/__tests__/lab08-euler.test.ts`. All 3 tests fail (reproduced): the stub returns the state unchanged, so Example A still reads `[0, 0]` where `[2, 1]` is expected. Keep it red until you have read the hints you need.

<details>
<summary>Hint 1: the order of the two lines</summary>

You need $v_{n+1}$ before you can compute the distance (it is in the trapezoid), but you also need $v_n$. Keep the old speed in a local variable before you overwrite anything.

</details>

<details>
<summary>Hint 2: why "bit for bit" can fail</summary>

Floating-point addition is not associative. `x + 0.5 * (v0 + v1) * dt` and `x + 0.5 * v0 * dt + 0.5 * v1 * dt` are equal in exact arithmetic but round differently, and often differ in the last bit. (Multiplying or dividing by 2 is exact in binary, so `(v0 + v1) * dt / 2` would not change anything.) Write the trapezoid in the same order as L123 to pass the Example B test.

</details>

<details>
<summary>Hint 3: the stop</summary>

If the speed has a sign at the start and the new speed has a different sign, the car would roll back within one step; set the new speed to 0 first, then compute the distance with that 0.

</details>

<details>
<summary>Reference solution</summary>

```ts
function eulerStep(state: LongitudinalState, accelerationMps2: number, dt: number): LongitudinalState {
  const v0 = state.velocityMps;
  let v1 = v0 + accelerationMps2 * dt;
  if (v0 !== 0 && Math.sign(v1) !== Math.sign(v0)) v1 = 0; // stop, don't reverse
  state.distanceM = state.distanceM + 0.5 * (v0 + v1) * dt;
  state.velocityMps = v1;
  return state;
}
```

With it, all 3 tests pass (reproduced at 08ddbee).

</details>

**Compare with the merged implementation:** [`integrateLongitudinal`, L110–126 at 08ddbee](https://github.com/gwho/animatable/blob/08ddbee786ccf4f3c7fb1e9aa74ca26440450fca/src/physics/vehicleDynamics.ts#L110-L126). Three differences, all defensive:

1. `finiteOr` on the speed, the acceleration, the step and the result (L115–117, L123): a NaN from anywhere upstream becomes 0 instead of spreading to every later step.
2. `Math.max(0, …)` on `dt` (L116): a negative step is treated as no step.
3. `signWithDeadband` instead of `Math.sign` (L119–121): speeds within a tiny band around zero count as zero, so float noise near rest cannot flip the sign every step.

None of them changes a single bit on the three examples, which is why your tests pass. Write one more test that tells your version and the merged one apart (try `NaN` as the acceleration from 5 m/s with $\Delta t$ = 0.1 s), and watch it fail.

<details>
<summary>What the NaN test shows</summary>

The reference solution turns `NaN` into a stop: `Math.sign(NaN)` is `NaN`, which differs from the old sign, so it returns $v = 0$, $x = 0.25$ m. The merged code treats the bad acceleration as 0 and coasts on: $v = 5$ m/s, $x = 0.5$ m. Neither is "physics"; the merged choice is documented and tested (Slice 01's NaN guards), yours is an accident.

</details>

Keep the scratch file: Stage 4 adds to it, and the Clean up section removes it.

## Stage 4: Transfer (financial modelling)

A savings account holds $B_0$ = 1,000 and earns interest at $r$ = 5 % per year. The *rate of change* of the balance is proportional to the balance itself:

$$\frac{\mathrm{d}B}{\mathrm{d}t} = r\,B$$

Units: (currency/year) = (1/year)(currency) ✓. This is the same structure as the car: a state ($B$ instead of $v$), a rate that depends on the state ($rB$ instead of $F(v)/m$), and a step. A bank that credits interest monthly is doing exactly one explicit Euler step per month:

$$B_{n+1} = B_n + r\,B_n\,\Delta t, \qquad \Delta t = \tfrac{1}{12}\ \text{year}$$

1. **Hand-calculate** the first two monthly balances.
2. **Predict** whether 12 monthly steps give more or less than continuous growth, $B(1) = 1{,}000\,e^{0.05}$, and roughly how the gap changes with daily steps (365 a year).
3. **Implement** `stepBalance(balance, rate, dt)` in your scratch test file with the same shape as `eulerStep` (one rate, evaluated at the start of the step), and run it for 12 and 365 steps.
4. **Explain** why the gap closes in proportion to $\Delta t$, using the tutorial's coast-down table.

<details>
<summary>Answer</summary>

1. $B_1 = 1{,}000 + 0.05 \times 1{,}000 / 12 = 1{,}004.166667$; $B_2 = 1{,}004.166667 \times (1 + 0.05/12) = 1{,}008.350694$.
2. **Less.** Each step uses the start-of-month balance, the smallest balance in that month, so it under-counts the interest earned on interest within the month; the same reason the coast-down falls short. The exact value is $1{,}000\,e^{0.05} = 1{,}051.271096$ (**exact identity** for the continuous model).
3. Monthly: $1{,}051.161898$, short by $0.109198$. Daily: $1{,}051.267496$, short by $0.003600$.
4. The step shrank by $365/12 = 30.4$ times and the gap by $0.109198/0.003600 = 30.3$ times: **first order**, like the car. (**Engineering assumption** worth naming: "continuous" interest is itself a model; for a monthly-crediting bank the Euler step *is* the contract, not an approximation of it.)

Reproduced by: *Slice 08: transfer* in `scripts/__tests__/slice-08-numbers.test.mjs`.

</details>

**Where else this shape appears:** stock on hand updated per day from a demand rate (inventory), a queue length updated per tick from arrival and service rates (data processing). In each, ask the slice's question: what is frozen during the step, and how fast does the rate change within it?

## Clean up

```sh
git checkout -- src
git clean -n src   # lists your scratch files; delete them, e.g. rm src/physics/__tests__/lab08-euler.test.ts
git status --short src   # must print nothing
```
