# Spec: ICE vs. EV Bottom-Up Engineering Course

> Phase 2 (Slice 08+) adds the rules in [`phase-2-course-contract.md`](phase-2-course-contract.md); this spec still governs Slices 01–07 and every shared convention it names.

Status: **Draft, not yet published as issues.** Source of truth for the seven `Slice 0N` course issues in [`bottom-up-course-tickets.md`](bottom-up-course-tickets.md).

Code citations are against `d8e397b5eb965c641c0c4dfafdf9f7c31a77c332`, the merge of PR #10 on `master`. §8 records the audit behind them.

## 1. Goal

Teach a reader how this workbench is built **from the bottom up**, one architectural layer per Vertical Slice:

- domain types
- pure solvers
- tests
- the 60fps state boundary
- rendering
- React composition
- delivery

Each slice ships three artifacts that reinforce one another:

- a **tutorial** you read
- a **lesson** you interact with
- a **lab** you do by hand in the real codebase

Each slice also wires itself into the course maps, so it can be browsed the moment it merges.

Non-goals:

- Changing application behaviour. Lab edits stay local unless a separate issue promotes them.
- Video, accounts and progress tracking.

## 2. Where the course lives

The course lives in this repo, under `course/`. A sibling repo would need its own CI, and nothing there would notice when its citations drifted from the code.

Three existing pieces already cover part of the course:

- **`lint:docs`** (`.markdownlint-cli2.jsonc`) lints `course/**/*.md`.
- **`lint:html`** (`scripts/validate-html.mjs`) validates `course/lessons/`.
- **`deploy.yml`** publishes `course/lessons/`.

Slice 1 extends the last two and records the decision as **ADR 0005**.

```text
course/
├── README.md                     # course map (Markdown): one section per slice
├── index.html                    # course map (HTML): one card per slice, id="slice-0N"
├── assets/
│   ├── course.css                # shared dark-dashboard styles
│   └── quiz.js                   # shared widget primitives: quiz, tracer, slider binding
├── tutorials/0N-slug.md          # deep-dive reading guide
├── lessons/000N-slug.html        # interactive lesson
└── labs/0N-slug-lab.md           # hands-on practice lab
```

Published at `https://gwho.github.io/animatable/course/`. Locally, run `open course/index.html`.

## 3. Repository facts the slice list must respect

These were verified with `git ls-tree -r` at the pinned SHA.

| Outline says | Repo reality | Spec decision |
| --- | --- | --- |
| `src/physics/constants.ts` | No such file. Each constant lives next to the solver that owns it, in `powertrains.ts`, `drivetrain.ts`, `vehicleDynamics.ts`, `simulationStore.ts` and `math.ts`. | Slice 1 teaches co-located constants and makes "why not one `constants.ts`?" a row in its trade-off table. Nothing is refactored. |
| `src/App.tsx` | The file is `src/app/App.tsx`. | Slice 6 cites `src/app/App.tsx`. |
| `course/` exists | Neither `course/` nor `public/` exists. `deploy.yml` (L70–80) copies only `course/lessons/`, so `course/index.html` and `course/assets/` would not be in the Pages artifact. | Slice 1 changes the deploy step to copy all of `course/`, and widens `lint:html` to `course/`. |

## 4. Per-slice artifact contract

Every slice `0N` ships all of the following in one PR, on branch `slice/0N-slug`.

### 4.1 Tutorial: `course/tutorials/0N-slug.md`

- **Objectives:** 3–5 observable learning objectives.
- **Code walk:**
  - Every citation names an exact file and line range.
  - Each one is a GitHub permalink pinned to a commit **on `master`**, e.g. `https://github.com/gwho/animatable/blob/<sha>/src/physics/drivetrain.ts#L212-L220`.
  - Every cited range must contain the code the sentence describes. The author checks this, and the reviewer re-checks it (§7).
- **Pinned-commit banner:** a line at the top names the pinned SHA, so the reader knows `master` may since have moved.
- **ADR and glossary links:** relative links into `docs/adr/` and `GLOSSARY.md`. Glossary terms are used verbatim.
- **"Why Not the Obvious Way?" table:** at least 4 rows, with the columns *Obvious approach · What goes wrong here · What the codebase does instead · Where (file:lines)*.
- **Check yourself:** 3 questions, with answers in a `<details>` block.
- **Prerequisite links** go to the course-map anchor (`../index.html#slice-0N` or the README section). They never link straight to another slice's tutorial, because that file may not exist yet (§6.2).
- Must pass `npm run lint:docs`.

