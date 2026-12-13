# R2: Which vehicle class do the workbench constants represent, and does the model match it within about 10 %?

- **Issue:** #32
- **Author:** Claude (research agent), for the repository owner
- **Investigated SHA:** `960fbb1dae5d9875572b9dcb7d086d4c71bcc090` (`master`)
- **Status:** Draft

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

**How sources were read in this report (access date 2026-12-13 for all).** The research session could not open most web pages: `epa.gov`, `arb.ca.gov` and every manufacturer and magazine site were blocked by the session's network policy. Two kinds of evidence were therefore available:

1. **Files read in full:** the US EPA *Test Car List* for model year 2024 (`24-testcar-2025-05.xlsx`), downloaded from a third-party GitHub mirror because `epa.gov` was unreachable (details and SHA-256 in section 9). Every road-load coefficient and test weight in this report comes from that file.
2. **Search records only:** manufacturer claims, magazine test results, standard abstracts and book catalogue records were seen only as web-search result summaries. Their full text was **not** read. Every number from them is tagged [EMPIRICAL] with low confidence and the words "search record", and must be re-checked against the original before it is used as a test fixture.

## 1. Executive summary

*Pending: written in the final commit, once the evidence is in.*

## 2. Research question and motivation

The owner decided (Phase 2 planning, decision Q3) that the workbench model should be **"validated in vehicle class"**: within about 10 % on 0–100 km/h, quarter mile and coast-down, with sourced parameters. Today the constants have no recorded provenance. This report answers four questions:

1. Which vehicle class does the workbench represent? The inputs are mass 1,650 kg, $C_d$ 0.28, $A$ 2.3 m², $C_{rr}$ 0.012, wheel radius 0.32 m, an ICE with a 360 N·m peak and 6 speeds, and an EV with 400 N·m, a 9:1 reduction and about 188.5 kW.
2. For each constant, what are its value, source, plausible range, confidence and claim tag? The constants are mass, $C_d$, $A$, $C_{rr}$, $\rho$, $g$, wheel radius, both driveline efficiencies, the ICE torque-curve anchors, the gear and final-drive ratios, the EV ratio, the clutch heat capacity and cooling $\tau$, and the motor speeds.
3. What published 0–100 km/h, quarter-mile and coast-down (road-load) data exist for that class? The target is at least three reference vehicles per powertrain, with provenance and test conditions.
4. What should "about 10 %" mean for each metric?

**Why it matters.** The validation fixtures (V1) need expected values and tolerances that can be defended. Slice 13 (sensitivity) needs parameter ranges and their effect on the outputs. Slice 17 (validation in class) needs reference data a learner can trace. A constant with no source cannot be corrected, and a tolerance with no derivation cannot be argued with.

