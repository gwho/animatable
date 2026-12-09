# Slice 03: Seam-First Unit Testing with Vitest

> **Pinned commit:** every code link below points at [`d8e397b`](https://github.com/gwho/animatable/tree/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332) on `master`. The code on `master` may have moved since; the links will not.
>
> **Course map:** [HTML](../index.html#slice-03) · [README](../README.md#slice-03-seam-first-unit-testing-with-vitest) · Previous: [Slice 02](../README.md#slice-02-pure-physics-solvers--zero-speed-clamping) · Next: [Slice 04](../README.md#slice-04-the-60fps-state-boundary)

Slice 02 showed that every solver is plain TypeScript. This slice shows what that buys: the whole suite, 74 tests in 9 files, runs in Node with no browser, no jsdom and no real clock, in under a second. They do it by testing *through seams*. A seam is a place where behaviour can be swapped without editing the code that uses it. Where the code would reach for the browser (`requestAnimationFrame`, `setTimeout`), it takes the dependency as a parameter instead, and the tests hand in one they control.

**Prerequisites:** [Slice 01](../index.html#slice-01) and [Slice 02](../index.html#slice-02), especially the Shift Interrupt and the Stall Latch.

**Related:** ADR [0001](../../docs/adr/0001-pure-physics-boundary.md) (the Pure Physics Boundary) and ADR [0003](../../docs/adr/0003-injected-seams-for-browser-coupling.md) (Injected Seams for browser coupling). Glossary: [Seam](../../GLOSSARY.md#seam), [Deep Module](../../GLOSSARY.md#deep-module), [Pure Physics Boundary](../../GLOSSARY.md#pure-physics-boundary), [Shift Interrupt](../../GLOSSARY.md#shift-interrupt), [Manual Scheduler](../../GLOSSARY.md#manual-scheduler), [Pure View Model](../../GLOSSARY.md#pure-view-model).

## Learning objectives

After this slice you can:

1. Read a `describe` block as a domain rule and its `it` blocks as the evidence for it.
2. Explain how the architectural-invariant test enforces the Pure Physics Boundary, and what it can and cannot catch.
3. Drive the store frame by frame with a manual `FrameScheduler`, and predict how many fixed steps each frame runs.
4. Test time-delayed scenarios with fake timers, by injecting the timer API rather than mocking globals.
5. Say why the UI's geometry and gating logic live in pure-TS view models with their own tests.

## 0. Predict first

Before reading on, write your answers down. This is the whole Shift Interrupt test, [`physics.test.ts` L148–168](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/__tests__/physics.test.ts#L148-L168):

```ts
describe('ICE shift interrupt', () => {
  it('upshifts at 6,200 RPM with a 300 ms zero-torque window', () => {
    const store = createSimulationStore({ initialControls: { throttle: 1 } });
    const { ice } = store.getMutableState();
    let interruptedSteps = 0;
    let rpmAtShiftStart = 0;
    for (let i = 0; i < 60 * 20 && ice.gear < 2; i += 1) {
      const gearBefore = ice.gear;
      store.step();
      if (ice.isShifting || ice.gear !== gearBefore) {
        if (interruptedSteps === 0) rpmAtShiftStart = ice.engineRpm;
        interruptedSteps += 1;
        expect(ice.wheelTorqueNm).toBe(0);
      }
    }
    expect(rpmAtShiftStart).toBeGreaterThanOrEqual(6_200);
    expect(rpmAtShiftStart).toBeLessThan(6_300);
    expect(ice.gear).toBe(2);
    expect(interruptedSteps * FIXED_DT).toBeCloseTo(ICE_SHIFT_DURATION_S, 6);
  });
});
```

1. How many steps does the loop count as interrupted?
2. Why does the test check that the shift starts in a 100 RPM *window* instead of at exactly 6,200 RPM?
3. Why does the condition on the counting line include `ice.gear !== gearBefore`, and not just `ice.isShifting`?
4. Which browser API does this test need?

The answers are in section 3, traced against the code.

## 1. Tests as domain rules

`physics.test.ts` is organised by rule, not by file. Each `describe` names a rule from `CLAUDE.md` or the glossary, and its `it` blocks are the evidence:

| `describe` | Rule it pins | Where |
| --- | --- | --- |
| `powertrain torque curves` | 400 Nm EV at 0 RPM, 0 Nm ICE below the Stall Boundary, the anchor points, Field Weakening | [L33](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/__tests__/physics.test.ts#L33) |
| `ICE launch stall behaviour` | A locked-clutch launch stalls in both gear modes; auto-slip does not; clutch release and reset both clear the latch | [L104–146](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/__tests__/physics.test.ts#L104-L146) |
| `ICE shift interrupt` | Upshift at 6,200 RPM, 300 ms at 0 Nm | [L148–168](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/__tests__/physics.test.ts#L148-L168) |
| `vehicle dynamics edge cases` | No creep and no NaN at rest, the Zero-Speed Clamp, the EV reaching 100 km/h first, the speed cap without Field Weakening, the park pawl, EV reverse | [L170–238](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/__tests__/physics.test.ts#L170-L238) |
| `simulation store` | Determinism, snapshot only on discrete change, `advance()` and the injected scheduler | [L240](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/__tests__/physics.test.ts#L240) |
| `architectural invariants` | The Pure Physics Boundary | [L309–322](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/__tests__/physics.test.ts#L309-L322) |
| `store scheduling edge cases` | Exactly one pending frame; listeners see every fixed step and may pause mid-batch | [L355](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/__tests__/physics.test.ts#L355) |

Look at *what* these tests call. They never call `stepIceDrivetrain` or `integrateLongitudinal` directly; almost every one goes through `createSimulationStore()` and a handful of verbs: `step`, `play`, `advance`, `setControls`, `getMutableState`. The store is a **Deep Module**: a small interface over a lot of behaviour. Testing through it means the tests describe what a user of the store can observe, and the internals can be refactored without rewriting them. The exceptions are the pure curves (`getIceTorque`, `computeLongitudinalForces`), which are interfaces in their own right.

The same holds in the sibling files: [`curves.test.ts`](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/__tests__/curves.test.ts) tests the sampled curves the charts draw, and [`pmsm.test.ts`](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/__tests__/pmsm.test.ts) tests the motor operating point that Module 3 renders.

## 2. The boundary test: an architecture rule that fails CI

[`physics.test.ts` L309–322](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/__tests__/physics.test.ts#L309-L322) reads every `.ts` file directly in `src/physics/` as text and checks two regular expressions:

- **L318** forbids importing `react` or `react-dom` (or any subpath of them).
- **L319** forbids the bare words `window`, `document` and `requestAnimationFrame` anywhere in the file.

L319 is the stricter of the two. It catches a DOM global used without an import, which no import rule would see. Because it matches words, not syntax, it also catches those words in a *comment*: write "never call `window.requestAnimationFrame` here" in `math.ts` and the test fails. That is the trade-off of a text check. It is cheap and cannot be fooled by an unusual import, but it reads comments too. The physics files avoid the words (they say "no DOM" instead).

Three limits are worth knowing. `readdirSync(dir)` (L314) lists only the top level of `src/physics/`, so a file in a subfolder would not be checked. L318 only matches imports written with `from`, so a side-effect `import 'react';` or a `require('react')` would get past it. And the test checks names, not behaviour: `globalThis['win' + 'dow']` would get past L319. The check is a tripwire for honest mistakes: ADR 0001 adopted it because "an invariant without enforcement erodes with the first 'quick fix'", not as a security boundary.

## 3. Trace: the Shift Interrupt test against the code

The test drives the store at full throttle in `auto` mode until 2nd gear. Each `store.step()` runs one fixed step of `FIXED_DT = 1/60 s`. Inside it, `stepIceDrivetrain` decides the shift ([`drivetrain.ts` L168–196](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/drivetrain.ts#L168-L196)).

| Step (loop `i`) | What the code does | `isShifting` | `gear` | `shiftTimerS` | Counted? |
| --- | --- | --- | --- | --- | --- |
| 0–134 | Accelerating in 1st; the wheel-coupled RPM is still below 6,200 | `false` | 1 | 0 | no |
| 135 | L187: coupled RPM ≥ 6,200, so L188–195 start the shift. L190 sets the timer to `0.3 − dt`, *because this step is the first interrupted one*, and returns 0 | `true` | 1 | 0.28333 | yes (1), `rpmAtShiftStart` = 6,220.19 |
| 136–151 | L169–182: the shift rung runs, subtracts `dt` (L170), returns 0 | `true` | 1 | 0.26667 … 0.01667 | yes (2–17) |
| 152 | L170 leaves `4.86e-17`. L177: `4.86e-17 <= SHIFT_TIMER_EPSILON_S` (1e-9) is true, so L178–180 engage 2nd gear and clear the flag, and L182 still returns 0 | `false` | 2 | 0 | yes (18), via `gear !== gearBefore` |

Answers:

1. **18 steps**, and `18 × FIXED_DT` is 0.3 s. That is the Shift Interrupt.
2. **Because the shift is only checked once per step.** The engine crosses 6,200 RPM somewhere *inside* step 135; the store sees 6,220.19 RPM at the end of it. A test that demanded exactly 6,200 would be testing the time grid, not the rule.
3. **Because the last interrupted step ends with `isShifting === false`.** On step 152 the gear changes and the flag is cleared in the same step that still returns 0 Nm. Counting only `isShifting` would give 17 steps and miss it.
4. **None.** The test calls `store.step()` directly. No `requestAnimationFrame`, no clock, no DOM: a seam in its simplest form, a method the browser would otherwise call.

Now look at the residual on step 152: `4.86e-17`, not 0. Eighteen subtractions of `1/60` do not land exactly on zero in floating point. L177 compares against `SHIFT_TIMER_EPSILON_S = 1e-9` ([`drivetrain.ts` L53](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/drivetrain.ts#L53)) for exactly this reason. The lab removes that epsilon and lets this test tell you what happens.

## 4. Seams for the browser: the scheduler and the timers

Two pieces of behaviour are browser-shaped. Playing the simulation needs `requestAnimationFrame`, and guided scenarios need `setTimeout`. ADR 0003 says both enter through constructor parameters.

### The `FrameScheduler`

`createSimulationStore({ scheduler })` takes an object with `request(callback)` and `cancel(handle)` ([`simulationStore.ts` L66–77](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L66-L77)). In the browser, `src/app/simulation.ts` passes `requestAnimationFrame`. In tests, [`physics.test.ts` L356–377](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/__tests__/physics.test.ts#L356-L377) passes a **Manual Scheduler**: a `Map` of pending callbacks plus a `flush(now)` that runs them with a timestamp the test chooses.

That gives the test complete control of time. `play()` queues one frame ([L328–337](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L328-L337)). Each flush runs `onFrame` ([L310–319](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L310-L319)), which turns the gap since the last frame into `advance(elapsedS)` ([L364–380](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L364-L380)) and queues the next frame. The first frame has no previous timestamp, so it advances by 0 s. Slice 04 covers `advance` in depth; the lab has you predict its step counts.

With the seam in place, the scheduling tests at L379–415 can check things no browser test could check reliably: that a step listener which pauses and resumes leaves *exactly one* frame pending (L393), and that `pause()` leaves none (L395).

### The timers

`createScenarioRunner(store, prefs, timers)` ([`scenarios.ts` L65–73](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/scenarios.ts#L65-L73)) never names `setTimeout` itself; it calls `timers.setTimeout`. [`scenarios.test.ts` L13–25](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/__tests__/scenarios.test.ts#L13-L25) passes the global `setTimeout` through, and `vi.useFakeTimers()` replaces it for each test. Time only moves when the test calls `vi.advanceTimersByTime(ms)`:

- Scenario D ([L75–85](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/__tests__/scenarios.test.ts#L75-L85)) checks the selector is still `D`, advances `REVERSE_DELAY_MS` (1,500 ms) and checks it is `R`. No test waits 1.5 real seconds.
- The cancellation test ([L87–95](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/__tests__/scenarios.test.ts#L87-L95)) starts C, then D, and advances 10 s. C's two pending callbacks never fire, and D's one does.

## 5. Pure view models

The React components draw gears, motors and oscilloscopes, but the *logic* behind them sits in TypeScript beside them that needs no DOM, with its own `__tests__/` folder. It comes in two shapes: pure functions (the gear geometry, the motor-view helpers) and a mutable model advanced by an explicit step (`stepReverseModel` mutates its state and returns nothing, like the physics steps in Slice 02). Those three files are React-free. `isModuleAnimating` is the exception: a pure function, but exported from `moduleActivity.tsx`, which also imports React and defines `ModuleFrame`, so its test loads React (still in Node, with no DOM):

- [`components/shared/__tests__/moduleActivity.test.ts`](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/shared/__tests__/moduleActivity.test.ts) tests `isModuleAnimating(view, module, inViewport)`, the one-line rule behind Lifecycle Cleanup. It runs every combination of view and module without mounting a component or faking an `IntersectionObserver`.
- [`modules/drivetrain/__tests__/`](https://github.com/gwho/animatable/tree/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/__tests__) checks that the tooth counts reproduce `ICE_GEAR_RATIOS` exactly and that meshed gears turn at `ω₂ = −ω₁·R₁/R₂` (Kinematic Gear Accuracy).
- [`modules/magneticField/__tests__/`](https://github.com/gwho/animatable/tree/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/magneticField/__tests__) checks the stator tooth layout, balanced phase currents and that field lines stay inside the air gap.
- [`modules/reverse/__tests__/`](https://github.com/gwho/animatable/tree/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/reverse/__tests__) checks the idler interlock and the instant phase-sequence swap.

The pattern is the same as the store's: pull the decision out of the component into code that takes numbers and state, never the DOM, and test that. The component that remains is thin enough to check by eye.

## Why Not the Obvious Way?

| Obvious approach | What goes wrong here | What the codebase does instead | Where |
| --- | --- | --- | --- |
| Test the physics with React Testing Library, by rendering a module and reading its text | Every physics test would need jsdom, a render and a way to wait for frames, and a failure would not say whether the physics or the rendering broke. The Shift Interrupt test above would have to read gear numbers off the screen at 60 fps. | Physics is tested through the store in Node; the boundary test keeps it renderable-free. | `physics.test.ts` L148–168, L309–322; ADR 0001 |
| Snapshot-test the SVG gears and canvases | A snapshot says *something changed*, not whether the gears still mesh. Every visual tweak rewrites hundreds of lines of `<path d="…">`, so reviewers approve snapshot updates without reading them. | The geometry is pure functions tested against the rule itself: exact tooth ratios and `ω₂ = −ω₁·R₁/R₂`. | `drivetrain/__tests__/gearGeometry.test.ts` |
| Use a real `setTimeout` in scenario tests, and `await` the delay | The Scenario D test would take 1.5 s, the cancellation test 10 s, and both would be flaky under a loaded CI runner. | The runner takes a `timers` parameter; tests use `vi.useFakeTimers()` and advance time explicitly. | `scenarios.ts` L65–73; `scenarios.test.ts` L13–25 |
| Mock the globals: `vi.stubGlobal('requestAnimationFrame', …)` or a stubbed `performance.now` | The store would have to call `window.requestAnimationFrame`, which the boundary test forbids. Global stubs leak between tests unless every test restores them, and they cannot reach code that grabbed the global when it was imported. | The store takes a `FrameScheduler`; a test passes a Manual Scheduler and flushes it. Nothing global is touched. | `simulationStore.ts` L66–77; `physics.test.ts` L356–377; ADR 0003 |
| Compare accumulated float time with `toBe` | Sums of `1/60` drift by around `1e-17`. A test that happens to pass with `toBe` breaks on an unrelated change in step order. | `toBeCloseTo(…, 6)` for accumulated time; the code compares timers against `SHIFT_TIMER_EPSILON_S`. | `physics.test.ts` L166; `drivetrain.ts` L53, L177 |

## Check yourself

1. The boundary test passes on `master`. A contributor adds `src/physics/render/canvasHelpers.ts` that calls `document.createElement`. Does the test catch it?
2. Using the Manual Scheduler: `store.play(); flush(0);` What is `stepCount`, and why?
3. A teammate wants a test that Scenario C enables Field Weakening "eventually". Why is `vi.advanceTimersByTime(FW_ENABLE_DELAY_MS)` better than a polling loop with a real timeout?

<details>
<summary>Answers</summary>

1. **No.** `readdirSync(dir)` at L314 lists only the top level of `src/physics/`, so files in a subfolder are never read. The fix would be a recursive listing; until then, keep physics files flat.
2. **0.** The first frame has no previous timestamp, so `onFrame` (`simulationStore.ts` L313) computes `elapsedS = 0` and `advance(0)` runs no steps. It still queues the next frame (L318), so `flush(1000 / 60)` runs one step.
3. Fake time makes the test deterministic and instant: nothing fires until the test advances the clock, and no real second passes. A polling loop would wait real seconds and pass whenever the switch happened. Be precise about what the existing test guarantees, though. `scenarios.test.ts` L58–63 advances 1 ms and then `FW_ENABLE_DELAY_MS`, so it shows Field Weakening is on *by* 4,201 ms; a callback at 4,199 ms would pass too. L61 separately checks that the sweep's planned duration fits before the switch. To pin the exact deadline, assert `false` after advancing to 4,199 ms and `true` after advancing to 4,200 ms.

</details>
