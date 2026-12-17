/**
 * W3-4 (Wave 2 retro W2-2): gentle motion from rest must not be swallowed by the
 * zero-speed dead band. Kills mutant M8 (ZERO_VELOCITY_EPSILON 1e-9 → 1e-3 m/s),
 * which only the fingerprint could not see: no other test starts the car with a
 * small push.
 *
 * Integrator (vehicleDynamics.ts, integrateLongitudinal): v₁ = v₀ + a·dt (explicit
 * Euler), x₁ = x₀ + ½(v₀ + v₁)·dt (trapezoid), so under constant a from rest
 * v(t) = a·t and x(t) = ½·a·t² exactly, up to round-off.
 * The dead band is there to absorb float noise (|v| ≲ 1e-12 m/s), not physics:
 * with ε = 1e-3 any |a| ≤ ε/dt = 0.06 m/s² at 60 Hz would never leave rest.
 */
import { describe, expect, it } from 'vitest';
import { VEHICLE_PARAMS, computeLongitudinalForces, gradePercentToAngleRad, integrateLongitudinal } from '../index';

const DT = 1 / 60;

describe('correctness: creep from rest (dead band absorbs noise, not motion)', () => {
  it('a = 0.03 m/s² from rest for 1 s at 60 Hz gives v = a·t and x = ½·a·t²', () => {
    const a = 0.03; // m/s², half the M8 threshold ε/dt = 0.06 m/s²
    const state = { velocityMps: 0, distanceM: 0 };
    integrateLongitudinal(state, a, DT);
    expect(state.velocityMps).toBeCloseTo(a * DT, 15); // first step: 0.0005 m/s, not 0
    for (let i = 1; i < 60; i += 1) integrateLongitudinal(state, a, DT);
    expect(state.velocityMps).toBeCloseTo(0.03, 12);
    expect(state.distanceM).toBeCloseTo(0.015, 12);
  });

  it('creep is symmetric: a = −0.03 m/s² rolls backwards by the same amount', () => {
    const state = { velocityMps: 0, distanceM: 0 };
    for (let i = 0; i < 60; i += 1) integrateLongitudinal(state, -0.03, DT);
    expect(state.velocityMps).toBeCloseTo(-0.03, 12);
    expect(state.distanceM).toBeCloseTo(-0.015, 12);
  });

  it('round-off-sized speeds are still snapped to exactly 0 (the dead band still works)', () => {
    const state = { velocityMps: 0, distanceM: 0 };
    integrateLongitudinal(state, 1e-12, DT); // v₁ ≈ 1.7e-14 m/s, inside ε = 1e-9
    expect(Object.is(state.velocityMps, 0)).toBe(true);
  });
});

describe('correctness: breakaway on a grade (force model, static vs sliding friction)', () => {
  // At rest the rolling term is static: it cancels the applied force up to
  // μ_r·m·g·cosθ. Just past that limit the car must start to roll downhill.
  // Breakaway grade: tanθ = μ_r = 0.012, i.e. 1.2 %.
  const { gravityMps2: g, rollingResistanceCoefficient: crr } = VEHICLE_PARAMS;

  function rollFromRest(gradePercent: number, seconds: number) {
    const state = { velocityMps: 0, distanceM: 0 };
    for (let i = 0; i < Math.round(seconds / DT); i += 1) {
      const f = computeLongitudinalForces(0, state.velocityMps, gradePercent);
      integrateLongitudinal(state, f.accelerationMps2, DT);
    }
    return state;
  }

  it('below breakaway (1.1 %) the car stays exactly at rest', () => {
    const s = rollFromRest(1.1, 5);
    expect(s.velocityMps).toBe(0);
    expect(s.distanceM).toBe(0);
  });

  it('just past breakaway (1.25 %) the car rolls back at a = g·(μ_r·cosθ − sinθ)', () => {
    const theta = gradePercentToAngleRad(1.25);
    const a = g * (crr * Math.cos(theta) - Math.sin(theta)); // ≈ −0.0049 m/s², per step ≈ −8e-5 m/s
    expect(a).toBeLessThan(0);
    expect(Math.abs(a * DT)).toBeLessThan(1e-3); // the regime M8 would freeze
    const s = rollFromRest(1.25, 1);
    // Aero drag at |v| < 0.005 m/s is below 1e-5 N, far under the tolerance.
    expect(s.velocityMps).toBeCloseTo(a * 1, 8);
    expect(s.distanceM).toBeCloseTo(0.5 * a * 1, 8);
  });
});
