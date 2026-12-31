# 0008. Event-split Filippov step at the EV torque cliffs

- **Status:** Proposed (accepted on the merge of B3, #40)
- **Date:** 2026-12-14

ADR 0006 reserves 0007 for the SimParams feature (P1), so this record takes 0008.

## Context

The EV envelope has a Torque Cliff in each mode: 400 N·m to 0 above 4,500 rpm with field weakening off, 100 N·m to 0 above 18,000 rpm with it on. The explicit Euler step evaluates torque at the start-of-step speed, so near a cliff it alternates between full and zero torque. At 60 Hz the car chattered about 60.5 km/h with a 400 N·m torque swing and 3.4 acceleration sign flips per second; the terminal speed depended on the timestep (0.27 km/h spread across 30–120 Hz).

The continuous *model* has a well-defined answer: a Filippov sliding mode, in which the car holds the cliff speed with the torque that exactly balances road load (Filippov, *Differential Equations with Discontinuous Righthand Sides*, Kluwer 1988). This is a property of the idealised cliff, not of real motors: the 4,500 rpm cliff is the R = L = 0 limit (CLAUDE.md, D2), and a real machine fades gradually and settles where that fade meets road load. The chatter, by contrast, is purely numerical, so removing it is right whatever the cliff's realism.

## Decision

Integrate the EV with `integrateLongitudinalWithBoundary` (`vehicleDynamics.ts`):

- Split any step that crosses ±v_b at t_c = (v_b − v₀)/a₀, the exact crossing time of the constant-acceleration Euler model.
- At v_b, apply the Filippov rule: hold v_b with the Equilibrium Torque when both sides push onto it; otherwise continue with the destination side's force. Repulsive ties pick inside, matching the envelope's closed `<=` interval.
- Classify a step that starts exactly on v_b before it moves. The integrator writes v_b itself, so exact equality is reachable and no tolerance band is needed.
- Run the classifier only when the jump is non-zero, so throttle-0 coasts and every step without a crossing are bit-identical to the plain Euler step.
- Recompute v_b every step from the current mode; never cache it.

The integrator receives forces and a boundary description; it has no motor constants. The envelope describes its own discontinuity (`getEvTorqueDiscontinuity`).

> **Amended by [ADR 0015](0015-gear-loss-follows-the-power-flow.md) (#137).** The one-sided forces at v_b follow the gears' power flow. A step that turns a car round stops it at 0 instead of testing the far cliff, and so does the second part of a split step. That case needs a light car beside the cliff; before, it could gain energy.

## Alternatives considered

- **Smooth ramp over w rpm.** Rejected: it changes the taught torque curve and shifts the terminal speed by an amount set by an arbitrary w (+0.26 km/h at w = 20 rpm, +5.2 at 400), and narrow ramps are stiff and still ring at 30 Hz. Kept only as a teaching comparison.
- **Event split without the sliding rule.** Rejected: the car re-enters the inside on the next step and still chatters.
- **Slide only, transversal crossings unsplit.** Rejected (owner decision Q10b): it keeps the O(dt) local event error, so convergence ratios stay erratic (1.02, 3.62, 1.02 for R on a 15 % downhill) instead of 2.00.
- **Hysteresis or an rpm tolerance band.** Rejected: it adds an unexplained parameter and a stored latch that can hold the car after the conditions change.

## Consequences

- Held speeds are exact at every timestep; global accuracy stays first order (explicit Euler), with the event error reduced from O(dt) to O(dt²) locally.
- Readouts in a crossing step describe the force over the final sub-interval; the live tier gains `requestedTorqueNm`, `availableTorqueNm` and `isBoundaryHeld`. The UI snapshot is unchanged (ADR 0002).
- When Motor v2 replaces the field-weakening-off cliff with a gradual fade, the 18,000 rpm cut-off still uses this step.
- The ICE is untouched: its rev-limiter fade is continuous, so it has no sliding mode.
