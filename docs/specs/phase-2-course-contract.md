# Spec: Phase 2 Course Contract (Slice 08 onwards)

Status: **Draft (D4, issue #37).** Final only after the Wave 0 retro is applied. Slice 08 and later cite this file at D4's merge SHA as their contract revision.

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
  - Each slice replaces only its own "Coming soon" block in both course maps (Phase 1 §4.4).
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
