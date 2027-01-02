# Phase 2 handover (Wave 6 in progress)

- **Written:** 2026-12-14, at `master` [`97e79e0`](https://github.com/gwho/animatable/commit/97e79e0) (merge of #59). **Updated** 2026-12-15 at [`a656374`](https://github.com/gwho/animatable/commit/a656374) (end of Wave 2): Wave 2 table, Wave 3 pointer (§6) and learner progress (§7). **Updated** 2026-12-19 at [`9732d36`](https://github.com/gwho/animatable/commit/9732d36) (end of Wave 3): Wave 3 table, slice status, the [debt register](debt-register.md), Wave 4 pointer (§6) and learner progress (§7). **Updated** 2026-12-20 at [`a99ae8f`](https://github.com/gwho/animatable/commit/a99ae8f) and finally at [`3ff58c7`](https://github.com/gwho/animatable/commit/3ff58c7) (end of Wave 4): Wave 4 table, slice status (Track A complete, Track B 13a/13b), deployment and recovery (§4), Wave 5 pointer (§6) and learner progress (§7). **Updated** 2026-12-23 to describe `master` at [`7e49b46`](https://github.com/gwho/animatable/commit/7e49b46) (P2 merged, Wave 5 in progress): Wave 5 table, Slice 14 unblocked, settled P2 decisions, next task (§6). **Updated** 2026-12-25 at [`7ef3407`](https://github.com/gwho/animatable/commit/7ef3407) (end of Wave 5): Slices 14a and 14b, the Wave 5 retro, model limits (§3), next step (§6) and learner progress (§7). **Updated** 2027-01-01 at [`0c26b83`](https://github.com/gwho/animatable/commit/0c26b83) (B11 merged): Wave 6 table, next step (§6).
- **Purpose:** a fresh agent or contributor can continue Phase 2 from this file and the files it links, without the conversation history.
- **Status words:** *Done* means merged to `master` with its issue closed. *Decided* means the owner chose and the choice is recorded in the linked file. *Open* means nobody has decided yet.

## 1. Completed work

Phase 1 (Slices 01–07, PRs #10 and #18–#24) is merged. Phase 2 so far is six complete waves (0–5), and Wave 6 is in progress. Waves 0–4 were merged with merge commits per contract R18.7. Wave 5 had seven: the six in its retro and the closure PR #126. Six were squash-merged (#114, #118, #120, #122, #124, #126) and #116 used a merge commit (`3e8bcbf`). From Wave 6 the rule is R18.7 again: merge commits, with the reviewed SHA as precondition, unless the owner approves a squash for that PR (owner decision D6-1, 2026-12-27).

### Wave 0: foundations (closed 2026-12-14; retro in [`docs/retros/wave-0.md`](../retros/wave-0.md))

| Issue | PR | Merge | What it did |
| --- | --- | --- | --- |
| D1 #25 | #42 | `173a6d7` | Named the integrator correctly: explicit Euler for velocity, trapezoid for distance |
| D2 #26 | #47 | `7f226ac` | Labelled the EV motor model's idealisations (cliff, "800 V", flux wording) |
| D3 #27 | #43 | `5916e69` | Scoped the determinism claim to one JS engine (ADR 0002) |
| T0 #28 | #46 | `f1bfd05` | Golden baselines plus analytic oracle tests (`baselines.test.ts`, `oracles.test.ts`) |
| B4 #29 | #45 | `5ad99a5` | Over-speed telemetry kept field weakening above 18,000 rpm |
| R0 #30 | #44 | `7a24de0` | Research index and 15-section template ([`docs/research/`](../research/README.md)) |
| R1 #31 | #51 | `deea59a` | Self-consistent PMSM parameter set (recommends set S1, Motor v2) |
| R2 #32 | #52 | `f2742dd` | Vehicle parameter provenance and per-metric validation tolerances |
| R3 #33 | #53 | `78060ba` | How production transmissions inhibit reverse at speed (report at `cf708f6`) |
| INF1 #34 | #48 | `d883e45` | Native MathML with bundled STIX Two Math fallback |
| INF3 #36 | #50 | `6eaa78e` | `validate-mathml.mjs` in CI |
| INF2 #35 | #55 | `fea176f` | Shared lesson helpers `course/assets/phase2.js` |
| D4 #37 | #54 | `08ddbee` | [Phase 2 course contract](../specs/phase-2-course-contract.md), ADR 0006, templates |

### Wave 1: first slice and material physics bugs

| Issue | PR | Merge | What it did |
| --- | --- | --- | --- |
| B1 #39 | #56 | `0b0612e` | Clutch slip power measured against the signed input shaft |
| B3 #40 | #57 | `177dbfb` | Filippov sliding torque at the EV torque cliffs instead of chatter ([ADR 0008](../adr/0008-filippov-step-at-torque-cliffs.md)) |
| Slice 08 #38 | #58 | `1018038` | Course slice "Stepping time forward: from F = ma to code" (tutorial, lesson 0008, lab) |
| B2 #41 | #59 | `97e79e0` | Latched direction-change inhibit at speed, on by default ([ADR 0009](../adr/0009-direction-change-inhibit.md)) |

**B2 owner decisions (2026-12-14), all recorded in ADR 0009:**

- Pressing the gear already shown counts as a new selection when it is a genuine new action. A held key is one press, and the press can only end a latch, never start one.
- A latched car stays in N if gravity reverses its direction.
- Reset keeps the selected gear, as in Phase 1.
- The thresholds (ICE 0.5 m/s, EV 8 km/h) are modelling assumptions resting on unverified single sources. Keep that caveat.
- No further B-2 changes are planned.

### Wave 2: precision, parameters and error (closed 2026-12-15; retro in [`docs/retros/wave-2.md`](../retros/wave-2.md))

| Issue | PR | Merge | What it did |
| --- | --- | --- | --- |
| B6 #62 | #63 | `9506a8c` | Quarter-mile time shown to one decimal, through a pure formatter |
| W2-0 #64 | #65 | `38a5d8e` | Wave 1 retro; contract §20 applicability; exact mutation patches in `scripts/mutation-probe.mjs` |
| P1 #68 | #69 | `6b0772d` | `SimParams` injected at store creation, vehicle group only, with a whole-state fingerprint ([ADR 0007](../adr/0007-sim-params.md)) |
| W1-2 #70 | #71 | `74a6705` | Clutch temperature and downshift threshold oracles |
| Slice 09 #66 | #67 | `a656374` | Course slice "How wrong is the answer?" (error and order of accuracy) |

### Wave 4: hardening, Slice 12 and Slices 13a–13b (closed 2026-12-20; retro in [`docs/retros/wave-4.md`](../retros/wave-4.md))

| Issue | PR | Merge | What it did |
| --- | --- | --- | --- |
| W4-0 #92 | #93, #94 | `913173f`, `378c5c8` | Wave 3 closure docs (retro, debt register, handover); event-cap mutant corrected to non-equivalent |
| W4-1 #95 | #96 | `d799164` | Behavioural tests for the event cap and the exact-step-end upshift onset; mutants M41–M48 (48/48 dedicated) |
| W4-3 #97 | #98 | `495b5be` | `validate-mathml` fails a Phase 2 lesson with no `<math>`; committed lesson smoke test (`test:smoke`) with a planted-defect `--self-test`, in CI |
| W4-2 #99 | #100 | `2ef5bb6` | Deploy only the commit CI verified, through `workflow_run` ([ADR 0012](../adr/0012-deploy-only-ci-verified-commits.md)); deploy-job-only concurrency that never cancels; per-test timing artifacts; `historical.yml` |
| Slice 12 #101 | #102 | `ea7b3d5` | Course slice "First-order lags done right" (closes Track A; pre-B10 fixture) |
| Slice 13a #103 | #105 | `5d5a6bc` | Course slice "Which parameter matters most?" (elasticity; pre-B9 mass-elasticity fixture) |
| Slice 13b #104 | #106 | `a99ae8f` | Course slice "Building and interpreting a tornado chart" |
| W4-7 #109 | #110 | `14f9bed` | Wave 4 retro, debt register, handover; ADR 0004 points at ADR 0012's deploy concurrency |
| #107 | #108 | `3ff58c7` | Lesson gates hardened: the `<math>` presence tokenizer follows the browser's end-tag rules (`</scripture>` no longer ends a script), checked against Chromium on 160 cases in `test:smoke`; preset sections keyed by position; text inputs disturbed before a run reset |

Slice 13 was split into 13a and 13b by the owner (R3.4). Later slice numbers are unchanged.

**Final state of `master` at [`3ff58c7`](https://github.com/gwho/animatable/commit/3ff58c73de208892b50604f9a052d04341882a7c)** (end of Wave 4, verified 2026-12-20):

- `npm run verify` passes (338 Vitest tests), `lint` and `lint:docs` pass, and 389 script tests pass.
- `lint:html` reports 0 MathML problems; every Phase 2 lesson has native MathML.
- `verify:historical` reproduces 4/4 fixtures.
- `test:a11y` reports 0 violations on 17 pages at 320 and 1280 px (Chromium).
- `test:smoke`:
  - the `<math>` tokenizer agrees with Chromium on 160/160 cases;
  - the self-test catches every planted defect (10 fixtures);
  - 7 lessons × 2 widths, 0 problems.
- The mutation probe kills 48/48 with dedicated tests, with the fingerprint tests on and off. It was run at `a99ae8f`; `src/` is unchanged since.
- Production physics is unchanged across Wave 4: `src/` changed only by one test file, and the fingerprint is still `4dec5206…`.
- **Deployment, observed live:**
  - all six automatic deploys of Wave 4's gated era (`2ef5bb6`, `ea7b3d5`, `5d5a6bc`, `a99ae8f`, `14f9bed`, `3ff58c7`) published exactly the CI-passed SHA;
  - the live course files equal `master` byte for byte (54/54);
  - navigation 08 → 13b and the workbench load with no console errors.
- **Not yet verified (owner actions):**
  - a live manual redeploy (TD-20, open until evidenced) and, separately, a dry run (TD-24). The refused, stale and manual deploy paths are regression-tested only;
  - Firefox, WebKit and screen readers (TD-9, #60). All accessibility and smoke evidence is Chromium only.

### Wave 5: rotating inertia and Slices 14a–14b (closed 2026-12-25; retro in [`docs/retros/wave-5.md`](../retros/wave-5.md))

| Issue | PR | Merge | What it did |
| --- | --- | --- | --- |
| W5-5 #113 | #114 | `001c90f` | Pinned, checksum-verified `actionlint` in `static-checks` (pays TD-21) |
| R4 #115 | #116 | `3e8bcbf` | Rotating-inertia research report: the equation form, and illustrative values with ranges (no value could be sourced) |
| P2 #117 | #118 | `7e49b46` | Opt-in equivalent mass of rotating parts, `SimParams.inertia`, all 0 by default ([ADR 0013](../adr/0013-equivalent-mass.md)); clutch lock-up and release located inside the step when the engine has inertia; coupling work and rotational kinetic energy in the ledger |
| P2 records #119 | #120 | `cd8237a` | ADR 0013 accepted; handover and debt register |
| Slice 14a #121 | #122 | `9ee1025` | Course slice "Why does first gear make the car feel heavier?" (equivalent mass) |
| Slice 14b #123 | #124 | `7ef3407` | Course slice "Where does the flywheel's energy go?" (coupling work and the energy ledger) |
| Closure #125 | this PR | – | Wave 5 retro, debt register, handover |

Slice 14 was split into 14a and 14b by the owner (R3.4). Later slice numbers are unchanged. TD-25 was left for its own `fix(physics)` PR (Wave 6, #131).

**State of `master` at [`7ef3407`](https://github.com/gwho/animatable/commit/7ef3407)** (verified 2026-12-25):

- 478 Vitest tests and 469 script tests pass, and `verify:historical` reproduces 4/4 fixtures.
- `test:a11y` reports 0 violations on 19 pages, and `test:smoke` 0 problems on 9 lessons, each at 320 and 1280 px (Chromium).
- `src/` is unchanged since `7e49b46`. Both fingerprints reproduce: `4dec5206…` by default and `b31e07f6…` with the illustrative inertias.
- The deployed SHA is `7ef3407`, and the 60 live course files equal that commit.
- Firefox, WebKit and screen readers have not been checked (#60).

**State of `master` at [`7e49b46`](https://github.com/gwho/animatable/commit/7e49b46)** (verified 2026-12-23):

- 478 Vitest tests and 410 script tests pass. Typecheck, `lint`, `lint:docs` and `lint:html` pass.
- With the default parameters, the state is bit-identical to before P2: fingerprint `4dec5206…`. This does not cover every car with zero inertia: P2 also corrected the upshift search, which cars of about 150 kg or less can reach (ADR 0013, Consequences). The illustrative inertias have their own pinned fingerprint, `b31e07f6…`.
- `verify:historical` reproduces 4/4 fixtures. `test:a11y` reports 0 violations on 17 pages, and `test:smoke` 0 problems on 7 lessons, each at 320 and 1280 px (Chromium).
- The mutation probe kills 65/65 with dedicated tests, with the fingerprint tests on and off. It was run at the PR head `6cbc72b`, whose tree is identical.
- The deployed SHA is `7e49b46`, and the live course files (54/54) and workbench bundle equal that commit.

### Wave 3: Track A physics fixes, energy ledger and Slices 10–11 (closed 2026-12-19; retro in [`docs/retros/wave-3.md`](../retros/wave-3.md))

| Issue | PR | Merge | What it did |
| --- | --- | --- | --- |
| W3-0 #72 | #73 | `229b6cb` | Wave 2 retro; contract R13.5a (signed quantities) and R20.5–R20.7 (fingerprint re-pins, historical fixtures, mutation classes) |
| W3-7 #49 | #75 | `d79845f` | axe-core over every `course/` page at 320 and 1280 px in CI (`course-accessibility` job); Phase 1 lessons fixed |
| W3-4 #76 | #77 | `b906aaa` | Dedicated tests for M8, M12, M13, M27, M33, M34: 40/40 mutants killed by dedicated tests |
| B8 #78 | #79 | `d5607cd` | Wheel and rotor angles roll with distance (trapezoid), fingerprint re-pinned |
| #86 | #87 | `c952614` | B9 rate-sweep test given a 30 s budget after it timed out on `master` |
| B10 #80 | #81 | `7694ca4` | Free-rev lag uses the exact factor 1 − e^(−dt/τ); combined fingerprint `4dec5206…` |
| B9 #82 | #83 | `b958530` | ICE upshift starts at the exact 6,200 rpm crossing and lasts exactly 0.3 s; store event loop ([ADR 0010](../adr/0010-ice-shift-events-split-the-step.md)); Slice 09 "Before B9" table from a historical fixture |
| S2 #84 | #85 | `ff3f11f` | Energy ledger booked per integration sub-interval ([ADR 0011](../adr/0011-energy-ledger-per-sub-interval.md)) |
| Slice 10 #88 | #89 | `a5e4bad` | Course slice "Where does every joule go?" (four R1.3 exceptions, approved for Slice 10 only) |
| Slice 11 #90 | #91 | `9732d36` | Course slice "Cliffs, shifts and events" (full contract, R12.1 per increment, two sabotage experiments, pre-B3 fixture) |

**State of `master` at `9732d36`:** `npm run verify` passes (330 Vitest tests), 240 script tests pass, `verify:historical` reproduces both fixtures, axe reports 0 violations on 14 pages, and the mutation probe kills 40/40 with dedicated tests. CI and the Pages deploy are green. Known gaps are in the [debt register](debt-register.md).

**State of `master` at `a656374`:** `npm run verify` passes (235 Vitest tests), and the 127 script tests pass. CI and the Pages deploy are green.

**State of `master` at the end of Wave 1:** `npm run verify` passes (179 Vitest tests). Lint, docs lint, HTML/MathML lint and the 46 script tests pass. CI and the Pages deploy are green, and the live site was smoke-tested in Chromium. Firefox, WebKit and screen readers have never been checked (#60).

### Wave 6 so far: traction groundwork (in progress; no retro yet)

| Issue | PR | Merge | What it did |
| --- | --- | --- | --- |
| #127 | #128 | `9c32f4f` | Bounded every test that waits for a simulated event (pays TD-26) |
| #129 | #130 | `d153df7` | Corrected the Wave 5 merge record; merge commits are the rule again (D6-1) |
| #131 | #132 | `55ddf6c` | A step that starts exactly at the upshift speed starts the shift (pays TD-25) |
| #133 | #134 | `4de7c65` | Tests for the clamp in the clutch search (pays TD-27) |
| R5 #135 | #136 | `0bd1dcc` | Traction research report |
| B11 #137 | #138 | `0c26b83` | The gear loss follows the power flow ([ADR 0015](../adr/0015-gear-loss-follows-the-power-flow.md), pays TD-12); Slices 10, 11, 14a and 14b corrected |
| #139 | #140 | `891e5d2` | B11's records: benchmark result, one-time exception, loading-order bias |

**State of `master` at [`0c26b83`](https://github.com/gwho/animatable/commit/0c26b83)** (verified 2027-01-01):

- 619 Vitest tests pass, `verify:historical` reproduces 4/4 fixtures, `test:a11y` reports 0 violations and `test:smoke` 0 problems (Chromium).
- Fingerprints: `4dec5206…` by default, `2d91da63…` with the illustrative inertias.
- B11's official benchmark result is INCONCLUSIVE. The owner accepted that for B11 only (ADR 0015, TD-29).
- Firefox, WebKit and screen readers have not been checked (#60).

## 2. Remaining work against the Phase 2 roadmap

The roadmap is 19 course slices (08–26) plus a maths primer M1, in three tracks. Track A (08–12) is done. Track B has 13a, 13b, 14a and 14b; Slice 15 is next in the roadmap. The audits are summarised in §4. Each slice is one course PR and follows the [contract](../specs/phase-2-course-contract.md). Production changes come first, in their own `fix/` or `feat/` PRs (ADR 0006).

| Track | Slice | Central question | Production PRs that must merge first |
| --- | --- | --- | --- |
| A Trustworthy numbers | 09 | How wrong is the displayed quarter-mile time? (truncation error, order of accuracy) | B6 (done, #63). **Done** (#67) |
| | 10 | Where does every joule go? (energy ledger) | B1 (done), S2 energy ledger (done, #85). **Done** (#89) |
| | 11 | Cliffs, shifts and events (crossing interpolation) | B3 (done), B9 (done, #83), B8 (done, #79). **Done** (#91) |
| | 12 | First-order lags done right (exact exponential) | B10 (done, #81). **Done** (#102) |
| B Vehicle realism | 13a | Which parameter matters most? (elasticity) | feat P1 `SimParams` (done, #69, [ADR 0007](../adr/0007-sim-params.md)). **Done** (#105) |
| | 13b | Building and interpreting a tornado chart | P1. **Done** (#106) |
| | 14a | Why does first gear make the car feel heavier? (equivalent mass) | P1, feat P2 (done, #118, [ADR 0013](../adr/0013-equivalent-mass.md)). **Done** (#122) |
| | 14b | Where does the flywheel's energy go? (coupling work) | P2. **Done** (#124) |
| | 15 | Traction limit `min(F, μN)` | P1, **feat P3** |
| | 16 | Load transfer (RWD vs FWD launch) | P1, P3, **feat P4** |
| | 17 | Is the simulator right about real cars? (validation in class) | R2 (done) + owner decision on R2 tolerances |
| | 18 | Brakes and regen | P1, B11 η in reverse power flow (done, #137, [ADR 0015](../adr/0015-gear-loss-follows-the-power-flow.md)), **feat P5**, B2 (done) |
| C Electrical | 19 | Battery R_int and the sagging bus | P1, **feat P6** |
| | 20 | State of charge and drift | **feat P7** |
| | M1 | Maths primer: vectors, rotation matrices, phasors | none |
| | 21 | Clarke and Park transforms | **B7** phase order reversed twice in R (F15) |
| | 22 | dq voltage equations | R1 (done) + owner decision on Motor v2, **feat P8** Motor v2 core (fixes F10–F12) |
| | 23 | Current circle and MTPA | **feat P9** |
| | 24 | Motor loss map | **feat P10** |
| | 25 | Following a drive cycle (PI control) | **feat P11** headless runner + cycle data |
| | 26 | Energy per kilometre | **feat P12** |

Follow-ups that are not slices:

- **Retros.** Waves 0–5 are written ([`wave-5.md`](../retros/wave-5.md) is the latest). Q8 asks for one after each wave.
- **Debt.** Everything known to be unfinished, wrong or unverified is in the [debt register](debt-register.md), with a target wave.
- **#60** Firefox, WebKit and screen-reader verification. Keep this separate from physics PRs.

The full slice plan (objectives, time budgets, transfer tasks, mermaid dependency graph) and the audit cards F01–F26 are in the project's planning notes (`phase-2-planning/phase-2-slice-plan-v2.md`, `physics-audit-backlog.md`), outside the repository. Where the two disagree on slice numbers, the v2 slice plan used in the table above wins.

## 3. Outstanding decisions

| Decision | Options on the table | Needed before | Where it is argued |
| --- | --- | --- | --- |
| **Motor v2:** accept or reject R1's surface-PMSM set S1 as an opt-in `motorModel: 'dq-v2'` | A keep v1 and fix wording · B patch v1 readouts · **C S1, recommended** · D IPM `Lq/Ld = 2` (teaches MTPA, needs a solver) | Slice 21 planning, feat P8 | [R1 §10, §12](../research/R1-pmsm-parameter-set.md); retro F-2 |
| **Validation tolerances** per metric | R2's table: 0–100 ±10 %, trap speed ±5 %, coast-down 115→15 km/h ±10 %, quarter-mile ET report-only until the rollout convention is known | Slice 17 planning | [R2 §12](../research/R2-vehicle-parameter-provenance.md); retro F-4 |
| ~~**B6 display behaviour**~~ **Decided 2026-12-14** | One decimal, through a pure formatter | B6 (#63) | Audit card F13 |
| ~~**SimParams shape** (P1)~~ **Decided 2026-12-14** | Vehicle group only, groups added per slice; fail fast with a `RangeError`; wheel radius fixed. `DEFAULT_PARAMS`, `createSimulationStore({ params })`, `getParams()`, default bit-identical | feat P1 | [ADR 0007](../adr/0007-sim-params.md) |
| **R12.1** six-skill check per increment: keep, or refine | A keep as written · B one full check per slice plus a one-question check per increment | Revisit after the owner has done one slice's checks (Wave 4 applied it in full in 12, 13a, 13b) | [Wave 3 retro §A](../retros/wave-3.md), [Wave 4 retro §A](../retros/wave-4.md) |
| ~~**P2 default** (equivalent mass)~~ **Decided 2026-12-21** | Opt-in, every inertia 0 by default (D5-1) | feat P2 (#118) | [ADR 0013](../adr/0013-equivalent-mass.md) |

Settled decisions, which should not be reopened:

- **Q1:** new physics ships as opt-in model versions with a bit-identical default. Correctness fixes are on by default.
- **Q2/Q8:** each material bug gets its own issue, branch and PR, with a full bug record, and baselines never block a justified fix.
- **Q3:** validate in the vehicle class.
- **Q4/Q5/Q7:** maths just in time, slim 60–80 min slices, L3 companion notes.
- **Q6:** a `feat(physics)` PR merges before its course slice.
- **Q9:** research report format.
- **Q14–Q17:** MathML, fonts and `phase2.js`.
- **B-2:** the reverse inhibit.
- **W3-D2/W3-D5:** fingerprint re-pins (R20.5) and historical fixtures (R20.6).
- **Slice 11 (2026-12-18):** EV torque cliff as the centre, Filippov rule at L2, no production change.
- **Wave 4 (2026-12-19/20):** deploy gating through `workflow_run` (ADR 0012), including its concurrency design; Slice 13 split into 13a and 13b (R3.4); 13b's 75–80 min accepted; time estimates are not learner measurements.
- **Wave 5 (2026-12-21 to 23), in ADR 0013:** lossless reflection until B11 (D5-3), a separate gearbox-input inertia (D5-9), downshifts at the step start (D5-10), clutch lock-up and release located in the step when the engine has inertia (D5-11).
- **B11 (2026-12-30/31), in [ADR 0015](../adr/0015-gear-loss-follows-the-power-flow.md):** the gear loss follows the power flow and applies to the force the gears carry, which replaces D5-3. The inertia-enabled fingerprint is now `2d91da63…`; the default one is still `4dec5206…`. Slices 10, 11, 14a and 14b were corrected in the same pull request, an owner-approved exception to ADR 0006.
- **P3 (2026-12-29 to 2027-01-02), in [ADR 0014](../adr/0014-traction-limit.md):** ideal traction control without a slip state; static driven-axle share; off by default and no default values when on; the workbench keeps unlimited grip (Q5); course explorers will run the real engine through their own infrastructure PR after P3 (Q6).

The reasoning for each is in the contract, ADR 0006 and the research reports.

**Limits of the inertia model that later work must respect** ([Wave 5 retro §C](../retros/wave-5.md)):

- Some speed matches are prescribed. The energy difference lies outside the car's account, and the model cannot say how much would accelerate the vehicle and how much would dissipate as heat. Do not call it heat.
- A closed ledger shows that the entries agree with each other, not that their timing is right.
- Every inertia value is illustrative.

## 4. Dependencies, blockers and recommended order

**Blockers:**

- Track A is complete. The Track A audit (owner's planning notes, `wave-4/closure/track-a-audit.md`) finds Slices 08–12 complete and live; the Track B audit (`wave-4/closure/track-b-audit.md`) finds 13a and 13b complete and live. Neither has learner evidence yet.
- Slices 14a and 14b are complete and live. Slice 15 needs feat P3 first.
- Track B and the battery slices are unblocked (P1 merged).
- Slice 17 waits on the tolerance decision.
- Slices 22–24 wait on the Motor v2 decision.
- No technical blockers are known.

**Recommended order:**

1. Finish Wave 6 (§6).
2. Pay the high-severity items in the [debt register](debt-register.md) before the slices that depend on them.
3. Ask the owner for the Motor v2 and tolerance decisions while Track A runs, so Slices 17 and 21–22 are not stalled.
4. Track B (13–18), then Track C (19–20, M1, 21–26). M1 can be written any time before 21.

**Process rules for every PR:**

- **Branches and labels:** prefixes `docs/ fix/ test/ feat/ research/ slice/`. Labels `physics research docs slice ci` (ADR 0006).
- **Issues:** one issue per PR, with native issue dependencies for blocking.
- **Commits:** small and Conventional, one learning outcome or one verifiable step each.
- **PR flow:**
  - Open a draft after the first verified commit.
  - Run `/code-review` before commits, and give the PR an independent reviewer. CodeRabbit is advisory only (R18.8).
  - Write the PR body per CLAUDE.md: Summary, bottom-up Merge Danger, Blast Radius, tiered Evidence, what was not verified. Add a commit-reading learning guide.
  - Mark ready only when CI is green on the head SHA.
- **Deployment:** a merge to `master` normally deploys itself once its CI push run succeeds (ADR 0012). CI success alone is not proof of publication: in the rare case in ADR 0012's Concurrency section an automatic deploy is skipped and the site stays on the previous commit. Check the deploy run's gate log and the Pages deployment SHA. **Manual recovery:** Actions → "Deploy to GitHub Pages" → Run workflow on `master` with `dry_run` off; it publishes the tip only if a successful CI push run on `master` of this repository exists for that exact SHA. A **dry run** (`dry_run` on) is a separate check: it runs the gate and build, skips the push and branch checks and publishes nothing. The agent's token cannot dispatch workflows, so the owner runs both. **Evidence so far:** automatic deploys are observed live (4 of 4 published the CI-passed SHA); the refused, stale, live-manual and dry-run paths are regression-tested only. Neither manual path has been run (debt TD-20 live redeploy, open until evidenced; TD-24 dry run).
- **Merging:** the owner approves every merge. Merge with a merge commit and the `sha` precondition; a squash needs the owner's explicit exception for that PR. Never rebase or force-push a PR branch. In a glossary conflict, keep `master`'s entries first (R18.7).

## 5. Files to read first

| File | What it governs |
| --- | --- |
| [`CLAUDE.md`](../../CLAUDE.md) | Architecture invariants, physics rules, verification commands, PR template |
| [`docs/specs/phase-2-course-contract.md`](../specs/phase-2-course-contract.md) | Every Phase 2 course rule, Definition of Done, R18.7 merge procedure |
| [`docs/specs/phase-2-templates/`](../specs/phase-2-templates/slice-plan.md) | Slice plan, tutorial, lesson, lab, companion, bug record, PR body templates |
| [`docs/adr/0006-phase-2-work-types.md`](../adr/0006-phase-2-work-types.md) | Work types, branch prefixes, labels; ADR 0007 reserved for SimParams |
| [`docs/adr/0008-filippov-step-at-torque-cliffs.md`](../adr/0008-filippov-step-at-torque-cliffs.md), [`0009`](../adr/0009-direction-change-inhibit.md) | Wave 1 physics decisions |
| ADRs [0001](../adr/0001-pure-physics-boundary.md)–[0005](../adr/0005-course-in-repo-static-html.md) | Pure physics boundary, fixed-timestep store, injected seams, CI jobs, course as static HTML |
| [`docs/research/`](../research/README.md) | R1–R3 reports, template, experiments |
| [`docs/adr/0012-deploy-only-ci-verified-commits.md`](../adr/0012-deploy-only-ci-verified-commits.md) | Deploy gating, concurrency, manual redeploy and dry run |
| [`docs/adr/0010-ice-shift-events-split-the-step.md`](../adr/0010-ice-shift-events-split-the-step.md), [`0011`](../adr/0011-energy-ledger-per-sub-interval.md) | Wave 3 physics decisions: shift events split the step; the energy ledger |
| [`docs/retros/wave-0.md`](../retros/wave-0.md) to [`wave-5.md`](../retros/wave-5.md) | Findings F-1 to F-15, W1-1 to W1-5, W2-1 to W2-8, W3-1 to W3-10, W4-1 to W4-6, W5-1 to W5-8 and their status |
| [`docs/handover/debt-register.md`](debt-register.md) | Outstanding technical and educational debt, with targets |
| [`scripts/historical/`](../../scripts/historical/) and `npm run verify:historical` | Frozen "before" results and how to regenerate them from pinned commits (R20.6) |
| [`docs/agents/issue-tracker.md`](../agents/issue-tracker.md), [`domain.md`](../agents/domain.md) | Issue conventions (draft-first, no triage labels) and domain context |
| [`GLOSSARY.md`](../../GLOSSARY.md) | Canonical terms; new terms go here in the same PR |
| [`course/tutorials/11-cliffs-shifts-and-events.md`](../../course/tutorials/11-cliffs-shifts-and-events.md) | The most complete Phase 2 slice: full R12.1, fixtures, sabotage experiments, tested hand ports |

## 6. Next step

Wave 6 is in progress (§1). In this order:

1. feat P3, the traction limit (#141, [ADR 0014](../adr/0014-traction-limit.md)), built and within its performance budget on a [new benchmark](../specs/step-benchmark.md) (pays TD-29). It merges with the owner's separate approval.
2. A plan for the rest of Wave 6, in its own thread.
3. A separate pull request so that course pages can run the real engine, then Slice 15.

Still undecided: Motor v2 and the validation tolerances (§3).

Tracked separately: #60 (Firefox, WebKit and screen readers). Owner actions: TD-20 (live manual redeploy) and TD-24 (dry run).

Each PR merges only with the owner's explicit approval.

### Rules for a `feat(physics)` PR (owner's Q6 policy, not otherwise written in the repository)

- **Before implementing, write down:**
  - the governing equations, SI units, sign conventions, assumptions and limits, and extension points;
  - at least one hand-calculated example with its expected numbers;
  - the V&V methods and the computational cost.
- **TDD:** cover analytic reference cases, invariants, boundaries, stability, timestep sensitivity, invalid inputs, determinism and backward compatibility with the baseline. Document every tolerance and why it is that value.
- **Model selection:** new models are opt-in, with the baseline kept for comparison and a clear way to choose a model. No generic plugin framework until several concrete implementations justify one.
- **Scope:** one capability per feature PR. The course slice that teaches it is a separate PR, cites the merged SHA, and includes a reconstruction lab (contract R10).

## 7. Learner progress

The owner is learning to read, review and write this code. Each meaningful PR comes with a companion lesson in the project conversation (not in `src/` or `course/`): problem, concepts, guided reading order with permalinks, a code walkthrough, a hand-traced example, how to read the tests, three exercises done in a scratch folder outside the repository, and three check questions. Exercises never block development.

Wave 3's companion lessons were 4–9 (B8, B10, B9, the energy ledger, Slice 10, Slice 11). Lessons 7 and 9 are interactive pages that embed the real physics. Wave 4 added Track B programming lessons 11 (numerical differentiation, sweeps, regression tests) and 12 (sorting, transforms, charts; interactive). Wave 5 added Track B lessons 13 (reading a research experiment) and 14 (from a physical equation to production code); §13 of lesson 14 is an exercise on energy transferred, dissipated or outside the accounting boundary. All live in the owner's learning workspace (`learning-workspace/`, outside the repository), with a learning record and the Track A assessment (Slices 08–12; questions, progressive hints and a marking guide, no solutions until attempted). Keep the workspace, lessons and assessment records as they are; learner assessment is independent of development and never blocks a PR.

**Recorded competence:** every topic is at "introduced". No exercise or assessment answer has been submitted yet, so nothing is recorded as practised or demonstrated. A topic moves up only on evidence the owner produces independently. **Time budgets** in the slices are author or reading-rate estimates; the learning record's "Actual" column is filled only from the owner's attempts.
