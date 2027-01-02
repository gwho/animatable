/**
 * Central simulation store — fixed-timestep, framework-agnostic.
 * Pure TypeScript — no React, no DOM.
 *
 * Two access tiers:
 *  1. `getMutableState()` — the live, mutated-in-place state. Canvas / SVG
 *     visualisers read it inside their own animation-frame callbacks.
 *  2. `subscribe` + `getUiSnapshot` — `useSyncExternalStore`-compatible. The
 *     snapshot reference only changes when discrete UI state changes
 *     (play state, controls, active module, ICE gear / shifting / stall).
 */
import {
  createEvDrivetrainState,
  createEvWheelBoundary,
  createIceDrivetrainState,
  EV_DRIVETRAIN_EFFICIENCY,
  EV_REDUCTION_RATIO,
  evMotorTorqueNm,
  ICE_DRIVETRAIN_EFFICIENCY,
  evMotorRpm,
  getEvWheelBoundary,
  selectorDirection,
  effectiveSelector,
  isDirectionChangeInhibited,
  ICE_DIRECTION_INHIBIT_MPS,
  EV_DIRECTION_INHIBIT_MPS,
  stepEvDrivetrain,
  stepIceDrivetrain,
  copyIceDrivetrainState,
  beginIceUpshift,
  canIceUpshift,
  leavesIceTopGear,
  iceOverallRatio,
  iceSlipTargetRpm,
  hasReachedIceUpshift,
  iceUpshiftSpeedMps,
  WHEEL_RADIUS_M,
  type ClutchCrossing,
  type IceDrivetrainInput,
} from './drivetrain';
import { clamp, clamp01, finiteOr, TWO_PI, wrapAngle, rpmToRadPerS, signWithDeadband, ZERO_VELOCITY_EPSILON } from './math';
import { EV_POLE_PAIRS, ICE_IDLE_RPM, getEvElectromagneticsAtTorque, getEvTorqueDiscontinuity } from './powertrains';
import type {
  EvVehicleState,
  GearSelector,
  IceClutchMode,
  IceDrivetrainState,
  IceGearMode,
  IceVehicleState,
  ViewId,
  SimulationControls,
  SimulationState,
  UiSnapshot,
  VehicleKinematics,
} from './types';
import {
  clampGradePercent,
  computeLongitudinalForces,
  createBoundaryStepResult,
  createForceBreakdown,
  eulerVelocity,
  integrateLongitudinal,
  integrateLongitudinalWithBoundary,
  type BoundaryStepResult,
  type SubIntervalSink,
  type TractiveBoundary,
  type VehicleParams,
} from './vehicleDynamics';
import {
  addCouplingChange,
  addExternalSpeedChange,
  addParkPawlStop,
  addSubIntervalWork,
  createEnergyLedgerView,
  createVehicleEnergyLedger,
  resetVehicleEnergyLedger,
  type EnergyLedgers,
  type MutableVehicleEnergyLedger,
} from './energyLedger';
import { deliveredForceN, type GearLoad } from './driveline';
import { equivalentMassKg, gearedMassKg, type IceCoupling } from './equivalentMass';
import { resolveSimParams, type SimParamOverrides, type SimParams } from './params';
import { createTractionAnswer, createTractionLimiter, type TractionAnswer, type TractionLimiter, type TractionView } from './traction';

/** Drag-strip distance whose crossing is recorded per run (m). */
export const QUARTER_MILE_M = 400;

/** Fixed simulation timestep (s). */
export const FIXED_DT = 1 / 60;
/** Largest dt accepted by `step()`; larger requests are clamped for stability. */
export const MAX_STEP_DT = 0.1;
/** Cap on catch-up steps per `advance()` call (prevents a spiral of death). */
export const MAX_STEPS_PER_ADVANCE = 8;
export const MIN_TIME_SCALE = 0.05;
export const MAX_TIME_SCALE = 4;
/** Park pawl only engages below this speed (m/s); faster, P behaves like N. */
export const PARK_PAWL_ENGAGE_MPS = 0.5;

export const DEFAULT_CONTROLS: Readonly<SimulationControls> = Object.freeze({
  throttle: 0,
  gradePercent: 0,
  iceGearMode: 'auto',
  iceClutchMode: 'auto-slip',
  fieldWeakening: true,
  gearSelector: 'D',
  timeScale: 1,
});

/** Injectable frame scheduler so the store never touches DOM globals itself. */
export interface FrameScheduler {
  request(callback: (nowMs: number) => void): number;
  cancel(handle: number): void;
}

export interface SimulationStoreOptions {
  initialControls?: Partial<SimulationControls>;
  activeModule?: ViewId;
  /** When provided, `play()` drives `advance()` from this scheduler automatically. */
  scheduler?: FrameScheduler;
  /**
   * Parameter overrides, resolved and frozen once at creation (ADR 0007).
   * Omitted: DEFAULT_PARAMS, bit-identical to the pre-P1 store. Invalid
   * values throw a RangeError here; nothing is clamped.
   */
  params?: SimParamOverrides;
}

export type Listener = () => void;
export type StepListener = (state: Readonly<SimulationState>) => void;

export interface SimulationStore {
  play(): void;
  pause(): void;
  reset(): void;
  /** Advances exactly one simulation step of `dt` seconds (default FIXED_DT). */
  step(dt?: number): void;
  /** Feeds real elapsed time; runs whole FIXED_DT steps scaled by `timeScale`. */
  advance(realElapsedS: number): number;

