# Slice 14a: Why Does First Gear Make the Car Feel Heavier?

> **Pinned commit:** every code link below points at [`7e49b46`](https://github.com/gwho/animatable/tree/7e49b46258e7556e82ea1e9c394ce243667a0a57) on `master`, the merge of equivalent mass (P2, [#118](https://github.com/gwho/animatable/pull/118), [ADR 0013](https://github.com/gwho/animatable/blob/7e49b46258e7556e82ea1e9c394ce243667a0a57/docs/adr/0013-equivalent-mass.md)). Contract revision: [`162eb84`](https://github.com/gwho/animatable/blob/162eb84ce19952e1b65052f918cd2dd1d747b0b4/docs/specs/phase-2-course-contract.md).
>
> **The inertia values are illustrative.** Research report [R4 §9](https://github.com/gwho/animatable/blob/7e49b46258e7556e82ea1e9c394ce243667a0a57/docs/research/R4-rotating-inertia.md#9-supporting-evidence-and-primary-references) looked for measured values for this class of car and found none it could verify. The physics below is exact for the model; the kilograms are not facts about a real car. In the workbench itself every inertia is 0.
>
> **Corrected by B11 ([#137](https://github.com/gwho/animatable/issues/137), [ADR 0015](../../docs/adr/0015-gear-loss-follows-the-power-flow.md)).** The code at 7e49b46 let the engine, gearbox input side and rotor be spun up *through* a gearbox that lost nothing. They sit in front of the gears, so the force that spins them up never crosses the gears. The equivalent mass and every stored energy on this page are unchanged; Equation 2 and the 0–100 km/h numbers are new, measured at [`8687e69`](https://github.com/gwho/animatable/tree/8687e69038ad544c877e32c3bf70ba9b4c8d6b96).
>
> **Course map:** [HTML](../index.html#slice-14a) · Previous: [Slice 13b](../index.html#slice-13b) · Next: [Slice 14b](../index.html#slice-14b)

This tutorial is for **reading and deriving**: you turn a spinning part into a number of kilograms, see why the gear ratio enters squared, separate the mass that *stores* energy from the mass that *resists* acceleration, and predict by hand how much slower each car becomes. The lesson lets you explore the masses gear by gear; the lab has you diagnose a wrong version and write the function test-first. The central engineering question is: **why does first gear make the car feel heavier?**

**Prerequisites:** [Slice 08](../index.html#slice-08) (one step of $F = ma$), [Slice 10](../index.html#slice-10) (kinetic energy and work) and [Slice 13a](../index.html#slice-13a) (relative changes). New maths: the kinetic energy of rotation and a ratio that enters squared. The [maths reference](../math/README.md) gains one entry.

**Related:** issue [#121](https://github.com/gwho/animatable/issues/121). Glossary: Equivalent Mass, Rotational Kinetic Energy, SimParams.

## Learning objectives

After this slice you can:

1. **Derive** the equivalent mass $m_{eq} = m + \sum J G^2/r^2$ from equal kinetic energy, and **compute** it for any gear to 4 significant figures: 2,060 kg in first gear for a 1,650 kg car.
2. **Separate** stored energy (equivalent mass $m_{eq}$) from resistance to acceleration (effective inertia $m_{eff}$), and **predict** the change in each car's 0–100 km/h time from $m_{eff}$, within 0.1 percentage points of the simulator at the illustrative values.
3. **Diagnose** a wrong reflection from its symptoms, and **write test-first** the function that adds the parts up.
4. **State** which parts turn with the wheels and when, what the model leaves out, and why its inertias are only illustrative.

**Fading** (contract R8.2), the starting stage of each objective: 1 fully worked (Example A); 2 partially worked (Example C); 3 implement and debug (lab stages 2 and 3); 4 independent explanation (every check, item 6). Lab stage 4 is the transfer.

**Assessment map** (contract R12.2), as check.item: objective 1 → 1.1, 1.2, 2.1, 2.2; objective 2 → 1.4, 2.4, 4.2, 4.4; objective 3 → 1.5, 2.5, 3.1–3.5; objective 4 → 2.3, 4.1, 4.3, 4.5 and item 6 of every check.

## Plan and time

| Increment | What you do | Arc steps | Ends with | Estimate |
| --- | --- | --- | --- | --- |
| 1 | Tutorial §1–§3: intuition, three examples, the equations | Understand, Calculate | Check 1 (end of §3) | 20 min |
| 2 | Lesson: one spinning part, gear by gear, predict 0–100 km/h | Predict, Verify | Check 2 (lesson §5) | 18 min |
| 3 | Lab stages 1–3: predict, diagnose, build the function test-first | Implement, Diagnose | Check 3 (lab) | 20 min |
| 4 | Tutorial §4 and the limits; lab stage 4, the transfer | Transfer | Check 4 (end of this tutorial) | 15 min |
| | **Required track** | | | **73 min** (planned) |

The estimate is a plan, not a measurement of a learner. Record the time you actually take. The L3 block is optional and outside it.

**Section map** (contract R5.1): objectives, prerequisites, intuition (§1), worked examples (§2), maths (§3), code walkthrough (§4), Why Not the Obvious Way?, Common Misconceptions and Model Assumptions and Limitations are here; prediction and check 2 are in the lesson; verification, check 3 and the transfer are in the lab; checks 1 and 4 are here.

## 1. Physical intuition

Push a bicycle, then lift its front wheel and spin it by hand. The wheel resists being spun up, even though it is going nowhere. When the bicycle moves, you pay for both: moving the wheel forward and spinning it.

A car is full of such parts: wheels, gearbox shafts, a clutch, a crankshaft with a heavy flywheel. The engine must spin them up while it pushes the car. From the driver's seat you cannot tell where the push goes. The car just feels heavier than it is.

**How much heavier depends on how fast the part spins for each metre of road.** Your wheels turn at one rate. In first gear the engine turns 13.3 times faster than the wheels; in sixth, 2.8 times. The same flywheel, at the same road speed, stores far more energy in first gear, so first gear makes you pay far more to speed up.

Do not conclude that first gear is slow. It also multiplies the push, and it multiplies the push by more. It is just less good than the push alone suggests.

## 2. Worked numeric examples

The default car has $m$ = 1,650 kg and wheel radius $r$ = 0.32 m, so $r^2$ = 0.1024 m². The illustrative inertias of the whole car are: wheels 4.0 kg·m², gearbox input side 0.015, engine 0.20, EV rotor 0.04. Every number is reproduced by `node --test scripts/__tests__/slice-14a-numbers.test.mjs`.

### Example A: the wheels as extra mass (fully worked)

At a road speed $v$ = 10 m/s:

1. The wheels turn at $\omega = v/r = 10/0.32$ = **31.25 rad/s**.
2. Their rotational energy is $\tfrac12 J\omega^2 = \tfrac12 \times 4.0 \times 31.25^2$ = **1,953.125 J**.
3. How much extra mass $\Delta m$, moving at 10 m/s, would store the same energy? $\tfrac12\,\Delta m \times 10^2$ = 1,953.125 J, so $\Delta m$ = **39.0625 kg**.
4. Shortcut: $\Delta m = J/r^2 = 4.0/0.1024$ = 39.0625 kg. **The speed cancelled.** At 30 m/s both energies are 9 times larger and the answer is still 39.0625 kg.

So the spinning of the wheels is worth 39 kg. (Their ordinary mass is already inside the 1,650 kg.)

### Example B: the engine in first and second gear (partially worked)

With the clutch locked, the engine turns $G$ times faster than the wheels. In first gear $G = 3.8 \times 3.5$ = 13.3.

1. At 10 m/s: $\omega = G v/r = 13.3 \times 31.25$ = **415.625 rad/s** (3,969 rpm).
2. Energy: $\tfrac12 \times 0.20 \times 415.625^2$ = **17,274.4 J**.
3. As extra mass: $2 \times 17{,}274.4/10^2$ = **345.49 kg**.

**Your turn: second gear,** $G = 2.4 \times 3.5$ = 8.4. Find $\omega$ at 10 m/s, the energy, and the extra mass. Then compare the ratio of the two masses with the ratio of the two gears. ____

<details><summary>Answer</summary>

$\omega = 8.4 \times 31.25$ = 262.5 rad/s; energy $\tfrac12 \times 0.20 \times 262.5^2$ = 6,890.6 J; extra mass **137.81 kg**. The masses are in the ratio 345.49/137.81 = 2.507 and the gears in the ratio 13.3/8.4 = 1.583. $(13.3/8.4)^2$ = 2.507: **the gear ratio counts twice.** A higher ratio spins the engine faster, and energy grows with the square of the spin.

</details>

### Example C: predict the ICE's 0–100 km/h (independent, with a template)

Without inertia the ICE reaches 100 km/h in 6.0130 s. The simulator splits that time by what the driveline is doing. For acceleration, the engine side counts at $\eta$ = 0.88 of its reflected value, because the force that spins it up never crosses the gears (§3, Equation 2). That gives the effective inertia $m_{eff}$, and the factor is $m_{eff}/m$. First gear, locked: $1{,}689.06 + 0.88 \times 371.40$ = 2,015.89 kg.

| State | Time without inertia | $m_{eff}$ | Factor | Predicted time |
| --- | --- | --- | --- | --- |
| 1st, clutch slipping | 1.0500 s | 1,711.86 kg | 1.03749 | 1.0894 s |
| 1st, clutch locked | 1.1833 s | 2,015.89 kg | 1.22175 | 1.4457 s |
| Two shifts | 0.6000 s | – | 1 (a shift lasts 0.3 s whatever the mass) | 0.6000 s |
| 2nd, locked | 2.1667 s | 1,819.43 kg | ____ | ____ |
| 3rd, locked | 1.0130 s | 1,754.47 kg | ____ | ____ |
| **Total** | **6.0130 s** | | | ____ |

Fill in the blanks and give the change in percent. Which row adds most?

<details><summary>Answer</summary>

2nd: factor 1.10269, 2.3892 s. 3rd: factor 1.06332, 1.0772 s. Total **6.6014 s**, which is **+9.79 %**. The simulator with inertia gives 6.6050 s, **+9.85 %**. First gear with the clutch locked adds most: 0.262 s out of 0.588 s, in less than a fifth of the run.

</details>

The EV needs one line. Its rotor is always geared 9:1, with $\eta$ = 0.95, so $m_{eff} = 1{,}650 + (4.0 + 0.95 \times 0.04 \times 9^2)/0.1024$ = 1,719.12 kg at every speed: a factor of 1.04189, so **+4.189 %**. The simulator gives 5.0252 s → 5.2359 s, **+4.193 %**. (It *stores* energy like 1,720.70 kg.)

## 3. The maths

### Variable table

| Symbol | Meaning | SI unit | Code name |
| --- | --- | --- | --- |
| $m$ | Physical mass of the car | kg | `params.vehicle.massKg` |
| $r$ | Wheel radius | m | `params.vehicle.wheelRadiusM` |
| $v$ | Road speed, positive forwards | m/s | `velocityMps` |
| $J$ | Moment of inertia of a part about its own axis | kg·m² | `params.inertia.<part>KgM2` |
| $G$ | Speed of the part ÷ speed of the wheels | 1 | `iceOverallRatio(…)`, `EV_REDUCTION_RATIO` |
| $\omega$ | Speed of the part | rad/s | (from $G v/r$) |
| $m_{eq}$ | Equivalent mass | kg | `equivalentMassKg(…)` |
| $M$ | The car and its wheels: every part behind the gears, $m + J_{wheels}/r^2$ | kg | (left side of `driveForceN`'s balance) |
| $K$ | Reflected inertia: the parts in front of the gears, $\sum J G^2/r^2$ | kg | `gearedMassKg(…)` |
| $\eta$ | Efficiency of the gears: 0.88 ICE, 0.95 EV | 1 | `ICE_DRIVETRAIN_EFFICIENCY`, `EV_DRIVETRAIN_EFFICIENCY` |
| $m_{eff}$ | Effective inertia: what resists acceleration, $M + \eta K$ in driving flow | kg | `effectiveInertiaKg` (slice data), denominator in `driveForceN` |
| $F_0$ | Machine force at the wheel radius before the gear loss, $\tau G/r$ ($\tau$: engine or motor torque, N·m) | N | `appliedN` in `driveForceN` |
| $F_{road}$ | Slope, air drag and rolling resistance together, positive forwards | N | `externalN` in `driveForceN` |
| $\sum F$ | Machine force after the gears, $\eta\tau G/r$, plus road load | N | (Slice 08's net force) |
| $T$ | Kinetic energy, moving and spinning | J | (in the energy ledger) |
| $t$ | Time from rest to 100 km/h, or its share in one state | s | `t100`, `timeS` |

**Moment of inertia** is to spinning what mass is to moving: how hard the part is to spin up. It grows with the part's mass and with the square of how far that mass sits from the axis.

### Equation 1: the equivalent mass

$$m_{eq} = m + \sum_{\text{parts turning with the wheels}} \frac{J\,G^2}{r^2}$$

**Label:** an **exact identity** for a rigid driveline. It is about *stored energy* only. No efficiency enters it: a flywheel at a given speed holds $\tfrac12 J\omega^2$ however lossy the gears next to it are.

**Derivation.** Two facts:

- a part geared to the wheels turns at $\omega = G v/r$ (no slip at the tyre or in the gears);
- a turning part stores $\tfrac12 J \omega^2$.

Write the total kinetic energy and substitute the first fact into the second:

$$T = \tfrac12 m v^2 + \sum \tfrac12 J \omega^2 = \tfrac12 m v^2 + \sum \tfrac12 J\,\frac{G^2 v^2}{r^2} = \tfrac12 \underbrace{\Big(m + \sum \frac{J G^2}{r^2}\Big)}_{m_{eq}} v^2$$

Every term has $v^2$, so it factors out. What is left in the brackets is a mass that does not depend on speed **while the same parts stay coupled at the same ratios**. When the clutch locks or the gear changes, the sum itself changes. $G$ is squared because $\omega$ is squared, and so is $r$.

**Units:** kg·m² × 1 ÷ m² = kg. **Hand check:** first gear, locked: $1{,}650 + (4.0 + (0.015 + 0.20) \times 13.3^2)/0.1024$ = $1{,}650 + 42.031/0.1024$ = **2,060.46 kg**.

**Minimal TypeScript**, line by line:

```ts
interface RotatingPart { inertiaKgM2: number; ratio: number } // J and G of one part

function equivalentMassOf(massKg: number, parts: readonly RotatingPart[], wheelRadiusM: number): number {
  let atWheelKgM2 = 0;                                         // Σ J·G², as if every part sat on the wheel axle
  for (const p of parts) atWheelKgM2 += p.inertiaKgM2 * p.ratio ** 2; // the ratio counts twice
  return massKg + atWheelKgM2 / wheelRadiusM ** 2;             // from the axle to the road: ÷ r²
}
```

### Equation 2: what resists the acceleration

$$m_{eff}\,a = \sum F, \qquad m_{eff} = M + \eta K$$

Here $M = m + J_{wheels}/r^2$ is everything *behind* the gears, $K$ is the reflected inertia of everything *in front* of them (engine and gearbox input side, or the EV's rotor), and $\sum F = \eta F_0 + F_{road}$ with $F_0 = \tau G/r$: the push you would compute without inertia.

**Three quantities, three jobs.** They are easy to mix up:

| Quantity | First gear, locked | Answers |
| --- | --- | --- |
| Reflected inertia $K$ | 371.40 kg | How much are the parts in front of the gears worth at the road? |
| Equivalent mass $m_{eq} = M + K$ | 2,060.46 kg | How much kinetic energy does the car hold? $T = \tfrac12 m_{eq} v^2$ |
| Effective inertia $m_{eff} = M + \eta K$ | 2,015.89 kg | How fast does it speed up? $a = \sum F/m_{eff}$ |

**Derivation.** Follow the engine's force to the road:

1. The engine makes $F_0$. Its own parts take $K a$ to speed up. They sit in front of the gears, so this force never crosses them.
2. The gears receive the rest, $F_0 - K a$, and pass on $\eta(F_0 - K a)$.
3. Behind the gears: $M a = \eta(F_0 - K a) + F_{road}$. Collect $a$: $(M + \eta K)\,a = \eta F_0 + F_{road}$.

If the gears lose nothing ($\eta = 1$), or if nothing in front of them has inertia ($K = 0$), then $m_{eff} = m_{eq}$ and the distinction disappears.

**Label:** an **exact consequence** of the model while the coupled parts stay the same and the machine drives the wheels. One constant $\eta$ is an **engineering assumption**. **Units:** N ÷ kg = m/s².

**Where does the energy go?** The engine's power $F_0 v$ splits three ways: into stored energy, $m_{eq}\,v\,a$; into road load; and into the gears, $(1 - \eta)(F_0 - K a)v$. The loss is on the power the gears carry. The stored energy uses $m_{eq}$, with no $\eta$ in it.

**Only the inertia term changes.** Weight and rolling resistance are still $m g$ and $C_{rr} m g$: a spinning flywheel does not press harder on the road. **Hand check:** the EV's first step has $\sum F$ = 10,493.26 N (Slice 10, Example A). $K = 0.04 \times 81/0.1024$ = 31.64 kg, so $m_{eff} = 1{,}689.06 + 0.95 \times 31.64$ = 1,719.12 kg and $a$ = 10,493.26/1,719.12 = **6.1039 m/s²** instead of 6.3596.

### Equation 3: how much slower

$$\frac{t_{\text{with}}}{t_{\text{without}}} = \frac{m_{eff}}{m} \quad\text{(EV)}, \qquad t_{\text{with}} \approx \sum_{\text{states } i} t_i\,\frac{m_{eff,i}}{m} \quad\text{(ICE)}$$

**Derivation.** To gain $\mathrm{d}v$ takes $\mathrm{d}t = m_{eff}\,\mathrm{d}v/\sum F$. At full throttle on a flat road the motor drives the wheels throughout, and every force in $\sum F$ depends on speed only, not on the inertia. So every speed step takes $m_{eff}/m$ times longer, and so does the sum. The ICE has one factor per driveline state, so scale each part of the run by its own.

**Labels:** the EV's is an **exact identity** in continuous time; the simulator's 1/60 s steps miss it by 0.004 percentage points, a **numerical approximation**. The ICE's is approximate for two reasons. At 60 Hz the time in each state is only known to about one step, a **numerical approximation** that leaves this prediction 0.06 points low. And it treats a shift as independent of mass, an **engineering assumption**: a heavier car loses slightly less speed while it coasts. That makes the prediction about 0.01 points high, and a smaller step does not remove it: at 960 Hz it predicts +9.85 % and the simulator gives +9.84 %. **Units:** s ÷ s and kg ÷ kg, both 1. **Hand check:** Example C.

### Check 1 (end of increment 1)

1. *Physical meaning.* What does "the engine is worth 345 kg in first gear" mean, in one sentence?
2. *Hand calculation.* Sixth gear has $G = 0.8 \times 3.5$ = 2.8. Compute $m_{eq}$ with the clutch locked, using all the illustrative inertias.
3. *Read the code.* In `equivalentMassOf`, what would go wrong with the units if the last line divided by `wheelRadiusM` once?
4. *Predict.* You halve the wheels' inertia, or you halve the engine's. Which helps the ICE's 0–100 km/h more? What about the EV's?
5. *Spot the bug.* A colleague says: "The flywheel adds 345 kg, so rolling resistance rises by 21 % in first gear." What is wrong?
6. *Where it stops being reliable.* While the clutch slips in first gear, the engine's 345 kg are not in $m_{eq}$. Why not?

<details><summary>Answers</summary>

1. At any road speed, the engine in first gear stores the same energy as 345 kg more car would.
2. $1{,}650 + (4.0 + 0.215 \times 2.8^2)/0.1024$ = $1{,}650 + 5.6856/0.1024$ = **1,705.52 kg**. In sixth the engine and input side together are worth only 16 kg.
3. kg·m² ÷ m = kg·m, which cannot be added to kilograms. The number would also be too small by a factor of 0.32.
4. For the ICE, the engine: alone it costs +6.97 % and the wheels alone +2.12 %. For the EV, the wheels: it has no engine, so the engine's inertia does nothing.
5. The 345 kg are not weight. They appear only in the stored energy and, times $\eta$, in $m_{eff}\,a = \sum F$. Rolling resistance is $C_{rr} m g$ with the physical $m$, in every gear.
6. $G v/r$ gives the engine's speed only when the clutch holds the engine and gearbox together. While it slips, the model sets the engine's speed separately (near 2,800 rpm in a full-throttle launch), so the engine does not speed up with the car and takes no share of its acceleration.

</details>

## 4. The code

**One definition** ([`equivalentMass.ts` L60–L71](https://github.com/gwho/animatable/blob/7e49b46258e7556e82ea1e9c394ce243667a0a57/src/physics/equivalentMass.ts#L60-L71)):

```ts
  const { massKg, wheelRadiusM: r } = params.vehicle;
  const { wheelsKgM2, gearboxInputKgM2, engineKgM2, evRotorKgM2 } = params.inertia;
  if (car === 'ev') return massKg + (wheelsKgM2 + evRotorKgM2 * EV_REDUCTION_RATIO * EV_REDUCTION_RATIO) / (r * r);

  const direction = selectorDirection(selector);
  let gearedKgM2 = 0;
  if (coupling && direction !== 0 && !coupling.isShifting) {
    const engineTurns = coupling.clutchState === 'locked' && direction * coupling.velocityMps > 0;
    const ratio = iceOverallRatio(coupling.gear, direction);
    gearedKgM2 = (gearboxInputKgM2 + (engineTurns ? engineKgM2 : 0)) * ratio * ratio;
  }
  return massKg + (wheelsKgM2 + gearedKgM2) / (r * r);
```

- The EV line is Equation 1 with two parts: the wheels ($G$ = 1) and the rotor ($G$ = 9). It has no state, so its result never changes.
- For the ICE, the arithmetic is one line. The rest decides **which parts are turning with the wheels now**:

| Part | Counts when | Why |
| --- | --- | --- |
| Wheels | Always | They roll with the road |
| Gearbox input side | A gear is engaged and no shift is running | It is geared to the wheels even while the clutch slips |
| Engine | Also: the clutch is locked, and the car moves in the selected direction | Only a locked clutch ties the engine to the gearbox |

- Every other file asks this function. If two files each decided whether the engine counts, they could disagree, and the car would have two masses at once.

**Where it enters the motion** ([`vehicleDynamics.ts` L90–L91](https://github.com/gwho/animatable/blob/7e49b46258e7556e82ea1e9c394ce243667a0a57/src/physics/vehicleDynamics.ts#L90-L91)): `out.accelerationMps2 = netN / m;` and then `if (inertialMassKg !== m) out.accelerationMps2 = netN / inertialMassKg;`. At 7e49b46 that divided by $m_{eq}$ and charged the gear loss on the whole engine force. Since B11 the division is the same, but `netN` contains a corrected drive force from [`driveForceN` in `driveline.ts`](https://github.com/gwho/animatable/blob/8687e69038ad544c877e32c3bf70ba9b4c8d6b96/src/physics/driveline.ts): $F_{drive} = F_0 - (1-\eta)(F_0 - K a)$, the engine's force less the loss on what the gears *carry*. Then $m_{eq}\,a = F_{drive} + F_{road}$ is the same equation as $m_{eff}\,a = \eta F_0 + F_{road}$ (move $K a$ to one side). So `forces.netN` is $m_{eq}\,a$, slightly more than this page's $\sum F$. The forces above those lines ([L69–L84](https://github.com/gwho/animatable/blob/7e49b46258e7556e82ea1e9c394ce243667a0a57/src/physics/vehicleDynamics.ts#L69-L84)) still use the physical `m`.

**Turning it on:** `createSimulationStore({ params: { inertia: { wheelsKgM2: 4 } } })`. Parts you leave out stay 0. With every inertia 0, the function returns the physical mass exactly, in every state.

<details><summary>L3 (optional): the ratio that accelerates hardest</summary>

A bigger ratio multiplies both the push and the engine's share of the mass. With clutch locked and road load ignored, $a = \dfrac{\tau G \eta/r}{M + \eta J G^2/r^2}$, where $M$ is the car and its wheels (1,689.06 kg) and $J$ is everything on the engine side (0.215 kg·m²). Setting $\mathrm{d}a/\mathrm{d}G = 0$ gives $\eta J G^2/r^2 = M$: the best ratio is where the engine side resists as much as the car, $G^* = r\sqrt{M/(\eta J)}$ = **30.2**. First gear, at 13.3, is far below it, so a shorter first gear would still launch harder in this model. A real car would spin its tyres first; the traction limit is Slice 15. **Phase 3 bridge:** choosing a ratio is a design optimisation, and $G^*$ is its simplest closed form.

</details>

## Why Not the Obvious Way?

| Obvious approach | Why it fails here |
| --- | --- |
| Add the flywheel's own mass in kg | That mass is already in 1,650 kg. What is missing is the cost of spinning it, which depends on $J$ and $G$ |
| Multiply $J$ by $G$ once | Energy grows with speed squared, so the ratio counts twice. With one factor of $G$, first gear shows 1,717 kg instead of 2,060 |
| Use one mass factor for the whole run, as for the EV | The ICE's factor runs from 1.02 to 1.22 within one launch. First gear's 1.22 for the whole run predicts +22.2 % instead of +9.8 % |
| Divide $\sum F$ by the equivalent mass | $m_{eq}$ counts stored energy. The force that spins the engine up never crosses the gears, so it meets no gear loss. $\sum F/m_{eq}$ predicts +10.83 % where the simulator gives +9.85 % |
| Count the engine in every state | During slip and shifts it does not follow the wheels. The simulator then gives +13.0 % instead of +9.8 % |
| Put $m_{eq}$ into the weight too | A spinning part does not press on the road; hills and rolling resistance would come out too large |

## Common Misconceptions

- **"First gear is slow because it makes the car heavier."** At the same engine torque, first gear pushes 1.58 times harder than second and the effective inertia is only 1.11 times larger. It still accelerates about 1.4 times harder, road load aside.
- **"The equivalent mass grows with speed."** The energy does. The mass does not, as long as the same parts stay coupled at the same ratios: $v^2$ cancels (Example A). The gear alone does not guarantee that. In second gear, a clutch that locks at 11.17 m/s takes the mass from 1,699.40 to 1,837.21 kg in one jump.
- **"The equivalent mass is what the engine has to push."** It is what the car *stores*. Two cars with the same $m_{eq}$ but different gear losses hold the same energy at 20 m/s and accelerate differently.
- **"An EV has no such effect because it has no gears."** Its rotor turns 9 times faster than the wheels, always. The effect is there; it just never changes.
- **"The car is really 2,060 kg in first gear."** On a weighbridge it is 1,650 kg. The rest appears only when the speed changes.

## Model Assumptions and Limitations

- **Valid range:** a rigid driveline, no tyre slip, flat road and full throttle for the predictions. Equation 3 needs the forces to depend on speed only, and the machine to drive the wheels all the way (**driving flow**). When the wheels drive the machine, as in a roll-back against the drive, $1/\eta$ replaces $\eta$ in Equation 2 and $m_{eff}$ is larger than $m_{eq}$.
- **The values are illustrative.** R4's ranges are wheels 3.2–6.0, engine 0.12–0.30, rotor 0.03–0.06 kg·m²; for the gearbox input it uses 0.01–0.02. None is sourced. Over those ranges first gear's factor $m_{eff}/m$ is 1.139 to 1.330, and the 0–100 km/h change is +6.4 to +14.6 % for the ICE and +3.3 to +6.3 % for the EV. Quote the range, not the middle value, and do not treat it as a bound: R4 warns that it may be too low.
- **Sign conventions:** forward is positive; $J$, $G^2$ and $r^2$ are never negative, so $m_{eq} \ge m_{eff} \ge m$ while the machine drives. The changes in this slice are (with − without)/without: positive means slower.
- **One constant efficiency** (**engineering assumption**): the gears lose 12 % (ICE) or 5 % (EV) of the power they carry, at every speed and torque and in both directions. Before B11 the page also assumed that the gears lost 12 % of a force they never carried; that made first gear's factor 1.249 instead of 1.222 ([ADR 0015](../../docs/adr/0015-gear-loss-follows-the-power-flow.md)).
- **The engine's speed is prescribed** while the clutch slips and during shifts. So the model cannot show a flywheel helping a launch by giving back stored energy.
- **When a part joins or leaves,** $m_{eq}$ jumps and energy moves in or out of the car's books. The speed does not jump. This slice only uses the mass between those moments; [Slice 14b](../index.html#slice-14b) follows the energy.
- **Where it stops being reliable, shown:** use first gear's factor outside first gear and the prediction is more than twice too large (+22.2 % against +9.8 %). The factor belongs to a gear and a clutch state, not to the car.

## Check 4 (end of increment 4): check yourself

1. *Physical meaning.* The EV's change is one number and the ICE's needs a table. Say why in one sentence.
2. *Hand calculation.* Use the high end of the ranges for the EV: wheels 6.0, rotor 0.06 kg·m². Predict the change of its 0–100 km/h time.
3. *Read the code.* In `equivalentMassKg`, the car is in D, in first gear, clutch slipping, moving forwards. Which inertias are counted?
4. *Predict.* The ICE starts in second gear instead of first. Is the inertia penalty, in percent, larger or smaller? Is the car quicker?
5. *Spot the bug.* A test sets `wheelsKgM2: 4`, runs the ICE, and expects the first-gear mass to be 2,060.46 kg. It gets 1,689.06. Is the function wrong?
6. *Where it stops being reliable.* A magazine says a lighter flywheel saves exactly 0.3 s to 100 km/h. Give two reasons this model cannot confirm the number for a real car.

<details><summary>Answers</summary>

1. The EV's rotor is always geared to the wheels at one ratio, so one factor covers the run; the ICE's ratio and its clutch change during the run.
2. The time follows $m_{eff}$: $(6.0 + 0.95 \times 0.06 \times 81)/0.1024$ = 103.68 kg; 103.68/1,650 = **+6.28 %**. The simulator gives +6.29 %. (The stored-energy figure, 106.05 kg, would predict +6.43 %.)
3. The wheels and the gearbox input side: 1,714.97 kg. `engineTurns` is false because the clutch is not locked.
4. The penalty is smaller, because the largest factor (first gear, locked) is gone. The car is still slower overall: it gives up first gear's 1.58 times larger push. A small percentage of a worse time is not a win.
5. No. The test only gave the wheels an inertia; the engine and gearbox input stayed at 0. $1{,}650 + 4/0.1024$ = 1,689.06 kg is correct.
6. Any two of: the inertia values are not sourced; the model prescribes engine speed during slip and shifts, where a flywheel matters most to a driver; it uses one constant gear efficiency; it has no tyre slip.

</details>
