#!/usr/bin/env node
/**
 * R2 experiment: vehicle-parameter bands and class comparison.
 *
 * Standalone Node >= 22, no dependencies. It never imports or modifies src/:
 * the longitudinal model is re-implemented here from the report's equations.
 *
 *   F = tau*G*eta/r - 1/2*rho*Cd*A*v|v| - m*g*(sin(theta) + Crr*cos(theta))
 *
 * Integration as in the workbench at 60 Hz: explicit (forward) Euler for v
 * (force evaluated at the start of the step), trapezoid for x, exact stop when
 * v would change sign. This is NOT semi-implicit (symplectic) Euler, whatever
 * the production comment at 960fbb1 says; branch docs/d1-integrator-terminology
 * renames it "explicit Euler plus trapezoid". EV only: 400 N*m to 4,500 rpm, then constant power
 * 188.5 kW to 18,000 rpm. The ICE (launch clutch, shifts) is NOT
 * re-implemented; its production numbers are quoted from the T0 baselines.
 *
 * Sections:
 *   1. Self-checks (gated): reproduce production numbers and analytic oracles.
 *   2. One-at-a-time parameter bands and elasticities (sanity checks gated).
 *   3. Class comparison against reference vehicles (reported, NOT gated:
 *      it is the report's finding, not a property of this script), plus the
 *      review-response what-ifs 3e-3g; 3e has gated consistency checks.
 * Exit code 1 if any gated check FAILs.
 */

const MPH = 0.44704; // m/s per mph (exact, international mile)
const LBF = 4.4482216152605; // N per lbf (exact definition)
const LB = 0.45359237; // kg per lb (exact definition)
const KMH = 1 / 3.6;
const TWO_PI = 2 * Math.PI;
const rpmToRad = (rpm) => (rpm * TWO_PI) / 60;

/** Workbench constants at 960fbb1 (EV + shared vehicle). */
const BASE = Object.freeze({
  m: 1650, cd: 0.28, area: 2.3, crr: 0.012, rho: 1.225, g: 9.81, r: 0.32,
  etaEv: 0.95, gEv: 9.0, tauEv: 400, baseRpm: 4500, maxRpm: 18000,
});

// ---------------------------------------------------------------------------
// Model
// ---------------------------------------------------------------------------

function evShaftTorque(p, v) {
  const rpm = (Math.abs(v) / p.r) * p.gEv * 60 / TWO_PI;
  if (rpm <= p.baseRpm) return p.tauEv;
  if (rpm > p.maxRpm) return 0;
  return (p.tauEv * rpmToRad(p.baseRpm)) / rpmToRad(rpm);
}

const sgn = (v) => (Math.abs(v) <= 1e-9 ? 0 : Math.sign(v));

/** Road load as f0 + f1*v + f2*v^2 (N), with the workbench's static-friction rule at v = 0. */
function modelRoadLoad(p) {
  return { f0: p.crr * p.m * p.g, f1: 0, f2: 0.5 * p.rho * p.cd * p.area, m: p.m };
}

/**
 * Integrates one run. `tractive(v)` returns tractive force (N).
 * Records crossings of the speed and distance marks by linear interpolation
 * inside the crossing step (as the workbench's baselines do).
 */
function run({ load, tractive, v0, dt = 1 / 60, tMax = 400, speedMarks = [], distMarks = [], downMarks = [] }) {
  let v = v0, x = 0, t = 0;
  const out = { speed: {}, dist: {}, down: {} };
  const steps = Math.round(tMax / dt);
  for (let i = 0; i < steps; i += 1) {
    const ft = tractive(v);
    const s = sgn(v);
    const rollLimit = load.f0;
    const roll = s !== 0 ? -s * rollLimit : -Math.sign(ft) * Math.min(Math.abs(ft), rollLimit);
    const a = (ft - load.f1 * v - load.f2 * v * Math.abs(v) + roll) / load.m;
    let v1 = v + a * dt;
    if (s !== 0 && sgn(v1) !== s) v1 = 0;
    if (sgn(v1) === 0) v1 = 0;
    const x1 = x + 0.5 * (v + v1) * dt;
    for (const mk of speedMarks) {
      if (out.speed[mk] === undefined && v1 >= mk) out.speed[mk] = t + ((mk - v) / (v1 - v)) * dt;
    }
    for (const mk of downMarks) {
      if (out.down[mk] === undefined && v1 <= mk && v > mk) out.down[mk] = t + ((v - mk) / (v - v1)) * dt;
    }
    for (const mk of distMarks) {
      if (out.dist[mk] === undefined && x < mk && x1 >= mk) {
        const f = (mk - x) / (x1 - x);
        out.dist[mk] = { t: t + f * dt, v: v + (v1 - v) * f };
      }
    }
    v = v1; x = x1; t += dt;
    if (v0 > 0 && v === 0) break;
    if (v0 === 0 && distMarks.every((mk) => out.dist[mk]) && speedMarks.every((mk) => out.speed[mk] !== undefined)) break;
  }
  out.v = v; out.x = x; out.t = t;
  return out;
}

