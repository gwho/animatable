# Glossary

Canonical terms for the ICE vs. EV Torque & Transmission Workbench. Code, docs, issues and pull requests use these words with these meanings.

## Fixed-Timestep Loop

The simulation advances in whole steps of `FIXED_DT = 1/60 s`, never by the raw frame delta. `advance(realElapsedS)` banks real time (scaled by `timeScale`) and runs as many whole steps as it covers, capped at `MAX_STEPS_PER_ADVANCE = 8` to prevent a spiral of death. Two limits apply per call. First, the raw `realElapsedS` is clamped to `MAX_STEPS_PER_ADVANCE * FIXED_DT` (about 0.133 s) *before* `timeScale` is applied, so longer frames always lose the excess. Second, a call runs at most eight steps; when it reaches that cap, any further banked time is trimmed to at most one `FIXED_DT`. The trajectory is therefore independent of frame rate only while each call's scaled time fits the cap, `realElapsedS × timeScale ≤ MAX_STEPS_PER_ADVANCE × FIXED_DT`: frames up to about 0.133 s (above about 7.5 fps) at `timeScale = 1`, but only up to about 0.033 s (about 30 fps) at `timeScale = 4`. Beyond that, equal stretches of wall-clock time split into different frame lengths can run different numbers of steps. See ADR 0002.

*Code:* `src/physics/simulationStore.ts` (`FIXED_DT`, `step`, `advance`).

## Seam

A place where behaviour can be swapped without editing the code that uses it. The main seams are the injected `FrameScheduler` (rAF in the browser, a manual queue in tests), the `timers` passed to `createScenarioRunner`, and the two state-access tiers of the store. Seams are what let browser-coupled behaviour be tested in Node. See ADR 0003.

## Deep Module

A module whose interface is much smaller than the behaviour behind it. `createSimulationStore()` is the canonical example: a handful of verbs (`play`, `pause`, `step`, `advance`, setters, `subscribe`) hide the drivetrains, clutch model, shift logic, electromagnetics and integrator. Prefer deepening an existing module to adding a shallow pass-through layer.

## Shift Interrupt

