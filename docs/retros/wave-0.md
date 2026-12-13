# Wave 0 retrospective

- **Date:** 2026-12-13
- **Scope:** the 12 Wave 0 PRs merged into `master` (#42, #47, #43, #46, #45, #44, #51, #52, #53, #48, #50, #55), master `fea176f`, and D4 (#54) before it is finalised.
- **Method:** Matt Pocock's `retro` categories (navigation, automated checks, coding standards, steering files, tool economy, no-ops, information access), applied to the merged repository and the PR histories, plus engineering, agentic and educational questions from the owner. This file is the record that the course contract's rule R18.6 asks for.

Priorities: **P0** blocks everything; **P1** resolve before the affected Phase 2 work; **P2** improve during Phase 2; **P3** later. Effort: S ≤ 1 h, M ≤ half a day, L more.

## What happened

| Batch | PRs | Merge commits | Integration problems |
| --- | --- | --- | --- |
| Docs | D1 #42, D2 #47, D3 #43 | `173a6d7`, `7f226ac`, `5916e69` | None |
| Tests and fixes | T0 #46, B4 #45 | `f1bfd05`, `5ad99a5` | `GLOSSARY.md` conflict in T0 |
| Research | R0 #44, R1 #51, R2 #52, R3 #53 | `7a24de0`, `deea59a`, `f2742dd`, `78060ba` | The same conflict in R0, carried into R1–R3 |
| Maths infrastructure | INF1 #48, INF3 #50, INF2 #55 | `d883e45`, `6eaa78e`, `fea176f` | None |

All merges were merge commits made against the reviewed head SHA. The two conflicts were the known Phase 1 pattern, where every PR appends to `GLOSSARY.md`. Each was fixed by merging `master` into the branch, never by rebasing. No behavioural change was needed. On `fea176f`, CI and the Pages deploy are green: 89 Vitest tests, 25 script tests, and `lint`, `lint:docs` and `lint:html` all clean.

## A. Engineering

### What worked

- **A bit-identical default for every change** (Q1). D1, D2 and D3 were proved comment-only: their ASTs, parsed with rolldown, are identical to the old code, and a deliberate change was caught as a negative control. B4 changes behaviour only above 18,000 rpm. The three T0 characterisation baselines pass unchanged with B4 applied.
- **Characterisation tests separate from correctness tests** (T0). Mutation probe on the physics: 8 of 40 mutants killed before T0, 29 of 40 after (probe log `t0-mutation-probe.txt` in the owner's planning files, not in the repository).
- **Hand oracles over re-derived ones.** Review found that B4's first torque test was tautological: it compared the code with itself. The test that replaced it is a hand-written envelope that was shown to fail on the code before the fix.
- **Cross-engine probes before merging.** The Firefox `local()` font-name bug was found only because the font was checked in three engines (case study in the project files). Chromium alone would have passed.
- **Claim tags and independent review in research.** The R2 review found a blocking error about what causes the EV's mass difference. It was fixed before merge, and the competing hypotheses are kept in the report.

### What was more complicated than it needed to be

- `phase2.js` (11.5 KB) needed a hardening commit. Review found an infinite loop in `niceTicks` on extreme ranges and series told apart by colour only. Its API is still small. Do not grow it ahead of a slice (R17.5).
- The contract plus templates (340 lines of spec, 8 templates) is heavy for one learner-author. It is not trimmed now. After Slice 08, check which Definition of Done items were never useful (F-14).

### Physics assumptions corrected

| Finding | Correction |
| --- | --- |
| The integrator was called "semi-implicit" | D1: explicit Euler for velocity, trapezoid for distance, first order |
| The FW-off cliff and the park pawl were not labelled as idealisations | D2 |
| Determinism was claimed across all engines | D3: the claim holds for a single JS engine only |
| Overspeed telemetry: 3,218 V back-EMF at 18,100 rpm | B4: 800 V, flux ratio 0.249 |

### Numerical behaviour still uncertain

- The production PMSM constants are still inconsistent: about 209 V, not 800 V. R1 proposes an opt-in Motor v2 with parameter set S1. Nothing in production changed yet (F-2).
- FW-off cliff chatter (B3 #40) and clutch slip under-counted 4.5× (B1 #39) are still in production.
- 11 mutants survive. They map to open work:
  - M21–M23, clutch heat and slip: B1.
  - M12, M13, M27, motor electromagnetics: Motor v2.
  - M34, rotor angle `dt`: Slice 08's subject.
  - M8, M29, M33, M38: minor.
- Cross-engine `Math.*` differences were only tested by a 1-ulp perturbation in one engine (D3). This is acceptable, because the claim is now scoped to one engine.
- Most research sources were seen as search excerpts only, because epa.gov and the manufacturer sites are blocked. The reports tag these UNVERIFIED.

### Regression tests that gave the most value

1. The T0 oracles: the analytic tanh launch, coast-down, grade and aero tests. They added 21 mutant kills.
2. B4's hand envelope oracle.
3. `validate-mathml.mjs` with its known-bad fixture, which reports 9 problems. html-validate does not look inside `<math>`.

### Failures that escaped automated checks

| Escape | How it was caught | Automated now? |
| --- | --- | --- |
| Mislabelled integrator and inconsistent PMSM constants (Phase 1) | Manual audit | Partly: T0 oracles |
| Firefox ignored the `local("STIX Two Math")` family name | Manual cross-engine probe | No: CI has no browser |
| `niceTicks` infinite loop | `/code-review` | Yes: INF2 tests |
| B4 test compared the code with itself | `/code-review` | No: a judgement call |
| axe `scrollable-region-focusable` at 320 px in Phase 1 lessons (#49) | Manual axe run | **No: axe is not in CI** (F-5) |
| Research experiments drifting from the code | n/a: all 3 pass on `fea176f` | **No: not run in CI** (F-6) |

### Research that changed the roadmap

- **R1:** Slices 21–24 (Clarke/Park, dq voltage, MTPA, losses) need a `feat(physics)` Motor v2 PR first. Without it, a slice would teach the 209 V inconsistency as physics.
- **R2:** "About 10 %" validation (Q3) becomes per-metric tolerances. 0–100 km/h and coast-down 115→15 km/h get ±10 %. Trap speed gets ±5 %. Quarter-mile ET is report-only until the rollout convention is known. Coast from 30 m/s stays a correctness oracle only. This changes Slice 17's plan.
- **R3:** B2 needs an owner choice. The recommendation is B-2: latch to neutral, driver reselects, thresholds ICE 0.5 m/s and EV 8 km/h. Not implemented (owner's instruction).

## B. Agentic development

- **Parallel agents.** Local foreground agents drafted the research and did the independent reviews. Remote isolation was refused, so everything ran in one container. The reviews found 1 blocking and 7 should-fix issues across R1–R3, and all were answered. The reviewers are the same model as the authors, so their blind spots are correlated. The runnable experiments (R1 90/90, R2 and R3 all pass) are what made review independent of the prose.
- **Cross-branch conflicts.** One file, `GLOSSARY.md`: 2 direct conflicts plus 3 inherited by stacked PRs. Code had none, because the issue map gave each PR disjoint files.
- **Repeated instructions that should be durable rules:**
  - merge `master` into a branch, never rebase or force-push;
  - retarget a stacked PR after its base merges;
  - merge with the head-SHA precondition;
  - run automated checks before asking the owner for manual tests;
  - always state what was not verified.

  The first three go into the contract as R18.7 (F-3). The last two are already R18.3 and the owner's standing policy.
- **Skills.** The Matt Pocock plugin was installed in the session but does not persist in fresh cloud containers. `retro` cannot be invoked by the agent, so for this retro its file was read directly. CodeRabbit reviewed 1 of 12 PRs: it hit its free-tier limit and skips PRs whose base is not `master`. It is advisory, not an independent review (F-8).
- **Approval checkpoints.** The 17-question planning interview came before any code. Q14–Q16 each needed a prototype to answer, so front-loading them was justified. One batch approval for 12 merges worked well, so keep per-wave batch approval. No checkpoint this wave was unnecessary.
- **Token use and repeated work:**
  - PR subscriptions produced about 85 event notifications in one wave, most of them CodeRabbit placeholders or duplicates (F-9).
  - Helper scripts lived in `/tmp` and were rewritten when the container recycled: the axe runner, the cross-engine probe, the AST-equality check and the PR helper (F-10).
- **Git hazards.** A `git checkout` of a file lost the D1 edit, and a stash sequence staged pre-fix code in B4. Both were caught before push. Rule: before any command that rewrites a working-tree file (`git checkout <ref> -- <file>`, `git restore`, `git stash`), commit or copy the uncommitted work first; `git restore --source=<ref>` discards it just as `checkout` does.

## C. Educational

- **Does the infrastructure support the planned lessons?** Mostly, and Slice 08 will be the first real test. The MathML reference (A1–A11), fonts, `validate-mathml` and `phase2.js` (plot, format, reset, announcer) exist. Sliders still come from `quiz.js` `bindRange`. No page yet combines equation, live substitution, slider and plot.
- **Accessible maths.** Automated: axe 0 at 320 px and 1280 px, scroll regions focusable, no duplicate announcements, plots distinguishable without colour. Not done: real screen readers, Safari and iPad (manual package M1–M5). Run it once, on Slice 08's lesson, rather than on the reference page (F-11).
- **Reproducible worked examples.** Every T0 oracle and every research number re-runs from the repository alone; the three experiments pass on `fea176f`. No lesson exists yet to check.
- **Separation of educational and production work.** It held. Only B4 changed production behaviour. D1 and D2 were comment-only (AST-proved). The INF PRs touched only `course/`, `scripts/` and `ci.yml`.
- **Realistic workload.** Unknown. The 60–80 min budget (Q5) has no learner timing yet. Ask the owner for one optional timed walkthrough of Slice 08 to calibrate (F-12).

## D. Findings

No P0 findings.

| ID | P | Finding | Evidence | Impact | Action | Effort |
| --- | --- | --- | --- | --- | --- | --- |
| F-1 | P1 | B2 behaviour undecided | R3 §12 recommends B-2; B2 #41 blocked | B2 cannot start | Owner decision (card), then B2 fix PR | Decision |
| F-2 | P1 | Production motor constants inconsistent; Motor v2 not yet approved | R1 §12; mutants M12, M13, M27 survive | Slices 21–24 would teach a wrong voltage | Owner accepts or rejects R1's Motor v2 before Slice 21 planning; `feat(physics)` PR after | Decision, then L |
| F-3 | P1 | Integration procedure was improvised | Glossary conflicts in T0 and R0, plus 3 inherited; stacked bases retargeted by hand | Wave 1 runs Slice 08, B1 and B3 in parallel | Contract R18.7 (this PR) | S |
| F-4 | P1 | R2's per-metric tolerances not yet accepted | R2 §12 | Slice 17's acceptance criteria | Owner decision before Slice 17 planning | Decision |
| F-5 | P2 | axe is not in CI | #49 found by hand; DoD requires a 320 px axe run | Accessibility regressions slip through | Fix #49, then a CI axe step for `course/` at 320 and 1280 px | M |
| F-6 | P2 | Research experiments are not run in CI | 3 scripts in `docs/research/experiments/`, not in `test:scripts` | A physics change could silently invalidate a report | Run them in `test:scripts`, and make each compare the values its report relies on with the production functions (R1 and R2 retype the formulas instead of importing `src/`, so a re-run alone cannot detect drift); until then contract R16.5 requires a re-run plus that comparison | S |
| F-7 | P2 | 11 of 40 mutants survive | Probe log (planning files) | Gaps in clutch, motor and rotor-angle tests | B1, Motor v2 and Slice 08 each add oracles that kill their mutants; re-run the probe at each retro | M per wave |
| F-8 | P2 | CodeRabbit is rate-limited and skips stacked bases | 1 of 12 reviewed | Can be mistaken for independent review | Contract R18.8: advisory only | S |
| F-9 | P2 | Notification volume | About 85 PR events in Wave 0 | Tokens spent on no-ops | Subscribe to a PR when it is marked ready, not when opened | S |
| F-10 | P2 | Helper scripts lost with each container | `/tmp` scripts recreated | Repeated work | Keep reusable checkers in the project files; move one into `scripts/` only when a slice's DoD needs it in CI (F-5) | S |
| F-11 | P2 | Screen-reader and Safari checks not done | Manual package M1–M5 open | MathML accessibility unproven | One manual session on Slice 08's lesson | S (owner) |
| F-12 | P2 | Slice time budget not calibrated | No timing evidence | Slices may run over 80 min | Optional timed walkthrough of Slice 08 | S (owner) |
| F-13 | P3 | Course-infrastructure PRs used three prefixes | INF1 `docs/`, INF3 `test/`, INF2 `feat/` | Small inconsistency | ADR 0006 states the rule and its evidence (this PR) | S |
| F-14 | P3 | Process overhead | 340-line contract, 8 templates | Authoring cost per slice | Review after Slice 08's retro; trim unused DoD items | S |
| F-15 | P3 | Git hazards in worktrees | D1 lost edit, B4 stash | Lost or wrong code | Agent rule (no `checkout`/`stash` on dirty files) | S |

## E. Applied to D4 (#54)

- **R18.7** (new): the integration procedure, covering merge commits, the head-SHA precondition, one PR at a time in the planned order, merging `master` in rather than rebasing, glossary order, retargeting stacked PRs, a full check run after each batch, and per-wave batch approval: the procedure the owner set for Wave 0. (F-3)
- **R18.8** (new): CodeRabbit is advisory and never counts as the independent review. (F-8)
- **R16.5**: a slice that relies on a research experiment re-runs it on the slice's base commit and records the output in Tier 2. (F-6)
- **R17.3–R17.5**: cite the merged infrastructure SHAs, not PR numbers.
- **ADR 0006**: required evidence and the prefix rule for course infrastructure. (F-13)
- **Course maps**: the intro sentence names both phases instead of "Seven slices", recorded as an allowed Phase 1 touch in §19. The owner may reject this edit at review.
- **Declined for the contract:** F-1, F-2 and F-4 are owner decisions on the physics roadmap, not course rules. F-5, F-7 and F-9–F-12 are follow-up work or one-off owner checks. F-14 waits for evidence from Slice 08. F-15 is an agent workflow rule, kept in the project's agent notes, not a course rule.

R18.6 names "the next wave's first PR" as the place a retro is applied. For Wave 0 that PR is D4 itself, the last PR of the wave, because D4 was planned to absorb this retro (Q11).
