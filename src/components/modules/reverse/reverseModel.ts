/**
 * Kinematic model for Module 4 — mechanical reverse idler vs. electronic
 * phase inversion. Pure TypeScript (no React, no DOM) so it is unit-tested.
 *
 * ICE gear train (how a real manual gearbox avoids a three-gear lock-up):
 *  - The engine input gear is wide and always turns clockwise.
 *  - The output shaft carries a constant-mesh FORWARD ring that is always in
 *    mesh with the input (so it always spins CCW, freewheeling on a bearing)
 *    and a smaller REVERSE ring fixed to the shaft that does NOT touch the
 *    input — there is a gap the idler has to bridge.
 *  - D: a synchronised dog collar locks the forward ring to the shaft → CCW.
 *  - N: nothing locks the shaft; it coasts to 0 rpm.
 *  - R: the shift fork slides the idler into the gap (400 ms). Input (CW) →
 *    idler (CCW) → reverse ring (CW). Reverse has no synchroniser, so the
 *    fork is interlocked until the output shaft has stopped.
 *
 * Angles are in SVG coordinates (y down): positive = clockwise on screen.
 */
import { meshedAngle } from '../drivetrain/gearGeometry';

export type DriveCommand = 'D' | 'N' | 'R';

// --- Gear train geometry (px in the SVG) ------------------------------------
export const GEAR_MODULE = 7;
export const TEETH = { input: 16, forward: 24, reverse: 12, idler: 20 } as const;
const pitchR = (n: number): number => (GEAR_MODULE * n) / 2;
export const RADII = {
  input: pitchR(TEETH.input),
  forward: pitchR(TEETH.forward),
  reverse: pitchR(TEETH.reverse),
  idler: pitchR(TEETH.idler),
} as const;

export const INPUT_CENTER = { x: 150, y: 170 } as const;
/** Output shaft sits at the forward-pair centre distance (constant mesh). */
export const OUTPUT_CENTER = { x: INPUT_CENTER.x + RADII.input + RADII.forward, y: INPUT_CENTER.y } as const;

/** Idler centre when fully engaged: at pitch distance from both input and reverse ring. */
export const IDLER_ENGAGED = (() => {
  const c = OUTPUT_CENTER.x - INPUT_CENTER.x;
  const d1 = RADII.input + RADII.idler;
  const d2 = RADII.idler + RADII.reverse;
  const x = (d1 * d1 - d2 * d2 + c * c) / (2 * c);
  const y = Math.sqrt(d1 * d1 - x * x);
  return { x: INPUT_CENTER.x + x, y: INPUT_CENTER.y + y };
})();
/** Retracted (neutral) idler position: slid straight down out of mesh. */
export const IDLER_TRAVEL = 70;
export const IDLER_RETRACTED = { x: IDLER_ENGAGED.x, y: IDLER_ENGAGED.y + IDLER_TRAVEL } as const;

const CONTACT_IN_IDLER = Math.atan2(IDLER_ENGAGED.y - INPUT_CENTER.y, IDLER_ENGAGED.x - INPUT_CENTER.x);
const CONTACT_IDLER_OUT = Math.atan2(OUTPUT_CENTER.y - IDLER_ENGAGED.y, OUTPUT_CENTER.x - IDLER_ENGAGED.x);

// --- Timing / dynamics ---------------------------------------------------------
/** Input shaft visual speed (rad/s, CW). */
export const INPUT_OMEGA = 2 * Math.PI * 0.5;
export const FORWARD_RING_OMEGA = -INPUT_OMEGA * (TEETH.input / TEETH.forward);
export const REVERSE_OUTPUT_OMEGA = INPUT_OMEGA * (TEETH.input / TEETH.reverse);
/** Fork travel D↔N or N↔R takes 400 ms. */
export const FORK_SEGMENT_S = 0.4;
const FORK_SPEED = 1 / FORK_SEGMENT_S;
const ENGAGE_THRESHOLD = 0.999;
/** Output shaft free-coast time constant (s). */
export const COAST_TAU_S = 0.45;
/** Below this the output shaft counts as stopped (rad/s). */
export const STOP_EPS = 0.05;
/** Fork position where the forward synchro cone first touches. */
const SYNCHRO_CONTACT = -0.85;
/** Forward synchroniser speed-matching time constant (s). */
const SYNCHRO_TAU_S = 0.12;

