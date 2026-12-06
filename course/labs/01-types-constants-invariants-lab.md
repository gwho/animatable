# Lab 01: Types, Constants & Domain Invariants

> **Pinned commit:** [`d8e397b`](https://github.com/gwho/animatable/tree/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332). Line numbers below refer to it.
>
> **Before you start:** read the [tutorial](../tutorials/01-types-constants-invariants.md), then run `npm ci && npm test` and see every test pass.
>
> **Rule for every exercise:** nothing you change here gets committed. When you are done, run `git checkout -- src && git clean -n src`. Check the `-n` dry-run list, then delete any scratch test files it shows.

## Exercise 1: Trace prediction

**Predict first.** Write your four answers down before running anything:

```ts
getIceTorque(749, 1);        // (a)
getIceTorque(750, 1);        // (b)
getIceTorque(3800, 0.5);     // (c)
getIceTorque(Number.NaN, 1); // (d)
```

Use only [`powertrains.ts` L33–53](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/powertrains.ts#L33-L53) and [`math.ts` L24–28](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/math.ts#L24-L28).

**Then confirm.**

1. Create `src/physics/__tests__/lab01-scratch.test.ts`:

   ```ts
   import { expect, it } from 'vitest';
   import { getIceTorque } from '../index';

   it('lab 01 trace', () => {
     console.log([getIceTorque(749, 1), getIceTorque(750, 1), getIceTorque(3800, 0.5), getIceTorque(Number.NaN, 1)]);
     expect(true).toBe(true);
   });
   ```

2. Run it:

   ```sh
   npx vitest run src/physics/__tests__/lab01-scratch.test.ts
   ```

**Port check.** Open the [lesson](../lessons/0001-types-constants-invariants.html) and set the speed slider to 750, 775 and 3,800 RPM at 100 % throttle. Compare the lesson's ICE torque with `getIceTorque(rpm, 1)` from your scratch test. They must match to 0.1 Nm. If they don't, the lesson's hand port is wrong; please open an issue.

<details>
<summary>Answer key</summary>

The run prints `[ 0, 0, 180, 0 ]`.

- **(a) 0 Nm.** 749 < `ICE_STALL_RPM` (750), so the guard on L34 returns 0.
- **(b) 0 Nm.** 750 is *not* below 750, so the guard passes. But L35–36 returns `180 × smoothstep(750, 800, 750)`, and `smoothstep` at its lower edge is exactly 0. The Stall Boundary is a smooth catch, not a step up to 180 Nm.
- **(c) 180 Nm.** At the peak (3,800 RPM), L38–39 gives the full 360 Nm, and `getIceTorque` scales it by `clamp01(0.5)`.
- **(d) 0 Nm.** `!Number.isFinite(NaN)` takes the same guard as (a). A corrupt speed can never produce torque.

</details>

## Exercise 2: Sabotage bug hunt (for `/diagnosing-bugs`)

**Apply this diff locally. Do not commit it.**

```diff
--- a/src/physics/drivetrain.ts
+++ b/src/physics/drivetrain.ts
@@ -212,7 +212,7 @@
   if (input.clutchMode === 'locked-clutch') {
     state.clutchState = 'locked';
     state.engineRpm = coupledRpm;
-    if (coupledRpm < ICE_STALL_RPM) {
+    if (coupledRpm < ICE_IDLE_RPM) {
       // Road speed drags the crank below the combustion threshold.
       state.isStalled = true;
       state.engineTorqueNm = 0;
```

**Symptom, as a user would report it:**

> With *Locked clutch* selected, the ICE sometimes stalls while rolling slowly in 1st, at a speed where the engine should still be turning over (the tachometer would read 750–800 RPM). The EV is unaffected.

**Your task:**

1. Run `npm test`. Note the result. Is it what you expected?
2. Find the faulty line without reading this diff. Start from the symptom: where does `isStalled` become `true`?
3. **Write the test that should have caught it.** It must fail with the diff applied and pass without it. Keep it in your scratch file.

<details>
<summary>Answer key</summary>

1. **No test fails** (41 of 41 pass). The suite checks that `getIceTorque` is 0 below 750 RPM (`physics.test.ts` L40–48), and that a locked clutch at rest stalls (L104–132). Nothing pins the *locked-clutch stall threshold* itself to 750. That gap is the point of this exercise.
2. `drivetrain.ts` L215. The latch compares against the wrong constant. `ICE_IDLE_RPM` (800) is where torque reaches 180 Nm; `ICE_STALL_RPM` (750) is where combustion stops. That is the domain rule in `CLAUDE.md` and the glossary's Stall Boundary.
3. A regression test that fails with the sabotage (`expected true to be false`) and passes without it:

   ```ts
   import { expect, it } from 'vitest';
   import {
     ICE_FINAL_DRIVE, ICE_GEAR_RATIOS, WHEEL_RADIUS_M,
     createIceDrivetrainState, rpmToRadPerS, stepIceDrivetrain,
   } from '../index';

   it('a locked clutch at 775 rpm in 1st keeps the engine running', () => {
     const state = createIceDrivetrainState(); // starts in 1st gear
     const velocityMps = (rpmToRadPerS(775) * WHEEL_RADIUS_M) / (ICE_GEAR_RATIOS[0]! * ICE_FINAL_DRIVE);
     const wheelTorque = stepIceDrivetrain(state, {
       velocityMps, throttle: 1, gearMode: 'auto', clutchMode: 'locked-clutch', gearSelector: 'D', dt: 1 / 60,
     });
     expect(state.engineRpm).toBeCloseTo(775, 6);
     expect(state.isStalled).toBe(false);
     expect(wheelTorque).toBeGreaterThan(0);
   });
   ```

   Why 775 RPM: it sits strictly between the two constants, so it is the one speed band that tells them apart.

</details>

Revert with `git checkout -- src/physics/drivetrain.ts`.

## Exercise 3: Test-first edit (for `/tdd`)

**Goal.** Make `GearSelector` exhaustively checked.

Today [`selectorDirection`](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/drivetrain.ts#L55-L57) is a ternary chain:

```ts
return selector === 'D' ? 1 : selector === 'R' ? -1 : 0;
```

If someone adds `'S'` (sport) to the union, it silently maps to 0, which means no drive. You will add an `assertNever` helper so the compiler refuses to build until every variant is handled.

**Acceptance criteria:**

- `assertNever(value: never): never` is exported from `src/physics/math.ts`. It throws an `Error` whose message contains `Unhandled variant: <value>`.
- `selectorDirection` uses a `switch` over all four selectors, with `default: return assertNever(selector)`.
- `npm test` and `npm run typecheck` pass.
- Temporarily adding `| 'S'` to `GearSelector` (`types.ts` L9) makes `npm run typecheck` fail inside `selectorDirection`. Revert it afterwards.

**Red.** Write this test first, in your scratch file, and watch it fail. `assertNever` does not exist yet, so the call throws `TypeError: assertNever is not a function` rather than the expected message.

```ts
import { describe, expect, it } from 'vitest';
import { assertNever, selectorDirection } from '../index';

describe('assertNever', () => {
  it('throws, naming the unhandled variant', () => {
    expect(() => assertNever('S' as never)).toThrow(/Unhandled variant: S/);
  });
});

describe('selectorDirection', () => {
  it('maps D to +1, R to -1, and N and P to 0', () => {
    expect(selectorDirection('D')).toBe(1);
    expect(selectorDirection('R')).toBe(-1);
    expect(selectorDirection('N')).toBe(0);
    expect(selectorDirection('P')).toBe(0);
  });
});
```

The second test passes from the start. It is the safety net that keeps the refactor honest.

**Green.** Add `assertNever` to `math.ts` (about 4 lines), then rewrite `selectorDirection` as a `switch` (about 12 lines). Import `assertNever` in `drivetrain.ts`.

**Refactor.** Read your switch again. Do `N` and `P` share a `case`? Is the doc comment on `assertNever` one line that says *why* it exists?

<details>
<summary>Reference solution (17 changed lines in src/)</summary>

```ts
// src/physics/math.ts
/** Exhaustiveness guard: unreachable when every union member is handled. */
export function assertNever(value: never): never {
  throw new Error(`Unhandled variant: ${String(value)}`);
}
```

```ts
// src/physics/drivetrain.ts (also add assertNever to the './math' import)
export function selectorDirection(selector: GearSelector): -1 | 0 | 1 {
  switch (selector) {
    case 'D':
      return 1;
    case 'R':
      return -1;
    case 'N':
    case 'P':
      return 0;
    default:
      return assertNever(selector);
  }
}
```

With this in place, the whole physics suite stays green and `tsc` is clean. Adding `| 'S'` to `GearSelector` produces:

```text
src/physics/drivetrain.ts(65,26): error TS2345: Argument of type '"S"' is not assignable to parameter of type 'never'.
```

</details>

When you are done, revert everything as described at the top of this lab.
