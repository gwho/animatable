# Slice 05: Rendering Primitives: SVG Gears vs. HiDPI Canvas

> **Pinned commit:** every code link below points at [`d8e397b`](https://github.com/gwho/animatable/tree/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332) on `master`. The code on `master` may have moved since; the links will not.
>
> **Course map:** [HTML](../index.html#slice-05) · [README](../README.md#slice-05-rendering-primitives-svg-gears-vs-hidpi-canvas) · Previous: [Slice 04](../README.md#slice-04-the-60fps-state-boundary) · Next: [Slice 06](../README.md#slice-06-react-composition-lifecycle-cleanup--scenario-presets)

The workbench draws with two primitives. **SVG** holds a few shapes that keep their identity from frame to frame, such as a gear, a piston or a needle, and moves them by rewriting a few attributes, most often `transform`. **Canvas** repaints many short-lived marks every frame, such as field lines and oscilloscope traces, into a bitmap. This slice starts on the SVG side, with a pair of gears whose teeth must never pass through each other.

**Prerequisites:** [Slice 04](../index.html#slice-04) (the live tier, read inside a `requestAnimationFrame` callback).

**Related:** ADR [0002](../../docs/adr/0002-fixed-timestep-dual-tier-store.md) (why live values bypass React). Glossary: [Dual-Tier State Access](../../GLOSSARY.md#dual-tier-state-access), [Mesh Phase Offset](../../GLOSSARY.md#mesh-phase-offset), [HiDPI Backing Store](../../GLOSSARY.md#hidpi-backing-store).

## Learning objectives

After this slice you can:

1. Derive `meshedAngle`'s ratio term and its `π − π/N₂` offset, and predict where a driven gear is drawn for a given driver angle and tooth counts (§0–§1).
2. Say which existing tests pin a mesh's speed and which pin its phase, and predict which fail when the offset is removed (§3–§4).
3. Trace a gear angle from the module's frame loop to an SVG `transform` written by ref, and explain why React never renders it (§2).
4. Size a canvas backing store for a CSS size and `devicePixelRatio`, and say when the drawing transform must be set again and why (§5).
5. Choose SVG or canvas for a moving visual, and justify the choice with a row of the §6 table.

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

## 4. Chaining meshes: the reverse idler

Module 4's gearbox has four gears, all from one pure model ([`reverseModel.ts` L5–17](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/reverse/reverseModel.ts#L5-L17)). A 16-tooth input gear turns clockwise. The output shaft carries a 24-tooth forward ring and a 12-tooth reverse ring. A 20-tooth idler slides in to reverse ([L23–36](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/reverse/reverseModel.ts#L23-L36)).

**The forward ring is always in mesh.** Its centre is straight to the right of the input gear, at the pair's pitch distance, so its contact angle is 0. Every step derives its angle from the input angle, whether or not the dog collar locks it to the shaft ([L179–180](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/reverse/reverseModel.ts#L179-L180)):

```ts
s.forwardRingAngle = meshedAngle(s.inputAngle, TEETH.input, TEETH.forward, 0);
```

This is the same call as the Module 2 cutaway's, with a different pair.

**Reverse chains two meshes.** The idler sits below and between the two shafts, so its contacts are not on a horizontal line. Measured clockwise from +x (y points down), the input-to-idler contact is at about 49.46° and the idler-to-reverse-ring contact at about −58.75° ([L51–52](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/reverse/reverseModel.ts#L51-L52)). While engaged, the idler's angle is derived from the input's, and the reverse ring's from the idler's, each with its own contact angle ([L219–222](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/reverse/reverseModel.ts#L219-L222), [L233–236](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/reverse/reverseModel.ts#L233-L236)). Each mesh flips the direction: input clockwise, idler counter-clockwise, reverse ring clockwise.

**The drop-in needs a phase snap.** Before it slides in, the idler has an angle of its own, and the output shaft has coasted to a stop at some angle. Neither need be a meshing angle. `meshedAngle` gives one valid angle, but adding any whole number of tooth pitches, `2π/N`, gives another: the gear looks the same, and the test's phase sum changes by a whole number, so its fractional part stays at one half. At the moment of engagement the model picks the valid angle nearest each gear's current angle and stores the difference as a fixed offset ([L209–214](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/reverse/reverseModel.ts#L209-L214)):

```ts
const idlerMesh = meshedAngle(s.inputAngle, TEETH.input, TEETH.idler, CONTACT_IN_IDLER);
s.idlerPhaseOffset = alignToNearest(idlerMesh, s.idlerAngle, (2 * Math.PI) / TEETH.idler) - idlerMesh;
```

`alignToNearest` shifts its target by whole periods to land as close as possible to the current angle ([L166–169](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/reverse/reverseModel.ts#L166-L169)), so neither gear jumps by more than half a tooth. The reverse ring is snapped the same way, against the already-aligned idler ([L213–215](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/reverse/reverseModel.ts#L213-L215)). From then on, the stored offsets are added on every step (L221 and L235). The SVG draws these model angles as they are, with the same `rotate(…)` writes by ref as Module 2 ([`IdlerGearTrain.tsx` L80–85](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/reverse/IdlerGearTrain.tsx#L80-L85)).

Here is that moment in the default model, with R selected from the start and 60 steps per second:

| | Idler (20 teeth, pitch 18°) | Reverse ring (12 teeth, pitch 30°) |
| --- | --- | --- |
| Angle just before engagement | 0.000° (it never turned) | 120.799° (coasted to a stop) |
| `meshedAngle` result | −39.975° | 14.954° |
| Stored offset | +36° (2 pitches) | +120° (4 pitches) |
| Angle drawn after engagement | −3.975° | 134.954° |
| Visible snap | 3.975°, under half a pitch (9°) | 14.155°, under half a pitch (15°) |

The fork reaches neutral after 0.4 s. The interlock holds it there until the output shaft stops ([L187–191](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/reverse/reverseModel.ts#L187-L191)), which takes until about 1.683 s, and the idler engages on step 125, at about 2.083 s.

The model's test steps through reverse and checks both contacts with the same half-pitch phase sum as §3, at 20 sample times ([`reverseModel.test.ts` L95–109](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/reverse/__tests__/reverseModel.test.ts#L95-L109)). The snap cannot hide a wrong formula: it moves a gear by whole pitches only. Without the `π/N₂` term every mesh is off by half a pitch, and this test fails along with the three phase cases in §3.

## 5. The canvas side: a HiDPI backing store

The motor cross-section in Module 3 and the oscilloscope in Module 4 are canvases. Every frame they wipe and repaint everything ([`MotorCrossSection.tsx` L85–87](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/magneticField/MotorCrossSection.tsx#L85-L87)): field lines, current vectors and three scrolling traces, marks that have no identity from one frame to the next. A canvas is a bitmap with two sizes: the **CSS size** it takes up on the page, and the **backing store**, its `width` and `height` in actual pixels. The browser stretches the backing store over the CSS box. On a display with `devicePixelRatio` 2, one CSS pixel covers 2 × 2 device pixels.

Predict before reading on. The motor canvas is 560 CSS pixels wide on a display with `devicePixelRatio` 2, and draws an arc with `ctx.lineWidth = 1.5`.

1. How many pixels wide is its backing store?
2. How many device pixels wide is that outline on screen?
3. If the backing store were left at 560 × 560, what would you see?

### The fit, step by step

`MotorCrossSection` does all of it in one `fit` function inside an effect ([`MotorCrossSection.tsx` L253–296](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/magneticField/MotorCrossSection.tsx#L253-L296)):

1. **Measure.** The CSS size is the wrapper's width, floored, and at least 200. The ratio is `window.devicePixelRatio`, or 1 if the browser reports none ([L270–272](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/magneticField/MotorCrossSection.tsx#L270-L272)).
2. **Skip if nothing changed** ([L273](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/magneticField/MotorCrossSection.tsx#L273)).
3. **Set both sizes.** The style sets the CSS size. The `width` and `height` attributes set the backing store to the CSS size × the ratio, rounded ([L275–278](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/magneticField/MotorCrossSection.tsx#L275-L278)). For the question above that is 1120 × 1120.
4. **Normalise the transform** ([L279](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/magneticField/MotorCrossSection.tsx#L279)): `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)`. Drawing code then works in CSS pixels: `drawMotor` gets the CSS size, and a 1.5 px line comes out 3 device pixels wide. Two details matter here, and both were checked in Chromium.
   - Assigning `canvas.width` resets the whole context, transform and `lineWidth` included, even when the value is unchanged. So the transform must be set *after* the resize, every time.
   - `setTransform` replaces the matrix; `ctx.scale(dpr, dpr)` multiplies it. Calling `setTransform(2, …)` twice leaves a scale of 2. Calling `scale(2, 2)` twice without a resize in between leaves 4, and a third call 8.
5. **Redraw the last frame** ([L280](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/magneticField/MotorCrossSection.tsx#L280)), because a resize also clears the bitmap.

Without the fit, the backing store would stay at 560 × 560. The browser would stretch each canvas pixel over 2 × 2 device pixels. The 1.5 px arc would be rasterised 1.5 pixels wide at the lower resolution, then upscaled: still about 3 device pixels wide, but soft at the edges, and so would every label.

### When the fit runs, and when it stops

- **On mount**, once ([L282](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/magneticField/MotorCrossSection.tsx#L282)).
- **On resize**: a `ResizeObserver` watches the wrapper ([L283–284](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/magneticField/MotorCrossSection.tsx#L283-L284)).
- **On a ratio change**, checked on every frame before drawing ([L286–291](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/magneticField/MotorCrossSection.tsx#L286-L291)). Moving the window to a monitor with another ratio changes `devicePixelRatio`, and the comment notes that this is why it is re-checked. The check costs one property read and one comparison per frame.
- **Frames are pushed by the module.** The canvas has no loop of its own. Module 3's single `useAnimationFrame` loop calls `drawRef.current` each frame while the module is active ([`MagneticFieldExplorer.tsx` L81–104](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/MagneticFieldExplorer.tsx#L81-L104)).
- **Cleanup** disconnects the observer and clears `drawRef`, so the module's loop stops drawing into a canvas that has gone ([L292–295](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/magneticField/MotorCrossSection.tsx#L292-L295)).

### The same fit in the oscilloscope

`InverterScope` repeats the logic with a fixed height of 210 CSS pixels and a minimum width of 240 ([`InverterScope.tsx` L110–124](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/reverse/InverterScope.tsx#L110-L124)). It re-checks the ratio at the top of every pushed frame ([L179–180](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/reverse/InverterScope.tsx#L179-L180)), and its cleanup also disconnects the observer and clears its ref ([L199–202](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/reverse/InverterScope.tsx#L199-L202)). Its `fit` does not redraw, because every frame clears and repaints the whole scope anyway ([L131–133](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/reverse/InverterScope.tsx#L131-L133)).

The two 12-line `fit` functions differ only in the height rule, the minimum width and the redraw. The lab extracts them into one tested helper.

So the answers: **1120 pixels**; **3 device pixels**, drawn at full resolution; and with a 560 × 560 store, **the whole picture upscaled 2×**, with soft lines and blurry text.

## 6. Why Not the Obvious Way?

| Obvious approach | What goes wrong here | What the codebase does instead | Where (file:lines) |
| --- | --- | --- | --- |
| Spin each gear with a CSS `@keyframes` rotation, its duration set from the shaft speed | A CSS animation runs on the page's clock with a fixed duration, not on simulation time. The input shaft's speed changes continuously, and changing `animation-duration` re-maps the animation's progress, so the gear jumps. Measured example: in headless Chromium, halving the duration of a 4 s spin after about 1 s moved it from 88.5° to 180°. Two separate animations cannot stay locked tooth to tooth, and pausing or resetting the simulation would not reach them. | Integrate one display angle from simulation time, and set each gear's `rotate(…)` from it on every frame. | [`displayKinematics.ts` L38–51](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/displayKinematics.ts#L38-L51), [`DrivetrainCutaway.tsx` L130–134](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/DrivetrainCutaway.tsx#L130-L134) |
| Integrate the driven gear's angle too, at `ω₂ = −ω₁·N₁/N₂` | Two integrated angles accumulate rounding error independently, so the mesh drifts out of phase over a long run, and any speed change applied to one and not the other breaks it at once. Nothing would pull the teeth back into their gaps. | Integrate only the driver. Derive every meshed angle from it with `meshedAngle`, whose offset puts a gap at the contact point exactly. | [`displayKinematics.ts` L5–7](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/displayKinematics.ts#L5-L7), [`gearGeometry.ts` L62–72](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/gearGeometry.ts#L62-L72) |
| Keep the gear angles in React state and call `setState` in the frame loop | React re-renders and reconciles the whole cutaway, four cylinders and all, on every animation frame: 60 times a second, assuming a 60 Hz display and a gear that turns every frame. Each of those renders exists to change one attribute. It also breaks the rule that 60 fps values never enter React state. | Renderers registered with the module's single loop write attributes on refs. `setAttr` skips the write when the string is unchanged. React renders only on discrete changes. | [`frameContext.ts` L5–22](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/frameContext.ts#L5-L22), [`format.ts` L11–13](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/shared/format.ts#L11-L13) |
| Draw the field lines in SVG, or the gears on a canvas | The field lines change every frame. At full flux there are 5 families, clipped to the air gap into 14 polylines of up to 21 points each, all recomputed from the rotor angle. As the field weakens, whole families disappear. In SVG that means rewriting every path's `d` string, and adding or removing `<path>` elements, every frame. A gear is the opposite: one fixed path that only turns. On a canvas it would be re-stroked every frame, and it would lose the persistent element a ref can rotate. | SVG for the few long-lived shapes that move by one `transform`. Canvas for marks that are recomputed and repainted every frame. | [`DrivetrainCutaway.tsx` L261–276](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/DrivetrainCutaway.tsx#L261-L276), [`MotorCrossSection.tsx` L182–195](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/magneticField/MotorCrossSection.tsx#L182-L195), [`motorView.ts` L80–111](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/magneticField/motorView.ts#L80-L111) |
| Leave the canvas at its CSS size | The backing store has one pixel per CSS pixel. On a display with `devicePixelRatio` 2, the browser upscales it 2×, so field lines, vectors and labels look soft. | Size the backing store to the CSS size × the ratio, then normalise the transform so drawing code still works in CSS pixels. | [`MotorCrossSection.tsx` L270–281](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/magneticField/MotorCrossSection.tsx#L270-L281), [`InverterScope.tsx` L110–121](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/reverse/InverterScope.tsx#L110-L121) |
| Call `ctx.scale(dpr, dpr)` once on mount | The next resize assigns `canvas.width`, which resets the transform to the identity. At ratio 2, the motor is then drawn at half size in the top-left quarter. Scaling again on every resize, without a reset, would compound instead. | Call `setTransform(dpr, 0, 0, dpr, 0, 0)` inside `fit`, after every resize. It replaces the matrix, so it is right however many times it runs. | [`MotorCrossSection.tsx` L277–279](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/magneticField/MotorCrossSection.tsx#L277-L279), [`InverterScope.tsx` L118–120](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/reverse/InverterScope.tsx#L118-L120) |

## Check yourself

Write down a prediction for each before opening the answers.

1. **Gear meshing.** You delete only `- Math.PI / drivenTeeth` from `meshedAngle`, leaving `+ Math.PI`. Does the driven gear still turn at `−ω₁·N₁/N₂`? Where does the contact point now fall on the driven gear: on a tooth, in a gap, or somewhere between?
2. **Field lines.** The motor's net flux ratio is 0.3. How many field-line families does the canvas request? Can you tell from that number alone how many polylines it strokes?
3. **HiDPI canvas.** A 300 × 150 CSS-pixel canvas is fitted at `devicePixelRatio` 2. What are its `width` and `height`? A later resize assigns `canvas.width`: what happens to the drawing transform, and what must `fit` do about it?

<details>
<summary>Answers</summary>

1. **The speed is unchanged; the alignment is wrong at every angle.** The deleted term is a constant, so the ratio term `-(driverAngle - contactAngle) * (driverTeeth / drivenTeeth)` still sets the speed ([`gearGeometry.ts` L70–72](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/gearGeometry.ts#L70-L72)), and the speed test still passes, because it subtracts `meshedAngle(0, …)` and cancels any constant ([`gearGeometry.test.ts` L26–28](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/__tests__/gearGeometry.test.ts#L26-L28)). The driven angle is now `π/N₂` larger, a constant half-pitch phase error. The contact point is not always at a tooth centre, but whenever a driver tooth centre reaches it, a driven tooth centre is there too instead of a gap: tooth on tooth, and at every angle, because the error never changes. The phase test's sum becomes 0 instead of one half ([L39–42](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/drivetrain/__tests__/gearGeometry.test.ts#L39-L42)). Running the suite at `d8e397b` with that term removed fails exactly 4 tests: the 3 phase cases and the idler-contact test.
2. **2 families; no, the count alone does not give the polylines.** `lineCount = max(1, round(5 × 0.3 + 0.49)) = round(1.99) = 2` ([`MotorCrossSection.tsx` L187](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/magneticField/MotorCrossSection.tsx#L187)), so the canvas uses the first two constants, 0.52 and 0.62 ([L28](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/magneticField/MotorCrossSection.tsx#L28)). Each family becomes a varying number of polylines. For each side of the magnet axis, `dipoleFieldLines` walks `r = C·sin²ψ` and keeps only the points inside the air gap, between the rotor (0.45) and the yoke (0.8). It starts a new polyline every time the curve leaves that band, and drops any run of one point ([`motorView.ts` L93–108](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/magneticField/motorView.ts#L93-L108)). A family with `C` below 0.8 rises to `C` and falls back inside the band, giving one polyline per side, 2 per family. A family with `C` above 0.8 leaves the band at the top and comes back, giving 2 per side, 4 per family. One with `C` below 0.45 would give none. With this file's constants and radii, 0.3 gives 4 polylines, of up to 11 and 17 points. The number 2 alone does not tell you that: you also need the two `C` values and the air-gap radii. If the yoke radius were 0.6 instead of 0.8, the same 2 families would give 2 + 4 = 6 polylines.
3. **600 × 300, and the transform is reset to the identity.** A fit like the two in §5 sets the CSS size with the style (300 px × 150 px) and the backing store to `Math.round(300 × 2)` × `Math.round(150 × 2)` = 600 × 300. That is the oscilloscope's pattern, with a fixed CSS height ([`InverterScope.tsx` L116–119](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/reverse/InverterScope.tsx#L116-L119)); the motor's square fit does the same ([`MotorCrossSection.tsx` L275–278](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/magneticField/MotorCrossSection.tsx#L275-L278)). Assigning `canvas.width` resets the whole context, transform and `lineWidth` included, even when the value is the same, and also clears the bitmap. So `fit` must call `setTransform(2, 0, 0, 2, 0, 0)` after the assignment ([`MotorCrossSection.tsx` L279](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/magneticField/MotorCrossSection.tsx#L279)), and something must repaint the cleared bitmap: the motor's `fit` redraws its last frame ([L280](https://github.com/gwho/animatable/blob/d8e397b5eb965c641c0c4dfafdf9f7c31a77c332/src/components/modules/magneticField/MotorCrossSection.tsx#L280)), while the scope relies on its next pushed frame, which repaints everything. Without it, drawing in CSS coordinates would fill only the top-left 300 × 150 pixels of the 600 × 300 store, a quarter of the canvas.

</details>
