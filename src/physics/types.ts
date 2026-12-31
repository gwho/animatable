/**
 * Shared simulation interfaces. Pure TypeScript — no React, no DOM.
 */
import type { EvElectromagneticState } from './powertrains';

export type IceGearMode = 'auto' | 'locked-4th';
export type IceClutchMode = 'auto-slip' | 'locked-clutch';
/** P = park pawl, R = reverse, N = neutral, D = drive. Shared by both vehicles. */
export type GearSelector = 'P' | 'R' | 'N' | 'D';
export type ClutchState = 'locked' | 'slipping' | 'open';
/** ABC = forward rotating field; ACB = two phases swapped → reverse rotation. */
export type PhaseSequence = 'ABC' | 'ACB';

export type ModuleId = 'drag-strip' | 'drivetrain' | 'magnetic-field' | 'reverse';
/** What the workbench shows: one module, or every module stacked ('overview'). */
export type ViewId = ModuleId | 'overview';

export interface SimulationControls {
  /** Accelerator pedal position, 0–1. */
  throttle: number;
  /** Road grade in percent, 0–15. */
  gradePercent: number;
  iceGearMode: IceGearMode;
  iceClutchMode: IceClutchMode;
  fieldWeakening: boolean;
  gearSelector: GearSelector;
  /** Simulation time multiplier (slow motion < 1 < fast forward). */
  timeScale: number;
}

export interface ForceBreakdown {
  /**
   * Drive force (N, signed along the road) after the gear loss: `netN` over the
   * equivalent mass is the acceleration. It is the force at the wheels unless parts
   * in front of the gears have inertia (ADR 0015); then see `wheelTorqueNm`.
   */
  tractiveN: number;
  /** Aerodynamic drag, always opposing motion (N). */
  aeroN: number;
  /** Gravity component along the slope, negative = pulling backwards (N). */
  gradeN: number;
  /** Rolling resistance / static friction, opposing motion or impending motion (N). */
  rollingN: number;
  netN: number;
  accelerationMps2: number;
}

export interface VehicleKinematics {
  /** Signed longitudinal velocity (m/s); negative = rolling backwards. */
  velocityMps: number;
  accelerationMps2: number;
  /** Signed position along the track (m). */
  distanceM: number;
  /** Road-wheel rotation angle, wrapped to [0, 2π). */
  wheelAngleRad: number;
  /** Torque the gears hand to the wheels (Nm): what is left after the gear loss and the spin-up of the parts in front of them. */
  wheelTorqueNm: number;
  forces: ForceBreakdown;
  /**
   * First quarter-mile (400 m) crossing of the current run, interpolated
   * inside the step; null until crossed. Cleared only by reset().
   */
  quarterMile: QuarterMileRecord | null;
}

export interface QuarterMileRecord {
  timeS: number;
  trapSpeedMps: number;
}

export interface IceDrivetrainState {
  /** Currently engaged forward gear (1–6). Ignored while in R/N/P. */
  gear: number;
  /** Gear being shifted into; equals `gear` when not shifting. */
  targetGear: number;
  engineRpm: number;
  /** Brake torque produced by the engine and delivered into the clutch (Nm). */
  engineTorqueNm: number;
  isShifting: boolean;
  /** Remaining torque-interrupt time of the current upshift (s). */
  shiftTimerS: number;
  isStalled: boolean;
  clutchState: ClutchState;
  /** Heat being dissipated in the slipping clutch (W). */
  clutchSlipPowerW: number;
  clutchTempC: number;
  /** Total heat dumped into the clutch since reset (J). */
  clutchEnergyJ: number;
  /**
   * Gearbox input-shaft speed (rpm): the clutch-disc side. Signed: negative
   * when the car moves against the selected gear (R at forward speed, rolling
   * back in D), because the wheels then drive the shaft backwards. Equals
   * engine rpm when the clutch is locked; lower while it slips. In N/P it
   * free-spins with the engine (clutch engaged, gearbox disconnected).
   */
  inputShaftRpm: number;
  /**
   * True while the selected D or R is refused because it was selected against
   * the direction of travel above ICE_DIRECTION_INHIBIT_MPS (B2). The car then
   * acts as in N (its Effective Gear is N) until the driver makes a new selection;
   * it never engages the refused gear by itself as speed falls.
   */
  isDirectionInhibited: boolean;
}

export interface IceVehicleState extends VehicleKinematics, IceDrivetrainState {
  /** Crankshaft angle, wrapped to [0, 2π). */
  crankAngleRad: number;
}

export interface EvDrivetrainState {
  /** Signed rotor speed (rpm); negative while turning backwards. */
  motorRpm: number;
  /**
   * Shaft torque delivered over the final sub-interval of the step (Nm). Equals
   * the requested torque except at a torque cliff, where it is the equilibrium
   * torque while the speed is held (B3).
   */
  motorTorqueNm: number;
  /** Throttle × envelope at the operating point (Nm). */
  requestedTorqueNm: number;
  /** Full-load envelope at the operating point (Nm). */
  availableTorqueNm: number;
  /** True while the car is held exactly at a torque-cliff speed (end of step). */
  isBoundaryHeld: boolean;
  /**
   * True while the selected D or R is refused because it was selected against
   * the direction of travel above EV_DIRECTION_INHIBIT_MPS (B2). The inverter
   * then stops driving (Effective Gear N) and keeps its phase sequence,
   * until the driver makes a new selection.
   */
  isDirectionInhibited: boolean;
  phaseSequence: PhaseSequence;
  em: EvElectromagneticState;
}

export interface EvVehicleState extends VehicleKinematics, EvDrivetrainState {
  /** Mechanical rotor angle, wrapped to [0, 2π). */
  rotorAngleRad: number;
  /** Electrical angle = pole pairs × mechanical angle, wrapped. */
  electricalAngleRad: number;
  /** Instantaneous electrical angles of phases A, B, C (rad). Mutated in place. */
  phaseAnglesRad: [number, number, number];
}

export interface SimulationState {
  timeS: number;
  stepCount: number;
  isPlaying: boolean;
  activeModule: ViewId;
  controls: Readonly<SimulationControls>;
  ice: IceVehicleState;
  ev: EvVehicleState;
}

/**
 * Discrete, render-worthy slice of the simulation. A new object reference is
 * emitted only when one of these fields changes, so React re-renders stay rare.
 */
export interface UiSnapshot {
  readonly isPlaying: boolean;
  readonly activeModule: ViewId;
  readonly controls: Readonly<SimulationControls>;
  readonly ice: {
    readonly gear: number;
    readonly isShifting: boolean;
    readonly isStalled: boolean;
    readonly isDirectionInhibited: boolean;
  };
  readonly ev: {
    readonly isDirectionInhibited: boolean;
  };
}
