#!/usr/bin/env node
// R4 experiment: how much do rotating parts add to the workbench car's inertia, and how
// sure can we be? Standalone Node >= 22, no dependencies. Never writes into src/.
//
// Prints:
//   1. the constants it uses, each checked against the production build;
//   2. equivalent mass per gear for the LOW / ILLUSTRATIVE / HIGH parameter sets of R4 §9;
//   3. the passenger-car empirical mass factor quoted in R4 §9 (Wong, excerpt only) for comparison;
//   4. the ETW cross-check of R4 §4.4 (40 CFR 1066.410(h)(1));
//   5. the 1->2 upshift and launch lock-up energies of R4 §7 (corrected 2026-12-21);
//   6. an independent EV 0-100 km/h model, validated against production with no rotating
//      inertia, then re-run with m_eq for each set (EV only: the EV has no clutch, so m_eq is
//      constant; the ICE needs feat P2's event handling and is measured in that PR, not here).
//
// Production comparison: builds src/physics read-only into a temp dir with
//   npx tsc src/physics/index.ts --ignoreConfig --outDir <tmpdir> --module commonjs --target es2022
// Set R4_BUILD_DIR=<dir> to reuse a build. Exit code 1 on any FAIL.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
// Resolve a relative override: createRequire needs an absolute path.
let buildDir = process.env.R4_BUILD_DIR ? resolve(process.env.R4_BUILD_DIR) : undefined;
if (!buildDir) {
  buildDir = mkdtempSync(join(tmpdir(), 'r4-physics-'));
  execFileSync('npx', ['tsc', 'src/physics/index.ts', '--ignoreConfig', '--outDir', buildDir, '--module', 'commonjs', '--target', 'es2022'], { cwd: repoRoot, stdio: 'inherit' });
}
if (!existsSync(join(buildDir, 'package.json'))) writeFileSync(join(buildDir, 'package.json'), '{"type":"commonjs"}\n');
const require = createRequire(join(buildDir, 'index.js'));
const P = require(join(buildDir, 'index.js'));
const D = require(join(buildDir, 'drivetrain.js'));
const PT = require(join(buildDir, 'powertrains.js'));

