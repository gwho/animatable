# ICE vs. EV Bottom-Up Engineering Course

Seven slices, one architectural layer each, from domain types up to CI/CD. Every slice ships three artifacts:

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
