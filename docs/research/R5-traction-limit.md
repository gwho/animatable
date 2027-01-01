# R5: What limits launch force, and what is the simplest traction model that answers Slice 15?

- **Issue:** #135
- **Author:** Claude, for the repository owner
- **Investigated SHA:** `55ddf6c9769aa605000bf2768897b932471d30da`
- **Status:** In review

Claim tags and citation rules are those of [TEMPLATE.md](TEMPLATE.md). Sources are listed as S1 to S15 in §9; all were accessed on 2026-12-28. "Experiment" means `experiments/R5-traction-limit.mjs`, with its section number.

> **Corrected on 2026-12-29.** The first version said that equal grip gives a tie to 50 km/h, for the friction values tried, without naming the limit of that claim in the summary. The owner found the counterexample in §8. The reviewer of the first version had also seen the tie break between $\mu$ = 1.3 and 1.35, and that remark had stayed in §8 only.
>
> **Note of 2026-12-31 (B11, [#137](https://github.com/gwho/animatable/issues/137), [ADR 0015](../adr/0015-gear-loss-follows-the-power-flow.md)).** The report and its experiment are unchanged and describe the model at the investigated SHA. Every result **without rotating inertia** stands: in those launches the machine drives the wheels throughout. The results **with** R4's illustrative inertias used lossless reflection. Rerun with the gear loss on the force the gears carry ($\eta K$ in place of $K$), they become:
>
> | With illustrative inertias | In this report | Since B11 |
> | --- | --- | --- |
> | Tie to 50 km/h holds up to $\mu\lambda$ (set by the ICE) | 0.554 | 0.566 |
> | The EV's own threshold | 0.641 | 0.642 |
> | EV ahead at 50 km/h, $\mu\lambda$ = 0.60 | 0.012 s | 0.006 s |
> | Largest EV lead between the two thresholds | 0.044 s | 0.030 s |
> | No limit: ICE ahead at 50 km/h | 0.048 s | 0.073 s |
> | EV's lead at 100 km/h, $\mu$ = 0.9, share 0.50 | 1.08 s = 0.64 + 0.44 | 1.06 s = 0.64 + 0.42 |
> | Example 2: effective inertia, acceleration, force at the road | 2,060.5 kg, 5.458 m/s², 9,326 N | 2,015.9 kg, 5.579 m/s², 9,528 N |
>
> The conclusions keep their direction. $\mu\lambda$ = 0.661 is no longer the point where both cars need equal time (they differ by 0.018 s there); that a tie in time does not prove a tie in motion does not depend on it.

## 1. Executive summary

- **What limits the force.** The driven tyres can pass at most about $\mu N$ to the road, friction coefficient times the load on the driven axle [APPROX]. At launch both model cars ask for more than a typical road gives: 10,688 N (EV) and 11,460 N (ICE), against 7,284 N of grip for $\mu$ = 0.9 and half the weight on the driven axle [DERIVED].
- **Slice 15's question, answered in the model.** Two cars with the same mass (undriven-wheel inertia included), resistance, available traction and starting speed follow the same motion **while both are limited by traction**. Once either is limited by its powertrain instead, they can separate. Nothing about equal grip alone makes a tie [DERIVED].
- **Where that ends for these two cars.** What counts is the product $\mu\lambda$, friction times driven-axle share. Driving forward at full throttle on the flat, with static load and no rotating inertia, they reach 50 km/h together if $\mu\lambda \le$ **0.660**, the EV's wheel force divided by its weight. That is $\mu$ = 1.32 at share 0.50 and 1.10 at share 0.60. Above it the EV runs out of torque first and the ICE is ahead: by 0.163 s at $\mu$ = 1.2 and share 0.60 (§8, experiment §10) [DERIVED].
- **Below the threshold, grip sets the launch, not the 400 N·m.** At $\mu$ = 0.9 and share 0.50 the EV can use only 272.6 N·m at launch, and an 800 N·m motor of the same peak power gains nothing. Above the threshold, more motor torque does help [DERIVED].
- **The EV's lead comes later, from two causes.** At full throttle with static load, no inertia, share 0.50 and $\mu$ = 0.9 it gains 0.91 s between 50 and 100 km/h: 0.64 s because the ICE stops driving during its upshift, and 0.27 s because the EV has more power at the wheels once grip no longer decides. At that share, the shift is nearly the whole lead up to $\mu$ of about 0.7; with more grip, power matters more (§8). With R4's illustrative inertias the lead is 1.08 s: 0.64 s and 0.44 s [DERIVED].
- **Without a limit, the model's ICE is the quicker car to 50 km/h at full throttle,** by 0.23 s (0.05 s with R4's illustrative inertias). At half throttle the EV is, by 0.21 s (experiment §10). So "instant torque wins the launch" is false at full throttle in today's model too [DERIVED].
- **Recommended model:** cap the driving force at $\mu N$ by reducing engine or motor torque, with no wheel spin (ideal traction control). A wheel-slip state is not needed for this question: if the controller holds peak friction, slip of 5 to 10 % changes the EV's 0–100 km/h time by only 3 to 20 ms, tried at $\mu$ = 0.8 and 1.0 with share 0.52 (experiment §6). A controller that holds less than the peak acts like a lower $\mu$. Uncontrolled wheel spin changes it by seconds, and the capped model must not be used for that [RECOMMENDATION].
- **Main weakness: load transfer.** Ignoring it understates a rear-drive car's grip by 16 % and overstates a front-drive car's by 20 % at $\mu$ = 1.0 and the estimated centre-of-gravity heights of §9 (experiment §7) [DERIVED]. It can **reverse the ranking** of a front-drive and a rear-drive car. Until load transfer is modelled (P4), compare only cars with the same driven axle.
- **Uncertainty.** $\mu$ is the largest: published dry values run from 0.83 to 1.2 depending on the tyre, road and method. All of them come from braking tests; no driving-side data for car tyres was found.
- **What this report shows.** Its calculations agree with each other and with today's code. That is verification. No result here was compared with a measured launch, so nothing is validated.

## 2. Research question and motivation

What limits the force a tyre can put on the road, how do real cars handle that limit at launch, and what is the simplest model that answers Slice 15's question: "Is 400 Nm at 0 rpm really what wins the launch?"

The model has no limit today (debt TD-13, audit F21). R2 §3e showed that a limit moves the EV's 0–100 km/h time by 12 to 20 %, using assumed values. P3 (ADR 0014) needs sourced ranges, a mechanism and known limits before it is designed.

## 3. Existing implementation

- `computeLongitudinalForces` sets the driving force to wheel torque over wheel radius, without a cap: [`vehicleDynamics.ts#L69`](https://github.com/gwho/animatable/blob/55ddf6c9769aa605000bf2768897b932471d30da/src/physics/vehicleDynamics.ts#L69).
- The EV gives 400 N·m from rest: [`powertrains.ts`](https://github.com/gwho/animatable/blob/55ddf6c9769aa605000bf2768897b932471d30da/src/physics/powertrains.ts). The ICE launches with the engine held at 2,800 rpm while the clutch slips: [`drivetrain.ts`](https://github.com/gwho/animatable/blob/55ddf6c9769aa605000bf2768897b932471d30da/src/physics/drivetrain.ts).
- Road wheels roll without slip in every display and in the equivalent mass (ADR 0013).
- The model has no axle loads, no centre-of-gravity height and no brakes.

## 4. Physical principles and governing equations

**Friction limit** [APPROX: a single coefficient for the tyre and road, independent of load, speed and temperature]:

$$|F_x| \le \mu N_d$$

**Static driven-axle load** [DERIVED from moments on a car at rest on level ground; on a slope the small shift between axles is ignored]:

$$N_d = \lambda\, m g \cos\theta$$

with $\lambda$ the static share of the weight on the driven axle.

**Upper bound on acceleration** [DERIVED]. On the flat, moving forwards, with no rotating inertia:

$$a \le \mu g \lambda - \frac{\tfrac12\rho C_d A v^2}{m} - C_{rr}\,g \;<\; \mu g\lambda$$

Motor torque does not appear. The bound has conditions. It needs static axle load: with load transfer a rear-drive car exceeds it. It fails if gravity helps (reversing downhill in this model). It also fails if the car rolls against its gear, because then resistance pushes in the driving direction.

**When a car is traction-limited** [DERIVED]. A car is **traction-limited** when its powertrain asks for at least $\mu N_d$ at the road, and **powertrain-limited** otherwise. A car in neutral or in the middle of a shift is powertrain-limited: it asks for nothing. Take two cars with the same $m$ and $M_u$ (below), the same resistance at every speed, and the same limit $\mu N_d$. If they start at the same speed and are both traction-limited, both obey

$$(m + M_u)\,\frac{dv}{dt} = \mu\lambda m g\cos\theta - F_{aero} - F_{roll} - F_{grade}$$

Motor torque, gear ratio and $M_d$ do not appear, so the two speeds are equal at every instant. This is sufficient for a tie, not necessary: two cars can also reach one speed at the same time by different motions (§8).

**The traction threshold** [DERIVED]. A car whose drivetrain offers the wheel force $F_w(v) = T(v)/r$ stays traction-limited up to speed $V$ while $\mu\lambda$ is no more than

$$\kappa(V) = \min_{0 \le v \le V}\frac{F_w(v)}{m g\cos\theta}$$

With rotating inertia part of $F_w$ never reaches the road. With $x = M_d/(m+M_u)$ and $F_{res}(v)$ the sum of the resistances:

$$\kappa(V) = \min_{0 \le v \le V}\frac{F_w(v) + x\,F_{res}(v)}{(1+x)\,m g\cos\theta}$$

The pair ties up to $V$ while $\mu\lambda$ is no more than the **smaller** of the two cars' thresholds. The formulas assume a start from rest, static load, a fixed throttle and a car that speeds up throughout. $F_w$, and so the threshold, changes with throttle, gear and direction.

**Slip ratio when driving** [definition]: $s = (\omega r - v)/(\omega r)$, 0 when rolling, 1 when spinning at rest. Friction rises with slip to a peak and then falls [EMPIRICAL, S2: "the maximum friction is normally found at a slip rate of about 7–20 %"].

**Energy at a slipping tyre** [DERIVED]. The wheel gives $F\omega r$ and the car receives $Fv$, so the tyre contact dissipates

$$P_{slip} = F(\omega r - v) = F v\,\frac{s}{1-s}.$$

**Energy when torque is reduced instead** [DERIVED]. If the motor makes less torque at the same speed, it does less work. Nothing is dissipated in its place. Undelivered torque is not heat.

**Load transfer** [DERIVED from moments about the ground, with drag acting at ground level]. $N_d = \lambda mg \pm m a h/L$, plus for rear drive and minus for front drive. At the limit on the flat, with small drag:

$$F_{max} = \frac{\mu\lambda m g}{1 \mp \mu h/L}$$

NREL's FASTSim uses the same form for its acceleration cap, with no slip state (S10).

**Force at the road with rotating parts** [DERIVED, from the wheel's own equation of motion]. Part of the wheel torque spins up what is geared to the driven wheels:

$$F_x = \frac{T}{r} - M_d\,a, \qquad M_d = \frac{J_{wheels,d} + \sum J_i G_i^2}{r^2}$$

The undriven wheels are not in $M_d$. The road pushes them through the car, so their inertia is part of what $F_x$ must accelerate:

$$F_x = (m + M_u)\,a + F_{aero} + F_{roll} + F_{grade}\quad\text{(resistances as positive magnitudes)}$$

**Where rolling resistance acts.** The model treats it as a force on the car. A real driven tyre meets its own rolling resistance before the contact force, so this convention counts up to $C_{rr}N_d$ too much against the limit. That is $C_{rr}/\mu$, or 1.3 % at $\mu$ = 0.9 [DERIVED].

## 5. Variable definitions, SI units and sign conventions

| Symbol | Meaning | Unit | Sign convention |
| --- | --- | --- | --- |
| $\mu$ | Peak tyre-road friction coefficient | 1 | ≥ 0 |
| $\mu_s$ | Sliding (locked or spinning) coefficient | 1 | ≥ 0 |
| $\lambda$ | Static driven-axle share of the weight | 1 | 0 to 1 |
| $N_d$ | Load on the driven axle | N | ≥ 0 |
| $F_x$ | Driving force at the driven tyres' contact | N | + in the selected direction |
| $T$ | Wheel torque | N·m | + in the selected direction |
| $a$, $v$ | Acceleration, road speed | m/s², m/s | + in the selected direction |
| $M_d$, $M_u$ | Equivalent mass of parts geared to the driven wheels; of the undriven wheels | kg | ≥ 0 |
| $F_w$, $F_{res}$ | Wheel torque over radius, before any limit; sum of the resistances | N | $F_w$ + in the selected direction; $F_{res}$ + when it opposes motion |
| $\kappa$ | Traction threshold: the largest $\mu\lambda$ at which a car stays traction-limited | 1 | ≥ 0 |
| $h$, $L$ | Centre-of-gravity height; wheelbase | m | > 0 |
| $s$ | Slip ratio when driving | 1 | 0 to 1 |

## 6. Assumptions and operating limits

1. One friction coefficient per run. Real friction depends on the tyre, surface, water, speed, load and temperature.
2. Ideal control: the torque is cut at once and exactly. Real motors respond in under 10 ms and engine throttles in over 200 ms (S7), so the ideal suits the EV better than the ICE.
3. Straight line, full throttle, level road in the experiment.
4. No load transfer except in experiment §7.
5. Both cars have 1,650 kg, a teaching choice (R2).
6. The inertias in experiment §9 are R4's illustrative values.

## 7. Worked numerical examples

**Unit check.** $\mu$ [1] × $m$ [kg] × $g$ [m/s²] × $\lambda$ [1] = kg·m/s² = N. $\tau$ [N·m] × $G$ [1] × $\eta$ [1] ÷ $r$ [m] = N.

**Example 1: the EV at launch on a dry road,** $\mu$ = 0.9, $\lambda$ = 0.52 [DERIVED].

1. Demand: 400 · 9 · 0.95 / 0.32 = 10,687.5 N.
2. Weight: 1,650 · 9.81 = 16,186.5 N. Grip: 0.9 · 0.52 · 16,186.5 = 7,575.3 N. The demand is larger, so grip decides.
3. Rolling resistance: 0.012 · 16,186.5 = 194.2 N.
4. Acceleration: (7,575.3 − 194.2) / 1,650 = 4.473 m/s², instead of 6.360 m/s².
5. Motor torque the road can use: 7,575.3 · 0.32 / (9 · 0.95) = 283.5 N·m of the 400. (With a share of 0.50 it is 272.6 N·m.)
6. Friction needed to use all 400 N·m: 10,687.5 / (0.52 · 16,186.5) = 1.27.

**Example 2: the ICE as its clutch locks, with illustrative inertias, no limit** [DERIVED].

1. Lock-up speed: 2,800 rpm = 293.22 rad/s; 293.22 · 0.32 / 13.3 = 7.055 m/s.
2. Drive: 11,460.2 N. Resistance: 0.39445 · 7.055² + 194.2 = 213.9 N.
3. Wheels: 4.0 / 0.1024 = 39.06 kg, half of it on each axle. Engine and gearbox: 0.215 · 13.3² / 0.1024 = 371.4 kg. So $m_{eq}$ = 2,060.5 kg.
4. Acceleration: (11,460.2 − 213.9) / 2,060.5 = 5.458 m/s².
5. Force at the road: 11,460.2 − (19.53 + 371.4) · 5.458 = 9,326 N.
6. Check from the car's side: (1,650 + 19.53) · 5.458 + 213.9 = 9,326 N.

The planning estimate of "roughly 9,200 N" counted all four wheels as driven (9,220 N).

**Example 3: when the launch tie breaks,** no rotating inertia [DERIVED].

1. The EV's wheel force is constant up to 4,500 rpm, which is 60.3 km/h. So up to 50 km/h it is 10,687.5 N, and $\kappa_{EV}$ = 10,687.5 / 16,186.5 = **0.660**.
2. The ICE stays in 1st gear to 56.2 km/h. Its wheel force is 11,460 N while the clutch slips, rises to 13,167 N, then falls. At 50 km/h the engine turns at 5,512 rpm and gives 300.8 N·m, so 300.8 · 13.3 · 0.88 / 0.32 = 11,002 N, the lowest value on the way. $\kappa_{ICE}$ = 11,002 / 16,186.5 = **0.680**.
3. The smaller one decides: the tie holds up to $\mu\lambda$ = 0.660.
4. The owner's case: 1.2 · 0.60 = 0.72. Grip is 11,654 N, more than the EV's 10,687.5 N at every speed. The EV leaves the start on its own torque.
5. The ICE uses more: 11,460 N at the start, then up to the 11,654 N of grip. More force on the same mass wins.

## 8. Current vs expected behaviour

EV share 0.52, rear-drive ICE share 0.50, static load; experiment §4.

| Case | Current (`55ddf6c`) | With the limit | Abs. diff | Rel. diff |
| --- | --- | --- | --- | --- |
| EV 0–100 km/h, $\mu$ = 1.0 | 5.03 s | 5.86 s | +0.83 s | +17 % |
| EV 0–100 km/h, $\mu$ = 0.9 | 5.03 s | 6.39 s | +1.36 s | +27 % |
| EV 0–100 km/h, $\mu$ = 0.5 | 5.03 s | 11.72 s | +6.69 s | +133 % |
| ICE 0–100 km/h, $\mu$ = 1.0 | 6.02 s | 7.06 s | +1.04 s | +17 % |
| ICE 0–100 km/h, $\mu$ = 0.9 | 6.02 s | 7.52 s | +1.50 s | +25 % |
| EV 400 m, $\mu$ = 0.9 | 13.35 s | 14.41 s | +1.06 s | +8 % |
| ICE 400 m, $\mu$ = 0.9 | 14.17 s | 15.38 s | +1.21 s | +9 % |

**R2 §3e recomputed.** At $\mu$ = 1.0 the EV takes 6.05 s at share 0.50 and 5.63 s at 0.55. R2 gave 6.04 and 5.63 s, so its figures stand; the engine changes since then do not touch the EV's launch.

**EV lead, equal shares of 0.50** (ICE time minus EV time; experiment §4):

| $\mu$ | 0–50 km/h | 0–100 km/h | 400 m |
| --- | --- | --- | --- |
| 0.5 | 0.00 s | 0.66 s | 0.38 s |
| 0.7 | 0.00 s | 0.66 s | 0.63 s |
| 0.9 | 0.00 s | 0.91 s | 0.80 s |
| 1.2 | 0.00 s | 1.18 s | 0.98 s |
| no limit | −0.23 s | 0.99 s | 0.82 s |

### When the launch tie breaks

The zeros in the first column hold because every $\mu\lambda$ in those rows is at most 0.60. They are not a property of equal grip. The owner found a counterexample at $\mu$ = 1.2 and share 0.60, where the ICE is 0.163 s ahead. The first version of this report stated the tie in its summary without the threshold.

Equal grip on both cars, 0–50 km/h, no rotating inertia (experiment §10). The first two columns come from stepping through time; the last from a second method, integrating over speed [DERIVED].

| $\mu\lambda$ | Example | EV | ICE | ICE minus EV | Second method |
| --- | --- | --- | --- | --- | --- |
| 0.6000 | $\mu$ 1.2, share 0.50 | 2.414 s | 2.414 s | 0 | 0 |
| 0.6598 | just below | 2.191 s | 2.191 s | 0 | 0 |
| 0.66027 | the threshold | 2.189 s | 2.189 s | 0 | 0 |
| 0.6608 | just above | 2.189 s | 2.188 s | −0.0017 s | −0.0017 s |
| 0.6653 | above | 2.189 s | 2.172 s | −0.017 s | −0.017 s |
| 0.7200 | $\mu$ 1.2, share 0.60 | 2.189 s | 2.026 s | −0.163 s | −0.163 s |
| 0.8135 or more | neither car limited | 2.189 s | 1.964 s | −0.226 s | −0.226 s |

**The cause is the EV's own torque** [DERIVED]**.** At $\mu\lambda$ = 0.67 the EV has left the grip limit and the ICE has not. Raising the motor torque from 400 to 410 N·m restores the tie exactly. Letting the ICE shift in 0 s changes nothing, because its first shift comes at 56.2 km/h, and neither does a step four times smaller.

| Driven-axle share, both cars | 0.50 | 0.52 | 0.55 | 0.60 | 0.65 | 0.70 |
| --- | --- | --- | --- | --- | --- | --- |
| Friction at which the tie breaks | 1.321 | 1.270 | 1.200 | 1.100 | 1.016 | 0.943 |

**Demonstrated range** [DERIVED]**.** The tie was checked step by step for speed, not only at 50 km/h, at four values of $\mu\lambda$ and a fifth with inertias, and by time on a grid of 96 cases ($\mu$ 0.3 to 1.4, share 0.40 to 0.75): 75 ties and 21 broken, each as the threshold predicts. All on the flat, at full throttle, with these two cars. **General principle** [DERIVED]**.** The equation in §4 is not limited to that range, but its conditions are strict. It also covers grades, reverse and part throttle, but the threshold has another value there, and the experiment does not run them. By hand: at half throttle it is 0.256, set by the ICE; in reverse at full throttle it is 0.633, again set by the ICE, which offers only 10,253 N at launch. The second reviewer's own simulator confirmed the principle at 15 % uphill, rolling back and in reverse.

**What else ends the tie** [DERIVED]**:**

- **The first upshift,** at 56.2 km/h, however low the grip. A shifting car asks for no force, so it is not traction-limited.
- **Rotating inertia, but only by lowering the threshold.** With R4's illustrative values the tie holds exactly up to $\mu\lambda$ = 0.554. The first version said the tie needs no inertia; it needs equal undriven-wheel inertia. The first car to leave the limit is now the **ICE**, whose locked engine takes force to spin up, so the EV is 0.012 s ahead at 0.60. With more grip the ICE leads again, by 0.048 s without a limit.
- **Load transfer.** The limit then also depends on $h/L$. With the §9 values the ICE is 0.08 s ahead at $\mu$ = 0.9, because its centre of gravity is higher (first reviewer's run).
- **Unequal shares.** An EV at 0.52 against a front-drive ICE at 0.60 is 0.29 to 1.43 s behind at 50 km/h for $\mu$ from 1.2 down to 0.3.

**A tie in time is not proof of a tie in motion** [DERIVED]**.** With the inertias, both cars also need the same time at $\mu\lambda$ = 0.661. Their speeds differ by up to 0.22 m/s on the way. A test should compare speeds, not only times.

**Where the lead comes from** (equal shares, 0.50 unless stated; experiment §4). Running the ICE with a 0 s shift removes the interrupts. What is left is the difference in power at the wheels after the grip limit ends.

| $\mu$ | 0–100 km/h lead | from shifts | from wheel power | 400 m lead | from shifts | from wheel power |
| --- | --- | --- | --- | --- | --- | --- |
| 0.3 | 0.71 s | 0.71 s | 0.00 s | 0.25 s | 0.25 s | 0.00 s |
| 0.5 | 0.66 s | 0.66 s | 0.00 s | 0.38 s | 0.38 s | 0.00 s |
| 0.7 | 0.66 s | 0.64 s | 0.02 s | 0.63 s | 0.41 s | 0.22 s |
| 0.9 | 0.91 s | 0.64 s | 0.27 s | 0.80 s | 0.42 s | 0.38 s |
| 1.0 | 1.01 s | 0.64 s | 0.38 s | 0.87 s | 0.42 s | 0.45 s |
| 1.2 | 1.18 s | 0.64 s | 0.54 s | 0.98 s | 0.42 s | 0.55 s |
| 1.2, share 0.60 | 1.05 s | 0.64 s | 0.41 s | 0.87 s | 0.42 s | 0.44 s |
| no limit | 0.99 s | 0.64 s | 0.35 s | 0.82 s | 0.42 s | 0.39 s |

## 9. Supporting evidence and primary references

### Friction [EMPIRICAL; all braking]

| | Value | Conditions | Source |
| --- | --- | --- | --- |
| Dry, plateau | 1.2 | Summer tyre 225/45R17, one wheel, 70 km/h, test-track asphalt, brush-model fit (Table 2) | S1 |
| Dry, whole-stop average | 0.83 (0.77–0.89) | Small car with ABS, 20–40 km/h | S3 |
| Dry, locked | 0.73 (0.68–0.78) | The same car without ABS | S3 |
| Dry, whole-stop average | 0.87–1.08 g | Late-model ABS cars from 65 km/h (abstract only) | S4 |
| Wet, peak | 0.7–1.0 | 82 car tyres, wet asphalt (p. 12) | S2 |
| Wet, peak | 0.6–0.85 | A second survey of about 250 tyres by another method (p. 12) | S2 |
| Wet, plateau | 1.1 | As the first row, wet; water depth not stated | S1 |
| Wet, sliding | about 0.45–0.50 | Read off a chart (Fig. 3.3), so approximate | S2 |

S1 contradicts itself on the wheel load of the dry summer test: its Table 1 says 2 kN, its test log 4 kN. The fitted friction is the same in all three runs.

The dry values disagree (0.83 against 1.2) mainly because one is an average over a whole stop and the other the plateau for one good tyre on test asphalt. The same road also measures 0.9 with one reference tyre and 1.02 with another (S5): $\mu$ belongs to the pair.

### Driven-axle share [EMPIRICAL]

| Car | Front / rear % | Basis | Source |
| --- | --- | --- | --- |
| Tesla Model 3 Long Range RWD, 2018 | 47.8 / 52.2 | Weighed: 842.0 and 920.0 kg, no occupants | S6 |
| The same, two dummies and cargo | 46.3 / 53.7 | Weighed: 907.5 and 1,052.0 kg | S6 |
| Tesla Model 3 RWD, 2024 | 48 / 52 | Kerb; driver and fuel basis not stated | S8 |
| BMW 328i RWD, 2016 | 50 / 50 | as above | S8 |
| VW Golf GTI (front drive), 2018 | 60 / 40 | as above; the 2024 row says 55 / 45, which looks wrong | S8 |

So: rear-drive EV 0.52 to 0.54, rear-drive ICE about 0.50, front-drive ICE about 0.60. R2's 330i and C 300 have no rear-drive row in S8, so the 328i stands in for them.

### Control [EMPIRICAL unless noted]

- Motor torque responds in "less than 10 ms"; opening an engine's throttle actuator takes "more than 200 ms" (S7, p. 1132). The same paper names engine control, brake control and torque transfer as the methods, and says brakes should be used with engine control because they "often have thermal problems".
- Experimental slip targets: 0.1 (S7, p. 1135). No production target was found.
- GM's launch-control patent limits propulsion torque to a wheel-slip profile and says "some amount of wheel slip is necessary … to optimize acceleration from a standstill" (S9). A patent shows a method, not what a production car does.
- Brake-based control dissipates energy: "the brake intervention on the slipping wheel converts the engine torque in the brake into heat" (S11, patent). That a torque cut dissipates nothing has no direct source; it is derived in §4.

### Models without a slip state

- FASTSim's cap is $\mu$ × axle share × $g$ / (1 + $h\mu/L$) with a signed $h$ (S10, `vehicle.rs` lines 595–601).
- FASTSim's 0–60 mph times were within 5 % for three-quarters of 12 vehicles and within 10 % for all (S12). The "measured" times are averages from a website, and the report does not say which cars were limited by grip. This shows that a model without slip can reach 10 %, **not** that its cap was validated.
- Counter-evidence: Petersen and Starkey modelled a car capable of "high rates of tire slip" with a friction-slip curve (S13, abstract only).

### Centre of gravity

Measured fits: height = 0.329 × roof height for battery EVs, 0.375 for ICE cars (S14, Fig. 2). With S8's roof heights and wheelbases, $h/L$ is about 0.165 (Model 3), 0.191 (BMW 3 Series) and 0.207 (compact front-drive) [DERIVED estimates, not measurements of those cars].

### References

- **S1** Svendenius J., *Validation of the Brush Model towards VTI-measurement data recorded at Hällered 2005*, Lund University, 2007, ISRN LUTFD2/TFRT--7616--SE. <https://lup.lub.lu.se/search/files/4374572/8627410.pdf>
- **S2** Wallman C.-G., Åström H., *Friction measurement methods and the correlation between road friction and traffic safety*, VTI meddelande 911A, 2001. <https://www.diva-portal.org/smash/get/diva2:673366/FULLTEXT01.pdf>
- **S3** *Sustainability* 15(8), 6945, 2023. <https://www.mdpi.com/2071-1050/15/8/6945>
- **S4** SAE 2023-01-0616, **abstract only**. <https://saemobilus.sae.org/content/2023-01-0616/>
- **S5** NHTSA, 87 FR 34800, 8 June 2022, Table 1. <https://www.govinfo.gov/content/pkg/FR-2022-06-08/html/2022-12243.htm>
- **S6** NHTSA report NCAP-KAR-18-020, 2018 Tesla Model 3, Data Sheet 1 (p. 6). <https://nrd-static.nhtsa.dot.gov/reports/vehdb/v10000/v10300/v10383R002.pdf>
- **S7** Hori Y., Toyoda Y., Tsuruoka Y., "Traction Control of Electric Vehicle", *IEEE Trans. Ind. Appl.* 34(5), 1998, pp. 1131–1138. Copy read: <https://gcp-web.sjsu.edu/people/burford.furman/docs/me190/Traction%20Control%20of%20Electric%20Vehicle.pdf>
- **S8** Transport Canada, Canadian Vehicle Specifications, through the NHTSA vPIC API. Example: <https://vpic.nhtsa.dot.gov/api/vehicles/GetCanadianVehicleSpecifications/?Year=2024&Make=Tesla&Model=&units=&format=json>
- **S9** US 8,175,785 B2 (GM). <https://patents.google.com/patent/US8175785B2/en>
- **S10** NREL FASTSim 2.1.2 source, `rust/fastsim-core/src/vehicle.rs`. <https://pypi.org/project/fastsim/2.1.2/>
- **S11** US 6,893,380 B2. <https://patents.google.com/patent/US6893380B2/en>
- **S12** NREL, FASTSim validation report, 2018, §4.2.1. <https://afdc.energy.gov/files/u/publication/fastsim_validation_rpt.pdf>
- **S13** Petersen M., Starkey J., SAE 960521, 1996, **abstract only**. <https://saemobilus.sae.org/papers/nonlinear-vehicle-performance-simulation-test-correlation-sensitivity-analysis-960521>
- **S14** Previati G., Mastinu G., Gobbi M., *World Electr. Veh. J.* 15(6), 266, 2024. <https://doi.org/10.3390/wevj15060266>
- **S15** US 7,747,363 B1 (Tesla), read in part: compares slip with a target from a lookup table and cuts the motor torque request. <https://patents.google.com/patent/US7747363B1/en>

### Unavailable evidence

- NHTSA PDFs with probable paired peak and sliding values (SAE 1999-01-1287, NADS 2006-01-0559): HTTP 403.
- The NHTSA report on 37 MY2023 vehicles with measured centre-of-gravity heights (regulations.gov NHTSA-2001-9663-0550): HTTP 403.
- The Transport Canada data dictionary, which would say whether driver and fuel are included: request rejected.
- Gillespie, *Fundamentals of Vehicle Dynamics*, and SAE full texts: no readable copy.
- Driving-side friction data for car tyres, and any comparison of a capped model and a slip model against one measured launch: searched for, not found.

## 10. Alternative modelling approaches

| | Mechanism | Answers Slice 15? | Cost |
| --- | --- | --- | --- |
| **A (recommended)** | Cap $F_x$ at $\mu\lambda mg\cos\theta$ by cutting torque | Yes | One friction value and one share per car. Keeps rolling without slip, the equivalent mass and a ledger with no new term. Cannot show wheel spin |
| B | Wheel-slip state with a friction-slip curve | Yes, and shows wheel spin | A second speed per car, a stiff equation at 60 Hz, a curve that needs tyre data nobody has given us, and a new dissipation entry. Breaks B8 and ADR 0013 while spinning |
| C | A with load transfer | Yes, and allows front against rear drive | Two more parameters per car. Still a closed form. Already planned as P4 and Slice 16 |
| D | A with sliding friction once demand exceeds grip | Bounds wheel spin | Force jumps at the limit, so it needs event location and can chatter |
| E | Brake-based control | Not needed | Needs a brake model and a heat entry |

**What B would add** (experiment §6, EV, share 0.52):

| | $\mu$ = 0.8 | $\mu$ = 1.0 |
| --- | --- | --- |
| Capped at the peak | 7.13 s | 5.86 s |
| Controlled slip of 0.05 / 0.10 / 0.20 at peak friction | +5 / +20 / +87 ms | +3 / +12 / +53 ms |
| Energy dissipated at the tyre with slip 0.10 | 61.8 kJ | 38.9 kJ |
| Uncontrolled spin throughout, friction 0.75 of the peak | 9.64 s | 7.62 s |

At peak friction, slip barely changes the time, but it does change the energy account. The capped model says nothing about that energy, and its lessons must say so. The 0.75 ratio is illustrative; the sources give 0.88 dry (S3, 0.73/0.83) and roughly 0.55 to 0.6 wet (S2).

## 11. Uncertainty and sensitivity analysis

- **$\mu$ and $\lambda$ cannot be told apart in this model under static load.** Only their product enters the limit, on any slope and with or without inertias, so no launch time can determine both. Once the product exceeds the largest force the car ever asks for (0.660 for the EV, 0.8135 for the ICE; no inertia, full throttle), the time no longer depends on it at all. With load transfer $\mu$ also appears alone, in $1 \mp \mu h/L$, so the two separate in principle [DERIVED].
- **Quality of control.** Holding 95 % of peak friction costs the EV 0.24 s to 100 km/h at $\mu$ = 1.0 and 0.39 s at 0.8; holding 90 % costs 0.52 and 0.82 s (experiment §6). That is far more than the effect of slip itself.
- **Elasticity** of the EV's 0–100 km/h time to $\mu$, at share 0.52, is −0.82 between 0.9 and 1.0, and −1.07 between 0.5 and 0.7 (experiment §4). In that range a 10 % error in $\mu$ is 8 to 11 % in time. It falls to zero once the car is powertrain-limited throughout.
- **Range.** For dry $\mu$ from 0.8 to 1.2 at share 0.52 the EV's time runs from 7.13 to 5.19 s. That spread is larger than the EV's whole lead over the ICE. The *lead* is steadier: 0.66 to 1.18 s over $\mu$ from 0.5 to 1.2 at equal shares of 0.50.
- **Load transfer** moves the EV from 7.13 to 6.29 s at $\mu$ = 0.8, and the front-drive ICE from 7.22 to 7.99 s. Static load ranks the front-drive ICE level with the EV; with transfer the EV leads by 1.7 s.
- **Threshold.** At share 0.52 the EV needs $\mu$ = 1.27 on static load to use all 400 N·m, but about 1.05 with load transfer. Whether 400 N·m is usable on an excellent dry road therefore depends on a term the recommended model omits. At $\mu \le$ 1.0 and share 0.52 both models say it is not. At a share above 0.66 the static model says that it is, even at $\mu$ = 1.0.
- **Rotating inertia.** Spinning up the drivetrain takes some of the wheel torque, so a car with inertia needs more torque to reach the limit. At $\mu$ = 1.0 the times rise by 0.12 s (EV) and 0.34 s (ICE).

### Conditions of each general claim

Every sentence in this report that says or implies "always", "never", "nothing" or "the same" was checked for hidden conditions [DERIVED, from §4 and the experiment].

| Claim | Holds when | Fails when |
| --- | --- | --- |
| The two cars tie | Same $m$, $M_u$, resistance and limit; same start; both traction-limited throughout | Either becomes powertrain-limited. Forward at full throttle: $\mu\lambda$ above 0.660 to 50 km/h, or any grip after 56.2 km/h. Reverse: above 0.633. Half throttle: above 0.256 |
| Grip decides, not torque | $\mu\lambda$ below the car's own threshold | Above it, torque decides at some or all speeds |
| An 800 N·m motor of the same peak power gains nothing | $\mu\lambda \le$ 0.660, no inertia. Then it holds at every speed, because both motors have the same power curve above the limit | Above 0.660, or with more peak power |
| Without a limit the ICE is quicker to 50 km/h | Default parameters, forward, full throttle, flat road. Smaller with inertias | Half throttle: the EV is 0.21 s quicker. 70 % throttle: the ICE by 0.06 s. Reverse: level to 1 ms (experiment §10). Not tried with other masses |
| The EV leads at 100 km/h because of shifting and wheel power | Equal shares, no inertia, $\mu\lambda$ from 0.15 to 0.72 and no limit. The split removes the shift first; another order could divide it differently | Unequal shares: a front-drive ICE at 0.60 leads an EV at 0.52 up to $\mu$ = 0.7 |
| $a < \mu g\lambda$ | §4's conditions: static load, flat or uphill, moving in the selected direction, no inertia | Gravity or resistance pushes in the driving direction; load transfer |
| Slip hardly changes the time | The controller holds peak friction; $\mu$ 0.8 and 1.0, share 0.52 | Friction falls with slip, or the controller holds less than the peak |
| Inertia raises the torque needed to reach the limit | The car is speeding up | It is slowing down |
| Load transfer raises rear-drive grip and lowers front-drive grip | Speeding up forwards; both axles stay loaded | Braking or reverse, where the axles swap roles |

## 12. Recommended engineering decision

1. **P3 implements option A,** off by default [RECOMMENDATION].
2. **Friction presets, labelled illustrative and inside the sourced ranges:** dry 0.9 (range 0.8–1.2), wet 0.7 (0.6–1.1), and low grip 0.3 for teaching. S1 measured 0.23–0.31 with a winter tyre on a low-friction test surface.
3. **Driven-axle share 0.50 for both cars by default,** settable per car. Like the equal mass, this isolates the powertrain. Sourced alternatives: 0.52 to 0.54 for the EV.
4. **Limit the force at the road, not the wheel torque,** when inertias are on, with the undriven wheels outside the driven side.
5. **Do not compare front and rear drive** before P4.
6. **State the threshold wherever a tie is claimed.** Slice 15 uses share 0.50 and $\mu$ up to 1.2, which stays below it ($\mu\lambda \le$ 0.60) without inertias, and shows one case above it.
7. **Call it "ideal traction control".** Never say that the undelivered work became heat.

## 13. Proposed verification and validation tests

- Launch acceleration against Example 1, and road force against Example 2, both from constants retyped in the test.
- With equal shares and $\mu\lambda$ below the smaller threshold, both cars have the same speed at every step to 50 km/h. Just above it they do not. Both sides are needed: a test of the tie alone passes on a model that always applies the grip force.
- The same with inertias, whose threshold is 0.554, and the end of the tie at the first upshift.
- A search for a counterexample to the bound in §4, including its excluded cases.
- 0–100 km/h against this experiment's times, which share no code with production.
- No limit gives results identical to today's in every bit.
- **Validation is not possible yet:** no measured launch with a known $\mu$ was found.

## 14. Implications for educational slices

- Slice 15's headline must carry its condition: the two cars are **level** to 50 km/h while both are traction-limited, which is $\mu\lambda \le$ 0.660 (static load, no inertias, full throttle, forward on a flat road). "Equal grip means a tie" is false.
- The slice should let the learner break the tie: raise friction or axle share until the EV runs out of torque. The answer to "Is 400 Nm at 0 rpm really what wins the launch?" then has two halves. Below the threshold, extra torque cannot be used. Above it, the ICE's wheel force is the larger one, so the EV's 400 N·m still does not win the first 50 km/h (full throttle, forward, no inertias; with inertias the EV leads by up to 0.044 s in between).
- Up to 100 km/h, under the same conditions, the EV's lead has two causes, not shifting and more power at the wheels, and the learner can separate them with a 0 s shift. The slice plan's "about 0.7 s at $\mu$ = 0.4" agrees with these results (0.71 s at 0.3 and 0.66 s at 0.5).
- $\min(F, \mu N)$ is the slice's mathematics: inequalities and saturation.
- The energy difference between "torque never made" and "torque burnt in a brake or tyre" deserves its own exercise.
- Slice 16 (load transfer) follows with a ready question: why does the front-drive car lose its advantage?

## 15. Unresolved questions

1. Peak and sliding friction measured while driving, not braking.
2. Slip targets in production launch control.
3. Whether the shares in S8 include driver and fuel.
4. Should P4 come before Slice 15 rather than after it? This report recommends keeping the order and restricting the comparison (§12, item 5).

## Reproduction

- **Command:** `node docs/research/experiments/R5-traction-limit.mjs`
- **Expected result:** 68 checks, exit code 0. 40 of them cover the launch tie (experiment §10).
- **In CI:** `scripts/__tests__/r5-traction-tie.test.mjs` runs the experiment and proves with two planted errors that its checks can fail.
- **Tolerances:** 0 for constants. Rounding of the printed value for hand examples. 2 ms against production, because both schemes are first order and their step errors together stay below that. 10 ms against R2, which used 60 Hz and printed two decimals. 1 ms for halving the step. For the tie: 1e-9 m/s and 1e-9 s, because below the threshold both cars run the same arithmetic; 0.05 ms between the two methods; 5e-6 on thresholds, half of the last printed digit; 1 ms on production leads, which are read to the end of a 0.26 ms step; 0.2 ms with inertias, where clutch lock-up falls inside a step.
- **Software:** Node 22.24.0, TypeScript 7.0.2, Linux.
- **Production comparison:** `npx tsc src/physics/index.ts --ignoreConfig --outDir <tmp> --module commonjs --target es2022`

## Independent review

### First version

Reviewer: a separate Claude reviewer instance that did not write the report. It rebuilt the runs with its own code (integration over speed, nothing shared), downloaded S1 to S15 again and searched for counterexamples. Verdict: accept after changes.

#### Reviewer findings

1. **Blocking.** "The EV's lead comes from not shifting" is false above $\mu$ of about 0.7: with a 0 s shift, 0.27 of the 0.91 s remains at $\mu$ = 0.9.
2. **Should-fix.** The tie to 50 km/h omitted two conditions: static load and no rotating inertia.
3. **Should-fix.** The acceleration bound omitted static load.
4. **Should-fix.** "$\mu$ and $\lambda$ cannot be told apart" named the wrong condition.
5. **Should-fix.** The slip runs assume peak friction at every slip value. A controller at 95 % of the peak costs 0.24 to 0.38 s.
6. **Should-fix.** "800 N·m gains nothing" holds only at the same peak power, or up to 50 km/h.
7. **Should-fix.** The wet range's 0.6 had no citation, and the measured 1.1 was left out.
8. **Nits.** Two axle shares mixed in the summary; "reaches the limit later" unclear; S1's wheel-load conflict not disclosed.

Checked and confirmed: the reviewer's own times for both cars at $\mu$ = 0.9 and for all three load-transfer cases at $\mu$ = 0.8 agree with this report to 0.01 s. The derivations of load transfer, slip power and road force are correct, and so are the cited values in S1 to S15, with S4 and S13 read as abstracts only.

Not checked: S2's sliding values (read off a chart), S14's figure beyond its legend, the 2024 GTI row in S8, and whether driving-side tyre data exists.

#### Author responses

All accepted and fixed. Findings 1, 5 and 6 also added runs to the experiment (§4, §6 and §8).

### Corrected version, 2026-12-29

Reviewer: a new Claude reviewer instance that wrote neither version. It wrote its own simulator in Python (fourth-order steps, with the delivered force found by bisection). Verdict: the correction is right and reproduced, with wording to fix before merging.

#### Second reviewer's findings

1. **Blocking.** §11 said that above the threshold a launch time does not determine $\mu\lambda$. False for the ICE up to 0.8135.
2. **Blocking.** "Without a limit the ICE is quicker to 50 km/h" omitted full throttle. At half throttle the EV wins by 0.21 s.
3. **Should-fix.** 0.660 needs "driving forward": in reverse the threshold is 0.633.
4. **Should-fix.** The summary's principle omitted equal starting speed and equal undriven-wheel inertia.
5. **Should-fix.** Three conditions in §11 and §14 were too wide, and one run at $\mu\lambda$ = 0.72 was claimed but not made.
6. **Nits.** Equality in the definition of traction-limited; a start from rest; a rounded threshold.

Confirmed with its own code: the counterexample to 0.02 ms, all four thresholds, every row of the threshold table, the axle-share row, the inertia cases and the end of the tie at the first upshift. It planted ten more errors in the experiment, and all were caught. Not checked: S1 to S15, and the load-transfer and slip runs.

#### Responses

All accepted and fixed. Findings 2, 3 and 5 also added runs to the experiment (§4 and §10).

A separate check against the repository's standards and the owner's request then added the glossary terms, claim tags, the runs behind every row of the threshold table, and two conditions in the summary.

### Unresolved disagreements

None.
