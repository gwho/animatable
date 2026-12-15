# Wave 1 retrospective

- **Date:** 2026-12-14
- **Scope:** the four Wave 1 PRs merged into `master` (B1 #56, B3 #57, Slice 08 #58, B2 #59) and the Phase 2 handover (#61), master [`b47965f`](https://github.com/gwho/animatable/commit/b47965f). Carries on from the [Wave 0 retro](wave-0.md) and closes its items F-7 and F-14 for this wave.
- **Method:** the Wave 0 categories, applied to the merged code and the PR histories, plus a re-run of the 40-mutant probe on `b47965f`.

Priorities and effort use the Wave 0 scale: **P0** blocks everything; **P1** resolve before the affected Phase 2 work; **P2** improve during Phase 2; **P3** later. Effort: S ≤ 1 h, M ≤ half a day, L more.

## What happened

| PR | Issue | Merge commit | Commits | Size | Integration problems |
| --- | --- | --- | --- | --- | --- |
| B1 #56 | #39 | `0b0612e` | 3 | +159 / −7, 3 files | None |
| B3 #57 | #40 | `177dbfb` | 8 | +1,265 / −16, 9 files | `master` merged in before merging |
| Slice 08 #58 | #38 | `1018038` | 15 | +1,394 / −6, 12 files | `GLOSSARY.md` conflict, with `master`'s entries kept first |
| B2 #59 | #41 | `97e79e0` | 10 | +923 / −38, 21 files | None. The merge gate found two defects (below) |
| Handover #61 | – | `b47965f` | 1 | +174 / −1, 2 files | None |

B1, B3 and Slice 08 ran in parallel on independent branches and merged in the planned order within six minutes, under contract R18.7. B2 followed once the owner had decided behaviour B-2. On `b47965f` CI and the Pages deploy are green: 179 Vitest tests and 46 script tests pass.

## A. Engineering

### What worked

- **Failing test first, then the fix, with baselines as a tripwire.** B1 and B3 changed behaviour only where the bug was. The forward-driving T0 baselines in `baselines.test.ts` passed unchanged through all three physics PRs.
- **ADRs for the decisions people would otherwise re-argue.** [ADR 0008](../adr/0008-filippov-step-at-torque-cliffs.md) records the Filippov sliding step and [ADR 0009](../adr/0009-direction-change-inhibit.md) the latched inhibit. Both owner decisions taken during the merge gate went into ADR 0009 in the same PR.
- **A merge gate that drives the real UI.** Before merging B2, interaction probes in Chromium found two defects that unit tests and two `/code-review` passes had missed:
  - Holding Enter on R fired a click on every auto-repeat, which cleared the latch once the car slowed (`905d2af`).
  - Pressing the engaged D again while rolling back on a hill re-judged the gear and dropped the car to N (`fe75294`).
- **Slice 08's number tests bundle the real physics** (`scripts/lib/physics-bundle.mjs`). A physics PR that moves a number the course quotes now fails on purpose.

### What was harder than it needed to be

- **The `GLOSSARY.md` conflict happened again** (#58). This is the known pattern: every PR appends to the same file. R18.7 handled it in minutes, so no change is needed.
- **The T0 mutation patches were never saved.** Only their one-line descriptions were kept, so the F-7 re-run had to rebuild the 40 mutants from those descriptions (W1-3). This is the F-10 problem again, now for a verification asset.
- **Contract §20 does not say which Definition of Done groups apply to a `fix/` or `feat/` PR.** B1–B3 each picked their own subset (W1-5).

## B. Verification: mutation probe re-run (F-7)

The probe was re-run on `b47965f` with the full Vitest suite (179 tests). The mutants were rebuilt from the T0 descriptions, so comparisons with T0 are per mutant and approximate.

| | T0 (84 tests) | Wave 1 (`b47965f`, 179 tests) |
| --- | --- | --- |
| Killed | 29 / 40 | **31 / 40** |
| Newly killed | – | M23 (slip power uses engine rpm only), killed by B1's `clutchSlip.test.ts` and B2's `directionInhibit.test.ts`; M29 (EV throttle squared), killed by `torqueCliff.test.ts` (B3), `overspeedTelemetry.test.ts` (B4) and `directionInhibit.test.ts` (B2) |

All nine survivors survived T0 as well. Each one maps to planned work, except the two clutch-thermal mutants and the downshift threshold:

| Mutant | What it breaks | Planned work that should kill it |
| --- | --- | --- |
| M12 phase-sequence sign swapped | EV phase order (F15) | B7, before Slice 21 |
| M13 pole pairs dropped; M27 `iq` ignores the flux ratio | Electrical angle; FW current (F10–F12) | feat P8 Motor v2 |
| M33 wheel angle sign; M34 rotor angle without `dt` | Display angles (F16) | B8, before Slice 11 |
| M21 clutch heat capacity halved; M22 clutch cooling sign | Clutch temperature | **None planned** (W1-2) |
| M38 downshift threshold 2,000 → 1,500 rpm | Auto downshift | **None planned** (W1-2) |
| M8 zero-speed deadband 1e-9 → 1e-3 m/s | Stop detection | Probably equivalent at 60 Hz; no action |

## C. Agentic workflow

- **Parallel threads with a single merge order worked.** No PR needed rework because another PR had merged first.
- **CodeRabbit reviewed every PR, but only as advisory review (R18.8).** The independent reviews that counted were the `/code-review` passes and the owner's merge gate.
- **The handover document (#61) puts the state in the repository,** not only in agent memory. A fresh agent started this retro from it alone.
- **Helper scripts survive now.** The probe and its exact patches are in [`scripts/mutation-probe.mjs`](../../scripts/mutation-probe.mjs), and `test:scripts` checks that every patch still applies (W1-3). The `b47965f` run log stays in the owner's planning files (`phase-2-planning/wave-2/mutation-probe-b47965f.txt`).

## D. Educational

- **Slice 08 was the first full use of the contract.** Every Definition of Done group was used. Three items were marked not applicable with a reason: R14 (no comparison with reality), R16.4 (no feature dependency) and R16.5 (no research experiment).
- **The 60–80 min budget is still uncalibrated** (F-12). Slice 08 says 75 min, which is the author's estimate.
- **B6 slipped from "with Slice 08" to "before Slice 09"** in the plan. That turned out to help: Slice 09 can now teach the error estimate against the fixed display.

## E. Findings

No P0 findings.

| ID | P | Finding | Evidence | Impact | Action | Effort |
| --- | --- | --- | --- | --- | --- | --- |
| W1-1 | P2 | Interaction defects get past unit tests and code review | The B2 merge gate found 2 defects (`905d2af`, `fe75294`) | UI-facing physics changes can ship with input-handling bugs | For PRs that change what a control does, keep a scripted Chromium interaction probe in Tier 3 evidence (held keys, repeated presses, mode switches) | S per PR |
| W1-2 | P2 | Clutch thermal model and auto-downshift threshold have no test that kills a mutant | M21, M22, M38 survive in both T0 and Wave 1 | A sign error in clutch cooling would pass CI | Add hand oracles: cooling decays toward ambient with τ = 30 s, and downshift happens at 2,000 rpm. Best placed with Slice 10 (energy ledger), as a `test/` PR | S |
| W1-3 | P2 | Mutation patches were not kept at T0 | Re-derived from descriptions | Kill counts are only roughly comparable between waves | Keep the exact patches in the repository: `scripts/mutation-probe.mjs` (run on demand), with a `test:scripts` check that each patch still matches exactly once, so a PR that moves a patched line updates the mutant in the same PR | S, done in this PR |
| W1-4 | P3 | Firefox, WebKit and screen readers are still unchecked, and B2 added new UI states (refused gear, latched N) | #60 open | Unverified accessibility for the new states | Keep in #60, separate from physics PRs. Add the B2 states to its checklist | S |
| W1-5 | P2 | Contract §20 does not say which DoD groups apply to `fix/` and `feat/` PRs | B1–B3 and B6 each chose their own subset | Inconsistent evidence; risk of skipping a group that applies | **Owner decision** (proposal below) | S |
| F-7 | P2 | Wave 0 carry-over: survivors | 31 / 40 killed (was 29) | See section B | Re-run at each retro | S per wave |
| F-12 | P2 | Wave 0 carry-over: slice time budget not calibrated | No timing | Slices may overrun | Optional timed Slice 08 walkthrough by the owner | S (owner) |
| F-14 | P3 | Wave 0 carry-over: process overhead | Slice 08 used every group | – | No course-slice reductions proposed. See W1-5 for fix and feat PRs | – |

### W1-5 and F-14: what was proposed

The owner approved this proposal with safeguards (see "Owner decisions" below). The rules as applied are in contract §20, "Which groups apply".

- **Course slice PRs:** no reduction. All groups apply, and an item may be marked "n/a" with a one-line reason, as Slice 08 did.
- **`fix/` and `feat/` PRs** would state that these groups apply: Mathematical correctness (R13.1, R13.4 where a numerical method changes), Reproducible numerical experiments, Automated verification (except the "no production file changed" item), Independent review, PR evidence. Also the bug record (ADR 0006) for `fix/`, and the spec items of the owner's Q6 policy for `feat/`.
- **Groups that would not apply to `fix/` and `feat/` PRs:** Educational completeness, Browser and offline compatibility for `course/`, and Source-code traceability (R16.1–R16.3, which covers course citations). This is the reduction that needs approval.

## Owner decisions (2026-12-14)

| Finding | Decision | Where it is applied |
| --- | --- | --- |
| W1-1 | Require scripted browser interaction checks when control behaviour changes | Contract R20.3 (this PR) |
| W1-2 | Add targeted clutch-temperature and auto-downshift regression tests in a separate `test/` PR | Wave 2, own issue and PR |
| W1-3 | Preserve the exact mutation patches for reproducible comparisons | `scripts/mutation-probe.mjs` and its `test:scripts` check (this PR) |
| W1-4 | Keep tracking under #60, including the B2 interaction states | #60 |
| W1-5 | Approved with safeguards: leave out course-only groups from `fix/` and `feat/` PRs only where they are genuinely inapplicable; keep mathematical correctness, reproducibility, automated verification, independent review and PR evidence; keep every course-slice requirement; course requirements apply whenever a fix or feature changes course content; write the rules into §20 | Contract §20 table and R20.1, R20.2, R20.4 (this PR) |

## Status of the Wave 0 findings

| ID | Status at `b47965f` |
| --- | --- |
| F-1 B2 behaviour | **Closed.** B-2 decided and shipped (#59) |
| F-2 Motor v2 | Deferred to Slice 21 planning (owner, 2026-12-14) |
| F-3 Integration procedure | **Closed.** R18.7 used for all of Wave 1 |
| F-4 R2 tolerances | Deferred to Slice 17 planning (owner, 2026-12-14) |
| F-5 axe in CI | Open (#49 first) |
| F-6 Research experiments in CI | Open |
| F-7 Mutation survivors | Re-run: 31 / 40 (section B) |
| F-8 CodeRabbit advisory | Holding (R18.8) |
| F-9 Notification volume | Holding: subscribe when a PR is marked ready |
| F-10 Lost helper scripts | Improved (W1-3) |
| F-11 Screen reader and Safari | Open (#60) |
| F-12 Time budget | Open (owner) |
| F-13 Prefix rule | **Closed** (ADR 0006) |
| F-14 Process overhead | Reviewed (W1-5 proposal) |
| F-15 Worktree git hazards | Holding: no lost work in Wave 1 |
