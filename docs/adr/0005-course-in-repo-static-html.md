# 0005. The course lives in-repo as zero-build static HTML

- **Status:** Accepted
- **Date:** 2026-12-06

## Context

The bottom-up course (`docs/specs/bottom-up-course.md`, issues #11–#17) teaches how this codebase is built, one layer per Vertical Slice. Its tutorials cite exact files and line ranges, its lessons are interactive pages, and its labs ask the reader to break and fix the real code.

That content can quietly go wrong:

- **Citations drift.** A line range that was right when written stops matching the code.
- **Formulas get ported.** A lesson that re-implements a physics formula can disagree with `src/physics/`.
- **Pages break in one environment.** A page can work over `file://` but not under the GitHub Pages project path `/animatable/`, or the other way round.

The obvious options are a separate course repository, or lessons built with the app's own toolchain (React + Vite).

## Decision

The course lives in this repository under `course/`, as hand-written static files:

- `course/index.html` and `course/README.md` are the course maps. Each has one block per slice, with ids `slice-0N`.
- `course/assets/course.css` and `course/assets/quiz.js` are the only shared code. `quiz.js` is a classic script with a frozen API (quiz, code tracer, slider binding). It uses no ES modules and no `fetch()`, so lessons work over `file://`.
- `course/lessons/000N-slug.html` are self-contained pages. They use relative URLs only, and slice-specific widget code is inline.
- `course/tutorials/` and `course/labs/` are Markdown.

The existing CI Gates cover the course:

- `lint:docs` lints `course/**/*.md`.
- `lint:html` validates every `course/**/*.html`.

`deploy.yml` copies all of `course/` to `dist/course/`, so the course is served at `/animatable/course/`.

Tutorial citations are GitHub permalinks pinned to a commit on `master`.

Lesson previous/next links target the neighbouring slice's card on the course map, not its lesson file. That way only Slice 01 (the scaffold) blocks the other slices, and Slices 02–07 can merge in any order without dead links.

## Alternatives considered

- **A sibling course repository.** Rejected:
  - It needs its own CI.
  - Its citations would point across repositories with nothing to check them.
  - Labs could not run the real test suite in place.
- **Lessons as React/Vite pages.** Rejected:
  - They would need a build, so `open lessons/…` would not work.
  - Learners would see the framework before the concepts it is used to teach.
  - The lessons would join the app bundle's blast radius.
- **ES-module lesson scripts with JSON fetched at runtime.** Rejected: Chromium blocks module scripts on `file://`, and `fetch()` of local files is blocked there too.
- **Previous/next links straight to neighbouring lesson files.** Rejected:
  - They 404 until the neighbour merges, and no CI check notices.
  - They force each slice to edit its neighbour's lesson.

## Consequences

- One PR can change code and its course citations together, and reviewers see both.
- Line citations are not checked automatically. Authors and reviewers re-read every cited range. A link or citation checker is a candidate follow-up (the Slice 07 lab seeds one).
- Ported formulas must name their source (`file:lines@sha`), and each lab asks the reader to compare the port against the real function.
- Pages serves Markdown as raw text. The HTML course map therefore links tutorials and labs to their rendered GitHub view.
