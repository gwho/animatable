# 0006. Phase 2 work types and PR boundaries

- **Status:** Accepted (on the merge of D4, PR #54)
- **Date:** 2026-12-13

## Context

Phase 1 had one kind of work: a course slice that read the code and never changed it. Phase 2 mixes several. Slices teach models that do not exist yet, audits found physics bugs, parameters need sourced research, and numerical baselines need their own tests.

If these share a PR, two things go wrong:

- **Production changes hide in course diffs.** A reviewer reading a tutorial does not notice a changed integrator.
- **Slices cite moving code.** A slice that teaches a feature from the same branch cannot pin a merged SHA, so its citations and reconstruction lab have nothing stable to point at.

The owner's development policy (Q1, Q2, Q6, Q8) and workflow decision (Q12) settle the boundaries. This ADR records them so they are not relitigated per PR. The course-side rules are in [`docs/specs/phase-2-course-contract.md`](../specs/phase-2-course-contract.md).

## Decision

Phase 2 work comes in seven types. Each type is its own PR, on its own branch, with its own evidence.

| Work type | Example | Branch | Commit type | May change `src/physics/` | May change `course/` | Required evidence |
| --- | --- | --- | --- | --- | --- | --- |
| Documentation correction | D1 | `docs/` | `docs:` | Comments only | Wording fixes only | Before/after text; files cited at SHA |
| Physics bug fix | B3 | `fix/` | `fix(physics):` | Yes | No | Bug record (below) |
| Research report | R1 | `research/` | `docs(research):` | No | No | The research report template, claim tags, independent review |
| Production physics feature | P1 | `feat/` | `feat(physics):` | Yes, as an opt-in model version; the default stays bit-identical | No | Spec, hand-calculated example, TDD categories, backward-compatibility test |
| Tests and baselines | T0 | `test/` | `test(physics):` | Tests only | No | The oracle source of every number |
| Educational slice | Slice 08 | `slice/` | `docs(course):` or `feat(course):` | **No** | Yes | The contract's Definition of Done |
| Advanced maths companion (L3) | companion to Slice 11 | `docs/`, or inside the slice PR when small | `docs(course):` | No | `course/companions/` only | Companion template; numbers reproduced |

Branch names are kebab-case and carry the roadmap ID: `fix/b3-torque-cliff-chatter`, `slice/08-stepping-time-forward`. Labels are `slice`, `docs`, `ci`, `physics` and `research`; a PR may carry more than one.

**Course infrastructure** (INF1–INF3: fonts, shared lesson helpers, CI checks) is not a separate type. Its branch prefix follows its main change: `feat/` for assets and lesson helpers, `test/` for checks, `docs/` for a reference page that adds no asset. It carries the `ci` or `docs` label and never changes `src/physics/`. Required evidence: the page or helper works over `file://` and under `/animatable/course/` in Chromium, Firefox and WebKit; Phase 1 lessons are unaffected (no new requests, axe still clean); numeric helpers have `node --test` tests.

**Experimental prototypes** are not a work type and never get their own PR. They live under `docs/research/experiments/` inside a research PR, or outside the repository. Production code never imports them, and every constant they copy names its source `file:lines@sha`.

**Bug record.** Every material physics bug has its own issue, branch and PR, and the PR keeps: the SHA where it was found, a reproduction, expected vs actual, root cause, a failing test, the fix, before/after values with absolute and relative difference, and the fix-PR link. Misleading documentation is fixed in a `docs/` PR, not a `fix/` PR.

**Ordering.** A production feature or bug fix merges first. The slice that teaches it is a separate PR that cites the merge SHA. One capability per `feat` PR; one slice per course PR.

**The invariant:** every independently meaningful production change can be reviewed without reading any course file, and every slice can be reviewed against a merged SHA.

## Alternatives considered

- **Slice and feature in one PR.** Rejected: the slice would cite unmerged code, and the production change would be reviewed through a tutorial.
- **A generic plugin framework for model versions.** Rejected (Q1): an opt-in model flag with a bit-identical default is enough, and keeps one obvious baseline to compare against.
- **Prototypes on throwaway branches in the repository.** Rejected (Q9): they look like work in progress and invite imports. Research experiments are committed only as evidence inside a research PR.
- **Phase 1's single `slice/` prefix for everything.** Rejected: a branch name should tell a reviewer whether production code can change.

## Consequences

- More, smaller PRs. Slice 08 waits for D1, T0 and this contract; later slices wait for their feature PRs.
- A slice PR that touches `src/` is wrong by construction, which a reviewer checks from `git diff --stat`.
- Characterisation baselines (T0) and correctness tests are separate, so a justified bug fix can re-baseline without weakening a correctness test.
- `CLAUDE.md` points to this ADR for the Phase 2 prefixes; Phase 2 slices use `slice/NN-slug` (R18.1), which keeps Phase 1's `slice/0N-slug` form for 08 and 09.
- The next free ADR number for the SimParams feature (P1) is 0007; 0006 is this record.
