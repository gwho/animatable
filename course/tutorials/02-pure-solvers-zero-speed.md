# Slice 02: Pure Physics Solvers & Zero-Speed Clamping

> **Pinned commit:** every code link below points at [`d8e397b`](https://github.com/gwho/animatable/tree/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332) on `master`. The code on `master` may have moved since; the links will not.
>
> **Course map:** [HTML](../index.html#slice-02) · [README](../README.md#slice-02-pure-physics-solvers--zero-speed-clamping) · Previous: [Slice 01](../README.md#slice-01-types-constants--domain-invariants) · Next: [Slice 03](../README.md#slice-03-seam-first-unit-testing-with-vitest)

Slice 01 gave the domain its vocabulary. This slice is the layer that *uses* it: the functions that turn an engine speed into torque, a road speed into wheel torque, and a set of forces into the next velocity. They come in two kinds:

- **pure curves**, where the same inputs always give the same output and nothing is written anywhere;
- **stateful steps**, which take a state object and one frame of input, update the state in place, and return a number.

Both kinds are plain TypeScript with no React and no DOM, which is why every claim in this tutorial can be checked with a one-line test.

**Prerequisites:** [Slice 01](../index.html#slice-01), especially `smoothstep`, `finiteOr` and `signWithDeadband`.

**Related:** ADR [0001](../../docs/adr/0001-pure-physics-boundary.md) (why these solvers contain no React and no DOM) and ADR [0002](../../docs/adr/0002-fixed-timestep-dual-tier-store.md) (why the store, not the solver, chooses `dt`). Glossary: [Stall Boundary](../../GLOSSARY.md#stall-boundary), [Stall Latch](../../GLOSSARY.md#stall-latch), [Zero-Speed Clamp](../../GLOSSARY.md#zero-speed-clamp), [Shift Interrupt](../../GLOSSARY.md#shift-interrupt), [Field Weakening](../../GLOSSARY.md#field-weakening), [Back-EMF](../../GLOSSARY.md#back-emf), [Quadrature Current](../../GLOSSARY.md#quadrature-current).

## Learning objectives

After this slice you can:

1. Read the ICE and EV torque envelopes as piecewise pure functions, and say what `getIceTorque`, `getEvTorque` and `getEvElectromagnetics` add on top of them.
2. Trace one call of `stepIceDrivetrain` line by line and predict every field it writes.
3. Explain the **Stall Latch**: what sets `isStalled`, why the drivetrain never clears it, and where it is cleared.
4. Explain the **Zero-Speed Clamp**: why rolling resistance at `v = 0` must cancel small forces instead of pushing back at its full limit, and how the integrator stops instead of reversing.
5. Say why the solvers mutate state in place and take a `dt` they never choose.

## 0. Predict first

Before reading on, write your answers down. A fresh ICE drivetrain is handed one frame of input:

```ts
const state = createIceDrivetrainState(); // gear 1, engineRpm 800, isStalled false
const wheelTorque = stepIceDrivetrain(state, {
  velocityMps: 1 / 3.6,        // 1 km/h, rolling forwards
  throttle: 1,                 // pedal to the floor
  gearMode: 'locked-4th',      // the gearbox is held in 4th
  clutchMode: 'locked-clutch', // no slipping: the wheels turn the crank
  gearSelector: 'D',
  dt: 1 / 60,
});
```

1. What is `state.engineRpm` after the call?
2. What is `wheelTorque`?
3. What is `state.isStalled`?
4. On the *next* frame the car is suddenly at 20 m/s (72 km/h) with the same input. What is `wheelTorque` then?

Section 3 traces the answers through the code. The [lesson](../lessons/0002-pure-solvers-zero-speed.html) has the same trace as a step-through widget, and the [lab](../labs/02-pure-solvers-zero-speed-lab.md) has you confirm it with a test.

## 1. Torque curves are pure functions

### The ICE envelope

[`powertrains.ts` L23–53](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/powertrains.ts#L23-L53) is the whole ICE curve. The doc comment (L26–31) lists six regions, and `getIceFullLoadTorque` (L33–48) is one `if` per region:

| Speed (RPM) | Full-load torque | Line |
| --- | --- | --- |
| below 750, or not finite | 0 Nm | L34 |
| 750 → 800 | `180 × smoothstep(750, 800, rpm)`: 0 → 180 Nm | L35–36 |
| 800 → 3,800 | `lerp(180, 360, smoothstep(…))`: rises to the 360 Nm peak | L38–39 |
| 3,800 → 6,500 | tapers 360 → 275 Nm | L41–42 |
| 6,500 → 6,800 | rev-limiter fade 275 → 0 Nm | L44–45 |
| 6,800 and above | 0 Nm | L47 |

`getIceTorque(rpm, throttle)` (L51–53) multiplies that envelope by `clamp01(throttle)`. Throttle is a straight scale factor, so half throttle at the 3,800 RPM peak gives exactly 180 Nm.

Each region is blended with `smoothstep`, which has zero slope at both edges ([`math.ts` L24–28](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/math.ts#L24-L28)). The curve therefore has no kinks: the 360 Nm peak is a flat top, not a corner, and the drag strip's acceleration trace has no artificial jolts at the breakpoints.

### The EV envelope

[`powertrains.ts` L72–90](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/powertrains.ts#L72-L90) is shorter, because a permanent-magnet motor's limits are simpler:

- **At or below base speed** (`|rpm| ≤ 4,500`, L76): a flat 400 Nm, from 0 RPM. There is no stall and no idle.
- **Above base speed without Field Weakening** (L77–81): 0 Nm. Back-EMF has reached the 800 V bus, so the inverter cannot push current. This cliff is an *idealised model behaviour* (the R = L = 0 limit): a real motor's torque fades gradually above base speed instead of dropping to zero in one RPM.
- **Above 18,000 RPM** (L82): 0 Nm, the mechanical limit.
- **Otherwise, with Field Weakening** (L83–84): `EV_BASE_POWER_W / ω`. Torque falls as speed rises, so power stays at about 188.5 kW. At 9,000 RPM that is 200 Nm; at 18,000 RPM, 100 Nm.

`Math.abs(rpm)` on L75 makes the same curve valid in reverse.

### The electromagnetic operating point

[`getEvElectromagnetics`, L109–147](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/powertrains.ts#L109-L147) builds on `getEvTorque` (L121), so torque has a single source. It adds what Module 3 draws:

- Back-EMF rising linearly with speed (L120).
- Above base speed with Field Weakening (L124–135): back-EMF pinned at the 800 V bus, a net flux ratio `4,500 / rpm`, and a negative d-axis current `I_d` that grows as the flux is weakened.
- Everywhere else (L138–146): no `I_d`, and a Quadrature Current `I_q` proportional to torque.

It is still a pure function. Module 3 can call it 60 times a second with no setup and no cleanup.

## 2. The stateful step: `(state, input) → wheel torque`

A torque curve alone cannot drive a car. The drivetrain also has *memory*: which gear it is in, whether a shift is under way, whether the engine has stalled, how hot the clutch is.

The file header states the contract ([`drivetrain.ts` L5–6](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/drivetrain.ts#L5-L6)): step functions **mutate the state object they are handed**, allocate nothing per frame, and **return the signed wheel torque**.

`stepIceDrivetrain` ([L100–108](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/drivetrain.ts#L100-L108)) is a thin wrapper. It sanitises throttle and `dt`, converts the selector to a direction (+1, 0 or −1), delegates to `computeIceWheelTorque`, then updates the clutch temperature.

`computeIceWheelTorque` ([L110–243](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/drivetrain.ts#L110-L243)) is a ladder of early returns. Each rung handles one mode and returns as soon as that mode decides the answer:

| Lines | Mode | Wheel torque |
| --- | --- | --- |
| L120–136 | Neutral or Park: the engine free-revs towards a throttle-dependent target | 0 |
| [L157–166](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/drivetrain.ts#L157-L166) | **Already stalled**: no combustion; a locked clutch lets the wheels drag the crank | 0 |
| [L168–196](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/drivetrain.ts#L168-L196) | Shift Interrupt in progress (L168–183), or starting one at 6,200 RPM (L186–196) | 0 |
| L197–205 | Rev-matched downshifts in auto mode (no early return) | — |
| [L212–220](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/drivetrain.ts#L212-L220) | Locked clutch below 750 RPM: **the Stall Latch is set** | 0 |
| L221–242 | Normal drive, locked or slipping clutch | `engineTorque × ratio × 0.88 × direction` |

The clutch's heat is a separate lumped model ([L245–250](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/drivetrain.ts#L245-L250)): slip power heats it, Newton cooling pulls it back to 40 °C, and `finiteOr` keeps both numbers finite.

The EV step ([L280–290](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/drivetrain.ts#L280-L290)) shows how much simpler a single-speed drivetrain is. There is no gear, no clutch and no latch. Motor speed follows road speed directly (L283), reverse is a phase-order swap (L285), and the return line is the whole drivetrain: `torque × 9.0 × 0.95 × direction` (L289).

## 3. Trace: one locked-clutch frame at 1 km/h in 4th

Here is the call from section 0, line by line. Values are rounded for reading; the lab confirms the exact ones.

| Step | Line(s) | What happens | Values after |
| --- | --- | --- | --- |
| 1 | L102–104 | Throttle clamped; `dt` kept; selector `'D'` → direction +1 | `throttle = 1`, `dt = 0.0167`, `direction = 1` |
| 2 | L117–121 | Slip power reset; not Neutral or Park, so continue | `clutchSlipPowerW = 0` |
| 3 | L138–146 | Not reverse; `gearMode` is `'locked-4th'`, so the gear is forced | `gear = 4`, `targetGear = 4` |
| 4 | L158 | Not stalled yet (fresh state): skip the stalled rung | — |
| 5 | L169, L186 | Not shifting; not auto mode: skip both | — |
| 6 | L207 | `overall(4)` = 4th ratio × final drive (L153–154) | `ratio = 1.3 × 3.5 = 4.55` |
| 7 | L208 → [L69–72](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/drivetrain.ts#L69-L72) | Wheel speed `0.2778 / 0.32 = 0.868 rad/s`, × 4.55, converted to RPM | `coupledRpm ≈ 37.72` |
| 8 | L212–214 | Locked clutch: the crank turns exactly as fast as the wheels allow | `clutchState = 'locked'`, `engineRpm ≈ 37.72` |
| 9 | L215 | `37.72 < 750` (`ICE_STALL_RPM`) is **true** | — |
| 10 | L217–219 | **Latch set**, torque zeroed, early return | `isStalled = true`, `engineTorqueNm = 0`, returns **0** |
| 11 | L106 → L245–250 | No slip power, clutch already at ambient: nothing changes | `clutchTempC = 40` |

**Answers 1–3:** `engineRpm ≈ 37.72`, `wheelTorque = 0`, `isStalled = true`. In 4th gear the crank only reaches 750 RPM at about 19.9 km/h, so at 1 km/h the engine cannot run.

**Answer 4:** still 0. On the next frame, step 4 takes the stalled rung at L158. At 20 m/s the locked clutch drags the crank to about 2,716 RPM (L163–164), far above 750, but the rung returns 0 before any combustion code runs. That is what makes it a *latch*.

For contrast, the same call at 30 km/h never reaches the latch. The crank turns at about 1,131 RPM, `getIceTorque` gives about 186.1 Nm, and the wheels get `186.1 × 4.55 × 0.88 ≈ 745.2 Nm`.

## 4. The Stall Latch

A *latch* is state that a condition sets and only an explicit event clears. Here:

- **Set** by [L212–220](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/drivetrain.ts#L212-L220): a locked clutch while the wheel-coupled speed is below the 750 RPM Stall Boundary.
- **Held** by [L157–166](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/drivetrain.ts#L157-L166): every later step returns 0 Nm, whatever the road speed or throttle.
- **Cleared** outside the drivetrain. Nothing in `drivetrain.ts` writes `isStalled = false`. The store clears it when the driver releases the clutch, switching from `locked-clutch` to `auto-slip` ([`simulationStore.ts` L299–306](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L299-L306)). `reset()` also clears it, by copying a fresh state's values into the *same* object ([L346–348](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L346-L348)), so anything holding a reference to it stays current.

This matches the domain rule in `CLAUDE.md`: zero wheel propulsion "until reset or clutch release". A real stalled engine does not restart because the car happens to be rolling faster. The driver has to do something.

## 5. Zero speed: static friction and the stop clamp

At `v = 0` two naive choices make a parked car misbehave. [`vehicleDynamics.ts` L1–11](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/vehicleDynamics.ts#L1-L11) states the contract that avoids both: at rest, rolling resistance behaves like *static* friction, and the integrator turns a sign reversal into an exact stop.

### Forces

[`computeLongitudinalForces`, L55–89](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/vehicleDynamics.ts#L55-L89) computes four terms: tractive, aerodynamic, grade and rolling. The interesting one is rolling resistance, [L71–79](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/vehicleDynamics.ts#L71-L79):

- **Moving** (`signWithDeadband(v)` is ±1): kinetic friction, a constant `C_rr·m·g·cos θ` against the motion. On flat ground that is `0.012 × 1650 × 9.81 ≈ 194.2 N`.
- **At rest** (it returns 0): friction opposes the *applied* force (tractive + grade), but never by more than that force, and never by more than its 194.2 N limit (L78).

Worked example, the same input the test suite uses (`physics.test.ts` L182–186): 10 Nm at the wheel on flat ground at rest. The tractive force is `10 / 0.32 = 31.25 N`. Friction answers with exactly −31.25 N, the net force is 0, and the car stays put. A car stuck at rest by less than 194.2 N of push is what static friction means.

`signWithDeadband` ([`math.ts` L45–54](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/math.ts#L45-L54)) decides "at rest". Any `|v| ≤ 1e-9`, and any non-finite value, counts as 0. A velocity of `3e-17` left over from floating-point arithmetic is therefore "stopped", not "moving forwards".

### Integration

[`integrateLongitudinal`, L96–117](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/vehicleDynamics.ts#L96-L117) is one fixed time step: velocity takes an explicit (forward) Euler update using the acceleration from the start of the step, and distance takes the trapezoid of the old and new velocities. The scheme is first order overall: halving `dt` roughly halves the error. It has one addition, [L110–112](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/vehicleDynamics.ts#L110-L112):

- If the car was moving and this step would flip the sign of `v`, set `v = 0` (L111).
- If the new `v` is inside the dead band, set it to exactly 0 (L112).

A coasting car decelerates under kinetic friction. Without the clamp, the step that crosses zero would overshoot to a small negative speed, and kinetic friction would then push it forwards again: an oscillation around zero. With the clamp, the car stops exactly, and the next step re-evaluates it with the static rule. That is the **Zero-Speed Clamp**.

## Why Not the Obvious Way?

| Obvious approach | What goes wrong here | What the codebase does instead | Where |
| --- | --- | --- | --- |
| Apply rolling resistance at its full limit whenever the car is at rest | Friction becomes a force source. At rest on a 1 % uphill with no throttle, 194.2 N of friction beats 161.8 N of gravity, so the car is pushed *uphill*, then stopped, then pushed again: the speed flickers between 0 and 0.0003 m/s every step. The lab reproduces this. | Static friction cancels the applied force up to its limit, so the net force at rest is exactly 0 until the push exceeds 194.2 N. | `vehicleDynamics.ts` L71–79 |
| Return a new state object from every step (`return { ...state, engineRpm }`) | Two vehicles × 60 steps per second × several objects is a steady stream of garbage, and GC pauses show up as dropped frames in exactly the animations the course is about. Renderers holding a reference to the old object also silently go stale. | Steps mutate the state they are handed and return only a number; the store owns the one long-lived object per vehicle. | `drivetrain.ts` L5–6, L100–108 |
| Pass the browser's frame delta straight into the solvers | A 100 ms hitch would integrate one huge step, such as a third of the 300 ms shift timer gone in a single frame. Results would also differ between a 60 Hz and a 144 Hz screen. | The solvers accept any `dt` but never choose one. The store calls them with `FIXED_DT` and clamps explicit steps (Slice 04). `stepIceDrivetrain` still guards `dt` with `Math.max(0, finiteOr(…))`. | `drivetrain.ts` L103; ADR 0002 |
| A torque lookup table with linear interpolation | Cheap and data-driven, but every breakpoint is a kink: torque (and so acceleration) stays continuous, yet its slope jumps, so the jerk is discontinuous there. The 750 RPM Stall Boundary would need its own special case, and the 360 Nm peak would be a corner instead of a flat top. | Six analytic regions blended with `smoothstep`, whose slope is zero at both ends of each region, so torque *and* its slope are continuous at every join; exactly 0 below 750 RPM, and readable as a table of constants. | `powertrains.ts` L33–48 |
| `Math.sign(v)` to decide whether the car is moving | It has no dead band: `Math.sign(3e-17)` is 1, so float residue is classified as motion and gets the full 194.2 N of kinetic friction instead of the static rule. It also returns `NaN` for `NaN`, so every call site would need its own guard. (Swapping it in fails no existing test; the spec's audit, §8.2, found no visible symptom either. The cost is a classification you can no longer trust.) | `signWithDeadband` treats `\|v\| ≤ 1e-9` and non-finite values as 0, in one place. | `math.ts` L45–49 |

## Check yourself

1. `getEvTorque(9_000, 1, false)` and `getEvTorque(9_000, 1, true)`: what do they return, and which line decides each?
2. The car is stalled with a locked clutch. The driver floors the throttle and the car rolls downhill to 50 km/h. Why is the wheel torque still 0, and what must the driver do?
3. A car is at rest on flat ground with 50 Nm at the wheels. What is the rolling-resistance force, and does the car move?

<details>
<summary>Answers</summary>

1. **0 Nm** without Field Weakening: 9,000 RPM is above base speed, so L77–81 returns 0. **About 200 Nm** with it: L84 gives `188,496 W / (9,000 × 2π / 60) ≈ 200 Nm`, half the stall torque at twice the base speed.
2. The stalled rung (`drivetrain.ts` L157–166) runs before any combustion code and returns 0, whatever the road speed. Only a clutch release (`simulationStore.ts` L299–306) or a reset clears `isStalled`.
3. The tractive force is `50 / 0.32 = 156.25 N`, below the 194.2 N limit, so static friction answers with exactly −156.25 N (L78). Net force 0: the car does not move. It takes more than about 62 Nm (194.2 N × 0.32 m) to start it rolling on flat ground.

</details>
