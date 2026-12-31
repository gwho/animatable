# R4: What rotational inertias and equation forms should the equivalent-mass model use, and how sure can we be?

- **Issue:** #115
- **Author:** Claude Opus 5.5 (research agent), for the repository owner
- **Investigated SHA:** `506611a1ee55b79db8f7bca11edbbb3001c9da50` (`master` on 2026-12-21)
- **Status:** Draft

> **Note of 2026-12-31 (B11, [#137](https://github.com/gwho/animatable/issues/137), [ADR 0015](../adr/0015-gear-loss-follows-the-power-flow.md)).** The report and its results are unchanged and describe the model at the investigated SHA. B11 has since happened, so the recommendation to keep lossless reflection (D5-3) has lapsed: the model now uses the η-weighted form of §4.3, with 1/η when the wheels drive the machine. What stands: the equivalent mass as a measure of stored energy, the inertia ranges and their lack of sources. What changes, with the same illustrative values: the EV's 0–100 km/h penalty is +4.19 % (+3.26 % to +6.28 % over the range) instead of +4.29 %, and the first-gear factor for acceleration is 1.21 (1.13 to 1.31) instead of 1.23, without the gearbox input side, as in this report.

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

## 1. Executive summary

- **The equation form is settled by physics, not by sources.** For parts geared rigidly to the wheels, kinetic energy is $\tfrac12 m_{eq} v^2$ with $m_{eq} = m + \sum J_i G_i^2 / r^2$ [DERIVED, §4]. Only the inertial term changes; weight and rolling resistance keep the physical mass $m$ [DERIVED].
- **Where drivetrain efficiency goes is a modelling choice with a small effect.** Two forms appear in the literature: efficiency on the engine torque only, or also on the reflected engine inertia ($J\eta G^2/r^2$). Neither source could be opened in full (§9, Unavailable evidence). For this car the difference is 12 % of the engine term, about 0.025 in first gear's mass factor [DERIVED, §7]. That is far smaller than the parameter uncertainty (§11). The η-weighted form is the one consistent with the model's current loss assumption; the lossless form is a simplification. **Recommendation for D5-3: keep lossless reflection** (efficiency on engine and motor torque only) for simplicity, because its effect is about eight times smaller than the parameter spread, and revisit it with B11 (TD-12) [RECOMMENDATION, §12].
- **No inertia value could be sourced to the standard R2 used.** The only primary source opened is the US EPA test regulation (40 CFR 1066.410 and 1066.310), which constrains wheel inertia indirectly. One opened paper quotes a manufacturer's flywheel range of 0.08–0.11 kg·m² for a 225 N·m engine. Everything else comes from search excerpts of sources that could not be opened. **Every inertia in this report is therefore an illustrative value inside a plausible range, and is labelled so** [RECOMMENDATION].
- **Illustrative set (whole car):** wheels 4.0 kg·m² (range 3.2–6.0), engine side 0.20 kg·m² (0.12–0.30), EV rotor 0.04 kg·m² (0.03–0.06). Mass factors: ICE first gear 1.23 (1.14–1.35), sixth gear 1.03; EV 1.043 (1.033–1.064) [DERIVED from illustrative values].
- **EV 0–100 km/h gets slower by exactly the mass factor.** This is an identity, not a finding: every force on the EV depends on speed only (rolling resistance uses the physical $m$), so $t_{100}$ scales with $m_{eq}/m$ (§4.2). For the illustrative set that is +4.29 % (+3.33 % to +6.43 % over the range) [DERIVED; experiment §6 demonstrates it numerically].
- **R2 and Slice 17 are affected.** EPA's equivalent test weight (ETW) is a translational setting on the dynamometer. The driven wheels' real inertia is added on top, and the 4WD rule ($I = 0.985 \cdot ETW$) suggests that about 1.5 % of ETW stands for one axle's wheels [UNVERIFIED interpretation]. So a simulator that uses $m$ = ETW *and* adds every wheel's inertia double-counts about 1.5 % by this interpretation, or 1.18 % (19.5 kg, one axle) with the illustrative wheel value. Slice 17 must state which convention it uses (§14).

## 2. Research question and motivation

Feature P2 (equivalent mass, ADR 0013 draft) and Slice 14 need values for wheel, engine and EV-rotor inertia, and a defensible equation form. The owner made decision D5-3 (efficiency on the reflected inertia: no) provisional until this report. The owner's brief asks for, per parameter: the source, units, vehicle class, uncertainty, range and limits; the relation between equivalent mass, physical mass and ETW; and the consequences for R2 and Slice 17. It also says not to manufacture precision.

## 3. Existing implementation

At `506611a`:

- [`vehicleDynamics.ts:64-88`](https://github.com/gwho/animatable/blob/506611a/src/physics/vehicleDynamics.ts#L64-L88) `computeLongitudinalForces`: $a = F_{net}/m$ with one mass for inertia, weight and rolling resistance. No rotational inertia anywhere (debt TD-14).
- [`drivetrain.ts:25`](https://github.com/gwho/animatable/blob/506611a/src/physics/drivetrain.ts#L25) `WHEEL_RADIUS_M = 0.32`, fixed (ADR 0007).
- [`drivetrain.ts:32-36`](https://github.com/gwho/animatable/blob/506611a/src/physics/drivetrain.ts#L32-L36): gears 3.8 … 0.8, final drive 3.5, reverse 3.4, ICE efficiency 0.88; [`drivetrain.ts:346-347`](https://github.com/gwho/animatable/blob/506611a/src/physics/drivetrain.ts#L346-L347): EV 9.0:1, efficiency 0.95.
- [`drivetrain.ts:188-330` `computeIceWheelTorque`](https://github.com/gwho/animatable/blob/506611a/src/physics/drivetrain.ts#L188-L330): the engine speed is **prescribed** while the clutch slips (held at the slip speed), during a shift (interpolated between the two gears' speeds) and in N or P (first-order lag); it equals the wheel-coupled speed only when the clutch is locked.
- [`energyLedger.ts`](https://github.com/gwho/animatable/blob/506611a/src/physics/energyLedger.ts): vehicle kinetic energy ½mv²; tractive work at the wheel is the hand-over to the upstream (drivetrain) boundary.
- R2 §6 assumption 1 lists "translational mass only" as an approximation [APPROX, R2].

## 4. Physical principles and governing equations

### 4.1 Kinetic energy of geared rotating parts [LAW → DERIVED]

Rolling without slip gives $\omega_w = v/r$. A part turning $G$ times as fast as the wheel has $\omega = G v / r$ and kinetic energy $\tfrac12 J \omega^2 = \tfrac12 (J G^2/r^2) v^2$. Summing over the coupled parts, $T = \tfrac12 m_{eq} v^2$ with

$$m_{eq} = m + \frac{J_w}{r^2} + \frac{J_e (i_g i_f)^2}{r^2}\Big|_{\text{clutch locked}} + \frac{J_{rotor}\, G_{EV}^2}{r^2}.$$

### 4.2 Equation of motion [DERIVED]

With constant $m_{eq}$, the power balance $\dot T = \sum F_{ext}\, v$ gives

$$m_{eq}\, a = F_t + F_{aero} - m g \sin\theta - C_{rr}\, m g \cos\theta \cdot \operatorname{sign}(v).$$

The same result follows from free bodies: wheel $J_w \dot\omega_w = \tau_{axle} - F_x r$, engine $J_e \dot\omega_e = \tau_e - \tau_{clutch}$, eliminated through $\omega_e = i_g i_f \omega_w$.

**Consequence for the EV** [DERIVED]: the EV has no clutch, so $m_{eq}$ is constant, and every force on the right depends on $v$ only. Then $dv/dt = F(v)/m_{eq}$, and the time to any speed scales exactly with $m_{eq}/m$. Any EV acceleration result in §8 and §13 is this identity, checked numerically, not an independent measurement.

### 4.3 Where the efficiency goes [DERIVED]

Let the gearbox pass a fraction $\eta$ of the torque that enters it (the model's assumption today, in both power-flow directions: TD-12). The torque entering is the engine torque minus what the engine's own inertia absorbs, $\tau_e - J_e \dot\omega_e$. Then

$$F_x = \frac{\eta\, i_g i_f}{r}\,(\tau_e - J_e \dot\omega_e) \;\Rightarrow\; m_{eq} = m + \frac{J_w}{r^2} + \frac{\eta\, J_e (i_g i_f)^2}{r^2} \quad\text{(η-weighted form).}$$

If instead the loss is tied to the engine torque only, the inertial torque passes without loss (**lossless form**, $J_e (i_g i_f)^2/r^2$). Both forms conserve energy if booked consistently. Under the model's own loss assumption (a fixed fraction $\eta$ of the torque *entering* the gearbox is passed on), the **η-weighted form is the consistent derivation** and the lossless form is a simplification. The lossless form is still defensible as a modelling choice (§12), but it is the less faithful of the two. In bookkeeping terms:

- **η-weighted:** $\eta J_e$ is an *effective coefficient* in the acceleration equation, not a change to the engine's energy, which stays physically $\tfrac12 J_e\omega_e^2$. The gearbox loss power is $(1-\eta)(\tau_e - J_e\dot\omega_e)\,\omega_e$: while the engine speeds up, its inertial power never enters the gearbox, so it *reduces* the loss compared with $(1-\eta)\tau_e\omega_e$. It is not an extra dissipated share of the stored energy.
- **Lossless:** the booked rotational energy is exactly the physical $\tfrac12 J_e\omega_e^2$.

When power flows from the wheels to the engine (for example engine braking, $\tau_e - J_e\dot\omega_e < 0$), a proportional-loss model gives $1/\eta$ on that path, not $\eta$, so the η-weighted form itself becomes direction-dependent. Deceleration alone does not decide this: with a locked clutch, zero engine torque and $\dot\omega_e < 0$, the gearbox input torque $-J_e\dot\omega_e$ is positive, so the slowing engine still delivers power to the wheels. The model applies $\eta$ in both directions today (TD-12), which is why this question belongs with B11.

### 4.4 Equivalent mass, physical mass and test weight [EMPIRICAL + UNVERIFIED interpretation]

- 40 CFR 1066.410(h)(1) (opened 2026-12-21): on a two-wheel-drive dynamometer, set the simulated inertia $I = ETW$; on a four-wheel-drive dynamometer, $I = 0.985 \cdot ETW$ [EMPIRICAL: regulation text].
- On a 2WD dynamometer the driven wheels and driveline really rotate, so their inertia adds to the simulated ETW; the non-driven wheels stand still. On a 4WD dynamometer all wheels rotate, and the simulated inertia is reduced by 1.5 %. **Interpretation:** ETW behaves as "translational test mass plus an allowance of about 1.5 % for the non-driven axle's wheels" [UNVERIFIED: the regulation does not state the rationale].
- 40 CFR 1066.310(b)(7)(ii)(B) (opened 2026-12-21), for vehicles above 14,000 lb GVWR only: effective mass $M_e = M + 56.7$ kg per tyre in road contact, "to account for the rotational inertia of the wheels and tires" [EMPIRICAL: regulation convention for heavy vehicles; **not** applicable to passenger-car values].

## 5. Variable definitions, SI units and sign conventions

| Symbol | Meaning | Unit | Sign convention |
| --- | --- | --- | --- |
| $m$ | Physical vehicle mass (in weight, rolling resistance and grade) | kg | > 0 |
| $m_{eq}$ | Equivalent (inertial) mass | kg | ≥ $m$ |
| $J_w$ | Sum of the four wheel assemblies (tyre, rim, hub, brake disc, half-shaft) about their spin axes | kg·m² | ≥ 0 |
| $J_e$ | Engine side of the clutch: crankshaft, flywheel (single or dual mass), clutch pressure plate | kg·m² | ≥ 0 |
| $J_{rotor}$ | EV motor rotor | kg·m² | ≥ 0 |
| $i_g, i_f, G_{EV}$ | Gear, final-drive and EV reduction ratios | – | > 0 |
| $r$ | Wheel radius (fixed, 0.32 m) | m | > 0 |
| $\eta$ | Drivetrain efficiency | – | (0, 1] |
| $\omega$ | Angular speed | rad/s | ≥ 0 for coupled parts in the selected direction |
| $v, a$ | Road speed, acceleration | m/s, m/s² | + forward |

## 6. Assumptions and operating limits

1. Rigid shafts and gears; no backlash or torsional compliance [APPROX: valid for longitudinal acceleration, not for shuffle oscillation at 2–10 Hz].
2. No tyre slip; $r$ constant [APPROX: tyre slip is a few percent at full-throttle launch; addressed by P3].
3. The engine contributes only while the clutch is locked; while it slips, shifts or is open the model prescribes the engine speed, so engine inertia cannot act there [APPROX: model structure, ADR 0013 draft].
4. Gearbox and propshaft parts are lumped by where they sit relative to the clutch [DERIVED rule]:
   - engine side of the clutch (crank, flywheel, pressure plate) into $J_e$, coupled only while the clutch is locked;
   - driven side of the clutch but upstream of the gear pair (clutch disc, gearbox input shaft) as a separate $J_{in}$ with reflection $(i_g i_f)^2/r^2$, coupled whenever a gear is engaged, **including while the clutch slips**. Lumping $J_{in}$ into $J_e$ instead drops it during slip: at 0.01–0.02 kg·m² that is 17–35 kg in first gear, about 1–2 % of $m$, which is not negligible. P2 either carries $J_{in}$ as its own term or states this error [OPEN for the ADR 0013 revision];
   - output side (output shaft, propshaft) into $J_w$ as $J_{out} i_f^2$. For a propshaft of 0.01–0.02 kg·m² that adds 0.12–0.25 kg·m² to $J_w$, i.e. 1.2–2.4 kg of equivalent mass, below 0.15 % of $m$ [DERIVED, values UNVERIFIED].
5. Inertias are constant (the variable-inertia DMF in the literature is out of scope).

## 7. Worked numerical examples

All with the illustrative set (§12), $r = 0.32$ m, $r^2 = 0.1024$ m².

1. **Wheels.** $J_w/r^2 = 4.0/0.1024 = 39.06$ kg (2.37 % of 1,650 kg).
2. **ICE first gear.** $i_g i_f = 13.3$; $0.2 \cdot 13.3^2/0.1024 = 345.49$ kg; $m_{eq} = 2{,}034.55$ kg, factor 1.233. η-weighted: $0.88 \cdot 345.49 = 304.03$ kg, factor 1.208. Difference 0.025 in the factor (41.5 kg).
3. **ICE sixth gear.** $i_g i_f = 2.8$; engine term 15.31 kg; factor 1.033.
4. **EV.** Rotor $0.04 \cdot 81/0.1024 = 31.64$ kg; $m_{eq} = 1{,}720.70$ kg, factor 1.0429. η-weighted rotor: 30.06 kg (difference 1.6 kg, 0.1 %).
5. **1→2 upshift energy** (owner's review A; wheel value 3.6 kg·m² to match the review): onset at $v^* = 15.62135$ m/s, engine energy out $\tfrac12 \cdot 0.2 \cdot (6200\pi/30)^2 = 42{,}154.18$ J (sign convention, R13.5a: positive = into the vehicle accounting boundary, so this is $-42{,}154.18$ J booked). The car coasts for 0.3 s with $m_{eq} = 1{,}685.16$ kg to 15.56969 m/s (exact solution of $m_{eq}\dot v = -(kv^2 + R)$). The engine reconnects at 3,902.84 rpm: in $+16{,}703.93$ J. Net 25,450.25 J leaves the vehicle accounting boundary. The seven significant figures here reproduce the owner's arithmetic from illustrative inputs; they are not physical precision (§12, item 4). The model has no engine friction, pumping or synchroniser loss terms, so it cannot say this energy is dissipated, only that it leaves the vehicle's books.
6. **Launch lock-up** (owner's review B): $\tfrac12 \cdot 0.2 \cdot (2800\pi/30)^2 = 8{,}597.52$ J at the 2,800 rpm slip speed, if the lock-up is located at its crossing.

## 8. Current vs expected behaviour

EV 0–100 km/h, flat, full throttle (experiment §6, independent RK4 model validated against production at 960 Hz to 3e-4 s; by §4.2 the relative differences are the mass factors exactly):

| Case | Current, independent RK4 (`506611a`, no inertia; production at 960 Hz: 5.0297 s) | Expected with rotating inertia | Abs. diff | Rel. diff |
| --- | --- | --- | --- | --- |
| LOW set (m_eq 1,705.0 kg) | 5.0299 s | 5.1975 s | +0.168 s | +3.33 % |
| ILLUSTRATIVE set (1,720.7 kg) | 5.0299 s | 5.2455 s | +0.216 s | +4.29 % |
| HIGH set (1,756.1 kg) | 5.0299 s | 5.3532 s | +0.323 s | +6.43 % |

The ICE needs P2's coupling and event handling (the engine term changes with gear and clutch state), so its effect is measured in the P2 PR, not here. A throwaway prototype in the owner's planning notes gave about +10 % on the ICE 0–100 km/h with engine 0.20 and wheels 3.6 kg·m² [UNVERIFIED here: not reproducible from this repository].

## 9. Supporting evidence and primary references

| Ref | Source | Accessed | What it supports |
| --- | --- | --- | --- |
| E1 | 40 CFR 1066.410(h)(1), *Dynamometer test procedure*, eCFR, up to date as of 2026-12-17. <https://www.ecfr.gov/current/title-40/chapter-I/subchapter-U/part-1066/subpart-E/section-1066.410> | 2026-12-21 | $I = ETW$ (2WD), $I = 0.985 \cdot ETW$ (4WD) |
| E2 | 40 CFR 1066.310(b)(7)(ii)(B), *Coastdown procedures for vehicles above 14,000 pounds GVWR*. <https://www.ecfr.gov/current/title-40/chapter-I/subchapter-U/part-1066/subpart-D/section-1066.310> | 2026-12-21 | Effective mass convention, +56.7 kg per tyre (heavy vehicles only) |
| E3 | L. Chen, X. Zhang, Z. Yan, R. Zeng, "Matching Model of Dual Mass Flywheel and Power Transmission Based on the Structural Sensitivity Analysis Method", *Symmetry* 11(2):187, 2019, doi:10.3390/sym11020187, §4 | 2026-12-21 | Manufacturer's range for a DMF's total inertia, 0.08–0.11 kg·m², car with a 225 N·m engine idling at 750 rpm |

**Recommended values** (whole car; every value is illustrative, chosen inside the range):

| Parameter | Illustrative | Range | Class | Basis | Tag |
| --- | --- | --- | --- | --- | --- |
| $J_w$ (4 wheels incl. tyre, rim, hub, disc) | 4.0 kg·m² | 3.2–6.0 | Mid-size car, 0.32 m radius | Excerpts: 0.8–1.5 kg·m² per wheel (§9 Unavailable, U3–U4); ETW cross-check 1.27 per wheel (§4.4, experiment §4) | [UNVERIFIED] |
| $J_e$ (crank + flywheel + clutch) | 0.20 kg·m² | 0.12–0.30 | 300–400 N·m petrol engine | E3 gives 0.08–0.11 for the flywheel alone on a 225 N·m engine; crank and clutch add to it; our engine makes 360 N·m. Excerpts U5 | [UNVERIFIED] |
| $J_{rotor}$ | 0.04 kg·m² | 0.03–0.06 | 150–200 kW PMSM | Excerpt U6: 0.0347 kg·m² for an 80 kW production motor; our motor makes 400 N·m | [UNVERIFIED] |
| Output-side driveline | lumped into $J_w$ | +0.12–0.25 kg·m² | – | §6 item 4 | [UNVERIFIED] |

### Unavailable evidence

These could not be opened from this session (network policy, access restrictions or a CAPTCHA). They are leads, not references, and nothing above rests on them alone.

- **U1** T. D. Gillespie, *Fundamentals of Vehicle Dynamics*, SAE, 1992 (revised ed. 2021, ISBN 9781468601770), ch. 2, eqs. 2-9b to 2-11. Search excerpts describe the tractive force as engine torque times the ratios, minus a bracket of $(I_e + I_t) N_{tf}^2 + I_d N_f^2 + I_w$ times $a/r^2$; whether $\eta$ multiplies the bracket could not be seen. Needs a library copy.
- **U2** J. Y. Wong, *Theory of Ground Vehicles* (5th ed., Wiley 2022). Excerpts mention an empirical passenger-car mass factor $\gamma_m = 1.04 + 0.0025\,\xi_o^2$. The coefficients, and whether $\eta$ appears in the general form, could not be checked. Experiment §3 compares it for information only: it gives 1.48 in first gear against 1.23 for the illustrative set. Read back for this car, the empirical form implies about 6.8 kg·m² for the wheels and 0.42 kg·m² engine side, both above this report's HIGH bounds (6.0 and 0.30). Possible reasons: the form was fitted to older, heavier engines and wheels, and its engine term lumps in gearbox parts (including the $J_{in}$ of §4.4). So the range of §9 may be biased low; it is not widened here because the form itself is unverified.
- **U3** Metz et al., "Moments of Inertia of Mounted and Unmounted Passenger Car and Motorcycle Tires", SAE 900760, 1990 (paywalled). Measured 44 tyres; the values could not be seen.
- **U4** "Problems of rotational mass in passenger vehicles" (ResearchGate 44003895; a copy on delibra.bg.polsl.pl). Excerpts quote wheel inertia of 0.77–0.83 kg·m² and say 80–90 % of engine inertia is the flywheel assembly. Blocked.
- **U5** Wiley *Int. J. Mech. Syst. Dyn.* 2022, doi:10.1002/msd2.12046. Excerpts give DMF primary 0.133, secondary plus cover 0.062 and clutch disc 0.01 kg·m². Blocked by a CAPTCHA.
- **U6** J. M. Miller, *Electric Motor R&D*, US DOE AMR 2013 (ape051). Excerpts give rotor inertia 0.0347 kg·m² for the 2012 Nissan Leaf's 80 kW motor. The PDF text could not be extracted.

## 10. Alternative modelling approaches

- **Constant mass factor $m(1+\delta)$** (R2 option F): one number per car. It cannot show the gear dependence that Slice 14 teaches, and it puts the engine into the mass while the clutch is open.
- **Empirical $\gamma_m = 1.04 + 0.0025\xi^2$** (U2): gear-dependent and simple, but unverified here, and it carries no coupling state.
- **Rotational degrees of freedom** (engine speed as a state, stick–slip clutch): needed for engine inertia during slip and shifts; outside Wave 5 (ADR 0013 draft, option C).

## 11. Uncertainty and sensitivity analysis

Sensitivities of the mass factor to each parameter at the illustrative point [DERIVED]:

- $\partial f/\partial J_w = 1/(m r^2) = 0.0059$ per kg·m², so ±1 kg·m² moves the factor by ±0.006;
- $\partial f/\partial J_e = (i_g i_f)^2/(m r^2)$: 1.047 per kg·m² in first gear, so ±0.1 kg·m² moves it by ±0.105;
- $\partial f/\partial J_{rotor} = 81/(m r^2) = 0.479$ per kg·m², so ±0.01 kg·m² moves it by ±0.005.

The engine-side inertia in the low gears dominates the uncertainty. The range LOW–HIGH spans 1.145–1.350 in first gear, against 0.025 for the η question (§7.2). So D5-3 is a second-order choice at today's evidence.

## 12. Recommended engineering decision

1. **Equation form** [RECOMMENDATION]: §4.1–4.2, with the coupling rules of the ADR 0013 draft.
2. **D5-3** [RECOMMENDATION]: **lossless reflection.** Reasons:
   - the η-weighted form is the consistent one under today's loss model (§4.3), so this is a simplification, chosen knowingly;
   - the effect (0.025 in first gear's factor, 0.1 % for the EV) is roughly an order of magnitude (about 8×) smaller than the LOW–HIGH parameter range (0.205);
   - $\eta$ is itself a lumped constant with an open direction problem (TD-12): when power flows from the wheels to the engine, a proportional-loss model would need $1/\eta$, so a correct η-weighted form needs B11's direction-dependent efficiency first;
   - an independent kinematic oracle works for either form ($\tfrac12 J\omega^2$ or $\tfrac12 \eta J\omega^2$), so testability does not decide it.

   An unverified lead only: search excerpts of U1 suggest a textbook form that keeps $\eta$ on the engine torque (§9); nothing here rests on it.

   Revisit with B11, when efficiency becomes direction-dependent.
3. **Defaults** [RECOMMENDATION]: all inertias 0 (decision D5-1). The course and tests use the illustrative set and its range, always labelled "illustrative, not sourced".
4. **No precision beyond two significant figures** for any inertia in the course.

## 13. Proposed verification and validation tests

For P2 (in its own PR):

- **Analytic:** a hand $m_{eq}$ per gear and for the EV from this report's table.
- **EV acceleration:** the EV 0–100 km/h ratio equals $m_{eq}/m$. This is an analytic identity (§4.2), so the test is an analytic oracle, with a tolerance set by the integrator's step error, not an empirical check.
- **Rotational energy:** equals $\tfrac12 J\omega^2$ from event-time kinematics, independent of production helpers.
- **η form:** a mutant that applies $\eta$ to the reflected inertia must be killed by a dedicated test (M60).

**Validation:** none possible at the level of sourced values. Slice 17 will judge whole-car metrics against class medians instead.

## 14. Implications for educational slices

- **Slice 14:**
  - teach the derivation (§4.1–4.2) and the per-gear table (§7);
  - quote inertias as illustrative with ranges (§9), never as facts about a real car;
  - include the sensitivity sentence of §11;
  - keep D5-3 as a stated modelling choice, with its two forms.
- **R2 / Slice 17:** state whether the simulator mass is ETW or kerb mass. With ETW and P2's wheel inertia on, roughly 1.2–1.5 % of mass is counted twice (1.18 % with the illustrative wheels, 1.5 % by the ETW interpretation; §4.4, interpretation unverified). R2's EV gap (−18 % at 0–100 km/h) narrows by only 3–6 points from rotating inertia (§8), consistent with R2 experiment 3e. R2's "ICE matches the class median" would not survive P2 at the illustrative values, which supports R2's "compensating errors" caveat.

## 15. Unresolved questions

1. Does Gillespie's eq. 2-9b put $\eta$ on the inertia bracket? (Library check; it would not change the recommendation at today's evidence.)
2. Sourced wheel and engine inertias for a 1,650 kg, 360 N·m class car: the SAE 900760 tables or a manufacturer specification.
3. A traction-motor rotor inertia for a 400 N·m, 18,000 rpm machine.
4. The rationale for the 0.985 factor in 40 CFR 1066.410(h)(1).

## Reproduction

- **Command:** `node docs/research/experiments/R4-rotating-inertia.mjs`
- **Inputs, expected results, actual results, tolerances:** printed by the experiment; 41 checks, `ALL PASS` at `506611a`.
- **Software:** Node 22.23.5, TypeScript as locked in `package-lock.json`, Linux.
- **Production comparison:** `npx tsc src/physics/index.ts --ignoreConfig --outDir <tmp> --module commonjs --target es2022` (read-only build; the script requires the output).

## Independent review

Reviewer: a separate Claude reviewer instance that did not write the report, given only the report, the experiment, the template, the course contract and the production source at `350955d`. It recomputed every table number by hand (all within 0.1 %) and ran the experiment (24 checks, `ALL PASS` at that commit). It could not open E1–E3 (network policy in its session), so the source wording still needs a reviewer with eCFR and MDPI access. Verdict: approve after fixes.

### Reviewer findings

1. **Blocking.** Executive summary gave the η difference as "about 0.05" in first gear's factor; it is 0.025.
2. **Should-fix.** Under the model's own loss assumption the η-weighted form is the consistent derivation; the report did not say so, the oracle argument applies to both forms, and the U1 reason rested on an unopened source. Reverse power flow would need $1/\eta$.
3. **Should-fix.** The EV "same fraction" result is an identity ($t_{100} \propto m_{eq}$), not a measurement, and the script did not assert it.
4. **Should-fix.** Clutch disc and input shaft stay coupled during slip; lumping them into $J_e$ drops 17–35 kg in first gear.
5. **Should-fix.** The empirical $\gamma_m$ implies wheel and engine inertias above the HIGH bounds; not discussed.
6. **Should-fix.** Two "hand" checks were tautological; $\eta_{ICE}$, $C_d$, $A$, $\rho$, $C_{rr}$, $g$ unchecked; η-weighted numbers not computed.
7. **Nits.** LOW factor 1.14 not 1.15; "ten times" is about 8×; "Current" column is the RK4 value; sign convention for "out"; precision of reproduced figures; double-count share 1.18 % with illustrative wheels; citation (h)(1) vs (h)(1)(ii).

### Author responses

1. Fixed (§1).
2. Accepted. §4.3 now says the η-weighted form is consistent and lossless is a simplification, and adds the reverse-power-flow ($1/\eta$) point. §12 rewritten: reason "testability" dropped as non-deciding, U1 demoted to an unverified lead. The recommendation (lossless) stands, on simplicity and the size of the effect relative to the parameter spread, until B11.
3. Accepted. Identity stated in §4.2 and §1; §13 test reframed as an analytic oracle; the experiment now asserts $t_{100}(m_{eq})/t_{100}(m) = m_{eq}/m$ to $10^{-6}$ for each set.
4. Accepted. §4.4 item 4 now separates $J_{in}$ (coupled whenever a gear is engaged) and states the error of lumping it into $J_e$. Carried to the ADR 0013 revision as an open design point.
5. Accepted. §9 U2 notes the implied values and that the range may be biased low; not widened because the form is unverified.
6. Accepted. The experiment now checks all vehicle constants and $\eta_{ICE}$ against production, replaces the tautological checks with checks against the report's typed values, and asserts the η-weighted numbers (41 checks, `ALL PASS`).
7. All fixed.

### Unresolved disagreements

None. Open: E1–E3 wording not yet checked by a reviewer with access to the sources.
