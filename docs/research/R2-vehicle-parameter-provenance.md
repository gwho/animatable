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

- **Class.** The constants describe a ~190 kW, 1.6–2.2 t compact-executive car or hot hatch [DERIVED, section 7]: the ICE matches a 2.0 L turbo four-cylinder (VW GTI, BMW 330i, Mercedes C 300, Mazda3 2.5 Turbo), and the EV matches a single-motor rear-drive sedan (Tesla Model 3 RWD, Hyundai Ioniq 6 Long Range RWD, BMW i4 eDrive35, Polestar 2 Single Motor). The model's power-to-mass ratio, 114 W/kg, sits at the top of the ICE references (99–113 W/kg) and above every EV reference (82–102 W/kg) [DERIVED from EPA rated power and EPA equivalent test weight (ETW); the mass convention matters, see section 9.1].
- **ICE: matches the class median, but the agreement is not attributable to sourced constants.** 0–100 km/h (+0.2 %), 0–60 mph (+1.7 %), quarter-mile time (+0.6 %) and trap speed (−0.1 %) all fall within ±2 % of the reference median. Road-load force at 50, 80 and 110 km/h is within ±10 % of the EPA references [DERIVED, experiment section 3b]. The model has more power per kilogram than every ICE reference and no traction limit or rotating inertia, each of which should make it *quicker* than the class. That it lands on the median depends on constants this report labels illustrative (torque-curve shape, gear ratios, shift time, launch slip), so the match may come from compensating errors [RECOMMENDATION-level reading, section 8]. The reference figures are search records only, so even the match is provisional.
- **EV: 18 % quick to 100 km/h; the cause is not established.** The EV reaches 100 km/h 18 % sooner than the class median (5.03 s against 6.15 s). Four candidate causes each move it, and this report does not separate them (experiment section 3e; μ, axle share, driver mass and δ are reviewer assumptions, unsourced): **test mass** (5.37 s, −12.7 %, at the Model 3 RWD's search-record kerb mass of 1,760 kg; 5.60 s, −8.9 %, at 1,835 kg; 6.43 s, +4.5 %, at the median EV ETW of 2,098 kg), **traction limit** (6.04 s, −1.7 %, to 5.63 s, −8.5 %, for μ = 1.0 and a drive-axle share of 0.50–0.55), **rotating inertia** (5.18–5.28 s, −15.8 to −14.2 %, for δ = 3–5 %) and **power** (the model's 188.5 kW is *below* the median EV rated power of 201.0 kW, which would give 4.70 s; only the lowest reference, 167.8 kW, gives 5.67 s, −7.8 %). Any one of mass, traction or a low-power reference can close the gap on its own, so "the cause is the shared mass" is withdrawn [DERIVED, experiment 3e].
- **Coast-down: outside the band for the EVs, borderline for the ICE cars.** $C_{rr} = 0.012$ gives 194 N of speed-independent drag. The EPA references have 107–229 N (a median of about 140 N), at higher masses. Over the SAE J2263 speed window (115 → 15 km/h), the model coasts down 36 % sooner than the EV references and 9.6 % sooner than the ICE references. The ICE figure is **borderline, not a pass**: using the mirror's other standard 330i row (procedure 31) instead of the code-21 row moves it to −10.0 % (outside), and the other Mazda3 row moves it to −8.7 % (experiment 3f). The full 30 m/s → 0 coast, which the T0 oracle uses, is 35 % shorter than the EV references and 7 % shorter than the ICE references, and its coast time is 38 % and 15 % shorter [DERIVED, experiment section 3b].
- **Sourced vs illustrative.** Sourced from the EPA file read in full (from an unauthenticated third-party mirror, so medium confidence until checked against epa.gov): mass range, combined road load ($C_{rr}$, $C_dA_f$ as effective values), final-drive range, EV reduction range. Sourced from search records only (low confidence): rated torque and power, 0–100 km/h and quarter-mile figures. Illustrative (no source found): the separate $C_d$ and $A_f$, both driveline efficiencies, all six ICE gear ratios, the ICE torque-curve shape, the clutch heat capacity and cooling time constant, the 18,000 rpm motor limit and the 300 ms shift time.
- **Recommendation.** Define "validated in class" per metric, against the median of at least three references, as follows: 0–100 km/h within ±10 %, trap speed within ±5 %, quarter-mile time within ±5 % only once each reference's rollout convention is known (report-only until then, like 0–60 mph), and the J2263-window coast time (115 → 15 km/h) within ±10 %. The quarter-mile distance should be 402.336 m, or the 400 m figure should be labelled as metric. The recommendation does **not** depend on which cause explains the EV gap: before the owner changes any constant (decision 12.4), the model must first state its mass convention (kerb, kerb plus driver, or test mass) and whether it is meant to omit traction and rotating inertia; only then is a single fix (mass, traction limit, inertia or power) testable. Equal mass for both cars is a teaching choice that cannot be validated in class for both powertrains at once.

## 2. Research question and motivation

The owner decided (Phase 2 planning, decision Q3) that the workbench model should be **"validated in vehicle class"**: within about 10 % on 0–100 km/h, quarter mile and coast-down, with sourced parameters. Today the constants have no recorded provenance. This report answers four questions:

1. Which vehicle class does the workbench represent? The inputs are mass 1,650 kg, $C_d$ 0.28, $A_f$ 2.3 m², $C_{rr}$ 0.012, wheel radius 0.32 m, an ICE with a 360 N·m peak and 6 speeds, and an EV with 400 N·m, a 9:1 reduction and about 188.5 kW.
2. For each constant, what are its value, source, plausible range, confidence and claim tag? The constants are mass, $C_d$, $A_f$, $C_{rr}$, $\rho$, $g$, wheel radius, both driveline efficiencies, the ICE torque-curve anchors, the gear and final-drive ratios, the EV ratio, the clutch heat capacity and cooling $\tau$, and the motor speeds.
3. What published 0–100 km/h, quarter-mile and coast-down (road-load) data exist for that class? The target is at least three reference vehicles per powertrain, with provenance and test conditions.
4. What should "about 10 %" mean for each metric?

**Why it matters.** The validation fixtures (V1) need expected values and tolerances that can be defended. Slice 13 (sensitivity) needs parameter ranges and their effect on the outputs. Slice 17 (validation in class) needs reference data a learner can trace. A constant with no source cannot be corrected, and a tolerance with no derivation cannot be argued with.

