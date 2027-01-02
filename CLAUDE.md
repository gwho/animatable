# CLAUDE.md — ICE vs. EV Torque & Transmission Interactive Workbench

## Project Overview
An interactive engineering learning application comparing the torque curves, drivetrain mechanics, electromagnetic field control, and reverse mechanisms of an Internal Combustion Engine (ICE) vehicle against a single-speed Electric Vehicle (EV) across four synchronized modules:
1. **Drag-Strip & Torque-Curve Explorer** (Live acceleration + dual SVG curves)
2. **Drivetrain Cutaway & Launch Stall Simulator** (Reciprocating/clutch/gearbox SVG + thermal heatmap)
3. **Stator-Rotor Magnetic Field & Field-Weakening Explorer** (HiDPI 2D Canvas PMSM cross-section + Back-EMF meter)
4. **Mechanical Reverse Gear vs. Electronic Phase Inversion** (Sliding idler gear SVG + 3-phase AC oscilloscope)

## Tech Stack
- **Framework:** React 19 + TypeScript (Strict Mode) + Vite
- **Styling:** Tailwind CSS (Dark engineering dashboard palette)
- **Graphics:** Inline SVG (mechanical linkages, gears, curves) + HTML5 2D Canvas (high-frequency magnetic flux & oscilloscopes)
- **Testing:** Vitest (Pure TypeScript physics unit tests)

## Directory Layout
- `src/physics/` — framework-agnostic engine (no React, no DOM globals)
  - `math.ts` — clamps, smoothstep, unit conversions, NaN guards
  - `powertrains.ts` — `getIceTorque`, `getEvTorque`, `getEvElectromagnetics` (back-EMF, I_d/I_q)
  - `drivetrain.ts` — ICE 6-speed + launch clutch + shift interrupt; EV 9.0:1 reduction
  - `vehicleDynamics.ts` — longitudinal force model + zero-speed-safe integrator
  - `simulationStore.ts` — fixed-timestep store (`play/pause/reset/step/advance`, setters, `subscribe`, `getUiSnapshot`, `getMutableState`, `getParams`, `getEnergyLedger`, `getTraction`)
  - `energyLedger.ts` — per-car energy ledger booked per integration sub-interval (`store.getEnergyLedger()`, read-only; ADR 0011)
  - `params.ts` — `SimParams`, frozen `DEFAULT_PARAMS`, `resolveSimParams` (validated, fail-fast); injected via `createSimulationStore({ params })`, vehicle group (ADR 0007) and inertia group, all 0 by default (ADR 0013), and traction group, off by default and without default values when on (ADR 0014)
  - `equivalentMass.ts` — `equivalentMassKg`: m + ΣJG²/r² over the parts turning with the wheels; the only definition of which parts are coupled (ADR 0013)
  - `driveline.ts` — the gear loss: η in the direction the power crosses the gears, on the force they carry; gear friction at rest; the ledger's driveline loss (ADR 0015)
  - `traction.ts` — the traction limit: cuts drive torque so the driven tyres' road force stays within the grip, no wheel slip; one limiter per car, read through `store.getTraction()` (read-only, last sub-interval, null while off; ADR 0014)
  - `types.ts` — shared interfaces; `index.ts` — public barrel
