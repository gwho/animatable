# R3: How do production transmissions inhibit reverse at speed, and what should the workbench model?

- **Issue:** #33
- **Author:** Claude Opus 5.5 (research agent), for the repository owner
- **Investigated SHA:** `960fbb1dae5d9875572b9dcb7d086d4c71bcc090` (`origin/master` on 2026-12-13)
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

- **Finding (current behaviour).** The workbench physics engages R at any speed. From 100 km/h at full throttle the ICE applies −3,281.2 N·m at the wheels, decelerates at 6.52 m/s², stops after 4.35 s and 60.1 m, then drives backwards; it reports 91.9 kW of clutch slip power where a correct power balance gives 415.5 kW (B1). The EV applies −2,062.9 N·m (−4.21 m/s²), stops after 4.70 s and 70.0 m, then reverses; its shaft power is −188.5 kW, which is regeneration by sign, while its phase-sequence display shows plugging. Reproduced by `experiments/R3-reverse-at-speed.mjs` (all self-checks pass) [DERIVED, section 7].
- **Survey.** Electronically controlled automatics, AMTs and EV drive controllers prevent reverse engagement above a low speed: they hold or shift to neutral, or refuse the request, sometimes with a chime or flashing indicator. Manuals with a sliding, unsynchronised reverse idler clash and grind instead. No source supports reverse transmitting braking torque at speed [EMPIRICAL, several independent sources, all read only as search records].
- **Thresholds found** (each single-source, excerpts only): 2 km/h (Kia AMT), ≈ 7 km/h (Aisin automatic patent), 8 km/h / 5 mph (Tesla EVs), 24 km/h / 15 mph (Jaguar automatic) [UNVERIFIED as universal values].
- **Recommendation.** For both cars, treat an opposing direction request above a per-car threshold as neutral and engage automatically once below it; ICE 0.5 m/s (sliding idler, Kia AMT), EV 8 km/h (Tesla); same rule for D while reversing; drive Module 4's interlock from the physics flag. Alternatives for the decision card are in section 10 [RECOMMENDATION, section 12].

## 2. Research question and motivation

Audit finding F02 (backlog rank 2, "Material") says the physics accepts `gearSelector = 'R'` at any road speed. At 100 km/h with full throttle the ICE applies about −3,281 N·m at the wheels, brakes the car to a stop in about 4.3 s and then drives it backwards. The EV does the same with about −2,063 N·m. The only reverse interlock in the code base lives in Module 4's visual model, which is not connected to vehicle speed. PR-B2 (#41) will change this behaviour, and Slice 18 (brakes and regeneration) builds on it. Both need an evidence-based answer to four questions:

1. How do torque-converter automatics, dual-clutch transmissions (DCT), automated manual transmissions (AMT), manual transmissions and EV drive controllers respond when the driver requests R while the car is moving forward?
2. At what speed thresholds?
3. Is the response a shift to neutral, a refusal (the current gear is kept), delayed engagement, a warning, or (for a manual with an unsynchronised reverse idler) gear clash and grinding?
4. What should the workbench model for both cars, including Module 4's visual interlock?

