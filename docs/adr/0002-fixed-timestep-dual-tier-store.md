# 0002. Fixed-timestep store with dual-tier state access

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

Two forces pull on the simulation state.

1. **Determinism.** A quarter-mile time or a stall must not depend on whether the user has a 60 Hz laptop or a 144 Hz monitor, or on a dropped frame.
2. **Render cost.** Values such as `rpm`, `velocityMps`, `rotorAngleRad` and `phaseAnglesRad` change every frame. Pushing them through React state re-renders component trees 60+ times a second across four modules.

The naive approach integrates with the raw frame delta (`state += rate * dt`) and stores everything in `useState`. The first makes results frame-rate dependent and unstable on long frames. The second drops frames on modest hardware.

## Decision

`createSimulationStore()` (a Deep Module) owns all simulation state and exposes:

- **A Fixed-Timestep Loop.** `step(dt = FIXED_DT)` integrates the requested `dt`, clamped to `MAX_STEP_DT`; the default is `FIXED_DT = 1/60 s`. `advance(realElapsedS)` banks scaled real time and runs whole `FIXED_DT` steps, capped at `MAX_STEPS_PER_ADVANCE = 8` per call so a background tab cannot trigger a spiral of death.
- **Dual-Tier State Access.**
  - *Live tier:* `getMutableState()` returns the state mutated in place. Canvas/SVG renderers read it inside their own `requestAnimationFrame` callback and write to the DOM by ref.
  - *Discrete tier:* `subscribe` + `getUiSnapshot()` are `useSyncExternalStore`-compatible. The snapshot reference changes only when discrete UI state changes (`isPlaying`, `controls`, `ice.gear`, `ice.isShifting`, `ice.isStalled`, `activeModule`).

## Alternatives considered

- **Variable timestep.** Rejected: frame-rate-dependent results and integrator blow-ups on long frames.
- **Everything in React state or context.** Rejected: re-render cost at 60 fps, and torn reads between components.
- **A general-purpose state library.** Rejected: it would still need the same live/discrete split, plus a dependency inside the pure physics boundary.

## Consequences

- Tests can call `step()` N times and assert exact outcomes, with no timers.
- Renderers must never copy live values into `useState`. This is a review rule in `CLAUDE.md`.
- Adding a new discrete field means updating the snapshot builder and its equality check, or React will not see the change.
