# 0009. Latched direction-change inhibit at speed, on by default

- **Status:** Proposed (accepted on the merge of B2, #41)
- **Date:** 2026-12-14

## Context

The shared gear selector drove both cars directly. R selected at +100 km/h engaged at once: the ICE pushed −3,281 N·m through a clutch slipping at 415.5 kW (after B1), and the EV swapped its phase sequence and plugged the motor at speed (−2,063 N·m). No production car allows either. Research report R3 ([`cf708f6`](https://github.com/gwho/animatable/blob/cf708f6/docs/research/R3-reverse-inhibit-at-speed.md), merged in #53) surveyed how transmissions inhibit reverse and set out options B-0 to B-5, thresholds T-1 to T-4 and two shipping modes: M-1, a default-on fix, or M-2, an opt-in flag with today's behaviour as the default.

Phase 2 policy Q1 says new physics ships as an opt-in model version with a bit-identical default. Q2 says material physics bugs are fixed in their own PR, and Q8 says baselines never block a justified fix.

## Decision

The owner chose **B-2 with M-1** on 2026-12-14.

- **Refuse and latch.** A D or R selection that opposes a car's direction of travel is refused when the car moves faster than its threshold. That car then acts on an *Effective Gear* of N: the ICE clutch is open with zero wheel torque, and the EV inverter is off with its phase sequence kept. The Commanded Gear still shows the driver's choice.
- **Per car, judged at selection.** Each car has its own `isDirectionInhibited` flag, set when a selection is made (also while paused). A speed teleport can set it but never clears it.
- **No automatic engagement.** Falling speed never clears the flag. Only a new selection re-judges it: another gear, or pressing the gear already shown.
- **Thresholds are modelling assumptions** (T-2): ICE 0.5 m/s, EV 8 km/h, both inclusive. The ICE value reflects that the unsynchronised sliding idler needs a nearly stopped output shaft; the only AMT figure found was 2 km/h. The EV value is the only EV figure found, a controller choice rather than a meshing limit. Each rests on a single search excerpt that was not checked against the full source (R3 §9, §11, [UNVERIFIED]); the qualitative finding, that controllers prevent engagement at speed, has several independent sources.
- **Symmetric.** The same rule applies to D selected while reversing.

### Owner decisions on the implementation (2026-12-14)

After reviewing the implementation, the owner accepted two choices that R3's B-2 recommendation left open. Both follow from B-2's rule that the latch ends only on renewed driver intent, never on its own.

1. **Pressing the gear already selected is a deliberate reselection,** provided it is a genuine new user action. B-2 asks for a new selection; R3 read that as leaving R and selecting it again. A fresh press of the shown gear carries the same intent, so it counts. It can only end a latch, never start one: a car that is not latched is already in that gear (for example rolling back in D on a hill), and pressing D again leaves it there. A different gear is judged in full. What does *not* count: an auto-repeated keydown while a key is held (the gear selector sets `ignoreKeyRepeat`, so a held Enter, arrow, Home or End key is one press), a held mouse button (a click fires once, on release), a React re-render, a simulation step, a speed teleport, or any control other than the gear selector.
2. **A latched car stays in N when its direction of travel changes** through gravity, the road grade or any other external force, even once the commanded gear matches the new motion. B-2 forbids engaging the rejected gear automatically; engaging it because the car rolled back would be exactly that.

Reset restarts both cars at rest with clear flags and keeps the controls, as in Phase 1. A kept R is then judged like a selection made at rest, which is permitted, so the result is the same state as selecting R in a fresh store.

### Relation to the opt-in policy (Q1, M-2)

This is a correctness fix, not a new model version, so it is on by default (M-1) rather than behind a flag (M-2). The old behaviour is not a valid model to compare against: it engages a gear no real car would engage, and its numbers (the 415.5 kW slip, plugging at speed) teach something false. Q2 and Q8 cover this case, as they did for B1 and B3. Runs that never select against the direction of travel are bit-identical, so every characterisation baseline is unchanged.

### Departures from R3

- **Fork position.** R3 §12.5 and §13.8 hold the ICE shift fork in the R interlock (`interlockWaiting`). Here the fork returns to neutral and the status reads "REFUSED", because the car's effective gear is N; the interlock wait remains for an *accepted* R while the output shaft still turns.
- **What counts as reselection.** R3 assumed reselecting means leaving R and selecting it again, because `setControls` ignored an unchanged value. Here any selection that names a gear counts, including pressing the gear already shown (`setGearSelector` or `setControls` with `gearSelector`): it is still a deliberate act by the driver, and it avoids a hidden N step.
- **Per-step re-judging.** R3 §12.2 also evaluates in `stepOnce`; this design judges only selections and teleports (see Alternatives).

## Alternatives considered

- **B-1, neutral and auto-engage below the threshold.** Rejected by the owner: auto-engagement in production cars is unverified, and the car could lurch backwards seconds after the request.
- **M-2, opt-in.** Rejected: it would keep an unphysical default in front of learners.
- **B-0 (document only), B-3 (ignore, stay in D), B-4 (grind model), B-5 (regen through the selector).** Rejected in R3 §10: respectively unphysical, confusing, out of scope, and belonging to the brakes slice.
- **Re-judge every step.** Rejected: it would either auto-engage a refused gear or refuse a gear that was engaged legitimately and is then pushed backwards (a hill roll-back in D).

## Consequences

- The UI snapshot gains `ice.isDirectionInhibited` and `ev.isDirectionInhibited` (ADR 0002: discrete state only). Module 4 shows the commanded gear, each car's effective gear and the refusal.
- **Accepted limit (owner decision 2):** a latched car that stops and rolls the other way, for example on a grade, stays in N until the driver reselects, even though the commanded gear now matches the motion. A learner may read this as the simulator ignoring a sensible gear; Module 4's status line keeps saying that a new selection is needed.
- Scenario D at speed now demonstrates the refusal instead of an impossible engagement.
