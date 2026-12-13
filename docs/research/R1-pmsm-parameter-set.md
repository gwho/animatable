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

### 4.1 Reference frames (Clarke and Park)

**[RECOMMENDATION]** Use the *amplitude-invariant* Clarke transform. For a balanced set of phase quantities `x_a, x_b, x_c`:

$$x_\alpha = \tfrac{2}{3}\left(x_a - \tfrac{1}{2}x_b - \tfrac{1}{2}x_c\right), \qquad x_\beta = \tfrac{2}{3}\cdot\tfrac{\sqrt{3}}{2}\left(x_b - x_c\right)$$

and the Park rotation by the electrical rotor angle `θ_e = p·θ_m`, with the d-axis on the magnet flux:

$$x_d = x_\alpha\cos\theta_e + x_\beta\sin\theta_e, \qquad x_q = -x_\alpha\sin\theta_e + x_\beta\cos\theta_e$$

**[DERIVED]** With this scaling, the length of the dq vector equals the *phase peak* of a balanced sinusoidal set: a phase current of `385 A` peak is `‖i_dq‖ = 385 A`. The price is the factor `3/2` in every power and torque expression below. The power-invariant variant (factor `√(2/3)`) removes the `3/2` but makes the dq magnitude `√(3/2)` times the phase peak; mixing the two conventions is the classic source of a factor-1.5 error.

### 4.2 Steady-state dq voltage equations

**[LAW]** (Faraday's law plus Ohm's law for each winding, written in the rotor frame) with **[APPROX]** linear magnetics (constant `Ld`, `Lq`, `λm`; no saturation, no cross-coupling, no iron loss) and steady state (`di/dt = 0` in the rotor frame):

$$v_d = R_s i_d - \omega_e L_q i_q$$

$$v_q = R_s i_q + \omega_e L_d i_d + \omega_e \lambda_m$$

with `ω_e = p·ω_m`. The term `ω_e·λm` is the open-circuit Back-EMF `E_0` (phase peak, on the q-axis). The flux linkages are `ψ_d = λm + Ld·i_d` and `ψ_q = Lq·i_q`, so with `Rs = 0` the terminal voltage magnitude is `‖v‖ = ω_e·‖ψ‖`.

### 4.3 Torque

**[DERIVED]** from the power balance in 4.4 (electromagnetic power `= τ·ω_m`):

$$\tau = \tfrac{3}{2}\,p\left[\lambda_m i_q + (L_d - L_q)\, i_d i_q\right]$$

For a surface PMSM (`Ld = Lq`) the second (reluctance) term vanishes: **torque does not depend on `i_d` at all**. For an IPM (`Lq > Ld`) a negative `i_d` adds reluctance torque.

### 4.4 Power balance

**[DERIVED]** Substituting 4.2 into the electrical input power:

$$\tfrac{3}{2}(v_d i_d + v_q i_q) = \tfrac{3}{2}R_s(i_d^2 + i_q^2) + \tfrac{3}{2}\,\omega_e\left[\lambda_m i_q + (L_d-L_q) i_d i_q\right]$$

so

$$\tfrac{3}{2}(v_d i_d + v_q i_q) - \tfrac{3}{2}R_s(i_d^2+i_q^2) = \tau\,\omega_m$$

This identity is the strongest single consistency test for a dq model: torque, voltage, current and power computed from one parameter set must close it to rounding error. The experiment checks it at six operating points to `1e-6` relative.

### 4.5 Operating limits

- **Current circle [APPROX]:** `i_d² + i_q² ≤ I_max²` (peak phase current, set by inverter switch rating and winding heating; short-term peak, no thermal model).
- **Voltage limit [DERIVED]:** the six active inverter switching states map, under the amplitude-invariant Clarke transform, to six vectors of length `2·V_dc/3` forming a hexagon. The largest circle a rotating voltage vector can follow without leaving the hexagon (the linear SVPWM range) is the inscribed circle, radius `(2V_dc/3)·cos 30° = V_dc/√3`. Hence `‖v_dq‖ ≤ V_max = V_dc/√3 = 461.9 V` phase peak, which is a line-line peak of exactly `V_dc = 800 V`.
- **For comparison [DERIVED]:** sine-triangle PWM without third-harmonic injection is limited to `V_dc/2 = 400 V` phase peak; six-step (full overmodulation) gives a fundamental of `2V_dc/π = 509.3 V` phase peak. The experiment reproduces all three numbers from the switching states.

### 4.6 Surface PMSM (`Ld = Lq = L`) closed forms, `Rs = 0`

- **Corner speed with `i_d = 0` [DERIVED]:** the voltage limit is reached when `ω_e·√(λm² + (L·i_q)²) = V_max`, so

  $$\omega_{e,\text{corner}} = \frac{V_{\max}}{\sqrt{\lambda_m^2 + (L\, i_q)^2}}$$

