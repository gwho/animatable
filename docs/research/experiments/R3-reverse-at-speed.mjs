#!/usr/bin/env node
// R3 experiment: what does the production physics do when R is selected at 100 km/h
// with full throttle, for the ICE and the EV?
//
// Standalone Node >= 22, no dependencies. Never writes into src/.
//
// Production comparison: the script first builds src/physics read-only into a fresh
// temporary directory with exactly
//
//   npx tsc src/physics/index.ts --ignoreConfig --outDir <tmpdir> --module commonjs --target es2022
//
// and require()s the CommonJS output from there. Set R3_BUILD_DIR=<dir> to reuse a
// directory you built yourself with that command.
//
// Every "expected" value below is computed by an independent re-implementation of the
// equations in section 4 of R3-reverse-inhibit-at-speed.md (no production import), so a
// PASS means production matches the hand model, i.e. the reproduction of the current
// (buggy) behaviour is confirmed. Exit code 1 on any FAIL.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

// ---------------------------------------------------------------------------
// 1. Read-only production build into a temp dir
// ---------------------------------------------------------------------------
let buildDir = process.env.R3_BUILD_DIR;
if (!buildDir) {
  buildDir = mkdtempSync(join(tmpdir(), 'r3-physics-'));
  execFileSync(
    'npx',
    ['tsc', 'src/physics/index.ts', '--ignoreConfig', '--outDir', buildDir, '--module', 'commonjs', '--target', 'es2022'],
    { cwd: repoRoot, stdio: 'inherit' },
  );
}
// Make sure Node treats the emitted .js as CommonJS regardless of any parent package.json.
if (!existsSync(join(buildDir, 'package.json'))) writeFileSync(join(buildDir, 'package.json'), '{"type":"commonjs"}\n');
const require = createRequire(join(buildDir, 'index.js'));
const P = require(join(buildDir, 'index.js'));

// ---------------------------------------------------------------------------
// 2. Independent constants (copied by hand from the investigated SHA; checked below)
// ---------------------------------------------------------------------------
const C = {
  m: 1650, cd: 0.28, A: 2.3, rho: 1.225, crr: 0.012, g: 9.81, r: 0.32,
  iceReverse: 3.4, iceFinal: 3.5, iceEta: 0.88, iceIdleRpm: 800, iceLaunchRpmMax: 2800,
  iceIdleTq: 180, icePeakTq: 360, icePeakRpm: 3800,
  evRatio: 9.0, evEta: 0.95, evStallTq: 400, evBaseRpm: 4500, evMaxRpm: 18000,
};
const rpm2rad = (rpm) => (rpm * 2 * Math.PI) / 60;
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ICE full-load torque, only the 800..3800 rpm branch is needed (slip speed 2800 rpm).
const iceTq = (rpm) => C.iceIdleTq + (C.icePeakTq - C.iceIdleTq) * smoothstep(C.iceIdleRpm, C.icePeakRpm, rpm);
const evBasePowerW = C.evStallTq * rpm2rad(C.evBaseRpm);
const evTq = (rpm, fw) => {
  const n = Math.abs(rpm);
  if (n <= C.evBaseRpm) return C.evStallTq;
  if (!fw || n > C.evMaxRpm) return 0;
  return evBasePowerW / rpm2rad(n);
};
const resistN = (v) => 0.5 * C.rho * C.cd * C.A * v * Math.abs(v) + Math.sign(v) * C.crr * C.m * C.g;

