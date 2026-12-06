# Draft issues: Bottom-Up Engineering Course

Status: **Draft. Not published to GitHub.**

- Generated from [`bottom-up-course.md`](bottom-up-course.md).
- Follows [`docs/agents/issue-tracker.md`](../agents/issue-tracker.md): titles are `Slice 0N: …`, each issue has one branch `slice/0N-slug`, and labels are `slice` plus `docs` or `ci` as applicable.
- `#S1` is replaced with Slice 01's real issue number at publish time. Slice 01 is created first, so the target exists before anything references it.

## Blocking edges

Slice 01 blocks each of Slices 02–07. There are no edges between Slices 02–07 (spec §6.1–6.2).

| Issue | Blocked by | What it needs from Slice 01 |
| --- | --- | --- |
| Slice 01 | none | n/a: it creates the scaffold |
| Slice 02 | Slice 01 | `assets/course.css`; `quiz.js` slider primitive (torque plot); map blocks `#slice-02` and `#slice-01`/`#slice-03` for previous/next; `deploy.yml` course copy |
| Slice 03 | Slice 01 | `assets/course.css`; `quiz.js` quiz primitive ("Will this test pass?"); map blocks `#slice-02`–`#slice-04`; `deploy.yml` course copy |
| Slice 04 | Slice 01 | `assets/course.css`; `quiz.js` tracer and slider primitives (`advance()` tracer); map blocks `#slice-03`–`#slice-05`; `deploy.yml` course copy |
| Slice 05 | Slice 01 | `assets/course.css`; `quiz.js` slider primitive (tooth-count sliders, DPR toggle); map blocks `#slice-04`–`#slice-06`; `deploy.yml` course copy |
| Slice 06 | Slice 01 | `assets/course.css`; `quiz.js` primitives (lifecycle simulator); map blocks `#slice-05`–`#slice-07`; `deploy.yml` course copy |
| Slice 07 | Slice 01 | `assets/course.css`; `quiz.js` primitives (DAG stepper); map blocks `#slice-06`, `#slice-07`; `deploy.yml` course copy, which its tutorial also cites |

Teaching order (1 → 7) is kept by three things:

- the order of the course maps
- each lesson's previous/next links, which target `../index.html#slice-0N`
- each tutorial's prerequisite links

Merge order is otherwise free.

## Shared acceptance criteria (copied into every issue)

- [ ] **`course/tutorials/0N-slug.md`** has:
  - objectives
  - a pinned-commit banner
  - a code walk with `file#Lx-Ly` permalinks pinned to a commit on `master`, each range re-read and confirmed to support its sentence
  - ADR and glossary links
  - a "Why Not the Obvious Way?" table with at least 4 rows
  - 3 check-yourself questions
  - prerequisites linked via course-map anchors only
- [ ] **`course/lessons/000N-slug.html`** is:
  - an `<!DOCTYPE html>` page
  - zero-build, using only `../assets/course.css` and `../assets/quiz.js` (a classic script) plus inline slice-specific script
  - home to at least one live widget
  - linked previous/next to `../index.html#slice-0(N±1)`
- [ ] **`course/labs/0N-slug-lab.md`** has:
  - a trace prediction with exact expected values
  - a sabotage diff whose claimed test outcome was reproduced, for `/diagnosing-bugs`
  - a 10–25 line TDD edit whose first test is red against current code, for `/tdd`
- [ ] **Course maps:** only this slice's block in `course/README.md` (`## Slice 0N`) and `course/index.html` (`<article id="slice-0N">`) changes, from "Coming soon" to links.
- [ ] **Checks:**
  - [ ] `npm run lint:docs`, `npm run lint:html` and `npm run verify` exit 0.
  - [ ] All three CI Gates are green.
  - [ ] The lesson was opened over `file://`, recorded in Evidence Tier 3.
- [ ] **New terms** are added to `GLOSSARY.md`, appended in slice order.
- [ ] **PR:** uses the `CLAUDE.md` `pr` template, with `Closes #N`.

---

## Slice 01: Types, Constants & Domain Invariants

Labels: `slice`, `docs`, `ci` · Branch: `slice/01-types-constants-invariants` · Blocked by: none · Blocks: Slices 02–07

### What to build

Course scaffold:

- `course/assets/course.css`
- `course/assets/quiz.js`: a classic script with the quiz, tracer and slider primitives, documented in its header
- `course/index.html`: seven `<article id="slice-0N">` cards in teaching order, 02–07 marked "Coming soon"
- `course/README.md`: seven `## Slice 0N` sections
- `.github/workflows/deploy.yml`: copy all of `course/` to `dist/course/`
- `scripts/validate-html.mjs`: `CONTENT_DIRS` covers `course`
- stale descriptions updated: the `CLAUDE.md` Deployment section and the ADR 0004 Decision paragraph
- ADR 0005
- glossary entries for the course terms
- `docs/specs/bottom-up-course*.md`

