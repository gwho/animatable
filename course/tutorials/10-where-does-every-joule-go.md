# Slice 10: Where Does Every Joule Go? The Energy Ledger

> **Pinned commit:** every code link below points at [`ff3f11f`](https://github.com/gwho/animatable/tree/ff3f11ff47960d6ba714f13bc4cc74544f32fbb8) on `master`, the merge of the energy ledger ([#85](https://github.com/gwho/animatable/pull/85), issue #84). It includes B9's exact shift times ([#83](https://github.com/gwho/animatable/pull/83), merged at `b958530`), which every ICE number here depends on. The code on `master` may have moved since; the links will not. Contract revision: [`ff3f11f`](https://github.com/gwho/animatable/blob/ff3f11ff47960d6ba714f13bc4cc74544f32fbb8/docs/specs/phase-2-course-contract.md).
>
> **Course map:** [HTML](../index.html#slice-10) · Previous: [Slice 09](../index.html#slice-09) · Next: [Slice 11](../index.html#slice-11)

This tutorial is for **reading and deriving**: you book where a car's energy goes, prove why the books balance, and learn why balanced books are not the same as right answers. The lesson lets you explore and predict; the lab has you build the booking function test-first and break it on purpose. The central engineering question is: **where does every joule go, and how do you know the books are right?**

**Prerequisites:** [Slice 08](../index.html#slice-08) (the explicit Euler step and the trapezoid distance) and [Slice 09](../index.html#slice-09) (error, order and the convergence test). New maths: work as force times displacement, and the discrete work–energy identity. The [maths reference](../math/README.md) gains this slice's entries.

**Related:** the energy ledger ([ADR 0011](https://github.com/gwho/animatable/blob/ff3f11ff47960d6ba714f13bc4cc74544f32fbb8/docs/adr/0011-energy-ledger-per-sub-interval.md)), B9 ([ADR 0010](https://github.com/gwho/animatable/blob/ff3f11ff47960d6ba714f13bc4cc74544f32fbb8/docs/adr/0010-ice-shift-events-split-the-step.md)), B3's torque-cliff split. Glossary: Energy Ledger, Constraint Work, Event Split, Work, Discrete Work–Energy Identity, Ledger Residual, Convergence Test.

## Learning objectives

After this slice you can:

1. **State** the vehicle energy balance with units and signs, and **hand-calculate** one step's ledger (tractive work, rolling work, kinetic energy) to 6 significant figures.
2. **Derive** the discrete work–energy identity $\Delta KE = \sum F_i\,\Delta x + W_c$ for explicit Euler with trapezoid distance, and **explain** why it makes the ledger close to rounding at every step size, including a positive constraint work.
3. **Measure** how the energy *allocation* converges with $\Delta t$ (about first order) while the *residual* stays near zero, and say which of the two a test of closure can and cannot detect.
4. **Diagnose** a ledger booked from end-of-step telemetry (wrong in steps an event splits) and a planted booking bug, and **write test-first** the function that books one sub-interval.

**Fading** (contract R8.2), the starting stage of each objective: 1 fully worked (Example A, lab stage 1); 2 partially worked (Example B, §3); 3 independent prediction (lesson §2–§4); 4 implement and debug (Example C, lab stages 2 and 3). Lab stage 4 is the transfer.

## Plan and time

| Increment | What you do | Arc steps | Estimate |
| --- | --- | --- | --- |
| 1 | Tutorial §1–§3: intuition, three worked examples, the maths | Understand, Calculate | 20 min |
| 2 | Tutorial §4 code walkthrough, lesson (energy map, both ledgers, step-size explorer) | Predict, Implement | 20 min |
| 3 | Lab stages 1–3: prediction, sabotage, reconstruction | Verify, Diagnose | 20 min |
| 4 | Lab stage 4 transfer, check yourself | Transfer | 15 min |
| | **Required total** (the L3 notes are optional) | | **75 min** |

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
| 10 | Prediction | Lesson §2–§4, lab stage 1 |
| 11 | Verification exercise | Lab stages 1–3 |
| 12 | Transfer task | Lab stage 4 |
| 13 | Check yourself | Tutorial (end) and lesson |

Every number below is reproduced by `node --test scripts/__tests__/slice-10-numbers.test.mjs` (part of `npm run test:scripts`). It runs against the current `src/physics/`, so a later physics change that moves one of these numbers makes the test fail and forces the slice to be re-pinned. Every ledger value comes from the store's own ledger, `store.getEnergyLedger()`; the course never re-implements it.

## 1. Physical intuition

After a 10 s full-throttle launch the EV is moving at about 41 m/s and carries about 1.4 MJ of kinetic energy. The motor pushed much more than that through the tyres: 1.56 MJ. Where did the other 0.15 MJ go? About 0.10 MJ went into pushing air aside and 0.05 MJ into flexing the tyres. Neither comes back.

An **energy ledger** is a set of running totals, like a bank statement. Every push or drag on the car is a deposit or a withdrawal, and the balance is the kinetic energy. If you book every flow, the statement balances: what you have equals what came in minus what went out.

Two warnings, which are the real subject of this slice:

- **Books can balance and still be wrong.** If you book a withdrawal under the wrong heading, the total still matches. The ledger balancing tells you nothing was *lost*; it does not tell you each heading is *right*.
- **Books must be kept at the same rhythm as the money moves.** The ICE's gear shift cuts the engine's push partway through a 1/60 s step. If you book the whole step with the forces you see at its *end*, you miss the push before the shift, and the books are out by over a kilojoule in that one step.

## 2. Worked numeric examples

The default car: $m$ = 1,650 kg, $\tfrac12\rho C_d A$ = 0.394450 kg/m, rolling force $C_{rr}mg$ = 194.238 N while moving, flat road.

### Example A: the EV's first step (fully worked)

From rest, full throttle, $h = 1/60$ s.

1. **Forces at the start of the step** ($v_0 = 0$). Tractive: $\tau G \eta / r = 400 \times 9 \times 0.95 / 0.32$ = **10,687.5 N**. Rolling: **−194.238 N**. Aero: $-\tfrac12\rho C_d A\,v_0|v_0| = 0$.
2. **Acceleration:** $a = (10{,}687.5 - 194.238)/1{,}650$ = **6.359553 m/s²**.
3. **Euler velocity:** $v_1 = v_0 + a h$ = **0.1059925 m/s**.
4. **Trapezoid distance:** $\Delta x = \tfrac12(v_0 + v_1)h$ = **8.8327 × 10⁻⁴ m**.
5. **Work of each force:** $W_t = 10{,}687.5 \times 8.8327\times10^{-4}$ = **9.439961 J**; $W_{roll} = -194.238 \times 8.8327\times10^{-4}$ = **−0.171565 J**.
6. **Kinetic energy:** $\tfrac12 m v_1^2$ = **9.268396 J**.
7. **Balance:** $9.439961 - 0.171565 = 9.268396$ J. The residual $r = KE - \sum W$ is **0** to rounding.
8. **Upstream, outside the vehicle balance:** the motor drives the wheels, so the driveline loss is $W_t(1/\eta - 1)$ = **0.496840 J** with $\eta = 0.95$. The battery had to supply $W_t + 0.4968$ J.

Reproduced by: *Slice 10, worked example A* in `scripts/__tests__/slice-10-numbers.test.mjs`.

### Example B: the zero-speed stop (partially worked)

An EV coasting in N reaches $v_0$ = 0.0012030 m/s at the start of a 1/30 s step. Rolling and drag give $a$ = −0.117720 m/s², so the Euler velocity is $v_1^u = v_0 + a h$ = **−0.0027210 m/s**: backwards. A rolling tyre cannot push a car backwards, so the integrator stops the car: $v_1 = 0$ (the Zero-Speed Clamp of Slice 02). Then $\Delta x = \tfrac12 v_0 h$ = 2.005 × 10⁻⁵ m and $W_{roll}$ = **−0.0038945 J**.

The car only had $\tfrac12 m v_0^2$ = 0.0011940 J to lose. Complete the books: what constraint work $W_c$ makes them balance, and what is its sign?

<details>
<summary>Answer</summary>

$W_c = \tfrac12 m (v_0 + v_1)(v_1 - v_1^u) = \tfrac12 \times 1{,}650 \times 0.0012030 \times 0.0027210$ = **+0.0027005 J**, **positive**. Check: $-0.0038945 + 0.0027005 = -0.0011940$ J $= \Delta KE$ (drag adds only about −1 × 10⁻¹¹ J, far below the 7 significant figures shown). The rolling force was charged over the whole step's $\Delta x$, but a real car would stop partway through and the friction would then do no more work. The constraint gives the over-charge back. Positive constraint work does not create energy: it corrects the force-times-distance product. §3 shows where the formula comes from.

</details>

Reproduced by: *Slice 10, worked example B* in `scripts/__tests__/slice-10-numbers.test.mjs`.

### Example C: an ICE step split by the 1→2 upshift (implement and debug)

At 60 Hz the ICE's 135th step starts at $t_0$ = 2.233333 s with $v_0$ = 15.572349 m/s in gear 1. Gear 1 reaches 6,200 rpm at $v^*$ = 15.621353 m/s, inside this step, so B9 splits it ([ADR 0010](https://github.com/gwho/animatable/blob/ff3f11ff47960d6ba714f13bc4cc74544f32fbb8/docs/adr/0010-ice-shift-events-split-the-step.md)).

**Sub-interval 1** (full torque, gear 1). Forces at $v_0$: $F_t$ = 10,178.38 N, $F_{aero}$ = −95.653 N, $F_{roll}$ = −194.238 N, so $a_1$ = 5.993026 m/s². The onset is where the Euler velocity reaches $v^*$: $s^* = (v^* - v_0)/a_1$ = **8.1769 ms**. Distance $\Delta x_1 = \tfrac12(v_0 + v^*)s^*$ = **0.127534 m**. Work: $W_1 = (F_t + F_{aero} + F_{roll})\Delta x_1$ = **1,261.115 J**, of which tractive **1,298.086 J**.

**Sub-interval 2** (the shift has started: zero torque). Forces at $v^*$: $F_t$ = 0, $F_{aero}$ = −96.256 N, $a_2$ = −0.176057 m/s². Length $h_2 = h - s^*$ = 8.4898 ms; $v_1 = v^* + a_2 h_2$ = 15.619858 m/s; $\Delta x_2$ = **0.132616 m**. Work: $W_2$ = **−38.524 J**.

**Booked per sub-interval:** $W_1 + W_2$ = **1,222.591 J**, exactly the store's $\Delta KE$.

**Your turn: the end-of-step estimate.** After the step, the telemetry `ice.forces` shows only sub-interval 2: $F_t = 0$, $F_{aero} = −96.256$ N, $F_{roll} = −194.238$ N. Multiply their sum by the step's whole $\Delta x$ = 0.260149 m. What does that estimate book, and how far is it from $\Delta KE$?

<details>
<summary>Answer</summary>

$(0 - 96.256 - 194.238) \times 0.260149$ = **−75.57 J**. The store's $\Delta KE$ is +1,222.59 J, so the estimate is **1,298.16 J short** (106 % of $\Delta KE$), about the tractive work of sub-interval 1, which the end-of-step forces cannot see. This is not a physics error: it is a booking error. The ledger books each sub-interval inside the integrator instead (§4).

</details>

Reproduced by: *Slice 10, worked example C* in `scripts/__tests__/slice-10-numbers.test.mjs`.

## 3. The maths

### Variable table

The same table appears in the lesson and the lab (contract R6.2).

| Symbol | Meaning | SI unit | Code name |
| --- | --- | --- | --- |
| $m$ | Vehicle mass | kg | `params.vehicle.massKg` |
| $h$ | Length of one integration sub-interval (a whole step $\Delta t$ when nothing splits it) | s | `h` in `addSubIntervalWork` |
| $v_0$, $v_1$ | Speed at the start and end of the sub-interval (forward positive) | m/s | `v0`, `v1` |
| $v_1^u$ | Euler speed before any stop or snap: $v_0 + a h$ | m/s | `v1Unconstrained`, `eulerVelocity` |
| $\Delta x$ | Distance travelled in the sub-interval, $\tfrac12(v_0 + v_1)h$ | m | `dx` |
| $F_i$ | One force on the car: tractive, aero, rolling or grade (forward positive) | N | `forces.tractiveN`, `aeroN`, `rollingN`, `gradeN` |
| $W_i$ | Work done **on** the car by force $i$ since reset | J | `tractiveWorkJ`, `aeroWorkJ`, `rollingWorkJ`, `gradeWorkJ` |
| $W_c$ | Constraint work: the energy change of a stop or snap | J | `constraintWorkJ` |
| $KE$ | Kinetic energy, $\tfrac12 m v^2$ | J | `kineticEnergyJ` |
| $r$ | Ledger residual, $KE - \sum W$ | J | `ledgerResidualJ(l)` |

**Sign convention** (one rule for the whole slice): every $W$ is work done *on* the car. Positive adds kinetic energy; negative removes it. A force pointing the way the car moves does positive work. So in a forward run tractive work is positive and aero and rolling work are negative; in a reverse launch the tractive force and $\Delta x$ are both negative, and the tractive work is still positive. Climbing a grade, grade work is negative (the car gains potential energy); rolling back down it, grade work is positive. The model clamps the grade to 0–15 % (`MAX_GRADE_PERCENT`), so there is no forward downhill. The residual $r > 0$ means the books are short of work.

### Equation 1: work of a constant force

**Question:** how much energy does one force put into the car over one sub-interval?

$$W_i = F_i\,\Delta x$$

- **Dimensional check:** N × m = kg·m/s² × m = kg·m²/s² = J.
- **Label:** an **exact identity** of the scheme, because the scheme holds each force constant over the sub-interval. In continuous physics the work is $\int F\,v\,dt$ with a force that changes inside the step; the scheme's $F_i\Delta x$ differs from it by a **numerical approximation** error that shrinks with $h$ (Equation 3).
- **Hand calculation:** Example A, step 5.

### Equation 2: the discrete work–energy identity

**Question:** if we book every force, do the books balance, and if not, by how much?

Start from the three lines of the step (Slice 08): $v_1^u = v_0 + a h$ with $a = \sum F_i / m$; $v_1 = $ constrain($v_1^u$); $\Delta x = \tfrac12(v_0 + v_1)h$. Then:

$$\Delta KE = \tfrac12 m (v_1^2 - v_0^2) = \tfrac12 m (v_1 + v_0)(v_1 - v_0)$$

Split $v_1 - v_0 = (v_1^u - v_0) + (v_1 - v_1^u) = a h + (v_1 - v_1^u)$:

$$\Delta KE = \tfrac12 m (v_0 + v_1)\,a h + \tfrac12 m (v_0 + v_1)(v_1 - v_1^u)$$

The first term is $m a \cdot \tfrac12(v_0 + v_1)h = \left(\sum F_i\right)\Delta x$. So:

$$\Delta KE = \sum_i F_i\,\Delta x + W_c, \qquad W_c = \tfrac12 m (v_0 + v_1)(v_1 - v_1^u)$$

- **Dimensional check:** kg × m/s × m/s = kg·m²/s² = J, for both $\Delta KE$ and $W_c$.
- **Label:** an **exact identity** in real arithmetic. In floating point each product rounds, so the residual is a **numerical approximation** of zero: about $10^{-9}$ J after 10 s, growing slowly with the number of additions.
- **What it says:** when nothing is constrained, $v_1 = v_1^u$ and $W_c = 0$, so booking each force over the step's own $\Delta x$ balances the books exactly. That is why the ledger closes at *every* step size: the balance is a property of the scheme, not of its accuracy.
- **Hand calculation:** Example B ($W_c$ = +0.0027005 J); Example A ($W_c = 0$).

### Equation 3: allocation converges, closure does not tell you

**Question:** if the books always balance, how wrong can each heading be?

Each force is frozen at its start-of-step value, so each $W_i$ carries a first-order error: $W_i(h) \approx W_i^* + C_i h$. Halving $h$ halves that error, and the convergence test of Slice 09 measures it. For the EV's drag work over a 10 s launch:

| Step | EV drag work (J) | Change from the previous | Ratio of changes |
| --- | --- | --- | --- |
| 1/30 s | −100,944.756 | | |
| 1/60 s | −100,939.486 | 5.270 | |
| 1/120 s | −100,936.760 | 2.726 | 1.93 |
| 1/240 s | −100,935.341 | 1.420 | 1.92 |

- **Label:** the ratios are an **empirical relation** measured on this model: near 2, so about first order (Slice 09's $p = \log_2$ ratio gives 0.94 to 0.95). They are not exactly 2 because the higher-order terms are not yet negligible at these steps.
- **Meanwhile** every row's ledger closes: the largest |residual| at any of the five rates (30, 45, 60, 120, 240 Hz) is below $10^{-7}$ J. Closure and accuracy are different properties. The residual can never show you that the drag work moves by 9.4 J between 1/30 s and 1/240 s; only a convergence test (or an oracle) can.

Reproduced by: *Slice 10: closure is not accuracy* in `scripts/__tests__/slice-10-numbers.test.mjs`.

<details>
<summary>L3 (optional): why the constraint work is not a balancing term</summary>

It would be easy to "close" any ledger by defining one more entry as $KE - \sum W$. That entry always makes the residual zero and so can never detect a bug. The ledger never does this: `constraintWorkJ` is computed from its own formula, $\tfrac12 m (v_0 + v_1)(v_1 - v_1^u)$, from values the integrator already has, before the residual is checked. A bug that books the wrong distance (lab stage 2) therefore still shows up as a residual. The design rule is in ADR 0011: no unexplained balancing term.

</details>

## 4. Code walkthrough

The booking of one sub-interval is [`addSubIntervalWork`, `energyLedger.ts` L83–102](https://github.com/gwho/animatable/blob/ff3f11ff47960d6ba714f13bc4cc74544f32fbb8/src/physics/energyLedger.ts#L83-L102):

```ts
export function addSubIntervalWork(
  ledger: MutableVehicleEnergyLedger,
  forces: Readonly<ForceBreakdown>,
  v0: number,
  v1Unconstrained: number,
  v1: number,
  h: number,
  massKg: number,
  drivelineEfficiency: number,
): void {
  const dx = 0.5 * (v0 + v1) * h;
  const tractiveJ = forces.tractiveN * dx;
  ledger.tractiveWorkJ += tractiveJ;
  ledger.aeroWorkJ += forces.aeroN * dx;
  ledger.rollingWorkJ += forces.rollingN * dx;
  ledger.gradeWorkJ += forces.gradeN * dx;
  if (v1 !== v1Unconstrained) ledger.constraintWorkJ += 0.5 * massKg * (v0 + v1) * (v1 - v1Unconstrained);
  ledger.drivelineLossJ += tractiveJ * (1 / drivelineEfficiency - 1);
  ledger.kineticEnergyJ = 0.5 * massKg * v1 * v1;
}
```

- **L93** the trapezoid with the *constrained* $v_1$: the same $\Delta x$ the integrator moved the car (Equation 1).
- **L94–98** one accumulator per force. The signs come from the forces themselves; nothing here flips a sign.
- **L99** constraint work only when the integrator overrode the Euler speed, from Equation 2's closed form.
- **L100** the driveline loss, on the separate upstream boundary: it is not in the vehicle balance. This line is right only while the engine or motor drives the wheels. B11 ([#137](https://github.com/gwho/animatable/issues/137)) corrected it: see the two formulas under Model Assumptions.
- **L101** kinetic energy is *assigned*, not accumulated. If some velocity change elsewhere were not booked, KE would still be right and the sum of works would not, so the residual would expose it.

The residual is [`ledgerResidualJ`, L185–188](https://github.com/gwho/animatable/blob/ff3f11ff47960d6ba714f13bc4cc74544f32fbb8/src/physics/energyLedger.ts#L185-L188): `KE − ledgerWorkSumJ(l)`, where the sum runs over the seven vehicle works listed once in `VEHICLE_WORK_FIELDS` (L116–125).

**Who calls it, and when.** The ICE's step is an event loop ([`simulationStore.ts` L405–438](https://github.com/gwho/animatable/blob/ff3f11ff47960d6ba714f13bc4cc74544f32fbb8/src/physics/simulationStore.ts#L405-L438), B9). Each pass picks a sub-interval length `h`: the rest of the step, or the time to the upshift crossing (L421–426), or the time to the shift's end (L419–420). Then L431 integrates that sub-interval and passes `bookIce`, which calls `addSubIntervalWork` with the forces of *that* sub-interval. So Example C is booked as two sub-intervals, with full torque and then zero. L432 mirrors the clutch heat from the drivetrain, which keeps its own total.

The EV's torque-cliff split (B3) does the same inside the integrator: [`vehicleDynamics.ts` L361–373](https://github.com/gwho/animatable/blob/ff3f11ff47960d6ba714f13bc4cc74544f32fbb8/src/physics/vehicleDynamics.ts#L361-L373) calls the sink for the run-up to the cliff speed (L364) *before* `writeHeldForces` overwrites `forces` with the held forces (L371), then for the hold (L372). The other branch, where the car crosses the cliff speed, books its second sub-interval at [L397](https://github.com/gwho/animatable/blob/ff3f11ff47960d6ba714f13bc4cc74544f32fbb8/src/physics/vehicleDynamics.ts#L397).

This slice's software idea is the **conservation invariant as a test**: a property that must hold after every step, whatever the inputs. [`energyLedger.test.ts`](https://github.com/gwho/animatable/blob/ff3f11ff47960d6ba714f13bc4cc74544f32fbb8/src/physics/__tests__/energyLedger.test.ts) checks $|r| \le 10^{-6}\text{ J} + 10^{-12}\sum|W|$ after every step of every scenario. It pairs it with independent oracles (the hand-calculated first step, grade work against $-mg\sin\theta\,x$), because an invariant alone cannot catch a joule booked under the wrong heading.

## Why Not the Obvious Way?

| Obvious approach | What goes wrong here | What the codebase does instead | Where (file:lines) |
| --- | --- | --- | --- |
| Book each step from the telemetry at its end | After an event split, `ice.forces` describes only the last sub-interval. In Example C the estimate is 1,298 J short in one step; over 10 s it is off by 72.8 to 2,398.5 J depending on the rate, with no trend | Book each sub-interval inside the integrator, through a callback | `simulationStore.ts` L429–432 |
| Use $F \cdot v_1 \cdot h$ as the work | It is not the distance the integrator moved the car. From rest $v_1 h = 2\Delta x$, so the first step books twice $\Delta KE$ (lab stage 2) | Use the trapezoid $\Delta x$ the integrator used | `energyLedger.ts` L93 |
| Add a "losses" line equal to whatever does not balance | The books always balance, so no bug can ever show up | Compute every entry from its own formula; check the residual | `energyLedger.ts` L99 |
| Accumulate KE from the works | KE then equals ΣW by construction, and the residual is always zero | Assign KE from the speed, $\tfrac12 m v_1^2$ | `energyLedger.ts` L101 |
| Count clutch heat and driveline loss in the car's balance | The tractive work already is the energy that reached the road; adding the upstream losses would count them twice | Keep a separate upstream boundary | ADR 0011, `energyLedger.ts` L5–9 |

## Common Misconceptions

- **"The ledger closes, so the numbers are right."** Closure proves the bookkeeping matches the scheme. The drag work still moves by 9.4 J between 1/30 s and 1/240 s (Equation 3).
- **"Positive constraint work means the integrator created energy."** It corrects the force-times-distance product in a step that stops the car; the car still lost exactly $\tfrac12 m v_0^2$ (Example B).
- **"A smaller step fixes the end-of-step estimate."** Its error goes 856.8, 2,398.5, 436.2, 72.8, 114.9 J at 30, 45, 60, 120, 240 Hz: it does not shrink steadily, because the onset's position inside the step changes with $\Delta t$.
- **"If the tractive work is negative, so is the driveline loss."** The sign of $W_t$ says which way the power crosses the gears. The gears dissipate energy either way (Model Assumptions).
- **"Negative work is a loss."** Negative work removes kinetic energy, but grade work is negative while the car climbs and positive when it rolls back down: potential energy is stored, not lost.
- **"The state fingerprint would catch a ledger bug."** The ledger is not part of the simulation state, so the fingerprint cannot see it. Lab stage 2's bug fails 21 ledger tests and leaves the fingerprint green.
- **"The tractive work is the energy the battery or tank supplied."** It is what reached the road. Upstream of it are the driveline loss and, for the ICE, the clutch heat.

## Model Assumptions and Limitations

- **Valid range:** any step from 1/240 s to 1/30 s, aligned or not (0.0173 s is tested); both cars, forward and reverse, on grades; through B9 shift splits, B3 cliff splits, B2's latched neutral, the zero-speed stop, the park pawl and `setVehicleSpeed`. The closure tolerance $10^{-6}$ J + $10^{-12}\sum|W|$ is justified by round-off: about $10^5$ additions of values up to $10^6$ J leave residuals near $10^{-8}$ J (**engineering assumption**; [ADR 0011](https://github.com/gwho/animatable/blob/ff3f11ff47960d6ba714f13bc4cc74544f32fbb8/docs/adr/0011-energy-ledger-per-sub-interval.md) measured the largest as 3.4 × 10⁻⁷ J over 30 s runs of eight scenarios at six step sizes, reproduced by `energyLedger.test.ts`'s tolerance checks rather than by this slice's tests).
- **Sign conventions:** as in §3. The driveline loss is **never negative**: a gearbox dissipates energy whichever way the power crosses it. While the machine drives the wheels, it is $W_t(1/\eta - 1)$. While the wheels drive the machine (a car rolling back against the drive, so $W_t < 0$), the wheels put $|W_t|$ in, $\eta|W_t|$ arrives, and the loss is $|W_t|(1 - \eta)$. Both hold for a drivetrain with no rotating inertia, as in this slice; Slice 14a adds the inertia.
- **Corrected by B11 ([#137](https://github.com/gwho/animatable/issues/137), [ADR 0015](../../docs/adr/0015-gear-loss-follows-the-power-flow.md)):** this page used to say that a negative loss was "a limit of the constant-efficiency model, not a bug". It was a bug: the code used the first formula in both directions, so a car rolling back gained energy in its gears. The code in §4 is the version at ff3f11f, which has it; [`drivelineLossJ` in `driveline.ts`](https://github.com/gwho/animatable/blob/8687e69038ad544c877e32c3bf70ba9b4c8d6b96/src/physics/driveline.ts) is the corrected one. Example: the EV in D at throttle 0.15 rolls back down a 15 % grade for 5 s at 60 Hz. $W_t$ = −5,821.4 J, so the loss is 5,821.4 × 0.05 = **291.1 J**; the old formula gave −306.4 J for the same work.
- **Boundary conditions:** every total is zero at reset (`store.reset()`), and each store has its own ledger.
- **Two boundaries:** the vehicle balance covers the car body as a point mass. Driveline loss (η = 0.88 ICE, 0.95 EV) and clutch heat are upstream and reported only.
- **Where it stops being reliable:** the *allocation*, not the balance. The scheme freezes each force for a step, so every heading has a first-order error, and the model's physics (constant drag coefficient, no rotating inertia, an instant park-pawl stop that books up to ½ × 1,650 × 0.5² = 206 J as park-pawl work) is not checked against real vehicles here. No measured energy data for this car exists in the repository (contract R14.2). Demonstration: §3's table, where every row closes and the drag work still moves.

Reproduced by: *Slice 10: sign convention* and *closure is not accuracy* in `scripts/__tests__/slice-10-numbers.test.mjs`.

## Check yourself

Six skills: explain, hand-calculate, read code, predict a change, spot a wrong implementation, say where the model fails. The objective each question checks is in brackets.

1. **Explain** (objective 2). Why does the ledger close at 1/30 s just as well as at 1/240 s?
2. **Hand-calculate** (objective 1). From rest at $h = 1/30$ s, what are $W_t$, $W_{roll}$ and $KE$ after the EV's first step?
3. **Read code** (objective 4). In `addSubIntervalWork`, why is L101 an assignment (`=`) and not `+=`?
4. **Predict a change** (objective 3). At 1/480 s, about how much would the EV's 10 s drag work change from the 1/240 s value, and would the residual change?
5. **Spot a wrong implementation** (objective 4). A colleague books the ICE once per step with the end-of-step forces. Which steps go wrong, and roughly by how much at 60 Hz?
6. **Where the model fails** (objective 3). Name one thing the ledger's residual cannot detect and one test that can.

<details>
<summary>Answers</summary>

1. Because of the discrete work–energy identity: with $\Delta x = \tfrac12(v_0 + v_1)h$ and $\sum F = m a$, $\sum F\,\Delta x = \Delta KE$ exactly when nothing is constrained, and the constraint work is booked from its own formula otherwise. That holds for any $h$; only round-off remains.
2. $v_1$ = 0.2119851 m/s, $\Delta x$ = 0.0035331 m, $W_t$ = 37.7598 J, $W_{roll}$ = −0.6863 J, $KE$ = 37.0736 J. Doubling $h$ quadruples them: $\Delta x \propto h^2$ from rest.
3. So that KE comes from the speed, independently of the works. If KE were accumulated from the same increments, the residual would be zero by construction and could not catch a missing or wrong booking.
4. About half the last change, 1.42 / 2 ≈ 0.7 J (first order). The residual stays at round-off level, near $10^{-9}$ J.
5. The steps an upshift splits (the onset and the end of each shift: six in a 10 s launch). In Example C's onset step it books −75.57 J instead of +1,222.59 J, 1,298 J short; over 10 s at 60 Hz the end-of-step estimate's KE − ΣW is +436.2 J (the ledger's own residual stays near $10^{-9}$ J).
6. A joule booked under the wrong heading (for example drag work too high and rolling work equally too low), or a first-order allocation error. An independent oracle (grade work against $-mg\sin\theta\,x$) or a convergence test (ratio near 2) can.

</details>

Reproduced by: *Slice 10, worked example A*, *worked example C*, *closure is not accuracy* and *lab 10 quoted numbers* in `scripts/__tests__/slice-10-numbers.test.mjs`.
