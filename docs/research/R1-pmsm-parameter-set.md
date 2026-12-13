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

- **[RECOMMENDATION]** Recommended parameter set **S1** (surface PMSM, the teaching default for a future opt-in "Motor v2"): `p = 4`, `λm = 0.1733 Wb`, `Ld = Lq = 0.450 mH`, `Rs = 10 mΩ`, `I_max = 385 A` peak, `V_dc = 800 V`, voltage limit `V_max = V_dc/√3 = 461.9 V` *phase peak* (amplitude-invariant dq, linear SVPWM), plus a `400 N·m` torque limit and a `188.5 kW` power limit. An IPM variant **I1** (`λm = 0.13592 Wb`, `Ld = 0.360 mH`, `Lq = 0.720 mH`, `I_max = 377.6 A`) is kept for Slice 23 (MTPA).
- **[DERIVED]** From that one set, with the two corner definitions of section 4.6: corner (`i_d = 0`) `4,501.6 rpm` at `Rs = 0` and `4,475.0 rpm` at `Rs = 10 mΩ`; corner (FW, end of `τ_lim`) `4,592.9 rpm` at `Rs = 0` and `4,565.3 rpm` at `Rs = 10 mΩ`. Capability `264.8 N·m` (`Rs = 0`) / `263.0 N·m` (`Rs = 10 mΩ`) at `9,000 rpm` and `139.3 N·m` (`Rs = 0`) / `138.2 N·m` (`Rs = 10 mΩ`) at `18,000 rpm`, so the commanded curve `min(400, P_base/ω, capability)` reproduces v1's torque curve exactly with field weakening on, while current stays inside `385 A` and voltage inside `461.9 V`. Open-circuit Back-EMF at `4,500 rpm` is `326.7 V` phase peak (`565.8 V` line-line; independent of `Rs`); at `18,000 rpm` the commanded point is `i_d = −289.9 A`, `i_q = 96.2 A` (`Rs = 10 mΩ`; `−288.8 A`, `96.2 A` at `Rs = 0`).
- **[DERIVED]** With field weakening off (`i_d = 0`) torque does not fall off a cliff at `4,500 rpm`: it fades from the `i_d = 0` corner (`4,501.6 rpm` at `Rs = 0`, `4,475.0 rpm` at `Rs = 10 mΩ`) to zero at `6,362.7 rpm` (any `Rs`; `232.9 N·m` at `5,500 rpm`, `Rs = 0`). **[APPROX]** Above `6,362.7 rpm` the line-line open-circuit EMF `√3·E_0` exceeds `V_dc`, so a drive that simply stops switching becomes an uncontrolled generator whose freewheel diodes conduct and brake the rotor; the `0 N·m` there is valid only if v2 states that this regime is not modelled (section 7.5).
- **[DERIVED]** Audit findings F10, F11 and F12 are confirmed by independent re-derivation (section 8). F10 is refined: a `0.245 Wb` machine whose Back-EMF *is* `800 V` line-line at base speed cannot field-weaken past about `4,578 rpm`.
- **[DERIVED]** The power balance `1.5(v_d·i_d + v_q·i_q) − 1.5·Rs·(i_d² + i_q²) = τ·ω_m` closes to `1e-6` relative at seven operating points; the experiment passes 90/90 checks.
- **Evidence limits:** all six literature sources were confirmed at the bibliographic/abstract level only; no manufacturer dq parameters for an 800 V passenger-car machine were found, so S1 is self-consistent but not validated against a real motor.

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

**[LAW]** Each stator winding obeys Faraday's law plus Ohm's law; written in the rotor frame this gives the dq voltage equations.

**[APPROX]** Linear magnetics (constant `Ld`, `Lq`, `λm`; no saturation, no cross-coupling, no iron loss) and steady state (`di/dt = 0` in the rotor frame) reduce them to:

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

This identity is the strongest single consistency test for a dq model: torque, voltage, current and power computed from one parameter set must close it to rounding error. The experiment checks it at seven operating points to `1e-6` relative.

### 4.5 Operating limits

- **Current circle [APPROX]:** `i_d² + i_q² ≤ I_max²` (peak phase current, set by inverter switch rating and winding heating; short-term peak, no thermal model).
- **Voltage limit [DERIVED]:** the six active inverter switching states map, under the amplitude-invariant Clarke transform, to six vectors of length `2·V_dc/3` forming a hexagon. The largest circle a rotating voltage vector can follow without leaving the hexagon (the linear SVPWM range) is the inscribed circle, radius `(2V_dc/3)·cos 30° = V_dc/√3`. Hence `‖v_dq‖ ≤ V_max = V_dc/√3 = 461.9 V` phase peak, which is a line-line peak of exactly `V_dc = 800 V`.
- **For comparison [DERIVED]:** sine-triangle PWM without third-harmonic injection is limited to `V_dc/2 = 400 V` phase peak; six-step (full overmodulation) gives a fundamental of `2V_dc/π = 509.3 V` phase peak. The experiment reproduces all three numbers from the switching states.

### 4.6 Surface PMSM (`Ld = Lq = L`) closed forms, `Rs = 0`

**Two corner speeds [DERIVED].** This report uses two definitions and always names which one it means:

- **Corner (`i_d = 0`):** the highest speed at which the `400 N·m` current `i_q = τ_lim/(1.5·p·λm)` with `i_d = 0` still fits the voltage limit. It is also where the field-weakening-off fade begins. S1: `4,501.6 rpm` at `Rs = 0`, `4,475.0 rpm` at `Rs = 10 mΩ`.
- **Corner (FW, end of `τ_lim`):** the highest speed at which `400 N·m` is reachable at all with field weakening allowed, i.e. inside both the current and the voltage limit. Because S1's current limit gives `400.3 N·m`, a small negative `i_d` (`−15.46 A` at `Rs = 0`) still fits on the current circle and holds `400 N·m` a little longer. S1: `4,592.9 rpm` at `Rs = 0`, `4,565.3 rpm` at `Rs = 10 mΩ`.

Both lie within `2.1 %` of `4,500 rpm`; at `Rs = 10 mΩ` both are about `27 rpm` lower.

- **Corner speed with `i_d = 0` [DERIVED]:** the voltage limit is reached when `ω_e·√(λm² + (L·i_q)²) = V_max`, so

  $$\omega_{e,\text{corner}} = \frac{V_{\max}}{\sqrt{\lambda_m^2 + (L\, i_q)^2}}$$

- **Both limits active (field weakening at full current) [DERIVED]:** intersecting `i_d² + i_q² = I_max²` with `(λm + L·i_d)² + (L·i_q)² = (V_max/ω_e)²`:

  $$i_d = \frac{(V_{\max}/\omega_e)^2 - \lambda_m^2 - L^2 I_{\max}^2}{2\,\lambda_m L}, \qquad i_q = \sqrt{I_{\max}^2 - i_d^2}$$

- **Minimum-current point for a commanded torque above the corner [DERIVED]:** `i_q = τ/(1.5·p·λm)` and the least-negative `i_d` that meets the voltage limit:

  $$i_d = \frac{\sqrt{(V_{\max}/\omega_e)^2 - (L\, i_q)^2} - \lambda_m}{L}$$

- **Field weakening off, `i_d = 0` [DERIVED]:** above the corner (`i_d = 0`) the largest feasible `i_q` is `√((V_max/ω_e)² − λm²)/L`, so torque fades smoothly and reaches zero where `ω_e·λm = V_max`. With `Rs > 0` the zero-torque speed is unchanged because `Rs·i_q → 0` there.
- **Above that speed, field weakening off [APPROX]:** no current vector with `i_d = 0` meets the voltage limit, so the controller can only stop switching. At that speed `√3·E_0 = V_dc` (experiment section J), so beyond it the line-line open-circuit EMF exceeds the bus and the freewheel diodes conduct: the machine runs as an uncontrolled generator and brakes the rotor. Writing `0 N·m` there is an idealisation of the same kind as v1's cliff; its braking torque and current are **not modelled** in this report.
- **Characteristic current [DERIVED]:** `I_ch = λm/L` is the centre of the voltage circle on the `−i_d` axis. If `I_ch ≤ I_max` the drive can produce torque at any speed; otherwise torque reaches zero at `ω_e,max = V_max/(λm − L·I_max)`. With S1's rounded values `I_ch = 385.11 A` is `0.11 A` above `I_max`, so S1's range is finite but effectively unbounded (`≈ 2.2·10⁷ rpm` at `Rs = 0`, experiment section J).

### 4.7 Design rule used for the recommended set

**[DERIVED]** Require (a) the corner, with `i_d = 0` and `i_q = I_max`, at `ω_e,b = p·ω(4,500 rpm)`, and (b) `I_ch = I_max` (that is, `L·I_max = λm`), which puts the voltage-circle centre on the current circle and so gives torque at every speed (4.6; with rounded values, an effectively unbounded range). Soong and Miller's abstract describes "optimal" field-weakening performance as an infinite constant-power speed range; that it corresponds to exactly `I_ch = I_max` is the usual reading but is **[UNVERIFIED]** against their full text (section 9). Then (a) becomes `ω_e,b·λm·√2 = V_max`, so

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
2. **[APPROX]** Steady state in the rotor frame (`di_d/dt = di_q/dt = 0`); current-controller dynamics are ignored. Valid for the readouts because they are operating points, not transients. For reference, the open-loop electrical time constant of the recommended set is `L/Rs = 0.45 mH / 10 mΩ = 45 ms`; how fast a closed-loop current controller settles is not modelled.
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

All hand calculations use `Rs = 0` unless stated; the experiment repeats each one and also solves the `Rs = 10 mΩ` case numerically. Numbers are rounded for display only.

### 7.1 Re-deriving audit finding F10

