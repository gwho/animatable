# 0013. Rotating parts enter the longitudinal model as a coupling-aware equivalent mass

- **Status:** Accepted (2026-12-23, PR #118 merged as `7e49b46`; issue #117)
- **Date:** 2026-12-22
- **Text:** revision 2.4: the owner-approved revision 2.1 (2026-12-22), brought into line with the code. What changed is listed at the end.
- **Evidence:** research report R4 (`docs/research/R4-rotating-inertia.md`); measured numbers from `docs/research/experiments/P2-equivalent-mass.mjs`
- **Owner decisions:** D5-3 lossless reflection, D5-9 `gearboxInputKgM2`, D5-10 downshift at the step start, D5-11 located lock-up and release

> **Amended by [ADR 0015](0015-gear-loss-follows-the-power-flow.md) (B11, #137).** D5-3 is replaced: the gears lose power on the force they carry, so parts in front of them resist acceleration as $\eta K$ in driving flow and $K/\eta$ in driven flow. Stored energy, the coupling rules, the coupling work, the event order and the event limit below stand. The measured times in Consequences are from before that change.

## Context

The model accelerates a point mass: $a = \Sigma F / m$ (`computeLongitudinalForces`, `vehicleDynamics.ts`). Wheels, the EV rotor and the ICE crank, flywheel, clutch disc and gearbox input shaft have no rotational inertia (debt TD-14, audit F22, R2 assumption 1). Slice 14 asks "Why does first gear make the car feel heavier?", which the model cannot answer today.

Constraints from earlier decisions:

- Policy Q1: new physics is opt-in, with a bit-identical default.
- ADR 0007: parameters are `SimParams`, validated fail-fast, never clamped.
- ADR 0008: Filippov classification at the EV torque cliff.
- ADR 0009: B2 direction inhibit (latched neutral).
- ADR 0010: ICE step split at shift onset and end.
- ADR 0011: energy ledger booked per integration sub-interval.

## Decision

### 1. Physics

#### 1.1 Equation

A part that turns in proportion to the road speed, $\omega_i = G_i v / r$, has kinetic energy $\tfrac12 J_i\omega_i^2 = \tfrac12 (J_i G_i^2/r^2)\,v^2$. So the total is

$$T = \tfrac12 m_{eq} v^2, \qquad m_{eq} = m + \sum_{i\ \in\ \text{coupled}} \frac{J_i G_i^2}{r^2}.$$

$G_i^2$ makes the result independent of the sign of $\omega_i$.

For constant $m_{eq}$, $dT/dt = \Sigma F_{ext}\,v$ gives $m_{eq}\,a = F_t + F_{aero} + F_{grade} + F_{roll}$ (R4 §4.1–4.2).

- Only the **inertial** term uses $m_{eq}$.
- Weight and rolling resistance keep the physical mass: $F_{grade} = -m g\sin\theta$ and $F_{roll} = -C_{rr} m g\cos\theta\,\operatorname{sign}(v)$.

**D5-3: lossless reflection, an explicit approximation.** (Replaced by ADR 0015.)

- $\eta$ multiplies the engine or motor torque only, as today: $F_t = \tau\,G\,\eta/r$. The reflected inertia enters $m_{eq}$ without $\eta$.
- The **η-weighted** form, $\eta J_e G^2/r^2$, is the one consistent with the model's existing loss assumption, under which the gearbox passes a fraction $\eta$ of the torque that *enters* it. That torque is $\tau_e - J_e\dot\omega_e$ (R4 §4.3).
- **Lossless is adopted pending B11** for three reasons:
  - its effect is 0.025 in first gear's mass factor, about 8× smaller than the parameter spread of 0.205 (R4 §11);
  - a consistent η-weighted form needs $1/\eta$ whenever power flows from the wheels to the engine, and B11 (direction-dependent efficiency, TD-12) does not exist yet. Deceleration alone does not decide that direction: a slowing engine with zero torque still delivers $-J_e\dot\omega_e > 0$ to the gearbox;
  - the change is local: one coefficient in one function (§5).
- Under either form the **physical** rotational energy is $\tfrac12 J\omega^2$. The η-weighted form changes only an effective coefficient in the acceleration equation. Its gearbox loss power is $(1-\eta)(\tau_e - J_e\dot\omega_e)\,\omega_e$, so it does not move stored energy into loss.

#### 1.2 Effective gear selection

Coupling uses the **effective** selector, `effectiveSelector(gearSelector, isDirectionInhibited)` (ADR 0009). A B2 latch makes it N while the selector still shows D or R.

The direction is $\text{dir} = +1$ (D), $-1$ (R) or $0$ (N, P). The effective ratio is:

- $G_{gear}$ = `getIceGearRatio(gear)·ICE_FINAL_DRIVE` in D;
- `ICE_REVERSE_RATIO·ICE_FINAL_DRIVE` in R;
- none in N or P.

#### 1.3 Parts, kinematics and coupling predicate

$r$ = `WHEEL_RADIUS_M` (fixed, ADR 0007).

| Part (param, kg·m², whole car, default 0) | Signed speed in the model | Coupled (in $m_{eq}$) when |
| --- | --- | --- |
| Wheels, hubs, brakes, axles, propshaft as $J_{out} i_f^2$: `wheelsKgM2` | $\omega_w = v/r$ | always |
| EV rotor: `evRotorKgM2` | $\omega_r = 9\,v/r$ (sign of $v$; the inverter reverses phase sequence) | always, including N, R and the B2 latch |
| Clutch disc and gearbox input shaft: `gearboxInputKgM2` | $\omega_{in} = \text{dir}\cdot v\,G/r$ (`signedInputShaftRpm`, unclamped) | $\text{dir} \ne 0$ **and** not shifting; **any sign of** $\text{dir}\cdot v$; including while the clutch slips or is open |
| Crank, flywheel, pressure plate: `engineKgM2` | $\omega_e = \max(0, \text{dir}\cdot v)\,G/r$ when locked (`wheelCoupledRpm`, clamped at 0) | $\text{dir} \ne 0$, not shifting, `clutchState === 'locked'`, **and** $\text{dir}\cdot v > 0$ |

Why each row is treated this way:

- **Input side, against the selected direction** (rolling back in D, forward in R). The gear is engaged, so the shaft really turns backwards with the wheels, as the model's own `signedInputShaftRpm` says. Its kinetic energy is $\tfrac12 J_{in}\omega_{in}^2$ whatever the sign. It therefore stays coupled. Excluding it would drop real energy and give a coupling change at every zero crossing for no physical reason.
- **Input side during a shift.** The synchroniser lerp *prescribes* $\omega_{in}$, so this part cannot load the vehicle. It leaves at onset and rejoins at completion.
- **Engine, slipping, open, N, P, B2 or shifting.** The model prescribes the engine speed (slip target, idle, free-rev lag, or `max(idle, lerp)`).
- **Engine against the selected direction.** `wheelCoupledRpm` clamps the engine to 0 rpm: "the engine cannot run backwards". This is an existing kinematic idealisation, inconsistent with a rigidly locked clutch whose disc turns backwards. In practice it arises only stalled (locked-clutch), because in auto-slip the coupled speed is 0, below every slip target, so the clutch slips or opens. P2 follows the model: an engine held at 0 rpm stores nothing, so it is excluded. The limitation is recorded below.
- **At $v = 0$** the engine predicate is false ($\text{dir}\cdot v > 0$ fails) and any transfer is zero. One case is late by a sub-interval (S10): a *stalled* car with a locked clutch that starts to roll *in* the selected direction (R on a grade) takes its first sub-interval without the engine, which then joins at the speed reached: 0.03 J at 60 Hz on a 10 % grade, and $O(\Delta t^2)$.

**Which state a sub-interval uses.** A sub-interval's $m_{eq}$ comes from the coupling that held *during* it. A drivetrain call that ends a shift (timer reaches zero) describes a sub-interval during which the shift was still in progress. The completion takes effect at that sub-interval's end (§4.2, order step 1).

**Reference values, first gear, illustrative set** (wheels 4.0, input side 0.015, engine 0.20; $G = 13.3$; $r^2 = 0.1024$):

| Coupled set | $m_{eq}$ (kg) |
| --- | --- |
| Wheels only (shifting, or N) | 1,689.0625 |
| Wheels + input side (gear engaged, clutch slipping or open) | 1,714.974121 |
| Fully locked drivetrain | 2,060.462402 |

The three-parameter examples of R4 and of the 2026-12-21 corrections are the special case `gearboxInputKgM2 = 0`, and are labelled so wherever quoted.

### 2. Defaults and compatibility

- All four inertias default to 0. Then $m_{eq} \equiv m$ and the existing code path runs with no added arithmetic. The fingerprint `4dec5206…`, every historical fixture and every existing test stay bit-identical.
- No new `SimulationState` leaves. The ICE's current $m_{eq}$ is one private store variable, `iceMassKg` (`lastEquivalentMassKg` in the approved text), which `reset()` resets. The EV's is a constant.
- Lock-up and release location (§4.3) runs only when `engineKgM2 > 0`. With it at 0, the sub-step pattern is unchanged.

### 3. Where the simulator imposes speed matching

Not every coupling change is speed-matched. In the cases below the model forces two speeds equal in zero time. In each, the energy difference on the side whose speed is imposed lies **outside** the vehicle accounting boundary. The model has no clutch-impulse, jolt or synchroniser-loss term, so it does not establish that this energy is dissipated.

| # | Where | What is imposed | Real counterpart, not modelled |
| --- | --- | --- | --- |
| S1 | Clutch-mode setter auto-slip → locked-clutch below the slip target | Engine snaps from the slip speed to the coupled speed | Clutch heat and a jolt |
| S2 | Throttle setter raises the slip target above the coupled speed (locked → slipping) | Engine jumps up to the new slip speed | Engine accelerating under its own torque |
| S3 | Throttle setter lowers the slip target below the coupled speed (slipping → locked) | Engine drops from the slip speed to the coupled speed | Clutch heat while the speeds converge |
| S4 | Automatic downshift at the step start (D5-10) | Engine and input side jump to the lower gear's speed | Throttle blip or clutch slip |
| S5 | Gear-mode setter to `locked-4th` | Gear forced to 4th; a running shift is cancelled | Unsynchronised engagement |
| S6 | Upshift onset and completion | The synchroniser lerp prescribes the input side; the engine decouples. Completion matches by construction, unless the new coupled speed is below idle | Synchroniser friction heat |
| S7 | `setVehicleSpeed` | Every coupled part jumps with $v$ | None (a test teleport) |
| S8 | Park pawl | The car and every coupled part stop in one step | Pawl impact |
| S9 | Clutch release while stalled (setter) | Engine set to idle; at the next step the clutch opens or slips, or stays locked if the wheels already turn it at the slip target or faster | Restart |
| S10 | Late detection: crossings after the event cap or exactly at a step's end, and every setter-driven change | Coupling changes at the step boundary, not at its crossing | Continuous engagement |
| S11 | Selector change D ↔ R at low speed (allowed below the B2 thresholds) | Input side reverses its reflected ratio instantly; engine re-evaluated | Gear clash or creep |

The located lock-up and release (§4.3) are the only genuinely speed-matched couplings: at the crossing, the prescribed slip speed equals the coupled speed.

Conserving "equivalent momentum" $m_{eq}v$ would be the inelastic-clutch result, which needs a modelled speed mismatch and an impulse. The model has neither, so $v$ stays continuous at every change.

### 4. Events: ordering and accounting

#### 4.1 Booking rule

At the instant $t$ the coupled set changes, the ledger books **coupling work**

$$W_c = \tfrac12\,(m_{eq}^{after} - m_{eq}^{before})\,v(t)^2,$$

where $m_{eq}^{before}$ = `iceMassKg`, and $m_{eq}^{after}$ comes from the live state through `equivalentMassKg`.

- Sign (R13.5a): positive means energy enters the vehicle accounting boundary.
- $W_c$ is derived from the event state, never from a residual.
- Tests cross-check it against $\sum_i \tfrac12 J_i(\omega_{i,after}^2 - \omega_{i,before}^2)$, with speeds from event-time kinematics (§6.1).

It is evaluated at every point where coupling can change:

- after each sub-interval's end-of-interval event;
- after each drivetrain call. The first call of a step also catches setter changes, because it runs at the step's start speed.

Glossary and code write this quantity as `couplingWorkJ`; the symbol $W_c$ is used for Constraint Work in the glossary, so course text should write $W_{cpl}$.

#### 4.2 Order at one instant

At a sub-interval boundary $t$:

1. Finish the previous sub-interval: integration, quarter-mile, wheel and crank angles. Then apply the event that ended it: `beginIceUpshift` at an onset; at a shift end, `gear = targetGear` and the car is no longer shifting.
2. Book $W_c$ for changes from step 1.
3. Evaluate the drivetrain for the next sub-interval. This may lock, release, downshift, start an upshift at the step start, stall, or apply a setter-driven state.
4. Book $W_c$ for changes from step 3.
5. Compute the next sub-interval's $m_{eq}$. Probe the next event with it: the earliest of shift end, upshift onset, and the lock-up or release crossing.
   - **Simultaneous events**, the same $s^*$ to within one ULP of the step time: shift end first, then upshift onset, then lock-up or release.
   - Lock-up and release cannot both be due in one sub-interval, because the acceleration is constant over a sub-interval (explicit Euler), so only one threshold direction can be crossed.
   - The probe runs on a scratch copy of the drivetrain before step 3's live call; both see the same state, so the order of effects is as listed.
   - **The search uses the state that call will leave, not the state it starts from.** A control can cancel a running shift (`locked-4th`, N, P, R), and the call can change down. So a cancelled shift counts as over and its old timer is no event, and the onset and clutch thresholds use the probed gear. Without an engine inertia, the step is still cut at the old timer, as since B9 (an extra Euler sub-step), because the default results are pinned.
   - **Whether to search is judged on that state too, not only the inputs of the search.** Sixth has no gear above it, so a car in 6th needs no onset search, unless the call is about to change it down: below 2,000 rpm it can land as low as 1st and reach 6,200 rpm there within the step. `leavesIceTopGear` tests exactly that condition, so the drivetrain is probed for an onset only when one is possible. A cruise in 6th still runs the drivetrain once per step without an engine inertia, and twice with one (the clutch search).
   - **An onset is never searched for through a change of direction.** The integrator stops a car at 0 when its speed changes sign, so a car rolling back in D cannot reach the onset speed in that sub-interval. The clutch search has the same guard. Both count a speed within the integrator's zero band (1e-9 m/s) as rest, as the integrator does.
   - **A crossing exactly at the end of a step belongs to the next step.** Until then the clutch reports slipping or locked as before, and the ledger holds the same coupled set. So a `setVehicleSpeed` in between moves that set, and the engine joins or leaves at the new speed. An onset or shift end at the end of a step is applied there, because it changes the shift state itself; an engine that locks after a shift end also waits for the next call.
   - Several changes at one instant are booked separately. They sum to the net change, because $v(t)$ is common to all of them.

#### 4.3 Clutch lock-up and release (D5-11)

In auto-slip the clutch locks when the coupled speed reaches the slip target $\omega_{tgt} = \omega_{idle} + \text{throttle}\,(\omega_{2800} - \omega_{idle})$, with idle at 800 rpm. It releases when the coupled speed falls below $\omega_{tgt}$: to slipping with throttle, to open without.

When `engineKgM2 > 0`, both crossings are **located**. The crossing speed is $v_{tgt} = \omega_{tgt}\, r / G$, at $s^* = (v_{tgt} - v_0)/a$ with the sub-interval's own $a = F/m_{eq}$. The crossing is **transversal**:

- at the threshold the engine torque is continuous (`getIceTorque` at the same rpm on both branches);
- so $F$ is continuous, and $a$ keeps its sign across the $m_{eq}$ jump (since ADR 0015 it is the force *before* the gear loss that is continuous; the conclusion holds, by the argument given there);
- so no chatter occurs. (One exception in explicit Euler: if an equilibrium speed falls inside a sub-interval, the clutch can cross and return at the same instant, once, with no net transfer.)

Rounding can leave $v$ one ULP on the wrong side of the target. The store therefore tells the next drivetrain call which crossing it located (`clutchCrossing`); the drivetrain honours it only within 1e-6 rpm of the target. If that same call downshifts, the coupled speed jumps far above the target, the note is ignored and the clutch stays locked.

$W_c$ is $+\tfrac12 J_e\omega_{tgt}^2$ at lock-up and $-\tfrac12 J_e\omega_{tgt}^2$ at release.

**Reachability, on today's code at `001c90f`:**

- **Lock-up** happens in a first-gear launch: 2,800 rpm at full throttle.
- **Release while slowing**: locked 4th, auto-slip, 10 % grade, throttle 0.3, start 11 m/s.
  - Net force is −1,084 N at 1,494 rpm and −1,100 N at release.
  - The release is detected late today (S10): the step starting at 10.30498 m/s, below $v_{tgt} = 10.31087$ m/s.
  - Automatic first gear under the same inputs gives +374 N at 1,404 rpm, so it accelerates away from the threshold and cannot release.

#### 4.4 Shifts and downshift

| Event | Detected | Coupling change | $W_c$ |
| --- | --- | --- | --- |
| Upshift onset | Located (ADR 0010), or at the step start | engine and input side leave | $-\tfrac12 (J_e + J_{in})\,\omega_{old}^2$ |
| Upshift completion | Located (shift timer) | input side joins at order step 1; the engine joins at step 3 if the call locks | $+\tfrac12 J_{in}\omega_{new}^2$, then $+\tfrac12 J_e\omega_{new}^2$ |
| Automatic downshift (D5-10) | Start of a sub-interval, not located (S4) | ratio change; the engine may also join | $\tfrac12 J_{in}(\omega_{new}^2-\omega_{old}^2)$ plus the engine: $\tfrac12 J_e(\omega_{new}^2-\omega_{old}^2)$ if locked before and after, $\tfrac12 J_e\omega_{new}^2$ if the lower gear locks a slipping clutch |
| `locked-4th` switch | Next step start (S5) | ratio change and/or a shift cancelled | closed form, as above |

**D5-10, decided by the owner on 2026-12-22: the downshift stays at the step start.** Its timing may be late by up to one integration step. No new event type is added.

*Exact reference.* With a closed throttle every phase obeys $m_{eq}\,\dot v = -(kv^2 + R)$ with constant $m_{eq}$, so its time is $\frac{m_{eq}}{\sqrt{kR}}\left(\arctan\frac{v_0}{c} - \arctan\frac{v_1}{c}\right)$, $c = \sqrt{R/k}$. A 30 → 5 m/s coast in automatic D starts with two 0.3 s upshifts (wheels only), then 3rd, 2nd and 1st gear, changing at 2,000 rpm: **148.717308453 s**. The owner derived the same value separately. The calculation uses no production helper.

*Measured* over 64 rates, 30 to 7,043 Hz, error = simulated − exact:

| | |
| --- | --- |
| Order against the exact reference (primary) | 1.0018 ± 0.0101 |
| Order against a limit fitted to the same runs (secondary) | 1.0232 ± 0.0116 |
| Error at 60 Hz | −9.335 ms (0.00628 %) |
| Largest error | −18.836 ms, at 30 Hz |
| Error / step size | −0.503 to −0.647 |
| Halving ratios (2 when clean) | 1.09 to 3.29 over the 64 rates; 1.30 to 3.07 on the 30·2ᵏ Hz series |

*Why the ratios are erratic.* A downshift noticed $\delta$ late applies the lower gear's larger mass $\delta$ late, which shortens the coast by $\delta(m_{new}/m_{old} - 1)$: at most 0.042·h (3→2) plus 0.122·h (2→1). $\delta$ is anywhere between 0 and $h$ and jumps when $h$ changes. The error stays proportional to $h$, but its factor varies within that band, and a ratio of small differences amplifies it.

*Trade-off.* A scratch build that locates the downshift gives ratios of 2.000 and an error of 8.3 ms at 60 Hz instead of 9.3 ms. One millisecond in 149 s does not pay for another event type in every ICE step, more orderings to test and a new argument for the event cap. The other scenarios keep the ratio test. **Revisit** only if a feature, lesson or validation requirement makes downshift timing materially important.

#### 4.5 Setters, external changes, reset and the park pawl

| Event | Rule |
| --- | --- |
| Throttle or clutch-mode setter across the threshold (S1–S3) | booked at the next step start, at $\omega_{coupled}(v)$ |
| Selector D/R ↔ N/P, B2 latch or unlatch, D ↔ R (S11) | booked at the next step start from the effective selector (§1.2) |
| Stall (locked-clutch below 750 rpm) | **no change**: the clutch stays locked and the dead engine is dragged; $W_c = 0$ |
| Clutch release while stalled (S9) | coupled speed below the slip target: the engine leaves at the next step, $-\tfrac12 J_e\omega_{coupled}^2$. At or above it: the clutch stays locked, $W_c = 0$ |
| Rollback or zero crossing | the engine leaves at $v = 0$: $W_c = 0$. It joins at $v = 0$ too, except from rest (§1.3, stalled car). The input side is unaffected (§1.3) |
| `setVehicleSpeed` (S7) | **external work** $\tfrac12 m_{eq}^{booked}(v_1^2 - v_0^2)$ with the coupled set held; any change the next drivetrain call makes is booked at $v_1$ |
| `reset()` | ledger zeroed; `iceMassKg` set from the reset state ($v = 0$, so no transfer) |
| Park pawl (S8) | pawl work $-\tfrac12 m_{eq} v_0^2$ (every coupled part stops; in P the engine and input side are already out) |
| EV | rotor and wheels always coupled; $m_{eq}$ constant; $W_c \equiv 0$ |

#### 4.6 Event cap

`MAX_ICE_EVENTS_PER_STEP` stays 4. The located candidates are shift end, upshift onset, and lock-up or release.

The cap is a **guard, not a bound that valid parameters respect**.

**With the default car, at most two events fit in one public step** (`MAX_STEP_DT` = 0.1 s):

- A shift lasts 0.3 s, so a step holds at most one shift end and one onset, and nothing after an onset.
- A second clutch crossing needs another gear's threshold (after a downshift) or an onset. Adjacent gears put the lowest target, 800 rpm, at least 1.2 m/s apart, which needs 12 m/s²; the car slows at about 1.6 m/s² there on the steepest grade.
- A lock-up and an onset are 8.5 m/s apart in first gear; the largest acceleration, about 8 m/s², covers 0.8 m/s.

Controls act only between steps, so they cannot add events within one. A control that cancels a shift removes events: outside automatic D, at most one crossing is left.

So the longest orders are shift end then clutch, and shift end then onset. Sweeps in the tests, and random steps in two independent reviews (1.2 million, then about 29 million with controls set at any moment), never exceeded two.

**Extreme but valid parameters go further.** A 20 kg car does shift end, lock-up and onset in one step. Under gravity of 1,000 m/s² the car releases, downshifts (which leaves the clutch locked) and releases again through four gears in 0.1 s, which reaches the cap. The rest of that step then runs unsplit: later changes are noticed at the next drivetrain call (S10). The state stays finite and the ledger closes. The cap stays at 4 because it costs nothing in any realistic run, and raising it would only move the point where absurd parameters reach it.

No artificial seam is added to reach the cap. The behavioural regressions are:

- the existing two-event repro (shift end + new onset in one step: cap 4 leaves the car shifting with 0.259144 s left, while cap 1 does not);
- a new P2 repro with a shift end followed by a lock-up crossing in the same step. `setVehicleSpeed` during a 1→2 shift puts the gear-2 coupled speed at completion just below the 2,800 rpm target, so the car slips and then locks within the step;
- the three-event step of the 20 kg car, the capped step under 1,000 m/s², and a sweep of steps that each equal their own split at the events.

### 5. Interfaces

- `SimParams.inertia: { wheelsKgM2, gearboxInputKgM2, engineKgM2, evRotorKgM2 }`. Each is finite, 0 ≤ J ≤ `SIM_PARAM_MAX`, default 0, with a `RangeError` naming the field path (ADR 0007). `DEFAULT_PARAMS.inertia` is frozen all-zero.
- `equivalentMassKg(params, 'ev')` and `equivalentMassKg(params, 'ice', coupling, effectiveSelector)`, pure and exported, is the **single** definition, used by the integrator, the event probes, the ledger and the store. Tests never use it as an oracle (§6.1).
- `computeLongitudinalForces` and `integrateLongitudinalWithBoundary` take an optional inertial mass, defaulting to `params.massKg`. Filippov classification (ADR 0008) divides by a positive mass, so the class is unchanged; it uses the same inertial mass for consistency.
- Ledger:
  - new `rotationalKineticEnergyJ` (state: $\tfrac12(m_{eq}^{booked} - m)v^2$);
  - new `couplingWorkJ` (accumulator);
  - both are 0 with P2 off;
  - `kineticEnergyJ` keeps $\tfrac12 m v^2$;
  - balance: $KE_{trans} + KE_{rot} = \Sigma W$, with $W_c$ in $\Sigma W$;
  - constraint, pawl and external work use $m_{eq}$.
- Under P2, `forces.netN` is the net effective force $m_{eq}a$; `tractiveN` stays $\tau G\eta/r$.

### 6. Verification

#### 6.1 Independent oracles

Oracles never import `equivalentMassKg`, the coupling predicate or any production ratio helper. They never read `engineRpm`, `inputShaftRpm` or other telemetry that can be one sub-interval stale. They use:

- **parameters and ratios retyped in the test file**. A source-text test asserts that oracle files do not import the production helper;
- **event-time state**: the store stepped *to* the event through public `step(h)` calls, reading $v$, `gear`, `clutchState`, `isShifting` and the selector;
- **closed forms**: $m_{eq}$ per coupling set (§1.3 table), $\tfrac12 J\omega^2$ with $\omega = |v| G/r$, and $W_c$ per event (§4);
- **analytic or independent numeric references**: the EV time-scaling identity; the exact coast ODE for the shift interval (§7); and an independent quadrature of $dt = dv/a(v)$ for the EV.

#### 6.2 Tests, mutants, convergence

In the repository:

- T1–T18 in `equivalentMass.test.ts`, `rotatingInertia.test.ts`, `rotatingInertiaEvents.test.ts` and `rotatingInertiaConvergence.test.ts`;
- mutants M49–M65 in `scripts/mutation-probe.mjs`;
- convergence: first order for the EV and ICE 0–100 km/h, the ICE 400 m time and trap speed, and the clutch release on a grade. The coast-down is §4.4.

### 7. Worked examples (three-parameter cases, `gearboxInputKgM2 = 0`, wheels 3.6, engine 0.20)

- **1→2 upshift:**
  - onset at 15.62135 m/s: $-42{,}154.18$ J;
  - coast for 0.3 s with $m_{eq} = 1{,}685.16$ kg down to 15.56969 m/s (exact ODE);
  - reconnection at 3,902.84 rpm: $+16{,}703.93$ J;
  - **net 25,450.24 J leaves the vehicle accounting boundary.** This is a boundary transfer, not established dissipation (S6).
- **Launch lock-up** at 2,800 rpm: $+8{,}597.52$ J when located.
  - The unlocated prototype booked 8,774.27 J. Its first locked step began at 7.126953 m/s (2,828.635 rpm), past the crossing, and the engine's jump from 2,800 to 2,828.6 rpm was imposed (S10).

With the input side (0.015 kg·m²) the onset also moves $-\tfrac12 \cdot 0.015 \cdot (6200\pi/30)^2 = -3{,}161.56$ J out. Completion brings $+\tfrac12 \cdot 0.015 \cdot (3902.84\pi/30)^2 = +1{,}252.79$ J back.

## Consequences

- **P2 off:** bit-identical with the default parameters: fingerprint `4dec5206…`, every historical fixture and every earlier test unchanged. The three onset corrections of §4.2 (gear after a downshift, 6th, change of direction) also apply without inertias, but only a car of about 150 kg or less can reach them.
- **P2 on, illustrative set:**
  - EV 0–100 km/h +4.29 % (continuous identity, R4 §4.2). At finite step sizes the explicit-Euler ratio departs from the identity by a first-order error: 3.9e-5 relative at 60 Hz, 2.4e-6 at 960 Hz.
  - ICE 0–100 km/h +10.90 %, ICE 400 m +3.48 % (60 Hz). The prototype's +9.8 % was a three-parameter case.
- **Cost** per store step (both cars), measured at `fa9d158` against `master` `3e8bcbf`, one build per process, 60 rounds. The budget is +15 % on the paired median.

  | | Launch | 6th-gear cruise |
  | --- | --- | --- |
  | `master` | 1,253 ns | 1,201 ns |
  | `master` against itself (noise, paired median) | ±0.3 % | ±0.5 % |
  | P2 off, paired median | +0.3 % | −1.1 % |
  | P2 on, paired median | **+13.6 %** | **+11.3 %** |
  | P2 on, plain median | +15.4 % (1,445 ns) | +11.9 % (1,343 ns) |

  The extra work is one probe of the drivetrain per sub-interval while the clutch can lock or release. Memory: about 0.4 kB more per store with P2 off, 0.7 kB with it on.

## Limitations (to teach, not hide)

- The engine speed is prescribed during slip, neutral and shifts, so engine inertia cannot shape slip, rev-matching or free-rev. That needs Option C.
- The engine is clamped at 0 rpm when driven backwards through a locked clutch (an existing idealisation). P2 inherits it.
- The imposed speed matches S1–S11 have no energy model of their own.
- Shafts and tyres are rigid: no compliance, no tyre slip (P3).
- Wheel radius is fixed (ADR 0007).
- **Deferred to B11:** direction-dependent efficiency, and with it the η-weighted reflection (D5-3). Done in ADR 0015.
- Every inertia value is illustrative (R4).

## Alternatives considered

- **A. Constant mass factor.** It is gear-independent, so it cannot answer Slice 14. It also carries the engine through slip and shifts.
- **A′. Gear-dependent, coupling-blind.** Wrong whenever the clutch is open.
- **B′. Three parameters (revision 1).** Drops 17–35 kg of first-gear equivalent mass during slip (R4 §4.4). Superseded by D5-9.
- **C. Rotational degrees of freedom.** Highest fidelity, but it adds state leaves, stiff dynamics and events. Deferred.
- **η-weighted reflection.** Consistent with today's loss model, but it needs B11 for reverse power flow. Deferred (D5-3).

## Changes from the approved revision 2.1

No decision, equation, parameter or booking rule changed. Corrected or added while implementing:

- **§1.3 and §4.5, stalled car from rest.** Revision 2.1 said no energy depends on the predicate at $v = 0$. One stalled case takes its first sub-interval without the engine (0.03 J). The approved predicate is kept and the effect stated.
- **§4.1, notation.** $W_c$ already means Constraint Work in the glossary.
- **§4.3, rounding.** How the store tells the drivetrain which side of the target a located crossing is on, and what happens when a downshift falls on the same call.
- **§4.6, event cap.** Revision 2.1 said more than four events cannot occur with valid parameters, and at most three. **That is false:** the independent reviews found valid but absurd parameters that reach the cap through repeated release and downshift. The code and the cap are as approved; the claim is now limited to the default car (at most two) and the capped case is tested.
- **§3 S9 and §4.5, clutch release while stalled.** The clutch stays locked when the wheels already turn it at the slip target.
- **§4.4, downshift.** Added the case where the lower gear also locks a slipping clutch.
- **§6.1, reference model.** The EV reference is an independent Simpson quadrature of $dt = dv/a(v)$ instead of R4's RK4 model.
- **§4.4, D5-10.** The exact coast-down reference, the measured convergence, and the owner's decision.
- **§4.2, state used by the search.** The owner's review found that a control cancelling a shift hid a clutch crossing in the same step: the search read `isShifting` before the drivetrain cleared it. The energy ledger closed all the same. Fixed, with the same mistake in the onset search after a downshift (extreme parameters only).
- **§4.2, whether to search.** The owner's second review found the same mistake one level up: the store decided *whether* to search for an onset from the gear before the call, so a car leaving 6th was never searched. Fixed, with mutant M64. The independent review of that fix found an onset searched through a change of direction (since ADR 0010, below about 77 kg). Fixed, with mutant M65.
- **§4.2, crossing at a step's end.** The convention is now stated.
- **Consequences.** Measured times and costs; the cost table replaces the figures of revision 2.3, which were from an earlier build.
