// Hand mutation probe for src/physics (Wave 0 retro F-7, Wave 1 retro W1-3).
//
// Each mutant is one exact string patch: [name, file under src/physics/, find, replace].
// `find` must occur exactly once in its file; scripts/__tests__/mutation-probe.test.mjs
// checks that on every CI run, so a PR that moves a patched line must update the
// mutant in the same PR and say so. Keep the 40 original mutants (T0 descriptions,
// rebuilt at b47965f) so kill counts stay comparable between waves; add new ones at
// the end with new numbers.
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
//   INVALID           the runner crashed, no tests ran, or test files failed to load and
//                     no assertion failed anywhere; never counted as a kill. A file that
//                     fails to load never counts towards a kill in any class.
// --without-fingerprint excludes every test file that uses the fingerprint, to show
// the dedicated tests kill each mutant on their own.
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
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
 ['M33 wheel angle sign', 'simulationStore.ts', 'vehicle.wheelAngleRad + (vehicle.velocityMps', 'vehicle.wheelAngleRad - (vehicle.velocityMps'],
 ['M34 rotor angle drop dt', 'simulationStore.ts', 'rpmToRadPerS(evMotorRpm(ev.velocityMps)) * dt)', 'rpmToRadPerS(evMotorRpm(ev.velocityMps)))'],
 ['M35 sign reversal clamp removed', 'vehicleDynamics.ts', 'if (s0 !== 0 && signWithDeadband(v1) !== s0) v1 = 0;', ''],
 ['M36 v1 uses accel*step*0.5', 'vehicleDynamics.ts', 'let v1 = v0 + finiteOr(accelerationMps2, 0) * step;', 'let v1 = v0 + finiteOr(accelerationMps2, 0) * step * 0.5;'],
 ['M37 ICE peak torque 360->380', 'powertrains.ts', 'ICE_PEAK_TORQUE_NM = 360', 'ICE_PEAK_TORQUE_NM = 380'],
 ['M38 downshift threshold 2000->1500', 'drivetrain.ts', 'ICE_DOWNSHIFT_RPM = 2_000', 'ICE_DOWNSHIFT_RPM = 1_500'],
 ['M39 gear ratio 2nd 2.4->2.0', 'drivetrain.ts', '[3.8, 2.4, 1.7', '[3.8, 2.0, 1.7'],
 ['M40 air density 1.225->1.0', 'vehicleDynamics.ts', 'airDensityKgM3: 1.225', 'airDensityKgM3: 1.0'],
];

/** Applies one mutant to source text; throws unless `find` occurs exactly once. */
export function applyMutant(source, [name, , find, replace]) {
  const count = source.split(find).length - 1;
  if (count !== 1) throw new Error(`${name}: pattern found ${count} times, expected 1`);
  return source.replace(find, replace);
}

/** Test files that use the whole-state fingerprint (P1's characterisation test). */
export const FINGERPRINT_FILES = ['src/physics/__tests__/params.test.ts'];
const FINGERPRINT_TEST = /fingerprint/i;

/**
 * Mutants shown to be equivalent (no observable behaviour can differ), each with
 * its justification. Empty: M8 was re-assessed as not equivalent (Wave 2 retro W2-2).
 */
export const EQUIVALENT = {};

/**
 * Classifies one Vitest JSON report (or its absence) into the R20.7 classes.
 * `report` is the parsed `--reporter=json` output, or null when none was written.
 */
