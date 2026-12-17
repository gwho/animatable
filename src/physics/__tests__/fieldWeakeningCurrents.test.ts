/**
 * W3-4 (Wave 2 retro W2-1): the q-axis current under field weakening, which only
 * the whole-state fingerprint covered. Kills mutant M27 (i_q ignores the flux ratio).
 *
 * Model identity (powertrains.ts, getEvElectromagneticsAtTorque), not a claim about
 * real machines: torque ∝ net flux × q-axis current, so
 *   τ = τ_stall · (i_q / I_q,max) · λ,   λ = net flux ratio = n_base / n above base.
 * With constant power above base speed (τ = τ_stall · n_base / n at full throttle)
 * this gives i_q = I_q,max at every speed: the model weakens flux, not current.
 * This is the idealised v1 motor (D2, #47); Motor v2 is deferred to Slice 21.
 */
import { describe, expect, it } from 'vitest';
import { EV_BASE_RPM, EV_MAX_IQ_A, EV_STALL_TORQUE_NM, getEvElectromagnetics, getEvElectromagneticsAtTorque } from '../index';

describe('correctness: q-axis current under field weakening (model identity)', () => {
  it('hand example: 9,000 rpm, full throttle → τ = 200 Nm, λ = 0.5, i_q = 600 A', () => {
    const em = getEvElectromagnetics(9_000, 1, true);
    expect(em.isFieldWeakeningActive).toBe(true);
    expect(em.torqueNm).toBeCloseTo(200, 9); // 400 Nm · 4,500 / 9,000
    expect(em.netFluxRatio).toBeCloseTo(0.5, 12);
    expect(em.iqA).toBeCloseTo(600, 9); // (200 / 400) / 0.5 · 600, not 300
  });

  for (const rpm of [3_000, 4_500, 6_000, 9_000, 13_500, 18_000]) {
    it(`full throttle at ${rpm} rpm draws exactly I_q,max = ${EV_MAX_IQ_A} A`, () => {
      expect(getEvElectromagnetics(rpm, 1, true).iqA).toBeCloseTo(EV_MAX_IQ_A, 9);
    });
  }

  it('the operating point reconstructs its torque: τ = τ_stall · (i_q / I_q,max) · λ', () => {
    for (const rpm of [6_000, 9_000, 15_000]) {
      for (const torque of [25, 80, 150]) {
        const em = getEvElectromagneticsAtTorque(rpm, torque, true);
        expect(em.netFluxRatio).toBeCloseTo(EV_BASE_RPM / rpm, 12);
        expect(EV_STALL_TORQUE_NM * (em.iqA / EV_MAX_IQ_A) * em.netFluxRatio).toBeCloseTo(torque, 9);
      }
    }
  });
});