First layer:

- `tutorials/01-types-constants-invariants.md`
- `lessons/0001-types-constants-invariants.html`: the tier-classification quiz
- `labs/01-types-constants-invariants-lab.md`

### Specific acceptance criteria

- [ ] **Tutorial citations at the pinned SHA:**
  - `types.ts` L6–29 and L114–137
  - `powertrains.ts` L11–21 and L59–70
  - `drivetrain.ts` L23–53 and L256–257
  - `vehicleDynamics.ts` L16–36
  - `simulationStore.ts` L42–64
  - `math.ts` L6–54
  - ADR 0001
- [ ] **Constants:** the why-not table includes "one `constants.ts`" vs. co-located constants. The repo has no `constants.ts`.
- [ ] **Local `file://`** (Playwright, or by hand):
  - Opening `course/lessons/0001-…html` applies `course.css`; assert a computed style from it, e.g. the body background.
  - Answering a quiz question writes feedback into the `aria-live` region.
  - Opening `course/index.html` applies `course.css`.
- [ ] **Pages project subpath, before merge:**
  - Reproduce the artifact layout locally: `npm run build` with `PAGES_BASE=/animatable/`, then run the new copy step verbatim.
  - Serve a directory where `animatable/` → `dist/`.
  - At `/animatable/course/lessons/0001-…html`, the CSS applies and answering a quiz question gives feedback.
  - At `/animatable/course/`, the map's CSS applies.
- [ ] **Artifact contents:** after the copy step, `dist/course/index.html`, `dist/course/assets/course.css`, `dist/course/assets/quiz.js` and `dist/course/lessons/0001-…html` exist. List them in Evidence Tier 2.
- [ ] **Pages, after merge:** the `Deploy to GitHub Pages` run is green, and `https://gwho.github.io/animatable/course/` plus the lesson pass the same CSS and quiz checks. Record this as a post-merge comment on the issue.
- [ ] **HTML validation:** `npm run lint:html` validates `course/index.html` as well as the lesson. Its file count appears in Evidence.

### Merge Danger (pre-assessed, per the `CLAUDE.md` `pr` template)

The rule is in `CLAUDE.md` § Slices & Pull Requests, item 2: classify bottom-up, rate each changed file group 🟢/🟡/🔴, and roll up to the maximum. The repo defines the method; the per-area levels below apply it.

| Area | Risk | Reason |
| --- | --- | --- |
| `course/**` (new static files) | 🟢 | New paths; nothing in the app or tests consumes them. |
| `docs/` (ADR 0005, ADR 0004 text, specs), `GLOSSARY.md`, `CLAUDE.md` text | 🟢 | Prose, checked by `lint:docs` on the PR. |
| `scripts/validate-html.mjs` | 🟢 | `static-checks` runs it on this same PR. A wrong path would print "skipping", and Evidence must show the validated file count. |
| `.github/workflows/deploy.yml` | 🟡 | It runs only on push to `master` (L3–9), and `ci.yml` never executes it. The copy step is first exercised on the live deploy. If it fails, the `deploy` job (`needs: build`) is skipped and the previous site stays live, so the workbench is unaffected. Rollback is a revert. |

**Overall: 🟡 Medium**, set by `.github/workflows/deploy.yml`.

---

## Slice 02: Pure Physics Solvers & Zero-Speed Clamping

Labels: `slice`, `docs` · Branch: `slice/02-pure-solvers-zero-speed` · Blocked by: #S1

### What to build

A tutorial, lesson and lab on:

- torque curves as pure functions
- the stateful `(state, input) → wheel torque` step
- the stall latch
- static friction at `v = 0`

Lesson widget: sliders for RPM, throttle and Field Weakening, driving a live torque plot. The ported formula is source-annotated.

### Specific acceptance criteria

- [ ] **Tutorial citations:**
  - `powertrains.ts` L23–53, L72–90 and L109–147
  - `drivetrain.ts` L100–108, L110–243 (stall latch **L212–220**), L245–250 and L280–290
  - `vehicleDynamics.ts` L1–11, L55–89 and L96–117
  - `math.ts` L45–54
- [ ] **Lab sabotage:** `vehicleDynamics.ts` L78 full-limit static friction, which fails the `physics.test.ts` L182 test.
- [ ] **Lab TDD:** an `evPowerKw` helper.

---

## Slice 03: Seam-First Unit Testing with Vitest

Labels: `slice`, `docs` · Branch: `slice/03-seam-first-testing` · Blocked by: #S1

### What to build

A tutorial, lesson and lab on:

