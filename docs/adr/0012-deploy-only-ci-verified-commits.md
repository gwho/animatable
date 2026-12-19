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
- **No stale overwrite.** Three layers prevent it:
  1. The gate refuses a commit that is no longer the tip.
  2. The deploy job re-reads the tip immediately before `deploy-pages` and stops if it moved.
  3. Concurrency group `pages` with `cancel-in-progress` cancels an older in-flight run.

  Pull-request completions and dry runs are kept out of that group, so they cannot cancel a real deployment.
- **Manual redeploy** (`workflow_dispatch` from the default branch) publishes the tip only if a CI *push* run for that exact SHA succeeded.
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