- `src/app/simulation.ts` — the store instance, bound to `requestAnimationFrame` via an injected `FrameScheduler`
- `src/app/App.tsx` — integrated workbench: guided-scenario toolbar, view tabs (Modules 1–4 + "All-in-One Overview"), Key Engineering Takeaways drawer, module panel
- `src/app/uiPrefs.ts` — tiny external store for cross-component UI state (Module 3 speed target/source/ramp, Module 4 time scale/reset); not physics
- `src/app/scenarios.ts` — `createScenarioRunner(store, prefs, timers)`: Scenarios A–D (tested with fake timers)
- `src/hooks/` — `useUiSnapshot` (useSyncExternalStore), `useAnimationFrame` (auto-cancelling rAF)
- `src/components/shared/` — `ControlHeader` (shared sim controls), `format.ts` (per-frame `setText`/`setAttr` helpers), `moduleActivity.tsx` (`ModuleFrame` + `useModuleActive()` rAF gating), `TakeawaysDrawer.tsx`
- `src/components/modules/DragStripExplorer.tsx` (+ `dragStrip/`) — Module 1
- `src/components/modules/DrivetrainSimulator.tsx` (+ `drivetrain/`) — Module 2. One rAF loop feeds every renderer via `FrameRegistryContext`; `gearGeometry.ts` (exact tooth ratios + `meshedAngle`), `displayKinematics.ts` (visual slow-motion angles) and `heatColor.ts` are pure TS with tests in `drivetrain/__tests__/`.
- `src/components/modules/MagneticFieldExplorer.tsx` (+ `magneticField/`) — Module 3. HiDPI canvas PMSM cross-section (`MotorCrossSection`) and voltage-headroom telemetry fed by one rAF loop via refs; `motorView.ts` (tooth layout, phase currents, dipole field lines, √-compressed visual speed) is pure TS with tests. Motor operating point lives in `src/physics/pmsm.ts`.
- `src/components/modules/ReverseComparison.tsx` (+ `reverse/`) — Module 4. `reverseModel.ts` is a pure kinematic model (constant-mesh forward pair + dog collar, sliding reverse idler with stop interlock, EV rotor/phase-sequence dynamics) with tests; `IdlerGearTrain` (SVG) and `InverterScope` (SVG motor + HiDPI canvas oscilloscope) render it by ref from one rAF loop. The selector is the store's shared `gearSelector`.
- `docs/adr/` — Architecture Decision Records (why the codebase is shaped this way); `docs/agents/` — issue-tracker and domain context for agents; `GLOSSARY.md` — canonical domain terms (use them verbatim)
- `scripts/lib/bounded-loop.mjs` — `stepUntil`/`simulateUntil`: a test that waits for a simulated event must stop at a limit and report the car's state (`runUntil` in `inertiaOracle.ts` for Vitest). Any other `while`/`for (;;)` in test code needs a `// bounded: <reason>` comment (enforced by a test)
- `scripts/step-benchmark.mjs` — cost of a change per simulation step against a baseline checkout; run it alone on the machine; the method is frozen in `docs/specs/step-benchmark.md`
- `scripts/` — CI helpers (`validate-html.mjs`, `validate-mathml.mjs`, `coverage-summary.mjs`), with `node --test` tests in `scripts/__tests__/`
- `workbench.html` — Vite entry. The root `index.html`/`index.js`/`style.css` are the legacy "Animatable" demo; leave them alone.

## Critical Architectural Invariants
1. **Zero React Imports in `src/physics/`:**
   All vehicle dynamics, powertrain torque curves, gear ratios, and electromagnetic calculations must be deterministic, framework-agnostic TypeScript modules. (Enforced by a test.)
2. **Dual-Tier State Access (60fps Render Hygiene):**
   - **Never** push continuous 60fps values (`rpm`, `velocityMps`, `distanceM`, `rotorAngleRad`, `phaseAnglesRad`) into React `useState`.
   - Continuous visualizers (Canvas and SVG refs) read directly from `simulationStore.getMutableState()` inside a `requestAnimationFrame` callback.
   - React components subscribe via `useSyncExternalStore(simulationStore.subscribe, simulationStore.getUiSnapshot)` which only emits a new snapshot reference when discrete UI state changes (`isPlaying`, `controls`, `ice.gear`, `ice.isShifting`, `ice.isStalled`, `ice.isDirectionInhibited`, `ev.isDirectionInhibited`, `activeModule`).
3. **HiDPI / Retina Canvas Scaling:**
   Every HTML5 `<canvas>` component must scale its backing store by `window.devicePixelRatio` and normalize context transforms so vector arrows and waveforms render razor-sharp.
4. **Kinematic Gear Accuracy:**
   Meshing SVG gears must rotate at exact inverse tooth/radius ratios ($\omega_2 = -\omega_1 \cdot \frac{R_1}{R_2}$) with phase-aligned tooth offsets so teeth never visually clip or slip.