### 4.2 Lesson: `course/lessons/000N-slug.html`

**Self-contained, zero build.**

- No framework, no CDN and no `fetch()`.
- Shared code comes only from `../assets/course.css` and `../assets/quiz.js`, by relative path.
- Slice-specific widget code goes in an inline `<script>` in the lesson itself, so slices never edit `quiz.js` after Slice 1 (§6.2).
- Quiz data is inline: in the markup, or in `<script type="application/json">`.
- The file starts with `<!DOCTYPE html>` in upper case. html-validate's `doctype-style` rule rejects `<!doctype html>`; this was observed in the probe (§8.1).

**Works over `file://`.**

- `quiz.js` is a classic `<script defer>`, never `type="module"`.
- Chromium blocks module scripts on `file://`; the prototype in §8.3 confirms this.

**Works under the Pages project subpath `/animatable/course/`.** Use relative URLs only, never a leading `/`. This is the same rule as the app's, from the Deployment section of `CLAUDE.md`.

**At least one live widget**, from:

- **Code tracer:** Prev, Next and Reset step through annotated lines, and a variable table updates on each step.
- **Parameter sliders:** a formula recomputed live.
  - Any physics formula embedded in a lesson is a hand port. It carries a comment naming its source as `file:lines@sha`.
  - The lab asks the reader to check the port against the real function.
- **Retrieval-practice quiz:** instant feedback for each answer, the explanation shown on answer, and a score.

**Accessibility.**

- Passes `npm run lint:html` (html-validate `recommended` + `a11y`).
- Sliders have a `<label>` and `aria-valuetext`.
- Feedback goes to an `aria-live="polite"` region.
- Every control shows a visible focus ring.
- Text contrast is at least 4.5:1: slate-400 or lighter on slate-950.

**Navigation.**

- A header link back to `../index.html`.
- Previous and next links that keep the teaching order. They target the neighbouring slice's **course-map card**, `../index.html#slice-0(N±1)`, not its lesson file.
- Slice 1 has no previous link. Slice 7 has no next link.

### 4.3 Lab: `course/labs/0N-slug-lab.md`

Three exercises, in this order.

1. **Manual trace prediction.**
   - Gives a concrete input: a call, a store sequence or a frame timeline.
   - The reader writes the predicted output down first.
   - The reader then confirms it with a given command.
   - The answer key states the exact expected values.
2. **Sabotage bug hunt (for `/diagnosing-bugs`).**
   - A unified diff of 1–3 lines.
   - The user-visible symptom.
   - The test that fails, or an explicit "no test fails" when that gap is the lesson.
   - A collapsed answer key.
   - The diff is applied locally and never committed. Revert it with `git checkout -- <file>`.
   - Every claim about which test fails must have been reproduced (§8.2 lists the reproductions).
3. **Small manual edit (for `/tdd`).**
   - 10–25 lines, test first.
   - The first test must fail against the current code: **red before green**. A test that already passes is a characterization test, not TDD.
   - The lab gives the acceptance criteria and the exact name of the first test.

Must pass `npm run lint:docs`.

### 4.4 Navigation wiring (every slice)

- Slice 1 creates both course maps with all seven slices, in teaching order. Each slice is its own block, separated by unchanged lines:
  - `course/README.md` uses `## Slice 0N` sections.
  - `course/index.html` uses `<article id="slice-0N">` cards.
- Each later slice replaces only its own block's "Coming soon" text with links to its tutorial, lesson and lab.
- Maps never use a Markdown table, because adjacent table rows edited on two branches conflict (§8.4).
- Unbuilt slices show "Coming soon" text and are never links.
- **Map links to tutorials and labs:**
  - In `README.md`, they are relative, because GitHub renders the Markdown.
  - In `index.html`, they point to `https://github.com/gwho/animatable/blob/master/course/...`. Pages serves `.md` files as raw text, not rendered pages.

### 4.5 Definition of done (every slice)

