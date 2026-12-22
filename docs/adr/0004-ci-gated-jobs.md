# 0004. CI as independent, gated jobs

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

Work ships as Vertical Slices, one PR each. Reviewers, human or agent, need to know quickly *which* kind of check failed. The repository also deploys to GitHub Pages, and upcoming slices add hand-written HTML/Markdown under `tutorials/`, `lessons/` and `course/lessons/` that the TypeScript compiler never sees.

The naive approach is one `verify` job running typecheck → test → build in sequence. A red X then means "something broke, read the log". A slow build runs even when a type error already made the PR unmergeable. Prose and static HTML go unchecked.

## Decision

`.github/workflows/ci.yml` runs three CI Gates, plus (since Wave 3, W3-7) a course accessibility job:

| Job | Runs | Why separate |
| --- | --- | --- |
| `static-checks` | `actionlint` on the workflows (added W5-5, #113: pinned release, SHA-256 checked before it runs), `npm ci`, typecheck, oxlint, Markdown lint, HTML validation, script tests | Cheapest failures first; covers files `tsc` never reads. |
| `physics-unit-tests` | `npm run test:coverage`, with a coverage table written to `$GITHUB_STEP_SUMMARY` | The physics is the product; coverage is visible on the run page without downloading artifacts. |
| `production-build` | `npm run build` (after `needs: [static-checks, physics-unit-tests]`) | Building is the slowest step and pointless if either gate is red. |
| `course-accessibility` (added W3-7, #49, 2026-12-15; lesson smoke added W4-3) | `npm run test:a11y`: axe-core (WCAG 2.1 AA + best practice) over every `course/**/*.html` at 320 and 1280 px, served under `/animatable/course/` by Playwright request interception; then `npm run test:smoke`: every Phase 2 lesson's quizzes, presets and Reset buttons, and no console errors, at the same widths (first the `<math>` presence cases checked against Chromium's own parser, `scripts/math-tag-browser-check.mjs`; then a self-test: each planted-defect fixture must be reported, and a valid fixture must pass) | It downloads Chromium, which would slow the cheap static gate. It runs in parallel and does not gate `production-build`. Chromium only; other engines are tracked in #60. |

The first two run in parallel. `.github/workflows/deploy.yml` deploys to GitHub Pages, publishing the workbench and the static `course/` directory (see ADR 0005). Until Wave 4 it used `concurrency: { group: pages, cancel-in-progress: true }` so only the newest commit's deployment survived. Since Wave 4 (W4-2, ADR 0012) it runs only after CI succeeds on a default-branch push, for that exact commit, instead of on every push, and only its deploy job joins group `pages`, with `cancel-in-progress: false` (ADR 0012, Concurrency).

Linting uses **oxlint** rather than ESLint with typescript-eslint, because typescript-eslint does not yet support the TypeScript 7 compiler this project uses. Type-level correctness stays with `tsc`.

## Alternatives considered

- **Single job.** Rejected: opaque failures, no early exit, no parallelism.
- **A job per check (five or more).** Rejected: each job pays for checkout and `npm ci`; grouping cheap static checks keeps the run fast.
- **Deploy from the CI workflow.** Rejected: deploying needs `pages: write` and `id-token: write`, which CI jobs should never hold. A separate workflow keeps CI least-privilege.

## Consequences

- Branch protection can require the job names individually (four since W3-7).
- `npm run verify` reproduces typecheck + test + build locally; `npm run lint`, `lint:docs` and `lint:html` reproduce the rest of `static-checks` (the `actionlint` step runs locally as `actionlint -shellcheck= -pyflakes=` with the pinned release); `npm run test:a11y` and `npm run test:smoke` reproduce `course-accessibility`.
- *(Superseded by ADR 0012, Concurrency.)* `cancel-in-progress: true` on deploys meant a superseded deployment could be cut off mid-flight. Deployments now queue and are never cancelled; a stale one stops at its tip check.