// EV
export const EV_OMEGA = 2 * Math.PI * 0.6;
/** Rotor speed slew: full speed to standstill in 1 s (at 1× time scale). */
export const EV_SLEW = EV_OMEGA / 1.0;
const EV_AMPLITUDE_TAU_S = 0.15;
const EV_ANGLE_TAU_S = 0.1;
/** Stator axes of phases A, B, C (rad, clockwise on screen). */
export const PHASE_AXES: readonly [number, number, number] = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];

export type PhaseSequence = 'ABC' | 'ACB' | 'none';

export interface IceTrainState {
  /** −1 = D (collar locked), 0 = N, +1 = R (idler meshed). */
  forkPos: number;
  inputAngle: number;
  forwardRingAngle: number;
  idlerAngle: number;
  idlerOmega: number;
  outputAngle: number;
  outputOmega: number;
  collarLocked: boolean;
  idlerEngaged: boolean;
  /** True while R is requested but the fork is held by the interlock. */
  interlockWaiting: boolean;
  /**
   * True while the physics refuses the selected direction at speed (B2): the
   * fork returns to neutral and stays there until a new selection.
   */
  directionInhibited: boolean;
  /** True while the forward synchroniser is matching speeds before locking. */
  synchronizing: boolean;
  /** Phase offsets fixed at the moment of engagement (whole tooth pitches / lock offset). */
  collarOffset: number;
  idlerPhaseOffset: number;
  outputPhaseOffset: number;
}

export interface EvDriveState {
  rotorAngle: number;
  rotorOmega: number;
  /** Phase-voltage amplitude, 0–1. */
  amplitude: number;
  /** Stator field lead over the rotor d-axis (rad); ±π/2 while driving. */
  fieldLead: number;
  fieldAngle: number;
  /** Firmware-commanded phase order. */
  commandedSequence: PhaseSequence;
  /** True while the physics refuses the selected direction at speed (B2): inverter off. */
  directionInhibited: boolean;
  /** Order the waveforms actually sweep in (from the field's rotation direction). */
  observedSequence: PhaseSequence;
  phaseVoltages: [number, number, number];
}

export interface ReverseModelState {
  timeS: number;
  ice: IceTrainState;
  ev: EvDriveState;
}

function updatePhaseVoltages(e: EvDriveState): void {
  for (let k = 0; k < 3; k += 1) {
    e.phaseVoltages[k] = e.amplitude * Math.cos(e.fieldAngle - PHASE_AXES[k as 0 | 1 | 2]);
  }
}

export function createReverseModel(): ReverseModelState {
  const model: ReverseModelState = {
    timeS: 0,
    ice: {
      forkPos: -1,
      inputAngle: 0,
      forwardRingAngle: meshedAngle(0, TEETH.input, TEETH.forward, 0),
      idlerAngle: 0,
      idlerOmega: 0,
      outputAngle: meshedAngle(0, TEETH.input, TEETH.forward, 0),
      outputOmega: FORWARD_RING_OMEGA,
      collarLocked: true,
      idlerEngaged: false,
      interlockWaiting: false,
      directionInhibited: false,
      synchronizing: false,
      collarOffset: 0,
      idlerPhaseOffset: 0,
      outputPhaseOffset: 0,
    },
    ev: {
      rotorAngle: -Math.PI / 2,
      rotorOmega: EV_OMEGA,
      amplitude: 1,
      fieldLead: Math.PI / 2,
      fieldAngle: 0,
      commandedSequence: 'ABC',
      directionInhibited: false,
      observedSequence: 'ABC',
      phaseVoltages: [0, 0, 0],
    },
  };
  model.ev.fieldAngle = model.ev.rotorAngle + model.ev.fieldLead;
  updatePhaseVoltages(model.ev);
  return model;
}

