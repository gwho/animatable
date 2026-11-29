/**
 * Pure geometry & signal helpers for the PMSM cross-section canvas.
 * No React, no DOM — unit-tested.
 *
 * The cross-section is drawn as a 2-pole machine (6 stator teeth, one N/S
 * rotor pair) so the electrical angle equals the drawn mechanical angle and
 * the phasor arrows line up with the parts that create them. Angles use canvas
 * coordinates (y down), so positive angles turn clockwise on screen.
 */
import { EV_MAX_RPM } from '../../../physics';

export type PhaseIndex = 0 | 1 | 2;
export const PHASE_NAMES = ['U', 'V', 'W'] as const;

export interface StatorTooth {
  label: string;
  phase: PhaseIndex;
  /** +1 for the "+" coil side, −1 for the return ("−") side. */
  sign: 1 | -1;
  angleRad: number;
}

const deg = (d: number): number => (d * Math.PI) / 180;

/** Standard 2-pole, 6-slot layout: U+ W− V+ U− W+ V− every 60°. */
export const STATOR_TEETH: readonly StatorTooth[] = [
  { label: 'U+', phase: 0, sign: 1, angleRad: deg(0) },
  { label: 'W−', phase: 2, sign: -1, angleRad: deg(60) },
  { label: 'V+', phase: 1, sign: 1, angleRad: deg(120) },
  { label: 'U−', phase: 0, sign: -1, angleRad: deg(180) },
  { label: 'W+', phase: 2, sign: 1, angleRad: deg(240) },
  { label: 'V−', phase: 1, sign: -1, angleRad: deg(300) },
];

/** Magnetic axis of each phase winding (the direction of its "+" tooth). */
export const PHASE_AXIS_RAD: readonly [number, number, number] = [0, deg(120), deg(240)];

/**
 * Instantaneous phase currents for a stator current vector of magnitude `is`
 * at angle `vectorAngle`: i_x = |Is|·cos(φ − axis_x). Balanced, so they sum to 0.
 */
export function phaseCurrents(is: number, vectorAngle: number): [number, number, number] {
  return [
    is * Math.cos(vectorAngle - PHASE_AXIS_RAD[0]),
    is * Math.cos(vectorAngle - PHASE_AXIS_RAD[1]),
    is * Math.cos(vectorAngle - PHASE_AXIS_RAD[2]),
  ];
}

/** Stator MMF space vector produced by three phase currents (Clarke transform). */
export function statorMmf(currents: readonly [number, number, number]): { x: number; y: number } {
  let x = 0;
  let y = 0;
  currents.forEach((i, k) => {
    x += i * Math.cos(PHASE_AXIS_RAD[k as PhaseIndex]);
    y += i * Math.sin(PHASE_AXIS_RAD[k as PhaseIndex]);
  });
  return { x: (2 / 3) * x, y: (2 / 3) * y };
}

/**
 * Real shaft speeds (up to 300 rev/s) are unreadable on screen, so the drawn
 * rotor turns at a compressed rate: √-scaled, 0 at standstill, 1.6 rev/s at
 * 18,000 rpm. Monotonic, so faster always looks faster.
 */
export const VISUAL_MAX_REV_PER_S = 1.6;
export function visualRevPerSecond(rpm: number): number {
  const f = Math.min(Math.max(Number.isFinite(rpm) ? Math.abs(rpm) : 0, 0), EV_MAX_RPM) / EV_MAX_RPM;
  return VISUAL_MAX_REV_PER_S * Math.sqrt(f);
}

/** Frame-rate independent first-order approach of `current` towards `target`. */
export function easeToward(current: number, target: number, dtS: number, tauS: number): number {
  if (!Number.isFinite(current)) return target;
  if (dtS <= 0) return current;
  const next = current + (target - current) * (1 - Math.exp(-dtS / tauS));
  return Math.abs(next - target) < 0.5 ? target : next;
}

/**
 * One magnetic-dipole field line, r = C·sin²ψ (ψ measured from the magnet
 * axis), clipped to the air-gap annulus [rMin, rMax]. Returns polylines in
 * coordinates relative to the rotor centre, mirrored on both sides of the axis.
 */
export function dipoleFieldLines(
  c: number,
  axisAngle: number,
  rMin: number,
  rMax: number,
  samples = 48,
): { x: number; y: number }[][] {
  const lines: { x: number; y: number }[][] = [];
  for (const side of [1, -1] as const) {
    let current: { x: number; y: number }[] = [];
    for (let k = 1; k < samples; k += 1) {
      const psi = (Math.PI * k) / samples;
      const r = c * Math.sin(psi) ** 2;
      if (r >= rMin && r <= rMax) {
        const a = axisAngle + side * psi;
        current.push({ x: r * Math.cos(a), y: r * Math.sin(a) });
      } else if (current.length > 1) {
        lines.push(current);
        current = [];
      } else {
        current = [];
      }
    }
    if (current.length > 1) lines.push(current);
  }
  return lines;
}
