# Lab 14b: Where Does the Flywheel's Energy Go?

> **Pinned commit:** [`7e49b46`](https://github.com/gwho/animatable/tree/7e49b46258e7556e82ea1e9c394ce243667a0a57). Line numbers below refer to it. The data script `scripts/lib/slice-14b-coupling-work-data.mjs` is added by this slice, so it is not at the pinned commit.
>
> **Corrected by B11** ([#137](https://github.com/gwho/animatable/issues/137), [ADR 0015](../../docs/adr/0015-gear-loss-follows-the-power-flow.md)): the car speeds up slightly faster, because the force that spins up the engine no longer pays a gear loss (Slice 14a, Equation 2). The rules for coupling work, and every entry booked at its own instant, are unchanged. The launch's running totals and the late-booking examples are new, measured at [`8687e69`](https://github.com/gwho/animatable/tree/8687e69038ad544c877e32c3bf70ba9b4c8d6b96).
>
> **Every inertia in this lab is illustrative**, not sourced ([R4 §9](https://github.com/gwho/animatable/blob/7e49b46258e7556e82ea1e9c394ce243667a0a57/docs/research/R4-rotating-inertia.md#9-supporting-evidence-and-primary-references)).
>
> **Purpose:** build and verify. **Runner:** Vitest for one group of production tests (stage 2), `node --test` for your scratch test (stage 3).
>
> **Start clean:** `git status --short src scripts` must print nothing. **Rule:** nothing you change here gets committed. Stage 2 edits one line of `src/` at a time and restores it.
>
> **Course map:** [HTML](../index.html#slice-14b) · [Tutorial](../tutorials/14b-where-does-the-flywheels-energy-go.md) · [Lesson](../lessons/0014b-where-does-the-flywheels-energy-go.html)

About 28 minutes: stages 1–3 and check 3 are increment 3 (19 min); stage 4 (9 min) belongs to increment 4, with the tutorial's §4 and check 4.

The variables are the same as in the tutorial and lesson:

| Symbol | Meaning | SI unit | Code name |
| --- | --- | --- | --- |
| $m$ | Physical mass of the car | kg | `params.vehicle.massKg` |
| $m_{eq}$ | Equivalent mass now: the car's mass $m$ plus the equivalent mass of the parts turning with the wheels | kg | `equivalentMassKg(…)`, `iceMassKg` |
| $m_{before}$, $m_{after}$ | Equivalent mass just before and just after the change | kg | `beforeKg`, `afterKg` |
| $\Delta m_{eq}$ | $m_{after} - m_{before}$ | kg | `afterKg - beforeKg` |
| $v$ | Road speed at the instant of the change, positive forwards | m/s | `v` in `addCouplingChange` |
| $J$ | Moment of inertia of a part | kg·m² | `params.inertia.<part>KgM2` |
| $G$ | Speed of the part ÷ speed of the wheels | 1 | `iceOverallRatio(…)` |
| $r$ | Wheel radius | m | `params.vehicle.wheelRadiusM` |
| $\omega$ | Speed of the part | rad/s | (from $G v/r$) |
| $\omega_e$ | Speed of the engine just before it is tied to the wheels | rad/s | (from `engineRpm`) |
| $W_{cpl}$ | Coupling work: energy brought in (+) or taken out (−) | J | `couplingWorkJ` |
| $W_c$ | Constraint work (Slice 10): energy change of a stop or snap. **Not** coupling work | J | `constraintWorkJ` |
| $W_i$ | Work of one force on the car since reset | J | `tractiveWorkJ`, `aeroWorkJ`, … |
| $KE$, $KE_{rot}$ | Kinetic energy of the car's mass; of the parts turning with it | J | `kineticEnergyJ`, `rotationalKineticEnergyJ` |

The values: $r$ = 0.32 m; $G$ = 13.3 in first gear, 8.4 in second, 5.95 in third, 4.55 in fourth. Illustrative $J$ in kg·m²: engine 0.20, gearbox input side 0.015.

**Sign convention:** every entry is energy **into** the car's account. A part that joins is positive; a part that leaves is negative.

## Stage 1: Prediction (partially worked)

**(a) The clutch lets go (worked).** On a hill, the engine drops out at 1,400 rpm: $\omega$ = 146.608 rad/s. Only the engine leaves; the input side stays. $W_{cpl} = -\tfrac12 \times 0.20 \times 146.608^2$ = **−2,149.4 J**.

**(b) The 3→4 upshift (your turn).** Keep the launch going. The shift starts at 6,200 rpm and ends in fourth gear at 34.7987 m/s. The 1→2 shift lost 27,359 J and the 2→3 shift 22,721 J. Predict first: is this net loss larger or smaller? Then compute out, in and net. ____

<details>
<summary>Answer</summary>

Out: −45,315.7 J, the same as before, because it depends only on the engine speed. In: $\omega = 4.55 \times 34.7987/0.32$ = 494.79 rad/s, $+\tfrac12 \times 0.215 \times 494.79^2$ = **+26,318 J**. Net **−18,998 J**: smaller again. Each step up the gearbox is a smaller ratio change (13.3 ÷ 8.4 = 1.58, then 1.41, then 1.31), so the engine slows down less.

**Confirm:** `node --test --test-name-pattern="lab stage 1" scripts/__tests__/slice-14b-numbers.test.mjs`.

</details>

## Stage 2: Diagnose (two faults, one alarm)

Two colleagues each changed one line. Fault B is the late booking of the lesson; now you plant it yourself. For each one, **predict before you run:** which alarm rings, the ledger's residual, the entry at different step rates, or both? And how many of the five T3 lock-up tests will notice fault B?

Save this as `scripts/lab14b-symptom.mjs` (do not commit it):

```js
import { loadPhysics } from './lib/physics-bundle.mjs';
import { ILLUSTRATIVE_INERTIA } from './lib/slice-14a-equivalent-mass-data.mjs';

const P = await loadPhysics();
for (const hz of [30, 60, 120]) {
  const store = P.createSimulationStore({ params: { inertia: ILLUSTRATIVE_INERTIA }, initialControls: { throttle: 1 } });
  const ledger = store.getEnergyLedger().ice;
  let lockUpJ = 0;
  for (let n = 0; n < 2 * hz; n += 1) {
    store.step(1 / hz);
    if (lockUpJ === 0) lockUpJ = ledger.couplingWorkJ;
  }
  const outOfBalance = Math.abs(P.ledgerResidualJ(ledger)) > 1e-6;
  console.log(`${hz} Hz: lock-up ${lockUpJ.toFixed(1)} J, books ${outOfBalance ? 'DO NOT balance' : 'balance'}`);
}
```

Run `node scripts/lab14b-symptom.mjs` once on the untouched code: 8597.5 J at every rate, and the books balance.

**Fault A.** In `src/physics/energyLedger.ts` [L137](https://github.com/gwho/animatable/blob/7e49b46258e7556e82ea1e9c394ce243667a0a57/src/physics/energyLedger.ts#L137), delete `0.5 *`:

```diff
-  ledger.couplingWorkJ += 0.5 * (afterKg - beforeKg) * v * v;
+  ledger.couplingWorkJ += (afterKg - beforeKg) * v * v;
```

Run the symptom script, then restore: `git checkout -- src/physics/energyLedger.ts`.

**Fault B.** In `src/physics/simulationStore.ts` [L460](https://github.com/gwho/animatable/blob/7e49b46258e7556e82ea1e9c394ce243667a0a57/src/physics/simulationStore.ts#L460), stop the store from looking for the lock-up inside a step:

```diff
-          const mayCross = locatesClutch && !wasShifting && …
+          const mayCross = false && !wasShifting && …
```

Run the symptom script. Then see which lock-up tests notice: `npx vitest run src/physics/__tests__/rotatingInertia.test.ts -t "T3"`. Restore: `git checkout -- src/physics/simulationStore.ts`.

<details>
<summary>Answer</summary>

| Build | 30 Hz | 60 Hz | 120 Hz | Books |
| --- | --- | --- | --- | --- |
| Untouched | 8,597.5 J | 8,597.5 J | 8,597.5 J | balance |
| Fault A | 17,195.0 J | 17,195.0 J | 17,195.0 J | **do not balance** |
| Fault B | 9,042.3 J | 8,770.4 J | 8,636.0 J | balance |

**Fault A** changes only one side. The kinetic energy is still computed correctly, so the sum of works no longer matches it.

**Fault B** changes both sides together. The clutch locks at the next step, a little too fast, and the entry and the kinetic energy use that same speed. The books agree with each other and are both wrong.

**What gives B away?** The entry depends on the step rate. The lock-up speed is fixed by the engine (2,800 rpm), so in this launch the true entry cannot depend on how finely you step. (That holds for changes at a fixed engine speed. A downshift, or the end of a shift, happens at whatever road speed the car has, so its true entry moves a little with the step rate.) That is why the T3 tests compare the entry with $\tfrac12 J \omega^2$ worked out by hand, at five rates. All five fail.

**Lesson:** a balance finds entries that disagree with each other. Only an independent value finds entries that agree and are wrong.

</details>

## Stage 3: Reconstruct (TDD, red first)

- **Problem:** write `bookCouplingChange(account, v, massKg, beforeKg, afterKg)`. It adds the coupling work to the account and sets the rotational kinetic energy the account now holds.
- **Starting interface:** create the scratch file `scripts/__tests__/lab14b-coupling-change.test.mjs` (do not commit it) with this content:

```js
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

/** Your function. Start from this stub (red first). */
function bookCouplingChange(account, v, massKg, beforeKg, afterKg) {}

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `got ${actual}, expected ${expected}`);
const account = (rotationalKineticEnergyJ = 0) => ({ couplingWorkJ: 0, rotationalKineticEnergyJ });

describe('lab 14b: bookCouplingChange', () => {
  it('a part worth 100 kg joins at 10 m/s: +5,000 J, and the account holds it', () => {
    const a = account();
    bookCouplingChange(a, 10, 1000, 1000, 1100);
    close(a.couplingWorkJ, 5000);
    close(a.rotationalKineticEnergyJ, 5000);
  });

  it('it leaves at 20 m/s: −20,000 J, and nothing is left turning', () => {
    const a = account(20000);
    bookCouplingChange(a, 20, 1000, 1100, 1000);
    close(a.couplingWorkJ, -20000);
    close(a.rotationalKineticEnergyJ, 0);
  });

  it('two changes at one instant add up to the net change', () => {
    const a = account();
    bookCouplingChange(a, 10, 1000, 1000, 1020);
    bookCouplingChange(a, 10, 1000, 1020, 1100);
    close(a.couplingWorkJ, 5000);
    close(a.rotationalKineticEnergyJ, 5000);
  });

  it('in reverse the sign is the same: a part that joins brings energy', () => {
    const a = account();
    bookCouplingChange(a, -10, 1000, 1000, 1100);
    close(a.couplingWorkJ, 5000);
  });

  it('a part that was already turning stays in the account', () => {
    const a = account(2000); // 40 kg already coupled at 10 m/s
    bookCouplingChange(a, 10, 1000, 1040, 1100);
    close(a.couplingWorkJ, 3000);
    close(a.rotationalKineticEnergyJ, 5000);
  });
});
```

**Red.** Run `node --test scripts/__tests__/lab14b-coupling-change.test.mjs`. The stub fails **5 of 5**.

**Green, one test at a time.** Make the first test pass with the least code that does it. Then the second. Say Equation 1 in words before you write it.

<details>
<summary>Hint</summary>

The coupling work uses the *difference* of the masses and is added to a running total. The rotational energy uses the mass coupled *now*, without the car's own mass, and replaces the old value.

</details>

<details>
<summary>Reference solution (open after yours passes)</summary>

```js
function bookCouplingChange(account, v, massKg, beforeKg, afterKg) {
  account.couplingWorkJ += 0.5 * (afterKg - beforeKg) * v * v;
  account.rotationalKineticEnergyJ = 0.5 * (afterKg - massKg) * v * v;
}
```

</details>

**Break it on purpose.** The first two rows are required; the rest are *optional*. Predict which tests fail, then run:

| Wrong body | Tests failed (measured) |
| --- | --- |
| `couplingWorkJ = …` instead of `+= …` | 1 of 5: two changes at one instant |
| `Math.abs(afterKg - beforeKg)` | 1 of 5: it leaves |
| `v * Math.abs(v)` instead of `v * v` in the coupling work | 1 of 5: in reverse |
| `(afterKg - beforeKg)` in the rotational energy too | 3 of 5: it leaves, two changes, already turning |

Each of the first three faults is caught by exactly one test. Delete that test, and the fault goes through.

**Compare.** Production's `addCouplingChange` ([L136–L139](https://github.com/gwho/animatable/blob/7e49b46258e7556e82ea1e9c394ce243667a0a57/src/physics/energyLedger.ts#L136-L139)) has the same first line and leaves the second to `setKineticEnergy`, which two other bookings share. The lesson's port, between `PORT-BEGIN` and `PORT-END`, returns the entry instead of changing an account (contract R16.3).

### Check 3 (end of increment 3)

1. **Explain** (objective 3). Why does your function take `v` once, and not a speed before and a speed after?
2. **Hand-calculate** (objective 1). Reverse has $G$ = 11.9. The throttle is held still, and the clutch locks at 1,400 rpm while the car reverses. What is the coupling work, and what is its sign?
3. **Read the code** (objective 3). In "two changes at one instant", why must the second call pass 1,020 kg as `beforeKg` and not 1,000?
4. **Predict a change** (objective 1). The engine's inertia doubles. What happens to the entry at lock-up, and to the lock-up speed?
5. **Spot a wrong implementation** (objective 4). At 30, 60 and 120 Hz a build books −45,871.0, −45,364.3 and −45,348.5 J at the start of the 1→2 shift, and its books balance. What is your first suspect?
6. **Where the model fails** (objective 4). All 5 tests pass. Name one thing about a real gear change that they do not check.

<details>
<summary>Answers</summary>

1. Equation 1 holds only if the speed is the same just before and just after. If the function took two speeds, it would be booking a jolt as well, which the model does not have.
2. $+\tfrac12 \times 0.20 \times 146.608^2$ = **+2,149.4 J**. The gear does not matter, because the engine speed is given. It is positive: the engine joins. The direction of travel does not matter either.
3. The 20 kg from the first call are already booked. Passing 1,000 would book them twice.
4. The entry doubles, to 17,195 J, because it is proportional to $J$. The lock-up speed stays 7.0548 m/s: it depends on 2,800 rpm, $G$ and $r$ only.
5. The instant. The true entry is −45,315.7 J at every rate, because the shift starts at 6,200 rpm. Entries that are always too large, and that jump about with the step rate, point to a shift that is noticed late: the error depends on where in the step the 6,200 rpm falls, so it need not shrink steadily.
6. For example: the jolt when the speeds do not match; the heat in the clutch or synchroniser; the time the change really takes. The tests check the arithmetic of a transfer.

</details>

Reproduced by: *Slice 14b, lab* in `scripts/__tests__/slice-14b-numbers.test.mjs`.

## Stage 4: Transfer (stock that joins at today's price)

A warehouse values its stock at the market price, and its books track the value through the day. Two things change the value: the **price moves** while stock is held, and **stock arrives or leaves**.

- At 08:00 it holds 1,000 kg of copper at $10.00 per kg.
- At noon, at a price of $10.50, a supplier delivers 400 kg.
- At 18:00 the price is $11.00.

1. **Map it.** Which quantity plays the part of $m_{eq}$, which of $\tfrac12 v^2$, which of coupling work, and which of the work of the forces?
2. **Compute** the value at 08:00 and at 18:00, the value that arrived at noon, and the gain from price moves. Check the balance.
3. **Diagnose.** The clerk books the delivery at 18:00, at $11.00. Compute the two entries. Do the books balance? What is wrong?
4. **Design a test** that catches the clerk without knowing the final value.
5. **Does the price jump** when the delivery arrives? What is the same about the car's speed at lock-up?
6. **Where it fails.** The delivery is so large that it lowers the market price. Which assumption breaks?

<details>
<summary>Answer</summary>

1. The quantity in stock is $m_{eq}$, the price is $\tfrac12 v^2$, a delivery is coupling work, and price gains on stock held are the work of the forces.
2. 08:00: $1{,}000 \times 10.00$ = $10,000. 18:00: $1{,}400 \times 11.00$ = $15,400. Delivery: $400 \times 10.50$ = **$4,200**. Price gains: $1{,}000 \times 0.50 + 1{,}400 \times 0.50$ = **$1,200**. $10{,}000 + 4{,}200 + 1{,}200$ = $15,400. It balances.
3. Delivery $400 \times 11.00$ = **$4,400**; price gains $1{,}000 \times 1.00$ = **$1,000**. The sum is still $5,400, so **the books balance**. But $200 of price gain is recorded as goods received: the supplier's invoice will not match. This is fault B.
4. Compare the entry with something outside the books: the delivery note times the price at its own time stamp, $4,200. Closing the day's books cannot find it.
5. No. A delivery changes how much is held, not the price, just as a matched lock-up changes the mass and not the speed.
6. That the price is the same just before and just after. Then the event has a jolt, like a clutch that locks at the wrong speed, and quantity times price no longer gives the whole change.

Reproduced by: *Slice 14b, lab stage 4* in `scripts/__tests__/slice-14b-numbers.test.mjs`.

</details>

**Where else this shape appears:** a customer who joins mid-month, a currency position opened during the day, a server added to a running cluster. Two rules carry over: book a transfer at the rate of **its own instant**, and never trust a balance to check the timing.

## Clean up

```sh
git checkout -- src/physics/energyLedger.ts src/physics/simulationStore.ts   # undoes the planted faults, if any
git clean -n scripts   # lists your scratch files; delete them, e.g. rm scripts/lab14b-symptom.mjs scripts/__tests__/lab14b-coupling-change.test.mjs
git status --short src scripts   # must print nothing
```
