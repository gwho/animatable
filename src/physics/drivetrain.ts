/**
 * Drivetrains: ICE 6-speed automated manual with launch clutch, and the EV
 * single-speed reduction. Pure TypeScript — no React, no DOM.
 *
 * The step functions mutate the state object they are handed (zero allocation
 * per frame) and return the signed torque delivered at the road wheels.
 */
import { clamp01, finiteOr, lerp, rpmToRadPerS, radPerSToRpm } from './math';
import {
  ICE_IDLE_RPM,
  ICE_STALL_RPM,
  getEvElectromagnetics,
  getEvElectromagneticsAtTorque,
  getEvTorque,
  getEvFullLoadTorque,
  getEvTorqueDiscontinuity,
  getIceTorque,
} from './powertrains';
import type {
  EvDrivetrainState,
  GearSelector,
  IceClutchMode,
  IceDrivetrainState,
  IceGearMode,
} from './types';

export const WHEEL_RADIUS_M = 0.32;

// ---------------------------------------------------------------------------
// ICE transmission
// ---------------------------------------------------------------------------

export const ICE_GEAR_RATIOS: readonly number[] = [3.8, 2.4, 1.7, 1.3, 1.0, 0.8];
export const ICE_GEAR_COUNT = ICE_GEAR_RATIOS.length;
/** Sliding-idler reverse gear (Module 4). */
export const ICE_REVERSE_RATIO = 3.4;
export const ICE_FINAL_DRIVE = 3.5;
export const ICE_DRIVETRAIN_EFFICIENCY = 0.88;
export const ICE_UPSHIFT_RPM = 6_200;
export const ICE_SHIFT_DURATION_S = 0.3;
export const ICE_LOCKED_GEAR = 4;
/** Auto mode downshifts when engine speed falls below this… */
export const ICE_DOWNSHIFT_RPM = 2_000;
/** …provided the lower gear would land below this (hysteresis vs. upshift). */
export const ICE_DOWNSHIFT_CEILING_RPM = 5_500;
/** Launch-clutch slip speed at full throttle in `auto-slip` mode. */
export const ICE_LAUNCH_RPM_MAX = 2_800;
/** Free-revving engine response time constant in neutral (s). */
export const ICE_FREE_REV_TAU_S = 0.15;
export const ICE_FREE_REV_MAX_RPM = 6_000;

/** Clutch lumped thermal model. */
export const CLUTCH_AMBIENT_C = 40;
export const CLUTCH_HEAT_CAPACITY_J_PER_K = 2_500;
export const CLUTCH_COOLING_TAU_S = 30;

const SHIFT_TIMER_EPSILON_S = 1e-9;

export function selectorDirection(selector: GearSelector): -1 | 0 | 1 {
  return selector === 'D' ? 1 : selector === 'R' ? -1 : 0;
}

/**
 * Direction-change inhibit thresholds (B2, #41): a D or R selection that
 * opposes the car's direction of travel only engages at or below this speed.
 * Simulator modelling assumptions, not measured values (research report R3 at
 * cf708f6, §10–§12): ICE 0.5 m/s because the unsynchronised sliding reverse
 * idler needs a nearly stopped output shaft (the only AMT figure found is
 * 2 km/h); EV 8 km/h, the only EV figure found (a controller choice, not a
 * meshing limit). Both rest on single search excerpts.
 */
export const ICE_DIRECTION_INHIBIT_MPS = 0.5;
export const EV_DIRECTION_INHIBIT_MPS = 8 / 3.6;

/**
 * True when selecting `selector` at `velocityMps` must be refused: the
 * selection drives against the direction of travel and the car moves faster
 * than `thresholdMps`. Exactly at the threshold the selection engages. N and P
 * are never inhibited. NaN counts as standstill; ±Infinity fails closed.
 * Evaluated when the selection is made (B-2): the result latches until the
 * next selection (see the store's judgeDirection).
 */
