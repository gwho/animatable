# Outstanding technical and educational debt

- **Updated:** 2026-12-19, at `master` [`9732d36`](https://github.com/gwho/animatable/commit/9732d36) (end of Wave 3).
- **Purpose:** one list of everything known to be unfinished, wrong or unverified, with where it came from and when it should be paid. The [handover](phase-2-handover.md) links here. Retros add to it; a PR that pays an item deletes its row and says so.
- **Severity:**
  - **High:** a learner or user can be misled, or CI can pass a real regression.
  - **Medium:** verification is thinner than the contract intends.
  - **Low:** cosmetic or process.
- **Target:** the wave or slice by which it should be paid. "Owner" means the owner must act or decide.

## 1. Technical debt: verification and CI

| ID | Item | Source | Severity | Target |
| --- | --- | --- | --- | --- |
| TD-1 | No test covers the B9 upshift onset at exactly the step end (`s <= dt`); the `<` mutant survives. The event cap's mutant (`MAX_ICE_EVENTS_PER_STEP` 4 → 1) also survives Vitest (only a source-text assertion in `test:scripts` catches it) and is **not equivalent**: a shift ending inside a step can be followed by an upshift onset in the same step (scenario in the retro, W1) | [Wave 3 retro](../retros/wave-3.md) W3-3 | High | Wave 4, before Slice 12 |
| TD-2 | `scripts/mutation-probe.mjs` has no mutants for the event loop (B9) and energy ledger (S2) added in Wave 3, or for B3's crossing locator and classifier (Wave 1) | Retro W3-4 | Medium | Wave 4 |
| TD-3 | `deploy.yml` skips `test:scripts` and `test:a11y` and does not wait for CI | Retro W3-5 | Medium | Wave 4 |
| TD-4 | No timing trend for slow tests; correctness and performance checks are not separated (owner's 2026-12-17 rules) | Retro W3-6, #86 | Medium | Wave 4 |
| TD-5 | `verify:historical` never runs in CI (depth-1 clone) | Retro W3-7 | Medium | Wave 4 |
| TD-6 | `validate-mathml` passes a Phase 2 lesson that has no MathML | Retro W3-8 | Medium | Wave 4 |
| TD-7 | Lesson interactions are checked by Playwright scripts outside the repository | Retro W3-9, F-10 | Medium | Wave 4 |
| TD-8 | Research experiments in `docs/research/experiments/` are not run against production in CI | Wave 0 retro F-6 | Low | When a slice next cites one |
| TD-9 | Firefox, WebKit and screen readers never verified | F-11, #60 | Medium | Owner or a one-off CI step |

## 2. Technical debt: physics model

Correctness bugs are listed with their planned fix. Model *limitations* that the course already teaches as limitations are listed only when a slice is planned to lift them.

| ID | Item | Source | Severity | Target |
| --- | --- | --- | --- | --- |
| TD-10 | Motor constants inconsistent: 400 N·m at 600 A with 4 pole pairs implies a back-EMF of about 209 V phase peak at 4,500 rpm (about 363 V line-line peak), against the 800 V bus the readout compares it with (F10); i_q scaled by 1/flux ratio (F11); no current circle (F12) | Audit F10–F12, R1 | High (telemetry) | Owner decision on Motor v2, then feat P8 before Slice 22 |
| TD-11 | EV phase order reversed twice in R | Audit F15 | Medium (latent) | B7, before Slice 21 |
| TD-12 | Drivetrain efficiency multiplies when power flows from wheel to motor | Audit F19 | Medium (latent until regen) | B11, before Slice 18 |
| TD-13 | No traction limit: launches exceed μN | Audit F21 | Taught as a limitation | feat P3, Slice 15 |
| TD-14 | No rotational inertia | Audit F22 | Taught as a limitation | feat P2, Slice 14 |
| TD-15 | No brakes, regen or engine braking | Audit F23 | Taught as a limitation | feat P5, Slice 18 |
| TD-16 | Ideal 800 V bus | Audit F24 | Taught as a limitation | feat P6, Slice 19 |
| TD-17 | The EV cliff is the R = L = 0 idealisation | D2, CLAUDE.md | Taught as a limitation | Motor v2 (Slice 22) |
| TD-18 | Validation tolerances per metric undecided | R2 | Medium | Owner decision before Slice 17 |

## 3. Educational debt

| ID | Item | Source | Severity | Target |
| --- | --- | --- | --- | --- |
| ED-1 | No learner evidence for any slice: every competency is "introduced" only | Learning record; retro W3-2 | High (for judging the course) | Owner: one slice's checks + the Track A assessment |
| ED-2 | Slice time budgets (75 min) are author estimates | F-12 | Medium | Owner's timed walkthrough |
| ED-3 | Slices 08 and 09 end with one check and state no R1.3 exception | Retro W3-1 | Low | Record only (no retrospective rewrites) |
| ED-4 | R12.1's value per increment is unmeasured | Retro W3-2 | Medium | Revisit after ED-1 |
| ED-5 | Track A is 4 of 5 slices: Slice 12 (exact first-order lag) not built | Slice plan v2 | Planned | Wave 4 |
| ED-6 | Review prompts check numbers more than claims about code behaviour | Retro W3-10 | Medium | Wave 4 review prompts |
| ED-7 | Companion lessons 1–3 exist only as thread messages, not in the learning workspace | Learning workspace notes | Low | Owner's choice |
| ED-8 | The `/teach` skill is user-invocable only; Claude applies its methods by hand | Skills policy | Low | Owner |

## 4. Paid in Wave 3

For reference, the debt that Wave 3 retired:

- axe in CI (F-5, #75);
- six fingerprint-only or surviving mutants (W2-1, W2-2, #77);
- probe crash counting (W2-3);
- signed-quantity reviews (W2-8);
- B8, B9 and B10;
- the energy ledger booked per sub-interval (S2);
- the B9 sweep timeout (#86).
