# Lab 11: Cliffs, Shifts and Events

> **Pinned commit:** [`a5e4bad`](https://github.com/gwho/animatable/tree/a5e4badf458a8ea75f1037fadca2c451d28edf63). Line numbers below refer to it. Builds on: B3's Filippov step at the torque cliffs ([#57](https://github.com/gwho/animatable/pull/57), merged at `177dbfb`, [ADR 0008](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/docs/adr/0008-filippov-step-at-torque-cliffs.md)) and B9's shift events ([#83](https://github.com/gwho/animatable/pull/83), merged at `b958530`).
>
> **Purpose:** build and verify. **Runner:** Vitest for `src/**/__tests__/**/*.test.ts` (your scratch test in stage 3); `node --test` for the course-number script.
>
> **Start clean:** `git status --short src` must print nothing. **Rule:** nothing you change here gets committed. When done: `git checkout -- src && git clean -n src`, then delete the scratch files it lists.
>
> **Course map:** [HTML](../index.html#slice-11) · [Tutorial](../tutorials/11-cliffs-shifts-and-events.md) · [Lesson](../lessons/0011-cliffs-shifts-and-events.html)

About 35 minutes: stages 1–3 are increment 3 (20 min) and end with check 3; stage 4 is increment 4 (15 min), followed by the tutorial's check 4.

The variables are the same as in the tutorial and lesson:

| Symbol | Meaning | SI unit | Code name |
| --- | --- | --- | --- |
| $v$ | Speed of the car, signed (forward positive) | m/s | `velocityMps` |
| $v_b$ | Cliff speed, signed in the rule: $\pm$16.755161 m/s | m/s | `boundary.speedMps`, `vb` |
| $s$ | Outward direction at the cliff, $\operatorname{sign}(v_b)$ | 1 | `s` in `classifyBoundary` |
| $h$ | Length of the step | s | `step`, `dt` |
| $v_0$, $a_0$ | Speed and acceleration at the start of the step | m/s, m/s² | `v0`, `a0` |
| $t_c$ | Time from the step's start to the crossing, in the scheme | s | `tc`, `crossingTimeS` |
| $t^*$ | Time of the crossing in the continuous model | s | none (closed form) |
| $f_{in}$, $f_{out}$ | One-sided accelerations at $v_b$: inside torque, outside torque | m/s² | `fIn`, `fOut` |
| $F_{road}$ | Road load: aero + grade + rolling, signed | N | `roadLoadN(…)` |
| $F_{eq}$ | Tractive force that holds $v_b$: $-F_{road}(v_b)$ | N | `eqN` in `writeHeldForces` |
| $\tau_{eq}$ | Equilibrium Torque at the motor | N·m | `ev.motorTorqueNm` with `ev.isBoundaryHeld` |
| $\Delta x_1$, $\Delta x_2$ | Distance in the sub-intervals before and after the crossing | m | `dx1`, `dx2` |

**Sign convention:** forward is positive for $v$, every force and every acceleration; at $-v_b$ every comparison is mirrored through $s = -1$.

## Stage 1: Prediction (fully worked, then your turn)

**(a) The crossing step at 60 Hz (worked).** This is the tutorial's Example B. From rest at full throttle, field weakening off, the EV's speed first passes $v_b$ in **step 159**, which starts at $t_0$ = 2.633333 s with $v_0$ = 16.688769 m/s and $a_0$ = 6.292971 m/s². The Euler line would end at 16.793651 m/s, past $v_b$, so the step is split at $t_c = (16.755161 - 16.688769)/6.292971$ = **10.5502 ms**. Both sides push onto $v_b$, so the car slides for the remaining 6.1164 ms. The scheme's crossing is at $t_0 + t_c$ = 2.6438836 s.

**(b) Twice the step (your turn).** Repeat at 30 Hz. Before you calculate, predict: does the crossing step start at a different time? Is $t_c$ longer, shorter or the same? The 30 Hz crossing step starts at $v_0$ = 16.689317 m/s with $a_0$ = 6.292966 m/s².

<details>
<summary>Answer</summary>

It is **step 80**, and it starts at **2.633333 s**, the same instant as 60 Hz step 159 (79/30 = 158/60). But the 30 Hz run got there a little faster: its $v_0$ is 0.55 mm/s higher, because a longer Euler step holds the full force for longer while drag grows. So $t_c = (16.755161 - 16.689317)/6.292966$ = **10.4631 ms**, slightly shorter, and the scheme's crossing is at 2.6437964 s: 175.1 µs before the continuous model's $t^*$ = 2.6439715 s, twice the 60 Hz error. Same instant, different speed: the step changes where the scheme *is*, and locating the crossing exactly within the scheme cannot undo that.

**Confirm:** `node --test --test-name-pattern="lab stage 1" scripts/__tests__/slice-11-numbers.test.mjs`.

</details>

## Stage 2: Diagnose (two sabotages)

The two experiments below answer one question: **what brings the chatter back?** Do them one at a time, and revert between them.

### Sabotage S1: book the crossing at the step's end

Apply this one-line change to `src/physics/vehicleDynamics.ts` L362 (do not commit it):

```diff
-  const tc = clamp((vb - v0) / a0, 0, step);
+  const tc = step;
```

**Predict first:** does the EV still hold $v_b$ at 30, 60 and 120 Hz, or does it chatter? Does the energy ledger still close? Does the whole-state fingerprint (`params.test.ts`) fail? Then run `npx vitest run`, and revert with `git checkout -- src/physics/vehicleDynamics.ts`.

**Failing tests (reproduced at a5e4bad with `npx vitest run`, by hand: the count is not in the number tests):** 13 of 330:

- `torqueCliff.test.ts` (9): the crossing step ending exactly on $v_b$; the transversal crossings at throttle 0.02 and in R on a 15 % grade; the work over the sub-intervals equalling $\Delta KE$ in crossing steps; the readouts of a transversal step; the convergence ratios of scenarios S1, S4 and S10; and the integrator's own work report over 60 s (the test titled "work–energy ledger closes over 60 s": despite its name it sums `integrateLongitudinalWithBoundary`'s `tractiveWorkJ + roadWorkJ`, which has no constraint term, not the energy ledger);
- `params.test.ts` (2): the whole-state fingerprint;
- `shiftEvent.test.ts` (1): every EV state leaf after every step;
- `baselines.test.ts` (1): the EV speed envelope with field weakening off.

<details>
<summary>Answer</summary>

**No chatter.** The step still snaps the speed to $v_b$ and applies the rule, so the car is held at exactly $v_b$ at every rate, for every step of 15–20 s. What breaks is the **timing**:

- Example B's step moves **0.278699 m** instead of 0.278902 m (0.203 mm short), and the car stays that much behind.
- Coasting down from 20 m/s at throttle 0.02, step 982 ends **on** $v_b$ (16.755161 m/s) instead of below it (16.754779 m/s): the crossing is a whole remainder late, and the car leaves $v_b$ one step later.

**What the failures teach.**

- The **convergence** tests catch it: an event error of up to a step is $O(h)$ *per event*, so the ratios stop being 2.
- The **fingerprint** catches it, because the car's state changes. It says *that* something moved, not what.
- **The energy ledger does not fail a single test.** Its residual still closes, because it books the snap from the Euler speed to $v_b$ as **constraint work**: −1,062.0 J over a 20 s run at 60 Hz (−3,971.0 J at 30 Hz, −1,056.0 J at 120 Hz), where the correct code books none. The residual cannot see the bug, but the heading can. The integrator's *own* work report, which has no constraint term, does fail.
- The constraint work does not halve with the step: it depends on where the crossing falls inside its step, like Slice 10's end-of-step estimate.

</details>

### Sabotage S2: remove the sliding rule

Revert S1 first. Then change `src/physics/vehicleDynamics.ts` L209 (do not commit it):

```diff
-  if (s * fIn >= 0 && s * fOut <= 0) return 'slide';
+  if (false) return 'slide';
```

The crossing is still located exactly; only the slide is gone, so the attracting case falls through to "inside". **Predict first:** what does the speed do now, and how does that depend on the step? Then run `npx vitest run`, and revert.

**Failing tests (reproduced at a5e4bad, by hand):** 29 of 330:

- `torqueCliff.test.ts` (19): every held-speed test (base cliff, maximum cliff, reverse, partial throttle, grades, starting on $v_b$, toggling field weakening, approach from outside), the "no chatter" reproductions at 30, 60 and 120 Hz, the step ending exactly on $v_b$, and the convergence of S1 and S10;
- `energyLedger.test.ts` (5): the booking through a crossing into a hold at 45, 60 and 120 Hz, and the sink's reports for "crossing into a hold" and "held all step";
- `params.test.ts` (2), `shiftEvent.test.ts` (1), `baselines.test.ts` (1), as for S1;
- `wheelArc.test.ts` (1): the wheel and rotor angles in steps split at the cliff.

<details>
<summary>Answer</summary>

**The chatter comes back.** From $v_b$ the car continues with the inside's full torque for the rest of the step, overshoots, coasts back down at −0.185 m/s², and crosses again. It is never held. The acceleration changes sign **2.8, 6 and 12.8 times a second** at 30, 60 and 120 Hz, and the speed peaks at **61.029, 60.649 and 60.502 km/h**: the band roughly halves and the frequency roughly doubles as the step halves. That is numerical chatter (lesson §3), now only above $v_b$ (it bottoms out near 60.32 km/h), because every crossing is located exactly.

**What the failures teach.** ADR 0008 rejected "event split without the sliding rule" for exactly this reason: locating events is necessary but not sufficient at an attracting discontinuity. The energy ledger's five failures all fail because the car is never held (three expect some held steps, two expect the outcome `sliding`), not on any booked value: the residual closes, with no constraint work at all (|r| ≤ $10^{-6}$ J). Conservation cannot see chatter.

**The two sabotages together.** Delaying the crossing (S1) is an **accuracy** bug: right behaviour, wrong time and place. Removing the rule (S2) is a **behaviour** bug: the wrong answer to "what does the car do at $v_b$". Neither breaks **conservation**.

**Confirm the behaviour (not the counts):** `node --test --test-name-pattern="lab stage 2" scripts/__tests__/slice-11-numbers.test.mjs`. It applies each sabotage to a temporary copy of `src/physics` and checks the numbers above, without touching your working tree.

</details>

## Stage 3: Reconstruct (TDD, red first)

- **Problem:** write `locateCrossing(v0, a0, h, threshold)`: the time from a step's start at which the scheme's straight-line speed $v_0 + a_0 t$ crosses `threshold`, strictly inside the step, or `null` when it does not cross.
- **Starting interface:** create the scratch file `src/physics/__tests__/lab11-locate.test.ts` (Vitest collects it; do not commit it) with this content:

```ts
import { describe, expect, it } from 'vitest';
import { computeLongitudinalForces, integrateLongitudinalWithBoundary } from '../vehicleDynamics';

// Your locator. Start from this stub; it finds nothing on purpose (red first).
// The underscores keep `npm run typecheck` quiet about the unused stub parameters;
// drop them when you use the parameters.
/**
 * Time from the start of a step to the instant the straight-line speed
 * v0 + a0·t crosses `threshold`, strictly inside (0, h); null when it does not.
 */
function locateCrossing(_v0: number, _a0: number, _h: number, _threshold: number): number | null {
  return null;
}

const VB = (((4500 * 2 * Math.PI) / 60) / 9) * 0.32; // the cliff speed, 16.755161 m/s
const FULL = 400 * 9 * 0.95; // wheel torque at full throttle in D (N·m)

describe('lab 11: locateCrossing', () => {
  it('Example B: step 159 at 60 Hz crosses v_b after 10.5502 ms', () => {
    const v0 = 16.68876860276806;
    const a0 = computeLongitudinalForces(FULL, v0, 0).accelerationMps2;
    const tc = locateCrossing(v0, a0, 1 / 60, VB);
    expect(tc).not.toBeNull();
    expect((tc as number) * 1000).toBeCloseTo(10.5502, 4);
  });

  it('crossing downwards: from 20 m/s at −1 m/s², h = 0.5 s, the threshold 19.8 is reached at 0.2 s', () => {
    expect(locateCrossing(20, -1, 0.5, 19.8)).toBeCloseTo(0.2, 12);
  });

  it('moving away, or not moving at all, never crosses', () => {
    expect(locateCrossing(16, -1, 0.1, VB)).toBeNull();
    expect(locateCrossing(16, 0, 0.1, VB)).toBeNull();
    expect(locateCrossing(16, Number.NaN, 0.1, VB)).toBeNull();
  });

  it('a step that ends exactly on the threshold, or starts on it, is not a crossing (strict)', () => {
    expect(locateCrossing(1, 2, 0.5, 2)).toBeNull(); // 1 + 2·0.5 = 2 exactly
    expect(locateCrossing(2, 2, 0.5, 2)).toBeNull(); // starts on it
  });

  it('agrees with the B3 integrator on 2,000 random steps near ±v_b, bit for bit', () => {
    let seed = 11;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    const boundary = { speedMps: VB, insideWheelTorqueNm: FULL, outsideWheelTorqueNm: 0 };
    let crossings = 0;
    for (let i = 0; i < 2000; i += 1) {
      const v0 = (i % 2 === 0 ? 1 : -1) * (VB + 0.2 * rand());
      const torque = FULL * rand();
      const grade = 7.5 + 7.5 * rand();
      const h = 1 / 30 + (1 / 30) * rand(); // 0 to 1/15 s
      const a0 = computeLongitudinalForces(torque, v0, grade).accelerationMps2;
      const res = integrateLongitudinalWithBoundary({ velocityMps: v0, distanceM: 0 }, torque, grade, h, boundary);
      const expected = res.outcome === 'none' ? null : res.crossingTimeS;
      const threshold = v0 > 0 ? VB : -VB;
      expect(locateCrossing(v0, a0, h, threshold)).toBe(expected);
      if (expected !== null) crossings += 1;
    }
    expect(crossings).toBeGreaterThan(100);
  });
});
```

- **Expected inputs and outputs:**

  | Case | Output | Why |
  | --- | --- | --- |
  | Example B: $v_0$ = 16.688769 m/s, $a_0$ = 6.292971 m/s², $h$ = 1/60 s | 10.5502 ms | Tutorial Example B |
  | Downwards: $v_0$ = 20, $a_0$ = −1, $h$ = 0.5, threshold 19.8 | 0.2 s | The formula works in both directions |
  | Moving away ($a_0$ = −1 below the threshold), $a_0$ = 0, $a_0$ = NaN | `null` | No sign change; no division by zero |
  | Ends exactly on the threshold; starts on it | `null` | Strict sign change: touching is not crossing |
  | 2,000 random steps near $\pm v_b$ | The integrator's `crossingTimeS`, bit for bit, or `null` when its outcome is `none` | Differential test against production |

- **First failing test:** run `npx vitest run src/physics/__tests__/lab11-locate.test.ts`. 3 of the 5 tests fail (reproduced): the stub's `null` is wrong for Example B, the downward crossing and the differential test. The two `null` tests pass already. A stub that passes some tests is a warning sign about those tests, not proof of anything: they only constrain *when* to return `null`.

<details>
<summary>Hint 1: detect before you locate</summary>

Compute the end of the line, $v_1 = v_0 + a_0 h$, and test for a strict sign change of $v - \text{threshold}$ between the ends: $(v_0 - \text{threshold})(v_1 - \text{threshold}) < 0$. Only then divide.

</details>

<details>
<summary>Hint 2: NaN and the shape of the condition</summary>

Guard $a_0 = 0$ and non-finite $a_0$ first. Then write the detection so that NaN falls on the `null` side: `if (!(product < 0)) return null;` is not the same as `if (product >= 0) return null;` when the product is NaN.

</details>

<details>
<summary>Hint 3: bit for bit</summary>

The differential test uses `toBe`, not `toBeCloseTo`. Compute $t = (\text{threshold} - v_0)/a_0$ in exactly that form, then clamp it into $[0, h]$ as `clamp` in `src/physics/math.ts` does. The clamp only absorbs rounding.

</details>

<details>
<summary>Reference solution</summary>

```ts
function locateCrossing(v0: number, a0: number, h: number, threshold: number): number | null {
  if (a0 === 0 || !Number.isFinite(a0)) return null; // a flat or broken line crosses nothing
  const v1 = v0 + a0 * h; // the scheme's speed at the step's end
  if (!((v0 - threshold) * (v1 - threshold) < 0)) return null; // strict sign change: touching is not crossing
  const t = (threshold - v0) / a0; // exact on the straight line
  return t < 0 ? 0 : t > h ? h : t; // the clamp only absorbs rounding
}
```

With it, all 5 tests pass, and `npm run typecheck` and `npm run lint` stay clean (reproduced at a5e4bad).

</details>

**Debug a late event.** Replace your body with this colleague's version, which "knows the event happened during the step":

```ts
function locateCrossing(v0: number, a0: number, h: number, threshold: number): number | null {
  if (a0 === 0 || !Number.isFinite(a0)) return null;
  const v1 = v0 + a0 * h;
  if (!((v0 - threshold) * (v1 - threshold) < 0)) return null;
  return h; // "the event happened during this step": booked at its end
}
```

Before running, write down which of your 5 tests fail and what each failure message will show. Then run it. (Reproduced at a5e4bad: the same 3 fail as with the stub; Example B reports 16.6667 ms instead of 10.5502 ms.) Which of your tests would still pass if the colleague had returned `h / 2`? What does that tell you about testing a locator with one example?

**Compare with the merged implementation:** the detection in [`integrateLongitudinalWithBoundary`, `vehicleDynamics.ts` L282–294](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/src/physics/vehicleDynamics.ts#L282-L294) and the location at [L362](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/src/physics/vehicleDynamics.ts#L362). Three differences to think about. Production checks both $+v_b$ and $-v_b$ in one expression, because it does not know which way the car is going; yours takes one threshold. Production sends a step that *starts* exactly on $v_b$ to the rule first (L284), so it never asks the locator about it. And B9's [`upshiftCrossingS` (`simulationStore.ts` L450–461)](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/src/physics/simulationStore.ts#L450-L461) accepts a crossing exactly at the step's end (`s <= input.dt`): why must a shift onset do that, when the cliff need not? (Hint: what does the drivetrain's own check, `coupled rpm >= 6,200`, see at the start of the next step, if the rpm is recomputed from $v^*$ in gear 2?)

**Compare with the lesson's port** (contract R16.3): lesson 0011's script has a block between `PORT-BEGIN` and `PORT-END` with hand-ported `roadLoadN`, `classify` and `crossingTime`, citing `vehicleDynamics.ts` L55–89, L205–213 and L362 at a5e4bad. Read it next to the real functions. Which detail of `computeLongitudinalForces` does the port leave out, and why is that safe for the speeds the lesson uses? (Hint: L71–79.) The slice's number tests check the port against production on a grid; run them with `node --test --test-name-pattern="hand port" scripts/__tests__/slice-11-numbers.test.mjs`.

Keep the scratch file until the Clean up section.

### Check 3 (end of increment 3)

1. **Explain** (objective 1). Why does S2 bring the chatter back when S1 does not?
2. **Hand-calculate** (objective 2). At 120 Hz the crossing step is step 318: it starts at 2.641666667 s (317/120) with $v_0$ = 16.740934933 m/s and $a_0$ = 6.292554 m/s², and $v_b$ = 16.755160819 m/s to the same precision (the difference $v_b - v_0$ needs the extra digits). Find $t_c$, and check the scheme's crossing time against the tutorial's table.
3. **Read code** (objective 4). Your locator writes `if (!(product < 0)) return null;`. What would `if (product >= 0) return null;` return for $v_0$ = NaN?
4. **Predict a change** (objective 3). At half throttle on a flat road, is $+v_b$ still attracting? Estimate $f_{in}$ first.
5. **Spot a wrong implementation** (objective 4). The late locator above fails 3 tests. Why do the two `null` tests pass for it, and for the stub?
6. **Where the model fails.** Your differential test proves your locator agrees with the integrator bit for bit. What can it not tell you?

<details>
<summary>Answers</summary>

1. S1 still snaps to $v_b$ and applies the rule, so the attracting case is still held; it only moves the event to the step's end. S2 removes the hold: from $v_b$ the car keeps the inside's full force, overshoots, and every later step switches sides again. Chatter is what an attracting discontinuity does without a sliding rule, whatever the event timing.
2. $t_c = (16.755160819 - 16.740934933)/6.292554$ = **2.2607 ms**, so the crossing is at 2.641666667 + 0.0022607 = **2.6439274 s** (with the six-decimal values 16.755161 and 16.740935 you would get 2.2608 ms and 2.6439278 s: rounding the inputs costs a digit): the tutorial's 120 Hz row, 44.1 µs before $t^*$.
3. NaN: every comparison with NaN is false, so `product >= 0` is false and the function goes on to divide, returning NaN instead of `null`. `!(product < 0)` is true for NaN, so the original returns `null`.
4. $f_{in} = (0.5 \times 10{,}687.5 - 304.974)/1{,}650$ = **+3.054 m/s²** and $f_{out}$ = −0.185 m/s²: still attracting. The car slides with the same Equilibrium Torque (it depends on the road load, not on the throttle), as long as the inside still pushes up.
5. They test only *when* to return `null`, and both functions return `null` in those cases (the stub always does; the late locator does whenever there is no strict sign change). A test suite needs cases that pin down the *value*, and a differential test that checks many values at once.
6. Whether the integrator is right. Both could share a mistake (stage 2's S1 would agree with a locator that returned $h$). Agreement with the continuous model needs another oracle: the closed-form $t^*$ and the convergence test of the tutorial's Equation 2.

</details>

Reproduced by: *Slice 11, lab stage 1 and check 3*, *Slice 11, worked example B* and *Slice 11: discrete event time vs the continuous model* in `scripts/__tests__/slice-11-numbers.test.mjs`.

## Stage 4: Transfer (stock at a reorder point)

A warehouse holds **620 units** of a part at hour 0. Customers take **40 units/h**, all the time. Whenever the stock is **below 500** (the reorder point), a supplier delivers **60 units/h**; at or above 500 nothing arrives.

1. **Continuous model.** When does the stock first reach 500?
2. **At the reorder point.** Just below 500 the stock changes at +20 units/h; at and above it, at −40 units/h. Classify the reorder point the way the tutorial classifies the cliff. What does the continuous model say the stock does there, and what delivery rate holds it?
3. **An hourly batch.** The planning system books the stock once an hour, with the rates it sees at the start of the hour. Simulate hours 1–12. What does the stock do after it reaches 500, and in how many hours of every three does the supplier deliver?
4. **A different comparison.** The rule is changed to "at or below 500". What does the batch do now?
5. **The fix.** What should the planning system do at the reorder point instead?
6. **Locate it inside the hour.** Start at **630** units instead. When does the continuous stock reach 500? What does the hourly batch book for the hour that contains that instant, and how would you split that hour at the event?

<details>
<summary>Answer</summary>

1. $(620 - 500)/40$ = **3 h**.
2. Both sides push onto 500 (+20 below, −40 above): it is **attracting**. The continuous model **holds 500 exactly** (a sliding equilibrium), with the supplier delivering a fraction $\alpha$ of the time such that $\alpha \cdot 20 + (1 - \alpha)(-40) = 0$: $\alpha$ = **2/3**, a delivery rate of $\tfrac23 \times 60$ = **40 units/h**, exactly the demand. This is the L3 note in the tutorial: the Filippov rate is a weighted average of the two sides.
3. 580, 540, 500, then **460, 480, 500, 460, 480, 500, …**: a sawtooth between 460 and 500, the batch's numerical chatter. It reaches 500 exactly at the end of hour 3; 500 is not below 500, so hour 4 delivers nothing and the stock drops to 460. Over hours 4–12 the supplier delivers in **6 of 9 hours**, 2 in every 3: an average of 40 units/h. The chatter's average is the slide.
4. 580, 540, 500, then **520, 480, 500, 520, 480, 500**: the sawtooth moves to 480–520, still delivering 2 hours in 3. The comparison decides which side of the threshold the chatter lives on, exactly as the strict `<` and the closed `<=` do at the cliff.
5. Locate the event and apply the sliding rule: when the stock reaches the reorder point, switch to a delivery rate equal to demand (40 units/h) instead of all or nothing, and recompute it if demand changes. Shorter batches only shrink the sawtooth; they never remove it.
6. $(630 - 500)/40$ = **3.25 h**, a quarter of the way into hour 4. The batch starts hour 4 at 510, not below 500, so it books −40 and ends the hour at **470**: 30 units under the reorder point, noticed only at the hour's end. Split the hour at the event instead, exactly as $t_c = (v_b - v_0)/a_0$: $t_c = (500 - 510)/(-40)$ = **0.25 h**. Book 0.25 h at −40 units/h (510 → 500), then 0.75 h at the slide rate (deliver 40, take 40): the hour ends at exactly **500**.

Reproduced by: *Slice 11, lab stage 4* in `scripts/__tests__/slice-11-numbers.test.mjs`.

</details>

**Where else this shape appears:** any on/off control evaluated in discrete ticks around a threshold. A thermostat sampled once a minute chatters around its set point; a rate limiter that admits or rejects per tick oscillates around its quota; an ERP replenishment rule run nightly whipsaws around its reorder point. Two rules carry over: locate the crossing inside the tick instead of booking it at the tick's end, and when both sides push onto the threshold, hold it with the balancing rate instead of switching between the extremes.

## Clean up

```sh
git checkout -- src
git clean -n src   # lists your scratch files; delete them, e.g. rm src/physics/__tests__/lab11-locate.test.ts
git status --short src   # must print nothing
```