1. v1 implies `400 N·m` at `i_q = 600 A` with `p = 4`. From `τ = 1.5·p·λm·i_q`: `λm = 400 / (1.5 · 4 · 600) = 0.1111 Wb`. **[DERIVED]**
2. At `4,500 rpm`: `ω_m = 2π · 4,500 / 60 = 471.24 rad/s`, `ω_e = 4 · 471.24 = 1,884.96 rad/s`.
3. Open-circuit Back-EMF `E_0 = ω_e·λm = 1,884.96 · 0.1111 = 209.4 V` phase peak, `√3 · 209.4 = 362.8 V` line-line peak. Not `800 V`. **[DERIVED]**
4. For `E_0` to be `800 V` line-line peak (`461.9 V` phase peak) at `4,500 rpm`: `λm = 461.9 / 1,884.96 = 0.2450 Wb`, and then `400 N·m` needs `i_q = 400 / (6 · 0.2450) = 272.1 A`. **[DERIVED]**

F10's numbers reproduce exactly (experiment section A). Section 11 adds what F10 did not say: the `0.2450 Wb` machine only meets the corner if its inductance is almost zero (`0.015 mH`), and it then cannot field-weaken past about `4,578 rpm`. "Back-EMF equals the bus at base speed" is therefore not a usable design target; the target is "terminal voltage reaches `V_max` at the corner".

### 7.2 Designing the recommended set S1 (design rule 4.7)

1. `V_max = 800 / √3 = 461.88 V` phase peak.
2. `λm = V_max / (√2 · ω_e,b) = 461.88 / (1.41421 · 1,884.96) = 0.17327 Wb`, rounded to `0.1733 Wb`.
3. `I_max = 400 / (1.5 · 4 · 0.1733) = 384.69 A`, rounded up to `385 A`.
4. `L = λm / I_max = 0.1733 / 385 = 0.4501 mH`, rounded to `0.450 mH`. Then `I_ch = 0.1733 / 0.000450 = 385.1 A ≈ I_max`.
5. Current-limited torque `1.5 · 4 · 0.1733 · 385 = 400.3 N·m`; the `400 N·m` torque limit binds by `0.08 %`.

### 7.3 Corner speed

1. `i_q` for `400 N·m`: `400 / (6 · 0.1733) = 384.69 A`; `L·i_q = 0.000450 · 384.69 = 0.17311 Wb`.
2. `‖ψ‖ = √(0.1733² + 0.17311²) = √(0.030033 + 0.029968) = 0.24495 Wb`.
3. `ω_e = 461.88 / 0.24495 = 1,885.6 rad/s` → `ω_m = 471.40 rad/s` → corner (`i_d = 0`, `Rs = 0`) **`4,501.6 rpm`** **[DERIVED]**.
4. Corner (FW, end of `τ_lim`), `Rs = 0`: on the current circle `i_d = −√(385² − 384.69²) = −15.46 A`; `ψ_d = 0.1733 − 0.000450 · 15.46 = 0.16634 Wb`; `‖ψ‖ = √(0.16634² + 0.17311²) = 0.24008 Wb`; `ω_e = 461.88 / 0.24008 = 1,923.9 rad/s` → **`4,592.9 rpm`** **[DERIVED]** (experiment section J, closed form and solver agree to `1e-6`).
5. With `Rs = 10 mΩ` (experiment, sections D and J): corner (`i_d = 0`) `4,475.0 rpm`, corner (FW) `4,565.3 rpm`. Compared like for like, resistance lowers each corner (by `26.6` and `27.7 rpm`); the gap between the two definitions comes from the `−i_d` that the `0.3 N·m` current margin allows, not from `Rs`.
6. Open-circuit Back-EMF at `4,500 rpm`: `E_0 = 1,884.96 · 0.1733 = 326.7 V` phase peak, `565.8 V` line-line peak. The remaining voltage up to `V_max` is the inductive drop `ω_e·L·i_q`, which is 90° away from `E_0`: `√(326.7² + 326.3²) ≈ 461.8 V`.

### 7.4 Torque at 9,000 rpm

1. `ω_e = 4 · 2π · 9,000 / 60 = 3,769.91 rad/s`; `V_max/ω_e = 0.122518 Wb`; squared `0.0150105`.
2. **Capability** (both limits active, 4.6): `i_d = (0.0150105 − 0.0300329 − 0.0300156) / (2 · 0.1733 · 0.000450) = −0.0450380 / 0.00015597 = −288.8 A`; `i_q = √(385² − 288.76²) = 254.6 A`; `τ_cap = 6 · 0.1733 · 254.6 = 264.8 N·m` (`249.5 kW`, `Rs = 0`). With `Rs = 10 mΩ`: `263.0 N·m`.
3. **Commanded** (power limit binds): `τ = 188,496 W / 942.48 rad/s = 200.0 N·m`. `i_q = 200 / 1.0398 = 192.34 A`; `(L·i_q)² = 0.0074918`; `√(0.0150105 − 0.0074918) = 0.086711`; `i_d = (0.086711 − 0.1733)/0.000450 = −192.4 A`; `‖i‖ = 272.1 A` (`Rs = 0`; with `Rs = 10 mΩ`: `i_d = −194.7 A`, `‖i‖ = 273.7 A`).
4. v1 shows `I_q = 600 A`, `I_d = −225 A`, `‖I_s‖ = 640.8 A` for the same `200 N·m`.

### 7.5 Field weakening off (`i_d = 0`): the fade instead of the cliff

1. Torque reaches zero where `ω_e·λm = V_max`: `ω_e = 461.88 / 0.1733 = 2,665.2 rad/s` → `ω_m = 666.30 rad/s` → **`6,362.7 rpm`** **[DERIVED]**, independent of `Rs`.
2. At `5,500 rpm`: `ω_e = 2,303.83 rad/s`; `V_max/ω_e = 0.200483`; `√(0.040194 − 0.030033) = 0.100800`; `i_q = 0.100800 / 0.000450 = 224.0 A`; `τ = 6 · 0.1733 · 224.0 = 232.9 N·m`.
3. With `Rs = 10 mΩ` the fade starts at `4,475 rpm` and passes `137.8 N·m` at `6,000 rpm` (envelope table below).
4. v1 instead returns `0 N·m` for every speed above `4,500 rpm`. The physical behaviour is a steep but continuous fade over about `1,860 rpm` (≈ 41 % above the corner (`i_d = 0`), `Rs = 0`). The cliff is an idealisation that holds only for a machine with `L = 0`.
5. **Above `6,362.7 rpm` [APPROX]:** `E_0 = 2,665.2 · 0.1733 = 461.9 V` phase peak, so `√3·E_0 = 800 V = V_dc` exactly there (experiment section J). Beyond it, a drive that stops switching sees a line-line EMF above the bus; the freewheel diodes conduct and the machine brakes as an uncontrolled generator. The report's `0 N·m` above `6,362.7 rpm` is therefore valid only as "not modelled", not as a physical result. Real drives avoid the regime by keeping `−i_d` on as a protective action whenever speed allows `E_0` to exceed the bus; whether v2 should model that is open (section 15).

### 7.6 At 18,000 rpm

1. `ω_e = 7,539.82 rad/s` (electrical frequency `1,200 Hz`).
2. `E_0 = 7,539.82 · 0.1733 = 1,306.7 V` phase peak, `2,263.2 V` line-line peak: if the inverter stopped switching here, the magnets would drive current back into the `800 V` bus through the freewheel diodes **[DERIVED]** (an uncontrolled-generator condition, a safety topic, not modelled). v1's corresponding ghost value is `3,200 V`.
3. Commanded `100 N·m`: `i_q = 96.2 A`, `i_d = −288.8 A`, `‖i‖ = 304.4 A`, `ψ_d/λm = 25.0 %` (`Rs = 0`); `i_d = −289.9 A`, `‖i‖ = 305.4 A`, `ψ_d/λm = 24.7 %` (`Rs = 10 mΩ`). Capability: `139.3 N·m` (`Rs = 0`), `138.2 N·m` (`Rs = 10 mΩ`), so field weakening reaches `18,000 rpm` with margin.

### 7.7 Power balance at one point

`S1` with `Rs = 10 mΩ` at its commanded operating point for `200 N·m` at `9,000 rpm` (experiment section J): `i_d = −194.71 A`, `i_q = 192.34 A`, `ω_e = 3,769.91 rad/s`.

- `v_d = 0.01 · (−194.71) − 3,769.91 · 0.00045 · 192.34 = −328.25 V`
- `v_q = 0.01 · 192.34 + 3,769.91 · 0.00045 · (−194.71) + 3,769.91 · 0.1733 = 324.94 V`
- `‖v‖ = √(328.25² + 324.94²) = 461.88 V = V_max`: the point sits exactly on the voltage limit, as a field-weakening point should.
- `P_in = 1.5 · (v_d·i_d + v_q·i_q) = 189,619.2 W`; `P_cu = 1.5 · 0.01 · (194.71² + 192.34²) = 1,123.6 W`
- `τ = 6 · 0.1733 · 192.34 = 200.0 N·m`; `τ·ω_m = 200.0 · 942.48 = 188,495.6 W = P_in − P_cu` **[DERIVED]**

### 7.8 IPM variant I1 (saliency `Lq/Ld = 2`), for Slice 23

Same rule (`λm = Ld·I_max`, MTPA corner at `4,500 rpm`): MTPA angle `120°` exactly (`i_d = −0.5·I`, `i_q = 0.866·I`); `λm = 0.13592 Wb`, `Ld = 0.360 mH`, `Lq = 0.720 mH`, `I_max = 377.6 A`. Capability `261.1 N·m` at `9,000 rpm` and `136.8 N·m` at `18,000 rpm` (`Rs = 0`); `259.3 N·m` and `135.7 N·m` with `Rs = 10 mΩ`. With `i_d = 0` the IPM gives only `307.9 N·m` at `I_max`, which is why "`i_d = 0` means no field weakening" is an SPM-only statement.

## 8. Current vs expected behaviour

Current = production code at `960fbb1` (full throttle). Expected = recommended set S1 with `Rs = 10 mΩ` and the commanded envelope (4.9), from the experiment. Relative difference is relative to the expected value.