export function isDirectionChangeInhibited(selector: GearSelector, velocityMps: number, thresholdMps: number): boolean {
  // NaN carries no direction and counts as standstill; ±Infinity is a speed
  // above any threshold, so it fails closed.
  if (Number.isNaN(velocityMps)) return false;
  const direction = selectorDirection(selector);
  return direction * velocityMps < 0 && Math.abs(velocityMps) > thresholdMps;
}

/** The selector a car actually acts on: N while its direction change is inhibited. */
export function effectiveSelector(selector: GearSelector, isDirectionInhibited: boolean): GearSelector {
  return isDirectionInhibited ? 'N' : selector;
}

export function getIceGearRatio(gear: number): number {
  const index = Math.min(Math.max(Math.round(gear), 1), ICE_GEAR_COUNT) - 1;
  return ICE_GEAR_RATIOS[index] ?? 1;
}

/** Overall ratio (gearbox × final drive) from the wheels to the input shaft, in the selected direction. */
export function iceOverallRatio(gear: number, direction: -1 | 0 | 1): number {
  return (direction < 0 ? ICE_REVERSE_RATIO : getIceGearRatio(gear)) * ICE_FINAL_DRIVE;
}

/**
 * Engine speed imposed by the wheels through a fully locked clutch.
 * Only motion in the selected direction spins the engine forwards; motion
 * against it maps to 0 rpm (the engine cannot run backwards).
 */
export function wheelCoupledRpm(velocityMps: number, direction: -1 | 0 | 1, overallRatio: number): number {
  const wheelRadPerS = Math.max(0, direction * finiteOr(velocityMps, 0)) / WHEEL_RADIUS_M;
  return radPerSToRpm(wheelRadPerS * overallRatio);
}

/**
 * Forward road speed (m/s) at which `gear` couples the engine to ICE_UPSHIFT_RPM:
 * v* = ω_up·r / (i_g·i_final), the target of the store's upshift event (B9, #82).
 */
export function iceUpshiftSpeedMps(gear: number): number {
  return (rpmToRadPerS(ICE_UPSHIFT_RPM) * WHEEL_RADIUS_M) / (getIceGearRatio(gear) * ICE_FINAL_DRIVE);
}

/**
 * True when a forward speed has reached `gear`'s upshift speed. The one definition
 * of "at 6,200 rpm": the store's event search and stepIceDrivetrain both ask here,
 * so a step that starts at v* is always one side's or the other's to shift (TD-25).
 * It compares speeds. The engine speed recomputed from v* can round to
 * 6,199.999999999999 rpm (2nd and 4th), so comparing that with 6,200 disagreed with
 * the search at exactly v*. Both operands are doubles, so no tolerance is needed.
 * A speed that is not finite counts as standstill, as in wheelCoupledRpm.
 */
export function hasReachedIceUpshift(gear: number, velocityMps: number): boolean {
  return finiteOr(velocityMps, 0) >= iceUpshiftSpeedMps(gear);
}

/** True while an auto-D upshift from the current gear is still possible. */
export function canIceUpshift(state: Readonly<IceDrivetrainState>, gearMode: IceGearMode, gearSelector: GearSelector): boolean {
  return gearSelector === 'D' && gearMode === 'auto' && !state.isStalled && !state.isShifting && state.gear < ICE_GEAR_COUNT;
}

/**
 * True if automatic D is in the top gear and the next drivetrain call will change
 * it down (below 2,000 rpm; the gear below then turns at 2,500, under the ceiling).
 * canIceUpshift says no in the top gear, yet such a car can still reach an onset in
 * the gear it lands in, so the store must search for one (ADR 0013 §4.2).
 */
