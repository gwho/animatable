# 0012. Deploy only the commit CI verified, through `workflow_run`

- **Status:** Proposed (accepted on the merge of the W4-2 PR)
- **Date:** 2026-12-19

## Context

Until Wave 4, `deploy.yml` ran on every push to `master` in parallel with `ci.yml`. It repeated typecheck, unit tests, lint and HTML validation, but not `test:scripts` or `test:a11y`. So a commit whose CI failed could still be published (Wave 3 retro, debt TD-3). Two jobs also had to be kept in step.

Owner decision (Wave 4 roadmap D4-2, 2026-12-19): gate deployment on CI through a `workflow_run` trigger rather than duplicating the CI jobs in `deploy.yml`. The owner's conditions:

- CI must have succeeded for the exact commit.
- Only trusted default-branch push runs deploy.
- A stale completion never overwrites a newer deployment.
- The verified SHA is checked out explicitly.
- A manual redeploy keeps the same requirement.
- Permissions are least privilege.
- Failed, cancelled and skipped runs never publish.
- There is dry-run evidence, and the first master deployment is monitored.

## Decision

- **Trigger.** `deploy.yml` runs on `workflow_run` (CI `completed`, branches `master`/`main`) and on `workflow_dispatch`. It no longer runs on `push`.
- **Gate.** The first job runs `scripts/ci/deploy-gate.mjs`. Its policy is the pure function `decideDeploy`, which has a unit test for every rule in `scripts/__tests__/ci-gates.test.mjs`. A commit is published only if all of these hold:
  - its CI run concluded `success`;
  - the run was triggered by a `push`;
  - the head repository is this repository;
  - the head branch is the default branch;
  - the commit is still the tip of that branch.

  Any other conclusion publishes nothing. That includes `failure`, `cancelled`, `skipped`, `timed_out`, `neutral` and `action_required`.
- **Exact commit.** The build job checks out `ref: <verified sha>` and asserts `git rev-parse HEAD` equals it. It never builds a moving ref.
- **No stale overwrite.** Two checks prevent it:
  1. The gate refuses a commit that is no longer the tip.
  2. The deploy job re-reads the tip immediately before `deploy-pages` and stops if it moved. This is the final default-branch SHA check.
- **Concurrency** (revised 2026-12-20, after review of the first design). There is no workflow-level group. The first design put every push completion in a workflow-level `pages` group with `cancel-in-progress: true`. A failed CI completion, or a late one for an older commit, entered that group before its gate ran, so it could cancel an eligible deployment that was in progress. Now:
  - The gate and build jobs join no group. Each completion and each dry run is judged on its own, in parallel.
  - Only the deploy job joins `pages`, and it runs only when the gate returned `publish=true`. A refused run (failed, cancelled, skipped, pull-request, fork, other branch, stale) and a dry run never reach it.
  - The group uses `cancel-in-progress: false`, so a deployment in progress is never interrupted. A newer eligible run waits for it. The older run's tip check then publishes nothing if the branch has moved.
  - The cases are regression-tested in `ci-gates.test.mjs`. The tests read `deploy.yml` itself and check that a refused, stale or dry run cannot enter the group or interrupt it.
  - **Residual case.** GitHub keeps at most one *pending* job per group, and a newly queued job replaces the pending one. This would cost a deployment only if an older eligible run reached the deploy queue after a newer one. For that, the older run's build would have to outlast the newer commit's whole CI run, which itself includes a build. Even then nothing stale is published: the older run's tip check stops it. The site stays on the previous verified commit until the next push or a manual redeploy.
- **Manual redeploy** (`workflow_dispatch` from the default branch) publishes the tip only if CI already succeeded for that exact SHA in a run that the gate checks field by field: the run's head repository is this repository, its head branch is the default branch, and its event is `push`. A dry run from another branch still requires the run to come from this repository.
- **Dry run.** `dry_run: true` runs the gate and the build but uploads nothing, so it cannot publish. It may target another branch, and then accepts that branch's successful pull-request CI run.
- **Permissions.** The workflow default is `{}`.

  | Job | Permissions |
  | --- | --- |
  | gate | `contents: read` (branch tip), `actions: read` (CI runs) |
  | build | `contents: read` |
  | deploy | `pages: write`, `id-token: write`, plus `contents: read` for the tip check |

  The deploy job runs no repository code. The gate script is checked out from the ref the workflow runs on: for `workflow_run`, that is the default branch, never the commit under test.
- **No duplicated gates.** The build job no longer repeats typecheck, tests or lint: the gate has proved that CI passed for that exact commit.

## Consequences

- A red CI on `master` means no deploy. The site stays on the last verified commit until a fix lands and passes.
- Deploys start after CI finishes (about 3–4 minutes) instead of in parallel with it.
- `workflow_run` runs only from the default branch's copy of `deploy.yml`, so the new gate takes effect only after it is merged. Before that, it is tested in three ways: by unit tests, by a dry run from the PR branch, and by the first monitored `master` deployment after the merge.
- If CI on `master` is cancelled because a newer push superseded it, the newer commit deploys after its own CI. No commit is published twice or out of order.

## Alternatives considered

- **Duplicate every CI job inside `deploy.yml` (D4-2 option B).** Rejected: two sources of truth, double the runner time, and the drift that caused TD-3.
- **`needs:` across workflows.** GitHub Actions has no cross-workflow `needs`. Moving deployment into `ci.yml` would give pull-request runs a job with Pages permissions, even if that job were always skipped.
- **Branch protection only.** It blocks merges with red CI, but not direct pushes. It also cannot stop a late completion from deploying an older commit.