export function classifyRun(name, report) {
  if (!report || typeof report !== 'object' || !Array.isArray(report.testResults)) {
    return { kind: 'INVALID', reason: 'no JSON report (runner crashed?)', failed: [] };
  }
  const brokenFiles = report.testResults
    .filter((f) => f.status === 'failed' && !(f.assertionResults ?? []).some((a) => a.status === 'failed'))
    .map((f) => `${f.name.split('/').pop()}: ${String(f.message ?? '').split('\n')[0]}`);
  const failed = report.testResults.flatMap((f) =>
    (f.assertionResults ?? []).filter((a) => a.status === 'failed').map((a) => `${f.name.split('/').pop()} > ${a.fullName ?? a.title}`),
  );
  // A file that fails to load is not a kill: only failing assertions are. With no
  // failing assertion anywhere, a load failure or an empty run makes the run INVALID.
  const loadNote = brokenFiles.length > 0 ? `files that failed to load (not counted): ${brokenFiles.join('; ')}` : '';
  if (failed.length === 0 && brokenFiles.length > 0) return { kind: 'INVALID', reason: loadNote, failed };
  if (!(report.numTotalTests > 0)) return { kind: 'INVALID', reason: 'no tests ran', failed };
  if (failed.length === 0) {
    const id = name.split(' ')[0];
    return EQUIVALENT[id] ? { kind: 'EQUIVALENT', reason: EQUIVALENT[id], failed } : { kind: 'SURVIVED', reason: '', failed };
  }
  const dedicated = failed.filter((t) => !FINGERPRINT_TEST.test(t));
  return { kind: dedicated.length > 0 ? 'DEDICATED' : 'FINGERPRINT-ONLY', reason: loadNote, failed, dedicated };
}

function runVitest(root, withoutFingerprint) {
  const out = join(root, '.mutation-probe-report.json');
  rmSync(out, { force: true });
  const args = ['vitest', 'run', '--reporter=json', `--outputFile=${out}`];
  if (withoutFingerprint) for (const f of FINGERPRINT_FILES) args.push('--exclude', f);
  try {
    execFileSync('npx', args, { cwd: root, stdio: 'ignore' });
  } catch {
    // A failing test exits non-zero; the report says why. A crash leaves no report.
  }
  let report = null;
  try {
    report = JSON.parse(readFileSync(out, 'utf8'));
  } catch {
    report = null;
  }
  rmSync(out, { force: true });
  return report;
}

function main(root, ...rest) {
  if (!root) throw new Error('usage: node scripts/mutation-probe.mjs <clean worktree> [M1,M2,...] [--without-fingerprint] [--json=out.json]');
  const withoutFingerprint = rest.includes('--without-fingerprint');
  const jsonOut = rest.find((a) => a.startsWith('--json='))?.slice('--json='.length);
  const onlyList = rest.find((a) => !a.startsWith('--'));
  const dirty = execFileSync('git', ['status', '--porcelain', '--', PHYSICS_DIR], { cwd: root, encoding: 'utf8' });
  if (dirty.trim() !== '') throw new Error(`refusing to run: ${PHYSICS_DIR} has uncommitted changes in ${root}`);
  const baseline = classifyRun('baseline', runVitest(root, withoutFingerprint));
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
      result = classifyRun(name, runVitest(root, withoutFingerprint));
    } finally {
      writeFileSync(path, original);
    }
    rows.push({ name, ...result });
    const detail = result.kind === 'DEDICATED' ? `${result.dedicated.length} dedicated, e.g. ${result.dedicated[0]}${result.reason ? ` [${result.reason}]` : ''}` : result.reason || `${result.failed.length} failed`;
    console.log(`${name.padEnd(45)} | ${result.kind.padEnd(16)} | ${detail}`);
  }
  const count = (k) => rows.filter((r) => r.kind === k).length;
  console.log(`\n${withoutFingerprint ? 'fingerprint files excluded; ' : ''}DEDICATED ${count('DEDICATED')}, FINGERPRINT-ONLY ${count('FINGERPRINT-ONLY')}, SURVIVED ${count('SURVIVED')}, EQUIVALENT ${count('EQUIVALENT')}, INVALID ${count('INVALID')}`);
  if (jsonOut) writeFileSync(jsonOut, `${JSON.stringify(rows, null, 1)}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(...process.argv.slice(2));
