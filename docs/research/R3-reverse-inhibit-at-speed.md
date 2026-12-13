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

Pending.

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

Pending.

## 8. Current vs expected behaviour

Pending.

## 9. Supporting evidence and primary references

Pending.

## 10. Alternative modelling approaches

Pending.

## 11. Uncertainty and sensitivity analysis

Pending.

## 12. Recommended engineering decision

Pending.

## 13. Proposed verification and validation tests

Pending.

## 14. Implications for educational slices

Pending.

## 15. Unresolved questions

Pending.

## Reproduction

Pending.

## Independent review

Written by a reviewer who did not author the report and who tried to refute it: derivations, dimensions, parameter conventions, every reachable reference, every number (by re-running the experiment), alternative explanations, and whether the evidence supports the recommendation.

### Reviewer findings

### Author responses

### Unresolved disagreements

Recorded verbatim. Never resolved silently.
