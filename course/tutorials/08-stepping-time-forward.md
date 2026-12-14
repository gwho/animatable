# Slice 08: Stepping Time Forward: from F = ma to Code

> **Pinned commit:** every code link below points at [`08ddbee`](https://github.com/gwho/animatable/tree/08ddbee786ccf4f3c7fb1e9aa74ca26440450fca) on `master`. The code on `master` may have moved since; the links will not. Contract revision: [`454fed0`](https://github.com/gwho/animatable/blob/454fed0/docs/specs/phase-2-course-contract.md).
>
> **Course map:** [HTML](../index.html#slice-08) · Previous: [Slice 07](../index.html#slice-07) · Next: [Slice 09](../index.html#slice-09)

This tutorial is for **reading and deriving**: you work the numbers by hand, derive the update rule the workbench uses, and then find each line of it in the code. The lesson lets you explore and predict; the lab has you rebuild and test it. The central engineering question is: **how does the workbench turn a force into motion?**

**Prerequisites:** [Slice 01](../index.html#slice-01) (units and the `VehicleKinematics` shape) and [Slice 02](../index.html#slice-02) (pure solvers and the Zero-Speed Clamp). No calculus is assumed: the one derivative-like symbol, in the stability note, is explained where it appears, and the coast-down formula is quoted from T0's oracle, not derived; the [maths reference](../math/README.md) gains this slice's entries.

**Related:** [ADR 0001](../../docs/adr/0001-pure-physics-boundary.md) (Pure Physics Boundary), [ADR 0002](../../docs/adr/0002-fixed-timestep-dual-tier-store.md) (Fixed-Timestep Loop). Glossary: Fixed-Timestep Loop, Zero-Speed Clamp, Explicit Euler Step.

## Learning objectives

After this slice you can:

1. **Hand-calculate** speed and distance after three steps of the update rule, for a constant force and for the EV's first three 60 Hz steps, to 6 significant figures.
2. **Derive** the velocity and distance updates from "rate of change = change ÷ time", and **check the units** of every line.
3. **Predict**, before running it, whether a larger time step changes the distance covered at constant acceleration (it does not) and in a coast-down (it does), and say why.
4. **Write test-first** a pure step function whose three-step trace equals `integrateLongitudinal` bit for bit.

## Plan and time

| Increment | What you do | Arc steps | Estimate |
| --- | --- | --- | --- |
| 1 | Tutorial §1–§3: intuition, two worked examples, the maths | Understand, Calculate | 20 min |
| 2 | Tutorial §4 code walkthrough, lesson (explore Δt, predict) | Predict, Implement | 20 min |
| 3 | Lab stages 1–3: prediction, sabotage, reconstruction | Verify, Diagnose | 20 min |
| 4 | Lab stage 4 transfer, check yourself | Transfer | 15 min |
| | **Required total** (no L3 in this slice) | | **75 min** |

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
| 10 | Prediction | Lesson §3, lab stage 1 |
| 11 | Verification exercise | Lab stages 1–3 |
| 12 | Transfer task | Lab stage 4 |
| 13 | Check yourself | Tutorial (end) and lesson |

Every number below is reproduced by `node --test scripts/__tests__/slice-08-numbers.test.mjs` (part of `npm run test:scripts`). It runs against the current `src/physics/`, which at this slice's merge equals the pinned commit, so a later physics change that moves one of these numbers makes the test fail and forces the slice to be re-pinned.

## 1. Physical intuition

Newton's second law says how hard a force pushes a mass: $a = F/m$. It does **not** say where the car is. Acceleration is a *rate*: how many metres per second of speed the car gains in each second. Speed is also a rate: how many metres it covers each second.

A computer cannot follow a smooth curve. It moves in small jumps of time, $\Delta t$ (1/60 s in the workbench, one Fixed-Timestep Loop tick). In each jump it asks three questions in order:

1. **What forces act right now?** Drive force, drag, rolling resistance, grade.
2. **So what is the acceleration right now?** Net force divided by mass.
3. **Pretend that acceleration stays the same for the whole jump.** Then the new speed is the old speed plus "acceleration × time", and the distance covered is the average speed × time.

Step 3 is the whole trick, and its one weakness: the acceleration is frozen for $\Delta t$. When it really does stay constant the answer is exact. When it changes during the jump (drag grows with speed), the answer is slightly off, and more so for bigger jumps. Slice 09 measures how much.

## 2. Worked numeric examples

### Example A: a constant push (fully worked)

A 1,650 kg car is pushed by a constant net force of 3,300 N. Take $\Delta t = 1$ s, starting from rest.

- Acceleration: $a = F/m = 3{,}300 / 1{,}650 = 2$ m/s². It never changes.
- Step 1: $v_1 = 0 + 2 \times 1 = 2$ m/s. Average speed over the step $= (0 + 2)/2 = 1$ m/s, so $x_1 = 0 + 1 \times 1 = 1$ m.
- Step 2: $v_2 = 2 + 2 = 4$ m/s; $x_2 = 1 + \tfrac{2 + 4}{2} \times 1 = 4$ m.
- Step 3: $v_3 = 6$ m/s; $x_3 = 4 + \tfrac{4 + 6}{2} = 9$ m.

Carry on to step 5: $v_5 = 10$ m/s and $x_5 = 25$ m. The textbook formula $x = \tfrac12 a t^2 = \tfrac12 \cdot 2 \cdot 5^2 = 25$ m agrees exactly. **Exact identity:** with constant acceleration, "average of start and end speed × time" is the exact distance, whatever $\Delta t$ is. Production's `integrateLongitudinal(state, 2, 1)` returns the same five pairs bit for bit (reproduced by *Slice 08, worked example A*), and T0's oracle test `correctness: constant 2 m/s² for 5 s from rest covers x = ½at² = 25 m` checks the 60 Hz version.

### Example B: the EV's first three steps at full throttle (partially worked)

Now the real model, flat road, $\Delta t = 1/60$ s. The EV motor gives 400 N·m; through the 9:1 reduction at 95 % efficiency that is $400 \times 9 \times 0.95 = 3{,}420$ N·m at the wheels, and $3{,}420 / 0.32 = 10{,}687.5$ N at the 0.32 m tyre. Rolling resistance is $C_{rr} m g = 0.012 \times 1{,}650 \times 9.81 = 194.238$ N. Drag is $k v^2$ with $k = \tfrac12 \rho C_d A = 0.5 \times 1.225 \times 0.28 \times 2.3 = 0.39445$ kg/m.

| Step | Speed at start $v_n$ (m/s) | Drag $-k v_n^2$ (N) | Net force (N) | $a_n$ (m/s²) | $v_{n+1}$ (m/s) | $x_{n+1}$ (m) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 0 | 0 | 10,493.262 | 6.35955273 | 0.105992545 | 0.000883271212 |
| 2 | 0.105992545 | −0.00443142 | 10,493.2576 | 6.35955004 | 0.211985046 | 0.00353308448 |
| 3 | 0.211985046 | ? | ? | ? | ? | ? |

Fill in row 3 yourself, then open the answer.

<details>
<summary>Row 3</summary>

Drag $= -0.39445 \times 0.211985046^2 = -0.0177257$ N. Net $= 10{,}687.5 - 194.238 - 0.0177257 = 10{,}493.2443$ N. $a_2 = 10{,}493.2443 / 1{,}650 = 6.35954198$ m/s². $v_3 = 0.211985046 + 6.35954198/60 = 0.317977413$ m/s. $x_3 = 0.00353308448 + \tfrac12(0.211985046 + 0.317977413)/60 = 0.0079494383$ m.

At step 1 the car is at rest, so rolling resistance acts as static friction and simply cancels 194.238 N of the push (the Zero-Speed Clamp from [Slice 02](../index.html#slice-02)); from step 2 it is kinetic friction of the same size. The workbench's store reproduces all three rows to round-off (relative 1e-14): *Slice 08, worked example B*.

</details>

Notice how little the acceleration changes in three steps: drag is tiny at walking pace. That is why the constant-acceleration pretence is so good here, and why it gets worse at motorway speed, where drag is hundreds of newtons and changes quickly.

## 3. The maths

One idea carries the whole slice: **a rate times a time gives a change.** It is used twice, once for speed and once for distance.

### Variable table

The same table appears in the lesson and the lab (contract R6.2).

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

### Equation 1: the velocity update

1. **Intuition.** Acceleration is "speed gained per second". Over a short time, speed gained ≈ acceleration × time.
2. **Engineering question.** Given the force on the car now, what is its speed one tick later?
3. **Minimal example.** $a = 2$ m/s² for $\Delta t = 1$ s adds 2 m/s (Example A).
4. **Variables.** $v_n$, $a_n$, $\Delta t$, $v_{n+1}$ from the table.
5. **Equation.**

   $$v_{n+1} = v_n + a_n\,\Delta t, \qquad a_n = \frac{F_n}{m}$$

   **Units:** m/s = m/s + (m/s²)(s) ✓; and N/kg = (kg·m/s²)/kg = m/s² ✓.
6. **Hand calculation.** Example B, step 1: $v_1 = 0 + 6.35955273 \times \tfrac{1}{60} = 0.105992545$ m/s.
7. **Derivation.** The *average* acceleration over a step is, by definition, the change in speed divided by the time it took: $\bar a = (v_{n+1} - v_n)/\Delta t$. That is an **exact identity**. Rearranged: $v_{n+1} = v_n + \bar a\,\Delta t$, also exact. The workbench does not know $\bar a$, because it would need the force at every instant inside the step. So it uses the acceleration at the start, $a_n$, in its place. That substitution is the **explicit Euler step**, and it is a **numerical approximation**: exact when the acceleration really is constant over the step, slightly wrong when it is not.
8. **Implementation.** Next section, line 117.
9. **Limits.** The error per step comes from $a$ changing inside the step. Over many steps it adds up to a total error proportional to $\Delta t$ ("first order"); see "Model Assumptions and Limitations" for a measured example. Slice 09 is about measuring it properly.

### Equation 2: the distance update

1. **Intuition.** Speed is "metres per second", so distance ≈ speed × time. But which speed: the one at the start of the step, or the end? Neither: the average.
2. **Engineering question.** How far does the car move during one tick?
3. **Minimal example.** From 0 to 2 m/s in 1 s at constant acceleration, the car moves 1 m (Example A), not 0 m (start speed) or 2 m (end speed).
4. **Variables.** $x_n$, $v_n$, $v_{n+1}$, $\Delta t$.
5. **Equation.**

   $$x_{n+1} = x_n + \tfrac12\,(v_n + v_{n+1})\,\Delta t$$

   **Units:** m = m + (m/s)(s) ✓.
6. **Hand calculation.** Example B, step 1: $x_1 = 0 + \tfrac12(0 + 0.105992545) \times \tfrac{1}{60} = 0.000883271$ m.
7. **Derivation.** Distance is the area under the speed–time graph. If the acceleration is constant across the step, speed rises in a straight line from $v_n$ to $v_{n+1}$, and the area under a straight line is a trapezoid: width $\Delta t$, average height $\tfrac12(v_n + v_{n+1})$. That is an **exact identity** under the **engineering assumption** that acceleration is constant within the step. It is why Example A gives exactly $\tfrac12 a t^2$ at any step size.
8. **Implementation.** Next section, line 123.
9. **Limits.** Same assumption as Equation 1: if $a$ changes inside the step, the speed graph is curved and the trapezoid is not exact.

### What kind of method is this?

Velocity uses the start-of-step acceleration (explicit Euler); distance uses the trapezoid of the old and new speeds. Because the acceleration is never re-evaluated inside the step, the method as a whole is **first order**: halve $\Delta t$ and the error at a fixed time roughly halves. It is *not* "semi-implicit Euler", which would advance distance with the new speed alone ($x_{n+1} = x_n + v_{n+1}\Delta t$); the code comment says so explicitly since D1 (#42). The lab's sabotage exercise shows what changes if you make that swap.

Reproduced by: *Slice 08, worked example A* and *worked example B* in `scripts/__tests__/slice-08-numbers.test.mjs`.

## 4. Code walkthrough

The update lives in one pure function, [`integrateLongitudinal`, `vehicleDynamics.ts` L110–126](https://github.com/gwho/animatable/blob/08ddbee786ccf4f3c7fb1e9aa74ca26440450fca/src/physics/vehicleDynamics.ts#L110-L126):

```ts
export function integrateLongitudinal(
  state: LongitudinalState,
  accelerationMps2: number,
  dt: number,
): LongitudinalState {
  const v0 = finiteOr(state.velocityMps, 0);
  const step = Math.max(0, finiteOr(dt, 0));
  let v1 = v0 + finiteOr(accelerationMps2, 0) * step;

  const s0 = signWithDeadband(v0);
  if (s0 !== 0 && signWithDeadband(v1) !== s0) v1 = 0;
  if (signWithDeadband(v1) === 0) v1 = 0;

  state.distanceM = finiteOr(state.distanceM + 0.5 * (v0 + v1) * step, 0);
  state.velocityMps = v1;
  return state;
}
```

Line by line:

- **L115** `v0` is $v_n$. `finiteOr` replaces a NaN or infinite speed with 0, so one corrupt value cannot poison every later step ([Slice 01](../index.html#slice-01)).
- **L116** `step` is $\Delta t$, clamped to be non-negative and finite: time never runs backwards.
- **L117** `v1 = v0 + a·Δt` is **Equation 1**. The acceleration arrives as an argument: this function never computes forces. Because it knows nothing about engines or drag, it can be tested with a hand-chosen `a` (Example A), which is this slice's software idea: a pure step function checked against a hand calculation.
- **L119–121** The Zero-Speed Clamp from [Slice 02](../index.html#slice-02): if the speed would change sign in one step (a coasting car "overshooting" zero and rolling backwards), it stops at exactly 0 instead. A tiny speed inside the deadband also becomes 0.
- **L123** `x += ½(v0 + v1)·Δt` is **Equation 2**, using `v1` *after* the clamp, so a car that stops mid-step covers only the area down to zero.
- **L124–125** The new speed is written back into the same object and returned. Mutating in place keeps the 60 Hz loop allocation-free ([ADR 0002](../../docs/adr/0002-fixed-timestep-dual-tier-store.md)).

Where does $a_n$ come from? [`computeLongitudinalForces`, L55–89](https://github.com/gwho/animatable/blob/08ddbee786ccf4f3c7fb1e9aa74ca26440450fca/src/physics/vehicleDynamics.ts#L55-L89) adds the four forces at the *current* speed (L66–79) and divides by mass (L87). The store wires the two together in [`integrateVehicle`, `simulationStore.ts` L194–196](https://github.com/gwho/animatable/blob/08ddbee786ccf4f3c7fb1e9aa74ca26440450fca/src/physics/simulationStore.ts#L194-L196):

```ts
const forces = computeLongitudinalForces(wheelTorqueNm, vehicle.velocityMps, controls.gradePercent, VEHICLE_PARAMS, vehicle.forces);
integrateLongitudinal(vehicle, forces.accelerationMps2, dt);
vehicle.accelerationMps2 = forces.accelerationMps2;
```

The order is the definition of "explicit": forces are computed from the speed **before** the step, then the step is taken. In [`stepOnce`, L251–281](https://github.com/gwho/animatable/blob/08ddbee786ccf4f3c7fb1e9aa74ca26440450fca/src/physics/simulationStore.ts#L251-L281) the same order holds one level up: the drivetrain computes wheel torque from the start-of-step speed (L268–273), then `integrateVehicle` steps the car (L275), then time advances by `dt` (L279). `store.step()` defaults `dt` to `FIXED_DT` = 1/60 s ([L360–366](https://github.com/gwho/animatable/blob/08ddbee786ccf4f3c7fb1e9aa74ca26440450fca/src/physics/simulationStore.ts#L360-L366)).

## Why Not the Obvious Way?

| Obvious approach | What goes wrong here | What the codebase does instead | Where (file:lines) |
| --- | --- | --- | --- |
| Compute position directly with $x = \tfrac12 a t^2$ every frame | Only true when $a$ never changes. Drag, gear changes and the torque curve change $a$ all the time, so the formula is simply wrong for the car | Steps the state forward one tick at a time from the current forces | `vehicleDynamics.ts` L110–126 |
| Step by the real time since the last browser frame | Frame times jitter, so two runs differ; a long pause gives one giant, inaccurate step | Fixed 1/60 s steps from an accumulator, so every run is identical (Fixed-Timestep Loop, ADR 0002) | `simulationStore.ts` L46, L368–384 |
| Distance with the start speed, $x \mathrel{+}= v_n\,\Delta t$ | Under-counts every accelerating step by $\tfrac12 a\,\Delta t^2$: Example A would give 20 m instead of 25 m | The trapezoid, $\tfrac12(v_n + v_{n+1})\Delta t$, exact for constant $a$ | `vehicleDynamics.ts` L123 |
| Distance with the new speed, $x \mathrel{+}= v_{n+1}\Delta t$ ("semi-implicit Euler") | Over-counts: Example A gives 30 m. Its real strength, energy behaviour in oscillators, buys nothing for a car that only speeds up or coasts | The trapezoid | `vehicleDynamics.ts` L123 |
| A higher-order method such as RK4 | Four force evaluations per step, and the drivetrain's state changes (clutch, shifts, stalls) do not fit a method that re-evaluates mid-step. At 60 Hz the simple method is already within 0.16 m over a 2.2 km coast-down | First-order explicit step, with its error measured (Slice 09) and its discontinuities handled as events (Slice 11) | `vehicleDynamics.ts` L96–109 (comment) |

## Common Misconceptions

- **"The simulator solves F = ma exactly."** It solves it approximately, one frozen-acceleration step at a time. It is exact only while the acceleration is constant (Example A).
- **"The integrator is semi-implicit Euler."** It is not; that name was corrected in D1 (#42). Semi-implicit Euler moves distance with the new speed alone and would make Example A 30 m.
- **"The acceleration readout is the acceleration at the end of the step."** `vehicle.accelerationMps2` is $a_n$, the value used *during* the step, computed from the start-of-step speed (`simulationStore.ts` L194–196).
- **"A smaller step is always better."** At constant acceleration it changes nothing: 25 m at any $\Delta t$. Where forces do change, smaller steps help, but cost more steps per second; the workbench fixes $\Delta t$ = 1/60 s so results are repeatable.
- **"Average speed over a step is the average of start and end speed."** Only when speed changes linearly, that is when acceleration is constant. That is exactly the assumption the method makes.

## Model Assumptions and Limitations

- **Valid range:** one straight line of motion (longitudinal only), $0 < \Delta t \le 0.1$ s (`MAX_STEP_DT`, `simulationStore.ts` L48; the store clamps larger requests). The force model's own limits (Slices 02 and 11) still apply.
- **Sign conventions:** $x$ and $v$ positive forward. Forces positive forward: drag and rolling resistance oppose the motion, grade force is negative uphill.
- **Boundary conditions:** starts from the state you give it; at $v = 0$ rolling resistance acts as static friction, and a sign change within one step becomes an exact stop (Zero-Speed Clamp, L119–121).
- **Numerical stability:** the bound below is an **exact identity** for the linearised problem; applying it to drag is an **engineering assumption**, checked here. For drag alone, $a = -k v^2/m$ changes with speed at the rate $|\partial a/\partial v| = 2k|v|/m$ (read $\partial a/\partial v$ as "how much $a$ changes per 1 m/s change in $v$"), and explicit Euler stays stable while $\Delta t < 2/|\partial a/\partial v| = m/(k\,|v|)$ (the standard limit for a decaying rate; beyond it each step overshoots and the error grows). At the EV's top speed, 67 m/s, that is $1{,}650/(0.39445 \times 67) \approx 62$ s, far above 0.1 s. The workbench is nowhere near the edge. Even past it, this code could not oscillate through zero speed: the Zero-Speed Clamp (L119–121) turns an overshoot through zero into a stop.
- **Where it stops being reliable:** when the acceleration changes a lot *within* one step. Demonstration: a coast-down from 30 m/s on flat ground with no drive force. The **exact** stopping distance (closed form, T0's oracle) is $\frac{m}{2k}\ln\!\left(1 + \frac{k v_0^2}{C_{rr} m g}\right) = 2{,}174.04$ m. Calling `integrateLongitudinal` directly with larger steps:

  | $\Delta t$ (s) | Euler distance (m) | Short by (m) | Relative |
  | --- | --- | --- | --- |
  | 1/60 | 2,173.890 | 0.155 | 7.1e-5 |
  | 0.5 | 2,169.406 | 4.638 | 2.1e-3 |
  | 1 | 2,164.768 | 9.276 | 4.3e-3 |
  | 2 | 2,155.490 | 18.554 | 8.5e-3 |

  Each halving of $\Delta t$ halves the shortfall (ratios 2.000): the **numerical approximation** is first order, as stated in §3. It always falls short here, because the start-of-step speed is the highest in the step, so drag is over-estimated. Step-size effects like this, and the discontinuities that make them worse (torque cliffs, shifts), are Slices 09 and 11.

Reproduced by: *Slice 08: coast-down limitation* in `scripts/__tests__/slice-08-numbers.test.mjs`.

## Check yourself

Six skills: explain, hand-calculate, read code, predict a change, spot a wrong implementation, say where the model fails. The objective each question checks is in brackets.

1. **Explain** (objectives 2, 3). Why is Example A exact at any $\Delta t$, while the coast-down is not? Give the units of $a\,\Delta t$ and of $\tfrac12(v_n + v_{n+1})\Delta t$.
2. **Hand-calculate** (objective 1). A 1,000 kg cart starts at rest with a constant net force of 500 N. Take two steps of $\Delta t$ = 0.5 s. What are $v$ and $x$ after each step?
3. **Read code** (objective 2). In `integrateLongitudinal` ([`vehicleDynamics.ts` L110–126](https://github.com/gwho/animatable/blob/08ddbee786ccf4f3c7fb1e9aa74ca26440450fca/src/physics/vehicleDynamics.ts#L110-L126)), which line makes the distance update a trapezoid rather than a rectangle, and which value of the speed does it use?
4. **Predict a change** (objective 3). The 30 m/s coast-down at $\Delta t$ = 1/60 s falls 0.155 m short of the exact 2,174.04 m. Roughly how short does it fall at $\Delta t$ = 1/30 s, and why?
5. **Spot a wrong implementation** (objective 4). A colleague writes `x += vNext * dt` "because the new speed is more up to date". Which of the lab's stage 2 failing tests prove the model *wrong*, rather than merely *changed*, and what does Example A give?
6. **Where the model fails** (objectives 3, 4). Name one situation in the workbench where a frozen-acceleration step is least trustworthy, and say how you would see it.

<details>
<summary>Answers</summary>

1. In Example A the acceleration never changes, so speed rises in a straight line and the trapezoid's average of start and end speed *is* the true average speed: no approximation is made (**exact identity**). In the coast-down drag depends on $v^2$, so the acceleration changes within each step and freezing it at $a_n$ is a **numerical approximation**. Units: $a\,\Delta t$ is (m/s²)·s = m/s, a speed change; $\tfrac12(v_n + v_{n+1})\Delta t$ is (m/s)·s = m, a distance.
2. $a = 500/1{,}000 = 0.5$ m/s². Step 1: $v_1 = 0 + 0.5 \times 0.5 = 0.25$ m/s, $x_1 = 0 + \tfrac12(0 + 0.25)\times 0.5 = 0.0625$ m. Step 2: $v_2 = 0.25 + 0.25 = 0.5$ m/s, $x_2 = 0.0625 + \tfrac12(0.25 + 0.5)\times 0.5 = 0.25$ m, the same as $\tfrac12 a t^2 = \tfrac12 \times 0.5 \times 1^2$ because the force is constant.
3. L123: `state.distanceM = finiteOr(state.distanceM + 0.5 * (v0 + v1) * step, 0)`. It uses both the start speed `v0` and the new speed `v1`, the one already clamped by the Zero-Speed Clamp on L119–121; that average is what makes it a trapezoid.
4. About 0.309 m, double the shortfall. The method is first order: the error is proportional to $\Delta t$, so doubling the step doubles it (the table in Model Assumptions and Limitations shows ratios of 2.000).
5. The two `correctness:` oracles, "constant 2 m/s² … 25 m" and "coast-down … 2,174.04 m": they compare with closed-form answers, while the two `characterisation:` baselines only say the output moved. Example A gives 30 m instead of 25 m, because every step counts the whole step at its fastest speed. This is semi-implicit Euler's distance rule (Why Not the Obvious Way?).
6. Wherever the acceleration jumps or changes sharply within one step: a gear shift's 300 ms torque cut, a stall, or the EV torque cliff at base speed with field weakening off. You see it as a distance or speed that changes when you change $\Delta t$, or as chatter in a readout from step to step. Slice 09 measures that error and Slice 11 handles the jumps as events.

</details>

Reproduced by: *Slice 08: tutorial check yourself* in `scripts/__tests__/slice-08-numbers.test.mjs`.
