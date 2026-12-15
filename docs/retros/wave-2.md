# Wave 2 retrospective

- **Date:** 2026-12-15
- **Scope:** the five Wave 2 PRs merged into `master` (B6 #63, Wave 1 retro #65, P1 #69, W1-2 #71, Slice 09 #67), final master [`a656374`](https://github.com/gwho/animatable/commit/a656374). Carries on from the [Wave 1 retro](wave-1.md).
- **Method:** the Wave 0 categories applied to the merged code, the PR histories and the Wave 2 mutation probe (run at `74a6705`, the same physics as `a656374`). The retro skill's categories (navigation, automated checks, coding standards, tool economy, information access) were applied by hand: the skill was not invocable in this session.

Priorities and effort use the Wave 0 scale: **P0** blocks everything; **P1** resolve before the affected Phase 2 work; **P2** improve during Phase 2; **P3** later. Effort: S ≤ 1 h, M ≤ half a day, L more.

## What happened

| PR | Issue | Merge commit | Commits | Size | Integration problems |
| --- | --- | --- | --- | --- | --- |
| B6 #63 | #62 | `9506a8c` | 2 | +84 / −1, 3 files | None |
| Wave 1 retro #65 | #64 | `38a5d8e` | 5 | +274 / −0, 4 files | None |
| P1 #69 | #68 | `6b0772d` | 6 | +539 / −9, 9 files | None |
| W1-2 #71 | #70 | `74a6705` | 4 | +100 / −0, 1 file | None |
| Slice 09 #67 | #66 | `a656374` | 11 | +1,459 / −4, 9 files | `GLOSSARY.md` conflict with #69, `master`'s entries kept first; one axe regression at 320 px fixed before merge (`c80c7b4`) |

B6 merged on 2026-12-14. The other four were ready the same evening and merged on 2026-12-15 within seven minutes, sequentially, each after CI on the updated head (R18.7). On `a656374` CI and the Pages deploy are green: 235 Vitest tests in 19 files and 127 script tests pass, and `npm run verify` exits 0 (re-run for this retro).

## A. Engineering

### What worked

- **A whole-state fingerprint proved P1 bit-identical.** P1's `params.test.ts` hashes every state value after every step across five scenarios and compares it with the hash pinned at `9506a8c` (`ceb49128…`). It passed on every later `master`, so "defaults unchanged" is a test, not a claim.
- **A pure display formatter made B6 small.** `quarterMileLabel.ts` is a pure function with its own tests; the physics did not change and the forward baselines stayed put.
- **Teaching surfaced a physics defect.** Slice 09's convergence study showed the ICE quarter mile converging erratically (ratios 0.571, 2.22). Measuring why turned F17 into a precise finding: the 300 ms interrupt has the right length at 60–480 Hz, but its *start* snaps to a step boundary (B9).
- **The owner's merge gate caught a real inconsistency** in #67: the signed error $e = Q - Q^*$ and the Richardson correction $c = Q^* - Q_{\text{fine}}$ were used with mixed signs. It was fixed across glossary, tutorial, lesson, lab and maths reference, and a number test now pins both signs.

### What was harder than it needed to be

- **The fingerprint cannot tell a regression from a fix.** It fails on any trace change, and it was the *only* thing that caught five mutants (M12, M13, M27, M33, M34). Each of B8, B9 and B10 will change it on purpose.
- **Kill counting is too generous.** `scripts/mutation-probe.mjs` counts any non-zero Vitest exit as "killed", so a mutant that crashes the runner or stops a file importing would count as a kill. The classifier that separates dedicated from fingerprint-only kills lives only in the owner's planning files, not the repository: the F-10 problem again.
- **Lab test counts drift.** The Slice 09 sabotage stage fails 3 of 186 tests at `9506a8c`, 5 of 227 at `6b0772d`, and the suite is 235 at `a656374`. The lab coped by pinning the count to a SHA and naming the failing tests, but nothing tells the next lab author to do the same.
- **axe still runs only by hand.** The `c = …` equation widened lesson 0009 past 320 px; a local axe run caught it (`c80c7b4`), CI would not have. #49 (Phase 1 lessons) has been open since Wave 0.

## B. Verification: mutation probe (F-7)

Re-run at `74a6705` with 235 tests; a kill is *dedicated* when at least one non-fingerprint test fails.

| | Wave 1 (`b47965f`, 179 tests) | Wave 2 (`74a6705`, 235 tests) |
| --- | --- | --- |
| Killed by a dedicated test | 31 | **34** (W1-2 added M21, M22, M38) |
| Killed only by the fingerprint | – | **5**: M12, M13, M27, M33, M34 |
| Survived | 9 | **1**: M8 |

**M8 reassessed: not equivalent.** M8 raises `ZERO_VELOCITY_EPSILON` from 1e-9 to 1e-3 m/s. A car at rest whose net acceleration is below $10^{-3} \times 60 = 0.06$ m/s² (about 99 N on 1,650 kg) then never moves at 60 Hz. A scratch test from rest at 0.03 m/s² gives $v = 0.03$ m/s after 1 s on `master` and $v = 0$ with M8. No test starts the car with a small push. The Wave 1 retro's "probably equivalent" was wrong; W3-4 adds a creep test and a grade-just-past-breakaway test.

## C. Agentic workflow

- **CodeRabbit was rate-limited on three of five PRs** (#63, #65, #71 show "Review limit reached"). R18.8 already makes it advisory, so nothing waited on it.
- **Auto mode refused a local HTTP server,** so subpath checks (`/animatable/course/`) used Playwright request interception. It works, but each run re-wrote the interception script outside the repository.
- **The Matt Pocock skills plugin does not persist.** It had to be reinstalled in this session, and a plugin installed mid-session is not invocable, so its methods are applied by hand and disclosed.

## D. Educational

- **The before/after framing is now a requirement.** Slice 09's ICE example rests on B9 being unfixed; The owner's Wave 3 decision W3-D4 keeps it as a pinned "Before B9" table, shipped in the same PR as the B9 fix, rather than silently re-pinning.
- **The time budgets are still author estimates** (F-12): Slice 09 says 75 min.
- **Fading:** Slice 09 starts objective 3 at independent prediction; whether that step is too steep is untested.

## E. Findings

No P0 findings.

| ID | P | Finding | Evidence | Impact | Action | Effort |
| --- | --- | --- | --- | --- | --- | --- |
| W2-1 | P1 | The fingerprint is the only guard on five mutants and cannot tell a fix from a regression | Probe at `74a6705` (section B) | An intended fix and a regression look identical; a careless re-pin would hide a bug | **W3-D2 (owner, 2026-12-15):** contract R20.5. Dedicated tests for the five in W3-4 | M |
| W2-2 | P1 | M8 is not equivalent; no test covers creep from rest | Scratch test above | A deadband that stops gentle starts would pass CI | W3-4: creep and breakaway tests | S |
| W2-3 | P2 | The probe counts runner crashes as kills; the dedicated/fingerprint classifier is not in the repository | `scripts/mutation-probe.mjs` L88–100 at `a656374`; classifier only in planning files | Inflated, unreproducible kill counts | Contract R20.7; W3-4 moves the classifier into the probe and reports *invalid* runs separately | S |
| W2-4 | P2 | Lab test counts drift with later merges | Lab 09: 186 → 227 → 235 | A lab quoting a bare count goes stale | Contract R20.6: counts are quoted at a pinned SHA and the failing tests are named | S |
| W2-5 | P2 | axe is not in CI | `c80c7b4`; #49 open since Wave 0 | Accessibility regressions reach review or production | W3-7: fix #49 and add axe to CI, separate from physics | M |
| W2-6 | P2 | The skills plugin does not persist between cloud sessions | Reinstalled 2026-12-15 | Skills applied by hand; risk of drift from the methods | **Owner (2026-12-15):** configures plugin availability in the cloud environment. Until then, apply the methods by hand; each new session reports which skills loaded | S (owner) |
| W2-7 | P3 | Subpath browser checks use ad-hoc interception scripts | Wave 2 runs | Checks not reproducible from the repository | W3-7's axe script commits the interception | S |
| W2-8 | P2 | The independent number review (R13.5) recomputed values but did not check that signed quantities are defined the same way everywhere | #67 owner correction | Sign errors can pass review with every number right | **Approved by the owner (2026-12-15):** contract R13.5a, checked by the independent review and recorded in its evidence | S |
| F-7 | P2 | Carry-over: survivors | Section B | – | Re-run at each retro, with R20.7 classes | S per wave |
| F-12 | P2 | Carry-over: slice time budget uncalibrated | No timing | Slices may overrun | Optional timed walkthrough by the owner | S (owner) |

## Owner decisions applied in this PR (2026-12-15)

The owner's Wave 3 decisions are prefixed `W3-` so they are not confused with the Wave 0 docs PRs D1–D4.

| Decision | Where it is applied |
| --- | --- |
| W3-D2: re-pin the fingerprint only in the PR that intentionally changes behaviour, with full evidence | Contract R20.5 |
| W3-D5: reproduce historical numbers from the pinned commit where possible; frozen JSON as the deterministic fallback checked by CI | Contract R20.6 |
| Mutation results in five classes; a crashed runner never counts as a kill | Contract R20.7 |
| W2-8: the independent review verifies signed quantities (definition, direction, consistency, signed vs absolute vs correction, ± and zero examples) | Contract R13.5a |
| W2-6: the owner configures the skills plugin in the cloud environment; until then methods are applied by hand, and the next session reports which skills loaded | Owner action |

## Status of carried findings

| ID | Status at `a656374` |
| --- | --- |
| F-5 axe in CI | Open → W3-7 |
| F-6 Research experiments in CI | Open |
| F-7 Mutation survivors | 34 dedicated, 5 fingerprint-only, 1 survivor (section B) |
| F-8 CodeRabbit advisory | Holding (R18.8); rate-limited on 3 of 5 PRs |
| F-10 Lost helper scripts | Recurred for the classifier (W2-3) |
| F-11 Screen reader and Safari | Open (#60) |
| F-12 Time budget | Open (owner) |
| F-15 Worktree git hazards | Holding: no lost work in Wave 2 |
| W1-1 Scripted interaction checks | Applied (R20.3); no Wave 2 PR changed a control |
| W1-2 Clutch and downshift oracles | **Closed** (#71) |
| W1-3 Exact mutation patches | **Closed** (#65); reused for the Wave 2 probe |
| W1-4 #60 | Open |
| W1-5 DoD per work type | **Closed** (§20) |
