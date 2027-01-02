// Hand mutation probe for src/physics (Wave 0 retro F-7, Wave 1 retro W1-3).
//
// Each mutant is one exact string patch: [name, file under src/physics/, find, replace].
// `find` must occur exactly once in its file; scripts/__tests__/mutation-probe.test.mjs
// checks that on every CI run, so a PR that moves a patched line must update the
// mutant in the same PR and say so. Keep the 40 original mutants (T0 descriptions,
// rebuilt at b47965f) so kill counts stay comparable between waves; add new ones at
// the end with new numbers (M41–M48 from Wave 4, M49–M65 from P2, M66–M69 from Wave 6, M70–M92 from B11, M93–M150 from P3). The test pins a hash of M1–M40.
//
// Usage (on demand, not in CI; about 2 minutes per run):
//   git worktree add /tmp/probe origin/master
//   ln -s "$PWD/node_modules" /tmp/probe/node_modules
//   node scripts/mutation-probe.mjs /tmp/probe [M1,M2,...] [--without-fingerprint] [--json=out.json]
// The worktree must be clean. Every file is restored after its mutant runs.
//
// Each run is classified (contract R20.7, Wave 2 retro W2-3):
//   DEDICATED         at least one failing test is not a fingerprint test
//   FINGERPRINT-ONLY  only fingerprint (whole-state characterisation) tests fail
//   SURVIVED          every test passed
//   EQUIVALENT        survived, and listed in EQUIVALENT with a justification
//   INVALID           no assertion failed, and the runner crashed, timed out, exited
//                     non-zero (e.g. an unhandled error), ran no tests, or a test file
//                     failed to load; never counted as a kill. Only failing assertions
//                     ever count: a file that fails to load counts for nothing.
// --without-fingerprint skips the FINGERPRINT_TESTS (by exact title), to show the
// dedicated tests kill each mutant on their own.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PHYSICS_DIR = 'src/physics/';