// Reference integrator: RK4 at 1e-4 s with linear interpolation of the v = 0 crossing.
function referenceStop(wheelTorqueOfV) {
  const h = 1e-4;
  let v = 100 / 3.6; let x = 0; let t = 0;
  const acc = (vv) => (wheelTorqueOfV(vv) / C.r - resistN(vv)) / C.m;
  while (v > 0 && t < 60) {
    const k1 = acc(v); const k2 = acc(v + 0.5 * h * k1); const k3 = acc(v + 0.5 * h * k2); const k4 = acc(v + h * k3);
    const vn = v + (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    if (vn <= 0) { const f = v / (v - vn); x += 0.5 * v * f * h; t += f * h; v = 0; break; }
    x += 0.5 * (v + vn) * h; t += h; v = vn;
  }
  return { t, x };
}

// ---------------------------------------------------------------------------
// 3. Check harness
// ---------------------------------------------------------------------------
let failures = 0;
const rows = [];
function check(id, what, expected, actual, tol, unit) {
  const ok = typeof expected === 'boolean' ? expected === actual : Math.abs(actual - expected) <= tol;
  if (!ok) failures += 1;
  const fmt = (x) => (typeof x === 'boolean' ? String(x) : Number(x).toFixed(4));
  rows.push(`${ok ? 'PASS' : 'FAIL'}  ${id.padEnd(5)} ${what.padEnd(58)} expected ${fmt(expected).padStart(13)}  actual ${fmt(actual).padStart(13)}  tol ${typeof tol === 'number' ? Number(tol.toPrecision(4)) : '-'} ${unit}`);
}
function info(label, value) { rows.push(`INFO        ${label}: ${value}`); }

// Constants self-check against the production build (guards against a stale hand copy).
check('K1', 'VEHICLE_PARAMS.massKg', C.m, P.VEHICLE_PARAMS.massKg, 0, 'kg');
check('K2', 'ICE_REVERSE_RATIO * ICE_FINAL_DRIVE', C.iceReverse * C.iceFinal, P.ICE_REVERSE_RATIO * P.ICE_FINAL_DRIVE, 0, '-');
check('K3', 'EV_REDUCTION_RATIO', C.evRatio, P.EV_REDUCTION_RATIO, 0, '-');

// ---------------------------------------------------------------------------
// 4. Scenario: 100 km/h, throttle 1, D -> R, simulate 90 s at FIXED_DT (velocity also sampled at 8 s)
// ---------------------------------------------------------------------------
const V0 = 100 / 3.6;
function runScenario(fieldWeakening) {
  const store = P.createSimulationStore({ initialControls: { throttle: 1, gearSelector: 'D', fieldWeakening } });
  store.setVehicleSpeed(V0);
  store.setGearSelector('R');
  const s = store.getMutableState();
  const out = { ice: { trace: [] }, ev: { trace: [] } };
  const dt = P.FIXED_DT;
  let iceEnergyReported = 0; let iceEnergyTrue = 0;
  // Energy-consistent bookkeeping (review finding 3): road power absorbed at the wheels
  // |τ_w|·ω_w, the resistive work, and the lossless-back-driving clutch energy bound.
  let iceWheelAbsorbedJ = 0; let iceResistJ = 0; let iceEnergyBoundJ = 0;
  let prevIceX = 0;
  for (let i = 0; i < Math.round(90 / dt); i += 1) {
    const iceV = s.ice.velocityMps; const evV = s.ev.velocityMps;
    if (i === 0) prevIceX = s.ice.distanceM;
    store.step();
    const ice = s.ice; const ev = s.ev;
    if (i === 0) {
      // Input-shaft speed a rigid reverse gear train would impose (car still rolling forward).
      const omegaIn = -(iceV / C.r) * C.iceReverse * C.iceFinal;
      const omegaE = rpm2rad(ice.engineRpm);
      out.ice.first = {
        wheelTorqueNm: ice.wheelTorqueNm, accel: ice.accelerationMps2, engineTorqueNm: ice.engineTorqueNm,
        engineRpm: ice.engineRpm, inputShaftRpmReported: ice.inputShaftRpm, inputShaftRpmTrue: (omegaIn * 60) / (2 * Math.PI),
        slipReportedW: ice.clutchSlipPowerW, slipTrueW: Math.abs(ice.engineTorqueNm * (omegaE - omegaIn)), clutchState: ice.clutchState,
        // Upper bound: engine power + all road power the wheels absorb, no back-driving loss.
        slipBoundW: ice.engineTorqueNm * omegaE + Math.abs(ice.wheelTorqueNm) * (iceV / C.r),
      };
      const omegaM = rpm2rad(P.evMotorRpm(evV));
      // Physical shaft torque = |τ| * direction (production returns the magnitude and applies the sign at the wheel).
      const tauSigned = ev.motorTorqueNm * -1;
      out.ev.first = {
        wheelTorqueNm: ev.wheelTorqueNm, accel: ev.accelerationMps2, motorTorqueNm: ev.motorTorqueNm, motorRpm: ev.motorRpm,
        mechPowerW: tauSigned * omegaM, phaseSequence: ev.phaseSequence,
      };
    }
    if (iceV > 0 && ice.velocityMps <= 0 && out.ice.stop === undefined) out.ice.stop = { t: s.timeS, x: ice.distanceM };
    if (evV > 0 && ev.velocityMps <= 0 && out.ev.stop === undefined) out.ev.stop = { t: s.timeS, x: ev.distanceM };
    if (i === Math.round(8 / dt) - 1) { out.ice.vEnd = ice.velocityMps; out.ev.vEnd = ev.velocityMps; }
    if (ice.velocityMps > 0) {
      const omegaIn = -(ice.velocityMps / C.r) * C.iceReverse * C.iceFinal;
      iceEnergyReported += ice.clutchSlipPowerW * dt;
      iceEnergyTrue += Math.abs(ice.engineTorqueNm * (rpm2rad(ice.engineRpm) - omegaIn)) * dt;
    }
    if (iceV > 0) {
      // Semi-implicit Euler: the step's displacement is the new distance minus the old one.
      const dx = ice.distanceM - prevIceX;
      iceWheelAbsorbedJ += Math.abs(ice.wheelTorqueNm) / C.r * dx;
      iceResistJ += resistN(iceV) * dx;
      iceEnergyBoundJ += ice.engineTorqueNm * rpm2rad(ice.engineRpm) * dt + Math.abs(ice.wheelTorqueNm) / C.r * dx;
    }
    prevIceX = ice.distanceM;
  }
  out.ice.energyReportedJ = iceEnergyReported; out.ice.energyTrueJ = iceEnergyTrue;
  out.ice.wheelAbsorbedJ = iceWheelAbsorbedJ; out.ice.resistJ = iceResistJ; out.ice.energyBoundJ = iceEnergyBoundJ;
  out.ice.clutchEnergyJ = s.ice.clutchEnergyJ;
  return out;
}

const fw = runScenario(true);
const noFw = runScenario(false);

// --- Expected values (independent) -----------------------------------------
const iceT = iceTq(C.iceLaunchRpmMax);                               // 313.33 N·m at 2800 rpm slip speed
const iceWheel = -iceT * C.iceReverse * C.iceFinal * C.iceEta;        // −3281 N·m
const iceAccel0 = (iceWheel / C.r - resistN(V0)) / C.m;
const omegaE = rpm2rad(C.iceLaunchRpmMax);
const omegaIn0 = -(V0 / C.r) * C.iceReverse * C.iceFinal;
const slipReported = iceT * (omegaE - 0);                             // production uses coupled rpm = 0
const slipTrue = iceT * (omegaE - omegaIn0);                          // clutch-side kinematic figure; inherits F19 (η forward while power flows back)
const omegaW0 = V0 / C.r;
const slipBound = iceT * omegaE + Math.abs(iceWheel) * omegaW0;        // energy-consistent upper bound (lossless back-driving)
const slipEtaBack = iceT * omegaE + C.iceEta * Math.abs(iceWheel) * omegaW0; // η also applied on the way back from the wheels
const keV0 = 0.5 * C.m * V0 * V0;
const iceRef = referenceStop(() => iceWheel);                         // constant while v > 0 (coupled rpm stays 0)

const evRpm0 = ((V0 / C.r) * C.evRatio * 60) / (2 * Math.PI);
const evT0 = evTq(evRpm0, true);
const evWheel0 = -evT0 * C.evRatio * C.evEta;
const evAccel0 = (evWheel0 / C.r - resistN(V0)) / C.m;
const evMech0 = -evT0 * rpm2rad(evRpm0);
const evRef = referenceStop((v) => -evTq(((v / C.r) * C.evRatio * 60) / (2 * Math.PI), true) * C.evRatio * C.evEta);
const evRefNoFw = referenceStop((v) => -evTq(((v / C.r) * C.evRatio * 60) / (2 * Math.PI), false) * C.evRatio * C.evEta);

// ---------------------------------------------------------------------------
// 5. Report
// ---------------------------------------------------------------------------
console.log('R3 reverse-at-speed experiment');
console.log(`Node ${process.version}; production build dir ${buildDir}`);
console.log(`Inputs: v0 = ${V0.toFixed(4)} m/s (100 km/h), throttle = 1, grade = 0 %, iceGearMode = auto, iceClutchMode = auto-slip,`);
console.log(`        selector D -> R before the first step, dt = FIXED_DT = ${P.FIXED_DT.toFixed(6)} s, horizon 90 s; fieldWeakening on (EV-off case separate)`);
console.log('');

check('I1', 'ICE engine torque at slip speed 2800 rpm', iceT, fw.ice.first.engineTorqueNm, 0.01, 'N·m');
check('I2', 'ICE wheel torque in R at 100 km/h', iceWheel, fw.ice.first.wheelTorqueNm, 0.05, 'N·m');
check('I3', 'ICE initial acceleration', iceAccel0, fw.ice.first.accel, 1e-3, 'm/s²');
check('I4', 'ICE clutch slip power REPORTED (T·ω_e, Δω ignores ω_in<0)', slipReported, fw.ice.first.slipReportedW, 1, 'W');
check('I5', 'ICE clutch-side kinematic |T·(ω_e − ω_in)| (inherits F19)', slipTrue, fw.ice.first.slipTrueW, 1, 'W');
check('I5b', 'ICE slip power energy bound T·ω_e + |τ_w|·ω_w', slipBound, fw.ice.first.slipBoundW, 1, 'W');
check('I9', 'Wheel-absorbed road energy = KE − resistive work (to stop)', keV0 - fw.ice.resistJ, fw.ice.wheelAbsorbedJ, 0.01 * keV0, 'J');
check('I10', 'Kinematic road term T·G·d/r exceeds KE (violates balance)', true, iceT * C.iceReverse * C.iceFinal * fw.ice.stop.x / C.r > keV0, '-', '');
check('I6', 'ICE time to stop (prod dt=1/60 vs RK4 1e-4)', iceRef.t, fw.ice.stop.t, 2 * P.FIXED_DT, 's');
check('I7', 'ICE distance to stop', iceRef.x, fw.ice.stop.x, 0.01 * iceRef.x, 'm');
check('I8', 'ICE reverses after stopping (v < 0 at t = 8 s)', true, fw.ice.vEnd < 0, '-', '');
info('ICE clutchState / engineRpm / inputShaftRpm reported', `${fw.ice.first.clutchState} / ${fw.ice.first.engineRpm.toFixed(1)} rpm / ${fw.ice.first.inputShaftRpmReported.toFixed(1)} rpm`);
info('ICE input-shaft speed a rigid reverse train would impose', `${fw.ice.first.inputShaftRpmTrue.toFixed(1)} rpm`);
info('ICE slip power first step: reported / bound (lossless back-drive) / η back-drive / clutch-side kinematic (F19)', `${(fw.ice.first.slipReportedW / 1e3).toFixed(1)} / ${(slipBound / 1e3).toFixed(1)} / ${(slipEtaBack / 1e3).toFixed(1)} / ${(fw.ice.first.slipTrueW / 1e3).toFixed(1)} kW`);
info('ICE slip power ratio bound / reported, η back-drive / reported', `${(slipBound / fw.ice.first.slipReportedW).toFixed(2)} / ${(slipEtaBack / fw.ice.first.slipReportedW).toFixed(2)}`);
info('ICE clutch energy until stop: reported / bound / clutch-side kinematic (exceeds available energy)', `${(fw.ice.energyReportedJ / 1e3).toFixed(1)} / ${(fw.ice.energyBoundJ / 1e3).toFixed(1)} / ${(fw.ice.energyTrueJ / 1e3).toFixed(1)} kJ`);
info('ICE energy to stop: KE / wheel-absorbed / resistive / kinematic road term', `${(keV0 / 1e3).toFixed(1)} / ${(fw.ice.wheelAbsorbedJ / 1e3).toFixed(1)} / ${(fw.ice.resistJ / 1e3).toFixed(1)} / ${(iceT * C.iceReverse * C.iceFinal * fw.ice.stop.x / C.r / 1e3).toFixed(1)} kJ`);
info('ICE velocity at t = 8 s', `${fw.ice.vEnd.toFixed(3)} m/s (${(fw.ice.vEnd * 3.6).toFixed(2)} km/h)`);
console.log(rows.splice(0).join('\n'));
console.log('');

check('E1', 'EV motor speed at 100 km/h', evRpm0, fw.ev.first.motorRpm, 0.01, 'rpm');
check('E2', 'EV motor torque magnitude (field weakening, τ = P_base/ω)', evT0, fw.ev.first.motorTorqueNm, 0.01, 'N·m');
check('E3', 'EV wheel torque in R at 100 km/h', evWheel0, fw.ev.first.wheelTorqueNm, 0.05, 'N·m');
check('E4', 'EV initial acceleration', evAccel0, fw.ev.first.accel, 1e-3, 'm/s²');
check('E5', 'EV shaft mechanical power τ·ω (negative = absorbing)', evMech0, fw.ev.first.mechPowerW, 1, 'W');
check('E6', 'EV commands ACB while rotor turns forward (counter-rotating)', true, fw.ev.first.phaseSequence === 'ACB' && fw.ev.first.motorRpm > 0, '-', '');
check('E7', 'EV time to stop (FW on)', evRef.t, fw.ev.stop.t, 2 * P.FIXED_DT, 's');
check('E8', 'EV distance to stop (FW on)', evRef.x, fw.ev.stop.x, 0.01 * evRef.x, 'm');
check('E9', 'EV reverses after stopping (v < 0 at t = 8 s)', true, fw.ev.vEnd < 0, '-', '');
check('E10', 'EV time to stop (FW off: 0 N·m above 4500 rpm)', evRefNoFw.t, noFw.ev.stop.t, 2 * P.FIXED_DT, 's');
check('E11', 'EV distance to stop (FW off)', evRefNoFw.x, noFw.ev.stop.x, 0.01 * evRefNoFw.x, 'm');
info('EV phaseSequence after selecting R', fw.ev.first.phaseSequence);
info('EV mechanical power at first step', `${(fw.ev.first.mechPowerW / 1e3).toFixed(1)} kW (absorbing; DC-link electrical power not modelled, so regeneration vs plugging is undecidable from this sign)`);
info('EV velocity at t = 8 s', `${fw.ev.vEnd.toFixed(3)} m/s (${(fw.ev.vEnd * 3.6).toFixed(2)} km/h)`);
console.log(rows.splice(0).join('\n'));
console.log('');

// ---------------------------------------------------------------------------
// 6. Reference for the recommended behaviour (no production code involved):
//    R inhibited -> neutral, zero wheel torque, the car coasts on aero + rolling
//    resistance. Closed form for m·dv/dt = −(a + b·v²), checked against RK4.
// ---------------------------------------------------------------------------
const aN = C.crr * C.m * C.g;                 // rolling resistance force (N)
const bN = 0.5 * C.rho * C.cd * C.A;          // aero coefficient (N·s²/m²)
const coastTime = (v0, v1) => (C.m / Math.sqrt(aN * bN)) * (Math.atan(v0 * Math.sqrt(bN / aN)) - Math.atan(v1 * Math.sqrt(bN / aN)));
function rk4CoastTime(v0, v1) {
  const h = 1e-3; let v = v0; let t = 0;
  const acc = (vv) => -(aN + bN * vv * vv) / C.m;
  while (v > v1) {
    const k1 = acc(v); const k2 = acc(v + 0.5 * h * k1); const k3 = acc(v + 0.5 * h * k2); const k4 = acc(v + h * k3);
    const vn = v + (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    if (vn <= v1) { t += h * (v - v1) / (v - vn); break; }
    v = vn; t += h;
  }
  return t;
}
const vEv = 8 / 3.6; const vIce = 0.5;
check('C1', 'Coast 100 km/h -> 8 km/h (EV threshold option), closed form vs RK4', coastTime(V0, vEv), rk4CoastTime(V0, vEv), 0.01, 's');
check('C2', 'Coast 100 km/h -> 0.5 m/s (ICE threshold option), closed form vs RK4', coastTime(V0, vIce), rk4CoastTime(V0, vIce), 0.01, 's');
info('Initial coast deceleration at 100 km/h in N', `${(-(aN + bN * V0 * V0) / C.m).toFixed(4)} m/s²`);
info('Coast-down time 100 km/h -> 8 km/h / -> 0.5 m/s (no brakes)', `${coastTime(V0, vEv).toFixed(2)} s / ${coastTime(V0, vIce).toFixed(2)} s`);
console.log(rows.splice(0).join('\n'));
console.log('');

console.log('Summary (production, dt = 1/60 s):');
console.log(`  ICE: wheel torque ${fw.ice.first.wheelTorqueNm.toFixed(1)} N·m, a0 ${fw.ice.first.accel.toFixed(3)} m/s², stop at ${fw.ice.stop.t.toFixed(3)} s after ${fw.ice.stop.x.toFixed(2)} m, then reverses`);
console.log(`  EV (FW on):  wheel torque ${fw.ev.first.wheelTorqueNm.toFixed(1)} N·m, a0 ${fw.ev.first.accel.toFixed(3)} m/s², stop at ${fw.ev.stop.t.toFixed(3)} s after ${fw.ev.stop.x.toFixed(2)} m, then reverses`);
console.log(`  EV (FW off): stop at ${noFw.ev.stop.t.toFixed(3)} s after ${noFw.ev.stop.x.toFixed(2)} m`);
console.log(`  Reference (RK4, 1e-4 s): ICE ${iceRef.t.toFixed(3)} s / ${iceRef.x.toFixed(2)} m; EV FW on ${evRef.t.toFixed(3)} s / ${evRef.x.toFixed(2)} m; EV FW off ${evRefNoFw.t.toFixed(3)} s / ${evRefNoFw.x.toFixed(2)} m`);
console.log('');
console.log(failures === 0 ? 'ALL CHECKS PASS' : `${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