export function leavesIceTopGear(state: Readonly<IceDrivetrainState>, input: Readonly<IceDrivetrainInput>): boolean {
  return (
    state.gear === ICE_GEAR_COUNT &&
    input.gearMode === 'auto' &&
    input.gearSelector === 'D' &&
    !state.isStalled &&
    !state.isShifting &&
    wheelCoupledRpm(input.velocityMps, 1, iceOverallRatio(ICE_GEAR_COUNT, 1)) < ICE_DOWNSHIFT_RPM
  );
}

/**
 * Starts an upshift at this instant: clutch open, zero torque, ICE_SHIFT_DURATION_S
 * left. The store calls it at the exact crossing time inside a step (B9, #82);
 * stepIceDrivetrain calls it when a step already starts at or above v* (hasReachedIceUpshift).
 */
export function beginIceUpshift(state: IceDrivetrainState, velocityMps: number): void {
  state.isShifting = true;
  state.targetGear = state.gear + 1;
  state.shiftTimerS = ICE_SHIFT_DURATION_S;
  state.engineRpm = wheelCoupledRpm(velocityMps, 1, getIceGearRatio(state.gear) * ICE_FINAL_DRIVE);
  state.inputShaftRpm = state.engineRpm;
  state.engineTorqueNm = 0;
  state.clutchState = 'open';
}

/**
 * Signed gearbox input-shaft speed (rpm) for a given road speed: positive when
 * the car moves in the selected direction, negative when it moves against it
 * (R at forward speed, or rolling back in D). Unlike {@link wheelCoupledRpm}
 * there is no clamp: this is the clutch-disc side, which the wheels drive in
 * either direction. Clutch slip speed is measured against this value (B1, #39).
 * For motion in the selected direction it equals `wheelCoupledRpm` bit for bit.
 */
export function signedInputShaftRpm(velocityMps: number, direction: -1 | 0 | 1, overallRatio: number): number {
  // `+ 0` turns −0 (R at standstill) into +0.
  const wheelRadPerS = (direction * finiteOr(velocityMps, 0) + 0) / WHEEL_RADIUS_M;
  return radPerSToRpm(wheelRadPerS * overallRatio);
}

export function createIceDrivetrainState(): IceDrivetrainState {
  return {
    gear: 1,
    targetGear: 1,
    engineRpm: ICE_IDLE_RPM,
    engineTorqueNm: 0,
    isShifting: false,
    shiftTimerS: 0,
    isStalled: false,
    clutchState: 'open',
    clutchSlipPowerW: 0,
    clutchTempC: CLUTCH_AMBIENT_C,
    clutchEnergyJ: 0,
    inputShaftRpm: 0,
    isDirectionInhibited: false,
  };
}

/** Copies the drivetrain into `to`. Written out because Object.assign dominated the cost of an event probe. */
export function copyIceDrivetrainState(to: IceDrivetrainState, from: Readonly<IceDrivetrainState>): void {
  to.gear = from.gear;
  to.targetGear = from.targetGear;
  to.engineRpm = from.engineRpm;
  to.engineTorqueNm = from.engineTorqueNm;
  to.isShifting = from.isShifting;
  to.shiftTimerS = from.shiftTimerS;
  to.isStalled = from.isStalled;
  to.clutchState = from.clutchState;
  to.clutchSlipPowerW = from.clutchSlipPowerW;
  to.clutchTempC = from.clutchTempC;
  to.clutchEnergyJ = from.clutchEnergyJ;
  to.inputShaftRpm = from.inputShaftRpm;
  to.isDirectionInhibited = from.isDirectionInhibited;
}

/** The clutch event a sub-interval ended on (P2, ADR 0013 §4.3). */
export type ClutchCrossing = 'lock-up' | 'release';

/** A located crossing lands on the slip target to within rounding of the speed, far inside this (rpm). */
const CLUTCH_CROSSING_TOL_RPM = 1e-6;

/**
 * Auto-slip target (rpm): the clutch slips to hold the engine here and locks
 * once the wheels turn it at least this fast. Never below idle.
 */
