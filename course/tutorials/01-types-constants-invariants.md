# Slice 01: Types, Constants & Domain Invariants

> **Pinned commit:** every code link below points at [`d8e397b`](https://github.com/gwho/animatable/tree/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332) on `master`. The code on `master` may have moved since; the links will not.
>
> **Course map:** [HTML](../index.html#slice-01) · [README](../README.md#slice-01-types-constants--domain-invariants) · Next: [Slice 02](../README.md#slice-02-pure-physics-solvers--zero-speed-clamping)

The bottom layer of the workbench is not a solver or a component. It is the **vocabulary**: the types that say what a gear selector *is*, the constants that say where the engine stalls, and the guards that stop a `NaN` from ever reaching a gauge. Everything above this layer leans on it.

## Learning objectives

After this slice you can:

1. Explain why the domain uses string-literal unions (`'P' | 'R' | 'N' | 'D'`) instead of TypeScript `enum`s, and what the compiler settings add.
2. Find any physics constant in under ten seconds by asking "which solver owns it?", and say why there is no `constants.ts`.
3. Predict what `getIceTorque()` returns at, just below and just above the 750 RPM Stall Boundary.
4. Name the two halves of the Pure Physics Boundary and the test that enforces them.
5. Say which fields belong to the live tier and which to the discrete `UiSnapshot` tier, and why that split starts in `types.ts`.

## 1. The domain as string unions

[`src/physics/types.ts` L6–16](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/types.ts#L6-L16) spells every discrete choice as a union of string literals:

```ts
export type IceClutchMode = 'auto-slip' | 'locked-clutch';
export type GearSelector = 'P' | 'R' | 'N' | 'D';
export type PhaseSequence = 'ABC' | 'ACB';
export type ViewId = ModuleId | 'overview';
```

A union compiles to nothing at all. The values at runtime are plain strings, so they:

- read naturally in tests (`gearSelector: 'R'`);
- serialize to JSON unchanged;
- show up readably in devtools.

The compiler still rejects `'X'`.

`PhaseSequence` is a good example of a type that *teaches*. `'ACB'` is literally "two phases swapped", which is how the EV reverses (glossary: Phase Inversion).

The project's compiler settings make these types strict. See [`tsconfig.json` L8–16](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/tsconfig.json#L8-L16):

- `strict`
- `noUncheckedIndexedAccess`: `ICE_GEAR_RATIOS[i]` is `number | undefined`
- `noFallthroughCasesInSwitch`
- `exactOptionalPropertyTypes`
- `verbatimModuleSyntax`: type-only imports must say `import type`, as on [`types.ts` L4](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/types.ts#L4)

## 2. One controls object, two state tiers

[`SimulationControls`, L18–29](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/types.ts#L18-L29) is the single bag of driver inputs: throttle, grade, gear mode, clutch mode, Field Weakening, selector, time scale. Every setter in the store funnels into it.

[`SimulationState` and `UiSnapshot`, L114–137](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/types.ts#L114-L137) are the two tiers of Dual-Tier State Access, written down as types before any React exists.

**`SimulationState` is the live tier.** It holds everything, including fields that change every frame:

- `ice.engineRpm`
- `ev.motorRpm`
- `velocityMps`
- `rotorAngleRad`
- `phaseAnglesRad`

**`UiSnapshot` is the discrete tier.** Every field is `readonly`. It holds only what is allowed to re-render React:

- `isPlaying`
- `activeModule`
- `controls`
- `ice.gear`
- `ice.isShifting`
- `ice.isStalled`

If a field is not in `UiSnapshot`, a component cannot subscribe to it, because the type does not offer it. Slice 04 shows the store side of this contract.

## 3. Constants live with the solver that owns them

There is no `src/physics/constants.ts`. Each constant sits next to the only code that needs to agree with it:

| Owner | Constants | Link |
| --- | --- | --- |
| ICE torque curve | `ICE_STALL_RPM = 750`, `ICE_IDLE_RPM`, peak and redline points | [`powertrains.ts` L11–21](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/powertrains.ts#L11-L21) |
| EV motor | `EV_STALL_TORQUE_NM = 400`, `EV_BASE_RPM = 4_500`, `EV_DC_BUS_VOLTAGE_V = 800`, derived `EV_BASE_POWER_W` | [`powertrains.ts` L59–70](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/powertrains.ts#L59-L70) |
| Gearbox, clutch | `ICE_GEAR_RATIOS`, `ICE_UPSHIFT_RPM = 6_200`, `ICE_SHIFT_DURATION_S = 0.3`, clutch thermal constants | [`drivetrain.ts` L23–51](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/drivetrain.ts#L23-L51) |
| Gearbox internals | `SHIFT_TIMER_EPSILON_S`: **not exported**, an implementation detail | [`drivetrain.ts` L53](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/drivetrain.ts#L53) |
| EV reduction | `EV_REDUCTION_RATIO = 9.0` | [`drivetrain.ts` L256–257](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/drivetrain.ts#L256-L257) |
| Vehicle body | `VEHICLE_PARAMS` (frozen), `MAX_GRADE_PERCENT = 15` | [`vehicleDynamics.ts` L16–36](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/vehicleDynamics.ts#L16-L36) |
| Store | `FIXED_DT = 1/60`, `MAX_STEPS_PER_ADVANCE = 8`, `DEFAULT_CONTROLS` (frozen) | [`simulationStore.ts` L42–64](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/simulationStore.ts#L42-L64) |

Three patterns are worth copying:

- **Derive, don't duplicate.** `EV_BASE_POWER_W = EV_STALL_TORQUE_NM * rpmToRadPerS(EV_BASE_RPM)`, about 188.5 kW, is computed from the two numbers it depends on. Change the base speed and the constant-power region follows.
- **Freeze shared defaults.** `VEHICLE_PARAMS` and `DEFAULT_CONTROLS` are wrapped in `Object.freeze`, so no caller can mutate the defaults every other caller sees.
- **Export only what is part of the contract.** `SHIFT_TIMER_EPSILON_S` exists to absorb floating-point error in the shift timer. Nobody outside `drivetrain.ts` should depend on it, so it is not exported. Slice 03's lab shows the test that notices if it disappears.

## 4. Guards: domain invariants in two lines

The domain rules in `CLAUDE.md` are enforced where the value is produced, not checked where it is drawn.

The Stall Boundary is the first line of the ICE torque envelope ([`powertrains.ts` L33–37](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/powertrains.ts#L33-L37)):

```ts
if (!Number.isFinite(rpm) || rpm < ICE_STALL_RPM) return 0;
if (rpm < ICE_IDLE_RPM) {
  return ICE_IDLE_TORQUE_NM * smoothstep(ICE_STALL_RPM, ICE_IDLE_RPM, rpm);
}
```

One condition covers two invariants: below 750 RPM the torque is exactly 0 Nm, and a `NaN` or `Infinity` speed also gives 0. Between 750 and 800 RPM, `smoothstep` ramps torque up from 0. At exactly 750 RPM, `smoothstep` is 0, so the torque is still 0. The lesson's slider lets you see that cliff.

The shared helpers in [`math.ts` L6–54](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/math.ts#L6-L54) make "never NaN" cheap everywhere else:

- `clamp(value, min, max)` returns `min` for a non-finite value (L11–14).
- `finiteOr(value, fallback)` replaces `NaN` or `Infinity` with a fallback (L51–54).
- `signWithDeadband` returns 0 for tiny or non-finite values (L45–49). This is the foundation of the zero-speed handling in Slice 02.

## 5. The Pure Physics Boundary

ADR [0001](../../docs/adr/0001-pure-physics-boundary.md) puts every number above into `src/physics/`, with two rules:

1. No imports from `react` or `react-dom`.
2. No DOM globals: `window`, `document`, `requestAnimationFrame`.

The second rule is the subtle one. A physics file that calls `requestAnimationFrame` cannot run in Node, so it cannot be unit-tested. That is why the store takes an injected `FrameScheduler` (ADR [0003](../../docs/adr/0003-injected-seams-for-browser-coupling.md)).

Both rules are enforced by [`physics.test.ts` L309–322](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/physics/__tests__/physics.test.ts#L309-L322). It reads every `.ts` file in `src/physics/` and fails on either pattern (L318 and L319).

## Why Not the Obvious Way?

| Obvious approach | What goes wrong here | What the codebase does instead | Where |
| --- | --- | --- | --- |
| TypeScript `enum GearSelector { P, R, N, D }` | Numeric enums print as `0..3` in logs, devtools and JSON, and they emit a runtime object for no benefit. | String-literal unions: zero runtime output, readable values, same compile-time safety. | `types.ts` L6–16 |
| One `constants.ts` with every number | It becomes a dumping ground that every module imports. Private details like `SHIFT_TIMER_EPSILON_S` get exported. You read two files to understand one solver. | Each constant is co-located with its owner; derived constants are computed, not copied. | `powertrains.ts` L11–21, L59–70; `drivetrain.ts` L23–53 |
| Runtime schema validation (zod etc.) on every input | That is a dependency plus allocations in a 60 Hz hot path, to guard numbers that come from our own sliders. | Cheap total functions (`clamp`, `finiteOr`, `signWithDeadband`) at the boundaries where values enter the physics. | `math.ts` L11–54 |
| Classes with getters (`class Vehicle { get rpm() {…} }`) | Methods tempt solvers to hide state transitions, and `new` per frame creates garbage. | Plain mutable interfaces that solvers update in place, plus frozen defaults. | `types.ts` L66–112; `drivetrain.ts` L5–6 |
| Check `rpm < 750` in the gauge component | Each renderer would re-implement the rule, and Module 1 and Module 2 could disagree. | The rule lives once, in `getIceFullLoadTorque`. | `powertrains.ts` L33–34 |

## Check yourself

1. You add a new `'S'` (sport) gear selector. Which file changes first, and how does the compiler help you find every other place that needs to know?
2. `ICE_GEAR_RATIOS[gear - 1]` has type `number | undefined`. Which compiler option causes that, and why is that good for a gear index?
3. Why is `ice.engineRpm` absent from `UiSnapshot`, while `ice.isStalled` is present?

<details>
<summary>Answers</summary>

1. `GearSelector` in `types.ts` L9. Any `switch` over it that has a `never` check, such as the `assertNever` helper you write in this slice's lab, becomes a compile error until the new case is handled. Code using `if`/ternary chains (like `selectorDirection`) does *not* get that help. That is the point of the lab's TDD exercise.
2. `noUncheckedIndexedAccess` (`tsconfig.json` L9). An out-of-range gear would read `undefined` and quietly produce `NaN` torque. The type forces a decision; `getIceGearRatio` clamps the index and still falls back with `?? 1` (`drivetrain.ts` L59–62).
3. `engineRpm` changes every frame. Putting it in the snapshot would re-render React at 60 Hz. `isStalled` changes rarely and changes what React must show (for example the stall indicator in `DragStrip.tsx`), so it is a discrete, render-worthy field.

</details>
