# Wave 5 retrospective

- **Date:** 2026-12-25
- **Scope:** the six Wave 5 PRs merged into `master` between 2026-12-22 and 2026-12-25. The wave ends at [`7ef3407`](https://github.com/gwho/animatable/commit/7ef3407f9e0b788fadc3b60d3d5373afbea0d6f7) (Slice 14b). It carries on from the [Wave 4 retro](wave-4.md).
- **Method:** the PR histories, approval reports, review threads and retro notes kept during the wave; the 28 CI and 6 Pages runs up to the merge of #124; the slow-test warnings on `master`'s CI runs. The retro skill was not loaded, so its categories were applied by hand.

Priorities and effort use the Wave 0 scale (P0 blocks everything, P3 later; S ≤ 1 h, M ≤ half a day, L more).

## What happened

| PR | Issue | Merge commit | Commits | Size | Notes |
| --- | --- | --- | --- | --- | --- |
| `actionlint` gate #114 | #113 | `001c90f` | 4 | +76 / −6, 5 files | Pinned and checksum-verified; a planted error went red |
| R4 rotating-inertia research #116 | #115 | `3e8bcbf` | 4 | +463, 3 files | No inertia value could be sourced |
| P2 equivalent mass #118 | #117 | `7e49b46` | 35 | +2,666 / −100, 23 files | Held twice by the owner; three defects fixed before merge (§A) |
| P2 records #120 | #119 | `cd8237a` | 4 | +37 / −17, 3 files | |
| Slice 14a #122 | #121 | `9ee1025` | 11 | +1,662 / −9, 11 files | Slice 14 split under the 80-minute rule |
| Slice 14b #124 | #123 | `7ef3407` | 7 | +1,439 / −7, 10 files | |

- **Approval:** the owner approved every merge. Five of the six were squash-merged; #116 used a merge commit (`3e8bcbf`). All used the `sha` precondition, and each was followed by checks on `master` CI, the deployed SHA and the live course files. All six deployments published the SHA that CI had passed. (Corrected in Wave 6: this line first said that all six were squash-merged. The closure PR #126 merged after this retro's period and was also squash-merged.)
- **State of `7ef3407`:** 478 Vitest and 469 script tests pass; `verify:historical` 4/4; `test:a11y` 0 violations on 19 pages; `test:smoke` 9 lessons × 2 widths, 0 problems.
- **Physics:** the default fingerprint is still `4dec5206…`. The one with illustrative inertias is `b31e07f6…`. `src/` has not changed since `7e49b46`.
- **Mutation:** 65/65 killed by dedicated tests, fingerprints on and off. Run at `6cbc72b`, whose `src/` is identical to `7e49b46`'s; not repeated for the course slices.

## A. What the reviews caught

| Found by | Where | Defect | Why our own checks missed it |
| --- | --- | --- | --- |
| Owner | #118 | A control change during a shift hid the clutch lock-up. The engine locked one step late | The tests for control changes were written after the code. The split-step oracle read the same outdated state |
| Owner | #118 | The event search never ran for a car leaving sixth gear | The rule was fixed in one place, not in every line it governs. No test started in sixth |
| Independent review | #118 | A phantom upshift for a car rolling back, exposed by the previous fix | The unit tests did not cover it |
| Owner | #122 | "The same gear means the same mass" is false: the clutch can lock while the gear stays the same | The numbers were right. The unstated condition was not tested |
| Independent review and `/code-review` | #124 | The error bound for a late lock-up was not a bound (§B) | The test repeated the author's arithmetic |
| CodeRabbit | #124 | The variable tables left the car's own mass out of the equivalent mass | Reviewers checked the numbers, which were right, and not the definition |
| Owner | #124 | "Destroys" energy, and "clutch heat" for energy the model cannot follow (§C) | The wording claimed more than the model knows |

## B. Lesson learned: a bound needs an attempt to break it

Slice 14b's draft said that a lock-up noticed up to one step late is booked **at most about 244 J** too high at 60 Hz. It used an acceleration of 6.0 m/s². That is close to the average over the step that contains the lock-up. The late build keeps slipping for the whole step, at **6.56 m/s²**.

- **Correct bound:** ½ Δm_eq [(v + a h)² − v²] = **269 J** at 60 Hz (266 J with the short form Δm_eq v a h). The measured error at 60 Hz is 141 J.
- **How wrong the draft was:** its formula was exceeded at 25 of the 286 whole-number step rates from 15 to 300 Hz.
- **Why the test passed:** it multiplied the same three numbers as the text. It checked the arithmetic and not the claim.
- **The test now** takes the acceleration from the simulator, runs all 286 rates against the bound, and checks that the worst case comes within 1 % of it.

This is the same kind of mistake as the "at most three events per step" claim in P2's design, which reviewers broke with four, and as Wave 4's event-cap equivalence. **Rule:** a sentence with "at most", "always", "never" or "cannot" gets a test that searches for a counterexample.

## C. Lesson learned: what the inertia model cannot tell us

| Limitation | Example (illustrative inertias) | What may be said |
| --- | --- | --- |
| Some speed matches are **prescribed**, not calculated (ADR 0013 §3) | Lifting the throttle at 5.035 m/s sets the engine from 2,800 to 1,998 rpm. Of its 8,597.5 J, 4,379.1 J is booked | The other 4,218.4 J is a prescribed change in engine rotational energy, outside the car's account. In a real drivetrain some could accelerate the vehicle and some could dissipate as heat. **The model cannot determine that allocation** |
| Engine speed is prescribed during a shift | The engine gives up 25,450 J in the 1→2 shift | Its destination is not modelled |
| No jolt: road speed is continuous at every coupling change | Tying a stationary engine to the wheels at 7.05 m/s would dissipate 7,156 J of mechanical energy | That figure comes from a separate rigid-engagement calculation, not from the simulator |
| The inertias have no source (R4) | Engine 0.12 to 0.30 kg·m² gives 5.2 to 12.9 kJ at lock-up | Every figure is labelled illustrative |

Two rules follow:

- **Keep three phrases apart:** energy *transferred*, energy *dissipated*, and energy *outside the accounting boundary*. The third says nothing about where the energy went.
- **A balanced ledger is a consistency check, not an accuracy check.** It closed to rounding while P2's engine locked a step late, and it closes in 14b's deliberately late build. Timing needs an independent value.

## D. Test-first, honestly

- **P2 departed from the plan.** The tests for clutch release, control changes, downshift, selectors, pawl and rollback (`d3c88fb`) were written after the code. The mutants showed that those tests can fail, not that they ask the right questions. The defect the owner found first was in that group. The later fixes were test-first (`87654ed` then `9770385`; `5525407` then `00f2c17`; `7fc9aec` then `4c9464e`).
- **Slices 14a and 14b were test-first for the core numbers only.** Tests for the remaining quoted figures came after the text. That is how the false bound reached review.
- **Unbounded waits.** One mutant made a test wait for ever and hung the probe, and Slice 14a's launch loop had no limit either. Both now stop with an error.
- **Budgets catch what unit tests do not.** The first sixth-gear fix added about 3 % to each launch step and broke the 15 % budget. The benchmark found it.

## E. CI and timing (review of TD-22)

- **Reliability:** 22 pull-request CI runs: 18 passed, 3 were cancelled by newer pushes and 1 failed on purpose (#114's planted error). All 6 `master` runs and 6 deployments passed.
- **The slow-test warnings work, and nobody read them.** They have fired on every `master` run since P2:

| `master` commit | Unit-test step | "Controls set at any moment" | Automatic-downshift convergence |
| --- | --- | --- | --- |
| `001c90f`, `3e8bcbf` (before P2) | 6 s, 10 s | – | – |
| `7e49b46` (P2) | 25 s | 19.4 s | 7.9 s |
| `cd8237a` | 24 s | 15.0 s | 6.3 s |
| `9ee1025` | 19 s | 14.0 s | 6.0 s |
| `7ef3407` | 14 s | 9.6 s | 3.7 s |

- **Reading:** `src/` is identical in the last four rows, so the factor of two between them is the CI machine. The slowest run used 65 % of that test's 30 s timeout. A slower machine could turn a correct build red.
- **The warnings give the wrong budget.** The two tests have a 30 s timeout but are missing from `test-timing-budgets.json`, so each warning calls 2,500 ms "half its timeout".
- **Decision input:** four warnings read by hand answered the question, so a separate trend script is still not justified. The two tests are new debt (TD-26).
- **Limit of this review:** the full timing files could not be downloaded here (the network policy blocks GitHub's artifact storage). The table uses the published warnings and step times.

## F. Time budget

Slice 14 as one slice was estimated at about 90 minutes, so the owner's rule split it before it was built. 14a is planned at 73 minutes and 14b at 72. Both are author estimates. There is still no learner measurement for any slice (ED-1, ED-2).

## G. Findings

| ID | P | Finding | Action | Effort |
| --- | --- | --- | --- | --- |
| W5-1 | P1 | Tests written after the code missed the defect class they covered | Before coding an event loop, list every control × car state pair and write that grid as the first failing test | M |
| W5-2 | P1 | An oracle shared production's wrong assumption | Reviewers state which transitions their model covers; change controls in the middle of events, not only between them | S |
| W5-3 | P1 | Universal claims shipped without a search for a counterexample (§B) | Test the claim over a range, with inputs from the simulator | S |
| W5-4 | P2 | Conditions left unstated in learner text (same gear; steady throttle) | The review prompt asks for hidden preconditions. It was used on 14b and found several | S |
| W5-5 | P2 | Definitions reviewed less than numbers | The review prompt compares every variable-table row with the code it names | S |
| W5-6 | P2 | Wording claimed a destination for energy the model does not follow (§C) | Use the three phrases of §C | S |
| W5-7 | P2 | Two slow tests, warnings unread (§E) | TD-26 | S |
| W5-8 | P2 | A written rule was applied to one line only | When a rule is written, list every line it governs, guards included, and cover every value of a small discrete state | S |

## Status of carried findings

| ID | Status at `7ef3407` |
| --- | --- |
| W4-1 gate hardening | **Closed** in Wave 4 (#108) |
| W4-2a live manual redeploy, W4-2b dry run | Open (owner): TD-20, TD-24 |
| W4-3 run interactions for workflow changes | Record only: no concurrency change this wave |
| W4-4 workflow linter | **Closed** (#114) |
| W4-5 timing trend | Reviewed (§E); replaced by TD-26 |
| W4-6 tokenizer for HTML checks | Holding |
| F-11 Firefox, WebKit, screen readers | Open, tracked separately in #60 |
| F-12 / ED-2 time budgets | Open (owner) |
| TD-25 upshift onset at an exact landing | Open, for its own `fix(physics)` PR |

## Recommendations

1. **Write the counterexample search with the claim** (W5-3).
2. **Read the slow-test warnings at every merge,** and settle TD-26 before more convergence sweeps are added.
3. **Get one timed learner attempt.** Nine Phase 2 slices are live and none has learner evidence.
4. **Keep a sceptical reviewer on every physics PR.** In both P2 and 14b the author's own suite was green when the defect was found.