export function iceSlipTargetRpm(throttle: number): number {
  return ICE_IDLE_RPM + throttle * (ICE_LAUNCH_RPM_MAX - ICE_IDLE_RPM);
}

export interface IceDrivetrainInput {
  velocityMps: number;
  throttle: number;
  gearMode: IceGearMode;
  clutchMode: IceClutchMode;
  gearSelector: GearSelector;
  dt: number;
  /**
   * Set when the car has just been brought onto the slip target by a located
   * crossing: says which side of it the next sub-interval is on, where rounding
   * of the speed would decide otherwise. Ignored away from the target.
   */
  clutchCrossing?: ClutchCrossing | undefined;
  /**
   * Traction limit (ADR 0014): turns the wheel torque asked for into the one the tyres let
   * through. Called once, with gear and clutch decided and before any clutch heat is booked,
   * and only in a state where the engine can drive the wheels.
   */
  limitWheelTorque?: ((requestedNm: number, state: Readonly<IceDrivetrainState>) => number) | undefined;
}

/** Advances the ICE drivetrain by `dt` and returns the signed wheel torque (Nm). */
export function stepIceDrivetrain(state: IceDrivetrainState, input: IceDrivetrainInput): number {
  const throttle = clamp01(input.throttle);
  const dt = Math.max(0, finiteOr(input.dt, 0));
  const direction = selectorDirection(input.gearSelector);
  const wheelTorque = computeIceWheelTorque(state, input, throttle, dt, direction);
  updateClutchTemperature(state, dt);
  return wheelTorque;
}

