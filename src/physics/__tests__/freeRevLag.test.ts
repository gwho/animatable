import { describe, expect, it } from 'vitest';
import {
  createIceDrivetrainState,
  stepIceDrivetrain,
  ICE_FREE_REV_MAX_RPM,
  ICE_FREE_REV_TAU_S,
} from '../drivetrain';
import type { IceDrivetrainState } from '../types';
import { ICE_IDLE_RPM } from '../powertrains';

/**
 * B10: in Neutral the engine speed n follows its target u through a first-order lag,
 *   τ·dn/dt = u − n,  τ = ICE_FREE_REV_TAU_S (s), n and u in rpm.
 * For u held constant over a step the exact update is
 *   n₁ = n₀ + α·(u − n₀),  α = 1 − e^(−dt/τ),
 * so after any number of steps n(t) = u − (u − n(0))·e^(−t/τ), whatever dt is.
 * Tolerance 1e-9 rpm: the recursion and the closed form differ only by rounding,
 * about one ulp of 6,000 rpm (9e-13) per step, over at most 54 steps here.
 */
const TOL_RPM = 1e-9;
/** Tolerance on the covered fraction (n − idle)/(max − idle), dimensionless (≈ 5e-9 rpm). */
const TOL_FRACTION = 1e-12;
const SPAN_RPM = ICE_FREE_REV_MAX_RPM - ICE_IDLE_RPM;

function neutralStep(s: IceDrivetrainState, throttle: number, dt: number): void {
  stepIceDrivetrain(s, {
    velocityMps: 0,
    throttle,
    gearMode: 'auto',
    clutchMode: 'auto-slip',
    gearSelector: 'N',
    dt,
  });
}

/** Analytic response of the lag from n0 towards u after t seconds. */
function exact(n0: number, u: number, t: number): number {
  return u - (u - n0) * Math.exp(-t / ICE_FREE_REV_TAU_S);
}

describe('free-rev engine lag is the exact first-order response (B10)', () => {
  it.each([30, 45, 60, 120])('full throttle from idle matches n(t) at every step at %i Hz', (hz) => {
    const dt = 1 / hz;
    const s = createIceDrivetrainState();
    for (let k = 1; k <= Math.round(0.6 * hz); k++) {
      neutralStep(s, 1, dt);
      expect(Math.abs(s.engineRpm - exact(ICE_IDLE_RPM, ICE_FREE_REV_MAX_RPM, k * dt))).toBeLessThan(TOL_RPM);
    }
  });

  it('after 1τ the engine has covered 1 − e⁻¹ of the span at 60 and 120 Hz, and 1 − e⁻² after 2τ at 30 Hz', () => {
    for (const hz of [30, 60, 120]) {
      const s = createIceDrivetrainState();
      // 1τ = 0.15 s is 4.5 steps at 30 Hz, so check 2τ (9 steps) there; the
      // per-step test above covers every 30 Hz step against the closed form.
      const t = hz === 30 ? 2 * ICE_FREE_REV_TAU_S : ICE_FREE_REV_TAU_S;
      const steps = Math.round(t * hz);
      for (let k = 0; k < steps; k++) neutralStep(s, 1, 1 / hz);
      const fraction = (s.engineRpm - ICE_IDLE_RPM) / SPAN_RPM;
      expect(Math.abs(fraction - (1 - Math.exp(-t / ICE_FREE_REV_TAU_S)))).toBeLessThan(TOL_FRACTION);
    }
  });

  it('one step of dt = τ moves 1 − e⁻¹ of the way, not all of it', () => {
    const s = createIceDrivetrainState();
    neutralStep(s, 1, ICE_FREE_REV_TAU_S);
    expect(Math.abs(s.engineRpm - (ICE_IDLE_RPM + SPAN_RPM * (1 - Math.exp(-1))))).toBeLessThan(TOL_RPM);
    expect(s.engineRpm).toBeLessThan(ICE_FREE_REV_MAX_RPM);
  });

  it('a step far longer than τ approaches the target without reaching or passing it', () => {
    const s = createIceDrivetrainState();
    neutralStep(s, 1, 1); // dt = 6.7 τ
    expect(Math.abs(s.engineRpm - exact(ICE_IDLE_RPM, ICE_FREE_REV_MAX_RPM, 1))).toBeLessThan(TOL_RPM);
    expect(s.engineRpm).toBeLessThan(ICE_FREE_REV_MAX_RPM);
  });

  it('two steps of dt equal one step of 2·dt (the response does not depend on the step size)', () => {
    for (const dt of [1 / 120, 1 / 45, 0.1]) {
      const a = createIceDrivetrainState();
      neutralStep(a, 1, dt);
      neutralStep(a, 1, dt);
      const b = createIceDrivetrainState();
      neutralStep(b, 1, 2 * dt);
      expect(Math.abs(a.engineRpm - b.engineRpm)).toBeLessThan(TOL_RPM);
    }
  });

  it('closing the throttle decays back towards idle with the same exact response (target below the current speed, u − n < 0)', () => {
    const s = createIceDrivetrainState();
    s.engineRpm = ICE_FREE_REV_MAX_RPM;
    const dt = 1 / 60;
    for (let k = 1; k <= 30; k++) {
      neutralStep(s, 0, dt);
      expect(Math.abs(s.engineRpm - exact(ICE_FREE_REV_MAX_RPM, ICE_IDLE_RPM, k * dt))).toBeLessThan(TOL_RPM);
      expect(s.engineRpm).toBeGreaterThan(ICE_IDLE_RPM);
    }
  });

  it('dt = 0, a negative dt and a non-finite dt leave the engine speed unchanged', () => {
    // stepIceDrivetrain clamps dt to ≥ 0 (NaN → 0), so α = 0 and never negative.
    for (const dt of [0, -1 / 60, Number.NaN]) {
      const s = createIceDrivetrainState();
      neutralStep(s, 1, dt);
      expect(s.engineRpm).toBe(ICE_IDLE_RPM);
    }
  });

  it('every positive step moves strictly towards the target and never reaches it (0 < α < 1)', () => {
    for (const dt of [1e-6, 1 / 60, ICE_FREE_REV_TAU_S, 2]) {
      const s = createIceDrivetrainState();
      neutralStep(s, 1, dt);
      const alpha = (s.engineRpm - ICE_IDLE_RPM) / SPAN_RPM;
      expect(alpha).toBeGreaterThan(0);
      expect(alpha).toBeLessThan(1);
    }
  });
});
