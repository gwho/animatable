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

## Amendment (2026-12-13): scope of the determinism claim

The decision above is unchanged. This note narrows what "deterministic" promises.

- **Within one JavaScript engine,** equal inputs and equal step sequences give bit-identical results. The store test `is deterministic for identical inputs` checks this.
- **Across engines,** results can differ in the last bits on a graded road. `Math.sin`, `Math.cos` and `Math.atan` (used for the road grade in `vehicleDynamics.ts`) are *implementation-approximated* in ECMA-262 (§21.3.2, "Function Properties of the Math Object"), so V8, SpiderMonkey and JavaScriptCore may return different nearest-double results. `Math.atan2` and `Math.hypot` are too, but they feed only Module 3 telemetry (`pmsm.ts`), not the dynamics.
- **Size of the effect,** measured at `960fbb1` by forcing every one of those five functions one unit in the last place up or down and running 900 fixed steps (15 s) at full throttle: at 0 % and 5 % grade, no change in either car's distance; at 10 % grade, at most 5.7 × 10⁻¹⁴ m. This bounds a one-ulp disagreement; it is not a measurement of a specific pair of engines.
- **Flat-road runs** call these functions only with argument 0, where every engine we know of returns the exact values 0 and 1, and otherwise use only `+ − × ÷`, `Math.abs/min/max/sign/round`, which IEEE 754 and ECMA-262 define exactly. Flat-road results are therefore expected to match across engines, but this has not been tested in a second engine.

Consequence for tests: exact-equality baselines are valid in CI (one engine, Node). A test that compares graded runs across engines must use a tolerance, not `toBe`.
