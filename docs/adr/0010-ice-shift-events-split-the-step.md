# 0010. ICE upshift events split the store's step

- **Status:** Proposed (accepted on the merge of B9, #82)
- **Date:** 2026-12-15

## Context

Each ICE upshift is two events: the onset, when the coupled engine speed reaches `ICE_UPSHIFT_RPM` (6,200 rpm), and the end, 0.3 s later. The drivetrain checked for an upshift only at the start of each step, and the interrupt ran for whole steps. That gave two separate errors (B9, finding F17).

- **Onset.** The shift started at the first step boundary after the crossing, late by up to one step. The car kept full torque for that time. The delay was a different part of a step for every shift and every Δt: 8.5, 1.3, 3.5 and 4.9 ms for the four shifts at 60 Hz.
- **Duration.** The interrupt lasted ⌈0.3/Δt⌉ steps. That is exact when Δt divides 0.3 s (30 to 7,680 Hz by doubling) and 311.1 ms at 45 Hz.

Because of the onset jitter, the ICE quarter-mile differences did not halve as Δt halved (ratios 0.571, then 2.22). Slice 09 taught this as a limitation. A smaller step does not cure it: the misplacement only gets smaller, by an amount that keeps jumping around.

Owner decisions: W3-D1 (a default-on correctness fix, no legacy flag) and W3-D4 (ship with the Slice 09 update; the "Before B9" numbers are a historical fixture pinned to `a656374`, contract R20.6).

## Decision

The store advances the ICE in sub-steps cut at its shift events (`stepIce` in `simulationStore.ts`). Events are taken in time order:

- **End.** If a shift is running and its remaining time is shorter than what is left of the step, the sub-step lasts exactly that remaining time. The drivetrain's timer then reaches zero, the new gear engages, and the rest of the step drives in the new gear.
- **Onset.** If an auto-D upshift is possible, the store first works out the sub-step's wheel torque from a copy of the drivetrain, so the real drivetrain is untouched. It then computes the acceleration *a* from the forces at the start of the sub-step. Explicit Euler keeps *a* constant within the sub-step, so the speed is linear in time, and the crossing of the gear's upshift speed $v^* = \omega_{up} r/(i_g i_{final})$ happens exactly at $s^* = (v^* - v_0)/a$. The probe's torque equals the sub-step's because the coupled drive torque does not depend on Δt (only the Neutral free-rev and the clutch temperature do). This is the same constant-acceleration crossing that ADR 0008 uses at the EV cliffs, and the same linear interpolation as `recordQuarterMile`. The sub-step runs to s* with drive torque, then `beginIceUpshift` starts the shift with 0.3 s left.
- **Sub-step contents.** Each sub-step runs the drivetrain, the vehicle integrator, the quarter-mile recorder and the crank angle over its own length.
- **Steps without an event.** These run as a single sub-step, so they are bit-identical to before. Every EV value, the locked-4th scenario and every run without an upshift are unchanged.
- **Event cap.** At most `MAX_ICE_EVENTS_PER_STEP` (4) events are handled per step. Past the cap, the rest of the step runs without splitting, so a step can never loop forever. At the store's step sizes (Δt ≤ 0.1 s, shift 0.3 s) a step holds at most one end and one onset.
- **Upshifts the store does not split.** A step that *starts* at or above 6,200 rpm, for example after `setVehicleSpeed`, still starts its shift at the step start, inside `stepIceDrivetrain`. That onset is exact too, because the crossing was at the step boundary. *(Amended by TD-25, #131: "at or above 6,200 rpm" is decided by speed, v ≥ v\*, in `hasReachedIceUpshift`, which the event search also asks. Before, the drivetrain compared the engine speed recomputed from v, which rounds to just under 6,200 at v\* in 2nd and 4th, and the shift was missed for one step, or altogether if the car was slowing. In 1st the rpm rounds up one double below v\*, so a coasting car shifted one double early.)*
- **No conflict with the EV cliff split.** The EV torque-cliff split (ADR 0008) and this split act on different cars, so no step has to order one against the other.

## Alternatives considered

- **Leave the drivetrain to count fractional time.** Rejected. The drivetrain cannot find the crossing on its own: the crossing depends on the vehicle's acceleration, which belongs to the store and the vehicle model. A drivetrain-only fix could correct the duration but not the onset.
- **A smaller step near shifts (adaptive Δt).** Rejected. It shrinks the error but leaves it, and it changes the fixed-timestep contract (ADR 0002).
- **An opt-in flag with today's behaviour as the default.** Rejected by the owner (W3-D1). The old timing is a numerical artefact, not a model choice.
- **Detect the crossing after the fact and roll back.** Rejected. The vehicle and drivetrain would have to be snapshotted and restored. Predicting from a copy of the drivetrain is simpler, and the prediction is exact for the explicit Euler step.

## Consequences

- **Exact timing.** Onset is within 1e-9 s of the in-step crossing, and the duration is 0.300 s within 1e-9 s at every rate, 45 Hz included. The number of shifts is the same from 30 to 7,680 Hz (`shiftEvent.test.ts`).
- **Convergence.** The ICE quarter-mile differences now halve from the start: ratios 1.988, 1.996 and then within 0.012 of 2. The 60/120 Hz Richardson estimate moves to within 0.011 ms of the finest pair; before, it was 2.5 ms away. Global accuracy stays first order (explicit Euler).
- **Re-baselined values.** At 60 Hz the ICE 400 m time is +1.863 ms, its 0–100 km/h time +2.127 ms, and the fingerprint moves (`609f6da5…`). The ICE mass elasticity of the 0–100 km/h time is now a stable 0.921 at every perturbation size. Before, it ranged from 0.865 to 0.955 depending on the perturbation size, and research report R2's 0.955 was that artefact.
- **Readouts.** In a step where a shift starts, the readouts describe the final sub-interval, as after a cliff split (ADR 0008). `isShifting` is true and the engine already reads the synchroniser's pull towards the new gear.
- **Cost.** In auto D, one extra drivetrain evaluation (the probe) per step while an upshift is possible, plus one more sub-step per event. That is negligible.
- **Downshifts and the launch clutch are not affected.** Downshifts have no torque interrupt, and the launch clutch is continuous.
