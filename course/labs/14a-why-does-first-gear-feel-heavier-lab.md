# Lab 14a: Why Does First Gear Make the Car Feel Heavier?

> **Pinned commit:** [`7e49b46`](https://github.com/gwho/animatable/tree/7e49b46258e7556e82ea1e9c394ce243667a0a57). Line numbers below refer to it. The data script `scripts/lib/slice-14a-equivalent-mass-data.mjs` is added by this slice, so it is not at the pinned commit.
>
> **Corrected by B11** ([#137](https://github.com/gwho/animatable/issues/137), [ADR 0015](../../docs/adr/0015-gear-loss-follows-the-power-flow.md)): the 0–100 km/h percentages below were measured at [`8687e69`](https://github.com/gwho/animatable/tree/8687e69038ad544c877e32c3bf70ba9b4c8d6b96). The masses, the planted faults and the test counts are the same as before.
>
> **Every inertia in this lab is illustrative**, not sourced ([R4 §9](https://github.com/gwho/animatable/blob/7e49b46258e7556e82ea1e9c394ce243667a0a57/docs/research/R4-rotating-inertia.md#9-supporting-evidence-and-primary-references)).
>
> **Purpose:** build and verify. **Runner:** Vitest for one production test file (stage 2), `node --test` for your scratch test (stage 3).
>
> **Start clean:** `git status --short src scripts` must print nothing. **Rule:** nothing you change here gets committed. Stage 2 edits one line of `src/` and restores it.
>
> **Course map:** [HTML](../index.html#slice-14a) · [Tutorial](../tutorials/14a-why-does-first-gear-feel-heavier.md) · [Lesson](../lessons/0014a-why-does-first-gear-feel-heavier.html)

About 35 minutes: stages 1–3 and check 3 are increment 3 (20 min); stage 4 belongs to increment 4 (with the tutorial's §4 and check 4).

The variables are the same as in the tutorial and lesson:

| Symbol | Meaning | SI unit | Code name |
| --- | --- | --- | --- |
| $m$ | Physical mass of the car | kg | `params.vehicle.massKg` |
| $r$ | Wheel radius | m | `params.vehicle.wheelRadiusM` |
| $v$ | Road speed, positive forwards | m/s | `velocityMps` |
| $J$ | Moment of inertia of a part about its own axis | kg·m² | `params.inertia.<part>KgM2` |
| $G$ | Speed of the part ÷ speed of the wheels | 1 | `iceOverallRatio(…)`, `EV_REDUCTION_RATIO` |
| $\omega$ | Speed of the part | rad/s | (from $G v/r$) |
| $m_{eq}$ | Equivalent mass | kg | `equivalentMassKg(…)` |
| $M$ | The car and its wheels: every part behind the gears, $m + J_{wheels}/r^2$ | kg | (left side of `driveForceN`'s balance) |
| $K$ | Reflected inertia: the parts in front of the gears, $\sum J G^2/r^2$ | kg | `gearedMassKg(…)` |
| $\eta$ | Efficiency of the gears: 0.88 ICE, 0.95 EV | 1 | `ICE_DRIVETRAIN_EFFICIENCY`, `EV_DRIVETRAIN_EFFICIENCY` |
| $m_{eff}$ | Effective inertia: what resists acceleration, $M + \eta K$ in driving flow | kg | `effectiveInertiaKg` (slice data), denominator in `driveForceN` |
| $\sum F$ | Machine force after the gears, $\eta\tau G/r$, plus road load | N | (Slice 08's net force) |
| $T$ | Kinetic energy, moving and spinning | J | (in the energy ledger) |
| $t$ | Time from rest to 100 km/h, or its share in one state | s | `t100`, `timeS` |

The values: $m$ = 1,650 kg, $r$ = 0.32 m ($r^2$ = 0.1024 m²). Illustrative $J$ in kg·m²: wheels 4.0, gearbox input side 0.015, engine 0.20, EV rotor 0.04.

**Which mass?** This lab builds $m_{eq}$, the mass that *stores* the energy. The time to 100 km/h follows $m_{eff} = M + \eta K$ (tutorial, Equation 2). Both contain the same $\sum J G^2/r^2$, so a fault in one shows in the other.

**Sign convention:** $m_{eq} \ge m$ always. A change in time is (with − without)/without: positive means slower.

## Stage 1: Prediction (partially worked)

**(a) Third gear, clutch slipping (worked).** $G = 1.7 \times 3.5$ = 5.95. The wheels and the gearbox input side turn with the road; the engine does not.

$m_{eq} = 1{,}650 + (4.0 + 0.015 \times 5.95^2)/0.1024 = 1{,}650 + 4.5310/0.1024$ = **1,694.25 kg**.

**(b) Reverse, clutch locked, moving backwards (your turn).** Reverse has $G = 3.4 \times 3.5$ = 11.9. Predict first: is $m_{eq}$ above or below first gear's 2,060 kg? Then compute it: $1{,}650 + (4.0 +$ \_\_\_\_ $\times 11.9^2)/0.1024$ = \_\_\_\_.

<details>
<summary>Answer</summary>

Below: 11.9 is smaller than 13.3. The clutch is locked and the car moves in the selected direction, so the engine counts: $1{,}650 + (4.0 + 0.215 \times 141.61)/0.1024 = 1{,}650 + 34.446/0.1024$ = **1,986.39 kg**. $G^2$ has no sign, so turning backwards costs as much as turning forwards.

**Confirm:** `node --test --test-name-pattern="lab stage 1" scripts/__tests__/slice-14a-numbers.test.mjs`.

</details>

## Stage 2: Diagnose (an inertia that is too cheap)

A colleague's build reports that the ICE loses only 2.9 % to 100 km/h, where yours loses 9.8 %. The EV's 4.2 % is the same in both. **Predict before you change anything:** which part of $m_{eq}$ is wrong, and could the wheel radius be the cause?

**1. Plant the fault.** In `src/physics/equivalentMass.ts` [L69](https://github.com/gwho/animatable/blob/7e49b46258e7556e82ea1e9c394ce243667a0a57/src/physics/equivalentMass.ts#L69), use the ratio once:

```diff
-    gearedKgM2 = (gearboxInputKgM2 + (engineTurns ? engineKgM2 : 0)) * ratio * ratio;
+    gearedKgM2 = (gearboxInputKgM2 + (engineTurns ? engineKgM2 : 0)) * ratio;
```

**2. See the symptom.** Save this as `scripts/lab14a-symptom.mjs` (do not commit it) and run `node scripts/lab14a-symptom.mjs`:

```js
import { loadPhysics } from './lib/physics-bundle.mjs';
import { ILLUSTRATIVE_INERTIA, launch, massByGear } from './lib/slice-14a-equivalent-mass-data.mjs';

const P = await loadPhysics();
const off = launch(P, {});
const on = launch(P, ILLUSTRATIVE_INERTIA);
for (const car of ['ev', 'ice']) console.log(car, `${(100 * (on[car].t100 / off[car].t100 - 1)).toFixed(2)} %`);
for (const g of massByGear(P, ILLUSTRATIVE_INERTIA)) console.log(`gear ${g.gear}`, g.slippingKg.toFixed(2), g.lockedKg.toFixed(2));
```

**3. See which tests notice.** `npx vitest run src/physics/__tests__/equivalentMass.test.ts`. Predict first: will the EV's test fail?

**4. Restore.** `git checkout -- src/physics/equivalentMass.ts`, then run step 3 again: everything passes.

<details>
<summary>Answer</summary>

**The symptom:** EV 4.19 %, ICE 2.89 %; first gear 1,691.01 kg slipping and 1,716.99 kg locked, instead of 1,714.97 and 2,060.46.

**Reading it.** The EV is right, so the wheels, $r$ and the way the inertia enters $a = \sum F/m_{eff}$ are right: a wrong radius would move the EV too. Only parts in front of the ICE's gears are too small. The size is the second clue: the extra mass of the geared parts is 27.92 kg instead of 371.40, and the factor between them is 13.3, exactly one missing $G$.

**The tests:** 8 fail. Six are in "ICE coupling table, first gear" and two in "ratios" ("every forward gear reflects the inertias with its own ratio squared" and the reverse test). The EV test passes, because its line has its own ratio.

**Lesson:** compare a case that works with one that does not, and ask what they do *not* share.

</details>

**Optional second fault: who is turning?** On [L67](https://github.com/gwho/animatable/blob/7e49b46258e7556e82ea1e9c394ce243667a0a57/src/physics/equivalentMass.ts#L67), delete `coupling.clutchState === 'locked' &&`. Predict the direction of the ICE's error, run steps 2 to 4 again, and explain which rows of the mass table became equal.

<details>
<summary>Answer</summary>

Now the engine counts while the clutch slips, so the ICE is too slow: +12.96 % instead of +9.85 %. The slipping and locked columns are equal in every gear (first gear: 2,060.46 kg twice). In `equivalentMass.test.ts` 2 tests fail: "slipping: wheels and input side" and "open: wheels and input side". The formula is perfect here; the *list of parts* is wrong.

</details>

## Stage 3: Reconstruct (TDD, red first)

- **Problem:** write `equivalentMassOf(massKg, parts, wheelRadiusM)`, where each part is `{ inertiaKgM2, ratio }`. It returns the equivalent mass in kg.
- **Starting interface:** create the scratch file `scripts/__tests__/lab14a-equivalent-mass.test.mjs` (do not commit it) with this content:

```js
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadPhysics } from '../lib/physics-bundle.mjs';
import { ILLUSTRATIVE_INERTIA } from '../lib/slice-14a-equivalent-mass-data.mjs';

/** Your function. Start from this stub (red first). */
function equivalentMassOf(massKg, parts, wheelRadiusM) {
  return massKg;
}

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `got ${actual}, expected ${expected}`);
const WHEELS = { inertiaKgM2: 4, ratio: 1 };

describe('lab 14a: equivalentMassOf', () => {
  it('no spinning parts: the physical mass', () => {
    assert.equal(equivalentMassOf(1650, [], 0.32), 1650);
  });

  it('the wheels alone add 4/0.1024 = 39.0625 kg', () => {
    close(equivalentMassOf(1650, [WHEELS], 0.32), 1689.0625);
  });

  it('three times the ratio is nine times the extra mass', () => {
    close(equivalentMassOf(100, [{ inertiaKgM2: 1, ratio: 1 }], 1), 101);
    close(equivalentMassOf(100, [{ inertiaKgM2: 1, ratio: 3 }], 1), 109);
  });

  it('parts add up: first gear, clutch locked', () => {
    const parts = [WHEELS, { inertiaKgM2: 0.015, ratio: 13.3 }, { inertiaKgM2: 0.2, ratio: 13.3 }];
    close(equivalentMassOf(1650, parts, 0.32), 2060.46240234375);
  });

  it('agrees with the production function for the EV', async () => {
    const P = await loadPhysics();
    const params = P.resolveSimParams({ inertia: ILLUSTRATIVE_INERTIA });
    const mine = equivalentMassOf(1650, [WHEELS, { inertiaKgM2: 0.04, ratio: 9 }], 0.32);
    close(mine, P.equivalentMassKg(params, 'ev'));
  });
});
```

**Red.** Run `node --test scripts/__tests__/lab14a-equivalent-mass.test.mjs`. The stub fails **4 of 5**: only "no spinning parts" passes.

**Green, one test at a time.** Make "the wheels alone" pass first, with the least code that does it. Then the ratio test. Then the sum. Write the tutorial's Equation 1 in words before you write it in code.

<details>
<summary>Hint</summary>

Start a total at 0. For each part, add its $J G^2$. After the loop, divide the total by $r^2$ once and add the physical mass.

</details>

<details>
<summary>Reference solution (open after yours passes)</summary>

```js
function equivalentMassOf(massKg, parts, wheelRadiusM) {
  let atWheelKgM2 = 0;
  for (const p of parts) atWheelKgM2 += p.inertiaKgM2 * p.ratio ** 2;
  return massKg + atWheelKgM2 / wheelRadiusM ** 2;
}
```

</details>

**Break it on purpose.** The first two rows are required; the rest are *optional*. Predict which tests fail, then run:

| Wrong body | Tests failed (measured) |
| --- | --- |
| `p.ratio` instead of `p.ratio ** 2` | 3 of 5: the ratio, first gear, the EV |
| `atWheelKgM2 = …` instead of `+= …` | 2 of 5: first gear, the EV |
| `/ wheelRadiusM` instead of `/ wheelRadiusM ** 2` | 3 of 5: the wheels, first gear, the EV |
| Forget `massKg +` | 5 of 5 |

The ratio test uses $r$ = 1, so it cannot see the radius fault; the wheels test uses $G$ = 1, so it cannot see the ratio fault. That is deliberate: when one of them fails alone, it names the fault.

**Compare.** Production ([L60–L71](https://github.com/gwho/animatable/blob/7e49b46258e7556e82ea1e9c394ce243667a0a57/src/physics/equivalentMass.ts#L60-L71)) has the same arithmetic but takes the car's *state* and decides the list of parts itself. Yours takes the list. In production one function must own that decision; in your lab the caller does. The lesson's port, between `PORT-BEGIN` and `PORT-END`, is a third form: it returns each part separately, for the bars (contract R16.3).

### Check 3 (end of increment 3)

1. **Explain** (objective 3). In stage 2, why did the EV being right rule out the wheel radius?
2. **Hand-calculate** (objective 3). With the planted fault, what would *sixth* gear, clutch locked, show? Is the error larger or smaller than in first?
3. **Read the code** (objective 3). In the reference solution, why is the division by $r^2$ outside the loop? Would the answer change inside it?
4. **Predict a change** (objective 3). You swap the order of the parts in the list. What changes?
5. **Spot a wrong implementation** (objective 3). A function returns 1,675.98 kg for first gear, clutch locked, with the wheels, input side and engine in the list, in that order. It contains two of the wrong bodies' mistakes. Which two?
6. **Where the model fails** (objective 4). All 5 tests pass. Name one thing about a real car's first-gear launch that they do not check.

<details>
<summary>Answers</summary>

1. The EV and the ICE divide by the same $r^2$. A wrong radius would change both cars' numbers, so the fault must be in something only the ICE uses.
2. $1{,}650 + (4.0 + 0.215 \times 2.8)/0.1024$ = **1,694.94 kg** instead of 1,705.52. The error is 10.58 kg, against 343.48 kg in first gear: a missing factor of $G$ matters most where $G$ is large. A test in sixth gear alone could miss it with a loose tolerance.
3. Every part is divided by the same $r^2$, so it can be done once. Inside the loop the result is the same apart from rounding in the last digits: $\sum (J G^2/r^2) = (\sum J G^2)/r^2$.
4. Nothing beyond rounding: a sum does not depend on order. If your answer changes, you are overwriting the total, not adding.
5. `=` instead of `+=`, and `p.ratio` once. The extra mass is 25.98 kg. Only the last part, the engine, survives, and with one factor of $G$: $0.2 \times 13.3/0.1024$ = 25.98 kg. Dividing by $r$ once and using $G$ once would give 1,671.44 kg: close, but not equal, so it is not that pair.
6. For example: whether 0.20 kg·m² is right for any real engine; whether the tyres grip; whether the engine helps the launch by giving back stored energy while the clutch slips. The tests check arithmetic, not the car.

</details>

Reproduced by: *Slice 14a, lab check 3* in `scripts/__tests__/slice-14a-numbers.test.mjs`.

## Stage 4: Transfer (the variability of a warehouse's daily shipments)

A warehouse ships three products. The number of units shipped per day varies, independently for each product. The planner wants the standard deviation (sd) of the **total weight** shipped per day, to size the lorry.

| Product | sd of units per day | Weight per unit |
| --- | --- | --- |
| Bulk powder | 100 bags | 1 kg |
| Boxes of screws | 40 boxes | 2 kg |
| Pumps | 3 pumps | 50 kg |

A useful fact: the **variance** (sd²) of independent amounts adds up, and multiplying an amount by $w$ multiplies its sd by $w$.

1. **Map it.** Which quantity plays the part of $J$, which of $G$, and which of $m_{eq} - m$? Why does the unit weight enter squared?
2. **Compute** each product's contribution to the variance in kg², the total, and the sd of the total weight.
3. **Rank.** Pumps vary by only 3 a day. Do they matter?
4. **Diagnose.** A spreadsheet multiplies each variance by the unit weight once. What sd does it give, and which product is most wrong?
5. **The clutch.** Pump shipments stop for a month. What is the sd now? Which line of `equivalentMassKg` does this resemble?
6. **Where it fails.** On promotion days all three products sell more *together*. Is the true sd higher or lower than your answer?

<details>
<summary>Answer</summary>

1. The variance in units is $J$, the weight per unit is $G$, and the variance in kg² is the reflected amount $J G^2$. The sd is multiplied by $w$, and variance is sd², so $w$ is squared: the same reason as $\omega$ and $\omega^2$.
2. Powder $100^2 \times 1^2$ = 10,000; screws $40^2 \times 2^2$ = 6,400; pumps $3^2 \times 50^2$ = 22,500. Total **38,900 kg²**, sd = $\sqrt{38{,}900}$ = **197.2 kg**.
3. Yes, most of all: 58 % of the variance. A small quantity behind a large ratio dominates, like the 0.20 kg·m² engine behind 13.3.
4. $10{,}000 + 3{,}200 + 450$ = 13,650 kg·unit (not even a variance in kg²), "sd" 116.8. The pumps are 50 times too small, a factor of one missing $w$. Powder is right, because its $w$ is 1: like the wheels.
5. $10{,}000 + 6{,}400$ = 16,400 kg², sd **128.1 kg**. It resembles `engineTurns ? engineKgM2 : 0`: a part that is not connected contributes nothing, whatever its ratio.
6. Higher. Independence was the assumption that let the variances simply add; amounts that rise together reinforce each other. Like the rigid driveline, the formula is exact only under its assumption.

Reproduced by: *Slice 14a, lab stage 4* in `scripts/__tests__/slice-14a-numbers.test.mjs`.

</details>

**Where else this shape appears:** any quadratic quantity seen through a ratio: a spring behind a lever, an electrical load behind a transformer, measurement error through a unit conversion. Two rules carry over: the ratio enters squared, and a part counts only while it is connected.

## Clean up

```sh
git checkout -- src/physics/equivalentMass.ts   # undoes the planted fault, if any
git clean -n scripts   # lists your scratch files; delete them, e.g. rm scripts/lab14a-symptom.mjs scripts/__tests__/lab14a-equivalent-mass.test.mjs
git status --short src scripts   # must print nothing
```
