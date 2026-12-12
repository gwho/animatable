# Slice 07: CI/CD Pipelines, Lockfile Determinism & PR Review Gates

> **Pinned commit:** every code link below points at [`4aaf1b4`](https://github.com/gwho/animatable/tree/4aaf1b499f79e31b18cad6850510aa10fcc83fcd) on `master`, the merge of Slice 04. It includes the `deploy.yml` course copy step that Slice 01 added. `ci.yml` is unchanged from `d8e397b`, so its line numbers match the spec. The code on `master` may have moved since; the links will not.
>
> **Course map:** [HTML](../index.html#slice-07) · [README](../README.md#slice-07-cicd-pipelines-lockfile-determinism--pr-review-gates) · Previous: [Slice 06](../README.md#slice-06-react-composition-lifecycle-cleanup--scenario-presets)

Slices 01–06 built the workbench from the types up. This slice is the layer that decides whether any of it reaches a user: the checks a pull request must pass, the install that makes those checks repeatable, and the separate workflow that publishes `master` to GitHub Pages. It starts with one question you can answer from two YAML files.

**Prerequisites:** [Slice 03](../index.html#slice-03) (what `npm test` runs) and [Slice 01](../index.html#slice-01) (the `course/` layout that `deploy.yml` copies).

**Related:** ADR [0004](../../docs/adr/0004-ci-gated-jobs.md) (why CI is three gated jobs) and ADR [0005](../../docs/adr/0005-course-in-repo-static-html.md) (why the course is static files in this repo). Glossary: [CI Gate](../../GLOSSARY.md#ci-gate), [Vertical Slice](../../GLOSSARY.md#vertical-slice), [Lockfile Drift](../../GLOSSARY.md#lockfile-drift), [Merge Danger](../../GLOSSARY.md#merge-danger).

## Learning objectives

After this slice you can:

1. For any failing step in `ci.yml`, say which of the three CI Gates fail, pass or are skipped, and why `needs:` makes the build skip rather than fail (§0–§2).
2. Explain what `npm ci` refuses to do that `npm install` does, and predict what a `package.json` edit without a lockfile update does locally and in CI (§3).
3. Name the two places the workflows limit the job token, `permissions` and `persist-credentials: false`, and what each one prevents (§4).
4. Trace the Pages base path from `deploy.yml` through `vite.config.ts` into the built HTML, and say why `ci.yml` builds with the same base (§5).
5. Explain why `deploy.yml` never runs on a pull request, what that leaves untested before merge, and how the `pr` template's bottom-up Merge Danger accounts for it (§6–§7).

## 0. Predict first

> A pull request adds a tutorial with a heading that jumps from `##` to `####`. Every other file is fine. Which CI jobs pass, which fail, which are skipped, and can the PR be merged?

Write down a status for each of `static-checks`, `physics-unit-tests` and `production-build` before reading on, and a yes or no for the merge. The answers are at the end of §2.

## 1. Three gates, one edge

`ci.yml` runs on every pull request, whatever its base, and on pushes to `master` or `main` ([`ci.yml` L3–9](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L3-L9)). It defines three jobs, the [CI Gates](../../GLOSSARY.md#ci-gate):

| Job id (check name) | Steps after checkout, Node setup and `npm ci` | Starts |
| --- | --- | --- |
| `static-checks` ("Static checks"), [L21](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L21) | `typecheck`, `lint`, `lint:docs`, `lint:html`, in that order ([L43–59](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L43-L59)) | at once |
| `physics-unit-tests` ("Physics unit tests"), [L61](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L61) | `test:coverage`, then the coverage summary ([L78–87](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L78-L87)) | at once |
| `production-build` ("Production build"), [L89–92](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L89-L92) | `build` with `PAGES_BASE` ([L108–113](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L108-L113)) | after both others succeed |

The only edge in the graph is `needs: [static-checks, physics-unit-tests]` on L92. The first two jobs have no `needs:`, so they start together on separate runners and know nothing of each other. A failure in one does not cancel the other: `fail-fast` applies to a matrix, and there is none here.

Inside a job, steps run in order, and a step with no `if:` runs only if every step before it succeeded. One step opts out: the coverage summary has `if: ${{ !cancelled() && hashFiles('coverage/coverage-summary.json') != '' }}` (L86), so it still runs after failing tests, as long as Vitest wrote a summary. `vitest.config.ts` sets `reportOnFailure: true` for exactly this case.

ADR [0004](../../docs/adr/0004-ci-gated-jobs.md) records why there are three jobs and not one or five: a red X should say *which kind* of check failed, the slowest job should not run when a cheaper one has already failed, and every extra job pays for its own checkout and `npm ci`.

## 2. What a skipped job means for the merge

When a job in `needs:` fails, the dependent job does not run. GitHub marks it **skipped**, not failed. GitHub's own [troubleshooting page for required status checks](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks) spells out the consequence: jobs that depend on a failed job "are skipped and do not report a failure", so "a pull request that requires the check may not be blocked".

So the merge question depends on branch protection, which lives in the repository settings, not in any file here:

- If **all three** gates are required, a failing `static-checks` blocks the merge by itself. The skipped build changes nothing.
- If **only `production-build`** is required, it is skipped, the skip does not block, and a PR whose lint failed can be merged. This is the trap the glossary's word "required" hides.
- If **nothing** is required, every red X is advice.

ADR 0004's consequences assume the first setup: "Branch protection can require the three job names individually." This slice cannot check what the repository actually requires: the branch-protection API needs admin rights. The lab and the lesson treat "all three required" as the intended setup and show what changes if it is not.

<details>
<summary>Answers to §0</summary>

- **`static-checks`: failure.** Checkout, Node setup, `npm ci`, `typecheck` and `lint` pass. `lint:docs` exits 1 with `MD001/heading-increment` (reproduced on this commit). `lint:html` is skipped, because the step before it failed and it has no `if:`.
- **`physics-unit-tests`: success.** It never looks at Markdown, and it does not wait for `static-checks`. Its coverage summary step runs too.
- **`production-build`: skipped.** One of its `needs:` failed.
- **Merge:** blocked if `static-checks` is a required check, as ADR 0004 intends. If only `production-build` were required, the skip would let it through.

</details>

## 3. `npm ci` and the lockfile

Every job installs with `npm ci` ([L39–41](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L39-L41)): "`npm ci` installs exactly the lockfile, so CI tests what developers locked." Two files are involved:

- `package.json` states **ranges**. `"html-validate": "^11.25.0"` accepts any 11.x from 11.25.0 up ([`package.json` L30](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/package.json#L30)).
- `package-lock.json` records the **one version** that was resolved, with its tarball URL and an integrity hash ([L2124–2127](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/package-lock.json#L2124-L2127): 11.25.0). It also copies the ranges from `package.json` into its root entry ([L7–29](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/package-lock.json#L7-L29)), which is how npm can tell when the two files disagree.

`npm ci` deletes `node_modules` and installs exactly what the lockfile says. If the lockfile does not satisfy `package.json`, it changes nothing and fails. `npm install` instead re-resolves the mismatch, installs, rewrites the lockfile and exits 0.

Reproduced on this commit with npm 10.9 and Node 22, by changing only `package.json` to `"html-validate": "^11.26.0"`:

| Command | Exit | What happened |
| --- | --- | --- |
| `npm test` (with the `node_modules` from before) | 0 | 74 of 74 tests pass. The tests run against the packages already installed, and none of them checks `package.json`. |
| `npm ci` | 1 | `EUSAGE`: "`npm ci` can only install packages when your package.json and package-lock.json … are in sync", then "Invalid: lock file's html-validate@11.25.0 does not satisfy html-validate@11.28.0". `node_modules` was left as it was. |
| `npm install` | 0 | Installed 11.28.0, the newest 11.x on the registry that day, and rewrote 4 lines of `package-lock.json`. |

That is [Lockfile Drift](../../GLOSSARY.md#lockfile-drift): the developer's machine is green, and every CI job fails at its install step. In CI the symptom is wide but shallow. `static-checks` and `physics-unit-tests` both fail at "Install dependencies" within seconds, and `production-build` is skipped. The lab reproduces it.

The npm cache is a separate thing. `actions/setup-node` with `cache: npm` ([L33–37](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L33-L37)) caches npm's download cache, keyed on a hash of `package-lock.json`, not `node_modules`. A lockfile change gives a new key and a cold cache; it never gives a stale install, because `npm ci` still installs from the lockfile and checks every integrity hash.

## 4. Least privilege, twice

Each workflow run gets a `GITHUB_TOKEN`. The workflows narrow it in two places.

- **What the token may do.** `ci.yml` sets `permissions: contents: read` for every job ([L16–18](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L16-L18)): "CI only reads the repo; no job needs write access." `deploy.yml` starts from the same default ([L11–13](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/deploy.yml#L11-L13)) and raises it for one job only: `deploy` gets `pages: write` and `id-token: write` ([L92–95](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/deploy.yml#L92-L95)). Its comment states why that is safe: "it runs no repository code". The job that runs `npm ci` and the build never holds a write token.
- **Where the token is left lying around.** `actions/checkout` writes the token into `.git/config` by default, so later `git` commands can push. Every checkout here sets `persist-credentials: false` ([L27–31](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L27-L31)). The comment gives the reason: later steps run downloaded npm packages, and none of them needs git auth. A compromised dependency's install script then finds no token on disk.

The two settings cover different failures. `permissions` limits the damage if the token leaks. `persist-credentials: false` makes it less likely to leak.

## 5. The Pages base path

GitHub Pages serves a project site under its repository name: `https://gwho.github.io/animatable/`. Every asset URL in the built HTML must start with `/animatable/`, not `/`.

- **`deploy.yml` sets it.** The build step passes `PAGES_BASE: /${{ github.event.repository.name }}/` ([L59–63](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/deploy.yml#L59-L63)), so a renamed repository needs no edit.
- **`vite.config.ts` reads it.** `const base = process.env.PAGES_BASE ?? '/'`, and anything that does not start and end with `/` throws ([`vite.config.ts` L10–14](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/vite.config.ts#L10-L14)). Built with `PAGES_BASE=/animatable/`, `dist/workbench.html` loads `/animatable/assets/workbench-….js`. Built with `PAGES_BASE=animatable`, the build stops with `PAGES_BASE must start and end with "/", got "animatable"`. Both reproduced on this commit.
- **`ci.yml` builds the same way.** `production-build` sets the same variable ([L108–113](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L108-L113)) "so a PR catches hard-coded absolute asset paths before they break the live site". `CLAUDE.md`'s Deployment section states the rule for app code: never hard-code `/assets/...` or `/workbench.html`.

The course is outside Vite, so the base path never touches it. It survives the subpath a different way: lessons use relative URLs only ([ADR 0005](../../docs/adr/0005-course-in-repo-static-html.md)), and `deploy.yml` copies `course/` as it is ([L70–81](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/deploy.yml#L70-L81)). Nothing in CI checks that a relative link points at a file that exists. html-validate does not resolve link targets, and markdownlint checks only same-document `#fragments`. The lab's test-first exercise starts that check.

## 6. `deploy.yml` runs only after merge

`deploy.yml` triggers on `push` to `master` or `main` and on a manual `workflow_dispatch`, never on `pull_request` ([L3–9](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/deploy.yml#L3-L9)). Its jobs, in order:

1. **`build`** ([L22–85](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/deploy.yml#L22-L85)). It re-runs the gates' checks ([L40–57](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/deploy.yml#L40-L57)), as "defence in depth" against a commit pushed straight to `master`. It builds with the Pages base, copies `workbench.html` to `index.html` ([L65–68](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/deploy.yml#L65-L68)), copies `course/` to `dist/course/` (L73–81), and uploads `dist` as the Pages artifact.
2. **`deploy`** ([L87–101](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/deploy.yml#L87-L101)), `needs: build`. It publishes the artifact.

Two consequences follow.

- **Some steps are first exercised on `master`.** The `cp` to `index.html`, the course copy and the upload exist only in `deploy.yml`. A PR that breaks them passes every CI Gate. If `build` then fails on `master`, `deploy` is skipped and the previous site stays live. This repository's own run history has examples: three `Deploy to GitHub Pages` runs between 4 and 6 December 2026 passed `build` and failed in the `deploy` job's `deploy-pages` step, a failure no CI Gate could have caught.
- **Only one deploy runs at a time.** `concurrency: { group: pages, cancel-in-progress: true }` ([L15–19](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/deploy.yml#L15-L19)) cancels an older run when a newer push arrives, so the site converges on the newest commit. `ci.yml` does the same per ref ([L11–14](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L11-L14)): a new push to a PR cancels that PR's older run.

## 7. The review gate a human runs

CI answers "do the checks pass?". It cannot answer "what breaks if this is wrong?". The repository asks the PR author to answer that in writing. `CLAUDE.md` makes every slice a [Vertical Slice](../../GLOSSARY.md#vertical-slice) on its own branch and PR, and fixes the PR description's four sections ([`CLAUDE.md` L80–87](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/CLAUDE.md#L80-L87)):

1. **Summary**, with `Closes #N`.
2. **[Merge Danger](../../GLOSSARY.md#merge-danger), classified bottom-up** (L85). List each changed file group with its own rating, 🟢 low, 🟡 medium or 🔴 high, then take the maximum as the overall rating. "Do not start from a gut-feel overall rating."
3. **Blast Radius**: what breaks, for whom, how it is noticed and how it is rolled back.
4. **Evidence**, strongest first: Tier 1 automated (the CI Gates), Tier 2 local commands with exit codes, Tier 3 manual checks, plus what was *not* verified.

Bottom-up matters because of §6. A PR that touches `course/` Markdown and one line of `deploy.yml` feels low-risk as a whole. Rated file group by file group, the `deploy.yml` line is 🟡 or 🔴, since no CI Gate runs it, and the maximum rule carries that up to the overall rating. Evidence Tier 1 is where the author says which gates ran, and the "not verified" line is where they say that the deploy step was not.

## Why Not the Obvious Way?

| Obvious approach | What goes wrong here | What the codebase does instead | Where (file:lines) |
| --- | --- | --- | --- |
| `npm install` in CI | It re-resolves any range the lockfile does not satisfy, rewrites the lockfile on the runner and exits 0. CI then tests versions nobody locked, and the drift is invisible. | `npm ci` in every job. It fails with `EUSAGE` on a mismatch and installs exactly the locked versions otherwise. | [`ci.yml` L39–41](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L39-L41), [`package-lock.json` L7–29](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/package-lock.json#L7-L29) |
| One `verify` job: typecheck, test, build in sequence | A red X says only "something broke". The build runs after a type error has already made the PR unmergeable. Prose and static HTML go unchecked. | Three CI Gates: two cheap ones in parallel, the build behind `needs:`. | [`ci.yml` L21, L61, L89–92](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L89-L92), [ADR 0004](../../docs/adr/0004-ci-gated-jobs.md) |
| Deploy from `ci.yml` with an `if:` on the branch | Every CI job would run under a workflow that holds `pages: write` and `id-token: write`, including the ones that run `npm ci`. | A separate `deploy.yml`, triggered by `push` to `master`; only its `deploy` job, which runs no repository code, gets write access. | [`deploy.yml` L3–13, L92–95](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/deploy.yml#L92-L95), [`ci.yml` L16–18](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L16-L18) |
| Hard-code `/assets/app.js` or `/workbench.html` | Works under `npm run dev` and a root-based build, then 404s on Pages, where the site lives under `/animatable/`. | Vite's `base` comes from `PAGES_BASE`; CI builds with the same base as the deploy; lessons use relative URLs only. | [`vite.config.ts` L10–14](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/vite.config.ts#L10-L14), [`ci.yml` L108–113](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L108-L113) |
| Require only the last job, `production-build`, in branch protection | When an earlier gate fails, the build is skipped, and a skipped required check does not block the merge. | Require each gate by name; ADR 0004 names all three. | [`ci.yml` L89–92](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L89-L92), [ADR 0004](../../docs/adr/0004-ci-gated-jobs.md) |
| Leave `actions/checkout`'s defaults | The job token stays in `.git/config`, readable by every later step, including npm packages' install scripts. | `persist-credentials: false` on every checkout, plus read-only `permissions`. | [`ci.yml` L27–31](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L27-L31), [`deploy.yml` L27–30](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/deploy.yml#L27-L30) |

## The helper scripts

Two short Node scripts sit between the npm scripts and the tools. Both are plain `.mjs` with no dependencies of their own.

- **[`scripts/validate-html.mjs`](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/scripts/validate-html.mjs#L1-L19)** is `npm run lint:html`. It runs html-validate (`recommended` + `a11y`) over whichever of `tutorials`, `lessons` and `course` exist (L10–11), and exits 0 with a message when none do (L13–16), so the CI step could land before the first lesson did. It passes html-validate's exit status straight through (L18–19).
- **[`scripts/coverage-summary.mjs`](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/scripts/coverage-summary.mjs#L1-L41)** turns Vitest's `coverage/coverage-summary.json` into a Markdown table, one row per top-level area (L13–24). In CI it appends to `$GITHUB_STEP_SUMMARY`, so the table shows on the run page; locally it prints (L40–41).

## Check yourself

1. A PR changes `package.json` to `"vitest": "^5.2.0"` and does not touch `package-lock.json`. The author's `npm test` is green. What does each CI Gate report?
2. Someone moves the `npm run build` step from `ci.yml` into `static-checks` "to save a runner". Name one thing that gets worse.
3. A PR edits only the `Add static course` step of `deploy.yml`, and all three gates are green. What has been verified about that edit, and what should the PR's Merge Danger and Evidence say?

<details>
<summary>Answers</summary>

1. **`static-checks` failure, `physics-unit-tests` failure, `production-build` skipped.** Both independent gates run `npm ci` as their third step, and `npm ci` exits 1 with `EUSAGE` because the locked vitest no longer satisfies the range (§3). `production-build` is skipped because its `needs:` failed. The local run was green because `npm test` uses the `node_modules` already on disk.
2. **Any of these.** A type or lint failure now stops the build too, but a build failure is reported as "Static checks", so the red X no longer says which kind of check failed. The build no longer waits for the unit tests, so a PR with failing physics still spends a build. ADR [0004](../../docs/adr/0004-ci-gated-jobs.md) rejects the single job for the first two reasons.
3. **Nothing about the step itself.** `deploy.yml` never runs on `pull_request` ([L3–9](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/deploy.yml#L3-L9)), so the gates checked the rest of the repository, not the copy. Merge Danger should rate the `deploy.yml` file group 🟡 at least, which makes the overall rating at least 🟡. Evidence should say in Tier 2 how the step was run locally (for example, the same `cp -R` against a local `dist/`), and state plainly that the Pages deploy itself was not verified before merge. Blast Radius: if the step fails, `deploy` is skipped and the previous site stays live.

</details>
