# R3: How do production transmissions inhibit reverse at speed, and what should the workbench model?

- **Issue:** #33
- **Author:** Claude Opus 5.5 (research agent), for the repository owner
- **Investigated SHA:** `960fbb1dae5d9875572b9dcb7d086d4c71bcc090` (`origin/master` on 2026-12-13)
- **Status:** Draft

## Claim tags

Every significant claim carries exactly one tag and a traceable reference.

| Tag | Meaning |
| --- | --- |
| **[LAW]** | Established physical law |
| **[DERIVED]** | Mathematical consequence of tagged statements |
| **[EMPIRICAL]** | Measured data, with its source and test conditions |
| **[APPROX]** | Engineering approximation, with its range of validity |
| **[UNVERIFIED]** | Assumption not yet checked |
| **[RECOMMENDATION]** | The author's judgement |

A reference gives a DOI, ISBN, standard number or URL, plus the access date and the page or section where possible. **Never invent a citation or a number.** A source that could not be opened goes under "Unavailable evidence", not into the references. Every number comes from a cited source or from this report's own experiment.

## 1. Executive summary

Pending.

## 2. Research question and motivation

Audit finding F02 (backlog rank 2, "Material") says the physics accepts `gearSelector = 'R'` at any road speed. At 100 km/h with full throttle the ICE applies about −3,281 N·m at the wheels, brakes the car to a stop in about 4.3 s and then drives it backwards. The EV does the same with about −2,063 N·m. The only reverse interlock in the code base lives in Module 4's visual model, which is not connected to vehicle speed. PR-B2 (#41) will change this behaviour, and Slice 18 (brakes and regeneration) builds on it. Both need an evidence-based answer to four questions:

1. How do torque-converter automatics, dual-clutch transmissions (DCT), automated manual transmissions (AMT), manual transmissions and EV drive controllers respond when the driver requests R while the car is moving forward?
2. At what speed thresholds?
3. Is the response a shift to neutral, a refusal (the current gear is kept), delayed engagement, a warning, or (for a manual with an unsynchronised reverse idler) gear clash and grinding?
4. What should the workbench model for both cars, including Module 4's visual interlock?

Why it matters for teaching: the simulator presents a physically impossible manoeuvre (braking from 100 km/h on the reverse gear) as normal. It also hides a second error. The clutch slip power the ICE reports during that manoeuvre is about 4.5 times too low (bug B1, #39), and the EV's sign conventions mix regeneration and plugging (section 4). A learner who uses R as a brake learns the wrong lesson about energy flow just before Slice 18 teaches braking energy.

## 3. Existing implementation

Pinned at the investigated SHA. Base URL: `https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/`.

- **Selector → direction.** [`selectorDirection`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/drivetrain.ts#L55-L57) maps `'R'` to −1 unconditionally. No speed input exists. The store setter [`setGearSelector`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/simulationStore.ts#L387) writes the control without any guard, and [`stepOnce`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/simulationStore.ts#L249-L279) passes it to both drivetrains every step.
- **ICE reverse path.** In [`computeIceWheelTorque`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/drivetrain.ts#L138-L155) reverse cancels any shift and uses `ICE_REVERSE_RATIO · ICE_FINAL_DRIVE = 3.4 · 3.5 = 11.9`. [`wheelCoupledRpm`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/drivetrain.ts#L69-L72) clamps motion against the selected direction to 0 rpm, so with the car rolling forward in R the input shaft is reported at 0 rpm instead of about −9,864 rpm. In `auto-slip` the [slipping branch](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/drivetrain.ts#L232-L238) then holds the engine at the launch slip speed (2,800 rpm at full throttle), passes the full engine torque, and reports slip power as `T · ω_engine` (bug B1). The [return statement](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/drivetrain.ts#L242) multiplies by `direction = −1`, giving negative wheel torque. In `locked-clutch` the coupled speed of 0 rpm is below 750 rpm, so the engine stalls at once and wheel torque is zero.
- **EV reverse path.** [`stepEvDrivetrain`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/drivetrain.ts#L281-L290) sets `phaseSequence = 'ACB'` immediately, computes torque magnitude from `|rpm|` through [`getEvFullLoadTorque`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/powertrains.ts#L73-L85) and multiplies by `direction = −1`. No electrical power is computed anywhere.
- **Integrator.** [`integrateLongitudinal`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/vehicleDynamics.ts#L101-L117) clamps a velocity sign change to an exact stop for one step; the next step starts from rest and, with R still applied, accelerates backwards.
- **Existing speed gate for P only.** [`PARK_PAWL_ENGAGE_MPS = 0.5`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/simulationStore.ts#L53-L54) and its [use in `integrateVehicle`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/simulationStore.ts#L183-L191) show the pattern already in the store: above 0.5 m/s, P behaves like N.
- **Module 4 visual interlock.** In [`stepIce` of `reverseModel.ts`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/components/modules/reverse/reverseModel.ts#L183-L191) the shift fork may not slide the reverse idler in while the *visual* output shaft still turns (`|outputOmega| > STOP_EPS = 0.05` rad/s). That output shaft coasts on its own time constant; it does not read vehicle speed. The audit cites lines 194–198; at this SHA those lines are the forward synchroniser and the interlock is at lines 183–191. The [EV side, `stepEv`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/components/modules/reverse/reverseModel.ts#L247-L252) swaps the commanded phase sequence instantly and slews the rotor through zero with no interlock.
- **Tests.** The only reverse test, [`EV reverse inverts the phase sequence and drives backwards`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/__tests__/physics.test.ts#L230-L237), starts from rest. Nothing tests R at speed.
- **Guided Scenario D.** [`case 'D'`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/app/scenarios.ts#L126-L132) pauses the store, selects D, then selects R after 1.5 s to animate Module 4. It depends on R being selectable while the store is paused at whatever speed the car had.

## 4. Physical principles and governing equations

Pending.

## 5. Variable definitions, SI units and sign conventions

Pending.

## 6. Assumptions and operating limits

Pending.

## 7. Worked numerical examples

Pending.

## 8. Current vs expected behaviour

Pending.

## 9. Supporting evidence and primary references

Pending.

## 10. Alternative modelling approaches

Pending.

## 11. Uncertainty and sensitivity analysis

Pending.

## 12. Recommended engineering decision

Pending.

## 13. Proposed verification and validation tests

Pending.

## 14. Implications for educational slices

Pending.

## 15. Unresolved questions

Pending.

## Reproduction

Pending.

## Independent review

Written by a reviewer who did not author the report and who tried to refute it: derivations, dimensions, parameter conventions, every reachable reference, every number (by re-running the experiment), alternative explanations, and whether the evidence supports the recommendation.

### Reviewer findings

### Author responses

### Unresolved disagreements

Recorded verbatim. Never resolved silently.
