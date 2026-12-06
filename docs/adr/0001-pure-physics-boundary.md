# 0001. Pure physics boundary

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

The workbench's value is in the numbers: the 750 RPM stall cliff, the 300 ms Shift Interrupt, 400 Nm flat EV torque, Back-EMF meeting the 800 V bus at 4,500 RPM. Those numbers have to be right, and they have to be the *same* numbers in all four modules.

The naive approach is to compute physics where it is drawn: torque inside a React component, the integrator inside a `useEffect`, gear speeds inside an SVG render function. That is fast to write and quickly becomes untestable. Every check needs a DOM, timing depends on the browser's frame rate, and two modules can quietly disagree about the same motor.

## Decision

All vehicle dynamics, torque curves, gear ratios and electromagnetics live in `src/physics/` as deterministic, framework-agnostic TypeScript:

- No imports from `react` or `react-dom`.
- No DOM globals (`window`, `document`, `requestAnimationFrame`). Anything browser-shaped is injected (see ADR 0003).
- `src/physics/index.ts` is the only public entry point.

A Vitest test (`architectural invariants` in `src/physics/__tests__/physics.test.ts`) scans every file in `src/physics/` and fails the build if either rule is broken.

## Alternatives considered

- **Physics inside components or hooks.** Rejected: it couples correctness to rendering, needs jsdom for every assertion, and invites duplicated, diverging models.
- **Convention only, no test.** Rejected: an invariant without enforcement erodes with the first "quick fix". The test is cheap and the error message points at the offending file.
- **A separate npm package.** Rejected for now: a directory boundary plus a test gives the same isolation without versioning overhead. Revisit if the engine is reused outside this app.

## Consequences

- Physics tests run in plain Node in milliseconds, which makes `physics-unit-tests` a fast CI Gate (ADR 0004).
- Every module reads one model, so the drag strip, the cutaway and the field explorer cannot disagree.
- Renderers must adapt physics output for display (for example slow-motion gear angles in `displayKinematics.ts`) instead of changing the physics.
