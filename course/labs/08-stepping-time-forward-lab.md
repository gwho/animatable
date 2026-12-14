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

**Input.** A parked car with the brakes released, selector in N, on a 10 % uphill grade, at rest. No drive force. One step of $\Delta t = 1/60$ s.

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

<details>
<summary>Answer</summary>

**Root cause, L123:** the distance now uses the end-of-step speed for the whole step ("semi-implicit Euler"), so each accelerating step over-counts by $\tfrac12 a\,\Delta t^2$. In Example A that is $\tfrac12 \times 2 \times 1^2 = 1$ m per step: 5 m over 5 steps, so 30 m. Velocity is untouched, so Example B's speeds are unchanged; its distances grow.

**What the failures teach.** The two `correctness:` tests are analytic oracles: they prove the model is wrong. The two `characterisation:` tests only say the output moved; on their own they could not tell you whether the old or the new number is right (contract R15.3).

Revert with `git checkout -- src/physics/vehicleDynamics.ts`.

</details>
