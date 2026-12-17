/**
 * B8 (#78, audit F16): wheels roll without slip, so in every step the rolled arc
 * equals the distance travelled:
 *   Δθ_wheel = Δx / r,   Δθ_rotor = G · Δx / r   (G = EV reduction ratio),
 * where Δx is the integrator's own distance increment (trapezoid ½(v₀ + v₁)·dt,
 * piecewise across a B3 torque-cliff split). Before B8 the angles used v₁·dt, so
 * arc and distance drifted apart by ½·(v_end − v_start)·dt: 0.404 m after a 14 s
 * EV launch at 60 Hz, halving with dt (first order).
 *
 * Angles are stored wrapped to [0, 2π), so each step is compared on the circle.
 * Sign convention: positive angle = forward travel (Δx > 0).
 */
import { describe, expect, it } from 'vitest';
import { EV_POLE_PAIRS, EV_REDUCTION_RATIO, TWO_PI, WHEEL_RADIUS_M, createSimulationStore, wrapAngle, type SimulationStore } from '../index';

/** Difference of two angles on the circle, in (−π, π]. */
function circ(d: number): number {
  const w = wrapAngle(d);
  return w > Math.PI ? w - TWO_PI : w;
}

/** Steps the store and asserts the rolling-without-slip identity after every step. */
function expectArcMatchesDistance(store: SimulationStore, steps: number, dt: number): void {
  const s = store.getMutableState();
  for (let i = 0; i < steps; i += 1) {
    const before = { ia: s.ice.wheelAngleRad, ix: s.ice.distanceM, ea: s.ev.wheelAngleRad, ex: s.ev.distanceM, ra: s.ev.rotorAngleRad };
    store.step(dt);
    const iceArc = (s.ice.distanceM - before.ix) / WHEEL_RADIUS_M;
    const evArc = (s.ev.distanceM - before.ex) / WHEEL_RADIUS_M;
    expect(Math.abs(circ(s.ice.wheelAngleRad - before.ia - iceArc))).toBeLessThan(1e-9);
    expect(Math.abs(circ(s.ev.wheelAngleRad - before.ea - evArc))).toBeLessThan(1e-9);
    expect(Math.abs(circ(s.ev.rotorAngleRad - before.ra - EV_REDUCTION_RATIO * evArc))).toBeLessThan(1e-9);
    expect(Math.abs(circ(s.ev.electricalAngleRad - EV_POLE_PAIRS * s.ev.rotorAngleRad))).toBeLessThan(1e-9);
  }
}

describe('correctness: wheel and rotor angles roll without slip (B8)', () => {
  for (const hz of [30, 60, 120]) {
    it(`full-throttle launch for 14 s at ${hz} Hz: every step's arc equals its distance`, () => {
      const store = createSimulationStore();
      store.setThrottle(1);
      expectArcMatchesDistance(store, 14 * hz, 1 / hz);
    });
  }

  it('reverse, a coast on a grade and a stop: the identity holds through sign changes', () => {
    const store = createSimulationStore();
    store.setGearSelector('R');
    store.setThrottle(0.6);
    expectArcMatchesDistance(store, 240, 1 / 60);
    store.setThrottle(0);
    store.setGrade(-4);
    expectArcMatchesDistance(store, 600, 1 / 60);
  });

  it('field weakening off: steps split at the EV torque cliff (B3) still match', () => {
    const store = createSimulationStore({ initialControls: { throttle: 1, fieldWeakening: false } });
    expectArcMatchesDistance(store, 20 * 60, 1 / 60);
    expect(store.getMutableState().ev.isBoundaryHeld).toBe(true); // the cliff was reached and held
  });

  it('constant acceleration from rest (creep past breakaway): θ = a·t² / (2r), exactly', () => {
    // 1.25 % grade, no torque: a = g(μ_r cosθ − sinθ) ≈ −0.0049 m/s², aero < 1e-5 N.
    const store = createSimulationStore({ initialControls: { gradePercent: 1.25 } });
    store.setGearSelector('N');
    const ev = store.getMutableState().ev;
    for (let i = 0; i < 60; i += 1) store.step(1 / 60);
    const a = ev.velocityMps / 1; // after 1 s
    expect(a).toBeLessThan(0);
    const exact = (a * 1 * 1) / (2 * WHEEL_RADIUS_M); // rad, negative = rolling back
    // Tolerance 5e-8 rad on ≈ −0.0077 rad: aero drag (≈ 1e-5 N, so ≈ 6e-9 m/s²) makes a
    // not quite constant; measured difference 1.5e-9 rad. Before B8: ½·|v|·dt/r ≈ 1.3e-4 rad.
    expect(circ(ev.wheelAngleRad - exact)).toBeCloseTo(0, 7);
    expect(ev.distanceM / WHEEL_RADIUS_M).toBeCloseTo(exact, 7);
  });
});
