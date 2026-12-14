# Slice 08: Stepping Time Forward: from F = ma to Code

> **Pinned commit:** every code link below points at [`08ddbee`](https://github.com/gwho/animatable/tree/08ddbee786ccf4f3c7fb1e9aa74ca26440450fca) on `master`. The code on `master` may have moved since; the links will not. Contract revision: [`454fed0`](https://github.com/gwho/animatable/blob/454fed0/docs/specs/phase-2-course-contract.md).
>
> **Course map:** [HTML](../index.html#slice-08) · Previous: [Slice 07](../index.html#slice-07) · Next: [Slice 09](../index.html#slice-09)

This tutorial is for **reading and deriving**: you work the numbers by hand, derive the update rule the workbench uses, and then find each line of it in the code. The lesson lets you explore and predict; the lab has you rebuild and test it. The central engineering question is: **how does the workbench turn a force into motion?**

**Prerequisites:** [Slice 01](../index.html#slice-01) (units and the `VehicleKinematics` shape) and [Slice 02](../index.html#slice-02) (pure solvers and the Zero-Speed Clamp). No calculus is assumed; the [maths reference](../math/README.md) gains this slice's entries.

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

Every number below is reproduced by `node --test scripts/__tests__/slice-08-numbers.test.mjs` (part of `npm run test:scripts`), which loads the production code at this commit.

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
