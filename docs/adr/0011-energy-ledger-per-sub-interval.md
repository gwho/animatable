# 0011. The store keeps an energy ledger per integration sub-interval

- **Status:** Proposed (accepted on the merge of the energy ledger PR)
- **Date:** 2026-12-16

## Context

Slice 10 asks where every joule goes. A prototype built the ledger outside the store, from end-of-step telemetry: work = `forces` × Δx. It closed for the EV to about 1e-9 J but missed up to 857 J per ICE shift step at 30 Hz. After an event split (B3, ADR 0008; B9, ADR 0010) a step holds several sub-intervals with different forces, and `vehicle.forces` describes only the last one. Where a quantity is computed inside a numerical algorithm matters.

Owner decision (S2, 2026-12-16): add the ledger to the store in a separate `feat(physics)` PR before Slice 10, with one authoritative implementation.

## Decision

- **Where.** Every integration sub-interval is booked as it happens. `integrateLongitudinalWithBoundary` reports each sub-interval to an optional `SubIntervalSink` (forces that acted, v₀, the Euler end speed v₁ᵘ, the speed written v₁, length h); `integrateVehicle` books the plain Euler path the same way. The vehicle-dynamics module knows nothing about ledgers.
- **Two boundaries.** The *vehicle* boundary (the body as a point mass) balances: KE = Σ works since reset. The *upstream* boundary reports the driveline loss Σ ΔW_tractive·(1/η − 1) and the clutch heat (the drivetrain's own `clutchEnergyJ`, mirrored, not re-accumulated). Wheel tractive work is the hand-over, so no loss is counted twice.
- **Sign convention.** Every `…WorkJ` is work done on the vehicle. Upstream fields are energy dissipated.
- **Constraints are explicit.** With Δx = ½(v₀ + v₁)h and ΣF = m·a, ΔKE − ΣFΔx = ½m(v₀ + v₁)(v₁ − v₁ᵘ) exactly. The ledger books that closed form as `constraintWorkJ` (zero-speed stop, deadband snap, B3 snap to v_b). Park pawl: −½m·v₀². Teleport (`setVehicleSpeed`): ½m(v² − v₀²) as `externalWorkJ`. No balancing term exists; the residual KE − ΣW is a test output.
- **Interface.** `store.getEnergyLedger()` returns a live, read-only view of two fixed-size ledgers (10 numbers each). No history. Lifetime: store creation or the last `reset()`, which zeroes them. Not part of `getMutableState()`, so the trace fingerprint and every pre-existing state leaf are unchanged.

## Consequences

- Closure is a test of the bookkeeping (discrete conservation), not of accuracy or fidelity. Residuals stay below 4e-7 J over 30 s runs (relative ≤ 6e-13); the tests use 1e-6 J + 1e-12·Σ|W|.
- The driveline-loss formula goes negative when the wheel drives the shaft: a fidelity limit of the constant-efficiency model, reported, not hidden.
- Cost: about 130–160 ns per step (10–23 % of a ~0.7–1.2 µs step), under 600 bytes per store, no growth with run length.

## Alternatives considered

- **Course-only ledger from telemetry (S1).** Cannot close across split steps without duplicating the split logic in the course.
- **Ledger inside `getMutableState()`.** Would move the trace fingerprint for no behavioural change and invite writes.
- **Residual as a field.** A derived value would duplicate the sum; `ledgerResidualJ` computes it on demand.
