# Slice 13b: Building and Interpreting a Tornado Chart

> **Pinned commit:** every code link below points at [`378c5c8`](https://github.com/gwho/animatable/tree/378c5c80fe9d7f076bca1b41a61f7c0fca32d526) on `master`. Parameters are injected through `SimParams` (P1, [ADR 0007](https://github.com/gwho/animatable/blob/378c5c80fe9d7f076bca1b41a61f7c0fca32d526/docs/adr/0007-sim-params.md)); nothing in this slice changes the physics. The plausible parameter ranges come from research report R2, [§9.2](https://github.com/gwho/animatable/blob/378c5c80fe9d7f076bca1b41a61f7c0fca32d526/docs/research/R2-vehicle-parameter-provenance.md#92-constants-value-source-range-confidence-tag), with R2's confidence grades; every output on this page is a run of today's store, not R2's results (R2 measured at `960fbb1`, before B8–B10). Contract revision: [`162eb84`](https://github.com/gwho/animatable/blob/162eb84ce19952e1b65052f918cd2dd1d747b0b4/docs/specs/phase-2-course-contract.md).
>
> **Course map:** [HTML](../index.html#slice-13b) · Previous: [Slice 13a](../index.html#slice-13a) · Next: [Slice 14a](../index.html#slice-14a)

This tutorial is for **reading and reasoning**: Slice 13a measured how much one output cares about one parameter. Here you measure it for **every** parameter the store accepts, put them on one scale, rank them in code, and draw the ranking as a **tornado chart**. Then you ask what the chart does not say: why three parameters always tie, why the ranking changes with the question, and why "most sensitive" is not the same as "most uncertain". The lesson draws the charts; the lab has you build the ranking test-first and diagnose a wrong one. The central engineering question is: **if you could measure one more parameter of this car, which one would tell you most about its quarter-mile time?**

**Prerequisites:** [Slice 13a](../index.html#slice-13a) (elasticity, the central difference, convergence in $h$). New ideas: one-at-a-time perturbation of several parameters, ranking by magnitude, the tornado chart, identifiability of a product, and sensitivity against uncertainty. No new maths beyond 13a's; the [maths reference](../math/README.md) gains one entry.

**Related:** issue [#104](https://github.com/gwho/animatable/issues/104); Slice 13a ([#103](https://github.com/gwho/animatable/issues/103)); R2 §11 (the first one-at-a-time table, at `960fbb1`). Glossary: One-at-a-Time Sensitivity, Tornado Chart, Identifiability, Elasticity.

## Learning objectives

After this slice you can:

1. **Compute** one-at-a-time elasticities of all six `SimParams` vehicle parameters for one output and **compare** them on one normalised scale: the EV's 400 m time has $E$ = 0.379 for mass, 0.0168 for $C_d$ and 0.0105 for $C_{rr}$.
2. **Rank** parameters by $|E|$ in code, **build** a tornado chart from simulator runs, and **explain** why the ranking changes between 0–100 km/h and the quarter mile.
3. **Explain** from the force equations why $C_d$, $A$ and $\rho$ (and $C_{rr}$ and $g$) have identical sensitivities, and what that means for what can be measured (identifiability).
4. **Distinguish** sensitivity from uncertainty using the parameter ranges of research report R2, **diagnose** a wrong ranking from its symptoms, and **state** what a one-at-a-time chart cannot show (interactions, non-linearity).

**Fading** (contract R8.2), the starting stage of each objective: 1 fully worked (Example A); 2 partially worked (Example B); 3 independent explanation (Example C, lesson §5); 4 implement and debug (lab stages 2 and 3, §4 of this tutorial). Lab stage 4 is the transfer.

**Assessment map** (contract R12.2), as check.item: objective 1 → 1.1, 1.2, 2.2, 3.2, 4.2; objective 2 → 1.4, 2.1, 2.4, 3.3, 3.4; objective 3 → 1.3, 2.3, 4.3; objective 4 → 1.5, 2.5, 3.1, 3.5, 4.1, 4.4, 4.5. Item 6 of every check asks where the model stops being reliable. Checks 1 and 4 are in this tutorial, check 2 in the lesson (§6), check 3 in the lab (end of stage 3).

## Plan and time

| Increment | What you do | Arc steps | Ends with | Estimate |
| --- | --- | --- | --- | --- |
| 1 | Tutorial §1–§3: intuition, three worked examples, the equations | Understand, Calculate | Check 1 (tutorial, end of §3) | 15 min |
| 2 | Lesson: rank, draw the tornado, compare metrics, identifiability | Predict, Verify | Check 2 (lesson §6) | 20 min |
| 3 | Lab stages 1–3: predict a ranking, diagnose a wrong one, build `rankBySensitivity` and `tornadoBars` test-first | Implement, Diagnose | Check 3 (lab, end of stage 3) | 20 min |
| 4 | Tutorial §4 (sensitivity against uncertainty) and the limits; lab stage 4, the transfer | Transfer | Check 4 (end of this tutorial) | 15 min |
| | **Required track** | | | **70 min** (planned) |

The 70 minutes is the plan. A word count of the required material (about 8,000 words at 150 a minute, plus the hands-on lab) puts it at **75–80 minutes**, inside the contract's 80-minute limit (R3.1). Record the time you actually take in your learning record; that is the figure the next estimate will use.

**Required and optional.** Everything is required except what is marked *optional* below. Skipping optional parts loses none of the four assessment checks.

| Required | Optional (outside the budget) |
| --- | --- |
| Tutorial §1–§4, Examples A–C, Equations 1–4, checks 1 and 4 | The L3 `<details>` block: what a global sensitivity method adds |
| Lesson §1–§6, including check 2 | None: all of the lesson is required |
| Lab stages 1 and 2; stage 3 red, green and the first two wrong bodies (signed rank, in-place rank); check 3; stage 4 | Lab stage 3's last three wrong bodies and the comparison with the lesson's port |

**Section map** (contract R5.1): objectives, prerequisites, intuition (§1), worked examples (§2), maths (§3), sensitivity against uncertainty and the code (§4), Why Not the Obvious Way?, Common Misconceptions and Model Assumptions and Limitations are here; prediction and check 2 are in the lesson; verification, check 3 and the transfer are in the lab; checks 1 and 4 are here.

## 1. Physical intuition

The store accepts six vehicle parameters: mass, drag coefficient, frontal area, rolling resistance coefficient, air density and gravity. Change each by 1 % and ask how much the 400 m time changes. Mass wins by a mile: 0.38 %. The other five each move it by less than 0.02 %. That is already an answer to "what matters most", and an honest chart shows it: one long bar and five short ones. **Do not stretch the short bars to make the chart look balanced**; the imbalance is the finding.

The ranking of the short bars is where the physics shows. Drag grows with the square of speed; rolling resistance does not depend on speed. Over 0–100 km/h the car is slow most of the time, so rolling resistance matters more than drag. Over the quarter mile it reaches 170 km/h, where drag is 4.6 times the rolling force, and drag overtakes. **The same car gives different rankings for different questions.**

Two more surprises. Three parameters ($C_d$, $A$ and $\rho$) give *exactly* the same number, to every digit, because the model only ever uses their product. And a parameter that barely matters per percent can still matter most in practice if nobody knows its value to within 50 %: **sensitivity is not uncertainty**.

## 2. Worked numeric examples

All examples use the default cars at full throttle from rest on a flat road at 60 Hz, one parameter changed at a time by $h$ = 1 % (Slice 13a's central difference). Every number is reproduced by `node --test scripts/__tests__/slice-13b-numbers.test.mjs`.

### Example A: the drag coefficient's elasticity for the EV's 400 m time (fully worked)

| $C_d$ | 400 m time (ET) |
| --- | --- |
| 0.2772 ($-1$ %) | 13.341506 s |
| 0.28 | 13.343745 s |
| 0.2828 ($+1$ %) | 13.345984 s |

1. Change across the two runs: $13.345984 - 13.341506$ = 0.004478 s.
2. Divide by $2h\,y_0 = 2 \times 0.01 \times 13.343745$ = 0.266875 s.
3. $E = 0.004478/0.266875$ = **0.0168**.

Compare it with mass on the same run: $E_m$ = 0.379. Per percent, mass matters **22.6 times** more than $C_d$ for this output. Only because both numbers are dimensionless can you divide one by the other.

### Example B: two questions, two rankings (partially worked)

The EV's elasticities, at $h$ = 1 %:

| Parameter | 0–100 km/h | ET | Trap speed |
| --- | --- | --- | --- |
| $m$ | 1.023 | 0.379 | −0.304 |
| $C_{rr}$ | 0.0221 | 0.0105 | −0.0140 |
| $C_d$ | 0.0156 | 0.0168 | −0.0446 |

1. Rank the three parameters by $|E|$ for 0–100 km/h, then for ET. ____
2. Why must the ranking use $|E|$ and not $E$, for the trap speed? ____
3. At the 0–100 km/h line (27.8 m/s) the drag force is 304 N; at the 400 m line (47.5 m/s) it is 889 N. Rolling resistance is 194 N at every speed. Use these to explain item 1. ____

<details><summary>Answers</summary>

- **Item 1:** 0–100 km/h: $m$, then $C_{rr}$ (0.0221), then $C_d$ (0.0156). ET: $m$, then $C_d$ (0.0168), then $C_{rr}$ (0.0105). **Rolling and drag swap places.**
- **Item 2:** every parameter here adds resistance or inertia, so raising it lowers the trap speed and every trap elasticity is negative. Sorting by $E$ (largest first) would put the smallest magnitudes first ($C_{rr}$'s −0.014 above mass's −0.304) and rank mass last. The size of the effect is $|E|$; the sign says its direction, and you report both.
- **Item 3:** for most of a 0–100 km/h run drag is below the constant 194 N of rolling, so rolling dominates. On the way to 400 m the car spends seconds above 80 km/h, where drag exceeds rolling ($\tfrac12 \rho C_d A v^2$ = 194 N at $v$ = 22.2 m/s, 80 km/h) and reaches 4.6 times it at the line.

</details>

### Example C: three parameters, one number (explain)

For every car and every output the store gives

$$E_{C_d} = E_A = E_\rho \quad\text{and}\quad E_{C_{rr}} = E_g$$

exactly, at every $h$ (EV ET: 0.016781 three times; 0.010467 twice). **Hypothesis first:** why? Then read the two force lines in the code walkthrough (§4). **Explanation:** the model uses $C_d$, $A$ and $\rho$ only inside $\tfrac12 \rho\, C_d A\, v^2$, so a 1 % change in any one is a 1 % change in the drag force, and nothing else; likewise $C_{rr}$ and $g$ appear only as $C_{rr}\, m\, g$ on a flat road. **Consequence:** from these outputs you can learn the product $\rho C_d A$ (or $C_d A$ at a known $\rho$) but never $C_d$ and $A$ separately: halve one and double the other and every output is unchanged (the lesson's §5 does it: $C_d \times 1.1$ with $A \div 1.1$ changes no output by a single bit). That is a statement about **identifiability**, not about the car: a coast-down test (the road-load coefficients EPA publishes) measures only $C_d A$ for the same reason. Mass is different: it appears in the rolling force *and* in $a = F/m$, so no other parameter can stand in for it.

## 3. The maths

### Variable table

| Symbol | Meaning | SI unit | Code name |
| --- | --- | --- | --- |
| $p_k$, $p_{k,0}$ | Parameter $k$ and its default | as listed | `params.vehicle.<key>` |
| $y$ | Output metric: $t_{100}$, ET, $v_{trap}$ | s or m/s | `t100`, `et`, `trap` |
| $E_k$ | Elasticity of $y$ to $p_k$ (Slice 13a) | 1 | `e[car][metric]` |
| $\Delta_k$ | Relative change of $p_k$: ±10 % for the tornado, or to the ends of its plausible range | 1 | `TORNADO_STEP`, `RANGES` |
| $D$ | Aerodynamic drag force | N | `aeroN` |
| $R$ | Rolling resistance force | N | `rollingLimitN` |

### Equation 1: one-at-a-time (OAT) sensitivity

$$E_k = \frac{y\big(p_{k,0}(1+h)\big) - y\big(p_{k,0}(1-h)\big)}{2h\,y_0}, \quad \text{every other parameter at its default}$$

**Label:** a **numerical approximation** of the partial elasticity $\partial \ln y / \partial \ln p_k$ (Slice 13a, Equation 2), repeated for each $k$. **Intuition:** wiggle one knob, hold the rest. **Units:** dimensionless, so the six numbers are comparable. **Hand check:** Example A.

### Equation 2: a product in the force makes equal elasticities

$$D = \tfrac12\,\rho\,C_d\,A\,v^2 \;\Rightarrow\; \frac{\partial \ln D}{\partial \ln \rho} = \frac{\partial \ln D}{\partial \ln C_d} = \frac{\partial \ln D}{\partial \ln A} = 1$$

**Label:** an **exact identity** of the model. Since the outputs depend on $\rho$, $C_d$ and $A$ only through $D$, the chain rule gives $E_\rho = E_{C_d} = E_A$ for every output. **Units:** (kg/m³)·(1)·(m²)·(m²/s²) = kg·m/s² = N. **Hand check:** at the EV's trap speed, 47.473207 m/s, $D = \tfrac12 \times 1.225 \times 0.644 \times 47.473207^2$ = 889.0 N. The same argument for $R = C_{rr}\, m\, g\cos\theta$ gives $E_{C_{rr}} = E_g$ on a flat road ($\theta$ = 0), but not $E_m$, because $m$ also divides the net force.

### Equation 3: first-order contribution of a parameter change

$$\frac{\Delta y}{y_0} \approx E_k\, \Delta_k$$

**Label:** a **first-order approximation** (the linearisation of $\ln y$ against $\ln p$ at $p_0$); it is the bar length of a tornado chart drawn from elasticities. **Hand check:** a +10 % $C_d$ predicts $0.0168 \times 10\,\%$ = +0.168 % on the EV's ET; the store gives **+0.1678 %**. For mass, +10 % predicts +3.79 %, the store gives **+3.708 %**; the difference is the curvature that Slice 13a's log–log plot showed. **This slice draws every bar from two real runs**, not from Equation 3.

### Equation 4: what one-at-a-time misses

$$\frac{\Delta y_{m,C_d}}{y_0} = \frac{\Delta y_m}{y_0} + \frac{\Delta y_{C_d}}{y_0} + I$$

**Label:** a **definition** of the interaction term $I$: change two parameters together and compare with the sum of the separate changes. An OAT chart sets $I$ = 0 without measuring it. **Hand check:** mass and $C_d$ both +10 % change the EV's ET by +3.8653 %; the two OAT changes sum to +3.8757 %, so $I$ = −0.0104 %, about 0.3 % of the change. Small here, but only a joint run can tell you so.

### Check 1 (end of increment 1)

1. *Physical meaning.* What does $E_{C_d}$ = 0.0168 for the EV's ET mean, in one sentence?
2. *Hand calculation.* The EV's 0–100 km/h times at $C_{rr}$ = 0.01188, 0.012 and 0.01212 are 5.024109 s, 5.025222 s and 5.026335 s. Compute $E_{C_{rr}}$.
3. *Read the code.* In [`vehicleDynamics.ts` L67](https://github.com/gwho/animatable/blob/378c5c80fe9d7f076bca1b41a61f7c0fca32d526/src/physics/vehicleDynamics.ts#L67), which three parameters appear only as a product, and what does that predict about their elasticities?
4. *Predict.* For the ICE, will rolling resistance or drag rank second for 0–100 km/h? For the trap speed?
5. *Spot the bug.* A script ranks the trap-speed elasticities with `rows.sort((a, b) => b.e - a.e)` and reports "mass matters least". What is wrong?
6. *Where it stops being reliable.* Equation 3 says a +30 % mass makes the EV's ET 11.4 % longer. Why should you not trust that number?

<details><summary>Answers</summary>

1. A car with a 1 % higher drag coefficient takes about 0.017 % longer to cover 400 m: 2.2 ms on 13.34 s.
2. $(5.026335 - 5.024109)/(0.02 \times 5.025222)$ = 0.002226/0.100504 = **0.0221**.
3. `airDensityKgM3`, `dragCoefficient` and `frontalAreaM2`, multiplied together in `aeroN`: their elasticities must be equal for every output (Equation 2), and the outputs cannot tell them apart.
4. The same as the EV: rolling second for 0–100 km/h (0.0258 against 0.0217), drag second for the trap speed (−0.0449 against −0.0166). The physics of Example B does not depend on the powertrain.
5. It sorts by the signed value, largest first. Trap elasticities are negative, so the largest *signed* value is the one closest to 0 and mass, at −0.304, comes last. Sort by `Math.abs(…)`.
6. Equation 3 is a linearisation at the default, and 30 % is far from the default: the real run at 2,145 kg gives +10.7 %, and the 1,650 kg elasticity does not describe the heavier car. Run the endpoint.

</details>

## 4. Sensitivity is not uncertainty, and the code

### The question an engineer actually asks

A tornado chart of elasticities answers "per percent, which knob moves the output most?". A different question is "**which parameter's uncertainty makes my prediction most uncertain?**". To first order (Equation 3), a parameter's contribution is $|E_k| \times$ (how far its true value might be from the default), and the second factor has nothing to do with the model.

R2 §9.2 gives a plausible range for each parameter for this class of car, and a confidence grade (H: a law or standard value; M: read from a file whose authenticity is unchecked; I: illustrative, no source found). These are R2's **class-wide** bands, applied to both cars. R2 also lists per-car bands (EV mass 1,928–2,155 kg and $C_{rr}$ 0.0053–0.0075; ICE mass 1,588–1,928 kg and $C_{rr}$ 0.0073–0.0133), but those do not contain the store's defaults: 1,650 kg is an equivalent test weight whose basis R2 could not trace, so a per-car band would describe a different car from the one simulated. As changes from the default:

| Parameter | Range (R2 §9.2) | Relative to default | Confidence | EV ET change at the low end / high end (store runs) |
| --- | --- | --- | --- | --- |
| $m$ | 1,588–2,155 kg | −3.8 % … +30.6 % | M | −1.438 % / **+10.882 %** |
| $C_{rr}$ | 0.0053–0.0133 | **−55.8 %** … +10.8 % | M | **−0.580 %** / +0.114 % |
| $C_d$ | 0.23–0.30 | −17.9 % … +7.1 % | I | −0.300 % / +0.120 % |
| $A$ | 2.1–2.4 m² | −8.7 % … +4.3 % | I | −0.146 % / +0.073 % |
| $\rho$ | 1.164–1.292 kg/m³ | −5.0 % … +5.5 % | H | −0.084 % / +0.092 % |
| $g$ | 9.78–9.83 m/s² | −0.31 % … +0.20 % | I | −0.003 % / +0.002 % |

Ranked by **sensitivity** ($|E|$), the ET order after mass is $C_d = A = \rho$, then $C_{rr} = g$. Ranked by **uncertainty contribution**, it is $C_{rr}$, then $C_d$, $A$, $\rho$, and $g$ last: rolling resistance (tied with $g$) has the smallest ET elasticity and the largest effect after mass, because its plausible range reaches three times further from the default than $C_d$'s. The three drag parameters, identical in sensitivity, separate in uncertainty: air density is a law of physics at a stated temperature; $C_d$ and $A$ are guesses. The tied pair separates the same way: $g$ has exactly $C_{rr}$'s elasticity, but gravity varies with latitude by only about ±0.3 %, so its bar is over 100 times shorter.

Read the confidence column too: an uncertainty bar is only as good as its range, and three of these ranges are illustrative (grade I). Every range here is taken from R2 with its grade shown; none is invented for this slice, and none was widened to make the chart look balanced.

### Code walkthrough

**The two force lines** ([`vehicleDynamics.ts` L67 and L69](https://github.com/gwho/animatable/blob/378c5c80fe9d7f076bca1b41a61f7c0fca32d526/src/physics/vehicleDynamics.ts#L67-L69)):

```ts
  const aeroN = -0.5 * params.airDensityKgM3 * params.dragCoefficient * params.frontalAreaM2 * v * Math.abs(v);
  const gradeN = -m * g * Math.sin(theta);
  const rollingLimitN = params.rollingResistanceCoefficient * m * g * Math.cos(theta);
```

$\rho$, $C_d$ and $A$ appear nowhere else in `src/physics`; $C_{rr}$ appears nowhere else, and $g$ only in these two lines (the grade term is 0 on a flat road). That is all Example C needs.

**The parameter list** ([`params.ts`, `resolveSimParams` L94](https://github.com/gwho/animatable/blob/378c5c80fe9d7f076bca1b41a61f7c0fca32d526/src/physics/params.ts#L94)): the six vehicle keys this slice perturbs, with their bounds; the wheel radius is fixed (ADR 0007), so it has no bar. This slice adds no parameter.

**The data script** (`scripts/lib/slice-13b-tornado-data.mjs`): `PARAMS` lists the six keys; each row holds the elasticity at $h$ = 1 %, its spread over $h$ = 0.1–10 % and 60–960 Hz, the ±10 % runs and the range runs; `rankBySensitivity(rows, car, metric)` sorts a **copy** by $|E|$, largest first. Ties keep the `PARAMS` order because `Array.prototype.sort` is stable.

<details><summary>L3 (optional): beyond one at a time</summary>

A one-at-a-time chart is a **local** method: it explores six lines through one point of a six-dimensional parameter space. **Global** methods (Morris screening, variance-based Sobol indices) sample the whole space of plausible values, so they see interactions and non-linearity and attribute the output's variance to each parameter and each pair. They need a probability distribution for each parameter, which R2 does not provide (its ranges are plausible bands, not distributions), and hundreds to thousands of runs. **Concepts prepared:** normalised sensitivities, ranges with confidence grades, interactions. **Interface:** `run(params) → metrics`, the shape this slice uses. **Motivating limitation:** Equation 4's $I$ is measured here for one pair at one point. **The experiment that shows it:** repeat Equation 4 at the ends of the mass range.
</details>

## Why Not the Obvious Way?

| Obvious approach | Why it fails here |
| --- | --- |
| Rank by raw derivative (s per unit) | Units differ: s/kg against s per unit of $C_d$; the ranking would change if you measured mass in tonnes |
| Sort the signed elasticities | Puts negative effects at the bottom; for the trap speed it ranks mass last (Check 1.5) |
| Rescale or drop mass so the chart "looks balanced" | Hides the finding. If the small bars need to be read, add a second view without mass and say so; never invent variation |
| Rank $C_d$, $A$, $\rho$ and report a winner | They tie exactly; any order among them is an artefact of the sort, not of the car |
| Treat the most sensitive parameter as the one to measure first | Measurement value depends on the uncertainty too: $C_{rr}$ beats $C_d$ for ET once R2's ranges are used |

## Common Misconceptions

- **"The tornado chart ranks parameters."** It ranks parameters *for one output, one car and one base point*: the 0–100 km/h and quarter-mile charts disagree.
- **"Equal bars mean equal importance in the real car."** $C_d$, $A$ and $\rho$ have equal bars because the model only uses their product; the real car may differ, and the outputs cannot tell.
- **"Small sensitivity means safe to ignore."** Not if the value is very uncertain ($C_{rr}$).
- **"A tornado chart shows uncertainty."** Only if each bar is drawn from a stated range for that parameter; a ±10 % chart shows sensitivity.

## Model Assumptions and Limitations

- **Valid operating range:** the default cars, full throttle from rest on a flat road; one parameter at a time, ±1 % for elasticities, ±10 % for the sensitivity tornado, R2's ranges for the uncertainty tornado. Only the six `SimParams` vehicle parameters (ADR 0007); torque, gearing, efficiency, wheel radius and shift time are not parameters, so they have no bar here even though R2 §11 shows some of them matter as much as mass. That is the chart's biggest blind spot.
- **Sign conventions:** forward is positive; $E > 0$: the output grows with the parameter. Bars are drawn signed (left = output falls); the ranking uses $|E|$.
- **Theory against measurement:** Equation 2's equalities are exact consequences of the model's equations; the elasticity values are measurements of the model, not of a car. R2's ranges are class ranges, not measurements of this car.
- **Numerical stability and convergence:** every elasticity agrees within 0.002 across $h$ = 0.1–10 % and 60–960 Hz (mass, the widest); the drag and rolling groups within 0.0001.
- **Where it stops being reliable:** at the ends of wide ranges (mass +30.6 %) the first-order Equation 3 overstates the effect by about 7 %, so bars come from runs; interactions are assumed zero by the method and measured only for one pair; with drag switched off, the ICE's trap speed jumps near a shift (Slice 13a), so its bars there would be meaningless.

## Check 4 (end of increment 4): check yourself

1. *Physical meaning.* In one sentence each, what do a sensitivity tornado and an uncertainty tornado tell an engineer?
2. *Hand calculation.* $C_{rr}$ has $E$ = 0.01047 for the EV's ET and a plausible range down to −55.8 %. Estimate its first-order contribution, and compare it with the store's −0.580 %.
3. *Read the code.* Which line would you change to make $C_d$ and $A$ identifiable separately, and what kind of change (a new physics feature, not a parameter) would do it?
4. *Predict.* If R2's $C_{rr}$ range were narrowed to 0.011–0.013, where would $C_{rr}$ rank in the EV ET uncertainty chart?
5. *Spot the bug.* An uncertainty chart shows $g$ with a bar as long as $C_{rr}$'s. What has gone wrong?
6. *Where it stops being reliable.* Name one parameter that matters for the quarter mile but cannot appear on this slice's chart, and say why.

<details><summary>Answers</summary>

1. Sensitivity: how much the output moves per percent of each parameter, at the default. Uncertainty: how much the output could move because we do not know each parameter's true value, given a stated range.
2. $0.01047 \times (-55.8\,\%)$ = −0.584 %; the store gives −0.580 %. Close, because $C_{rr}$ enters nearly linearly and its effect is small.
3. `aeroN` ([L67](https://github.com/gwho/animatable/blob/378c5c80fe9d7f076bca1b41a61f7c0fca32d526/src/physics/vehicleDynamics.ts#L67)). Only physics in which $C_d$ and $A$ act separately would do it: a term that uses $A$ alone, or $A$ with a separately known coefficient, for example a lift or crosswind model. As long as only the product appears, no experiment on these outputs can separate them.
4. That range is −8.3 % … +8.3 %, so its bar shrinks to about $0.0105 \times 8.3\,\%$ = 0.09 % on each side: below $C_d$'s −0.300 % and $A$'s −0.146 %, about level with $\rho$'s ±0.09 %.
5. The bar was drawn from the wrong range: probably $C_{rr}$'s −55.8 % … +10.8 % was used for $g$ too. $g$'s sensitivity equals $C_{rr}$'s, correctly (Equation 2), but R2's range for $g$ is 9.78–9.83 m/s², about ±0.3 %, so its uncertainty bar should be over 100 times shorter than $C_{rr}$'s.
6. The EV's motor torque, the driveline efficiency, the wheel radius or the ICE's shift time: they are module constants, not `SimParams`, so this slice cannot perturb them (R2 §11 found motor torque as influential as mass at `960fbb1`). Adding them would be new production parameters (P2), which is out of scope.

</details>