export const MUTANTS = [
 ['M1 trapezoid->forward Euler pos', 'vehicleDynamics.ts', '0.5 * (v0 + v1) * step', 'v0 * step'],
 ['M2 trapezoid->backward Euler pos', 'vehicleDynamics.ts', '0.5 * (v0 + v1) * step', 'v1 * step'],
 ['M3 drop cos on rolling', 'vehicleDynamics.ts', 'm * g * Math.cos(theta)', 'm * g'],
 ['M4 sin->tan grade', 'vehicleDynamics.ts', 'Math.sin(theta)', 'Math.tan(theta)'],
 ['M5 grade sign flip', 'vehicleDynamics.ts', 'const gradeN = -m * g', 'const gradeN = m * g'],
 ['M6 aero v|v| -> v^2', 'vehicleDynamics.ts', 'v * Math.abs(v)', 'v * v'],
 ['M7 drop 0.5 in aero', 'vehicleDynamics.ts', '-0.5 * params.airDensityKgM3', '-1 * params.airDensityKgM3'],
 ['M8 epsilon 1e-9 -> 1e-3', 'math.ts', 'ZERO_VELOCITY_EPSILON = 1e-9', 'ZERO_VELOCITY_EPSILON = 1e-3'],
 ['M9 epsilon 1e-9 -> 0.1', 'math.ts', 'ZERO_VELOCITY_EPSILON = 1e-9', 'ZERO_VELOCITY_EPSILON = 0.1'],
 ['M10 remove ICE efficiency', 'drivetrain.ts', 'engineTorque * ratio * ICE_DRIVETRAIN_EFFICIENCY * direction', 'engineTorque * ratio * direction'],
 ['M11 remove EV efficiency', 'drivetrain.ts', 'motorTorqueNm * EV_REDUCTION_RATIO * EV_DRIVETRAIN_EFFICIENCY * direction', 'motorTorqueNm * EV_REDUCTION_RATIO * direction'],
 ['M12 phase sequence sign swap', 'simulationStore.ts', "=== 'ABC' ? -1 : 1", "=== 'ABC' ? 1 : -1"],
 ['M13 drop pole pairs', 'simulationStore.ts', 'ev.rotorAngleRad * EV_POLE_PAIRS', 'ev.rotorAngleRad'],
 ['M14 mass not used in accel (m=1500)', 'vehicleDynamics.ts', 'out.accelerationMps2 = netN / m;', 'out.accelerationMps2 = netN / 1500;'],
 ['M15 wheel radius 0.32->0.33', 'drivetrain.ts', 'WHEEL_RADIUS_M = 0.32', 'WHEEL_RADIUS_M = 0.33'],
 ['M16 EV ratio 9->8', 'drivetrain.ts', 'EV_REDUCTION_RATIO = 9.0', 'EV_REDUCTION_RATIO = 8.0'],
 ['M17 ICE final drive 3.5->3.2', 'drivetrain.ts', 'ICE_FINAL_DRIVE = 3.5', 'ICE_FINAL_DRIVE = 3.2'],
 ['M18 Cd 0.28->0.35', 'vehicleDynamics.ts', 'dragCoefficient: 0.28', 'dragCoefficient: 0.35'],
 ['M19 Crr 0.012->0.02', 'vehicleDynamics.ts', 'rollingResistanceCoefficient: 0.012', 'rollingResistanceCoefficient: 0.02'],
 ['M20 mass 1650->1800', 'vehicleDynamics.ts', 'massKg: 1_650', 'massKg: 1_800'],
 ['M21 clutch heat cap halved', 'drivetrain.ts', 'CLUTCH_HEAT_CAPACITY_J_PER_K = 2_500', 'CLUTCH_HEAT_CAPACITY_J_PER_K = 1_250'],
 ['M22 clutch cooling sign', 'drivetrain.ts', '(heating - cooling)', '(heating + cooling)'],
 ['M23 slip power uses engine rpm only', 'drivetrain.ts', 'rpmToRadPerS(slipTargetRpm - state.inputShaftRpm)', 'rpmToRadPerS(slipTargetRpm)'],
 ['M24 quarter-mile no interpolation (frac=1)', 'simulationStore.ts', 'const frac = span > 0 ? (QUARTER_MILE_M - prevDistanceM) / span : 1;', 'const frac = span > 0 ? 1 : 1;'],
 ['M25 trap speed uses prev v', 'simulationStore.ts', 'trapSpeedMps: prevVelocityMps + (vehicle.velocityMps - prevVelocityMps) * frac', 'trapSpeedMps: prevVelocityMps'],
 ['M26 Id sign flip', 'powertrains.ts', 'idA: -EV_MAX_ID_A * (1 - netFluxRatio)', 'idA: EV_MAX_ID_A * (1 - netFluxRatio)'],
 ['M27 iq FW ignores flux ratio', 'powertrains.ts', '((torqueNm / EV_STALL_TORQUE_NM) / netFluxRatio) * EV_MAX_IQ_A', '(torqueNm / EV_STALL_TORQUE_NM) * EV_MAX_IQ_A'],
 ['M28 ICE throttle squared', 'powertrains.ts', 'getIceFullLoadTorque(rpm) * clamp01(throttle)', 'getIceFullLoadTorque(rpm) * clamp01(throttle) ** 2'],
 ['M29 EV throttle squared', 'powertrains.ts', 'getEvFullLoadTorque(rpm, fieldWeakening) * clamp01(throttle)', 'getEvFullLoadTorque(rpm, fieldWeakening) * clamp01(throttle) ** 2'],
 ['M30 shift 0.3->0.25', 'drivetrain.ts', 'ICE_SHIFT_DURATION_S = 0.3', 'ICE_SHIFT_DURATION_S = 0.25'],
 ['M31 static friction uses full limit', 'vehicleDynamics.ts', '-Math.sign(appliedN) * Math.min(Math.abs(appliedN), rollingLimitN)', '-Math.sign(appliedN) * rollingLimitN'],
 ['M32 grade ignored at rest', 'vehicleDynamics.ts', 'const appliedN = tractiveN + gradeN;', 'const appliedN = tractiveN;'],
 ['M33 wheel angle sign', 'simulationStore.ts', 'vehicle.wheelAngleRad + (vehicle.distanceM', 'vehicle.wheelAngleRad - (vehicle.distanceM'],
 // M34 was redefined by B8 (#78): the rotor no longer integrates ω·dt, so the closest
 // mutant uses the speed in place of the step's distance increment (still "no dt").
 // Its kill status before and after B8 is not the same mutant; retros say so.
 ['M34 rotor angle drop dt (B8: speed for distance)', 'simulationStore.ts', '(stepDistanceM / WHEEL_RADIUS_M) * EV_REDUCTION_RATIO)', '(ev.velocityMps / WHEEL_RADIUS_M) * EV_REDUCTION_RATIO)'],
 ['M35 sign reversal clamp removed', 'vehicleDynamics.ts', 'if (s0 !== 0 && signWithDeadband(v1) !== s0) v1 = 0;', ''],
 ['M36 v1 uses accel*step*0.5', 'vehicleDynamics.ts', 'let v1 = eulerVelocity(v0, accelerationMps2, step);', 'let v1 = eulerVelocity(v0, accelerationMps2, step * 0.5);'],
 ['M37 ICE peak torque 360->380', 'powertrains.ts', 'ICE_PEAK_TORQUE_NM = 360', 'ICE_PEAK_TORQUE_NM = 380'],
 ['M38 downshift threshold 2000->1500', 'drivetrain.ts', 'ICE_DOWNSHIFT_RPM = 2_000', 'ICE_DOWNSHIFT_RPM = 1_500'],
 ['M39 gear ratio 2nd 2.4->2.0', 'drivetrain.ts', '[3.8, 2.4, 1.7', '[3.8, 2.0, 1.7'],
 ['M40 air density 1.225->1.0', 'vehicleDynamics.ts', 'airDensityKgM3: 1.225', 'airDensityKgM3: 1.0'],
 // M41–M48 (Wave 4, W4-1; Wave 3 retro W3-4): the Wave 3 code the 40 above never touch,
 // rebuilt from the retro's ad-hoc mutants W1–W8 in the same order. Store event loop and
 // onset locator (B9), crossing locator and Filippov classifier (B3), energy ledger (S2).
 ['M41 ICE event cap 4->1', 'simulationStore.ts', 'const MAX_ICE_EVENTS_PER_STEP = 4;', 'const MAX_ICE_EVENTS_PER_STEP = 1;'],
 ['M42 upshift onset s<=dt -> s<dt', 'simulationStore.ts', 'return s <= input.dt ? s : Infinity;', 'return s < input.dt ? s : Infinity;'],
 ['M43 repelling tie-break -> outside', 'vehicleDynamics.ts', "if (s * fIn < 0 && s * fOut > 0) return 'inside';", "if (s * fIn < 0 && s * fOut > 0) return 'outside';"],
  ['M44 starting-on-boundary check removed', 'vehicleDynamics.ts', 'if ((v0 === vbAbs || v0 === -vbAbs) && reachBoundary(boundary, v0)) {', 'if (false) {'],
 ['M45 slide remainder distance halved', 'vehicleDynamics.ts', 'const dx2 = vb * rem;', 'const dx2 = 0.5 * vb * rem;'],
 ['M46 ledger rolling work drops dx', 'energyLedger.ts', 'ledger.rollingWorkJ += forces.rollingN * dx;', 'ledger.rollingWorkJ += forces.rollingN;'],
 ['M47 ledger driveline loss sign', 'driveline.ts', 'wheelWorkJ * (1 / efficiency - 1)', 'wheelWorkJ * (1 - 1 / efficiency)'],
 ['M48 crossing located at the step end', 'vehicleDynamics.ts', 'const tc = clamp((vb - v0) / a0, 0, step);', 'const tc = step;'],
 // M49–M65 (P2, #117; design §6): equivalent mass, coupling rules, coupling work.
 ['M49 inertial term uses m', 'vehicleDynamics.ts', 'netN / inertialMassKg; // rotating', 'netN / m; // rotating'],
 ['M50 gravity uses m_eq', 'vehicleDynamics.ts', 'const { gradeN, rollingLimitN } = slopeForces(gradePercent, params);', 'const { gradeN: g1, rollingLimitN } = slopeForces(gradePercent, params); const gradeN = (g1 * inertialMassKg) / m;'],
 ['M51 rolling resistance uses m_eq', 'vehicleDynamics.ts', 'const { gradeN, rollingLimitN } = slopeForces(gradePercent, params);', 'const { gradeN, rollingLimitN: r1 } = slopeForces(gradePercent, params); const rollingLimitN = (r1 * inertialMassKg) / m;'],
 ['M52 engine coupled whatever the clutch does', 'equivalentMass.ts', "coupling.clutchState === 'locked' && direction", 'direction'],
 ['M53 engine coupled while driven backwards', 'equivalentMass.ts', ' && direction * coupling.velocityMps > 0;', ';'],
 ['M54 ratio not squared', 'equivalentMass.ts', '(engineTurns ? engineKgM2 : 0)) * ratio * ratio;', '(engineTurns ? engineKgM2 : 0)) * ratio;'],
 ['M55 reverse uses the forward gear ratio', 'equivalentMass.ts', 'iceOverallRatio(coupling.gear, direction)', 'iceOverallRatio(coupling.gear, 1)'],
 ['M56 lock-up and release not located', 'simulationStore.ts', 'const locatesClutch = params.inertia.engineKgM2 > 0;', 'const locatesClutch = false;'],
 ['M57 coupling work not booked', 'energyLedger.ts', 'ledger.couplingWorkJ += 0.5 * (afterKg - beforeKg) * v * v;', ''],
 ['M58 coupling work at the step-end speed', 'simulationStore.ts', 'bookIceCoupling(selector, ice.isShifting || shiftEnded);', '{ const v = ice.velocityMps; ice.velocityMps += ice.accelerationMps2 * left; bookIceCoupling(selector, ice.isShifting || shiftEnded); ice.velocityMps = v; }'],
 ['M59 park pawl uses m', 'simulationStore.ts', 'addParkPawlStop(ledger, vehicle.velocityMps, inertialMassKg);', 'addParkPawlStop(ledger, vehicle.velocityMps, vehicleParams.massKg);'],
 ['M60 efficiency applied to the reflected inertia', 'equivalentMass.ts', '(wheelsKgM2 + gearedKgM2) / (r * r)', '(wheelsKgM2 + 0.88 * gearedKgM2) / (r * r)'],
 ['M61 setVehicleSpeed external work uses m', 'energyLedger.ts', 'ledger.externalWorkJ += 0.5 * inertialMassKg *', 'ledger.externalWorkJ += 0.5 * massKg *'],
 ['M62 EV rotor out in N and under a B2 latch', 'simulationStore.ts', 'evLedger, bookEv, evMassKg, evGears, evBoundary', "evLedger, bookEv, evSelector === 'N' ? evMassKg - (params.inertia.evRotorKgM2 * EV_REDUCTION_RATIO ** 2) / WHEEL_RADIUS_M ** 2 : evMassKg, evGears, evBoundary"],
 ['M63 clutch search trusts a shift that a control cancels', 'simulationStore.ts', 'locatesClutch && !wasShifting', 'locatesClutch && !ice.isShifting'],
 ['M64 onset search ruled out by the gear before a downshift', 'simulationStore.ts', ' || leavesIceTopGear(ice, input)', ''],
 ['M65 onset searched through a change of direction', 'simulationStore.ts', '!(a > 0) || ice.velocityMps < -ZERO_VELOCITY_EPSILON', '!(a > 0)'],
 // M66–M68 (TD-25, #131): the one definition of "has reached the upshift speed".
 ['M66 onset at the step start compares recomputed rpm (the TD-25 bug)', 'drivetrain.ts', 'hasReachedIceUpshift(state.gear, v)) {', 'coupled(state.gear) >= ICE_UPSHIFT_RPM) {'],
 ['M67 upshift reached v>=v* -> v>v*', 'drivetrain.ts', 'finiteOr(velocityMps, 0) >= iceUpshiftSpeedMps(gear)', 'finiteOr(velocityMps, 0) > iceUpshiftSpeedMps(gear)'],
 ['M68 upshift reached within a tolerance of 1e-12', 'drivetrain.ts', 'finiteOr(velocityMps, 0) >= iceUpshiftSpeedMps(gear)', 'finiteOr(velocityMps, 0) >= iceUpshiftSpeedMps(gear) * (1 - 1e-12)'],
 // M69 (#133): the slip-target search drops a crossing that rounding left a hair in the past.
 ['M69 clutch crossing in the past ignored', 'simulationStore.ts', 'const s = Math.max(0, (targetMps - v) / closing);', 'const s = (targetMps - v) / closing < 0 ? Infinity : (targetMps - v) / closing;'],
 // M70–M92 (B11, #137, ADR 0015): the direction of the gear loss, what the gears carry, rest, the cliff step.
 ['M70 always times efficiency, no geared inertia (the B11 bug)', 'driveline.ts', 'drivingN * motion >= 0 ? drivingN : drivingN / (efficiency * efficiency)', 'drivingN'],
 ['M71 direction of travel decides, no geared inertia', 'driveline.ts', 'drivingN * motion >= 0 ?', 'motion >= 0 ?'],
 ['M72 machine torque decides, not the carried force', 'driveline.ts', 'flow * motion >= 0', 'appliedN * motion >= 0'],
 ['M73 always times efficiency, with geared inertia', 'driveline.ts', '? efficiency : 1 / efficiency;', '? efficiency : efficiency;'],
 ['M74 lossless inertia: the whole machine force pays the loss', 'driveline.ts', '((1 - e) * flow) / (outsideKg + e * k)', '(1 - e) * appliedN'],
 ['M75 road forces left out of the carried force', 'driveline.ts', 'outsideKg * appliedN - k * externalN;', 'outsideKg * appliedN;'],
 ['M76 carried force divided by m_eq', 'driveline.ts', '/ (outsideKg + e * k)', '/ (outsideKg + k)'],
 ['M77 stored rotational energy times efficiency', 'energyLedger.ts', '0.5 * (inertialMassKg - massKg) * v * v', '0.5 * 0.88 * (inertialMassKg - massKg) * v * v'],
 ['M78 gears hold nothing at rest', 'driveline.ts', 'return push * Math.min(', 'return drivingN; return push * Math.min('],
 ['M79 gears hold without limit', 'driveline.ts', 'Math.min(driven, ', 'Math.min(Infinity, '],
 ['M80 holding forgets rolling resistance', 'driveline.ts', '-push * gradeN - rollingLimitN;', '-push * gradeN;'],
 ['M81 at rest always the driven value', 'driveline.ts', 'Math.max(Math.abs(drivingN), slideBackN)', 'Infinity'],
 ['M82 rounding at a holding limit sets the car off', 'vehicleDynamics.ts', 'if ((movingN + gradeN + rollingN) * motion > 0) tractiveN = movingN;', 'if (motion !== 0) tractiveN = movingN;'],
 ['M83 first step from rest ignores geared inertia', 'vehicleDynamics.ts', '* motion > 0) tractiveN = movingN;', '* motion > 0) void movingN;'],
 ['M84 driven flow gives energy back', 'driveline.ts', ': -wheelWorkJ * (1 - efficiency)', ': wheelWorkJ * (1 / efficiency - 1)'],
 ['M85 loss booked from the drive force, not the delivered force', 'energyLedger.ts', 'deliveredForceN(forces, gearedMassKg) * dx', 'tractiveJ'],
 ['M86 wheels counted in front of the gears', 'equivalentMass.ts', '(massKg + params.inertia.wheelsKgM2 / (r * r))', 'massKg'],
 ['M87 geared mass kept from before a coupling change', 'simulationStore.ts', '    iceGears.gearedMassKg = gearedMassKg(params, kg);', ''],
 ['M88 event search forgets the geared inertia', 'simulationStore.ts', '    probeGears.gearedMassKg = gearedMassKg(params, inertialMassKg);', ''],
 ['M89 side of the cliff judged without the gear loss', 'vehicleDynamics.ts', 'return gears ? driveForceN(drivingN, s, roadN, inertialMassKg, gears) : drivingN;', 'return drivingN;'],
 ['M90 a turning car reaches the far cliff through 0', 'vehicleDynamics.ts', ' && signWithDeadband(v0) * vb >= 0', ''],
 ['M91 a turning car runs through 0 after the near cliff', 'vehicleDynamics.ts', 'v2Unconstrained * vb < 0 ? 0 : v2Unconstrained', 'v2Unconstrained'],
 ['M92 ICE loses at the EV efficiency', 'simulationStore.ts', 'iceGears: GearLoad = { efficiency: ICE_DRIVETRAIN_EFFICIENCY', 'iceGears: GearLoad = { efficiency: EV_DRIVETRAIN_EFFICIENCY'],
 // M93–M150 (P3, #141, ADR 0014): the traction limit: how it is worked out, what the cars do with it, what the view says.
 ['M93 all wheels count as driven', 'traction.ts', "traction.frictionCoefficient * (car === 'ev' ? traction.evDrivenAxleShare : traction.iceDrivenAxleShare) *", 'traction.frictionCoefficient *'],
 ['M94 the cars swap their axle shares', 'traction.ts', "(car === 'ev' ? traction.evDrivenAxleShare", "(car === 'ice' ? traction.evDrivenAxleShare"],
 ['M95 grip ignores the slope', 'traction.ts', 'const gripN = flatGripN * slopeForces(gradePercent, vehicle).cos;', 'const gripN = flatGripN;'],
 ['M96 grip shown ignores the slope', 'traction.ts', 'now.gripLimitN = flatGripN * slopeForces(gradePercent, vehicle).cos;', 'now.gripLimitN = flatGripN;'],
 ['M97 grip from the equivalent mass', 'traction.ts', '* vehicle.massKg * vehicle.gravityMps2', '* (vehicle.massKg + params.inertia.wheelsKgM2 / (r * r)) * vehicle.gravityMps2'],
 ['M98 limit on the force at the wheels instead of the road', 'traction.ts', 'gripN + drivenWheelsKg * a', 'gripN'],
 ['M99 undriven wheels forgotten', 'traction.ts', 'scratch, vehicle.massKg + undrivenWheelsKg).accelerationMps2', 'scratch, vehicle.massKg).accelerationMps2'],
 ['M100 direction asked for ignored', 'traction.ts', 'const direction = Math.sign(requestedNm);', 'const direction = Math.abs(Math.sign(requestedNm));'],
 ['M101 no floor at zero torque', 'traction.ts', 'Math.max(0, drivingN + efficiency * gearedMassKg * a) * r', '(drivingN + efficiency * gearedMassKg * a) * r'],
 ['M102 against the motion the loss counts once', 'traction.ts', 'wheelsN * efficiency * efficiency', 'wheelsN * efficiency'],
 ['M103 against the motion the loss is forgotten', 'traction.ts', 'motion >= 0 ? wheelsN : wheelsN * efficiency * efficiency', 'wheelsN'],
 ['M104 geared inertia forgotten', 'traction.ts', 'drivingN + efficiency * gearedMassKg * a', 'drivingN'],
 ['M105 geared inertia without the loss', 'traction.ts', 'drivingN + efficiency * gearedMassKg * a', 'drivingN + gearedMassKg * a'],
 ['M106 at rest always the driving direction', 'traction.ts', 'direction * v || a;', 'direction * v;'],
 ['M107 direction of the loss from the acceleration', 'traction.ts', 'direction * v || a;', 'a;'],
 ['M108 meeting the limit exactly does not count', 'traction.ts', 'direction * requestedNm >= ceilingNm', 'direction * requestedNm > ceilingNm'],
 ['M109 flag without a cut', 'traction.ts', 'return answer.isLimited ? direction * ceilingNm : requestedNm;', 'return requestedNm;'],
 ['M110 always at the grip limit', 'traction.ts', 'return answer.isLimited ? direction * ceilingNm : requestedNm;', 'return direction * ceilingNm;'],
 ['M111 asking for nothing can be limited', 'traction.ts', 'if (direction === 0) return requestedNm;', ''],
 ['M112 air resistance picks a direction at rest', 'traction.ts', 'const v = signWithDeadband(velocityMps) === 0 ? 0 : velocityMps;', 'const v = velocityMps;'],
 ['M113 held at the cliff counts as limited', 'traction.ts', 'answer.isLimited && !isHeld', 'answer.isLimited'],
  ['M114 held at the cliff the view hides what was asked', 'traction.ts', 'asked.isCut = answer.isLimited || isHeld;', 'asked.isCut = answer.isLimited;'],
 ['M115 road force shown includes the driven wheels', 'traction.ts', ' - drivenWheelsKg * forces.accelerationMps2 + 0', ''],
 ['M116 the view is never emptied', 'traction.ts', 'Object.assign(now, NOTHING_MEASURED);', ''],
 ['M117 clutch heat from the torque asked for', 'drivetrain.ts', "if (state.clutchState === 'slipping') state.clutchSlipPowerW = engineTorque * rpmToRadPerS(state.engineRpm - state.inputShaftRpm);", ''],
 ['M118 engine readout shows the torque asked for', 'drivetrain.ts', 'engineTorque = deliveredNm / (ratio * ICE_DRIVETRAIN_EFFICIENCY * direction);', ''],
 ['M119 limit uses the mass from before the clutch decision', 'simulationStore.ts', 'gearedKg, iceAnswer', 'iceGears.gearedMassKg, iceAnswer'],
 ['M120 event probe without the limit', 'simulationStore.ts', 'stepIceDrivetrain(iceProbe, input)', 'stepIceDrivetrain(iceProbe, { ...input, limitWheelTorque: undefined })'],
  ['M121 below the cliff not limited', 'simulationStore.ts', 'evBoundary.insideWheelTorqueNm = cut(evBoundary.insideWheelTorqueNm, vb, evAnswers.inside);', ''],
  ['M122 above the cliff not limited', 'simulationStore.ts', 'evBoundary.outsideWheelTorqueNm = cut(evBoundary.outsideWheelTorqueNm, vb, evAnswers.outside);', ''],
  ['M123 cliff limited at the speed of the step’s start', 'simulationStore.ts', 'cut(evBoundary.insideWheelTorqueNm, vb,', 'cut(evBoundary.insideWheelTorqueNm, state.ev.velocityMps,'],
  ['M124 always the forward cliff', 'simulationStore.ts', 'cut(evBoundary.insideWheelTorqueNm, vb,', 'cut(evBoundary.insideWheelTorqueNm, Math.abs(vb),'],
  ['M125 motor readout shows the torque asked for', 'drivetrain.ts', 'deliveredNm === requestedNm ? requestedTorqueNm : evMotorTorqueNm(deliveredNm, direction)', 'requestedTorqueNm'],
  ['M126 motor current from the torque asked for', 'drivetrain.ts', 'getEvElectromagneticsAtTorque(state.motorRpm, state.motorTorqueNm,', 'getEvElectromagneticsAtTorque(state.motorRpm, requestedTorqueNm,'],
 ['M127 after the cliff the motor readout is not cut', 'simulationStore.ts', "const torque = evAnswers[inside ? 'inside' : 'outside'].isLimited ? evMotorTorqueNm(res.wheelTorqueNm, selectorDirection(selector)) : requestedNm;", 'const torque = requestedNm;'],
 ['M128 EV view claims the whole step', 'simulationStore.ts', 'dt - cutAtS, ev.isBoundaryHeld', 'dt, ev.isBoundaryHeld'],
 ['M129 EV view after a crossing uses the answer from the start', 'simulationStore.ts', "side === 'outside' ? evAnswers.outside : evAnswers.inside", 'evAnswers.start'],
 ['M130 ICE view keeps an old answer', 'simulationStore.ts', 'iceAnswer.isLimited = false;', ''],
 ['M131 ICE view shows the delivered torque as asked', 'simulationStore.ts', 'if (!iceAnswer.isLimited) return ice.engineTorqueNm;', 'return ice.engineTorqueNm;'],
 ['M132 Reset leaves the view', 'simulationStore.ts', 'clearTraction();\n      setIceMass', 'setIceMass'],
 ['M133 a speed jump leaves the view', 'simulationStore.ts', 'clearTraction(); // no force led to this speed', ''],
 ['M134 torque that was cut is booked as driveline loss', 'simulationStore.ts', 'limiter.record(answer, ev.requestedTorqueNm,', 'evLedger.drivelineLossJ += Math.abs((evAnswers.start.requestedNm - ev.wheelTorqueNm) * ev.velocityMps) * dt; limiter.record(answer, ev.requestedTorqueNm,'],
 ['M135 all wheels’ inertia on the driven axle', 'traction.ts', 'params.inertia.wheelsKgM2 / 2 / (r * r);\n  const undrivenWheelsKg = drivenWheelsKg;', 'params.inertia.wheelsKgM2 / (r * r);\n  const undrivenWheelsKg = 0;'],
 ['M136 ICE view claims the whole step', 'simulationStore.ts', 'iceGears.gearedMassKg, h);', 'iceGears.gearedMassKg, dt);'],
 ['M137 limit applied while switched off', 'traction.ts', 'if (!traction.enabled) return null;', ''],
 ['M138 after the 18,000 rpm cliff the motor readout is not cut', 'simulationStore.ts', "const torque = evAnswers[inside ? 'inside' : 'outside'].isLimited", "const torque = !c.fieldWeakening && evAnswers[inside ? 'inside' : 'outside'].isLimited"],
  ['M139 cliff torque asked for at the start speed, not at the cliff', 'vehicleDynamics.ts', 'reachBoundary(boundary, vb)) return', 'reachBoundary(boundary, v0)) return'],
 // The speed-ups: what is kept between questions must follow every input.
 // (Their code moved some earlier mutants; M124 and M139 became the nearest faults the new shape allows.)
 ['M140 the kept ceiling ignores a new direction', 'traction.ts', 'direction === last.direction && ', ''],
 ['M141 the kept ceiling ignores a new speed', 'traction.ts', 'v === last.v && ', ''],
 ['M142 the kept ceiling ignores a new slope', 'traction.ts', 'gradePercent === last.gradePercent && ', ''],
 ['M143 the kept ceiling ignores a new geared mass', 'traction.ts', ' && gearedMassKg === last.gearedMassKg', ''],
 ['M144 the kept Equivalent Mass ignores a new gear', 'simulationStore.ts', 'if (k.gear !== gear || ', 'if ('],
 ['M145 the kept Equivalent Mass ignores a shift', 'simulationStore.ts', 'k.isShifting !== isShifting || ', ''],
 ['M146 the kept Equivalent Mass ignores the clutch', 'simulationStore.ts', 'k.clutchState !== clutchState || ', ''],
 ['M147 the kept Equivalent Mass ignores a new speed', 'simulationStore.ts', 'k.velocityMps !== velocityMps || ', ''],
 ['M148 the kept Equivalent Mass ignores the selector', 'simulationStore.ts', 'iceEquivalentFor !== selector', 'iceEquivalentFor === undefined'],
 ['M149 an emptied view still works out the last request', 'traction.ts', '      asked.isCut = false;\n', ''],
 ['M150 no check whether the limit left a jump', 'vehicleDynamics.ts', 'return boundary.insideWheelTorqueNm !== boundary.outsideWheelTorqueNm;\n', 'return true;\n'],
];

