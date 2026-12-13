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

### Author responses

### Unresolved disagreements

Recorded verbatim. Never resolved silently.
