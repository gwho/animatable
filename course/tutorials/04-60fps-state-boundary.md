# Slice 04: The 60fps State Boundary

> **Pinned commit:** every code link below points at [`d8e397b`](https://github.com/gwho/animatable/tree/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332) on `master`. The code on `master` may have moved since; the links will not.
>
> **Course map:** [HTML](../index.html#slice-04) · [README](../README.md#slice-04-the-60fps-state-boundary) · Previous: [Slice 03](../README.md#slice-03-seam-first-unit-testing-with-vitest) · Next: [Slice 05](../README.md#slice-05-rendering-primitives-svg-gears-vs-hidpi-canvas)

The store holds two kinds of state. **Live values**, such as speed, distance and engine RPM, change on every simulation step. **Discrete values**, such as play state, controls, gear and stall, change rarely. Live values are drawn straight onto SVG and Canvas. Discrete values reach React. This slice is about the line between them, and starts with one question you can settle in a test.

**Prerequisites:** [Slice 02](../index.html#slice-02) (what `stepOnce` mutates) and [Slice 03](../index.html#slice-03) (driving the store with a manual scheduler).

**Related:** ADR [0002](../../docs/adr/0002-fixed-timestep-dual-tier-store.md) (why the store has a fixed timestep and two read tiers). Glossary: [Dual-Tier State Access](../../GLOSSARY.md#dual-tier-state-access), [Fixed-Timestep Loop](../../GLOSSARY.md#fixed-timestep-loop).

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

After one step from rest at full throttle, `ev.distanceM` goes from 0 to about 0.00088 m and `ev.velocityMps` to about 0.106 m/s. The `state` object, and the `state.ev` object inside it, are the same objects as before. This is the live tier of [Dual-Tier State Access](../../GLOSSARY.md#dual-tier-state-access): one object, mutated in place on every step. Each step adds `FIXED_DT` to `timeS`, so there are exactly 60 steps per simulated second; per wall-clock second there are about 60 × `timeScale`.

## 2. How the live view reads it

The drag strip in Module 1 draws `ev.distanceM` without React ever holding the number ([`DragStrip.tsx` L77–130](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/dragStrip/DragStrip.tsx#L77-L130)):

- **Once per rendered frame.** `useAnimationFrame` runs the callback from its own `requestAnimationFrame` loop while the module is active, and cancels the loop on deactivation or unmount ([`useAnimationFrame.ts` L8–24](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/hooks/useAnimationFrame.ts#L8-L24)).
- **The same object every time.** The callback starts with `store.getMutableState()` ([L78](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/dragStrip/DragStrip.tsx#L78)), and that getter returns the store's one `state` object ([`simulationStore.ts` L406](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L406)).
- **Only when a step has happened.** The redraw key is `stepCount` plus the track width ([L79–84](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/dragStrip/DragStrip.tsx#L79-L84)). A rendered frame with no new simulation step and no new controls object returns early and touches nothing.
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
