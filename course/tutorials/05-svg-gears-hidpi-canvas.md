# Slice 05: Rendering Primitives: SVG Gears vs. HiDPI Canvas

> **Pinned commit:** every code link below points at [`d8e397b`](https://github.com/gwho/animatable/tree/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332) on `master`. The code on `master` may have moved since; the links will not.
>
> **Course map:** [HTML](../index.html#slice-05) · [README](../README.md#slice-05-rendering-primitives-svg-gears-vs-hidpi-canvas) · Previous: [Slice 04](../README.md#slice-04-the-60fps-state-boundary) · Next: [Slice 06](../README.md#slice-06-react-composition-lifecycle-cleanup--scenario-presets)

The workbench draws with two primitives. **SVG** holds a few shapes that keep their identity from frame to frame, such as a gear, a piston or a needle, and moves them by rewriting a few attributes, most often `transform`. **Canvas** repaints many short-lived marks every frame, such as field lines and oscilloscope traces, into a bitmap. This slice starts on the SVG side, with a pair of gears whose teeth must never pass through each other.

**Prerequisites:** [Slice 04](../index.html#slice-04) (the live tier, read inside a `requestAnimationFrame` callback).

**Related:** ADR [0002](../../docs/adr/0002-fixed-timestep-dual-tier-store.md) (why live values bypass React). Glossary: [Dual-Tier State Access](../../GLOSSARY.md#dual-tier-state-access).

## 0. Predict first

> In Module 2 the gearbox shows first gear: a 10-tooth input gear driving a 38-tooth output gear. When the input gear sits at angle 0, at what angle is the output gear drawn, and why is it not 0?

The two gears sit side by side on the same axis line, the output gear 140 units to the right of the input gear ([`DrivetrainCutaway.tsx` L35–37](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/DrivetrainCutaway.tsx#L35-L37)). Each gear's path is drawn with one tooth centred at angle 0, pointing along +x ([`gearGeometry.ts` L74–91](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/gearGeometry.ts#L74-L91)). Angles follow SVG: y points down, so a positive angle turns clockwise on screen ([L5–6](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/gearGeometry.ts#L5-L6)).

Write your answers down before reading on:

1. With the input gear at 0, its tooth at angle 0 points straight at the output gear. What must the output gear present at that spot: a tooth or a gap?
2. The output gear's tooth 0 points away from the input gear (+x). By how much must it turn to put the right thing at the contact point? Give the angle in degrees to two decimals.
3. The input gear then turns by exactly one tooth, 36°. How far does the output gear turn, and in which direction?

## 1. The formula: `meshedAngle`

The output angle is never integrated on its own. It is derived from the input angle on every frame by one function ([`gearGeometry.ts` L62–72](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/gearGeometry.ts#L62-L72)):

```ts
export function meshedAngle(driverAngle: number, driverTeeth: number, drivenTeeth: number, contactAngle = 0): number {
  return -(driverAngle - contactAngle) * (driverTeeth / drivenTeeth) + contactAngle + Math.PI - Math.PI / drivenTeeth;
}
```

It has two parts.

- **The ratio term**, `-(driverAngle - contactAngle) * (driverTeeth / drivenTeeth)`. Two gears rolling without slip move their pitch circles at the same surface speed, so `ω₂·R₂ = −ω₁·R₁`, and the minus sign turns the driven gear the other way. Both gears share one module `m`, the pitch-circle *diameter* per tooth (the arc per tooth is `π·m`), so `R = m·N/2` ([L52–55](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/gearGeometry.ts#L52-L55)) and `R₁/R₂ = N₁/N₂`. That gives `ω₂ = −ω₁·N₁/N₂`.
- **The constant offset**, `contactAngle + π − π/N₂`. From the driven gear's centre, the contact point lies at `contactAngle + π`, back toward the driver. Teeth sit at `θ₂ + 2πk/N₂`, so gaps sit half a pitch further on, at `θ₂ + π/N₂ + 2πk/N₂`. Putting a gap at `contactAngle + π` when the driver's tooth is there gives the offset `π − π/N₂`.

Now the trace for first gear, with `contactAngle = 0` because the output gear is straight to the right:

| Input angle | `meshedAngle(θ₁, 10, 38, 0)` | Drawn as |
| --- | --- | --- |
| 0 | π − π/38 ≈ 3.05892 rad | `rotate(175.26)` |
| 2π/10 (one input tooth, 36°) | 3.05892 − 2π/38 ≈ 2.89357 rad | `rotate(165.79)` |

So the answers to §0 are:

1. **A gap.** A tooth against a tooth would draw the two gears overlapping.
2. **175.26°**, which is 180° − 180°/38. A half turn alone (180°) brings tooth 0 round to face the input gear, tooth on tooth. Backing off by half of one output pitch (4.74°) puts the middle of a gap there instead.
3. **9.47° counter-clockwise**, exactly one output tooth (360°/38). The ratio term scales 36° by 10/38, and the minus sign reverses the direction. One input tooth passing the contact point moves exactly one output tooth past it. The mesh never drifts because the output angle is recomputed from the input angle on every frame (§2), not integrated separately. Even the input angle's wrap from 2π back to 0 ([`displayKinematics.ts` L51](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/displayKinematics.ts#L51)) is invisible: it moves the output by 2π·10/38, exactly 10 output teeth.

How far apart are the teeth? The pair is sized to the 140-unit centre distance with module `m = 2·140/(10 + 38) ≈ 5.833` ([L57–60](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/gearGeometry.ts#L57-L60), [`DrivetrainCutaway.tsx` L63](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/DrivetrainCutaway.tsx#L63)), so the pitch radii are 29.17 and 110.83 and touch exactly. Each tooth tip reaches one module past its pitch circle, and each gap goes 1.25 modules below it ([`gearGeometry.ts` L80–82](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/gearGeometry.ts#L80-L82)). Measured along the line of centres from the input gear's centre (tips and gap bottoms are short straight edges, so these are nominal radii):

- the input tooth tip is at 29.17 + 5.833 = 35.0;
- with the offset, the bottom of the output gap is at 140 − (110.83 − 1.25·5.833) ≈ 36.5, so the tip clears it by about 1.5 units, a quarter of a module;
- without the `π/N₂` term, an output tooth tip is there instead, at 140 − (110.83 + 5.833) ≈ 23.3, and the two teeth overlap by about 11.7 units, two whole modules.

## 2. From the frame loop to the SVG

The angle reaches the screen without React re-rendering anything. Follow one frame in Module 2:

1. **One loop per module.** `DrivetrainSimulator` runs a single `useAnimationFrame` callback while the module is active. It reads the live state with `store.getMutableState()`, updates the display angles, and calls every registered renderer with both ([`DrivetrainSimulator.tsx` L72–85](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/DrivetrainSimulator.tsx#L72-L85)). Renderers join that loop through `useFrameRenderer`, which registers once and always calls the latest closure ([`frameContext.ts` L5–22](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/frameContext.ts#L5-L22)).
2. **One integrated angle.** Real shaft speeds alias at 60 fps, so `DisplayKinematics` integrates a *display* input angle at `speedFactor` times the real speed, from simulation time ([`displayKinematics.ts` L1–8](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/displayKinematics.ts#L1-L8), [L38–51](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/displayKinematics.ts#L38-L51)). The output gear gets no integrator of its own.
3. **The driven angle is derived.** The cutaway's renderer writes the input gear's rotation, then derives the output gear's from it with `meshedAngle` and the current pair ([`DrivetrainCutaway.tsx` L130–134](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/DrivetrainCutaway.tsx#L130-L134)). With no gear engaged, the output angle is held at its last meshed value, so the gear stops instead of jumping.
4. **Written by ref.** Each gear is an inner `<g>` whose element is kept in a ref, inside an outer `<g>` that translates it to its shaft ([L261–276](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/DrivetrainCutaway.tsx#L261-L276)). The renderer sets only the inner group's `transform` attribute, through `setAttr`, which writes only when the string changed ([`format.ts` L6–13](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/shared/format.ts#L6-L13)). `toDeg` rounds to two decimals ([`gearGeometry.ts` L93–96](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/gearGeometry.ts#L93-L96)), so a gear standing still causes no DOM write. Its angle and `rotate(…)` string are still computed every frame, then compared with the current attribute.

React re-renders the cutaway only for discrete changes, such as a new UI snapshot when the gear changes. A new pair rebuilds the tooth paths ([L59–68](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/DrivetrainCutaway.tsx#L59-L68)). The 60 fps rotation never touches React state: it is the live tier of [Dual-Tier State Access](../../GLOSSARY.md#dual-tier-state-access), applied to SVG.

## 3. How the tests pin the mesh

`meshedAngle` is pure TypeScript, so its contract is tested in Node with no DOM ([`gearGeometry.test.ts`](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/__tests__/gearGeometry.test.ts)):

- **Speed.** For every forward pair, turning the driver by 0.37 rad turns the driven gear by `−0.37·R₁/R₂`, and the two pitch-line arcs are equal ([L20–32](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/__tests__/gearGeometry.test.ts#L20-L32)). This checks the ratio term only. Subtracting `meshedAngle(0, …)` cancels the offset, so it would pass without `π − π/N₂`.
- **Phase.** For three contact angles, every forward pair and both EV stages, and five driver angles, the test finds where the contact point falls within one tooth pitch of each gear, with 0 at a tooth centre ([L34–45](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/__tests__/gearGeometry.test.ts#L34-L45)). The two positions must add up to half a pitch: one gear's tooth centre always meets the middle of the other's gap. This is the test that needs the offset.

For first gear at the pose in §0, the driver's position is 0 (its tooth 0 is on the contact point) and the driven gear's is `frac((π − (π − π/38)) / (2π/38)) = frac(0.5) = 0.5`, the middle of a gap. They sum to one half, as the test requires.