const QM_SIM = 400; // workbench QUARTER_MILE_M
const QM_US = 402.336; // 1/4 international mile (exact)
const V100 = 100 * KMH;
const V60MPH = 60 * MPH;

/** All metrics the report compares, for one parameter set. */
function metrics(p, dt = 1 / 60) {
  const load = modelRoadLoad(p);
  const launch = run({
    load, v0: 0, dt, tMax: 60,
    tractive: (v) => (evShaftTorque(p, v) * p.gEv * p.etaEv) / p.r,
    speedMarks: [V60MPH, V100], distMarks: [QM_SIM, QM_US],
  });
  const coast = run({ load, v0: 30, dt, tMax: 600, tractive: () => 0 });
  const coastJ = coastWindow(load, dt);
  return {
    t60mph: launch.speed[V60MPH], t100: launch.speed[V100],
    t400: launch.dist[QM_SIM].t, v400: launch.dist[QM_SIM].v,
    t402: launch.dist[QM_US].t, v402: launch.dist[QM_US].v,
    coastX: coast.x, coastT: coast.t, coastJ,
  };
}

/** Coast-down time from 115 km/h to 15 km/h (SAE J2263 speed range, per its abstract). */
function coastWindow(load, dt = 1 / 60) {
  const r = run({ load, v0: 115 * KMH, dt, tMax: 900, tractive: () => 0, downMarks: [15 * KMH] });
  return r.down[15 * KMH];
}

// ---------------------------------------------------------------------------
// Reporting helpers
// ---------------------------------------------------------------------------