  setThrottle(throttle: number): void;
  setGrade(gradePercent: number): void;
  setIceGearMode(mode: IceGearMode): void;
  setIceClutchMode(mode: IceClutchMode): void;
  setFieldWeakening(enabled: boolean): void;
  setGearSelector(selector: GearSelector): void;
  setTimeScale(scale: number): void;
  setActiveModule(module: ViewId): void;
  /**
   * Places both vehicles at the given road speed (m/s, signed) without
   * changing distance — used by guided scenarios ("drop to 5 km/h").
   * Drivetrain speeds follow on the next step. A speed against the
   * Commanded Gear above that car's threshold latches a Direction Inhibit
   * (B2): an engaged gear cannot be teleported into the B2 state. It never
   * clears one.
   */
  setVehicleSpeed(velocityMps: number): void;
  setControls(patch: Partial<SimulationControls>): void;

  getMutableState(): Readonly<SimulationState>;
  /**
   * Live, read-only energy ledgers of both cars (ADR 0011): fixed size, no
   * history, zeroed by reset(). Read it like getMutableState(), per frame.
   */
  getEnergyLedger(): EnergyLedgers;
  /** The parameters this store was created with. Fixed for its lifetime; reset keeps them. */
  getParams(): Readonly<SimParams>;
  /**
   * Live, read-only traction view of both cars, or null while the limit is off
   * (ADR 0014). It describes the last sub-interval of the last step.
   */
  getTraction(): TractionView | null;
  getUiSnapshot(): UiSnapshot;
  /** Discrete-change subscription (useSyncExternalStore compatible). */
  subscribe(listener: Listener): () => void;
  /** Per-step subscription for imperative consumers (no React). */
  subscribeStep(listener: StepListener): () => void;
  /** Stops any scheduled frames and drops all listeners. */
  dispose(): void;
}

function sanitizeControls(base: Readonly<SimulationControls>, patch: Partial<SimulationControls>): SimulationControls {
  const next: SimulationControls = { ...base, ...patch };
  next.throttle = clamp01(next.throttle);
  next.gradePercent = clampGradePercent(next.gradePercent);
  next.timeScale = clamp(finiteOr(next.timeScale, 1), MIN_TIME_SCALE, MAX_TIME_SCALE);
  next.fieldWeakening = Boolean(next.fieldWeakening);
  return next;
}

function controlsEqual(a: Readonly<SimulationControls>, b: Readonly<SimulationControls>): boolean {
  return (
    a.throttle === b.throttle &&
    a.gradePercent === b.gradePercent &&
    a.iceGearMode === b.iceGearMode &&
    a.iceClutchMode === b.iceClutchMode &&
    a.fieldWeakening === b.fieldWeakening &&
    a.gearSelector === b.gearSelector &&
    a.timeScale === b.timeScale
  );
}

/**
 * Most located events the ICE handles inside one step (B9, P2): a guard, so a
 * step can never loop forever. The default car needs at most two (a shift that
 * ends, then a clutch crossing or a new onset). Extreme but valid parameters can
 * reach the cap, e.g. a release and downshift in several gears within 0.1 s
 * under 100 g. The rest of such a step runs without splitting: later events are
 * noticed late, and the ledger still books every change (ADR 0013 §4.6).
 */
const MAX_ICE_EVENTS_PER_STEP = 4;

/** Records the first 400 m crossing, interpolated within the step that made it. */
function recordQuarterMile(vehicle: VehicleKinematics, prevDistanceM: number, prevVelocityMps: number, stepStartS: number, dt: number): void {
  if (vehicle.quarterMile !== null || prevDistanceM >= QUARTER_MILE_M || vehicle.distanceM < QUARTER_MILE_M) return;
  const span = vehicle.distanceM - prevDistanceM;
  const frac = span > 0 ? (QUARTER_MILE_M - prevDistanceM) / span : 1;
  vehicle.quarterMile = {
    timeS: stepStartS + frac * dt,
    trapSpeedMps: prevVelocityMps + (vehicle.velocityMps - prevVelocityMps) * frac,
  };
}

function createKinematics(): VehicleKinematics {
  return {
    velocityMps: 0,
    accelerationMps2: 0,
    distanceM: 0,
    wheelAngleRad: 0,
    wheelTorqueNm: 0,
    forces: createForceBreakdown(),
    quarterMile: null,
  };
}

export function createIceVehicleState(): IceVehicleState {
  return { ...createKinematics(), ...createIceDrivetrainState(), crankAngleRad: 0 };
}

export function createEvVehicleState(): EvVehicleState {
  return {
    ...createKinematics(),
    ...createEvDrivetrainState(),
    rotorAngleRad: 0,
    electricalAngleRad: 0,
    phaseAnglesRad: [0, (2 * TWO_PI) / 3, TWO_PI / 3],
  };
}

/**
 * Applies wheel torque through the shared vehicle model and integrates one step.
 * With a `boundary` (the EV's torque cliff, B3) the step is split at a cliff
 * crossing and `result` says what happened; `result.outcome` stays 'none' for
 * the park pawl and for every step without a boundary event.
 */
