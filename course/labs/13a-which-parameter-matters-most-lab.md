# Lab 13a: Which Parameter Matters Most?

> **Pinned commit:** [`378c5c8`](https://github.com/gwho/animatable/tree/378c5c80fe9d7f076bca1b41a61f7c0fca32d526). Line numbers below refer to it. Parameters are injected through `SimParams` (P1, [ADR 0007](https://github.com/gwho/animatable/blob/378c5c80fe9d7f076bca1b41a61f7c0fca32d526/docs/adr/0007-sim-params.md)). "Before B9" is the model at `a656374`, frozen in the historical fixture `scripts/historical/before-b9-mass-elasticity.json` (added by this slice).
>
> **Purpose:** build and verify. **Runner:** Vitest for `src/**/__tests__/**/*.test.ts` (your scratch test in stage 3); `node --test` for the course-number script.
>
> **Start clean:** `git status --short src` must print nothing. **Rule:** nothing you change here gets committed. When done: `git checkout -- src && git clean -n src`, then delete the scratch files it lists.
>
> **Course map:** [HTML](../index.html#slice-13a) · [Tutorial](../tutorials/13a-which-parameter-matters-most.md) · [Lesson](../lessons/0013a-which-parameter-matters-most.html)

About 30 minutes: stages 1–3 are increment 3 (15 min, plus 5 min for check 3) and stage 4 belongs to increment 4 (with the tutorial's §4 and check 4).

The variables are the same as in the tutorial and lesson:

| Symbol | Meaning | SI unit | Code name |
| --- | --- | --- | --- |
| $p$ | A parameter; here the mass $m$ | kg | `massKg` |
| $p_0$ | The parameter's base value, 1,650 kg | kg | `VEHICLE_PARAMS.massKg` |
| $y$ | An output: 0–100 km/h time, 400 m time (ET) or trap speed | s or m/s | `t100`, `et`, `trap` |
| $h$ | Relative perturbation: the runs use $p_0(1 \pm h)$ | 1 | `h` |
| $E$ | Elasticity, $(\Delta y/y)/(\Delta p/p)$ | 1 | `e` |

**Sign convention:** $E > 0$ means the output grows with the parameter (a heavier car takes longer); $E < 0$ means it shrinks (a heavier car crosses the line slower). Keep the sign: it carries half the meaning.

## Stage 1: Prediction (fully worked, then your turn)

**(a) The ICE's 400 m time (worked).** Three runs at 60 Hz, full throttle from rest, all other parameters default:

| Mass | 1,633.5 kg ($-1$ %) | 1,650 kg | 1,666.5 kg ($+1$ %) |
| --- | --- | --- | --- |
| ICE ET | 14.113534 s | 14.162139 s | 14.210455 s |

$E = (14.210455 - 14.113534)/(2 \times 0.01 \times 14.162139)$ = 0.096921 / 0.283243 = **0.342**. The constant-power law (tutorial Equation 5) predicts $\tfrac13$. The ICE is above it because it does not run at constant power from rest: the launch pulls it towards ½, as it does the EV (0.389 with road load off). Measured on copies of the model (number tests): with road load off and shifts shortened to 1 ms, 0.374; with the real 0.3 s shifts, 0.344; with road load, 0.342. The fixed shifts pull it down by about 0.03, the road load by about 0.002.

**(b) The ICE's trap speed (your turn).** Before you calculate, predict: what sign, and roughly what size? Then calculate from the same three runs:

| Mass | 1,633.5 kg | 1,650 kg | 1,666.5 kg |
| --- | --- | --- | --- |
| ICE trap speed | 44.300403 m/s | 44.159611 m/s | 44.020612 m/s |

<details>
<summary>Answer</summary>

Prediction: negative (heavier is slower at the line), close to the constant-power law's $-\tfrac13$.

$E = (44.020612 - 44.300403)/(2 \times 0.01 \times 44.159611)$ = −0.279791 / 0.883192 = **−0.316795**, about $-0.317$. Smaller in size than $\tfrac13$, like the EV's −0.304: aerodynamic drag does not depend on mass, so it takes a share of the power that a heavier car cannot "dilute"; the tutorial's ladder (§3, after Equation 5) has the breakdown for the EV.

**Confirm:** `node --test --test-name-pattern="lab stage 1" scripts/__tests__/slice-13a-numbers.test.mjs`.

</details>

## Stage 2: Diagnose (two ways to get a wrong elasticity)

### (a) The old artefact, from the fixture

Research report R2 quoted the ICE's 0–100 km/h mass elasticity as 0.955. The fixture rebuilds the "before B9" model from `a656374` and records the 0–100 km/h time at each perturbation. Three of its rows (60 Hz):

| $h$ | $t(m_0(1+h))$ | $t(m_0)$ | $t(m_0(1-h))$ |
| --- | --- | --- | --- |
| 0.1 % | 6.015460 s | 6.010885 s | 6.004190 s |
| 0.5 % | 6.035819 s | 6.010885 s | 5.983798 s |
| 1 % | 6.067196 s | 6.010885 s | 5.952446 s |

**Predict first:** if the time depended smoothly on mass, how would the three elasticities compare? Then compute them, and the two one-sided changes $t(m_0(1+h)) - t(m_0)$ and $t(m_0) - t(m_0(1-h))$ in milliseconds.

<details>
<summary>Answer</summary>

| $h$ | $E$ | Up (ms) | Down (ms) |
| --- | --- | --- | --- |
| 0.1 % | **0.937** | 4.574 | 6.696 |
| 0.5 % | **0.865** | 24.933 | 27.087 |
| 1 % | **0.955** | 56.311 | 58.440 |

A smooth curve gives nearly the same $E$ at all three sizes and nearly equal up and down changes (today's model: 0.920, 0.921, 0.921). Here $E$ jumps by 0.09 between neighbouring $h$, and the up and down changes differ by about 2 ms, a large fraction of a 0.1 % change (5.5 ms). The cause is the one in the tutorial's "Why 0.955 was wrong": before B9 each upshift started on the next 60 Hz step boundary, so the time responded to mass in steps rather than smoothly. **R2's 0.955 was one sample of a noisy function**; no single $h$ was "right". Diagnosing it needs exactly this table: the same elasticity at several $h$. Reproduced by: *Slice 13a, lab stage 2* in `scripts/__tests__/slice-13a-numbers.test.mjs`.

</details>

### (b) Put a quantisation back

The store records the 400 m time inside the step that crosses the line ([`recordQuarterMile`, `simulationStore.ts` L192–200](https://github.com/gwho/animatable/blob/378c5c80fe9d7f076bca1b41a61f7c0fca32d526/src/physics/simulationStore.ts#L192-L200)). Apply this one-line change to L197 (do not commit it), so the time is the end of the crossing step instead:

```diff
-    timeS: stepStartS + frac * dt,
+    timeS: stepStartS + dt,
```

**Predict first:** which tests fail? Will the fingerprint notice? What will the EV's ET elasticity be at $h$ = 0.01 %, and at $h$ = 1 %? Then:

1. Run `npx vitest run` and read the names of the failing tests.
2. Print the elasticities from your sabotaged tree:

   ```sh
   node -e "import('./scripts/lib/physics-bundle.mjs').then(async ({ loadPhysics }) => { const { elasticities } = await import('./scripts/lib/slice-13a-elasticity-data.mjs'); const P = await loadPhysics(); for (const h of [0.0001, 0.001, 0.01, 0.05]) { const r = elasticities(P, 'massKg', h); console.log(h, r.e.ev.et.toFixed(6), r.e.ice.et.toFixed(6), r.base.ev.et); } })"
   ```

3. Revert with `git checkout -- src/physics/simulationStore.ts`.

**Failing tests (reproduced at 378c5c8 with `npx vitest run`, by hand: the count is not in the number tests):** 6 of 330:

- `physics.test.ts` (1): "records each vehicle once per run, interpolated, and clears on reset", the dedicated test;
- `baselines.test.ts` (1): the 400 m characterisation;
- `quarterMileLabel.test.ts` (1): the label of the record the 60 Hz store produces;
- `params.test.ts` (2) and `shiftEvent.test.ts` (1): the whole-state fingerprints.

<details>
<summary>Answer</summary>

| $h$ | EV ET $E$ (sabotaged) | ICE ET $E$ (sabotaged) | Today (EV, ICE) |
| --- | --- | --- | --- |
| 0.01 % | **0** | **0** | 0.379, 0.342 |
| 0.1 % | **0** | **0.588** | 0.379, 0.342 |
| 1 % | **0.375** | **0.353** | 0.379, 0.342 |
| 5 % | **0.375** | **0.353** | 0.379, 0.342 |

The EV's base ET becomes 13.35 s: a whole number of 60 Hz steps (801 × 1/60). At $h$ = 0.01 % the heavier and lighter cars cross the line in the same step, so they report the same time and $E = 0$: the estimator sees no change at all. At 0.1 % the ICE's two runs land one step apart, and $E = (1/60)/(2 \times 0.001 \times 14.1667)$ = 0.588, a single step divided by a tiny $2h$. At 1 % and 5 % the numbers look plausible, which is the dangerous part: a single $h$ would have hidden the bug. The same check as (a) finds it: **compute $E$ at several $h$; a correct, smooth model gives the same answer at all of them.**

The dedicated test names the property (the record is interpolated); the fingerprints say only that something moved.

</details>

## Stage 3: Reconstruct (TDD, red first)

- **Problem:** write `elasticity(run, p0, h)`: the central-difference elasticity (tutorial Equation 2) of a function `run(p)` at `p0`, with relative perturbation `h`.
- **Starting interface:** create the scratch file `src/physics/__tests__/lab13a-elasticity.test.ts` (Vitest collects it; do not commit it) with this content:

```ts
import { describe, expect, it } from 'vitest';
import { createSimulationStore } from '../simulationStore';

/**
 * Your estimator: the elasticity of run(p) at p0, by the central difference with relative step h.
 * Start from this stub; it returns 0 on purpose (red first). The underscores keep
 * `npm run typecheck` quiet about the unused stub parameters; drop them when you use them.
 */
function elasticity(_run: (p: number) => number, _p0: number, _h: number): number {
  return 0;
}

/** The EV's 0–100 km/h time (s) at mass m, full throttle from rest at 60 Hz, interpolated inside the crossing step. */
function evZeroTo100(m: number): number {
  const store = createSimulationStore({ params: { vehicle: { massKg: m } }, initialControls: { throttle: 1 } });
  const ev = store.getMutableState().ev;
  const target = 100 / 3.6;
  let t = 0;
  let prev = 0;
  for (;;) {
    store.step(1 / 60);
    t += 1 / 60;
    if (ev.velocityMps >= target) return t - 1 / 60 + (target - prev) / (ev.velocityMps - prev) / 60;
    prev = ev.velocityMps;
  }
}

describe('lab 13a: elasticity', () => {
  it('a straight line through the origin, y = 7p, has elasticity 1', () => {
    expect(Math.abs(elasticity((p) => 7 * p, 3, 0.01) - 1)).toBeLessThan(1e-12);
  });

  it('a power law y = 3·p^0.5 has elasticity 0.5 (central difference error ~ h²/16)', () => {
    expect(Math.abs(elasticity((p) => 3 * Math.sqrt(p), 2, 1e-3) - 0.5)).toBeLessThan(1e-6);
  });

  it('a falling power law y = p^(−1/3) has elasticity −1/3 (the sign is kept)', () => {
    expect(Math.abs(elasticity((p) => p ** (-1 / 3), 5, 1e-3) + 1 / 3)).toBeLessThan(1e-6);
  });

  it('it is dimensionless: changing the units of y or p does not change it', () => {
    const a = elasticity((p) => p * p + 4, 2, 1e-3);
    const b = elasticity((q) => 100 * ((q / 1000) ** 2 + 4), 2000, 1e-3); // the same function, p in thousandths, y in hundredths
    expect(Math.abs(a - b)).toBeLessThan(1e-9);
    expect(a).toBeGreaterThan(0.5); // and it is not the trivial 0
  });

  it('rejects h outside (0, 1) and a zero output, instead of returning a silent NaN or Infinity', () => {
    expect(() => elasticity((p) => p, 1, 0)).toThrow(RangeError);
    expect(() => elasticity((p) => p, 1, 1)).toThrow(RangeError);
    expect(() => elasticity(() => 0, 1, 0.01)).toThrow(RangeError);
  });

  it('the EV, through SimParams: 0–100 km/h mass elasticity 1.023 at h = 1 % (tutorial Example A)', () => {
    expect(Math.abs(elasticity(evZeroTo100, 1650, 0.01) - 1.023179)).toBeLessThan(5e-7);
  });
});
```

**Red.** Run `npx vitest run src/physics/__tests__/lab13a-elasticity.test.ts`. The stub fails **6 of 6**.

**Green.** Write the body from Equation 2: check `h`, run the base case once and check it, then the two perturbed runs. Throw a `RangeError` with a message that names the bad value. The central difference with both guards passes **6 of 6**.

**Break it on purpose.** Try the forward difference and the raw derivative (required); the other two rows are optional. Predict first which tests each fails, then run:

| Body (after the guards) | Tests failed (measured) |
| --- | --- |
| `(run(p0 * (1 + h)) - run(p0 * (1 - h))) / (h * y0)`: forgets the 2 | 4 of 6: the three power laws and the EV |
| `(run(p0 * (1 + h)) - y0) / (h * y0)`: the forward difference | 3 of 6: $\sqrt p$, $p^{-1/3}$ and the EV |
| `(run(p0 * (1 + h)) - run(p0 * (1 - h))) / (2 * h * p0)`: the raw derivative | 5 of 6: all but the guard test |
| The right formula with no guards | 1 of 6: the guard test |

**Compare with the lesson's port** (contract R16.3): lesson 0013a's script has a block between `PORT-BEGIN` and `PORT-END` with a hand-ported `centralElasticity(yUp, yDown, y0, h)` and `logSlope`. Read it next to your function: the port takes the three outputs already computed, yours takes the function. Which design makes it easier to run the base case once and share it between several parameters (Slice 13b)? The slice's number tests run the port against the data script: `node --test --test-name-pattern="hand port" scripts/__tests__/slice-13a-numbers.test.mjs`.

Keep the scratch file until the Clean up section.

### Check 3 (end of increment 3)

1. **Explain** (objective 1). The forward difference passes "a straight line has elasticity 1" but fails "$\sqrt p$ has elasticity 0.5". Why does a straight line not tell the two formulas apart?
2. **Hand-calculate** (objective 2). The forward and backward differences for the EV's 0–100 km/h time at $h$ = 1 % are 1.023262 and 1.023096. What is their mean, and why?
3. **Read code** (objective 4). The raw-derivative body passes only the guard test. The dimensionless test rescales $p$ by 1,000 and $y$ by 100. Why would rescaling both by the same factor (say 1,000 each) have let the raw derivative pass it?
4. **Predict a change** (objective 3). Stage 2(b) gives $E$ = 0.588 for the ICE's ET at $h$ = 0.1 %. Predict the sabotaged value at $h$ = 0.2 % if the two runs again land exactly one step apart, then say why the prediction might fail.
5. **Spot a wrong implementation** (objective 4). A colleague's estimator returns 0.000 for the EV's ET at $h$ = 0.01 %. List two different causes that would give this, one in the estimator and one in the model.
6. **Where the model fails.** Your test pins 1.023179 for the EV. What would make that number change without any bug in your estimator?

<details>
<summary>Answers</summary>

1. For $y = cp$ the forward difference is $(c p_0(1+h) - c p_0)/(h \cdot c p_0) = 1$ exactly: a straight line through the origin has no curvature, so the one-sided error term (proportional to the second derivative) is zero. A curved function such as $\sqrt p$ exposes the $O(h)$ error: $(\sqrt{1.001} - 1)/0.001$ = 0.49988, outside $10^{-6}$ of 0.5.
2. $(1.023262 + 1.023096)/2$ = **1.023179**, the central difference. The central difference is exactly the mean of the forward and backward ones, which is why their first-order errors (equal size, opposite sign) cancel.
3. The raw derivative $dy/dp$ has units of $y$ per unit of $p$, so it changes by the ratio of the two scale factors. Rescaling both by 1,000 leaves that ratio at 1, so the derivative would not change either, and the test could not tell it from a dimensionless quantity (measured: with equal factors the raw derivative fails 4 tests, not 5). A test meant to prove "dimensionless" must rescale $y$ and $p$ by different factors.
4. One step over $2h \cdot y_0$: $(1/60)/(2 \times 0.002 \times 14.1667)$ = **0.294** (measured on the sabotaged tree: 0.294118). It might have failed because whether the two runs land in the same step, one step apart or two steps apart depends on where the grid falls; that unpredictability is the symptom.
5. In the estimator: running both perturbed cases at the same parameter (for example `p0 * (1 + h)` twice), or using an `h` so small that the change rounds away. In the model: an output that only takes values on the step grid (stage 2(b)), so both runs report the same step.
6. A change to the model or to the measurement: the step rate (the lesson's §4: 1.023179 at 60 Hz, 1.022211 at 960 Hz, both at $h$ = 1 %), the interpolation of the 100 km/h crossing, or a physics change that moves the EV's force curve. The test pins the estimator *and* today's simulator; that is why the slice's number tests rebuild every quoted value from the store rather than trusting the page.

</details>

Reproduced by: *Slice 13a, lab check 3* in `scripts/__tests__/slice-13a-numbers.test.mjs`.

## Stage 4: Transfer (a delivery route with fixed stops)

A delivery van's route takes 120 min of driving, proportional to the distance, plus 60 min of stops that do not depend on the distance (8 stops of 7.5 min). This is the ICE's 0–100 km/h time in another costume: the driving time scales with the parameter, the stops do not, like the fixed 0.3 s shifts (tutorial Example C).

1. **Elasticity to distance.** What is the elasticity of the total route time to the route distance? What does it become if the company adds 8 more stops of 7.5 min each?
2. **A batch job.** A nightly job takes 2 s to start plus 4 ms per record. What is the elasticity of its run time to the number of records at 1,000 records, and at 10,000?
3. **A warning sign.** A colleague measures the job's elasticity at 1,000 records by running it at 990 and 1,010 records and gets 0.62; at 999 and 1,001 records they get 1.4. What do you suspect, and how would you check?

<details>
<summary>Answer</summary>

1. $T = 120 + 60$ min; only the 120 min scale with distance, so $E = 120/180$ = **0.667**. In general, for $T = a\,p + b$, $E = a p_0/(a p_0 + b)$: the share of the output that scales with the parameter. With 16 stops, $T = 120 + 120$ and $E = 120/240$ = **0.5**: more fixed time dilutes the sensitivity.
2. At 1,000 records: 4 s of the 6 s scales, so $E = 4/6$ = **0.667**. At 10,000: $40/42$ = **0.952**. The same job has a different elasticity at a different base point: an elasticity is **local**, a property of the function *at* $p_0$, not of the job.
3. A quantised or noisy measurement: the formula gives 0.667 for any $h$, so the two estimates should agree, and both are wrong (0.62 and 1.4). The ±0.1 % estimate (1.4) is dividing a few milliseconds of timer resolution or run-to-run noise by a tiny $2h$, the same symptom as stage 2. Check by measuring at several $h$, repeating each run, and comparing the change in time with the timer's resolution.

Reproduced by: *Slice 13a, lab stage 4* in `scripts/__tests__/slice-13a-numbers.test.mjs`.

</details>

**Where else this shape appears:** any output that is a sum of a part that scales with a parameter and a part that does not: a flight's door-to-door time against cruise distance, a web page's load time against payload size (latency plus bandwidth), a build's duration against the number of files. Two rules carry over: the elasticity is the scaling part's share of the total, and a sensitivity measured at one $h$ is not trustworthy until it agrees with the same sensitivity at another $h$.

## Clean up

```sh
git checkout -- src
git clean -n src   # lists your scratch files; delete them, e.g. rm src/physics/__tests__/lab13a-elasticity.test.ts
git status --short src   # must print nothing
```