/** Applies one mutant to source text; throws unless `find` occurs exactly once. */
export function applyMutant(source, [name, , find, replace]) {
  const count = source.split(find).length - 1;
  if (count !== 1) throw new Error(`${name}: pattern found ${count} times, expected 1`);
  return source.replace(find, replace);
}

/**
 * The tests that use the whole-state fingerprint (P1's characterisation tests), by
 * file and exact title. They are classified, and excluded by --without-fingerprint,
 * by this list alone, so a dedicated test in the same file still counts as dedicated.
 * scripts/__tests__/mutation-probe.test.mjs checks every entry still exists.
 */
export const FINGERPRINT_TESTS = [
  ['params.test.ts', 'characterisation: no params reproduces the pinned default fingerprint of every state leaf after every step'],
  ['params.test.ts', 'params: {} and every default spelled out give the same fingerprint'],
  ['params.test.ts', 'the same overrides give a bit-identical trace'],
  // B9 (#83): hash pins of the EV and the locked-4th ICE trace, fingerprints by construction.
  // P2 (#117): the same trace with the illustrative inertias.
  ['rotatingInertia.test.ts', 'characterisation: the illustrative inertias reproduce their pinned fingerprint'],
  // P3 (#141): with the traction limit on.
  ['tractionFingerprint.test.ts', 'characterisation: limited cars without inertias reproduce their pinned fingerprint'],
  ['tractionFingerprint.test.ts', 'characterisation: limited cars with the illustrative inertias reproduce their pinned fingerprint'],
  ['shiftEvent.test.ts', 'characterisation: every EV state leaf after every step of every trace scenario'],
  ['shiftEvent.test.ts', 'characterisation: every ICE state leaf after every step of the locked-4th scenario (no upshift)'],
];
const isFingerprintTest = (fileName, title) => FINGERPRINT_TESTS.some(([f, t]) => f === fileName && t === title);
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A Vitest -t pattern that matches every test except the fingerprint tests. */
export const WITHOUT_FINGERPRINT_PATTERN = `^(?!.*(?:${FINGERPRINT_TESTS.map(([, t]) => escapeRegExp(t)).join('|')})$)`;
const RUN_TIMEOUT_MS = 10 * 60 * 1000;

