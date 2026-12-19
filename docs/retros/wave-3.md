# Wave 3 retrospective

- **Date:** 2026-12-19
- **Scope:** the ten Wave 3 PRs merged into `master` between 2026-12-15 and 2026-12-19, ending at [`9732d36`](https://github.com/gwho/animatable/commit/9732d36) (Slice 11). Carries on from the [Wave 2 retro](wave-2.md).
- **Method:**
  - the PR histories and their approval reports;
  - the 48 CI and 14 Pages runs since 2026-12-15;
  - a fresh mutation probe at `9732d36`;
  - eight extra mutants of the code Wave 3 added (§C);
  - a local timing run of the Vitest suite.

  The retro skill's categories were applied by hand: the skill was not installed in this session.

Priorities and effort use the Wave 0 scale:

- **Priority:** P0 blocks everything; P1 resolve before the affected Phase 2 work; P2 improve during Phase 2; P3 later.
- **Effort:** S ≤ 1 h; M ≤ half a day; L more.

## What happened

| PR | Issue | Merge commit | Commits | Size | Integration notes |
| --- | --- | --- | --- | --- | --- |
| W3-0 Wave 2 retro #73 | #72 | `229b6cb` | 5 | +170 / −26, 4 files | Contract R13.5a, R20.5–R20.7 |
| W3-7 axe in CI #75 | #49 | `d79845f` | 8 | +323 / −15, 14 files | #74 closed; its planted-violation run proved the gate goes red |
| W3-4 mutant tests #77 | #76 | `b906aaa` | 9 | +451 / −25, 7 files | 40/40 dedicated kills; probe reports R20.7 classes |
| B8 angles roll with distance #79 | #78 | `d5607cd` | 6 | +112 / −15, 7 files | Fingerprint re-pinned (R20.5). **Master CI went red** (below) |
| B9 sweep timeout #87 | #86 | `c952614` | 1 | +4 / −1, 1 file | 30 s per-test timeout for the rate sweep; assertions unchanged |
| B10 exact lag #81 | #80 | `7694ca4` | 8 | +153 / −5, 6 files | Re-pinned to the combined B8 + B10 fingerprint `4dec5206…` |
| B9 + Slice 09 update #83 | #82 | `b958530` | 7 | +936 / −108, 18 files | Store event loop, ADR 0010, first historical fixture |
| S2 energy ledger #85 | #84 | `ff3f11f` | 8 | +830 / −10, 10 files | ADR 0011; state trace byte-identical |
| Slice 10 #89 | #88 | `a5e4bad` | 7 | +1,676 / −6, 10 files | Four R1.3 exceptions, approved for Slice 10 only |
| Slice 11 #91 | #90 | `9732d36` | 11 | +2,819 / −9, 13 files | No R1.3 exceptions; 13 CodeRabbit findings handled before merge |

Every merge was approved by the owner, used a merge commit with the `sha` precondition, and was followed by checks on `master` CI, the Pages deploy and the live site.

On `9732d36`:

- `npm run verify` exits 0, with 330 Vitest tests.
- `test:scripts` passes 240 tests.
- `verify:historical` reproduces both fixtures exactly.
- `test:a11y` reports 0 violations on 14 pages at 320 and 1280 px.

## A. Effectiveness and time cost of R12.1 in full

R12.1 asks for a six-skill check at the end of *each increment*.

| Slice | Checks | Where | R1.3 exception stated |
| --- | --- | --- | --- |
| 08 | 1 | End of the tutorial | **No** (found by this retro) |
| 09 | 1 | End of the tutorial (plus a lesson quiz) | No |
| 10 | 1 | End of the tutorial (plus a lesson quiz) | Yes, approved for Slice 10 only |
| 11 | 4 | One per increment: tutorial §3, lesson §7, lab stage 3, end of the tutorial | Not needed |

- **Cost to the learner.** Slice 11 kept the same 75-minute budget as Slices 08–10 and placed each check inside its increment's 15–20 minutes. Nothing was cut to make room. The minutes per check are an author estimate, as all slice budgets still are (F-12).
- **Cost to the author.** Each extra check is six questions with reasoned answers (R12.3), and each answer quoting a number needs a number test (R13.1). Slice 11 has 52 number tests against 30 in Slice 10; the checks account for part of the difference, and so do the larger fixture and sabotage tests.
- **Effectiveness: not yet measurable.** No learner answers have been submitted for any slice. That is the only evidence that could show whether per-increment checks beat one check at the end. Until there is some, the case for R12.1 in full is the teaching policy's (Q4): a learner who stops after increment 2 still meets a check.
- **What the full rule did catch.** Writing Check 3 at the end of the lab forced the late-locator debugging task to state which tests it expects to fail. That is now in the lab, and it was missing from the plan.
- **Finding W3-1:** Slice 08 also ends with a single check but states no exception. It predates the Slice 10 discussion, so it was not waived on purpose. It is recorded, not reopened: Phase 1 and merged slices are not rewritten retrospectively (contract §1 table).

**Recommendation:** keep R12.1 as written. Slice 11 shows that four checks fit the budget. Revisit with evidence after the owner has completed one slice's checks (§F, W3-2).

## B. CI reliability, performance monitoring and deployment gating

- **Reliability.** Since 2026-12-15 there have been 48 CI runs and 14 Pages deploys. There were three non-successes:
  - **Planted failure.** A failure on `ci/axe-in-ci` was deliberate: #74's planted violation proved the gate goes red.
  - **Cancelled run.** A run on Slice 11 was cancelled when a newer push superseded it.
  - **Real failure.** `master` went red at `d5607cd` (#86). The B9 rate sweep (30–7,680 Hz, about 245,000 steps) hit Vitest's 5 s default. The same tree had passed in 2.5 s, and CI durations ranged from 2.5 to 5.9 s. #87 gave that one test a 30 s budget and kept the assertions. Every Pages deploy succeeded.
- **Performance today.**
  - The `Physics unit tests` job took 12 to 41 s per run (median about 18 s); its slowest run was the first push of Slice 11.
  - Locally, the whole suite's test time is about 5.9 s. The rate sweep is the slowest test at about 1.1 s, then three fingerprint tests of 0.28–0.36 s each.
  - No trend is recorded anywhere. The owner's 2026-12-17 rules (keep correctness and performance tests separate, track the timing of slow tests, avoid global timeout increases, investigate slowdowns on their own) are not yet implemented.
- **Deployment gating.**
  - `deploy.yml` runs on every push to `master` and repeats typecheck, unit tests, lint, docs lint, HTML/MathML lint and the build. It does **not** run `test:scripts` (the course number tests) or `test:a11y`, and it does not wait for `ci.yml`. A push that broke a course number or accessibility would deploy, and CI would go red only afterwards.
  - In Wave 3 every merge was preceded by green CI on the PR head, so this never happened. The safeguard is the merge procedure (R18.7), not the workflow.

## C. Mutation coverage and remaining testing weaknesses

**The probe (R20.7) at `9732d36`:**

- **With the fingerprint:** 40 dedicated, 0 fingerprint-only, 0 survived, 0 equivalent, 0 invalid.
- **With `--without-fingerprint`:** 40/40 dedicated.

`src/physics` has not changed since `ff3f11f`, so this confirms the Wave 3 integration result. W3-4 moved M8, M12, M13, M27, M33 and M34 from survived or fingerprint-only to dedicated. M34 is not the same patch across that history: B8 (#79) redefined it (it now substitutes speed for the new distance increment, because the rotor no longer integrates ω·dt), so Wave 2's fingerprint-only result belongs to the earlier patch.

**The 40 mutants predate Wave 3, and the event code.** None of them touches the code Wave 3 added, the store's event loop and `upshiftCrossingS` (B9) and `energyLedger.ts` (S2), or the crossing locator and classifier that B3 added in Wave 1 (#57) and Slice 11 teaches. To measure that gap, eight ad-hoc mutants of the event and ledger code were run against the Vitest suite (330 tests, the suite the probe uses) at `9732d36` (raw output in the project's retro notes):

| Mutant | Change | Result |
| --- | --- | --- |
| W1 | `MAX_ICE_EVENTS_PER_STEP` 4 → 1 | **Survived Vitest. Not equivalent** (corrected 2026-12-19). A shift already running can end inside a step and leave enough of it for the next upshift onset, so one step can hold two events. Reproduced on `9732d36` through the public store API: full throttle, `setVehicleSpeed(16)`, `step(0.1)`, `step(0.1)`, `step(0.05)`, `setVehicleSpeed(iceUpshiftSpeedMps(2) − 0.02)`, `step(0.1)`. With the cap at 4 the ICE ends that step shifting with 0.259144 s left; with the cap at 1 it is not shifting, so the onset is lost to that step. The first draft of this retro called the mutant "probably equivalent" because a shift (0.3 s) outlasts the largest step (0.1 s); that argument forgot that the shift can start in an earlier step |
| W2 | Upshift onset `s <= dt` → `s < dt` | **Survived Vitest and `test:scripts`**. Not equivalent: in gears 2 and 4, rpm recomputed from $v^*$ is 9.1 × 10⁻¹³ below 6,200, so a step ending exactly on $v^*$ would start the shift a step late (Slice 11 finding) |
| W3 | Repelling tie-break picks outside | 1 Vitest test fails |
| W4 | On-boundary check removed | 26 fail |
| W5 | Slide remainder distance halved | 8 fail |
| W6 | Ledger rolling work drops Δx | 21 fail |
| W7 | Driveline loss sign flipped | 3 fail |
| W8 | Crossing at the step end (Slice 11's S1) | 13 fail |

**Remaining weaknesses:**

- **Neither W1 nor W2 has a behavioural test.** W2 has no guard at all: a regression would pass CI. W1 fails CI only through a source-text assertion in `test:scripts` (`slice-11-numbers.test.mjs` checks the line `const MAX_ICE_EVENTS_PER_STEP = 4;`), which catches an edit to the constant but not a change to how the loop uses it. W1 was first judged equivalent by reasoning alone, and the reasoning was wrong (see the table). The cap and the onset comparison are the boundaries Slice 11 teaches.
- **The repelling tie-break is guarded by two tests, one per suite:** one Vitest test (`torqueCliff.test.ts`, the only one the probe runs, hence W3's "1 test fails") and one `test:scripts` test (`slice-11-numbers.test.mjs`).
- **No energy-ledger test can see an event-timing bug.** Under S1 and S2 the ledger residual stays below 1e-6 J, and only the B3 and B9 tests catch them. This is by design, since conservation is not accuracy, but nothing in the suite says so.
- **Each fingerprint guards a whole run in one hash.** All six fingerprint-only mutants now have dedicated tests, but a re-pin still needs R20.5's manual evidence.
- **Lessons are not exercised by CI.** Lessons are checked by number tests and axe, but their interactive behaviour was verified only by Playwright scripts kept outside the repository (F-10 again). The CodeRabbit findings on Slice 11's crossing locator (a wrong path above $v_b$; a stale plot on invalid input) are bugs no test could have caught.

## D. Historical fixture reproducibility

| Fixture | Pinned commit | Reproduced |
| --- | --- | --- |
| `before-b9-quarter-mile.json` | `a656374` | Exactly, 2026-12-19 |
| `before-b3-torque-cliff.json` | `0b0612e` | Exactly, 2026-12-19 (regenerated in #91 for its verification text; results unchanged) |

- **What works.**
  - `git archive <sha> src/physics` plus `loadPhysicsFrom` rebuilds the old engine without a checkout, and `verify:historical` compares every result, parameter, step size and the source commit.
  - In CI, `historical-fixtures.test.mjs` checks each frozen file's structure, and each slice's number tests check its quotes, without network access or history.
- **What does not.**
  - CI clones at depth 1, so the pinned commits are absent and `verify:historical` never runs automatically. A change to the bundler, or to Node's floating-point behaviour, would only show up when someone runs it by hand.
  - The fixture records its Node version, but nothing compares it. Determinism is claimed for one JS engine only (ADR 0002).
  - Until #91, the fixtures' verification text overstated what was compared. CodeRabbit found it.

## E. Lessons from numerical and independent reviews

| Review | What it caught that nothing else did |
| --- | --- |
| Independent number review (R13.5) | Slice 10: a wrong model limit (grade clamp 12 % vs 15 %), a misleading "9 J off", a fading order that broke the contract. Slice 11: a sliding-step count (41 vs 42), a missing variable table, a reversed description of quarter-mile detection |
| Signed-quantity check (R13.5a) | Slice 11: the two labels on $t_c$ (exact in the scheme vs an engineering assumption about the model) had to be reconciled with the code comment |
| Two-axis review (standards, spec) | Slice 11: hand ports outside the tested `PORT` block; imprecise transversal inequalities; two undisclosed plan deviations |
| Built-in `/code-review` | No important findings on Slices 10 or 11 |
| Owner's hypothesis, tested by experiment | "Crossing at the step end restores chatter" was false. It is a timing bug (S1); chatter needs the sliding rule removed (S2). The slice teaches both |
| CodeRabbit (advisory, R18.8) | 13 findings on #91, 12 fixed, one answered. The important ones: lesson 0011 had **no MathML**, breaking R17.2, and `validate-mathml` passes a page with no `<math>`; the locator showed a wrong path above $v_b$; "repelling cannot happen" and "a strict onset test starts the shift a step late" overstated the code |

**Lessons:**

- **Numbers are well guarded; claims are not.** Every quoted number had a test, yet five Slice 11 sentences claimed more than the code guarantees. The reviews that caught them asked "what would make this false?". The prompts for the R13.5 and spec reviews should ask that explicitly.
- **A validator that skips silently is a gap.** Lesson 0011 had no MathML at all, so `validate-mathml` had nothing to check and reported success. Phase 2 lessons should fail when they contain no `<math>`.
- **Experiments beat reasoning,** for both the author and the owner. The sabotage result and the rpm round-off (W2) were found by running code, not by reading it. The one mutant this retro judged by reasoning alone (W1) was wrong, and the owner's independent run found it.
- **An external reviewer is worth its noise.** Wave 2 saw CodeRabbit rate-limited on three of five PRs. On #91 it ran twice and was then rate-limited again, but its first pass found real teaching defects.

## F. Findings

No P0 findings.

| ID | P | Finding | Evidence | Impact | Action | Effort |
| --- | --- | --- | --- | --- | --- | --- |
| W3-1 | P3 | Slice 08 ends with one check and states no R1.3 exception | §A table | Contract drift in a merged slice | Record only (no retrospective rewrites) | – |
| W3-2 | P2 | R12.1's effectiveness has no evidence | No learner answers | The rule's cost cannot be weighed | Owner completes one slice's checks; revisit R12.1 then | S (owner) |
| W3-3 | P1 | No test covers the upshift onset at exactly the step end (W2), or the event cap (W1) | §C | A regression contradicting Slice 11 passes CI | Dedicated behavioural tests through the public store API (the W1 scenario above; a crossing landing on a step end for W2), independent of the fingerprint, before Slice 12 | M |
| W3-4 | P2 | The mutation probe has no mutants for the event code (B9, Wave 3; B3, Wave 1) or the ledger (S2) | §C | Coverage of the newest, most subtle code is unmeasured | Add W1–W8 as M41–M48 (kept numbering, R20.7) | S |
| W3-5 | P2 | `deploy.yml` skips `test:scripts` and `test:a11y` and does not wait for CI | §B | A direct push could deploy a broken course | Gate deploy on CI success (`workflow_run`) or add the two jobs | S |
| W3-6 | P2 | No timing trend for slow tests; the 2026-12-17 rules are not implemented | §B; #86 | The next timeout surprise looks like #86 | Record per-test timings from CI as an artifact; separate perf checks from correctness | M |
| W3-7 | P2 | `verify:historical` never runs in CI (depth-1 clone) | §D | Bundler or engine drift goes unnoticed | A weekly or manual workflow with `fetch-depth: 0` | S |
| W3-8 | P2 | `validate-mathml` passes a Phase 2 lesson with no MathML | §E | R17.2 can be broken silently | Fail Phase 2 lessons (0008 onwards) that contain no `<math>` | S |
| W3-9 | P2 | Lesson interactions are verified by Playwright scripts outside the repository | §C; F-10 | Interaction bugs (locator above $v_b$) are not caught by CI | Commit a lesson smoke script under `scripts/` and run it in `course-accessibility` | M |
| W3-10 | P3 | Review prompts check numbers more than claims | §E | Overstated sentences reach review | Add "what would make this false?" to the R13.5 and spec review prompts | S |
| F-7 | P2 | Carry-over: survivors | 40/40 dedicated on the original set | – | Re-run each retro; extend with W3-4 | S per wave |
| F-11 | P2 | Carry-over: Firefox, WebKit, screen readers | #60 | – | Owner-run or a one-off CI step | M |
| F-12 | P2 | Carry-over: slice time budgets uncalibrated | §A | – | Owner's timed walkthrough of one slice (pairs with W3-2) | S (owner) |

## Status of carried findings

| ID | Status at `9732d36` |
| --- | --- |
| F-5 axe in CI | **Closed** (#75) |
| F-6 Research experiments in CI | Open |
| F-7 Mutation survivors | 40/40 dedicated on the original set; event and ledger code not covered (W3-4) |
| F-8 CodeRabbit advisory | Holding (R18.8). Useful on #91, rate-limited again |
| F-10 Lost helper scripts | Recurred: lesson interaction checks (W3-9) |
| F-11 Screen reader and Safari | Open (#60) |
| F-12 Time budget | Open (owner) |
| W2-1 Fingerprint as the only guard | **Closed** (#77, R20.5 applied to B8, B10) |
| W2-2 M8 creep from rest | **Closed** (#77) |
| W2-3 Probe crash counting | **Closed** (#77, R20.7) |
| W2-4 Lab counts drift | Holding (R20.6): Slice 11's sabotage counts are pinned to `a5e4bad` |
| W2-5 axe in CI | **Closed** (#75) |
| W2-6 Skills plugin persistence | Partly: the plugin loads after a restart; `retro`, `teach`, `handoff` and four others were not loaded in the Slice 11 session |
| W2-8 Signed quantities | **Closed** (R13.5a, applied in Slices 10 and 11) |
| Wave 3 timeout rules (2026-12-17) | Open → W3-6 |

## Recommendations for the next waves

1. **Test the boundaries the course teaches** (W3-3, W3-4). When a slice says "this comparison must be `<=`", a test or a mutant should fail if it changes.
2. **Make the deploy depend on what CI checks** (W3-5) before more course pages ship.
3. **Move one-off verification into the repository** (W3-7, W3-8, W3-9): historical fixtures, MathML presence and lesson interactions.
4. **Collect learner evidence before changing course rules** (W3-2, F-12).
5. **Keep the review stack:** an independent number review, a two-axis review, the built-in review, and CodeRabbit when it runs. They overlapped little.
6. **Run sabotages as experiments** before writing what they teach, as Slice 11 did. Ask the same "what would make this false?" of every sentence about code behaviour.
