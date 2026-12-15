/**
 * W3-4 (Wave 2 retro W2-1): behavioural tests for the display angles and the EV
 * phase angles, which only the whole-state fingerprint covered. Kills mutants
 * M12 (phase-sequence sign), M13 (pole pairs dropped), M33 (wheel-angle sign) and
 * M34 (rotor angle without dt).
 *
 * The assertions are written against behaviour, not today's formula, so they hold
 * unchanged when B8 switches the angles to the trapezoid ½(ω₀ + ω₁)·dt:
 *   - a wheel angle moves in the direction of travel;
 *   - one step's angle change lies between ω₀·dt and ω₁·dt (any consistent
 *     one-step rule does), so it scales with dt;
 *   - electrical angle = pole pairs × mechanical angle (mod 2π), an identity;
 *   - positive sequence ABC: φ_B = φ_A − 2π/3, φ_C = φ_A + 2π/3 (IEC convention,
 *     v_k = cos(φ_k)); reverse sequence ACB swaps B and C.
 */
import { describe, expect, it } from 'vitest';
import { EV_POLE_PAIRS, EV_REDUCTION_RATIO, TWO_PI, WHEEL_RADIUS_M, createSimulationStore, wrapAngle } from '../index';

/** Signed angle change in (−π, π], undoing the [0, 2π) wrap. */
function deltaAngle(from: number, to: number): number {
  const d = wrapAngle(to - from);
  return d > Math.PI ? d - TWO_PI : d;
}

/** Difference of two wrapped angles, mod 2π, compared on the circle. */
function expectSameAngle(actual: number, expected: number): void {
  expect(Math.abs(deltaAngle(expected, actual))).toBeLessThan(1e-9);
}

/** The smaller and larger of two numbers, as a typed pair. */
function span(a: number, b: number): readonly [number, number] {
  return a <= b ? [a, b] : [b, a];
}

function coastingStore(speedMps: number) {
  const store = createSimulationStore();
  store.setVehicleSpeed(speedMps); // throttle 0: a slow coast, ω nearly constant
  return store;
}

describe('correctness: wheel angle follows the direction of travel', () => {
  for (const v of [5, -5]) {
    it(`at v = ${v} m/s both cars' wheel angles move with sign(v), by ω·dt per step`, () => {
      const store = coastingStore(v);
      const s = store.getMutableState();
      for (const car of [s.ice, s.ev]) {
        const v0 = car.velocityMps;
        const before = car.wheelAngleRad;
        store.step(1 / 60);
        const d = deltaAngle(before, car.wheelAngleRad);
        expect(Math.sign(d)).toBe(Math.sign(v));
        const [lo, hi] = span(v0 / WHEEL_RADIUS_M / 60, car.velocityMps / WHEEL_RADIUS_M / 60);
        expect(d).toBeGreaterThanOrEqual(lo - 1e-12);
        expect(d).toBeLessThanOrEqual(hi + 1e-12);
        // Reset the store before the next car so both see the same first step.
        store.setVehicleSpeed(v);
      }
    });
  }
});

describe('correctness: EV rotor angle advances by ω·dt', () => {
  it('one step changes the rotor angle by ω_rotor·dt, so halving dt halves the change', () => {
    const rotorChange = (dt: number): number => {
      const store = coastingStore(2); // keeps one step under π rad, so the wrap is unambiguous
      const ev = store.getMutableState().ev;
      const v0 = ev.velocityMps;
      const before = ev.rotorAngleRad;
      store.step(dt);
      const d = deltaAngle(before, ev.rotorAngleRad);
      const omega = (u: number) => (u / WHEEL_RADIUS_M) * EV_REDUCTION_RATIO; // rad/s at the rotor
      const [lo, hi] = span(omega(v0), omega(ev.velocityMps));
      expect(d).toBeGreaterThanOrEqual(lo * dt - 1e-12);
      expect(d).toBeLessThanOrEqual(hi * dt + 1e-12);
      return d;
    };
    // ω ≈ 56.25 rad/s at 2 m/s: 0.94 rad per 1/60 s step, 0.47 per 1/120 s step.
    // Not exactly 2: the coast slows the car slightly, more over the longer step.
    expect(rotorChange(1 / 60) / rotorChange(1 / 120)).toBeCloseTo(2, 2);
  });
});

describe('correctness: electrical angle = pole pairs × mechanical angle', () => {
  it(`holds after every step of a launch (P = ${EV_POLE_PAIRS})`, () => {
    expect(EV_POLE_PAIRS).toBe(4);
    const store = createSimulationStore();
    store.setThrottle(1);
    const ev = store.getMutableState().ev;
    let moved = false;
    for (let i = 0; i < 120; i += 1) {
      store.step();
      expectSameAngle(ev.electricalAngleRad, EV_POLE_PAIRS * ev.rotorAngleRad);
      // Non-trivial: P·θ ≢ θ (mod 2π) unless (P − 1)·θ is a multiple of 2π.
      if (Math.abs(deltaAngle(ev.rotorAngleRad, ev.electricalAngleRad)) > 1e-3) moved = true;
    }
    expect(moved).toBe(true);
  });
});

describe('correctness: three-phase sequence', () => {
  const third = TWO_PI / 3;

  it('driving forward (ABC): phase B lags A by 2π/3 and C leads A by 2π/3', () => {
    const store = createSimulationStore();
    store.setThrottle(1);
    for (let i = 0; i < 30; i += 1) store.step();
    const ev = store.getMutableState().ev;
    expect(ev.phaseSequence).toBe('ABC');
    const [a, b, c] = ev.phaseAnglesRad;
    expectSameAngle(a, ev.electricalAngleRad);
    expectSameAngle(b, a - third);
    expectSameAngle(c, a + third);
  });

  it('in reverse (ACB): B and C swap, so B leads A and C lags A', () => {
    const store = createSimulationStore();
    store.setGearSelector('R');
    store.setThrottle(1);
    for (let i = 0; i < 30; i += 1) store.step();
    const ev = store.getMutableState().ev;
    expect(ev.velocityMps).toBeLessThan(0);
    expect(ev.phaseSequence).toBe('ACB');
    const [a, b, c] = ev.phaseAnglesRad;
    expectSameAngle(b, a + third);
    expectSameAngle(c, a - third);
  });
});