function computeIceWheelTorque(
  state: IceDrivetrainState,
  input: IceDrivetrainInput,
  throttle: number,
  dt: number,
  direction: -1 | 0 | 1,
): number {
  state.clutchSlipPowerW = 0;
  const v = input.velocityMps;

  // --- Neutral / Park: gearbox disengaged, engine free-revs (or sits stalled).
  if (direction === 0) {
    state.isShifting = false;
    state.shiftTimerS = 0;
    state.targetGear = state.gear;
    state.clutchState = 'open';
    state.engineTorqueNm = 0;
    if (state.isStalled) {
      state.engineRpm = 0;
    } else {
      const target = ICE_IDLE_RPM + throttle * (ICE_FREE_REV_MAX_RPM - ICE_IDLE_RPM);
      // Exact first-order lag for a target held over the step (B10, #80):
      // τ·dn/dt = u − n gives n₁ = n₀ + (1 − e^(−dt/τ))·(u − n₀) for any dt.
      // For dt > 0, 0 < α < 1: the engine moves towards u and never passes it.
      const alpha = 1 - Math.exp(-dt / ICE_FREE_REV_TAU_S);
      state.engineRpm = lerp(state.engineRpm, target, alpha);
    }
    state.inputShaftRpm = state.engineRpm;
    return 0;
  }

  const isReverse = direction < 0;
  const inAutoDrive = !isReverse && input.gearMode === 'auto';

  if (!isReverse && input.gearMode === 'locked-4th') {
    state.gear = ICE_LOCKED_GEAR;
    state.targetGear = ICE_LOCKED_GEAR;
    state.isShifting = false;
    state.shiftTimerS = 0;
  }
  if (isReverse) {
    state.isShifting = false;
    state.shiftTimerS = 0;
    state.targetGear = state.gear;
  }

  const overall = (gear: number): number => iceOverallRatio(gear, direction);
  const coupled = (gear: number): number => wheelCoupledRpm(v, direction, overall(gear));
  const inputShaft = (gear: number): number => signedInputShaftRpm(v, direction, overall(gear));

  // --- Stalled: no combustion; a locked clutch lets the wheels drag the crank.
  if (state.isStalled) {
    state.isShifting = false;
    state.shiftTimerS = 0;
    state.engineTorqueNm = 0;
    state.clutchState = input.clutchMode === 'locked-clutch' ? 'locked' : 'open';
    // A locked clutch turns both faces together; the engine cannot run backwards,
    // so the clamped speed wins. An open clutch leaves the input shaft to the wheels.
    state.engineRpm = state.clutchState === 'locked' ? coupled(state.gear) : 0;
    state.inputShaftRpm = state.clutchState === 'locked' ? state.engineRpm : inputShaft(state.gear);
    return 0;
  }

  // --- Auto upshift due at the step start (the store starts in-step upshifts
  // itself, at the exact crossing time, B9). The whole step is then interrupted.
  if (canIceUpshift(state, input.gearMode, input.gearSelector) && hasReachedIceUpshift(state.gear, v)) {
    beginIceUpshift(state, v);
  }

  // --- Upshift in progress: clutch open, zero torque reaches the wheels. The
  // shift ends when its timer runs out; the store sizes the last sub-step so
  // the timer reaches zero exactly at t_onset + ICE_SHIFT_DURATION_S (B9).
  if (state.isShifting) {
    state.shiftTimerS -= dt;
    const progress = clamp01(1 - state.shiftTimerS / ICE_SHIFT_DURATION_S);
    // Synchroniser drags the input shaft from the old gear's speed to the new one's.
    // Clamped `coupled` is deliberate: upshifts start only in auto D at v ≥ v*,
    // so v > 0 here and the clamped and signed speeds are equal.
    state.inputShaftRpm = lerp(coupled(state.gear), coupled(state.targetGear), progress);
    state.engineRpm = Math.max(ICE_IDLE_RPM, state.inputShaftRpm);
    state.engineTorqueNm = 0;
    state.clutchState = 'open';
    if (state.shiftTimerS <= SHIFT_TIMER_EPSILON_S) {
      state.gear = state.targetGear;
      state.isShifting = false;
      state.shiftTimerS = 0;
    }
    return 0;
  }

  // --- Automatic downshift (upshifts are handled above).
  if (inAutoDrive) {
    while (
      state.gear > 1 &&
      coupled(state.gear) < ICE_DOWNSHIFT_RPM &&
      coupled(state.gear - 1) < ICE_DOWNSHIFT_CEILING_RPM
    ) {
      state.gear -= 1; // rev-matched downshift, no torque interrupt
    }
    state.targetGear = state.gear;
  }

  const ratio = overall(state.gear);
  const coupledRpm = coupled(state.gear);
  state.inputShaftRpm = inputShaft(state.gear);
  let engineTorque: number;

  if (input.clutchMode === 'locked-clutch') {
    state.clutchState = 'locked';
    state.engineRpm = coupledRpm;
    state.inputShaftRpm = coupledRpm; // locked: both clutch faces at the engine's speed
    if (coupledRpm < ICE_STALL_RPM) {
      // Road speed drags the crank below the combustion threshold.
      state.isStalled = true;
      state.engineTorqueNm = 0;
      return 0;
    }
    engineTorque = getIceTorque(coupledRpm, throttle);
  } else {
    const slipTargetRpm = iceSlipTargetRpm(throttle);
    const crossed = input.clutchCrossing !== undefined && Math.abs(coupledRpm - slipTargetRpm) <= CLUTCH_CROSSING_TOL_RPM;
    const locks = crossed ? input.clutchCrossing === 'lock-up' : coupledRpm >= slipTargetRpm && coupledRpm >= ICE_IDLE_RPM;
    if (locks) {
      state.clutchState = 'locked';
      state.engineRpm = coupledRpm;
      engineTorque = getIceTorque(coupledRpm, throttle);
    } else if (throttle <= 0) {
      state.clutchState = 'open';
      state.engineRpm = ICE_IDLE_RPM;
      engineTorque = 0;
    } else {
      // Engine held at the slip speed; clutch passes the full engine torque.
      // Slip speed = engine side − signed input side (B1, #39). Slipping implies
      // inputShaftRpm ≤ coupledRpm < slipTargetRpm, so the power is positive.
      state.clutchState = 'slipping';
      state.engineRpm = slipTargetRpm;
      engineTorque = getIceTorque(slipTargetRpm, throttle);
      state.clutchSlipPowerW = engineTorque * rpmToRadPerS(slipTargetRpm - state.inputShaftRpm);
    }
  }

  const requestedNm = engineTorque * ratio * ICE_DRIVETRAIN_EFFICIENCY * direction;
  const deliveredNm = input.limitWheelTorque ? input.limitWheelTorque(requestedNm, state) : requestedNm;
  if (deliveredNm !== requestedNm) {
    engineTorque = deliveredNm / (ratio * ICE_DRIVETRAIN_EFFICIENCY * direction);
    if (state.clutchState === 'slipping') state.clutchSlipPowerW = engineTorque * rpmToRadPerS(state.engineRpm - state.inputShaftRpm);
  }
  state.engineTorqueNm = engineTorque;
  return deliveredNm;
}

