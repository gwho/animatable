# Slice 11: Cliffs, Shifts and Events

> **Pinned commit:** every code link below points at [`a5e4bad`](https://github.com/gwho/animatable/tree/a5e4badf458a8ea75f1037fadca2c451d28edf63) on `master`, the merge of Slice 10 ([#89](https://github.com/gwho/animatable/pull/89)). The torque-cliff step it teaches is B3 ([#57](https://github.com/gwho/animatable/pull/57), merged at `177dbfb`, [ADR 0008](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/docs/adr/0008-filippov-step-at-torque-cliffs.md)); the shift events it compares are B9 ([#83](https://github.com/gwho/animatable/pull/83), merged at `b958530`, [ADR 0010](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/docs/adr/0010-ice-shift-events-split-the-step.md)). The code on `master` may have moved since; the links will not. Contract revision: [`162eb84`](https://github.com/gwho/animatable/blob/162eb84ce19952e1b65052f918cd2dd1d747b0b4/docs/specs/phase-2-course-contract.md).
>
> **Course map:** [HTML](../index.html#slice-11) · Previous: [Slice 10](../index.html#slice-10)

This tutorial is for **reading and deriving**: you find out what the EV does at its torque cliff, why a fixed-step simulator got it wrong for so long, and how the store now finds the exact instant of an event inside a step. The lesson lets you explore and predict; the lab has you break the event handling on purpose and rebuild its core test-first. The central engineering question is: **when a force jumps at a threshold, what does the car actually do, and how does a fixed-step loop find out?**

**Prerequisites:** [Slice 08](../index.html#slice-08) (the explicit Euler step), [Slice 09](../index.html#slice-09) (error, order and the convergence test) and [Slice 10](../index.html#slice-10) (sub-interval booking and the energy ledger). New maths: piecewise functions, locating a crossing inside a step, and the Filippov sliding rule. The [maths reference](../math/README.md) gains this slice's entries.

**Related:** [ADR 0008](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/docs/adr/0008-filippov-step-at-torque-cliffs.md) (the Filippov step at the torque cliffs), [ADR 0010](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/docs/adr/0010-ice-shift-events-split-the-step.md) (shift events split the step), [ADR 0011](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/docs/adr/0011-energy-ledger-per-sub-interval.md) (the energy ledger). Glossary: Torque Cliff, Equilibrium Torque, Event Split, Event Location, Filippov Rule, Sliding Equilibrium, Numerical Chatter, Bounded Event Loop.

## Learning objectives

After this slice you can:

1. **Explain** why a fixed-step integrator chatters at the EV's torque cliff, **tell** numerical chatter from a physical oscillation and from a sliding equilibrium by changing the step, and **hand-calculate** the Equilibrium Torque that holds the cliff speed (to 5 significant figures).
2. **Hand-calculate** the crossing time $t_c$ inside one step and the two sub-intervals it creates, and **state** how far the scheme's event time is from the continuous model's, with its order.
3. **Predict** the Filippov classification at the cliff (attracting, transversal or repelling) and the step outcome (sliding, transversal or departure) for a given throttle, grade and direction, from the two one-sided accelerations.
4. **Implement test-first** a crossing locator with a strict sign change, and **diagnose** a deliberately late event: say which symptom it causes, which tests catch it and why the energy ledger does not.

**Fading** (contract R8.2), the starting stage of each objective: 1 fully worked (§1, Example A); 2 partially worked (Example B); 3 independent prediction (lesson §1 and §2); 4 implement and debug (Example C, lab stages 2 and 3). Lab stage 4 is the transfer.

**Assessment map** (contract R12.2), as check.item: objective 1 → 1.1, 2.1, 3.1, 4.1; objective 2 → 1.4, 1.5, 2.2, 3.2, 4.4; objective 3 → 1.2, 2.4, 3.4, 4.2; objective 4 → 1.3, 2.3, 2.5, 3.3, 3.5, 4.3, 4.5. Item 6 of every check asks where the model stops being reliable. Checks 1 and 4 are in this tutorial, check 2 in the lesson (§7), check 3 in the lab (end of stage 3).

## Plan and time

| Increment | What you do | Arc steps | Ends with | Estimate |
| --- | --- | --- | --- | --- |
| 1 | Tutorial §1–§3: intuition, three worked examples, the maths | Understand, Calculate | Check 1 (tutorial, end of §3) | 20 min |
| 2 | Tutorial §4 code walkthrough, then the lesson (phase line, chatter vs sliding, crossing locator, worked step, event table) | Predict, Implement | Check 2 (lesson §7) | 20 min |
| 3 | Lab stages 1–3: prediction, two sabotages, reconstruction of the locator | Verify, Diagnose | Check 3 (lab, end of stage 3) | 20 min |
| 4 | Lab stage 4 transfer | Transfer | Check 4 (tutorial, end) | 15 min |
| | **Required total** (the L3 notes are optional) | | | **75 min** |

Each check covers the six skills of contract R12.1: explain, hand-calculate, read code, predict a change, spot a wrong implementation, and say where the model stops being reliable.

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
| 10 | Prediction | Lesson §1 and §2, lab stage 1 |
| 11 | Verification exercise | Lab stages 1–3 |
| 12 | Transfer task | Lab stage 4 |
| 13 | Check yourself | Checks 1 and 4 (tutorial), 2 (lesson), 3 (lab) |

Every number below is reproduced by `node --test scripts/__tests__/slice-11-numbers.test.mjs` (part of `npm run test:scripts`). It runs against the current `src/physics/`, so a later physics change that moves one of these numbers makes the test fail and forces the slice to be re-pinned. The "before B3" numbers come from a historical fixture added by this slice, `scripts/historical/before-b3-torque-cliff.json`, regenerated from the model at `0b0612e` (B3's baseline) by `npm run verify:historical` (contract R20.6).

## 1. Physical intuition

With field weakening off, the EV's motor gives its full 400 N·m up to 4,500 rpm and **nothing** above it: the Torque Cliff. Through the 9:1 reduction and the 0.32 m wheel, 4,500 rpm is a road speed of $v_b$ = **16.755161 m/s** (60.3186 km/h). The cliff is an *idealised model behaviour* (the motor's resistance and inductance set to zero); a real motor fades gradually. This slice is about what the *model* does with it.

Look at the two sides of $v_b$:

- **Just below** $v_b$ the motor pushes with 10,687.5 N at the wheel against 304.974 N of road load: the car accelerates at **+6.292 m/s²**, towards $v_b$.
- **Just above** $v_b$ the motor gives nothing, and road load slows the car at **−0.185 m/s²**, back towards $v_b$.

Both sides push the car *onto* the cliff speed. A ball in a V-shaped valley does the same: whichever side it is on, it rolls to the bottom. The continuous model's answer is that the car arrives at $v_b$ and **stays there**, with the motor giving exactly the torque that cancels road load. That is a **sliding equilibrium**, and the torque is the **Equilibrium Torque** (Example A).

A fixed-step integrator cannot see the valley's bottom. It looks at the speed only at the start of each step, so below $v_b$ it pushes with full torque for the whole step and overshoots; above $v_b$ it gives zero torque and coasts down slowly, then pushes too hard again. The speed **chatters** around $v_b$. Before B3, that is what the store did. Three things can look alike on a speed trace, and changing the step tells them apart:

| What you see | Before B3: the EV at the cliff | A physical oscillation (a 400 kg quarter-car on a 40,000 N/m spring) | Now: the EV at the cliff |
| --- | --- | --- | --- |
| Speed or position | Zig-zags 0.775, 0.381, 0.194, 0.097 km/h wide at 30, 60, 120, 240 Hz | Oscillates at 1.59 Hz | Exactly $v_b$ at every step |
| Acceleration sign flips per second | 2, 3.6, 6.8, 13.6 at those rates | 3.2 at every rate | 0 |
| Halve the step | The band halves and the flips roughly double | Nothing changes | Nothing changes |
| What it is | **Numerical chatter**: an artefact of the step | A property of the physics | **Sliding equilibrium**: the model's exact answer |

Numerical chatter scales with the step because the step *is* its cause. A real oscillation has its own frequency, set by mass and stiffness. (ADR 0008 quotes 3.4 flips per second at 60 Hz from an earlier measurement; the fixture's 15–20 s window gives 3.6.)

Reproduced by: *Slice 11: before B3 (historical fixture, 0b0612e) vs now* and *Slice 11: chatter vs physical oscillation* in `scripts/__tests__/slice-11-numbers.test.mjs`.

## 2. Worked numeric examples

The default car: $m$ = 1,650 kg, $\tfrac12\rho C_d A$ = 0.39445 kg/m, rolling force $C_{rr}mg$ = 194.238 N while moving, full wheel torque 400 × 9 × 0.95 = 3,420 N·m (10,687.5 N at the 0.32 m wheel), flat road, field weakening off, gear D.

### Example A: the sliding equilibrium (fully worked)

1. **Cliff speed:** $v_b = 4{,}500 \times 2\pi/60 \div 9 \times 0.32$ = **16.755161 m/s**.
2. **Road load at $v_b$:** aero $-0.39445 \times 16.755161^2$ = **−110.736 N**; rolling **−194.238 N**; so $F_{road}(v_b)$ = **−304.974 N** (it pushes backwards).
3. **One-sided accelerations:** inside (full torque) $f_{in} = (10{,}687.5 - 304.974)/1{,}650$ = **+6.292 m/s²**; outside (zero torque) $f_{out} = -304.974/1{,}650$ = **−0.185 m/s²**.
4. **The rule** (§3, Equation 3): at $+v_b$ the outward direction is $s = +1$. Since $s f_{in} \ge 0$ (pushes up towards $v_b$) and $s f_{out} \le 0$ (pushes down towards it), the point is **attracting**: the car slides.
5. **Equilibrium force:** the net force must be zero, so $F_{eq} = -F_{road}(v_b)$ = **+304.974 N**.
6. **Equilibrium Torque:** at the wheel $F_{eq} \times 0.32$ = **97.592 N·m**; at the motor $97.592 / (9 \times 0.95)$ = **11.414 N·m**.

The store agrees: after 10 s at full throttle it shows `ev.velocityMps` exactly equal to $v_b$, `ev.isBoundaryHeld = true`, `ev.motorRpm` = 4,500 and `ev.motorTorqueNm` = 11.414. The motor gives 2.9 % of its full torque, which is all the road needs at that speed.

Reproduced by: *Slice 11, worked example A* in `scripts/__tests__/slice-11-numbers.test.mjs`.

### Example B: the step that reaches the cliff (partially worked)

At 60 Hz from rest, step 159 starts at $t_0$ = 2.633333 s with $v_0$ = **16.688769 m/s**: just below $v_b$.

1. **Forces at $v_0$:** tractive +10,687.5 N, aero **−109.860 N**, rolling −194.238 N, so $a_0$ = **6.292971 m/s²**.
2. **Detect:** the Euler end speed would be $v_0 + a_0 h$ = **16.793651 m/s**, past $v_b$. The sign of $v - v_b$ changes inside the step, so the step contains an event.
3. **Locate:** inside an Euler step the acceleration is constant, so the speed is a straight line and reaches $v_b$ at $t_c = (v_b - v_0)/a_0$.

**Your turn.** Calculate $t_c$. Then the distance of the first sub-interval, $\Delta x_1 = \tfrac12(v_0 + v_b)\,t_c$. Example A says what happens at $v_b$; so what does the car do for the rest of the step, and how far does it go?

<details>
<summary>Answer</summary>

$t_c = (16.755161 - 16.688769)/6.292971$ = **10.5502 ms**, and $\Delta x_1$ = **0.176420 m**. At $v_b$ the point is attracting (Example A), so the car **slides** for the remaining $h - t_c$ = **6.1164 ms** at exactly $v_b$: $\Delta x_2 = v_b (h - t_c)$ = **0.102482 m**. The whole step moves **0.278902 m** and ends exactly on $v_b$. Every later step starts exactly on $v_b$ and slides again: 42 steps, 159 to 200, in the first 200.

</details>

**How exact is that crossing time?** In the scheme, exactly: $t_c$ is where the scheme's straight-line speed meets $v_b$, so the crossing happens at $t_0 + t_c$ = **2.6438836 s**. The continuous model, whose speed curves as drag grows, reaches $v_b$ at $t^*$ = **2.6439715 s** (Equation 2). The scheme is **88.0 µs early**, because $v_0$ itself already carries the Euler error of the 158 steps before it. Exact location *within the scheme* is not the same as the continuous system's *true event time*.

Reproduced by: *Slice 11, worked example B* and *Slice 11: discrete event time vs the continuous model* in `scripts/__tests__/slice-11-numbers.test.mjs`.

### Example C: a deliberately late event (implement and debug)

A colleague "simplifies" the split: the step still detects the crossing, but books it at the **end** of the step instead of at $t_c$:

```ts
// in splitAtCrossing, instead of: const tc = clamp((vb - v0) / a0, 0, step);
const tc = step;
```

**Predict before you read on:** does the chatter come back? What happens in Example B's step 159? And when the car coasts *down* through $v_b$ (start at 20 m/s, throttle 0.02, which crosses $v_b$ in step 982 at 60 Hz)?

<details>
<summary>Answer</summary>

**The chatter does not come back.** The step still snaps to $v_b$ and applies the rule, so the car still slides at exactly $v_b$, at every rate. What goes wrong is **where and when** the event happens:

- **Step 159:** the step now moves $\tfrac12(v_0 + v_b)h$ = **0.278699 m** instead of 0.278902 m: **0.203 mm short**, and the car stays behind by that much for the rest of the run (312.9926 m instead of 312.9928 m after 20 s).
- **Coasting down, step 982:** the step ends exactly on $v_b$ = 16.755161 m/s (a transversal step with a zero-length remainder, not a hold) instead of reaching **16.754779 m/s**: the crossing is booked a whole remainder late, and the car leaves $v_b$ only in the next step.

- **The energy ledger:** its residual still closes, but only because it books the snap from the Euler speed to $v_b$ as **constraint work**: −1,062.0 J over a 20 s run at 60 Hz, where the correct code books none. The residual cannot see the bug; the constraint-work heading can.

This is an **accuracy and timing bug**, not a stability one. It is the same bug class B9 fixed for gear shifts: an event that happens at the next step boundary instead of at its own time. Lab stage 2 shows which tests catch it (the convergence and transversal tests and the state fingerprint) and which cannot (every energy-ledger test still passes). To bring the chatter back you have to remove the **sliding rule**, not delay the crossing: that is lab stage 2's second sabotage.

</details>

Reproduced by: *Slice 11, lab stage 2: the two sabotages* in `scripts/__tests__/slice-11-numbers.test.mjs`.

## 3. The maths

### Variable table

The same table appears in the lesson and the lab (contract R6.2).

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

**Sign convention:** forward is positive for $v$, every force and every acceleration. At $+v_b$ "outward" means faster forwards ($s = +1$); at $-v_b$ (reversing at the cliff speed) it means faster backwards ($s = -1$). "Pushes onto $v_b$" means $s f_{in} \ge 0$ from inside and $s f_{out} \le 0$ from outside.

### Equation 1: a piecewise force

**Question:** what does the motor push with, as a function of speed?

$$F_t(v) = \begin{cases} F_{full} & |v| \le |v_b| \\ 0 & |v| > |v_b| \end{cases} \qquad a(v) = \frac{F_t(v) + F_{road}(v)}{m}$$

with $F_{full}$ = 10,687.5 N at full throttle in D (it scales with throttle). The inside interval is closed ($\le$): at exactly $v_b$ the motor still gives full torque, matching the envelope's `<=`.

- **Dimensional check:** N / kg = m/s².
- **Label:** an **engineering assumption** (the idealised cliff; real machines fade).
- **What it means for a fixed step:** $a(v)$ jumps by 10,687.5 / 1,650 = 6.477 m/s² at $v_b$. An Euler step that starts on one side uses that side's value for the whole step, even when the speed crosses $v_b$ partway through.

### Equation 2: detect, then locate

**Question:** did the speed cross $v_b$ inside this step, and when?

**Detect** with a strict sign change between the step's ends:

$$(v_0 - v_b)(v_1^u - v_b) < 0, \qquad v_1^u = v_0 + a_0 h$$

**Locate** on the scheme's straight line $v(t) = v_0 + a_0 t$:

$$t_c = \frac{v_b - v_0}{a_0}, \qquad 0 < t_c < h$$

- **Dimensional check:** (m/s) / (m/s²) = s.
- **Label:** an **exact identity** of the scheme: the scheme's speed *is* that straight line. (The code's comment above `integrateLongitudinalWithBoundary`, L237–239, calls $t_c$ "an engineering assumption, not an identity": it means $t_c$ *as the true crossing time*, which is the next bullet's point. Both readings hold; this slice keeps them apart.) Strictness matters: a step that ends exactly on $v_b$ is not a crossing (the product is 0); the next step then *starts* on $v_b$, and the rule is applied there (a departure or a slide). A step that starts exactly on $v_b$ is never a crossing for the same reason.
- **The continuous model** curves: with full torque and no grade, $m\,\dot v = A - k v^2$ with $A = F_{full} - C_{rr}mg$ = 10,493.262 N, which integrates to

$$t^* = \frac{m}{\sqrt{A k}}\,\operatorname{artanh}\!\left(v_b\sqrt{k/A}\right) = 2.6439715\ \text{s}$$

- **Label:** the closed form is exact for the continuous model; the scheme's event time, used as an estimate of $t^*$, is a **numerical approximation**. It differs from $t^*$ by a first-order error: about 88 µs at 60 Hz, halving each time the step halves.

| Rate | Scheme's crossing, $t_0 + t_c$ (s) | Error from $t^*$ (µs) | Ratio of errors |
| --- | --- | --- | --- |
| 30 Hz | 2.6437964 | −175.1 | |
| 60 Hz | 2.6438836 | −88.0 | 1.991 |
| 120 Hz | 2.6439274 | −44.1 | 1.995 |
| 240 Hz | 2.6439494 | −22.1 | 1.998 |

Locating the event inside the step removes the event's *own* error, up to one whole step without the split ($O(h)$ per event), and leaves only the scheme's ordinary first-order error ([ADR 0008](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/docs/adr/0008-filippov-step-at-torque-cliffs.md), Consequences). The ratios near 2 are Slice 09's convergence test passing at order 1.

Reproduced by: *Slice 11: discrete event time vs the continuous model* in `scripts/__tests__/slice-11-numbers.test.mjs`.

### Equation 3: the Filippov rule at the cliff

**Question:** once the car is at $v_b$, which way does it go?

Compute the accelerations the two sides *would* give at $v_b$:

$$f_{in} = \frac{F_t^{in} + F_{road}(v_b)}{m}, \qquad f_{out} = \frac{F_t^{out} + F_{road}(v_b)}{m}$$

and compare each with the outward direction $s = \operatorname{sign}(v_b)$:

| Condition | Name | What the car does | Step outcome in the code |
| --- | --- | --- | --- |
| $s f_{in} \ge 0$ and $s f_{out} \le 0$ | **Attracting** | Both sides push onto $v_b$: it holds $v_b$ with $F_{eq} = -F_{road}(v_b)$ | `sliding` |
| $s f_{in} < 0$ and $s f_{out} \le 0$ | **Transversal inward** | It passes through $v_b$ from outside to inside | `transversal` (crossed inside the step) or `departure` (started on $v_b$), side `inside` |
| $s f_{in} \ge 0$ and $s f_{out} > 0$ | **Transversal outward** | It passes through from inside to outside | `transversal` or `departure`, side `outside` |
| $s f_{in} < 0$ and $s f_{out} > 0$ | **Repelling** | Both sides push away; the continuous model has two solutions | The code picks `inside` (a tie-break) |

- **Label:** an **engineering assumption**, the standard answer for a discontinuous right-hand side (Filippov, 1988). It chooses one solution where the plain equation has none.
- **Dimensional check:** both sides of each comparison are m/s².
- **Outcomes, not points:** *attracting, transversal, repelling* describe the cliff point for given inputs; *sliding, transversal, departure* describe what one step did. A **departure** is a step that **starts exactly on** $v_b$ and leaves it, for example when the throttle is lifted while the car is held.
- **At $-v_b$ in D the wheels drive the motor**, so the gear loss works against the wheels: $F_t^{in} = \tau G / (\eta r)$, not $\tau G \eta / r$ (B11, [#137](https://github.com/gwho/animatable/issues/137), [ADR 0015](../../docs/adr/0015-gear-loss-follows-the-power-flow.md)). At full throttle on a 15 % grade that gives $f_{in}$ = +5.905 m/s² and $f_{out}$ = −1.272 m/s²: repelling, as before the correction, when $f_{in}$ was +5.206 m/s².
- **Hand calculation:** Example A ($f_{in}$ = +6.292, $f_{out}$ = −0.185 at $+v_b$: attracting).

Reproduced by: *Slice 11, worked example A* and *Slice 11: every lesson scenario produces its intended classification* in `scripts/__tests__/slice-11-numbers.test.mjs`.

<details>
<summary>L3 (optional): where the sliding rule comes from</summary>

Filippov replaces the jump with the set of all averages of the two sides: at $v_b$ the acceleration may be any $\alpha f_{in} + (1 - \alpha) f_{out}$ with $0 \le \alpha \le 1$. If the two sides point at each other, exactly one average is zero, and the car can stay at $v_b$: $\alpha = -f_{out}/(f_{in} - f_{out})$. Because the tractive force is the only term that differs between the sides, this is the same as $\alpha = F_{eq}/F_{full}$ = 304.974 / 10,687.5 = 0.02854: the motor gives 2.854 % of its inside torque.

There is a second way to see it. Chatter switches between the two sides; a fine enough chatter spends a fraction $\alpha$ of its time on the inside, so its *average* force is the Filippov force. The sliding equilibrium is the limit the chatter is trying to reach as the step goes to zero, which is why the chatter's band shrinks towards $v_b$ as the step halves. Lab stage 4 shows the same thing with a stock level: an hourly batch that chatters spends exactly the Filippov fraction of its hours replenishing.

The repelling case is where the convex hull does not give one answer: both $v_b$ and either side are solutions. The code's tie-break (inside) matches the envelope's closed `<=` interval. None of the slice's store scenarios reaches it. The usual ways in pass through $-v_b$ (transversal), and setting the speed to $-v_b$ while in D is a direction change that B2 refuses (latched neutral). It is not impossible: a step that happened to end exactly on $-v_b$, followed by more throttle, would start the next step on a repelling boundary. The lab checks the integrator's tie-break directly.

</details>

### Check 1 (end of increment 1)

1. **Explain** (objective 1). Why did the pre-B3 EV's speed band halve each time the step halved?
2. **Hand-calculate** (objective 3). At throttle 0.02, the motor's inside torque is 2 % of full. What is $f_{in}$ at $+v_b$, and is the cliff attracting?
3. **Read code** (objective 4). In the detection test $(v_0 - v_b)(v_1^u - v_b) < 0$, why `<` and not `<=`?
4. **Predict a change** (objective 2). At 120 Hz, how far from $t^*$ is the scheme's crossing time?
5. **Spot a wrong implementation** (objective 2). Someone computes $t_c$ with the acceleration at the *end* of the Euler step (zero torque, outside) instead of $a_0$. What goes wrong?
6. **Where the model fails.** Is the sliding equilibrium a prediction about real electric cars?

<details>
<summary>Answers</summary>

1. Because the chatter is caused by the step: each overshoot is about $f_{in}\,h$ above $v_b$ at most, so it scales with $h$. A physical oscillation would keep its own frequency and size.
2. $f_{in} = (0.02 \times 10{,}687.5 - 304.974)/1{,}650$ = **−0.0553 m/s²** and $f_{out}$ = −0.185 m/s². Here $s f_{in} < 0$: the inside also slows the car, so the point is **transversal inward**, not attracting. A car above $v_b$ coasts down through it and keeps slowing (the lesson's "coast down" scenario, crossing in step 982 at 60 Hz).
3. With `<=`, a step that ends exactly on $v_b$ (product 0) would count as a crossing with $t_c = h$, and a second sub-interval of length 0. Strict `<` leaves that step alone; the next step starts on $v_b$, and the rule is applied there. Exact equality is reachable because the integrator writes $v_b$ itself.
4. **−44.1 µs**, half the 60 Hz error: the event time is first order.
5. On the inside, $t_c$ uses the line the speed actually followed, $v_0 + a_0 t$. The outside acceleration is negative, so $(v_b - v_0)/a_{out}$ is negative and the clamp would set $t_c = 0$: the crossing booked at the step's start, too early by a whole $t_c$. Location must use the same acceleration the step integrates with.
6. No. The cliff is the motor model's idealisation (resistance and inductance zero); a real motor fades gradually and settles where its fade meets road load. The slide is the exact answer of *this* model (fidelity is not claimed).

</details>

Reproduced by: *Slice 11: discrete event time vs the continuous model* and *Slice 11, check answers* in `scripts/__tests__/slice-11-numbers.test.mjs`.

## 4. Code walkthrough

Detection and location live in [`integrateLongitudinalWithBoundary`, `vehicleDynamics.ts` L282–294](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/src/physics/vehicleDynamics.ts#L282-L294):

```ts
if (hasJump) {
  // Both boundaries, +v_b and −v_b, checked without allocating (hot path).
  if (v0 === vbAbs || v0 === -vbAbs) {
    return stepFromBoundary(state, v0, gradePercent, step, boundary, params, forces, out, sink);
  }
  const a0 = f0.accelerationMps2;
  if (a0 !== 0 && Number.isFinite(a0)) {
    const v1 = v0 + a0 * step;
    // At most one crossing per step: crossing both needs |Δv| > 2·v_b.
    const vb = (v0 - vbAbs) * (v1 - vbAbs) < 0 ? vbAbs : (v0 + vbAbs) * (v1 + vbAbs) < 0 ? -vbAbs : 0;
    if (vb !== 0) return splitAtCrossing(state, v0, a0, vb, gradePercent, step, boundary, params, forces, out, sink);
  }
}
```

- **L282** `hasJump` (L274–280): the classifier runs only when the two sides differ. A coast at throttle 0 has no jump, so it is exactly the plain Euler step.
- **L284** a step that **starts exactly on** $\pm v_b$ goes to `stepFromBoundary` (L308–344), which applies the rule before moving: a slide or a departure. Exact `===` is safe here because the integrator itself wrote $v_b$ into the state; no tolerance band is needed (ADR 0008).
- **L288** a zero or non-finite acceleration cannot cross anything; skipping it also avoids a division by zero in $t_c$.
- **L291** the strict sign change, for $+v_b$ and then $-v_b$. One crossing per step is enough: crossing both would need the speed to change by more than $2v_b$ = 33.5 m/s in one step.

The split is [`splitAtCrossing`, L346–404](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/src/physics/vehicleDynamics.ts#L346-L404). Its key lines:

- **L362** `const tc = clamp((vb - v0) / a0, 0, step);` is Equation 2. The clamp only absorbs rounding: the sign change already guarantees $0 < t_c < h$ in exact arithmetic.
- **L364** books the first sub-interval in the energy ledger before `forces` is reused (Slice 10).
- **L369** classifies at $v_b$ with [`classifyBoundary`, L205–213](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/src/physics/vehicleDynamics.ts#L205-L213), Equation 3 line for line:

```ts
function classifyBoundary(vb: number, boundary: Readonly<TractiveBoundary>, roadN: number, params: Readonly<VehicleParams>): BoundaryRule {
  const s = Math.sign(vb);
  const fIn = (boundary.insideWheelTorqueNm / params.wheelRadiusM + roadN) / params.massKg;
  const fOut = (boundary.outsideWheelTorqueNm / params.wheelRadiusM + roadN) / params.massKg;
  if (s * fIn >= 0 && s * fOut <= 0) return 'slide';
  if (s * fIn < 0 && s * fOut > 0) return 'inside';
  if (s * fOut > 0) return 'outside';
  return 'inside';
}
```

- **L370–382** on a slide, [`writeHeldForces` (L225–231)](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/src/physics/vehicleDynamics.ts#L225-L231) sets the tractive force to $F_{eq} = -F_{road}(v_b)$ and the net force to exactly 0; the rest of the step moves at $v_b$ ($\Delta x_2 = v_b (h - t_c)$, Example B).
- **L384–403** otherwise the remainder runs with the destination side's force, evaluated at $v_b$: a `transversal` step.

The store calls this only for the EV ([`simulationStore.ts` L380–385](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/src/physics/simulationStore.ts#L380-L385)): `getEvWheelBoundary` describes the cliff fresh every step from the current mode, `integrateVehicle` runs the boundary-aware step, and `applyEvBoundaryTelemetry` makes the readouts show the final sub-interval's torque (`motorTorqueNm` = the Equilibrium Torque while `isBoundaryHeld`).

### The same idea, three times: the event table

The store finds three kinds of event inside a step. All three use the scheme's straight line; they differ in what they do next.

| | Quarter mile | B9 upshift | B3 torque cliff |
| --- | --- | --- | --- |
| **Detects** | $x$ passes 400 m | $v$ reaches $v^*$, the gear's 6,200 rpm speed | $v$ crosses $\pm v_b$ |
| **Locates with** | Linear interpolation in $x$ between the step's ends | $s^* = (v^* - v_0)/a$ | $t_c = (v_b - v_0)/a_0$ |
| **Then** | Records a time; the motion is unchanged | Splits the step; the shift starts at $s^*$ and ends exactly 0.3 s later | Splits the step; slides, or continues on the destination side |
| **Comparison** | `distanceM < 400` returns early, so a step ending exactly on 400 m counts (`span > 0` only guards the division) | `s <= input.dt`: a crossing exactly at the step's end counts | Strict `< 0`: a step ending exactly on $v_b$ does not |
| **Exact in the scheme?** | No: $x$ is quadratic within a step. At 60 Hz the EV's 13.343745 s (default settings, field weakening on) is 1.12 µs before the scheme's own crossing | Yes | Yes |
| **Code** | [`recordQuarterMile`, L192–200](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/src/physics/simulationStore.ts#L192-L200) | [`upshiftCrossingS`, L450–461](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/src/physics/simulationStore.ts#L450-L461) | [`splitAtCrossing`, `vehicleDynamics.ts` L362](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/src/physics/vehicleDynamics.ts#L362) |
| **Guarded by** | `baselines.test.ts` (quarter-mile times) | `shiftEvent.test.ts` | `torqueCliff.test.ts` |

The two comparisons differ, and both are right. A step that ends exactly on $v^*$ could leave the onset to the next step, which starts at the same instant: the drivetrain begins an upshift at a step's start when the coupled engine speed is at least 6,200 rpm. But that check recomputes rpm from $v^*$, and in gears 2 and 4 the round trip gives 9.1 × 10⁻¹³ rpm *less* than 6,200, so the check fails and the shift would start one step late. Accepting $s = \Delta t$ starts the shift at the exact instant without depending on that rounding, and the step's end state already shows the shift. The cliff can afford a strict test because a step that ends on $v_b$ is caught by the next step's exact-equality check (L284). What matters is that no case falls between the two tests.

> **Update (Wave 6, [#131](https://github.com/gwho/animatable/issues/131)).** The paragraph above describes the pinned commit. One case did fall between the tests there: a step that *starts* exactly on $v^*$ in gears 2 or 4, which the search left to the drivetrain and the drivetrain's rpm check missed. On `master` both now compare speeds, through one function, `hasReachedIceUpshift`. There, `s <= input.dt` no longer decides *when* the shift starts, only whether the step's end state already shows it. No number in this slice changes.

### Bounded event loops

The ICE's step is a loop over events ([`stepIce`, L402–439](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/src/physics/simulationStore.ts#L402-L439)): each pass runs to the next event (a shift's end or an upshift's onset) or to the step's end, whichever is first. Its loop counter is capped by [`MAX_ICE_EVENTS_PER_STEP = 4` (L189)](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/src/physics/simulationStore.ts#L184-L189):

- **Purpose:** termination whatever the inputs. If some future change made events arrive ever faster (Zeno behaviour: infinitely many events in a finite time), or a rounding error made the same event fire again with $h = 0$, an unbounded loop would hang the browser tab. With the cap, every step finishes.
- **What happens past the cap:** the rest of the step runs unsplit, as before B9: any further event is handled at the next step boundary. That is a fallback, not a correct answer.
- **Why 4 is enough:** a shift lasts 0.3 s and the store never steps more than `MAX_STEP_DT` = 0.1 s, so one step can hold at most one shift's end and one new onset: 2 events. The cap is a safeguard with room to spare, not a budget the loop expects to use.
- **Its limit:** the cap guarantees *termination*, not *correctness*. Hitting it would be a bug report; it never happens at the store's step sizes.

The EV's cliff needs no loop: one step can cross at most one cliff speed, and after a slide or a crossing the step's remainder has no second event.

### Conservation, accuracy and fidelity

Slice 10's three questions apply to events too.

- **Conservation:** the energy ledger closes through every slide: the slide books $F_{eq}\,\Delta x_2$ as tractive work and the same amount, negated, as road work. It also closes under **both** of lab stage 2's sabotages (|residual| ≤ $10^{-6}$ J): a closed ledger cannot tell you that the car chatters (S2). For the late event (S1) the residual is silent too, but a heading is not: the ledger books the snap to $v_b$ as −1,062.0 J of constraint work at 60 Hz, where the correct code books none. That is why ADR 0011 computes constraint work from its own formula instead of as a balancing term.
- **Accuracy:** the event time converges at first order (Equation 2's table). A late event is an accuracy bug: it moves the car 0.203 mm in one step and shows up in the convergence tests, not in the ledger.
- **Fidelity:** whether a real motor would hold 16.755 m/s is not claimed. No measured data for this car exists in the repository; the cliff is the model's idealisation.

## Why Not the Obvious Way?

| Obvious approach | What goes wrong here | What the codebase does instead | Where (file:lines) |
| --- | --- | --- | --- |
| Just make the step smaller | The chatter band halves (0.775 → 0.097 km/h from 30 to 240 Hz) but never disappears, and the speed never sits at $v_b$ | Locate the crossing and apply the sliding rule | `vehicleDynamics.ts` L362, L369 |
| Split at the crossing but keep integrating the side you arrive on | The car overshoots into the outside, coasts back, and chatters again (lab stage 2, sabotage S2) | Classify at $v_b$; hold it when both sides push onto it | `vehicleDynamics.ts` L205–213 |
| Smooth the cliff into a ramp a few rpm wide | It changes the taught torque curve, and the held speed then depends on the ramp's width (+0.26 km/h at 20 rpm, +5.2 km/h at 400 rpm, ADR 0008) | Keep the cliff; handle it as an event | ADR 0008, Alternatives |
| A tolerance band: "on the cliff" means within $10^{-6}$ m/s | An unexplained parameter, and a latch that can hold the car after the conditions change | Exact equality, reachable because the integrator writes $v_b$ itself | `vehicleDynamics.ts` L284 |
| Book the event at the step's end | No chatter, but the event is late by up to a step: 0.203 mm lost in Example B's step, a crossing held for a whole step (lab stage 2, S1) | $t_c = (v_b - v_0)/a_0$ | `vehicleDynamics.ts` L362 |
| Loop over events with `while (left > 0)` and no cap | Correct today, but a future rounding bug that keeps producing $h = 0$ would hang the tab | `for` loop capped at 4 events | `simulationStore.ts` L189, L407, L418 |

## Common Misconceptions

- **"Chatter is the car oscillating."** It is the step: its frequency roughly doubles and its band halves when the step halves. A physical oscillation keeps its own frequency (1.59 Hz for the quarter-car, at every rate).
- **"Exact event location means the exact event time."** It means exact *within the scheme*. The scheme's crossing is still 88.0 µs early at 60 Hz, a first-order error inherited from the steps before.
- **"Delaying the crossing to the step end brings the chatter back."** It does not: the slide rule still holds the car. It introduces a timing and distance error instead. The chatter comes from integrating past $v_b$ without the rule.
- **"If the energy ledger closes, the event handling is right."** Both sabotages leave the residual at round-off. Conservation is about bookkeeping; event timing is about accuracy. Read the headings too: the late event shows up as a kilojoule of constraint work.
- **"The Equilibrium Torque is a brake."** It is 11.414 N·m of *drive*, between the two sides (0 and 400 N·m): exactly what road load needs. It never exceeds the envelope and never brakes.
- **"Repelling means the car flies off."** Repelling means the continuous model has more than one solution; the code picks one (inside) by a documented tie-break. None of the slice's store scenarios reaches it, though a step ending exactly on $-v_b$ followed by more throttle could (see Equation 3).
- **"A bounded loop makes the event handling correct."** It makes it *terminate*. Past the cap, events are handled late.

## Model Assumptions and Limitations

- **Valid range:** the EV at either cliff (4,500 rpm with field weakening off, 18,000 rpm with it on), forwards and in reverse, at any step from 1/240 s to 1/30 s, on grades from 0 to 15 %. Every scenario in the lesson is checked to produce its intended classification.
- **Sign conventions:** as in §3; at $-v_b$ every comparison is mirrored through $s = -1$.
- **Boundary conditions:** the step starts with whatever the state holds; a step that starts exactly on $\pm v_b$ is classified before it moves.
- **Corrected by B11 after this slice was pinned:** the code at a5e4bad multiplied the motor torque by η even while the wheels drove the motor. The lesson's roll-back preset therefore crossed $-v_b$ in step 2,926 at 60 Hz; it now crosses in step **4,223**, because the gear loss slows the roll-back. The same change made a car that turns round inside one step stop at 0 first. No other number in this slice depends on it: everywhere else the motor drives the wheels.
- **Assumptions:** the cliff itself (**engineering assumption**: the R = L = 0 limit, back-EMF compared directly with the 800 V bus); the Filippov rule as the choice of solution (**engineering assumption**); $t_c$ as the scheme's crossing (**exact identity**); the scheme's crossing as the continuous one (**numerical approximation**, first order).
- **Where it stops being reliable:**
  - *The cliff's physics.* A real motor fades gradually, so a real car would settle at a slightly different speed and would never switch from 400 N·m to 0. Demonstration: the Equilibrium Torque of 11.414 N·m is a property of this model only; ADR 0008 notes that Motor v2 will replace the field-weakening-off cliff.
  - *Events closer than a step.* The EV handles one crossing per step and the ICE loop at most four events; past those limits events are handled late. Neither happens at the store's step sizes.
  - *The quarter mile.* Its interpolation is linear in $x$ while $x$ is quadratic within a step, so it is not exact even within the scheme (1.12 µs at 60 Hz).
- No measured data for this car exists in the repository (contract R14.2), so no claim here is checked against a real vehicle.

Reproduced by: *Slice 11: every lesson scenario produces its intended classification* and *Slice 11: the quarter mile and B9 in the event table* in `scripts/__tests__/slice-11-numbers.test.mjs`.

## Check 4 (end of increment 4): check yourself

Six skills, after the lab. The objective each question checks is in brackets.

1. **Explain** (objective 1). Lab stage 4's hourly stock batch chatters between 460 and 500. Why is the continuous model's answer "hold 500", and what does that have to do with the EV?
2. **Predict** (objective 3). The EV is held at $+v_b$ and you lift the throttle to 0.02. Which classification and which step outcome do you expect in the next step?
3. **Read code** (objective 4). In `stepIce`, what happens to a third shift event in one step if `MAX_ICE_EVENTS_PER_STEP` were 2?
4. **Hand-calculate** (objective 2). From Example B: if the step were 1/30 s and started at the same $v_0$ and $a_0$, what would $t_c$ be, and how long would the car slide in that step?
5. **Spot a wrong implementation** (objective 4). A colleague deletes the slide line of `classifyBoundary` (L209). Describe the symptom, and name one kind of test that catches it and one that cannot.
6. **Where the model fails.** Name one claim this slice makes that is exact, one that is an approximation and one that is an assumption.

<details>
<summary>Answers</summary>

1. Below 500 the stock rises (+20 per hour) and above or at 500 it falls (−40 per hour): both sides push onto 500, an attracting point. The continuous answer replenishes 2/3 of the time, exactly balancing demand at 40 per hour. The batch's chatter replenishes in 2 hours of every 3: its average is the slide. The EV's cliff is the same picture with forces.
2. At $+v_b$: $f_{in}$ = −0.0553 m/s² and $f_{out}$ = −0.185 m/s², so $s f_{in} < 0$ and $s f_{out} \le 0$: **transversal inward**. The step starts exactly on $v_b$, so its outcome is a **departure**, side **inside** (the lesson's "Lift to 2 %" preset).
3. The loop would stop splitting after the second event; the rest of the step would run unsplit, and the third event would be handled at the next step boundary, late by up to the remainder. The step still finishes.
4. $t_c$ does not depend on $h$: still **10.5502 ms**, since $(v_b - v_0)/a_0$ has no $h$ in it (the crossing is inside the longer step too). The slide lasts $1/30 - 0.0105502$ = **22.7831 ms**.
5. The car is never held: it chatters again just above $v_b$, at 2.8, 6 and 12.8 sign flips per second at 30, 60 and 120 Hz, peaking at 61.029 km/h at 30 Hz. The cliff tests, five energy-ledger tests that expect the car to be held, and the state fingerprint catch it (29 of 330 tests fail at `a5e4bad`). The ledger's residual alone cannot: it still closes, with no constraint work at all.
6. Exact: $t_c$ is where the scheme's speed reaches $v_b$. Approximation: the scheme's event time as the continuous model's (88.0 µs early at 60 Hz, first order). Assumption: the cliff itself, and the Filippov rule as the chosen solution.

</details>

Reproduced by: *Slice 11, lab stage 2*, *Slice 11, lab stage 4* and *Slice 11, check answers* in `scripts/__tests__/slice-11-numbers.test.mjs`.
