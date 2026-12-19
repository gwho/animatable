# Phase 2 handover (after Wave 3)

- **Written:** 2026-12-14, at `master` [`97e79e0`](https://github.com/gwho/animatable/commit/97e79e0) (merge of #59). **Updated** 2026-12-15 at [`a656374`](https://github.com/gwho/animatable/commit/a656374) (end of Wave 2): Wave 2 table, Wave 3 pointer (§6) and learner progress (§7). **Updated** 2026-12-19 at [`9732d36`](https://github.com/gwho/animatable/commit/9732d36) (end of Wave 3): Wave 3 table, slice status, the [debt register](debt-register.md), Wave 4 pointer (§6) and learner progress (§7).
- **Purpose:** a fresh agent or contributor can continue Phase 2 from this file and the files it links, without the conversation history.
- **Status words:** *Done* means merged to `master` with its issue closed. *Decided* means the owner chose and the choice is recorded in the linked file. *Open* means nobody has decided yet.

## 1. Completed work

Phase 1 (Slices 01–07, PRs #10 and #18–#24) is merged. Phase 2 so far is four waves (0–3), all merged with merge commits per contract R18.7.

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

## 2. Remaining work against the Phase 2 roadmap

The roadmap is 19 course slices (08–26) plus a maths primer M1, in three tracks. Slices 08–11 are done; Track A closes with Slice 12. The Track A audit result is summarised in §4. Each slice is one course PR and follows the [contract](../specs/phase-2-course-contract.md). Production changes come first, in their own `fix/` or `feat/` PRs (ADR 0006).

| Track | Slice | Central question | Production PRs that must merge first |
| --- | --- | --- | --- |
| A Trustworthy numbers | 09 | How wrong is the displayed quarter-mile time? (truncation error, order of accuracy) | B6 (done, #63). **Done** (#67) |
| | 10 | Where does every joule go? (energy ledger) | B1 (done), S2 energy ledger (done, #85). **Done** (#89) |
| | 11 | Cliffs, shifts and events (crossing interpolation) | B3 (done), B9 (done, #83), B8 (done, #79). **Done** (#91) |
| | 12 | First-order lags done right (exact exponential) | B10 (done, #81). **Next: Wave 4** |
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

- **Retros.** Waves 0–3 are written ([`wave-3.md`](../retros/wave-3.md) is the latest). Q8 asks for one after each wave.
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
| **R12.1** six-skill check per increment: keep, or refine | A keep as written · B one full check per slice plus a one-question check per increment | Revisit after the owner has done one slice's checks | [Wave 3 retro §A](../retros/wave-3.md) |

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

The reasoning for each is in the contract, ADR 0006 and the research reports.

## 4. Dependencies, blockers and recommended order

**Blockers:**

- Nothing blocks Track A: Slice 12's fix (B10) is merged. The Track A audit (owner's planning notes, `wave-3/closure/track-a-audit.md`) finds Slices 08–11 complete and live, with gaps in verification depth and no learner evidence yet.
- Track B and the battery slices are unblocked (P1 merged).
- Slice 17 waits on the tolerance decision.
- Slices 22–24 wait on the Motor v2 decision.
- No technical blockers are known.

**Recommended order:**

1. **Wave 4** as proposed in the owner's planning notes (`wave-4/wave-4-roadmap.md`), once approved: event-boundary tests and new mutants, CI and deploy gating, lesson tooling, Slice 12, then Slice 13.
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
| [`docs/adr/0010-ice-shift-events-split-the-step.md`](../adr/0010-ice-shift-events-split-the-step.md), [`0011`](../adr/0011-energy-ledger-per-sub-interval.md) | Wave 3 physics decisions: shift events split the step; the energy ledger |
| [`docs/retros/wave-0.md`](../retros/wave-0.md) to [`wave-3.md`](../retros/wave-3.md) | Findings F-1 to F-15, W1-1 to W1-5, W2-1 to W2-8, W3-1 to W3-10 and their status |
| [`docs/handover/debt-register.md`](debt-register.md) | Outstanding technical and educational debt, with targets |
| [`scripts/historical/`](../../scripts/historical/) and `npm run verify:historical` | Frozen "before" results and how to regenerate them from pinned commits (R20.6) |
| [`docs/agents/issue-tracker.md`](../agents/issue-tracker.md), [`domain.md`](../agents/domain.md) | Issue conventions (draft-first, no triage labels) and domain context |
| [`GLOSSARY.md`](../../GLOSSARY.md) | Canonical terms; new terms go here in the same PR |
| [`course/tutorials/11-cliffs-shifts-and-events.md`](../../course/tutorials/11-cliffs-shifts-and-events.md) | The most complete Phase 2 slice: full R12.1, fixtures, sabotage experiments, tested hand ports |

## 6. Recommended next implementation task

**Wave 4, after the owner approves its roadmap** (proposed 2026-12-19, in the owner's planning notes at `phase-2-planning/wave-4/wave-4-roadmap.md`). The proposal:

1. Merge the Wave 3 closure docs.
2. Add a test for the B9 onset at exactly the step end, and mutants M41–M48 for the event and ledger code (debt TD-1, TD-2).
3. Gate the Pages deploy on CI, record slow-test timings and run `verify:historical` in CI (TD-3 to TD-5).
4. Fail Phase 2 lessons without MathML, and commit a lesson smoke script (TD-6, TD-7).
5. Build Slice 12 (exact first-order lag), which closes Track A.
6. Build Slice 13 (parameter sensitivity), which opens Track B.

Do not start Wave 4 before the owner approves the roadmap. Each PR merges only with the owner's explicit approval.

*Wave 3 (approved 2026-12-15) is complete: see §1.*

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

Wave 3's companion lessons were 4–9 (B8, B10, B9, the energy ledger, Slice 10, Slice 11). Lessons 7 and 9 are interactive pages that embed the real physics. They live in the owner's learning workspace (`learning-workspace/`, outside the repository), with a learning record and a cumulative Track A programming assessment.

**Recorded competence:** every topic is at "introduced". No exercise or assessment answer has been submitted yet, so nothing is recorded as practised or demonstrated. A topic moves up only on evidence the owner produces independently.
