# 0003. Injected Seams for browser coupling

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

Some behaviour is unavoidably browser-shaped: playing the simulation needs `requestAnimationFrame`, guided scenarios need `setTimeout`, and module loops must stop when a tab is hidden or scrolled away. ADR 0001 forbids DOM globals in `src/physics/`, yet these behaviours still need tests.

The naive approach calls `window.requestAnimationFrame` and `setTimeout` directly where they are needed. That works in the browser but forces jsdom and real or globally mocked timers into every test, and it puts DOM globals inside the physics engine.

## Decision

Browser coupling enters through explicit Seams, injected at construction time:

- **`FrameScheduler`** (`request`/`cancel`) is passed to `createSimulationStore({ scheduler })`. The browser binding in `src/app/simulation.ts` supplies rAF; tests supply a manual queue and flush frames by hand.
- **`createScenarioRunner(store, prefs, timers)`** receives its timers, so Scenarios A–D are tested with fake timers.
- **One animation loop per module.** Each module has a single rAF loop gated by `useModuleActive()` (`src/components/shared/moduleActivity.tsx`), fanning out to its renderers by ref, rather than one loop per widget.

## Alternatives considered

- **Global mocks (`vi.stubGlobal`, jsdom).** Rejected as the default: tests become order-sensitive and still cannot reach code that grabs globals at import time.
- **A dependency-injection container.** Rejected: plain constructor parameters cover the handful of Seams we have without extra machinery.
- **A rAF loop per component.** Rejected: N loops per frame, harder to pause consistently, and renderers drift out of phase.

## Consequences

- Store and scenario behaviour is covered by fast, deterministic Node tests.
- Lifecycle cleanup (CLAUDE.md invariant 5) has one place to live per module.
- New browser-coupled features should add a Seam rather than reach for a global.
