# Phase 2 handover (after Wave 2)

- **Written:** 2026-12-14, at `master` [`97e79e0`](https://github.com/gwho/animatable/commit/97e79e0) (merge of #59). **Updated** 2026-12-15 at [`a656374`](https://github.com/gwho/animatable/commit/a656374) (end of Wave 2): Wave 2 table, Wave 3 pointer (§6) and learner progress (§7).
- **Purpose:** a fresh agent or contributor can continue Phase 2 from this file and the files it links, without the conversation history.
- **Status words:** *Done* means merged to `master` with its issue closed. *Decided* means the owner chose and the choice is recorded in the linked file. *Open* means nobody has decided yet.

## 1. Completed work

Phase 1 (Slices 01–07, PRs #10 and #18–#24) is merged. Phase 2 so far is three waves (0–2), all merged with merge commits per contract R18.7.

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

**State of `master` at `a656374`:** `npm run verify` passes (235 Vitest tests), and the 127 script tests pass. CI and the Pages deploy are green.

**State of `master` at the end of Wave 1:** `npm run verify` passes (179 Vitest tests). Lint, docs lint, HTML/MathML lint and the 46 script tests pass. CI and the Pages deploy are green, and the live site was smoke-tested in Chromium. Firefox, WebKit and screen readers have never been checked (#60).

## 2. Remaining work against the Phase 2 roadmap

The roadmap is 19 course slices (08–26) plus a maths primer M1, in three tracks. Slices 08 and 09 are done. Each slice is one course PR and follows the [contract](../specs/phase-2-course-contract.md). Production changes come first, in their own `fix/` or `feat/` PRs (ADR 0006).

| Track | Slice | Central question | Production PRs that must merge first |
| --- | --- | --- | --- |
| A Trustworthy numbers | 09 | How wrong is the displayed quarter-mile time? (truncation error, order of accuracy) | B6 (done, #63). **Done** (#67) |
| | 10 | Where does every joule go? (energy ledger) | B1 (done), energy ledger feat (S2, ADR 0011) |
| | 11 | Cliffs, shifts and events (crossing interpolation) | B3 (done), B9 shift onset and end at their exact times (F17, done, #83), B8 wheel/rotor angle rolls with distance (F16, #78, merged with its PR) |
| | 12 | First-order lags done right (exact exponential) | B10 exact lag α = 1 − e^(−dt/τ) (F18, #80, merged with its PR) |
| B Vehicle realism | 13 | Which parameter matters most? (sensitivity) | feat P1 `SimParams` (done, #69, [ADR 0007](../adr/0007-sim-params.md)) |
| | 14 | Equivalent mass of rotating parts | P1, **feat P2** |
| | 15 | Traction limit `min(F, μN)` | P1, **feat P3** |
| | 16 | Load transfer (RWD vs FWD launch) | P1, P3, **feat P4** |
| | 17 | Is the simulator right about real cars? (validation in class) | R2 (done) + owner decision on R2 tolerances |
| | 18 | Brakes and regen | P1, **B11** η in reverse power flow (F19), **feat P5**, B2 (done) |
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

- **Retros.** Wave 1 ([`wave-1.md`](../retros/wave-1.md)) and Wave 2 ([`wave-2.md`](../retros/wave-2.md)) are written. Q8 asks for one after each wave.
- **#49** Phase 1 lessons: scroll regions not keyboard-focusable at 320 px. Then add axe to CI for `course/` (retro F-5).
- **#60** Firefox, WebKit and screen-reader verification. Keep this separate from physics PRs.
- **Research experiments in CI** (retro F-6). Run `docs/research/experiments/` in `test:scripts`, compared against the production functions.

The full slice plan (objectives, time budgets, transfer tasks, mermaid dependency graph) and the audit cards F01–F26 are in the project's planning notes (`phase-2-planning/phase-2-slice-plan-v2.md`, `physics-audit-backlog.md`), outside the repository. Where the two disagree on slice numbers, the v2 slice plan used in the table above wins.

## 3. Outstanding decisions

| Decision | Options on the table | Needed before | Where it is argued |
| --- | --- | --- | --- |
| **Motor v2:** accept or reject R1's surface-PMSM set S1 as an opt-in `motorModel: 'dq-v2'` | A keep v1 and fix wording · B patch v1 readouts · **C S1, recommended** · D IPM `Lq/Ld = 2` (teaches MTPA, needs a solver) | Slice 21 planning, feat P8 | [R1 §10, §12](../research/R1-pmsm-parameter-set.md); retro F-2 |
| **Validation tolerances** per metric | R2's table: 0–100 ±10 %, trap speed ±5 %, coast-down 115→15 km/h ±10 %, quarter-mile ET report-only until the rollout convention is known | Slice 17 planning | [R2 §12](../research/R2-vehicle-parameter-provenance.md); retro F-4 |
| ~~**B6 display behaviour**~~ **Decided 2026-12-14** | One decimal, through a pure formatter | B6 (#63) | Audit card F13 |
| ~~**SimParams shape** (P1)~~ **Decided 2026-12-14** | Vehicle group only, groups added per slice; fail fast with a `RangeError`; wheel radius fixed. `DEFAULT_PARAMS`, `createSimulationStore({ params })`, `getParams()`, default bit-identical | feat P1 | [ADR 0007](../adr/0007-sim-params.md) |

Settled decisions, which should not be reopened:

- **Q1:** new physics ships as opt-in model versions with a bit-identical default. Correctness fixes are on by default.
- **Q2/Q8:** each material bug gets its own issue, branch and PR, with a full bug record, and baselines never block a justified fix.
- **Q3:** validate in the vehicle class.
- **Q4/Q5/Q7:** maths just in time, slim 60–80 min slices, L3 companion notes.
- **Q6:** a `feat(physics)` PR merges before its course slice.
- **Q9:** research report format.
- **Q14–Q17:** MathML, fonts and `phase2.js`.
- **B-2:** the reverse inhibit.

The reasoning for each is in the contract, ADR 0006 and the research reports.

## 4. Dependencies, blockers and recommended order

**Blockers:**

- Nothing blocks Track A.
- Track B and the battery slices are unblocked (P1 merged).
- Slice 17 waits on the tolerance decision.
- Slices 22–24 wait on the Motor v2 decision.
- No technical blockers are known.

**Recommended order:**

1. **Wave 3** in the approved order (§6): retro, accessibility, mutant tests, B8, B10, B9 with Slice 09, Slice 10, Slice 11.
2. Slice 12 (after B10) in Wave 4, with Slice 11 if it is deferred.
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
- **Merging:** the owner approves every merge. Merge with a merge commit and the `sha` precondition. Never rebase or force-push a PR branch. In a glossary conflict, keep `master`'s entries first (R18.7).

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
| [`docs/retros/wave-0.md`](../retros/wave-0.md), [`wave-1.md`](../retros/wave-1.md), [`wave-2.md`](../retros/wave-2.md) | Findings F-1 to F-15, W1-1 to W1-5, W2-1 to W2-8 and their status |
| [`docs/agents/issue-tracker.md`](../agents/issue-tracker.md), [`domain.md`](../agents/domain.md) | Issue conventions (draft-first, no triage labels) and domain context |
| [`GLOSSARY.md`](../../GLOSSARY.md) | Canonical terms; new terms go here in the same PR |
| [`course/tutorials/08-stepping-time-forward.md`](../../course/tutorials/08-stepping-time-forward.md) | The worked example of a finished Phase 2 slice |

## 6. Recommended next implementation task

**Wave 3** (approved by the owner 2026-12-15): finish Track A. Order: Wave 2 retro (#72), accessibility and axe in CI (#49), dedicated mutant tests, B8, B10, B9 with its Slice 09 update in one PR, Slice 10, Slice 11 (the item to move to Wave 4 if needed, with the reason reported first). The owner's Wave 3 decisions W3-D2 (fingerprint re-pin) and W3-D5 (historical fixtures) are contract R20.5 and R20.6; W3-D4 puts B9 and its Slice 09 update in one PR. Each PR is merged only with the owner's explicit approval.

*Wave 2 recommended B6 here; it is done (#63).*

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

| Wave 3 item | Stage | Focus |
| --- | --- | --- |
| W3-0 retro | Early: explain everything | Reading history with `git log`; what CI checks; what a fingerprint test is |
