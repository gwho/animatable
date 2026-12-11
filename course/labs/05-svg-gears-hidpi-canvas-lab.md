# Lab 05: Rendering Primitives: SVG Gears vs. HiDPI Canvas

> **Pinned commit:** [`d8e397b`](https://github.com/gwho/animatable/tree/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332). Line numbers below refer to it.
>
> **Before you start:** read the [tutorial](../tutorials/05-svg-gears-hidpi-canvas.md), then run `npm ci && npm test` and see every test pass.
>
> **Start clean:** `git status --short src` must print nothing. If it lists anything, commit or stash it first, or do the lab in a disposable worktree (`git worktree add --detach ../lab05 HEAD`, then `npm ci` inside it). The cleanup below discards *every* uncommitted change under `src`, not just the lab's.
>
> **Rule for every exercise:** nothing you change here gets committed. When you are done, run `git checkout -- src && git clean -n src`. Check the `-n` dry-run list, then delete any scratch files it shows.

## Exercise 1: Trace prediction

**The setup.** Module 2's EV panel draws the motor and a two-stage reduction. Its frame renderer derives the intermediate gear's angle from the motor's ([`TorqueFlow.tsx` L142–149](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/TorqueFlow.tsx#L142-L149)):

```ts
const inter = meshedAngle(motor, s1.driver, s1.driven, 0);
```

The first stage is a 13-tooth pinion driving a 39-tooth wheel ([`gearGeometry.ts` L31–35](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/gearGeometry.ts#L31-L35)), and the wheel sits straight to the right of the pinion, so the contact angle is 0. Take one frame where the motor's display angle is a quarter turn: `meshedAngle(π/2, 13, 39, 0)`.

**Predict first.** Write all of these down before you read any further. You need only [`meshedAngle`, L62–72](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/gearGeometry.ts#L62-L72), [`toDeg`, L93–96](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/gearGeometry.ts#L93-L96) and the phase test's two formulas ([`gearGeometry.test.ts` L39–40](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/__tests__/gearGeometry.test.ts#L39-L40)).

- (a) The wheel's angle in radians, to five decimals, as a multiple of π first, and the `rotate(…)` string the renderer writes.
- (b) Where the contact point falls within one tooth pitch of each gear (the test's `phase1` and `phase2`, 0 at a tooth centre), and their sum's fractional part.
- (c) The motor turns one more pinion tooth, to `π/2 + 2π/13`. The wheel's new `rotate(…)` string, and how far it moved.
- (d) The same frame as (a), but with only `+ Math.PI` as the offset, without `- Math.PI / drivenTeeth`. The angle, its `rotate(…)` string and the phase sum.

**Then confirm.**

1. Create `src/components/modules/drivetrain/__tests__/lab05-scratch.test.ts`:

   ```ts
   import { it } from 'vitest';
   import { meshedAngle, toDeg } from '../gearGeometry';

   const frac = (x: number) => x - Math.floor(x);
   const pitch = (n: number) => (2 * Math.PI) / n;

   it('lab 05 trace', () => {
     const show = (label: string, theta1: number, theta2: number) => {
       const phase1 = frac((0 - theta1) / pitch(13));
       const phase2 = frac((0 + Math.PI - theta2) / pitch(39));
       console.log(label, theta2.toFixed(5), `rotate(${toDeg(theta2)})`,
         `phase1=${phase1.toFixed(3)} phase2=${phase2.toFixed(3)} sum=${frac(phase1 + phase2 + 1e-12).toFixed(3)}`);
     };
     const a = Math.PI / 2;
     show('(a)', a, meshedAngle(a, 13, 39, 0));
     show('(c)', a + pitch(13), meshedAngle(a + pitch(13), 13, 39, 0));
     show('(d)', a, -(a - 0) * (13 / 39) + 0 + Math.PI); // the offset without - π/N₂
   });
   ```

2. Run it with the log shown. Vitest hides `console.log` from passing tests unless you ask:

   ```sh
   npx vitest run src/components/modules/drivetrain/__tests__/lab05-scratch.test.ts --silent=false
   ```

3. Compare the three printed lines with your predictions, then open the answers.

<details>
<summary>Answers</summary>

The run prints:

```text
(a) 2.53744 rotate(145.38) phase1=0.750 phase2=0.750 sum=0.500
(c) 2.37633 rotate(136.15) phase1=0.750 phase2=0.750 sum=0.500
(d) 2.61799 rotate(150.00) phase1=0.750 phase2=0.250 sum=0.000
```

**(a) π(1 − 1/6 − 1/39) ≈ 2.53744 rad, `rotate(145.38)`.** The ratio term is `−(π/2)·(13/39) = −π/6`. The offset adds `π − π/39`. In degrees that is 180 − 30 − 4.615… = 145.385…, and `toDeg` rounds it to two decimals.

**(b) 0.75 and 0.75; the fractional part of 1.5 is 0.5.**

- **The pinion:** `frac(−(π/2) / (2π/13)) = frac(−3.25) = 0.75`. The contact point is three quarters of a pitch past a tooth centre, which is a quarter pitch before the next one.
- **The wheel:** `frac((π − 2.53744) / (2π/39)) = frac(3.75) = 0.75`.
- **Neither gear has a tooth centre on the line of centres here.** The test does not need one to: it needs the two positions to add up to half a pitch. In this pose the pinion's tooth flank meets the wheel's opposite flank, and as they turn one pitch further, the pinion's tooth centre passes the wheel's gap centre. Section 3 of the tutorial showed the special pose, phases 0 and 0.5.

**(c) `rotate(136.15)`, 9.23° counter-clockwise.** One pinion tooth is `2π/13`. The ratio term scales it by 13/39 and flips its sign: `−2π/39`, exactly one wheel tooth (360°/39 ≈ 9.23°). Both phases are unchanged, because both gears moved by exactly one of their own pitches.

**(d) π(1 − 1/6) ≈ 2.61799 rad, `rotate(150.00)`, phase sum 0.** The wheel is drawn 4.615° (`π/39`, half a wheel pitch) further on. Its phase moves from 0.75 to 0.25, and the sum becomes a whole number. The contact point is not at a tooth centre in this pose, but the error is a constant half pitch: whenever a pinion tooth centre reaches the contact point, a wheel tooth centre meets it there, so the teeth clash instead of interleaving. The sum does not depend on the motor angle, because the ratio term moves both phases by the same amount in opposite directions.

</details>

## Exercise 2: Sabotage bug hunt

Someone "simplified" `meshedAngle`: "the driven gear faces the driver, so the offset is a half turn". Your job is to predict what breaks, see it fail, and find the smallest observation that explains the failure.

**Step 1: baseline.** With clean code, run the two test files that pin gear meshing:

```sh
npx vitest run src/components/modules/drivetrain/__tests__/gearGeometry.test.ts src/components/modules/reverse/__tests__/reverseModel.test.ts
```

It passes: `Tests  18 passed (18)`.

**Step 2: apply the sabotage.** Change one line of [`meshedAngle`, L70–72](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/gearGeometry.ts#L70-L72). Edit L71 by hand, or save the diff to a file outside the repository and run `git apply <file>`:

```diff
--- a/src/components/modules/drivetrain/gearGeometry.ts
+++ b/src/components/modules/drivetrain/gearGeometry.ts
@@ -68,5 +68,5 @@ export function moduleForCentreDistance(centreDistance: number, pair: GearPair):
  * tooth sits on the line of centres, so teeth interleave and never clip.
  */
 export function meshedAngle(driverAngle: number, driverTeeth: number, drivenTeeth: number, contactAngle = 0): number {
-  return -(driverAngle - contactAngle) * (driverTeeth / drivenTeeth) + contactAngle + Math.PI - Math.PI / drivenTeeth;
+  return -(driverAngle - contactAngle) * (driverTeeth / drivenTeeth) + contactAngle + Math.PI;
 }
```

**Step 3: predict before you run.** Write down:

- (a) Which of `gearGeometry.test.ts`'s 5 tests fail? The file has a ratio test, a speed test (L20–32) and three phase cases from one `it.each` (L34–45).
- (b) Does `reverseModel.test.ts` notice? The reverse model snaps the idler to the nearest whole tooth pitch when it engages (L209–214). Can that snap absorb the change?
- (c) How many of the 74 tests in the whole suite fail?

**Step 4: run the same command again.** It now fails. Read which tests fail, and which pass, before you open the answers.

**User-visible symptom.** Every gear still turns at the right speed and in the right direction, so a glance at a running module shows nothing wrong. Look at the line of centres: in every meshing pair in Modules 2 and 4, whenever a driver tooth reaches it, a driven tooth is there instead of a gap, and the two outlines overlap. For first gear, the tutorial's §1 measured the overlap along the line of centres at about 11.7 units, two whole modules.

**Diagnostic question.** The speed test calls the sabotaged function too. Why does it still pass, and what does that tell you about which part of `meshedAngle` is wrong?

**Find the smallest observation.** Print the phase sum for two pairs at three motor angles. Create `src/components/modules/drivetrain/__tests__/lab05-diagnose.test.ts`:

```ts
import { it } from 'vitest';
import { meshedAngle } from '../gearGeometry';

const frac = (x: number) => x - Math.floor(x);

it('lab 05 diagnose', () => {
  for (const [n1, n2] of [[10, 38], [13, 39]]) {
    const row = [0, 0.5, 2].map((theta1) => {
      const theta2 = meshedAngle(theta1, n1, n2, 0);
      const sum = frac(-theta1 / ((2 * Math.PI) / n1)) + frac((Math.PI - theta2) / ((2 * Math.PI) / n2));
      return frac(sum + 1e-12).toFixed(3);
    });
    console.log(`${n1}->${n2} phase sums:`, row.join(' '));
  }
});
```

```sh
npx vitest run src/components/modules/drivetrain/__tests__/lab05-diagnose.test.ts --silent=false
```

Run it with the sabotage, then without it.

**Step 5: restore and rerun.**

```sh
git checkout -- src/components/modules/drivetrain/gearGeometry.ts
npx vitest run src/components/modules/drivetrain/__tests__/gearGeometry.test.ts src/components/modules/reverse/__tests__/reverseModel.test.ts
```

The tests pass again: `Tests  18 passed (18)`. Delete `lab05-diagnose.test.ts` when you are done.

<details>
<summary>Answers</summary>

**The failure**, abridged to its assertion lines:

```text
 ❯ src/components/modules/reverse/__tests__/reverseModel.test.ts (13 tests | 1 failed)
     × holds exact tooth-into-gap mesh at both idler contacts while in reverse
 ❯ src/components/modules/drivetrain/__tests__/gearGeometry.test.ts (5 tests | 3 failed)
     × keeps a driver tooth facing a driven gap on the line of centres (contact 0)
     × keeps a driver tooth facing a driven gap on the line of centres (contact 1.5707963267948966)
     × keeps a driver tooth facing a driven gap on the line of centres (contact 2.1)

AssertionError: expected 1e-12 to be close to 0.5, received difference is 0.499999999999, but expected 5e-10
 ❯ src/components/modules/drivetrain/__tests__/gearGeometry.test.ts:42:47
AssertionError: expected 1.0000036354540498e-9 to be close to 0.5, received difference is 0.49999999899999636, but expected 5e-7
 ❯ src/components/modules/reverse/__tests__/reverseModel.test.ts:104:43

      Tests  4 failed | 14 passed (18)
```

**(a) The three phase cases.** The ratio test never calls `meshedAngle`. The speed test does, and passes; see the diagnostic answer.

**(b) Yes, one test: `holds exact tooth-into-gap mesh at both idler contacts while in reverse`.** The snap moves a gear by whole pitches only, and a whole pitch changes the phase sum by a whole number. The sabotage is off by half a pitch, so no snap can absorb it. Every mesh the model derives, the idler's and the reverse ring's, is tooth on tooth.

**(c) 4 of 74.** With no scratch test files present, `npx vitest run` ends with `Tests  4 failed | 70 passed (74)`. No other test calls `meshedAngle`.

**The smallest observation.**

```text
with the sabotage:  10->38 phase sums: 0.000 0.000 0.000
                    13->39 phase sums: 0.000 0.000 0.000
without it:         10->38 phase sums: 0.500 0.500 0.500
                    13->39 phase sums: 0.500 0.500 0.500
```

The error is the same at every angle and for every pair: exactly half a pitch. An error that does not grow with the driver angle is not in the ratio term, which multiplies the angle. It is in the constant term, and the only part of the constant that depends on the pair is `π/N₂`.

**The answer to the diagnostic question.** The speed test measures a *difference*: `meshedAngle(0.37, …) − meshedAngle(0, …)` (L27). Any constant offset, right or wrong, cancels in that subtraction. So the speed test pins the ratio term and is blind to the offset, and the phase test is the only one that pins it. A change that keeps the speed test green and turns the phase test red is a change to the constant.

</details>

## Exercise 3: Test-first edit, a `fitCanvasToDpr` helper

`MotorCrossSection` and `InverterScope` each carry the same five lines that size a canvas for a ratio ([`MotorCrossSection.tsx` L275–279](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/magneticField/MotorCrossSection.tsx#L275-L279), [`InverterScope.tsx` L116–120](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/reverse/InverterScope.tsx#L116-L120)), and no test covers either copy: both run inside a React effect, against a real canvas. In this exercise you extract them, test first, into a pure function that a fake canvas can test in Node.

**Acceptance criteria:**

- A new file `src/components/shared/fitCanvasToDpr.ts` exports `fitCanvasToDpr(canvas: HTMLCanvasElement, cssW: number, cssH: number, dpr: number): void`.
- It sets the canvas's CSS size to `cssW` × `cssH` px, its backing store to each size × `dpr`, rounded, and its 2D transform to `setTransform(dpr, 0, 0, dpr, 0, 0)`.
- A new test file `src/components/shared/__tests__/fitCanvasToDpr.test.ts` tests it with a fake canvas whose `width` setter, like a real canvas's, resets the transform to the identity.
- `npm test` and `npm run typecheck` pass. The whole edit stays within 10–25 lines.

**The first test** is named `fitCanvasToDpr sizes the backing store to the CSS size times the ratio`, a top-level `it` with no `describe`.

**Step 1: write the first test and see it fail.** The fake needs only what the helper touches. Create the test file with this fake and the first test:

```ts
import { expect, it } from 'vitest';
import { fitCanvasToDpr } from '../fitCanvasToDpr';

function fakeCanvas() {
  const ctx = { matrix: [1, 0, 0, 1, 0, 0], setTransform: (...m: number[]) => { ctx.matrix = m; } };
  let w = 300; // like a real canvas, assigning width resets the transform
  const canvas = { height: 150, style: { width: '', height: '' }, getContext: () => ctx,
    get width() { return w; }, set width(v: number) { w = v; ctx.matrix = [1, 0, 0, 1, 0, 0]; } };
  return { canvas: canvas as unknown as HTMLCanvasElement, ctx };
}
```

Make the first test fit a 560 × 210 CSS px canvas at ratio 1.5, then check its `width`, `height`, `style.width` and `style.height`. Then:

```sh
npx vitest run src/components/shared/__tests__/fitCanvasToDpr.test.ts
```

Before you run it, predict the four values you expect, and how the run fails right now.

**Step 2: make it pass with the sizes only.** Write the helper so it sets the CSS size and the backing store, and nothing else. (`Object.assign(canvas.style, { … })` sets both CSS sizes in one line.) Run the same command.

**Step 3: the second test, red.** Add `fitCanvasToDpr sets the transform after the resize, so drawing stays in CSS pixels`: fit a 300 × 150 canvas at ratio 2 and check the fake's `matrix`. Run it against the Step 2 helper. Then try the transform line *before* the sizing lines, and run it again.

**Step 4: green.** Move the transform line after the resize and run the file once more, then the whole suite.

**Stretch (optional).** Replace the five lines in each component with one call, `fitCanvasToDpr(canvas, css, css, dpr)` and `fitCanvasToDpr(canvas, w, SCOPE_HEIGHT, dpr)`, then run `npm run verify`. Keep each component's early return and its redraw: they decide *when* to fit, and the helper only does the fit.

**Clean up:** run `git checkout -- src`, then delete both new files (see the rule at the top).

<details>
<summary>Answers</summary>

**A solution, 25 lines: 6 in `src/` and 19 of tests.** The helper:

```ts
export function fitCanvasToDpr(canvas: HTMLCanvasElement, cssW: number, cssH: number, dpr: number): void {
  Object.assign(canvas.style, { width: `${cssW}px`, height: `${cssH}px` });
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  canvas.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0);
}
```

The two tests, after the fake:

```ts
it('fitCanvasToDpr sizes the backing store to the CSS size times the ratio', () => {
  const { canvas } = fakeCanvas();
  fitCanvasToDpr(canvas, 560, 210, 1.5);
  expect([canvas.width, canvas.height, canvas.style.width, canvas.style.height]).toEqual([840, 315, '560px', '210px']);
});

it('fitCanvasToDpr sets the transform after the resize, so drawing stays in CSS pixels', () => {
  const { canvas, ctx } = fakeCanvas();
  fitCanvasToDpr(canvas, 300, 150, 2);
  expect(ctx.matrix).toEqual([2, 0, 0, 2, 0, 0]);
});
```

**Step 1, red:** 840, 315, `'560px'` and `'210px'`. The run fails before any test runs, because the module does not exist yet:

```text
 FAIL  src/components/shared/__tests__/fitCanvasToDpr.test.ts [ src/components/shared/__tests__/fitCanvasToDpr.test.ts ]
Error: Cannot find module '../fitCanvasToDpr' imported from …/src/components/shared/__tests__/fitCanvasToDpr.test.ts
 Test Files  1 failed (1)
      Tests  no tests
```

**Step 2, green:** `Tests  1 passed (1)`.

**Step 3, red, both times:**

```text
 FAIL  src/components/shared/__tests__/fitCanvasToDpr.test.ts > fitCanvasToDpr sets the transform after the resize, so drawing stays in CSS pixels
AssertionError: expected [ 1, +0, +0, 1, +0, +0 ] to deeply equal [ 2, +0, +0, 2, +0, +0 ]
      Tests  1 failed | 1 passed (2)
```

With no transform line, the matrix is the identity. With the transform set first, the fake's `width` setter resets it, just as assigning `canvas.width` does in a browser. In the app, both mistakes draw the motor at half size in the top-left quarter of the canvas at ratio 2.

**Step 4, green:** `Tests  2 passed (2)`, and the whole suite `Tests  76 passed (76)`.

**Why the fake resets on `width`.** The order is the whole point of the second test, and a fake that only recorded calls would pass the Step 3 mistake. A fake that behaves like the real thing in the one way that matters turns "set the transform after the resize" into an assertion.

**Stretch:** with both components calling the helper, `npm run verify` passes: typecheck, 76 tests and the build. `HTMLCanvasElement` is the parameter type, so both real canvases pass without a cast; only the fake needs one.

</details>