let failures = 0;
const fmt = (x, d = 6) => (typeof x === 'number' ? (Math.abs(x) >= 1e5 || (Math.abs(x) < 1e-3 && x !== 0) ? x.toExponential(3) : x.toFixed(d)) : String(x));
function check(name, actual, expected, tol, unit = '') {
  const diff = Math.abs(actual - expected);
  const ok = diff <= tol;
  if (!ok) failures += 1;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}\n        expected ${fmt(expected, 9)} ${unit}  actual ${fmt(actual, 9)} ${unit}  |diff| ${fmt(diff, 9)}  tol ${fmt(tol, 9)}`);
}
function gate(name, ok, detail) {
  if (!ok) failures += 1;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
}
const pct = (a, b) => (100 * (a - b)) / b;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n % 2 ? s[(n - 1) / 2] : 0.5 * (s[n / 2 - 1] + s[n / 2]); };

// ---------------------------------------------------------------------------
// 1. Self-checks
// ---------------------------------------------------------------------------

console.log('R2 parameter bands: node', process.version);
console.log('\nInputs (workbench constants at 960fbb1):');
console.log(' ', JSON.stringify(BASE));
const base = metrics(BASE);
const k = 0.5 * BASE.rho * BASE.cd * BASE.area;
const f0 = BASE.crr * BASE.m * BASE.g;

console.log('\n1. Self-checks against production (T0 baselines / production build at 960fbb1) and analytic oracles');
check('EV 0-100 km/h (s), production baseline', base.t100, 5.025221808105237, 1e-6, 's');
check('EV 400 m elapsed time (s), production baseline', base.t400, 13.343745139888949, 1e-6, 's');
check('EV 400 m trap speed (m/s), production baseline', base.v400, 47.47320716586463, 1e-6, 'm/s');
check('Coast-down 30 m/s to rest, distance (m), production build', base.coastX, 2173.8898318057813, 1e-6, 'm');
check('Coast-down 30 m/s to rest, time (s), production build', base.coastT, 176.05000000003224, 1e-6, 's');
// Closed forms for m dv/dt = -(f0 + k v^2):
//   x_stop = m/(2k) ln(1 + k v0^2/f0),  t_stop = m/sqrt(k f0) * atan(v0 sqrt(k/f0)).
const xExact = (BASE.m / (2 * k)) * Math.log(1 + (k * 900) / f0);
const tExact = (BASE.m / Math.sqrt(k * f0)) * Math.atan(30 * Math.sqrt(k / f0));
check('Coast-down distance vs closed form (O(dt) error, tol 0.2 m as in T0 oracle)', base.coastX, xExact, 0.2, 'm');
check('Coast-down time vs closed form (stop quantised to one 1/60 s step + O(dt), tol 0.05 s)', base.coastT, tExact, 0.05, 's');
const fine = metrics(BASE, 1 / 240);
check('EV 0-100 km/h timestep sensitivity 60 Hz vs 240 Hz (tol 0.5 % of value)', base.t100, fine.t100, 0.005 * fine.t100, 's');
check('Coast-down distance timestep sensitivity 60 Hz vs 240 Hz (tol 0.5 % of value)', base.coastX, fine.coastX, 0.005 * fine.coastX, 'm');

// ---------------------------------------------------------------------------
// 2. Parameter bands
// ---------------------------------------------------------------------------

/**
 * Plausible ranges for the class (see report section 9 for sources and tags).
 * Ranges marked "illustrative" have no confirmed source.
 */
const BANDS = [
  ['m', 1588, 2155, 'kg', 'EPA ETW span of the 8 reference vehicles (MY2024 test car list)'],
  ['cd', 0.23, 0.30, '-', 'illustrative'],
  ['area', 2.1, 2.4, 'm^2', 'illustrative'],
  ['crr', 0.005, 0.013, '-', 'EPA f0/(m g) span of the 8 references, an upper bound on tyre Crr'],
  ['rho', 1.164, 1.292, 'kg/m^3', 'ideal gas at 101.325 kPa, 30 C .. 0 C (derived)'],
  ['g', 9.78, 9.83, 'm/s^2', 'latitude variation (not sourced in this report)'],
  ['r', 0.30, 0.34, 'm', '16-19 in passenger tyres from size codes (derived)'],
  ['etaEv', 0.90, 0.97, '-', 'illustrative'],
  ['gEv', 8.67, 9.99, '-', 'EPA axle-ratio column, Polestar 2 .. BMW i4 eDrive40'],
  ['tauEv', 350, 490, 'N*m', 'Ioniq 6 LR RWD .. Polestar 2 SM (search records)'],
  ['baseRpm', 4288, 5013, 'rpm', 'P/tau of the EV references (derived)'],
];
const OUTS = [
  ['t100', 'EV 0-100 km/h', 's'],
  ['t400', 'EV 400 m ET', 's'],
  ['v400', 'EV 400 m trap', 'm/s'],
  ['coastX', 'coast 30->0 dist', 'm'],
  ['coastT', 'coast 30->0 time', 's'],
  ['coastJ', 'coast 115->15 km/h', 's'],
];

console.log('\n2. One-at-a-time bands (low .. high) and elasticities E = (dy/y)/(dp/p) at +/-1 %');
const elastic = {};
for (const [key, lo, hi, unit, src] of BANDS) {
  const mLo = metrics({ ...BASE, [key]: lo });
  const mHi = metrics({ ...BASE, [key]: hi });
  const mUp = metrics({ ...BASE, [key]: BASE[key] * 1.01 });
  const mDn = metrics({ ...BASE, [key]: BASE[key] * 0.99 });
  elastic[key] = {};
  console.log(`\n  ${key} = ${BASE[key]} ${unit}; band ${lo} .. ${hi} [${src}]`);
  for (const [o, label, u] of OUTS) {
    const e = ((mUp[o] - mDn[o]) / base[o]) / 0.02;
    elastic[key][o] = e;
    console.log(`    ${label.padEnd(20)} ${fmt(mLo[o], 3).padStart(9)} .. ${fmt(mHi[o], 3).padStart(9)} ${u.padEnd(4)} (${fmt(pct(mLo[o], base[o]), 1).padStart(6)} % .. ${fmt(pct(mHi[o], base[o]), 1).padStart(6)} %)  E = ${fmt(e, 3)}`);
  }
}

console.log('\n  Elasticity sanity checks (signs fixed by the equations of motion):');
gate('heavier car is slower to 100 km/h (E[m][t100] > 0)', elastic.m.t100 > 0, `E = ${fmt(elastic.m.t100, 3)}`);
gate('more torque is quicker to 100 km/h (E[tauEv][t100] < 0)', elastic.tauEv.t100 < 0, `E = ${fmt(elastic.tauEv.t100, 3)}`);
gate('more rolling resistance shortens the coast-down (E[crr][coastX] < 0)', elastic.crr.coastX < 0, `E = ${fmt(elastic.crr.coastX, 3)}`);
gate('more drag shortens the coast-down (E[cd][coastX] < 0)', elastic.cd.coastX < 0, `E = ${fmt(elastic.cd.coastX, 3)}`);
gate('Cd and A enter only as the product Cd*A (equal elasticities)', Math.abs(elastic.cd.coastX - elastic.area.coastX) < 1e-6, `${fmt(elastic.cd.coastX, 6)} vs ${fmt(elastic.area.coastX, 6)}`);
gate('tau and eta enter only as the product tau*eta (equal elasticities on every output)',
  OUTS.every(([o]) => Math.abs(elastic.tauEv[o] - elastic.etaEv[o]) < 1e-6),
  `t100: ${fmt(elastic.tauEv.t100, 6)} vs ${fmt(elastic.etaEv.t100, 6)}`);
gate('drivetrain constants do not affect the coast-down (no drag torque modelled)',
  ['r', 'etaEv', 'gEv', 'tauEv', 'baseRpm'].every((key) => elastic[key].coastX === 0 && elastic[key].coastJ === 0));

// ---------------------------------------------------------------------------
// 3. Class comparison (reported, not gated)
// ---------------------------------------------------------------------------

/**
 * EPA test car list, model year 2024 (file 24-testcar-2025-05.xlsx, read from a
 * third-party mirror; SHA-256 in the report). Columns: Equivalent Test Weight
 * (lb), Target Coef A (lbf), B (lbf/mph), C (lbf/mph^2); rated hp; test
 * procedure code of the row used.
 */
const EPA = [
  // name, powertrain, ETW lb, A, B, C, rated hp, procedure
  ['Tesla Model 3 RWD', 'EV', 4250, 27.02, 0.2873, 0.0122, 257, 81],
  ['Hyundai Ioniq 6 Long range RWD (18 in)', 'EV', 4500, 23.958, 0.15007, 0.015929, 225, 86],
  ['BMW i4 eDrive35 Gran Coupe (18 in)', 'EV', 4750, 31.9, 0.030, 0.01618, 282, 81],
  ['Polestar 2 Single Motor', 'EV', 4750, 35.69, 0.1104, 0.01673, 295, 81],
  ['Volkswagen GTI 6MT', 'ICE', 3500, 25.68, 0.4243, 0.01716, 241, 21],
  ['BMW 330i Sedan (RWD)', 'ICE', 3875, 51.5, -0.103, 0.01938, 255, 21],
  ['Mercedes-Benz C 300 (RWD)', 'ICE', 4250, 34.84, 0.0543, 0.01839, 255, 21],
  ['Mazda3 2.5 L 227 hp (6AT)', 'ICE', 3750, 31.377, 0.26945, 0.016717, 227, 21],
];

console.log('\n3. Class comparison (NOT gated: findings for the report)');
console.log('\n  3a. EPA road-load references, coasted with the same integrator at ETW mass');
console.log('      name                                   m kg   f0 N  f1 N/(m/s) f2 kg/m  W/kg  30->0 m  30->0 s  115->15 s');
const coastRefs = { EV: [], ICE: [] };
for (const [name, pt, etw, A, B, C, hp] of EPA) {
  const load = { m: etw * LB, f0: A * LBF, f1: (B * LBF) / MPH, f2: (C * LBF) / (MPH * MPH) };
  const c = run({ load, v0: 30, tMax: 900, tractive: () => 0 });
  const j = coastWindow(load);
  coastRefs[pt].push({ x: c.x, t: c.t, j });
  console.log(`      ${name.padEnd(38)} ${fmt(load.m, 0).padStart(5)} ${fmt(load.f0, 1).padStart(6)} ${fmt(load.f1, 3).padStart(9)} ${fmt(load.f2, 4).padStart(8)} ${fmt((hp * 745.7) / load.m, 0).padStart(5)} ${fmt(c.x, 0).padStart(8)} ${fmt(c.t, 1).padStart(8)} ${fmt(j, 1).padStart(9)}`);
}
const ml = modelRoadLoad(BASE);
console.log(`      ${'Workbench model (both cars)'.padEnd(38)} ${fmt(ml.m, 0).padStart(5)} ${fmt(ml.f0, 1).padStart(6)} ${fmt(0, 3).padStart(9)} ${fmt(ml.f2, 4).padStart(8)} ${fmt(188496 / ml.m, 0).padStart(5)} ${fmt(base.coastX, 0).padStart(8)} ${fmt(base.coastT, 1).padStart(8)} ${fmt(base.coastJ, 1).padStart(9)}`);

/** Manufacturer claims and magazine tests: search records only (see report). */
const PERF = {
  EV: {
    t100: [6.1, 7.4, 6.0, 6.2], // Model 3 RWD (EU), Ioniq 6 LR RWD, i4 eDrive35, Polestar 2 SM: manufacturer/spec-sheet claims
    t60mph: [5.8, 6.2, 5.9], // Model 3 RWD (spec database), Ioniq 6 SE LR (C/D test), Polestar 2 SM (Polestar estimate)
    tQm: [14.8], vQm: [95 * MPH], // Ioniq 6 SE LR 18 in, Car and Driver via 0-60specs
  },
  ICE: {
    t100: [6.4, 5.8, 6.0], // GTI 6MT (spec database), 330i (spec database), C 300 (spec database)
    t60mph: [6.5, 5.59, 5.3, 5.6], // GTI 6MT Edmunds, 330i xDrive Cars.com, C 300 4Matic C/D, Mazda3 2.5 Turbo AWD C/D
    tQm: [14.6, 14.17, 14.0, 14.1], vQm: [99.1 * MPH, 99.41 * MPH, 98.0 * MPH],
  },
};
/** ICE production values (not re-implemented here): T0 baselines and production build at 960fbb1. */
const ICE_MODEL = { t100: 6.010885442351664, t60mph: 5.691776026375332, t400: 14.160275944783452, v400: 44.16050415720766, t402: 14.213124907580353, v402: 44.24289894337953 };

/** Tolerances used for the WITHIN/OUTSIDE verdicts: the owner's 'about 10 %' applied uniformly; section 12 of the report proposes per-metric values. */
const TOL = { t100: 10, t60mph: 10, tQm: 10, vQm: 10, coastX: 10, coastT: 10, coastJ: 10, force: 10 };
function compare(label, model, refs, tol) {
  const ref = median(refs);
  const d = pct(model, ref);
  const verdict = Math.abs(d) <= tol ? 'WITHIN' : 'OUTSIDE';
  console.log(`      ${label.padEnd(44)} model ${fmt(model, 3).padStart(8)}  ref median ${fmt(ref, 3).padStart(8)} (n=${refs.length}, ${fmt(Math.min(...refs), 2)}..${fmt(Math.max(...refs), 2)})  diff ${fmt(d, 1).padStart(6)} %  tol +/-${tol} %  ${verdict}`);
}
const SPEEDS_KMH = [50, 80, 110];
const forceRefs = { EV: SPEEDS_KMH.map(() => []), ICE: SPEEDS_KMH.map(() => []) };
for (const [, pt, , A, B, C] of EPA) {
  SPEEDS_KMH.forEach((kmh, i) => { const v = kmh / 1.609344; forceRefs[pt][i].push((A + B * v + C * v * v) * LBF); });
}
const modelForce = (kmh) => ml.f0 + ml.f2 * (kmh * KMH) ** 2;
console.log('\n  3b. Model vs class median (reference spread in brackets)');
compare('EV 0-100 km/h (s)', base.t100, PERF.EV.t100, TOL.t100);
compare('EV 0-60 mph (s)', base.t60mph, PERF.EV.t60mph, TOL.t60mph);
compare('EV 1/4 mile ET at 402.336 m (s) [n=1]', base.t402, PERF.EV.tQm, TOL.tQm);
compare('EV 1/4 mile trap at 402.336 m (m/s) [n=1]', base.v402, PERF.EV.vQm, TOL.vQm);
compare('EV coast-down 30->0 distance (m)', base.coastX, coastRefs.EV.map((c) => c.x), TOL.coastX);
compare('EV coast-down 30->0 time (s)', base.coastT, coastRefs.EV.map((c) => c.t), TOL.coastT);
compare('EV coast-down 115->15 km/h time (s)', base.coastJ, coastRefs.EV.map((c) => c.j), TOL.coastJ);
SPEEDS_KMH.forEach((kmh, i) => compare(`EV road-load force at ${kmh} km/h (N)`, modelForce(kmh), forceRefs.EV[i], TOL.force));
compare('ICE 0-100 km/h (s) [production]', ICE_MODEL.t100, PERF.ICE.t100, TOL.t100);
compare('ICE 0-60 mph (s) [production]', ICE_MODEL.t60mph, PERF.ICE.t60mph, TOL.t60mph);
compare('ICE 1/4 mile ET at 402.336 m (s) [production]', ICE_MODEL.t402, PERF.ICE.tQm, TOL.tQm);
compare('ICE 1/4 mile trap at 402.336 m (m/s) [production]', ICE_MODEL.v402, PERF.ICE.vQm, TOL.vQm);
compare('ICE coast-down 30->0 distance (m)', base.coastX, coastRefs.ICE.map((c) => c.x), TOL.coastX);
compare('ICE coast-down 30->0 time (s)', base.coastT, coastRefs.ICE.map((c) => c.t), TOL.coastT);
compare('ICE coast-down 115->15 km/h time (s)', base.coastJ, coastRefs.ICE.map((c) => c.j), TOL.coastJ);

SPEEDS_KMH.forEach((kmh, i) => compare(`ICE road-load force at ${kmh} km/h (N)`, modelForce(kmh), forceRefs.ICE[i], TOL.force));
console.log('\n  3c. What-if: EV at the median EV reference ETW, other constants unchanged');
const evMed = median(EPA.filter((e) => e[1] === 'EV').map((e) => e[2] * LB));
const heavy = metrics({ ...BASE, m: evMed });
console.log(`      m = ${fmt(evMed, 1)} kg: 0-100 km/h ${fmt(heavy.t100, 3)} s, 0-60 mph ${fmt(heavy.t60mph, 3)} s, 402.336 m ${fmt(heavy.t402, 3)} s at ${fmt(heavy.v402, 2)} m/s`);
compare('EV 0-100 km/h at median EV ETW (s)', heavy.t100, PERF.EV.t100, TOL.t100);

console.log('\n  3d. What-if: two-term road load fitted to the class medians (m = median ETW, Crr = median f0/(m g), k = median f2)');
for (const pt of ['EV', 'ICE']) {
  const rows = EPA.filter((e) => e[1] === pt).map(([, , etw, A, , C]) => ({ m: etw * LB, f0: A * LBF, f2: (C * LBF) / (MPH * MPH) }));
  const mMed = median(rows.map((x) => x.m));
  const crrMed = median(rows.map((x) => x.f0 / (x.m * BASE.g)));
  const f2Med = median(rows.map((x) => x.f2));
  const fit = { ...BASE, m: mMed, crr: crrMed, cd: (2 * f2Med) / (BASE.rho * BASE.area) };
  const j = coastWindow(modelRoadLoad(fit));
  console.log(`      ${pt}: m ${fmt(mMed, 1)} kg, Crr ${fmt(crrMed, 5)}, f2 ${fmt(f2Med, 4)} kg/m (Cd*A ${fmt((2 * f2Med) / BASE.rho, 3)} m^2)`);
  compare(`${pt} coast-down 115->15 km/h, class-median fit (s)`, j, coastRefs[pt].map((c) => c.j), TOL.coastJ);
}

// ---------------------------------------------------------------------------
// 3e-3g. Added in response to the independent review (report, "Author responses")
// ---------------------------------------------------------------------------

/**
 * EV launch with optional competing effects, all other constants at BASE:
 *   mass      - translational mass m (kg), also sets f0 = Crr m g;
 *   tractionShare, mu - wheel force capped at mu * share * m * g (no load transfer);
 *   delta     - rotating-inertia allowance: inertial mass m (1 + delta), f0 unchanged;
 *   tauEv     - shaft torque (the power hypothesis scales P_base = tauEv * w_base).
 * The mu, share and delta values are the reviewer's assumptions (unsourced), used
 * only to size each hypothesis; they are not evidence.
 */
function evLaunch({ m = BASE.m, tractionShare = null, mu = 1.0, delta = 0, tauEv = BASE.tauEv } = {}) {
  const p = { ...BASE, m, tauEv };
  const rl = modelRoadLoad(p);
  const load = { ...rl, m: m * (1 + delta) };
  const cap = tractionShare === null ? Infinity : mu * tractionShare * m * BASE.g;
  const r = run({
    load, v0: 0, tMax: 60,
    tractive: (v) => Math.min((evShaftTorque(p, v) * p.gEv * p.etaEv) / p.r, cap),
    speedMarks: [V100], distMarks: [QM_US],
  });
  return { t100: r.speed[V100], t402: r.dist[QM_US].t, v402: r.dist[QM_US].v };
}

const EV_T100_MED = median(PERF.EV.t100);
const evRatedKw = EPA.filter((e) => e[1] === 'EV').map((e) => (e[6] * 745.7) / 1000);
const pBaseKw = (BASE.tauEv * rpmToRad(BASE.baseRpm)) / 1000;
const HYP = [
  ['baseline (1,650 kg, no traction cap, no rotating inertia)', {}],
  ['mass: 1,760 kg (Model 3 RWD kerb, search record)', { m: 1760 }],
  ['mass: 1,835 kg (kerb + 75 kg driver; driver mass is a reviewer assumption)', { m: 1835 }],
  ['mass: 1,927.8 kg (Model 3 RWD ETW, EPA)', { m: 4250 * LB }],
  ['mass: 2,097.9 kg (median EV ETW, EPA)', { m: evMed }],
  ['traction: mu 1.0, drive-axle share 0.50 (reviewer assumption)', { tractionShare: 0.50 }],
  ['traction: mu 1.0, drive-axle share 0.55 (reviewer assumption)', { tractionShare: 0.55 }],
  ['rotating inertia: delta 0.03 (reviewer assumption)', { delta: 0.03 }],
  ['rotating inertia: delta 0.05 (reviewer assumption)', { delta: 0.05 }],
  [`power: P_base = median EV rated power ${fmt(median(evRatedKw), 1)} kW`, { tauEv: (BASE.tauEv * median(evRatedKw)) / pBaseKw }],
  [`power: P_base = lowest EV rated power ${fmt(Math.min(...evRatedKw), 1)} kW (Ioniq 6)`, { tauEv: (BASE.tauEv * Math.min(...evRatedKw)) / pBaseKw }],
  ['combined: 1,835 kg + delta 0.03', { m: 1835, delta: 0.03 }],
  ['combined: share 0.55 + delta 0.03', { tractionShare: 0.55, delta: 0.03 }],
];
console.log(`\n  3e. Competing hypotheses for the EV 0-100 km/h gap (class median ${fmt(EV_T100_MED, 2)} s; model P_base ${fmt(pBaseKw, 1)} kW)`);
const hyp = {};
for (const [label, opts] of HYP) {
  const h = evLaunch(opts);
  hyp[label] = h;
  const d = pct(h.t100, EV_T100_MED);
  console.log(`      ${label.padEnd(78)} 0-100 ${fmt(h.t100, 3)} s  diff ${fmt(d, 1).padStart(6)} %  ${Math.abs(d) <= TOL.t100 ? 'WITHIN' : 'OUTSIDE'} +/-${TOL.t100} %`);
}
console.log('\n  3e gated consistency checks (hypothesis harness vs the rest of this script and the reviewer\'s production runs):');
check('3e baseline reproduces section 1 EV 0-100 km/h', hyp[HYP[0][0]].t100, base.t100, 1e-12, 's');
check('3e median-ETW mass reproduces section 3c', hyp[HYP[4][0]].t100, heavy.t100, 1e-12, 's');
check('3e mass 1,835 kg vs reviewer production run (5.603 s, quoted to 1 ms)', hyp[HYP[2][0]].t100, 5.603, 0.0006, 's');
check('3e traction share 0.50 vs reviewer production run (6.044 s)', hyp[HYP[5][0]].t100, 6.044, 0.0006, 's');
check('3e traction share 0.55 vs reviewer production run (5.627 s)', hyp[HYP[6][0]].t100, 5.627, 0.0006, 's');
check('3e delta 0.03 vs reviewer production run (5.176 s)', hyp[HYP[7][0]].t100, 5.176, 0.0006, 's');
check('3e delta 0.05 vs reviewer production run (5.277 s)', hyp[HYP[8][0]].t100, 5.277, 0.0006, 's');
gate('3e higher reference power cannot explain a model that is too quick (P_med run is quicker than baseline)',
  hyp[HYP[9][0]].t100 < base.t100, `${fmt(hyp[HYP[9][0]].t100, 3)} s < ${fmt(base.t100, 3)} s`);

/**
 * 3f. ICE coast-window verdict vs EPA row choice. Alternative rows read from the
 * same mirror file: 330i Sedan RWD procedure 31 (it precedes the code-21 row),
 * and the second Mazda3 227 hp FWD 6AT code-21 row.
 */
const ALT_ROWS = {
  'BMW 330i Sedan (RWD)': [3875, 44.6, -0.126, 0.01891, 31],
  'Mazda3 2.5 L 227 hp (6AT)': [3750, 30.620, 0.30727, 0.017553, 21],
};
const iceCoastJ = (name, etw, A, B, C) => coastWindow({ m: etw * LB, f0: A * LBF, f1: (B * LBF) / MPH, f2: (C * LBF) / (MPH * MPH) });
console.log('\n  3f. ICE coast-down 115->15 km/h verdict vs EPA row choice');
const iceRows = EPA.filter((e) => e[1] === 'ICE');
const variants = [[], ['BMW 330i Sedan (RWD)'], ['Mazda3 2.5 L 227 hp (6AT)'], ['BMW 330i Sedan (RWD)', 'Mazda3 2.5 L 227 hp (6AT)']];
for (const alt of variants) {
  const js = iceRows.map(([name, , etw, A, B, C]) => (alt.includes(name) ? iceCoastJ(name, ...ALT_ROWS[name].slice(0, 4)) : iceCoastJ(name, etw, A, B, C)));
  compare(`rows: ${alt.length ? alt.map((n) => n.split(' (')[0] + ' alt').join(' + ') : 'as in 3a'}`, base.coastJ, js, TOL.coastJ);
}
console.log(`      330i code-31 row alone: ${fmt(iceCoastJ('', ...ALT_ROWS['BMW 330i Sedan (RWD)'].slice(0, 4)), 1)} s; Mazda3 alt row alone: ${fmt(iceCoastJ('', ...ALT_ROWS['Mazda3 2.5 L 227 hp (6AT)'].slice(0, 4)), 1)} s`);

/**
 * 3g. Quarter-mile ET if the magazine references subtract a rollout. ROLLOUT_S is
 * [UNVERIFIED]: about 0.3 s is quoted only secondhand (see report); it is applied
 * to every ET reference here as an upper-bound what-if, not as a correction.
 */
const ROLLOUT_S = 0.3;
console.log(`\n  3g. Quarter-mile ET with ${ROLLOUT_S} s rollout added back to every reference ([UNVERIFIED] size and applicability)`);
compare('EV 1/4 mile ET, refs + rollout [n=1]', base.t402, PERF.EV.tQm.map((x) => x + ROLLOUT_S), TOL.tQm);
compare('ICE 1/4 mile ET, refs + rollout [production]', ICE_MODEL.t402, PERF.ICE.tQm.map((x) => x + ROLLOUT_S), TOL.tQm);
console.log(`      rollout as a share of the ICE reference median ET: ${fmt((100 * ROLLOUT_S) / median(PERF.ICE.tQm), 2)} %`);

console.log(`\n  Distances: workbench QUARTER_MILE_M = ${QM_SIM} m; US quarter mile = ${QM_US} m (diff ${fmt(pct(QM_SIM, QM_US), 2)} %).`);
console.log(`  EV at 400 m: ${fmt(base.t400, 3)} s at ${fmt(base.v400, 2)} m/s; at 402.336 m: ${fmt(base.t402, 3)} s at ${fmt(base.v402, 2)} m/s.`);

console.log(`\n${failures === 0 ? 'ALL GATED CHECKS PASS' : `${failures} GATED CHECK(S) FAILED`}`);
process.exit(failures === 0 ? 0 : 1);