Why it matters for teaching: the simulator presents a physically impossible manoeuvre (braking from 100 km/h on the reverse gear) as normal. It also hides a second error. The clutch slip power the ICE reports during that manoeuvre is about 4.5 times too low (bug B1, #39), and the EV's sign conventions mix regeneration and plugging (section 4). A learner who uses R as a brake learns the wrong lesson about energy flow just before Slice 18 teaches braking energy.

## 3. Existing implementation

Pinned at the investigated SHA. Base URL: `https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/`.

- **Selector → direction.** [`selectorDirection`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/drivetrain.ts#L55-L57) maps `'R'` to −1 unconditionally. No speed input exists. The store setter [`setGearSelector`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/simulationStore.ts#L387) writes the control without any guard, and [`stepOnce`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/simulationStore.ts#L249-L279) passes it to both drivetrains every step.
- **ICE reverse path.** In [`computeIceWheelTorque`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/drivetrain.ts#L138-L155) reverse cancels any shift and uses `ICE_REVERSE_RATIO · ICE_FINAL_DRIVE = 3.4 · 3.5 = 11.9`. [`wheelCoupledRpm`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/drivetrain.ts#L69-L72) clamps motion against the selected direction to 0 rpm, so with the car rolling forward in R the input shaft is reported at 0 rpm instead of about −9,864 rpm. In `auto-slip` the [slipping branch](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/drivetrain.ts#L232-L238) then holds the engine at the launch slip speed (2,800 rpm at full throttle), passes the full engine torque, and reports slip power as `T · ω_engine` (bug B1). The [return statement](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/drivetrain.ts#L242) multiplies by `direction = −1`, giving negative wheel torque. In `locked-clutch` the coupled speed of 0 rpm is below 750 rpm, so the engine stalls at once and wheel torque is zero.
- **EV reverse path.** [`stepEvDrivetrain`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/drivetrain.ts#L281-L290) sets `phaseSequence = 'ACB'` immediately, computes torque magnitude from `|rpm|` through [`getEvFullLoadTorque`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/powertrains.ts#L73-L85) and multiplies by `direction = −1`. No electrical power is computed anywhere.
- **Integrator.** [`integrateLongitudinal`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/vehicleDynamics.ts#L101-L117) clamps a velocity sign change to an exact stop for one step; the next step starts from rest and, with R still applied, accelerates backwards.
- **Existing speed gate for P only.** [`PARK_PAWL_ENGAGE_MPS = 0.5`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/simulationStore.ts#L53-L54) and its [use in `integrateVehicle`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/simulationStore.ts#L183-L191) show the pattern already in the store: above 0.5 m/s, P behaves like N.
- **Module 4 visual interlock.** In [`stepIce` of `reverseModel.ts`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/components/modules/reverse/reverseModel.ts#L183-L191) the shift fork may not slide the reverse idler in while the *visual* output shaft still turns (`|outputOmega| > STOP_EPS = 0.05` rad/s). That output shaft coasts on its own time constant; it does not read vehicle speed. The audit cites lines 194–198; at this SHA those lines are the forward synchroniser and the interlock is at lines 183–191. The [EV side, `stepEv`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/components/modules/reverse/reverseModel.ts#L247-L252) swaps the commanded phase sequence instantly and slews the rotor through zero with no interlock.
- **Tests.** The only reverse test, [`EV reverse inverts the phase sequence and drives backwards`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/physics/__tests__/physics.test.ts#L230-L237), starts from rest. Nothing tests R at speed.
- **Guided Scenario D.** [`case 'D'`](https://github.com/gwho/animatable/blob/960fbb1dae5d9875572b9dcb7d086d4c71bcc090/src/app/scenarios.ts#L126-L132) pauses the store, selects D, then selects R after 1.5 s to animate Module 4. It depends on R being selectable while the store is paused at whatever speed the car had.

## 4. Physical principles and governing equations

### 4.1 Longitudinal dynamics (as implemented)

$$m\,\dot v = \frac{\tau_w}{r} - \tfrac12\rho C_d A\,v\lvert v\rvert - C_{rr} m g\,\operatorname{sgn}(v)$$

on flat ground [LAW] (Newton's second law with the drag and rolling terms of `vehicleDynamics.ts`; the drag and rolling forms are [APPROX] models whose provenance is the subject of R2, #32). With $\tau_w = 0$ (neutral) the coast-down has the closed form [DERIVED]

$$t(v_0 \to v_1) = \frac{m}{\sqrt{ab}}\left[\arctan\!\left(v_0\sqrt{b/a}\right) - \arctan\!\left(v_1\sqrt{b/a}\right)\right],\quad a = C_{rr} m g,\; b = \tfrac12\rho C_d A,$$

obtained by separating variables in $m\,\dot v = -(a + b v^2)$ for $v > 0$. The experiment checks it against RK4 (checks C1, C2).

### 4.2 Gear-train kinematics with reverse engaged while rolling forward

A rigid gear train imposes $\omega_\text{in} = G\,\omega_w$ with $G$ the overall ratio [LAW] (no-slip rolling contact of meshing teeth). With reverse engaged the sign flips: road speed forward ($\omega_w > 0$) forces the gearbox input backwards,

$$\omega_\text{in} = -G_R\,\frac{v}{r}, \qquad G_R = 3.4 \times 3.5 = 11.9 \quad [\text{DERIVED}]$$

At 100 km/h this is −1,033 rad/s (−9,864 rpm) on the input shaft while the engine turns forwards. A real reverse gear set cannot be engaged under those conditions without destroying it, which is why production transmissions prevent the engagement instead of simulating it (section 9).

### 4.3 Clutch slip power

A slipping friction clutch transmitting torque $\tau_c$ between an engine side at $\omega_e$ and a gearbox side at $\omega_\text{in}$ dissipates

$$P_\text{slip} = \tau_c\,(\omega_e - \omega_\text{in}) \ge 0 \quad [\text{LAW}]$$

(power balance on the clutch: the friction torque is equal and opposite on both plates, so the net mechanical power into the clutch is the torque times the relative speed, and it all becomes heat). With $\omega_\text{in} < 0$ both sides feed power into the clutch: the engine supplies $\tau_c\omega_e$ and the road supplies $\tau_c\lvert\omega_\text{in}\rvert$ through the gearbox [DERIVED]. Production computes $\tau_c\,(\omega_e - \max(0,\omega_\text{in}))$ because `wheelCoupledRpm` clamps the backward speed to zero, which drops the road term (B1, #39).

### 4.4 Regeneration versus plugging in the EV

- **Mechanical power sign.** Shaft power is $P_m = \tau\,\omega$ [LAW]. A torque opposing the rotation ($P_m < 0$) means the machine absorbs kinetic energy.
- **Regenerative braking (PMSM with field-oriented control).** With rotor position known, the inverter sets the sign of torque through the sign of $i_q$ while the stator field stays synchronous with the rotor. A negative torque at forward speed therefore runs the machine as a generator: $P_m < 0$ and, ignoring losses, the electrical power into the DC link is $-P_m > 0$, i.e. the battery is charged [DERIVED from $P_m = \tau\omega$ and lossless conversion, an [APPROX] that ignores copper, iron and inverter losses].
- **Plugging (plug braking).** Plugging is a braking method for an induction machine in which the supply phase sequence is reversed while the rotor still turns [UNVERIFIED: IEC 60050 definition seen only as a search record, see Unavailable evidence]. The slip becomes $s = 1 + \omega_r/\omega_\text{syn} > 1$. From the standard induction-machine power split, rotor copper loss $= s\,P_\text{ag}$ and mechanical power $= (1-s)\,P_\text{ag}$ [LAW, textbook not opened in this session]. With $s > 1$ the air-gap power $P_\text{ag}$ is drawn from the supply and the mechanical power is negative, so rotor loss $= P_\text{ag} + \lvert P_m\rvert$: both the supply energy and the kinetic energy become heat [DERIVED].
- **What production implies.** The EV model is lossless and has no electrical model. Its torque at 100 km/h in R is $-241.3$ N·m at $+781.25$ rad/s, so $P_m = -188.5$ kW: by sign this is *regeneration*, not plugging [DERIVED, reproduced by check E5/E6]. Yet the model also flips `phaseSequence` to `'ACB'` while the rotor still spins forward, which is the picture of plugging. A permanent-magnet synchronous machine whose stator field rotates opposite to the rotor produces no average torque, because torque requires the stator and rotor fields to be stationary relative to each other [DERIVED from the synchronous-torque condition; [UNVERIFIED] against a textbook]. The two outputs therefore contradict each other.

### 4.5 Energy at stake

Kinetic energy $E_k = \tfrac12 m v^2$ [LAW]: 636.6 kJ at 100 km/h for $m = 1{,}650$ kg. The energy that a reverse engagement at the threshold speed must absorb is 206 J at 0.5 m/s, 255 J at 2 km/h and 4.07 kJ at 8 km/h [DERIVED].

## 5. Variable definitions, SI units and sign conventions

| Symbol | Meaning | Unit | Sign convention |
| --- | --- | --- | --- |
| $v$ | Vehicle longitudinal velocity (`velocityMps`) | m/s | + forward |
| $v_\text{th}$ | Reverse-inhibit threshold speed (proposed) | m/s | magnitude, ≥ 0 |
| $\omega_w$ | Wheel angular speed, $v/r$ | rad/s | + when rolling forward |
| $\omega_\text{in}$ | Gearbox input shaft (clutch driven plate) speed | rad/s | + same sense as the engine |
| $\omega_e$ | Engine crank speed | rad/s | ≥ 0 (engine never runs backwards) |
| $\omega_m$ | EV rotor mechanical speed | rad/s | + forward travel |
| $\tau_c$ | Torque through the ICE clutch (`engineTorqueNm`) | N·m | ≥ 0 in production |
| $\tau$ | EV shaft torque, physical sign | N·m | + accelerates forward; production stores $\lvert\tau\rvert$ in `motorTorqueNm` and applies the selector sign at the wheel |
| $\tau_w$ | Wheel torque (`wheelTorqueNm`) | N·m | + propels forward |
| $G_R$ | ICE reverse overall ratio, $3.4 \times 3.5$ | 1 | magnitude |
| $G_\text{EV}$ | EV reduction ratio, 9.0 | 1 | magnitude |
| $\eta$ | Drivetrain efficiency (0.88 ICE, 0.95 EV) | 1 | applied multiplicatively regardless of power-flow direction (audit F19, PR-B11) |
| $P_\text{slip}$ | Clutch slip (dissipated) power | W | ≥ 0 |
| $P_m$ | EV shaft mechanical power, $\tau\omega_m$ | W | + motoring, − generating |
| $m, r, \rho, C_d, A, C_{rr}, g$ | 1,650 kg, 0.32 m, 1.225 kg/m³, 0.28, 2.3 m², 0.012, 9.81 m/s² | as stated | production constants at the investigated SHA (provenance: R2) |

Unit conversions used: 1 km/h = 1/3.6 m/s; 1 mph = 1.609344 km/h (exact by definition), so 5 mph = 8.05 km/h and manuals round it to 8 km/h; 1 rpm = 2π/60 rad/s.

## 6. Assumptions and operating limits

- **A1** [APPROX] One-dimensional longitudinal model on flat ground, no tyre slip, no brakes; valid for the comparison because both current and proposed behaviour share it. Tyre slip would cap the current −6.5 m/s² deceleration near the friction limit (about −9.8 m/s² for μ ≈ 1) [UNVERIFIED μ], so the current numbers are not physically absurd as decelerations; what is absurd is the transmission state that produces them (−9,864 rpm on the input shaft).
- **A2** [APPROX] The ICE workbench car is treated as an automated manual (the code comment in `drivetrain.ts` line 2 says "ICE 6-speed automated manual with launch clutch") with a sliding, unsynchronised reverse idler (Module 4). The relevant real-world analogues are therefore the AMT controller (refuses or holds neutral) and the manual's mechanical constraint (an unsynchronised idler cannot mesh with a turning shaft).
- **A3** [APPROX] The EV is a single-speed PMSM drive with no electrical power model and no losses. Signs of mechanical power are meaningful; magnitudes of electrical power are not modelled.
- **A4** [RECOMMENDATION] The selector is one shared control for both cars (`controls.gearSelector`). Any inhibit must therefore act per car on the *effective* drive direction, not by rewriting the shared selector, or one car's speed would decide the other car's gear.
- **A5** [UNVERIFIED] Thresholds found in sources are single-manufacturer figures. The model needs one number per car; it is a teaching choice, not a universal value.
- **A6** Operating limits of the reproduction: 100 km/h initial speed, throttle 1, grade 0 %, `auto` gear mode, `auto-slip` clutch, field weakening on (plus one field-weakening-off case), fixed timestep 1/60 s.

## 7. Worked numerical examples

All inputs are production constants at the investigated SHA; every result is reproduced by the experiment (check IDs in brackets).

**ICE, R selected at 100 km/h, full throttle, `auto-slip`.**

1. Road speed $v_0 = 100/3.6 = 27.778$ m/s; wheel speed $\omega_w = 27.778/0.32 = 86.806$ rad/s.
2. Slip speed target at throttle 1: 2,800 rpm, so $\omega_e = 2800 \cdot 2\pi/60 = 293.22$ rad/s.
3. Engine torque at 2,800 rpm: $x = (2800-800)/(3800-800) = 2/3$, smoothstep $= 3x^2 - 2x^3 = 20/27$, $\tau_c = 180 + 180 \cdot 20/27 = 313.33$ N·m [I1].
4. Wheel torque: $\tau_w = -313.33 \times 11.9 \times 0.88 = -3{,}281.2$ N·m [I2].
5. Forces: tractive $-3281.2/0.32 = -10{,}253.8$ N; drag $0.5 \cdot 1.225 \cdot 0.28 \cdot 2.3 \cdot 27.778^2 = 304.4$ N; rolling $0.012 \cdot 1650 \cdot 9.81 = 194.2$ N. Net $-10{,}752.4$ N, so $a_0 = -6.517$ m/s² [I3].
6. True input-shaft speed: $\omega_\text{in} = -86.806 \times 11.9 = -1{,}033.0$ rad/s ($-9{,}864$ rpm).
7. Slip power reported: $313.33 \times 293.22 = 91.9$ kW [I4]. True: $313.33 \times (293.22 + 1033.0) = 415.5$ kW [I5]. Ratio 4.52.

**EV, R selected at 100 km/h, full throttle, field weakening on.**

1. Rotor speed $\omega_m = 86.806 \times 9 = 781.25$ rad/s = 7,460.4 rpm [E1], above the 4,500 rpm base speed.
2. Base power $P_\text{base} = 400 \times (4500 \cdot 2\pi/60) = 188.50$ kW; torque magnitude $188{,}496/781.25 = 241.27$ N·m [E2].
3. Wheel torque $-241.27 \times 9 \times 0.95 = -2{,}062.9$ N·m [E3]; net force $-6{,}446.5 - 304.4 - 194.2 = -6{,}945.1$ N; $a_0 = -4.209$ m/s² [E4].
4. Shaft power $\tau\omega_m = -241.27 \times 781.25 = -188.5$ kW [E5]: generating (regeneration by sign), not plugging [E6].

**Recommended behaviour (neutral while inhibited).** Wheel torque 0; initial coast deceleration $-(194.2 + 304.4)/1650 = -0.302$ m/s². Closed-form coast time from 100 km/h to 8 km/h is 150.2 s and to 0.5 m/s is 164.8 s (no brakes are modelled) [C1, C2].

## 8. Current vs expected behaviour

"Expected" is the behaviour recommended in section 12 (R inhibited, car in neutral until below the threshold). Relative difference is undefined where the expected value is zero.

| Case | Current (SHA `960fbb1`) | Expected | Abs. diff | Rel. diff |
| --- | --- | --- | --- | --- |
| ICE wheel torque, first step | −3,281.2 N·m | 0 N·m | 3,281.2 N·m | n/a (expected 0) |
| ICE initial acceleration | −6.517 m/s² | −0.302 m/s² | 6.214 m/s² | +2,057 % |
| ICE clutch state | `slipping`, engine 2,800 rpm | `open`, engine free-revs (N path) | — | — |
| ICE slip power reported (current) vs true (current) | 91.9 kW | 415.5 kW | 323.7 kW | −77.9 % (B1) |
| ICE slip power under recommendation | 91.9 kW | 0 W | 91.9 kW | n/a (expected 0) |
| ICE time to stop / distance | 4.350 s / 60.05 m (RK4 reference 4.345 s / 60.06 m) | coasts; 164.8 s to reach 0.5 m/s | — | — |
| ICE after stopping | reverses, −68.5 km/h at t = 8 s | stays in N until $v \le v_\text{th}$, then engages R | — | — |
| EV wheel torque, first step | −2,062.9 N·m | 0 N·m | 2,062.9 N·m | n/a (expected 0) |
| EV initial acceleration | −4.209 m/s² | −0.302 m/s² | 3.907 m/s² | +1,293 % |
| EV shaft power | −188.5 kW (regeneration by sign) | 0 W | 188.5 kW | n/a (expected 0) |
| EV phase sequence | `ACB` immediately | `ABC` until engaged | — | — |
| EV time to stop / distance (FW on) | 4.700 s / 70.02 m (RK4 4.682 s / 69.94 m) | coasts; 150.2 s to reach 8 km/h | — | — |
| EV after stopping | reverses, −73.6 km/h at t = 8 s | engages R only below $v_\text{th}$ | — | — |
| EV, field weakening off | 0 N·m above 4,500 rpm (coasts 100 → 60.3 km/h), then −400 N·m; stops at 49.67 s after 1,049 m | 0 N·m (N) | — | — |

The F02 numbers are re-verified: −3,281 N·m and the reversal through zero reproduce exactly, and so do the B1 figures 91.9 kW versus ≈415.5 kW [I2, I4, I5, I8].

## 9. Supporting evidence and primary references

**How the sources were read.** Every source below was seen only as a search-engine record (title, URL and an excerpt or summary returned by the web-search tool on 2026-12-13). Full-text fetches failed in this session because the hosts were outside the session's allowed network domains (`www.tesla.cn`, `patents.google.com` and `topix.jaguar.jlrext.com` were tried and refused; no further hosts were tried after that). No full text was read. Quoted phrases are from the search excerpts and must be confirmed against the full documents before the B2 spec cites them. Patent numbers are given only where they appeared in a result's title or URL.

### 9.1 Behaviour survey by transmission type

| Type | Response when R is requested while moving forward | Threshold found | Sources (record only) | Claim status |
| --- | --- | --- | --- | --- |
| Torque-converter automatic, electronically controlled | Reverse engagement is prevented above a threshold speed; the transmission is held in neutral, or a reverse-inhibit valve isolates the reverse clutch or brake oil passages | ≈ 7 km/h (Aisin AW patent); 15 mph / 24 km/h (Jaguar service document); "V1" unspecified (US 8880305) | [S1] US 5074168 (Aisin AW), [S2] US 8880305, [S3] US 6347557 ("first neutral" above a critical speed), [S4] Jaguar TOPIx procedure 514283, [S5] US 4942782A | Behaviour: ≥ 2 independent sources ([S1], [S2], [S3], [S4]) [EMPIRICAL, record only]. Each threshold: single source [UNVERIFIED] |
| Torque-converter automatic, driver display | Selected range indicator flashes when the request cannot be engaged; driver must reselect | — | [S4] | Single source [UNVERIFIED] |
| Automatic, Kia model code SK3 (transmission type not stated in the excerpt) | "Protective mode": engine, power brakes and power steering deactivate when R is selected while being propelled forward | not stated | [S6] Kia owner's manual, model code SK3 (2022, 2024, 2025 editions) | Single OEM [UNVERIFIED]; outlier, not recommended as a model |
| Torque-converter automatic, mechanical selector inhibitor | Solenoid-controlled inhibitor blocks selector cam movement above a threshold | not stated in excerpt | [S7] US 7469610 (park and reverse inhibitor) | Single source [UNVERIFIED] |
| Dual-clutch (VW group DSG) | Owner's manual instructs: engage R only when stationary with the engine idling; the controller's response at speed was not found | — | [S8] SEAT Leon owner's manual (manualslib mirrors) | Controller response [UNVERIFIED]; proposed default: same as AMT (hold N) |
| Automated manual (AMT) | Gear "is not shifted" into R above the threshold | 2 km/h (1 mph) | [S9] Kia owner's manual, model code JA (2022–2024 editions, one document lineage) | Threshold single OEM [UNVERIFIED] |
| Controller logic for a direction-change request while rolling (patents, transmission type generic) | Hold neutral until zero speed, optionally apply brakes automatically, then engage | zero speed | [S10] US 2020/0114885, [S11] US 11136011, [S12] US 8140231 (AMT abnormal-period control) | Behaviour: ≥ 2 sources [EMPIRICAL, record only] |
| Manual, sliding (unsynchronised) reverse idler | No electronic inhibit; engaging a spinning idler with a stationary or counter-rotating gear causes gear clash and grinding; damage risk grows if the car is still moving | mechanical: requires near-zero relative speed | [S13] US 8322243 / US 2011/0239796 (reverse idler brake), [S14] US 8381606 / US 2012/0318084 (reverse idler synchronisation) | Behaviour: ≥ 2 sources [EMPIRICAL, record only] |
| Manual, synchronised reverse | Synchroniser on the reverse path prevents grinding; nothing found on what it does at high forward speed | — | [S15] US 5946970, [S16] US 5722291, [S17] EP 0128319 B1, [S18] US 5479835 | Existence: ≥ 2 sources; behaviour at speed [UNVERIFIED] |
| Manual, electromechanical reverse inhibitor | Solenoid-moved inhibitor blocks the reverse gate; background states that shifting to R at relatively high speed damages the transmission | not stated in excerpt | [S19] US 8910536 (Galea) | Single source [UNVERIFIED] |
| EV (Tesla Model S, X, 3) | R can be selected only when stopped or below the threshold; the same limit applies from R to D | 5 mph (8 km/h) | [S20] Tesla Model X 2018 owner's manual (issuu mirror), [S21] Model S 2017 and Model 3 2018 owner's manuals (manualslib mirrors) | Behaviour and threshold: one OEM, several manuals [EMPIRICAL, single OEM] |
| EV (Nissan Leaf) | Selecting R while moving forward is "not allowed"; a chime sounds and the vehicle shifts to N; the same applies to D while reversing | not stated in excerpt | [S22] Nissan Leaf owner's manuals 2023 (ZE1) and 2025 (ZE2), regional Nissan sites; [S23] 2013 Leaf manual (manualowl mirror) | Behaviour: one OEM, several manuals [EMPIRICAL, single OEM]; threshold [UNVERIFIED] |
| EV / EREV (Chevrolet Volt 2013) | Warning only: shifting to R while moving forward could damage the electric drive unit, not covered by warranty | — | [S24] 2013 Volt owner manual, p. 215 (manualowl mirror) | Single source [UNVERIFIED] |

**Answers to questions 1–3** [DERIVED from the table]:

- Every electronically controlled type that has evidence (automatic, AMT, EV) *prevents* reverse engagement at speed rather than performing it. The two responses documented are **hold or shift to neutral** (patents [S2], [S3], [S10]–[S12]; Nissan Leaf [S22]) and **refuse the request** (Kia AMT "not shifted" [S9]; Tesla "can only shift when" [S20], [S21], where the excerpt does not say whether the car stays in D or goes to N). A **warning** (chime, flashing indicator) accompanies the refusal in [S4] and [S22].
- **Delayed engagement** (R engages automatically once the speed falls below the threshold while R is still requested) is described in the patents [S2] (inhibit control stops below V1) and [S10] (hold neutral until zero speed). Whether a given production car re-engages automatically or requires reselection is [UNVERIFIED] for every vehicle above.
- **Grinding** is the manual-transmission outcome with an unsynchronised sliding idler [S13], [S14]. No source supports "reverse transmits braking torque at speed".
- **Thresholds** found span 2 km/h (Kia AMT), ≈ 7 km/h (Aisin automatic patent), 8 km/h (Tesla EV) and 24 km/h (Jaguar automatic). Each figure is single-source; none is universal [EMPIRICAL, single sources].

### 9.2 Reference list

All accessed 2026-12-13 as search records only (see the note above).

- [S1] US 5074168 A, "Hydraulic control device for an automatic transmission", Aisin AW. <https://patents.google.com/patent/US5074168>, <https://patents.justia.com/patent/5074168>. Excerpt: the reverse-inhibit solenoid is energised above about 7 km/h forward speed.
- [S2] US 8880305, "Vehicle control apparatus". <https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/8880305>. Excerpt: neutral when R is selected above V1; inhibit control ends below V1.
- [S3] US 6347557, "Automatic transmission control system". <https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/6347557>. Excerpt: "first neutral" above a critical speed blocks reverse.
- [S4] Jaguar Land Rover TOPIx service procedure 514283. <https://topix.jaguar.jlrext.com/topix/service/procedure/514283/PDF/1392b7e4-eeef-4252-b41c-857093b19dd4/en_GB?page=1>. Excerpt: reverse selection blocked above 15 mph (24 km/h); flashing range indicator; reselect N.
- [S5] US 4942782 A, "Reverse shift control device on automatic transmission". <https://patents.google.com/patent/US4942782A/enExample> (URL as returned by the search).
- [S6] Kia owner's manual, SK3, "Shift lock system" and section 5.5.2. <https://ownersmanual.kia.com/full_webhelp/SK3/2024/en_US/topics/t00253.html>, <https://ownersmanual.kia.com/full_webhelp/SK3/2022/en_US/topics/chapter5_5_2.html>.
- [S7] US 7469610, "Reverse and park inhibitor apparatus in a transmission control mechanism". <https://patents.justia.com/patent/7469610>.
- [S8] SEAT Leon owner's manual (DSG section), manualslib mirrors; the excerpt did not say which of the two returned pages carries the sentence: <https://www.manualslib.com/manual/1233184/Seat-Leon.html?page=182>, <https://www.manualslib.com/manual/827502/Seat-Leon.html?page=155>.
- [S9] Kia owner's manual, JA, section 6.6.3 (AMT). <https://ownersmanual.kia.com/full_webhelp/JA/2023/en_RG/topics/chapter6_6_3.html>, <https://ownersmanual.kia.com/full_webhelp/JA/2022/en_GB/topics/chapter6_6_3.html>.
- [S10] US 2020/0114885 A1. <https://uspto.report/patent/app/20200114885>.
- [S11] US 11136011, "Method and system for vehicle control". <https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/11136011>.
- [S12] US 8140231, "Abnormal-period automatic shift control apparatus of automated manual transmission". <https://patents.justia.com/patent/8140231>.
- [S13] US 8322243 B2 / US 2011/0239796, "Transmission with reverse idler gear brake". <https://patents.google.com/patent/US8322243>, <https://patents.justia.com/patent/20110239796>.
- [S14] US 8381606 B2 / US 2012/0318084, "Transmission with reverse idler gear synchronization system". <https://patents.google.com/patent/US8381606>, <https://patents.justia.com/patent/20120318084>.
- [S15] US 5946970 A, "Manual transmission with synchronized reverse gear". <https://patents.google.com/patent/US5946970>.
- [S16] US 5722291 A, "Manual transmission with synchronized reverse gear". <https://patents.google.com/patent/US5722291>.
- [S17] EP 0128319 B1, "Wechselgetriebe mit synchronisiertem Rückwärtsgang". <https://patents.google.com/patent/EP0128319B1/enExample> (URL as returned by the search).
- [S18] US 5479835, "Reverse gear synchronizer". <https://patents.justia.com/patent/5479835>.
- [S19] US 8910536 (Galea), electromechanical reverse inhibitor for a manual transmission. <https://patents.google.com/patent/US8910536>.
- [S20] Tesla Model X 2018 owner's manual, issuu mirror, p. 51. <https://issuu.com/heydownloads/docs/2018_tesla_model_x_owner_s_manual_1_/51>.
- [S21] Tesla Model S 2017 owner's manual, manualslib mirror, p. 47 <https://www.manualslib.com/manual/1372307/Tesla-S-2017.html?page=47>; Tesla Model 3 2018 owner's manual, manualslib mirror, p. 43 <https://www.manualslib.com/manual/1372306/Tesla-3-2018.html?page=43>.
- [S22] Nissan Leaf owner's manual, "Shifting": 2025 (ZE2) <https://www.nissan.com.mt/ownership/owners-manuals/manuals.html/iom/leaf/0ze2/e0/2025/shifting-1.shtml>; 2023 (ZE1) <https://www.nissan.com.mt/ownership/owners-manuals/manuals.html/iom/leaf/0ze1/e0/2023/shifting-1.shtml>.
- [S23] 2013 Nissan Leaf owner's manual, manualowl mirror, p. 296. <https://www.manualowl.com/am/Nissan/2013-Leaf/Manual/8489?page=296>.
- [S24] 2013 Chevrolet Volt owner manual, manualowl mirror, p. 215. <https://www.manualowl.com/am/Chevrolet/2013-Volt/Manual/8066?page=215>.
- [S25] IEC 60050 (International Electrotechnical Vocabulary), entry for plug braking / plugging. <https://electropedia.org/iev/iev.nsf/17127c61f2426ed8c1257cb5003c9bec/db47cf4b30dd0eefc12571ef00480452>.

Secondary, not used for any claim: Jalopnik, Reader's Digest Canada, dubizzle, engineerfix, tarantas.news, Team-BHP forum and Tesla Motors Club forum articles returned by the same searches. One of them (Jalopnik) attributes "the car just ignores the request" to a former Ford transmission engineer; that is hearsay and is not relied on.

### Unavailable evidence

- **Full text of every source [S1]–[S25].** Not opened: web fetches to `www.tesla.cn`, `patents.google.com` and `topix.jaguar.jlrext.com` failed with "host not in the session's allowed network domains", and no other host was attempted. The quoted figures (7 km/h, 15 mph / 24 km/h, 2 km/h, 5 mph / 8 km/h) come from search excerpts and need confirmation from the documents.
- **Current official Tesla owner's manuals** (tesla.com / tesla.cn). Not reachable; only third-party mirrors of 2017–2018 manuals were seen.
- **Naunheimer, Bertsche, Ryborz and Novak, *Automotive Transmissions*, 2nd ed., Springer 2011, and Fischer et al., *The Automotive Transmission Book*, Springer 2015.** Not found in any search result and not opened; no detail from them is used. Their ISBNs are not given here because they were not seen in this session.
- **An electrical-machines textbook** for the induction-machine power split ($P_\text{rcl} = s P_\text{ag}$) and the synchronous-torque condition. Not retrieved; those statements are tagged accordingly in section 4.4.
- **DCT controller documentation** (VW DSG, Porsche PDK service information) on the response to R at speed. Not found.
- **Nissan Leaf threshold speed** for the R-to-N behaviour. Not in the excerpts.

## 10. Alternative modelling approaches

The owner chooses on the B2 decision card. Behaviour options:

| ID | Behaviour | Pros | Cons |
| --- | --- | --- | --- |
| **B-0** | Status quo: R engages at any speed; document it as unphysical | No code change | Keeps a physically impossible manoeuvre and the B1 energy error in the learner's path |
| **B-1** | **Neutral and wait.** While R is requested and the car moves forward faster than $v_\text{th}$, the car behaves as in N (zero wheel torque); R engages automatically as soon as $v \le v_\text{th}$ while R is still requested | Matches the patent controller logic [S2], [S10]; reuses the existing N path; needs no change to the shared selector; one per-car boolean | Real cars may require reselection (unknown per vehicle) |
| **B-2** | **Refuse and drop to N (latched).** As B-1, but the request is cancelled; the driver must select R again below $v_\text{th}$ (Nissan Leaf style [S22]) | Closest to one documented EV | The selector is shared by both cars, so a latch needs per-car request state or it couples the cars; more UI work |
| **B-3** | **Ignore and stay in D.** The request has no effect above $v_\text{th}$ | Simple | With throttle held, the car keeps accelerating forward while the UI shows R; confusing in a learning tool; evidence for "stays in D" is only hearsay |
| **B-4** | **ICE grinds (manual-transmission damage model)** | Shows the mechanical reason for the interlock | Needs a damage or noise model the workbench does not have; the ICE is modelled as an AMT (A2) |
| **B-5** | **EV: treat R at speed as regenerative braking** | Energetically honest by sign | No production car documented here does this through the selector; braking belongs to the brake control of Slice 18 |

Threshold options:

| ID | ICE $v_\text{th}$ | EV $v_\text{th}$ | Basis |
| --- | --- | --- | --- |
| **T-1** | 0.5 m/s (1.8 km/h) | 0.5 m/s | Reuses `PARK_PAWL_ENGAGE_MPS`; one constant; close to Kia AMT 2 km/h [S9] |
| **T-2** | 0.5 m/s | 8 km/h (2.22 m/s) | ICE: unsynchronised idler needs near-standstill (Module 4) and Kia AMT [S9]; EV: Tesla [S20], [S21] |
| **T-3** | 2 km/h (0.56 m/s) | 8 km/h | Literal single-OEM figures |
| **T-4** | 8 km/h | 8 km/h | One number, EV-derived |

Symmetry option: apply the same inhibit to D requested while reversing faster than $v_\text{th}$ (documented for Tesla [S21] and Nissan Leaf [S22]), or leave D-while-reversing unchanged.

Model-selection option (policy "new physics = opt-in model versions; default bit-identical" versus "baselines never block a justified fix"): **M-1** default-on bug fix, or **M-2** opt-in flag with the current behaviour kept as the default.

## 11. Uncertainty and sensitivity analysis

- **Threshold.** The choice of $v_\text{th}$ is the only free parameter. Its physical consequence is the kinetic energy the reverse engagement must absorb: 206 J at 0.5 m/s, 255 J at 2 km/h, 4.07 kJ at 8 km/h [DERIVED, $\tfrac12 m v^2$]. For the ICE with the current `auto-slip` logic, engaging R at $v = 0.5$ m/s forward gives a true clutch slip power of $313.33 \times (293.22 + (0.5/0.32)\times 11.9) = 97.7$ kW for the short time to stop [DERIVED], against 415.5 kW at 100 km/h. At 8 km/h the true figure would be $313.33 \times (293.22 + 6.944 \times 11.9) = 117.8$ kW [DERIVED]. The thresholds therefore all remove the gross error; they differ by about 20 % in the residual slip transient.
- **Timestep.** Detection of $v \le v_\text{th}$ happens once per 1/60 s step. At the coast deceleration of about 0.2 m/s² near the threshold, the speed error at engagement is below 0.004 m/s [DERIVED, $a \cdot \Delta t$]; negligible.
- **Source uncertainty.** Every threshold is single-source and was read only as an excerpt (section 9). The recommendation does not depend on any one figure being exact; it depends on the qualitative finding that controllers prevent engagement at speed, which has several independent sources.
- **Coast-down times** (150.2 s, 164.8 s) depend on the R2 constants $C_d A$ and $C_{rr}$; they are illustrative of "no brakes", not targets.

## 12. Recommended engineering decision

[RECOMMENDATION] **Behaviour B-1 (neutral and wait) for both cars, thresholds T-2 (ICE 0.5 m/s, EV 8 km/h), symmetric for D while reversing, shipped as a default-on bug fix (M-1).**

1. **Per-car effective direction.** Keep `controls.gearSelector` as the driver's request. Each drivetrain step derives an effective direction: if the request opposes the current direction of travel and $\lvert v\rvert > v_\text{th}$ for that car, the effective direction is 0 (N) and a per-car discrete flag (for example `reverseInhibited`) is true; otherwise the effective direction is the request. The flag belongs in the UI snapshot because it is discrete state.
2. **ICE.** While inhibited, run the existing neutral path: clutch open, zero wheel torque, engine free-revs toward the throttle target, slip power 0. Threshold 0.5 m/s, reusing `PARK_PAWL_ENGAGE_MPS` or a sibling constant with the same value: an unsynchronised sliding idler needs the output shaft nearly stopped (A2, [S13], [S14]) and the only AMT figure found is 2 km/h [S9].
3. **EV.** While inhibited: zero torque, `phaseSequence` stays as it was (`'ABC'` when moving forward), so the phase-sequence display never shows a counter-rotating field at speed. Threshold 8 km/h, the only EV figure found [S20], [S21]. The higher EV threshold teaches that the EV limit is a controller choice (driveline shock and driver safety), not a mechanical meshing limit, while the ICE limit is mechanical.
4. **Module 4.** Drive the visual interlock from the physics flag: while the ICE flag is true the shift fork is held (the existing `interlockWaiting` state), and the EV panel shows "R requested, inhibited above 8 km/h" with the commanded sequence unchanged. Keep the existing output-shaft-stop condition as the visual reason. Scenario D must still animate the idler when started from rest (test 8 below).
5. **Out of scope for B2:** the B1 slip-power fix (#39), the η direction fix (F19, PR-B11), brakes and regeneration (Slice 18), any grinding or damage model.

If the owner prefers one constant, T-1 (0.5 m/s for both) is the simplest alternative and loses only the ICE/EV contrast in point 3.

## 13. Proposed verification and validation tests

Tolerances: exact zero where the model sets zero; 1e-9 relative for deterministic replays; one timestep for engagement timing.

1. **Inhibit at speed.** From 100 km/h with throttle 1, select R: for every step while $v > v_\text{th}$, both cars have `wheelTorqueNm === 0`, the per-car flag is true, ICE `clutchState === 'open'` and `clutchSlipPowerW === 0`, EV `phaseSequence === 'ABC'`.
2. **Coast-down reference.** In the same run the velocity follows the closed-form coast of section 4.1 (150.2 s to 8 km/h, 164.8 s to 0.5 m/s) within one timestep of speed error, as computed by the experiment's C1/C2.
3. **Delayed engagement.** With R held, the first step with $v \le v_\text{th}$ engages R: the flag clears, wheel torque becomes negative, and the car later moves backwards.
4. **Boundary.** $v$ exactly equal to $v_\text{th}$ engages (inclusive); $v_\text{th} + 10^{-6}$ m/s inhibits.
5. **Symmetry.** Reversing faster than $v_\text{th}$, select D: inhibited, zero torque; engages below.
6. **Backward compatibility.** The existing test "EV reverse inverts the phase sequence and drives backwards" (R from rest) passes unchanged; P and N behaviour is unchanged; runs that never select R are bit-identical to the baseline.
7. **Determinism and timestep sensitivity.** Two identical runs give identical state; engagement time differs by at most one step between dt = 1/60 s and dt = 1/120 s.
8. **Module 4 and Scenario D.** Visual model: with the physics flag true, `interlockWaiting` stays true and the idler does not slide; Scenario D from rest still shows the idler engaging within its current timing.
9. **Regression of F02.** A characterisation test that pins the current −3,281.2 N·m is not kept after the fix; the experiment of this report records the before-state instead.

## 14. Implications for educational slices

- **Slice 18 (brakes and regeneration).** Today R at speed is the only strong deceleration the simulator offers. After B2 the car coasts for about 165 s from 100 km/h with no brakes, which is the motivating problem for Slice 18's brake control. Slice 18 can contrast three energy paths from the same starting point: friction braking (kinetic energy to heat in the brakes), regeneration ($P_m < 0$, energy to the battery minus losses) and plugging (supply energy *and* kinetic energy to heat), using the sign analysis of section 4.4. The η direction error (F19, PR-B11) belongs to the same lesson.
- **Module 4 lesson.** The interlock becomes a physics fact, not only an animation: the learner can predict "what happens if I select R at 100 km/h?" and check it. Prediction exercise: compute the input-shaft speed a rigid reverse train would impose at 100 km/h (−9,864 rpm) and explain why the controller must refuse.
- **Clutch energy (Slice on B1).** The 91.9 kW versus 415.5 kW reproduction is a ready worked example of a sign-clamping bug in a power balance.
- **Transfer.** A guard condition on a state transition: an order in an ERP system cannot move from "shipped" back to "picking" while goods are in transit; the request is held or refused, never executed halfway.

## 15. Unresolved questions

1. Does any production AMT or DCT re-engage R automatically once below the threshold (B-1), or must the driver reselect (B-2)? Not found for any vehicle.
2. What threshold does the Nissan Leaf use for its R-to-N behaviour, and does Tesla keep D or drop to N above 8 km/h? Not in the excerpts.
3. How does a DCT controller respond to R at speed? No source found.
4. With field weakening off at 7,460 rpm the unweakened back-EMF is $800 \times 7460/4500 = 1{,}326$ V, above the 800 V bus. A real inverter's freewheel diodes would then conduct and brake the motor (uncontrolled generator operation) [UNVERIFIED]; production shows 0 N·m. Should R1 or Slice 18 address this?
5. Production has no reverse speed limit: the cars reach −68.5 km/h (ICE) and −73.6 km/h (EV) eight seconds after selecting R. Whether to add a reverse speed cap is outside R3 and unresearched.
6. Model-selection policy for B2: default-on bug fix (M-1) or opt-in (M-2)?
7. Should Scenario D keep the store paused (so the physics flag never changes during the demo) or run the physics at low speed?

## Reproduction

- **Command:** `node docs/research/experiments/R3-reverse-at-speed.mjs` (from the repository root; exit code 0 means every self-check passed)
- **Inputs, expected results, actual results, tolerances:** as printed by the experiment (pasted below)
- **Software:** Node v22.23.5, TypeScript 7.0.2 (`npx tsc`), Linux 6.18 (x86_64)
- **Production comparison:** the script builds `src/physics` read-only into a fresh temporary directory with `npx tsc src/physics/index.ts --ignoreConfig --outDir <tmpdir> --module commonjs --target es2022` and `require()`s the output from there; nothing is written into `src/`. `R3_BUILD_DIR=<dir>` reuses a directory built with the same command.

Output at the investigated SHA:

```text
R3 reverse-at-speed experiment
Node v22.23.5; production build dir <tmpdir>
Inputs: v0 = 27.7778 m/s (100 km/h), throttle = 1, grade = 0 %, iceGearMode = auto, iceClutchMode = auto-slip,
        selector D -> R before the first step, dt = FIXED_DT = 0.016667 s, horizon 90 s; fieldWeakening on (EV-off case separate)

PASS  K1    VEHICLE_PARAMS.massKg                                      expected     1650.0000  actual     1650.0000  tol 0 kg
PASS  K2    ICE_REVERSE_RATIO * ICE_FINAL_DRIVE                        expected       11.9000  actual       11.9000  tol 0 -
PASS  K3    EV_REDUCTION_RATIO                                         expected        9.0000  actual        9.0000  tol 0 -
PASS  I1    ICE engine torque at slip speed 2800 rpm                   expected      313.3333  actual      313.3333  tol 0.01 N·m
PASS  I2    ICE wheel torque in R at 100 km/h                          expected    -3281.2267  actual    -3281.2267  tol 0.05 N·m
PASS  I3    ICE initial acceleration                                   expected       -6.5166  actual       -6.5166  tol 0.001 m/s²
PASS  I4    ICE clutch slip power REPORTED (T·ω_e, Δω ignores ω_in<0)  expected    91874.1318  actual    91874.1318  tol 1 W
PASS  I5    ICE clutch slip power TRUE |T·(ω_e − ω_in)|                expected   415543.1133  actual   415543.1133  tol 1 W
PASS  I6    ICE time to stop (prod dt=1/60 vs RK4 1e-4)                expected        4.3449  actual        4.3500  tol 0.03333 s
PASS  I7    ICE distance to stop                                       expected       60.0569  actual       60.0526  tol 0.6006 m
PASS  I8    ICE reverses after stopping (v < 0 at t = 8 s)             expected          true  actual          true  tol - 
INFO        ICE clutchState / engineRpm / inputShaftRpm reported: slipping / 2800.0 rpm / 0.0 rpm
INFO        ICE input-shaft speed a rigid reverse train would impose: -9864.3 rpm
INFO        ICE slip power reported / true (first step): 91.9 kW / 415.5 kW (ratio 4.52)
INFO        ICE clutch energy until stop reported / true: 398.1 kJ / 1095.2 kJ (kinetic energy at 100 km/h = 636.6 kJ)
INFO        ICE velocity at t = 8 s: -19.037 m/s (-68.53 km/h)

PASS  E1    EV motor speed at 100 km/h                                 expected     7460.3880  actual     7460.3880  tol 0.01 rpm
PASS  E2    EV motor torque magnitude (field weakening, τ = P_base/ω)  expected      241.2743  actual      241.2743  tol 0.01 N·m
PASS  E3    EV wheel torque in R at 100 km/h                           expected    -2062.8954  actual    -2062.8954  tol 0.05 N·m
PASS  E4    EV initial acceleration                                    expected       -4.2092  actual       -4.2092  tol 0.001 m/s²
PASS  E5    EV shaft mechanical power τ·ω (negative = generating)      expected  -188495.5592  actual  -188495.5592  tol 1 W
PASS  E6    EV implied electrical power is generating, not plugging    expected          true  actual          true  tol - 
PASS  E7    EV time to stop (FW on)                                    expected        4.6822  actual        4.7000  tol 0.03333 s
PASS  E8    EV distance to stop (FW on)                                expected       69.9406  actual       70.0227  tol 0.6994 m
PASS  E9    EV reverses after stopping (v < 0 at t = 8 s)              expected          true  actual          true  tol - 
PASS  E10   EV time to stop (FW off: 0 N·m above 4500 rpm)             expected       49.6619  actual       49.6667  tol 0.03333 s
PASS  E11   EV distance to stop (FW off)                               expected     1049.3103  actual     1049.3411  tol 10.49 m
INFO        EV phaseSequence after selecting R: ACB
INFO        EV mechanical power at first step: -188.5 kW
INFO        EV velocity at t = 8 s: -20.459 m/s (-73.65 km/h)

PASS  C1    Coast 100 km/h -> 8 km/h (EV threshold option), closed form vs RK4 expected      150.2262  actual      150.2262  tol 0.01 s
PASS  C2    Coast 100 km/h -> 0.5 m/s (ICE threshold option), closed form vs RK4 expected      164.7940  actual      164.7940  tol 0.01 s
INFO        Initial coast deceleration at 100 km/h in N: -0.3022 m/s²
INFO        Coast-down time 100 km/h -> 8 km/h / -> 0.5 m/s (no brakes): 150.23 s / 164.79 s

Summary (production, dt = 1/60 s):
  ICE: wheel torque -3281.2 N·m, a0 -6.517 m/s², stop at 4.350 s after 60.05 m, then reverses
  EV (FW on):  wheel torque -2062.9 N·m, a0 -4.209 m/s², stop at 4.700 s after 70.02 m, then reverses
  EV (FW off): stop at 49.667 s after 1049.34 m
  Reference (RK4, 1e-4 s): ICE 4.345 s / 60.06 m; EV FW on 4.682 s / 69.94 m; EV FW off 49.662 s / 1049.31 m

ALL CHECKS PASS
```

## Independent review

Written by a reviewer who did not author the report and who tried to refute it: derivations, dimensions, parameter conventions, every reachable reference, every number (by re-running the experiment), alternative explanations, and whether the evidence supports the recommendation.

### Reviewer findings

Reviewer: Claude Opus 5.5 (independent review agent; did not author the report). Throwaway work in `/tmp/r3review/`, nothing written to `src/`.

1. **note: every headline number reproduces independently.** `node docs/research/experiments/R3-reverse-at-speed.mjs` exits 0 with all 25 checks PASS. A separate re-implementation of the production torque curves and the semi-implicit integrator (`/tmp/r3review/sim.mjs`, not reusing the experiment or `src/`) gives ICE −3,281.2 N·m, −6.517 m/s², stop at 4.350 s after 60.05 m; EV (FW on) −2,062.9 N·m, −4.209 m/s², stop at 4.700 s after 70.02 m; EV 7,460.4 rpm and $\tau\omega = -188{,}496$ W; slip power 91,874 W reported vs 415,543 W clutch-side; coast 150.23 s to 8 km/h and 164.79 s to 0.5 m/s; kinetic energies 206 J, 255 J, 4,074 J. The code paths cited in section 3 (`selectorDirection`, `wheelCoupledRpm` clamp, slipping branch, `stepEvDrivetrain` phase flip, Module 4 interlock at `reverseModel.ts` lines 185–191, Scenario D) match the source.
2. **should-fix: the regeneration-versus-plugging verdict for the EV is not supported by the evidence offered, and check E6 cannot discriminate.** Sections 1, 4.4 and 7 (step 4) say $P_m = -188.5$ kW makes the EV case "regeneration by sign, not plugging", backed by E5/E6. But section 4.4 itself shows that plugging also has negative mechanical power ($(1-s)P_\text{ag} < 0$ for $s > 1$). The sign of $\tau\omega$ is therefore identical in both cases; what distinguishes them is the sign of the *electrical* power at the DC link (into the battery for regeneration, out of it for plugging), which the lossless model does not compute (A3). E6 (`mechPowerW < 0`, line 199 of the experiment) is a restatement of E5, not a test of "not plugging". The defensible statement is: the model's steady −241 N·m at forward speed is only physically realisable in a PMSM as field-oriented regeneration (negative $i_q$, stator field synchronous with the rotor); the `'ACB'` display depicts a counter-rotating field that cannot produce that torque. Suggested fix: reword the three passages and relabel E6 as "mechanical power negative (absorbing); electrical sign not modelled".
3. **should-fix: the "true" clutch slip power (415.5 kW, I5) and clutch energy (1,095.2 kJ) violate the model's own energy balance.** The clutch-side identity $P = \tau_c(\omega_e - \omega_\text{in})$ is correct, but it combines $\tau_c = 313.33$ N·m with a wheel torque of $\tau_c G \eta$, i.e. η applied in the forward sense while power flows backwards from the road. Integrated to the stop, the road term $\tau_c G\,d/r = 313.33 \times 11.9 \times 60.05/0.32 = 699.7$ kJ exceeds both the kinetic energy (636.6 kJ) and the work the wheels actually absorb ($\lvert\tau_w\rvert d/r = 615.8$ kJ); reviewer arithmetic. So ≈ 84 kJ of the 1,095 kJ is created by the η convention (F19). An energy-consistent clutch-side figure is at most $91.9 + \lvert\tau_w\rvert\omega_w = 91.9 + 284.8 = 376.7$ kW (lossless back-driving), lower still with back-driving losses. The qualitative B1 conclusion (reported figure far too low) stands, but "4.52 times" and "415.5 kW" should be labelled as clutch-side figures that inherit F19, or replaced by the energy-consistent bound, and the 1,095.2 kJ INFO line should note that it exceeds the available energy.
4. **should-fix: claim tags do not meet the report's own evidence rule.** [EMPIRICAL] is defined as "measured data, with its source and test conditions", yet it is applied to search-engine excerpts that were never opened (sections 1 and 9.1). Two behaviour rows are tagged [EMPIRICAL, single OEM] (Tesla [S20]/[S21]; Nissan Leaf [S22]/[S23]): several manuals from one manufacturer are one source lineage, not ≥ 2 independent sources, so these need [UNVERIFIED]. The section 4.4 induction-machine power split is tagged [LAW] while the text says the textbook was not opened; it is standard, but the tag should say [LAW, unverified in session] consistently with the synchronous-torque statement. Thresholds are correctly tagged [UNVERIFIED].
5. **should-fix: the cited production evidence leans towards B-2 (reselect), but B-1 (auto-engage) is recommended without saying so.** Delayed automatic engagement rests only on patent excerpts [S2], [S10]. The two production sources that describe the after-state point the other way: Jaguar [S4] "reselect N" and Nissan Leaf [S22] "shifts to N" (a latched drop to neutral). Section 10 lists "real cars may require reselection (unknown per vehicle)" as B-1's only con, which understates this. B-1 may still be the right teaching choice (shared selector, simpler state), but section 12 should state that it departs from the documented production behaviour and why, and tag the auto-engage part [UNVERIFIED] for production vehicles.
6. **note: the PMSM counter-rotating-field argument is incomplete in a way that strengthens the recommendation.** "No average torque" is right for steady asynchronous excitation, but with the applied voltage rotating opposite to a 7,460 rpm rotor the back-EMF (≈ 1,326 V unweakened, section 15 Q4) and the inverter voltage add across the synchronous impedance, giving very large pulsating currents; a real drive would trip on overcurrent rather than coast with zero torque [UNVERIFIED, reviewer reasoning, no source opened]. Worth one sentence in 4.4 as a further reason controllers inhibit R at speed.
7. **note: two thresholds gain partial corroboration, still from search records only.** A reviewer web search (2026-12-13) returned a summary of a second Aisin patent, US 8290671, describing the cut-off of reverse friction elements "at a speed faster than a predetermined speed (e.g. 7 km/h)" as conventional; this is a second, though same-assignee, record for [S1]. The same search returned `tesla.cn` owner's-manual records (Model 3) stating 5 mph (8 km/h) for R from D, consistent with [S20]/[S21]. Full texts could not be opened by the reviewer either: `patents.justia.com`, `www.manualslib.com`, `ownersmanual.kia.com` and `www.nissan.com.mt` all failed DNS (outside the session's allowed domains). No threshold could be confirmed from a full document; the Kia 2 km/h and Jaguar 24 km/h figures remain unchecked.
8. **note: Module 4 coverage has a gap around a paused store.** Recommendation 4 drives the visual interlock from a per-car flag computed in `stepOnce`. Scenario D calls `store.pause()` before selecting R, so with the store paused at speed the flag would not be recomputed after `setGearSelector('R')` and Module 4 would show a stale state. Section 15 Q7 raises the question, but test 8 covers only the from-rest case; add a case "paused at > $v_\text{th}$, select R" or specify that `setGearSelector` refreshes the flag. Otherwise the recommendation covers both cars, the D-while-reversing symmetry and Module 4, and alternatives (B-0 to B-5, T-1 to T-4, M-1/M-2) are adequate.

### Author responses

Pending author response.

### Unresolved disagreements

Recorded verbatim. Never resolved silently.

- Finding 2 (should-fix): the regeneration-versus-plugging verdict for the EV is not supported by the evidence offered, and check E6 cannot discriminate.
- Finding 3 (should-fix): the "true" clutch slip power (415.5 kW, I5) and clutch energy (1,095.2 kJ) violate the model's own energy balance.
- Finding 4 (should-fix): claim tags do not meet the report's own evidence rule.
- Finding 5 (should-fix): the cited production evidence leans towards B-2 (reselect), but B-1 (auto-engage) is recommended without saying so.
