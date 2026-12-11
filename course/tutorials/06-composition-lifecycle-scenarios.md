# Slice 06: React Composition, Lifecycle Cleanup & Scenario Presets

> **Pinned commit:** every code link below points at [`d8e397b`](https://github.com/gwho/animatable/tree/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332) on `master`. The code on `master` may have moved since; the links will not.
>
> **Course map:** [HTML](../index.html#slice-06) · [README](../README.md#slice-06-react-composition-lifecycle-cleanup--scenario-presets) · Previous: [Slice 05](../README.md#slice-05-rendering-primitives-svg-gears-vs-hidpi-canvas) · Next: [Slice 07](../README.md#slice-07-cicd-pipelines-lockfile-determinism--pr-review-gates)

Slices 04 and 05 drew live values by ref from a `requestAnimationFrame` loop. This slice is about the React layer that decides **which of those loops exist, and when they run**. The app shows one module at a time, or all four stacked in an overview. A module you cannot see must not burn a frame callback, and a guided scenario must be able to configure a module before that module is even mounted. Four small pieces make that work: the tab composition in `App.tsx`, `ModuleFrame` and `useModuleActive`, one loop per module that fans out to its renderers, and two stores that live outside React (`uiPrefs` and the scenario runner's timers).

**Prerequisites:** [Slice 03](../index.html#slice-03) (fake timers and the scenario tests) and [Slice 04](../index.html#slice-04) (the two tiers, and `useAnimationFrame`).

**Related:** ADR [0003](../../docs/adr/0003-injected-seams-for-browser-coupling.md) (Seams for browser coupling, and one loop per module) and ADR [0001](../../docs/adr/0001-pure-physics-boundary.md) (why `uiPrefs` is not in `src/physics/`). Glossary: [Module Activity Gating](../../GLOSSARY.md#module-activity-gating), [Renderer Registry](../../GLOSSARY.md#renderer-registry), [Scenario Runner](../../GLOSSARY.md#scenario-runner), [Seam](../../GLOSSARY.md#seam), [Dual-Tier State Access](../../GLOSSARY.md#dual-tier-state-access).

## Learning objectives

After this slice you can:

1. Fill in the six-row truth table of `isModuleAnimating` and say, for any view and scroll position, which module loops are running (§1–§2).
2. Explain why switching between a single module and the overview mounts a fresh copy of the module, and what state survives it (§1, §4).
3. Trace one frame of Module 2 from its single `useAnimationFrame` loop to every registered renderer, and say why a renderer registers once and never re-registers (§3).
4. Say why `uiPrefs` and the scenario runner live outside every component, and how fake timers test a scenario's delayed steps (§4–§5).
5. Explain why each obvious alternative in §6 fails in this codebase, citing the line that avoids it.

## 0. Predict first

Open the workbench at a 1280 × 800 window, on its default first tab, **1. Drag Strip & Torque Curves**, with the simulation paused. Then:

1. Click the **All-in-One Overview** tab, and stay at the top of the page.
2. Scroll down until Module 4 fills the window.
3. Click the **4. Mechanical vs. Electronic Reverse** tab.

Write your answers down before reading on:

1. After step 1, which of the four modules run their animation loops?
2. After step 2?
3. After step 3, is the Module 4 on screen the same component instance that was animating in the overview, or a new one?

Each module's wrapper `<div>` carries `data-module` and `data-animating` attributes, so you can check your answers in the browser's element inspector.

## 1. Composition: two views, one tab panel

[`App.tsx` L14–32](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/App.tsx#L14-L32) declares everything the shell composes, once, at module scope:

- **`MODULES`** (L14–19): the four modules, each an id, a tab label and a component.
- **`VIEWS`** (L21–24): the four modules plus `overview`. These are the five tabs, and `ViewId` is the type of `activeModule` in the store.
- **`scenarioRunner`** (L29–32): the one runner for the whole app, built with `window.setTimeout` and `window.clearTimeout` as its timers (§5).

The current view is not React state. `App` reads it from the store's snapshot ([L53–54](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/App.tsx#L53-L54)), so a scenario can switch tabs with `store.setActiveModule` and the shell follows.

**The tab list** ([L100–123](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/App.tsx#L100-L123)) follows the WAI-ARIA tabs pattern. Only the selected tab is in the Tab order (`tabIndex`, L111) and points at the panel (`aria-controls`, L110). A click calls `store.setActiveModule` (L112). The arrow keys, Home and End move the selection and the focus together ([L34–50](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/App.tsx#L34-L50)).

**The takeaways drawer** ([L127](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/App.tsx#L127)) sits above the panel, outside any `ModuleFrame`, so it is mounted in every view. Its live column has its own loop, gated on whether the drawer is open, not on the view ([`TakeawaysDrawer.tsx` L40–62](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/shared/TakeawaysDrawer.tsx#L40-L62)).

**The tab panel** ([L126–152](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/App.tsx#L126-L152)) has two branches:

- **Overview** (L130–142): a `<div>` holding all four modules, each in its own `<section>` with a heading, and each wrapped in a `ModuleFrame` (L137).
- **Single view** (L143–150): `MODULES.filter(...)` keeps only the selected module, so exactly one `ModuleFrame` is rendered, keyed by the module id (L145). The other three are not in the tree at all.

The two branches render different element trees at the same place: an array holding one keyed `ModuleFrame`, or a `<div>`. React cannot match one to the other, so **every switch between a single view and the overview unmounts every module on screen and mounts fresh ones**. Switching between two single views does the same for the one module, because its `key` changes. In one headless-Chromium run, a marker property set on the Module 1 wrapper in single view was gone from the overview's Module 1 wrapper, and a marker set on the overview's Module 2 wrapper was gone after clicking the Module 2 tab. Whatever a module keeps in `useRef` or `useState` starts again from its initial value.

## 2. Gating: `ModuleFrame` and `useModuleActive`

[`moduleActivity.tsx` L1–51](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/shared/moduleActivity.tsx#L1-L51) is the whole mechanism of [Module Activity Gating](../../GLOSSARY.md#module-activity-gating). Its header (L1–8) states the two rules, and one pure function encodes them ([L12–15](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/shared/moduleActivity.tsx#L12-L15)):

```ts
export function isModuleAnimating(view: ViewId, module: ModuleId, inViewport: boolean): boolean {
  if (view === 'overview') return inViewport;
  return view === module;
}
```

In a single view the viewport does not matter: the selected module animates, and any other module would not, though App never mounts one (§1). In the overview, the view says nothing about a particular module, so the viewport decides.

**`ModuleFrame`** ([L25–51](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/shared/moduleActivity.tsx#L25-L51)) supplies `inViewport`:

- **It starts false** (L27). A module mounted in the overview is paused until the observer reports.
- **Single view needs no observer.** The effect returns at once when `view !== 'overview'` (L30), and `inViewport` stays false, which the single-view rule ignores.
- **No `IntersectionObserver`** (an old browser, or a test environment without one): the frame sets `inViewport` to true (L32–35). Every overview module then animates, which is wasteful but never blank.
- **The observer** ([L36–41](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/shared/moduleActivity.tsx#L36-L41)) watches the frame's own `<div>` with a `rootMargin` of `120px 0px`, so a section counts as visible 120 px before it scrolls into the window and is already drawn when it arrives. The cleanup disconnects it (L41), when the frame unmounts or `view` changes.

The frame publishes its answer twice (L45–46): through `ModuleActiveContext`, for code, and as `data-animating` on its `<div>`, for people with an element inspector.

**`useModuleActive`** ([L17–22](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/shared/moduleActivity.tsx#L17-L22)) reads that context. Every module calls it once and passes the result as `active` to its loops, for example [`DrivetrainSimulator.tsx` L67](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/DrivetrainSimulator.tsx#L67) and L85. `useAnimationFrame`'s effect depends only on `active`, so the loop starts when it turns true and is cancelled when it turns false or the module unmounts ([`useAnimationFrame.ts` L14–23](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/hooks/useAnimationFrame.ts#L14-L23)).

Notice the context's default value: `true` (L17). A component that calls `useModuleActive()` outside any `ModuleFrame` is told to animate, always.

The rule is pinned by two tests: [`moduleActivity.test.ts` L8–15](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/shared/__tests__/moduleActivity.test.ts#L8-L15) for single views and [L17–22](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/shared/__tests__/moduleActivity.test.ts#L17-L22) for the overview. They test the pure function, not the observer: the repository has no DOM test environment (Slice 03).

<details>
<summary>Answers to §0</summary>

These are the `data-animating` values from one headless-Chromium run at 1280 × 800 with the simulation paused.

1. **Module 1 only.** All four modules were just mounted, each with `inViewport` false. Each observer then reported its section: Module 1 is on screen; Modules 2–4 are more than 120 px below the window.
2. **Modules 3 and 4.** Scrolling fired the observers again. Module 3's section still reaches into the window, or into its 120 px margin, so it keeps animating; Modules 1 and 2 stopped.
3. **A new instance.** The click switched from the overview branch to the single-view branch (§1), so the overview's Module 4 unmounted, which cancelled its loop, and a fresh `ReverseComparison` mounted with a fresh kinematic model ([`ReverseComparison.tsx` L45](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/ReverseComparison.tsx#L45)). In a single view it animates because `view === module`, with no observer at all.

The exact boundary in step 2 depends on the window height and the section heights; the rule does not.

</details>

## 3. One loop per module, fanned out to a registry

ADR 0003 chose one animation loop per module, not one per widget. Module 2 shows the pattern most clearly. Its header lists five live pieces, the cutaway, the gauge, the heatmap, the torque flow and the EV gears ([`DrivetrainSimulator.tsx` L1–8](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/DrivetrainSimulator.tsx#L1-L8)), drawn by four registered renderers: `DrivetrainCutaway`, `LaunchPanel` (the gauge and the heatmap together), `TorqueFlow` and `EvReductionGears`.

In [`DrivetrainSimulator.tsx` L65–92](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/DrivetrainSimulator.tsx#L65-L92):

- **The registry** ([L72–79](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/DrivetrainSimulator.tsx#L72-L79)) is a `Set` of renderer functions held in a ref. `register` adds one and returns a function that removes it. It is wrapped in `useCallback` with no dependencies, so its identity never changes.
- **The loop** ([L81–85](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/DrivetrainSimulator.tsx#L81-L85)) runs while `active` is true. Each frame it reads the store's mutable state once, advances the display kinematics once, and calls every registered renderer with both.
- **The provider** (L95) hands `register` down through `FrameRegistryContext`.

A renderer joins with `useFrameRenderer` ([`frameContext.ts` L11–22](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/frameContext.ts#L11-L22)). It registers a small wrapper that always calls the latest renderer through a ref (L14–17), in an effect that depends only on `register` (L18–21). Because `register` never changes, a renderer registers once when it mounts and unregisters once when it unmounts. Re-renders swap the closure, not the registration.

This is the [Renderer Registry](../../GLOSSARY.md#renderer-registry). Gating happens in one place: when `active` turns false, one loop stops and all four renderers stop with it, in the same frame. The renderers stay registered; they are simply not called.

The pattern has a limit worth knowing. Module 1 does not use a registry: `DragStrip` and `TorquePowerPlot` each run their own `useAnimationFrame`, both given the same `active` ([`DragStripExplorer.tsx` L17–29](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/DragStripExplorer.tsx#L17-L29)). Both still stop together, because both read one gate. With the simulation paused and the overview at the top, a wrapped `requestAnimationFrame` counted about 120 requests a second: Module 1's two loops. In the single Module 2 view, it counted about 60.

## 4. `uiPrefs`: shared UI state outside React

Some state belongs to no single component, yet is not physics. Module 3's commanded motor speed and Module 4's animation time scale are examples: the user sets them in the module, and a guided scenario sets them from the toolbar. [`uiPrefs.ts` L1–71](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/uiPrefs.ts#L1-L71) is a tiny external store for exactly that:

- **The fields** (L14–29): Module 3's target speed, ramp rate, speed source and reset token, and Module 4's time scale and reset token. The header (L1–8) says it plainly: "Not physics: no simulation state lives here." So it lives in `src/app/`, outside the Pure Physics Boundary.
- **`set` skips no-ops** (L51–56). It merges the patch, and if every field is equal to the current one it returns without notifying (L53). Otherwise it freezes a new object and calls each listener (L54–55). It is the same idea as the store's `syncSnapshot` in Slice 04, one level smaller.
- **One instance** (L66), created at import time.
- **`useUiPref(key)`** (L68–71) subscribes with `useSyncExternalStore` and selects one field. The selected value is a number or a string, so `Object.is` compares it by value and a component re-renders only when its own field changes.

Two consequences follow from where it lives:

- **It survives remounts.** §1 showed that a view switch mounts fresh modules. `uiPrefs` is outside them, so Module 3 reads its starting speed from it on mount ([`MagneticFieldExplorer.tsx` L52](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/MagneticFieldExplorer.tsx#L52)), and a scenario can write a module's settings *before* it switches to that module, while the module is not yet mounted.
- **Fast fields are read imperatively.** `motorTargetRpm` can change at slider rate. Module 3 does not re-render on it: an effect subscribes to the store and writes the slider and its label by ref ([L62–79](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/MagneticFieldExplorer.tsx#L62-L79)), and the rAF loop reads `uiPrefs.get()` each frame (L87).

The **reset tokens** are counters, not flags. A scenario bumps one to say "restart now" (`motorResetToken: prefs.get().motorResetToken + 1`). Setting a flag to `true` twice would be a no-op the second time, because `set` skips equal values; a counter always changes. Module 4 recreates its kinematic model whenever its token changes ([`ReverseComparison.tsx` L42–49](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/ReverseComparison.tsx#L42-L49)).

## 5. Scenario presets with injected timers

[`scenarios.ts` L9–136](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/scenarios.ts#L9-L136) is the [Scenario Runner](../../GLOSSARY.md#scenario-runner). It knows nothing about React or the window:

- **Data first.** `ScenarioId` (L9) and the `SCENARIOS` list (L18–43) are what the toolbar renders ([`App.tsx` L78–95](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/App.tsx#L78-L95)). The timing constants are exported (L45–52), so tests use the same numbers.
- **A timer Seam.** `TimerApi` (L54–57) is two functions, `setTimeout` and `clearTimeout`, and `createScenarioRunner(store, prefs, timers)` takes it as a parameter (L65). `App.tsx` passes the window's timers (L29–32); tests pass functions that Vitest's fake timers control.
- **Every delayed step goes through `later`** ([L66–73](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/scenarios.ts#L66-L73)), which records the handle in `pending`. `cancel` clears every recorded handle.
- **`run` cancels first** (L78), so starting a scenario always drops the previous one's pending steps.

The four cases then use only the store's commands and `prefs.set`:

| Scenario | Immediate steps | Delayed steps (via `later`) | Lines |
| --- | --- | --- | --- |
| A, standing launch | pause, reset, full-throttle controls, Module 1, play | none | [L80–94](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/scenarios.ts#L80-L94) |
| B, clutch stall | pause, reset, locked-clutch controls, 5 km/h road speed, Module 2, play | none | [L95–109](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/scenarios.ts#L95-L109) |
| C, voltage ceiling | pause, Field Weakening off, motor prefs and a reset token, Module 3 | 0 ms: target 16,000 rpm; 4,200 ms: Field Weakening on | [L110–125](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/scenarios.ts#L110-L125) |
| D, electronic reverse | pause, selector D, 0.2× time scale and a reset token, Module 4 | 1,500 ms: selector R | [L126–132](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/scenarios.ts#L126-L132) |

C and D pause the simulation, yet their modules keep moving. Module 3's motor and Module 4's gear train advance in their own `useAnimationFrame` loops from wall-clock time, not from the store's steps, so the store's frame loop does not have to run for them to animate.

The tests ([`scenarios.test.ts` L13–25](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/__tests__/scenarios.test.ts#L13-L25)) build a real store and a real `uiPrefs` store, pass the global timers into the runner, and switch them to fake timers before each test. `vi.advanceTimersByTime(REVERSE_DELAY_MS)` then moves Scenario D to its second step at once ([L75–85](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/__tests__/scenarios.test.ts#L75-L85)), and one test checks that starting D cancels C's pending steps ([L87–95](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/__tests__/scenarios.test.ts#L87-L95)).

Note what does **not** cancel a scenario: switching tabs. `cancel` runs only inside `run`, and the runner is created once at module scope, outside every component. Module 2's own launch buttons do not cancel it either: they call the store directly ([`DrivetrainSimulator.tsx` L87–92](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/DrivetrainSimulator.tsx#L87-L92)).

## 6. Why Not the Obvious Way?

| Obvious approach | What goes wrong here | What the codebase does instead | Where (file:lines) |
| --- | --- | --- | --- |
| In the overview, unmount the modules that are scrolled out of view | Each scroll past a module would mount it again, from scratch: its refs, its canvas fit and Module 4's kinematic model all restart, and an unmounted section has no box for an observer to watch unless you add placeholders. | The overview mounts all four modules once and pauses the loops of those out of view. The components stay; only the frame callbacks stop. | [`App.tsx` L130–142](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/App.tsx#L130-L142), [`moduleActivity.tsx` L12–15](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/shared/moduleActivity.tsx#L12-L15), [L29–42](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/shared/moduleActivity.tsx#L29-L42) |
| Gate each module on `activeModule` directly: `active = ui.activeModule === 'drivetrain'` | In the overview, `activeModule` is `'overview'`, so every module would be paused. Patch it to `=== 'drivetrain' \|\| === 'overview'` and all four animate even when off screen. `activeModule` says nothing about scrolling. CLAUDE.md invariant 5 forbids it. | `ModuleFrame` combines the view with its own observer, and modules read the result from `useModuleActive()`. | [`moduleActivity.tsx` L17–22](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/shared/moduleActivity.tsx#L17-L22), [L44–50](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/shared/moduleActivity.tsx#L44-L50), [`DrivetrainSimulator.tsx` L67](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/DrivetrainSimulator.tsx#L67) |
| One global `requestAnimationFrame` loop for the whole app, perhaps the store's own | A single loop must know which modules are visible, so the gating moves into a central list. Tied to the store's loop, it would stop when the simulation pauses, yet Scenarios C and D pause the simulation while Modules 3 and 4 must keep moving. | One loop per module (two in Module 1), each gated by its own `active`. The store's loop advances the physics; module loops only draw. | [`DrivetrainSimulator.tsx` L81–85](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/DrivetrainSimulator.tsx#L81-L85), [`ReverseComparison.tsx` L54–62](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/ReverseComparison.tsx#L54-L62), [`scenarios.ts` L126–132](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/scenarios.ts#L126-L132) |
| One loop per widget: every renderer calls `useAnimationFrame` itself | Four loops per frame in Module 2, each reading the state and advancing the display kinematics on its own, so the cutaway and the gauge can show different moments. ADR 0003 rejects it: "renderers drift out of phase". | One loop per module reads the state and advances the kinematics once, then calls every registered renderer with the same values. | [`DrivetrainSimulator.tsx` L72–85](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/DrivetrainSimulator.tsx#L72-L85), [`frameContext.ts` L11–22](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/frameContext.ts#L11-L22) |
| Run scenario steps as chained `setTimeout`s inside the components | A browser timeout outlives the component that set it: React cancels nothing on unmount, so a step fires later and changes the store unless an effect cleanup calls `clearTimeout`. With the steps spread over components, each one would have to own that cleanup, and none of them would cancel another scenario's steps when a new one starts. Testing them would also need a DOM and real or globally mocked timers. | One owner for cancellation: a runner at module scope records every handle in `pending`, and `run` cancels them all before it starts a scenario. It cancels on nothing else, so a tab switch leaves pending steps running (Check yourself, question 2). The timers come in as a `TimerApi` Seam that tests drive with fake timers. | [`scenarios.ts` L54–78](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/scenarios.ts#L54-L78), [`App.tsx` L29–32](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/App.tsx#L29-L32), [`scenarios.test.ts` L13–25](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/__tests__/scenarios.test.ts#L13-L25) |
| Keep Module 3's target speed in its own `useState` | Scenario C sets the target and then switches to Module 3, which may not be mounted yet, so there is no state to set. Every view switch would also reset it (§1). | `uiPrefs`, a store outside React and outside `src/physics/`, read with `useUiPref` for discrete fields and `uiPrefs.get()` in loops. | [`uiPrefs.ts` L46–71](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/uiPrefs.ts#L46-L71), [`scenarios.ts` L110–125](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/scenarios.ts#L110-L125), [`MagneticFieldExplorer.tsx` L52](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/MagneticFieldExplorer.tsx#L52) |

## Check yourself

1. You add a fifth module and render it in the overview, but forget to wrap it in a `ModuleFrame`. Its component calls `useModuleActive()`. When does its loop run?
2. You click **Scenario D**, and before 1.5 s have passed you click the **1. Drag Strip & Torque Curves** tab. What is the gear selector two seconds later?
3. In the overview, Module 3 is on screen and its observer has reported it. You click **Scenario C**. Does the Module 3 that shows the sweep keep the motor speed it had in the overview?

<details>
<summary>Answers</summary>

1. **Always, from mount to unmount.** With no `ModuleFrame` above it, `useContext` returns the context's default value, `true` ([`moduleActivity.tsx` L17](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/shared/moduleActivity.tsx#L17)). No observer watches it, so it animates even when scrolled far out of view. The default fails open: forgetting the frame wastes frames but never shows a frozen module.
2. **R.** Switching tabs calls `store.setActiveModule` and nothing else ([`App.tsx` L112](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/App.tsx#L112)). Only `run` cancels pending steps ([`scenarios.ts` L78](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/scenarios.ts#L78)), so D's delayed `setGearSelector('R')` still fires at 1,500 ms ([L131](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/scenarios.ts#L131)). In one headless-Chromium run, the takeaways drawer, open on Module 1, showed `gear 1` straight after the tab switch and `R · 3.4:1 × 3.5 = 11.9:1` 1.8 s after the click.
3. **No, it restarts from 0 rpm, for two reasons.** The scenario switches from the overview to Module 3's single view (L121), so a fresh `MagneticFieldExplorer` mounts (§1), and its `motion` ref starts at `uiPrefs.get().motorTargetRpm` ([`MagneticFieldExplorer.tsx` L52](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/MagneticFieldExplorer.tsx#L52)), which the scenario has just set to 0 (L115–120). The reset token matters when the instance does survive: if Module 3 is already the single view, the scenario's `setActiveModule` call is a no-op, and the bumped `motorResetToken` is what drops the live speed to 0 ([L62–70](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/MagneticFieldExplorer.tsx#L62-L70)).

</details>
