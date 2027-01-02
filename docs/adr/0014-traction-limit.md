# 0014. A grip limit reduces drive torque; the tyres never slip

- **Status:** Accepted 2027-01-02 by the owner (design revision 5), before implementation (#141)
- **Date:** 2027-01-02
- **Evidence:** [R5](../research/R5-traction-limit.md), corrected 2026-12-29 (PR #136)
- **Owner decisions:** design interview, Q1 to Q8 (2026-12-29 and 2026-12-30)
- **Builds on:** ADR 0007, 0008, 0010, 0011, 0013 and 0015

## Context

At launch both cars ask for more force than a driven axle can usually pass to the road: 10,688 N and 11,460 N, against 7,284 N at friction 0.9 and half the weight (debt TD-13). R5 found that Slice 15's question needs a grip limit but not wheel spin.

Decisions already made that constrain this one: new physics is opt-in with a bit-identical default; parameters fail fast (ADR 0007); torque cliffs use Filippov's rule (ADR 0008); ICE events split the step (ADR 0010); the ledger is booked per sub-interval (ADR 0011); rotating parts enter as a coupling-aware equivalent mass (ADR 0013); gears lose power in the direction it crosses them, on the force they carry (ADR 0015).

## Decision

**1. Ideal traction control.** When the requested force would exceed the grip limit, the engine or motor makes less torque. The change is instant and exact. The wheels keep rolling without slip. This is torque intervention, not a model of a slipping tyre: nothing is dissipated at the tyre, and a lesson must not describe a traction-limited car as spinning its wheels. Both cars get the same control (Q2, 2026-12-29). This is an idealised engineering assumption, and it may bias the comparison: motors respond in under 10 ms and engine throttles in over 200 ms, so it probably flatters the ICE more, and no source found says how much grip either really holds. Using only part of the grip gives the same force limit as a smaller driven-axle share here, but the mechanisms differ. Controller efficiency, delay, wheelspin and slip curves are deferred until data supports them.

**2. The force at the road is limited, not the wheel torque.** With $d$ the selected direction and every force and acceleration measured along it:

$$F_{grip} = \mu\,\lambda\,m g\cos\theta, \qquad F_{road} = F - w\,a \le F_{grip}$$

$F$ is the force the gears hand to the wheels and $w$ the equivalent mass of the driven half of the wheels. $M_u$ is the other half, which the road drives through the car. With $F_{ext}$ the sum of drag, rolling resistance and gravity, the acceleration at the limit follows from the car alone:

$$a_{lim} = \frac{F_{grip} + F_{ext}}{m + M_u}$$

The torque that produces it follows back through the driveline, by the rule of ADR 0015. $K$ is the equivalent mass of what turns in front of the gears (EV rotor; ICE gearbox input and, through a locked clutch, the engine):

$$F_{lim} = F_{grip} + w\,a_{lim}, \qquad F_{0,lim} = \max\left(0,\; \frac{F_{lim}}{e} + K\,a_{lim}\right), \qquad e = \begin{cases}\eta & F_{lim}\text{ drives the motion}\\ 1/\eta & F_{lim}\text{ opposes it}\end{cases}$$

The machine makes the smaller of the requested force and $F_{0,lim}$. At rest, $a_{lim}$ uses the existing static rule for rolling resistance, and "the motion" is the one about to start; if none starts, the gears push.

**3. $a_{lim}$ contains neither $K$, $w$ nor $\eta$.** While the limit holds and some torque is left ($F_{0,lim} > 0$, so the road force equals the grip limit), the acceleration is the same whatever the clutch and the gears do. Once the torque has been cut to zero, turning parts still pull on the car through the gears, and $K$ and $\eta$ count again. This keeps the clutch events safe (Consequences).

**4. One function decides.** The live step, the event probe and both sides of the EV cliff call the same function. It makes one comparison, in torque, with no tolerance, and that one answer sets both the delivered torque and `isTractionLimited` (Q3). At exact equality the car is traction-limited and nothing is cut. A car that asks for no torque is never traction-limited, even at zero grip. The flag implies neither wheelspin nor a torque cut.

**5. Static load.** $\lambda$ is a fixed driven-axle share, stated for each car. No load transfer until P4.

**6. Off by default, and nothing assumed when on (Q7).** Enabling the limit requires friction and both driven-axle shares; a missing or invalid value stops with an error that names it. There are no default values, because each of the three can decide which car wins: with a default share of 0.50, the owner's counterexample would have turned silently into a tie. With the limit off, any of the three names is refused, because it would be ignored (Q8). This departs from ADR 0007, where every parameter has a default. Friction may be 0 to 5. The 5 is an engineering guardrail against typing errors, not a physical bound: the sourced dry range is 0.8 to 1.2 (R5).

**7. Readouts live outside `SimulationState`.** `store.getTraction()` returns a read-only view, like `getEnergyLedger()`, or `null` when the limit is off. The store writes it from the forces it has just integrated, so it describes only the last sub-interval, whose length it also gives (`intervalS`). It never holds a total: energy comes from the ledger alone, because a readout multiplied by a whole step is wrong whenever an event cut the step (Slice 10). A control change leaves the view alone until the next step. Reset and a speed jump clear it. The state fingerprint covers every field of the state, so a new field would change both pinned hashes with no change in physics.

**8. No event is located for entering or leaving the limit.** The delivered force is continuous there, so only its slope changes. This is a claim about the time between events: at an inertia-on lock-up the limit can end with a jump, and that instant is already located (ADR 0013). `isTractionLimited` is not in the UI snapshot.

**9. No new energy entry.** The ledger books delivered work. Torque that was never made did no work, so undelivered work is not heat and is not booked. Energy that a real tyre would lose to slip is left out of the model, not booked elsewhere. So "the limit cut 4,000 N" says nothing about energy.

**10. The rule is symmetric.** It bounds the size of the road force, so a torque against the motion obeys it with the sign reversed. Today that happens only when a drive torque opposes the motion: forward torque while rolling backward in D, or reverse torque while still moving forward after R is chosen at walking pace. There are no brakes, and a closed throttle neither brakes nor regenerates.

**11. A car is traction-limited or powertrain-limited, and only the first makes two cars equal.** While both cars are traction-limited and still deliver torque, equal mass, undriven inertia, resistance, grip and start give equal motion, because $a_{lim}$ contains nothing else. Once either drivetrain offers less than the limit, that ends. It also ends when the limit has cut one car's torque to zero, which needs very little grip and turning parts: at friction 0.05 and share 0.50 on a 15 % slope, with the illustrative inertias, both cars are traction-limited at 12 m/s, yet the ICE, with no torque left, slows down at 1.315 m/s² and the EV at 1.348 m/s². For the default cars, forward at full throttle on the flat, the threshold to 50 km/h is $\mu\lambda$ = 0.660 (0.566 with the illustrative inertias). R5 first published the tie without this condition; the owner's counterexample at friction 1.2 and share 0.60 corrected it.

## Alternatives considered

- **A wheel-slip state.** The only option that shows wheel spin. At peak friction, slip of 5 to 10 % moves the EV's 0–100 km/h time by 3 to 20 ms (R5 §10). It needs tyre data we do not have, a second speed per car and a dissipation entry, and it breaks rolling without slip (B8) and $m_{eq}$ while spinning.
- **Limit the wheel torque at $F_{grip}\,r$.** Simpler, and identical without inertias. With them it wrongly charges the road for spinning up the engine: in locked 1st at 7.06 m/s it would hold the engine at 199 N·m where the road allows 239.
- **Count all four wheels as driven.** Wrong by $M_u a$: about 109 N at lock-up without a limit.
- **Reduce force after the drivetrain has run, by scaling.** The clutch heat is accumulated inside the drivetrain, so it would have to be corrected afterwards in several places.
- **Sliding friction above the limit.** The force would jump at the limit, needing event location and inviting chatter.
- **Brake-based control.** Needs a brake model and a heat entry.
- **New fields in `SimulationState`.** Rejected by decision 7's reason.

## Consequences

- **The clutch stays safe, by proof.** Take one instant at the slip target, where only $K$ differs between the two sides. Let $M = m + M_u + w$ and let $g(x)$ be what the gears pass on of a force $x$: $\eta x$ if it drives the motion, $x/\eta$ if it opposes it. $g$ is increasing and $g(0) = 0$. Without the limit $a$ solves $M a = F_{ext} + g(F_0 - K a)$. The function $h(a) = M a - F_{ext} - g(F_0 - K a)$ is increasing, and $h(0) = -F_{ext} - g(F_0)$ does not contain $K$. So the sign of $a$ does not depend on $K$, for the requested torque and for zero torque alike. With the limit, $a = a_{free}$ if $a_{free} \le a_{lim}$, else $\max(a_{lim}, a_0)$ with $a_0$ the acceleration at zero torque, and $a_{lim}$ does not contain $K$ either. So $a$ keeps its sign across the target, and a lock-up or release cannot undo itself. **Conditions:** friction, axle share and $\eta$ must not depend on the clutch or the gear, and the throttle torque is never negative (true today: no engine braking). The proof is in exact arithmetic; rounding at the target is covered by tests.
- **The EV cliff stays safe.** Both sides get the same limit at the same signed speed, so inside torque stays at or above outside torque. A held speed has $a = 0$, so its force lies between the two and within the limit.
- **Clutch heat changes with torque.** Less torque for longer: at friction 0.9 lock-up moves from 1.034 s to 1.644 s, and the heat from 47.5 to 48.0 kJ.
- **The bound** $d\,a \le \mu g\lambda$ holds only with the limit on, moving forwards in the selected direction, and without gravity helping. Two exclusions were found by search: reversing on a grade, and rolling against the gear.
- **On very low friction, rotating inertia alone can overload the tyres.** Cutting torque cannot prevent it, so the model reports a road force above the limit. It has two forms. When the car slows on a hill, the turning engine pushes forwards, and delivered torque is already zero. When gravity speeds the car up in the selected direction, spinning up the engine loads the tyres backwards, and a small delivered torque only eases it. With the illustrative inertias both need $\mu\lambda$ below about 0.029 on a 15 % slope, which is friction 0.058 at share 0.50 but 0.145 at share 0.20. A real tyre would slide there.
- **Cost.** The budget is +15 % per step with the limit off and +40 % with it on, judged by a method fixed before P3 was timed ([step benchmark](../specs/step-benchmark.md)). The first complete version (`e5bc177`) failed on 2 January 2027 with the limit on: three of five scenarios were over, the worst at +55 % (ratio of lower quartiles; `launchJ`). The owner allowed one further evaluation after a speed-up with identical results and an independent review. That version (`6f9ae87`) passed all five at the first attempt:

  | Ratio of lower quartiles, upper 95 % bound | launch | launchJ | cruise | cruiseJ | eventsJ |
  | --- | --- | --- | --- | --- | --- |
  | Limit on, first version | 1.538 | 1.572 | 1.321 | 1.309 | 1.494 |
  | Limit on, now (budget 1.40) | 1.272 | 1.372 | 1.208 | 1.268 | 1.332 |
  | Limit off, now (budget 1.15) | 1.011 | 0.966 | 0.969 | 0.979 | 0.987 |

  In time, `launchJ` with the limit on takes 1,063 ns per step for both cars, against 786 ns before P3. What made the difference: the torque at the cliff is limited only in a step that reaches it, `requestedN` is worked out when it is read, the EV's readouts are built once, and the last torque ceiling and the ICE's Equivalent Mass are kept until an input changes. Anything added to either must be compared too (mutants M140 to M148).
- **The limit also works against the motion.** When a torque opposes the motion, the gears add to its effect at the wheels, so the machine reaches the grip limit with $\eta^2$ times the torque it would need when driving (EV 0.90, ICE 0.77). Before B11 was corrected the request was too small by the same factor and the limit would have acted too late. The owner's counterexample (EV rolling back in D at 1 m/s, throttle 0.50, friction 0.70, share 0.50) found this; the motor is now cut from 200 to 191.4 N·m.
- **One readout disagrees for one instant.** If an upshift begins exactly at the end of a step, `engineTorqueNm` is already 0 while the forces and the view still describe the pull that just ended. `master` does this today; changing it would alter existing results.
- **The comparison is between torques.** Where gear friction helps to hold a car at rest, the road force can equal the grip limit while the machine makes less torque than the limit allows. Nothing is cut, and the flag stays false.
- **A step that crosses the EV cliff from rest** needs the limit at the cliff ahead of the car, which the way the delivered torque sends it decides, not the sign of a zero speed. So the limit at the cliff is worked out when the step has reached it, and never in the other steps. The early review found this (#141). It needs about 168 m/s², so gravity of at least about 33 m/s² with the longest step.
- **The workbench does not use it (Q5).** Modules 1 to 4 keep unlimited grip. There is no switch until a separate design is approved, and Module 3 must first follow the delivered torque. The limit is reached through the store's configuration and `getTraction()` only. A course explorer must run the production physics and must not copy the rule; a separate infrastructure change makes that possible in a browser (Q6).
- **Scope of claims (Q1, 2026-12-29).** The model isolates mechanisms; it does not predict which real car wins. Slice 15 compares equal cars, a case where the tie breaks, and one labelled illustrative case with unequal driven-axle shares. Load transfer, real-vehicle comparisons and empirical validation are outside P3.
- **Rolling resistance** acts on the car as a whole, as it did before. Taken off at the driven wheels instead, it would not use up grip, and 0 to 50 km/h at friction 0.9 and share 0.50 would take 3.200 s instead of 3.244 s for both cars.
- **Limits to teach:** no wheel spin, no load transfer, one friction value, instant control, one driven axle (a share of 1 is not all-wheel drive, because half the wheels still count as undriven), no brakes. The park pawl holds the car on any friction. Do not compare front and rear drive before P4.
- **Revisit when** the gear loss stops being one constant (ADR 0015), load transfer (P4) makes grip depend on acceleration, brakes arrive (P5), or friction depends on slip or gear.
