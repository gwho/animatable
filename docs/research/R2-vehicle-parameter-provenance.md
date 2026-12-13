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

**Newton's second law, longitudinal** [LAW]. For a rigid vehicle on a slope $\theta$:

$$m\,\frac{dv}{dt} = F_t - F_{aero} - F_{roll} - mg\sin\theta$$

**Aerodynamic drag** [APPROX, quadratic drag law; valid at the Reynolds numbers of road vehicles, and assumes still air]:

$$F_{aero} = \tfrac12\rho\,C_d A\,v\lvert v\rvert = k\,v\lvert v\rvert,\qquad k = \tfrac12\rho C_d A$$

**Rolling resistance** [APPROX, constant-coefficient model; the real coefficient rises with speed and depends on tyre temperature and pressure]:

$$F_{roll} = C_{rr}\,mg\cos\theta\,\operatorname{sign}(v)$$

**Tractive force through a gear reduction** [DERIVED from conservation of power with a loss factor $\eta$]:

$$F_t = \frac{\tau_{shaft}\,G\,\eta}{r}$$

**EV torque envelope** [APPROX, an idealised PMSM envelope; R1 owns the electromagnetic detail]: $\tau = \tau_{max}$ for $n \le n_{base}$, and $\tau = P_{base}/\omega$ for $n_{base} < n \le n_{max}$, with $P_{base} = \tau_{max}\,\omega_{base}$.

**Road-load (coast-down) polynomial** [EMPIRICAL form]. US certification reduces a coast-down to three "target coefficients" per vehicle: $F_{RL}(v) = A + Bv + Cv^2$, with $A$ in lbf, $B$ in lbf/mph and $C$ in lbf/mph² (the column headers of the EPA test car list, section 9). WLTP uses the same three-term form, written $f_0, f_1, f_2$ (UN GTR No. 15, Annex 4; search record only). In SI units:

$$f_0 = 4.4482216\,A\ \text{N},\qquad f_1 = 9.9503884\,B\ \tfrac{\text{N}}{\text{m/s}},\qquad f_2 = 22.258385\,C\ \tfrac{\text{N}}{(\text{m/s})^2}$$

[DERIVED from the exact definitions 1 lbf = 4.4482216152605 N and 1 mph = 0.44704 m/s.] The workbench's road load is this polynomial with $f_0 = C_{rr}mg$, $f_1 = 0$ and $f_2 = k$.

**Coast-down closed forms** for $m\,dv/dt = -(f_0 + k v^2)$, from $v_0$ to rest [DERIVED by separating variables]:

$$x_{stop} = \frac{m}{2k}\ln\!\left(1 + \frac{k v_0^2}{f_0}\right),\qquad t_{stop} = \frac{m}{\sqrt{k f_0}}\arctan\!\left(v_0\sqrt{\frac{k}{f_0}}\right)$$