/** Shifts `target` by whole periods so it lands as close as possible to `current`. */
export function alignToNearest(target: number, current: number, period: number): number {
  return target + Math.round((current - target) / period) * period;
}

function approach(value: number, target: number, maxDelta: number): number {
  if (value < target) return Math.min(target, value + maxDelta);
  return Math.max(target, value - maxDelta);
}

function stepIce(s: IceTrainState, requested: DriveCommand, inhibited: boolean, dt: number): void {
  // B2: a refused selection drives nothing; the fork goes to (and stays in) neutral.
  s.directionInhibited = inhibited;
  const cmd: DriveCommand = inhibited ? 'N' : requested;
  // Input shaft: engine always turning clockwise.
  s.inputAngle += INPUT_OMEGA * dt;
  // Constant-mesh forward ring: always driven by the input (CCW), engaged or not.
  s.forwardRingAngle = meshedAngle(s.inputAngle, TEETH.input, TEETH.forward, 0);

  // --- Shift fork --------------------------------------------------------------
  const target = cmd === 'D' ? -1 : cmd === 'R' ? 1 : 0;
  let limit = target;
  s.interlockWaiting = false;
  s.synchronizing = false;
  if (target > 0 && s.forkPos <= 0 && Math.abs(s.outputOmega) > STOP_EPS) {
    // Reverse has no synchroniser: the idler may only slide in once the output shaft has stopped.
    limit = 0;
    s.interlockWaiting = true;
  }
  if (target < 0 && s.forkPos <= SYNCHRO_CONTACT && s.forkPos > -ENGAGE_THRESHOLD) {
    // Forward synchro cone is in contact for the last part of the collar travel:
    // it drags the shaft to the forward ring's speed, and blocks the collar
    // from locking until the speeds match.
    s.synchronizing = true;
    if (Math.abs(s.outputOmega - FORWARD_RING_OMEGA) > STOP_EPS) limit = Math.max(limit, SYNCHRO_CONTACT);
  }
  s.forkPos = approach(s.forkPos, limit, FORK_SPEED * dt);
  if (Math.abs(s.forkPos - Math.round(s.forkPos)) < 1e-9) s.forkPos = Math.round(s.forkPos);

  // --- Engagement transitions -------------------------------------------------
  const collarNow = s.forkPos <= -ENGAGE_THRESHOLD;
  const idlerNow = s.forkPos >= ENGAGE_THRESHOLD;

  if (collarNow && !s.collarLocked) s.collarOffset = s.outputAngle - s.forwardRingAngle;
  s.collarLocked = collarNow;

  if (idlerNow && !s.idlerEngaged) {
    // Teeth drop into mesh: snap by less than half a tooth to the nearest valid phase.
    const idlerMesh = meshedAngle(s.inputAngle, TEETH.input, TEETH.idler, CONTACT_IN_IDLER);
    s.idlerPhaseOffset = alignToNearest(idlerMesh, s.idlerAngle, (2 * Math.PI) / TEETH.idler) - idlerMesh;
    const idlerAligned = idlerMesh + s.idlerPhaseOffset;
    const outMesh = meshedAngle(idlerAligned, TEETH.idler, TEETH.reverse, CONTACT_IDLER_OUT);
    s.outputPhaseOffset = alignToNearest(outMesh, s.outputAngle, (2 * Math.PI) / TEETH.reverse) - outMesh;
  }
  s.idlerEngaged = idlerNow;

  // --- Idler ----------------------------------------------------------------------
  if (s.idlerEngaged) {
    s.idlerAngle = meshedAngle(s.inputAngle, TEETH.input, TEETH.idler, CONTACT_IN_IDLER) + s.idlerPhaseOffset;
    s.idlerOmega = -INPUT_OMEGA * (TEETH.input / TEETH.idler);
  } else {
    s.idlerOmega *= Math.exp(-dt / COAST_TAU_S);
    if (Math.abs(s.idlerOmega) < STOP_EPS) s.idlerOmega = 0;
    s.idlerAngle += s.idlerOmega * dt;
  }

  // --- Output shaft -------------------------------------------------------------
  if (s.collarLocked) {
    s.outputAngle = s.forwardRingAngle + s.collarOffset;
    s.outputOmega = FORWARD_RING_OMEGA;
  } else if (s.idlerEngaged) {
    const idlerAligned = s.idlerAngle;
    s.outputAngle = meshedAngle(idlerAligned, TEETH.idler, TEETH.reverse, CONTACT_IDLER_OUT) + s.outputPhaseOffset;
    s.outputOmega = REVERSE_OUTPUT_OMEGA;
  } else if (s.synchronizing) {
    s.outputOmega += (FORWARD_RING_OMEGA - s.outputOmega) * (1 - Math.exp(-dt / SYNCHRO_TAU_S));
    s.outputAngle += s.outputOmega * dt;
  } else {
    s.outputOmega *= Math.exp(-dt / COAST_TAU_S);
    if (Math.abs(s.outputOmega) < STOP_EPS) s.outputOmega = 0;
    s.outputAngle += s.outputOmega * dt;
  }
}