- `npm run lint:docs`, `npm run lint:html` and `npm run verify` exit 0, and all three CI Gates are green.
- Manual check: the lesson opened over `file://`, recorded in Tier 3 of the PR's Evidence section.
- New terms get a `GLOSSARY.md` entry in the same PR.
- The PR follows the `CLAUDE.md` `pr` template, with `Closes #N`.

## 5. Slice content

### Slice 1: Types, Constants & Domain Invariants (scaffold slice)

**Teaches:**

- domain vocabulary as types
- constants co-located with their owners
- NaN guards
- the Pure Physics Boundary

**Cites:**

- `src/physics/types.ts`:
  - L6–16: `IceGearMode`, `IceClutchMode`, `GearSelector`, `ClutchState`, `PhaseSequence`, `ModuleId`, `ViewId`
  - L18–29: `SimulationControls`
  - L114–137: `SimulationState`, `UiSnapshot`
- `powertrains.ts`:
  - L11–21: ICE constants
  - L59–70: EV constants and `EV_BASE_POWER_W`
- `drivetrain.ts`:
  - L23–51: wheel radius, gear ratios, shift and clutch constants
  - L53: private `SHIFT_TIMER_EPSILON_S`
  - L256–257: EV reduction ratio
- `vehicleDynamics.ts` L16–36: `VehicleParams`, `VEHICLE_PARAMS`, `MAX_GRADE_PERCENT`
- `simulationStore.ts` L42–64: `QUARTER_MILE_M`, `FIXED_DT` … `DEFAULT_CONTROLS`
- `math.ts` L6–54: constants, `clamp` (NaN → `min`), `signWithDeadband`, `finiteOr`
- ADR 0001
- Glossary: Stall Boundary, Shift Interrupt, Pure Physics Boundary

**Why-not rows:**

- TS `enum` vs. string unions
- one `constants.ts` vs. co-located constants
- runtime schema validation vs. `finiteOr`/`clamp` guards
- classes vs. plain mutable interfaces

**Widget:** a retrieval quiz, "Which tier does this field belong to?" Field names are real:

- Live tier: `ice.engineRpm`, `ev.motorRpm`, `velocityMps`, `distanceM`, `rotorAngleRad`, `phaseAnglesRad`
- Discrete tier: `isPlaying`, `controls`, `ice.gear`, `ice.isShifting`, `ice.isStalled`, `activeModule`

**Lab:**

- **Trace:** predict three values.
  - `getIceTorque(749, 1)` → 0.
  - `getIceTorque(750, 1)` → **0**, because `smoothstep(750, 800, 750) = 0`, L35–36. At exactly 750 RPM the Stall Boundary torque is still 0.
  - `getIceTorque(3800, 0.5)` → 180.
- **Sabotage:** at `drivetrain.ts` L215, compare `coupledRpm` against `ICE_IDLE_RPM` instead of `ICE_STALL_RPM`.
  - **No test fails** (reproduced, §8.2).
  - Symptom: with a locked clutch, the ICE stalls at 750–800 RPM, where it should still run.
  - The bug hunt ends with the reader writing the missing regression test.
- **TDD:** an `assertNever(x: never)` helper.
  - The first test fails because the helper does not exist yet.
  - Then make `selectorDirection` (`drivetrain.ts` L55–57) an exhaustive `switch` that uses it.

**Scaffold (Slice 1 only):**

- `course/assets/course.css` and `course/assets/quiz.js`, with the primitives' API documented in the file header
- `course/README.md` and `course/index.html`, listing all seven slices as blocks
- `deploy.yml`: copy all of `course/` to `dist/course/`
- `scripts/validate-html.mjs`: `CONTENT_DIRS` covers `course`
- update the descriptions that would go stale:
  - `CLAUDE.md`, Deployment section
  - ADR 0004, Decision paragraph: "publishing … any `course/lessons/*.html`"
- ADR 0005
- glossary entries for the new course terms
- this spec and its ticket drafts

### Slice 2: Pure Physics Solvers & Zero-Speed Clamping

**Teaches:**

- torque curves as pure functions
- the stateful drivetrain step `(state, input) → wheel torque`, mutating in place (`drivetrain.ts` L5–6)
- the stall latch
- static friction at `v = 0`

