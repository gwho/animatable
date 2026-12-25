# ICE vs. EV Bottom-Up Engineering Course

Phase 1 has seven slices, one architectural layer each, from domain types up to CI/CD; Phase 2 ([below](#phase-2-derive-implement-validate)) derives, implements and validates the physics models. Every slice ships three artifacts:

- a **tutorial** (`tutorials/0N-slug.md`): a deep-dive reading guide with pinned code citations and a "Why Not the Obvious Way?" table;
- a **lesson** (`lessons/000N-slug.html`): one self-contained HTML page with a live widget;
- a **lab** (`labs/0N-slug-lab.md`): a trace prediction, a sabotage bug hunt and a small test-first edit.

## How to take the course

- **Online:** <https://gwho.github.io/animatable/course/>
- **Locally:** `open course/index.html`. Lessons need no build step and no server.

Take the slices in order. A slice that is still being written is marked "Coming soon". The specification is [`docs/specs/bottom-up-course.md`](../docs/specs/bottom-up-course.md), and ADR [0005](../docs/adr/0005-course-in-repo-static-html.md) explains why the course lives here as static HTML.

## Slice 01: Types, Constants & Domain Invariants

How the domain is spelled in TypeScript: string unions, co-located constants, NaN guards and the Pure Physics Boundary.

[Tutorial](tutorials/01-types-constants-invariants.md) · [Lesson](lessons/0001-types-constants-invariants.html) · [Lab](labs/01-types-constants-invariants-lab.md) · Issue #11

## Slice 02: Pure Physics Solvers & Zero-Speed Clamping

Torque curves as pure functions, the stall latch, and static friction at v = 0.

[Tutorial](tutorials/02-pure-solvers-zero-speed.md) · [Lesson](lessons/0002-pure-solvers-zero-speed.html) · [Lab](labs/02-pure-solvers-zero-speed-lab.md) · Issue #12

## Slice 03: Seam-First Unit Testing with Vitest

Testing through seams, the architectural-invariant test and fake-timer scenarios.

[Tutorial](tutorials/03-seam-first-testing.md) · [Lesson](lessons/0003-seam-first-testing.html) · [Lab](labs/03-seam-first-testing-lab.md) · Issue #13

## Slice 04: The 60fps State Boundary

The Fixed-Timestep Loop, Dual-Tier State Access and a stable `useSyncExternalStore` snapshot.

[Tutorial](tutorials/04-60fps-state-boundary.md) · [Lesson](lessons/0004-60fps-state-boundary.html) · [Lab](labs/04-60fps-state-boundary-lab.md) · Issue #14

## Slice 05: Rendering Primitives: SVG Gears vs. HiDPI Canvas

Exact gear meshing, imperative updates by ref, and canvas backing stores scaled by `devicePixelRatio`.

[Tutorial](tutorials/05-svg-gears-hidpi-canvas.md) · [Lesson](lessons/0005-svg-gears-hidpi-canvas.html) · [Lab](labs/05-svg-gears-hidpi-canvas-lab.md) · Issue #15

## Slice 06: React Composition, Lifecycle Cleanup & Scenario Presets

Tabs and the overview, rAF gating with `useModuleActive`, and scenario runners with injected timers.

[Tutorial](tutorials/06-composition-lifecycle-scenarios.md) · [Lesson](lessons/0006-composition-lifecycle-scenarios.html) · [Lab](labs/06-composition-lifecycle-scenarios-lab.md) · Issue #16

## Slice 07: CI/CD Pipelines, Lockfile Determinism & PR Review Gates

Three CI Gates, `npm ci`, least-privilege workflows and the Pages deploy.

[Tutorial](tutorials/07-ci-cd-review-gates.md) · [Lesson](lessons/0007-ci-cd-review-gates.html) · [Lab](labs/07-ci-cd-review-gates-lab.md) · Issue #17

## Phase 2: Derive, Implement, Validate

Slices 08–26 and the maths primer M1 teach how the workbench's models are derived, implemented and validated: one engineering question, one maths concept and one software concept per slice, 60–80 minutes each. Titles are working titles until each slice is planned. The rules are in [`docs/specs/phase-2-course-contract.md`](../docs/specs/phase-2-course-contract.md); the cumulative maths reference is [`math/README.md`](math/README.md), and optional deep dives are listed in [`companions/README.md`](companions/README.md).

Tracks: **A** trustworthy numbers (08–12), **B** vehicle realism (13–18), **C** electrical (19–26, with M1).

## Slice 08: Stepping Time Forward: from F = ma to Code

How does the workbench turn a force into motion? Rate of change and the Euler update.

[Tutorial](tutorials/08-stepping-time-forward.md) · [Lesson](lessons/0008-stepping-time-forward.html) · [Lab](labs/08-stepping-time-forward-lab.md) · Issue #38

## Slice 09: How Wrong Is the Answer? Error and Order

How wrong is the displayed quarter-mile time? Truncation error and order of accuracy.

[Tutorial](tutorials/09-how-wrong-is-the-answer.md) · [Lesson](lessons/0009-how-wrong-is-the-answer.html) · [Lab](labs/09-how-wrong-is-the-answer-lab.md) · Issue #66

## Slice 10: Where Does Every Joule Go? The Energy Ledger

Work, the discrete work–energy identity, and a conservation invariant as a test: why balanced books are not right answers.

[Tutorial](tutorials/10-where-does-every-joule-go.md) · [Lesson](lessons/0010-where-does-every-joule-go.html) · [Lab](labs/10-where-does-every-joule-go-lab.md) · Issue #88

## Slice 11: Cliffs, Shifts and Events

Why a fixed step chatters at the EV's torque cliff: piecewise functions, locating a crossing inside a step, and the Filippov sliding rule.

[Tutorial](tutorials/11-cliffs-shifts-and-events.md) · [Lesson](lessons/0011-cliffs-shifts-and-events.html) · [Lab](labs/11-cliffs-shifts-and-events-lab.md) · Issue #90

## Slice 12: First-Order Lags Done Right

Why the engine revs faster when the step is bigger: the exact solution of a first-order lag, step-size independence, and Euler against the exact update.

[Tutorial](tutorials/12-first-order-lags-done-right.md) · [Lesson](lessons/0012-first-order-lags-done-right.html) · [Lab](labs/12-first-order-lags-done-right-lab.md) · Issue #101

## Slice 13a: Which Parameter Matters Most?

A heavier car is how much slower? Elasticity as a dimensionless sensitivity, the mass power laws, and measuring them on the simulator through a parameter object. Continues in Slice 13b.

[Tutorial](tutorials/13a-which-parameter-matters-most.md) · [Lesson](lessons/0013a-which-parameter-matters-most.html) · [Lab](labs/13a-which-parameter-matters-most-lab.md) · Issue #103

## Slice 13b: Building and Interpreting a Tornado Chart

Ranking every parameter by its elasticity, and what a ranking cannot tell you: ties and identifiability, rankings that change with the question, and sensitivity against uncertainty. Follows Slice 13a.

[Tutorial](tutorials/13b-building-and-interpreting-a-tornado-chart.md) · [Lesson](lessons/0013b-building-and-interpreting-a-tornado-chart.html) · [Lab](labs/13b-building-and-interpreting-a-tornado-chart-lab.md) · Issue #104

## Slice 14a: Why Does First Gear Make the Car Feel Heavier?

Equivalent mass: spinning parts as kilograms, why the gear ratio counts twice, and predicting each car's 0–100 km/h time by hand. All inertias are illustrative. Continues in Slice 14b.

[Tutorial](tutorials/14a-why-does-first-gear-feel-heavier.md) · [Lesson](lessons/0014a-why-does-first-gear-feel-heavier.html) · [Lab](labs/14a-why-does-first-gear-feel-heavier-lab.md) · Issue #121

## Slice 14b: Where Does the Flywheel's Energy Go?

Coupling work: the energy that moves when a spinning part joins or leaves the car, at each shift and at clutch lock-up, and what a balanced ledger does and does not prove. All inertias are illustrative. Follows Slice 14a.

[Tutorial](tutorials/14b-where-does-the-flywheels-energy-go.md) · [Lesson](lessons/0014b-where-does-the-flywheels-energy-go.html) · [Lab](labs/14b-where-does-the-flywheels-energy-go-lab.md) · Issue #123

## Slice 15: The Traction Limit

Is 400 Nm at 0 rpm really what wins the launch? Inequalities and saturation.

Coming soon

## Slice 16: Load Transfer

Why a rear-wheel-drive car launches harder: a moment balance and an algebraic loop.

Coming soon

## Slice 17: Validation Against Real Cars

Is the simulator right about real cars? Relative error, tolerance bands and uncertainty.

Coming soon

## Slice 18: Brakes and Regeneration

How much braking energy comes back? Signed power and direction-dependent efficiency.

Coming soon

## Slice 19: The Battery and the Sagging Bus

Why an EV is slower when cold and nearly empty: the quadratic formula and maximum power transfer.

Coming soon

## Slice 20: State of Charge and Drift

Can you trust the battery percentage? Integrating current and accumulated bias.

Coming soon

## Slice M1: Maths Primer: Describing Things That Spin

Vectors, 2×2 rotation matrices and complex phasors.

Coming soon

## Slice 21: Clarke and Park Transforms

How three AC currents become two steady numbers.

Coming soon

## Slice 22: The dq Voltage Equations

Why torque fades gradually at base speed without Field Weakening.

Coming soon

## Slice 23: The Current Circle and MTPA

How the inverter picks its current above base speed: constrained optimisation.

Coming soon

## Slice 24: Motor Losses and Efficiency Maps

Is the motor most efficient at peak torque? Loss models read as contours.

Coming soon

## Slice 25: Following a Drive Cycle

Can a simulated driver follow a test cycle? Proportional-integral control with anti-windup.

Coming soon

## Slice 26: Energy per Kilometre

Which car uses less energy per kilometre, and why? Integration over a cycle and normalisation.

Coming soon
