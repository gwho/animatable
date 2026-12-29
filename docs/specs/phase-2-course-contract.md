# Spec: Phase 2 Course Contract (Slice 08 onwards)

Status: **Final draft (D4, issue #37).** The [Wave 0 retro](../retros/wave-0.md) is applied (section E there). It becomes the contract at D4's merge SHA. Each slice cites, as its contract revision, the latest commit on `master` that changed this file at or before the slice's base commit (R1.3).

This spec adds rules for Phase 2. It does not rewrite Phase 1. [`bottom-up-course.md`](bottom-up-course.md) still governs Slices 01–07 and every shared convention it names; §19 lists what is shared and what is new. Work types and PR boundaries are recorded in ADR [0006](../adr/0006-phase-2-work-types.md).

Every rule below is written so a reviewer can check it, and names its source decision (Q-numbers are the owner's Phase 2 planning decisions of 2026-12-12/13).

## Problem

Phase 1 taught how the workbench is *built*. Phase 2 teaches how its models are *derived, implemented and validated*. That needs mathematics, numerical oracles and physical evidence, which the Phase 1 contract never asked for: Phase 1 had no numerical oracles, so a mislabelled integrator and a torque-cliff chatter went unnoticed.

## Goals

- A learner who is a software developer with limited formal maths can derive, implement and validate each model independently.
- Every number in the course is reproduced by code, and every claim says what kind of claim it is.
- Slices stay independently mergeable and reviewable against a merged SHA.

## Non-goals

- Changing Slices 01–07 content.
- Changing production code from a course PR (ADR 0006).
- Phase 3 content. Each slice names its Phase 3 bridge, nothing more.

## 1. Scope

- **R1.1** This contract applies to Slices 08–26 and to the maths primer M1. (Q11)
- **R1.2** Phase 1 artifacts are never edited to conform to it. The only allowed Phase 1 touches are listed in §19. (Q11)
- **R1.3** A rule changes only through a PR that edits this file. A slice may not waive a rule silently; a justified exception is stated in its PR's Summary.

## 2. Slice shape

Each slice declares, in its slice plan (template: [`slice-plan.md`](phase-2-templates/slice-plan.md)):

- **R2.1** 3–4 measurable objectives. Each is an observable verb plus a criterion ("compute x(5 s) by hand to 3 significant figures"), never "understand".
- **R2.2** One central engineering question.
- **R2.3** One primary new maths concept and one primary software concept.
- **R2.4** One independently verifiable engineering outcome: a number or property a reviewer can reproduce from the repository.
- **R2.5** Its Phase 3 bridge: concepts prepared, maths carried forward, interfaces, the motivating limitation, and the experiment that shows it.
- **R2.6** A slice with more than one new maths concept, or more than four objectives, is split. (Q5)

## 3. Time budget

- **R3.1** The required track (L1 + L2, §7) takes 60–80 min, in increments of 15–25 min. (Q5)
- **R3.2** The tutorial lists each increment with its estimate. Optional depth (L3, companions) is excluded.
- **R3.3** Evidence: the PR body states the author's estimate per increment and their sum in Tier 3. A timed walkthrough is optional and, if done, is recorded in Tier 3 too.
- **R3.4** A sum above 80 min forces a split before review. The split slices keep the number with a letter suffix (`18a`, `18b`).

Default increment model (adjust per slice, keep the sum in range):

| Increment | Arc steps | Budget |
| --- | --- | --- |
| 1 | Understand, Calculate | 20 min |
| 2 | Predict, Implement | 20 min |
| 3 | Verify, Diagnose | 20 min |
| 4 | Transfer, check | 15 min |

## 4. Artifacts and naming

- **R4.1** Each slice ships three artifacts, each with its stated purpose in its first paragraph: tutorial (read and derive), lesson (explore and predict), lab (build and verify). (Q5)
- **R4.2** Names follow Phase 1: `course/tutorials/NN-slug.md`, `course/lessons/00NN-slug.html`, `course/labs/NN-slug-lab.md`, branch `slice/NN-slug`.
- **R4.3** M1 is the maths primer `course/math/m1-math-primer.md`, with map card id `slice-m1` and README heading `## Slice M1: …`. It sits between Slices 20 and 21 in teaching order. Any further M1 artifact is named in M1's own slice plan.
- **R4.4** Each slice adds its own entries to the cumulative maths reference, [`course/math/README.md`](../../course/math/README.md), in the same PR.
- **R4.5** Navigation:
  - Each slice replaces only its own "Coming soon" block in both course maps (Phase 1 §4.4). A slice split under R3.4 replaces its block with one block per part (`slice-18a`, `slice-18b`), and the parts link to each other in teaching order.
  - Previous and next links target map cards (`../index.html#slice-NN`, `#slice-m1`), never lesson files.
  - A lesson ships with its Previous link. Its Next link is added by the PR of the slice after it in teaching order, as a one-line edit to the predecessor's lesson, once the target card links content. Slice 08's PR adds the Next link to lesson 0007.

## 5. Required sections

- **R5.1** Every slice covers the thirteen sections below. Keep each one short. The section map in the tutorial says which artifact carries each. (Q5)

| # | Section | Usual home |
| --- | --- | --- |
| 1 | Objectives | Tutorial |
| 2 | Prerequisites (map-card links) | Tutorial |
| 3 | Physical intuition | Tutorial |
| 4 | Worked numeric example | Tutorial |
| 5 | Maths explanation (§6 sequence) | Tutorial |
| 6 | Pinned code walkthrough | Tutorial |
| 7 | Why Not the Obvious Way? (≥ 4 rows, Phase 1 columns) | Tutorial |
| 8 | Common Misconceptions | Tutorial or lesson |
| 9 | Model Assumptions and Limitations | Tutorial |
| 10 | Prediction | Lesson |
| 11 | Verification or validation exercise | Lab |
| 12 | Transfer task | Lab |
| 13 | Check yourself (six skills, §12) | Lesson and tutorial |

- **R5.2** "Model Assumptions and Limitations" lists the valid operating range, sign conventions, boundary conditions, numerical stability, and where the model stops being reliable, with one demonstration of that point.

## 6. The equation sequence

- **R6.1** Every important equation is taught in this order. A step may be one line; none is skipped. (Q4)
  1. Physical intuition
  2. Engineering question
  3. Minimal numeric example
  4. Variables, each with its SI unit and its code name (the variable table)
  5. The equation
  6. Step-by-step hand calculation
  7. Accessible derivation
  8. Minimal TypeScript implementation
  9. Line-by-line explanation
  10. Interactive visualisation (lesson)
  11. Prediction exercise
  12. Numerical verification (§13)
  13. Limits and assumptions
- **R6.2** The variable table (symbol · meaning · SI unit · code name) is identical in the tutorial, lesson and lab. Symbols match the code (§17).
- **R6.3** "Important" means: new in this slice, or used in its verifiable outcome. Equations recalled from earlier slices cite the maths reference entry instead.

## 7. Depth levels

- **R7.1** L1 (intuition) and L2 (applied maths: equations, calculation, code, dimensional analysis, validation) are required. (Q4)
- **R7.2** L3 (deep dive) is optional: inside a closed `<details>` in the tutorial or lesson, or in a companion note (§11). It is excluded from the time budget and from assessment.
- **R7.3** No artificial depth: a slice may have no L3 at all. Slice 08 and M1 are planned without one.

## 8. Worked-example fading

- **R8.1** Five stages: (1) fully worked → (2) partially completed → (3) independent prediction → (4) implement and debug → (5) transfer. (Q4)
- **R8.2** The slice plan declares the starting stage of each objective. Within a slice, support only decreases.
- **R8.3** Across Phase 2, the lab's first exercise fades on this map:

| Slices | Lab exercise 1 starts at |
| --- | --- |
| 08–12 | Stage 1: fully worked |
| 13–20 and M1 | Stage 2: partially completed |
| 21–26 | Stage 3: independent prediction |

A slice that needs more support than its row states the reason in its slice plan.

## 9. Transfer

- **R9.1** Every slice has at least one transfer task: a new problem, never the worked example with renamed variables or new numbers. (Q5)
- **R9.2** Where it fits, the transfer leaves the car: inventory, ERP integration, financial modelling or data processing. The slice plan names the domain and why the structure carries over.
- **R9.3** The transfer has its own expected answer, reproduced by a script or test (§13).

## 10. Labs

- **R10.1** A Phase 2 lab has four stages, in this order. It replaces Phase 1's three-exercise pattern for Slice 08 onwards. (Q6)
  1. **Prediction.** A concrete input; the learner writes the output down first, then confirms it with a given command. Its support follows the fading map (§8).
  2. **Diagnose.** A 1–3 line sabotage diff, the symptom, and the failing test or an explicit "no test fails". Applied locally, never committed; every claim about which test fails is reproduced.
  3. **Reconstruct (TDD).** Problem, minimal starting interface, expected inputs and outputs, a failing behavioural test (red first), progressive hints in `<details>`, a hidden reference solution in `<details>`, and a comparison with the merged implementation at its SHA.
  4. **Transfer.** §9, with different parameters or a different domain.
- **R10.2** The lab names its test runner. Vitest collects only `src/**/__tests__/**/*.test.ts`; lab tests outside it use `node --test`.
- **R10.3** The lab starts clean (`git status --short src` empty) and ends with the Phase 1 cleanup commands. Nothing a learner writes is committed.
- **R10.4** A reconstruction lab is written only after the production feature it reconstructs has merged, and cites that merge SHA. (Q6)

## 11. Companion notes (L3)

- **R11.1** A companion note lives at `course/companions/NN-slug.md`, uses the [companion template](phase-2-templates/companion.md), and is listed in [`course/companions/README.md`](../../course/companions/README.md). (Q7)
- **R11.2** Its sections: prerequisites, engineering question, derivation, minimal runnable example (where useful), independent calculation exercise, comparison with the production model, Phase 3 bridge.
- **R11.3** A small companion (about 150 lines or fewer) ships in its slice's PR. A larger one gets its own `docs/` PR (ADR 0006).
- **R11.4** Companion numbers follow §13 like any other course number.

## 12. Assessment

- **R12.1** Each increment ends with a check covering six skills: explain the physical meaning, hand-calculate, read code, predict a parameter change, spot a wrong implementation, state where the model stops being reliable. (Q4)
- **R12.2** Each objective maps to at least one assessment item; the slice plan lists the mapping.
- **R12.3** Answers sit in `<details>` (Markdown) or show on answer (lesson), with the reason, not just the value.

## 13. Mathematical verification

- **R13.1** Every hand-calculated number in a tutorial, lesson, lab or companion is reproduced by a named script or test, and the artifact names it (`node --test …` or a Vitest test name). (Teaching policy)
- **R13.2** Every claim is labelled as one of: **exact identity**, **numerical approximation**, **empirical relation**, **engineering assumption**.
- **R13.3** Every new equation shows its dimensional check (units of both sides).
- **R13.4** Where a numerical method is taught, its error order is stated and measured (for example a log–log slope with its tolerance).
- **R13.5** Independent review of course numbers: a second Claude pass, given only the artifact and the repository (not the author's notes or working), recomputes every number. Disagreements are recorded in the PR, never erased; Jesse decides them.
  - **R13.5a Signed quantities** (owner, 2026-12-15; [Wave 2 retro](../retros/wave-2.md) W2-8). The same review verifies, and records the outcome in the PR's independent-review evidence, that:
    1. every signed quantity has an explicit mathematical definition (for example $e = Q - Q^*$);
    2. its positive and negative directions are stated (which way is forward, which sign means "too slow");
    3. the sign convention is the same in every equation, implementation, test, tutorial, lesson, lab and glossary entry that uses it;
    4. signed errors, absolute errors and corrective quantities (such as the Richardson correction $c = Q^* - Q_{\text{fine}}$) are explicitly distinguished;
    5. positive, negative and zero-value examples are checked where they apply.

## 14. Physical validation

- **R14.1** Every comparison with reality states its reference (analytic case, published measurement or class range), the reference's provenance, and the agreement criterion, for example "within 10 % of the class range". (Q3)
- **R14.2** Unavailable evidence is stated as unavailable. No number, source or measurement is invented. (Q9)
- **R14.3** Parameter sources come from a merged `docs/research/` report where one exists, cited at its merge SHA.

## 15. Tolerances and uncertainty

- **R15.1** Every tolerance has a written justification: truncation-error order, floating-point round-off, or source uncertainty. (Q8)
- **R15.2** Comparisons report both absolute and relative difference.
- **R15.3** Characterisation (golden) baselines are kept apart from correctness tests, and are never presented as proof of correctness. A baseline never blocks a justified fix.
- **R15.4** Displayed precision does not exceed the model's accuracy. The display format follows the decision of PR-B6 once it merges.

## 16. References

- **R16.1** Code is cited as a GitHub permalink at a commit on `master`, and the tutorial carries the pinned-commit banner (Phase 1 §4.1). A slice may pin a different SHA from its neighbours if it states why.
- **R16.2** The author and the reviewer each re-read every cited range at the pinned SHA. Line drift is a review finding.
- **R16.3** A formula hand-ported into a lesson names its source as `file:lines@sha`, and the lab asks the learner to compare it with the real function.
- **R16.4** A production feature the slice depends on is cited by its merge SHA.
- **R16.5** Research is cited as its `docs/research/` report at the report's merge SHA. A slice that relies on a number from a research experiment (`docs/research/experiments/`) re-runs that script on the slice's base commit and records the command, exit code and summary line in Tier 2, because CI does not run the experiments yet (R5's is the exception). The experiments retype production formulas rather than import `src/`, so the slice also checks each value it uses against the production function at that commit. (Wave 0 retro F-6)
- **R16.6** Literature gives author, title, edition and section, and is tagged **verified** (the author read that section) or **to verify**. No invented citations. (Q9)

## 17. Browser, offline and maths rendering

- **R17.1** Phase 1 lesson rules are unchanged: works over `file://` and under `/animatable/course/`; relative URLs only; no CDN and no `fetch()`; classic `<script defer>`, never `type="module"`; upper-case `<!DOCTYPE html>`; `<title>` of 70 characters or fewer; html-validate and axe clean; sliders with `<label>` and `aria-valuetext`; feedback in `aria-live="polite"`; visible focus rings; text contrast ≥ 4.5:1. (Phase 1 §4.2)
- **R17.2** Equations (Q14–Q16):
  - HTML lessons use native MathML Core. No MathJax, KaTeX or CDN.
  - Markdown tutorials, labs and companions use GitHub LaTeX (`$…$`, `$$…$$`), with the same symbols and subscripts as the lesson.
  - Code comments and simple inline expressions use Unicode (`v1 = v0 + (F/m)·Δt`).
  - SVG and Canvas are for diagrams, plots and interactive visualisations only, never for equations.
- **R17.3** MathML authoring, in short (the full convention and the snippet set are in the markup reference `course/math/mathml-reference.html`, from INF1, PR #48, merged at `d883e45`):
  - Block: `<div class="eq"><math display="block">…</math></div>`; inline: `<math>` in text.
  - `<mi>` variables, `<mn>` numbers, `<mo>` operators, `<mtext>` word subscripts; upright d and Δ with `mathvariant="normal"`; functions as `<mi>sin</mi><mo>⁡</mo>` (U+2061).
  - Every fenced argument and every multi-token numerator, denominator, subscript or limit is wrapped in `<mrow>`.
  - Bold vectors use Unicode mathematical bold (𝐱, 𝐀); aligned rows use the shared CSS class, not `columnalign`.
  - Live substitution changes only the text of `<mn class="live">`; numbers are computed at full precision and rounded only for display; one `aria-live="polite"` line announces the result, not the equation.
  - No `aria-label` on `<math>`. A verbatim reading, if any, goes in a closed `<details>`.
  - Negative live values show a true minus sign in brackets: `(−3000)`.
  - `tabindex="0"` with `role="group"` and an `aria-label` only on equations that scroll at 320 px; checked by the 320 px axe run.
- **R17.4** Fonts and CSS come from INF1 (PR #48, `d883e45`): installed math fonts first, then the bundled STIX Two Math fallback in `course/assets/fonts/`. Lessons do not add their own font or equation CSS. MathML structure is checked in CI by `scripts/validate-mathml.mjs` (INF3, PR #50, `6eaa78e`).
- **R17.5** Shared lesson helpers (Q17):
  - `course/assets/quiz.js` stays frozen.
  - Phase 2 helpers go in `course/assets/phase2.js` (INF2, PR #55, `fea176f`): a classic deferred script, no `fetch()` or CDN, numerics kept separate from the DOM, with a small API documented in its header.
  - It grows only for a concrete need of a slice being built, in a PR of its own or in that slice's PR with the need stated. Everything else stays inline in the lesson.

## 18. Process

- **R18.1** One slice per PR, on `slice/NN-slug`; one verifiable outcome per commit; a draft PR after the first verified increment. Production changes never ride in a slice PR (ADR 0006).
- **R18.2** `/code-review` runs before each commit, and on the whole PR before it is marked ready.
- **R18.3** The PR body follows the CLAUDE.md template (Summary, Merge Danger rated bottom-up, Blast Radius, tiered Evidence) and states what was *not* verified.
- **R18.4** `GLOSSARY.md` entries are appended in merge order; only the PR that owns an entry edits it.
- **R18.5** The PR author cannot be requested as reviewer; the merge gate is Jesse's explicit approval.
- **R18.6** Each wave ends with a retro in `docs/retros/wave-N.md` (what happened, what worked, what didn't, what changes). The next wave's first PR links it, and applies or explicitly declines each finding that touches this contract.
- **R18.7** Integration (Wave 0 retro F-3):
  - Merge with a merge commit, against the reviewed head SHA (the `sha` precondition), one PR at a time, in the planned order. The owner may approve a whole wave at once. A squash merge needs the owner's explicit exception for that PR, recorded in its approval report (owner decision D6-1, 2026-12-27: six of Wave 5's seven PRs were squash-merged, which took their test-first commits out of `master`'s history).
  - Resolve a conflict by merging `master` into the branch. Never rebase or force-push a branch that has a PR.
  - In a `GLOSSARY.md` conflict, keep the entries already on `master` first and the branch's entries after them (R18.4).
  - A stacked PR is retargeted to `master` as soon as its base PR merges, and before it is merged itself.
  - After a batch merges, the combined `master` passes `npm run verify`, `lint`, `lint:docs` and `lint:html` before the next batch starts.
- **R18.8** Automated review bots such as CodeRabbit are advisory. They are rate-limited and skip PRs whose base is not `master`, so they never count as the independent review in §20. (Wave 0 retro F-8)

## 19. Phase 1 compatibility

| Convention | Status |
| --- | --- |
| Three artifacts named `NN-slug.md` / `00NN-slug.html` / `NN-slug-lab.md` | **Shared.** Holds through Slice 26; M1 per R4.3 |
| Pinned-SHA permalinks, glossary terms verbatim, map-anchor links, no-table maps with one block per slice | **Shared** |
| Lesson technical rules (`file://`, no CDN, no `fetch()`, classic `defer`, a11y, `<title>` ≤ 70) | **Shared** (R17.1) |
| `quiz.js` frozen after Slice 01 | **Shared.** Phase 2 helpers go in `phase2.js` (R17.5) |
| 3–5 objectives | **Phase 2: 3–4** (R2.1) |
| Three-exercise lab | **Phase 2: four-stage lab** (R10.1) |
| Thirteen sections, equation sequence, depth levels, fading, transfer, time budget, verification, tolerances | **Phase 2 only** |
| Equations | **Phase 2 only:** MathML in lessons, LaTeX in Markdown (R17.2). Phase 1 lessons keep their plain-text formulas |
| Slices 01–07 content | **Unchanged.** No retrospective rewrites |

The only Phase 1 touches allowed:

- The Phase 2 block in each course map, below the Phase 1 blocks, which stay unchanged lines.
- One pointer line at the top of `bottom-up-course.md`.
- Lesson 0007's Next link, added by Slice 08's PR (R4.5).
- The one-sentence introduction at the top of each course map, which names both phases (D4).

## 20. Definition of Done

Every Phase 2 PR copies the groups that apply to its work type (ADR 0006) into its body, under Evidence, and ticks them. The [PR body template](phase-2-templates/pr-body.md) shows where.

### Which groups apply (Wave 1 retro W1-5, owner 2026-12-14)

| Group | Course slice (`slice/`) | `fix/` and `feat/` PR |
| --- | --- | --- |
| Mathematical correctness | Yes | Yes |
| Source-code traceability | Yes | Only if the PR changes course content |
| Physical assumptions | Yes | Yes for a `feat/` PR (its spec); for a `fix/` PR, only if it changes a model assumption or limit |
| Reproducible numerical experiments | Yes | Yes |
| Automated verification | Yes | Yes, except the "no production file changed" item |
| Browser and offline compatibility | Yes | Only if the PR changes course content; see also R20.2 |
| Educational completeness | Yes | Only if the PR changes course content |
| Independent review | Yes | Yes |
| PR evidence and merge risk | Yes | Yes |

- **R20.1** A course slice keeps every group. Within a group, an item may be marked "n/a" only with a one-line reason, as Slice 08 did for R14, R16.4 and R16.5.
- **R20.2** A `fix/` or `feat/` PR leaves out a course-only group only when the group is genuinely inapplicable, and says which groups it left out. If it changes anything under `course/`, the course groups apply to that change in full.
- **R20.3** Any PR that changes what a workbench control does (a selector, a button, a slider, keyboard handling) includes a scripted Chromium interaction check in Tier 3. The check covers repeated presses, held keys and mode switches, and states what it drove and what it read back (Wave 1 retro W1-1).
- **R20.4** `fix/` PRs keep the bug record (ADR 0006). `feat/` PRs keep the spec items of the owner's development policy: governing equations, units, sign conventions, assumptions, a hand-calculated example, V&V methods, cost.
- **R20.5** (owner decision W3-D2, 2026-12-15; [Wave 2 retro](../retros/wave-2.md) W2-1) A characterisation fingerprint (for example P1's whole-state hash in `params.test.ts`) is re-pinned only in the PR that intentionally changes behaviour, never to make CI pass. The PR states: the old and new hashes; the behavioural change; the scenarios and state variables affected; quantified before-and-after differences; evidence that unrelated behaviour is unchanged (unaffected baselines bit-identical); the independent regression tests that establish the new behaviour is correct; and, where practical, the first step and state variable at which the traces diverge.
- **R20.6** (owner decision W3-D5, 2026-12-15; W2-4) A historical number (a result from an earlier model, such as "Before B9") is reproduced from its pinned commit in an isolated environment where possible. A committed frozen JSON fixture is the deterministic fallback that CI checks, so CI needs no network. The fixture records the source commit SHA, the simulation parameters, the step sizes, the scenario, how it was generated, the results with units, and how to verify it. Historical fixtures live apart from, and are named differently to, current-model expectations. A lab that quotes a test count quotes it at a pinned SHA and names the failing tests, so later merges cannot make it wrong.
- **R20.7** (W2-3) Mutation results are reported in five classes: killed by a dedicated test; killed only by a characterisation or fingerprint test; survived; equivalent (with a justification); invalid or infrastructure failure (no assertion failed, and the runner crashed, timed out, exited non-zero, ran no tests, or a test file failed to import). An invalid run never counts as a kill, and only failing assertions ever count: a test file that fails to import counts for nothing, even when assertions elsewhere kill the mutant (W3-4 clarification, #76). The mutation score is one measure of test effectiveness, not a target on its own.

### Mathematical correctness

- [ ] Every new equation has its variables with SI units and a dimensional check (R13.3)
- [ ] Every worked number is reproduced by a named script or test (R13.1)
- [ ] Every claim is labelled exact, approximation, empirical or assumption (R13.2)
- [ ] The error order is stated and measured where a numerical method is taught (R13.4)

### Source-code traceability

- [ ] Every code citation is a permalink at a `master` SHA, and each range was re-checked by the author and the reviewer (R16.1–R16.2)
- [ ] Every hand-ported formula names `file:lines@sha` (R16.3)
- [ ] Every feature dependency cites its merge SHA (R16.4)

### Physical assumptions

- [ ] "Model Assumptions and Limitations" lists the valid range, sign conventions and boundary conditions (R5.2)
- [ ] The point where the model stops being reliable is stated and demonstrated (R5.2)
- [ ] Every comparison with reality names its reference, provenance and agreement criterion, or states that evidence is unavailable (R14)

### Reproducible numerical experiments

- [ ] Scripts are committed, or the lab gives exact commands, with inputs, `dt`, seed and expected output
- [ ] Tolerances are justified, with absolute and relative differences reported (R15)
- [ ] Research experiments the slice relies on are re-run on its base commit, with the output in Tier 2 (R16.5)

### Automated verification

- [ ] `npm run verify`, `lint`, `lint:docs` and `lint:html` exit 0, and all three CI Gates are green
- [ ] Lab tests (`node --test` or Vitest) are red first wherever TDD is claimed (R10.1)
- [ ] No production file changed in a slice PR, checked against `git diff --stat` (ADR 0006)

### Browser and offline compatibility

- [ ] The lesson works over `file://` and under `/animatable/course/` (R17.1)
- [ ] No CDN and no `fetch()`
- [ ] axe (including a 320 px run when the lesson has equations) and html-validate are clean
- [ ] Phase 1 lessons are unaffected

### Educational completeness

- [ ] 3–4 objectives, each mapped to an assessment item (R2.1, R12.2)
- [ ] All thirteen sections present, with the section map (R5.1)
- [ ] The fading stage is declared per objective (R8.2)
- [ ] A transfer task is included (R9)
- [ ] The increment estimates sum to 60–80 min, and the PR states them in Tier 3 (R3)
- [ ] The slice's entries are added to `course/math/README.md` (R4.4)

### Independent review

- [ ] `/code-review` has run, and each finding is resolved or answered (R18.2)
- [ ] An independent pass recomputed every number from the artifact and the repository alone (R13.5)
- [ ] The same pass verified every signed quantity's definition, direction and consistency, and the outcome is recorded (R13.5a)
- [ ] Disagreements are recorded in the PR, not erased

### PR evidence and merge risk

- [ ] The CLAUDE.md template: Summary, Merge Danger rated bottom-up, Blast Radius, Evidence in tiers (R18.3)
- [ ] What was *not* verified is stated
- [ ] `Closes #N` and the attribution lines are present

## Templates

In [`phase-2-templates/`](phase-2-templates/). They live outside `course/`, so they are not published; copy one, then delete every `TODO` line (`TEMPLATE` comment in HTML).

- [`slice-plan.md`](phase-2-templates/slice-plan.md): the slice plan (§2, §3, §8, §12)
- [`tutorial.md`](phase-2-templates/tutorial.md), [`lesson.html`](phase-2-templates/lesson.html), [`lab.md`](phase-2-templates/lab.md): the three artifacts
- [`companion.md`](phase-2-templates/companion.md): an L3 companion note (§11)
- [`math-entry.md`](phase-2-templates/math-entry.md): one entry in the maths reference (R4.4)
- [`bug-record.md`](phase-2-templates/bug-record.md): a physics bug fix (ADR 0006)
- [`pr-body.md`](phase-2-templates/pr-body.md): any Phase 2 PR

## Decision log

| Decision | Source |
| --- | --- |
| Draft D4 alongside Wave 0; finalise and merge it last, after the Wave 0 retro | Q11 |
| Native MathML in lessons, LaTeX in Markdown, no CDN; fonts and CSS in INF1, MathML check in INF3 | Q14–Q16 |
| `phase2.js` via INF2; `quiz.js` stays frozen | Q17 |
| Lesson 0007's Next link is added by Slice 08's PR; each slice PR adds its predecessor's Next | Owner, D4 open item 3 |
| M1 is `course/math/m1-math-primer.md`, card `slice-m1` | Owner, D4 open item 4 |
| Time budget evidence: per-increment author estimate in Tier 3; optional timed walkthrough; over 80 min forces a split | Owner, D4 open item 5 |
| Retros in `docs/retros/wave-N.md`, linked from the next wave's first PR | Owner, D4 open item 6 |
| Independent number review by a second Claude pass without the author's working; Jesse decides disagreements | Owner, D4 open item 7 |
| Wave 0 retro applied: R16.5 experiment re-run, R18.7 integration procedure, R18.8 bots are advisory; infrastructure cited at merged SHAs | [Wave 0 retro](../retros/wave-0.md), section E |
| Wave 1 retro applied: §20 applicability table, R20.1–R20.4 (DoD per work type; scripted interaction checks when control behaviour changes) | Owner 2026-12-14; [Wave 1 retro](../retros/wave-1.md), W1-1 and W1-5 |
| Wave 2 retro applied: R20.5 fingerprint re-pin (W3-D2), R20.6 historical fixtures (W3-D5), R20.7 mutation classes, R13.5a signed quantities | Owner 2026-12-15; [Wave 2 retro](../retros/wave-2.md), W2-1, W2-3, W2-4, W2-8 |

## Open questions

- None for this contract. Owner decisions that affect later slices, not course rules, are listed in the [Wave 0 retro](../retros/wave-0.md): B2 behaviour (F-1), Motor v2 (F-2) and per-metric validation tolerances (F-4).