**Cites:**

- `powertrains.ts`:
  - L23–53: ICE envelope and `getIceTorque`
  - L72–90: EV envelope and Field Weakening
  - L109–147: `getEvElectromagnetics`
- `drivetrain.ts`:
  - L100–108: `stepIceDrivetrain`, which delegates
  - L110–243: `computeIceWheelTorque`
    - L157–166: the stalled state
    - L168–196: the Shift Interrupt
    - **L212–220: the stall latch**
  - L245–250: clutch thermal model
  - L280–290: `stepEvDrivetrain`
- `vehicleDynamics.ts`:
  - L1–11: the zero-speed contract
  - L55–89: forces, with the static-friction branch at L71–79
  - L96–117: `integrateLongitudinal`, with the sign-flip clamp at L110–112
- `math.ts` L45–54

**Why-not rows:**

- rolling resistance at its full limit at rest; a car on a slope jitters
- returning new state objects every step, which means GC churn at 60 Hz
- a variable `dt` passed to the solvers
- a torque lookup table vs. a smoothstep blend

**Widget:** sliders for RPM, throttle and Field Weakening. They drive a live ICE/EV torque plot with an operating-point marker. The ported formula is source-annotated.

**Lab:**

- **Trace:** one locked-clutch step at 1 km/h in 4th gear.
  - Coupled RPM ≈ 37.7, which is below 750.
  - `isStalled` becomes true and wheel torque is 0.
- **Sabotage:** at `vehicleDynamics.ts` L78, replace `Math.min(Math.abs(appliedN), rollingLimitN)` with `rollingLimitN`.
  - Fails `static friction cancels small forces at v = 0`, `physics.test.ts` L182 (reproduced).
  - Symptom: on a gentle slope, a car at rest is pushed by more friction than the forces acting on it, so it twitches.
- **TDD:** an `evPowerKw(rpm, fieldWeakening)` helper.
  - Tests at 0, 4,500 and 18,000 RPM.
  - Expected values: 0 kW; about 188.5 kW (`EV_BASE_POWER_W`); about 188.5 kW with Field Weakening and 0 kW without it.

### Slice 3: Seam-First Unit Testing with Vitest

**Teaches:**

- testing behaviour through seams, not the DOM
- `describe` blocks as domain rules
- the architectural-invariant test
- fake-timer scenario tests
- pure-TS view-model tests

**Cites:** `src/physics/__tests__/physics.test.ts`:

- L33: torque curves
- L104: stall
- L148: Shift Interrupt
- L170: zero-speed edge cases
- L240: store
- **L309–322: Pure Physics Boundary test.** It forbids React imports (L318) *and* DOM globals (L319).
- L355: scheduling edge cases, including the manual scheduler at L356–377

Also cites:

- `curves.test.ts` and `pmsm.test.ts`
- `src/app/__tests__/scenarios.test.ts`
- `src/components/{shared,modules/*}/__tests__/`
- ADR 0003
- Glossary: Seam, Deep Module

**Why-not rows:**

- React Testing Library for physics
- snapshot tests of SVG
- a real `setTimeout` in scenario tests
- global rAF/`Math` mocks vs. an injected `FrameScheduler`

**Widget:** a retrieval quiz, "Will this test pass?", with 6 items and an explanation for each.

**Lab:**

- **Trace:** predict the step counts for a manual-scheduler sequence.
- **Sabotage:** at `drivetrain.ts` L177, compare `shiftTimerS <= 0` instead of `<= SHIFT_TIMER_EPSILON_S`.
  - Fails `upshifts at 6,200 RPM with a 300 ms zero-torque window`, L149 (reproduced).
- **TDD:** a pure predicate `wouldStallIfLocked(velocityMps, gear)`.
  - Built on `wheelCoupledRpm` (`drivetrain.ts` L69) and `ICE_STALL_RPM`.
  - It is a seam that lets the UI warn before a clutch dump.
  - The first test fails because the export does not exist yet.

### Slice 4: The 60fps State Boundary

**Teaches:**

- the Fixed-Timestep Loop: accumulator, step cap, trimmed backlog
- Dual-Tier State Access
- the `FrameScheduler` binding to `requestAnimationFrame`
- why `getUiSnapshot` must return a stable reference

