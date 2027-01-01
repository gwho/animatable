# Slice 14b: Where Does the Flywheel's Energy Go?

> **Pinned commit:** every code link below points at [`7e49b46`](https://github.com/gwho/animatable/tree/7e49b46258e7556e82ea1e9c394ce243667a0a57) on `master`, the merge of equivalent mass (P2, [#118](https://github.com/gwho/animatable/pull/118), [ADR 0013](https://github.com/gwho/animatable/blob/7e49b46258e7556e82ea1e9c394ce243667a0a57/docs/adr/0013-equivalent-mass.md)). Contract revision: [`162eb84`](https://github.com/gwho/animatable/blob/162eb84ce19952e1b65052f918cd2dd1d747b0b4/docs/specs/phase-2-course-contract.md).
>
> **The inertia values are illustrative.** Research report [R4 §9](https://github.com/gwho/animatable/blob/7e49b46258e7556e82ea1e9c394ce243667a0a57/docs/research/R4-rotating-inertia.md#9-supporting-evidence-and-primary-references) found no measured values it could verify. The joules below are exact for the model, not facts about a real car. In the workbench every inertia is 0, and every coupling work with it.
>
> **Corrected by B11** ([#137](https://github.com/gwho/animatable/issues/137), [ADR 0015](../../docs/adr/0015-gear-loss-follows-the-power-flow.md)): the car speeds up slightly faster, because the force that spins up the engine no longer pays a gear loss (Slice 14a, Equation 2). The rules for coupling work, and every entry booked at its own instant, are unchanged. The launch's running totals and the late-booking examples are new, measured at [`8687e69`](https://github.com/gwho/animatable/tree/8687e69038ad544c877e32c3bf70ba9b4c8d6b96).
>
> **Course map:** [HTML](../index.html#slice-14b) · Previous: [Slice 14a](../index.html#slice-14a) · Next: [Slice 15](../index.html#slice-15)

This tutorial is for **reading and deriving**: you follow the engine's energy as it joins and leaves the car, and learn why the books need an entry for it. The lesson lets you explore the ledger event by event; the lab has you diagnose wrong entries and write the booking function test-first. The central engineering question is: **where does the flywheel's energy go when a gear lets go?**

**Prerequisites:** [Slice 10](../index.html#slice-10) (the energy ledger and its residual) and [Slice 14a](../index.html#slice-14a) (equivalent mass). New maths: the energy of a quantity that jumps, $\tfrac12\,\Delta m\,v^2$. The [maths reference](../math/README.md) gains one entry.

**Related:** issue [#123](https://github.com/gwho/animatable/issues/123). Glossary: Coupling Work, Rotational Kinetic Energy, Equivalent Mass, Ledger Residual.

## Learning objectives

After this slice you can:

1. **Compute** the coupling work of a clutch lock-up and of an upshift, with its sign, to 4 significant figures.
2. **Explain** why the speed does not jump when the equivalent mass does, and why conserving $m_{eq}v$ is wrong here.
3. **Balance** the ICE's ledger over a launch, and **write test-first** the function that books a coupling change.
4. **Diagnose** a wrong entry from the way it changes with the step rate, and **state** where the model stops.

**Fading** (contract R8.2), the starting stage of each objective: 1 fully worked (Example A); 2 partially worked (§3, Equation 2); 3 independent (Example C), then implement (lab stage 3); 4 implement and debug (lab stage 2). Lab stage 4 is the transfer.

**Assessment map** (contract R12.2), as check.item: objective 1 → 1.2, 2.2, 3.2, 3.4; objective 2 → 1.1, 1.5, 4.1; objective 3 → 1.4, 2.3, 3.1, 3.3; objective 4 → 2.5, 3.5, 4.4 and item 6 of every check.

## Plan and time

| Increment | What you do | Arc steps | Ends with | Estimate |
| --- | --- | --- | --- | --- |
| 1 | Tutorial §1–§3: intuition, three examples, the equations | Understand, Calculate | Check 1 (end of §3) | 19 min |
| 2 | Lesson: one change, the launch event by event, a late booking | Predict, Verify | Check 2 (lesson §5) | 16 min |
| 3 | Lab stages 1–3: predict, diagnose, build the function test-first | Implement, Diagnose | Check 3 (lab) | 19 min |
| 4 | Tutorial §4 and the limits; lab stage 4, the transfer | Transfer | Check 4 (end of this tutorial) | 18 min |
| | **Required track** | | | **72 min** (planned) |

The estimate is a plan, not a measurement of a learner. Record the time you actually take. The L3 block is optional and outside it.

**Section map** (contract R5.1): objectives, prerequisites, intuition (§1), worked examples (§2), maths (§3), code walkthrough (§4), Why Not the Obvious Way?, Common Misconceptions and Model Assumptions and Limitations are here; prediction and check 2 are in the lesson; verification, check 3 and the transfer are in the lab; checks 1 and 4 are here.

## 1. Physical intuition

You are pushing a trolley at a steady walking pace. A friend, walking beside you at the same pace, sits down on it. Nothing jolts: your friend was already moving at your speed. But the trolley now carries more energy than before. Nobody pushed harder. The energy came in with your friend.

When your friend hops off, still at your pace, the trolley carries less energy, and again it does not speed up or slow down.

The engine is that friend. While the clutch slips, the engine spins by itself, and its energy is not part of the car's account. In a launch with the throttle held still, the car speeds up until the gearbox asks for exactly the speed the engine already has. Then the clutch locks. The engine joins without a jolt and brings its energy. At a gear change it leaves and takes its energy along.

So the books of Slice 10 need one more heading. A force can change the car's energy, and so can **a part that joins or leaves**. That heading is **coupling work**.

## 2. Worked numeric examples

The default car and the illustrative inertias of Slice 14a: engine 0.20 kg·m², gearbox input side 0.015; $r$ = 0.32 m; overall ratios 13.3 (first) and 8.4 (second). The launch is simulated at 60 steps per second. Every number is reproduced by `node --test scripts/__tests__/slice-14b-numbers.test.mjs`.

### Example A: the clutch locks (fully worked)

In a full-throttle launch the clutch slips until the gearbox side reaches the engine's 2,800 rpm.

1. Engine speed: $\omega = 2{,}800 \times 2\pi/60$ = **293.215 rad/s**.
2. Its energy: $\tfrac12 \times 0.20 \times 293.215^2$ = **8,597.5 J**.
3. Road speed at that instant: $v = \omega r/G = 293.215 \times 0.32/13.3$ = **7.0548 m/s**.
4. The same energy, seen from the road. The equivalent mass jumps from 1,714.97 to 2,060.46 kg, so $\Delta m_{eq}$ = 345.488 kg, and $\tfrac12 \times 345.488 \times 7.0548^2$ = **8,597.5 J**.

Both views agree, because $\Delta m_{eq}$ was built to hold the engine's energy (Slice 14a, Equation 1). The change is booked as **+8,597.5 J**: positive, because it came in.

### Example B: the 1→2 upshift (partially worked)

The shift starts at 6,200 rpm ($\omega$ = 649.262 rad/s). The engine **and** the gearbox input side let go of the wheels.

- **Out:** $-\tfrac12 \times (0.20 + 0.015) \times 649.262^2$ = **−45,315.7 J**.

For 0.3 s only the wheels turn with the road, and the car coasts from 15.6214 to 15.5698 m/s. Then second gear engages, with the engine brought to the matching speed.

- **In (your turn):** find the engine's speed at 15.5698 m/s in second gear, the energy that comes back, and the net of the whole shift. ____

<details><summary>Answer</summary>

$\omega = 8.4 \times 15.5698/0.32$ = 408.71 rad/s (3,903 rpm). Energy in: $+\tfrac12 \times 0.215 \times 408.71^2$ = **+17,957 J**. Net: $17{,}957.0 - 45{,}315.7$ = **−27,358.7 J**.

The engine leaves fast and comes back slow, because second gear asks for a lower engine speed at the same road speed. In this model an upshift with the clutch locked before and after always books a net loss.

</details>

### Example C: balance the launch (independent)

After 7 s at full throttle the ICE's ledger shows, in joules:

| Heading | J |
| --- | --- |
| Tractive work | +821,861 |
| Air drag | −22,836 |
| Rolling resistance | −23,470 |
| Coupling work | ____ |
| **Kinetic energy of the car** | 686,869 |
| **Rotational kinetic energy** | 47,204 |

(Tractive work here is the work that ends up in the car *and* in the parts turning with it. The gear loss is not in it: the ledger reports that separately.)

There were five coupling changes: the lock-up, and the start and end of two shifts. The second shift books −45,315.7 J and +22,594.8 J. Find the coupling work from the five changes, then check the balance. How far out would the books be without it?

<details><summary>Answer</summary>

$8{,}597.5 - 45{,}315.7 + 17{,}957.0 - 45{,}315.7 + 22{,}594.8$ = **−41,482 J**. Sum of works: $821{,}861 - 22{,}836 - 23{,}470 - 41{,}482$ = 734,073 J. Kinetic energies: $686{,}869 + 47{,}204$ = 734,073 J. They agree to the rounding of the table. Without the coupling work the books would be 41 kJ out.

</details>

## 3. The maths

### Variable table

| Symbol | Meaning | SI unit | Code name |
| --- | --- | --- | --- |
| $m$ | Physical mass of the car | kg | `params.vehicle.massKg` |
| $m_{eq}$ | Equivalent mass now: the car's mass $m$ plus the equivalent mass of the parts turning with the wheels | kg | `equivalentMassKg(…)`, `iceMassKg` |
| $m_{before}$, $m_{after}$ | Equivalent mass just before and just after the change | kg | `beforeKg`, `afterKg` |
| $\Delta m_{eq}$ | $m_{after} - m_{before}$ | kg | `afterKg - beforeKg` |
| $v$ | Road speed at the instant of the change, positive forwards | m/s | `v` in `addCouplingChange` |
| $J$ | Moment of inertia of a part | kg·m² | `params.inertia.<part>KgM2` |
| $G$ | Speed of the part ÷ speed of the wheels | 1 | `iceOverallRatio(…)` |
| $r$ | Wheel radius | m | `params.vehicle.wheelRadiusM` |
| $\omega$ | Speed of the part | rad/s | (from $G v/r$) |
| $\omega_e$ | Speed of the engine just before it is tied to the wheels | rad/s | (from `engineRpm`) |
| $W_{cpl}$ | Coupling work: energy brought in (+) or taken out (−) | J | `couplingWorkJ` |
| $W_c$ | Constraint work (Slice 10): energy change of a stop or snap. **Not** coupling work | J | `constraintWorkJ` |
| $W_i$ | Work of one force on the car since reset | J | `tractiveWorkJ`, `aeroWorkJ`, … |
| $KE$, $KE_{rot}$ | Kinetic energy of the car's mass; of the parts turning with it | J | `kineticEnergyJ`, `rotationalKineticEnergyJ` |

**Sign convention:** every entry is energy **into** the car's account. A part that joins is positive; a part that leaves is negative.

### Equation 1: coupling work

$$W_{cpl} = \tfrac12\,\Delta m_{eq}\,v^2 = \sum_{\text{parts that change}} \tfrac12 J\,(\omega_{after}^2 - \omega_{before}^2)$$

where a part that is not coupled counts as $\omega = 0$ **in the car's account**, however fast it really spins.

**Label:** an **exact identity**, given that $v$ does not change at that instant.

**Derivation.** Just before the change the account holds $\tfrac12 m_{before} v^2$. Just after, it holds $\tfrac12 m_{after} v^2$, with the same $v$. Subtract: $\tfrac12 (m_{after} - m_{before}) v^2$. Put $\Delta m_{eq} = \Delta\big(\sum J G^2\big)/r^2$ and $\omega = G v/r$ in, and the second form follows. **Units:** kg × (m/s)² = J. **Hand check:** Example A, both ways.

**Minimal TypeScript**, line by line:

```ts
interface Account { couplingWorkJ: number; rotationalKineticEnergyJ: number }

function bookCouplingChange(account: Account, v: number, massKg: number, beforeKg: number, afterKg: number): void {
  account.couplingWorkJ += 0.5 * (afterKg - beforeKg) * v * v;         // signed: joining is positive
  account.rotationalKineticEnergyJ = 0.5 * (afterKg - massKg) * v * v; // what the account holds now
}
```

### Equation 2: why the speed does not jump

Suppose the engine spins at $\omega_e$ when it is tied to the wheels, in an instant, by a force between them. Seen from the road, the engine's spin counts as a momentum $JG\omega_e/r$. The force between them moves momentum from one side to the other, and none is lost:

$$v_{after} = \frac{m_{before}\,v + \dfrac{J G}{r}\,\omega_e}{m_{before} + \dfrac{J G^2}{r^2}}$$

**Label:** an **exact consequence** of Newton's laws for an instant, rigid engagement, with no tyre slip and no losses in the gears. **Units:** the terms on top are kg·m/s and those below are kg, so the quotient is m/s.

**Your turn:** put in $\omega_e = G v/r$, the matching speed at lock-up. What is $v_{after}$? Then, still at 7.0548 m/s, put in $\omega_e = 0$, an engine standing still. ____

<details><summary>Answer</summary>

Matched: the top becomes $\big(m_{before} + J G^2/r^2\big)v$, so $v_{after} = v$. **No jolt.** Standing still: $v_{after} = \dfrac{m_{before}}{m_{after}}\,v$ = 7.0548 × 1,714.97/2,060.46 = **5.8719 m/s**, a jolt of 1.18 m/s that dissipates 7,156 J of mechanical energy.

The second case is what you get if you "conserve $m_{eq}v$". It silently assumes that the engine was not turning. At lock-up it turns at 2,800 rpm.

</details>

### Equation 3: the balance with a new heading

$$KE + KE_{rot} = \sum_i W_i + W_c + W_{cpl}$$

**Label:** an **exact identity** of the scheme, for a run that starts at rest and in which nobody sets the speed from outside. $W_c$ is the constraint work of Slice 10, zero in this launch. **Units:** J on both sides. **Hand check:** Example C. In the simulator, this launch's residual stays below $10^{-6}$ J, which is rounding.

**Predict, and keep your answer for the lesson:** the books balance to $10^{-6}$ J. Does that prove that every entry is right?

### Check 1 (end of increment 1)

1. *Physical meaning.* The clutch locks and the account gains 8,597.5 J, but the car does not speed up. Who had that energy a moment earlier?
2. *Hand calculation.* With a small, steady throttle opening the clutch locks at 1,400 rpm. What is the coupling work?
3. *Read the code.* In `bookCouplingChange`, `couplingWorkJ` uses `+=` and `rotationalKineticEnergyJ` uses `=`. Why the difference?
4. *Predict.* Is the net coupling work of a **down**shift, clutch locked before and after, positive or negative?
5. *Spot the bug.* A colleague's build slows the car from 7.05 to 5.87 m/s at lock-up, "to conserve momentum". What did they forget?
6. *Where it stops being reliable.* In a real car the driver lets the clutch bite while the engine is 500 rpm too fast. Does Equation 1 alone give the energy that ends up in the car?

<details><summary>Answers</summary>

1. The engine. It was spinning at 2,800 rpm behind a slipping clutch, outside the car's account.
2. $\omega$ = 146.608 rad/s; $\tfrac12 \times 0.20 \times 146.608^2$ = **2,149.4 J**. Half the speed, a quarter of the energy.
3. `couplingWorkJ` is a running total of transfers. The kinetic energy is a state: what the account holds now, whatever happened before.
4. Positive. The lower gear asks for a higher engine speed, so after the change the engine and the input side hold more energy than before.
5. The engine's own momentum. It was already turning at the matching speed (Equation 2).
6. No. The speeds do not match, so there is a jolt and the clutch turns part of the energy into heat. Equation 1 assumes that $v$ does not change.

</details>

## 4. The code

**The booking** ([`energyLedger.ts` L136–L139](https://github.com/gwho/animatable/blob/7e49b46258e7556e82ea1e9c394ce243667a0a57/src/physics/energyLedger.ts#L136-L139)):

```ts
export function addCouplingChange(ledger: MutableVehicleEnergyLedger, v: number, massKg: number, beforeKg: number, afterKg: number): void {
  ledger.couplingWorkJ += 0.5 * (afterKg - beforeKg) * v * v;
  setKineticEnergy(ledger, v, massKg, afterKg);
}
```

It has no idea *why* the mass changed. One function decides that ([`simulationStore.ts` L500–L507](https://github.com/gwho/animatable/blob/7e49b46258e7556e82ea1e9c394ce243667a0a57/src/physics/simulationStore.ts#L500-L507)):

```ts
  function bookIceCoupling(selector: GearSelector, isShifting: boolean): void {
    if (!hasIceRotation) return;
    const after = iceCoupledMassKg(state.ice, selector, isShifting);
    if (after === iceMassKg) return;
    addCouplingChange(iceLedger, state.ice.velocityMps, massKg, iceMassKg, after);
    iceMassKg = after;
  }
```

- It compares the mass **now** with the mass it last booked. No list of event types: a lock-up, a shift and a selector change all look the same from here.
- It runs after every drivetrain call, and again after a shift starts or ends. A change made in between, such as a new gear selection, is booked at the next call.

**When is it called?** The speed at the instant matters, because $v^2$ is in the entry. A 1/60 s step can contain the lock-up somewhere in its middle. So the store **finds** the crossing and splits the step there, as Slice 11 did for the torque cliff ([L460–L472](https://github.com/gwho/animatable/blob/7e49b46258e7556e82ea1e9c394ce243667a0a57/src/physics/simulationStore.ts#L460-L472)). Without that, the change would be booked at the next step, at a speed that is too high: 8,770.4 J at 60 Hz instead of 8,597.5.

<details><summary>L3 (optional): how far out can a late booking be?</summary>

Noticed up to one step $h$ late, the speed is too high by at most $a h$, where $a$ is the acceleration just before the lock-up, 6.57 m/s² here. So the entry is too large by at most

$$\tfrac12\,\Delta m_{eq}\,\big[(v + a h)^2 - v^2\big] \approx \Delta m_{eq}\,v\,a\,h$$

At 60 Hz, $a h$ = 0.1095 m/s and the bound is **269 J** (the short form gives 267). Use the acceleration *before* the lock-up: once the engine is coupled the car gains speed more slowly, at about 5.7 m/s², and that value would give a bound that is too small. The bound shrinks in proportion to $h$: **first order**. The error itself does not shrink smoothly. It depends on where in the step the crossing falls, which is why it is 173 J at 60 Hz and only 39 J at 120 Hz. **Phase 3 bridge:** a hybrid model (continuous motion with discrete changes) needs events located, not just small steps.

</details>

## Why Not the Obvious Way?

| Obvious approach | Why it fails here |
| --- | --- |
| Leave coupling work out; it is not a force | The books are 41 kJ out after 7 s |
| Add a heading that is "whatever is missing" | It always balances, so it can never find a bug. The entry must come from the event itself |
| Conserve $m_{eq}v$ at lock-up | Assumes an engine at standstill, and jolts the car by 1.18 m/s |
| Book the change at the end of the step | Balances, but 173 J too much at 60 Hz, and different at every step rate |
| Call the energy that leaves at a shift "heat" | The model does not say where it goes (see the limits) |

## Common Misconceptions

- **"The car loses 45 kJ at a gear change, so it slows down."** The *account* loses it. The car keeps its speed: what left was the engine's own spin. (It does slow a little during the 0.3 s without drive, because of drag and rolling resistance.)
- **"The energy at lock-up is free."** The engine made it, burning fuel before the clutch locked. This ledger follows the car, not the fuel.
- **"The books balance, so the entries are right."** The balance compares the account with itself. A late booking uses the same wrong $v$ on both sides, so it balances too.
- **"The EV does this as well."** Its rotor never lets go, so its coupling work is exactly 0.

## Model Assumptions and Limitations

- **Valid range:** rigid driveline, no tyre slip, changes that take no time. Full throttle on a flat road for the launch numbers.
- **Sign conventions:** energy into the car's account is positive. $v^2$ has no sign, so the rule is the same in reverse.
- **The inertias are illustrative, not sourced.** Coupling work grows in proportion to $J$: with R4's engine range, 0.12 to 0.30 kg·m², the lock-up brings 5.2 to 12.9 kJ.
- **Where the energy goes after a part leaves is not modelled** (**engineering assumption**, ADR 0013 §3). During a shift the model *prescribes* the engine's speed, from 6,200 to 3,903 rpm. The engine alone loses 25,450 J there. In a real car that becomes friction and pumping losses in the engine, heat in the clutch and synchroniser, or a push on the car if the clutch bites early. The model gives no split.
- **Speed matching is often imposed.** At the end of a shift the engine arrives at exactly the right speed. If you lift the throttle while the clutch slips, the model lowers its slip speed, and the clutch can lock at once: the engine is then *set* to the gearbox's speed. Lift from full to 0.2 at 5.044 m/s and the engine drops from 2,800 to 2,002 rpm. It held 8,597.5 J, but only 4,395.0 J is booked. The difference, 4,202.5 J, is a change in the engine's rotational energy that the model *prescribes*, outside the car's account. In a real drivetrain, some of it could accelerate the vehicle and some could dissipate as heat. The model cannot determine that allocation (ADR 0013 §3, S3).
- **Numerical stability:** the ledger entry feeds nothing back into the motion, so it cannot make a run unstable. The mass updated beside it does: the next forces act on the new $m_{eq}$. That is why a lock-up noticed late makes the motion slightly wrong too, not only the books.
- **Where it stops being reliable, shown:** when the speeds do not match. With an engine at standstill, Equation 1 would still say +8,597.5 J; Equation 2 says that the speed falls to 5.87 m/s and 7,156 J of mechanical energy is dissipated.

## Check 4 (end of increment 4): check yourself

1. *Physical meaning.* The trolley story: your friend sits down while walking *slower* than the trolley. What happens to its speed, and why does the clutch lock-up differ?
2. *Hand calculation.* From lock-up to the start of the shift, the engine's energy grows from 8,597.5 J to 42,154.2 J. How much of the tractive work went into the engine, and does it appear as coupling work?
3. *Read the code.* `bookIceCoupling` returns early when `after === iceMassKg`. What would be booked without that line?
4. *Predict.* You halve the step from 1/60 to 1/120 s in a build that books late. Will the error halve?
5. *Spot the bug.* A test only checks that the residual is below $10^{-6}$ J at every step. Name a wrong build that it passes.
6. *Where it stops being reliable.* Can this ledger tell you how much heat a synchroniser must survive?

<details><summary>Answers</summary>

1. The trolley slows a little: your friend must be sped up, and the trolley does it. At lock-up the engine is already at the matching speed, so nothing has to be sped up.
2. $42{,}154.2 - 8{,}597.5$ = **33,556.7 J**. It is not coupling work. While the engine is coupled, the tractive work feeds it, and it shows as rotational kinetic energy. Coupling work is only booked when a part joins or leaves.
3. Zero: $\Delta m_{eq}$ = 0. The line saves work; it does not change the books.
4. Not reliably. The *bound* halves. The error depends on where the crossing falls: here it goes from 173 J to 39 J.
5. One that books the lock-up at the step end. Both sides of the balance use the same late speed.
6. No. It says how much energy left the car's account, not where it went. That needs a model of the clutch and synchroniser with speeds that do not match.

</details>