let failures = 0;
const check = (label, expected, actual, tol) => {
  const ok = Math.abs(expected - actual) <= tol;
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}: expected ${expected}, actual ${actual}, tol ${tol}`);
};
const fmt = (x, d = 3) => x.toFixed(d);

// ---------------------------------------------------------------------------
// 1. Constants retyped by hand from the investigated SHA (506611a), then checked.
//    vehicleDynamics.ts:27-32, drivetrain.ts:25,32-36,346-347, powertrains.ts:59,61.
// ---------------------------------------------------------------------------
const C = {
  m: 1650, cd: 0.28, A: 2.3, rho: 1.225, crr: 0.012, g: 9.81, r: 0.32,
  gears: [3.8, 2.4, 1.7, 1.3, 1.0, 0.8], final: 3.5, reverse: 3.4, iceEta: 0.88,
  evRatio: 9.0, evEta: 0.95, evStallTq: 400, evBaseRpm: 4500,
};
console.log('# 1. constants (retyped) vs production');
check('mass', C.m, P.VEHICLE_PARAMS.massKg, 0);
check('drag coefficient', C.cd, P.VEHICLE_PARAMS.dragCoefficient, 0);
check('frontal area', C.A, P.VEHICLE_PARAMS.frontalAreaM2, 0);
check('air density', C.rho, P.VEHICLE_PARAMS.airDensityKgM3, 0);
check('rolling resistance coefficient', C.crr, P.VEHICLE_PARAMS.rollingResistanceCoefficient, 0);
check('gravity', C.g, P.VEHICLE_PARAMS.gravityMps2, 0);
check('ICE efficiency', C.iceEta, D.ICE_DRIVETRAIN_EFFICIENCY, 0);
check('wheel radius', C.r, D.WHEEL_RADIUS_M, 0);
check('final drive', C.final, D.ICE_FINAL_DRIVE, 0);
check('reverse ratio', C.reverse, D.ICE_REVERSE_RATIO, 0);
check('EV ratio', C.evRatio, D.EV_REDUCTION_RATIO, 0);
check('EV efficiency', C.evEta, D.EV_DRIVETRAIN_EFFICIENCY, 0);
check('EV stall torque', C.evStallTq, PT.EV_STALL_TORQUE_NM, 0);
check('EV base rpm', C.evBaseRpm, PT.EV_BASE_RPM, 0);
C.gears.forEach((g, i) => check(`gear ${i + 1}`, g, D.ICE_GEAR_RATIOS[i], 0));

// ---------------------------------------------------------------------------
// 2. Parameter sets (R4 §9, table "Recommended values"). kg·m², whole car.
// ---------------------------------------------------------------------------
const SETS = {
  LOW: { wheels: 3.2, engine: 0.12, rotor: 0.03 },
  ILLUSTRATIVE: { wheels: 4.0, engine: 0.2, rotor: 0.04 },
  HIGH: { wheels: 6.0, engine: 0.3, rotor: 0.06 },
};
const r2 = C.r * C.r;
const meqIce = (s, G) => C.m + s.wheels / r2 + (s.engine * G * G) / r2;
const meqEv = (s) => C.m + s.wheels / r2 + (s.rotor * C.evRatio * C.evRatio) / r2;
console.log('\n# 2. equivalent mass m_eq (kg) and mass factor m_eq/m, engine coupled (clutch locked)');
console.log('set           ' + C.gears.map((_, i) => `gear ${i + 1}`.padStart(15)).join('') + '        reverse             EV');
for (const [name, s] of Object.entries(SETS)) {
  const cells = C.gears.map((g) => { const me = meqIce(s, g * C.final); return `${fmt(me, 1)} (${fmt(me / C.m, 3)})`.padStart(15); });
  const rev = meqIce(s, C.reverse * C.final);
  const ev = meqEv(s);
  console.log(name.padEnd(14) + cells.join('') + `${fmt(rev, 1)} (${fmt(rev / C.m, 3)})`.padStart(15) + `${fmt(ev, 1)} (${fmt(ev / C.m, 4)})`.padStart(16));
}
const I = SETS.ILLUSTRATIVE;
// Report values (R4 §7), typed from the report's text, not computed from the helpers above.
check('R4 §7.1 wheel term (kg)', 39.06, I.wheels / r2, 5e-3);
check('R4 §7.2 ICE gear-1 m_eq (kg)', 2034.55, meqIce(I, C.gears[0] * C.final), 5e-3);
check('R4 §7.3 ICE gear-6 factor', 1.033, meqIce(I, C.gears[5] * C.final) / C.m, 5e-4);
check('R4 §7.4 EV m_eq (kg)', 1720.70, meqEv(I), 5e-3);
check('R4 §11 LOW gear-1 factor', 1.145, meqIce(SETS.LOW, C.gears[0] * C.final) / C.m, 5e-4);
check('R4 §11 HIGH gear-1 factor', 1.350, meqIce(SETS.HIGH, C.gears[0] * C.final) / C.m, 5e-4);
// η-weighted variant (R4 §4.3): the engine and rotor terms multiplied by the drivetrain efficiency.
const engTerm1 = (I.engine * (C.gears[0] * C.final) ** 2) / r2;
const rotorTerm = (I.rotor * C.evRatio ** 2) / r2;
console.log(`η-weighted: ICE gear-1 engine term ${fmt(C.iceEta * engTerm1, 2)} kg (lossless ${fmt(engTerm1, 2)}), factor ${fmt((C.m + I.wheels / r2 + C.iceEta * engTerm1) / C.m, 3)}; EV rotor term ${fmt(C.evEta * rotorTerm, 2)} kg`);
check('R4 §7.2 η-weighted ICE gear-1 engine term (kg)', 304.03, C.iceEta * engTerm1, 5e-3);
check('R4 §7.2 η-weighted ICE gear-1 factor', 1.208, (C.m + I.wheels / r2 + C.iceEta * engTerm1) / C.m, 5e-4);
check('R4 §7.2 lossless minus η-weighted factor', 0.025, ((1 - C.iceEta) * engTerm1) / C.m, 5e-4);
check('R4 §7.4 η-weighted EV rotor term (kg)', 30.06, C.evEta * rotorTerm, 5e-3);

// ---------------------------------------------------------------------------
// 3. Empirical passenger-car mass factor (Wong; excerpt only, R4 §9 "Unavailable evidence"):
//    gamma_m = 1.04 + 0.0025 * xi^2, xi = overall ratio. Shown for comparison, not adopted.
// ---------------------------------------------------------------------------
console.log('\n# 3. empirical gamma_m = 1.04 + 0.0025 xi^2 (excerpt, UNVERIFIED) vs ILLUSTRATIVE set');
C.gears.forEach((g, i) => {
  const xi = g * C.final;
  console.log(`gear ${i + 1}: xi ${fmt(xi, 2)}  empirical ${fmt(1.04 + 0.0025 * xi * xi, 3)}  illustrative ${fmt(meqIce(I, xi) / C.m, 3)}`);
});
console.log(`implied by the empirical form for this car: wheels 0.04*m*r^2 = ${fmt(0.04 * C.m * r2, 2)} kg·m², engine-side 0.0025*m*r^2 = ${fmt(0.0025 * C.m * r2, 3)} kg·m²`);

// ---------------------------------------------------------------------------
// 4. ETW cross-check (40 CFR 1066.410(h)(1): 2WD dyno I = ETW, 4WD dyno I = 0.985 ETW).
//    If the 1.5 % stands for the inertia of the wheels that a 2WD dyno leaves still (one
//    axle), J_axle = 0.015 * M * r^2. The rationale is NOT stated in the regulation.
// ---------------------------------------------------------------------------
console.log('\n# 4. ETW cross-check (interpretation UNVERIFIED)');
const jAxle = 0.015 * C.m * r2;
console.log(`J for one axle (2 wheels) = 0.015 * ${C.m} * ${r2} = ${fmt(jAxle, 3)} kg·m² -> ${fmt(jAxle / 2, 3)} per wheel, ${fmt(2 * jAxle, 3)} for four`);

// ---------------------------------------------------------------------------
// 5. Coupling energies (R4 §7; owner's review 2026-12-21). Engine-side J only.
// ---------------------------------------------------------------------------
console.log('\n# 5. coupling energies, ILLUSTRATIVE engine J = 0.2 (independent of production)');
const rpm2rad = (rpm) => (rpm * Math.PI) / 30;
const k = 0.5 * C.rho * C.cd * C.A;
const R = C.crr * C.m * C.g;
const wUp = rpm2rad(6200);
const vStar = (wUp * C.r) / (C.gears[0] * C.final);
const mShift = C.m + 3.6 / r2; // the prototype's wheel value, to reproduce the owner's numbers
const c = Math.sqrt(R / k);
const vEnd = c * Math.tan(Math.atan(vStar / c) - (Math.sqrt(k * R) / mShift) * 0.3);
const wEnd = (vEnd / C.r) * C.gears[1] * C.final;
const eOut = 0.5 * 0.2 * wUp * wUp;
const eIn = 0.5 * 0.2 * wEnd * wEnd;
check('1->2 onset speed (m/s), owner 15.62135', 15.62135, vStar, 5e-6);
check('1->2 completion speed (m/s, exact ODE, wheels 3.6), owner 15.56969', 15.56969, vEnd, 5e-6);
check('reconnection (rpm), owner 3902.84', 3902.84, (wEnd * 30) / Math.PI, 5e-3);
check('energy out (J), owner 42154.18', 42154.18, eOut, 5e-3);
check('energy in (J), owner 16703.93', 16703.93, eIn, 1e-2);
check('net out of the vehicle boundary (J), owner 25450.25', 25450.25, eOut - eIn, 1e-2);
check('lock-up at 2800 rpm (J), owner 8597.52', 8597.52, 0.5 * 0.2 * rpm2rad(2800) ** 2, 5e-3);

// ---------------------------------------------------------------------------
// 6. Independent EV launch model (constant torque, then constant power; flat; full
//    throttle), RK4 at 1 ms. Validated against production without rotating inertia.
// ---------------------------------------------------------------------------
const pBase = C.evStallTq * rpm2rad(C.evBaseRpm);
function evForce(v) {
  const w = (v / C.r) * C.evRatio;
  const tq = w <= rpm2rad(C.evBaseRpm) ? C.evStallTq : pBase / w;
  return (tq * C.evRatio * C.evEta) / C.r - k * v * v - R;
}
function evT100(meq) {
  const h = 1e-3; const target = 100 / 3.6;
  let v = 0; let t = 0;
  const f = (x) => evForce(x) / meq;
  while (v < target) {
    const k1 = f(v); const k2 = f(v + 0.5 * h * k1); const k3 = f(v + 0.5 * h * k2); const k4 = f(v + h * k3);
    const vn = v + (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    if (vn >= target) return t + h * ((target - v) / (vn - v));
    v = vn; t += h;
  }
  return t;
}
function prodEvT100(dt) {
  const s = P.createSimulationStore({ initialControls: { throttle: 1 } });
  const st = s.getMutableState();
  let prev = 0;
  for (let i = 0; i < 20 / dt; i += 1) {
    const t0 = st.timeS; s.step(dt);
    if (st.ev.velocityMps >= 100 / 3.6) return t0 + ((100 / 3.6 - prev) / (st.ev.velocityMps - prev)) * dt;
    prev = st.ev.velocityMps;
  }
  return Number.NaN;
}
console.log('\n# 6. EV 0-100 km/h: independent model vs production (no rotating inertia), then with m_eq');
const base = evT100(C.m);
const prodFine = prodEvT100(1 / 960);
check('independent (RK4, 1 ms) vs production at 960 Hz (first-order Euler; gap ~ dt)', base, prodFine, 2e-3);
for (const [name, s] of Object.entries(SETS)) {
  const me = meqEv(s);
  const t = evT100(me);
  console.log(`${name.padEnd(13)} m_eq ${fmt(me, 2)} kg  t100 ${fmt(t, 4)} s  (+${fmt(100 * (t / base - 1), 2)} %;  m_eq/m - 1 = ${fmt(100 * (me / C.m - 1), 2)} %)`);
  // Identity (R4 §4.2): every force on the EV depends on v only (rolling resistance uses the
  // physical m), so dv/dt = F(v)/m_eq and t100 scales exactly with m_eq/m. RK4 at a fixed step
  // is linear in 1/m_eq only up to its truncation error, hence the 1e-6 relative tolerance.
  check(`${name}: t100(m_eq)/t100(m) = m_eq/m (identity)`, me / C.m, t / base, 1e-6);
}

console.log(`\n${failures === 0 ? 'ALL PASS' : `${failures} FAIL`}`);
process.exit(failures === 0 ? 0 : 1);
