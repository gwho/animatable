# Lab 10: Where Does Every Joule Go? The Energy Ledger

> **Pinned commit:** [`ff3f11f`](https://github.com/gwho/animatable/tree/ff3f11ff47960d6ba714f13bc4cc74544f32fbb8). Line numbers below refer to it. Builds on: the energy ledger ([#85](https://github.com/gwho/animatable/pull/85), issue #84, [ADR 0011](https://github.com/gwho/animatable/blob/ff3f11ff47960d6ba714f13bc4cc74544f32fbb8/docs/adr/0011-energy-ledger-per-sub-interval.md)) and B9's exact shift times ([#83](https://github.com/gwho/animatable/pull/83)).
>
> **Purpose:** build and verify. **Runner:** Vitest for `src/**/__tests__/**/*.test.ts` (your scratch test in stage 3); `node --test` for the course-number script.
>
> **Start clean:** `git status --short src` must print nothing. **Rule:** nothing you change here gets committed. When done: `git checkout -- src && git clean -n src`, then delete the scratch files it lists.
>
> **Course map:** [HTML](../index.html#slice-10) · [Tutorial](../tutorials/10-where-does-every-joule-go.md) · [Lesson](../lessons/0010-where-does-every-joule-go.html)

About 35 minutes: stages 1–3 are increment 3 (20 min), stage 4 is increment 4 (15 min) with the tutorial's check yourself.

The variables are the same as in the tutorial and lesson:

| Symbol | Meaning | SI unit | Code name |
| --- | --- | --- | --- |
| $m$ | Vehicle mass | kg | `params.vehicle.massKg` |
| $h$ | Length of one integration sub-interval (a whole step $\Delta t$ when nothing splits it) | s | `h` in `addSubIntervalWork` |
| $v_0$, $v_1$ | Speed at the start and end of the sub-interval (forward positive) | m/s | `v0`, `v1` |
| $v_1^u$ | Euler speed before any stop or snap: $v_0 + a h$ | m/s | `v1Unconstrained`, `eulerVelocity` |
| $\Delta x$ | Distance travelled in the sub-interval, $\tfrac12(v_0 + v_1)h$ | m | `dx` |
| $F_i$ | One force on the car: tractive, aero, rolling or grade (forward positive) | N | `forces.tractiveN`, `aeroN`, `rollingN`, `gradeN` |
| $W_i$ | Work done **on** the car by force $i$ since reset | J | `tractiveWorkJ`, `aeroWorkJ`, `rollingWorkJ`, `gradeWorkJ` |
| $W_c$ | Constraint work: the energy change of a stop or snap | J | `constraintWorkJ` |
| $KE$ | Kinetic energy, $\tfrac12 m v^2$ | J | `kineticEnergyJ` |
| $r$ | Ledger residual, $KE - \sum W$ | J | `ledgerResidualJ(l)` |

**Sign convention:** every $W$ is work done *on* the car: positive adds kinetic energy, negative removes it.

## Stage 1: Prediction (fully worked, then your turn)

**(a) The EV's first step at 1/60 s (worked).** This is the tutorial's Example A: from rest, $F_t$ = 10,687.5 N and $F_{roll}$ = −194.238 N give $a$ = 6.359553 m/s², $v_1$ = 0.1059925 m/s and $\Delta x = \tfrac12(0 + v_1)h$ = 8.8327 × 10⁻⁴ m. So $W_t$ = 9.439961 J, $W_{roll}$ = −0.171565 J and $KE = \tfrac12 m v_1^2$ = 9.268396 J: exactly $W_t + W_{roll}$.

**(b) Twice the step (your turn).** Repeat the step at $h = 1/30$ s. Before you calculate, predict: does each number double, or not? Then calculate $v_1$, $\Delta x$, $W_t$, $W_{roll}$ and $KE$.

<details>
<summary>Answer</summary>

$v_1$ = **0.2119851 m/s**, $\Delta x$ = **0.0035331 m**, $W_t$ = **37.7598 J**, $W_{roll}$ = **−0.6863 J**, $KE$ = **37.0736 J**. They do not double: they are **four times** the 1/60 s values. From rest $v_1 = a h$ and $\Delta x = \tfrac12 a h^2$, so the distance, and every work, grows with $h^2$. The speed doubles; the energy goes with its square.

**Confirm:** `node --test --test-name-pattern="stage 1" scripts/__tests__/slice-10-numbers.test.mjs`.

</details>

## Stage 2: Diagnose (sabotage)

Apply this one-line change to `src/physics/energyLedger.ts` L93 (do not commit it):

```diff
-  const dx = 0.5 * (v0 + v1) * h;
+  const dx = v1 * h;
```

**Predict first:** what does the EV's first 1/60 s step now book, and what is its residual $r = KE - \sum W$? Which tests fail? Does the whole-state fingerprint (`params.test.ts`, which hashes every state value after every step) fail?

Then run `npx vitest run`.

**Failing tests (reproduced at ff3f11f with `npx vitest run`, by hand: the count is not in the number tests):** 21 of 330, all in `energyLedger.test.ts`:

- the hand-calculated first step (1);
- the full-throttle launches at 30, 45, 60, 120 and 240 Hz and at the non-aligned 0.0173 s (6);
- the B9 shift splits at 30, 45 and 60 Hz (3) and the B3 torque-cliff crossings at 45, 60 and 120 Hz (3);
- uphill and downhill grade work (2);
- the zero-speed stop (1);
- reverse launch, reverse to stop to forward, and a refused direction change (3);
- driveline loss and clutch heat per step (2).

<details>
<summary>Answer</summary>

**What it books.** From rest $v_1 h = 2\Delta x$, so every work doubles: $(10{,}687.5 - 194.238) \times 0.1059925 \times 1/60$ = **18.5368 J** of work against a $KE$ of **9.2684 J**. The residual is **−9.2684 J**, exactly $-KE$: the books claim twice the energy the car has.

**What the failures teach.**

- The **invariant** tests (closure after every step, in every scenario) fail everywhere the car moves. They say the books do not balance, not which line is wrong.
- The **oracle** tests name the cause better: the hand-calculated first step expects $W_t$ = 9.439961 J and gets twice that; grade work is checked against $-mg\sin\theta\,x$ from the store's own distance.
- **The fingerprint stays green.** The ledger is not part of the simulation state: the car moves exactly as before, only the books are wrong. A characterisation test of the state cannot see a bug in a read-only observer. That is why the ledger has its own tests.
- **Why the residual can catch it at all:** L101 *assigns* $KE$ from the speed. If $KE$ were accumulated from the same increments, the books would balance by construction, and this bug would pass every closure test.

Revert now with `git checkout -- src/physics/energyLedger.ts`: stage 3's last test compares against the real function.

</details>

## Stage 3: Reconstruct (TDD, red first)

- **Problem:** write `bookSubInterval`, which books one integration sub-interval into a ledger: the work of each force over the integrator's own distance, the constraint work when the integrator overrode the Euler speed, the upstream driveline loss, and the kinetic energy.
- **Starting interface:** create the scratch file `src/physics/__tests__/lab10-ledger.test.ts` (Vitest collects it; do not commit it) with this content:

```ts
import { describe, expect, it } from 'vitest';
import { addSubIntervalWork, createVehicleEnergyLedger, ledgerWorkSumJ } from '../energyLedger';
import type { MutableVehicleEnergyLedger } from '../energyLedger';
import type { ForceBreakdown } from '../types';

/** The four forces on the car over one sub-interval (N, forward positive). */
type Forces = Pick<ForceBreakdown, 'tractiveN' | 'aeroN' | 'rollingN' | 'gradeN'>;

// Your booking function. Start from this stub; it books nothing on purpose (red first).
// The underscores keep `npm run typecheck` quiet about the unused stub parameters;
// drop them when you use the parameters.
function bookSubInterval(
  _ledger: MutableVehicleEnergyLedger,
  _forces: Forces,
  _v0: number,
  _v1Unconstrained: number,
  _v1: number,
  _h: number,
  _massKg: number,
  _drivelineEfficiency: number,
): void {}

const M = 1650; // kg
const ROLLING = 0.012 * M * 9.81; // C_rr·m·g = 194.238 N
const EV_TRACTIVE = (400 * 9 * 0.95) / 0.32; // τ·G·η / r = 10,687.5 N

describe('lab 10: bookSubInterval', () => {
  it('Example A: the EV first step from rest at 1/60 s', () => {
    const h = 1 / 60;
    const v1 = ((EV_TRACTIVE - ROLLING) / M) * h;
    const l = createVehicleEnergyLedger();
    bookSubInterval(l, { tractiveN: EV_TRACTIVE, aeroN: 0, rollingN: -ROLLING, gradeN: 0 }, 0, v1, v1, h, M, 0.95);
    expect(l.tractiveWorkJ).toBeCloseTo(9.439961, 6);
    expect(l.rollingWorkJ).toBeCloseTo(-0.171565, 6);
    expect(l.kineticEnergyJ).toBeCloseTo(9.268396, 6);
    expect(l.drivelineLossJ).toBeCloseTo(0.49684, 6);
    expect(l.kineticEnergyJ - ledgerWorkSumJ(l)).toBeCloseTo(0, 12);
  });

  it('a reverse step: negative force over negative distance is positive work', () => {
    const l = createVehicleEnergyLedger();
    bookSubInterval(l, { tractiveN: -5000, aeroN: 0, rollingN: ROLLING, gradeN: 0 }, -1, -1.1, -1.1, 0.05, M, 0.95);
    expect(l.tractiveWorkJ).toBeGreaterThan(0);
    expect(l.rollingWorkJ).toBeLessThan(0);
  });

  it('a roll-back against the drive: negative tractive work, and the gears still lose energy', () => {
    const l = createVehicleEnergyLedger();
    bookSubInterval(l, { tractiveN: 1000, aeroN: 0, rollingN: ROLLING, gradeN: 0 }, -1, -1, -1, 0.1, M, 0.95);
    expect(l.tractiveWorkJ).toBeCloseTo(-100, 9);
    expect(l.drivelineLossJ).toBeCloseTo(5, 9); // 100 J in at the wheels, 95 J out at the motor
  });

  it('Example B: the zero-speed stop books positive constraint work from its own formula', () => {
    const h = 1 / 30;
    const v0 = 0.001203;
    const aero = -0.39445 * v0 * v0;
    const v1u = v0 + ((aero - ROLLING) / M) * h;
    const l = createVehicleEnergyLedger();
    l.kineticEnergyJ = 0.5 * M * v0 * v0; // the car's energy before this step
    bookSubInterval(l, { tractiveN: 0, aeroN: aero, rollingN: -ROLLING, gradeN: 0 }, v0, v1u, 0, h, M, 0.95);
    expect(l.constraintWorkJ).toBeCloseTo(0.5 * M * v0 * -v1u, 12);
    expect(l.constraintWorkJ).toBeGreaterThan(0);
    expect(l.kineticEnergyJ).toBe(0);
    // The step's works add up to the KE it lost: −½·m·v0².
    expect(ledgerWorkSumJ(l)).toBeCloseTo(-0.5 * M * v0 * v0, 12);
  });

  it('agrees with the production addSubIntervalWork on 1,000 random sub-intervals', () => {
    let seed = 1;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let i = 0; i < 1000; i += 1) {
      const forces = { tractiveN: 8000 * rand(), aeroN: -300 * rand(), rollingN: -200 * rand(), gradeN: 1000 * rand() };
      const v0 = 40 * rand();
      const v1u = v0 + 2 * rand();
      const v1 = i % 3 === 0 ? 0 : v1u; // every third one stops
      const h = 0.05 * Math.abs(rand()) + 1e-4;
      const mine = createVehicleEnergyLedger();
      const prod = createVehicleEnergyLedger();
      bookSubInterval(mine, forces, v0, v1u, v1, h, M, 0.88);
      const netN = forces.tractiveN + forces.aeroN + forces.rollingN + forces.gradeN;
      addSubIntervalWork(prod, { ...forces, netN, accelerationMps2: netN / M }, v0, v1u, v1, h, M, 0.88);
      expect(mine).toEqual(prod);
    }
  });
});
```

- **Expected inputs and outputs:**

  | Case | Output | Why |
  | --- | --- | --- |
  | Example A, $h$ = 1/60 s | $W_t$ = 9.439961 J, $W_{roll}$ = −0.171565 J, $KE$ = 9.268396 J, driveline loss 0.496840 J | Tutorial Example A |
  | Reverse: $F_t$ = −5,000 N, $v$ from −1 to −1.1 m/s | $W_t > 0$, $W_{roll} < 0$ | Negative force over negative distance |
  | Roll-back: $F_t$ = +1,000 N, $v$ = −1 m/s for 0.1 s, $\eta$ = 0.95 | $W_t$ = −100 J, driveline loss +5 J | The wheels put 100 J into the gears, 95 J comes out |
  | Example B, the stop at $v_0$ = 0.0012030 m/s, $h$ = 1/30 s | $W_c = \tfrac12 m v_0(-v_1^u) > 0$, $KE = 0$, $\sum W = -\tfrac12 m v_0^2$ | Tutorial Example B |
  | 1,000 random sub-intervals, a third of them stops | Same ledger as `addSubIntervalWork` | Differential test against production |

- **First failing test:** run `npx vitest run src/physics/__tests__/lab10-ledger.test.ts`. All 5 tests fail (reproduced): the stub books nothing, so the first reads 0 where 9.439961 is expected.

<details>
<summary>Hint 1: which distance?</summary>

Not $v_1 h$ (stage 2) and not $v_0 h$. Use the distance the integrator actually moved the car, the trapezoid $\tfrac12(v_0 + v_1)h$, with the *constrained* $v_1$. Then Equation 2 of the tutorial makes the books balance.

</details>

<details>
<summary>Hint 2: constraint work</summary>

Book it only when the integrator overrode the Euler speed ($v_1 \ne v_1^u$). Its formula is the second term of Equation 2: $\tfrac12 m(v_0 + v_1)(v_1 - v_1^u)$. Do not compute it as "whatever makes the books balance": that would make the residual zero by construction.

</details>

<details>
<summary>Hint 3: the two boundaries</summary>

While the machine drives the wheels ($W_t \ge 0$), the driveline loss is $W_t(1/\eta - 1)$: the energy lost upstream to deliver $W_t$. While the wheels drive the machine ($W_t < 0$), the wheels put $|W_t|$ into the gears and $\eta|W_t|$ comes out, so the loss is $|W_t|(1 - \eta)$. It is never negative. It goes into its own accumulator and never into the vehicle balance. Kinetic energy is not accumulated at all: assign it from $v_1$.

</details>

<details>
<summary>Reference solution</summary>

```ts
function bookSubInterval(
  ledger: MutableVehicleEnergyLedger,
  forces: Forces,
  v0: number,
  v1Unconstrained: number,
  v1: number,
  h: number,
  massKg: number,
  drivelineEfficiency: number,
): void {
  const dx = 0.5 * (v0 + v1) * h; // the distance the integrator moved the car
  const tractiveJ = forces.tractiveN * dx;
  ledger.tractiveWorkJ += tractiveJ;
  ledger.aeroWorkJ += forces.aeroN * dx;
  ledger.rollingWorkJ += forces.rollingN * dx;
  ledger.gradeWorkJ += forces.gradeN * dx;
  if (v1 !== v1Unconstrained) ledger.constraintWorkJ += 0.5 * massKg * (v0 + v1) * (v1 - v1Unconstrained);
  // Upstream, not in the vehicle balance. The gears lose energy whichever way the power crosses them.
  ledger.drivelineLossJ += tractiveJ >= 0 ? tractiveJ * (1 / drivelineEfficiency - 1) : -tractiveJ * (1 - drivelineEfficiency);
  ledger.kineticEnergyJ = 0.5 * massKg * v1 * v1; // assigned from the speed, never accumulated
}
```

With it, all 5 tests pass, and `npm run typecheck` and `npm run lint` stay clean (reproduced at [`8687e69`](https://github.com/gwho/animatable/tree/8687e69038ad544c877e32c3bf70ba9b4c8d6b96)). At ff3f11f, before B11 ([#137](https://github.com/gwho/animatable/issues/137)), production used the first formula in both directions and booked a negative loss while the wheels drove the machine.

</details>

**Compare with the merged implementation:** [`addSubIntervalWork`, `energyLedger.ts` L83–102](https://github.com/gwho/animatable/blob/ff3f11ff47960d6ba714f13bc4cc74544f32fbb8/src/physics/energyLedger.ts#L83-L102). Two differences to think about. Production takes the whole `ForceBreakdown` (six fields, including the net force and acceleration it does not use) because that is what the integrator already has; your version asks only for the four forces it books. And production is called from inside the integrator, once per sub-interval, through a sink ([`vehicleDynamics.ts` L361–373](https://github.com/gwho/animatable/blob/ff3f11ff47960d6ba714f13bc4cc74544f32fbb8/src/physics/vehicleDynamics.ts#L361-L373)): the booking function itself cannot know about splits, so *where* it is called decides whether Example C is booked right.

The lesson also sums the works itself: its `sumWorks` is a port of [`ledgerWorkSumJ`, L128–132](https://github.com/gwho/animatable/blob/ff3f11ff47960d6ba714f13bc4cc74544f32fbb8/src/physics/energyLedger.ts#L128-L132) that leaves out the park-pawl and external work. Read both: why is that safe for the lesson's three scenarios, and what would the lesson show if a scenario used the park pawl?

**One more test, for a case the five do not cover.** Book two sub-intervals in a row into the same ledger (Example C's two halves, using the tutorial's numbers) and check the sum of works against the store's $\Delta KE$ = 1,222.591 J. Your inputs are rounded, so choose and justify a tolerance.

Keep the scratch file until the Clean up section.

## Stage 4: Transfer (inventory)

A depot's diesel tank holds **2,000 L** at 08:00. A delivery pump fills it at **600 L/h** until the delivery ends at **14:24**. Vehicles draw **450 L/h** all day. The clerk books the tank once an hour, on the hour, using the flow rates showing on the meters *at that moment* (the end of the hour), times one hour.

1. **Compute** the true level at 18:00.
2. **Book** the day the clerk's way. How far is the 18:00 book from the truth, and which hour is wrong?
3. **Fix** the booking the way the ledger does, and show the books close.
4. **Overnight** the vehicles keep drawing 450 L/h and nothing refills the tank. When does it run dry, and what should the 20:00–21:00 booking say?

<details>
<summary>Answer</summary>

1. In: 600 × 6.4 h = 3,840 L. Out: 450 × 10 h = 4,500 L. Level: 2,000 + 3,840 − 4,500 = **1,340 L**.
2. Every hour books 600 − 450 = +150 L while the pump runs at the end of the hour, and −450 L afterwards. The 14:00–15:00 hour ends with the pump off, so it books −450 L and misses the 0.4 h × 600 = 240 L delivered before 14:24. The book says **1,100 L, 240 L short**. This is Example C: the flow changed inside the booking interval, and the end-of-interval rate cannot see what happened before the change.
3. **Split the hour at the event:** book 14:00–14:24 at +600 − 450 L/h and 14:24–15:00 at −450 L/h. Every hour then books exactly what flowed, and the book closes at 1,340 L. Shorter booking intervals do not cure the clerk's method: with 30-minute bookings the 14:00–14:30 interval still misses the same 240 L, and with 20-minute bookings the 14:20–14:40 interval misses 40 L. The error depends on where the event falls inside its interval, not on the interval's length, like the ICE's end-of-step estimate in the lesson's step-size explorer.
4. 1,340 / 450 = 2.978 h after 18:00: the tank runs dry at **20:58:40**. At 20:00 it holds 440 L, so the 20:00–21:00 hour can draw only **440 L**, not 450 L: **10 L of demand goes unmet**. Book it as its own line ("unmet demand, 10 L"), computed from the clamp, like the constraint work of a stopping car, and not as a balancing figure that makes the book close whatever happened.

Reproduced by: *Slice 10: lab 10 quoted numbers* (stage 4) in `scripts/__tests__/slice-10-numbers.test.mjs`.

</details>

**Where else this shape appears:** anywhere a running total is kept in intervals while the rates change inside them. In inventory, a stock ledger booked per day while a delivery lands mid-day. In data processing, bytes counted per minute while a stream's rate changes mid-minute; a sampled counter misses the burst. In financial modelling, interest accrued per month on a balance that changes mid-month (day-count accrual exists to split the period at each balance change). Two rules carry over from the energy ledger: split the interval at every event, and book each clamp or correction from its own formula, so that a residual can still catch a mistake.

## Clean up

```sh
git checkout -- src
git clean -n src   # lists your scratch files; delete them, e.g. rm src/physics/__tests__/lab10-ledger.test.ts
git status --short src   # must print nothing
```
