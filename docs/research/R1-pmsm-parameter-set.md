# R1: Which self-consistent PMSM parameter set fits a 400 N·m, 4,500 rpm, 18,000 rpm, 800 V traction motor?

- **Issue:** #31
- **Author:** Claude (AI agent session), at the repository owner's request
- **Investigated SHA:** `960fbb1dae5d9875572b9dcb7d086d4c71bcc090`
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

## 1. Executive summary

Pending (completed in the final commit of this report).

## 2. Research question and motivation

**Question.** Which self-consistent permanent-magnet synchronous machine (PMSM) parameter set (pole pairs `p`, magnet flux linkage `λm`, d- and q-axis inductances `Ld`, `Lq`, phase resistance `Rs`, peak current limit `I_max`, DC bus `V_dc`, and the phase-voltage convention) reproduces:

1. about `400 N·m` flat up to about `4,500 rpm` motor speed,
2. torque to `18,000 rpm` with field weakening,
3. an `800 V` DC bus under space-vector PWM (SVPWM), whose linear-range limit is a phase-peak voltage of `V_dc/√3`?

Sub-questions from the issue:

- Surface-mounted (SPM) or interior (IPM) magnets for teaching, and the trade-off.
- What happens to today's ("v1") Module 3 readouts.
- Re-derive audit findings F10, F11 and F12 independently instead of trusting them.
- Which torque fade results with `i_d = 0` and field weakening off, where v1 drops to an idealised `0 N·m` cliff at `4,500 rpm`.

**Motivation.** v1 fixes the torque envelope (`400 N·m` flat, then `τ = P_base/ω`) and then draws Back-EMF, `I_d` and `I_q` from separate scalings that are not tied to one machine. A learner who hand-calculates `τ = 1.5·p·λm·i_q` from the readouts gets a different machine than the one the Back-EMF bar implies (F10), sees the torque current stay at its stall value while torque falls by a factor of four (F11), and sees a current vector larger than the stall current with no limit drawn (F12). Slices 21–23 (Clarke/Park, dq voltage equations, MTPA) teach exactly these equations, so their numbers must close. The Phase 2 development policy requires new physics to arrive as an opt-in model version with the default model bit-identical, and requires governing equations, SI units, sign conventions, a hand-calculated example and expected numbers before implementation. This report supplies those for a future "Motor v2".

## 3. Existing implementation

All links are pinned to the investigated SHA `960fbb1dae5d9875572b9dcb7d086d4c71bcc090`.

| What | Pinned source | What it does today |
| --- | --- | --- |
| Motor constants | [`powertrains.ts#L59-L70`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/powertrains.ts#L59-L70) | `EV_STALL_TORQUE_NM = 400`, `EV_BASE_RPM = 4_500`, `EV_MAX_RPM = 18_000`, `EV_DC_BUS_VOLTAGE_V = 800`, `EV_POLE_PAIRS = 4`, `EV_MAX_IQ_A = 600`, `EV_MAX_ID_A = 450`, `EV_BASE_POWER_W = 400·ω(4,500 rpm) ≈ 188.5 kW`. There is no `λm`, `Ld`, `Lq` or `Rs`. |
| Torque envelope | [`powertrains.ts#L73-L85`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/powertrains.ts#L73-L85) | `400 N·m` up to `4,500 rpm`; above it `0 N·m` with field weakening off; `P_base/ω` up to `18,000 rpm` with it on; `0 N·m` beyond. |
| Electromagnetic readouts | [`powertrains.ts#L113-L147`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/powertrains.ts#L113-L147) | Back-EMF `= 800·rpm/4,500` (no flux linkage involved). In field weakening: Back-EMF pinned at `800 V`, net flux ratio `= 4,500/rpm`, `I_d = −450·(1 − ratio)`, and `I_q = (τ/400)/ratio · 600` ([L131-L132](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/powertrains.ts#L131-L132)). Below base speed `I_q = (τ/400)·600`. |
| Operating point | [`pmsm.ts#L24-L25`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/pmsm.ts#L24-L25), [`pmsm.ts#L50-L72`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/pmsm.ts#L50-L72) | `PMSM_MAX_CURRENT_A = hypot(600, 450) = 750 A`; `‖I_s‖`, current angle `γ`, regime, `voltageHeadroomV = 800 − backEmfV`. No current or voltage limit is enforced. |
| Module 3 readouts | [`VoltageTelemetry.tsx#L57-L65`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/components/modules/magneticField/VoltageTelemetry.tsx#L57-L65), [`#L152-L161`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/components/modules/magneticField/VoltageTelemetry.tsx#L152-L161) | Shows `I_q`, `I_d`, `‖I_s‖·γ`, net flux %, torque, power, Back-EMF (V, no convention stated) and headroom. |
| Cross-section vectors | [`MotorCrossSection.tsx#L227-L233`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/components/modules/magneticField/MotorCrossSection.tsx#L227-L233) | Current arrows are scaled by `PMSM_MAX_CURRENT_A` (750 A). |
| EV reduction | [`drivetrain.ts#L256-L257`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/drivetrain.ts#L256-L257), [`#L23`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/drivetrain.ts#L23) | `9.0:1` reduction, `0.95` efficiency, `0.32 m` wheel radius. |
| Glossary | [`GLOSSARY.md#L29-L41`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/GLOSSARY.md#L29-L41) | "Back-EMF … reaches the `800 V` DC bus at the `4,500 RPM` base speed"; field weakening holds Back-EMF under the bus. |

Observations at this SHA (each re-checked by running the production code, see Reproduction):

- **[DERIVED]** The comment at [`powertrains.ts#L56`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/powertrains.ts#L56) calls the machine an "interior PMSM", but the torque formula has no reluctance term and no `Ld`, `Lq`. The model is a prescribed envelope, not a machine.
- **[DERIVED]** v1 calls the `800 V` ceiling "Back-EMF", but in field weakening the quantity a drive holds at its limit is the *terminal* voltage `‖v‖`, not the open-circuit Back-EMF `ω_e·λm`. The latter keeps rising with speed (v1's own "unweakened" ghost value reaches `3,200 V` at `18,000 rpm`).
- **[DERIVED]** Production output at full throttle, field weakening on: `4,500 rpm → I_q 600 A, I_d 0 A, ‖I_s‖ 600 A`; `9,000 rpm → 600 A, −225 A, 640.8 A`; `18,000 rpm → 600 A, −337.5 A, 688.4 A`. Field weakening off at `4,501 rpm`: `0 N·m`, regime `voltage-limited`.

## 4. Physical principles and governing equations

Pending (second commit).

## 5. Variable definitions, SI units and sign conventions

Pending (second commit).

## 6. Assumptions and operating limits

Pending (second commit).

## 7. Worked numerical examples

Pending (third commit).

## 8. Current vs expected behaviour

Pending (third commit).

## 9. Supporting evidence and primary references

Pending (final commit).

### Unavailable evidence

Pending (final commit).

## 10. Alternative modelling approaches

Pending (final commit).

## 11. Uncertainty and sensitivity analysis

Pending (final commit).

## 12. Recommended engineering decision

Pending (final commit).

## 13. Proposed verification and validation tests

Pending (final commit).

## 14. Implications for educational slices

Pending (final commit).

## 15. Unresolved questions

Pending (final commit).

## Reproduction

Pending (third commit).

## Independent review

Written by a reviewer who did not author the report and who tried to refute it: derivations, dimensions, parameter conventions, every reachable reference, every number (by re-running the experiment), alternative explanations, and whether the evidence supports the recommendation.

### Reviewer findings

### Author responses

### Unresolved disagreements

Recorded verbatim. Never resolved silently.