- **Both limits active (field weakening at full current) [DERIVED]:** intersecting `i_d² + i_q² = I_max²` with `(λm + L·i_d)² + (L·i_q)² = (V_max/ω_e)²`:

  $$i_d = \frac{(V_{\max}/\omega_e)^2 - \lambda_m^2 - L^2 I_{\max}^2}{2\,\lambda_m L}, \qquad i_q = \sqrt{I_{\max}^2 - i_d^2}$$

- **Minimum-current point for a commanded torque above the corner [DERIVED]:** `i_q = τ/(1.5·p·λm)` and the least-negative `i_d` that meets the voltage limit:

  $$i_d = \frac{\sqrt{(V_{\max}/\omega_e)^2 - (L\, i_q)^2} - \lambda_m}{L}$$

- **Field weakening off, `i_d = 0` [DERIVED]:** above the corner the largest feasible `i_q` is `√((V_max/ω_e)² − λm²)/L`, so torque fades smoothly and reaches zero where `ω_e·λm = V_max`. With `Rs > 0` the zero-torque speed is unchanged because `Rs·i_q → 0` there.
- **Characteristic current [DERIVED]:** `I_ch = λm/L` is the centre of the voltage circle on the `−i_d` axis. If `I_ch ≤ I_max` the drive can produce torque at any speed; otherwise torque reaches zero at `ω_e,max = V_max/(λm − L·I_max)`.

### 4.7 Design rule used for the recommended set

**[DERIVED]** Require (a) the corner, with `i_d = 0` and `i_q = I_max`, at `ω_e,b = p·ω(4,500 rpm)`, and (b) `I_ch = I_max` (that is, `L·I_max = λm`), which puts the voltage-circle centre on the current circle and so gives torque at every speed (4.6). Soong and Miller's abstract describes "optimal" field-weakening performance as an infinite constant-power speed range; that it corresponds to exactly `I_ch = I_max` is the usual reading but is **[UNVERIFIED]** against their full text (section 9). Then (a) becomes `ω_e,b·λm·√2 = V_max`, so

$$\lambda_m = \frac{V_{\max}}{\sqrt{2}\,\omega_{e,b}}, \qquad I_{\max} = \frac{\tau_{\max}}{1.5\,p\,\lambda_m}, \qquad L = \frac{\lambda_m}{I_{\max}}$$

### 4.8 IPM maximum torque per ampere (for Slice 23)

**[DERIVED]** Maximising 4.3 at fixed `‖i‖ = I` gives the MTPA d-current

$$i_d = \frac{\lambda_m - \sqrt{\lambda_m^2 + 8(L_q - L_d)^2 I^2}}{4(L_q - L_d)}$$

which tends to `0` as `Lq → Ld` (SPM).

### 4.9 Commanded envelope

**[RECOMMENDATION]** The torque the model delivers at full throttle is

$$\tau_{\text{cmd}}(\omega_m) = \min\left(\tau_{\text{lim}},\ \frac{P_{\text{lim}}}{\omega_m},\ \tau_{\text{cap}}(\omega_m)\right)$$

with `τ_lim = 400 N·m`, `P_lim = P_base = 188.5 kW` (a battery/inverter power limit), and `τ_cap` the electrical capability from the current and voltage limits. When `τ_cap` is never the binding term with field weakening on, the torque–speed curve stays exactly the v1 curve while currents and voltages become physically consistent.

## 5. Variable definitions, SI units and sign conventions

| Symbol | Meaning | Unit | Sign convention |
| --- | --- | --- | --- |
| `p` | Pole pairs | 1 | Positive integer |
| `θ_m`, `ω_m` | Mechanical rotor angle, speed | rad, rad/s | Positive in the forward motoring direction |
| `θ_e`, `ω_e` | Electrical angle, speed, `= p·θ_m`, `p·ω_m` | rad, rad/s | As `θ_m` |
| `n` | Motor speed | rpm | `ω_m = 2π·n/60` |
| `λm` | Magnet flux linkage, phase peak | Wb = V·s | Positive along +d by definition of the d-axis |
| `Ld`, `Lq` | d- and q-axis synchronous inductance | H = V·s/A | Positive; `Lq ≥ Ld` for IPM |
| `Rs` | Stator phase resistance | Ω | Positive |
| `i_d`, `i_q` | dq stator currents, amplitude-invariant | A (phase peak) | `i_d < 0` weakens the magnet flux; `i_q > 0` motoring |
| `v_d`, `v_q` | dq stator voltages, amplitude-invariant | V (phase peak) | Motor (load) convention: positive power flows into the machine |
| `ψ_d`, `ψ_q` | dq stator flux linkages | Wb | `ψ_d = λm + Ld·i_d`, `ψ_q = Lq·i_q` |
| `γ` | Current angle from +d towards +q | rad | `π/2` = pure `i_q`; `> π/2` = field weakening (matches v1 `pmsm.ts`) |
| `E_0` | Open-circuit Back-EMF `ω_e·λm` | V (phase peak) | Line-line peak is `√3·E_0` |
| `V_dc` | DC bus voltage | V | Positive |
| `V_max` | Linear-range voltage limit `V_dc/√3` | V (phase peak) | — |
| `I_max` | Peak phase current limit | A (phase peak) | — |
| `I_ch` | Characteristic current `λm/Ld` | A | — |
| `τ` | Electromagnetic (shaft) torque | N·m | Positive motoring |
| `P_in`, `P_cu`, `P_mech` | Electrical input, copper loss, mechanical power | W | `P_in − P_cu = P_mech` |
| `τ_lim`, `P_lim` | Torque and power limits of the commanded envelope | N·m, W | Positive |