**Cites:**

- `simulationStore.ts`:
  - L1–11: the two-tier contract
  - L45–52: `FIXED_DT`, `MAX_STEPS_PER_ADVANCE`, time-scale bounds
  - L66–77: `FrameScheduler` and its options
  - L82–115: the store interface
  - L217–247: snapshot built and rebuilt only on a discrete change
  - L249–279: `stepOnce`
  - L310–319: `onFrame`
  - **L364–380: `advance`**
  - L406–407: the two getters
- `src/app/simulation.ts` L1–17: the rAF scheduler, plus a pause on `visibilitychange`
- `src/hooks/useUiSnapshot.ts` L1–8
- `src/hooks/useAnimationFrame.ts` L1–24
- ADR 0002
- Glossary: Fixed-Timestep Loop, Dual-Tier State Access

**Why-not rows:**

- `useState(engineRpm)` per frame
- integrating with the raw frame delta
- an uncapped catch-up loop, the "spiral of death"
- a new snapshot object per `getUiSnapshot()` call, which re-renders forever

**Widget:** a code tracer for `advance()`. Sliders for the frame delta (ms) and `timeScale` drive the `elapsed`, `accumulatorS` and `steps` values. It must reproduce the glossary bounds:

- raw time clamped to 0.133 s per call
- at most 8 steps
- the backlog trimmed to ≤ `FIXED_DT`

**Lab:**

- **Trace:** frames of 16, 16, 250 and 16 ms, at 1× and at 4×. Predict the step count for each.
- **Sabotage:** at `syncSnapshot`, `simulationStore.ts` L235, make the early-return condition always false.
  - Fails `only emits a new UI snapshot on discrete changes`, L250 (reproduced).
- **TDD:** a test that a 250 ms frame at `timeScale = 4` runs exactly 8 steps and leaves at most one `FIXED_DT` banked, so the next `advance(0)` runs ≤ 1 step.
  - No existing test covers the cap: `MAX_STEPS_PER_ADVANCE` never appears in `physics.test.ts`.
  - As a characterization test it starts green, so the lab has the reader first break L376 to see it go red.

### Slice 5: Rendering Primitives (SVG Gear Kinematics vs. HiDPI Canvas)

**Teaches:**

- when to use SVG and when to use canvas
- exact meshing, `ω₂ = −ω₁·N₁/N₂`, with the offset `π − π/N₂` so a tooth meets a gap
- imperative updates by ref
- the HiDPI backing store and re-fitting when DPR changes

**Cites:**

- `src/components/modules/drivetrain/gearGeometry.ts` L62–72: `meshedAngle` and its contract
- `drivetrain/__tests__/gearGeometry.test.ts`
- `drivetrain/displayKinematics.ts`
- `reverse/reverseModel.ts`:
  - L180: constant-mesh forward ring
  - L209–214: idler drop-in phase alignment
- `magneticField/MotorCrossSection.tsx` L253–296: fit, `setTransform(dpr…)`, per-frame DPR re-check, cleanup
- `reverse/InverterScope.tsx`:
  - L110–124: fit
  - L179–180: DPR re-check
- `src/components/shared/format.ts` L6–13: `setText`, `setAttr`

**Why-not rows:**

- CSS `transform` animations for gears
- an unscaled canvas
- canvas for gears / SVG for field lines
- re-rendering React per frame

**Widget:** two SVG gears with tooth-count sliders and a "naive (no `π/N₂` offset)" toggle that makes the teeth clip. Beside them, a canvas with a "scale by DPR" toggle.

**Lab:**

- **Trace:** `meshedAngle(π/2, 13, 39, 0)` = π(1 − 1/6 − 1/39) ≈ 2.537 rad.
- **Sabotage:** delete `- Math.PI / drivenTeeth` at `gearGeometry.ts` L71.
  - 4 tests fail, including `keeps a driver tooth facing a driven gap…` and `holds exact tooth-into-gap mesh at both idler contacts…` (reproduced).
- **TDD:** a `fitCanvasToDpr(canvas, cssW, cssH, dpr)` helper that extracts the duplicated fit logic, with a fake canvas.