function integrateVehicle(
  vehicle: VehicleKinematics,
  wheelTorqueNm: number,
  controls: Readonly<SimulationControls>,
  dt: number,
  vehicleParams: Readonly<VehicleParams>,
  ledger: MutableVehicleEnergyLedger,
  book: SubIntervalSink,
  inertialMassKg: number,
  gears: Readonly<GearLoad>,
  boundary?: Readonly<TractiveBoundary>,
  result?: BoundaryStepResult,
): void {
  if (result) result.outcome = 'none';
  const distanceBeforeM = vehicle.distanceM;
  vehicle.wheelTorqueNm = wheelTorqueNm;
  if (controls.gearSelector === 'P' && Math.abs(vehicle.velocityMps) < PARK_PAWL_ENGAGE_MPS) {
    // Park pawl locks the transmission output: the car is held exactly still.
    // Idealisation: velocity is zeroed in one step, so up to ½·m_eq·(0.5 m/s)²
    // (≈ 206 J without inertias) vanishes with no impulse modelled; the ledger
    // books it as park-pawl work −½·m_eq·v₀² (ADR 0011, 0013).
    computeLongitudinalForces(0, 0, controls.gradePercent, vehicleParams, vehicle.forces);
    vehicle.forces.netN = 0;
    vehicle.forces.accelerationMps2 = 0;
    addParkPawlStop(ledger, vehicle.velocityMps, inertialMassKg);
    vehicle.velocityMps = 0;
    vehicle.accelerationMps2 = 0;
    return;
  }
  if (boundary && result) {
    integrateLongitudinalWithBoundary(vehicle, wheelTorqueNm, controls.gradePercent, dt, boundary, vehicleParams, vehicle.forces, result, book, inertialMassKg, gears);
    // Final sub-interval values (identical to the whole-step values without an event).
    vehicle.wheelTorqueNm = result.wheelTorqueNm;
  } else {
    const v0 = finiteOr(vehicle.velocityMps, 0);
    computeLongitudinalForces(wheelTorqueNm, vehicle.velocityMps, controls.gradePercent, vehicleParams, vehicle.forces, inertialMassKg, gears);
    integrateLongitudinal(vehicle, vehicle.forces.accelerationMps2, dt);
    const h = Math.max(0, finiteOr(dt, 0));
    book(vehicle.forces, v0, eulerVelocity(v0, vehicle.forces.accelerationMps2, h), vehicle.velocityMps, h);
  }
  const forces = vehicle.forces;
  vehicle.accelerationMps2 = forces.accelerationMps2;
  const deliveredN = deliveredForceN(forces, gears.gearedMassKg);
  if (deliveredN !== vehicle.wheelTorqueNm / vehicleParams.wheelRadiusM) vehicle.wheelTorqueNm = deliveredN * vehicleParams.wheelRadiusM; // unchanged stays bit-identical
  // Rolling without slip (B8): the wheel turns through the arc the car actually
  // travelled this step, Δθ = Δx / r. Δx is the integrator's trapezoid ½(v₀ + v₁)·dt,
  // piecewise across a B3 cliff split, so arc and distance never drift apart.
  vehicle.wheelAngleRad = wrapAngle(vehicle.wheelAngleRad + (vehicle.distanceM - distanceBeforeM) / WHEEL_RADIUS_M);
}

/** How a gear judgement may change a car's Direction Inhibit flag (B2). */
type JudgeMode = 'select' | 'reselect' | 'teleport';

function nextInhibit(latched: boolean, opposes: boolean, mode: JudgeMode): boolean {
  if (mode === 'select') return opposes;
  if (mode === 'reselect') return latched && opposes;
  return latched || opposes;
}