/**
 * Mutants shown to be equivalent (no observable behaviour can differ), each with
 * its justification. M8 was re-assessed as not equivalent (Wave 2 retro W2-2),
 * and M41 (event cap 4 → 1), once thought equivalent, is not: a shift already
 * running can end inside a step that then reaches the next onset (owner's
 * reproduction on 9732d36; test in eventBoundaries.test.ts).
 */
export const EQUIVALENT = {
  // Beyond either cliff the motor gives 0 N·m (powertrains.ts, both modes), and 0 is never limited.
  // The line stays, so that a motor with torque left beyond its cliff cannot slip past the limit.
  M122: 'the torque beyond the cliff is 0 in both modes, and a request of 0 passes the limiter unchanged',
};

/**
 * Classifies one Vitest JSON report (or its absence) into the R20.7 classes.
 * `report` is the parsed `--reporter=json` output, or null when none was written.
 */
export function classifyRun(name, report, exit = { code: 0, stderr: '' }) {
  if (exit.timedOut) return { kind: 'INVALID', reason: 'timed out', failed: [] };
  if (!report || typeof report !== 'object' || !Array.isArray(report.testResults)) {
    return { kind: 'INVALID', reason: `no JSON report (exit ${exit.code}${exit.signal ? `, ${exit.signal}` : ''}): ${firstLines(exit.stderr)}`, failed: [] };
  }
  const brokenFiles = report.testResults
    .filter((f) => f.status === 'failed' && !(f.assertionResults ?? []).some((a) => a.status === 'failed'))
    .map((f) => `${f.name.split('/').pop()}: ${String(f.message ?? '').split('\n')[0]}`);
  const failed = [];
  const dedicated = [];
  for (const f of report.testResults) {
    const fileName = f.name.split('/').pop();
    for (const a of f.assertionResults ?? []) {
      if (a.status !== 'failed') continue;
      const label = `${fileName} > ${a.fullName ?? a.title}`;
      failed.push(label);
      if (!isFingerprintTest(fileName, a.title)) dedicated.push(label);
    }
  }
  // Only failing assertions count as kills. A file that fails to load counts for
  // nothing; with no failing assertion anywhere, a load failure, a non-zero exit
  // (for example an unhandled error) or an empty run makes the run INVALID.
  const loadNote = brokenFiles.length > 0 ? `files that failed to load (not counted): ${brokenFiles.join('; ')}` : '';
  if (failed.length === 0 && brokenFiles.length > 0) return { kind: 'INVALID', reason: loadNote, failed };
  if (!(report.numTotalTests > 0)) return { kind: 'INVALID', reason: 'no tests ran', failed };
  if (failed.length === 0 && (exit.code !== 0 || report.success === false)) {
    return { kind: 'INVALID', reason: `no assertion failed but the run did (exit ${exit.code}): ${firstLines(exit.stderr)}`, failed };
  }
  if (failed.length === 0) {
    const id = name.split(' ')[0];
    return EQUIVALENT[id] ? { kind: 'EQUIVALENT', reason: EQUIVALENT[id], failed } : { kind: 'SURVIVED', reason: '', failed };
  }
  return { kind: dedicated.length > 0 ? 'DEDICATED' : 'FINGERPRINT-ONLY', reason: loadNote, failed, dedicated };
}

