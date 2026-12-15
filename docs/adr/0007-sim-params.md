# 0007. Simulation parameters: an immutable object injected at store creation

- **Status:** Proposed (accepted on the merge of P1, #68)
- **Date:** 2026-12-14
- **Decided by:** the owner, 2026-12-14 (P1 proposal, three decisions below)

## Context

Every physical constant is a module-level `const`. Phase 2 needs to vary parameters without changing today's results. Slice 13 (sensitivity) comes first, then equivalent mass, traction, the battery and Motor v2. Policy Q1 requires new physics to be opt-in with a bit-identical default (ADR 0006, row P1).

`VehicleParams` and the frozen `VEHICLE_PARAMS` already existed. The force model (`computeLongitudinalForces`) and the boundary-aware step (B3, ADR 0008) already took a `params` argument, but the store always passed the constant. The drivetrain, powertrain and PMSM code read their own constants directly, including `WHEEL_RADIUS_M`.

## Decision

- **One immutable object per store.** `createSimulationStore({ params })` resolves optional overrides once, before any state exists, with `resolveSimParams`. It validates them, deep-freezes the result, and holds it for the store's lifetime. `getParams()` returns it read-only. There is no setter, and `reset()` keeps the parameters, just as it keeps the selected gear. Parameters are not part of `UiSnapshot` or `SimulationState`.
- **The default is today's object.** `DEFAULT_PARAMS.vehicle` *is* `VEHICLE_PARAMS`, the same frozen object. Without `params`, or with only empty groups, the store holds `DEFAULT_PARAMS` and runs the same operations on the same values. A trace fingerprint (every leaf of `SimulationState` after every step, in five scenarios) proves this against the pre-P1 store at `9506a8c`. It is tested, not assumed.
- **Scope: vehicle parameters only** (owner decision 1). P1 defines one group: mass, drag coefficient, frontal area, rolling resistance coefficient, air density and gravity. Each later feature PR adds the group its slice needs, with its own defaults and tests. There is no generic registry or plugin mechanism until several model versions exist (owner policy Q6).
- **Fail fast** (owner decision 2). An unknown group or key (own keys only, so `constructor` is unknown too), a group that is not an object, a value that is not a finite number, a value above $10^6$ or a positive value below $10^{-6}$ (numerical safety limits that keep $m g$ and $F/m$ finite, not physical plausibility), a mass, frontal area or gravity that is not positive, or a negative drag coefficient, rolling resistance or air density throws a `RangeError` at store creation. The error names the field, for example `SimParams: vehicle.massKg must be > 0, got 0`. Nothing is clamped silently. (Controls are clamped, because they come from a learner's slider; parameters come from code, and a silently clamped experiment would give a wrong answer with no warning.)
- **Wheel radius stays fixed** (owner decision 3). `wheelRadiusM` is not overridable. The force model reads `params.wheelRadiusM`, while the drivetrain and EV motor speed read `WHEEL_RADIUS_M`. Overriding one without the other would desynchronise tractive force and motor speed. This holds until both read a single authoritative source.
- **Parameters are not controls.** Controls are what a learner changes while the simulation runs; parameters describe the car. A setting learners toggle live, to compare a baseline with an enhanced model, belongs in `SimulationControls` (slice plan v2 §9).

## Consequences

- An experiment creates one store per parameter set. Two stores in one process are isolated (tested by interleaving them).
- Module constants (`VEHICLE_PARAMS`, `WHEEL_RADIUS_M`, …) stay exported, so no import breaks. Inside the store, the force model and the integrator read the vehicle group only from `params`. The one exception is the wheel radius: the display wheel angle (`integrateVehicle`) and the drivetrain still read `WHEEL_RADIUS_M`, which is why it is not overridable.
- UI views that read constants directly, such as the takeaways drawer and the Module 2 and 3 labels, are correct only for the defaults. The workbench always creates its store with the defaults. Putting parameters in the UI would need its own decision.
- The fingerprint test is a Characterisation Test. A later PR that adds a field to `SimulationState`, or deliberately changes default behaviour, re-pins it and says which.
- Cost per step: none. The store holds the object reference in a closure where it used to read a module constant.

## Alternatives considered

- **Mutable module constants:** these leak between stores and tests, and break isolation and determinism.
- **Parameters inside `SimulationControls`:** this would put car descriptions into React snapshots and the 60 fps setters, against the dual-tier rule (ADR 0002).
- **All groups at once** (drivetrain ratios, efficiencies, EV envelope, wheel radius): new signatures across the drivetrain, PMSM and UI for parameters that no approved slice varies yet.
- **Clamping invalid values:** it hides a broken experiment, and the owner rejected it.
- **A generic parameter registry:** premature with one concrete group.
