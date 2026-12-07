# Lab 02: Pure Physics Solvers & Zero-Speed Clamping

> **Pinned commit:** [`d8e397b`](https://github.com/gwho/animatable/tree/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332). Line numbers below refer to it.
>
> **Before you start:** read the [tutorial](../tutorials/02-pure-solvers-zero-speed.md), then run `npm ci && npm test` and see every test pass.
>
> **Start clean:** `git status --short src` must print nothing. If it lists anything, commit or stash it first, or do the lab in a disposable worktree (`git worktree add --detach ../lab02 HEAD`, then `npm ci` inside it). The cleanup below discards *every* uncommitted change under `src`, not just the lab's.
>
> **Rule for every exercise:** nothing you change here gets committed. When you are done, run `git checkout -- src && git clean -n src`. Check the `-n` dry-run list, then delete any scratch test files it shows.

## Exercise 1: Trace prediction

**Predict first.** A fresh ICE drivetrain gets two frames of input. Write down all five answers before running anything.

```ts
const state = createIceDrivetrainState(); // gear 1, engineRpm 800, isStalled false
const input = {
  velocityMps: 1 / 3.6,        // 1 km/h
  throttle: 1,
  gearMode: 'locked-4th',
  clutchMode: 'locked-clutch',
  gearSelector: 'D',
  dt: 1 / 60,
} as const;

const first = stepIceDrivetrain(state, input);
// (a) state.engineRpm   (b) first   (c) state.isStalled

const second = stepIceDrivetrain(state, { ...input, velocityMps: 20 });
// (d) state.engineRpm   (e) second
```

Use only [`drivetrain.ts` L59–72](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/drivetrain.ts#L59-L72) and [L100–243](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/drivetrain.ts#L100-L243), and the constants on L23–43.

**Then confirm.**

1. Create `src/physics/__tests__/lab02-scratch.test.ts`:

   ```ts
   import { expect, it } from 'vitest';
   import { createIceDrivetrainState, stepIceDrivetrain } from '../index';

   it('lab 02 trace', () => {
     const state = createIceDrivetrainState();
     const input = {
       velocityMps: 1 / 3.6, throttle: 1, gearMode: 'locked-4th', clutchMode: 'locked-clutch', gearSelector: 'D', dt: 1 / 60,
     } as const;
     const first = stepIceDrivetrain(state, input);
     console.log('first', { engineRpm: state.engineRpm, wheelTorque: first, isStalled: state.isStalled });
     const second = stepIceDrivetrain(state, { ...input, velocityMps: 20 });
     console.log('second', { engineRpm: state.engineRpm, wheelTorque: second, isStalled: state.isStalled });
     expect(true).toBe(true);
   });
   ```

2. Run it. Vitest hides the console output of passing tests by default, so `--silent=false` is needed to see the values:

   ```sh
   npx vitest run --silent=false src/physics/__tests__/lab02-scratch.test.ts
   ```

**Port check.** Open the [lesson](../lessons/0002-pure-solvers-zero-speed.html). At 100 % throttle, set the speed slider to 800, 3,800, 9,000 and 18,000 RPM, with Field Weakening on and then off. Compare the lesson's ICE and EV torque with `getIceTorque(rpm, 1)` and `getEvTorque(rpm, 1, fw)`. They must match to 0.1 Nm. If they don't, the lesson's hand port is wrong; please open an issue.

<details>
<summary>Answer key</summary>

The run prints:

```text
first { engineRpm: 37.71640578479811, wheelTorque: 0, isStalled: true }
second { engineRpm: 2715.5812165054645, wheelTorque: 0, isStalled: true }
```

- **(a) ≈ 37.72 RPM.** `locked-4th` forces gear 4 (L141–146). The overall ratio is `1.3 × 3.5 = 4.55` (L153–154). Wheel speed is `0.2778 / 0.32 = 0.868 rad/s`, and `0.868 × 4.55` rad/s is 37.72 RPM (L69–72). The locked clutch copies it to the crank (L214).
- **(b) 0 Nm.** 37.72 < 750, so L215–219 set the latch and return 0 before `getIceTorque` is ever called.
- **(c) `true`.** Set on L217.
- **(d) ≈ 2,715.6 RPM.** On the second frame, the stalled rung (L157–166) runs first. The locked clutch lets the wheels drag the crank: 20 m/s gives 2,715.6 RPM (L163–164).
- **(e) 0 Nm.** The same rung returns 0. Without the latch, 2,715.6 RPM at full throttle would have given about 1,227 Nm at the wheels. Nothing in `drivetrain.ts` ever sets `isStalled` back to `false`; the store does that on a clutch release (`simulationStore.ts` L299–306).

</details>

## Exercise 2: Sabotage bug hunt (for `/diagnosing-bugs`)

**Apply this diff locally. Do not commit it.**

```diff
--- a/src/physics/vehicleDynamics.ts
+++ b/src/physics/vehicleDynamics.ts
@@ -75,7 +75,7 @@
   } else {
     // Static: friction opposes the impending motion, never exceeding its limit.
     const appliedN = tractiveN + gradeN;
-    rollingN = -Math.sign(appliedN) * Math.min(Math.abs(appliedN), rollingLimitN);
+    rollingN = -Math.sign(appliedN) * rollingLimitN;
   }
 
   const netN = tractiveN + aeroN + gradeN + rollingN;
```

**Symptom, as a user would report it:**

> Both cars are at rest on a gentle uphill (1 % grade) with zero throttle, in Drive. They should sit still. Logging `ev.velocityMps` after every `store.step()` shows it flickering between 0 and a tiny *uphill* speed on alternate steps, and `distanceM` is no longer exactly 0. On flat ground with zero throttle, everything stays at exactly 0.

**Your task:**

1. Run `npm test`. Note which test fails and the value it reports.
2. Find the faulty line without reading this diff. Start from the symptom: the car is at rest, so which branch of the force calculation runs?
3. Explain why flat ground with zero throttle hides the bug.

<details>
<summary>Answer key</summary>

1. **One test fails** (73 of 74 pass): `vehicle dynamics edge cases > static friction cancels small forces at v = 0` ([`physics.test.ts` L182–186](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/__tests__/physics.test.ts#L182-L186)), with `AssertionError: expected -162.98800000000003 to be +0`. 10 Nm at the wheel is a 31.25 N push. Full-limit friction answers with −194.238 N, so the net force is −162.988 N: friction now pushes the car *backwards*.
2. `vehicleDynamics.ts` L78, the at-rest branch (L75–79). `signWithDeadband(v)` is 0, so the static rule runs. It must cancel the applied force *up to* its limit (`Math.min`), not always apply the full limit.
3. On flat ground with no throttle, the applied force is exactly 0, and `Math.sign(0)` is 0, so both versions give 0 N of friction. The bug only shows when something pushes gently. At a 1 % uphill, gravity pulls back with 161.8 N, the sabotaged friction pushes forwards with 194.2 N, and the 32.4 N surplus moves the car *uphill*. On the next step it is moving, kinetic friction and gravity stop it, and the integrator's clamp (L110–112) sets `v = 0`. Then it repeats. Measured through the store at 1 % grade, the EV's speed alternates 0.0003 m/s and 0 on every other step; the unsabotaged code holds exactly 0.

</details>

Revert with `git checkout -- src/physics/vehicleDynamics.ts`.

## Exercise 3: Test-first edit (for `/tdd`)

**Goal.** Add an `evPowerKw(rpm, fieldWeakening)` helper that returns the EV's full-load shaft power in kW, so the constant-power region of Field Weakening can be tested and plotted directly.

**Acceptance criteria:**

- `evPowerKw(rpm: number, fieldWeakening: boolean): number` is exported from `src/physics/curves.ts`, and so from `src/physics/index.ts`.
- It returns 0 kW at 0 RPM.
- At base speed (4,500 RPM) it returns `EV_BASE_POWER_W / 1000`, about 188.5 kW, with or without Field Weakening.
- At 18,000 RPM it returns about 188.5 kW with Field Weakening and 0 kW without it.
- It reuses `getEvFullLoadTorque` and `shaftPowerKw`; it does not copy their formulas.
- `npm test` and `npm run typecheck` pass. The whole edit stays within 10–25 lines.

**Red.** Write these tests first, in your scratch file, and run them. The first failing test is **`evPowerKw > is 0 kW at standstill`**. It fails with `TypeError: evPowerKw is not a function`, because `evPowerKw` does not exist yet. (Vitest does not type-check, so the missing export shows up at run time as `undefined`.)

```ts
import { describe, expect, it } from 'vitest';
import { EV_BASE_POWER_W, evPowerKw } from '../index';

describe('evPowerKw', () => {
  it('is 0 kW at standstill', () => {
    expect(evPowerKw(0, true)).toBe(0);
  });

  it('delivers the base power at base speed', () => {
    expect(evPowerKw(4_500, true)).toBeCloseTo(EV_BASE_POWER_W / 1000, 6);
  });

  it('holds base power at 18,000 rpm only with Field Weakening', () => {
    expect(evPowerKw(18_000, true)).toBeCloseTo(EV_BASE_POWER_W / 1000, 6);
    expect(evPowerKw(18_000, false)).toBe(0);
  });
});
```

```sh
npx vitest run src/physics/__tests__/lab02-scratch.test.ts
```

All three tests fail at first, each with the same `TypeError`.

**Green.** Add the function to `curves.ts`. It needs no new imports: `shaftPowerKw` is defined in the same file, and `getEvFullLoadTorque` is already imported (L14).

**Refactor.** Does the doc comment say *why* the helper exists, not just what it returns? Is the 18,000 RPM case right at the edge? `getEvFullLoadTorque` only returns 0 *above* `EV_MAX_RPM` (L82), so 18,000 itself is still in the constant-power region.

<details>
<summary>Reference solution (5 lines in src/, 22 lines with the tests)</summary>

```ts
// src/physics/curves.ts (append)

/** EV full-load shaft power (kW) at a motor speed: the constant-power region made visible. */
export function evPowerKw(rpm: number, fieldWeakening: boolean): number {
  return shaftPowerKw(getEvFullLoadTorque(rpm, fieldWeakening), rpm);
}
```

With this in place, the three tests pass, the whole suite stays green (77 tests including your scratch file), and `tsc` is clean.

</details>

When you are done, revert everything as described at the top of this lab.
