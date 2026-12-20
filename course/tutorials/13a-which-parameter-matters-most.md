# Slice 13a: Which Parameter Matters Most?

> **Pinned commit:** every code link below points at [`378c5c8`](https://github.com/gwho/animatable/tree/378c5c80fe9d7f076bca1b41a61f7c0fca32d526) on `master`. The parameters are injected through `SimParams` (P1, [#69](https://github.com/gwho/animatable/pull/69), [ADR 0007](https://github.com/gwho/animatable/blob/378c5c80fe9d7f076bca1b41a61f7c0fca32d526/docs/adr/0007-sim-params.md)); nothing in this slice changes the physics. The "before B9" numbers come from `a656374`, the `master` commit before B9 ([#83](https://github.com/gwho/animatable/pull/83)), through the historical fixture [`before-b9-mass-elasticity.json`](../../scripts/historical/before-b9-mass-elasticity.json) (added by this slice, so it is not at the pinned commit). Contract revision: [`162eb84`](https://github.com/gwho/animatable/blob/162eb84ce19952e1b65052f918cd2dd1d747b0b4/docs/specs/phase-2-course-contract.md).
>
> **Course map:** [HTML](../index.html#slice-13a) · Previous: [Slice 12](../index.html#slice-12) · Next: [Slice 13b](../index.html#slice-13b)

This tutorial is for **reading and deriving**: you define a dimensionless measure of "how much does this output care about that input", derive what it should be for the car's mass from two simple laws of motion, and then measure it on the simulator and explain every gap between theory and measurement. The lesson lets you explore and predict; the lab has you build the estimator test-first and diagnose a wrong one. Slice 13b turns the same measure into a ranking of all the parameters (a tornado chart). The central engineering question is: **a car 1 % heavier is how much slower, and why is the answer different for 0–100 km/h and for the quarter mile?**

**Prerequisites:** [Slice 08](../index.html#slice-08) (the Euler step), [Slice 09](../index.html#slice-09) (error, order of accuracy and the convergence test) and [Slice 11](../index.html#slice-11) (shift events inside a step). New maths: relative change, the elasticity as a normalised derivative, the central difference, and power laws on a log–log scale. The [maths reference](../math/README.md) gains this slice's entries. This slice opens **Track B** (vehicle realism).

**Related:** issue [#103](https://github.com/gwho/animatable/issues/103); research report R2 (the first mass elasticities, [`docs/research/R2-vehicle-parameter-provenance.md`](https://github.com/gwho/animatable/blob/378c5c80fe9d7f076bca1b41a61f7c0fca32d526/docs/research/R2-vehicle-parameter-provenance.md)); [ADR 0010](https://github.com/gwho/animatable/blob/378c5c80fe9d7f076bca1b41a61f7c0fca32d526/docs/adr/0010-ice-shift-events-split-the-step.md) (B9). Glossary: Elasticity, Central Difference, Power Law.

## Learning objectives

After this slice you can:

1. **Explain** an elasticity as a dimensionless sensitivity, and **hand-calculate** it from three runs with the central difference: the EV's 0–100 km/h time has $E$ = 1.023 for mass.
2. **Derive** the mass-scaling laws for a car pushed by a constant force and by a constant power, for a speed target and a distance target ($E$ = 1, ½, ⅓, −½, −⅓), state their assumptions, and **predict** which band a metric falls in.
3. **Measure and explain** the simulator's mass elasticities for 0–100 km/h, the 400 m time and the trap speed, for the EV and the ICE: check their convergence in perturbation size and step size, and account for the gaps from theory (rolling resistance, drag, fixed-length shifts) and for the old 0.955 artefact.
4. **Implement test-first** an `elasticity(run, p0, h)` estimator that drives the store through `SimParams`, and **diagnose** a wrong estimator from its symptoms.

**Fading** (contract R8.2), the starting stage of each objective: 1 fully worked (Example A); 2 partially worked (Example B); 3 independent prediction (lesson §1, §3 and §4); 4 implement and debug (Example C, lab stages 2 and 3). Lab stage 4 is the transfer.

**Assessment map** (contract R12.2), as check.item: objective 1 → 1.1, 1.2, 2.1, 3.1, 4.1; objective 2 → 2.2, 3.2, 4.2; objective 3 → 1.4, 2.4, 3.4, 4.4; objective 4 → 1.3, 1.5, 2.3, 2.5, 3.3, 3.5, 4.3, 4.5. Item 6 of every check asks where the model stops being reliable. Checks 1 and 4 are in this tutorial, check 2 in the lesson (§6), check 3 in the lab (end of stage 3).

## Plan and time

| Increment | What you do | Arc steps | Ends with | Estimate |
| --- | --- | --- | --- | --- |
| 1 | Tutorial §1–§3: intuition, three worked examples, the maths and the derivation | Understand, Calculate | Check 1 (tutorial, end of §3) | 25 min |
| 2 | Lesson: predict, then climb the ladder from theory to simulator, and test convergence | Predict, Verify | Check 2 (lesson §6) | 20 min |
| 3 | Lab stages 1–3: predict, diagnose the old artefact, build `elasticity` test-first | Implement, Diagnose | Check 3 (lab, end of stage 3) | 20 min |
| 4 | Tutorial §4 and the limits; lab stage 4, the transfer | Transfer | Check 4 (end of this tutorial) | 15 min |
| | **Required track** | | | **80 min** |

Optional depth (L3), outside the budget: the general proof that speed targets scale exactly with mass, and the Phase 3 bridge, in closed `<details>` blocks.

**Required and optional.** The 80 minutes above are the required track and are an author estimate, not a measured learner time: record your actual time per increment in your learning record. Optional, outside the budget: the L3 blocks; lesson §5 (the log–log plot, an extended example of what §3 and §4 already show); and the two optional wrong bodies in lab stage 3. Every check item stays answerable from the required track.

**Section map** (contract R5.1): objectives, prerequisites, intuition (§1), worked examples (§2), maths (§3), code walkthrough (§4), Why Not the Obvious Way?, Common Misconceptions and Model Assumptions and Limitations are here; prediction and check 2 are in the lesson; verification, check 3 and the transfer are in the lab; checks 1 and 4 are here.

## 1. Physical intuition

Add a passenger to the EV. Every newton of push now has 1 % more mass to accelerate, so you might expect every performance figure to get 1 % worse. Some do: the 0–100 km/h time gets about 1 % longer. But the quarter-mile time gets only about 0.38 % longer, and the speed at the line drops by about 0.30 %. Same car, same passenger, three different answers.

The reason is what each metric asks. "How long to reach 100 km/h?" asks for a **speed**: twice the mass with the same force means half the acceleration at every speed, so twice the time. "How long to cover 400 m?" asks for a **distance**: a heavier car is slower, but while it is slower it is also still covering ground, and distance grows faster than linearly with time, so the extra time is smaller. "How fast at 400 m?" falls with mass, but less than in proportion.

To compare these answers, and later to compare mass with drag or rolling resistance (Slice 13b), we need a number without units: the **elasticity**, the percentage change of the output per percentage change of the input. $E$ = 1 means "1 % more mass, 1 % more time"; $E$ = 0.38 means "1 % more mass, 0.38 % more time"; a negative $E$ means the output falls.

## 2. Worked numeric examples

All three examples use the default cars at full throttle from rest on a flat road, stepped at 60 Hz, with only the mass changed: $m_0$ = 1,650 kg, then $m_0(1 \pm h)$ with $h$ = 1 % (1,666.5 and 1,633.5 kg). Every number is reproduced by `node --test scripts/__tests__/slice-13a-numbers.test.mjs`.

### Example A: the EV's 0–100 km/h time (fully worked)

| Mass | 0–100 km/h time |
| --- | --- |
| $m_0(1 - h)$ = 1,633.5 kg | 4.973809 s |
| $m_0$ = 1,650 kg | 5.025222 s |
| $m_0(1 + h)$ = 1,666.5 kg | 5.076643 s |

1. The change across the two perturbed runs: $5.076643 - 4.973809$ = 0.102834 s.
2. As a fraction of the base time: $0.102834 / 5.025222$ = 0.020464, a 2.0464 % change.
3. The mass changed by $2h$ = 2 % between the two runs.
4. $E = 2.0464\,\% / 2\,\%$ = **1.023**.

A 1 % heavier EV takes about 1.023 % longer to reach 100 km/h: 0.051 s. Using the two perturbed runs, one on each side of $m_0$, is the **central difference**; it is more accurate than using one side (§3).

### Example B: the EV's 400 m time and trap speed (partially worked)

| Mass | 400 m time (ET) | Trap speed |
| --- | --- | --- |
| 1,633.5 kg | 13.293002 s | 47.618162 m/s |
| 1,650 kg | 13.343745 s | 47.473207 m/s |
| 1,666.5 kg | 13.394240 s | 47.329872 m/s |

1. ET: $(13.394240 - 13.293002)/(2 \times 0.01 \times 13.343745)$ = ____.
2. Trap: $(47.329872 - 47.618162)/(2 \times 0.01 \times 47.473207)$ = ____. Why is it negative?
3. Which theory band from §3 (½ or ⅓) is ET closer to?

<details><summary>Answers</summary>

- **Item 1:** $0.101238 / 0.266875$ = **0.379**.
- **Item 2:** $-0.288290 / 0.949464$ = **−0.304**: the heavier car crosses the line slower.
- **Item 3:** closer to ⅓ (constant power): most of the 13.3 s is spent above the EV's base speed of 16.76 m/s, where the motor delivers constant power. The launch (constant force, ½) pulls it up a little; drag pulls it down (§3, Equation 5 and the ladder in the lesson).

</details>

### Example C: a fixed-length event breaks the proportion (implement and debug)

The ICE's 0–100 km/h time has $E$ = **0.921**, not 1. Write down a hypothesis before reading on. Then test it: switch off drag and rolling resistance through `SimParams` (`dragCoefficient: 0`, `rollingResistanceCoefficient: 0`) and the ICE gives 5.743589 s and $E$ = 0.896; the EV gives the theory's 1 up to step error (1.0009 at 60 Hz, tending to 1 as the step shrinks).

**Symptom:** the ICE is less sensitive to mass than the theory's 1. **Cause:** the ICE shifts twice before 100 km/h, and each shift interrupts the drive for **0.3 s whatever the mass** (`ICE_SHIFT_DURATION_S`). Only the moving time scales with mass: $E \approx (5.743589 - 2 \times 0.3)/5.743589$ = **0.8955**, against the measured 0.896. Rolling resistance (proportional to mass) then adds about 0.025, which brings it to 0.921. The lab (stage 2) has you show that before B9 the same number depended on the perturbation size, and why.

## 3. The maths

### Variable table

| Symbol | Meaning | SI unit | Code name |
| --- | --- | --- | --- |
| $p$, $p_0$ | A parameter and its default value (here the mass $m$, $m_0$ = 1,650 kg) | kg for mass | `params.vehicle.massKg` |
| $y$ | An output metric: $t_{100}$, ET or $v_{trap}$ | s or m/s | `t100`, `quarterMile.timeS`, `quarterMile.trapSpeedMps` |
| $h$ | Relative perturbation of $p$ | 1 | `h` |
| $E$ | Elasticity of $y$ to $p$ | 1 | `elasticity(…)` |
| $F$ | Constant wheel force of the EV below base speed: 400 N·m × 9 × 0.95 / 0.32 m = 10,687.5 N | N | `tractiveN` |
| $P$ | Constant wheel power of the EV above base speed: $F v_b$ = 179,070.8 W | W | `EV_BASE_POWER_W` × efficiency |
| $v_b$ | EV base speed, 16.755161 m/s (4,500 rpm at the motor) | m/s | `evBoundarySpeedMps(4500)` |
| $X$ | Target distance, 400 m | m | `QUARTER_MILE_M` |
| $v^*$ | Target speed, 100 km/h = 27.7778 m/s | m/s | `100 / 3.6` |

### Equation 1: relative change and elasticity

$$E = \frac{\Delta y / y}{\Delta p / p} \;\longrightarrow\; E = \frac{p}{y}\frac{\partial y}{\partial p} = \frac{\partial \ln y}{\partial \ln p}$$

**Label:** a **definition** (exact identity). **Intuition:** the slope of $y$ against $p$ when both are measured in percent. **Units:** $(\Delta y/y)$ and $(\Delta p/p)$ are both dimensionless, so $E$ is a pure number, which is why elasticities of different outputs to different parameters can be compared at all (a raw derivative in s/kg cannot be compared with one in m/s per (kg/m³)). **Hand check:** if $y = c\,p^k$, then $\ln y = \ln c + k \ln p$ and $E = k$ exactly: for a power law the elasticity is the exponent, at every $p$.

### Equation 2: the central difference

$$E \approx \frac{y\big(p_0(1+h)\big) - y\big(p_0(1-h)\big)}{2h\,y(p_0)}$$

**Label:** a **numerical approximation** of Equation 1, second order in $h$: the $h^1$ error terms of the two sides cancel (Slice 09's order of accuracy, applied to a derivative). The one-sided **forward difference** $(y(p_0(1+h)) - y(p_0))/(h\,y(p_0))$ is first order. For Example A at $h$ = 1 % they give 1.023262 (forward), 1.023096 (backward) and 1.023179 (central). **Choosing $h$:** too large and the curvature of $y(p)$ biases it; too small and any output that only takes values on the step grid is divided by a tiny $2h$ (lab stage 2 shows $E$ collapsing to 0). Today's outputs are interpolated, so they are **piecewise smooth** in $m$ at a fixed step: at 60 Hz the EV's 0–100 km/h elasticity is 1.02259 for every $h$ from 0.0001 % to 0.1 % and 1.02318 at 1 %, a difference of 0.0006, the same size as the step error; at 960 Hz it stays between 1.02221 and 1.02228 for every $h$ from 0.0001 % to 5 %. The lesson's §4 shows the grid.

### Equation 3: speed targets scale exactly with mass

Newton's second law along the road, with a force that depends on speed but not on mass, $m\,\mathrm{d}v/\mathrm{d}t = F(v)$, gives the time to reach $v^*$:

$$t(v^*) = m \int_0^{v^*} \frac{\mathrm{d}v}{F(v)} \quad\Rightarrow\quad E_{t,m} = 1$$

**Label:** an **exact identity** of the model, under the **engineering assumptions** that nothing in $F$ depends on $m$ and nothing interrupts the drive. **Hand check:** constant force, $t = m v^*/F$ = 1,650 × 27.7778 / 10,687.5 = 4.29 s if the EV kept 10,687.5 N all the way (it does not above $v_b$; the two-phase closed form gives 4.848 s and the simulator at 60 Hz, with road load off, 4.844 s, and still has $E$ = 1, because $F(v)$ does not depend on $m$ above $v_b$ either). The integral shows why this holds for any $F(v)$: constant force, constant power, or any torque curve.

<details><summary>L3 (optional): what breaks Equation 3, term by term</summary>

Rolling resistance $C_{rr} m g$ is proportional to mass, so the net force $F(v) - C_{rr} m g$ falls when $m$ grows: $E = 1 + \overline{C_{rr} m g/(F - D - C_{rr} m g)}$, a time-weighted average over the run. At launch, $C_{rr} m g$ = 194.24 N against 10,687.5 N, so the extra is about $194.24/(10{,}687.5 - 194.24)$ = 0.0185; the measured value with drag removed is 1.0225 at 60 Hz (1.0217 at 960 Hz), a little more, because above $v_b$ the force falls and the ratio grows. Drag $D(v)$ does not depend on $m$, so it leaves $E$ = 1 for a speed target. A fixed-duration interruption (an ICE shift) adds time that does not scale with $m$, so it pulls $E$ below 1.
</details>

### Equation 4: distance targets, constant force

With constant force $F$ and no road load, $x = F t^2 / (2m)$, so to cover $X$:

$$t_X = \sqrt{\frac{2 m X}{F}} \;\Rightarrow\; E_{t_X,m} = \tfrac12, \qquad v_X = \sqrt{\frac{2 F X}{m}} \;\Rightarrow\; E_{v_X,m} = -\tfrac12$$

**Label:** **exact** for the idealised model (constant force, no road load, from rest). **Dimensional check:** $mX/F$ is kg·m / (kg·m/s²) = s², so $t_X$ is in s; $FX/m$ is (m/s²)·m = m²/s², so $v_X$ is in m/s.

### Equation 5: distance targets, constant power

With constant power $P$ and no road load, $m v\,\mathrm{d}v/\mathrm{d}t = P$ and $\mathrm{d}x/\mathrm{d}t = v$ give $m v^2\,\mathrm{d}v = P\,\mathrm{d}x$, so from rest $v^3 = 3 P x / m$. Then $\mathrm{d}x/\mathrm{d}t = (3P/m)^{1/3} x^{1/3}$ integrates to $\tfrac32 x^{2/3} = (3P/m)^{1/3}\,t$:

$$t_X = \tfrac32\,X^{2/3}\left(\frac{m}{3P}\right)^{1/3} \;\Rightarrow\; E_{t_X,m} = \tfrac13, \qquad v_X = \left(\frac{3 P X}{m}\right)^{1/3} \;\Rightarrow\; E_{v_X,m} = -\tfrac13$$

**Label:** **exact** for the idealised model (constant power from rest, no road load); the start from rest is an idealisation (it needs infinite force at $v = 0$). **Dimensional check:** $PX/m$ is W·m/kg = (kg·m²/s³)·m/kg = m³/s³, so $v_X$ is in m/s.

**The ladder.** The EV is a constant-force car up to $v_b$ and a constant-power car after it, so with no road load its ET elasticity sits between ⅓ and ½. Solving the two phases in closed form (constant force for $t_1 = m v_b/F$, $x_1 = m v_b^2/(2F)$, then Equation 5's integral from $v_b$) gives **0.38869** for ET and **−0.33948** for the trap speed (central difference at $h$ = 1 %, like the simulator; the exact derivatives are 0.38868 and −0.33946); the simulator with drag and rolling switched off converges to these (0.388694 and −0.339483 at 3,840 Hz, within 4e-6; 0.3889 and −0.3396 at 60 Hz). Switching road load back on gives 0.379 and −0.304: drag sets a top speed that does not depend on mass, which pulls both towards 0.

| Metric | Constant force | Constant power | EV, no road load | EV, default | ICE, default |
| --- | --- | --- | --- | --- | --- |
| 0–100 km/h time | 1 | 1 | 1.001 | 1.023 | 0.921 |
| 400 m time (ET) | ½ | ⅓ | 0.389 | 0.379 | 0.342 |
| Trap speed | −½ | −⅓ | −0.340 | −0.304 | −0.317 |

The first two columns are **theory** (exact under their assumptions); the last three are **measured** on the simulator at 60 Hz with $h$ = 1 %. They are not the same kind of statement, and the course never presents one as the other.

### Check 1 (end of increment 1)

1. *Physical meaning.* What does $E$ = −0.304 for the EV's trap speed tell an engineer, in one sentence?
2. *Hand calculation.* From the ICE's three 0–100 km/h times, 5.957634 s (1,633.5 kg), 6.013012 s (1,650 kg) and 6.068378 s (1,666.5 kg), compute the central-difference elasticity.
3. *Read the code.* In [`computeLongitudinalForces`](https://github.com/gwho/animatable/blob/378c5c80fe9d7f076bca1b41a61f7c0fca32d526/src/physics/vehicleDynamics.ts#L55-L89), which lines use the mass, and which of them would break Equation 3's assumption?
4. *Predict.* With drag and rolling switched off, what elasticity do you expect for the EV's time to 60 km/h? For its time to 50 m?
5. *Spot the bug.* A colleague computes `(yUp - yDown) / (h * y0)`. What does it return for Example A, and what is wrong?
6. *Where it stops being reliable.* Equation 5 says $v_X \propto m^{-1/3}$ for any distance. Why is the EV's trap speed elasticity not exactly −⅓ even with road load off?

<details><summary>Answers</summary>

1. A 1 % heavier EV crosses the 400 m line about 0.30 % slower (about 0.14 m/s, 0.52 km/h).
2. $(6.068378 - 5.957634)/(0.02 \times 6.013012)$ = 0.110744/0.120260 = **0.921**.
3. `gradeN = -m * g * Math.sin(theta)` and `rollingLimitN = … * m * g * …` (both proportional to $m$), and `accelerationMps2 = netN / m`. The rolling and grade lines break the assumption that the force does not depend on mass; the division by $m$ is Newton's law itself. On a flat road the grade term is 0.
4. Time to 60 km/h: **1** (a speed target, Equation 3; 60 km/h = 16.667 m/s is even below $v_b$, so it is a pure constant-force run, and the simulator gives 1.000000). Time to 50 m: between ½ and ⅓, close to ½, because the first $x_1 = m v_b^2/(2F)$ = 21.67 m are at constant force. The closed form gives 0.4753 (at $h$ = 1 %), the simulator 0.4756 at 60 Hz.
5. It divides by $h$ instead of $2h$, so it returns **2.046**, twice the elasticity. The perturbed runs are $2h$ apart.
6. The EV starts at constant force (Equation 4, $-\tfrac12$) and only later reaches constant power: the closed form for the two phases gives −0.33948, a little more negative than −⅓, and the simulator agrees. Equation 5 assumes constant power from rest.

</details>

## 4. Code walkthrough

**Injecting the parameter.** The store takes its parameters once, at creation ([`simulationStore.ts` L289–292 at `378c5c8`](https://github.com/gwho/animatable/blob/378c5c80fe9d7f076bca1b41a61f7c0fca32d526/src/physics/simulationStore.ts#L289-L292)):

```ts
export function createSimulationStore(options: SimulationStoreOptions = {}): SimulationStore {
  …
  // Resolved and frozen once, before any state exists: invalid params throw here (ADR 0007).
  const params = resolveSimParams(options.params);
```

So one elasticity needs three stores, one per mass: `createSimulationStore({ params: { vehicle: { massKg: 1666.5 } }, initialControls: { throttle: 1 } })`. Fields left out keep their defaults; `resolveSimParams` ([`params.ts` L94](https://github.com/gwho/animatable/blob/378c5c80fe9d7f076bca1b41a61f7c0fca32d526/src/physics/params.ts#L94)) rejects a non-finite, negative or out-of-range value with a `RangeError`, so a sweep cannot silently run with `NaN` mass. `dragCoefficient` and `rollingResistanceCoefficient` may be 0, which is how this slice switches off the theory's assumptions one at a time.

**Where the mass acts.** [`computeLongitudinalForces`, `vehicleDynamics.ts` L55–89](https://github.com/gwho/animatable/blob/378c5c80fe9d7f076bca1b41a61f7c0fca32d526/src/physics/vehicleDynamics.ts#L55-L89): `rollingLimitN = params.rollingResistanceCoefficient * m * g * Math.cos(theta)` (L69) and `out.accelerationMps2 = netN / m` (L87). Drag (L67) does not involve $m$.

**What does not scale.** [`ICE_SHIFT_DURATION_S = 0.3` at `drivetrain.ts` L38](https://github.com/gwho/animatable/blob/378c5c80fe9d7f076bca1b41a61f7c0fca32d526/src/physics/drivetrain.ts#L38): a fixed time, independent of every vehicle parameter.

**The outputs.** The 400 m record is interpolated inside the step that crosses 400 m ([`recordQuarterMile`, `simulationStore.ts` L192–200](https://github.com/gwho/animatable/blob/378c5c80fe9d7f076bca1b41a61f7c0fca32d526/src/physics/simulationStore.ts#L192-L200)); this slice's 0–100 km/h time is interpolated the same way by the data script (`scripts/lib/slice-13a-elasticity-data.mjs`, `runMetrics`). Without the interpolation, a time would only take values on the step grid, and its elasticity at small $h$ would be zero or huge (stage 2 of the lab).

### Why 0.955 was wrong: a quantised event

Research report R2 (at `960fbb1`) gave the ICE's 0–100 km/h mass elasticity as **0.955**, at $h$ = 1 %. Before B9 the ICE upshift started at the next **step boundary** after the engine reached 6,200 rpm: the shift's onset could only fall on the 60 Hz grid. A 1 % change of mass moves the true crossing by a few milliseconds, but the simulated onset moves by 0 or by a whole step (16.7 ms), depending on where the grid falls. The historical fixture (model at `a656374`) shows the estimate jumping between 0.865 and 0.955 as $h$ goes from 0.1 % to 10 %, where today's model gives 0.920–0.921 (the full table is in the lesson's §6; the lab's stage 2 has you compute it).

B9 locates the onset inside the step ($s^* = (v^* - v_0)/a$, Slice 11), so the time varies smoothly with mass and the elasticity is the same at every $h$. The EV, which never shifts, gives 1.023 at every $h$ before and after. **Lesson:** an elasticity that changes with $h$ is a symptom, not a result.

<details><summary>L3 (optional): the Phase 3 bridge, local sensitivity and its limits</summary>

An elasticity is a **local** sensitivity: one parameter, one point, one derivative. Phase 3's parameter identification and uncertainty quantification use the same derivative in matrix form (the Jacobian of all outputs with respect to all parameters, normalised the same way), and need it to be smooth, which is why event location matters. **Concepts prepared:** normalised derivatives, finite-difference step choice. **Maths carried forward:** logarithmic derivatives, power laws. **Interface:** `run(params) → metrics`, the same shape as this slice's estimator. **Motivating limitation:** a local derivative cannot see interactions between parameters or behaviour far from $p_0$. **The experiment that shows it:** lesson §5, where the log–log line bends away from its tangent at $\pm 50$ %.
</details>

## Why Not the Obvious Way?

| Obvious approach | Why it fails here |
| --- | --- |
| Compare raw derivatives, s per kg | Units differ between outputs and parameters; the EV's 0–100 km/h time changes by 0.0031 s per kg and by 0.28 s per unit of $C_d$, which makes $C_d$ look 90 times more important; per percent, mass matters 65 times more ($E$ = 1.023 against 0.016) |
| Change the mass by 50 % and see | Measures the secant of a curve, not its slope; on the log–log plot the slope at $\pm 50$ % differs from the local one |
| Use the smallest possible $h$ | Safe only if the output varies smoothly with the parameter. A time read off the step grid does not: it moves by 0 or a whole step, and a tiny $2h$ turns that into $E$ = 0 or a huge value (lab stage 2) |
| One-sided difference | First order in $h$: 1.02326 vs the central 1.02318 at $h$ = 1 % |
| Trust the theory's ⅓ | The real car starts at constant force and has drag: 0.379, not 0.333 |

## Common Misconceptions

- **"Heavier is 1 % slower at everything."** Only for a speed target with mass-independent forces. Distance targets scale with a smaller exponent.
- **"The elasticity is a property of the parameter."** It belongs to a pair (output, parameter) at a point $p_0$: mass has $E$ = 1.023 for the EV's 0–100 time and 0.379 for its ET.
- **"A negative elasticity means a bug."** It means the output falls when the parameter grows, as the trap speed does with mass.
- **"If the simulator matches the theory, the theory is right."** With road load switched off the simulator matches the closed form; with it on, neither is a measurement of a real car (Model Assumptions and Limitations).

## Model Assumptions and Limitations

- **Valid operating range:** the default cars, full throttle from rest on a flat road, perturbations up to ±10 % of the default mass; `SimParams` overrides of `massKg`, `dragCoefficient`, `frontalAreaM2`, `rollingResistanceCoefficient` and `airDensityKgM3` only (ADR 0007; torque, gearing and efficiency are not parameters and this slice adds none).
- **Sign conventions:** forward is positive; $E > 0$ means the output grows with the parameter. A time that grows is a worse result, a trap speed that falls is a worse result: read the sign together with the metric.
- **Theory vs measurement:** Equations 3–5 are exact for idealised cars; the simulator's elasticities are measurements of a model, not of a vehicle. Neither has been compared with a real car's mass sensitivity (contract R14.2).
- **Numerical stability and convergence:** the measured elasticities with road load agree within 0.002 across $h$ = 0.01 %–10 % and across 60–960 Hz (lesson §4); the step error of the no-road-load EV's 0–100 km/h elasticity is first order (0.00085 at 60 Hz, 0.00021 at 240 Hz, 0.00005 at 960 Hz).
- **Where it stops being reliable:** an elasticity is a **local derivative**, and it does not exist where the output jumps. **Demonstration** (reproduced in the numbers test): with drag switched off, the ICE's fourth upshift starts at about 387 m, and a 1 % heavier car is still shifting at the 400 m line while the default car is not; its trap-speed "elasticity" then ranges from +0.02 to −0.29 depending on $h$ and the step. Before B9, the same kind of jump made the 0.955.

## Check 4 (end of increment 4): check yourself

1. *Physical meaning.* Why is an elasticity, rather than a raw derivative, the right number to compare mass with drag coefficient?
2. *Hand calculation.* If a car's ET followed Equation 5 exactly, how much longer would it take to cover 400 m with 10 % more mass? Compare $1.1^{1/3}$ with $1 + 0.1/3$.
3. *Read the code.* Why can the ICE's elasticity for 0–100 km/h not be 1 even with drag and rolling at 0? Point to the constant.
4. *Predict.* If the ICE's shifts took 0.6 s instead of 0.3 s, would its 0–100 km/h mass elasticity rise or fall? Take drag and rolling off, as in Example C, and estimate it with that example's method (the run then takes about 6.34 s).
5. *Spot the bug.* An elasticity script gives the EV's 0–100 km/h $E$ = 0 at $h$ = 0.01 %. What is the likely bug?
6. *Where it stops being reliable.* Give one output for which a mass elasticity at $m_0$ should not be quoted, and say why.

<details><summary>Answers</summary>

1. It is dimensionless: "% of output per % of input". A derivative in s/kg and one in s per unit of $C_d$ have different units and different natural scales, so their sizes mean nothing side by side.
2. $1.1^{1/3}$ = 1.03228: 3.23 % longer. The elasticity is exactly ⅓ at every mass (Equation 1), but the step from it to "%Δy ≈ E·%Δp" is a first-order linearisation: it gives $1 + 0.1/3$ = 1.03333. Exactly, $\Delta \ln y = \tfrac13 \ln 1.1$ = 0.0318 (because $\ln 1.1 = 0.0953$, not 0.1), and $e^{\ln(1.1)/3}$ = 1.03228.
3. `ICE_SHIFT_DURATION_S = 0.3` ([`drivetrain.ts` L38](https://github.com/gwho/animatable/blob/378c5c80fe9d7f076bca1b41a61f7c0fca32d526/src/physics/drivetrain.ts#L38)): two shifts add 0.6 s that do not scale with mass.
4. Fall: the fixed part grows. $E \approx (6.34 - 1.2)/6.34$ = 0.81: the run takes 0.6 s longer than 5.74 s, because during a shift the car coasts. Measured on a copy of the model with 0.6 s shifts (number tests): 6.343589 s and $E$ = 0.811 with road load off, 0.836 with it on.
5. The time is not interpolated: it is taken at the step end, so a 0.01 % change of mass (about 0.5 ms of time) usually does not move it to another step and $\Delta y$ = 0.
6. The ICE trap speed with drag switched off (or any output next to a discrete event): a shift starting near the line makes it jump with mass, so the derivative does not exist there and the estimate depends on $h$.

</details>