### Slice 6: React Composition, Lifecycle Cleanup & Scenario Presets

**Teaches:**

- tab and overview composition
- `ModuleFrame` / `useModuleActive` rAF gating, with IntersectionObserver in overview mode
- one rAF loop per module, fanned out to a renderer registry
- `uiPrefs` as a non-physics external store
- scenario runners with injected timers

**Cites:**

- `src/app/App.tsx`:
  - L14–32: modules, views and `createScenarioRunner` with `window` timers
  - L100–123: ARIA tablist
  - L127: takeaways drawer
  - L126–152: tabpanel; the overview mounts every `ModuleFrame` (L130–142), single view mounts one (L143–150)
- `src/components/shared/moduleActivity.tsx` L1–51:
  - `isModuleAnimating` L12–15
  - observer L29–42
- `src/components/modules/DrivetrainSimulator.tsx` L65–92: renderer registry L72–79, gated loop L81–85
- `src/app/uiPrefs.ts` L1–71
- `src/app/scenarios.ts` L9–136
- `src/components/shared/TakeawaysDrawer.tsx`

**Why-not rows:**

- unmounting hidden overview modules
- gating on `activeModule` directly
- one global rAF for the whole app
- scenario steps as chained `setTimeout`s in components

**Widget:** a lifecycle simulator. Choose a view, scroll a mock viewport, and watch each module's loop show as running or paused.

**Lab:**

- **Trace:** the truth table of `isModuleAnimating` for one module.
  - `view` ∈ {that module, another module, `overview`} × `inViewport` ∈ {true, false} gives 6 rows.
- **Sabotage:** at `moduleActivity.tsx` L13, return `true` for overview.
  - Fails `overview: a module animates only while it is in the viewport` (reproduced).
- **TDD:** Scenario E, "reverse on a 12% hill", driven by fake timers. `ScenarioId` (L9) gains `'E'`.

### Slice 7: CI/CD Pipelines, Lockfile Determinism & PR Review Gates

**Teaches:**

- the three CI Gates and the `needs:` between them
- `npm ci` and lockfile determinism
- the npm cache key
- least-privilege `permissions` and `persist-credentials: false`
- the Pages base path
- `deploy.yml` runs only after merge
- the `pr` template's bottom-up Merge Danger

**Cites:**

- `.github/workflows/ci.yml`:
  - L3–18: triggers, concurrency, permissions
  - L21, L61, L89–92: the gates
  - L108–113: build with `PAGES_BASE`
- `.github/workflows/deploy.yml`:
  - L3–19: triggers and concurrency
  - the course copy step, re-cited at the SHA after Slice 1 merges
- `scripts/validate-html.mjs`, `scripts/coverage-summary.mjs`
- `vite.config.ts` L10–14
- `package-lock.json`
- ADR 0004
- Glossary: CI Gate, Vertical Slice

**Why-not rows:**

- `npm install` in CI
- one monolithic job
- deploying from `ci.yml`
- hard-coded `/assets/` paths

**Widget:** a pipeline DAG stepper. Toggle which step fails and see which jobs run, are skipped or are blocked, and whether the PR can merge.

**Lab:**

- **Trace:** job statuses for a PR that fails `lint:docs`.
- **Sabotage:** bump a dependency in `package.json` without updating the lockfile, then run `npm ci` (not reproduced yet; §8.2).
- **TDD:** a pure `findBrokenRelativeLinks(html, existingPaths)`.
  - The first test fails because the function does not exist yet.
  - This is the seed of the link check missing in §6.3.

## 6. Dependencies and independent merges

### 6.1 Blocking edges: Slice 1 blocks each of Slices 2–7

Every later slice needs the following from Slice 1.

| Needed from Slice 1 | Why later slices need it |
| --- | --- |
| `course/assets/course.css` | Every lesson links `../assets/course.css`. Without it, lessons render unstyled. |
| `course/assets/quiz.js` (quiz, tracer and slider primitives) | Every lesson's widget is built on these primitives. |
| `course/index.html` with `<article id="slice-0N">` cards, and `course/README.md` with `## Slice 0N` sections | Each slice's navigation wiring replaces its own "Coming soon" block. Previous/next links target `#slice-0N`, which must exist. |
| `deploy.yml` copies `course/` | Without it, a merged lesson is published but its CSS and JS 404 on Pages. |
| `validate-html.mjs` covers `course/` | Without it, `course/index.html` edits go unvalidated. Lesson files are covered already. |
| Glossary entries for course terms, and ADR 0005 | Tutorials use the terms verbatim and link the ADR. |

