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
