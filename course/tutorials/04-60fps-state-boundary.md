# Slice 04: The 60fps State Boundary

> **Pinned commit:** every code link below points at [`d8e397b`](https://github.com/gwho/animatable/tree/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332) on `master`. The code on `master` may have moved since; the links will not.
>
> **Course map:** [HTML](../index.html#slice-04) · [README](../README.md#slice-04-the-60fps-state-boundary) · Previous: [Slice 03](../README.md#slice-03-seam-first-unit-testing-with-vitest) · Next: [Slice 05](../README.md#slice-05-rendering-primitives-svg-gears-vs-hidpi-canvas)

The store holds two kinds of state. **Live values**, such as speed, distance and engine RPM, change on every simulation step. **Discrete values**, such as play state, controls, gear and stall, change rarely. Live values are drawn straight onto SVG and Canvas. Discrete values reach React. This slice is about the line between them, and starts with one question you can settle in a test.

**Prerequisites:** [Slice 02](../index.html#slice-02) (what `stepOnce` mutates) and [Slice 03](../index.html#slice-03) (driving the store with a manual scheduler).

**Related:** ADR [0002](../../docs/adr/0002-fixed-timestep-dual-tier-store.md) (why the store has a fixed timestep and two read tiers). Glossary: [Dual-Tier State Access](../../GLOSSARY.md#dual-tier-state-access), [Fixed-Timestep Loop](../../GLOSSARY.md#fixed-timestep-loop).

## Learning objectives

After this slice you can:

1. Predict whether `getUiSnapshot()` returns the same object after a simulation step, a control change or a live write such as `setVehicleSpeed`, and prove it with `Object.is`, a subscriber count and the live value itself (§0–§4, §6).
2. Trace a live value from its in-place write in `stepOnce` to the SVG the drag strip draws, and name the guard that skips a redraw (§1–§2).
3. Tell a simulation step from a rendered frame: say how many steps one frame can run, and when the snapshot is synced (§5).
4. State the three bounds on one `advance()` call (0.133 s of raw time, 8 steps, a backlog of at most `FIXED_DT`) and how together they prevent the spiral of death (§6–§7).
5. Explain why each obvious alternative in §6 fails in this codebase, citing the line that avoids it.

## 0. Predict first

> If the simulation advances one step and only a live value changes, does `getSnapshot()` return the same object as before? How can I tell?

Here `getSnapshot` is the second argument to React's `useSyncExternalStore`. This codebase passes `simulationStore.getUiSnapshot` ([`useUiSnapshot.ts` L5–8](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/hooks/useUiSnapshot.ts#L5-L8)).

The field to follow is **`ev.distanceM`**, the EV's distance down the drag strip. Start from a fresh, paused store with the throttle already pressed, take the snapshot, then run one step:

```ts
const store = createSimulationStore({ initialControls: { throttle: 1 } }); // no scheduler, paused
let notifications = 0;
store.subscribe(() => { notifications += 1; });

const before = store.getUiSnapshot();
const live = store.getMutableState();   // live.ev.distanceM === 0

store.step();                           // one simulation step of FIXED_DT = 1/60 s
const after = store.getUiSnapshot();
```

Write your answers down before reading on:

1. Is `Object.is(before, after)` true or false?
2. What is `notifications`?
3. Did `live.ev.distanceM` change, and is `live` still the same object?

## 1. Where `ev.distanceM` is written

`store.step()` runs exactly one simulation step and draws nothing ([`simulationStore.ts` L356–362](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L356-L362)). It clamps `dt`, calls `stepOnce`, tells the step listeners, and then calls `syncSnapshot`.

The write is three calls deep, and none of them replaces `state` or `state.ev`:

1. `stepOnce` passes the EV's own state object to `integrateVehicle` ([L273](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L273)). After both cars it adds `dt` to `timeS` and 1 to `stepCount` ([L277–278](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L277-L278)).
2. `integrateVehicle` computes the forces and hands the same object to the integrator ([L192–193](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L192-L193)).
3. `integrateLongitudinal` assigns the field in place ([`vehicleDynamics.ts` L114–115](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/vehicleDynamics.ts#L114-L115)): `state.distanceM = …`, then `state.velocityMps = v1`.

After one step from rest at full throttle, `ev.distanceM` goes from 0 to about 0.00088 m and `ev.velocityMps` to about 0.106 m/s. The `state` object, and the `state.ev` object inside it, are the same objects as before. This is the live tier of [Dual-Tier State Access](../../GLOSSARY.md#dual-tier-state-access): one object, mutated in place on every step. Each step adds its own `dt` to `timeS`. Every step `advance()` runs, like a bare `store.step()`, is `FIXED_DT` long, so a playing store runs exactly 60 steps per simulated second, about 60 × `timeScale` per wall-clock second. A direct `step(dt)` call can take a different size, up to `MAX_STEP_DT`.

## 2. How the live view reads it

The drag strip in Module 1 draws `ev.distanceM` without React ever holding the number ([`DragStrip.tsx` L77–130](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/dragStrip/DragStrip.tsx#L77-L130)):

- **Once per rendered frame.** `useAnimationFrame` runs the callback from its own `requestAnimationFrame` loop while the module is active, and cancels the loop on deactivation or unmount ([`useAnimationFrame.ts` L8–24](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/hooks/useAnimationFrame.ts#L8-L24)).
- **The same object every time.** The callback starts with `store.getMutableState()` ([L78](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/dragStrip/DragStrip.tsx#L78)), and that getter returns the store's one `state` object ([`simulationStore.ts` L406](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L406)).
- **Only when a step has happened.** The redraw key is `stepCount` plus the track width ([L79–84](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/dragStrip/DragStrip.tsx#L79-L84)). A rendered frame with no new simulation step, no change in track width and no new controls object returns early and touches nothing.
- **Straight onto the SVG.** It reads `distanceM` for the camera ([L92](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/dragStrip/DragStrip.tsx#L92)), the car's position ([L102–105](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/dragStrip/DragStrip.tsx#L102-L105)) and the distance readout ([L120](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/dragStrip/DragStrip.tsx#L120)), and writes them with `setAttr` and `setText` on element refs, not with `setState`.

So the live view never asks React whether anything changed. It polls the mutable state each rendered frame and uses `stepCount` to tell whether a step happened since the last frame it drew.

## 3. Why the snapshot object is reused

The file header states the contract: the snapshot reference changes only when discrete UI state changes ([`simulationStore.ts` L1–11](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L1-L11)). Three pieces of code enforce it.

- **One variable holds the snapshot.** It is built once when the store is created ([L217](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L217)), and `getUiSnapshot` returns that variable without building anything ([L407](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L407)). Calling the getter twice in a row always gives the same object.
- **The snapshot copies six discrete fields.** `buildSnapshot` freezes `isPlaying`, `activeModule`, `controls`, and the ICE's `gear`, `isShifting` and `isStalled` ([L219–230](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L219-L230); the type is [`types.ts` L124–137](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/types.ts#L124-L137)). No live value is in it.
- **`syncSnapshot` replaces it only on a difference** ([L232–247](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L232-L247)). It compares the same six fields against the live state ([L235–242](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L235-L242)). If all six match, it returns at L243: the variable keeps the old object and no listener runs. Only if one differs does it build a new frozen object and call every listener ([L245–246](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L245-L246)).

`controls` is compared by reference (L238). That works because `setControls` makes a new frozen controls object only when a value really changed, and returns early on a no-op ([L296–308](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L296-L308)).

In the experiment, the step changed `ev.distanceM`, `ev.velocityMps`, `timeS`, `stepCount` and other live fields. It changed none of the six: the ICE is still in gear 1, not shifting and not stalled. So `syncSnapshot` returns at L243, and `getUiSnapshot()` returns the object you already hold.

## 4. How you can tell

You can tell by checking the same thing React checks. `useSyncExternalStore` compares the value `getSnapshot` returns now with the last one, using `Object.is`. If they are the same object, the store does not cause a re-render (the component can still re-render for other reasons, such as its parent rendering). React makes that check when it renders, or after a subscriber is called. In this experiment no subscriber is called, so the test checks the condition React would check. Three observations settle the question:

```ts
expect(Object.is(store.getUiSnapshot(), before)).toBe(true); // or: expect(after).toBe(before)
expect(notifications).toBe(0);                               // no subscriber was called
expect(live.ev.distanceM).toBeGreaterThan(0);                // yet the live value moved
```

The third line matters. Without it, a store that never stepped would pass the first two.

The repository already pins this behaviour, at rest: `only emits a new UI snapshot on discrete changes` runs 120 steps with the throttle at 0, expects the same snapshot and zero notifications, and then shows that one real throttle change produces exactly one notification and a new object ([`physics.test.ts` L250–266](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/__tests__/physics.test.ts#L250-L266)). The experiment above adds what that test leaves out: the car moving.

At full throttle the snapshot does not stay the same forever. Run `step()` in a loop until `getUiSnapshot()` returns a new object, and the first change comes on step 136. The ICE has reached its 6,200 RPM upshift point (it reads 6,220.19 RPM), and `isShifting` turns true. The snapshot's gear is still 1; the gear change comes at the end of the 300 ms shift window. `isShifting` is a discrete change, so `syncSnapshot` replaces the object and notifies.

## 5. A simulation step is not a rendered frame

`store.step()` in the experiment runs one simulation step with no frame at all. In the browser, steps come from frames, and the code keeps the two apart:

- **The store's frame loop.** `src/app/simulation.ts` gives the store a `requestAnimationFrame` scheduler ([L7–12](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/simulation.ts#L7-L12)). Each rendered frame calls `onFrame`, which turns the time since the last frame into seconds and calls `advance` once ([`simulationStore.ts` L310–319](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L310-L319)). The first frame after `play()` counts as 0 s elapsed (L313).
- **One frame, zero to eight steps.** `advance` clamps the raw elapsed time to 8 × `FIXED_DT` (L366), banks it scaled by `timeScale`, and runs as many whole `FIXED_DT` steps as it covers, at most eight ([L364–380](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L364-L380)). Step listeners hear about every step (L374). The snapshot is synced at most once per call, and only if at least one step ran (L377–378).
- **The view's own loop.** `DragStrip`'s `useAnimationFrame` loop is a separate rAF callback from the store's `onFrame`. Which of the two runs first within one browser frame depends on which requested first, so the drag strip may draw the steps of the current frame or of the previous one. Its `stepCount` key detects "no step since the last frame I drew", not "no step in this frame".

So a rendered frame can run no steps: no live value moves and `syncSnapshot` is not called. When the drag strip next sees no new `stepCount`, it skips its redraw. A frame can also run several steps: every live value moves several times, but `syncSnapshot` still compares once at the end of the batch. Driven through a manual scheduler from a fresh store at full throttle:

| Event | Simulation steps run | `stepCount` after | Same snapshot as after `play()`? | Notifications |
| --- | --- | --- | --- | --- |
| `play()` | 0 | 0 | — (this replaced it: `isPlaying` became true) | 1 |
| first frame, t = 1000 ms | 0 (elapsed counts as 0) | 0 | yes | 1 |
| next frame, t = 1000 + 1000/60 ms | 0 (the float quotient lands just under `FIXED_DT`) | 0 | yes | 1 |
| next frame, t = 1000 + 2000/60 ms | 1 | 1 | yes | 1 |
| next frame, 5 ms later | 1 (banked remainder plus 5 ms) | 2 | yes | 1 |

Four rendered frames ran two simulation steps, `ev.distanceM` moved twice, and React was notified once, by `play()`.

The zero-step third row is a floating-point effect of these exact timestamps: `(1016.6666666666666 − 1000) / 1000` is `0.01666666666666663`, just under `FIXED_DT`. It does not mean a 60 Hz display drops every other step. Real rAF timestamps jitter, so the number of steps per frame varies around 1, and the accumulator carries the remainder into the next frame.

<details>
<summary>Answers to §0</summary>

1. **True.** One step changes live fields only. `syncSnapshot` finds all six discrete fields equal and returns at L243, so `getUiSnapshot()` returns the object you already hold.
2. **0.** Listeners run only after a new snapshot is built (L245–246).
3. **Yes, and yes.** `ev.distanceM` went from 0 to about 0.00088 m, written in place at `vehicleDynamics.ts` L114. `getMutableState()` still returns the same `state` object, and `live.ev` is the same object it was before.

</details>

## 6. Why Not the Obvious Way?

| Obvious approach | What goes wrong here | What the codebase does instead | Where (file:lines) |
| --- | --- | --- | --- |
| Keep `engineRpm` or `velocityMps` in `useState` and set it every frame | Every set re-renders the component and its children, 60+ times a second across four modules. ADR 0002 rejects this for its render cost. | Live values stay in the one mutable `state` object. Renderers read it inside their own rAF callback and write the DOM by ref. React subscribes only to a snapshot of six discrete fields. | [`simulationStore.ts` L1–11](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L1-L11), [`DragStrip.tsx` L77–130](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/dragStrip/DragStrip.tsx#L77-L130), [`useUiSnapshot.ts` L5–8](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/hooks/useUiSnapshot.ts#L5-L8) |
| Integrate with the raw frame delta: `velocity += accel * frameDt` once per rendered frame | The trajectory depends on the display's refresh rate and on dropped frames, and one long frame feeds a large `dt` into the integrator. A quarter-mile time would differ between a 60 Hz and a 144 Hz screen. | `advance` banks scaled real time and runs only whole `FIXED_DT` steps. `step()` clamps its `dt` to `MAX_STEP_DT`. Equal step sequences give bit-identical results in the same JavaScript engine. Across browsers a graded road can differ in the last bits, because `Math.sin`, `Math.cos` and `Math.atan` are only approximately specified ([ADR 0002 amendment](../../docs/adr/0002-fixed-timestep-dual-tier-store.md#amendment-2026-12-13-scope-of-the-determinism-claim)). | [`simulationStore.ts` L45–48](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L45-L48), [L356–380](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L356-L380), [`physics.test.ts` L241–248](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/__tests__/physics.test.ts#L241-L248) |
| Catch up with an uncapped `while (accumulator >= FIXED_DT)` loop | After a slow frame the loop runs more steps, which makes the next frame slower and the backlog bigger: the spiral of death. | The raw elapsed time is clamped to 8 × `FIXED_DT` before scaling (L366). A call runs at most `MAX_STEPS_PER_ADVANCE = 8` steps (L370). At the cap, the backlog is trimmed to at most one `FIXED_DT` (L376). The app also pauses when the tab is hidden. | [`simulationStore.ts` L49–50](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L49-L50), [L364–380](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L364-L380), [`simulation.ts` L14–17](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/simulation.ts#L14-L17) |
| Build the snapshot on demand: `getUiSnapshot: () => ({ isPlaying: state.isPlaying, … })` | `useSyncExternalStore` compares snapshots with `Object.is`. A fresh object on every call never matches the last one, so React sees a change on every check. Its development build warns that the result of `getSnapshot` should be cached, and the mismatches can drive an endless re-render loop. | One stored `snapshot` variable, returned as is by the getter and replaced only inside `syncSnapshot` when a discrete field differs. | [`simulationStore.ts` L217](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L217), [L232–247](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L232-L247), [L407](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L407) |
| Expect every write to reach the screen at once, e.g. after `setVehicleSpeed(5)` | `setVehicleSpeed` writes only live fields and never calls `syncSnapshot`. It does not change `stepCount`, so a drag strip keyed on `stepCount` keeps showing the old speed until the next step. Step listeners see the new speed with the drivetrain not yet updated. | Treat it as a live-tier write: announce it to step listeners at once, and let the drivetrain and the live views catch up on the next step ("Drivetrain speeds follow on the next step"). Scenario B calls it while paused, two lines before `play()`. | [`simulationStore.ts` L99–103](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L99-L103), [L391–398](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L391-L398), [`DragStrip.tsx` L79–84](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/dragStrip/DragStrip.tsx#L79-L84), [`scenarios.ts` L95–108](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/scenarios.ts#L95-L108) |

### The `setVehicleSpeed(5)` row, observed

**Starting conditions.** The prediction is reproducible only if no step can run between the write and the next drawn frame:

- **Simulation paused,** on a freshly loaded or reset store: `stepCount` 0 and both cars at rest. While the simulation plays, the result is a race, not a prediction. The strip redraws only after some frame has run a step, and that step has already moved the speed away from 5 m/s. Depending on the rAF callback order (§5), the redraw lands in that frame or one frame later, and frames that run no steps delay it further.
- **Default controls:** throttle 0, grade 0, `gearSelector` D, clutch `auto-slip`. `reset()` does not restore them ([L346–354](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L346-L354) resets the cars, `timeS`, `stepCount` and the accumulator, not `controls`), so after a scenario or a slider change, set them back explicitly. With other controls, the step at the end gives a different speed than 4.998 m/s.
- **Module 1 open,** with the drag strip already drawn at least once since the last step, resize or controls change. Its redraw key and `lastControls` then match the current state.
- **Nothing else** steps the store, changes a control or resizes the track before the next frame.

In a test, the equivalent is a fresh `createSimulationStore()` with no scheduler, one `subscribe` counter and one `subscribeStep` recorder.

**Then `store.setVehicleSpeed(5)`** ([L391–398](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L391-L398)) sets `velocityMps = 5` and `accelerationMps2 = 0` on both cars, and calls `emitStep()`. It does not call `stepOnce` or `syncSnapshot`.

- **A UI subscriber** (`subscribe`, the tier React uses) is **not called**. `getUiSnapshot()` returns the same object as before: `setVehicleSpeed` never reaches `syncSnapshot`, and none of the six discrete fields changed anyway.
- **A step listener** (`subscribeStep`) is **called once, synchronously,** with the same `state` object as always. It sees `velocityMps` 5 on both cars, but `stepCount` 0, `timeS` 0, `distanceM` 0, `ev.motorRpm` 0 and `ice.engineRpm` 800. That is a new road speed with drivetrain speeds from before the write, because "Drivetrain speeds follow on the next step" ([L99–103](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L99-L103)). In the pinned app, no component calls `subscribeStep`; the listener here is a test or another imperative consumer.
- **The already-drawn drag strip** still reads **0.0 km/h** on its next frame, and on every frame after it while paused. Its key is still `0|width` and `s.controls` is the same object, so the callback returns at [L82](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/dragStrip/DragStrip.tsx#L82) before it reads `velocityMps`. The new speed appears only after the next step bumps `stepCount`. One `store.step()` at throttle 0 moves both cars to about 4.998 m/s, and the readouts show **18.0 km/h**.

## 7. The rest of the boundary, file by file

Sections 1–5 followed one field. This section covers the remaining code that draws the line between the simulation and React, in reading order.

### The numbers that bound a call

[`simulationStore.ts` L45–52](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L45-L52) defines the [Fixed-Timestep Loop](../../GLOSSARY.md#fixed-timestep-loop)'s limits:

- `FIXED_DT = 1 / 60` s, the length of every step that `advance` runs.
- `MAX_STEP_DT = 0.1` s, the largest `dt` a direct `step(dt)` call accepts. It applies to `step()` only, not to `advance`.
- `MAX_STEPS_PER_ADVANCE = 8`. It caps the steps per `advance()` call, and with `FIXED_DT` it also sets the raw-time clamp: 8 × 1/60 ≈ 0.133 s per call (L366).
- `MIN_TIME_SCALE = 0.05` and `MAX_TIME_SCALE = 4`. `sanitizeControls` clamps `timeScale` into this range ([L121](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L121)), so one call can bank at most 4 × 0.133 ≈ 0.533 s of simulated time. That is 32 steps' worth, of which the cap runs 8.

### The seam to the browser

[`simulationStore.ts` L66–77](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L66-L77) defines `FrameScheduler`: two methods, `request(callback)` returning a handle and `cancel(handle)`. It is the same shape as `requestAnimationFrame` and `cancelAnimationFrame`, and it is the only way the store reaches the browser. `SimulationStoreOptions.scheduler` is optional. Without a scheduler, `play()` still sets `isPlaying`, clears the accumulator and syncs the snapshot, but it does not request a frame ([L332–335](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L332-L335) requests a frame only `if (scheduler && …)`), and the caller drives the loop with `advance()` or `step()` by hand. Some unit tests do exactly that; others inject a fake scheduler.

### The interface, split by tier

[`simulationStore.ts` L82–115](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L82-L115) is the whole public surface. Two of its groups are the tiers of [Dual-Tier State Access](../../GLOSSARY.md#dual-tier-state-access); the rest are commands, a per-step hook and teardown:

| Group | Members | Lines |
| --- | --- | --- |
| Commands | `play`, `pause`, `reset`, `step`, `advance`, the `set…` methods | [L83–105](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L83-L105) |
| Live tier | `getMutableState()` | [L107](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L107) |
| Discrete tier | `getUiSnapshot()` and `subscribe` | [L108–110](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L108-L110) |
| Per-step hook | `subscribeStep`, for imperative consumers with no React | [L111–112](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L111-L112) |
| Teardown | `dispose()` | [L113–114](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L113-L114) |

`getMutableState` returns `Readonly<SimulationState>`, but `Readonly` is shallow. TypeScript rejects `s.timeS = 1` (TS2540), yet accepts `s.ev.distanceM = 1`. TypeScript also rejects `s.controls.throttle = 1`, because `controls` is declared `Readonly<SimulationControls>` and is frozen at runtime. So the type guards the top level and `controls`, while the fields inside `ice` and `ev` stay writable. Below that, keeping renderers read-only is a convention that code review has to catch; the compiler does not enforce it.

### One step, in order

[`stepOnce`, L249–279](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L249-L279), is the single place where simulated time moves. It steps the ICE (drivetrain, integration, quarter-mile record, crank angle), then the EV the same way (ending with the rotor and phase angles), then adds `dt` to `timeS` and 1 to `stepCount`. It never calls `syncSnapshot` or a listener. Its two callers do that: `step()` once after its single step ([L359–361](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L359-L361)), and `advance()` after each step for step listeners (L374) and at most once per call for the snapshot (L377–378).

### The browser binding

[`src/app/simulation.ts` L1–17](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/simulation.ts#L1-L17) is the only file that hands the store real browser APIs. It sits outside `src/physics/` on purpose:

- **L7–12:** a `FrameScheduler` built from `window.requestAnimationFrame` and `window.cancelAnimationFrame`, and the one app-wide store created with it.
- **L14–17:** a `visibilitychange` listener that calls `pause()` when the tab is hidden. `pause()` calls `stopScheduler`, which cancels the pending frame and forgets the last timestamp ([L321–325](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L321-L325)). When the user plays again, `play()` clears the accumulator, and the first frame counts as 0 s elapsed ([L331–334](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L331-L334), L313). The minutes spent hidden never reach `advance`.

### The two hooks

[`src/hooks/useUiSnapshot.ts` L1–8](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/hooks/useUiSnapshot.ts#L1-L8) is the discrete tier's only React subscription. It passes `simulationStore.subscribe` and `simulationStore.getUiSnapshot` straight to `useSyncExternalStore`. Both are properties of one store object created once, and neither uses `this`, so passing them unbound is safe. Because the `subscribe` reference never changes, each component subscribes when it mounts and does not resubscribe when it re-renders. (In development, `<StrictMode>` runs mount effects twice, so each component subscribes, unsubscribes and subscribes again once.)

[`src/hooks/useAnimationFrame.ts` L1–24](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/hooks/useAnimationFrame.ts#L1-L24) is the live tier's loop for renderers:

- **L9–12:** a layout effect stores the latest callback in a ref on every render, so the loop always calls the current closure without restarting.
- **L14–23:** the effect depends only on `active`. It starts a `requestAnimationFrame` loop when `active` is true and cancels it when `active` turns false or the component unmounts.

This hook draws; it never advances the simulation. The store's `onFrame` loop does that ([L310–319](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L310-L319)), driven by the scheduler from `simulation.ts`, which is why §5 treats them as two separate rAF callbacks.

## Check yourself

1. You add a discrete field, say `ice.isClutchSlipping`, to `UiSnapshot` and to `buildSnapshot`, but not to the comparison in `syncSnapshot`. What does a React component reading that field show?
2. A fresh store is paused at the default controls, and the drag strip has already drawn. You call `setThrottle(0.5)` twice. How many times are UI subscribers notified, and does the drag strip redraw even though no step runs?
3. The store has been playing at `timeScale = 1` since `play()` when the browser stalls, so one frame arrives 250 ms after the previous one. How many simulation steps does that frame run, how much of the 250 ms is never simulated, and how many steps does an immediate `advance(0)` run afterwards?

<details>
<summary>Answers</summary>

1. **The value as of the last snapshot rebuild, until one of the six compared fields changes.** `syncSnapshot` returns early whenever its six comparisons match ([L235–243](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L235-L243)), so a change to the new field alone builds no snapshot and notifies no one. The component sees the new value only when one of the six compared fields changes for some other reason. ADR [0002](../../docs/adr/0002-fixed-timestep-dual-tier-store.md) lists this as a consequence: a new discrete field must be added to the builder *and* the equality check.
2. **One notification, and yes, one redraw.** The first call builds a new frozen controls object and syncs the snapshot ([L296–308](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L296-L308)). The drag strip's guard compares `s.controls` with the object it last drew, so the new controls object makes it redraw with no step ([`DragStrip.tsx` L79–84](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/dragStrip/DragStrip.tsx#L79-L84)). The second call is equal to the current controls, so `setControls` returns at L298: no new object, no notification, no redraw.
3. **8 steps, about 116.7 ms lost, then 0.** `advance` clamps the 0.25 s to 8 × `FIXED_DT` ≈ 0.133 s before banking it ([L366](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L366)), which covers exactly 8 steps. The other 250 − 133.3 ≈ 116.7 ms of wall time are dropped, so `timeS` moves by 0.133 s. What is left banked is less than one `FIXED_DT`, so `advance(0)` runs 0 steps. That holds because `play()` empties the bank ([L331](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L331)), and at ×1 no frame can bank more than the 8 steps the cap lets it run, so the bank stays below one `FIXED_DT` after every frame. A bank of exactly one `FIXED_DT` left by an earlier capped frame at a higher `timeScale` would survive the stall instead, and `advance(0)` would then run 1 step. At `timeScale = 4` the answer changes; the lab works that case out.

</details>
