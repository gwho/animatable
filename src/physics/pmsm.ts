/**
 * PMSM operating point in the rotor (d–q) frame, for the field-weakening
 * explorer. Builds on `getEvElectromagnetics` so every module shares one
 * motor model. Pure TypeScript — no React, no DOM.
 *
 * Convention: the d-axis points along the rotor magnet flux Φr. The current
 * angle γ is measured from +d towards +q, so γ = 90° is pure torque-producing
 * current (Iq only, maximum torque per amp) and γ > 90° means a negative d-axis
 * component (−Id) is opposing, i.e. weakening, the magnet flux.
 */
import { clamp01 } from './math';
import { shaftPowerKw } from './curves';
import {
  EV_BASE_RPM,
  EV_DC_BUS_VOLTAGE_V,
  EV_MAX_ID_A,
  EV_MAX_IQ_A,
  EV_MAX_RPM,
  EV_STALL_TORQUE_NM,
  getEvElectromagnetics,
  type EvElectromagneticState,
} from './powertrains';

/** Largest stator current vector the inverter can produce (A). */
export const PMSM_MAX_CURRENT_A = Math.hypot(EV_MAX_IQ_A, EV_MAX_ID_A);

export type PmsmRegime =
  | 'standstill' // 0 rpm: full Iq, full torque, zero back-EMF
  | 'constant-torque' // 0 … base speed
  | 'field-weakening' // above base, −Id holds back-EMF at the bus voltage
  | 'voltage-limited' // above base without FW: back-EMF ≥ bus, current blocked
  | 'over-speed'; // above the mechanical limit

export interface PmsmOperatingPoint extends EvElectromagneticState {
  rpm: number;
  powerKw: number;
  /** |Is| = √(Id² + Iq²) (A). */
  currentMagnitudeA: number;
  /** γ: stator current angle from the rotor flux (d) axis (rad). π/2 when no current flows. */
  currentAngleRad: number;
  /** Delivered torque as a fraction of the 400 Nm stall torque. */
  torqueFraction: number;
  regime: PmsmRegime;
  /** True when back-EMF has reached the bus and the inverter can no longer drive current. */
  isCurrentBlocked: boolean;
  /** DC bus minus back-EMF (V); negative when the magnets out-voltage the battery. */
  voltageHeadroomV: number;
}

export function getPmsmOperatingPoint(rpm: number, throttle: number, fieldWeakening: boolean): PmsmOperatingPoint {
  const speed = Number.isFinite(rpm) ? Math.abs(rpm) : 0;
  const em = getEvElectromagnetics(speed, clamp01(throttle), fieldWeakening);
  const currentMagnitudeA = Math.hypot(em.idA, em.iqA);
  const currentAngleRad = currentMagnitudeA > 1e-9 ? Math.atan2(em.iqA, em.idA) : Math.PI / 2;

  let regime: PmsmRegime;
  if (speed > EV_MAX_RPM) regime = 'over-speed';
  else if (speed > EV_BASE_RPM) regime = fieldWeakening ? 'field-weakening' : 'voltage-limited';
  else regime = speed === 0 ? 'standstill' : 'constant-torque';

  return {
    ...em,
    rpm: speed,
    powerKw: shaftPowerKw(em.torqueNm, speed),
    currentMagnitudeA,
    currentAngleRad,
    torqueFraction: em.torqueNm / EV_STALL_TORQUE_NM,
    regime,
    isCurrentBlocked: regime === 'voltage-limited',
    voltageHeadroomV: EV_DC_BUS_VOLTAGE_V - em.backEmfV,
  };
}
