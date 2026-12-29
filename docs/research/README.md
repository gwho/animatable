# Research reports

Each report answers one engineering question that a physics change or a course slice depends on. Reports are findings, not decisions: the "Recommended engineering decision" section is accepted or rejected on the report's pull request, and the dependent implementation spec summarises the report and cites it by an immutable commit SHA.

- Structure: [TEMPLATE.md](TEMPLATE.md) (15 sections, Reproduction, Independent review).
- Experiments: `experiments/RN-*.mjs`, standalone Node scripts that never modify `src/`. They print inputs, expected values, actual values, tolerance and PASS/FAIL. They are not CI-gated, except R5's, which `scripts/__tests__/r5-traction-tie.test.mjs` runs.
- One report per pull request, labels `docs` and `research`, branch `research/rN-slug`.

## Index

Each report owns exactly one block below and edits only its own block, so parallel report PRs do not conflict.

<!-- R1 block start -->

### R1: Self-consistent PMSM parameter set for the 800 V class

- **Status:** Draft
- **Issue:** [#31](https://github.com/gwho/animatable/issues/31)
- **Report:** `R1-pmsm-parameter-set.md`
- **Investigated SHA:** `960fbb1dae5d9875572b9dcb7d086d4c71bcc090`
- **Merged SHA:** pending
- **Feeds:** Motor v2 spec (P8), D2 follow-up wording, Slices 22–23

<!-- R1 block end -->

<!-- R2 block start -->

### R2: Sources and ranges for vehicle and powertrain constants

- **Status:** Draft
- **Issue:** [#32](https://github.com/gwho/animatable/issues/32)
- **Report:** `R2-vehicle-parameter-provenance.md`
- **Investigated SHA:** `960fbb1dae5d9875572b9dcb7d086d4c71bcc090`
- **Merged SHA:** pending
- **Feeds:** Validation fixtures (V1), constant corrections, Slices 13 and 17

<!-- R2 block end -->

<!-- R3 block start -->

### R3: How production transmissions inhibit reverse at speed

- **Status:** Draft
- **Issue:** [#33](https://github.com/gwho/animatable/issues/33)
- **Report:** `R3-reverse-inhibit-at-speed.md`
- **Investigated SHA:** `960fbb1dae5d9875572b9dcb7d086d4c71bcc090`
- **Merged SHA:** pending
- **Feeds:** B2 behaviour decision and spec (#41), Slice 18

<!-- R3 block end -->

<!-- R4 block start -->

### R4: Rotating-inertia parameters and equivalent-mass equation forms

- **Status:** Draft
- **Issue:** [#115](https://github.com/gwho/animatable/issues/115)
- **Report:** `R4-rotating-inertia.md`
- **Investigated SHA:** `506611a1ee55b79db8f7bca11edbbb3001c9da50`
- **Merged SHA:** pending
- **Feeds:** feat P2 equivalent mass (ADR 0013, decision D5-3), Slice 14, Slice 17 conventions

<!-- R4 block end -->

<!-- R5 block start -->

### R5: What limits launch force, and the simplest traction model

- **Status:** In review
- **Issue:** [#135](https://github.com/gwho/animatable/issues/135)
- **Report:** `R5-traction-limit.md`
- **Investigated SHA:** `55ddf6c9769aa605000bf2768897b932471d30da`
- **Merged SHA:** pending
- **Feeds:** ADR 0014 and feat P3, Slice 15

<!-- R5 block end -->