function firstLines(text, n = 3) {
  return String(text ?? '').split('\n').filter((l) => l.trim() !== '').slice(0, n).join(' / ');
}

function runVitest(root, withoutFingerprint) {
  const dir = mkdtempSync(join(tmpdir(), 'mutation-probe-'));
  const out = join(dir, 'report.json');
  const args = ['vitest', 'run', '--reporter=json', `--outputFile=${out}`];
  if (withoutFingerprint) args.push('--testNamePattern', WITHOUT_FINGERPRINT_PATTERN);
  const exit = { code: 0, signal: null, stderr: '', timedOut: false };
  try {
    execFileSync('npx', args, { cwd: root, stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
  } catch (error) {
    // A failing test exits non-zero and the report says why; a crash leaves no report.
    exit.code = error.status ?? -1;
    exit.signal = error.signal ?? null;
    exit.stderr = String(error.stderr ?? '');
    exit.timedOut = error.code === 'ETIMEDOUT';
  }
  let report = null;
  try {
    report = JSON.parse(readFileSync(out, 'utf8'));
  } catch {
    report = null;
  }
  rmSync(dir, { recursive: true, force: true });
  return { report, exit };
}

function main(...argv) {
  const [root, onlyList] = argv.filter((a) => !a.startsWith('--'));
  const rest = argv.filter((a) => a.startsWith('--'));
  if (!root) throw new Error('usage: node scripts/mutation-probe.mjs <clean worktree> [M1,M2,...] [--without-fingerprint] [--json=out.json]');
  const withoutFingerprint = rest.includes('--without-fingerprint');
  const jsonOut = rest.find((a) => a.startsWith('--json='))?.slice('--json='.length);
  const dirty = execFileSync('git', ['status', '--porcelain', '--', PHYSICS_DIR], { cwd: root, encoding: 'utf8' });
  if (dirty.trim() !== '') throw new Error(`refusing to run: ${PHYSICS_DIR} has uncommitted changes in ${root}`);
  const base = runVitest(root, withoutFingerprint);
  const baseline = classifyRun('baseline', base.report, base.exit);
  if (baseline.kind !== 'SURVIVED') throw new Error(`the unmutated suite must pass first: ${baseline.kind} ${baseline.reason} ${baseline.failed.join('; ')}`);
  const only = onlyList ? new Set(onlyList.split(',')) : null;
  const rows = [];
  for (const mutant of MUTANTS) {
    const [name, file] = mutant;
    if (only && !only.has(name.split(' ')[0])) continue;
    const path = join(root, PHYSICS_DIR, file);
    const original = readFileSync(path, 'utf8');
    writeFileSync(path, applyMutant(original, mutant));
    let result;
    try {
      const run = runVitest(root, withoutFingerprint);
      result = classifyRun(name, run.report, run.exit);
    } finally {
      writeFileSync(path, original);
    }
    rows.push({ name, ...result });
    const detail = result.kind === 'DEDICATED' ? `${result.dedicated.length} dedicated, e.g. ${result.dedicated[0]}${result.reason ? ` [${result.reason}]` : ''}` : result.reason || `${result.failed.length} failed`;
    console.log(`${name.padEnd(45)} | ${result.kind.padEnd(16)} | ${detail}`);
  }
  const count = (k) => rows.filter((r) => r.kind === k).length;
  console.log(`\n${withoutFingerprint ? 'fingerprint tests skipped; ' : ''}DEDICATED ${count('DEDICATED')}, FINGERPRINT-ONLY ${count('FINGERPRINT-ONLY')}, SURVIVED ${count('SURVIVED')}, EQUIVALENT ${count('EQUIVALENT')}, INVALID ${count('INVALID')}`);
  if (jsonOut) writeFileSync(jsonOut, `${JSON.stringify(rows, null, 1)}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(...process.argv.slice(2));