function updateClutchTemperature(state: IceDrivetrainState, dt: number): void {
  state.clutchEnergyJ = finiteOr(state.clutchEnergyJ + state.clutchSlipPowerW * dt, 0);
  const heating = state.clutchSlipPowerW / CLUTCH_HEAT_CAPACITY_J_PER_K;
  // Known limitation (B10 scope note): explicit Euler, not the exact lag factor.
  // Its time constant (CLUTCH_COOLING_TAU_S) is far longer than any frame step, so
  // the step-size error is small; heating and cooling act together here.
  const cooling = (state.clutchTempC - CLUTCH_AMBIENT_C) / CLUTCH_COOLING_TAU_S;
  state.clutchTempC = finiteOr(state.clutchTempC + (heating - cooling) * dt, CLUTCH_AMBIENT_C);
}

// ---------------------------------------------------------------------------
// EV transmission
// ---------------------------------------------------------------------------

export const EV_REDUCTION_RATIO = 9.0;
export const EV_DRIVETRAIN_EFFICIENCY = 0.95;

/** Signed rotor speed for a given road speed: direct coupling from 0 rpm. */
export function evMotorRpm(velocityMps: number): number {
  return radPerSToRpm((finiteOr(velocityMps, 0) / WHEEL_RADIUS_M) * EV_REDUCTION_RATIO);
}

/**
 * Road speed (m/s, positive) at which the motor turns at `boundaryRpm`: the
 * inverse of {@link evMotorRpm}. Used for the EV torque-cliff speeds (B3).
 * Recomputed on demand from the current mode; never cache it across a
 * field-weakening change.
 */
export function evBoundarySpeedMps(boundaryRpm: number): number {
  return (rpmToRadPerS(boundaryRpm) / EV_REDUCTION_RATIO) * WHEEL_RADIUS_M;
}

export function createEvDrivetrainState(): EvDrivetrainState {
  return {
    motorRpm: 0,
    motorTorqueNm: 0,
    requestedTorqueNm: 0,
    availableTorqueNm: getEvFullLoadTorque(0, true),
    isBoundaryHeld: false,
    isDirectionInhibited: false,
    phaseSequence: 'ABC',
    em: getEvElectromagnetics(0, 0, true),
  };
}

export interface EvDrivetrainInput {
  velocityMps: number;
  throttle: number;
  fieldWeakening: boolean;
  gearSelector: GearSelector;
  /** Traction limit (ADR 0014), as in {@link IceDrivetrainInput}. */
  limitWheelTorque?: ((requestedNm: number) => number) | undefined;
}

/** Signed wheel torque (Nm) for a motor shaft torque: τ·G·η·direction. */
export function evWheelTorqueNm(motorTorqueNm: number, direction: -1 | 0 | 1): number {
  return motorTorqueNm * EV_REDUCTION_RATIO * EV_DRIVETRAIN_EFFICIENCY * direction;
}

