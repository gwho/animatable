# Lab 06: React Composition, Lifecycle Cleanup & Scenario Presets

> **Pinned commit:** [`d8e397b`](https://github.com/gwho/animatable/tree/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332). Line numbers below refer to it.
>
> **Before you start:** read the [tutorial](../tutorials/06-composition-lifecycle-scenarios.md), then run `npm ci && npm test` and see every test pass.
>
> **Start clean:** `git status --short src` must print nothing. If it lists anything, commit or stash it first, or do the lab in a disposable worktree (`git worktree add --detach ../lab06 HEAD`, then `npm ci` inside it). The cleanup below discards *every* uncommitted change under `src`, not just the lab's.
>
> **Rule for every exercise:** nothing you change here gets committed. When you are done, run `git checkout -- src && git clean -n src`. Check the `-n` dry-run list, then delete any scratch test files it shows.

## Exercise 1: Trace prediction

**The setup.** Follow one module, Module 2 (`'drivetrain'`), through [`isModuleAnimating`, `moduleActivity.tsx` L12–15](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/shared/moduleActivity.tsx#L12-L15). The view is one of three:

- **its own view,** `'drivetrain'`
- **another module's view,** `'reverse'`
- **the overview,** `'overview'`

and `inViewport` is either true or false. That is six rows.

**Predict first.** Copy this table and fill in the last column before you read any further.

| Row | `view` | `inViewport` | `isModuleAnimating(view, 'drivetrain', inViewport)` |
| --- | --- | --- | --- |
| 1 | `'drivetrain'` | true | ? |
| 2 | `'drivetrain'` | false | ? |
| 3 | `'reverse'` | true | ? |
| 4 | `'reverse'` | false | ? |
| 5 | `'overview'` | true | ? |
| 6 | `'overview'` | false | ? |

Then answer two questions about the running app, using [`App.tsx` L126–152](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/App.tsx#L126-L152) and [`ModuleFrame`, `moduleActivity.tsx` L25–51](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/shared/moduleActivity.tsx#L25-L51):

- (a) Which rows can never happen in the app, because no Module 2 is mounted to ask?
- (b) In a single view, what is `inViewport` in practice, and does it matter?

**Then confirm.**

1. Create `src/components/shared/__tests__/lab06-scratch.test.ts`:

   ```ts
   import { it } from 'vitest';
   import type { ViewId } from '../../../physics';
   import { isModuleAnimating } from '../moduleActivity';

   it('lab 06 trace', () => {
     const views: ViewId[] = ['drivetrain', 'reverse', 'overview'];
     for (const view of views) {
       for (const inViewport of [true, false]) {
         console.log(`view=${view} inViewport=${inViewport} -> ${isModuleAnimating(view, 'drivetrain', inViewport)}`);
       }
     }
   });
   ```

2. Run it with the log shown. Vitest hides `console.log` from passing tests unless you ask:

   ```sh
   npx vitest run src/components/shared/__tests__/lab06-scratch.test.ts --silent=false
   ```

3. Compare the six printed lines with your table, then open the answers.

<details>
<summary>Answers</summary>

The run prints:

```text
view=drivetrain inViewport=true -> true
view=drivetrain inViewport=false -> true
view=reverse inViewport=true -> false
view=reverse inViewport=false -> false
view=overview inViewport=true -> true
view=overview inViewport=false -> false
```

**Rows 1–2: true, true.** In a module's own view, `view === module` decides (L14), and `inViewport` is never read.

**Rows 3–4: false, false.** Another module's view: `view === module` is false (L14).

**Rows 5–6: true, false.** In the overview, the function returns `inViewport` itself (L13). Only here does scrolling matter.

**(a) Rows 3 and 4.** In a single view, `App.tsx` renders only the selected module ([L143–150](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/App.tsx#L143-L150)), so when the view is `'reverse'` there is no Module 2 and no `ModuleFrame` for it. The function still answers false for those rows. That keeps it correct on its own, without relying on how App happens to compose it.

**(b) Always false, and it does not matter.** `inViewport` starts false ([L27](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/shared/moduleActivity.tsx#L27)), and in a single view the effect returns before it creates an observer ([L30](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/shared/moduleActivity.tsx#L30)). So in practice the app only ever hits row 2, never row 1, and the result is true either way. Every switch between views mounts a fresh `ModuleFrame` (tutorial §1), so a frame never carries an `inViewport` from the overview into a single view.

</details>

## Exercise 2: Sabotage bug hunt

Someone "simplified" the overview rule so that every overview module animates. Your job is to predict what breaks, see it fail, and find the line responsible from the symptom.

**Step 1: baseline.** With clean code, run the gating tests ([`moduleActivity.test.ts` L1–23](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/shared/__tests__/moduleActivity.test.ts#L1-L23)):

```sh
npx vitest run src/components/shared/__tests__/moduleActivity.test.ts
```

It passes: `Tests  2 passed (2)`.

**Step 2: apply the sabotage.** Edit L13 by hand, or save the diff to a file outside the repository and run `git apply <file>`:

```diff
--- a/src/components/shared/moduleActivity.tsx
+++ b/src/components/shared/moduleActivity.tsx
@@ -10,7 +10,7 @@ import { createContext, useContext, useEffect, useRef, useState, type ReactNode
 import type { ModuleId, ViewId } from '../../physics';
 
 export function isModuleAnimating(view: ViewId, module: ModuleId, inViewport: boolean): boolean {
-  if (view === 'overview') return inViewport;
+  if (view === 'overview') return true;
   return view === module;
 }
 
```

**Step 3: predict before you run.** Write down:

- (a) Which of the two tests fails, and on which assertion?
- (b) Does `npm run typecheck` notice? Does `npm run lint`? If they do, what is the quickest way to quiet them, and does that fix the bug?
- (c) In the running app, what changes on screen?

**Step 4: run the same command again.** It now fails. Read the assertion and its line before you open the answers.

**User-visible symptom.** Nothing looks wrong. Every module still draws correctly, and the one you are looking at still moves. The damage is work nobody sees. In one headless-Chromium run at 1280 × 800, in the overview scrolled to the top with the simulation paused, every module's `data-animating` read `true`, and a wrapped `window.requestAnimationFrame` counted **300** requests a second, against **120** with the clean code. Module 1 runs two loops and Modules 2–4 one each: five loops at 60 Hz, where only Module 1's two should run.

**Diagnostic question.** The symptom is "too many loops in the overview, and only in the overview". Which values does the overview add to the decision that a single view does not use, and which line ignores them now?

**Step 5: see the symptom yourself (optional).** With the sabotage still applied, run `npm run dev`, open the overview at the top of the page, and paste this into the browser console:

```js
const raf = window.requestAnimationFrame; let n = 0;
window.requestAnimationFrame = (cb) => { n += 1; return raf.call(window, cb); };
setTimeout(() => { window.requestAnimationFrame = raf; console.log(n, 'requests/s'); }, 1000);
```

Then check `data-animating` on the four `[data-module]` elements in the element inspector.

**Step 6: restore and rerun.**

```sh
git checkout -- src/components/shared/moduleActivity.tsx
npx vitest run src/components/shared/__tests__/moduleActivity.test.ts
```

The tests pass again: `Tests  2 passed (2)`.

<details>
<summary>Answers</summary>

**The failure:**

```text
 FAIL  src/components/shared/__tests__/moduleActivity.test.ts > module animation gating > overview: a module animates only while it is in the viewport
AssertionError: expected true to be false // Object.is equality

- Expected
+ Received

- false
+ true

 ❯ src/components/shared/__tests__/moduleActivity.test.ts:20:55
```

The file ends with `Tests  1 failed | 1 passed (2)`. The full suite (`npx vitest run`) shows `Tests  1 failed | 73 passed (74)`: no other test notices.

**(a) `overview: a module animates only while it is in the viewport`, at L20.** Its first assertion, `isModuleAnimating('overview', m, true)` is true at L19, still passes: that row did not change. The second, `isModuleAnimating('overview', m, false)` should be false at L20, fails on the first module it tries. The single-view test passes, because L14 is untouched.

**(b) Both notice, but neither knows why it matters.** `inViewport` is now never read, so both report an unused parameter:

```text
src/components/shared/moduleActivity.tsx(12,67): error TS6133: 'inViewport' is declared but its value is never read.
src/components/shared/moduleActivity.tsx:12:67: warning eslint(no-unused-vars): Parameter 'inViewport' is declared but never used. Unused parameters should start with a '_'. help: Consider removing this parameter.
```

`npm run lint` runs with `--deny-warnings`, so both exit non-zero. But the lint message itself suggests the quick way out: rename the parameter to `_inViewport`. That quiets the compiler and the linter, and the bug is still there. Only the test knows what the function is *for*: rename the parameter and rerun it, and it still fails at L20.

**(c) Nothing visible.** Off-screen modules draw frames nobody sees. That is why this test matters: it is the only check that knows the rule behind CLAUDE.md invariant 5, "All `requestAnimationFrame` loops must pause or cancel immediately when their module tab is inactive".

**The answer to the diagnostic question.** The overview adds the `inViewport` value, fed by each `ModuleFrame`'s `IntersectionObserver` ([L36–41](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/shared/moduleActivity.tsx#L36-L41)). The observers still run and still update each frame's `inViewport` state. But L13 now ignores that value, so every frame publishes `true` through the context ([L45](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/shared/moduleActivity.tsx#L45)) and every module's `useAnimationFrame` keeps its loop. The bug is in the one line that turns the observer's answer into a decision.

</details>

## Exercise 3: Test-first edit, Scenario E

Add a fifth guided scenario, **E: reverse on a 12% hill**. It sets up a hill launch in Drive on Module 4, plays the simulation, and moves the selector to Reverse after `REVERSE_DELAY_MS`, the same delay Scenario D uses. Like A–D, it is built only from the store's commands and the runner's `later`, so fake timers can test it.

This is TDD in the strict sense: the behaviour does not exist yet, so the first test must fail against the current code.

**Acceptance criteria:**

- `ScenarioId` ([`scenarios.ts` L9](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/scenarios.ts#L9)) gains `'E'`, and `run('E')` has its own `case`.
- Right after `run('E')`: `gradePercent` is 12, the selector is `D`, the active module is `'reverse'`, and the simulation is playing. It starts from a reset store, like A and B.
- The selector is still `D` 1 ms before `REVERSE_DELAY_MS`, and `R` at `REVERSE_DELAY_MS`.
- The delayed step goes through `later`, so starting another scenario cancels it.
- 10–25 lines in all, test included. Adding E to the toolbar's `SCENARIOS` list is optional.

**The first test** goes at the end of the `guided scenarios` block in [`src/app/__tests__/scenarios.test.ts`](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/__tests__/scenarios.test.ts#L23-L96). That block already switches to fake timers before each test, and its `setup()` ([L13–21](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/__tests__/scenarios.test.ts#L13-L21)) gives you a store, a `uiPrefs` store and a runner. Its name is `E: reverse on a 12% hill — D, then R after REVERSE_DELAY_MS, on Module 4`. Start it from the selector at `R`, so the test proves the scenario sets `D` itself. `REVERSE_DELAY_MS` is already imported (L5).

**Step 1: write the test and see it fail.**

```sh
npx vitest run src/app/__tests__/scenarios.test.ts -t "E: reverse on a 12% hill"
```

Before you run it, predict: Vitest does not typecheck, so what does `run('E')` do at runtime, and which assertion fails first? Then run `npm run typecheck` too.

**Step 2: make it pass.** Add `'E'` to `ScenarioId` and a `case 'E':` to the `switch` in `run` (L79–133). Rerun the same command, then `npm run typecheck`.

**Step 3 (stretch): prove the cancellation.** Add `E: starting another scenario cancels its pending shift to R`: run E, then A, advance the fake clock by 10,000 ms, and expect the selector to be `D`. It passes at once against your Step 2 code, so it is a characterization test. To see it go red, change your `later(REVERSE_DELAY_MS, …)` to `timers.setTimeout(…, REVERSE_DELAY_MS)` and run it again.

**Clean up:** run `git checkout -- src` (see the rule at the top).

<details>
<summary>Answers</summary>

**The test, 14 lines:**

```ts
  it('E: reverse on a 12% hill — D, then R after REVERSE_DELAY_MS, on Module 4', () => {
    const { store, runner } = setup();
    store.setGearSelector('R');
    runner.run('E');
    const s = store.getMutableState();
    expect(s.controls).toMatchObject({ gradePercent: 12, gearSelector: 'D' });
    expect(s.activeModule).toBe('reverse');
    expect(s.isPlaying).toBe(true);
    vi.advanceTimersByTime(REVERSE_DELAY_MS - 1);
    expect(s.controls.gearSelector).toBe('D');
    vi.advanceTimersByTime(1);
    expect(s.controls.gearSelector).toBe('R');
  });
```

**Step 1, red:**

```text
 FAIL  src/app/__tests__/scenarios.test.ts > guided scenarios > E: reverse on a 12% hill — D, then R after REVERSE_DELAY_MS, on Module 4
AssertionError: expected { Object (throttle, gradePercent, ...) } to match object { gradePercent: 12, gearSelector: 'D' }
(5 matching properties omitted from actual)

- Expected
+ Received

  {
-   "gearSelector": "D",
-   "gradePercent": 12,
+   "gearSelector": "R",
+   "gradePercent": 0,
  }

 ❯ src/app/__tests__/scenarios.test.ts:101:24
      Tests  1 failed | 6 skipped (7)
```

At runtime `run('E')` cancels nothing, then falls through a `switch` with no matching `case`, so it does nothing at all: the store keeps the `R` the test set and the default grade of 0. The type checker sees the problem first:

```text
src/app/__tests__/scenarios.test.ts(99,16): error TS2345: Argument of type '"E"' is not assignable to parameter of type 'ScenarioId'.
```

The `switch` has no `default` branch and `run` returns `void`, so nothing forces a new `ScenarioId` member to get a `case`. Slice 01's lab adds an `assertNever` helper that would.

**Step 2, green.** One solution, 9 changed lines in `scenarios.ts`:

```diff
-export type ScenarioId = 'A' | 'B' | 'C' | 'D';
+export type ScenarioId = 'A' | 'B' | 'C' | 'D' | 'E';
```

```ts
        case 'E':
          store.pause();
          store.reset();
          store.setControls({ throttle: 0.6, gradePercent: 12, gearSelector: 'D', iceGearMode: 'auto', iceClutchMode: 'auto-slip', timeScale: 1 });
          store.setActiveModule('reverse');
          store.play();
          later(REVERSE_DELAY_MS, () => store.setGearSelector('R'));
          break;
```

The filtered run reads `Tests  1 passed | 6 skipped (7)`, and `npm run typecheck` and `npm run lint` exit 0. `pause()` before `reset()` follows A and B. `play()` returns at once if the simulation is already playing ([`simulationStore.ts` L328–337](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L328-L337)), so the pause is what makes the closing `play()` a real restart: `pause()` cancels the pending frame and forgets the last timestamp ([L321–325](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L321-L325)), and `play()` empties the bank and requests a fresh frame.

**Step 3.** With `later`, the stretch test passes: `run('A')` calls `cancel()` first, which clears E's recorded handle. With `timers.setTimeout(…)` called directly, the handle never reaches `pending`, so `cancel()` cannot clear it:

```text
 FAIL  src/app/__tests__/scenarios.test.ts > guided scenarios > E: starting another scenario cancels its pending shift to R
AssertionError: expected 'R' to be 'D' // Object.is equality
```

Both versions pass the first test. Only the cancellation test tells them apart, which is the same lesson as the existing `starting another scenario cancels the previous one's pending steps` ([L87–95](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/app/__tests__/scenarios.test.ts#L87-L95)).

</details>