5. **Lifecycle Cleanup:**
   All `requestAnimationFrame` loops must pause or cancel immediately when their module tab is inactive or unmounted. Modules get `active` from `useModuleActive()` (never from `activeModule` directly): in single view only the selected module is mounted; in the overview every module is mounted but animates only while its `ModuleFrame` intersects the viewport. Any always-mounted UI with a live loop (e.g. the takeaways drawer) runs it only while visible/open.
6. **Accessibility:**
   Sliders need an `ariaLabel` and a human `valueText` (`aria-valuetext`); toggle groups use `Segmented` (named radiogroup, roving tabIndex, Arrow/Home/End); every interactive element shows a `focus-visible` ring; body text uses `text-slate-400` or lighter on the dark palette (≥ 4.5:1 contrast). Keep axe-core (WCAG 2.1 AA + best-practice) at zero violations.

## Domain Physics Rules
- **ICE Stall Boundary:** Below `750 RPM`, volumetric airflow collapses and `getIceTorque()` strictly returns `0 Nm`. If `iceClutchMode === 'locked-clutch'` and road speed forces engine speed below `750 RPM`, set `ice.isStalled = true` and zero out wheel propulsion until reset or clutch release.
- **Direction Inhibit (B2):** A D or R selection against the direction of travel is refused above `0.5 m/s` (ICE) or `8 km/h` (EV), modelling assumptions from research report R3. The car drops to a latched neutral (effective gear N; the selector still shows the commanded gear) and never engages the refused gear by itself; only a new selection re-judges it. See ADR 0009.
- **ICE Shift Interrupt:** Upshifts occur at `6,200 RPM` and trigger a `300 ms` `isShifting` window where engine torque transmitted to the wheels drops to `0 Nm`.
- **EV Constant Torque vs. Field Weakening:** Delivers `400 Nm` flat from `0` to `4,500 RPM` (base speed). Above `4,500 RPM`:
  - If `fieldWeakening === true`: Injects negative d-axis current ($-I_d$), weakening net rotor flux so torque decays hyperbolically ($\tau = P_{\text{base}} / \omega$) up to `18,000 RPM` while holding Back-EMF under the `800 V` DC bus ceiling.
  - If `fieldWeakening === false`: Back-EMF hits `800 V` at `4,500 RPM`, collapsing stator current and dropping torque to `0 Nm`. This cliff is an *idealised model behaviour* (the R = L = 0 limit, back-EMF compared directly with the bus); real machines fade gradually. Teach it as a model limitation, not as motor physics.

## Verification Commands
- `npm run verify` — typecheck + tests + build in one go; must exit 0 before pushing
- `npm test` — Run Vitest physics unit tests (must pass 100% before UI integration); `npm run test:coverage` adds v8 coverage
- `npm run typecheck` — Run `tsc --noEmit` with zero errors
- `npm run lint` — oxlint over `src/` (warnings fail); `npm run lint:docs` — markdownlint (glossary, ADRs, tutorials, lessons); `npm run lint:html` — html-validate for `tutorials/`, `lessons/`, `course/`, then `validate-mathml.mjs` for the MathML inside them (html-validate stops at `<math>`; a Phase 2 lesson, `0008` on, with no `<math>` also fails); `npm run test:scripts` — `node --test` for `scripts/__tests__/`; `npm run test:a11y` — axe-core over every `course/` page at 320 and 1280 px (Playwright Chromium); `npm run test:smoke` — every Phase 2 lesson in Chromium at 320 and 1280 px: no console errors, every quiz, preset and Reset (`scripts/lesson-smoke.mjs`), after `scripts/math-tag-browser-check.mjs` (the `<math>` presence tokenizer's cases checked against Chromium's own parser) and a `--self-test` that must catch a planted defect in each fixture under `scripts/__tests__/fixtures/lesson-smoke/`
- `npm run build` — Verify production bundle builds cleanly
- `npm run dev` — Dev server (opens `/workbench.html`)

