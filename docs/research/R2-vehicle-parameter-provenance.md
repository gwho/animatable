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

All values are by hand from the equations in section 4. The experiment (`docs/research/experiments/R2-parameter-bands.mjs`) reproduces each one.

**Example 1: road load at 30 m/s** [DERIVED].
$k = 0.5 \cdot 1.225 \cdot 0.28 \cdot 2.3 = 0.39445$ kg/m. Aero: $0.39445 \cdot 30^2 = 355.0$ N. Rolling: $0.012 \cdot 1650 \cdot 9.81 = 194.24$ N. Total: 549.2 N, so the car decelerates at $549.2/1650 = 0.333$ m/s².

**Example 2: EV launch force and corner speed** [DERIVED].
$F_t = 400 \cdot 9 \cdot 0.95 / 0.32 = 10{,}687.5$ N. Initial acceleration: $(10{,}687.5 - 194.24)/1650 = 6.36$ m/s². The base speed $\omega_{base} = 4500 \cdot 2\pi/60 = 471.24$ rad/s maps to $v_{base} = 471.24 \cdot 0.32 / 9 = 16.76$ m/s (60.3 km/h). Corner power: $P_{base} = 400 \cdot 471.24 = 188{,}496$ W, of which $0.95 \cdot 188.5 = 179.1$ kW reaches the wheels. The motor limit of 18,000 rpm maps to $v_{max} = 241$ km/h.

**Example 3: coast-down closed form** [DERIVED].
$m/(2k) = 1650/0.7889 = 2091.52$ m, and $\ln(1 + 355.005/194.238) = \ln 2.82769 = 1.03946$, so $x_{stop} = 2174.04$ m. The 60 Hz integrator stops at 2,173.89 m: the 0.155 m gap is the O(dt) global error of explicit Euler. $t_{stop} = 176.049$ s against 176.050 s simulated; the stop is quantised to one step.

**Example 4: EPA coefficients to SI, Tesla Model 3 RWD (MY2024)** [DERIVED from EMPIRICAL].
The file gives $A = 27.02$ lbf, $B = 0.2873$ lbf/mph, $C = 0.0122$ lbf/mph² and ETW 4,250 lb. So $f_0 = 120.19$ N, $f_1 = 2.859$ N/(m/s), $f_2 = 0.2716$ N/(m/s)² and $m = 1{,}927.8$ kg. If all of $f_2$ were aerodynamic at 1.225 kg/m³, $C_dA_{eff} = 2 \cdot 0.2716 / 1.225 = 0.443$ m², against the workbench's $0.28 \cdot 2.3 = 0.644$ m². If all of $f_0$ were tyre rolling resistance, $C_{rr,eff} = 120.19/(1927.8 \cdot 9.81) = 0.0064$, against 0.012. Both "effective" values are bounds, not separate measurements: $f_0$ also contains driveline drag in neutral, and $f_1$ absorbs part of both effects.

**Example 5: power-to-mass, the variable behind 0–100 km/h** [DERIVED].
Workbench: $188{,}496 / 1650 = 114$ W/kg for both cars. ICE peak power from the torque curve is 187.2 kW at 6,500 rpm (production build; $275 \cdot 6500 \cdot 2\pi/60 = 187.2$ kW). The references use EPA rated hp × 0.7457 kW/hp ÷ ETW: Model 3 RWD $191.6/1927.8 = 99$; Ioniq 6 LR RWD $167.8/2041.2 = 82$; i4 eDrive35 $210.3/2154.6 = 98$; Polestar 2 SM $220.0/2154.6 = 102$; GTI $179.7/1587.6 = 113$; 330i $190.2/1757.7 = 108$; C 300 $190.2/1927.8 = 99$; Mazda3 2.5T $169.3/1701.0 = 100$ W/kg.

**Example 6: EV base speed implied by the references** [DERIVED, assuming a flat-torque, constant-power envelope like the model's].
$n_{base} = P/\tau \cdot 60/(2\pi)$. For the i4 eDrive35 (210 kW, 400 N·m; search record): 5,013 rpm. For the Ioniq 6 LR RWD (168 kW, 350 N·m): 4,584 rpm. For the Polestar 2 SM (220 kW, 490 N·m): 4,287 rpm. The workbench's 4,500 rpm lies inside 4,287–5,013 rpm.

**Example 7: wheel radius from tyre size codes** [DERIVED from the ISO metric size code; the code is a naming convention, so the radius is unloaded and geometric]. $r = (25.4\,d + 2\,w\,a/100)/2000$ m: 205/55R16 → 0.316 m; 225/40R18 → 0.319 m; 225/45R18 → 0.330 m; 235/40R19 → 0.335 m; 245/45R18 → 0.339 m. The loaded rolling radius is a few per cent smaller [APPROX, size not sourced]. 0.32 m is plausible for this class, and the band used is 0.30–0.34 m.

**Example 8: why the 0–100 km/h tolerance needs a different width from the quarter-mile tolerance** [DERIVED from the experiment's elasticities].
$E_{t_{100},m} = 1.02$, $E_{ET,m} = 0.38$ and $E_{trap,m} = -0.30$. A ±10 % band on 0–100 km/h therefore admits about ±10 % error in mass (or power). A ±10 % band on the quarter-mile ET would admit about ±26 % error in mass, and one on trap speed about ±33 %. So "within 10 %" on the quarter mile is a far weaker test than on 0–100 km/h.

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

- **Command:** `node docs/research/experiments/R2-parameter-bands.mjs` (exit 0 when every gated check passes; section 3 of its output is reported, not gated).
- **Inputs, expected results, actual results, tolerances:** as printed by the experiment (full output below).
- **Software:** Node v22.23.5, TypeScript 7.0.2 (production build only), Linux 6.18 (x86_64). The experiment has no dependencies.
- **Reference data:** the EPA rows are embedded in the script (`EPA` array). They were extracted from `24-testcar-2025-05.xlsx` with pandas 3.0.5 and openpyxl 3.1.5. The search-record performance figures are embedded in the `PERF` object, and section 9 names the source of each.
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
      Mazda3 2.5 Turbo (6AT)                  1701  139.6     2.681   0.3721   100     2403    208.6     166.1
      Workbench model (both cars)             1650  194.2     0.000   0.3945   114     2174    176.1     146.7

  3b. Model vs class median (reference spread in brackets)
      EV 0-100 km/h (s)                            model    5.025  ref median    6.150 (n=4, 6.00..7.40)  diff  -18.3 %  tol +/-10 %  OUTSIDE
      EV 0-60 mph (s)                              model    4.766  ref median    5.850 (n=4, 5.80..6.20)  diff  -18.5 %  tol +/-10 %  OUTSIDE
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

  Distances: workbench QUARTER_MILE_M = 400 m; US quarter mile = 402.336 m (diff -0.58 %).
  EV at 400 m: 13.344 s at 47.47 m/s; at 402.336 m: 13.393 s at 47.55 m/s.

ALL GATED CHECKS PASS
```

## Independent review

Written by a reviewer who did not author the report and who tried to refute it: derivations, dimensions, parameter conventions, every reachable reference, every number (by re-running the experiment), alternative explanations, and whether the evidence supports the recommendation.

### Reviewer findings

### Author responses

### Unresolved disagreements

Recorded verbatim. Never resolved silently.