- testing through seams
- the Pure Physics Boundary test
- fake-timer scenario tests
- pure-TS view-model tests

Lesson widget: a "Will this test pass?" retrieval quiz with 6 items.

### Specific acceptance criteria

- [ ] **Tutorial citations:**
  - `physics.test.ts` L33, L104, L148, L170, L240, L309–322 (React *and* DOM globals) and L355
  - `scenarios.test.ts`
  - the module `__tests__/` directories
  - ADR 0003
- [ ] **Lab sabotage:** `drivetrain.ts` L177 without the epsilon, which fails the L149 Shift Interrupt test.
- [ ] **Lab TDD:** `wouldStallIfLocked`, red first.

---

## Slice 04: The 60fps State Boundary

Labels: `slice`, `docs` · Branch: `slice/04-60fps-state-boundary` · Blocked by: #S1

### What to build

A tutorial, lesson and lab on:

- the Fixed-Timestep Loop
- Dual-Tier State Access
- the `FrameScheduler` / rAF binding
- `useSyncExternalStore` snapshot stability

Lesson widget: an `advance()` code tracer with frame-delta and `timeScale` sliders.

### Specific acceptance criteria

- [ ] **Tutorial citations:**
  - `simulationStore.ts` L1–11, L45–52, L66–115, L217–247, L249–279, L310–319, L364–380 and L406–407
  - `src/app/simulation.ts`
  - `src/hooks/*`
  - ADR 0002
- [ ] **Tracer:** reproduces the glossary bounds — at most 0.133 s of raw time per call, at most 8 steps, backlog ≤ `FIXED_DT`.
- [ ] **Lab TDD:** a step-cap and backlog-trim test, which is not yet covered by any test.

---

## Slice 05: Rendering Primitives (SVG Gear Kinematics vs. HiDPI Canvas)

Labels: `slice`, `docs` · Branch: `slice/05-svg-gears-hidpi-canvas` · Blocked by: #S1

### What to build

A tutorial, lesson and lab on:

- exact gear meshing with the phase offset
- imperative updates by ref
- the HiDPI canvas backing store

Lesson widget: tooth-count sliders with a naive/exact meshing toggle, plus a canvas with a DPR-scaling toggle.

### Specific acceptance criteria

- [ ] **Tutorial citations:**
  - `gearGeometry.ts` L62–72
  - `reverseModel.ts` L180 and L209–214
  - `MotorCrossSection.tsx` L253–296
  - `InverterScope.tsx` L110–124 and L179–180
  - `shared/format.ts` L6–13
- [ ] **Lab sabotage:** drop `- Math.PI / drivenTeeth`, which fails 4 tests.
- [ ] **Lab TDD:** a `fitCanvasToDpr` helper.

---

## Slice 06: React Composition, Lifecycle Cleanup & Scenario Presets

Labels: `slice`, `docs` · Branch: `slice/06-composition-lifecycle-scenarios` · Blocked by: #S1

### What to build

A tutorial, lesson and lab on:

- tab and overview composition
- `ModuleFrame` / `useModuleActive` rAF gating
- the renderer registry
- `uiPrefs`
- `createScenarioRunner` with injected timers

Lesson widget: a lifecycle simulator.

### Specific acceptance criteria

- [ ] **Tutorial citations:**
  - `src/app/App.tsx` L14–32, L100–123, L127 and L126–152. This is the real path, not `src/App.tsx`.
  - `moduleActivity.tsx` L1–51
  - `DrivetrainSimulator.tsx` L65–92
  - `uiPrefs.ts`
  - `scenarios.ts` L9–136
- [ ] **Lab trace:** a 6-row `isModuleAnimating` table.
- [ ] **Lab TDD:** a fake-timer "Scenario E".

---

## Slice 07: CI/CD Pipelines, Lockfile Determinism & PR Review Gates

Labels: `slice`, `docs`, `ci` · Branch: `slice/07-ci-cd-review-gates` · Blocked by: #S1

### What to build

A tutorial, lesson and lab on:

- the three CI Gates and `needs:`
- `npm ci` and the lockfile
- permissions and `persist-credentials`
- the Pages base path
- `deploy.yml` running only after merge
- the `pr` template's bottom-up Merge Danger

Lesson widget: a pipeline DAG failure stepper.

### Specific acceptance criteria

- [ ] **Tutorial citations:**
  - `ci.yml` L3–18, L21, L61, L89–92 and L108–113
  - `deploy.yml`, including the course copy step as merged in Slice 01
  - `scripts/*.mjs`
  - `vite.config.ts` L10–14
  - ADR 0004
- [ ] **Lab sabotage:** the lockfile mismatch, reproduced while writing the lab.
- [ ] **Lab TDD:** a `findBrokenRelativeLinks` helper, red first.