## Continuous Integration
`.github/workflows/ci.yml` runs on every pull request (any base) and on pushes to `master`/`main`, as four jobs on Node 22 (see `docs/adr/0004-ci-gated-jobs.md`); its success on `master` is what triggers deployment (ADR 0012):
- `static-checks` — `actionlint` (pinned release, SHA-256 verified before it runs, shellcheck/pyflakes integrations off), `npm ci`, typecheck, `lint`, `lint:docs`, `lint:html`, `test:scripts`
- `physics-unit-tests` — `test:coverage`, coverage table written to `$GITHUB_STEP_SUMMARY`; per-test timings uploaded as an artifact with an advisory warning for any test over half its timeout (`scripts/ci/test-timings.mjs`, budgets in `scripts/ci/test-timing-budgets.json`)
- `production-build` — `needs: [static-checks, physics-unit-tests]`; builds with the Pages base
- `course-accessibility` — `test:a11y` (axe at 320/1280 px under `/animatable/course/`), then `test:smoke` (Phase 2 lesson interactions); parallel, does not gate the build

`.github/workflows/historical.yml` runs `verify:historical` with full history weekly, on demand, and when a fixture or its generator changes on `master`.

Keep all of them green before pushing.

## Deployment (GitHub Pages)
`.github/workflows/deploy.yml` deploys to GitHub Pages at `https://gwho.github.io/animatable/` only a commit whose CI push run on `master`/`main` succeeded and that is still the branch tip (`workflow_run` on CI completion, gate `scripts/ci/deploy-gate.mjs`, ADR 0012); a manual run needs the same CI success, and `dry_run` builds without publishing. Only the deploy job, reached only when the gate allows publishing, joins concurrency group `pages`, which queues and never cancels (`cancel-in-progress: false`); the gate and build jobs join no group, so a refused, stale or dry run cannot interrupt a deployment (ADR 0012, Concurrency). It checks out the verified SHA, builds with `PAGES_BASE=/animatable/` (read by `vite.config.ts`; defaults to `/` everywhere else), copies `dist/workbench.html` to `dist/index.html` so the workbench is the site root, copies the static `course/` (course map, shared `assets/`, lessons, tutorials, labs) to `dist/course/`, and publishes `dist/` with `actions/upload-pages-artifact@v5` + `actions/deploy-pages@v5`. Workflow actions target Node 24; checkout runs with `persist-credentials: false`. Requires repo **Settings → Pages → Source: GitHub Actions**. Never hard-code absolute `/assets/...` or `/workbench.html` paths in app code — they break under the `/animatable/` base.

## Slices & Pull Requests
- **One vertical slice, one branch, one PR.** Every slice ships on its own branch named `slice/0N-slug` (e.g. `slice/01-torque-tutorial`), cut from `master`, pushed to `origin`, and opened with `gh pr create` (where `gh` porcelain is unavailable, `gh api repos/gwho/animatable/pulls` with the same title/body). Never stack two slices on one branch.
- **Phase 2 (Slice 08 on):** slices use `slice/NN-slug`; work types, branch prefixes (`docs/ fix/ test/ feat/ research/ slice/`) and labels are in `docs/adr/0006-phase-2-work-types.md`; course rules, Definition of Done and the merge procedure are in `docs/specs/phase-2-course-contract.md`; research reports in `docs/research/`; wave retros in `docs/retros/`. **Start here when picking up Phase 2:** `docs/handover/phase-2-handover.md` (completed work, remaining roadmap, open decisions, next task).
- **Commits** use Conventional Commits (`feat(physics): …`, `chore(ci): …`, `docs(adr): …`).
- **PR descriptions always use the `pr` skill.** If the skill is not installed, follow its template by hand:
  1. `## Summary` — what changed and why, in two or three sentences; link the slice issue (`Closes #N`).
  2. `## Merge Danger` — classify **bottom-up**: list each changed area (file group) with its own risk (🟢 low / 🟡 medium / 🔴 high), then roll up the overall rating as the maximum. Do not start from a gut-feel overall rating.
  3. `## Blast Radius` — what breaks, for whom, and how it is noticed and rolled back if this PR is wrong.
  4. `## Evidence` — tiered, strongest first: **Tier 1** automated (CI gates, test counts, coverage), **Tier 2** local reproduction (commands run + exit codes), **Tier 3** manual/visual checks. State explicitly what was *not* verified.
- New domain terms get a `GLOSSARY.md` entry in the same PR; decisions future contributors would relitigate get an ADR in `docs/adr/`.