**Out of scope.** The PMSM electrical parameters (R1, #31), reverse inhibition (R3, #33), tyre traction limits and grade performance.

## 3. Existing implementation

Pinned at `960fbb1dae5d9875572b9dcb7d086d4c71bcc090`. The source tree at the investigated SHA is identical to this branch's base (`git diff origin/master HEAD -- src` is empty).

| What | Where | Value today |
| --- | --- | --- |
| Shared vehicle constants | [`vehicleDynamics.ts#L26-L34`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/vehicleDynamics.ts#L26-L34) | $m$ = 1,650 kg, $C_d$ = 0.28, $A_f$ = 2.3 m², $C_{rr}$ = 0.012, $\rho$ = 1.225 kg/m³, $g$ = 9.81 m/s² |
| Force model | [`vehicleDynamics.ts#L55-L89`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/vehicleDynamics.ts#L55-L89) | $F = \tau G\eta/r - \tfrac12\rho C_dA_fv\lvert v\rvert - mg\sin\theta - C_{rr}mg\cos\theta$, with static friction at $v = 0$ |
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

$$F_{aero} = \tfrac12\rho\,C_d A_f\,v\lvert v\rvert = k\,v\lvert v\rvert,\qquad k = \tfrac12\rho C_d A_f$$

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

**Launch below base speed** [DERIVED, the T0 oracle]: with constant $F$ and $F_{net} = F - f_0$, $v(t) = \sqrt{F_{net}/k}\,\tanh\!\left(t\sqrt{F_{net}k}/m\right)$.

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
| $A_f$ | Frontal area (vehicle); written $A_f$ so that $A$ always means the EPA coefficient | m² | > 0 |
| $k$ | $\tfrac12\rho C_dA_f$ | kg/m | > 0 |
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

1. **Translational mass only** [APPROX]. The workbench uses $m$ without a rotating-inertia allowance. Real launches also accelerate wheels, the motor rotor or engine and the gears. This makes the model quick in low gears. Experiment 3e sizes it for the EV with δ = 3–5 % (a reviewer assumption, unsourced): 0–100 km/h becomes 5.18–5.28 s instead of 5.03 s. The real δ for this class is [UNVERIFIED].
2. **No traction limit** [APPROX]. The wheel force is never capped by tyre grip. In the ICE's first gear it reaches $360 \cdot 3.8 \cdot 3.5 \cdot 0.88 / 0.32 = 13{,}167$ N (1st-gear peak), and the EV reaches 10,687.5 N. Both are close to or above what $mg = 16{,}187$ N times a plausible friction coefficient and drive-axle load share allows. No grip source was consulted. Experiment 3e sizes it for the EV with μ = 1.0 and a drive-axle share of 0.50–0.55 (reviewer assumptions, unsourced; static load, no transfer): 0–100 km/h becomes 6.04–5.63 s. The real cap for this class is [UNVERIFIED].
3. **Constant $C_{rr}$, $f_1 = 0$, still air, level road** [APPROX]. The EPA references have $f_1 \neq 0$ (−1.0 to +4.2 N/(m/s)). One reference has a negative $f_1$, which shows that the three terms are a curve fit, not separate physical effects.
4. **Equal mass and road load for both cars** [RECOMMENDATION-level design choice already in the code]. This choice isolates the powertrain difference for teaching. It also makes it impossible to be "in class" for both powertrains at once, because the median EV reference test weight (2,098 kg) is 21 % above the median ICE reference (1,729 kg) (section 7). Whether 1,650 kg should be compared with ETW, kerb mass or kerb plus driver is open (section 9.1).
5. **Reference performance figures are not like for like** [APPROX]. Magazine standing-start times (0–60 mph **and** quarter-mile ET) often subtract a one-foot rollout, which the workbench does not. Secondary sources quote Car and Driver as subtracting rollout from all its standing-start times, typically about 0.3 s (section 9.4; secondhand, primary page not read, so the size is [UNVERIFIED]). Whether each cited test did so is [UNVERIFIED]. Manufacturer 0–100 km/h claims use the manufacturer's own conditions.
6. **The EPA coefficients are targets at ETW** [APPROX]. They describe road load at a standard reference condition (the J2263 abstract gives 20 °C and 98.21 kPa; search record only). Coasting them at the ETW mass ignores rotating inertia and the driveline drag in neutral that is already folded into $f_0$ and $f_1$.
7. **The three-term fit is defined only on the coast-down speed range** [APPROX]. The J2263 abstract gives 115 → 15 km/h (search record). Below 15 km/h, a 30 m/s → 0 coast extrapolates the fit. This is why section 12 recommends the 115 → 15 km/h window.
8. **Validity range of the experiment.** Flat road, full throttle (launch) or zero throttle (coast), field weakening on, 60 Hz. The ICE is not re-implemented, and its numbers are quoted from production.

## 7. Worked numerical examples

All values are by hand from the equations in section 4. The experiment (`docs/research/experiments/R2-parameter-bands.mjs`) reproduces each one.

**Example 1: road load at 30 m/s** [DERIVED].
$k = 0.5 \cdot 1.225 \cdot 0.28 \cdot 2.3 = 0.39445$ kg/m. Aero: $0.39445 \cdot 30^2 = 355.0$ N. Rolling: $0.012 \cdot 1650 \cdot 9.81 = 194.24$ N. Total: 549.2 N, so the car decelerates at $549.2/1650 = 0.333$ m/s².

**Example 2: EV launch force and corner speed** [DERIVED].
$F_t = 400 \cdot 9 \cdot 0.95 / 0.32 = 10{,}687.5$ N. Initial acceleration: $(10{,}687.5 - 194.24)/1650 = 6.36$ m/s². The base speed $\omega_{base} = 4500 \cdot 2\pi/60 = 471.24$ rad/s maps to $v_{base} = 471.24 \cdot 0.32 / 9 = 16.76$ m/s (60.3 km/h). Corner power: $P_{base} = 400 \cdot 471.24 = 188{,}496$ W, of which $0.95 \cdot 188.5 = 179.1$ kW reaches the wheels. The motor limit of 18,000 rpm maps to $v_{max} = 241$ km/h.

**Example 3: coast-down closed form** [DERIVED].
$m/(2k) = 1650/0.7889 = 2091.52$ m, and $\ln(1 + 355.005/194.238) = \ln 2.82769 = 1.03946$, so $x_{stop} = 2174.04$ m. The 60 Hz integrator stops at 2,173.89 m: the 0.155 m gap is the O(dt) global error of explicit Euler. $t_{stop} = 176.049$ s against 176.050 s simulated; the stop is quantised to one step.

**Example 4: EPA coefficients to SI, Tesla Model 3 RWD (MY2024)** [DERIVED from EMPIRICAL].
The file gives $A = 27.02$ lbf, $B = 0.2873$ lbf/mph, $C = 0.0122$ lbf/mph² and ETW 4,250 lb. So $f_0 = 120.19$ N, $f_1 = 2.859$ N/(m/s), $f_2 = 0.2716$ N/(m/s)² and $m = 1{,}927.8$ kg. If all of $f_2$ were aerodynamic at 1.225 kg/m³, $(C_dA_f)_{eff} = 2 \cdot 0.2716 / 1.225 = 0.443$ m², against the workbench's $0.28 \cdot 2.3 = 0.644$ m². If all of $f_0$ were tyre rolling resistance, $C_{rr,eff} = 120.19/(1927.8 \cdot 9.81) = 0.0064$, against 0.012. Both "effective" values are bounds, not separate measurements: $f_0$ also contains driveline drag in neutral, and $f_1$ absorbs part of both effects.

**Example 5: power-to-mass, the variable behind 0–100 km/h** [DERIVED]. The reference masses are EPA ETW, not kerb or as-tested mass (section 9.1).
Workbench: $188{,}496 / 1650 = 114$ W/kg for both cars. ICE peak power from the torque curve is 187.2 kW at 6,500 rpm (production build; $275 \cdot 6500 \cdot 2\pi/60 = 187.2$ kW). The references use EPA rated hp × 0.7457 kW/hp ÷ ETW: Model 3 RWD $191.6/1927.8 = 99$; Ioniq 6 LR RWD $167.8/2041.2 = 82$; i4 eDrive35 $210.3/2154.6 = 98$; Polestar 2 SM $220.0/2154.6 = 102$; GTI $179.7/1587.6 = 113$; 330i $190.2/1757.7 = 108$; C 300 $190.2/1927.8 = 99$; Mazda3 2.5T $169.3/1701.0 = 100$ W/kg.

**Example 6: EV base speed implied by the references** [DERIVED, assuming a flat-torque, constant-power envelope like the model's].
$n_{base} = P/\tau \cdot 60/(2\pi)$. For the i4 eDrive35 (210 kW, 400 N·m; search record): 5,013 rpm. For the Ioniq 6 LR RWD (168 kW, 350 N·m): 4,584 rpm. For the Polestar 2 SM (220 kW, 490 N·m): 4,287 rpm. The workbench's 4,500 rpm lies inside 4,287–5,013 rpm.

**Example 7: wheel radius from tyre size codes** [DERIVED from the ISO metric size code; the code is a naming convention, so the radius is unloaded and geometric]. $r = (25.4\,d + 2\,w\,a/100)/2000$ m: 205/55R16 → 0.316 m; 225/40R18 → 0.319 m; 225/45R18 → 0.330 m; 235/40R19 → 0.335 m; 245/45R18 → 0.339 m. The loaded rolling radius is a few per cent smaller [APPROX, size not sourced]. 0.32 m is plausible for this class, and the band used is 0.30–0.34 m.

**Example 8: why the 0–100 km/h tolerance needs a different width from the quarter-mile tolerance** [DERIVED from the experiment's elasticities].
$E_{t_{100},m} = 1.02$, $E_{ET,m} = 0.38$ and $E_{trap,m} = -0.30$. A ±10 % band on 0–100 km/h therefore admits about ±10 % error in mass (or power). A ±10 % band on the quarter-mile ET would admit about ±26 % error in mass, and one on trap speed about ±33 %. So "within 10 %" on the quarter mile is a far weaker test than on 0–100 km/h.

## 8. Current vs expected behaviour

"Expected" is the median of the class references for the same powertrain (n in brackets). It is a class value, not a target for one specific car. Current values are from 960fbb1 at 60 Hz. Relative difference = (current − expected) / expected. Source: experiment section 3b.

| Case | Current (960fbb1) | Expected (class median) | Abs. diff | Rel. diff |
| --- | --- | --- | --- | --- |
| EV 0–100 km/h | 5.025 s | 6.15 s (n = 4, 6.0–7.4) | −1.125 s | −18.3 % |
| EV 0–60 mph | 4.766 s | 5.90 s (n = 3, 5.8–6.2) | −1.134 s | −19.2 % |
| EV quarter mile (402.336 m), elapsed time | 13.393 s | 14.8 s (n = 1) | −1.407 s | −9.5 % |
| EV quarter mile (402.336 m), trap speed | 47.55 m/s | 42.47 m/s (n = 1) | +5.08 m/s | +12.0 % |
| EV coast 115 → 15 km/h | 146.7 s | 230.5 s (n = 4, 211–252) | −83.9 s | −36.4 % |
| EV road load at 80 km/h | 389.0 N | 322.1 N (n = 4) | +66.9 N | +20.8 % |
| ICE 0–100 km/h | 6.011 s | 6.00 s (n = 3, 5.8–6.4) | +0.011 s | +0.2 % |
| ICE 0–60 mph | 5.692 s | 5.60 s (n = 4, 5.3–6.5) | +0.097 s | +1.7 % |
| ICE quarter mile (402.336 m), elapsed time | 14.213 s | 14.135 s (n = 4, 14.0–14.6) | +0.078 s | +0.6 % |
| ICE quarter mile (402.336 m), trap speed | 44.24 m/s | 44.30 m/s (n = 3, 43.8–44.4) | −0.06 m/s | −0.1 % |
| ICE coast 115 → 15 km/h | 146.7 s | 162.2 s (n = 4, 142–191) | −15.6 s | −9.6 % (borderline) |
| ICE coast 115 → 15 km/h, 330i procedure-31 row instead of code 21 | 146.7 s | 163.0 s (n = 4, 158–191) | −16.4 s | −10.0 % (outside) |
| ICE road load at 80 km/h | 389.0 N | 389.8 N (n = 4) | −0.8 N | −0.2 % |
| Coast 30 m/s → 0, distance (both cars) | 2,173.9 m | EV 3,362 m; ICE 2,328 m | −1,188 m; −154 m | −35.3 %; −6.6 % |
| Quarter-mile distance constant | 400 m | 402.336 m (¼ international mile) | −2.336 m | −0.58 % |

**Reading the table.** The ICE matches the class median on every acceleration metric, but section 1 explains why this may be compensating errors: the model is above every ICE reference in power-to-mass, has no traction limit or rotating inertia, and the tested-acceleration references mix AWD variants (330i xDrive, C 300 4Matic, Mazda3 Turbo AWD) with the RWD/FWD EPA rows. The EV is about 18 % too quick to 100 km/h, for causes not separated here (experiment 3e). Its single quarter-mile reference sits just inside 10 % on elapsed time but outside on trap speed; that reference (Ioniq 6 LR RWD, 82 W/kg) is the lowest power-to-mass EV in the set, which biases the EV quarter-mile comparison towards "too quick". If the references subtract a 0.3 s rollout [UNVERIFIED], the EV ET gap becomes −11.3 % and the ICE ET gap −1.5 % (experiment 3g). The ICE coast-window result is borderline: its verdict flips with the EPA row choice (experiment 3f). The shared road load is in class for the ICE above 50 km/h, but 16–26 % too high for the EVs, which are slipperier and have lower $f_0$ for their mass. The 400 m constant shortens the run by 0.58 %, which shifts the EV elapsed time by 0.049 s and the ICE by 0.053 s [DERIVED, section 3 table].

## 9. Supporting evidence and primary references

### 9.1 Class definition

[RECOMMENDATION, based on the DERIVED power-to-mass figures in Example 5] **Class: ~170–220 kW, 1.6–2.2 t (ETW) compact-executive sedan or hot hatch, MY2024.**

- **ICE:** a 2.0–2.5 L turbocharged four-cylinder, 227–255 rated hp (169–190 kW), with a 6–9 speed manual, dual-clutch or torque-converter gearbox and ETW 1,588–1,928 kg (power-to-mass 99–113 W/kg).
- **EV:** a single-motor, single-speed car, 225–295 rated hp (168–220 kW), ETW 1,928–2,155 kg (82–102 W/kg).

The workbench, at 114 W/kg for both cars, sits at the top edge of the ICE class and above the EV class.

**Mass convention** [APPROX]. Every mass comparison in this report (Example 5, this section, experiment 3c and option B) uses EPA ETW. ETW is roughly kerb mass plus 300 lb, rounded to an inertia class (40 CFR, section 9.5; search record, [UNVERIFIED] for MY2024). The reference acceleration times were measured at other masses: the Edmunds GTI test weight was 3,192 lb (1,448 kg) against an ETW of 3,500 lb (1,588 kg), and the Model 3 RWD kerb mass is 1,760–1,765 kg (search record) against an ETW of 1,928 kg. ETW therefore overstates the as-tested mass, and with it the "mass gap" between the model and the class. Whether 1,650 kg itself is kerb, kerb plus driver or test mass is open (section 15, Q1).

### 9.2 Constants: value, source, range, confidence, tag

Confidence: **H** = a physical law, a standard value, or the workbench's own code; **M** = read in full from a file whose authenticity is unchecked (the EPA mirror, section 9.3), or derived from such a file or from H inputs with a stated assumption; **L** = search record only; **I** = illustrative (no source found). Every EPA-derived value is M until the mirror is checksummed against epa.gov (recommendation 12.5).

| Constant | Value | Source | Plausible range for the class | Confidence | Tag |
| --- | --- | --- | --- | --- | --- |
| Mass $m$ | 1,650 kg | EPA ETW of the 8 references | 1,588–2,155 kg (ICE 1,588–1,928; EV 1,928–2,155) as ETW | M (range; unauthenticated mirror); whether 1,650 kg is curb or test mass is unknown, and ETW overstates as-tested mass (section 9.1) | [EMPIRICAL] |
| Drag coefficient $C_d$ | 0.28 | None found for the split; Model 3 RWD "0.23" is a spec-database search record | 0.23–0.30 | I | [UNVERIFIED] |
| Frontal area $A_f$ | 2.3 m² | None found | 2.1–2.4 m² | I | [UNVERIFIED] |
| $C_dA_f$ (effective, from $f_2$ at 1.225 kg/m³) | 0.644 m² | EPA $C$ coefficients | 0.443–0.704 m² (EV 0.443–0.608; ICE 0.607–0.704) | M (all of $f_2$ treated as aerodynamic) | [DERIVED] |
| Rolling resistance $C_{rr}$ | 0.012 | EPA $A$ coefficients as $f_0/(m g)$ | 0.0053–0.0133 (EV 0.0053–0.0075; ICE 0.0073–0.0133); an upper bound on tyre $C_{rr}$ because $f_0$ includes driveline drag | M | [DERIVED] |
| Air density $\rho$ | 1.225 kg/m³ | Ideal gas law at 101.325 kPa, 15 °C | 1.164–1.292 kg/m³ (30 °C … 0 °C); J2263 reference 1.167 | H (law); the J2263 condition is L | [LAW] |
| Gravity $g$ | 9.81 m/s² | Standard gravity is 9.80665 m/s² (conventional value) | 9.78–9.83 m/s² with latitude (not sourced here) | H (standard value); range I | [APPROX] |
| Wheel radius $r$ | 0.32 m | Tyre size codes (Example 7) | 0.30–0.34 m | M | [DERIVED] |
| ICE driveline efficiency | 0.88 | Joachim, Börner and Kurz (Gear Technology): manual 92–97 %, automatic and DCT 90–95 %, hypoid axles lower (search record) | 0.85–0.95 | L | [EMPIRICAL] |
| EV driveline efficiency | 0.95 | None found that could be read. One measured single-speed reducer for a utility vehicle reported about 50 % in the predominant areas of its driving cycles (Strojniški vestnik, search record), so the value depends strongly on load and design | 0.90–0.97 at full load | I | [UNVERIFIED] |
| ICE torque anchors | 180 N·m at 800 rpm; 360 N·m at 3,800 rpm; 275 N·m at 6,500 rpm | Peak torque of the references: GTI 370 N·m at 1,600–4,300 rpm, 330i 400 N·m at 1,550–4,400 rpm, C 300 400 N·m (spec-database search records) | Peak 350–420 N·m; real turbo engines have a plateau from ~1,600 rpm, unlike the model's rise to 3,800 rpm | L (peak), I (shape) | [EMPIRICAL] (peak), [UNVERIFIED] (shape) |
| ICE peak power | 187.2 kW at 6,500 rpm | Derived from the curve | 169–190 kW (EPA rated hp of the references) | H (value, from code); M (range) | [DERIVED] |
| ICE gear ratios | 3.8, 2.4, 1.7, 1.3, 1.0, 0.8 | None found | – | I | [UNVERIFIED] |
| ICE final drive | 3.5 | EPA "Axle Ratio" column | 2.65–3.58 (C 300 2.65, 330i 2.81, GTI 6MT 3.45, Mazda3 3.58) | M (column values; unauthenticated mirror); the column's exact meaning for each gearbox is [UNVERIFIED] | [EMPIRICAL] |
| EV reduction $G$ | 9.0 | EPA "Axle Ratio" column | 8.67–9.99 (Polestar 2 SM 8.77, Dual Motor 8.67; i4 M50 9.34, eDrive40 9.99); the Tesla entries (including the Model 3 RWD reference) and the i4 eDrive35 reference row read 1.00, and Ioniq 6 reads 4.47, so the column is not a reliable overall ratio for every EV, and the band comes from variants other than three of the four references | M | [EMPIRICAL] |
| EV peak torque | 400 N·m | i4 eDrive35 400 N·m (BMW Malaysia, search record); Ioniq 6 LR RWD 350 N·m (Hyundai Norway sheet, search record); Polestar 2 SM 490 N·m (Notebookcheck, search record) | 350–490 N·m | L | [EMPIRICAL] |
| EV corner power $P_{base}$ | 188.5 kW | Derived; references 168–220 kW (EPA rated hp) | 168–220 kW | H (value, from code); M (range) | [DERIVED] |
| EV base speed | 4,500 rpm | $P/\tau$ of three references (Example 6) | 4,287–5,013 rpm | M | [DERIVED] |
| EV maximum speed | 18,000 rpm | None found; it maps to 241 km/h at $G$ = 9 and $r$ = 0.32 m | – | I | [UNVERIFIED] |
| Clutch heat capacity | 2,500 J/K | None found. It equals about 5.4 kg of steel at an assumed $c \approx 460$ J/(kg·K), which is not sourced here | – | I | [UNVERIFIED] |
| Clutch cooling $\tau$ | 30 s | None found | – | I | [UNVERIFIED] |
| Shift interrupt | 0.3 s | None found (project rule in CLAUDE.md) | – | I | [UNVERIFIED] |
| Upshift point | 6,200 rpm | Project rule; it lies below the 6,500 rpm redline anchor | – | I | [UNVERIFIED] |

### 9.3 Reference vehicles: EPA road load (read in full)

Source: US EPA *Test Car List*, model year 2024, file `24-testcar-2025-05.xlsx` (4,277 rows, all "Model Year" = 2024). Read from the third-party mirror `https://raw.githubusercontent.com/Lyquifyy/Senior-Project/d7937bf2d37d08a0c87b102a644665858014356e/EPA%20Data%20Cleaning/Raw%20Data/Excel/24-testcar-2025-05.xlsx`, SHA-256 `e3a5378fa5e6820861d705e36fd2f2046234be8d050026bcfde29f0b8e63a6f9`, accessed 2026-12-13. The EPA landing page (`https://www.epa.gov/compliance-and-fuel-economy-data/data-cars-used-testing-fuel-economy`) was unreachable, so the mirror could not be compared with the original [UNVERIFIED authenticity]. The independent reviewer downloaded the same mirror, reproduced the SHA-256 and found all eight rows below in it; the author re-downloaded it during the review response and got the same SHA-256. This shows that the file is stable and was read correctly, not that it equals the EPA original: it sits in a student project folder where hand edits cannot be ruled out. **Confidence is therefore M for every value from this file** until it is checksummed against epa.gov. Test conditions: certification dynamometer targets, derived by the manufacturer from coast-down tests and reported at ETW [EMPIRICAL]. Where a model has several rows, the first row with a standard procedure is used (codes 21 "Federal fuel 2-day exhaust", 81 "Charge Depleting UDDS", 86 "Charge Depleting 20 °F FTP"). Rows with code 11 (Cold CO) carry about 10 % higher coefficients and were excluded. This "first standard row" rule was a convenience, not a justified choice, and the ICE coast-window verdict is sensitive to it: the mirror's 330i Sedan RWD also has procedure-31 ("Federal fuel 3-day exhaust") rows, listed before the code-21 row, with $A$ = 44.6 lbf, $B$ = −0.126 lbf/mph and $C$ = 0.01891 lbf/mph² (coast 159.9 s instead of 141.6 s), and the Mazda3 227 hp FWD 6AT has a second code-21 row with $A$ = 30.620 lbf, $B$ = 0.30727 lbf/mph and $C$ = 0.017553 lbf/mph² (coast 162.9 s instead of 166.1 s). The four combinations give −9.6 %, −10.0 %, −8.7 % and −9.1 % (experiment 3f), so the ICE coast result is reported as borderline. **Drive codes:** the Model 3 RWD row used reads "4-Wheel Drive" in the mirror (the separate "Model 3 Long Range RWD" rows read "2-Wheel Drive, Rear" with the same coefficients), and the Polestar 2 Single Motor row reads "All Wheel Drive" (section 15, Q4).

| Vehicle (EPA name) | Powertrain (EPA) | Rated hp | ETW lb (kg) | $A$ lbf | $B$ lbf/mph | $C$ lbf/mph² | Proc. | Coast 115 → 15 km/h |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Tesla Model 3 RWD | EV, 1-speed | 257 | 4,250 (1,928) | 27.02 | 0.2873 | 0.0122 | 81 | 221.8 s |
| Hyundai Ioniq 6 Long range RWD (18'' Wheels) | EV, 1-speed | 225 | 4,500 (2,041) | 23.958 | 0.15007 | 0.015929 | 86 | 252.0 s |
| BMW i4 eDrive 35 Gran Coupe (18'' Wheels) | EV, 1-speed | 282 | 4,750 (2,155) | 31.9 | 0.030 | 0.01618 | 81 | 239.3 s |
| Polestar 2 Single Motor (EPA drive code: AWD) | EV, 1-speed | 295 | 4,750 (2,155) | 35.69 | 0.1104 | 0.01673 | 81 | 211.0 s |
| Volkswagen GTI | ICE, 6-speed manual | 241 | 3,500 (1,588) | 25.68 | 0.4243 | 0.01716 | 21 | 158.4 s |
| BMW 330i Sedan | ICE, 8-speed semi-automatic | 255 | 3,875 (1,758) | 51.5 | −0.103 | 0.01938 | 21 | 141.6 s |
| Mercedes-Benz C 300 | ICE, 9-speed automatic | 255 | 4,250 (1,928) | 34.84 | 0.0543 | 0.01839 | 21 | 191.2 s |
| Mazda MAZDA3 (2.5 L, 227 hp, 2WD front; identification as the 2.5 Turbo is [UNVERIFIED]) | ICE, 6-speed automatic | 227 | 3,750 (1,701) | 31.377 | 0.26945 | 0.016717 | 21 | 166.1 s |

The last column comes from this report's experiment (ETW mass, same integrator).

### 9.4 Reference vehicles: acceleration (search records only)

All of the following were seen as web-search summaries. The original pages were not read [EMPIRICAL, confidence L]. Test conditions are as stated in the record, and none mention rollout.

| Vehicle | Metric | Value | Kind and conditions | Source URL (from the search record) |
| --- | --- | --- | --- | --- |
| Tesla Model 3 RWD (Highland, EU) | 0–100 km/h | 6.1 s | Spec database; 208 kW, kerb 1,760–1,765 kg | `https://www.evspecifications.com/en/model/f3743d7`; `https://www.auto-data.net/en/tesla-model-3-highland-facelift-2023-60-kwh-283hp-49902` |
| Tesla Model 3 RWD (2024, US) | 0–60 mph | 5.8 s | Spec database | `https://www.evspecifications.com/en/model/5f1c3d0` |
| Hyundai Ioniq 6 LR RWD | 0–100 km/h | 7.4 s | Hyundai Norway technical sheet; 168 kW, 350 N·m | `https://dmassets.hyundai.com/is/content/hyundaiautoever/IONIQ-6_Teknisk_09-23pdf` |
| Hyundai Ioniq 6 SE LR (18 in) | 0–60 mph; ¼ mile | 6.2 s; 14.8 s at 95 mph | Car and Driver instrumented test, via an aggregator; the drivetrain was inferred as RWD | `https://www.0-60specs.com/hyundai/ioniq-6-0-60-times` |
| BMW i4 eDrive35 | 0–100 km/h | 6.0 s | BMW technical data (Malaysia); 210 kW, 400 N·m | `https://www.bmw.com.my/en/all-models/bmw-i/i4/bmw-i4-gran-coupe-technical-data.html` |
| BMW i4 eDrive35 | 0–62 mph | 6.0 s | evo instrumented test | `https://www.evo.co.uk/bmw/i4/206675/bmw-i4-edrive35-review-does-less-equal-more` |
| Polestar 2 Long Range Single Motor (MY2024, RWD) | 0–100 km/h; 0–60 mph | 6.2 s; 5.9 s | Manufacturer figures as reported; 220 kW, 490 N·m | `https://www.notebookcheck.net/2024-Polestar-2-EV-unveiled-with-longer-range-of-up-to-635-km-and-new-220-kW-motors.686463.0.html`; `https://www.slashgear.com/1642696/2024-polestar-2-rwd-single-motor-review-price-specs` |
| VW Golf GTI Mk8, 6MT | 0–100 km/h | 6.4 s (database); 6.3 s (dpa launch report) | 180 kW, 370 N·m | `https://www.auto-data.net/en/volkswagen-golf-viii-gti-2.0-tsi-245hp-43364`; `https://www.t-online.de/auto/id_88456902/start-im-september-neuer-vw-golf-gti-mit-245-ps.html` |
| VW GTI 2022, 6MT | 0–60 mph; ¼ mile | 6.5 s; 14.6 s at 99.1 mph | Edmunds instrumented test, test weight 3,192 lb | `https://edmunds.com/car-news/tested-2022-volkswagen-golf-gti.html` |
| BMW 330i (G20) | 0–100 km/h | 5.8 s (database); 5.91 s (GPS test) | 258 hp, 400 N·m | `https://www.auto-data.net/en/compare&carId1=34421&carId2=&carId3=`; `https://otodriver.com/berita/2022/uji-akselerasi-0-100-kmjam-bmw-330i-lebih-baik-mana-dibandingkan-mercedes-benz-c-class-ujicjgifass` |
| BMW 330i xDrive 2019 | 0–60 mph; ¼ mile | 5.59 s; 14.17 s at 99.41 mph | Cars.com test, launch control, 3,670 lb as tested; the record does not say which page | `https://www.cars.com/articles/genesis-g70-vs-bmw-3-series-battle-of-the-best-411942` (attribution not confirmed) |
| Mercedes C 300 (W206) | 0–100 km/h | 6.0 s (database, quoted 0–62 mph); 6.15 s (GPS test) | 400 N·m | `https://www.encycarpedia.com/mercedes/21-c-300-sedan`; otodriver URL above |
| Mercedes C 300 4Matic 2022 | 0–60 mph; ¼ mile | 5.3 s; 14.0 s at 98 mph | Car and Driver test via an aggregator. MotorWeek: 14.2 s at 97 mph | `https://www.0-60specs.com/mercedes-benz/c300-0-60-times`; `https://motorweek.org/road_tests/2022-mercedes-benz-c300/` |
| Mazda3 2.5 Turbo (AWD) | 0–60 mph; ¼ mile | 5.6 s; 14.1 s | Car and Driver, as quoted by secondary sites | `https://www.motorbiscuit.com/refinement-vs-rally-is-the-2021-mazda3-turbo-faster-than-the-subaru-wrx`; `https://www.slashgear.com/1773890/mazda-3-turbo-0-60-time-how-fast-quick-sedan/` |

**Caveats** [APPROX]. Several tested variants are AWD (330i xDrive, C 300 4Matic, Mazda3 Turbo) while the EPA rows used are RWD/FWD. The C 300 database entry is labelled 2021, which may be the previous generation. The Ioniq 6 quarter mile is the only EV quarter-mile figure found, so the EV quarter-mile comparison has n = 1, below the three-reference target. It is also the lowest power-to-mass EV reference (82 W/kg), which biases the EV quarter-mile comparison towards "too quick". **Rollout:** a secondhand source quotes Car and Driver as subtracting rollout from all its standing-start times, typically about 0.3 s ([Wikipedia, "Rollout (drag racing)"](https://en.wikipedia.org/wiki/Rollout_(drag_racing)), accessed 2026-12-13 by the independent reviewer; the Car and Driver page itself was not read). Several ET references above are Car and Driver figures, so the size and applicability of the correction are [UNVERIFIED].

### 9.5 Standards and books

- **US EPA, Test Car List data files and column definitions.** The definitions PDF (`https://19january2021snapshot.epa.gov/sites/static/files/2016-07/documents/test-car-list-definitions.pdf`) was seen only as a search record. The column headers quoted in this report were read from the data file itself.
- **40 CFR 1066.805** (equivalent test weight and inertia classes) and **40 CFR 86.129-00** (2008 edition: "loaded vehicle weight … vehicle weight plus 300 pounds"). Search records only: `https://www.ecfr.gov/current/title-40/chapter-I/subchapter-U/part-1066/subpart-I/section-1066.805`, `https://www.gpo.gov/fdsys/pkg/CFR-2008-title40-vol18/pdf/CFR-2008-title40-vol18-sec86-129-00.pdf`. If the 300 lb rule still applies, ETW ≈ curb mass + 136 kg, rounded to an inertia class [UNVERIFIED].
- **SAE J2263_202005**, *Road Load Measurement Using Onboard Anemometry and Coastdown Techniques*. Abstract only, as a search record (`https://saemobilus.sae.org/standards/j2263_202005-road-load-measurement-using-onboard-anemometry-coastdown-techniques`): 115 → 15 km/h, a three-term road-load equation, reference conditions of 20 °C and 98.21 kPa with no wind, and the transmission in neutral.
- **SAE J1263**, the companion coast-down procedure for low-wind conditions. Known only through the J2263 abstract.
- **SAE J1540**, *Manual Transmission and Transaxle Efficiency and Parasitic Loss Measurement*. Record only: `https://saemobilus.sae.org/standards/j1540_199204-manual-transmission-transaxle-efficiency-parasitic-loss-measurement`.
- **UN GTR No. 15 (WLTP), Annex 4, Road and dynamometer load.** Document listings only: `https://globalautoregs.com/rules/140/documents?year=2017`.
- **Gillespie, T. D., *Fundamentals of Vehicle Dynamics*, SAE, 1992, ISBN 978-1-56091-199-9** (SAE lists ISBN 978-0-7680-2333-6, R-114). Catalogue record only. No value in this report comes from it.
- **Guzzella, L. and Sciarretta, A., *Vehicle Propulsion Systems*, 3rd ed., Springer, 2013, ISBN 978-3-642-35912-5** (eBook 978-3-642-35913-2). Catalogue record only. No value in this report comes from it.
- **Joachim, Börner and Kurz, Gear Technology article** (the article title was not seen; the file is named `minimize-power-losses.pdf`): `https://ik.imagekit.io/agmamedia/gt/issues/0912x/minimize-power-losses.pdf`. Search record only. The authors are as named in the search summary, and the full citation is [UNVERIFIED].
- **"Measuring the Efficiency of Reduction Gearboxes for Electric Utility Vehicles during Specific Driving Cycles", *Strojniški vestnik – Journal of Mechanical Engineering*, 2022** (the search summary names the first author "Petr"; the author list was not seen). `https://ojs30.sv-jme.eu/index.php/sv-jme/article/view/125`. Search record only. It concerns a utility-vehicle reducer, not a passenger EV.

### Unavailable evidence

- **epa.gov, arb.ca.gov** (CARB appendix with EPA coefficients for six vehicles), **saemobilus.sae.org, unece.org, manufacturer sites (tesla.com, bmw.*, polestar.com, vw.*), caranddriver.com, edmunds.com, motortrend.com**: these were blocked by the session's network policy (`ENOTFOUND` or proxy 403). Every number attributed to them above comes from search-engine summaries.
- **Full text of SAE J2263, J1263, J1540 and of UN GTR No. 15 Annex 4.** These are paywalled or unreachable, so the procedure details (wind correction, speed range, mass definition) are taken only from abstracts.
- **Wong, *Theory of Ground Vehicles*.** Not consulted.
- **The EU tyre-label rolling-resistance class limits (Regulation (EU) 2020/740, Annex I).** The search did not return the thresholds, so no tyre-label $C_{rr}$ range is used.
- **Instrumented quarter-mile tests of the Model 3 RWD, i4 eDrive35 and Polestar 2 Single Motor.** None were found, and a Motor Matchup "quarter mile" for the i4 is a simulation, so it was rejected.
- **Official Tesla figures** for MY2024 Model 3 RWD torque and drag coefficient. Only spec-database values were found, and they conflict (for example 275 lb-ft from one database).

## 10. Alternative modelling approaches

| Option | What changes | Effect on the class comparison | Cost and risk |
| --- | --- | --- | --- |
| **A. Keep the constants and validate the ICE only** | Nothing in `src/`. The EV is documented as a "hypothetical EV at ICE mass". | ICE matches the class median on every acceleration metric, but the match rests on illustrative constants and may be compensating errors. EV 0–100 km/h stays at −18 % | None in code. Slice 17 must explain why the EV is outside the class |
| **B. Per-powertrain mass** | $m_{EV}$ between kerb plus driver and ETW: 1,835–2,100 kg, depending on the mass convention (section 9.1) | EV 0–100 km/h becomes 5.60 s (−8.9 %) at 1,835 kg to 6.43 s (+4.5 %) at 2,098 kg (experiment 3c, 3e). Mass is only one of several candidate causes | Breaks the equal-mass teaching comparison, so it needs an ADR. Every EV baseline changes |
| **C. Three-term road load $f_0 + f_1 v + f_2 v^2$ per car, as an opt-in model version** | New $f_1$ term; parameters taken straight from EPA or WLTP data | Coast-down reproduces a chosen reference by construction | New model version under the policy (spec, TDD, default unchanged). $f_1$ has no clean physical meaning |
| **D. Two-term fit to class medians** ($C_{rr}$ = median $f_0/(mg)$, $C_dA_f$ = median $f_2$) | Lower $C_{rr}$ (EV 0.0065, ICE 0.0083) | EV coast 115 → 15 km/h +6.8 % (inside). ICE +17.3 % (outside), because dropping the ICE references' positive $f_1$ under-predicts their mid-speed drag (experiment 3d) | Cheap. Shows that a median of parameters is not a median of outputs |
| **E. Calibrate to one named vehicle per powertrain** (for example GTI 6MT and Model 3 RWD) | All constants from one car | "Validated against vehicle X" rather than "in class" | Needs that car's full primary data, which was not reachable here |
| **F. Add rotating inertia and a traction limit** | Effective mass $m(1+\delta)$; wheel force capped at $\mu$·axle load | EV 0–100 km/h 5.18–5.28 s for δ = 3–5 %; 6.04–5.63 s for μ = 1.0 and share 0.50–0.55 (experiment 3e; all values reviewer assumptions). The ICE would also slow down, which may break its current match | New physics. Out of scope for R2; needs sourced μ, axle share and δ |

## 11. Uncertainty and sensitivity analysis

**Parameter sensitivity** (one at a time, experiment section 2; E is the elasticity at the 960fbb1 operating point):

| Constant (band) | EV 0–100 km/h | EV 400 m ET | Coast 115 → 15 km/h | Dominant on |
| --- | --- | --- | --- | --- |
| $m$ (1,588–2,155 kg) | −3.8 … +31.5 % (E = 1.02) | −1.4 … +10.9 % (E = 0.38) | −1.2 … +8.2 % (E = 0.32) | Acceleration |
| $\tau_{EV}$ (350–490 N·m) | +14.9 … −18.9 % (E = −1.04) | +5.5 … −7.7 % | 0 | Acceleration |
| $\eta_{EV}$ (0.90–0.97) | +5.8 … −2.1 % (E = −1.04) | +2.2 … −0.8 % | 0 | Acceleration |
| $G_{EV}$ (8.67–9.99) | +2.1 … −5.1 % (E = −0.54) | +0.6 … −1.6 % | 0 | Acceleration |
| $r$ (0.30–0.34 m) | −3.3 … +3.5 % (E = 0.54) | −1.0 … +1.1 % | 0 | Acceleration |
| $n_{base}$ (4,288–5,013 rpm) | +2.5 … −4.8 % (E = −0.50) | +1.1 … −2.4 % | 0 | Acceleration |
| $C_{rr}$ (0.005–0.013) | −1.3 … +0.2 % | −0.6 … +0.1 % | +72.5 … −5.4 % (E = −0.69) | **Coast-down** |
| $C_d$ (0.23–0.30) | −0.3 … +0.1 % | −0.3 … +0.1 % | +6.1 … −2.2 % (E = −0.32) | Coast-down |
| $A_f$ (2.1–2.4 m²) | −0.1 … +0.1 % | −0.1 … +0.1 % | +2.9 … −1.3 % | Coast-down |
| $\rho$ (1.164–1.292 kg/m³) | ±0.1 % | ±0.1 % | +1.6 … −1.7 % | Coast-down (minor) |
| $g$ (9.78–9.83 m/s²) | 0.0 % | 0.0 % | +0.2 … −0.1 % | Negligible |

Observations [DERIVED from the experiment]:

1. $\tau$ and $\eta$ have identical elasticities on every output (gated check), and so do $C_d$ and $A_f$. Only the products $\tau\eta$ and $C_dA_f$ are identifiable from these metrics.
2. The drivetrain constants do not affect the coast-down at all (gated check), because no driveline drag is modelled. Real EPA $f_0$ values include it.
3. Mass is the only constant that moves acceleration **and** coast-down together.
4. $\tau_{EV}$ and $m$ have opposite elasticities of about 1, so the power-to-mass (or torque-to-mass) ratio is what 0–100 km/h validates.

**Numerical uncertainty** [DERIVED, gated]. Going from 60 Hz to 240 Hz changes the EV 0–100 km/h time by 0.0035 s (0.07 %) and the coast distance by 0.12 m (0.005 %). Both are two to three orders of magnitude below a 10 % tolerance, so discretisation does not affect any verdict.

**Reference uncertainty** [EMPIRICAL, L].

- Claim against test for the same car: 330i 5.8 s claimed against 5.91 s by GPS (+1.9 %); C 300 6.0 s against 6.15 s (+2.5 %).
- 0–100 km/h spread across a powertrain group: EV 6.0–7.4 s, which is −2 % to +20 % around the median; ICE 5.8–6.4 s, −3 % to +7 %.
- Coast 115 → 15 km/h spread: EV 211–252 s (−8.5 % to +9.3 %); ICE 142–191 s (−12.7 % to +17.8 %).

A ±10 % tolerance is therefore comparable to the class's own spread. It cannot distinguish a model that is "in class" from one at the class edge.

## 12. Recommended engineering decision

[RECOMMENDATION] Findings, for the owner to accept or reject on this PR:

1. **Define "about 10 %" per metric.** Compare each metric with the median of at least three references of the same powertrain, and record each reference's provenance and conditions:

   | Metric | Tolerance | Rationale |
   | --- | --- | --- |
   | 0–100 km/h (primary) | ±10 % | E ≈ 1 against mass and torque (EV 1.02; ICE 0.955 from the reviewer's production run), so ±10 % on time ≈ ±10 % on power-to-mass. It matches the owner's figure |
   | 0–60 mph | Report only | Rollout conventions differ between testers [UNVERIFIED per test]. Use it only as a cross-check |
   | Quarter-mile ET at 402.336 m | ±5 % once each reference's rollout convention is known and corrected; report only until then | E(ET, m) = 0.38 for the EV and 0.354 for the ICE (the ICE value from the reviewer's production run): ±5 % ≈ ±13–14 % on mass, while ±10 % would accept a 26 % mass error. But a 0.3 s rollout [UNVERIFIED] is 2.1 % of the ICE median ET, about 40 % of the band (experiment 3g), so the reasoning that makes 0–60 mph report-only applies until the convention is known |
   | Quarter-mile trap speed at 402.336 m | ±5 % | E(trap, m) = −0.30 (EV) and −0.319 (ICE, reviewer's production run): ±5 % ≈ ±16–17 % on mass. Rollout shifts where timing starts by about one foot, not the speed at the line, so trap speed is insensitive to it [APPROX]. The ICE references agree within ±1 % |
   | Coast-down time 115 → 15 km/h (primary road-load metric) | ±10 % | This is the J2263 speed window, so the three-term fits are not extrapolated. The ICE class spread is −12.7 % to +17.8 % |
   | Road-load force at 50, 80 and 110 km/h | ±10 % each | Separates the low-speed ($f_0$) error from the high-speed ($f_2$) error |
   | Coast 30 m/s → rest | Do not use for class validation | Below 15 km/h the EPA fits are extrapolated, and the stop phase is dominated by $f_0$. It remains a valid **correctness** oracle (T0) |

2. **Quarter-mile distance.** Either rename the 400 m mark in the UI and docs as "400 m", or change `QUARTER_MILE_M` to 402.336 m. The second option is a behaviour change: its own fix issue, re-baselining the T0 400 m numbers.
3. **Provenance in code.** Annotate each constant in `src/physics/` as *sourced* (with a pointer to this report's section 9.2) or *illustrative*. This is a docs-level change with no numeric change.
4. **Owner decisions this report does not make.**
   - **(a) EV acceleration gap.** First fix the conventions, whichever cause turns out to dominate: state whether 1,650 kg is kerb, kerb plus driver or test mass, and whether the model deliberately omits traction and rotating inertia. Then choose: keep equal mass and document the EV as outside the class at −18 % (option A); change the EV mass (option B, 1,835–2,100 kg depending on the convention); or add traction and inertia (option F, which also affects the ICE). Experiment 3e shows that mass, traction or a low-power reference can each close the gap alone, so this report does not recommend one of them.
   - **(b) Road load.** Keep $C_{rr}$ = 0.012 (ICE borderline on 115 → 15 km/h at −9.6 %, −10.0 % with the other 330i row; EV outside at −36 %), lower it, or adopt the three-term opt-in model (option C).
   - **(c) ICE match.** Treat the ICE agreement as "matches the class median; not attributable to sourced constants" until the torque-curve shape, gear ratios and shift time are sourced, and re-check it after any change made under (a).
   Any numeric change follows the opt-in model-version policy: the default stays bit-identical until a feat PR says otherwise.
5. **Before any number becomes a test fixture,** re-read every search-record value (section 9.4) at its primary source, confirm the EPA mirror against epa.gov, record each standing-start reference's rollout convention, and fix the EPA row-selection rule (for example, every standard-procedure row per model, averaged).

## 13. Proposed verification and validation tests

Correctness tests (they verify the code against equations; tolerances justified):

1. **Road-load force by hand.** `computeLongitudinalForces(0, v, 0)` aero + rolling at 50, 80 and 110 km/h gives 270.328 N, 389.028 N and 562.513 N. Tolerance 1e-6 N: one multiplication chain.
2. **Coast window closed form.** The time from $v_1$ = 115 km/h to $v_2$ = 15 km/h is $\frac{m}{\sqrt{kf_0}}\left[\arctan\left(v_1\sqrt{k/f_0}\right) - \arctan\left(v_2\sqrt{k/f_0}\right)\right]$. Compare with the simulated value (146.657 s at 60 Hz). The tolerance follows from the measured O(dt) error, to be set when the test is written [UNVERIFIED value].
3. **Elasticity regression.** $E_{t_{100}, m} \in [0.95, 1.10]$ at 960fbb1 (1.02 measured). This catches a change that silently decouples mass from acceleration.

Validation tests (they compare the model with the world; never CI-blocking until the owner decides 12.4):

1. **`validation: in-class` fixture (V1).** Store a JSON fixture with each reference: vehicle, metric, value, conditions, source URL, access date and confidence. The test computes the medians and asserts the section 12 tolerances. ICE acceleration metrics are expected to pass (with the caveat of section 1 that the match may be compensating errors); the ICE coast window is borderline and depends on the EPA row rule. EV 0–100 km/h and the EV road load are expected to fail at 960fbb1: mark them `it.fails` with a link to this report, so that a later fix flips them visibly.
2. **Reference integrity.** Recompute $f_0, f_1, f_2$ from the fixture's lbf/mph values, and check against this report's SI values to 1e-3 relative. This guards against unit mistakes in the fixture.
3. **Experiment as a cross-check.** Re-run `node docs/research/experiments/R2-parameter-bands.mjs`. Its self-checks must still reproduce production to 1e-6 after any refactor that is meant to be numerically neutral.

## 14. Implications for educational slices

- **Slice 13 (sensitivity).**
  - Central engineering question: *"Which constant matters most for which output?"*
  - Use the section 11 table as a prediction exercise. Learners predict the ranking before running the bands: $C_{rr}$ dominates the coast-down, and mass and torque dominate 0–100 km/h.
  - Primary math concept: the elasticity as a normalised derivative, estimated by a central difference.
  - Discovery points: "only $\tau\eta$ and $C_dA_f$ are identifiable" and "the drivetrain does not touch the coast-down". Each makes a good spot-the-wrong-implementation item.
  - Phase 3 bridge: parameter identifiability and least-squares fitting.
- **Slice 17 (validation in class).**
  - Central question: *"Is our car a real car?"*
  - Teach the EPA $A/B/C$ coefficients and the exact unit conversions (Example 4), what ETW means, and claim against test against rollout.
  - Teach why the 30 → 0 coast is a correctness oracle but a poor validation metric, and why 400 m ≠ ¼ mile.
  - Worked example: the GTI. Partly completed: the Model 3 RWD. Independent: the C 300.
  - Transfer task: benchmark a cash-flow or inventory model against published industry medians, with a tolerance derived from the output's elasticity rather than picked.
- **Wording for both slices.** Present the EV mismatch honestly: equal mass is a teaching choice, and the slice can show that mass, traction and rotating inertia each move the result (experiment 3e) without claiming which one is "the" cause.
- **Required "Model Assumptions and Limitations" items:** no rotating inertia, no traction limit, constant $C_{rr}$, $f_1 = 0$, and illustrative clutch and gear constants.

## 15. Unresolved questions

1. Is 1,650 kg meant as curb mass or test mass (curb plus driver)? The code does not say.
2. Every search-record number (section 9.4) needs reading at its primary source. Instrumented quarter-mile data for at least two more single-motor EVs are missing (n = 1 today).
3. The EPA file was read from a third-party mirror. Its authenticity against epa.gov is unchecked, and so is the meaning of the "Axle Ratio" column for EVs (1.00 for Tesla and the i4 eDrive35, 4.47 for the Ioniq 6). The Model 3 RWD row's drive code reads "4-Wheel Drive".
4. The EPA drive code for the Polestar 2 Single Motor reads "All Wheel Drive", while the manufacturer figures describe a rear-drive car. Which row matches which car?
5. The ICE gear ratios, the torque-curve shape (the model's rise to 3,800 rpm is unlike a turbo plateau from ~1,600 rpm), the clutch heat capacity and cooling $\tau$, the 0.3 s shift and the 18,000 rpm limit have no source. Are they worth sourcing, or should they stay labelled "illustrative"?
6. How large are the rotating-inertia and traction-limit effects on 0–100 km/h for this class? Experiment 3e sizes them only with reviewer-assumed μ, axle share and δ; sourced values are needed before either can be ranked against mass.
7. Should validation use the J2263 reference density (1.167 kg/m³) or ISA (1.225 kg/m³) when converting $f_2$ to $C_dA_f$? It is a 5 % difference [DERIVED].
8. Which EPA rows represent each model? The ICE coast-window verdict flips between −9.6 % and −10.0 % with the 330i row choice (experiment 3f).

## Reproduction

- **Command:** `node docs/research/experiments/R2-parameter-bands.mjs` (exit 0 when every gated check passes; section 3 of its output is reported, not gated).
- **Inputs, expected results, actual results, tolerances:** as printed by the experiment (full output below).
- **Software:** Node v22.23.5, TypeScript 7.0.2 (production build only), Linux 6.18 (x86_64). The experiment has no dependencies.
- **Reference data:** the EPA rows are embedded in the script (`EPA` array, plus the alternative rows `ALT_ROWS` used by section 3f). They were extracted from `24-testcar-2025-05.xlsx` with pandas 3.0.5 and openpyxl 3.1.5; the alternative rows were read from the same file (same SHA-256) during the review response. The search-record performance figures are embedded in the `PERF` object, and section 9 names the source of each.
- **Production comparison:** read-only build, then a short CommonJS driver:

```sh
npx tsc src/physics/index.ts --ignoreConfig --outDir /tmp/r2/prod --module commonjs --target es2022
echo '{"type":"commonjs"}' > /tmp/r2/prod/package.json
```

```js
// prod2.cjs: coast time and 402.336 m crossings (0-60 mph used the same pattern)
const p = require('/tmp/r2/prod/index.js');
let s = p.createSimulationStore({ initialControls: { throttle: 0 } }); s.setVehicleSpeed(30);
let st = s.getMutableState(); let n = 0;
while (st.ev.velocityMps > 0 && n < 400 * 60) { s.step(p.FIXED_DT); n++; }
console.log('coast ev', st.ev.distanceM, st.timeS);
s = p.createSimulationStore({ initialControls: { throttle: 1 } }); st = s.getMutableState();
const L = 402.336; const r = {};
for (let i = 0; i < 30 * 60; i++) {
  const t0 = st.timeS;
  const d = { ice: st.ice.distanceM, ev: st.ev.distanceM }, v = { ice: st.ice.velocityMps, ev: st.ev.velocityMps };
  s.step(p.FIXED_DT);
  for (const c of ['ice', 'ev']) if (r[c] === undefined && st[c].distanceM >= L) {
    const f = (L - d[c]) / (st[c].distanceM - d[c]);
    r[c] = { t: t0 + f * p.FIXED_DT, v: v[c] + (st[c].velocityMps - v[c]) * f };
  }
}
console.log('402.336', JSON.stringify(r));
```

Output at 960fbb1: `coast ev 2173.8898318057813 176.05000000003224`; `402.336 {"ev":{"t":13.392910334415651,"v":47.55323405609407},"ice":{"t":14.213124907580353,"v":44.24289894337953}}`. The 0–60 mph crossings were 4.765901009342679 s (EV) and 5.691776026375332 s (ICE), and the ICE torque-curve maximum power was 187,186.6 W at 6,500 rpm (scan from 800 to 6,800 rpm in 10 rpm steps).

### Experiment output

```text
R2 parameter bands: node v22.23.5

Inputs (workbench constants at 960fbb1):
  {"m":1650,"cd":0.28,"area":2.3,"crr":0.012,"rho":1.225,"g":9.81,"r":0.32,"etaEv":0.95,"gEv":9,"tauEv":400,"baseRpm":4500,"maxRpm":18000}

1. Self-checks against production (T0 baselines / production build at 960fbb1) and analytic oracles
  PASS  EV 0-100 km/h (s), production baseline
        expected 5.025221808 s  actual 5.025221808 s  |diff| 0.000000000  tol 1.000e-6
  PASS  EV 400 m elapsed time (s), production baseline
        expected 13.343745140 s  actual 13.343745140 s  |diff| 0.000000000  tol 1.000e-6
  PASS  EV 400 m trap speed (m/s), production baseline
        expected 47.473207166 m/s  actual 47.473207166 m/s  |diff| 0.000000000  tol 1.000e-6
  PASS  Coast-down 30 m/s to rest, distance (m), production build
        expected 2173.889831806 m  actual 2173.889831806 m  |diff| 0.000000000  tol 1.000e-6
  PASS  Coast-down 30 m/s to rest, time (s), production build
        expected 176.050000000 s  actual 176.050000000 s  |diff| 0.000000000  tol 1.000e-6
  PASS  Coast-down distance vs closed form (O(dt) error, tol 0.2 m as in T0 oracle)
        expected 2174.044424096 m  actual 2173.889831806 m  |diff| 0.154592290  tol 0.200000000
  PASS  Coast-down time vs closed form (stop quantised to one 1/60 s step + O(dt), tol 0.05 s)
        expected 176.048945695 s  actual 176.050000000 s  |diff| 0.001054305  tol 0.050000000
  PASS  EV 0-100 km/h timestep sensitivity 60 Hz vs 240 Hz (tol 0.5 % of value)
        expected 5.028761047 s  actual 5.025221808 s  |diff| 0.003539239  tol 0.025143805
  PASS  Coast-down distance timestep sensitivity 60 Hz vs 240 Hz (tol 0.5 % of value)
        expected 2174.005776014 m  actual 2173.889831806 m  |diff| 0.115944209  tol 10.870028880

2. One-at-a-time bands (low .. high) and elasticities E = (dy/y)/(dp/p) at +/-1 %

  m = 1650 kg; band 1588 .. 2155 [EPA ETW span of the 8 reference vehicles (MY2024 test car list)]
    EV 0-100 km/h            4.832 ..     6.610 s    (  -3.8 % ..   31.5 %)  E = 1.023
    EV 400 m ET             13.152 ..    14.796 s    (  -1.4 % ..   10.9 %)  E = 0.379
    EV 400 m trap           48.026 ..    43.692 m/s  (   1.2 % ..   -8.0 %)  E = -0.304
    coast 30->0 dist      2142.362 ..  2390.642 m    (  -1.5 % ..   10.0 %)  E = 0.378
    coast 30->0 time       174.400 ..   187.217 s    (  -0.9 % ..    6.3 %)  E = 0.246
    coast 115->15 km/h     144.881 ..   158.752 s    (  -1.2 % ..    8.2 %)  E = 0.316

  cd = 0.28 -; band 0.23 .. 0.3 [illustrative]
    EV 0-100 km/h            5.011 ..     5.031 s    (  -0.3 % ..    0.1 %)  E = 0.016
    EV 400 m ET             13.304 ..    13.360 s    (  -0.3 % ..    0.1 %)  E = 0.017
    EV 400 m trap           47.855 ..    47.322 m/s  (   0.8 % ..   -0.3 %)  E = -0.045
    coast 30->0 dist      2334.252 ..  2117.053 m    (   7.4 % ..   -2.6 %)  E = -0.378
    coast 30->0 time       184.333 ..   173.067 s    (   4.7 % ..   -1.7 %)  E = -0.246
    coast 115->15 km/h     155.624 ..   143.451 s    (   6.1 % ..   -2.2 %)  E = -0.316

  area = 2.3 m^2; band 2.1 .. 2.4 [illustrative]
    EV 0-100 km/h            5.018 ..     5.029 s    (  -0.1 % ..    0.1 %)  E = 0.016
    EV 400 m ET             13.324 ..    13.353 s    (  -0.1 % ..    0.1 %)  E = 0.017
    EV 400 m trap           47.658 ..    47.381 m/s  (   0.4 % ..   -0.2 %)  E = -0.045
    coast 30->0 dist      2248.441 ..  2138.852 m    (   3.4 % ..   -1.6 %)  E = -0.378
    coast 30->0 time       179.917 ..   174.217 s    (   2.2 % ..   -1.0 %)  E = -0.246
    coast 115->15 km/h     150.840 ..   144.683 s    (   2.9 % ..   -1.3 %)  E = -0.316

  crr = 0.012 -; band 0.005 .. 0.013 [EPA f0/(m g) span of the 8 references, an upper bound on tyre Crr]
    EV 0-100 km/h            4.961 ..     5.035 s    (  -1.3 % ..    0.2 %)  E = 0.022
    EV 400 m ET             13.263 ..    13.355 s    (  -0.6 % ..    0.1 %)  E = 0.010
    EV 400 m trap           47.859 ..    47.418 m/s  (   0.8 % ..   -0.1 %)  E = -0.014
    coast 30->0 dist      3521.644 ..  2067.233 m    (  62.0 % ..   -4.9 %)  E = -0.622
    coast 30->0 time       328.633 ..   165.650 s    (  86.7 % ..   -5.9 %)  E = -0.753
    coast 115->15 km/h     252.940 ..   138.775 s    (  72.5 % ..   -5.4 %)  E = -0.685

  rho = 1.225 kg/m^3; band 1.164 .. 1.292 [ideal gas at 101.325 kPa, 30 C .. 0 C (derived)]
    EV 0-100 km/h            5.021 ..     5.030 s    (  -0.1 % ..    0.1 %)  E = 0.016
    EV 400 m ET             13.333 ..    13.356 s    (  -0.1 % ..    0.1 %)  E = 0.017
    EV 400 m trap           47.579 ..    47.358 m/s  (   0.2 % ..   -0.2 %)  E = -0.045
    coast 30->0 dist      2215.816 ..  2130.038 m    (   1.9 % ..   -2.0 %)  E = -0.378
    coast 30->0 time       178.233 ..   173.750 s    (   1.2 % ..   -1.3 %)  E = -0.246
    coast 115->15 km/h     149.013 ..   144.185 s    (   1.6 % ..   -1.7 %)  E = -0.316

  g = 9.81 m/s^2; band 9.78 .. 9.83 [latitude variation (not sourced in this report)]
    EV 0-100 km/h            5.025 ..     5.025 s    (  -0.0 % ..    0.0 %)  E = 0.022
    EV 400 m ET             13.343 ..    13.344 s    (  -0.0 % ..    0.0 %)  E = 0.010
    EV 400 m trap           47.475 ..    47.472 m/s  (   0.0 % ..   -0.0 %)  E = -0.014
    coast 30->0 dist      2178.032 ..  2171.138 m    (   0.2 % ..   -0.1 %)  E = -0.622
    coast 30->0 time       176.450 ..   175.783 s    (   0.2 % ..   -0.2 %)  E = -0.753
    coast 115->15 km/h     146.965 ..   146.453 s    (   0.2 % ..   -0.1 %)  E = -0.685

  r = 0.32 m; band 0.3 .. 0.34 [16-19 in passenger tyres from size codes (derived)]
    EV 0-100 km/h            4.861 ..     5.200 s    (  -3.3 % ..    3.5 %)  E = 0.539
    EV 400 m ET             13.208 ..    13.487 s    (  -1.0 % ..    1.1 %)  E = 0.167
    EV 400 m trap           47.519 ..    47.421 m/s  (   0.1 % ..   -0.1 %)  E = -0.017
    coast 30->0 dist      2173.890 ..  2173.890 m    (   0.0 % ..    0.0 %)  E = 0.000
    coast 30->0 time       176.050 ..   176.050 s    (   0.0 % ..    0.0 %)  E = 0.000
    coast 115->15 km/h     146.657 ..   146.657 s    (   0.0 % ..    0.0 %)  E = 0.000

  etaEv = 0.95 -; band 0.9 .. 0.97 [illustrative]
    EV 0-100 km/h            5.316 ..     4.918 s    (   5.8 % ..   -2.1 %)  E = -1.039
    EV 400 m ET             13.633 ..    13.234 s    (   2.2 % ..   -0.8 %)  E = -0.396
    EV 400 m trap           46.587 ..    47.819 m/s  (  -1.9 % ..    0.7 %)  E = 0.348
    coast 30->0 dist      2173.890 ..  2173.890 m    (   0.0 % ..    0.0 %)  E = 0.000
    coast 30->0 time       176.050 ..   176.050 s    (   0.0 % ..    0.0 %)  E = 0.000
    coast 115->15 km/h     146.657 ..   146.657 s    (   0.0 % ..    0.0 %)  E = 0.000

  gEv = 9 -; band 8.67 .. 9.99 [EPA axle-ratio column, Polestar 2 .. BMW i4 eDrive40]
    EV 0-100 km/h            5.130 ..     4.770 s    (   2.1 % ..   -5.1 %)  E = -0.540
    EV 400 m ET             13.430 ..    13.132 s    (   0.6 % ..   -1.6 %)  E = -0.167
    EV 400 m trap           47.442 ..    47.543 m/s  (  -0.1 % ..    0.1 %)  E = 0.017
    coast 30->0 dist      2173.890 ..  2173.890 m    (   0.0 % ..    0.0 %)  E = 0.000
    coast 30->0 time       176.050 ..   176.050 s    (   0.0 % ..    0.0 %)  E = 0.000
    coast 115->15 km/h     146.657 ..   146.657 s    (   0.0 % ..    0.0 %)  E = 0.000

  tauEv = 400 N*m; band 350 .. 490 [Ioniq 6 LR RWD .. Polestar 2 SM (search records)]
    EV 0-100 km/h            5.775 ..     4.073 s    (  14.9 % ..  -18.9 %)  E = -1.039
    EV 400 m ET             14.073 ..    12.322 s    (   5.5 % ..   -7.7 %)  E = -0.396
    EV 400 m trap           45.311 ..    50.938 m/s  (  -4.6 % ..    7.3 %)  E = 0.348
    coast 30->0 dist      2173.890 ..  2173.890 m    (   0.0 % ..    0.0 %)  E = 0.000
    coast 30->0 time       176.050 ..   176.050 s    (   0.0 % ..    0.0 %)  E = 0.000
    coast 115->15 km/h     146.657 ..   146.657 s    (   0.0 % ..    0.0 %)  E = 0.000

  baseRpm = 4500 rpm; band 4288 .. 5013 [P/tau of the EV references (derived)]
    EV 0-100 km/h            5.153 ..     4.786 s    (   2.5 % ..   -4.8 %)  E = -0.499
    EV 400 m ET             13.494 ..    13.028 s    (   1.1 % ..   -2.4 %)  E = -0.229
    EV 400 m trap           46.718 ..    49.195 m/s  (  -1.6 % ..    3.6 %)  E = 0.332
    coast 30->0 dist      2173.890 ..  2173.890 m    (   0.0 % ..    0.0 %)  E = 0.000
    coast 30->0 time       176.050 ..   176.050 s    (   0.0 % ..    0.0 %)  E = 0.000
    coast 115->15 km/h     146.657 ..   146.657 s    (   0.0 % ..    0.0 %)  E = 0.000

  Elasticity sanity checks (signs fixed by the equations of motion):
  PASS  heavier car is slower to 100 km/h (E[m][t100] > 0)  (E = 1.023)
  PASS  more torque is quicker to 100 km/h (E[tauEv][t100] < 0)  (E = -1.039)
  PASS  more rolling resistance shortens the coast-down (E[crr][coastX] < 0)  (E = -0.622)
  PASS  more drag shortens the coast-down (E[cd][coastX] < 0)  (E = -0.378)
  PASS  Cd and A enter only as the product Cd*A (equal elasticities)  (-0.378256 vs -0.378256)
  PASS  tau and eta enter only as the product tau*eta (equal elasticities on every output)  (t100: -1.038916 vs -1.038916)
  PASS  drivetrain constants do not affect the coast-down (no drag torque modelled)

3. Class comparison (NOT gated: findings for the report)

  3a. EPA road-load references, coasted with the same integrator at ETW mass
      name                                   m kg   f0 N  f1 N/(m/s) f2 kg/m  W/kg  30->0 m  30->0 s  115->15 s
      Tesla Model 3 RWD                       1928  120.2     2.859   0.2716    99     3232    276.8     221.8
      Hyundai Ioniq 6 Long range RWD (18 in)  2041  106.6     1.493   0.3546    82     3600    320.2     252.0
      BMW i4 eDrive35 Gran Coupe (18 in)      2155  141.9     0.299   0.3601    98     3492    293.0     239.3
      Polestar 2 Single Motor                 2155  158.8     1.099   0.3724   102     3089    258.4     211.0
      Volkswagen GTI 6MT                      1588  114.2     4.222   0.3820   113     2253    206.3     158.4
      BMW 330i Sedan (RWD)                    1758  229.1    -1.025   0.4314   108     2115    167.9     141.6
      Mercedes-Benz C 300 (RWD)               1928  155.0     0.540   0.4093    99     2782    235.3     191.2
      Mazda3 2.5 L 227 hp (6AT)               1701  139.6     2.681   0.3721   100     2403    208.6     166.1
      Workbench model (both cars)             1650  194.2     0.000   0.3945   114     2174    176.1     146.7

  3b. Model vs class median (reference spread in brackets)
      EV 0-100 km/h (s)                            model    5.025  ref median    6.150 (n=4, 6.00..7.40)  diff  -18.3 %  tol +/-10 %  OUTSIDE
      EV 0-60 mph (s)                              model    4.766  ref median    5.900 (n=3, 5.80..6.20)  diff  -19.2 %  tol +/-10 %  OUTSIDE
      EV 1/4 mile ET at 402.336 m (s) [n=1]        model   13.393  ref median   14.800 (n=1, 14.80..14.80)  diff   -9.5 %  tol +/-10 %  WITHIN
      EV 1/4 mile trap at 402.336 m (m/s) [n=1]    model   47.553  ref median   42.469 (n=1, 42.47..42.47)  diff   12.0 %  tol +/-10 %  OUTSIDE
      EV coast-down 30->0 distance (m)             model 2173.890  ref median 3362.062 (n=4, 3088.89..3599.95)  diff  -35.3 %  tol +/-10 %  OUTSIDE
      EV coast-down 30->0 time (s)                 model  176.050  ref median  284.858 (n=4, 258.43..320.15)  diff  -38.2 %  tol +/-10 %  OUTSIDE
      EV coast-down 115->15 km/h time (s)          model  146.657  ref median  230.526 (n=4, 211.01..252.00)  diff  -36.4 %  tol +/-10 %  OUTSIDE
      EV road-load force at 50 km/h (N)            model  270.328  ref median  213.897 (n=4, 195.70..245.85)  diff   26.4 %  tol +/-10 %  OUTSIDE
      EV road-load force at 80 km/h (N)            model  389.028  ref median  322.099 (n=4, 314.84..367.06)  diff   20.8 %  tol +/-10 %  OUTSIDE
      EV road-load force at 110 km/h (N)           model  562.513  ref median  485.243 (n=4, 461.07..540.00)  diff   15.9 %  tol +/-10 %  OUTSIDE
      ICE 0-100 km/h (s) [production]              model    6.011  ref median    6.000 (n=3, 5.80..6.40)  diff    0.2 %  tol +/-10 %  WITHIN
      ICE 0-60 mph (s) [production]                model    5.692  ref median    5.595 (n=4, 5.30..6.50)  diff    1.7 %  tol +/-10 %  WITHIN
      ICE 1/4 mile ET at 402.336 m (s) [production] model   14.213  ref median   14.135 (n=4, 14.00..14.60)  diff    0.6 %  tol +/-10 %  WITHIN
      ICE 1/4 mile trap at 402.336 m (m/s) [production] model   44.243  ref median   44.302 (n=3, 43.81..44.44)  diff   -0.1 %  tol +/-10 %  WITHIN
      ICE coast-down 30->0 distance (m)            model 2173.890  ref median 2327.913 (n=4, 2114.82..2782.17)  diff   -6.6 %  tol +/-10 %  WITHIN
      ICE coast-down 30->0 time (s)                model  176.050  ref median  207.458 (n=4, 167.92..235.30)  diff  -15.1 %  tol +/-10 %  OUTSIDE
      ICE coast-down 115->15 km/h time (s)         model  146.657  ref median  162.249 (n=4, 141.58..191.24)  diff   -9.6 %  tol +/-10 %  WITHIN
      ICE road-load force at 50 km/h (N)           model  270.328  ref median  247.567 (n=4, 241.44..298.06)  diff    9.2 %  tol +/-10 %  WITHIN
      ICE road-load force at 80 km/h (N)           model  389.028  ref median  389.787 (n=4, 369.12..419.33)  diff   -0.2 %  tol +/-10 %  WITHIN
      ICE road-load force at 110 km/h (N)          model  562.513  ref median  584.370 (n=4, 553.65..600.51)  diff   -3.7 %  tol +/-10 %  WITHIN

  3c. What-if: EV at the median EV reference ETW, other constants unchanged
      m = 2097.9 kg: 0-100 km/h 6.429 s, 0-60 mph 6.096 s, 402.336 m 14.693 s at 44.14 m/s
      EV 0-100 km/h at median EV ETW (s)           model    6.429  ref median    6.150 (n=4, 6.00..7.40)  diff    4.5 %  tol +/-10 %  WITHIN

  3d. What-if: two-term road load fitted to the class medians (m = median ETW, Crr = median f0/(m g), k = median f2)
      EV: m 2097.9 kg, Crr 0.00653, f2 0.3573 kg/m (Cd*A 0.583 m^2)
      EV coast-down 115->15 km/h, class-median fit (s) model  246.165  ref median  230.526 (n=4, 211.01..252.00)  diff    6.8 %  tol +/-10 %  WITHIN
      ICE: m 1729.3 kg, Crr 0.00828, f2 0.3956 kg/m (Cd*A 0.646 m^2)
      ICE coast-down 115->15 km/h, class-median fit (s) model  190.269  ref median  162.249 (n=4, 141.58..191.24)  diff   17.3 %  tol +/-10 %  OUTSIDE

  3e. Competing hypotheses for the EV 0-100 km/h gap (class median 6.15 s; model P_base 188.5 kW)
      baseline (1,650 kg, no traction cap, no rotating inertia)                      0-100 5.025 s  diff  -18.3 %  OUTSIDE +/-10 %
      mass: 1,760 kg (Model 3 RWD kerb, search record)                               0-100 5.368 s  diff  -12.7 %  OUTSIDE +/-10 %
      mass: 1,835 kg (kerb + 75 kg driver; driver mass is a reviewer assumption)     0-100 5.603 s  diff   -8.9 %  WITHIN +/-10 %
      mass: 1,927.8 kg (Model 3 RWD ETW, EPA)                                        0-100 5.894 s  diff   -4.2 %  WITHIN +/-10 %
      mass: 2,097.9 kg (median EV ETW, EPA)                                          0-100 6.429 s  diff    4.5 %  WITHIN +/-10 %
      traction: mu 1.0, drive-axle share 0.50 (reviewer assumption)                  0-100 6.044 s  diff   -1.7 %  WITHIN +/-10 %
      traction: mu 1.0, drive-axle share 0.55 (reviewer assumption)                  0-100 5.627 s  diff   -8.5 %  WITHIN +/-10 %
      rotating inertia: delta 0.03 (reviewer assumption)                             0-100 5.176 s  diff  -15.8 %  OUTSIDE +/-10 %
      rotating inertia: delta 0.05 (reviewer assumption)                             0-100 5.277 s  diff  -14.2 %  OUTSIDE +/-10 %
      power: P_base = median EV rated power 201.0 kW                                 0-100 4.702 s  diff  -23.5 %  OUTSIDE +/-10 %
      power: P_base = lowest EV rated power 167.8 kW (Ioniq 6)                       0-100 5.673 s  diff   -7.8 %  WITHIN +/-10 %
      combined: 1,835 kg + delta 0.03                                                0-100 5.771 s  diff   -6.2 %  WITHIN +/-10 %
      combined: share 0.55 + delta 0.03                                              0-100 5.796 s  diff   -5.8 %  WITHIN +/-10 %

  3e gated consistency checks (hypothesis harness vs the rest of this script and the reviewer's production runs):
  PASS  3e baseline reproduces section 1 EV 0-100 km/h
        expected 5.025221808 s  actual 5.025221808 s  |diff| 0.000000000  tol 1.000e-12
  PASS  3e median-ETW mass reproduces section 3c
        expected 6.429175423 s  actual 6.429175423 s  |diff| 0.000000000  tol 1.000e-12
  PASS  3e mass 1,835 kg vs reviewer production run (5.603 s, quoted to 1 ms)
        expected 5.603000000 s  actual 5.603095823 s  |diff| 9.582e-5  tol 6.000e-4
  PASS  3e traction share 0.50 vs reviewer production run (6.044 s)
        expected 6.044000000 s  actual 6.043533422 s  |diff| 4.666e-4  tol 6.000e-4
  PASS  3e traction share 0.55 vs reviewer production run (5.627 s)
        expected 5.627000000 s  actual 5.626738606 s  |diff| 2.614e-4  tol 6.000e-4
  PASS  3e delta 0.03 vs reviewer production run (5.176 s)
        expected 5.176000000 s  actual 5.176120067 s  |diff| 1.201e-4  tol 6.000e-4
  PASS  3e delta 0.05 vs reviewer production run (5.277 s)
        expected 5.277000000 s  actual 5.276719014 s  |diff| 2.810e-4  tol 6.000e-4
  PASS  3e higher reference power cannot explain a model that is too quick (P_med run is quicker than baseline)  (4.702 s < 5.025 s)

  3f. ICE coast-down 115->15 km/h verdict vs EPA row choice
      rows: as in 3a                               model  146.657  ref median  162.249 (n=4, 141.58..191.24)  diff   -9.6 %  tol +/-10 %  WITHIN
      rows: BMW 330i Sedan alt                     model  146.657  ref median  163.042 (n=4, 158.36..191.24)  diff  -10.0 %  tol +/-10 %  OUTSIDE
      rows: Mazda3 2.5 L 227 hp alt                model  146.657  ref median  160.635 (n=4, 141.58..191.24)  diff   -8.7 %  tol +/-10 %  WITHIN
      rows: BMW 330i Sedan alt + Mazda3 2.5 L 227 hp alt model  146.657  ref median  161.428 (n=4, 158.36..191.24)  diff   -9.1 %  tol +/-10 %  WITHIN
      330i code-31 row alone: 159.9 s; Mazda3 alt row alone: 162.9 s

  3g. Quarter-mile ET with 0.3 s rollout added back to every reference ([UNVERIFIED] size and applicability)
      EV 1/4 mile ET, refs + rollout [n=1]         model   13.393  ref median   15.100 (n=1, 15.10..15.10)  diff  -11.3 %  tol +/-10 %  OUTSIDE
      ICE 1/4 mile ET, refs + rollout [production] model   14.213  ref median   14.435 (n=4, 14.30..14.90)  diff   -1.5 %  tol +/-10 %  WITHIN
      rollout as a share of the ICE reference median ET: 2.12 %

  Distances: workbench QUARTER_MILE_M = 400 m; US quarter mile = 402.336 m (diff -0.58 %).
  EV at 400 m: 13.344 s at 47.47 m/s; at 402.336 m: 13.393 s at 47.55 m/s.

ALL GATED CHECKS PASS
```

## Independent review

Written by a reviewer who did not author the report and who tried to refute it: derivations, dimensions, parameter conventions, every reachable reference, every number (by re-running the experiment), alternative explanations, and whether the evidence supports the recommendation.

### Reviewer findings

Reviewer: an independent Claude session that did not write this report, 2026-12-13. Scratch work was done in `/tmp/r2review/` and nothing outside this section was changed. Reviewer-assumed values are marked *(reviewer assumption, unsourced)* and must not be read as evidence.

1. **[note] The numbers reproduce, from the experiment and from production.** Running `node docs/research/experiments/R2-parameter-bands.mjs` exits 0, and its output is byte-identical to "Experiment output" above (`diff` is empty). A read-only production build (`npx tsc src/physics/index.ts --ignoreConfig --outDir /tmp/r2review/phys --module commonjs --target es2022`) driven through `createSimulationStore` gives exactly the section 3 values: EV 0–100 km/h 5.025221808 s, ICE 6.010885442 s, 0–60 mph 4.765901 s and 5.691776 s, 400 m 13.343745 s at 47.4732 m/s (EV) and 14.160276 s at 44.1605 m/s (ICE), 402.336 m 13.392910 s and 14.213125 s, coast 30 m/s → 0 2,173.8898 m in 176.05 s, and the 115 → 15 km/h window 146.657 s. A separate loop built on production `computeLongitudinalForces`, `integrateLongitudinal` and `stepEvDrivetrain`, with `VEHICLE_PARAMS` overridden, reproduces the one-at-a-time results for three constants. Mass: E = 1.023 / 0.379 / −0.303 / 0.316 on t100 / ET / trap / J-window, with bands −3.8…+31.5 % (t100) and −1.2…+8.2 % (window). $C_{rr}$: E(window) = −0.685, band +72.5…−5.4 %. $C_d$: E(window) = −0.316, band +6.1…−2.2 %. The closed forms (coast distance and time, the 115 → 15 km/h window at 146.666 s, the tanh launch), the lbf/mph → SI factors, the force values in section 13.1 (270.328, 389.028 and 562.513 N) and Examples 1–7 all check out. The section 7 and 11 tolerance arithmetic uses EV elasticities only. The same check on the ICE gives E(t100, m) = 0.955, E(ET, m) = 0.354 and E(trap, m) = −0.319, so the ±5 % quarter-mile reasoning holds for the ICE too, but the report should state this.
2. **[blocking] The causal claim "The cause is the shared mass" (section 1, which drives decision 12.4(a) and option B's "≈ 2,100 kg") is not established.** It depends on an unstated mass convention, and it ignores two alternative causes the report itself lists as unquantified. (a) *Convention.* The model mass is compared with EPA ETW, which is roughly curb plus 300 lb rounded up to an inertia class (section 9.5). The reference 0–100 km/h times, however, were measured at curb plus driver. Section 15 Q1 leaves open whether 1,650 kg is curb or test mass. Production physics with only the mass changed gives a 0–100 km/h time and deviation from the 6.15 s median of 5.368 s (−12.7 %) at the Model 3 RWD's own search-record kerb mass of 1,760 kg, 5.603 s (−8.9 %, *inside* ±10 %) at 1,835 kg (kerb plus a 75 kg driver, *reviewer assumption, unsourced*), 5.895 s (−4.2 %) at 1,928 kg and 6.430 s (+4.5 %) at 2,098 kg. So the size of the "mass gap" (14 % vs about 4–6 %) and the option B mass both depend on the convention. (b) *Traction.* At 1,650 kg, capping the EV wheel force at μ × rear-axle share × mg, with μ = 1.0 and a 0.50–0.55 share *(reviewer assumption, unsourced)*, gives 6.044 s (−1.7 %) and 5.627 s (−8.5 %). The unmodelled traction limit alone can therefore close most or all of the gap. (c) *Rotating inertia.* With δ = 3–5 % *(reviewer assumption, unsourced)* the time is 5.176–5.277 s (−15.8 to −14.2 %). Requested change: restate the EV result as "18 % quick; mass, traction limit and rotating inertia are candidate causes, not separated here", state the mass convention used in every comparison (Example 5, 9.1, 3c, option B), and either quantify (b) and (c) or remove the single-cause wording before the owner decides 12.4(a).
3. **[should-fix] "ICE: validated in class" may come from compensating errors, and the report does not say so.** The model ICE has 114 W/kg, above every ICE reference (99–113 W/kg at ETW). It has no traction limit (13,167 N in 1st gear on a 16,187 N car, with front-drive references such as the GTI) and no rotating inertia. Each of these should make the model *quicker* than the class, yet it lands on the median (+0.2 %). The agreement therefore depends on constants the report labels illustrative: a torque curve that rises to 3,800 rpm instead of a turbo plateau, the gear ratios, the 0.3 s shift and the launch slip to 2,800 rpm. The tested-acceleration references also mix AWD variants (330i xDrive, C 300 4Matic, Mazda3 Turbo AWD) with RWD/FWD EPA rows. Requested change: call the ICE result "matches the class median; the agreement is not attributable to sourced constants", and carry this into options A and 12.1.
4. **[should-fix] Rollout also affects the quarter-mile ET, which section 12 gates at ±5 %.** Section 12 makes 0–60 mph "report only" because of rollout, but the same convention applies to every standing-start time from US magazines. A web search found secondary sources that quote Car and Driver as saying it subtracts rollout from all its standing-start times, typically about 0.3 s ([Wikipedia, "Rollout (drag racing)"](https://en.wikipedia.org/wiki/Rollout_(drag_racing)), and a forum quote of Car and Driver at `https://mbworld.org/forums/c63-amg-w206/876244-c-d-short-test.html`, both accessed 2026-12-13; secondhand, primary page not read). That is about 2 % of a 14.1 s ET, or about 40 % of the proposed ±5 % band, so the bias goes into the gated metric. Requested change: either mark which ET references subtract rollout and correct for it, or widen the ET tolerance or make it report-only on the same reasoning as 0–60 mph.
5. **[should-fix] The ICE coast-window verdict depends on which EPA row is used, and the row-selection rule is not justified.** The mirror has a second RWD 330i Sedan row with procedure code 31 ("Federal fuel 3-day exhaust"), which comes before the code-21 row: $A$ = 44.6 lbf, $B$ = −0.126 lbf/mph, $C$ = 0.01891 lbf/mph². Its 115 → 15 km/h coast is 159.9 s instead of 141.6 s. With it, the ICE median becomes 163.04 s and the model's deviation becomes **−10.05 % (OUTSIDE)** instead of −9.6 % (WITHIN). The Mazda3 also has two 227 hp FWD 6AT rows ($A$ = 31.377 or 30.620 lbf; coast 166.1 or 162.9 s). Section 11 already admits that ±10 % "cannot distinguish a model that is in class from one at the class edge". Requested change: justify the 21/81/86 rule (or use all standard rows per model), and report the ICE coast-window result as borderline, not as a pass, in sections 1, 8 and 12.4(b).
6. **[should-fix] Confidence "H" is given to an unauthenticated third-party mirror.** The reviewer downloaded the mirror and reproduced its SHA-256 (`e3a5378f…a6f9`). The file has 4,277 rows and 67 columns in the EPA test-car-list schema. All eight embedded `EPA` rows in the script match it exactly (ETW, A, B, C, rated hp, procedure code). However, `www.epa.gov` was unreachable from the review session too (proxy 403 / ENOTFOUND), so the mirror is still unauthenticated. It sits in a student project folder named "EPA Data Cleaning/Raw Data", where hand edits cannot be ruled out. Section 9.2 defines H as "read in full from a primary *or mirrored primary* file", which treats provenance as equivalent to authenticity. Requested change: rate every EPA-derived value M (or add a separate "unauthenticated" flag) until the file is checksummed against epa.gov, as recommendation 12.5 already requires.
7. **[note] EPA drive codes for the EVs.** The Tesla Model 3 RWD row reads "4-Wheel Drive" in the mirror (axle ratio 1.00). The report flags the Polestar 2's AWD code (section 15 Q4) but not Tesla's. The i4 eDrive35 also reads 1.00, so the 8.67–9.99 $G$ band comes from other variants (eDrive40, M50, Polestar). This is consistent with the report's caution about the column, but it should be stated per vehicle.
8. **[note] No search-record figure in section 9.4 could be confirmed.** WebFetch of `www.epa.gov` and `www.0-60specs.com` failed (host not allowed) in the review session as well. The section 9.4 and 9.2 "L" values therefore stay unconfirmed by the reviewer, as the report says. The EV quarter-mile comparison (n = 1) uses the Ioniq 6 LR RWD, the lowest power-to-mass EV reference (82 W/kg). This biases the EV ET and trap comparison towards "too quick".
9. **[note] Notation and code-comment mismatch.** $A$ means both frontal area and the EPA coefficient (section 5), and $A'$ appears in the launch formula. Consider $A_f$ for the area. `integrateLongitudinal` in `src/physics/vehicleDynamics.ts` is commented "Semi-implicit Euler", but the force comes from the start-of-step speed, so the report's description (explicit Euler for $v$, trapezoid for $x$) is the correct one. The code comment is misleading and is worth a separate docs fix.

### Author responses

Written by the report's author, 2026-12-13, after re-running the experiment (exit 0) with the new sections 3e–3g. Values attributed to the reviewer's assumptions (μ, axle share, δ, a 75 kg driver) are used only to size hypotheses and are labelled so wherever they appear.

1. **Accepted.** The ICE elasticities from the reviewer's production run (E(t100, m) = 0.955, E(ET, m) = 0.354, E(trap, m) = −0.319) are now stated next to the EV values in the section 12 tolerance table, so the ±10 % and ±5 % reasoning is shown to hold for both powertrains. They are attributed to the reviewer, because this experiment does not re-implement the ICE.
2. **Accepted.** "The cause is the shared mass" is withdrawn. Experiment section 3e (new) runs the four candidate causes separately and in two combinations, with gated checks that the harness reproduces the reviewer's production results to under 1 ms (5.603, 6.044, 5.627, 5.176 and 5.277 s) and section 3c exactly. Mass: −12.7 % at 1,760 kg, −8.9 % at 1,835 kg, −4.2 % at 1,927.8 kg and +4.5 % at 2,097.9 kg. Traction (μ = 1.0, share 0.50–0.55): −1.7 % to −8.5 %. Rotating inertia (δ = 3–5 %): −15.8 % to −14.2 %. Power: the model's 188.5 kW is below the median EV rated power (201.0 kW → −23.5 %), so power explains the gap only against the lowest reference (167.8 kW → −7.8 %). Section 1, sections 6.1, 6.2 and 6.4, Example 5, the new "Mass convention" paragraph in 9.1, options B and F, decision 12.4(a), section 14 and Q6 now state the ETW convention and present the causes as competing hypotheses. Decision 12.4(a) now asks for the conventions first and recommends no single cause.
3. **Accepted.** The ICE result is now "matches the class median; the agreement is not attributable to sourced constants" in section 1, the reading of section 8, option A and the new decision 12.4(c), with the power-to-mass, traction, inertia and AWD-mix reasons.
4. **Accepted.** The rollout figure (about 0.3 s) is cited only as the reviewer's secondhand source and is tagged [UNVERIFIED]. The quarter-mile ET tolerance is now "±5 % once each reference's rollout convention is known; report only until then" (sections 1 and 12). Experiment 3g (new) shows the effect of adding 0.3 s back to every ET reference: ICE −1.5 % instead of +0.6 %; EV −11.3 % instead of −9.5 %. Trap speed keeps ±5 %, with the reason stated.
5. **Accepted.** The author re-read the mirror and confirmed both alternative rows. Section 9.3 now calls the first-standard-row rule a convenience, not a justified choice, and lists the alternative 330i (procedure 31) and Mazda3 rows. Experiment 3f (new) gives −9.6 %, −10.0 %, −8.7 % and −9.1 % for the four combinations. The ICE coast window is reported as borderline in sections 1, 8 and 12.4(b), recommendation 12.5 asks for a fixed row rule, and Q8 is new.
6. **Accepted.** The confidence scale in 9.2 now reserves H for laws, standard values and the workbench code. Every value from the EPA file is M, including the ETW range and the axle-ratio range, until the file is checksummed against epa.gov. Section 9.3 records the reviewer's matching SHA-256 and rows, and that the author's re-download matched too. The reason for M is stated: a stable checksum is not authenticity.
7. **Accepted.** Confirmed in the mirror: the Model 3 RWD row used reads "4-Wheel Drive" with axle ratio 1.00 (the "Model 3 Long Range RWD" rows read "2-Wheel Drive, Rear" with the same coefficients), and the i4 eDrive35 rows read 1.00. Sections 9.2 (EV reduction row), 9.3 and Q3 now state this per vehicle, and say that the $G$ band comes from variants other than three of the four references.
8. **Accepted.** No search-record figure was confirmed in this response either, so the L ratings stand. The Ioniq 6 bias (the lowest power-to-mass EV, n = 1) is now stated in the section 8 reading and the 9.4 caveats.
9. **Accepted.** The frontal area is now $A_f$ throughout the report, so $A$ always means the EPA coefficient, and the launch formula uses $F_{net}$ instead of $A'$. In the experiment, the header comment now says "explicit (forward) Euler … NOT semi-implicit (symplectic) Euler", and `modelRoadLoad` notes that `area` is $A_f$. The production comment is not changed in this research PR: branch `docs/d1-integrator-terminology` (commit `eee2fef`) already renames it "explicit Euler plus trapezoid".

### Unresolved disagreements

Recorded verbatim. Never resolved silently.

None.
