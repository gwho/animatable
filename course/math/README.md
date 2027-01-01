# Maths Reference

A cumulative reference for Phase 2: every maths concept the course uses, in one place, with the slice that teaches it and the code that uses it. It starts empty and grows one slice at a time.

- **How entries arrive:** each slice adds its own entries, under the matching topic, in the same PR (contract R4.4). The format is [`math-entry.md`](../../docs/specs/phase-2-templates/math-entry.md).
- **Claim labels:** every statement is marked exact identity, numerical approximation, empirical relation or engineering assumption.
- **Notation:** the same symbols, subscripts and SI units as the lessons. Markdown uses GitHub LaTeX; lessons use MathML.
- **Merge conflicts:** add entries at the end of their topic, separated by blank lines; never reorder existing entries. Two PRs adding to the same topic still conflict; resolve it by merging `master` into the branch and keeping both entries (contract R18.7).
- **Course map:** [README](../README.md) · [HTML](../index.html#phase-2). The maths primer M1 is the [Slice M1 card](../index.html#slice-m1).

## Algebra

### Power laws on a log–log scale (Slice 13a)

- **Used for:** predicting how a performance figure scales with mass before running anything, and reading a straight line on a log–log plot.
- **Statement:** if $y = c\,p^k$ then $\ln y = \ln c + k \ln p$: a straight line of slope $k$ on log–log axes (an **exact identity**). For the idealised car with no road load, from rest: time to a speed $\propto m$; time to a distance $\propto m^{1/2}$ at constant force and $\propto m^{1/3}$ at constant power; speed at that distance $\propto m^{-1/2}$ and $\propto m^{-1/3}$ (exact under those **engineering assumptions**). A secant slope over a wide range is not the local slope when the line bends: the EV's ET gives 0.380 over 0.5–2 $m_0$ against 0.379 at $m_0$.
- **Units:** $\ln$ needs a dimensionless argument: $y/y_0$ and $p/p_0$; the slope $k$ is dimensionless.
- **In code:** `evNoLoadQuarterMile` in `scripts/lib/slice-13a-elasticity-data.mjs`; reproduced by *Slice 13a, the maths* in `scripts/__tests__/slice-13a-numbers.test.mjs`.
- **Taught in:** [Slice 13a](../index.html#slice-13a). **Builds on:** Initial value problem for longitudinal motion.

### A quadratic quantity through a ratio: equivalent mass (Slice 14a)

- **Used for:** replacing every spinning part of a car by one number of kilograms that stores the same energy, and finding what those parts cost in acceleration.
- **Statement:** if $\omega = G v/r$ then $\tfrac12 J \omega^2 = \tfrac12 \dfrac{J G^2}{r^2} v^2$: a part seen through a ratio keeps its energy when its inertia is multiplied by the ratio **squared**. Summed over the parts turning with the wheels, $m_{eq} = m + \sum J G^2/r^2$ (an **exact identity** for a rigid driveline). For acceleration, split the sum at the gears: $M$ behind them, $K$ in front, $m_{eq} = M + K$. The force that spins up the parts in front never crosses the gears, so while the machine drives the wheels $(M + \eta K)\,a = \sum F$, with $\eta$ the gears' constant efficiency (an **engineering assumption**; corrected by B11, [ADR 0015](../../docs/adr/0015-gear-loss-follows-the-power-flow.md)). $v^2$ factors out, so $m_{eq}$ does not depend on speed while the same parts stay coupled at the same ratios; a clutch lock-up or a gear change makes it jump.
- **Units:** kg·m²/m² = kg; $G$ is dimensionless.
- **In code:** `equivalentMassKg`, [`equivalentMass.ts` L60–71](https://github.com/gwho/animatable/blob/7e49b46258e7556e82ea1e9c394ce243667a0a57/src/physics/equivalentMass.ts#L60-L71); reproduced by *Slice 14a: equivalent mass by hand* in `scripts/__tests__/slice-14a-numbers.test.mjs`.
- **Taught in:** [Slice 14a](../index.html#slice-14a). **Builds on:** kinetic energy (Slice 10).

### The energy of a jump: coupling work (Slice 14b)

- **Used for:** keeping an energy ledger balanced when a part joins or leaves the moving system in an instant.
- **Statement:** if $E = \tfrac12 m v^2$ and $m$ jumps by $\Delta m$ while $v$ stays the same, then $\Delta E = \tfrac12\,\Delta m\,v^2$, taken at the $v$ **of that instant** (an **exact identity**). For a part at ratio $G$ it equals $\tfrac12 J(\omega_{after}^2 - \omega_{before}^2)$ in the car's account. That $v$ stays the same needs matched speeds, an **engineering assumption** of the model at every shift.
- **Units:** kg·(m/s)² = J. Positive: energy into the account.
- **In code:** `addCouplingChange`, [`energyLedger.ts` L136–139](https://github.com/gwho/animatable/blob/7e49b46258e7556e82ea1e9c394ce243667a0a57/src/physics/energyLedger.ts#L136-L139); reproduced by *Slice 14b: the five coupling changes of a full-throttle launch* in `scripts/__tests__/slice-14b-numbers.test.mjs`.
- **Taught in:** [Slice 14b](../index.html#slice-14b). **Builds on:** A quadratic quantity through a ratio: equivalent mass.

## Functions and rates of change

### Rate of change as change over time (Slice 08)

- **Used for:** turning "acceleration is the rate of change of speed" into something a computer can step: how much does speed change in a short time?
- **Statement:** $a = \dfrac{\mathrm{d}v}{\mathrm{d}t} \approx \dfrac{\Delta v}{\Delta t}$, so $\Delta v \approx a\,\Delta t$. The definition $a = \mathrm{d}v/\mathrm{d}t$ is an **exact identity**; replacing it by the ratio over a finite $\Delta t$ is a **numerical approximation**, exact only when $a$ is constant over the step.
- **Units:** (m/s²)·s = m/s: an acceleration times a time is a speed change.
- **In code:** `integrateLongitudinal`, [`vehicleDynamics.ts` L110–126](https://github.com/gwho/animatable/blob/08ddbee786ccf4f3c7fb1e9aa74ca26440450fca/src/physics/vehicleDynamics.ts#L110-L126).
- **Taught in:** [Slice 08](../index.html#slice-08). **Builds on:** Slice 01 units.

### Elasticity as a logarithmic derivative (Slice 13a)

- **Used for:** comparing how much different outputs care about different parameters, whatever their units.
- **Statement:** $E = \dfrac{\Delta y/y}{\Delta p/p} \to \dfrac{p}{y}\dfrac{\partial y}{\partial p} = \dfrac{\partial \ln y}{\partial \ln p}$ (a **definition**). For a power law it is the exponent. The EV's mass elasticities at 60 Hz: 1.023 (0–100 km/h), 0.379 (ET), −0.304 (trap speed).
- **Units:** dimensionless: % per %.
- **In code:** parameters through `createSimulationStore({ params })`, [`simulationStore.ts` L289–292](https://github.com/gwho/animatable/blob/378c5c80fe9d7f076bca1b41a61f7c0fca32d526/src/physics/simulationStore.ts#L289-L292); reproduced by *Slice 13a, intuition and worked examples* in `scripts/__tests__/slice-13a-numbers.test.mjs`.
- **Taught in:** [Slice 13a](../index.html#slice-13a). **Builds on:** Rate of change as change over time.

### Piecewise function and one-sided limits (Slice 11)

- **Used for:** describing a force that jumps at a threshold, such as the EV's motor torque at its Torque Cliff, and reading which way each side pushes.
- **Statement:** with field weakening off, $F_t(v) = F_{full}$ for $|v| \le v_b$ and $0$ for $|v| > v_b$, with $v_b > 0$ the cliff speed (an **engineering assumption**: the idealised cliff; with field weakening on, the torque decays above $v_b$ instead and the cliff moves to 18,000 rpm). At $v_b$ the function has two one-sided values; the accelerations $f_{in}$ and $f_{out}$ just inside and just outside are what decide the motion there. Measured: at $v_b$ = 16.755161 m/s, $f_{in}$ = +6.292 m/s² and $f_{out}$ = −0.185 m/s² at full throttle.
- **Units:** N / kg = m/s².
- **In code:** `getEvWheelBoundary` describes the two sides; `classifyBoundary` evaluates them, [`vehicleDynamics.ts` L205–213](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/src/physics/vehicleDynamics.ts#L205-L213); reproduced by *Slice 11, worked example A* in `scripts/__tests__/slice-11-numbers.test.mjs`.
- **Taught in:** [Slice 11](../index.html#slice-11). **Builds on:** Rate of change as change over time.

## Trigonometry and radians

No entries yet.

## Derivatives and integrals

### Work as force times displacement (Slice 10)

- **Used for:** booking how much energy each force put into or took out of a car.
- **Statement:** over a sub-interval in which the scheme holds force $F_i$ constant, $W_i = F_i\,\Delta x$ (**exact identity** of the scheme); the continuous work $\int F\,v\,dt$ differs from it by a first-order **numerical approximation** error. Sign: work done *on* the car, positive when it adds kinetic energy. Measured: the EV's first 1/60 s step from rest books $W_t$ = 9.439961 J and $W_{roll}$ = −0.171565 J.
- **Units:** N × m = kg·m²/s² = J.
- **In code:** `addSubIntervalWork` in `energyLedger.ts` [L83–102](https://github.com/gwho/animatable/blob/ff3f11ff47960d6ba714f13bc4cc74544f32fbb8/src/physics/energyLedger.ts#L83-L102); reproduced by *Slice 10, worked example A* in `scripts/__tests__/slice-10-numbers.test.mjs`.
- **Taught in:** [Slice 10](../index.html#slice-10). **Builds on:** Explicit Euler step with a trapezoidal distance update.

## Vectors and matrices

No entries yet.

## Ordinary differential equations

### Initial value problem for longitudinal motion (Slice 08)

- **Used for:** stating what the workbench solves every frame: given today's speed and distance, where is the car a moment later?
- **Statement:** $\dfrac{\mathrm{d}v}{\mathrm{d}t} = \dfrac{F_{\text{net}}(v)}{m}$, $\dfrac{\mathrm{d}x}{\mathrm{d}t} = v$, with $v(0)$ and $x(0)$ given (**engineering assumption**: Newton's second law applied to a point mass moving in one straight line, with a modelled net force). With constant $a$ the solution is $v = v_0 + a t$, $x = x_0 + v_0 t + \tfrac12 a t^2$ (**exact identity**).
- **Units:** N/kg = m/s², and (m/s) for $\mathrm{d}x/\mathrm{d}t$.
- **In code:** `computeLongitudinalForces` gives $F_{\text{net}}/m$; `integrateLongitudinal` steps it, [`vehicleDynamics.ts` L55–126](https://github.com/gwho/animatable/blob/08ddbee786ccf4f3c7fb1e9aa74ca26440450fca/src/physics/vehicleDynamics.ts#L55-L126).
- **Taught in:** [Slice 08](../index.html#slice-08). **Builds on:** Rate of change as change over time.

### Explicit Euler step with a trapezoidal distance update (Slice 08)

- **Used for:** advancing speed and distance by one fixed time step.
- **Statement:** $v_{n+1} = v_n + a_n\,\Delta t$ and $x_{n+1} = x_n + \tfrac12(v_n + v_{n+1})\,\Delta t$, with $a_n = a(v_n)$ frozen for the step. A **numerical approximation**, first order in $\Delta t$; exact when $a$ is constant. It is not semi-implicit Euler, which would use $x_{n+1} = x_n + v_{n+1}\Delta t$.
- **Units:** (m/s²)·s = m/s; (m/s)·s = m.
- **In code:** [`vehicleDynamics.ts` L117 and L123](https://github.com/gwho/animatable/blob/08ddbee786ccf4f3c7fb1e9aa74ca26440450fca/src/physics/vehicleDynamics.ts#L110-L126), called once per 1/60 s by the store's fixed-timestep loop.
- **Taught in:** [Slice 08](../index.html#slice-08). **Builds on:** Initial value problem for longitudinal motion.

### Locating an event inside a step (Slice 11)

- **Used for:** finding the instant inside a fixed step at which a quantity crosses a threshold, so the event happens at its own time instead of at the next step boundary.
- **Statement:** detect with a strict sign change, $(v_0 - v_b)(v_0 + a_0 h - v_b) < 0$; locate on the scheme's straight line, $t_c = (v_b - v_0)/a_0$ (an **exact identity** of the scheme; the code comment at L237–239 calls it an engineering assumption in the sense of the next sentence). As the continuous model's event time it is a **numerical approximation**, first order: the EV reaches $v_b$ at $t^*$ = 2.6439715 s, and the scheme's crossing is 175.1, 88.0, 44.1, 22.1 µs early at 30, 60, 120, 240 Hz.
- **Units:** (m/s) / (m/s²) = s.
- **In code:** detection [`vehicleDynamics.ts` L282–294](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/src/physics/vehicleDynamics.ts#L282-L294), location [L362](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/src/physics/vehicleDynamics.ts#L362); reproduced by *Slice 11, worked example B* and *discrete event time vs the continuous model* in `scripts/__tests__/slice-11-numbers.test.mjs`.
- **Taught in:** [Slice 11](../index.html#slice-11). **Builds on:** Explicit Euler step with a trapezoidal distance update; First-order global error.

### Filippov sliding rule at a discontinuity (Slice 11)

- **Used for:** deciding what a car does at a speed where its force jumps: slide along it, pass through it, or leave it.
- **Statement:** with $s = \operatorname{sign}(v_b)$ the outward direction, the point is attracting if $s f_{in} \ge 0$ and $s f_{out} \le 0$ (the car holds $v_b$ with $F_{eq} = -F_{road}(v_b)$), transversal inward if $s f_{in} < 0$ and $s f_{out} \le 0$, transversal outward if $s f_{in} \ge 0$ and $s f_{out} > 0$, and repelling if $s f_{in} < 0$ and $s f_{out} > 0$ (an **engineering assumption**: Filippov's convex-hull solution, with a tie-break to the inside when repelling). The sliding force is the average $\alpha F_{full}$ with $\alpha = -f_{out}/(f_{in} - f_{out})$ = 0.02854 for the EV: an Equilibrium Torque of 11.414 N·m at the motor (**exact identity** of the model).
- **Units:** both sides of each comparison are m/s²; $\alpha$ is dimensionless.
- **In code:** `classifyBoundary` [L205–213](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/src/physics/vehicleDynamics.ts#L205-L213) and `writeHeldForces` [L225–231](https://github.com/gwho/animatable/blob/a5e4badf458a8ea75f1037fadca2c451d28edf63/src/physics/vehicleDynamics.ts#L225-L231); reproduced by *Slice 11, worked example A*, *every lesson scenario produces its intended classification* and *check answers and the maths section* in `scripts/__tests__/slice-11-numbers.test.mjs`.
- **Taught in:** [Slice 11](../index.html#slice-11). **Builds on:** Piecewise function and one-sided limits; Locating an event inside a step.

### First-order linear ODE and its exact solution (Slice 12)

- **Used for:** a quantity that relaxes towards a target at a rate proportional to the gap: the ICE free-rev, the clutch cooling, any low-pass filter.
- **Statement:** $\tau\,\mathrm{d}n/\mathrm{d}t = u - n$ with $u$ constant has the solution $n(t) = u - (u - n_0)\,e^{-t/\tau}$ (an **exact identity**: substitute and differentiate). Over one step with $u$ held, $n_1 = n_0 + \alpha\,(u - n_0)$ with $\alpha = 1 - e^{-\Delta t/\tau}$ (exact discretisation). The explicit Euler factor $\Delta t/\tau$ is the first term of $\alpha$'s series, a **numerical approximation** of first order: before B10 the free-rev was 511.15 rpm ahead of the curve at $t$ = 0.3 s at 10 Hz.
- **Units:** $t/\tau$ and $\Delta t/\tau$ are s/s, dimensionless; $n$ and $u$ share a unit (rpm).
- **In code:** [`drivetrain.ts` L212–213](https://github.com/gwho/animatable/blob/913173f21c209e802620af8ea210718bad0310ea/src/physics/drivetrain.ts#L212-L213); reproduced by *Slice 12, worked example A* and *the curve* in `scripts/__tests__/slice-12-numbers.test.mjs`.
- **Taught in:** [Slice 12](../index.html#slice-12). **Builds on:** Explicit Euler step with a trapezoidal distance update; Stability limit of an explicit step.

## Numerical error

### First-order global error (Slice 08)

- **Used for:** knowing how much a stepped answer can be trusted, and what halving the step buys.
- **Statement:** for a first-order method the error at a fixed end time is roughly proportional to $\Delta t$: halving the step halves the error (**numerical approximation**, holds for small enough $\Delta t$). Measured: the 30 m/s coast-down falls short of the exact 2,174.04 m by 18.554, 9.276 and 4.638 m at $\Delta t$ = 2, 1 and 0.5 s (ratios 2.000), and by 0.155 m at 1/60 s.
- **Units:** the error has the units of the quantity, here metres.
- **In code:** reproduced by *Slice 08: coast-down limitation* in `scripts/__tests__/slice-08-numbers.test.mjs`. [Slice 09](../index.html#slice-09) measures the order as a log–log slope.
- **Taught in:** [Slice 08](../index.html#slice-08). **Builds on:** Explicit Euler step with a trapezoidal distance update.

### Stability limit of an explicit step (Slice 08)

- **Used for:** checking that the fixed step cannot blow up.
- **Statement:** for a decaying rate $\mathrm{d}v/\mathrm{d}t = a(v)$ with $|\partial a/\partial v| = \lambda$, explicit Euler stays stable while $\Delta t < 2/\lambda$ (**exact identity** for the linearised problem; applying it to drag is an **engineering assumption**). For drag $\lambda = 2k|v|/m$, so $\Delta t < m/(k|v|) \approx 62$ s at 67 m/s, far above 0.1 s.
- **Units:** $k$ in kg/m, $v$ in m/s, $m$ in kg: $m/(k v)$ is in seconds.
- **In code:** `MAX_STEP_DT` = 0.1 s in `simulationStore.ts` L48 keeps every step far inside the limit.
- **Taught in:** [Slice 08](../index.html#slice-08). **Builds on:** First-order global error.

### Order of accuracy from two errors (Slice 09)

- **Used for:** measuring, rather than claiming, how fast a method's error shrinks when the step is made smaller.
- **Statement:** if $e(\Delta t) \approx C\,\Delta t^p$ then $e(\Delta t)/e(\Delta t/r) = r^p$, so $p \approx \ln\!\big(e(\Delta t)/e(\Delta t/r)\big)/\ln r$; for $r = 2$, $p = \log_2$ of the ratio (**numerical approximation**: the first term of the error's expansion, valid in the asymptotic range). On a log–log plot of error against step the points lie on a line of slope $p$. Measured: the EV launch to 1.5 s gives $p$ = 0.9947, 0.9974, 0.9987 from 30 to 240 Hz.
- **Units:** the ratio of two errors in the same unit is dimensionless, and so is its logarithm.
- **In code:** the ratio check in `oracles.test.ts` [L74–75](https://github.com/gwho/animatable/blob/9506a8c105c7e742744de79674675140e5be3583/src/physics/__tests__/oracles.test.ts#L74-L75); reproduced by *Slice 09, worked example A* in `scripts/__tests__/slice-09-numbers.test.mjs`.
- **Taught in:** [Slice 09](../index.html#slice-09). **Builds on:** First-order global error; Algebra (a logarithm answers "2 to what power gives this number?").

### Richardson extrapolation and the rounding-interval test (Slice 09)

- **Used for:** estimating the error of a result with no exact answer, and deciding how many decimals to show.
- **Statement:** the Richardson correction, what to add to the finer run, is $c = Q^* - Q(\Delta t/r) \approx \big(Q(\Delta t/r) - Q(\Delta t)\big)/(r^p - 1)$ (**numerical approximation**, same assumptions as the order). Report a digit only if it is the same at both ends of $[Q(\Delta t), Q^*]$ (**engineering assumption**: it trusts the estimate). Measured: the EV's 400 m time is 13.343745 s at 60 Hz and 13.345709 s at 120 Hz, so $c = +1.9644$ ms, $Q^* \approx 13.347674$ s and the 60 Hz run's signed error is $e = Q - Q^* = -3.929$ ms; 2 dp is ambiguous (13.34 vs 13.35), 1 dp is safe (13.3).
- **Units:** a difference of two results divided by a pure number has the result's unit.
- **In code:** `quarterMileLabel.ts` shows one decimal (B6); reproduced by *Slice 09, worked example B* in `scripts/__tests__/slice-09-numbers.test.mjs`.
- **Taught in:** [Slice 09](../index.html#slice-09). **Builds on:** Order of accuracy from two errors.

### Discrete work–energy identity and the ledger residual (Slice 10)

- **Used for:** proving that an energy ledger balances at every step size, and knowing what a balanced ledger does and does not prove.
- **Statement:** for explicit Euler with trapezoid distance, $\Delta KE = \sum_i F_i\,\Delta x + W_c$ with $W_c = \tfrac12 m(v_0 + v_1)(v_1 - v_1^u)$, non-zero only when a stop or snap overrides the Euler speed $v_1^u$ (**exact identity** in real arithmetic). So the residual $r = KE - \sum W$ is round-off only (**numerical approximation** of zero: below $10^{-7}$ J in a 10 s launch at 30–240 Hz), while each heading still carries a first-order error: the EV's 10 s drag work moves 5.270, 2.726, 1.420 J per halving from 1/30 s (ratios 1.93, 1.92, an **empirical relation**). Closure checks bookkeeping, not accuracy.
- **Units:** kg × m/s × m/s = J for $\Delta KE$, $W_c$ and $r$.
- **In code:** `ledgerResidualJ` in `energyLedger.ts` [L185–188](https://github.com/gwho/animatable/blob/ff3f11ff47960d6ba714f13bc4cc74544f32fbb8/src/physics/energyLedger.ts#L185-L188); reproduced by *Slice 10: closure is not accuracy* and *Slice 10, worked example B* in `scripts/__tests__/slice-10-numbers.test.mjs`.
- **Taught in:** [Slice 10](../index.html#slice-10). **Builds on:** Work as force times displacement; First-order global error; Order of accuracy from two errors.

### Central difference for a derivative (Slice 13a)

- **Used for:** estimating a sensitivity from simulator runs, where no formula for the derivative exists.
- **Statement:** $\dfrac{\partial y}{\partial p} \approx \dfrac{y(p_0 + \delta) - y(p_0 - \delta)}{2\delta}$, a **numerical approximation** with error $O(\delta^2)$; the forward difference $(y(p_0 + \delta) - y(p_0))/\delta$ has error $O(\delta)$. For the EV's 0–100 km/h mass elasticity at $h$ = 1 %: forward 1.023262, backward 1.023096, central 1.023179 (their mean). When the output is step-quantised the estimate depends on $h$: before B9 the ICE gave 0.865 at 0.5 % and 0.955 at 1 %.
- **Units:** units of $y$ per unit of $p$; divided by $y/p$ it becomes the dimensionless elasticity.
- **In code:** `elasticities` in `scripts/lib/slice-13a-elasticity-data.mjs`; reproduced by *Slice 13a, the maths* and *before and after B9* in `scripts/__tests__/slice-13a-numbers.test.mjs`.
- **Taught in:** [Slice 13a](../index.html#slice-13a). **Builds on:** Order of accuracy from two errors.

## Feedback control

No entries yet.

## Probability, uncertainty and optimisation

### First-order contribution, ranges and interactions (Slice 13b)

- **Used for:** asking which parameter's uncertainty makes a prediction most uncertain, and checking whether one-at-a-time changes add up.
- **Statement:** to first order, a relative parameter change $\Delta_k$ changes the output by $\Delta y/y_0 \approx E_k\,\Delta_k$ (a **first-order approximation**: the linearisation of $\ln y$ against $\ln p$ at $p_0$). Two parameters changed together give the sum of the separate changes plus an interaction term $I$ (a **definition**); for a product $y = a\,b$, $I = \Delta_a \Delta_b$ exactly. For the EV's 400 m time, $C_{rr}$ over its R2 range gives $0.01047 \times (-55.8\,\%)$ = −0.584 % by the formula and −0.580 % by the run; mass at +30.6 % gives 11.6 % by the formula and 10.9 % by the run.
- **Units:** $E_k$ and $\Delta_k$ are dimensionless; so is the result, a fraction of $y_0$.
- **In code:** `buildTornadoData` in `scripts/lib/slice-13b-tornado-data.mjs`; reproduced by *Slice 13b, the maths* and *sensitivity against uncertainty* in `scripts/__tests__/slice-13b-numbers.test.mjs`.
- **Taught in:** [Slice 13b](../index.html#slice-13b). **Builds on:** Elasticity as a logarithmic derivative; Central difference for a derivative.
