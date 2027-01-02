# Outstanding technical and educational debt

- **Updated:** 2027-01-01, at `master` [`0c26b83`](https://github.com/gwho/animatable/commit/0c26b83) (B11 merged): TD-29 added; 2027-01-02 with P3 (#141): TD-13 reworded, TD-30 added. Previous updates: 2026-12-25, at `master` [`7ef3407`](https://github.com/gwho/animatable/commit/7ef3407) (end of Wave 5); 2026-12-23 at `7e49b46` (P2 merged), 2026-12-20 at `3ff58c7` (end of Wave 4), 2026-12-19 at `9732d36` (end of Wave 3).
- **Purpose:** one list of everything known to be unfinished, wrong or unverified, with where it came from and when it should be paid. The [handover](phase-2-handover.md) links here. Retros add to it; a PR that pays an item deletes its row and says so.
- **Severity:**
  - **High:** a learner or user can be misled, or CI can pass a real regression.
  - **Medium:** verification is thinner than the contract intends.
  - **Low:** cosmetic or process.
- **Target:** the wave or slice by which it should be paid. "Owner" means the owner must act or decide.

## 1. Technical debt: verification and CI

| ID | Item | Source | Severity | Target |
| --- | --- | --- | --- | --- |
| TD-8 | Research experiments in `docs/research/experiments/` are not run against production in CI | Wave 0 retro F-6 | Low | When a slice next cites one |
| TD-9 | Firefox, WebKit and screen readers never verified; all accessibility and smoke evidence is Chromium only | F-11, #60 | Medium | Owner or a one-off CI step |
| TD-20 | Live manual redeploy (`workflow_dispatch`, `dry_run: false`) has never been run; the recovery path is regression-tested only. **Stays open until a successful live manual redeploy is evidenced** (gate log + deployment SHA = CI-passed SHA). A dry run does not close it | Retro W4-2a | Medium | Owner: one live manual redeploy of the `master` tip |
| TD-24 | Dry run (`dry_run: true`) has never been run; the gate and build path without publication is regression-tested only | Retro W4-2b | Low | Owner: one dry run (separate from TD-20) |
| TD-29 | The approved performance benchmark is unreliable on the cloud machine: `master` against an identical `master` left 1 ± 0.05 in all 15 attempts for B11, so its official result is INCONCLUSIVE ([ADR 0015](../adr/0015-gear-loss-follows-the-power-flow.md)). The owner accepted that risk **for B11 only**; budgets and criteria are unchanged. **Closes when** the owner has approved a method that passes its own baseline check and is shown by tests to catch deliberate slowdowns | B11, #137 | Medium | Before P3's final performance evaluation; never tuned on P3's results |
| TD-23 | Course gates have no mutation measure beyond the smoke self-test fixtures | Retro §C | Low | Add a fixture with each new gate rule |

## 2. Technical debt: physics model

Correctness bugs are listed with their planned fix. Model *limitations* that the course already teaches as limitations are listed only when a slice is planned to lift them.

| ID | Item | Source | Severity | Target |
| --- | --- | --- | --- | --- |
| TD-10 | Motor constants inconsistent: 400 N·m at 600 A with 4 pole pairs implies a back-EMF of about 209 V phase peak at 4,500 rpm (about 363 V line-line peak), against the 800 V bus the readout compares it with (F10); i_q scaled by 1/flux ratio (F11); no current circle (F12) | Audit F10–F12, R1 | High (telemetry) | Owner decision on Motor v2, then feat P8 before Slice 22 |
| TD-11 | EV phase order reversed twice in R | Audit F15 | Medium (latent) | B7, before Slice 21 |
| TD-12 | Drivetrain efficiency multiplied when power flowed from wheel to motor. **Closed by B11 (#137, ADR 0015):** the gears lose power in the direction it crosses them, on the force they carry; the loss is never negative | Audit F19 | Closed | B11 |
| TD-13 | No traction limit by default: launches on the workbench exceed μN. An opt-in limit exists since P3 (#141, [ADR 0014](../adr/0014-traction-limit.md)) for the physics and the course; Modules 1 to 4 still use unlimited grip | Audit F21 | Taught as a limitation | Slice 15 teaches it; workbench switch needs its own design (Q5) |
| TD-30 | Module 3 works out motor currents from speed and throttle (`getPmsmOperatingPoint` in `MagneticFieldExplorer.tsx`) instead of from the delivered torque. Correct while the workbench leaves the traction limit off; wrong once it is on | P3 design, Q5 | Latent | Own fix PR before any traction switch on the workbench |
| TD-14 | No rotational inertia by default. Opt-in since P2 (#118, ADR 0013) and taught in Slices 14a and 14b. Engine speed is still prescribed during slip and shifts, so the model cannot say how the energy of an imposed speed match divides between acceleration and heat | Audit F22; Wave 5 retro §C | Taught as a limitation | No slice planned |
| TD-15 | No brakes, regen or engine braking | Audit F23 | Taught as a limitation | feat P5, Slice 18 |
| TD-16 | Ideal 800 V bus | Audit F24 | Taught as a limitation | feat P6, Slice 19 |
| TD-17 | The EV cliff is the R = L = 0 idealisation | D2, CLAUDE.md | Taught as a limitation | Motor v2 (Slice 22) |
| TD-18 | Validation tolerances per metric undecided | R2 | Medium | Owner decision before Slice 17 |

## 3. Educational debt

| ID | Item | Source | Severity | Target |
| --- | --- | --- | --- | --- |
| ED-1 | No learner evidence for any slice: every competency is "introduced" only. The Track A assessment (Slices 08–12) is released but not attempted | Learning record; retros W3-2, W4 §A | High (for judging the course) | Owner, non-blocking: one slice's checks + the Track A assessment |
| ED-2 | Slice time budgets are author or reading-rate estimates, not learner times. 13a is 80 min (top of the range); 13b is 75–80 min (accepted) | F-12; Wave 4 retro §A | Medium | Owner's timed attempt; actual times go in the learning record only from attempts |
| ED-3 | Slices 08 and 09 end with one check and state no R1.3 exception | Retro W3-1 | Low | Record only (no retrospective rewrites) |
| ED-4 | R12.1's value per increment is unmeasured | Retro W3-2 | Medium | Revisit after ED-1 |
| ED-6 | Review prompts check numbers more than claims, conditions and definitions. Wave 4: event-cap equivalence, deploy concurrency. Wave 5: a false error bound, "same gear means same mass", an incomplete definition. A search for hidden preconditions was added for 14b and worked | Retros W3-10, W4 §E, W5 §A | Medium | Add to the contract's review rule (R13.5): a counterexample search, hidden preconditions, definitions against code |
| ED-7 | Companion lessons 1–3 exist only as thread messages, not in the learning workspace | Learning workspace notes | Low | Owner's choice |
| ED-8 | The `/teach` skill is user-invocable only; Claude applies its methods by hand | Skills policy | Low | Owner |

## 4. Paid in Wave 6

- TD-26 slow and unbounded tests: every wait for a simulated event in the test code has a limit and reports the car's state when it fails, with a guard that parses the test code for new open loops; the 864-case grid is split in three with its cases unchanged; every test with its own timeout has a listed budget, and a gate test compares that list with the timeouts Vitest itself collects. No timeout was raised.
- TD-25 missed upshift at an exact landing (#131): a step that starts exactly at the upshift speed of 2nd or 4th now starts the shift. Before, it was missed for one step, or altogether if the car was slowing; 1st gear, while coasting, shifted one double early. The store's search and the drivetrain ask one function, `hasReachedIceUpshift`, which compares speeds. The entry said that only an exact landing reaches the bug; an ordinary step can land there by rounding, though very rarely (its length must fall in a window of about 1e-16 to 5e-15 s), so `setVehicleSpeed` was not needed. Both fingerprints are unchanged.

- TD-27 untested clamp in the clutch search (#133): the event search clamps a crossing time that rounding left just below zero, so the clutch changes at the step start. Removing the clamp left every test green. Tests now start on the slip target and up to eight doubles either side of it, for lock-up and release, in automatic 1st, locked 4th and reverse, and mutant M69 removes the clamp. Production code is unchanged: a search of 540,000 random cases and 164,832 starts had found no lost event.

## 5. Paid in Wave 5

- TD-21 workflow linter: a pinned, checksum-verified `actionlint` step in `static-checks` (#113).
- TD-22 timing artifacts read in the retro. What it found is TD-26.

## 6. Paid in Wave 4

- TD-1 boundary tests and the non-equivalent event cap (#96);
- TD-2 mutants M41–M48 for the event loop, locator, classifier and ledger (#96; 48/48 dedicated);
- TD-3 deploy only the CI-verified commit (#100, ADR 0012);
- TD-4 per-test timing artifacts with advisory warnings (#100; trends are read in the retros);
- TD-5 `verify:historical` in CI (`historical.yml`, #100);
- TD-6 MathML presence for Phase 2 lessons (#98);
- TD-7 committed lesson smoke test in CI (#98);
- ED-5 Slice 12 built: Track A complete (#102);
- TD-19 lesson-gate hardening from #98's second review, plus the `</scripture>` end-tag case; the tokenizer is checked against Chromium in CI (#108).

## 7. Paid in Wave 3

For reference, the debt that Wave 3 retired:

- axe in CI (F-5, #75);
- six fingerprint-only or surviving mutants (W2-1, W2-2, #77);
- probe crash counting (W2-3);
- signed-quantity reviews (W2-8);
- B8, B9 and B10;
- the energy ledger booked per sub-interval (S2);
- the B9 sweep timeout (#86).