**Launch below base speed** [DERIVED, the T0 oracle]: with constant $F$ and $A' = F - f_0$, $v(t) = \sqrt{A'/k}\,\tanh\!\left(t\sqrt{A'k}/m\right)$.

**Elasticity** (used in section 11): $E_{y,p} = \dfrac{\partial y / y}{\partial p / p}$, estimated by a central difference at $p(1 \pm 0.01)$ [DERIVED, numerical]. When $E \approx 1$, a 10 % error in $p$ moves $y$ by about 10 %.

**Ideal-gas air density** [LAW]: $\rho = p/(R_{air}T)$ with $R_{air} = 287.05$ J/(kg·K). This gives 1.225 kg/m³ at 101.325 kPa and 15 °C (ISA sea level), 1.292 kg/m³ at 0 °C and 1.164 kg/m³ at 30 °C. At the SAE J2263 reference condition of 20 °C and 98.21 kPa (from the J2263 abstract, a search record) it gives 1.167 kg/m³ [DERIVED].

## 5. Variable definitions, SI units and sign conventions

| Symbol | Meaning | Unit | Sign convention |
| --- | --- | --- | --- |
| $m$ | Vehicle mass, translational only (no rotating-inertia allowance) | kg | > 0 |
| $v$ | Longitudinal velocity | m/s | + forward |
| $x$ | Distance travelled | m | + forward |
| $\theta$ | Road slope angle, $\arctan(\text{grade}/100)$ | rad | + uphill |
| $C_d$ | Drag coefficient | – | > 0 |
| $A$ | Frontal area (vehicle) | m² | > 0 |
| $k$ | $\tfrac12\rho C_dA$ | kg/m | > 0 |
| $C_{rr}$ | Rolling-resistance coefficient | – | > 0 |
| $\rho$ | Air density | kg/m³ | > 0 |
| $g$ | Gravitational acceleration | m/s² | > 0, acts downward |
| $r$ | Wheel (rolling) radius | m | > 0 |
| $\tau$ | Shaft torque (engine crank or motor) | N·m | + drives forward in D |
| $G$ | Overall reduction (gear × final drive for the ICE; single ratio for the EV) | – | > 0; the direction comes from the selector |
| $\eta$ | Driveline efficiency, shaft to wheel | – | 0 < $\eta$ ≤ 1, applied in drive only |
| $n$, $\omega$ | Shaft speed | rpm, rad/s | ≥ 0 in the envelope (uses $\lvert n\rvert$) |
| $P_{base}$ | EV corner power $\tau_{max}\omega_{base}$ | W | > 0 |
| $A, B, C$ (EPA) | Road-load target coefficients | lbf, lbf/mph, lbf/mph² | Force opposing motion |
| $f_0, f_1, f_2$ | The same in SI | N, N/(m/s), N/(m/s)² | Force opposing motion |
| ETW | EPA equivalent test weight (inertia class) | lb (converted at 0.45359237 kg/lb) | > 0 |

## 6. Assumptions and operating limits

1. **Translational mass only** [APPROX]. The workbench uses $m$ without a rotating-inertia allowance. Real launches also accelerate wheels, the motor rotor or engine and the gears. This makes the model slightly quick in low gears. The size of the effect is not quantified here [UNVERIFIED].
2. **No traction limit** [APPROX]. The wheel force is never capped by tyre grip. In the ICE's first gear it reaches $360 \cdot 3.8 \cdot 3.5 \cdot 0.88 / 0.32 = 13{,}167$ N (1st-gear peak), and the EV reaches 10,687.5 N. Both are close to or above what $mg = 16{,}187$ N times a plausible friction coefficient and drive-axle load share allows. No grip source was consulted, so the size of this effect is [UNVERIFIED].
3. **Constant $C_{rr}$, $f_1 = 0$, still air, level road** [APPROX]. The EPA references have $f_1 \neq 0$ (−1.0 to +4.2 N/(m/s)). One reference has a negative $f_1$, which shows that the three terms are a curve fit, not separate physical effects.
4. **Equal mass and road load for both cars** [RECOMMENDATION-level design choice already in the code]. This choice isolates the powertrain difference for teaching. It also makes it impossible to be "in class" for both powertrains at once, because the median EV reference test weight (2,098 kg) is 21 % above the median ICE reference (1,729 kg) (section 7).
5. **Reference performance figures are not like for like** [APPROX]. Magazine 0–60 mph times often subtract a one-foot rollout, which the workbench does not. Whether each cited test did so is [UNVERIFIED]. Manufacturer 0–100 km/h claims use the manufacturer's own conditions.
6. **The EPA coefficients are targets at ETW** [APPROX]. They describe road load at a standard reference condition (the J2263 abstract gives 20 °C and 98.21 kPa; search record only). Coasting them at the ETW mass ignores rotating inertia and the driveline drag in neutral that is already folded into $f_0$ and $f_1$.
7. **The three-term fit is defined only on the coast-down speed range** [APPROX]. The J2263 abstract gives 115 → 15 km/h (search record). Below 15 km/h, a 30 m/s → 0 coast extrapolates the fit. This is why section 12 recommends the 115 → 15 km/h window.
8. **Validity range of the experiment.** Flat road, full throttle (launch) or zero throttle (coast), field weakening on, 60 Hz. The ICE is not re-implemented, and its numbers are quoted from production.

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
