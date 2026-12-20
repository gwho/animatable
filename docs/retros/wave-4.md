# Wave 4 retrospective

- **Date:** 2026-12-20
- **Scope:** the eight Wave 4 PRs merged into `master` between 2026-12-19 and 2026-12-20. The wave ends at [`a99ae8f`](https://github.com/gwho/animatable/commit/a99ae8fdb6c08223a68b5f23d389d8f4032ed5aa) (Slice 13b). It carries on from the [Wave 3 retro](wave-3.md).
- **Method:**
  - the PR histories, approval reports and review threads;
  - the 31 CI, 8 Pages and 2 historical-fixture runs since 2026-12-19 04:00;
  - a fresh mutation probe at `a99ae8f`, with and without the fingerprint tests;
  - the first four gated deployments, followed job by job.

  The retro skill's categories were applied by hand, because the skill was not loaded in this session.

Priorities and effort use the Wave 0 scale:

- **Priority:** P0 blocks everything; P1 resolve before the affected Phase 2 work; P2 improve during Phase 2; P3 later.
- **Effort:** S ≤ 1 h; M ≤ half a day; L more.

## What happened

| PR | Issue | Merge commit | Commits | Size | Integration notes |
| --- | --- | --- | --- | --- | --- |
| W4-0 Wave 3 closure docs #93 | #92 | `913173f` | 2 | +302 / −20, 3 files | Event-cap mutant corrected to **non-equivalent** before merge |
| Closure review fixes #94 | – | `378c5c8` | 2 | +13 / −14, 3 files | CodeRabbit findings on #93; B3 attributed to Wave 1 |
| W4-1 event-boundary tests #96 | #95 | `d799164` | 3 | +184 / −4, 3 files | Kills the `s < dt` onset mutant and the event cap; M41–M48 added; 48/48 dedicated |
| W4-3 MathML presence + lesson smoke #98 | #97 | `495b5be` | 7 | +862 / −6, 17 files | Planted failure run 50443118902 went red as intended; 7 CodeRabbit fixes + an 8-fixture `--self-test` before merge |
| W4-2 deploy gating #100 | #99 | `2ef5bb6` | 5 | +640 / −38, 11 files | `workflow_run` gate (ADR 0012). The owner's review found a concurrency flaw (§B), fixed before merge |
| W4-4 Slice 12 #102 | #101 | `ea7b3d5` | 3 | +2,038 / −6, 12 files | Closes Track A; pre-B10 fixture from `c952614` |
| W4-5 Slice 13a #105 | #103 | `5d5a6bc` | 7 | +1,926 / −7, 12 files | Stacked on #102, retargeted after it merged; lesson §5 marked optional during integration |
| W4-5 Slice 13b #106 | #104 | `a99ae8f` | 3 | +1,563 / −6, 9 files | Stacked on #105, retargeted; 75–80 min accepted by the owner |

- **Approval:** every merge was approved by the owner and used a merge commit with the `sha` precondition. Each was followed by checks on `master` CI, the Pages deploy and the live site. There were no conflicts.
- **Not in the wave's PRs:**
  - W4-6, the Track A assessment, lives in the owner's learning workspace and has not been attempted (non-blocking).
  - W4-7 is this retro.
- **State of `a99ae8f`** (details in the owner's final integration report):
  - Vitest: 338 tests. `test:scripts`: 387.
  - `verify:historical`: 4/4.
  - `test:a11y`: 0 violations on 17 pages.
  - `test:smoke`: 7 lessons × 2 widths, 0 problems.
  - Mutation probe: 48/48 dedicated.
  - `src/` changed only by one new test file. The fingerprint is unchanged.

## A. Effectiveness and time cost of R12.1 and of the time budget

| Slice | Checks | Where | R1.3 exception |
| --- | --- | --- | --- |
| 12 | 4 | tutorial §3, lesson §5, lab stage 3, end of tutorial | None |
| 13a | 4 | tutorial §3, lesson §7, lab stage 3, end of tutorial | None |
| 13b | 4 | tutorial §3, lesson §6, lab stage 3, end of tutorial | None |

- **The full R12.1 fits in 70–80 minutes,** but only when the content is narrow.
  - Slice 13 as first planned (elasticity and tornado together) was estimated at about 90 minutes. The owner split it (R3.4).
  - 13a was then cut to 80 minutes, with a reading-rate check of 80–85. 13b came out at 75–80.
- **The four-check rule is now applied by default.** Wave 3 had three slices that broke or excepted it (08–10). Wave 4 has none.
- **Still unmeasured.** Every figure above is an author or reading-rate estimate, so the cost of R12.1 has no learner evidence yet. The owner's instruction (2026-12-20): reading-speed estimates are not measured learner performance. Record actual times only from attempts.
- **Marking required and optional material** kept both 13a and 13b inside the contract without cutting any check:
  - 13b, commit `7b202d5`: L3 blocks, three wrong bodies, the port comparison.
  - 13a, commit `4cf64d1`: lesson §5.

  It is cheaper than a further split.

## B. CI reliability, deployment gating and timing

- **Reliability.** 31 CI runs since 2026-12-19 04:00 had two non-successes:
  - one deliberate (#98's planted MathML failure, run 50443118902);
  - one cancelled by a newer push on the same PR.

  There was no real failure on `master`. 8/8 Pages deploys and 2/2 historical-fixture runs succeeded.
- **Deployment gating works as designed.** The first four `workflow_run` deployments (`2ef5bb6`, `ea7b3d5`, `5d5a6bc`, `a99ae8f`) each published exactly the SHA that CI passed. For each one:
  - the gate log names the SHA and the tip;
  - the build job asserts `git rev-parse HEAD`;
  - the deploy job checks the tip again;
  - the Pages deployment record carries the same SHA.

  Pull-request CI runs never start a deploy, because the trigger filters `branches: [master, main]`.
- **The concurrency flaw the owner caught.** #100's first design put the whole workflow in concurrency group `pages` with `cancel-in-progress: true`. Two consequences followed:
  - a failed or stale CI completion started a new run that cancelled an eligible deployment before its own gate had refused it;
  - the dry run shared the group.

  The fix:
  - Only the deploy job joins `pages`, and it queues rather than cancels (`cancel-in-progress: false`).
  - The gate and build jobs join no group.
  - The manual path now checks the CI run's repository, branch, event and SHA.
  - New regression tests read `deploy.yml` itself. They failed on the old design: 3 failures on the old workflow, 1 on the old gate and 2 with `cancel-in-progress: true`.

  **Lesson:** the author's tests covered the gate's decision but not how runs interact. Concurrency is part of the design and needs its own cases.
- **Residual case** (ADR 0012, Concurrency): an older eligible run can replace a newer pending deploy job only if the older build outlasts the newer commit's whole CI run. The tip check still stops the older one from publishing, so the cost is a skipped deploy, never stale content.
- **Observed versus regression-tested.** Keep the two kinds of evidence apart:

  | Behaviour | Observed live | Regression-tested only |
  | --- | --- | --- |
  | Automatic deploy publishes exactly the CI-passed SHA | ✓ 4 of 4 (`2ef5bb6`, `ea7b3d5`, `5d5a6bc`, `a99ae8f`) | ✓ |
  | Pull-request CI never starts a deploy | ✓ 3 PR runs, 0 deploy runs | ✓ |
  | A failed, cancelled or skipped CI push run never publishes | – (no red push on `master` happened) | ✓ |
  | A stale completion cannot cancel or overwrite a newer deploy | – (no overlap happened) | ✓ |
  | Live manual redeploy (`workflow_dispatch`, `dry_run: false`) checks repository, branch, event and SHA, then publishes | – (never run) | ✓ |
  | Dry run (`dry_run: true`) runs the gate and build and publishes nothing | – (never run) | ✓ |

- **Two separate manual-path checks are outstanding.** Neither has been run, because this session's token cannot dispatch workflows (HTTP 403):
  - a **live manual redeploy** of the `master` tip, the recovery path. Only this exercises the push, default-branch and repository checks and publication;
  - a **dry run**. It skips the push and default-branch checks and never uploads or deploys, so it verifies the gate and build only and does not stand in for the live redeploy.
- **Timing.** Per-test timings are uploaded on every CI run (`scripts/ci/test-timings.mjs`), with advisory warnings at half a test's timeout. No warning has fired. The data exists, but nothing reads it as a trend yet.

## C. Mutation coverage

| Run at `a99ae8f` | DEDICATED | FINGERPRINT-ONLY | SURVIVED | EQUIVALENT | INVALID |
| --- | --- | --- | --- | --- | --- |
| With fingerprint tests | 48 | 0 | 0 | 0 | 0 |
| Fingerprint tests disabled | 48 | 0 | 0 | 0 | 0 |

- **M1–M40 are unchanged,** and their pinned hash test passes.
- **M41–M48** are Wave 3's W1–W8: event cap, `s <= dt` onset, repelling tie-break, on-boundary check, slide remainder, ledger rolling work, ledger loss sign, step-end crossing.
- **M41, the event cap.** Wave 3's first draft called this mutant equivalent. The owner corrected it. It is now killed by two behavioural tests through the public store API, using the owner's scenario of a shift ending and a new onset in one step.
- **Caps 2 and 3** are equivalent by argument (at most two events fit in a step), and no mutant uses them.
- **Remaining weakness.** The probe measures `src/physics` only. The course gates have no mutants. Their equivalent is the smoke `--self-test`: eight fixtures, seven with a planted defect plus one passing control (ten in #108: eight defects, two controls).

## D. Historical fixture reproducibility

| Fixture | Pinned commit | Result |
| --- | --- | --- |
| `before-b9-quarter-mile.json` | `a656374` | exact |
| `before-b3-torque-cliff.json` | `0b0612e` | exact |
| `before-b10-free-rev.json` (new, Slice 12) | `c952614` | exact |
| `before-b9-mass-elasticity.json` (new, Slice 13a) | `a656374` | exact |

`historical.yml` now runs `verify:historical` with full history:

- weekly;
- on demand;
- when a fixture or its generator changes on `master`.

It ran green for `ea7b3d5` and `5d5a6bc`. The weekly run has not fired yet.

## E. Lessons from reviews

| Source | What it found | What it teaches |
| --- | --- | --- |
| Owner, #93 | The event-cap mutant is not equivalent (a reproducible counterexample) | An equivalence claim needs a search for a counterexample, not an argument from typical durations |
| Owner, #100 | Workflow-level `cancel-in-progress` lets rejected runs cancel eligible deploys | Test the interaction of runs, not only each run's decision |
| CodeRabbit, #98 round 1 | 7 minor gate gaps (empty quizzes, sticky reset state, preset diversity, unfound resets, run-reset inputs, comment-hidden MathML) | All real; fixed with fixtures that each fail on the old code |
| CodeRabbit, #98 round 2 | 4 more (below). One was a **false failure introduced by round 1's fix**: `"<!--"` inside a script string hid real MathML | A regex fix to an HTML problem needs a tokenizer, or at least a raw-text test case |
| Independent number reviews, 12/13a/13b | 0 blocking each; 3 + 4 + 7 should-fix, all fixed. Gravity's uncertainty band was corrected to R2's class-wide 9.78–9.83 | Keep R13.5/R13.5a on every slice |
| `/code-review` | 1 fix (13a), clean on 13b | Overlaps little with the other reviewers |

**Disposition of the four unresolved #98 threads** (raised by the owner on 2026-12-20). All four are valid and all are fixed in #108 (issue #107), which awaits approval:

| Thread | Finding | Kind | Affects a current lesson? |
| --- | --- | --- | --- |
| `lesson-smoke.mjs` L187 | Unlabelled preset sections share one group | false failure | No: every preset section is labelled |
| `lesson-smoke.mjs` L249 | Text inputs not disturbed before a run reset | false pass | No: no lesson has text inputs |
| `validate-mathml.mjs` L148 | `"<!--"` in a script string hides MathML | false failure, introduced in #98 | No: `lint:html` passes all 7 lessons |
| `validate-mathml.mjs` L154 | `title="<math>"` or `<math-x>` counts as MathML | false pass, older | No: every lesson has real `<math>` |

**Agent process notes:**

- CodeRabbit was rate-limited on four PRs. It stays advisory (R18.8).
- Auto mode blocked one combined command (installing `actionlint` with `npx` together with a `CLAUDE.md` edit). The edit was then made with the editor tool, and `actionlint` was not installed. Workflow YAML is therefore checked only by text-based tests and by GitHub itself.

## F. Findings

| ID | P | Finding | Evidence | Impact | Action | Effort |
| --- | --- | --- | --- | --- | --- | --- |
| W4-1 | P2 | Gate hardening from #98's round-2 review is unmerged | #107, #108 | Two false-pass paths remain in the gates (no current lesson affected) | Owner approves #108 | S |
| W4-2a | P2 | Live manual redeploy never exercised | §B | The recovery path is regression-tested only | Owner runs one live manual redeploy of the `master` tip; open until its gate log and deployment SHA are recorded (TD-20) | S (owner) |
| W4-2b | P3 | Dry run never exercised | §B | The dry-run gate and build are regression-tested only | Owner runs one dry run; tracked on its own (TD-24); does not close W4-2a | S (owner) |
| W4-3 | P2 | Concurrency was designed without interaction tests | §B | Owner caught it in review | For any workflow change, list run interactions and test them; add this to the spec review prompt | S |
| W4-4 | P2 | No workflow linter in CI | §E | YAML mistakes are caught only at run time | A pinned `actionlint` step in `static-checks`, owner-approved (needs a download from GitHub releases) | S |
| W4-5 | P3 | Timing artifacts are collected but no one reads a trend | §B | Slow drift still invisible until a warning | A small script that compares the last N artifacts, run in the retro | S |
| W4-6 | P2 | Regex-based HTML checks broke on raw text | §E | A false failure reached `master` (latent) | Use the tokenizer from #108 for any new HTML check | S |
| F-12 / ED-2 | P2 | Time budgets still unmeasured; 13a and 13b at the top of the range | §A | R12.1's cost and the 80-min ceiling cannot be judged | Owner's timed attempt of one slice | S (owner) |
| F-11 | P2 | Firefox, WebKit, screen readers | #60 | – | Owner-run or a one-off CI step | M |

## Status of carried findings

| ID | Status at `a99ae8f` |
| --- | --- |
| W3-1 Slice 08 single check | Holding (record only) |
| W3-2 R12.1 evidence | Open: Wave 4 applied it in full three times; no learner data |
| W3-3 Boundary tests | **Closed** (#96) |
| W3-4 Event and ledger mutants | **Closed** (#96: M41–M48, 48/48) |
| W3-5 Deploy without CI | **Closed** (#100, ADR 0012) |
| W3-6 Timing trend | Partly: artifacts and advisory warnings (#100); trend reading open (W4-5) |
| W3-7 `verify:historical` in CI | **Closed** (#100, `historical.yml`) |
| W3-8 MathML presence | **Closed** (#98); hardening in #108 |
| W3-9 Lesson smoke in repository | **Closed** (#98); hardening in #108 |
| W3-10 "What would make this false?" | Applied in Wave 4 reviews; the owner still found two false claims (§E) |
| F-6 Research experiments in CI | Open |
| F-7 Mutation survivors | 48/48 dedicated |
| F-8 CodeRabbit advisory | Holding; rate-limited on 4 PRs |
| F-11 Browsers and screen readers | Open (#60) |
| F-12 Time budgets | Open (owner) |
| W2-6 Skills persistence | Unchanged: methods applied by hand when a skill is missing |

## Recommendations for the next waves

1. **Get one learner data point before adding course rules** (F-12, W3-2). An attempt at 13a or 13b with times per increment settles more than another estimate.
2. **Treat equivalence and safety claims as hypotheses.** Both owner catches this wave (§E) were confident claims without a counterexample search.
3. **Test interactions, not only decisions,** for workflows and for anything concurrent (W4-3).
4. **Merge #108, and run one live manual redeploy and, separately, one dry run** (W4-1, W4-2a, W4-2b) before Wave 5 adds pages.
5. **Keep stacked course PRs to one level where possible.** The 12 → 13a → 13b stack retargeted cleanly, but it serialised three merges behind #100.
6. **Wave 5 is the first wave since Wave 3 to change production physics** (feat P2). Restore the full `feat(physics)` checklist (handover §6) and the fingerprint policy (R20.5) for it.