export function createSimulationStore(options: SimulationStoreOptions = {}): SimulationStore {
  const scheduler = options.scheduler;
  // Resolved and frozen once, before any state exists: invalid params throw here (ADR 0007).
  const params = resolveSimParams(options.params);
  const initialControls = sanitizeControls(DEFAULT_CONTROLS, options.initialControls ?? {});

  const state: SimulationState = {
    timeS: 0,
    stepCount: 0,
    isPlaying: false,
    activeModule: options.activeModule ?? 'drag-strip',
    controls: initialControls,
    ice: createIceVehicleState(),
    ev: createEvVehicleState(),
  };

  // Per-store scratch for the EV torque-cliff step (allocation-free hot path).
  const evBoundary = createEvWheelBoundary();
  // Scratch for the ICE event probe (B9, P2): a copy of the drivetrain and its forces.
  const iceProbe = createIceDrivetrainState();
  const probeForces = createForceBreakdown();
  const iceCoupling: IceCoupling = { gear: 1, isShifting: false, clutchState: 'open', velocityMps: 0 };
  const evBoundaryResult = createBoundaryStepResult();

  // Energy ledgers (ADR 0011): fixed size, booked per integration sub-interval.
  const iceLedger = createVehicleEnergyLedger();
  const evLedger = createVehicleEnergyLedger();
  const ledgers: EnergyLedgers = Object.freeze({ ice: createEnergyLedgerView(iceLedger), ev: createEnergyLedgerView(evLedger) });
  const massKg = params.vehicle.massKg;
  // Equivalent masses (P2, ADR 0013). The EV's parts never decouple, so its mass is fixed.
  const evMassKg = equivalentMassKg(params, 'ev');
  // The ICE's parts couple and decouple. This is the mass the ledger last booked,
  // and the one every sub-interval integrates with.
  const hasIceRotation = params.inertia.wheelsKgM2 > 0 || params.inertia.gearboxInputKgM2 > 0 || params.inertia.engineKgM2 > 0;
  const locatesClutch = params.inertia.engineKgM2 > 0;
  let iceMassKg = restingIceMassKg();
  const evGears: GearLoad = { efficiency: EV_DRIVETRAIN_EFFICIENCY, gearedMassKg: gearedMassKg(params, evMassKg) };
  const iceGears: GearLoad = { efficiency: ICE_DRIVETRAIN_EFFICIENCY, gearedMassKg: gearedMassKg(params, iceMassKg) };
  const probeGears: GearLoad = { efficiency: ICE_DRIVETRAIN_EFFICIENCY, gearedMassKg: 0 };
  const bookIce: SubIntervalSink = (f, v0, v1u, v1, h) =>
    addSubIntervalWork(iceLedger, f, v0, v1u, v1, h, massKg, ICE_DRIVETRAIN_EFFICIENCY, iceMassKg, iceGears.gearedMassKg);
  const bookEv: SubIntervalSink = (f, v0, v1u, v1, h) =>
    addSubIntervalWork(evLedger, f, v0, v1u, v1, h, massKg, EV_DRIVETRAIN_EFFICIENCY, evMassKg, evGears.gearedMassKg);

  // Traction limit (P3, ADR 0014): one limiter per car, null while it is off.
  const evTraction = createTractionLimiter(params, 'ev');
  const iceTraction = createTractionLimiter(params, 'ice');
  const tractionView: TractionView | null = iceTraction && evTraction && Object.freeze({ ice: iceTraction.reading, ev: evTraction.reading });
  const evHeadingForces = createForceBreakdown(); // scratch
  /** The EV at the start of the step, and on either side of its torque cliff. */
  const evAnswers = { start: createTractionAnswer(), inside: createTractionAnswer(), outside: createTractionAnswer() };
  const iceAnswer = createTractionAnswer();
  const limitIceTorque = iceTraction
    ? (requestedNm: number, drivetrain: Readonly<IceDrivetrainState>): number => {
        const { ice, controls } = state;
        const coupledKg = iceCoupledMassKg(drivetrain, effectiveSelector(controls.gearSelector, ice.isDirectionInhibited), false);
        return iceTraction.limit(requestedNm, ice.velocityMps, controls.gradePercent, gearedMassKg(params, coupledKg), iceAnswer);
      }
    : undefined;

  const listeners = new Set<Listener>();
  const stepListeners = new Set<StepListener>();
  let accumulatorS = 0;
  let frameHandle: number | null = null;
  let lastFrameMs: number | null = null;
  let snapshot: UiSnapshot = buildSnapshot();

  function buildSnapshot(): UiSnapshot {
    return Object.freeze({
      isPlaying: state.isPlaying,
      activeModule: state.activeModule,
      controls: state.controls,
      ice: Object.freeze({
        gear: state.ice.gear,
        isShifting: state.ice.isShifting,
        isStalled: state.ice.isStalled,
        isDirectionInhibited: state.ice.isDirectionInhibited,
      }),
      ev: Object.freeze({
        isDirectionInhibited: state.ev.isDirectionInhibited,
      }),
    });
  }

  /** Rebuilds the UI snapshot only if a discrete field changed, then notifies. */
  function syncSnapshot(): void {
    const s = snapshot;
    if (
      s.isPlaying === state.isPlaying &&
      s.activeModule === state.activeModule &&
      s.controls === state.controls &&
      s.ice.gear === state.ice.gear &&
      s.ice.isShifting === state.ice.isShifting &&
      s.ice.isStalled === state.ice.isStalled &&
      s.ice.isDirectionInhibited === state.ice.isDirectionInhibited &&
      s.ev.isDirectionInhibited === state.ev.isDirectionInhibited
    ) {
      return;
    }
    snapshot = buildSnapshot();
    for (const listener of [...listeners]) listener();
  }

  function stepOnce(dt: number): void {
    const c = state.controls;
    const { ice, ev } = state;
    // Each car acts on its own Effective Gear: N while its direction change is inhibited (B2).
    const iceSelector = effectiveSelector(c.gearSelector, ice.isDirectionInhibited);
    const evSelector = effectiveSelector(c.gearSelector, ev.isDirectionInhibited);

    stepIce(dt, iceSelector);

    const evInput = {
      velocityMps: ev.velocityMps,
      throttle: c.throttle,
      fieldWeakening: c.fieldWeakening,
      gearSelector: evSelector,
    };
    const evRequestedNm = stepEvDrivetrain(ev, evInput);
    getEvWheelBoundary(evInput, evBoundary);
    const evWheelTorque = evTraction ? limitEvTorque(evTraction, evRequestedNm, evSelector) : evRequestedNm;
    const evBefore = { d: ev.distanceM, v: ev.velocityMps };
    integrateVehicle(ev, evWheelTorque, c, dt, params.vehicle, evLedger, bookEv, evMassKg, evGears, evBoundary, evBoundaryResult);
    applyEvBoundaryTelemetry(ev, evBoundaryResult, c, evSelector);
    if (evTraction) recordEvTraction(evTraction, dt);
    recordQuarterMile(ev, evBefore.d, evBefore.v, state.timeS, dt);
    updateEvField(ev, ev.distanceM - evBefore.d);

    state.timeS += dt;
    state.stepCount += 1;
  }

  function clearTraction(): void {
    iceTraction?.clear();
    evTraction?.clear();
  }

  /**
   * Cuts the EV's torque to what the tyres take, and makes the motor readouts show the cut.
   * The wheel torques on both sides of the cliff are cut too, each at the cliff speed, since
   * the step may continue with either: the cliff ahead of the car, which at rest depends on
   * the way the cut torque sends it. `evBoundary` keeps the motor torques asked for.
   */
  function limitEvTorque(limiter: TractionLimiter, requestedNm: number, selector: GearSelector): number {
    const { ev, controls: c } = state;
    const limit = (nm: number, v: number, answer: TractionAnswer): number => limiter.limit(nm, v, c.gradePercent, evGears.gearedMassKg, answer);
    const deliveredNm = limit(requestedNm, ev.velocityMps, evAnswers.start);
    const heading = signWithDeadband(ev.velocityMps)
      || computeLongitudinalForces(deliveredNm, 0, c.gradePercent, params.vehicle, evHeadingForces, evMassKg, evGears).accelerationMps2;
    const cliffMps = heading < 0 ? -evBoundary.speedMps : evBoundary.speedMps;
    evBoundary.insideWheelTorqueNm = limit(evBoundary.insideWheelTorqueNm, cliffMps, evAnswers.inside);
    evBoundary.outsideWheelTorqueNm = limit(evBoundary.outsideWheelTorqueNm, cliffMps, evAnswers.outside);
    if (deliveredNm !== requestedNm) {
      ev.motorTorqueNm = evMotorTorqueNm(deliveredNm, selectorDirection(selector));
      ev.em = getEvElectromagneticsAtTorque(ev.motorRpm, ev.motorTorqueNm, c.fieldWeakening);
    }
    return deliveredNm;
  }

  /** Makes the EV's view describe the final sub-interval of a step of `dt` seconds. */
  function recordEvTraction(limiter: TractionLimiter, dt: number): void {
    const { ev, controls: c } = state;
    const { outcome, side, crossingTimeS } = evBoundaryResult;
    const cutAtS = outcome === 'none' ? 0 : crossingTimeS;
    const answer = outcome === 'none' ? evAnswers.start : side === 'outside' ? evAnswers.outside : evAnswers.inside;
    limiter.record(answer, ev.requestedTorqueNm, ev.forces, c.gradePercent, evGears.gearedMassKg, dt - cutAtS, ev.isBoundaryHeld);
  }

  /**
   * Advances the ICE by `dt`, split at its shift events so each happens at its
   * own time, not at a step boundary (B9, #82; ADR 0010). Events, in time order:
   * the end of a running shift (t_onset + ICE_SHIFT_DURATION_S, when the timer
   * runs out inside the step) and the onset of an upshift (the instant v reaches
   * v*, the gear's 6,200 rpm speed; within a sub-step the explicit Euler velocity
   * is linear, v = v₀ + a·s, so s* = (v* − v₀)/a exactly). Each sub-step runs the
   * drivetrain, the vehicle, the quarter-mile recorder and the crank over its own
   * length; a step with no event is one sub-step, bit-identical to before B9.
   *
   * With an engine inertia (P2, ADR 0013) the clutch's lock-up and release are
   * events too: the engine's mass joins or leaves the car there. At each boundary
   * the order is: apply the event that ended the sub-interval, book its coupling
   * change, run the drivetrain (which may lock, release or downshift), book that
   * change, then integrate with the mass now coupled. Ties: shift end, onset, clutch.
   */
  function stepIce(dt: number, selector: GearSelector): void {
    const c = state.controls;
    const ice = state.ice;
    // Outside automatic D the next drivetrain call cancels a running shift: it is over
    // before anything is searched for, and its old timer is no event. Without an engine
    // inertia the step is still cut at that timer, as since B9 (one more Euler sub-step),
    // because the default results are pinned.
    const shiftsRun = selector === 'D' && c.iceGearMode === 'auto';
    const cutsAtTimer = shiftsRun || !locatesClutch;
    let elapsed = 0;
    let left = dt;
    let clutchCrossing: ClutchCrossing | undefined;
    for (let events = 0; left > 0; events += 1) {
      const input = {
        velocityMps: ice.velocityMps,
        throttle: c.throttle,
        gearMode: c.iceGearMode,
        clutchMode: c.iceClutchMode,
        gearSelector: selector,
        dt: left,
        clutchCrossing,
        limitWheelTorque: limitIceTorque,
      };
      let h = left;
      let onset = false;
      clutchCrossing = undefined;
      const wasShifting = ice.isShifting && shiftsRun;
      if (events < MAX_ICE_EVENTS_PER_STEP) {
        if (ice.isShifting && cutsAtTimer && ice.shiftTimerS < left) {
          h = ice.shiftTimerS; // the shift ends inside this step
        } else {
          const mayShift = canIceUpshift(ice, c.iceGearMode, selector) || leavesIceTopGear(ice, input);
          const mayCross = locatesClutch && !wasShifting && !ice.isStalled && c.iceClutchMode === 'auto-slip' && selectorDirection(selector) !== 0;
          const a = mayShift || mayCross ? probeAcceleration(input) : Number.NaN;
          const crossing = mayShift ? upshiftCrossingS(input, a) : Infinity;
          if (crossing !== Infinity) {
            h = crossing;
            onset = true;
          }
          const clutchS = mayCross ? clutchCrossingS(input, a) : Infinity;
          if (clutchS < crossing) {
            h = clutchS;
            onset = false;
            clutchCrossing = iceProbe.clutchState === 'locked' ? 'release' : 'lock-up';
          }
        }
      }
      iceAnswer.isLimited = false; // stays so in every state in which the drivetrain asks for nothing
      const wheelTorque = stepIceDrivetrain(ice, h === left ? input : { ...input, dt: h });
      // A shift that ran out in this call was still in progress during the sub-interval it describes.
      const shiftEnded = wasShifting && !ice.isShifting;
      bookIceCoupling(selector, ice.isShifting || shiftEnded);
      const before = { d: ice.distanceM, v: ice.velocityMps };
      integrateVehicle(ice, wheelTorque, c, h, params.vehicle, iceLedger, bookIce, iceMassKg, iceGears);
      iceTraction?.record(iceAnswer, requestedEngineTorqueNm(selector), ice.forces, c.gradePercent, iceGears.gearedMassKg, h);
      iceLedger.clutchHeatJ = ice.clutchEnergyJ; // the drivetrain owns the accumulation
      recordQuarterMile(ice, before.d, before.v, state.timeS + elapsed, h);
      ice.crankAngleRad = wrapAngle(ice.crankAngleRad + rpmToRadPerS(ice.engineRpm) * h);
      if (onset) beginIceUpshift(ice, ice.velocityMps);
      if (onset || shiftEnded) bookIceCoupling(selector, ice.isShifting);
      elapsed += h;
      left = h === left ? 0 : left - h;
    }
  }

  /** Engine torque behind the wheel torque last asked for. */
  function requestedEngineTorqueNm(selector: GearSelector): number {
    const { ice } = state;
    if (!iceAnswer.isLimited) return ice.engineTorqueNm;
    const direction = selectorDirection(selector);
    return iceAnswer.requestedNm / (iceOverallRatio(ice.gear, direction) * ICE_DRIVETRAIN_EFFICIENCY * direction);
  }

  /** Makes `kg` the ICE's equivalent mass, and keeps its share in front of the gears in step. */
  function setIceMass(kg: number): void {
    iceMassKg = kg;
    iceGears.gearedMassKg = gearedMassKg(params, kg);
  }

  /** The mass coupled in a new or reset ICE (v = 0, so nothing is booked for it). */
  function restingIceMassKg(): number {
    return iceCoupledMassKg(state.ice, state.controls.gearSelector, false);
  }

  /**
   * Books the parts that joined or left the wheels since the last call, at the
   * current speed, and makes the new mass current (ADR 0013 §4.1).
   */
  function bookIceCoupling(selector: GearSelector, isShifting: boolean): void {
    if (!hasIceRotation) return;
    const after = iceCoupledMassKg(state.ice, selector, isShifting);
    if (after === iceMassKg) return;
    addCouplingChange(iceLedger, state.ice.velocityMps, massKg, iceMassKg, after);
    setIceMass(after);
  }

  function iceCoupledMassKg(drivetrain: Readonly<IceDrivetrainState>, selector: GearSelector, isShifting: boolean): number {
    iceCoupling.gear = drivetrain.gear;
    iceCoupling.isShifting = isShifting;
    iceCoupling.clutchState = drivetrain.clutchState;
    iceCoupling.velocityMps = state.ice.velocityMps;
    return equivalentMassKg(params, 'ice', iceCoupling, selector);
  }

  /**
   * Acceleration (m/s²) the ICE will keep over the next sub-step, or NaN if the
   * drivetrain starts an upshift at once. The probe runs the drivetrain on
   * `iceProbe`, a scratch copy, so the live state is untouched. Exact because the
   * coupled drive torque does not depend on dt (only the Neutral free-rev and the
   * clutch temperature do), so probing with `input.dt` gives the sub-step's torque.
   */
  function probeAcceleration(input: Readonly<IceDrivetrainInput>): number {
    const ice = state.ice;
    copyIceDrivetrainState(iceProbe, ice);
    const torque = stepIceDrivetrain(iceProbe, input);
    if (iceProbe.isShifting) return Number.NaN;
    const inertialMassKg = hasIceRotation ? iceCoupledMassKg(iceProbe, input.gearSelector, false) : massKg;
    probeGears.gearedMassKg = gearedMassKg(params, inertialMassKg);
    return computeLongitudinalForces(torque, ice.velocityMps, state.controls.gradePercent, params.vehicle, probeForces, inertialMassKg, probeGears).accelerationMps2;
  }

  /**
   * Time (s) from now until the ICE reaches its upshift speed at the probed
   * acceleration `a`, or Infinity if it does not get there within `input.dt`.
   */
  function upshiftCrossingS(input: Readonly<IceDrivetrainInput>, a: number): number {
    const ice = state.ice;
    const gear = iceProbe.gear; // the gear after any downshift at this instant
    const v = finiteOr(ice.velocityMps, 0); // as hasReachedIceUpshift reads it
    if (hasReachedIceUpshift(gear, v)) return Infinity; // the drivetrain starts it at the step start
    if (!(a > 0) || ice.velocityMps < -ZERO_VELOCITY_EPSILON) return Infinity; // a car rolling back is stopped at 0 first
    const s = (iceUpshiftSpeedMps(gear) - v) / a;
    return s <= input.dt ? s : Infinity;
  }

  /**
   * Time (s) from now until the clutch locks (the wheels catch the slip target
   * up) or releases (they fall below it) at the probed acceleration `a`, or
   * Infinity if neither happens within `input.dt` (ADR 0013 §4.3). `iceProbe`
   * holds the probed drivetrain, so a downshift at this instant is included.
   * Engine torque is the same on both sides of the target, so the crossing is
   * transversal: the clutch does not chatter.
   */
  function clutchCrossingS(input: Readonly<IceDrivetrainInput>, a: number): number {
    const direction = selectorDirection(input.gearSelector);
    const v = direction * input.velocityMps; // speed in the selected direction
    const closing = direction * a;
    const targetMps = (rpmToRadPerS(iceSlipTargetRpm(input.throttle)) * WHEEL_RADIUS_M) / iceOverallRatio(iceProbe.gear, direction);
    if (v < -ZERO_VELOCITY_EPSILON || !(iceProbe.clutchState === 'locked' ? closing < 0 : closing > 0)) return Infinity;
    const s = Math.max(0, (targetMps - v) / closing); // 0 when rounding left v a hair past the target
    return s < input.dt ? s : Infinity;
  }

  /**
   * After a torque-cliff event, makes the EV readouts describe the torque that
   * acted over the final sub-interval (B3 time semantics). Steps without an
   * event keep stepEvDrivetrain's values untouched.
   */
  function applyEvBoundaryTelemetry(
    ev: EvVehicleState,
    res: Readonly<BoundaryStepResult>,
    c: Readonly<SimulationControls>,
    selector: GearSelector,
  ): void {
    if (res.outcome === 'none') return;
    const b = evBoundary;
    if (res.side === 'equilibrium') {
      const direction = selectorDirection(selector);
      // τ_eq = F_eq·r/(G·η·d); direction ≠ 0 because a jump needs throttle in D or R.
      const torque = evMotorTorqueNm(res.wheelTorqueNm, direction);
      ev.motorRpm = Math.sign(ev.velocityMps) * b.boundaryRpm;
      ev.motorTorqueNm = torque;
      ev.requestedTorqueNm = b.insideMotorTorqueNm;
      ev.availableTorqueNm = getEvTorqueDiscontinuity(c.fieldWeakening).insideTorqueNm;
      ev.em = getEvElectromagneticsAtTorque(b.boundaryRpm, torque, c.fieldWeakening);
      ev.isBoundaryHeld = true;
      return;
    }
    // Transversal or departure: the step ended on the destination side, so the
    // rpm shown is the end-of-step speed, consistent with the side's torque.
    const inside = res.side === 'inside';
    const cliff = getEvTorqueDiscontinuity(c.fieldWeakening);
    const requestedNm = inside ? b.insideMotorTorqueNm : b.outsideMotorTorqueNm;
    // The traction limit may have cut it (ADR 0014); never true while the limit is off.
    const torque = evAnswers[inside ? 'inside' : 'outside'].isLimited ? evMotorTorqueNm(res.wheelTorqueNm, selectorDirection(selector)) : requestedNm;
    ev.motorRpm = evMotorRpm(ev.velocityMps);
    ev.motorTorqueNm = torque;
    ev.requestedTorqueNm = requestedNm;
    ev.availableTorqueNm = inside ? cliff.insideTorqueNm : cliff.outsideTorqueNm;
    ev.em = getEvElectromagneticsAtTorque(ev.motorRpm, torque, c.fieldWeakening);
    ev.isBoundaryHeld = false;
  }

  function updateEvField(ev: EvVehicleState, stepDistanceM: number): void {
    // The rotor turns G times the wheel's rolled arc this step, Δθ = G·Δx / r (B8),
    // so it moves with the same trapezoid as distance and the wheel angle.
    ev.rotorAngleRad = wrapAngle(ev.rotorAngleRad + (stepDistanceM / WHEEL_RADIUS_M) * EV_REDUCTION_RATIO);
    ev.electricalAngleRad = wrapAngle(ev.rotorAngleRad * EV_POLE_PAIRS);
    const offset = (2 * Math.PI) / 3;
    const sequenceSign = ev.phaseSequence === 'ABC' ? -1 : 1;
    ev.phaseAnglesRad[0] = ev.electricalAngleRad;
    ev.phaseAnglesRad[1] = wrapAngle(ev.electricalAngleRad + sequenceSign * offset);
    ev.phaseAnglesRad[2] = wrapAngle(ev.electricalAngleRad - sequenceSign * offset);
  }

  function emitStep(): void {
    for (const listener of [...stepListeners]) listener(state);
  }

  function setControls(patch: Partial<SimulationControls>): void {
    const next = sanitizeControls(state.controls, patch);
    // Any patch that names a gear is a deliberate selection, even of the gear
    // already shown: it re-judges a latched refusal (B2) against current speed.
    // Naming the gear already shown can only end a latch: a car already
    // driving in that gear (a hill roll-back in D) keeps it.
    const selects = patch.gearSelector !== undefined;
    const mode: JudgeMode = next.gearSelector === state.controls.gearSelector ? 'reselect' : 'select';
    if (controlsEqual(next, state.controls)) {
      if (selects) {
        judgeDirection(next.gearSelector, mode);
        syncSnapshot();
      }
      return;
    }
    const releasedClutch =
      state.controls.iceClutchMode === 'locked-clutch' && next.iceClutchMode === 'auto-slip';
    state.controls = Object.freeze(next);
    if (selects) judgeDirection(next.gearSelector, mode);
    if (releasedClutch && state.ice.isStalled) {
      // Clutch release lets the driver restart the engine.
      state.ice.isStalled = false;
      state.ice.engineRpm = ICE_IDLE_RPM;
    }
    syncSnapshot();
  }

  /**
   * B2 (B-2 latch). A selection is judged against each car's current speed when
   * it is made, not in stepOnce, so the result is right while paused.
   * - `select` (a different gear): the flag is set or cleared by the speed test.
   * - `reselect` (the gear already shown): the flag can only be cleared. A car
   *   not latched is already in that gear, and pressing it again must not
   *   take it away (a hill roll-back in D stays in D).
   * - `teleport` (a speed jump): the flag can only be set, never cleared.
   * Nothing but a selection engages a refused gear, so falling speed never
   * does. A gear engaged at low speed stays engaged as the car speeds up
   * under the physics; only a teleport can latch it.
   */
  function judgeDirection(selector: GearSelector, mode: JudgeMode): void {
    const ice = isDirectionChangeInhibited(selector, state.ice.velocityMps, ICE_DIRECTION_INHIBIT_MPS);
    const ev = isDirectionChangeInhibited(selector, state.ev.velocityMps, EV_DIRECTION_INHIBIT_MPS);
    state.ice.isDirectionInhibited = nextInhibit(state.ice.isDirectionInhibited, ice, mode);
    state.ev.isDirectionInhibited = nextInhibit(state.ev.isDirectionInhibited, ev, mode);
  }

  function onFrame(nowMs: number): void {
    frameHandle = null;
    if (!state.isPlaying || !scheduler) return;
    const elapsedS = lastFrameMs === null ? 0 : (nowMs - lastFrameMs) / 1000;
    lastFrameMs = nowMs;
    store.advance(elapsedS);
    // A step listener may have paused + resumed during advance(), which already
    // scheduled a frame; never queue a second one.
    if (state.isPlaying && frameHandle === null) frameHandle = scheduler.request(onFrame);
  }

  function stopScheduler(): void {
    if (frameHandle !== null && scheduler) scheduler.cancel(frameHandle);
    frameHandle = null;
    lastFrameMs = null;
  }

  const store: SimulationStore = {
    play() {
      if (state.isPlaying) return;
      state.isPlaying = true;
      accumulatorS = 0;
      if (scheduler && frameHandle === null) {
        lastFrameMs = null;
        frameHandle = scheduler.request(onFrame);
      }
      syncSnapshot();
    },

    pause() {
      if (!state.isPlaying) return;
      state.isPlaying = false;
      stopScheduler();
      syncSnapshot();
    },

    reset() {
      Object.assign(state.ice, createIceVehicleState());
      Object.assign(state.ev, createEvVehicleState());
      resetVehicleEnergyLedger(iceLedger);
      resetVehicleEnergyLedger(evLedger);
      clearTraction();
      setIceMass(restingIceMassKg());
      state.timeS = 0;
      state.stepCount = 0;
      accumulatorS = 0;
      emitStep();
      syncSnapshot();
    },

    step(dt = FIXED_DT) {
      const safeDt = clamp(finiteOr(dt, FIXED_DT), 0, MAX_STEP_DT);
      if (safeDt <= 0) return;
      stepOnce(safeDt);
      emitStep();
      syncSnapshot();
    },

    advance(realElapsedS) {
      if (!state.isPlaying) return 0;
      const elapsed = clamp(finiteOr(realElapsedS, 0), 0, MAX_STEPS_PER_ADVANCE * FIXED_DT);
      accumulatorS += elapsed * state.controls.timeScale;
      let steps = 0;
      // Step listeners see every fixed step; they may pause mid-batch.
      while (state.isPlaying && accumulatorS >= FIXED_DT && steps < MAX_STEPS_PER_ADVANCE) {
        stepOnce(FIXED_DT);
        accumulatorS -= FIXED_DT;
        steps += 1;
        emitStep();
      }
      if (steps === MAX_STEPS_PER_ADVANCE) accumulatorS = Math.min(accumulatorS, FIXED_DT);
      // UI snapshot stays batched: at most one React notification per advance().
      if (steps > 0) syncSnapshot();
      return steps;
    },

    setThrottle: (throttle) => setControls({ throttle }),
    setGrade: (gradePercent) => setControls({ gradePercent }),
    setIceGearMode: (iceGearMode) => setControls({ iceGearMode }),
    setIceClutchMode: (iceClutchMode) => setControls({ iceClutchMode }),
    setFieldWeakening: (fieldWeakening) => setControls({ fieldWeakening }),
    setGearSelector: (gearSelector) => setControls({ gearSelector }),
    setTimeScale: (timeScale) => setControls({ timeScale }),
    setControls,

    setVehicleSpeed(velocityMps) {
      const v = clamp(finiteOr(velocityMps, 0), -60, 120);
      addExternalSpeedChange(iceLedger, state.ice.velocityMps, v, massKg, iceMassKg);
      addExternalSpeedChange(evLedger, state.ev.velocityMps, v, massKg, evMassKg);
      for (const vehicle of [state.ice, state.ev]) {
        vehicle.velocityMps = v;
        vehicle.accelerationMps2 = 0;
      }
      clearTraction(); // no force led to this speed
      // A teleport ends any torque-cliff hold; the next step re-classifies (B3).
      state.ev.isBoundaryHeld = false;
      // An engaged gear cannot be teleported against the travel direction above
      // the threshold: that would recreate the B2 state. Latch only, never clear.
      judgeDirection(state.controls.gearSelector, 'teleport');
      emitStep();
      syncSnapshot();
    },

    setActiveModule(module) {
      if (state.activeModule === module) return;
      state.activeModule = module;
      syncSnapshot();
    },

    getMutableState: () => state,
    getEnergyLedger: () => ledgers,
    getTraction: () => tractionView,
    getParams: () => params,
    getUiSnapshot: () => snapshot,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    subscribeStep(listener) {
      stepListeners.add(listener);
      return () => {
        stepListeners.delete(listener);
      };
    },

    dispose() {
      state.isPlaying = false;
      stopScheduler();
      listeners.clear();
      stepListeners.clear();
    },
  };

  return store;
}