/** Motor torque (Nm) behind a wheel torque: the inverse of {@link evWheelTorqueNm}, for D or R. */
export function evMotorTorqueNm(wheelTorqueNm: number, direction: -1 | 0 | 1): number {
  return wheelTorqueNm / (EV_REDUCTION_RATIO * EV_DRIVETRAIN_EFFICIENCY * direction);
}

/** Updates the EV drivetrain and returns the signed wheel torque (Nm). No shift interrupt. */
export function stepEvDrivetrain(state: EvDrivetrainState, input: EvDrivetrainInput): number {
  const direction = selectorDirection(input.gearSelector);
  state.motorRpm = evMotorRpm(input.velocityMps);
  // Reverse is purely electronic: swapping two phases reverses the rotating field.
  if (direction !== 0) state.phaseSequence = direction > 0 ? 'ABC' : 'ACB';
  const throttle = direction === 0 ? 0 : clamp01(input.throttle);
  const requestedTorqueNm = getEvTorque(Math.abs(state.motorRpm), throttle, input.fieldWeakening);
  const requestedNm = evWheelTorqueNm(requestedTorqueNm, direction);
  const deliveredNm = input.limitWheelTorque ? input.limitWheelTorque(requestedNm) : requestedNm;
  state.motorTorqueNm = deliveredNm === requestedNm ? requestedTorqueNm : evMotorTorqueNm(deliveredNm, direction);
  state.em = getEvElectromagneticsAtTorque(state.motorRpm, state.motorTorqueNm, input.fieldWeakening);
  state.requestedTorqueNm = requestedTorqueNm;
  state.availableTorqueNm = getEvFullLoadTorque(state.motorRpm, input.fieldWeakening);
  state.isBoundaryHeld = false;
  return deliveredNm;
}

/** Wheel-side description of the active torque cliff, for the boundary-aware step. */
export interface EvWheelBoundary {
  speedMps: number;
  insideWheelTorqueNm: number;
  outsideWheelTorqueNm: number;
  boundaryRpm: number;
  insideMotorTorqueNm: number;
  outsideMotorTorqueNm: number;
  /** See `TractiveBoundary`. */
  onReached?: ((vb: number) => void) | undefined;
}

export function createEvWheelBoundary(): EvWheelBoundary {
  return { speedMps: 0, insideWheelTorqueNm: 0, outsideWheelTorqueNm: 0, boundaryRpm: 0, insideMotorTorqueNm: 0, outsideMotorTorqueNm: 0 };
}

/**
 * Fills `out` with the active torque cliff for the current inputs (B3, #40):
 * its road speed and the signed wheel torque on each side, computed in the
 * same operation order as {@link stepEvDrivetrain}. Recomputed every step from
 * the current field-weakening mode; never cached. These are the torques asked for:
 * `input.limitWheelTorque` is not applied, `out.onReached` cuts them at the cliff.
 */
export function getEvWheelBoundary(input: EvDrivetrainInput, out: EvWheelBoundary = createEvWheelBoundary()): EvWheelBoundary {
  const direction = selectorDirection(input.gearSelector);
  const throttle = direction === 0 ? 0 : clamp01(input.throttle);
  const cliff = getEvTorqueDiscontinuity(input.fieldWeakening);
  out.boundaryRpm = cliff.boundaryRpm;
  out.speedMps = evBoundarySpeedMps(cliff.boundaryRpm);
  out.insideMotorTorqueNm = cliff.insideTorqueNm * throttle;
  out.outsideMotorTorqueNm = cliff.outsideTorqueNm * throttle;
  out.insideWheelTorqueNm = evWheelTorqueNm(out.insideMotorTorqueNm, direction);
  out.outsideWheelTorqueNm = evWheelTorqueNm(out.outsideMotorTorqueNm, direction);
  return out;
}