function stepEv(e: EvDriveState, requested: DriveCommand, inhibited: boolean, dt: number): void {
  // B2: a refused selection leaves the inverter off, as in N.
  e.directionInhibited = inhibited;
  const cmd: DriveCommand = inhibited ? 'N' : requested;
  const dir = cmd === 'D' ? 1 : cmd === 'R' ? -1 : 0;
  // Firmware swaps B and C instantly; the rotor follows smoothly through 0 rpm.
  e.commandedSequence = dir > 0 ? 'ABC' : dir < 0 ? 'ACB' : 'none';
  e.rotorOmega = approach(e.rotorOmega, dir * EV_OMEGA, EV_SLEW * dt);
  e.rotorAngle += e.rotorOmega * dt;

  const ampTarget = dir === 0 ? 0 : 1;
  e.amplitude += (ampTarget - e.amplitude) * (1 - Math.exp(-dt / EV_AMPLITUDE_TAU_S));
  if (e.amplitude < 1e-4 && ampTarget === 0) e.amplitude = 0;

  // Torque-producing current leads the rotor by 90° in the commanded direction.
  const leadTarget = dir === 0 ? e.fieldLead : (dir * Math.PI) / 2;
  e.fieldLead += (leadTarget - e.fieldLead) * (1 - Math.exp(-dt / EV_ANGLE_TAU_S));
  e.fieldAngle = e.rotorAngle + e.fieldLead;

  const omegaEps = 1e-3;
  e.observedSequence = e.amplitude < 0.02 || Math.abs(e.rotorOmega) < omegaEps ? 'none' : e.rotorOmega > 0 ? 'ABC' : 'ACB';
  updatePhaseVoltages(e);
}

/** Per-car physics refusal of the selected direction (B2), from the store. */
export interface DirectionInhibit {
  ice: boolean;
  ev: boolean;
}

const NOT_INHIBITED: Readonly<DirectionInhibit> = Object.freeze({ ice: false, ev: false });

/**
 * Advances both drivetrains by `dt` seconds of (time-scaled) animation time.
 * `cmd` is the commanded selector; `inhibit` says which car the physics has
 * refused it for, so that car animates its effective selector, N.
 */
export function stepReverseModel(
  state: ReverseModelState,
  cmd: DriveCommand,
  dt: number,
  inhibit: Readonly<DirectionInhibit> = NOT_INHIBITED,
): void {
  const step = Math.min(Math.max(Number.isFinite(dt) ? dt : 0, 0), 0.1);
  if (step === 0) return;
  state.timeS += step;
  stepIce(state.ice, cmd, inhibit.ice, step);
  stepEv(state.ev, cmd, inhibit.ev, step);
}

/** Current idler centre for a fork position (slides only on the R side, eased). */
export function idlerCenter(forkPos: number): { x: number; y: number } {
  const t = Math.min(Math.max(forkPos, 0), 1);
  const eased = t * t * (3 - 2 * t);
  return { x: IDLER_ENGAGED.x, y: IDLER_RETRACTED.y - IDLER_TRAVEL * eased };
}