Slices 2–7 have **no blocking edges between them**. The teaching order lives in:

- the order of the course maps
- the previous/next links
- each tutorial's prerequisites, linked through course-map anchors

### 6.2 Other dependencies examined

Each candidate was checked and none is a blocker.

| Candidate | Finding |
| --- | --- |
| Pedagogy: Slice 4 assumes `stepOnce`, Slice 3 tests Slice 2's solvers | This is reading order, not files. The tutorials cite the code itself at the pinned SHA, not the earlier tutorial. Prerequisites link to the map anchor (§4.1). |
| A lesson's "next" link edits the previous slice's lesson | This would be a real cross-slice file edit, so the spec removes it: links target map anchors (§4.2). |
| Slice 7 cites `deploy.yml` as changed by Slice 1 | Covered by the Slice 1 edge. |
| Slices adding helpers to `quiz.js` | Two independent slices would conflict. The spec freezes `quiz.js`'s primitives in Slice 1; slice-specific code is inline (§4.2). |
| Adjacent course-map rows | Two branches editing adjacent Markdown table rows produce a git merge conflict (reproduced, §8.4). The maps use blocks separated by unchanged lines, which merged cleanly. |
| `GLOSSARY.md` edits from several slices | Possibly a textual conflict if two entries are inserted at the same spot. Append entries in slice order; a conflict here is not a blocker. |
| Lab TDD edits in `src/` | These stay local and are never merged with the course (§4.3). |

### 6.3 Slice 4 merging right after Slice 1

Scenario: Slice 4 merges while Slices 2, 3, 5, 6 and 7 are absent.

**With the first draft's navigation** (next/previous links straight to lesson files, and each slice rewriting the previous lesson's "next" link):

- Slice 4's lesson links `0003-….html` and `0005-….html`, and neither exists.
- On Pages the learner gets GitHub's 404 page; over `file://`, the browser's file-not-found page.
- Slice 4's PR would also have to edit a nonexistent Slice 3 lesson.
- **CI still passes.** No link checker exists:
  - `lint:html` runs html-validate `recommended` + `a11y`, which does not resolve link targets.
  - `lint:docs` (markdownlint) checks only same-document `#fragments` (MD051), not file targets.
  - Both were reproduced with a probe that links missing files (§8.1).

**With this spec's adjustment** (map-anchor previous/next links, and each slice editing only its own map block):

- The map shows Slices 1 and 4 with links, and 2, 3, 5, 6 and 7 as "Coming soon".
- Slice 4's "← Slice 03" and "Slice 05 →" links land on those cards in the map, so nothing 404s.
- CI passes, and Slice 4 touched only its own files plus its own map blocks.
- This adjustment is the smallest change that keeps the teaching order and lets slices merge independently.
- A real link check is the Slice 7 TDD seed. It is not a prerequisite.

## 7. Risks

- **Citation accuracy.** Pinning to a SHA stops links from *moving*, but it does not make them *right*, and nothing in CI checks that a cited range supports its claim.
  - The audit of this draft's own first version found 8 imprecise ranges (§8.2), including the stall latch, which was off by one line at each end.
  - Remaining risk: a wrong range or a wrong claim merged into a tutorial. Mitigations are the author-and-reviewer check in §4.1 and an optional future check.
  - Secondary risk: pinned code drifts behind `master`. Each tutorial's pinned-commit banner discloses this.
- **Ported formulas diverge from the TypeScript.** Each port names its source, and each lab asks for a diff against the real code.
- **`file://` restrictions.** Use a classic script and no `fetch`. The prototype confirms the pattern (§8.3).
- **`deploy.yml` runs only after merge.** `ci.yml` never runs it, so Slice 1's copy step is first exercised on `master`.
  - If it fails, the `deploy` job (`needs: build`) does not run and the previous site stays live.
  - Verify with the post-merge Pages run and the check in the Slice 1 ticket.

## 8. Verification log for this draft

