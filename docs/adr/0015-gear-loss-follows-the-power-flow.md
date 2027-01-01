# 0015. The gears lose power in the direction it crosses them, on the force they carry

- **Status:** Accepted 2027-01-01, on the merge of B11 (#137, PR #138, merge commit `0c26b83`)
- **Date:** 2026-12-31
- **Number:** 0014 is reserved for the traction limit (P3).
- **Owner decisions:** direction-dependent loss first (2026-12-30); the same loss rule for the engine, motor and gearbox-input inertia (2026-12-31); the EV cliff correction in the same pull request (2026-12-31)
- **Amends:** ADR 0008 (one stop rule beside the cliff), ADR 0011 (driveline-loss formula), ADR 0013 (D5-3, the equation of motion, one step of §4.3)

## Context

One efficiency η multiplied the engine or motor torque whichever way the power flowed (TD-12, audit F19). A car rolling back against its motor was held back by *less* than the motor's own torque, and its driveline loss came out negative: the gears made energy. ADR 0013 also reflected rotating parts without any gear loss (D5-3), "pending B11".

Both simplifications can change an answer. With a friction limit, an EV in D rolling back at 1 m/s asks the tyres for more than the old rule said. Under D5-3 an ICE at full throttle in first gear got only 85.8 % of the force its gears carried through to the wheels (engine locked, 8 m/s, inertias 0.2 / 0.015 / 4 kg·m²), where a gearbox of 88 % passes 88 %.

## Decision

All forces are at the wheel radius. $F_0 = \tau G/r$ is what the machine makes. $K = \sum J G^2/r^2$ is the Reflected Inertia of the parts **in front of** the gears that turn with the wheels now: the engine through a locked clutch, the gearbox input side, the EV's rotor. $M$ is the car and its wheels, which are behind the gears. $E$ is slope, air drag and rolling resistance.

1. **The loss applies to the force the gears carry:** $f = F_0 - K a$, the machine's force less what the parts in front absorb to change speed.
2. **Its direction is the sign of $f v$.** Machine to wheels: the wheels get $F = \eta f$. Wheels to machine: $F = f/\eta$. With $e$ for either factor, $M a = F + E$ gives

   $$a = \frac{e F_0 + E}{M + e K}, \qquad f = \frac{M F_0 - K E}{M + e K}$$

   The denominator is positive for either $e$, so the sign of $M F_0 - K E$ fixes the branch without iteration, and the branch always agrees with the flow it produces. At $f = 0$ both branches give the same motion.
3. **Stored rotational energy is $\tfrac12 J\omega^2$.** No efficiency enters it, the Equivalent Mass or the Coupling Work.
4. **At rest no power flows,** so friction in the gears can hold any wheel force from $\eta F_0$ to $F_0/\eta$ against a slide. A car leaves only if the force it would then have points that way. Inertia is in no holding threshold.
5. **The booked loss is never negative:** $(1/\eta - 1)W$ for work $W \ge 0$ the gears do on the wheels, $(1 - \eta)|W|$ otherwise.
6. **Readouts.** `tractiveN` is $F_0 - (1 - e) f$, so the net force divided by $m_{eq}$ is still the acceleration. `wheelTorqueNm` is $F r$, what the wheels receive.
7. **A step that turns a car round beside an EV cliff stops it at 0,** as every other step does. Before, it could jump to the far cliff, or pass 0 with a force that no longer applied, and gain energy.
8. **Always on.** It corrects a defect, so there is no switch.

`driveline.ts` holds all of this behind four functions. `vehicleDynamics.ts` asks it for a force; `energyLedger.ts` asks it for a loss.

## Why the clutch events are unaffected

ADR 0013 §4.3 argued that lock-up and release cross the slip speed once because "$F$ is continuous". That step no longer holds as written: when the engine joins, $K$ jumps, and `tractiveN` with it. What is continuous is $F_0$ and $E$, and they are enough. **For the same $F_0$ and $E$, the reflected inertia never changes the sign of the acceleration:**

- If $F_0$ and $E$ point opposite ways, $M F_0 - K E$ has the sign of $F_0$ for every $K \ge 0$. So $e$ does not depend on $K$, and neither does the sign of $e F_0 + E$.
- If they point the same way, $e F_0 + E$ points that way too, for either $e$.

So the acceleration keeps its sign across a lock-up or release, and the event order and the limit of four events stand. Both were checked again by search (Evidence).

## Evidence

- **Fingerprints.** Default, unchanged: `4dec5206cac01b8c3c839fb6da8da408e4406941ab0a164a0a310b41c7a36390`. With the illustrative inertias:
  - before `b31e07f6f6c204990a13ffb3a421dde1bd99178aae6706ea9baa5830fe22f7b8`
  - after `2d91da63f531c84bc56958bb83eefb78118310153820fe85bc5d710034f76e20`

  The first difference is in step 1 of the first scenario, in both cars: the EV accelerates at 6.1039 m/s² instead of 6.0982, because the force that spins its rotor up no longer pays a gear loss.
- **Independent simulator** (Python, written from the equations with a different method): 324 cases, 11,487 comparisons, no disagreement, first-order convergence. It rejects the code before this change. It shares its author with the production code, and it does not cover controls that change on the way, apart from selector changes.
- **Random search** on the production code: 5.7 million car-steps with random valid parameters. Smallest loss 0; no jitter in 134,704 steps from rest; event limits of 2 and 4 give identical results, and so do 3 and 8 on a separate sample.
- This is verification. No result was compared with a measured car.

### Running cost: inconclusive, accepted for B11 only

The approved benchmark asks whether B11 makes a step more than 15 % slower. **Its official result is INCONCLUSIVE in all five scenarios.** In each one, `master` timed against an identical `master` left the allowed 1 ± 0.05 in all three attempts, so no run was valid and B11 was never judged. This is not a pass and not a fail.

- All 15 attempts, their raw samples and the reason each was invalid are kept with the project's planning papers (`wave-6/b11-implementation/benchmark/result.json`, outside this repository). Machine: a shared cloud container, 4 cores, Xeon at 2.30 GHz, Node 22.24.0. Part of the first launch attempt overlapped with other work on the machine.
- **Supporting evidence only, from another method:** both builds in one process, in alternating blocks, 16 processes per scenario. The value is the median of 16 ratios, with one-sided 95 % bounds.

  | Scenario | B11 against `master` |
  | --- | --- |
  | Launch | −5.9 % [−17.2, +8.7] |
  | Launch, inertias | −4.5 % [−11.9, +7.6] |
  | Cruise | +0.7 % [−1.3, +2.5] |
  | Cruise, inertias | +0.6 % [−1.0, +1.7] |
  | Events, inertias | −1.3 % [−3.3, +1.0] |

  This method was chosen after the official run had failed its checks, so it cannot replace that run. It also has a flaw found later: for launch the result depends on which build is loaded first (B11 17 % faster or 9 % slower), so the two launch rows say little.
- **Owner's decision (2027-01-01):** a one-time performance exception that applies to B11 and to nothing else. The acceptance criteria were not changed afterwards. The budgets for the traction limit (P3) stay +15 % switched off and +40 % switched on. The unreliable benchmark is debt item TD-29 in the [debt register](../handover/debt-register.md).

## Consequences

- The default car changes only while its wheels drive the machine (rolling back in D, or forward in R below the inhibit speed) and while gear friction holds it on a slope. A launch, a climb and a coast are bit-identical.
- With rotating inertia every run changes a little: ICE 0–100 km/h +9.85 % instead of +10.90 %, EV +4.19 % instead of +4.29 %.
- "Equivalent mass" keeps its meaning for energy. What resists acceleration is the **Effective Inertia** $M + eK$.
- A car on a hill can now stand still where it used to creep: the EV holds from η to 1/η of the balancing torque.
- Slices 10, 11, 14a and 14b follow. The owner approved this as an exception to ADR 0006's rule that physics and course changes ship apart, because the old pages would teach the defect.
- R4 and R5 keep their results and carry a dated note.

## Alternatives

- **Keep the lossless inertia (D5-3).** A smaller change, but then η applies to a force the gears do not carry.
- **Choose the direction by gear, by direction of travel, or by the sign of the engine torque.** Each is wrong in at least one case. A slowing flywheel can drive the wheels with no engine torque.
- **Clamp the loss at 0.** Hides the sign and leaves the force wrong.
- **No rule at rest.** The two branches alone make the car jitter on a hill.
- **Blend η near zero power.** Needs an arbitrary threshold, and a car on a hill would creep.
- **A different efficiency for driven flow.** No data for these cars.

**Revisit when** there is a measured efficiency for driven flow, a no-load drag model, or engine speed as a free variable.