**Out of scope.** The PMSM electrical parameters (R1, #31), reverse inhibition (R3, #33), tyre traction limits and grade performance.

## 3. Existing implementation

Pinned at `960fbb1dae5d9875572b9dcb7d086d4c71bcc090`. The source tree at the investigated SHA is identical to this branch's base (`git diff origin/master HEAD -- src` is empty).

| What | Where | Value today |
| --- | --- | --- |
| Shared vehicle constants | [`vehicleDynamics.ts#L26-L34`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/vehicleDynamics.ts#L26-L34) | $m$ = 1,650 kg, $C_d$ = 0.28, $A$ = 2.3 m², $C_{rr}$ = 0.012, $\rho$ = 1.225 kg/m³, $g$ = 9.81 m/s² |
| Force model | [`vehicleDynamics.ts#L55-L89`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/vehicleDynamics.ts#L55-L89) | $F = \tau G\eta/r - \tfrac12\rho C_dAv\lvert v\rvert - mg\sin\theta - C_{rr}mg\cos\theta$, with static friction at $v = 0$ |
| Integrator | [`vehicleDynamics.ts#L101-L117`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/vehicleDynamics.ts#L101-L117) | Explicit Euler for $v$ (the force is evaluated at the start of the step), trapezoid for $x$, exact stop on sign change |
| Wheel radius | [`drivetrain.ts#L23`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/drivetrain.ts#L23) | 0.32 m |
| ICE gearbox | [`drivetrain.ts#L29-L46`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/drivetrain.ts#L29-L46) | Ratios 3.8, 2.4, 1.7, 1.3, 1.0, 0.8; reverse 3.4; final drive 3.5; $\eta$ = 0.88; upshift at 6,200 rpm; 0.3 s shift; launch slip up to 2,800 rpm |
| Clutch thermal model | [`drivetrain.ts#L48-L51`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/drivetrain.ts#L48-L51) | Ambient 40 °C, 2,500 J/K, $\tau$ = 30 s |
| ICE wheel torque | [`drivetrain.ts#L212-L242`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/drivetrain.ts#L212-L242) | Engine torque × overall ratio × 0.88 |
| EV reduction | [`drivetrain.ts#L256-L257`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/drivetrain.ts#L256-L257) and [`#L281-L290`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/drivetrain.ts#L281-L290) | $G$ = 9.0, $\eta$ = 0.95 |
| ICE torque anchors | [`powertrains.ts#L11-L21`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/powertrains.ts#L11-L21) | 0 N·m below 750 rpm; 180 N·m at 800 rpm; 360 N·m peak at 3,800 rpm; 275 N·m at 6,500 rpm; 0 N·m at 6,800 rpm |
| ICE curve shape | [`powertrains.ts#L33-L48`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/powertrains.ts#L33-L48) | Smoothstep blends between the anchors |
| EV torque envelope | [`powertrains.ts#L59-L85`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/powertrains.ts#L59-L85) | 400 N·m to 4,500 rpm, then $P_{base}/\omega$ to 18,000 rpm; $P_{base} = 400 \cdot 4500 \cdot 2\pi/60$ ≈ 188.5 kW |
| Drag-strip distance | [`simulationStore.ts#L42-L43`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/simulationStore.ts#L42-L43) | `QUARTER_MILE_M = 400` |
| Fixed step | [`simulationStore.ts#L45-L46`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/simulationStore.ts#L45-L46) | 1/60 s |
| Crossing interpolation | [`simulationStore.ts#L138-L147`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/simulationStore.ts#L138-L147) | Linear inside the crossing step |
| Per-step order | [`simulationStore.ts#L249-L279`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/simulationStore.ts#L249-L279) | Drivetrain torque from the start-of-step speed, then integrate |

**Outputs at 60 Hz** [EMPIRICAL, T0 baselines measured at 960fbb1 on branch `test/t0-numerical-baselines`, plus this report's production build for the coast time and the 402.336 m values]:

| Output | EV | ICE |
| --- | --- | --- |
| 0–100 km/h | 5.025 s | 6.011 s |
| 0–60 mph (26.822 m/s) | 4.766 s | 5.692 s |
| 400 m elapsed time / trap speed | 13.344 s / 47.47 m/s | 14.160 s / 44.16 m/s |
| 402.336 m elapsed time / trap speed | 13.393 s / 47.55 m/s | 14.213 s / 44.24 m/s |
| Coast-down 30 m/s → rest (both cars share the road load) | 2,173.9 m in 176.05 s | same |

**No constant carries a source today.** The code comments describe what each constant does, not where its value came from.

## 4. Physical principles and governing equations

*Pending: added in a later commit of this pull request.*

## 5. Variable definitions, SI units and sign conventions

*Pending: added in a later commit of this pull request.*

## 6. Assumptions and operating limits

*Pending: added in a later commit of this pull request.*

## 7. Worked numerical examples

*Pending: added in a later commit of this pull request.*

## 8. Current vs expected behaviour

*Pending: added in a later commit of this pull request.*

## 9. Supporting evidence and primary references

*Pending: added in a later commit of this pull request.*

### Unavailable evidence

*Pending.*

## 10. Alternative modelling approaches

*Pending: added in a later commit of this pull request.*

## 11. Uncertainty and sensitivity analysis

*Pending: added in a later commit of this pull request.*

## 12. Recommended engineering decision

*Pending: added in a later commit of this pull request.*

## 13. Proposed verification and validation tests

*Pending: added in a later commit of this pull request.*

## 14. Implications for educational slices

*Pending: added in a later commit of this pull request.*

## 15. Unresolved questions

*Pending: added in a later commit of this pull request.*

## Reproduction

*Pending: added in a later commit of this pull request.*

## Independent review

Written by a reviewer who did not author the report and who tried to refute it: derivations, dimensions, parameter conventions, every reachable reference, every number (by re-running the experiment), alternative explanations, and whether the evidence supports the recommendation.

### Reviewer findings

### Author responses

### Unresolved disagreements

Recorded verbatim. Never resolved silently.