The `300 ms` window after an ICE upshift (triggered at `6,200 RPM`) during which `ice.isShifting` is true and engine torque reaching the wheels is `0 Nm`. It is why the ICE acceleration trace has notches and the EV trace does not. Since B9 (#82) it starts at the exact instant of the 6,200 rpm crossing and lasts exactly 0.3 s, whatever the step (see Event Split).

*Code:* `ICE_UPSHIFT_RPM`, `ICE_SHIFT_DURATION_S`, `beginIceUpshift` in `src/physics/drivetrain.ts`; `stepIce` in `src/physics/simulationStore.ts`.

## Stall Boundary

`750 RPM`. Below it `getIceTorque()` returns exactly `0 Nm`. With the clutch locked, if road speed drags the crank below it, `ice.isStalled` latches and wheel propulsion is zero until reset or clutch release.

## Back-EMF

The voltage a spinning permanent-magnet motor generates against its own supply, proportional to rotor speed times net d-axis flux linkage. In this model it reaches the `800 V` DC bus at the `4,500 RPM` base speed. Above base speed the inverter can only push current if field weakening lowers the net flux.

*Model construction:* the code compares a single "back-EMF" number directly with the DC bus voltage, and the 800 V-at-4,500 RPM match is chosen, not derived from motor constants. In a real drive the comparison is between the phase-voltage amplitude (back-EMF plus the stator resistance and inductance drops) and the inverter's limit, about `V_dc / √3` phase-peak in the linear range of space-vector PWM. Research R1 (#31) will propose a self-consistent parameter set.

*Code:* `getEvElectromagnetics().backEmfV` in `src/physics/powertrains.ts`.

## Quadrature Current

The q-axis stator current `I_q`, 90° electrical ahead of the rotor flux. It is the torque-producing component: `τ ∝ λ · I_q`. Its partner is the direct-axis current `I_d`, aligned with the magnets.

## Field Weakening

Injecting negative direct-axis current (`−I_d`) so that the stator's own field opposes the rotor magnets, lowering the net d-axis flux linkage `ψ_d = λ_m + L_d·I_d` so Back-EMF stays under the bus above base speed. The magnets themselves are unchanged: their flux `λ_m` is the same; only the net linkage seen by the stator falls (Soong & Miller, IEE Proc. Electr. Power Appl. 141(6), 1994, doi:10.1049/ip-epa:19941470; Jahns, Kliman & Neumann, IEEE Trans. Ind. Appl. IA-22(4), 1986, doi:10.1109/TIA.1986.4504786). Torque then decays as `τ = P_base / ω` up to `18,000 RPM`. Without it, this model's torque drops to `0 Nm` at `4,500 RPM`: an *idealised model behaviour* (the R = L = 0 limit). Real machines fade gradually above base speed as the voltage limit squeezes the available current.

## Phase Inversion

How the EV reverses: the inverter swaps the order of two of its three phase currents, so the rotating magnetic field — and the rotor — turns the other way. No gears move. Contrast with the ICE's sliding reverse idler gear.

## Dual-Tier State Access

The store's two read paths. *Live tier:* `getMutableState()`, read inside a rAF callback by Canvas/SVG renderers. *Discrete tier:* `subscribe` + `getUiSnapshot()`, whose reference changes only when discrete UI state changes. See ADR 0002.

## Pure Physics Boundary

The rule that nothing in `src/physics/` imports React or touches DOM globals (`window`, `document`, `requestAnimationFrame`). Enforced by a Vitest test. See ADR 0001.

## CI Gate

A required, independently reported GitHub Actions job that must pass before a PR merges. The three gates are `static-checks`, `physics-unit-tests`, and `production-build` (which only runs after the first two pass). See ADR 0004.

## Vertical Slice

A thin, end-to-end unit of work shipped on its own `slice/0N-slug` branch and pull request.

## Course Map

The two indexes of the bottom-up course: `course/index.html` (served on Pages) and `course/README.md` (rendered on GitHub). Each holds one block per slice with the id `slice-0N`; a slice edits only its own block. Lessons link previous/next to these blocks, not to each other. See ADR 0005.

## Code Tracer

A course widget that steps through annotated source lines (Prev / Next / Reset) and shows a table of variable values at each step. Provided by `course/assets/quiz.js`.

## Retrieval-Practice Quiz

A course widget that asks a question, gives instant right/wrong feedback with an explanation, and keeps a score. Recalling an answer, rather than re-reading it, is what makes it stick. Provided by `course/assets/quiz.js`.

## Sabotage Lab

A lab exercise that plants a realistic 1–3 line bug in the real code (applied locally, never committed), describes the symptom, and asks the reader to find it, ideally test-first. Its answer key states which test fails, or that none does.

## Pinned Citation

A tutorial reference to code as a GitHub permalink at a fixed commit on `master` (`blob/<sha>/path#Lx-Ly`). The link never moves, but the code it shows can fall behind `master`, so every tutorial names its pinned commit.

## Stall Latch

The ICE drivetrain's `isStalled` flag. A locked clutch below the 750 RPM Stall Boundary sets it (`drivetrain.ts` L212–220), and while it is set every step returns 0 Nm, whatever the road speed (L157–166). The drivetrain never clears it: only a clutch release or `reset()` in the store does. Taught in Slice 02.

## Zero-Speed Clamp

The rules that keep a car at rest exactly at rest. Under torque on a slope, Gear Holding comes first. Rolling resistance at `v = 0` acts as static friction, cancelling the applied force up to its limit instead of pushing back at full strength (`computeLongitudinalForces`). The integrator turns a velocity sign reversal into an exact stop (`integrateLongitudinal`). Taught in Slice 02.

## Manual Scheduler

A test double for the store's `FrameScheduler` Seam: a `Map` of pending frame callbacks plus a `flush(now)` that runs them all with a timestamp the test chooses (`physics.test.ts` L356–377). It replaces `requestAnimationFrame`, so a test decides exactly when frames happen and how much time passes between them. Taught in Slice 03.

## Pure View Model

React-free logic kept beside a component, with its own `__tests__/` folder, so it is tested in Node and the component that remains only draws. It takes two shapes: pure functions of numbers, such as `gearGeometry.ts` and `motorView.ts`, and a mutable model advanced by an explicit step, such as `reverseModel.ts`, whose `stepReverseModel` updates its state in place. `isModuleAnimating` is a pure function too, but it lives in `moduleActivity.tsx` beside React code, so its module is not React-free. Taught in Slice 03.

## Mesh Phase Offset

The constant `π − π/N₂` in `meshedAngle` (`gearGeometry.ts` L70–72), added to the ratio term `−θ₁·N₁/N₂`. It turns the driven gear so that the middle of one of its gaps faces the contact point whenever a driver tooth centre is there, so the teeth interleave instead of overlapping. Without the `π/N₂` part every pair is drawn tooth on tooth, half a pitch out. The speed test cannot see it, because subtracting two angles cancels any constant; only the phase tests pin it. Taught in Slice 05.

## HiDPI Backing Store

A canvas's bitmap, sized by its `width` and `height` attributes, as distinct from its CSS size on the page. The workbench sizes it to the CSS size × `devicePixelRatio`, then calls `setTransform(dpr, 0, 0, dpr, 0, 0)` so drawing code keeps working in CSS pixels (`MotorCrossSection.tsx` L270–279). Assigning `width` resets the context, so the transform is set again after every resize, and the ratio is re-checked every frame in case the window moved to another display. Taught in Slice 05.

## Module Activity Gating

The rule that decides whether a module's `requestAnimationFrame` loops may run: `isModuleAnimating(view, module, inViewport)` (`moduleActivity.tsx` L12–15). In a single view only the selected module is mounted, and it animates. In the overview all four are mounted, and each animates only while its `ModuleFrame`'s `IntersectionObserver` reports it within 120 px of the viewport. Modules read the result with `useModuleActive()`, never from `activeModule`. Taught in Slice 06.

## Renderer Registry

One module-level animation loop that fans out to many imperative renderers. In Module 2, renderers join a `Set` through `useFrameRenderer` and `FrameRegistryContext`, and the module's single gated loop reads the state once per frame and calls each of them (`DrivetrainSimulator.tsx` L72–85). Taught in Slice 06.

## Scenario Runner

The object `createScenarioRunner(store, prefs, timers)` returns (`src/app/scenarios.ts`). It configures the simulation store and `uiPrefs` for a guided scenario, records every delayed step's timer handle, and cancels them all when another scenario starts. Its timers are a Seam, so tests drive it with fake timers. Taught in Slice 06.

## Lockfile Drift

`package.json` and `package-lock.json` disagree: a range in `package.json` changed, and the locked version no longer satisfies it. Local tests still pass against the installed `node_modules`, but `npm ci`, the install step of every CI Gate, exits 1 with `EUSAGE` before installing anything. Fix it by committing both files together. Taught in Slice 07.

## Merge Danger

The `pr` template's risk section (`CLAUDE.md`, Slices & Pull Requests). It is classified bottom-up: each changed file group gets its own rating (🟢 low, 🟡 medium, 🔴 high), and the overall rating is the maximum, never a gut feel. A change that no CI Gate exercises, such as a `deploy.yml` step, rates at least 🟡. Taught in Slice 07.

## Park Pawl

A tooth that locks the transmission output when `P` is selected. In this model it engages only below `PARK_PAWL_ENGAGE_MPS = 0.5 m/s` and then sets the velocity to exactly zero in one step. That removes the car's kinetic energy instantly, up to `½ · 1,650 kg · (0.5 m/s)² ≈ 206 J`, with no impulse or shock modelled: an idealisation for a held car, not a model of engaging the pawl while rolling.

*Code:* `PARK_PAWL_ENGAGE_MPS` and the `gearSelector === 'P'` branch in `src/physics/simulationStore.ts`.

## Characterisation Test

A test that pins what the code does today (a Golden Baseline), whether or not it is physically right. Its job is to make any change in output visible. A justified physics fix may re-baseline it, stating the old value, the new value and why. Test names start with `characterisation:`.

*Code:* `src/physics/__tests__/baselines.test.ts`.

## Correctness Test

A test that checks the code against what the physics says should happen, usually an Analytic Oracle or a hand calculation. A failure means the model is wrong, not merely different. Test names start with `correctness:`.

*Code:* `src/physics/__tests__/oracles.test.ts`.

## Analytic Oracle

An expected value obtained from a closed-form solution, such as the tanh velocity of a car under constant force and quadratic drag, rather than from running the code. Its tolerance is justified by the known numerical error of the integrator, for example O(dt) for the explicit Euler velocity step.

## Golden Baseline

A number recorded from a known commit (for example the 60 Hz quarter-mile time at `960fbb1`) and asserted to a tight tolerance in a Characterisation Test. It never blocks a justified fix; it makes the fix's effect explicit.

## Research Report

A document in `docs/research/` that answers one engineering question before code depends on it, in a fixed 15-section structure with tagged claims ([LAW], [DERIVED], [EMPIRICAL], [APPROX], [UNVERIFIED], [RECOMMENDATION]), a reproducible experiment and an independent review whose disagreements are kept verbatim. A report states findings and recommends; the implementation spec that follows cites it by commit SHA.

*Code:* `docs/research/README.md`, `docs/research/TEMPLATE.md`.

## Depth Level

One of the three levels a Phase 2 slice teaches at. **L1** is intuition: plain English, diagrams and experiments. **L2** is applied maths: equations, hand calculation, code, units and validation; L1 and L2 form the required track. **L3** is an optional deep dive: derivations, error analysis and references, in collapsible sections or a Companion Note.

*Code:* `docs/specs/phase-2-course-contract.md` §7.

## Worked-Example Fading

Withdrawing help step by step across Phase 2: a fully worked example, then a partly completed one, then an independent prediction, then implement and debug, then transfer to a new problem. Each slice declares which stage each objective is at.

*Code:* `docs/specs/phase-2-course-contract.md` §8.

## Transfer Task

A task that applies a slice's idea to a new problem, never the worked example with new numbers, such as a different vehicle or a domain outside cars (inventory, finance, data processing). It checks that the idea was learned, not the example.

*Code:* `docs/specs/phase-2-course-contract.md` §9.

## Companion Note

An optional L3 document in `course/companions/` that derives or extends a slice's model in depth, with an independent calculation exercise, a comparison with the production model and a bridge to Phase 3. It is never required to finish a slice.

*Code:* `docs/specs/phase-2-course-contract.md` §11.

## Reconstruction Lab

A Phase 2 lab whose central stage (stage 3, Reconstruct) has the learner rebuild a merged production model from a minimal interface and a failing test (red first), then compare their version with the merged code at its SHA. It is written only after that model has merged.

*Code:* `docs/specs/phase-2-course-contract.md` §10.

## Work Type

One of the seven kinds of Phase 2 change (documentation correction, physics bug fix, research report, production physics feature, tests and baselines, educational slice, L3 companion). The type fixes the branch prefix, what the PR may change and the evidence it owes. Each type gets its own PR.

*Code:* `docs/adr/0006-phase-2-work-types.md`.

## Torque Cliff

A jump discontinuity in the EV's full-load torque envelope: 400 N·m to 0 just above 4,500 rpm with field weakening off, and 100 N·m to 0 just above 18,000 rpm with it on. Only one is active per mode. The 4,500 rpm cliff is an idealisation of the model (R = L = 0, back-EMF compared directly with the bus); a real machine fades gradually. Stepping a jump with explicit Euler makes the car chatter about the cliff speed; the store instead applies the Filippov rule there (B3, #40).

*Code:* `getEvTorqueDiscontinuity` in `powertrains.ts`; `integrateLongitudinalWithBoundary` in `vehicleDynamics.ts`.

## Equilibrium Torque

The torque a car holds at a Torque Cliff when both sides push it onto the cliff speed (a Filippov sliding mode): exactly enough to cancel road load, so the net force is zero. It lies between the two one-sided torques, so it never exceeds the envelope and never brakes. Reported as `motorTorqueNm` with `isBoundaryHeld = true`. It is the exact solution of the idealised cliff model, not a prediction for a real motor, which would settle where its gradual torque fade meets road load.

*Code:* `classifyBoundary` and `writeHeldForces` in `vehicleDynamics.ts`.

## Explicit Euler Step

One step of the update the workbench uses to turn force into motion: speed moves by the acceleration computed at the start of the step, $v_{n+1} = v_n + a_n\,\Delta t$, and distance by the trapezoid of the start and end speeds, $x_{n+1} = x_n + \tfrac12(v_n + v_{n+1})\,\Delta t$. It is first order (error proportional to $\Delta t$) and exact only while the acceleration is constant. It is not semi-implicit Euler, which would move distance with the new speed alone.

*Code:* `integrateLongitudinal` in `src/physics/vehicleDynamics.ts`.

## Direction Inhibit

The refusal of a D or R selection that opposes a car's direction of travel while it moves faster than that car's threshold: ICE 0.5 m/s, EV 8 km/h (simulator modelling assumptions, research report R3). The car drops to a latched neutral. It never engages the refused gear by itself as it slows; the driver must make a new selection. Each car has its own flag, `isDirectionInhibited` (B2, #41).

*Code:* `isDirectionChangeInhibited` in `drivetrain.ts`; `judgeDirection` in `simulationStore.ts`.

## Commanded Gear

The gear the driver selected: the store's shared `controls.gearSelector`. It is what the selector shows, and it can differ from a car's Effective Gear.

## Effective Gear

The gear a car actually acts on: its Commanded Gear, or N while a Direction Inhibit holds for that car.

*Code:* `effectiveSelector` in `drivetrain.ts`.

## SimParams

The parameters that describe the simulated car, fixed when a store is created and readable with `getParams()`. It has three groups: `vehicle` (mass, drag coefficient, frontal area, rolling resistance coefficient, air density, gravity) and `inertia` (four moments of inertia, all 0 by default, ADR 0013) and `traction` (off by default, ADR 0014). Later features add groups. Not to be confused with controls, which a learner changes while the simulation runs. See ADR 0007.

*Code:* `SimParams`, `resolveSimParams` in `params.ts`; `createSimulationStore({ params })`.

## Default Params

The SimParams a store uses when none are given: today's constants, with the vehicle group being `VEHICLE_PARAMS` itself, so the default simulation is bit-identical to the store before P1.

*Code:* `DEFAULT_PARAMS` in `params.ts`.

## Truncation Error

The error a numerical method makes because it replaces a continuous change with finite steps, for example freezing the acceleration for one step. It is separate from float round-off and shrinks as the step shrinks. The signed global truncation error at a fixed end time is $e(\Delta t) = Q(\Delta t) - Q^*$: positive when the run is too high (Slice 09). Its negative is the Richardson correction.

## Order of Accuracy

The power $p$ in $e \approx C\,\Delta t^p$: how fast the error shrinks with the step. Measured from two runs as $p = \log_2\big(e(\Delta t)/e(\Delta t/2)\big)$. The workbench's Explicit Euler Step is first order ($p = 1$): halving the step halves the error.

## Asymptotic Range

The range of step lengths small enough for $e \approx C\,\Delta t^p$ to hold, so that successive halvings give the same ratio $2^p$. An Order of Accuracy or Richardson Extrapolation computed outside it is meaningless. Discrete events whose timing moves with $\Delta t$, such as the ICE upshift before B9 (#82), push the range to very small steps.

## Richardson Extrapolation

Estimating the converged value of a result that has no exact answer from two runs at $\Delta t$ and $\Delta t/r$. The Richardson correction, what to add to the finer run, is $c = Q^* - Q(\Delta t/r) \approx \big(Q(\Delta t/r) - Q(\Delta t)\big)/(r^p - 1)$. It is the negative of that run's signed Truncation Error, $e = Q(\Delta t/r) - Q^*$. For a first-order method and $r = 2$ the correction equals the last move, sign included. It assumes $p$ is known and the runs are in the Asymptotic Range.

## Convergence Test

A test that compares the simulator with itself at a smaller step and checks the error shrinks at the claimed Order of Accuracy, for example that $e_{60}/e_{120}$ lies in [1.8, 2.2]. It needs no exact answer, unlike an Analytic Oracle, and unlike a Characterisation Test it says whether the method behaves, not only whether the output moved.

*Code:* the ratio check in the tanh launch test, `src/physics/__tests__/oracles.test.ts`.

## Rounding-Interval Test

Deciding how many decimals a result supports: report a digit only if it is the same when both ends of the interval between the result and its Richardson Extrapolation are rounded. Applied to the EV's quarter mile it supports 13.3 s but not 13.34 s, matching the one decimal Module 1 shows since B6 (Slice 09). It trusts the error estimate, so check the Asymptotic Range first.

## State Fingerprint

A Characterisation Test that hashes every state value after every step of several fixed scenarios and compares the hash with one pinned at a known commit. It shows that *something* changed, not what or whether the change is right. It is re-pinned only in the PR that changes behaviour on purpose, with the evidence contract R20.5 lists.

*Code:* `traceFingerprint` and `TRACE_SCENARIOS` in `src/physics/__tests__/defaultTrace.ts`; the pinned hash in `src/physics/__tests__/params.test.ts` (P1).

## Mutation Probe

Deliberately planting one small bug (a Mutant) in `src/physics` and running the tests to see whether any test fails. A Mutant is *killed* by a dedicated test, killed only by a Characterisation Test such as the State Fingerprint, *survives*, is *equivalent* (no observable behaviour can differ), or the run is *invalid* (the runner crashed or no tests ran). An invalid run never counts as a kill (contract R20.7).

*Code:* `scripts/mutation-probe.mjs`: the exact patches, the classifier (`classifyRun`) and the list of fingerprint tests (`FINGERPRINT_TESTS`); `--without-fingerprint` reruns without them (W3-4).

## Historical Fixture

A frozen record of results from an earlier model, kept so a course can show "before" next to "after" a fix. It names its source commit, parameters, step sizes, scenario, generation method and units, and is checked by CI against the record, never against the live code (contract R20.6). Distinct from a Golden Baseline, which pins the *current* model.

## Event Split

Cutting a simulation step at the instant a discrete event happens inside it, so the event takes effect at its own time rather than at the next step boundary. Within an explicit Euler step the acceleration is constant, so the speed is a straight line and the crossing of a speed threshold $v^*$ is at $s^* = (v^* - v_0)/a$ (an **exact identity** of the scheme). The store splits the EV step at a Torque Cliff (ADR 0008) and the ICE step at each upshift's onset and end (B9, ADR 0010). A smaller step only shrinks a misplaced event; an event split removes it.

*Code:* `integrateLongitudinalWithBoundary` in `src/physics/vehicleDynamics.ts`; `stepIce` in `src/physics/simulationStore.ts`; tested in `src/physics/__tests__/shiftEvent.test.ts`.

## Rolling Without Slip

The rule that drives every display angle from the distance the car actually travelled: each step the road wheel turns through $\Delta\theta_{\text{wheel}} = \Delta x / r$ and the EV rotor through $\Delta\theta_{\text{rotor}} = G\,\Delta x / r$, where $\Delta x$ is the integrator's own distance increment (the trapezoid, piecewise across a torque-cliff split), $r = 0.32$ m and $G = 9$. Positive angle means forward travel ($\Delta x > 0$). It is an **exact identity** of the model (no tyre slip is modelled), so arc and distance never drift apart (B8, #78). The ICE crank angle is not covered: it follows engine speed, which differs from road speed while the clutch slips.

*Code:* `integrateVehicle` and `updateEvField` in `src/physics/simulationStore.ts`; tested in `src/physics/__tests__/wheelArc.test.ts`.

## First-Order Lag

A quantity $n$ that moves towards a target $u$ at a rate proportional to the gap, $\tau\,\mathrm{d}n/\mathrm{d}t = u - n$, with time constant $\tau$ (s). After one $\tau$ it has covered $1 - e^{-1} \approx 63.2\,\%$ of the gap. For a target held constant over a step the **exact** update is $n_1 = n_0 + \alpha\,(u - n_0)$ with $\alpha = 1 - e^{-\Delta t/\tau}$, which gives the same curve at every frame rate and never overshoots. The shortcut $\alpha = \Delta t/\tau$ is only the first term of that factor's series: it runs ahead by an amount proportional to $\Delta t$, and with $\Delta t \ge \tau$ (clamped to 1) it jumps to the target in one step. The ICE free-rev in Neutral is one, with $\tau = 0.15$ s (B10, #80).

*Code:* `computeIceWheelTorque` (Neutral branch) in `src/physics/drivetrain.ts`; tested in `src/physics/__tests__/freeRevLag.test.ts`; taught in Slice 12.

## Energy Ledger

Per-car running totals of every energy flow since reset, booked once per integration sub-interval (so event splits are included): tractive, aerodynamic, rolling and grade work, Constraint Work, park-pawl and external energy on the *vehicle* boundary, and driveline loss and clutch heat on the separate *upstream* boundary. Each `…WorkJ` is work done on the vehicle (J). With rotating parts (ADR 0013) it also holds rotational kinetic energy and Coupling Work. The vehicle balance is KE = Σ works, KE including the rotational part; its residual measures discrete energy conservation only, not accuracy or physical fidelity (ADR 0011).

*Code:* `src/physics/energyLedger.ts`; `store.getEnergyLedger()`; tested in `src/physics/__tests__/energyLedger.test.ts`.

## Constraint Work

The energy change caused when the integrator overrides its own Euler velocity: the zero-speed stop, the deadband snap and the snap to a cliff speed. With Δx = ½(v₀ + v₁)h it equals ½m(v₀ + v₁)(v₁ − v₁ᵘ) exactly (with rotating parts, m is the Equivalent Mass), where v₁ᵘ = v₀ + a·h is the Euler velocity before the override (an **exact identity** of the scheme). Booked from that formula, never as a balancing residual.

*Code:* `addSubIntervalWork` in `src/physics/energyLedger.ts`; `eulerVelocity` in `src/physics/vehicleDynamics.ts`.

## Moment of Inertia

How hard a part is to spin up, $J$ (kg·m²): the sum of its mass elements times their squared distance from the axis. It is to rotation what mass is to straight-line motion. The course's values (whole car: wheels 4.0, gearbox input side 0.015, engine 0.20, EV rotor 0.04) are illustrative; research report R4 found no sourced value for this class of car.

*Code:* `params.inertia` in `src/physics/params.ts`.

## Traction-Limited

A car is traction-limited while the grip at its driven tyres is an active constraint: its drivetrain asks for at least as much force at the road as those tyres can pass on, the Grip Limit. Exact equality counts. A car whose drivetrain asks for nothing (no throttle, neutral, Park, a shift) is not traction-limited, whatever the grip. Gear friction that helps to hold a car at rest (Gear Holding) is not something the drivetrain asks for. Being traction-limited does not mean that the wheels spin, or that torque was reduced.

While it lasts, the motion depends on grip, resistance and the mass the road drives (undriven wheels included), not on engine or motor torque. Two cars with the same mass, undriven-wheel inertia, resistance, grip and starting speed keep equal speeds while both are traction-limited and still deliver torque. See [R5](docs/research/R5-traction-limit.md) §4.

*Avoid:* "limited" on its own; "wheels spinning".

## Powertrain-Limited

A car is powertrain-limited whenever it is not Traction-Limited: its drivetrain asks for less force at the road than its driven tyres could pass on, or asks for nothing. A car that is shifting, in neutral or coasting is therefore powertrain-limited, even at zero grip.

*Avoid:* "torque-limited", because a car that is shifting or in neutral is not short of torque.

## Ideal Traction Control

An idealised controller that reduces drive torque at once and exactly, so that the drive torque never pushes the force at the road beyond the Grip Limit. The same for both cars. It has no response delay, wastes no grip and lets no wheel spin. It can only take torque away: a load it cannot remove, such as the inertia of turning parts on very slippery ground, stays.

## Grip Limit

The largest force the driven tyres can pass to the road: friction × the weight on the driven axle, $\mu\lambda m g\cos\theta$. It is a force at the road, not a wheel torque, and it has no sign.

*Avoid:* "maximum traction", "tyre torque".

## Road Force

The force between the driven tyres and the road. It is the force the gears hand to the wheels, less what the driven wheels need for their own acceleration. Without rotating inertia the two are equal. The force that holds a parked car on a slope is not counted in it.

*Avoid:* "tractive force" for this. The force breakdown uses that name for the drive force before the parts in front of the gears have taken their share.

## Driven-Axle Share

The fraction of the car's weight that rests on its driven axle, $\lambda$, from 0 to 1. Fixed for a run, because load transfer is not modelled. A share of 1 is not all-wheel drive.

*Avoid:* using it to stand for a poor controller. Both change the limit by the same formula, but they are different physics.

## Traction Threshold

The largest product of friction coefficient and driven-axle share, $\mu\lambda$ (dimensionless), at which a car that starts from rest stays Traction-Limited up to a given speed. Without rotating parts it is the smallest wheel force on the way divided by the car's load on the road: 10,687.5 N / 16,186.5 N = 0.660 for the EV to 50 km/h at full throttle on the flat. It changes with throttle, gear, direction, grade and rotating inertia.

## Equivalent Mass

The mass of a car without rotating parts that would have the same kinetic energy as this one: $m_{eq} = m + \sum J G^2 / r^2$ over the parts turning with the wheels, where $J$ is a part's moment of inertia (kg·m²), $G$ its speed ratio to the wheels and $r$ the wheel radius (m). It measures stored energy; weight and rolling resistance keep the physical mass, and what resists acceleration is the Effective Inertia. An ICE car's equivalent mass changes with the gear and the clutch; the EV's does not. All inertias are 0 by default (ADR 0013).

*Code:* `equivalentMassKg` in `src/physics/equivalentMass.ts`; tested in `src/physics/__tests__/equivalentMass.test.ts`. Taught in [Slice 14a](course/tutorials/14a-why-does-first-gear-feel-heavier.md).

## Reflected Inertia

What the parts in front of the gears are worth at the road (kg): $K = \sum J G^2 / r^2$ over the engine, gearbox input side or rotor that turn with the wheels now. It is part of the Equivalent Mass; the wheels are not in it, because they turn behind the gears. See ADR 0015.

## Effective Inertia

The mass that resists a car's acceleration (kg): $M + \eta K$ in driving flow and $M + K/\eta$ in driven flow, where $M$ is the car and its wheels, $K$ the Reflected Inertia and $\eta$ the gears' efficiency. It equals the Equivalent Mass if $K = 0$ or $\eta = 1$. The two differ because the force that spins up a part in front of the gears never crosses them. See ADR 0015.

*Code:* the denominator in `driveForceN`, `src/physics/driveline.ts`. Taught in [Slice 14a](course/tutorials/14a-why-does-first-gear-feel-heavier.md).

## Power Flow

The direction in which mechanical power crosses the gears: the sign of the Carried Torque times the angular velocity of the shaft that enters them. **Driving flow:** the engine or motor drives the wheels. **Driven flow:** the wheels drive the machine. It is not the direction of travel: a car reversing in R is in driving flow. *Avoid* "reverse power" (it reads as R).

*Code:* `driveForceN` in `src/physics/driveline.ts`; tested in `src/physics/__tests__/drivelineFlow.test.ts`.

## Carried Torque

The torque that crosses the gears: what the engine, clutch or motor makes, less what the parts in front of the gears absorb while they change speed. It can have the opposite sign to the engine torque, for example when a flywheel slows down. *Avoid* "transmitted torque" for the engine torque itself.

*Code:* `driveForceN`, `src/physics/driveline.ts`.

## Opposing Torque

A drive torque that acts against the car's motion: in D while rolling back, or in R while moving forward. It usually means driven flow; with rotating inertia, driven flow can also occur without it. *Avoid* "braking" and "regeneration", which the model does not have yet.

## Driveline Loss

The mechanical energy the gears dissipate (J). It is never negative, whichever way the power flows. It is not part of the car's own energy balance; the Energy Ledger reports it separately.

*Code:* `drivelineLossJ` in `src/physics/driveline.ts`. Taught in Slice 10.

## Gear Holding

Friction in the gears keeping a car at rest on a slope while its engine or motor pushes uphill, although the push alone would not hold it. Any wheel force from $\eta F_0$ to $F_0/\eta$ can occur, with $F_0$ the machine's force before the gears. It exists only at rest and under torque. *Avoid* "hill hold", a control system that uses brakes.

*Code:* `restingForceN` in `src/physics/driveline.ts`.

## Coupling Work

The energy $W_{cpl} = \tfrac12\,\Delta m_{eq}\,v^2$ (J) carried into the car's energy boundary when a rotating part starts turning with the wheels (positive) or out of it when the part stops (negative), taken at the speed of that instant. It is a transfer across the boundary, not established heat: the model has no clutch impulse and no synchroniser loss. Not to be confused with Constraint Work, $W_c$.

*Code:* `addCouplingChange` in `src/physics/energyLedger.ts`; tested in `src/physics/__tests__/rotatingInertia.test.ts`. Taught in [Slice 14b](course/tutorials/14b-where-does-the-flywheels-energy-go.md).

## Rotational Kinetic Energy

$\sum \tfrac12 J\omega^2 = \tfrac12 (m_{eq} - m)\,v^2$ (J) of the parts turning with the wheels now. The Energy Ledger keeps it apart from the car's own $\tfrac12 m v^2$.

*Code:* `rotationalKineticEnergyJ` in `src/physics/energyLedger.ts`.

## Imposed Speed Match

A place where the model makes two speeds equal in zero time, such as the engine speed when the driver locks the clutch below the slip speed. The energy needed on the side whose speed is imposed lies outside the car's energy boundary, and the model does not say where it goes. ADR 0013 §3 lists all of them (S1–S11). A clutch lock-up or release located at the slip speed is not one: there the speeds are already equal.

## Work

The energy a force puts into a body as it moves: for a force $F$ held constant over a displacement $\Delta x$ along its line, $W = F\,\Delta x$ (J). In this project every work is work done **on** the car: positive when it adds kinetic energy (a force pointing the way the car moves), negative when it removes it. So drag and rolling work are negative in forward and in reverse travel, and grade work is negative while the car climbs a grade (positive when it rolls back down; the model has no negative grades). The scheme holds each force constant over a sub-interval, so its $F\,\Delta x$ is an **exact identity** of the scheme and a first-order **numerical approximation** of the continuous $\int F\,v\,dt$.

*Code:* `addSubIntervalWork` in `src/physics/energyLedger.ts`; taught in Slice 10.

## Discrete Work–Energy Identity

For explicit Euler with trapezoid distance, the change of kinetic energy over a sub-interval equals the sum of the works plus the Constraint Work: $\Delta KE = \sum_i F_i\,\Delta x + W_c$. It follows from $v_1^u = v_0 + a h$, $\sum F = m a$ and $\Delta x = \tfrac12(v_0 + v_1)h$, and is an **exact identity** in real arithmetic at any step size. It is why the Energy Ledger closes to round-off at every step size, and why closing proves the bookkeeping, not the accuracy of each heading.

*Code:* `addSubIntervalWork` in `src/physics/energyLedger.ts`; tested in `src/physics/__tests__/energyLedger.test.ts`; taught in Slice 10.

## Ledger Residual

$r = KE - \sum W$ for one car's Energy Ledger (J): the kinetic energy, assigned from the speed, minus every vehicle-boundary work booked since reset. Near zero (within $10^{-6}$ J + $10^{-12}\sum|W|$) shows that nothing was lost or double-booked; it cannot show that a joule is under the right heading or that a heading is accurate. Positive means the books are short of work.

*Code:* `ledgerResidualJ` in `src/physics/energyLedger.ts`; taught in Slice 10.

## End-of-Step Estimate

A wrong way to keep an Energy Ledger, kept in Slice 10 as a worked diagnostic: book each whole step once, as the step's distance times the forces the telemetry shows at its *end*. It is right in steps nothing splits and wrong in steps an Event Split cuts (an upshift's onset and end), where the end-of-step forces describe only the last sub-interval. Its error does not shrink steadily with the step, because it depends on where the event falls inside the step. In code it appears only in course scripts, as `naiveWork` / `iceNaiveResidual`.

*Code:* `scripts/lib/slice-10-ledger-data.mjs`; taught in Slice 10.

## Event Location

Finding *when* inside a step an event happens, after **event detection** has found *that* it happens. The store detects a threshold crossing with a strict sign change between the step's ends, $(v_0 - v_b)(v_1^u - v_b) < 0$, so a step that only touches the threshold is not a crossing, and locates it on the scheme's straight line, $t_c = (v_b - v_0)/a_0$. That is an **exact identity** of the scheme but only a first-order **numerical approximation** of the continuous model's event time (88.0 µs early at 60 Hz for the EV's Torque Cliff). Event location is what an Event Split cuts at.

*Code:* `integrateLongitudinalWithBoundary` and `splitAtCrossing` in `src/physics/vehicleDynamics.ts`; taught in Slice 11.

## Filippov Rule

The rule the store applies at a Torque Cliff, where the force jumps: compare the one-sided accelerations $f_{in}$ and $f_{out}$ at the cliff speed with the outward direction $s = \operatorname{sign}(v_b)$. **Attracting** ($s f_{in} \ge 0$ and $s f_{out} \le 0$): hold $v_b$, a Sliding Equilibrium. **Transversal inward** ($s f_{in} < 0$ and $s f_{out} \le 0$) or **outward** ($s f_{in} \ge 0$ and $s f_{out} > 0$): continue on the destination side. **Repelling** ($s f_{in} < 0$ and $s f_{out} > 0$): the model has more than one solution; the code picks the inside (a tie-break). A step that starts exactly on $v_b$ and leaves it is a *departure*. An **engineering assumption** (Filippov, 1988), not motor physics (ADR 0008).

*Code:* `classifyBoundary` in `src/physics/vehicleDynamics.ts`; tested in `src/physics/__tests__/torqueCliff.test.ts`; taught in Slice 11.

## Sliding Equilibrium

The state in which both sides of a discontinuity push a quantity onto it, so it stays exactly there, held by the one average of the two sides that gives zero net rate (Filippov's convex combination). At the EV's Torque Cliff with field weakening off, the speed holds $v_b$ = 16.755161 m/s with the Equilibrium Torque (with field weakening on, the cliff is at 18,000 rpm instead). It is the exact answer of the idealised model, the limit numerical chatter tends to as the step shrinks, and not a claim about real motors. It is not an oscillation: nothing moves.

*Code:* `writeHeldForces` in `src/physics/vehicleDynamics.ts`; `ev.isBoundaryHeld`; taught in Slice 11.

## Numerical Chatter

A zig-zag about a discontinuity that the step creates: an explicit step evaluates the force at its start, so it overshoots a threshold with one side's force and comes back with the other's. Its band halves and its frequency roughly doubles when the step halves (before B3, the EV's acceleration changed sign 2, 3.6, 6.8 and 13.6 times a second at 30, 60, 120 and 240 Hz), which tells it apart from a physical oscillation, whose frequency is set by the physics. Removed by Event Location plus the Filippov Rule, not by a smaller step.

*Code:* the pre-B3 record in `scripts/historical/before-b3-torque-cliff.json`; taught in Slice 11.

## Bounded Event Loop

A loop that handles the events inside one step one at a time and stops after a fixed number of them, so a step always finishes, whatever the inputs (no Zeno hang, where events arrive ever faster). Past the cap the rest of the step runs unsplit, so the bound guarantees termination, not correctness. The ICE's loop allows 4 events a step; with the default car and step sizes (at most 0.1 s, against a 0.3 s shift) it needs at most 2. Extreme but valid parameters can reach the cap (ADR 0013 §4.6).

*Code:* `stepIce` and `MAX_ICE_EVENTS_PER_STEP` in `src/physics/simulationStore.ts`; taught in Slice 11.

## Time Constant

The $\tau$ of a First-Order Lag, in seconds: the time the lag takes to cover $1 - e^{-1} \approx 63.2\,\%$ of a step change in its target (95 % after $3\tau$). It sets the speed of the response, not its shape. The ICE free-rev has $\tau = 0.15$ s (`ICE_FREE_REV_TAU_S`); the clutch cooling has $\tau = 30$ s (`CLUTCH_COOLING_TAU_S`).

*Code:* `src/physics/drivetrain.ts`; taught in Slice 12.

## Exact Discretisation

An update over one step that lands exactly on the solution of the continuous equation at the step's end, for inputs held constant over the step (zero-order hold). For a First-Order Lag it is $n_1 = n_0 + (1 - e^{-\Delta t/\tau})(u - n_0)$; for a linear system $\dot{x} = Ax + Bu$ it uses the matrix exponential $e^{A\Delta t}$. Its only error is round-off, at every step size; it stops being exact when the input changes within the step.

*Code:* the Neutral branch of `computeIceWheelTorque` in `src/physics/drivetrain.ts` (B10); taught in Slice 12.

## Step-Size Independence

The property that a simulated quantity at a given instant does not depend on the step size used to reach it, beyond round-off. A **step-size-independence test** runs the same scenario at several step sizes and compares the results at instants they share, for example two steps of $\Delta t$ against one of $2\Delta t$. It needs no reference data, only the claim; an update with discretisation error fails it by an amount that shrinks with the step.

*Code:* `src/physics/__tests__/freeRevLag.test.ts`; taught in Slice 12.

## Elasticity

The percentage change of an output per percentage change of a parameter, $E = (\Delta y/y)/(\Delta p/p)$, in the limit $E = (p/y)\,\partial y/\partial p = \partial \ln y/\partial \ln p$. It is dimensionless, so the sensitivities of different outputs to different parameters can be compared. It belongs to a pair (output, parameter) at a base point $p_0$; for a power law $y = c\,p^k$ it equals the exponent $k$ everywhere. The sign is kept: the EV's 0–100 km/h time has a mass elasticity of 1.023, its trap speed −0.304. An elasticity is local: it does not exist where the output jumps, such as next to a discrete event.

*Code:* `elasticities` in `scripts/lib/slice-13a-elasticity-data.mjs`; parameters injected through `createSimulationStore({ params })` (ADR 0007); taught in Slice 13a.

## Central Difference

A finite-difference estimate of a derivative from two runs placed symmetrically about the base point: for an elasticity, $(y(p_0(1+h)) - y(p_0(1-h)))/(2h\,y(p_0))$ with relative perturbation $h$. Its error is second order in $h$, because the first-order errors of the forward and backward differences are equal and opposite; it is their mean. Too large an $h$ measures the curvature of $y(p)$; too small an $h$ divides the simulator's own noise (a step-quantised event) by a tiny $2h$. A trustworthy estimate gives the same value at several $h$.

*Code:* `elasticities` in `scripts/lib/slice-13a-elasticity-data.mjs`; taught in Slice 13a.

## Power Law

A relation $y = c\,p^k$: on log–log axes a straight line of slope $k$, and an Elasticity of $k$ at every $p$. In the idealised car with no road load, the time to a speed scales as $m^1$, the time to a distance as $m^{1/2}$ at constant force and $m^{1/3}$ at constant power, and the speed at that distance as $m^{-1/2}$ and $m^{-1/3}$. The simulated cars sit between and below these bands because they change from constant force to constant power, shift, and carry drag and rolling resistance.

*Code:* `evNoLoadQuarterMile` (the two-phase closed form) in `scripts/lib/slice-13a-elasticity-data.mjs`; taught in Slice 13a.

## One-at-a-Time Sensitivity

A sensitivity study that changes one parameter while every other stays at its default, and repeats this for each parameter: an Elasticity per parameter, or the output at a lower and a higher value. It is local and cheap (two or three runs per parameter), and it assumes that the parameters' effects add up: it cannot see an interaction, which needs a run that changes two parameters together. For the EV's 400 m time, mass and drag coefficient both +10 % change it by 3.8653 %, against 3.8757 % for the two separate changes.

*Code:* `buildTornadoData` in `scripts/lib/slice-13b-tornado-data.mjs`; taught in Slice 13b.

## Tornado Chart

A horizontal bar chart of a One-at-a-Time Sensitivity study: one bar per parameter, centred on zero change of the output, its two sides showing the output with the parameter at a lower and a higher value, sorted longest first so it narrows like a tornado. With ±10 % bars it shows sensitivity; with each parameter's plausible range it shows that parameter's contribution to uncertainty, and the two rankings can differ. Ranked by size ($|E|$); the sign is drawn, not ranked.

*Code:* `tornadoBars` in lesson 0013b; `rankBySensitivity` in `scripts/lib/slice-13b-tornado-data.mjs`; taught in Slice 13b.

## Identifiability

Whether a parameter's value can be recovered from the outputs you can observe. Parameters that enter the model only as a product, such as $\rho$, $C_d$ and $A$ in the drag force $\tfrac12 \rho C_d A v^2$, or $C_{rr}$ and $g$ in the rolling force on a flat road, have identical elasticities for every output, and any change to one can be cancelled by another: only their product is identifiable. $C_d \times 1.1$ with $A \div 1.1$ leaves every output of the store unchanged.

*Code:* `aeroN` and `rollingLimitN` in `computeLongitudinalForces`, `src/physics/vehicleDynamics.ts`; taught in Slice 13b.
