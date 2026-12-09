# Lab 04: The 60fps State Boundary

> **Pinned commit:** [`d8e397b`](https://github.com/gwho/animatable/tree/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332). Line numbers below refer to it.
>
> **Before you start:** read the [tutorial](../tutorials/04-60fps-state-boundary.md), then run `npm ci && npm test` and see every test pass.
>
> **Start clean:** `git status --short src` must print nothing. If it lists anything, commit or stash it first, or do the lab in a disposable worktree (`git worktree add --detach ../lab04 HEAD`, then `npm ci` inside it). The cleanup below discards *every* uncommitted change under `src`, not just the lab's.
>
> **Rule for every exercise:** nothing you change here gets committed. When you are done, run `git checkout -- src && git clean -n src`. Check the `-n` dry-run list, then delete any scratch test files it shows.

## Exercise 1: Trace prediction

**The setup.** A fresh store at the default controls (throttle 0, both cars at rest) is driven by a manual scheduler, so you choose every frame's timestamp. It is created with `timeScale` already set, because changing it after `play()` would build a new controls object and a new snapshot. Then:

1. `play()`
2. a first frame at t = 1000 ms
3. four more frames, each arriving this long after the one before: **16, 16, 250 and 16 ms**

Run the timeline once at `timeScale: 1` and once at `timeScale: 4`.

**Predict first.** Write all of these down before you read any further.

- (a) At `timeScale: 1`, how many simulation steps does each of the five frames run?
- (b) The same at `timeScale: 4`.
- (c) At `timeScale: 4`, how much time is left banked in the accumulator right after the 250 ms frame? Answer in steps' worth of `FIXED_DT`.
- (d) After the whole timeline, is `getUiSnapshot()` still the object you held right after `play()`? How many times were subscribers notified?

You need only [`advance`, L364–380](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L364-L380), [`onFrame`, L310–319](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L310-L319), [`syncSnapshot`, L232–247](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L232-L247), and the constants on [L45–52](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L45-L52). `FIXED_DT` is 1/60 s ≈ 16.67 ms, which is more than 16 ms.

**Then confirm.**

1. Create `src/physics/__tests__/lab04-scratch.test.ts`:

   ```ts
   import { it } from 'vitest';
   import { createSimulationStore, type FrameScheduler } from '../simulationStore';

   function manual() {
     const queue = new Map<number, (t: number) => void>();
     let id = 1;
     const scheduler: FrameScheduler = {
       request: (cb) => { queue.set(id, cb); return id++; },
       cancel: (h) => { queue.delete(h); },
     };
     const flush = (t: number) => { const cbs = [...queue.values()]; queue.clear(); cbs.forEach((cb) => cb(t)); };
     return { scheduler, flush };
   }

   it('lab 04 trace', () => {
     for (const timeScale of [1, 4]) {
       const { scheduler, flush } = manual();
       const store = createSimulationStore({ initialControls: { timeScale }, scheduler });
       let notifications = 0;
       store.subscribe(() => { notifications += 1; });
       store.play();
       const afterPlay = store.getUiSnapshot();
       const s = store.getMutableState();
       const row: string[] = [];
       let t = 1000, prev = s.stepCount;
       flush(t); row.push(`first:${s.stepCount - prev}`); prev = s.stepCount;
       for (const gap of [16, 16, 250, 16]) {
         t += gap; flush(t);
         row.push(`${gap}ms:${s.stepCount - prev}`); prev = s.stepCount;
       }
       console.log(`x${timeScale}`, row.join(' '), `sameSnapshot=${store.getUiSnapshot() === afterPlay}`, `notifications=${notifications}`);
     }
     // (c): stop right after the 250 ms frame at 4x, then drain the bank by hand.
     const { scheduler, flush } = manual();
     const store = createSimulationStore({ initialControls: { timeScale: 4 }, scheduler });
     store.play(); flush(1000); flush(1016); flush(1032); flush(1282);
     console.log('banked probe', store.advance(0), store.advance(0));
   });
   ```

2. Run it with the log shown. Vitest hides `console.log` from passing tests unless you ask:

   ```sh
   npx vitest run src/physics/__tests__/lab04-scratch.test.ts --silent=false
   ```

3. Compare the three printed lines with your predictions, then open the answers.

<details>
<summary>Answers</summary>

The run prints:

```text
x1 first:0 16ms:0 16ms:1 250ms:8 16ms:1 sameSnapshot=true notifications=1
x4 first:0 16ms:3 16ms:4 250ms:8 16ms:4 sameSnapshot=true notifications=1
banked probe 1 0
```

**(a) At 1×: 0, 0, 1, 8, 1.**

- **First frame: 0.** `onFrame` has no earlier timestamp, so it passes 0 s (L313).
- **First 16 ms frame: 0.** 0.016 s is less than `FIXED_DT`, so it is only banked.
- **Second 16 ms frame: 1.** The bank reaches 0.032 s, one step runs, and about 0.0153 s stays banked.
- **250 ms frame: 8.** `advance` clamps 0.25 s to 8 × `FIXED_DT` ≈ 0.1333 s *before* scaling (L366). With the bank that makes about 0.1487 s: enough for 8 whole steps, and 8 is also the cap (L370). The roughly 116.7 ms the clamp dropped are never simulated. About 0.0153 s stays banked, less than one step, so the trim at L376 changes nothing.
- **Last 16 ms frame: 1.**

**(b) At 4×: 0, 3, 4, 8, 4.** Scaling multiplies what each frame banks (L367): 16 ms of wall time banks 0.064 s, which is 3.84 steps' worth.

- **First 16 ms frame: 3.** About 0.014 s stays banked.
- **Second 16 ms frame: 4.** The bank holds 0.078 s; about 0.0113 s stays.
- **250 ms frame: 8.** See (c).
- **Last 16 ms frame: 4.** The bank holds 0.064 s plus the one banked `FIXED_DT` from (c), about 0.0807 s.

**(c) Exactly one `FIXED_DT`, i.e. one step's worth.** Three lines of `advance` decide it:

1. **The clamp (L366).** The 0.25 s gap is cut to 8 × `FIXED_DT` ≈ 0.1333 s, then multiplied by 4 (L367). That banks about 0.5333 s, which is 32 steps' worth, on top of the 0.0113 s already banked: about 0.5447 s in all.
2. **The cap (L370).** The loop stops at `MAX_STEPS_PER_ADVANCE = 8` steps with the bank still far above `FIXED_DT`. That is why **eight** steps run: the cap stops the loop, not the bank running dry. About 0.4113 s is still banked.
3. **The trim (L376).** Because the loop hit the cap, `accumulatorS = Math.min(accumulatorS, FIXED_DT)`. The bank is larger than `FIXED_DT`, so `Math.min` returns the constant `FIXED_DT` itself, not a value close to it. That is why **exactly one** step remains. The other ≈ 0.3947 s of simulated time is thrown away instead of being carried into later frames.

The probe line shows it: the first `advance(0)` runs 1 step from the bank alone, and the second runs 0, because `FIXED_DT − FIXED_DT` is exactly 0.

**(d) Yes, the same object; 1 notification, from `play()`.** `play()` changed `isPlaying`, so it built a new snapshot and notified once ([L328–337](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L328-L337)). Every frame after that called `syncSnapshot` at most once, and only when at least one step ran (L377–378). That is 3 calls at 1× and 4 at 4×, each including one for the 8-step frame. With throttle 0 and both cars at rest, the steps change only live fields such as `timeS` and `stepCount`. None of the six compared fields changed, so each call returned at L243: no new object, no notification. Running eight steps in one frame does not change the snapshot's identity; only a discrete change does.

</details>

## Exercise 2: Sabotage bug hunt

Someone "simplified" `syncSnapshot` so that its early return can never fire. Your job is to predict what breaks, see it fail, and find the smallest observation that explains the failure.

**Step 1: baseline.** With clean code, run the one test that guards the snapshot boundary ([`physics.test.ts` L250–266](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/__tests__/physics.test.ts#L250-L266)):

```sh
npx vitest run src/physics/__tests__/physics.test.ts -t "only emits a new UI snapshot on discrete changes"
```

It passes: `Tests  1 passed | 31 skipped (32)`. The `-t` filter skips the file's other 31 tests.

**Step 2: apply the sabotage.** Change one line of [`syncSnapshot`, L232–247](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L232-L247). Edit L235 by hand, or save the diff to a file outside the repository and run `git apply <file>`:

```diff
--- a/src/physics/simulationStore.ts
+++ b/src/physics/simulationStore.ts
@@ -232,7 +232,7 @@ export function createSimulationStore(options: SimulationStoreOptions = {}): Sim
   /** Rebuilds the UI snapshot only if a discrete field changed, then notifies. */
   function syncSnapshot(): void {
     const s = snapshot;
-    if (
+    if (false &&
       s.isPlaying === state.isPlaying &&
       s.activeModule === state.activeModule &&
       s.controls === state.controls &&
```

The six comparisons are still there, but `false && …` is never true, so the `return` at L243 never runs.

**Step 3: predict before you run.** The test makes a fresh paused store at throttle 0, subscribes a counter, takes `before = store.getUiSnapshot()`, and runs 120 steps with no discrete change. Write down:

- (a) Is `store.getUiSnapshot()` still `before` after the 120 steps? If not, would its *contents* differ?
- (b) How many times has the subscriber been called?
- (c) Later the test calls `setThrottle(0.5)` twice. Does the second, identical call notify the subscriber with the sabotage in place?

**Step 4: run the same command again.** It now fails. Read the assertion and its line before you open the answers.

**User-visible symptom.** Nothing on screen looks wrong, because every snapshot has the right values. The damage is render work. In one headless-Chromium run, counting from just after `play()` for one second of play (60 rendered frames, 58 simulation steps), the store notified its subscribers 44 times with the sabotage: once per frame that ran a step, plus the final `pause()`. Without the sabotage the count was 1, from that `pause()` alone. Exact counts depend on frame timing. On each notification React reads `getSnapshot()` again, compares it with `Object.is`, and schedules a re-render of each component whose snapshot changed.

**Diagnostic question.** The failure says the two snapshots *serialize to the same string*. If every value is equal, what exactly is different, and which line decides whether that difference happens?

**Find the smallest observation.** Cut the test down to one step and print what it compares. Create `src/physics/__tests__/lab04-diagnose.test.ts`:

```ts
import { it } from 'vitest';
import { createSimulationStore } from '../simulationStore';

it('lab 04 diagnose', () => {
  const store = createSimulationStore(); // paused, throttle 0, cars at rest
  let notifications = 0;
  store.subscribe(() => { notifications += 1; });
  const before = store.getUiSnapshot();
  store.step(); // one simulation step, no discrete change
  const after = store.getUiSnapshot();
  console.log(
    `same=${after === before}`,
    `equalJson=${JSON.stringify(after) === JSON.stringify(before)}`,
    `notifications=${notifications}`,
  );
});
```

```sh
npx vitest run src/physics/__tests__/lab04-diagnose.test.ts --silent=false
```

Run it with the sabotage, then without it.

**Step 5: restore and rerun.**

```sh
git checkout -- src/physics/simulationStore.ts
npx vitest run src/physics/__tests__/physics.test.ts -t "only emits a new UI snapshot on discrete changes"
```

The test passes again: `Tests  1 passed | 31 skipped (32)`. Delete `lab04-diagnose.test.ts` when you are done.

<details>
<summary>Answers</summary>

**The failure:**

```text
 FAIL  src/physics/__tests__/physics.test.ts > simulation store > only emits a new UI snapshot on discrete changes
AssertionError: expected { isPlaying: false, …(3) } to be { isPlaying: false, …(3) } // Object.is equality

If it should pass with deep equality, replace "toBe" with "toStrictEqual"

Expected: { isPlaying: false, …(3) }
Received: serializes to the same string


Compared values have no visual difference.

 ❯ src/physics/__tests__/physics.test.ts:258:35
```

The first assertion, `expect(store.getUiSnapshot()).toBe(before)` at L258, fails, so the test stops there. The filtered run ends with `Tests  1 failed | 31 skipped (32)`. With no scratch test files present, the full suite (`npx vitest run`) shows `Tests  1 failed | 73 passed (74)`: no other test notices the bug.

**(a) A different object with the same contents.** `toBe` compares with `Object.is`, which is what `useSyncExternalStore` uses. The values match, but the object does not.

**(b) 120: one per step.** `step()` calls `syncSnapshot` once ([L361](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L361)). With the early return gone, every call reaches [L245–246](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L245-L246): it builds a new frozen snapshot and calls every listener. The test never reaches its `notifications` assertion at L259, because L258 fails first; a probe shows the count is 120.

**(c) No.** The second `setThrottle(0.5)` is equal to the current controls, so `setControls` returns at [L298](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L298) before it ever calls `syncSnapshot`. That guard is separate from the one you broke.

**The smallest observation.** One step is enough:

```text
with the sabotage:  same=false equalJson=true notifications=1
without it:         same=true equalJson=true notifications=0
```

A single step, which changes no discrete field, still produces a new object with equal contents and one notification. So the object is being rebuilt when nothing discrete changed. Only one condition decides between keeping and rebuilding: the `if` at L235–243, whose `return` at L243 keeps the old object. Every step reaching L245 points straight to it.

**The answer to the diagnostic question.** What differs is identity, not value. The early return at L243 is what keeps the identity, and `false && …` removed it.

**Do not take the hint in the failure message.** Vitest suggests replacing `toBe` with `toStrictEqual`. That would make the test pass with the bug still in place, because the snapshots *are* deeply equal. Identity is the whole contract here: `useSyncExternalStore` compares with `Object.is`, never deeply.

</details>

## Exercise 3: Test-first edit, the step cap and backlog trim

No test covers the Fixed-Timestep Loop's cap: `MAX_STEPS_PER_ADVANCE` appears nowhere under `src/physics/__tests__/`. Delete the trim at L376, or the cap at L370, and all 74 existing tests still pass. In this exercise you write the two tests that close that gap.

Exercise 1 (c) already showed what the code does: a 250 ms frame at 4× runs 8 steps and leaves exactly one `FIXED_DT` banked. So there is nothing to discover here. The skill is turning that behaviour into assertions that fail when the behaviour breaks.

**Red before green, on purpose.** The behaviour already exists, so a new test would pass at once: this is a characterization test, not TDD in the strict sense. The red comes from breaking the code, not from missing behaviour. A test that passes the first time it runs proves nothing about whether it can fail. So you break the code first, watch your test go red, then restore the code and watch it go green.

**Acceptance criteria:**

- A new file `src/physics/__tests__/stepCap.test.ts` with two tests, 10–25 lines in all, using only the store's public API and no scheduler.
- A playing store at `timeScale: 4` that receives `advance(0.25)` runs exactly `MAX_STEPS_PER_ADVANCE` steps.
- After that call, at most one `FIXED_DT` is banked, so an immediate `advance(0)` runs at most 1 step.
- Each test fails when its own line is broken (the first for L376, the second for L370), and both pass on the original code.

**The first test** is named `advance step cap > leaves at most one FIXED_DT banked after a capped frame`: `describe('advance step cap')`, then `it('leaves at most one FIXED_DT banked after a capped frame')`.

**Step 1: break the trim.** Delete L376 of [`advance`, L364–380](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L364-L380):

```diff
--- a/src/physics/simulationStore.ts
+++ b/src/physics/simulationStore.ts
@@ -373,7 +373,6 @@ export function createSimulationStore(options: SimulationStoreOptions = {}): Sim
         steps += 1;
         emitStep();
       }
-      if (steps === MAX_STEPS_PER_ADVANCE) accumulatorS = Math.min(accumulatorS, FIXED_DT);
       // UI snapshot stays batched: at most one React notification per advance().
       if (steps > 0) syncSnapshot();
       return steps;
```

Run `npx vitest run` and confirm the existing suite stays green: `Tests  74 passed (74)`. That is the gap.

**Step 2: write the first test and see it fail.** Create `stepCap.test.ts` with only the first test. Make the store with `createSimulationStore({ initialControls: { timeScale: 4 } })` and call `play()`. With no scheduler, `play()` does not request a frame, so you call `advance` by hand. Then:

```sh
npx vitest run src/physics/__tests__/stepCap.test.ts
```

Before you run it, predict what `advance(0)` returns with the trim gone.

**Step 3: restore the trim and see it pass.** Run `git checkout -- src/physics/simulationStore.ts` and run the same command again.

**Step 4: the second test.** Add `runs exactly MAX_STEPS_PER_ADVANCE steps for a 250 ms frame at 4x`. It passes on the original code and also with L376 deleted, because the trim and the cap are separate lines. To see it fail, break the cap instead: on L370, change `while (state.isPlaying && accumulatorS >= FIXED_DT && steps < MAX_STEPS_PER_ADVANCE)` to `while (state.isPlaying && accumulatorS >= FIXED_DT)`. Run it, then restore with `git checkout -- src/physics/simulationStore.ts`.

**Clean up:** delete `stepCap.test.ts` (see the rule at the top).

<details>
<summary>Answers</summary>

**A solution, 21 lines:**

```ts
import { describe, expect, it } from 'vitest';
import { createSimulationStore, MAX_STEPS_PER_ADVANCE } from '../simulationStore';

function playingAt4x() {
  const store = createSimulationStore({ initialControls: { timeScale: 4 } });
  store.play(); // no scheduler: the test drives advance() by hand
  return store;
}

describe('advance step cap', () => {
  it('leaves at most one FIXED_DT banked after a capped frame', () => {
    const store = playingAt4x();
    store.advance(0.25);
    expect(store.advance(0)).toBeLessThanOrEqual(1);
  });

  it('runs exactly MAX_STEPS_PER_ADVANCE steps for a 250 ms frame at 4x', () => {
    const store = playingAt4x();
    expect(store.advance(0.25)).toBe(MAX_STEPS_PER_ADVANCE);
  });
});
```

**Step 2, red (L376 deleted):**

```text
 FAIL  src/physics/__tests__/stepCap.test.ts > advance step cap > leaves at most one FIXED_DT banked after a capped frame
AssertionError: expected 8 to be less than or equal to 1
 ❯ src/physics/__tests__/stepCap.test.ts:14:30
      Tests  1 failed | 1 passed (2)
```

With both tests in the file, the second one passes here. With only the first, the count reads `1 failed (1)`.

`advance(0)` returns **8**, not 1. `advance(0.25)` banks 0.25 s, clamped to ≈ 0.1333 s (L366) and scaled by 4 (L367): ≈ 0.5333 s, which is 32 steps' worth. The cap runs 8 of them, leaving ≈ 0.4 s, and with no trim all of it stays banked. The next call adds nothing but still finds 24 steps' worth waiting, so the cap runs 8 more. The backlog drains over the next frames instead of being dropped: the "catch-up" the trim exists to prevent.

**Step 3, green (restored):** `Tests  2 passed (2)`. Exercise 1's probe gave `advance(0)` = 1 here, because the trim leaves exactly `FIXED_DT`. The test asserts `≤ 1` because that is the contract; "exactly 1" depends on the bank being at least `FIXED_DT` when the cap hit. At `timeScale: 1`, the same 250 ms frame leaves almost nothing banked, and `advance(0)` runs 0.

**Step 4, the cap removed (L370):**

```text
AssertionError: expected 32 to be 8 // Object.is equality
      Tests  1 failed | 1 passed (2)
```

Without the cap, one call runs all 32 steps' worth. The trim test passes in this case: `steps === MAX_STEPS_PER_ADVANCE` is never true at 32, but the loop already drained the bank to below one step. Each test guards one line, which is why you need both. The existing 74 tests stay green with either line broken.

</details>
