# RN: Title as a question or claim

- **Issue:** #N
- **Author:** who wrote the report
- **Investigated SHA:** the `master` commit the "Existing implementation" section reads
- **Status:** Draft | In review | Accepted | Superseded by RN

## Claim tags

Every significant claim carries exactly one tag and a traceable reference.

| Tag | Meaning |
| --- | --- |
| **[LAW]** | Established physical law |
| **[DERIVED]** | Mathematical consequence of tagged statements |
| **[EMPIRICAL]** | Measured data, with its source and test conditions |
| **[APPROX]** | Engineering approximation, with its range of validity |
| **[UNVERIFIED]** | Assumption not yet checked |
| **[RECOMMENDATION]** | The author's judgement |

A reference gives a DOI, ISBN, standard number or URL, plus the access date and the page or section where possible. **Never invent a citation or a number.** A source that could not be opened goes under "Unavailable evidence", not into the references. Every number comes from a cited source or from this report's own experiment.

## 1. Executive summary

## 2. Research question and motivation

## 3. Existing implementation

Pinned source links at the investigated SHA, and what the code does today.

## 4. Physical principles and governing equations

## 5. Variable definitions, SI units and sign conventions

| Symbol | Meaning | Unit | Sign convention |
| --- | --- | --- | --- |

## 6. Assumptions and operating limits

## 7. Worked numerical examples

## 8. Current vs expected behaviour

| Case | Current (SHA) | Expected | Abs. diff | Rel. diff |
| --- | --- | --- | --- | --- |

## 9. Supporting evidence and primary references

### Unavailable evidence

## 10. Alternative modelling approaches

## 11. Uncertainty and sensitivity analysis

Write "Not applicable" with a reason if none is needed.

## 12. Recommended engineering decision

## 13. Proposed verification and validation tests

## 14. Implications for educational slices

## 15. Unresolved questions

## Reproduction

- **Command:** `node docs/research/experiments/RN-name.mjs`
- **Inputs, expected results, actual results, tolerances:** as printed by the experiment
- **Software:** Node version, TypeScript version, operating system
- **Production comparison (if any):** the exact read-only build command, for example `npx tsc src/physics/index.ts --ignoreConfig --outDir <tmp> --module commonjs`

## Independent review

Written by a reviewer who did not author the report and who tried to refute it: derivations, dimensions, parameter conventions, every reachable reference, every number (by re-running the experiment), alternative explanations, and whether the evidence supports the recommendation.

### Reviewer findings

### Author responses

### Unresolved disagreements

Recorded verbatim. Never resolved silently.
