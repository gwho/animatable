# Lab 03: Seam-First Unit Testing with Vitest

> **Pinned commit:** [`d8e397b`](https://github.com/gwho/animatable/tree/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332). Line numbers below refer to it.
>
> **Before you start:** read the [tutorial](../tutorials/03-seam-first-testing.md), then run `npm ci && npm test` and see every test pass.
>
> **Start clean:** `git status --short src` must print nothing. If it lists anything, commit or stash it first, or do the lab in a disposable worktree (`git worktree add --detach ../lab03 HEAD`, then `npm ci` inside it). The cleanup below discards *every* uncommitted change under `src`, not just the lab's.
>
> **Rule for every exercise:** nothing you change here gets committed. When you are done, run `git checkout -- src && git clean -n src`. Check the `-n` dry-run list, then delete any scratch test files it shows.

## Exercise 1: Trace prediction

**Predict first.** A store is driven by a Manual Scheduler: a `Map` of pending frame callbacks and a `flush(now)` that runs them all with the timestamp `now` in milliseconds. It is the same helper as [`physics.test.ts` L356–377](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/__tests__/physics.test.ts#L356-L377). Write down `stepCount` and the number of pending frames after each line before running anything.

```ts
const store = createSimulationStore({ scheduler });  // timeScale 1
store.play();                                         // (a)
flush(0);                                             // (b)
flush(1000 / 60);                                     // (c)
flush(100);                                           // (d)
flush(1000);                                          // (e)
store.pause();
flush(2000);                                          // (f)
```

The code you need: `play()` ([`simulationStore.ts` L328–337](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L328-L337)), `onFrame` ([L310–319](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L310-L319)), `advance` ([L364–380](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L364-L380)) and the constants `FIXED_DT = 1/60` and `MAX_STEPS_PER_ADVANCE = 8` ([L45–50](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L45-L50)).

**Confirm.** Save this as `src/physics/__tests__/lab03-scratch.test.ts` and run it:

```ts
import { it } from 'vitest';
import { createSimulationStore } from '../index';

it('manual scheduler trace', () => {
  const queue = new Map<number, (now: number) => void>();
  let nextId = 1;
  const scheduler = {
    request: (cb: (now: number) => void) => {
      const id = nextId++;
      queue.set(id, cb);
      return id;
    },
    cancel: (id: number) => {
      queue.delete(id);
    },
  };
  const flush = (now: number) => {
    const pending = [...queue.values()];
    queue.clear();
    pending.forEach((cb) => cb(now));
  };
  const store = createSimulationStore({ scheduler });
  const log = (label: string) => console.log(label, store.getMutableState().stepCount, queue.size);

  store.play(); log('a');
  flush(0); log('b');
  flush(1000 / 60); log('c');
  flush(100); log('d');
  flush(1000); log('e');
  store.pause();
  flush(2000); log('f');
});
```

```sh
npx vitest run --silent=false src/physics/__tests__/lab03-scratch.test.ts
```

(`--silent=false` matters: Vitest hides `console.log` from passing tests by default.)

<details>
<summary>Answer key</summary>

The run prints `label stepCount pendingFrames`:

```text
a 0 1
b 0 1
c 1 1
d 6 1
e 14 1
f 14 0
```

- **(a) 0 steps, 1 frame.** `play()` sets `isPlaying` and requests one frame (L334). Nothing has stepped.
- **(b) 0 steps, 1 frame.** The first frame has no previous timestamp (`lastFrameMs` is `null`), so `elapsedS` is 0 (L313) and `advance(0)` runs no steps. L318 queues the next frame.
- **(c) 1 step.** 16.67 ms later the accumulator holds one `FIXED_DT`, so the loop at L370–375 runs once.
- **(d) 6 steps, so 5 more.** 83.3 ms have passed: five fixed steps.
- **(e) 14 steps, so 8 more.** 900 ms have passed, but L366 clamps `elapsed` to `8 × FIXED_DT`, and L370 stops at `MAX_STEPS_PER_ADVANCE`. The rest of the 900 ms never reaches the accumulator, and L376 trims what is left to at most one step's worth. A long pause (a background tab, a debugger breakpoint) never comes back as a burst of catch-up steps.
- **(f) 14 steps, 0 frames.** `pause()` cancels the pending frame through `scheduler.cancel` (L321–325), so the flush has nothing to run.

The point of the exercise: every one of these numbers is exact and repeatable, because the test, not the browser, decides when frames happen and what time it is.

</details>

## Exercise 2: Sabotage bug hunt (for `/diagnosing-bugs`)

**Apply this diff locally. Do not commit it.**

```diff
--- a/src/physics/drivetrain.ts
+++ b/src/physics/drivetrain.ts
@@ -174,7 +174,7 @@
     state.engineRpm = Math.max(ICE_IDLE_RPM, state.inputShaftRpm);
     state.engineTorqueNm = 0;
     state.clutchState = 'open';
-    if (state.shiftTimerS <= SHIFT_TIMER_EPSILON_S) {
+    if (state.shiftTimerS <= 0) {
       state.gear = state.targetGear;
       state.isShifting = false;
       state.shiftTimerS = 0;
```

**Symptom, as a user would report it:**

> On a full-throttle launch, every upshift cuts drive to the wheels for slightly longer than the specified 300 ms. Nothing crashes and the shifts still happen at about 6,200 RPM.

**Your task:**

1. Run `npm test`. Note which test fails and the value it reports.
2. Explain the reported value in steps, not seconds.
3. Explain why comparing with `0` looks correct and is not. Which number does the timer actually reach?

<details>
<summary>Answer key</summary>

1. **One test fails** (73 of 74 pass): `ICE shift interrupt > upshifts at 6,200 RPM with a 300 ms zero-torque window` ([`physics.test.ts` L149](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/__tests__/physics.test.ts#L149)), with `AssertionError: expected 0.31666666666666665 to be close to 0.3, received difference is 0.016666666666666663, but expected 5e-7`.
2. `0.31667 / (1/60)` is **19 steps instead of 18**: exactly one extra interrupted step.
3. The shift starts with `shiftTimerS = 0.3 − dt` (L190), and the shift rung subtracts `dt` once per step (L170). After 17 more steps the timer should be 0, but 17 subtractions of `1/60` in floating point leave **`4.86e-17`**, which is greater than 0. With the epsilon, `4.86e-17 <= 1e-9` ends the shift on time. Without it, the shift runs one more step and the timer goes negative. That is why `SHIFT_TIMER_EPSILON_S` exists ([`drivetrain.ts` L53](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/drivetrain.ts#L53)). Notice also what found the bug: a test that counts steps through the store, with no browser and no clock.

</details>

Revert with `git checkout -- src/physics/drivetrain.ts`.

## Exercise 3: Test-first edit (for `/tdd`)

**Goal.** Add a pure predicate `wouldStallIfLocked(velocityMps, gear)` that says whether locking the clutch in that gear, at that road speed, would drag the engine below the Stall Boundary. It is a seam: the UI can call it to warn the driver *before* a clutch dump, without running the simulation.

**Acceptance criteria:**

- `wouldStallIfLocked(velocityMps: number, gear: number): boolean` is exported from `src/physics/drivetrain.ts`, and so from `src/physics/index.ts`.
- It returns `true` when the engine speed the wheels would impose through a locked clutch, in that forward gear, is below `ICE_STALL_RPM`: the same test as `drivetrain.ts` L215.
- It returns `true` at a standstill in any gear, and when the car rolls backwards (the engine cannot run in reverse).
- It reuses `wheelCoupledRpm` (L69–72), `getIceGearRatio` (L59–62), `ICE_FINAL_DRIVE` and `ICE_STALL_RPM`; it does not copy their formulas.
- `npm test` and `npm run typecheck` pass. The whole edit stays within 10–25 lines.

**Red.** Write these tests first, as `src/physics/__tests__/stallWarning.test.ts`, and run them. The first failing test is **`wouldStallIfLocked > warns at a standstill in any gear`**. It fails with `TypeError: wouldStallIfLocked is not a function`, because the export does not exist yet. (Vitest does not type-check, so the missing export shows up at run time as `undefined`.)

```ts
import { describe, expect, it } from 'vitest';
import { wouldStallIfLocked } from '../drivetrain';

describe('wouldStallIfLocked', () => {
  it('warns at a standstill in any gear', () => {
    expect(wouldStallIfLocked(0, 1)).toBe(true);
    expect(wouldStallIfLocked(0, 6)).toBe(true);
  });
  it('warns at 5 km/h in 1st (about 551 rpm)', () => {
    expect(wouldStallIfLocked(5 / 3.6, 1)).toBe(true);
  });
  it('is safe at 30 km/h in 4th (about 1,131 rpm)', () => {
    expect(wouldStallIfLocked(30 / 3.6, 4)).toBe(false);
  });
  it('warns when rolling backwards, because the engine cannot run in reverse', () => {
    expect(wouldStallIfLocked(-5, 1)).toBe(true);
  });
});
```

```sh
npx vitest run src/physics/__tests__/stallWarning.test.ts
```

All four tests fail at first, each with the same `TypeError`.

**Green.** Add the function to `drivetrain.ts`. It needs no new imports: everything it uses is already defined or imported in that file.

**Refactor.** Does the doc comment say *why* the predicate exists? Is `direction` right? `wheelCoupledRpm` maps motion against the selected direction to 0 RPM (L64–72), which is exactly why rolling backwards reads as a stall. Scenario B's `STALL_DEMO_SPEED_MPS` is 5 km/h: your second test is that scenario, answered without a store.

<details>
<summary>Reference solution (5 lines in src/, 23 lines with the tests)</summary>

```ts
// src/physics/drivetrain.ts (append)

/** True when locking the clutch in `gear` at this forward road speed would drag the engine below the Stall Boundary. */
export function wouldStallIfLocked(velocityMps: number, gear: number): boolean {
  return wheelCoupledRpm(velocityMps, 1, getIceGearRatio(gear) * ICE_FINAL_DRIVE) < ICE_STALL_RPM;
}
```

With it, all 78 tests pass and `npm run typecheck` exits 0.

</details>