These checks were run on 2026-12-06 against the pinned SHA.

### 8.1 Link-checking behaviour

A probe lesson linking `0003-missing.html`, `0005-missing.html`, `../assets/missing.css` and `../assets/missing.js`:

- **html-validate** with the repo config: exit 0 once the doctype was upper-case. With `<!doctype html>` it reported only `doctype-style`.
- **markdownlint-cli2:** a link to a missing `tutorials/03-missing.md` gave exit 0. Only a broken same-file `#fragment` failed (MD051).

### 8.2 Citation audit and sabotage reproductions

Every range in §5 was read with `git show <sha>:<path> | sed -n`. The first draft's corrections:

| First draft said | Corrected to | Why |
| --- | --- | --- |
| `drivetrain.ts` L211–218 "stall latch" | L212–220 | L211 is blank. The `return 0` is at L219 and the closing brace at L220. |
| `drivetrain.ts` L101–254 "`stepIceDrivetrain`" | L100–108, L110–243 and L245–250 | `stepIceDrivetrain` is a wrapper. L251–254 is the EV section banner. |
| `simulationStore.ts` L1–20 header | L1–11 | The header ends at L11; imports follow. |
| `simulationStore.ts` L67–110 | L66–77 and L82–115 | The ranges cut the interface off mid-way. |
| `simulationStore.ts` L43–65 | L42–64 | The doc comment starts at L42, and `DEFAULT_CONTROLS` ends at L64. |
| `App.tsx` L100–125 and L129–140 | L100–123 and L126–152 | The tablist ends at L123. The first range covered only the overview branch. |
| `InverterScope.tsx` L112–180 | L110–124 and L179–180 | L125–178 is trace drawing, not HiDPI. |
| `MotorCrossSection.tsx` L254–290 | L253–296 | This includes the cleanup the lesson teaches. |

The first draft's lab claims were corrected as well:

- The Slice 1 quiz named a nonexistent field, `rpm`.
- The Slice 2 sabotage (`Math.sign` in place of `signWithDeadband`) fails **no** test, and the claimed "parked car creeps" symptom was not shown. It is replaced.
- The Slice 4 TDD duplicated `physics.test.ts` L263–265.
- The Slice 3 TDD would have started green.
- The Slice 6 truth table had 6 rows, not 8.

Sabotage reproductions: each diff was applied to the working tree, `npx vitest run` was run, and the change was reverted with `git checkout`.

| Slice | Diff | Result |
| --- | --- | --- |
| 1 | L215 `ICE_STALL_RPM` → `ICE_IDLE_RPM` | 41/41 pass. The gap is the lesson. |
| 2 | L78 static friction at full limit | Fails L182 `static friction cancels small forces at v = 0`. |
| 3 | L177 `<= 0` instead of the epsilon | Fails L149 Shift Interrupt test. |
| 4 | `syncSnapshot` always rebuilds | Fails L250 snapshot test. |
| 5 | drop `- Math.PI / drivenTeeth` | 4 of 27 component tests fail. |
| 6 | overview returns `true` | Fails `overview: a module animates only while it is in the viewport`. |
| 7 | `package.json` and lockfile mismatch | Not run here, because it would rewrite `node_modules`. Reproduce when writing the Slice 7 lab. |

### 8.3 `file://` and Pages-subpath prototype

The prototype was a throwaway lesson in the scratchpad, linking `../assets/course.css` and a classic `../assets/quiz.js`, plus a module script for comparison. It was opened in Chromium (Playwright) two ways:

- over `file://`
- under `http://127.0.0.1:8765/animatable/course/lessons/…`, from a copy laid out the way the proposed `cp -R course dist/course` would lay it out

In both cases:

- The CSS applied: computed background `rgb(2, 6, 23)`.
- Clicking a quiz answer wrote "Correct" into the `aria-live` region.
- The `../index.html#slice-02` link opened the map.

The module script ran over HTTP but was **blocked over `file://`**. html-validate passed the prototype.

### 8.4 Course-map merge behaviour

In a scratch repo, two branches each replaced "Coming soon" on adjacent Markdown table rows; the second merge **conflicted**. The same edits on `## Slice` blocks separated by unchanged lines **merged cleanly**.