**Phase-voltage convention [RECOMMENDATION]:** every voltage in a v2 model and readout is a *phase-to-neutral peak*, compared against `V_dc/√3`. Where a line-line value is shown it is labelled as such and equals `√3` times the phase value.

## 6. Assumptions and operating limits

1. **[APPROX]** Linear magnetics: `λm`, `Ld`, `Lq` constant. Real traction machines saturate, so `Lq` in particular falls at high current; valid as a teaching model, not for loss or efficiency maps.
2. **[APPROX]** Steady state in the rotor frame (`di_d/dt = di_q/dt = 0`); current-controller dynamics are ignored. Valid because the electrical time constant (`L/Rs = 0.45 mH / 10 mΩ = 45 ms` for the recommended set) is not represented in the 60 Hz UI anyway; the readouts are operating points.
3. **[APPROX]** No iron loss, no mechanical loss, no magnet temperature dependence of `λm`, no inverter losses or dead-time; the `0.95` drivetrain efficiency in `drivetrain.ts` stays a separate lumped factor.
4. **[APPROX]** Linear-range SVPWM only (`V_max = V_dc/√3`); overmodulation, which production drives use to gain a few per cent of voltage, is excluded.
5. **[APPROX]** `V_dc` constant at `800 V` (no battery sag with current or state of charge).
6. **[UNVERIFIED]** `Rs = 10 mΩ` is an assumed order of magnitude for a hairpin-wound traction stator; no source was found (see Unavailable evidence). Its effect is quantified in section 11.
7. **[UNVERIFIED]** `I_max = 385 A` is treated as a short-term peak; no continuous rating or thermal limit is modelled.
8. **[RECOMMENDATION]** Operating range: `0 ≤ n ≤ 18,000 rpm`, motoring quadrant for the envelope; the dq equations hold unchanged for regeneration (`i_q < 0`) and reverse (`ω_e < 0`), but this report checks only motoring.

### Dimensional check of every equation

| Equation | Left side | Right side, term by term | Consistent |
| --- | --- | --- | --- |
| `ω_e = p·ω_m` | rad/s | 1 · rad/s | Yes |
| `ω_m = 2π·n/60` | rad/s | rad · (rev/min) / (s/min) | Yes |
| `v_d = Rs·i_d − ω_e·Lq·i_q` | V | Ω·A = V; (1/s)·(V·s/A)·A = V | Yes |
| `v_q = Rs·i_q + ω_e·Ld·i_d + ω_e·λm` | V | V; V; (1/s)·(V·s) = V | Yes |
| `ψ_d = λm + Ld·i_d`, `ψ_q = Lq·i_q` | Wb | Wb; (Wb/A)·A = Wb | Yes |
| `τ = 1.5·p·(λm·i_q + (Ld − Lq)·i_d·i_q)` | N·m | Wb·A = V·s·A = J = N·m (per radian); H·A² = Wb·A | Yes |
| `P_in = 1.5·(v_d·i_d + v_q·i_q)` | W | V·A = W | Yes |
| `P_cu = 1.5·Rs·(i_d² + i_q²)` | W | Ω·A² = W | Yes |
| `P_mech = τ·ω_m` | W | N·m·(rad/s) = W | Yes |
| `V_max = V_dc/√3` | V | V | Yes |
| `E_0 = ω_e·λm`; line-line `√3·E_0` | V | (1/s)·(V·s) = V | Yes |
| `ω_e,corner = V_max / √(λm² + (L·i_q)²)` | 1/s | V / Wb = V/(V·s) = 1/s | Yes |
| FW `i_d = ((V/ω_e)² − λm² − L²I²)/(2·λm·L)` | A | Wb² / (Wb·H) = Wb/H = A | Yes |
| Commanded `i_d = (√((V/ω_e)² − (L·i_q)²) − λm)/L` | A | Wb / H = A | Yes |
| `I_ch = λm/L` | A | Wb/H = A | Yes |
| `ω_e,max = V_max/(λm − L·I_max)` | 1/s | V / Wb = 1/s | Yes |
| Design `λm = V_max/(√2·ω_e,b)` | Wb | V/(1/s) = V·s | Yes |
| MTPA `i_d = (λm − √(λm² + 8ΔL²I²))/(4ΔL)` | A | Wb/H = A; inside the root Wb² and H²·A² = Wb² | Yes |
| `τ_cmd = min(τ_lim, P_lim/ω_m, τ_cap)` | N·m | N·m; W/(rad/s) = N·m; N·m | Yes |
| v1 `I_q = (τ/400)/ratio · 600` | A | 1 · 1 · A | Dimensionally yes; physically wrong (section 8) |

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