| Case | Current (SHA) | Expected | Abs. diff | Rel. diff |
| --- | --- | --- | --- | --- |
| Torque, FW on, 3,000 / 9,000 / 18,000 rpm | 400 / 200 / 100 N·m | 400 / 200 / 100 N·m | 0 | 0 |
| Torque, FW off, 4,500 rpm | 400 N·m | 395.6 N·m | 4.4 N·m | 1.1 % |
| Torque, FW off, 6,000 rpm | 0 N·m | 137.8 N·m | 137.8 N·m | 100 % |
| FW-off zero-torque speed | 4,500 rpm (cliff) | 6,362.7 rpm (fade; above it not modelled, 7.5) | 1,862.7 rpm | 29.3 % |
| `I_q` at 4,500 rpm | 600 A | 384.7 A | 215.3 A | 56.0 % |
| `I_q` at 9,000 rpm | 600 A | 192.3 A | 407.7 A | 212 % |
| `I_d` at 9,000 rpm | −225.0 A | −194.7 A | 30.3 A | 15.6 % |
| `‖I_s‖` at 9,000 rpm | 640.8 A | 273.7 A | 367.1 A | 134 % |
| `I_q` at 18,000 rpm (F11) | 600 A | 96.2 A | 503.8 A | 524 % |
| `I_d` at 18,000 rpm | −337.5 A | −289.9 A | 47.6 A | 16.4 % |
| `‖I_s‖` at 18,000 rpm (F12) | 688.4 A | 305.4 A | 383.0 A | 125 % |
| Current scale for arrows | 750 A (`PMSM_MAX_CURRENT_A`) | 385 A (`I_max`) | 365 A | 94.8 % |
| Back-EMF at 4,500 rpm, read as line-line peak | 800 V | 565.8 V (`E_0`) | 234.2 V | 41.4 % |
| Open-circuit EMF at 18,000 rpm, line-line peak | 3,200 V ("unweakened") | 2,263.2 V | 936.8 V | 41.4 % |
| Held voltage in FW | 800 V labelled "Back-EMF" | `‖v‖ = 461.9 V` phase peak (800 V line-line), terminal voltage | 0 if read as line-line terminal voltage | — |
| Net flux at 18,000 rpm | 25 % | `ψ_d/λm` = 24.7 % (`Rs = 10 mΩ`; 25.0 % at `Rs = 0`) | 0.3 pt (entirely an `Rs` effect) | 1.2 % |

Dispositions:

- **F10: confirmed [DERIVED].** The v1 readouts imply `λm = 0.1111 Wb` (`209.4 V` phase, `362.8 V` line-line at `4,500 rpm`), not an `800 V` machine. Refinement: the "`800 V` at base speed" target is itself wrong for a real machine; the recommended set reaches the voltage limit at the corner with `E_0 = 565.8 V` line-line and the rest as inductive drop.
- **F11: confirmed [DERIVED].** v1 scales `I_q` by `1/ratio`, as if `τ ∝ ψ_net · I_q` (a DC-machine analogy). In a PMSM the magnet term is `1.5·p·λm·i_q` regardless of `i_d`, so falling torque means falling `i_q`: `150 A` for the F10 machine, `96.2 A` for S1 at `18,000 rpm`.
- **F12: confirmed with nuance [DERIVED].** v1 has a constant `PMSM_MAX_CURRENT_A = 750 A` used only to scale arrows; nothing enforces it, and the operating point leaves the `600 A` stall-current magnitude as soon as field weakening starts (`640.8 A` at `9,000 rpm`, `688.4 A` at `18,000 rpm`). S1 never exceeds `I_max = 385 A` (max `0.99926·I_max` on the experiment's 1,500 rpm grid, section D).
- **FW-off cliff: superseded by a fade [DERIVED].** See 7.5. Above the fade's end (`6,362.7 rpm`) the report's `0 N·m` is itself an idealisation (uncontrolled-generator braking not modelled), labelled **[APPROX]** in 7.5.

## 9. Supporting evidence and primary references

The equations in sections 4–7 are derived in this report and checked numerically by the experiment; none of their numbers is taken from the sources below. The sources are the standard references for the dq model, field weakening and PWM limits. **For every entry only the bibliographic record and, where stated, the abstract were seen, through web-search results summarising publisher or library catalogue pages (accessed 2026-12-13); no full text was read, and no page or section number is cited for that reason.**

1. R. Krishnan, *Permanent Magnet Synchronous and Brushless DC Motor Drives*, CRC Press, Boca Raton, ©2010, ISBN 978-0-8247-5384-9 (the identifier; a library catalogue URL given in an earlier draft could not be re-opened by the independent reviewer and was removed). Bibliographic record only (booksellers list 2009; the library record gives ©2010).
2. N. Mohan, *Advanced Electric Drives: Analysis, Control, and Modeling Using MATLAB/Simulink*, Wiley, 2014, ISBN 978-1-118-48548-4. Record: <https://de.mathworks.com/academia/books/advanced-electric-drives-analysis-control-and-modeling-using-matlab-simulink-mohan.html>. Bibliographic record only.
3. S. Morimoto, Y. Takeda, T. Hirasa, K. Taniguchi, "Expansion of operating limits for permanent magnet motor by current vector control considering inverter capacity," *IEEE Trans. Industry Applications*, vol. 26, no. 5, pp. 866–871, 1990, doi:10.1109/28.60058. Abstract only: current vector control that maximises torque within voltage and current constraints by adjusting `i_d` and `i_q` with speed. This is the constrained-maximum formulation the experiment's `capability()` solves numerically.
4. W. L. Soong, T. J. E. Miller, "Field-weakening performance of brushless synchronous AC motor drives," *IEE Proc. Electric Power Applications*, vol. 141, no. 6, pp. 331–340, Nov. 1994, doi:10.1049/ip-epa:19941470. Abstract only: the "optimal" field-weakening design has an infinite constant-power speed range but an inverter utilisation of about `0.7`; a high-saliency IPM is the most promising design for a wide range. **[DERIVED]** S1, designed for `I_ch = I_max`, has an effectively unbounded speed range (4.6) and a corner utilisation `P_base/(1.5·V_max·I_max) = 0.7067` (experiment section D), consistent with that abstract. This agreement is **not independent evidence**: for any SPM built by rule 4.7, `ψ_q = ψ_d` at the corner, so voltage leads current by `45°` and the utilisation is `cos 45° = 0.7071` by construction (experiment section J). The link between the rule and Soong and Miller stays **[UNVERIFIED]**.
5. T. M. Jahns, G. B. Kliman, T. W. Neumann, "Interior permanent-magnet synchronous motors for adjustable-speed drives," *IEEE Trans. Industry Applications*, vol. IA-22, no. 4, pp. 738–747, Jul./Aug. 1986, doi:10.1109/TIA.1986.4504786. Abstract only: rotor saliency raises the q-axis inductance and adds a reluctance-torque term; current-vector torque control and current-regulator saturation at high speed. Supports the form of the torque equation 4.3 and the IPM alternative.
6. D. G. Holmes, T. A. Lipo, *Pulse Width Modulation for Power Converters: Principles and Practice*, Wiley-IEEE Press, 2003, ISBN 978-0-471-20814-3. Bibliographic record only. The three voltage limits in 4.5 (`V_dc/√3`, `V_dc/2`, `2V_dc/π`) are derived and checked in this report's experiment (section H), not quoted from the book.

### Unavailable evidence

- **Full texts of references 1–6.** Not read. Any statement here about their content beyond the abstract is marked **[UNVERIFIED]** (notably that Soong and Miller's optimum is exactly `I_ch = I_max`).
- **Manufacturer data for an 800 V-class passenger-car traction machine.** A search surfaced Porsche newsroom pages on the Taycan's permanently excited synchronous machine (hairpin stator, NdFeB rotor, 800 V); the host `newsroom.porsche.com` was not reachable from this session, and the search snippets contained no maximum speed, torque, current or dq parameters. No published `λm`, `Ld`, `Lq` or `Rs` for any 800 V passenger traction motor was found. S1 is therefore **not validated against a real machine**.
- **Heavy-duty 600–900 V traction motor datasheets** (Traktionssysteme Austria TMPW series, Parker GVM) appeared in search results; they belong to a different class (thousands of N·m, under 10,000 rpm) and were not opened or used.
- **Typical values of `Rs` and saliency ratio `Lq/Ld`** for traction machines: no source found; `Rs = 10 mΩ` and `Lq/Ld = 2` are **[UNVERIFIED]** assumptions whose effect is shown in section 11.

## 10. Alternative modelling approaches

| Option | What it is | For | Against |
| --- | --- | --- | --- |
| A. Keep v1, fix wording only | Relabel "Back-EMF" and the current scale | No physics change | F10–F12 stay; hand calculations from the readouts still fail |
| B. Patch v1 readouts with the F10 machine | `λm = 0.1111 Wb`, `i_q = τ/(1.5·p·λm)` | Small change; F11 fixed | Needs `600 A` and `L = 0.364 mH` for a `4,500 rpm` corner; `I_ch/I_max = 0.51`, inverter `415.7 kVA` against `188.5 kW` (experiment section G) |
| **C. S1, surface PMSM (recommended)** | Section 4.7 design rule | Closed forms for every number a learner needs; `i_d = 0` is MTPA; effectively unbounded speed range (`≈ 2.2·10⁷ rpm` with rounded values) | Soong and Miller's abstract names the high-saliency IPM, not the SPM, as most promising for a wide field-weakening range; no reluctance torque |
| D. I1, IPM `Lq/Ld = 2` | Same rule with saliency | Teaches MTPA and reluctance torque (Slice 23); closer to the v1 code comment "interior PMSM" | Corner and field-weakening points need a quadratic/quartic or a numerical solver; `i_d = 0` is no longer the natural "FW off" baseline |
| E. "Back-EMF = 800 V at base" | `λm = 0.2450 Wb` | Matches v1's glossary sentence | Needs `L ≈ 0.015 mH`; torque reaches zero at about `4,578 rpm` even with field weakening |
| F. Higher-flux SPM | e.g. `λm = 0.19 Wb`, `350.9 A`, `L = 0.441 mH` | Lower inverter rating (`243.1 kVA`); still `115.6 N·m` capability at `18,000 rpm` | Finite top speed (`31,266 rpm`) and smaller margin; less clean design rule |
| G. Saturation-aware flux maps | `ψ_d(i_d, i_q)`, `ψ_q(i_d, i_q)` look-up tables from FEA or tests | Realistic | No data source (section 9); far beyond the slice scope |
| H. Power-invariant transform | Factor `√(2/3)` instead of `2/3` | No `3/2` in power and torque | dq magnitude no longer equals phase peak; would make the `V_dc/√3` limit and the current circle less readable |

**SPM vs IPM for teaching [RECOMMENDATION]:** SPM first. Its torque depends only on `i_q`, its voltage limit is a circle, and every number in section 7 is a hand calculation, which matches the policy of one new math concept per slice. The cost is realism: an SPM has no reluctance torque and its MTPA is trivial. Because the Motor v2 equations carry `Ld` and `Lq` separately, the IPM is a parameter change (I1), not a model change, so Slice 23 can introduce saliency as its one new concept.

## 11. Uncertainty and sensitivity analysis

All numbers from the experiment, section G.

| Variation | Corner | Capability at 18,000 rpm | Effect on the commanded curve |
| --- | --- | --- | --- |
| S1, `Rs = 0` | 4,501.6 rpm (`i_d = 0`), 4,592.9 rpm (FW) | 139.3 N·m | None (v1 curve reproduced) |
| S1 nominal, `Rs = 10 mΩ` | 4,475.0 rpm (`i_d = 0`), 4,565.3 rpm (FW) | 138.2 N·m | None (v1 curve reproduced) |
| `Rs = 20 mΩ` | 4,537 rpm (FW) | 137.1 N·m | None |
| `V_max` reduced 5 % (control margin) | 4,336 rpm (FW) | 131.4 N·m | 400 N·m ends at 4,336 instead of 4,565 rpm; power-limited region unchanged |

Corners in this table: "(FW)" is the corner (FW, end of `τ_lim`) of section 4.6. SPM designs with the corner (`i_d = 0`) held at exactly `4,500 rpm` (`Rs = 0`, unrounded `L`, so the `0.1733 Wb` row differs slightly from S1: `139.2` vs `139.3 N·m`):

| `λm` (Wb) | `I` for 400 N·m (A) | `L` (mH) | `I_ch/I_max` | Max speed (rpm) | Capability at 18,000 rpm (N·m) | `1.5·V_max·I` (kVA) |
| --- | --- | --- | --- | --- | --- | --- |
| 0.1111 | 600.0 | 0.3640 | 0.509 | unbounded | 112.2 | 415.7 |
| 0.1500 | 444.4 | 0.4360 | 0.774 | unbounded | 126.5 | 307.9 |
| 0.1733 | 384.7 | 0.4503 | 1.000 | 16,192,926 (effectively unbounded) | 139.2 | 266.5 |
| 0.1900 | 350.9 | 0.4410 | 1.228 | 31,266 | 115.6 | 243.1 |
| 0.2100 | 317.5 | 0.3977 | 1.663 | 13,168 | 0.0 | 219.9 |
| 0.2300 | 289.9 | 0.2916 | 2.722 | 7,579 | 0.0 | 200.8 |
| 0.2450 | 272.1 | 0.0152 | 59.104 | 4,578 | 0.0 | 188.5 |

Reading: **[DERIVED]** among the sampled designs, those with `λm` from `0.1111` to `0.19 Wb` deliver at least `100 N·m` at `18,000 rpm`, those from `0.21 Wb` up do not; S1 has the highest `18,000 rpm` capability of the sample and the design rule needs no tuning. The boundaries between samples were not searched. Not quantified: magnet temperature (a hot magnet lowers `λm`, raising the current for `400 N·m` above `I_max`), saturation (lower `Lq` at high current), iron loss, and battery voltage sag. All four would shift the corner and the field-weakening currents; none would restore the v1 readouts.

## 12. Recommended engineering decision

**[RECOMMENDATION]**

1. **Default stays bit-identical.** v1 (`getEvFullLoadTorque`, `getEvElectromagnetics`, `getPmsmOperatingPoint`) is not changed. Characterisation tests pin its current outputs.
2. **Add an opt-in "Motor v2"** in `src/physics/` behind an explicit model selection (for example a `motorModel: 'v1' | 'v2'` control, default `'v1'`). No plugin framework. v2 implements the steady-state salient dq model of section 4 with S1 as its default parameters and I1 as a named variant. Torque, voltage, current and power all come from that one parameter set.
3. **Commanded envelope** `min(400 N·m, 188.5 kW/ω_m, capability)`. With field weakening on, Module 1 sees exactly the v1 torque curve; with it off, the `i_d = 0` fade (to `6,362.7 rpm`) replaces the cliff. **[APPROX]** Above `6,362.7 rpm` with field weakening off, v2 reports `0 N·m` and must label the regime as not modelled (uncontrolled-generator braking, 7.5) rather than present it as physics.
4. **Operating-point rule:** minimum current for the commanded torque inside the current circle and the voltage limit (for S1: `i_d = 0` while the voltage allows, else the least-negative `i_d` of 4.6). Field weakening off forces `i_d = 0`.
5. **Voltage convention:** all v2 voltages are phase-to-neutral peaks against `V_dc/√3`; any line-line value is labelled.
6. **Module 3 display mapping under v2:**

| v1 readout | v1 source | v2 quantity | Unit and label |
| --- | --- | --- | --- |
| `I_q quadrature` | `(τ/400)/ratio·600` | `i_q` of the operating point | A, phase peak |
| `I_d field-weakening` | `−450·(1 − ratio)` | `i_d` of the operating point | A, phase peak |
| `‖I_s‖ · angle` | `hypot`, `atan2` | same, drawn inside a current circle of radius `I_max = 385 A` | A, degrees |
| Arrow scale | `PMSM_MAX_CURRENT_A = 750 A` | `I_max` | — |
| `Net flux` | `4,500/rpm` | `ψ_d/λm = (λm + Ld·i_d)/λm` | % |
| `Back-EMF` bar | `800·rpm/4,500`, pinned at 800 in FW | split into **open-circuit EMF** `E_0 = ω_e·λm` and **terminal voltage** `‖v‖` | V phase peak, against `V_max = 461.9 V` |
| Ghost "unweakened" bar | `800·rpm/4,500` | `E_0` (honest: keeps rising, `1,306.7 V` phase peak at `18,000 rpm`) | V phase peak |
| `Voltage headroom` | `800 − backEmfV` | `V_max − ‖v‖` | V |
| "Current blocked" banner | any speed above 4,500 rpm with FW off | `E_0 ≥ V_max` with FW off, i.e. above `6,362.7 rpm`; **[APPROX]** text says the line-line EMF now exceeds the bus, so a real drive would brake through its diodes or force `−i_d` back on, and that v2 does not model this | — |
| `Shaft torque`, `Mech. power` | v1 envelope | `τ_cmd`, `τ_cmd·ω_m` (identical to v1 with FW on) | N·m, kW |
| (new, optional) | — | copper loss `1.5·Rs·‖i‖²`, electrical input power | kW |

**Wording follow-up (docs PR, not this report).** the GLOSSARY "Back-EMF" and "Field Weakening" entries and the CLAUDE.md "Domain Physics Rules" say Back-EMF *reaches* and is *held under* `800 V`; under v2 the accurate statement is that the *terminal* voltage reaches `V_dc/√3` phase peak (`800 V` line-line) at the corner while the open-circuit Back-EMF keeps rising. The code comment "interior PMSM" in `powertrains.ts` should either be dropped for v1 or match the selected v2 variant.

## 13. Proposed verification and validation tests

For the Motor v2 `feat(physics)` PR (Vitest, pure TypeScript):

1. **Power balance identity:** `P_in − P_cu = τ·ω_m` to `1e-9` relative at a grid of `(n, i_d, i_q)`, motoring and generating. Justification: exact algebraic identity, only floating-point rounding remains.
2. **Analytic reference cases, `Rs = 0`:** corner (`i_d = 0`) `4,501.6 rpm ± 0.1`; corner (FW, end of `τ_lim`) `4,592.9 rpm ± 0.1`; FW-off zero-torque speed `6,362.71 rpm ± 0.01`; capability at `9,000 rpm` `264.777 N·m ± 0.001`; commanded `200 N·m` at `9,000 rpm` gives `i_d = −192.420 A ± 0.001`.
3. **Invariants over `0…18,000 rpm` and throttle `0…1`:** `‖i‖ ≤ I_max(1 + 1e-9)`, `‖v‖ ≤ V_max(1 + 1e-9)`, `τ_cmd ≤ min(400, P_lim/ω_m)`, torque continuous in speed.
4. **F11 regression:** for S1, torque is independent of `i_d` at fixed `i_q`; at `18,000 rpm` `i_q = 96.2 A ± 0.1`.
5. **F12 regression:** `‖i‖ ≤ 385 A` everywhere on the envelope.
6. **Backward compatibility:** v1 outputs bit-identical to the characterisation snapshot when `motorModel = 'v1'`.
7. **Boundaries and invalid input:** `0 rpm`, negative rpm (symmetry), `NaN`/`Infinity` → finite safe values, throttle clamps.
8. **Determinism:** repeated calls return identical values; no hidden state.
9. **IPM variant:** I1 MTPA angle `120°` at `I_max`, capability `400 N·m` at `4,500 rpm` to `1e-4` relative.
10. **Validation against a real machine:** not possible yet (section 9); revisit if published dq data are found.

## 14. Implications for educational slices

- **Slice 21 (Clarke/Park):** teach the amplitude-invariant `2/3` scaling with S1 numbers (`385 A` phase peak = `‖i_dq‖ = 385 A`) and why every power expression then carries `3/2`. Prediction exercise: what changes under the power-invariant transform. The switching-hexagon derivation of `V_dc/√3` (experiment section H) is a self-contained L3 deep dive.
- **Slice 22 (dq voltage equations):** S1 makes every step hand-calculable: corner (`i_d = 0`, `Rs = 0`) `4,501.6 rpm` from `‖ψ‖ = 0.24495 Wb`; the FW-off fade (`232.9 N·m` at `5,500 rpm`, `Rs = 0`; zero at `6,362.7 rpm`, followed by the uncontrolled-generator regime as a safety discussion) as the prediction exercise that replaces v1's cliff; field-weakening currents at `9,000 rpm`. "Spot the wrong implementation" exercise: v1's `I_q ∝ 1/flux ratio` (F11). Safety bridge: open-circuit EMF `2,263 V` line-line at `18,000 rpm`.
- **Slice 23 (MTPA):** with S1, MTPA is `i_d = 0`; the slice's one new concept is saliency. Switching to I1 gives MTPA at `120°` and shows that `i_d = 0` yields only `307.9 N·m` at `I_max` instead of `400 N·m`. The Morimoto et al. formulation (maximum torque within voltage and current limits) is the Phase 3 bridge.
- **All three:** the power-balance check is the shared numerical verification exercise; the experiment script is a ready reference solution for the labs.

## 15. Unresolved questions

1. Is a `188.5 kW` power limit (which hides the machine's higher field-weakening capability, `249.5 kW` at `9,000 rpm`) the right teaching choice, or should v2 expose the capability curve as the full-throttle torque? This changes Module 1 acceleration under v2.
2. Should the FW-off case for the IPM variant mean `i_d = 0` or "MTPA current, no extra `−i_d`"? Not computed in this report.
3. Are `Rs = 10 mΩ` and `Lq/Ld = 2` representative? Needs a source with traction-machine dq data.
4. Should v2 add overmodulation (up to `2V_dc/π`) or keep the linear SVPWM limit as a hard ceiling?
5. With field weakening off above `6,362.7 rpm`, should v2 model the protective `−i_d` or the diode braking torque, or keep the labelled "not modelled" state?
6. How should Module 4 (phase inversion) and the regeneration quadrant use v2? Out of scope here.
7. Do Soong and Miller's full text and Morimoto et al.'s full text agree with the design rule and the constrained-maximum formulation as summarised here?

## Reproduction

- **Command:** `node docs/research/experiments/R1-pmsm-envelope.mjs` (exit code `0` when all checks pass, `1` on any FAIL)
- **Inputs, expected results, actual results, tolerances:** as printed by the experiment. Result at the investigated SHA: **90/90 checks PASS** (64 original plus 26 added in section J in response to the independent review). Tolerances are absolute for hand-rounded values (half a unit of the last printed digit or slightly more), `1e-6` relative for identities and solver-versus-closed-form comparisons, and `3 %` for "about `4,500 rpm`".
- **Software:** Node `v22.23.5`, TypeScript `7.0.2` (production comparison only), Linux `6.18`.
- **Production comparison:** `npx tsc src/physics/index.ts --ignoreConfig --outDir /tmp/r1prod --module commonjs --target es2022`, then `node -e` calling `getPmsmOperatingPoint(rpm, 1, true)` from `/tmp/r1prod/index.js`. Output: `4500 → τ 400, I_q 600, I_d 0, ‖I_s‖ 600, backEmf 800`; `9000 → 200, 600, −225, 640.800, 800 (unweakened 1600)`; `18000 → 100, 600, −337.5, 688.408, 800 (unweakened 3200)`; `PMSM_MAX_CURRENT_A 750`; FW off at `4501 rpm → 0 N·m, voltage-limited`. These match the re-typed v1 formulas in experiment section B.

Envelope printed by the experiment (S1, `Rs = 10 mΩ`):

```text
  Envelope (full throttle). cap = electrical capability; cmd = min(400, P_base/w, cap); v1 = current code.
   rpm   | v1 FW | cmd FW | cap FW | v1 off | cmd off(i_d=0) |  i_d(cmd FW) i_q(cmd FW) |I_s|  |  |v|/Vmax | P_cmd kW
       0 | 400.0 |  400.0 |  400.3 |  400.0 |          400.0 |        0.0     384.7  384.7 |    0.0083 | 0.0
    1500 | 400.0 |  400.0 |  400.3 |  400.0 |          400.0 |        0.0     384.7  384.7 |    0.3392 | 62.8
    3000 | 400.0 |  400.0 |  400.3 |  400.0 |          400.0 |        0.0     384.7  384.7 |    0.6724 | 125.7
    4500 | 400.0 |  400.0 |  400.3 |  400.0 |          395.6 |       -4.3     384.7  384.7 |    1.0000 | 188.5
    6000 | 300.0 |  300.0 |  358.4 |    0.0 |          137.8 |      -99.5     288.5  305.2 |    1.0000 | 188.5
    7500 | 240.0 |  240.0 |  305.8 |    0.0 |            0.0 |     -156.6     230.8  278.9 |    1.0000 | 188.5
    9000 | 200.0 |  200.0 |  263.0 |    0.0 |            0.0 |     -194.7     192.3  273.7 |    1.0000 | 188.5
   10500 | 171.4 |  171.4 |  229.6 |    0.0 |            0.0 |     -221.9     164.9  276.4 |    1.0000 | 188.5
   12000 | 150.0 |  150.0 |  203.2 |    0.0 |            0.0 |     -242.3     144.3  282.0 |    1.0000 | 188.5
   13500 | 133.3 |  133.3 |  182.0 |    0.0 |            0.0 |     -258.2     128.2  288.3 |    1.0000 | 188.5
   15000 | 120.0 |  120.0 |  164.7 |    0.0 |            0.0 |     -270.9     115.4  294.4 |    1.0000 | 188.5
   16500 | 109.1 |  109.1 |  150.3 |    0.0 |            0.0 |     -281.3     104.9  300.2 |    1.0000 | 188.5
   18000 | 100.0 |  100.0 |  138.2 |    0.0 |            0.0 |     -289.9      96.2  305.4 |    1.0000 | 188.5
```

<details>
<summary>Full experiment output</summary>

```text

=== Inputs ===
  Node v22.23.5
  v1 targets: tau_limit = 400 N*m, base = 4500 rpm, max = 18000 rpm, P_base = 188.4956 kW, V_dc = 800 V, p = 4
  SVPWM linear-range phase-peak limit V_dc/sqrt(3) = 461.8802 V
  S1 (SPM, recommended): p=4, lambda_m=0.1733 Wb, Ld=0.45 mH, Lq=0.45 mH, Rs=0.01 ohm, I_max=385 A peak, V_dc=800 V

=== A. Re-derivation of audit finding F10 (v1 currents imply a different magnet flux) ===
  [PASS] lambda_m for 400 N*m at i_q = 600 A, p = 4 (tau = 1.5 p lambda i_q)
         inputs: tau=400, p=4, i_q=600
         expected: 0.111111  actual: 0.111111  tolerance: abs <= 0.00001
  [PASS] back-EMF phase peak at 4,500 rpm with that lambda_m (V)
         inputs: w_e=1884.9556 rad/s
         expected: 209.440000  actual: 209.439510  tolerance: abs <= 0.01
  [PASS] back-EMF line-line peak at 4,500 rpm (V) = sqrt(3) * phase peak
         inputs: 
         expected: 362.760000  actual: 362.759873  tolerance: abs <= 0.01
  [PASS] lambda_m whose open-circuit EMF is 800 V line-line peak at 4,500 rpm (Wb)
         inputs: E_ph = 800/sqrt(3)
         expected: 0.245030  actual: 0.245035  tolerance: abs <= 0.00001
  [PASS] i_q for 400 N*m with that lambda_m (A)
         inputs: 
         expected: 272.070000  actual: 272.069905  tolerance: abs <= 0.01

=== B. v1 readouts re-typed from src/physics/powertrains.ts (audit findings F11, F12) ===
  [PASS] v1 i_q at 18,000 rpm, full throttle, FW on (A)
         inputs: rpm=18000
         expected: 600.000000  actual: 600.000000  tolerance: abs <= 1e-9
  [PASS] v1 i_d at 18,000 rpm (A)
         inputs: 
         expected: -337.500000  actual: -337.500000  tolerance: abs <= 1e-9
  [PASS] v1 |I_s| at 18,000 rpm (A)
         inputs: 
         expected: 688.410000  actual: 688.408491  tolerance: abs <= 0.01
  [PASS] v1 |I_s| at 18,000 rpm exceeds the 600 A stall current (F12) -> excess (A)
         inputs: 
         expected: 88.410000  actual: 88.408491  tolerance: abs <= 0.01
  [PASS] v1 PMSM_MAX_CURRENT_A = hypot(600, 450) (A)
         inputs: 
         expected: 750.000000  actual: 750.000000  tolerance: abs <= 1e-9
  [PASS] consistent i_q for v1 torque 100 N*m at 18,000 rpm with lambda_m = 0.1111 Wb (F11)
         inputs: tau=100, SPM
         expected: 150.000000  actual: 150.000000  tolerance: abs <= 0.000001
  [PASS] v1 i_q at 9,000 rpm (A)
         inputs: 
         expected: 600.000000  actual: 600.000000  tolerance: abs <= 1e-9
  [PASS] v1 |I_s| at 9,000 rpm (A)
         inputs: 
         expected: 640.800000  actual: 640.800281  tolerance: abs <= 0.05
  [PASS] v1 unweakened back-EMF at 18,000 rpm (V)
         inputs: 
         expected: 3200.000000  actual: 3200.000000  tolerance: abs <= 1e-9

=== C. Recommended set S1: design equations (hand-calculation values, Rs = 0) ===
  [PASS] design lambda_m = (V_dc/sqrt3)/(sqrt2 * w_e,base) for I_ch = I_max (Wb)
         inputs: w_e,base=1884.9556
         expected: 0.173270  actual: 0.173266  tolerance: abs <= 0.00001
  [PASS] characteristic current lambda_m / L (A)
         inputs: 
         expected: 385.110000  actual: 385.111111  tolerance: abs <= 0.01
  [PASS] current-limited torque 1.5 p lambda_m I_max (N*m)
         inputs: 
         expected: 400.320000  actual: 400.323000  tolerance: abs <= 0.01
  [PASS] i_q for 400 N*m (A)
         inputs: 
         expected: 384.690000  actual: 384.689363  tolerance: abs <= 0.01
  [PASS] corner speed, i_d = 0, Rs = 0 (rpm)
         inputs: 
         expected: 4501.600000  actual: 4501.580230  tolerance: abs <= 0.5
  [PASS] open-circuit EMF at 4,500 rpm, phase peak (V)
         inputs: 
         expected: 326.670000  actual: 326.662804  tolerance: abs <= 0.01
  [PASS] open-circuit EMF at 4,500 rpm, line-line peak (V)
         inputs: 
         expected: 565.800000  actual: 565.796574  tolerance: abs <= 0.01
  [PASS] open-circuit EMF at 18,000 rpm, line-line peak (V)
         inputs: 
         expected: 2263.200000  actual: 2263.186295  tolerance: abs <= 0.1
  [PASS] FW off, i_d = 0: zero-torque speed V/(p lambda) (rpm)
         inputs: 
         expected: 6362.800000  actual: 6362.710853  tolerance: abs <= 0.5
  [PASS] FW off, i_d = 0: torque at 5,500 rpm (N*m)
         inputs: 
         expected: 233.000000  actual: 232.915170  tolerance: abs <= 0.5
  [PASS] FW on: i_d at 9,000 rpm on both limits (A)
         inputs: 
         expected: -288.800000  actual: -288.760061  tolerance: abs <= 0.2
  [PASS] FW on: capability torque at 9,000 rpm (N*m)
         inputs: 
         expected: 264.600000  actual: 264.776912  tolerance: abs <= 0.3
  [PASS] numerical optimiser agrees with the closed form at 9,000 rpm (N*m)
         inputs: grid+golden over gamma
         expected: 264.776912  actual: 264.776912  tolerance: rel <= 0.000001
  [PASS] commanded 200 N*m at 9,000 rpm: i_q (A)
         inputs: 
         expected: 192.400000  actual: 192.344682  tolerance: abs <= 0.1
  [PASS] commanded 200 N*m at 9,000 rpm: i_d closed form vs solver (A)
         inputs: 
         expected: -192.420491  actual: -192.420491  tolerance: abs <= 0.001
  [PASS] commanded 200 N*m at 9,000 rpm: i_d (A)
         inputs: 
         expected: -192.500000  actual: -192.420491  tolerance: abs <= 0.2
  [PASS] commanded 200 N*m at 9,000 rpm: |I_s| (A)
         inputs: 
         expected: 272.100000  actual: 272.070068  tolerance: abs <= 0.2
  [PASS] commanded 100 N*m at 18,000 rpm: i_q (A)
         inputs: 
         expected: 96.200000  actual: 96.172341  tolerance: abs <= 0.1
  [PASS] commanded 100 N*m at 18,000 rpm: i_d (A)
         inputs: 
         expected: -288.800000  actual: -288.765801  tolerance: abs <= 0.3
  [PASS] commanded 100 N*m at 18,000 rpm: |I_s| (A)
         inputs: 
         expected: 304.400000  actual: 304.359667  tolerance: abs <= 0.3

=== D. Recommended set S1 with Rs = 10 mOhm: corner speeds and envelope ===
  corner (400 N*m no longer reachable), FW on : 4565.3 rpm
  corner, FW off (i_d = 0)                    : 4475.0 rpm
  FW off torque reaches 0 N*m at              : 6362.7 rpm
  [PASS] corner speed with FW, Rs = 10 mOhm, within 3 % of 4,500 rpm
         inputs: 
         expected: 4500.000000  actual: 4565.252812  tolerance: rel <= 0.03
  [PASS] corner speed with i_d = 0, Rs = 10 mOhm, within 3 % of 4,500 rpm
         inputs: 
         expected: 4500.000000  actual: 4474.976440  tolerance: rel <= 0.03
  [PASS] FW-off zero-torque speed is independent of Rs (rpm)
         inputs: i_q -> 0 so Rs*i_q -> 0
         expected: 6362.800000  actual: 6362.710853  tolerance: abs <= 0.5

  Envelope (full throttle). cap = electrical capability; cmd = min(400, P_base/w, cap); v1 = current code.
   rpm   | v1 FW | cmd FW | cap FW | v1 off | cmd off(i_d=0) |  i_d(cmd FW) i_q(cmd FW) |I_s|  |  |v|/Vmax | P_cmd kW
       0 | 400.0 |  400.0 |  400.3 |  400.0 |          400.0 |        0.0     384.7  384.7 |    0.0083 | 0.0
    1500 | 400.0 |  400.0 |  400.3 |  400.0 |          400.0 |        0.0     384.7  384.7 |    0.3392 | 62.8
    3000 | 400.0 |  400.0 |  400.3 |  400.0 |          400.0 |        0.0     384.7  384.7 |    0.6724 | 125.7
    4500 | 400.0 |  400.0 |  400.3 |  400.0 |          395.6 |       -4.3     384.7  384.7 |    1.0000 | 188.5
    6000 | 300.0 |  300.0 |  358.4 |    0.0 |          137.8 |      -99.5     288.5  305.2 |    1.0000 | 188.5
    7500 | 240.0 |  240.0 |  305.8 |    0.0 |            0.0 |     -156.6     230.8  278.9 |    1.0000 | 188.5
    9000 | 200.0 |  200.0 |  263.0 |    0.0 |            0.0 |     -194.7     192.3  273.7 |    1.0000 | 188.5
   10500 | 171.4 |  171.4 |  229.6 |    0.0 |            0.0 |     -221.9     164.9  276.4 |    1.0000 | 188.5
   12000 | 150.0 |  150.0 |  203.2 |    0.0 |            0.0 |     -242.3     144.3  282.0 |    1.0000 | 188.5
   13500 | 133.3 |  133.3 |  182.0 |    0.0 |            0.0 |     -258.2     128.2  288.3 |    1.0000 | 188.5
   15000 | 120.0 |  120.0 |  164.7 |    0.0 |            0.0 |     -270.9     115.4  294.4 |    1.0000 | 188.5
   16500 | 109.1 |  109.1 |  150.3 |    0.0 |            0.0 |     -281.3     104.9  300.2 |    1.0000 | 188.5
   18000 | 100.0 |  100.0 |  138.2 |    0.0 |            0.0 |     -289.9      96.2  305.4 |    1.0000 | 188.5
  [PASS] every commanded FW point 0..18,000 rpm is feasible (1 = yes)
         inputs: 
         expected: 1.000000  actual: 1.000000  tolerance: abs <= 0
  [PASS] max |I_s| / I_max over the commanded envelope
         inputs: 
         expected: 1.000000  actual: 0.999256  tolerance: actual <= expected + 1e-9
  [PASS] max |v| / V_max over the commanded envelope
         inputs: 
         expected: 1.000000  actual: 1.000000  tolerance: actual <= expected + 1e-9
  [PASS] commanded torque at 18,000 rpm equals v1 (100 N*m)
         inputs: 
         expected: 100.000000  actual: 100.000000  tolerance: abs <= 1e-9
  [PASS] capability at 18,000 rpm exceeds 100 N*m (FW reaches 18,000 rpm)
         inputs: 
         expected: 100.000000  actual: 138.192393  tolerance: actual >= expected - 0
  [PASS] d-axis flux ratio (lambda_m + Ld i_d)/lambda_m at 18,000 rpm, commanded 100 N*m
         inputs: 
         expected: 0.247000  actual: 0.247205  tolerance: abs <= 0.002
  [PASS] inverter utilisation P_base / (1.5 V_max I_max) at the corner
         inputs: 
         expected: 0.706680  actual: 0.706675  tolerance: abs <= 0.0001
  [PASS] electrical frequency at 18,000 rpm, p = 4 (Hz)
         inputs: 
         expected: 1200.000000  actual: 1200.000000  tolerance: abs <= 1e-9

=== E. Power balance 1.5(v_d i_d + v_q i_q) - 1.5 Rs (i_d^2 + i_q^2) = tau * w_mech ===
  [PASS] power balance, S1 (SPM, recommended), 1000 rpm, i_d=0, i_q=384.7 (W)
         inputs: P_in=44108.972 W, P_cu=2219.911 W
         expected: 41889.060248  actual: 41889.060248  tolerance: rel <= 0.000001
  [PASS] power balance, S1 (SPM, recommended), 4500 rpm, i_d=-50, i_q=380 (W)
         inputs: P_in=188401.298 W, P_cu=2203.500 W
         expected: 1.861978e+5  actual: 1.861978e+5  tolerance: rel <= 0.000001
  [PASS] power balance, S1 (SPM, recommended), 9000 rpm, i_d=-192.5, i_q=192.4 (W)
         inputs: P_in=189660.881 W, P_cu=1111.110 W
         expected: 1.885498e+5  actual: 1.885498e+5  tolerance: rel <= 0.000001
  [PASS] power balance, S1 (SPM, recommended), 18000 rpm, i_d=-288.8, i_q=96.2 (W)
         inputs: P_in=189939.669 W, P_cu=1389.898 W
         expected: 1.885498e+5  actual: 1.885498e+5  tolerance: rel <= 0.000001
  [PASS] power balance, I1 (IPM, Lq/Ld=2), 3000 rpm, i_d=-150, i_q=300 (W)
         inputs: P_in=107396.653 W, P_cu=0.000 W
         expected: 1.073967e+5  actual: 1.073967e+5  tolerance: rel <= 0.000001
  [PASS] power balance, I1 (IPM, Lq/Ld=2), 12000 rpm, i_d=-300, i_q=120 (W)
         inputs: P_in=220690.866 W, P_cu=0.000 W
         expected: 2.206909e+5  actual: 2.206909e+5  tolerance: rel <= 0.000001

=== F. IPM variant I1 (saliency Lq/Ld = 2) for Slice 23, same design rule (I_ch = I_max, MTPA corner at 4,500 rpm, Rs = 0) ===
  derived: lambda_m=0.13592 Wb, Ld=0.3600 mH, Lq=0.7200 mH, I_max=377.57 A
  [PASS] I1 MTPA current angle at I_max (deg)
         inputs: xi=2, lambda=Ld*I
         expected: 120.000000  actual: 120.000000  tolerance: abs <= 1e-9
  [PASS] I1 lambda_m (Wb)
         inputs: 
         expected: 0.135920  actual: 0.135921  tolerance: abs <= 0.00001
  [PASS] I1 I_max (A)
         inputs: 
         expected: 377.600000  actual: 377.572447  tolerance: abs <= 0.1
  [PASS] I1 capability at 4,500 rpm equals 400 N*m (optimiser vs design)
         inputs: 
         expected: 400.000000  actual: 400.000000  tolerance: rel <= 0.0001
  I1 capability at 9,000 rpm: 261.1 N*m; at 18,000 rpm: 136.8 N*m
  [PASS] I1 capability at 18,000 rpm exceeds v1 100 N*m
         inputs: 
         expected: 100.000000  actual: 136.776978  tolerance: actual >= expected - 0
  [PASS] I1 torque with i_d = 0 at I_max (N*m): below 400, so i_d = 0 is not MTPA for an IPM
         inputs: 
         expected: 307.900000  actual: 307.920144  tolerance: abs <= 0.1

=== G. Sensitivity: SPM family with corner at 4,500 rpm (Rs = 0), varying lambda_m ===
  lambda_m Wb | I for 400 N*m | L mH   | I_ch/I_max | max speed rpm | cap@18k N*m | inverter kVA = 1.5 V I
  0.1111      |         600.0 | 0.3640 |  0.509 |     unbounded |       112.2 | 415.7
  0.1500      |         444.4 | 0.4360 |  0.774 |     unbounded |       126.5 | 307.9
  0.1733      |         384.7 | 0.4503 |  1.000 |      16192926 |       139.2 | 266.5
  0.1900      |         350.9 | 0.4410 |  1.228 |         31266 |       115.6 | 243.1
  0.2100      |         317.5 | 0.3977 |  1.663 |         13168 |         0.0 | 219.9
  0.2300      |         289.9 | 0.2916 |  2.722 |          7579 |         0.0 | 200.8
  0.2450      |         272.1 | 0.0152 | 59.104 |          4578 |         0.0 | 188.5
  S1, Rs = 20 mOhm: corner 4537 rpm, capability at 18,000 rpm 137.1 N*m
  S1, V_max = 0.95 * V_dc/sqrt3 (control margin): corner 4336 rpm, capability at 18,000 rpm 131.4 N*m

=== H. Voltage-limit conventions from the eight inverter switching states (V_dc = 800 V) ===
  [PASS] active space-vector magnitude 2 V_dc / 3 (V)
         inputs: 6 active states
         expected: 533.333000  actual: 533.333333  tolerance: abs <= 0.001
  [PASS] SVPWM linear limit = hexagon inscribed radius = V_dc/sqrt(3), phase peak (V)
         inputs: 
         expected: 461.880000  actual: 461.880215  tolerance: abs <= 0.001
  [PASS] same limit as a line-line peak = V_dc (V)
         inputs: 
         expected: 800.000000  actual: 800.000000  tolerance: abs <= 1e-9
  [PASS] sine-triangle PWM linear limit V_dc/2, phase peak (V)
         inputs: for comparison
         expected: 400.000000  actual: 400.000000  tolerance: abs <= 1e-9
  [PASS] six-step fundamental phase peak 2 V_dc / pi (V), numerical Fourier
         inputs: N=600000
         expected: 509.295818  actual: 509.295818  tolerance: abs <= 0.001

=== I. Drivetrain context (EV_REDUCTION_RATIO = 9.0, WHEEL_RADIUS_M = 0.32) ===
  [PASS] road speed at the 4,500 rpm corner (km/h)
         inputs: 
         expected: 60.320000  actual: 60.318579  tolerance: abs <= 0.01
  [PASS] road speed at 18,000 rpm (km/h)
         inputs: 
         expected: 241.270000  actual: 241.274316  tolerance: abs <= 0.01

=== J. Independent-review follow-up: corner definitions, Rs labels, FW-off limit of validity, 7.7 point ===
  [PASS] corner (FW, end of tau_lim), Rs = 0, closed form (rpm)
         inputs: i_q = 400/(6 lambda), i_d = -sqrt(I_max^2 - i_q^2)
         expected: 4592.900000  actual: 4592.942817  tolerance: abs <= 0.1
  [PASS] i_d at the FW corner, Rs = 0 (A)
         inputs: 
         expected: -15.460000  actual: -15.462656  tolerance: abs <= 0.01
  [PASS] corner (FW), Rs = 0: solver vs closed form (rpm)
         inputs: bisection on capability = 400
         expected: 4592.942817  actual: 4592.942817  tolerance: rel <= 0.000001
  [PASS] corner (i_d = 0), Rs = 10 mOhm (rpm)
         inputs: bisection
         expected: 4475.000000  actual: 4474.976440  tolerance: abs <= 0.1
  [PASS] corner (FW, end of tau_lim), Rs = 10 mOhm (rpm)
         inputs: bisection
         expected: 4565.300000  actual: 4565.252812  tolerance: abs <= 0.1
  [PASS] S1 capability at 9,000 rpm, Rs = 10 mOhm (N*m)
         inputs: 
         expected: 263.000000  actual: 263.000486  tolerance: abs <= 0.05
  [PASS] S1 capability at 18,000 rpm, Rs = 0 (N*m)
         inputs: 
         expected: 139.300000  actual: 139.299428  tolerance: abs <= 0.05
  [PASS] S1 capability at 18,000 rpm, Rs = 10 mOhm (N*m)
         inputs: 
         expected: 138.200000  actual: 138.192393  tolerance: abs <= 0.05
  [PASS] I1 capability at 9,000 rpm, Rs = 0 (N*m)
         inputs: 
         expected: 261.000000  actual: 261.063195  tolerance: abs <= 0.1
  [PASS] I1 capability at 9,000 rpm, Rs = 10 mOhm (N*m)
         inputs: 
         expected: 259.300000  actual: 259.314275  tolerance: abs <= 0.05
  [PASS] I1 capability at 18,000 rpm, Rs = 10 mOhm (N*m)
         inputs: 
         expected: 135.700000  actual: 135.706760  tolerance: abs <= 0.05
  [PASS] d-axis flux ratio at 18,000 rpm, commanded 100 N*m, Rs = 0
         inputs: 
         expected: 0.250200  actual: 0.250175  tolerance: abs <= 0.0005
  [PASS] commanded 100 N*m at 18,000 rpm, Rs = 10 mOhm: i_d (A)
         inputs: 
         expected: -289.900000  actual: -289.909804  tolerance: abs <= 0.05
  [PASS] commanded 100 N*m at 18,000 rpm, Rs = 10 mOhm: |I_s| (A)
         inputs: 
         expected: 305.400000  actual: 305.445271  tolerance: abs <= 0.1
  [PASS] S1 I_ch - I_max with rounded values (A, > 0 means finite top speed)
         inputs: lambda/L - I_max
         expected: 0.111000  actual: 0.111111  tolerance: abs <= 0.001
  [PASS] S1 zero-torque speed with FW, Rs = 0, V_max/(lambda - L I_max) (rpm)
         inputs: 
         expected: 2.205300e+7  actual: 2.205316e+7  tolerance: rel <= 0.0001
  [PASS] exact design rule: corner utilisation P_base / (1.5 V_max I_max) = 1/sqrt(2)
         inputs: by construction
         expected: 0.707107  actual: 0.707107  tolerance: rel <= 1e-9
  [PASS] line-line open-circuit EMF sqrt(3) E_0 at the FW-off zero-torque speed equals V_dc (V)
         inputs: n = 6362.71 rpm
         expected: 800.000000  actual: 800.000000  tolerance: abs <= 0.000001
  [PASS] 7.7 point: i_d, Rs = 10 mOhm, commanded 200 N*m at 9,000 rpm (A)
         inputs: 
         expected: -194.710000  actual: -194.706820  tolerance: abs <= 0.01
  [PASS] 7.7 point: i_q (A)
         inputs: 
         expected: 192.340000  actual: 192.344682  tolerance: abs <= 0.01
  [PASS] 7.7 point: v_d (V)
         inputs: 
         expected: -328.250000  actual: -328.252133  tolerance: abs <= 0.01
  [PASS] 7.7 point: v_q (V)
         inputs: 
         expected: 324.940000  actual: 324.936718  tolerance: abs <= 0.01
  [PASS] 7.7 point: |v| equals V_max (on the voltage limit)
         inputs: 
         expected: 461.880215  actual: 461.880215  tolerance: rel <= 1e-9
  [PASS] 7.7 point: P_in (W)
         inputs: 
         expected: 1.896192e+5  actual: 1.896192e+5  tolerance: abs <= 0.1
  [PASS] 7.7 point: P_cu (W)
         inputs: 
         expected: 1123.600000  actual: 1123.608332  tolerance: abs <= 0.1
  [PASS] 7.7 point: P_in - P_cu = tau * w_m (W)
         inputs: 
         expected: 1.884956e+5  actual: 1.884956e+5  tolerance: rel <= 0.000001

90/90 checks passed.
```

</details>

## Independent review

Written by a reviewer who did not author the report and who tried to refute it: derivations, dimensions, parameter conventions, every reachable reference, every number (by re-running the experiment), alternative explanations, and whether the evidence supports the recommendation.

### Reviewer findings

Method: re-ran the experiment (`node docs/research/experiments/R1-pmsm-envelope.mjs`, exit `0`, 64/64 PASS); wrote an independent throwaway solver outside the repo (brute-force search over current angle and magnitude for capability, bisection on `‖v‖ = V_max` for corners and commanded points, a 5 rpm grid for the invariants); re-derived 4.1–4.8 by hand; checked the pinned production links against `960fbb1`; searched for every reference (WebFetch could not reach `doi.org` or the catalogue hosts from this session, so all source checks are via web-search records).

1. **should-fix: the "corner speed" has two definitions and the report mixes them.** My calculation confirms the `i_d = 0`, `Rs = 0` corner: `4,501.58 rpm`. But with field weakening allowed and `Rs = 0`, the `0.3 N·m` current margin lets `i_d` reach `−15.4 A`, so `400 N·m` holds to `4,592.7 rpm`, a number the report never states. The executive summary pairs the `i_d = 0` figure (`4,501.6 rpm`, `Rs = 0`) with a range for `Rs = 10 mΩ` that spans both definitions (`4,475` with `i_d = 0`, `4,565` with FW; my values `4,474.98` and `4,564.98`). Section 7.3 step 4 explains the `4,565 rpm` as an effect of `i_d` and the current margin; compared with the like-for-like `Rs = 0` FW corner (`4,592.7 rpm`), `Rs` actually *lowers* it. V&V test 2 ("corner `4,501.6 rpm ± 0.1`") does not say which definition it means. Fix: define "corner (`i_d = 0`)" and "corner (FW, end of `τ_lim`)" separately, give both for `Rs = 0` and `Rs = 10 mΩ`, and name the definition in test 2.
2. **should-fix: headline numbers mix `Rs = 0` and `Rs = 10 mΩ` without saying so.** Executive summary: "`264.8 N·m` at `9,000 rpm`" is `Rs = 0` (`Rs = 10 mΩ`: `263.0`), but "`138.2 N·m` at `18,000 rpm`" is `Rs = 10 mΩ` (`Rs = 0`: `139.3` by my solver; the report's own section 11 table gives `139.2`). The I1 capabilities in 7.8 (`261.1`, `136.8 N·m`) match `Rs = 0` (my values `261.00`, `136.75`), not `Rs = 10 mΩ` (`259.3`, `135.7`), and are not labelled. Section 7.6 gives the currents for `Rs = 0` (`i_d = −288.8 A`) but `ψ_d/λm = 24.7 %`, which is the `Rs = 10 mΩ` value; with `Rs = 0` it is `25.02 %`. The "0.3 pt" net-flux difference from v1 in section 8 is therefore entirely an `Rs` effect, which the table does not say. Fix: label every capability, current and flux figure with its `Rs`.
3. **should-fix: "FW off" above `6,362.7 rpm` is the same kind of idealisation the report criticises in v1.** Above `ω_e·λm = V_max`, no current vector with `i_d = 0` satisfies the voltage limit, so `0 N·m` there means the inverter stops switching. At exactly that speed `√3·E_0 = V_dc` (my calculation: `E_0 = 461.88 V` phase peak at `6,362.71 rpm`), so with the switches off the freewheel diodes start conducting: the drive enters uncontrolled-generator operation and produces a *braking* torque, not `0 N·m`. Section 7.6 names this condition only at `18,000 rpm`. The proposed "Current blocked" banner (section 12) and the FW-off envelope (`0 N·m` from `6,362.7 rpm`) should either be tagged **[APPROX]** with this limit of validity, or say what v2 does there (for example, force `−i_d` back on as a protective action).
4. **note: S1's speed range is very large but not strictly unbounded.** With the rounded values, `I_ch = λm/L = 0.1733/0.000450 = 385.11 A > I_max = 385 A`, so torque ends at a finite speed (`V_max/(λm − L·I_max)`, about `2.2·10^7 rpm` mechanical by my calculation; the section 11 row with `L = 0.4503 mH` gives `16,192,926 rpm`). The statements "unbounded speed range" (section 9, ref. 4; section 10 option C) should say "effectively unbounded".
5. **note: the inverter-utilisation agreement with Soong and Miller is not independent evidence.** For any SPM with `L·I_max = λm` and an `i_d = 0` corner, `ψ_q = ψ_d` at the corner, so the voltage leads the current by `45°` and the corner utilisation is `cos 45° = 0.7071` by construction (S1: `0.7067`, confirmed). The report says "consistent with that abstract", which is true, but it should not be read as validating the design rule, whose link to Soong and Miller stays **[UNVERIFIED]** as the report says.
6. **note: the 7.7 power-balance example uses a point that is not the operating point.** All 7.7 numbers reproduce (`v_d = −328.32 V`, `v_q = 328.68 V`, `P_in = 189,660.9 W`, `P_cu = 1,111.1 W`, `τ·ω_m = 188,549.8 W`), and the report says that the point lies outside the voltage limit (`‖v‖ = 464.57 V`, my value). The `Rs = 10 mΩ` commanded point (`i_d = −194.71 A`, `i_q = 192.34 A`, my values) would show the identity *and* the voltage limit in one example, which suits a teaching worked example better.
7. **note: references confirmed at bibliographic level only, as the report says.** Web-search records confirm authors, titles, venues, volumes, pages, years and DOIs for refs 3 (Morimoto et al., TIA 26(5) 866–871, 1990), 4 (Soong and Miller, IEE Proc. EPA 141(6) 331–340, 1994; abstract: optimal FW limited to inverter utilisation about `0.7`; high-saliency IPM most promising) and 5 (Jahns et al., TIA IA-22(4) 738–747, 1986); and the ISBNs, publishers and years of refs 1, 2 and 6. The abstract summaries in section 9 match what I found. I could not open the exact catalogue URL given for ref. 1 (`libcat.library.tamu.edu/Record/in00005521787`); the search surfaced a different record number at the same library for the same book. Keep the ISBN as the identifier or re-check that URL.
8. **note: claim tags.** Section 4.2 carries two tags (**[LAW]** and **[APPROX]**) on one statement, while the report's own rule says "exactly one tag". Splitting the sentence (law, then approximation) fixes it.
9. **note: what I could not refute.** Clarke/Park scaling and the `3/2` factor; the dq voltage, torque and power-balance equations; the FW and minimum-current closed forms; the MTPA formula (I1 gives `i_d = −0.5·I` exactly, torque `400.04 N·m`, `i_d = 0` torque `307.94 N·m`, MTPA corner `4,499.6 rpm`); the hexagon limit `V_dc/√3 = 461.88 V`; and the dimensional table are correct. Spot checks that agree with the report: FW-off zero-torque speed `6,362.71 rpm`; `232.92 N·m` at `5,500 rpm`; `137.82 N·m` at `6,000 rpm` (FW off, `Rs = 10 mΩ`); `9,000 rpm` commanded `i_d = −192.42 A` (`Rs = 0`), `−194.71 A` and `‖i‖ = 273.69 A` (`Rs = 10 mΩ`); `18,000 rpm` `i_d = −289.91 A`, `‖i‖ = 305.45 A` (`Rs = 10 mΩ`); `E_0 = 565.80 V` line-line at `4,500 rpm` and `2,263.19 V` at `18,000 rpm`; F10 `λm = 0.1111 Wb`, `209.44 V`, `0.24504 Wb`. On a 5 rpm grid the commanded FW envelope peaks at `0.99924·I_max` (at `4,496 rpm`) and `‖v‖/V_max = 1.0000`, which supports F12 and invariant 3. The pinned production links match the code at `960fbb1`. The evidence supports the recommendation of an opt-in, self-consistent SPM v2 with the stated caveats; findings 1–3 are about how precisely its numbers and the FW-off case are labelled, not about the choice of S1.

### Author responses

1. **Accepted.** Section 4.6 now defines "corner (`i_d = 0`)" and "corner (FW, end of `τ_lim`)" and gives both at `Rs = 0` and `Rs = 10 mΩ`: `4,501.6` / `4,475.0 rpm` and `4,592.9` / `4,565.3 rpm`. The executive summary, 7.3 (new hand calculation of the FW corner, with `i_d = −15.46 A`), section 11 (new `Rs = 0` row) and V&V test 2 (now lists both, named) use these labels; 7.3 now says resistance *lowers* each corner like for like. Experiment section J checks the FW corner by closed form and by solver (agree to `1e-6`), and pins the two `Rs = 10 mΩ` corners. One small numerical difference: the closed form gives `4,592.94 rpm`, the reviewer's brute-force solver `4,592.7 rpm`; I use the closed-form value.
2. **Accepted.** Every capability, current and flux figure in the executive summary, 7.4, 7.6, 7.8, section 8 and section 11 now names its `Rs`. New values, all checked in section J: S1 capability `139.3 N·m` at `18,000 rpm` (`Rs = 0`; the `139.2` of the section 11 family table uses the unrounded `L = 0.4503 mH`, now stated); I1 `259.3` / `135.7 N·m` at `Rs = 10 mΩ`; `ψ_d/λm = 25.0 %` at `Rs = 0`. The section 8 net-flux row now says the `0.3 pt` difference is entirely an `Rs` effect.
3. **Accepted.** 4.6 and 7.5 (new step 5) state that `√3·E_0 = V_dc` exactly at `6,362.7 rpm` (checked in section J), that above it a drive that stops switching becomes an uncontrolled generator whose diodes conduct and brake the rotor, and that this is not modelled; the `0 N·m` above `6,362.7 rpm` is tagged **[APPROX]** in the executive summary, 4.6, 7.5, section 8, section 12 item 3 and the "Current blocked" banner row. Whether v2 should model the protective `−i_d` or the braking torque is new open question 5 in section 15. No braking torque number is given because none was computed.
4. **Accepted.** "Unbounded" is now "effectively unbounded" in 4.6, 4.7, ref. 4 and option C, with the finite figure `≈ 2.2·10⁷ rpm` (`Rs = 0`, rounded S1 values, `I_ch − I_max = 0.11 A`), both checked in section J.
5. **Accepted.** Ref. 4 now says the `0.707` utilisation is `cos 45°` by construction for any SPM built by rule 4.7 (section J checks `1/√2` for the exact rule) and is not independent evidence; the link to Soong and Miller stays **[UNVERIFIED]**.
6. **Accepted.** 7.7 now uses the `Rs = 10 mΩ` commanded point for `200 N·m` at `9,000 rpm` (`i_d = −194.71 A`, `i_q = 192.34 A`), which lies exactly on the voltage limit (`‖v‖ = 461.88 V`) and closes the power balance (`189,619.2 − 1,123.6 = 188,495.6 W`). All values are checked in section J; the old off-limit point stays in section E only as an identity test.
7. **Accepted.** The ref. 1 catalogue URL is removed; the ISBN is the identifier. No other reference changed.
8. **Accepted.** Section 4.2 is split into a **[LAW]** sentence and a separate **[APPROX]** sentence.
9. **Noted, no change needed.** The reviewer's confirmations agree with the experiment.

The experiment now has 90 checks (26 new in section J), all PASS.

### Unresolved disagreements

Recorded verbatim. Never resolved silently.

None.
