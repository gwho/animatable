#!/usr/bin/env node
// R1 experiment: self-consistent PMSM parameter set for the 800 V class.
//
// Standalone Node >= 22 script. No dependencies. It never imports or modifies
// anything under src/: the v1 formulas it compares against are re-typed from
// src/physics/powertrains.ts at the investigated SHA (see the report, section 3).
//
// Model: steady-state dq model of a PMSM, amplitude-invariant Park transform
// (dq vector magnitude = phase peak), motor convention, d-axis on the magnet flux.
//   v_d = Rs*i_d - w_e*Lq*i_q
//   v_q = Rs*i_q + w_e*Ld*i_d + w_e*lambda_m
//   tau = 1.5*p*(lambda_m*i_q + (Ld - Lq)*i_d*i_q)
//   limits: hypot(i_d, i_q) <= I_max,  hypot(v_d, v_q) <= V_dc/sqrt(3)  (SVPWM linear range)
//
// Usage: node docs/research/experiments/R1-pmsm-envelope.mjs
// Exit code 1 if any check FAILs.

const TWO_PI = 2 * Math.PI;
const rpmToRad = (rpm) => (rpm * TWO_PI) / 60;
const radToRpm = (w) => (w * 60) / TWO_PI;

let failures = 0;
let checks = 0;
function check(name, inputs, expected, actual, tol, mode = 'abs') {
  checks += 1;
  let ok;
  let err;
  if (mode === 'rel') {
    err = Math.abs(actual - expected) / Math.max(Math.abs(expected), 1e-300);
    ok = err <= tol;
  } else if (mode === 'le') {
    err = actual - expected; // actual must be <= expected + tol
    ok = actual <= expected + tol;
  } else if (mode === 'ge') {
    err = expected - actual;
    ok = actual >= expected - tol;
  } else {
    err = Math.abs(actual - expected);
    ok = err <= tol;
  }
  if (!ok) failures += 1;
  const fmt = (x) => (typeof x === 'number' ? (Math.abs(x) >= 1e5 || (Math.abs(x) < 1e-3 && x !== 0) ? x.toExponential(6) : x.toFixed(6)) : String(x));
  const tolText = mode === 'rel' ? `rel <= ${tol}` : mode === 'le' ? `actual <= expected + ${tol}` : mode === 'ge' ? `actual >= expected - ${tol}` : `abs <= ${tol}`;
  console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}`);
  console.log(`         inputs: ${inputs}`);
  console.log(`         expected: ${fmt(expected)}  actual: ${fmt(actual)}  tolerance: ${tolText}`);
}
const section = (t) => console.log(`\n=== ${t} ===`);

// ---------------------------------------------------------------------------
// dq machine model
// ---------------------------------------------------------------------------
function voltages(m, wE, id, iq) {
  const vd = m.Rs * id - wE * m.Lq * iq;
  const vq = m.Rs * iq + wE * m.Ld * id + wE * m.lambda;
  return { vd, vq, mag: Math.hypot(vd, vq) };
}
function torque(m, id, iq) {
  return 1.5 * m.p * (m.lambda * iq + (m.Ld - m.Lq) * id * iq);
}
const vmax = (m) => m.Vdc / Math.sqrt(3);

// Largest current magnitude along angle gamma (from +d) that satisfies both limits; null if none.
function maxMagnitudeAtAngle(m, wE, gamma, Imax) {
  const c = Math.cos(gamma);
  const s = Math.sin(gamma);
  // v_d = A*k, v_q = B*k + C with k = |i|
  const A = m.Rs * c - wE * m.Lq * s;
  const B = m.Rs * s + wE * m.Ld * c;
  const C = wE * m.lambda;
  const V = vmax(m);
  const a = A * A + B * B;
  const b = 2 * B * C;
  const cc = C * C - V * V;
  if (a < 1e-300) return cc <= 0 ? Imax : null;
  const disc = b * b - 4 * a * cc;
  if (disc < 0) return null;
  const r = Math.sqrt(disc);
  const k1 = (-b - r) / (2 * a);
  const k2 = (-b + r) / (2 * a);
  const hi = Math.min(Imax, k2);
  const lo = Math.max(0, k1);
  return hi >= lo ? hi : null;
}

// Maximum torque at speed wE over gamma in [gMin, gMax].
function capability(m, wE, { gMin = Math.PI / 2, gMax = Math.PI, Imax = m.Imax } = {}) {
  const f = (g) => {
    const k = maxMagnitudeAtAngle(m, wE, g, Imax);
    if (k === null) return { t: -Infinity };
    const id = k * Math.cos(g);
    const iq = k * Math.sin(g);
    return { t: torque(m, id, iq), id, iq, g };
  };
  if (gMin === gMax) {
    const r = f(gMin);
    return r.t === -Infinity ? { t: 0, id: 0, iq: 0, g: gMin } : r;
  }
  const N = 4000;
  let best = { t: -Infinity };
  let bi = 0;
  for (let i = 0; i <= N; i += 1) {
    const r = f(gMin + ((gMax - gMin) * i) / N);
    if (r.t > best.t) { best = r; bi = i; }
  }
  // golden-section refinement around the grid optimum
  let lo = gMin + ((gMax - gMin) * Math.max(0, bi - 1)) / N;
  let hi = gMin + ((gMax - gMin) * Math.min(N, bi + 1)) / N;
  const phi = (Math.sqrt(5) - 1) / 2;
  for (let it = 0; it < 100; it += 1) {
    const x1 = hi - phi * (hi - lo);
    const x2 = lo + phi * (hi - lo);
    if (f(x1).t > f(x2).t) hi = x2; else lo = x1;
  }
  const r = f((lo + hi) / 2);
  if (r.t > best.t) best = r;
  return best.t === -Infinity ? { t: 0, id: 0, iq: 0, g: Math.PI / 2 } : best;
}

// Minimum-current operating point that delivers torque tau at speed wE (voltage-feasible); null if impossible.
function minCurrentPoint(m, wE, tau) {
  const point = (g) => {
    const c = Math.cos(g);
    const s = Math.sin(g);
    // tau = 1.5p(lambda*s*k + (Ld-Lq)*c*s*k^2)
    const a2 = 1.5 * m.p * (m.Ld - m.Lq) * c * s;
    const a1 = 1.5 * m.p * m.lambda * s;
    let k;
    if (Math.abs(a2) < 1e-15) k = tau / a1;
    else {
      const disc = a1 * a1 + 4 * a2 * tau;
      if (disc < 0) return null;
      k = (-a1 + Math.sqrt(disc)) / (2 * a2);
    }
    if (!(k >= 0) || k > m.Imax * (1 + 1e-12)) return null;
    const id = k * c;
    const iq = k * s;
    if (voltages(m, wE, id, iq).mag > vmax(m) * (1 + 1e-12)) return null;
    return { k, id, iq, g };
  };
  const N = 20000;
  let best = null;
  let bi = -1;
  for (let i = 0; i <= N; i += 1) {
    const g = Math.PI / 2 + (Math.PI / 2) * (i / N);
    const r = point(g);
    if (r && (!best || r.k < best.k)) { best = r; bi = i; }
  }
  if (!best) return null;
  // refine: minimum current along the feasible boundary, bisection on the first feasible angle
  if (bi > 0 && !point(Math.PI / 2 + (Math.PI / 2) * ((bi - 1) / N))) {
    let lo = Math.PI / 2 + (Math.PI / 2) * ((bi - 1) / N);
    let hi = Math.PI / 2 + (Math.PI / 2) * (bi / N);
    for (let it = 0; it < 200; it += 1) {
      const mid = (lo + hi) / 2;
      if (point(mid)) hi = mid; else lo = mid;
    }
    const r = point(hi);
    if (r && r.k <= best.k) best = r;
  }
  return best;
}

// Speed (rpm) at which f(rpm) crosses zero, bisection.
function bisectRpm(f, lo, hi) {
  for (let i = 0; i < 200; i += 1) {
    const mid = (lo + hi) / 2;
    if (f(lo) * f(mid) <= 0) hi = mid; else lo = mid;
  }
  return (lo + hi) / 2;
}

// ---------------------------------------------------------------------------
// Parameter sets
// ---------------------------------------------------------------------------
const TAU_LIMIT = 400; // N*m, v1 EV_STALL_TORQUE_NM
const BASE_RPM = 4500; // v1 EV_BASE_RPM
const MAX_RPM = 18000; // v1 EV_MAX_RPM
const P_BASE = TAU_LIMIT * rpmToRad(BASE_RPM); // v1 EV_BASE_POWER_W

// Recommended teaching set S1 (surface PMSM, Ld = Lq).
const S1 = { name: 'S1 (SPM, recommended)', p: 4, lambda: 0.1733, Ld: 0.45e-3, Lq: 0.45e-3, Rs: 0.010, Imax: 385, Vdc: 800 };
// Same set with Rs = 0, for the hand calculations.
const S1_ideal = { ...S1, name: 'S1 with Rs = 0', Rs: 0 };

// Commanded envelope: min(torque limit, power limit, electrical capability).
function commanded(m, rpm, fw) {
  const wE = m.p * rpmToRad(rpm);
  const cap = fw ? capability(m, wE).t : capability(m, wE, { gMin: Math.PI / 2, gMax: Math.PI / 2 }).t;
  const pLim = rpm > 0 ? P_BASE / rpmToRad(rpm) : Infinity;
  return { cap, tau: Math.max(0, Math.min(TAU_LIMIT, pLim, cap)) };
}

// ---------------------------------------------------------------------------
section('Inputs');
console.log(`  Node ${process.version}`);
console.log(`  v1 targets: tau_limit = ${TAU_LIMIT} N*m, base = ${BASE_RPM} rpm, max = ${MAX_RPM} rpm, P_base = ${(P_BASE / 1000).toFixed(4)} kW, V_dc = 800 V, p = 4`);
console.log(`  SVPWM linear-range phase-peak limit V_dc/sqrt(3) = ${vmax(S1).toFixed(4)} V`);
for (const m of [S1]) {
  console.log(`  ${m.name}: p=${m.p}, lambda_m=${m.lambda} Wb, Ld=${m.Ld * 1e3} mH, Lq=${m.Lq * 1e3} mH, Rs=${m.Rs} ohm, I_max=${m.Imax} A peak, V_dc=${m.Vdc} V`);
}

// ---------------------------------------------------------------------------
section('A. Re-derivation of audit finding F10 (v1 currents imply a different magnet flux)');
{
  const wE = 4 * rpmToRad(4500);
  const lam600 = 400 / (1.5 * 4 * 600);
  check('lambda_m for 400 N*m at i_q = 600 A, p = 4 (tau = 1.5 p lambda i_q)', 'tau=400, p=4, i_q=600', 0.111111, lam600, 1e-5);
  const e = wE * lam600;
  check('back-EMF phase peak at 4,500 rpm with that lambda_m (V)', `w_e=${wE.toFixed(4)} rad/s`, 209.44, e, 0.01);
  check('back-EMF line-line peak at 4,500 rpm (V) = sqrt(3) * phase peak', '', 362.76, Math.sqrt(3) * e, 0.01);
  const lam800 = 800 / Math.sqrt(3) / wE;
  check('lambda_m whose open-circuit EMF is 800 V line-line peak at 4,500 rpm (Wb)', 'E_ph = 800/sqrt(3)', 0.24503, lam800, 1e-5);
  check('i_q for 400 N*m with that lambda_m (A)', '', 272.07, 400 / (6 * lam800), 0.01);
}

// ---------------------------------------------------------------------------
section('B. v1 readouts re-typed from src/physics/powertrains.ts (audit findings F11, F12)');
function v1(rpm, fw) {
  const speed = Math.abs(rpm);
  let tq;
  if (speed <= 4500) tq = 400;
  else if (!fw || speed > 18000) tq = 0;
  else tq = P_BASE / rpmToRad(speed);
  const unweak = (800 * speed) / 4500;
  if (speed > 4500 && fw && speed <= 18000) {
    const ratio = 4500 / speed;
    return { tq, emf: 800, unweak, ratio, id: -450 * (1 - ratio), iq: (tq / 400 / ratio) * 600 };
  }
  return { tq, emf: unweak, unweak, ratio: 1, id: 0, iq: (tq / 400) * 600 };
}
{
  const r = v1(18000, true);
  check('v1 i_q at 18,000 rpm, full throttle, FW on (A)', 'rpm=18000', 600, r.iq, 1e-9);
  check('v1 i_d at 18,000 rpm (A)', '', -337.5, r.id, 1e-9);
  check('v1 |I_s| at 18,000 rpm (A)', '', 688.41, Math.hypot(r.id, r.iq), 0.01);
  check('v1 |I_s| at 18,000 rpm exceeds the 600 A stall current (F12) -> excess (A)', '', 88.41, Math.hypot(r.id, r.iq) - 600, 0.01);
  check('v1 PMSM_MAX_CURRENT_A = hypot(600, 450) (A)', '', 750, Math.hypot(600, 450), 1e-9);
  const lamF10 = 400 / 3600;
  check('consistent i_q for v1 torque 100 N*m at 18,000 rpm with lambda_m = 0.1111 Wb (F11)', 'tau=100, SPM', 150, r.tq / (6 * lamF10), 1e-6);
  const r9 = v1(9000, true);
  check('v1 i_q at 9,000 rpm (A)', '', 600, r9.iq, 1e-9);
  check('v1 |I_s| at 9,000 rpm (A)', '', 640.8, Math.hypot(r9.id, r9.iq), 0.05);
  check('v1 unweakened back-EMF at 18,000 rpm (V)', '', 3200, r.unweak, 1e-9);
}

// ---------------------------------------------------------------------------
section('C. Recommended set S1: design equations (hand-calculation values, Rs = 0)');
{
  const m = S1_ideal;
  const wEb = 4 * rpmToRad(4500);
  check('design lambda_m = (V_dc/sqrt3)/(sqrt2 * w_e,base) for I_ch = I_max (Wb)', `w_e,base=${wEb.toFixed(4)}`, 0.17327, vmax(m) / (Math.SQRT2 * wEb), 1e-5);
  check('characteristic current lambda_m / L (A)', '', 385.11, m.lambda / m.Ld, 0.01);
  check('current-limited torque 1.5 p lambda_m I_max (N*m)', '', 400.32, 1.5 * m.p * m.lambda * m.Imax, 0.01);
  const iq400 = 400 / (6 * m.lambda);
  check('i_q for 400 N*m (A)', '', 384.69, iq400, 0.01);
  // corner with i_d = 0: w_e = V / sqrt(lambda^2 + (L iq)^2)
  const wc = vmax(m) / Math.hypot(m.lambda, m.Lq * iq400);
  check('corner speed, i_d = 0, Rs = 0 (rpm)', '', 4501.6, radToRpm(wc / m.p), 0.5);
  check('open-circuit EMF at 4,500 rpm, phase peak (V)', '', 326.67, wEb * m.lambda, 0.01);
  check('open-circuit EMF at 4,500 rpm, line-line peak (V)', '', 565.80, Math.sqrt(3) * wEb * m.lambda, 0.01);
  check('open-circuit EMF at 18,000 rpm, line-line peak (V)', '', 2263.2, Math.sqrt(3) * 4 * rpmToRad(18000) * m.lambda, 0.1);
  // FW-off (i_d = 0) torque reaches zero where w_e lambda = V
  check('FW off, i_d = 0: zero-torque speed V/(p lambda) (rpm)', '', 6362.8, radToRpm(vmax(m) / m.lambda / m.p), 0.5);
  // torque at 5,500 rpm with i_d = 0
  const w55 = 4 * rpmToRad(5500);
  const iq55 = Math.sqrt((vmax(m) / w55) ** 2 - m.lambda ** 2) / m.Lq;
  check('FW off, i_d = 0: torque at 5,500 rpm (N*m)', '', 233.0, 6 * m.lambda * iq55, 0.5);
  // capability at 9,000 rpm on current circle + voltage circle: closed form
  const w9 = 4 * rpmToRad(9000);
  const id9 = ((vmax(m) / w9) ** 2 - m.lambda ** 2 - (m.Ld * m.Imax) ** 2) / (2 * m.lambda * m.Ld);
  const iq9 = Math.sqrt(m.Imax ** 2 - id9 ** 2);
  check('FW on: i_d at 9,000 rpm on both limits (A)', '', -288.8, id9, 0.2);
  check('FW on: capability torque at 9,000 rpm (N*m)', '', 264.6, 6 * m.lambda * iq9, 0.3);
  const cap9 = capability(m, w9).t;
  check('numerical optimiser agrees with the closed form at 9,000 rpm (N*m)', 'grid+golden over gamma', 6 * m.lambda * iq9, cap9, 1e-6, 'rel');
  // commanded 200 N*m at 9,000 rpm: minimum-current point
  const p9 = minCurrentPoint(m, w9, 200);
  const iqc = 200 / (6 * m.lambda);
  const idc = (Math.sqrt((vmax(m) / w9) ** 2 - (m.Lq * iqc) ** 2) - m.lambda) / m.Ld;
  check('commanded 200 N*m at 9,000 rpm: i_q (A)', '', 192.4, p9.iq, 0.1);
  check('commanded 200 N*m at 9,000 rpm: i_d closed form vs solver (A)', '', idc, p9.id, 1e-3);
  check('commanded 200 N*m at 9,000 rpm: i_d (A)', '', -192.5, p9.id, 0.2);
  check('commanded 200 N*m at 9,000 rpm: |I_s| (A)', '', 272.1, Math.hypot(p9.id, p9.iq), 0.2);
  const p18 = minCurrentPoint(m, 4 * rpmToRad(18000), 100);
  check('commanded 100 N*m at 18,000 rpm: i_q (A)', '', 96.2, p18.iq, 0.1);
  check('commanded 100 N*m at 18,000 rpm: i_d (A)', '', -288.8, p18.id, 0.3);
  check('commanded 100 N*m at 18,000 rpm: |I_s| (A)', '', 304.4, Math.hypot(p18.id, p18.iq), 0.3);
}

// ---------------------------------------------------------------------------
section('D. Recommended set S1 with Rs = 10 mOhm: corner speeds and envelope');
{
  const m = S1;
  const capAt = (rpm, fw) => commanded(m, rpm, fw).cap;
  const cornerFw = bisectRpm((r) => capAt(r, true) - TAU_LIMIT, 1000, 9000);
  const cornerId0 = bisectRpm((r) => capAt(r, false) - TAU_LIMIT, 1000, 9000);
  const zeroId0 = bisectRpm((r) => capAt(r, false) - 1e-9, 4000, 9000);
  console.log(`  corner (400 N*m no longer reachable), FW on : ${cornerFw.toFixed(1)} rpm`);
  console.log(`  corner, FW off (i_d = 0)                    : ${cornerId0.toFixed(1)} rpm`);
  console.log(`  FW off torque reaches 0 N*m at              : ${zeroId0.toFixed(1)} rpm`);
  check('corner speed with FW, Rs = 10 mOhm, within 3 % of 4,500 rpm', '', 4500, cornerFw, 0.03, 'rel');
  check('corner speed with i_d = 0, Rs = 10 mOhm, within 3 % of 4,500 rpm', '', 4500, cornerId0, 0.03, 'rel');
  check('FW-off zero-torque speed is independent of Rs (rpm)', 'i_q -> 0 so Rs*i_q -> 0', 6362.8, zeroId0, 0.5);

  console.log('\n  Envelope (full throttle). cap = electrical capability; cmd = min(400, P_base/w, cap); v1 = current code.');
  console.log('   rpm   | v1 FW | cmd FW | cap FW | v1 off | cmd off(i_d=0) |  i_d(cmd FW) i_q(cmd FW) |I_s|  |  |v|/Vmax | P_cmd kW');
  let allFeasible = true;
  let worstI = 0;
  let worstV = 0;
  for (let rpm = 0; rpm <= 18000; rpm += 1500) {
    const fw = commanded(m, rpm, true);
    const off = commanded(m, rpm, false);
    const wE = m.p * rpmToRad(rpm);
    const pt = minCurrentPoint(m, wE, fw.tau);
    if (!pt) { allFeasible = false; console.log(`   ${rpm}: infeasible`); continue; }
    const v = voltages(m, wE, pt.id, pt.iq);
    const I = Math.hypot(pt.id, pt.iq);
    worstI = Math.max(worstI, I / m.Imax);
    worstV = Math.max(worstV, v.mag / vmax(m));
    console.log(`   ${String(rpm).padStart(5)} | ${v1(rpm, true).tq.toFixed(1).padStart(5)} | ${fw.tau.toFixed(1).padStart(6)} | ${fw.cap.toFixed(1).padStart(6)} | ${v1(rpm, false).tq.toFixed(1).padStart(6)} | ${off.tau.toFixed(1).padStart(14)} | ${pt.id.toFixed(1).padStart(10)} ${pt.iq.toFixed(1).padStart(9)} ${I.toFixed(1).padStart(6)} | ${(v.mag / vmax(m)).toFixed(4).padStart(9)} | ${((fw.tau * rpmToRad(rpm)) / 1000).toFixed(1)}`);
  }
  check('every commanded FW point 0..18,000 rpm is feasible (1 = yes)', '', 1, allFeasible ? 1 : 0, 0);
  check('max |I_s| / I_max over the commanded envelope', '', 1, worstI, 1e-9, 'le');
  check('max |v| / V_max over the commanded envelope', '', 1, worstV, 1e-9, 'le');
  const t18 = commanded(m, 18000, true);
  check('commanded torque at 18,000 rpm equals v1 (100 N*m)', '', 100, t18.tau, 1e-9);
  check('capability at 18,000 rpm exceeds 100 N*m (FW reaches 18,000 rpm)', '', 100, t18.cap, 0, 'ge');
  const p18 = minCurrentPoint(m, m.p * rpmToRad(18000), 100);
  check('d-axis flux ratio (lambda_m + Ld i_d)/lambda_m at 18,000 rpm, commanded 100 N*m', '', 0.247, (m.lambda + m.Ld * p18.id) / m.lambda, 0.002);
  check('inverter utilisation P_base / (1.5 V_max I_max) at the corner', '', 0.70668, P_BASE / (1.5 * vmax(m) * m.Imax), 1e-4);
  check('electrical frequency at 18,000 rpm, p = 4 (Hz)', '', 1200, (m.p * 18000) / 60, 1e-9);
}

// ---------------------------------------------------------------------------
section('E. Power balance 1.5(v_d i_d + v_q i_q) - 1.5 Rs (i_d^2 + i_q^2) = tau * w_mech');
const ipm = deriveIpm(2.0);
for (const [m, rpm, id, iq] of [
  [S1, 1000, 0, 384.7],
  [S1, 4500, -50, 380],
  [S1, 9000, -192.5, 192.4],
  [S1, 18000, -288.8, 96.2],
  [ipm, 3000, -150, 300],
  [ipm, 12000, -300, 120],
]) {
  const wM = rpmToRad(rpm);
  const wE = m.p * wM;
  const v = voltages(m, wE, id, iq);
  const pin = 1.5 * (v.vd * id + v.vq * iq);
  const pcu = 1.5 * m.Rs * (id * id + iq * iq);
  const pmech = torque(m, id, iq) * wM;
  check(`power balance, ${m.name}, ${rpm} rpm, i_d=${id}, i_q=${iq} (W)`, `P_in=${pin.toFixed(3)} W, P_cu=${pcu.toFixed(3)} W`, pmech, pin - pcu, 1e-6, 'rel');
}

// ---------------------------------------------------------------------------
section('F. IPM variant I1 (saliency Lq/Ld = 2) for Slice 23, same design rule (I_ch = I_max, MTPA corner at 4,500 rpm, Rs = 0)');
function deriveIpm(xi) {
  // MTPA at I_max with lambda = Ld*I: i_d = I*(1 - sqrt(1 + 8(xi-1)^2))/(4(xi-1))
  const r = (1 - Math.sqrt(1 + 8 * (xi - 1) ** 2)) / (4 * (xi - 1));
  const cd = r; // i_d / I
  const cq = Math.sqrt(1 - r * r); // i_q / I
  const wEb = 4 * rpmToRad(4500);
  const V = 800 / Math.sqrt(3);
  const psiPerLdI = Math.hypot(1 + cd, xi * cq); // |psi| / (Ld I)
  const LdI = V / (wEb * psiPerLdI); // = lambda
  const tPerLdI2 = 1.5 * 4 * (cq + (1 - xi) * cd * cq); // tau / (Ld I^2)
  const LdI2 = 400 / tPerLdI2;
  const I = LdI2 / LdI;
  const Ld = LdI / I;
  return { name: `I1 (IPM, Lq/Ld=${xi})`, p: 4, lambda: LdI, Ld, Lq: xi * Ld, Rs: 0, Imax: I, Vdc: 800, cd, cq };
}
{
  const m = ipm;
  console.log(`  derived: lambda_m=${m.lambda.toFixed(5)} Wb, Ld=${(m.Ld * 1e3).toFixed(4)} mH, Lq=${(m.Lq * 1e3).toFixed(4)} mH, I_max=${m.Imax.toFixed(2)} A`);
  check('I1 MTPA current angle at I_max (deg)', 'xi=2, lambda=Ld*I', 120, (Math.atan2(m.cq, m.cd) * 180) / Math.PI, 1e-9);
  check('I1 lambda_m (Wb)', '', 0.13592, m.lambda, 1e-5);
  check('I1 I_max (A)', '', 377.6, m.Imax, 0.1);
  const wEb = 4 * rpmToRad(4500);
  const capB = capability(m, wEb).t;
  check('I1 capability at 4,500 rpm equals 400 N*m (optimiser vs design)', '', 400, capB, 1e-4, 'rel');
  const cap18 = capability(m, 4 * rpmToRad(18000)).t;
  console.log(`  I1 capability at 9,000 rpm: ${capability(m, 4 * rpmToRad(9000)).t.toFixed(1)} N*m; at 18,000 rpm: ${cap18.toFixed(1)} N*m`);
  check('I1 capability at 18,000 rpm exceeds v1 100 N*m', '', 100, cap18, 0, 'ge');
  const id0 = 1.5 * m.p * m.lambda * m.Imax;
  check('I1 torque with i_d = 0 at I_max (N*m): below 400, so i_d = 0 is not MTPA for an IPM', '', 307.9, id0, 0.1);
}

// ---------------------------------------------------------------------------
section('G. Sensitivity: SPM family with corner at 4,500 rpm (Rs = 0), varying lambda_m');
console.log('  lambda_m Wb | I for 400 N*m | L mH   | I_ch/I_max | max speed rpm | cap@18k N*m | inverter kVA = 1.5 V I');
for (const lam of [400 / 3600, 0.15, 0.1733, 0.19, 0.21, 0.23, 0.245]) {
  const I = 400 / (6 * lam);
  const wEb = 4 * rpmToRad(4500);
  const V = 800 / Math.sqrt(3);
  const Lsq = ((V / wEb) ** 2 - lam ** 2) / (I * I);
  if (Lsq <= 0) { console.log(`  ${lam.toFixed(4)}      | ${I.toFixed(1)} | L <= 0: open-circuit EMF already at the limit`); continue; }
  const L = Math.sqrt(Lsq);
  const m = { name: 'sweep', p: 4, lambda: lam, Ld: L, Lq: L, Rs: 0, Imax: I, Vdc: 800 };
  const ich = lam / L;
  // Speed is unbounded when the voltage-circle centre -lambda/L lies inside the current circle (I_ch <= I_max).
  const wMaxE = lam - L * I <= 0 ? Infinity : V / (lam - L * I);
  const maxRpm = wMaxE === Infinity ? Infinity : radToRpm(wMaxE / 4);
  const c18 = capability(m, 4 * rpmToRad(18000)).t;
  console.log(`  ${lam.toFixed(4).padEnd(11)} | ${I.toFixed(1).padStart(13)} | ${(L * 1e3).toFixed(4)} | ${(ich / I).toFixed(3).padStart(6)} | ${String(maxRpm === Infinity ? 'unbounded' : maxRpm.toFixed(0)).padStart(13)} | ${c18.toFixed(1).padStart(11)} | ${((1.5 * V * I) / 1000).toFixed(1)}`);
}
{
  // Rs and voltage-margin sensitivity of the S1 corner
  for (const [label, mm] of [
    ['S1, Rs = 20 mOhm', { ...S1, Rs: 0.02 }],
    ['S1, V_max = 0.95 * V_dc/sqrt3 (control margin)', { ...S1, Vdc: 0.95 * 800 }],
  ]) {
    const corner = bisectRpm((r) => capability(mm, mm.p * rpmToRad(r)).t - TAU_LIMIT, 1000, 9000);
    const c18 = capability(mm, mm.p * rpmToRad(18000)).t;
    console.log(`  ${label}: corner ${corner.toFixed(0)} rpm, capability at 18,000 rpm ${c18.toFixed(1)} N*m`);
  }
}

// ---------------------------------------------------------------------------
section('H. Voltage-limit conventions from the eight inverter switching states (V_dc = 800 V)');
{
  const Vdc = 800;
  // amplitude-invariant Clarke of the phase-to-neutral voltages of each switching state
  let vertex = 0;
  const angles = [];
  for (let k = 0; k < 8; k += 1) {
    const sa = (k >> 2) & 1, sb = (k >> 1) & 1, sc = k & 1;
    const vn = (sa + sb + sc) / 3;
    const va = (sa - vn) * Vdc, vb = (sb - vn) * Vdc, vc = (sc - vn) * Vdc;
    const alpha = (2 / 3) * (va - 0.5 * vb - 0.5 * vc);
    const beta = (2 / 3) * ((Math.sqrt(3) / 2) * (vb - vc));
    const mag = Math.hypot(alpha, beta);
    if (mag > 1e-9) { vertex = Math.max(vertex, mag); angles.push(Math.atan2(beta, alpha)); }
  }
  check('active space-vector magnitude 2 V_dc / 3 (V)', '6 active states', 533.333, vertex, 1e-3);
  // inscribed circle of the hexagon = largest rotating vector in the linear range
  const inscribed = vertex * Math.cos(Math.PI / 6);
  check('SVPWM linear limit = hexagon inscribed radius = V_dc/sqrt(3), phase peak (V)', '', 461.880, inscribed, 1e-3);
  check('same limit as a line-line peak = V_dc (V)', '', 800, Math.sqrt(3) * inscribed, 1e-9);
  check('sine-triangle PWM linear limit V_dc/2, phase peak (V)', 'for comparison', 400, Vdc / 2, 1e-9);
  // six-step: phase-to-neutral levels +-V/3, +-2V/3; fundamental by numerical Fourier
  const N = 600000;
  let a1 = 0;
  let b1 = 0;
  for (let i = 0; i < N; i += 1) {
    const th = ((i + 0.5) / N) * TWO_PI;
    const sector = Math.floor(th / (Math.PI / 3));
    const level = [1, 2, 1, -1, -2, -1][sector] * (Vdc / 3);
    a1 += level * Math.cos(th);
    b1 += level * Math.sin(th);
  }
  const fund = (2 / N) * Math.hypot(a1, b1);
  check('six-step fundamental phase peak 2 V_dc / pi (V), numerical Fourier', `N=${N}`, (2 * Vdc) / Math.PI, fund, 1e-3);
}

// ---------------------------------------------------------------------------
section('I. Drivetrain context (EV_REDUCTION_RATIO = 9.0, WHEEL_RADIUS_M = 0.32)');
{
  const kmh = (rpm) => (rpmToRad(rpm) / 9.0) * 0.32 * 3.6;
  check('road speed at the 4,500 rpm corner (km/h)', '', 60.32, kmh(4500), 0.01);
  check('road speed at 18,000 rpm (km/h)', '', 241.27, kmh(18000), 0.01);
}

// ---------------------------------------------------------------------------
section('J. Independent-review follow-up: corner definitions, Rs labels, FW-off limit of validity, 7.7 point');
{
  const m0 = S1_ideal;
  const m1 = S1;
  // Corner (FW, end of tau_lim), Rs = 0, closed form: torque 400 on the current circle, then |psi| sets the speed.
  const iq400 = 400 / (6 * m0.lambda);
  const idFw = -Math.sqrt(m0.Imax ** 2 - iq400 ** 2);
  const wFw = vmax(m0) / Math.hypot(m0.lambda + m0.Ld * idFw, m0.Lq * iq400);
  check('corner (FW, end of tau_lim), Rs = 0, closed form (rpm)', 'i_q = 400/(6 lambda), i_d = -sqrt(I_max^2 - i_q^2)', 4592.9, radToRpm(wFw / m0.p), 0.1);
  check('i_d at the FW corner, Rs = 0 (A)', '', -15.46, idFw, 0.01);
  const fwSolver = bisectRpm((r) => commanded(m0, r, true).cap - TAU_LIMIT, 1000, 9000);
  check('corner (FW), Rs = 0: solver vs closed form (rpm)', 'bisection on capability = 400', radToRpm(wFw / m0.p), fwSolver, 1e-6, 'rel');
  const capD = (r, fw) => commanded(m1, r, fw).cap;
  check('corner (i_d = 0), Rs = 10 mOhm (rpm)', 'bisection', 4475.0, bisectRpm((r) => capD(r, false) - TAU_LIMIT, 1000, 9000), 0.1);
  check('corner (FW, end of tau_lim), Rs = 10 mOhm (rpm)', 'bisection', 4565.3, bisectRpm((r) => capD(r, true) - TAU_LIMIT, 1000, 9000), 0.1);
  // Capabilities labelled by Rs
  check('S1 capability at 9,000 rpm, Rs = 10 mOhm (N*m)', '', 263.0, capability(m1, m1.p * rpmToRad(9000)).t, 0.05);
  check('S1 capability at 18,000 rpm, Rs = 0 (N*m)', '', 139.3, capability(m0, m0.p * rpmToRad(18000)).t, 0.05);
  check('S1 capability at 18,000 rpm, Rs = 10 mOhm (N*m)', '', 138.2, capability(m1, m1.p * rpmToRad(18000)).t, 0.05);
  const ipm10 = { ...ipm, name: 'I1 with Rs = 10 mOhm', Rs: 0.01 };
  check('I1 capability at 9,000 rpm, Rs = 0 (N*m)', '', 261.0, capability(ipm, 4 * rpmToRad(9000)).t, 0.1);
  check('I1 capability at 9,000 rpm, Rs = 10 mOhm (N*m)', '', 259.3, capability(ipm10, 4 * rpmToRad(9000)).t, 0.05);
  check('I1 capability at 18,000 rpm, Rs = 10 mOhm (N*m)', '', 135.7, capability(ipm10, 4 * rpmToRad(18000)).t, 0.05);
  const w18 = 4 * rpmToRad(18000);
  const p0 = minCurrentPoint(m0, w18, 100);
  check('d-axis flux ratio at 18,000 rpm, commanded 100 N*m, Rs = 0', '', 0.2502, (m0.lambda + m0.Ld * p0.id) / m0.lambda, 0.0005);
  const p1 = minCurrentPoint(m1, w18, 100);
  check('commanded 100 N*m at 18,000 rpm, Rs = 10 mOhm: i_d (A)', '', -289.9, p1.id, 0.05);
  check('commanded 100 N*m at 18,000 rpm, Rs = 10 mOhm: |I_s| (A)', '', 305.4, Math.hypot(p1.id, p1.iq), 0.1);
  // S1 speed range: rounded values give I_ch slightly above I_max, so the range is finite but very large.
  check('S1 I_ch - I_max with rounded values (A, > 0 means finite top speed)', 'lambda/L - I_max', 0.111, m0.lambda / m0.Ld - m0.Imax, 0.001);
  check('S1 zero-torque speed with FW, Rs = 0, V_max/(lambda - L I_max) (rpm)', '', 2.2053e7, radToRpm(vmax(m0) / (m0.lambda - m0.Ld * m0.Imax) / m0.p), 1e-4, 'rel');
  // Corner utilisation is cos 45 deg by construction for the exact design rule (not independent evidence).
  const lamX = vmax(m0) / (Math.SQRT2 * 4 * rpmToRad(4500));
  const IX = 400 / (6 * lamX);
  check('exact design rule: corner utilisation P_base / (1.5 V_max I_max) = 1/sqrt(2)', 'by construction', Math.SQRT1_2, P_BASE / (1.5 * vmax(m0) * IX), 1e-9, 'rel');
  // FW off, above the zero-torque speed: line-line open-circuit EMF reaches V_dc, so the diodes can conduct.
  const nZero = radToRpm(vmax(m0) / m0.lambda / m0.p);
  check('line-line open-circuit EMF sqrt(3) E_0 at the FW-off zero-torque speed equals V_dc (V)', `n = ${nZero.toFixed(2)} rpm`, 800, Math.sqrt(3) * m0.p * rpmToRad(nZero) * m0.lambda, 1e-6);
  // 7.7 worked example at the Rs = 10 mOhm commanded point (inside the voltage limit)
  const w9 = 4 * rpmToRad(9000);
  const c = minCurrentPoint(m1, w9, 200);
  const v = voltages(m1, w9, c.id, c.iq);
  check('7.7 point: i_d, Rs = 10 mOhm, commanded 200 N*m at 9,000 rpm (A)', '', -194.71, c.id, 0.01);
  check('7.7 point: i_q (A)', '', 192.34, c.iq, 0.01);
  check('7.7 point: v_d (V)', '', -328.25, v.vd, 0.01);
  check('7.7 point: v_q (V)', '', 324.94, v.vq, 0.01);
  check('7.7 point: |v| equals V_max (on the voltage limit)', '', vmax(m1), v.mag, 1e-9, 'rel');
  const pin = 1.5 * (v.vd * c.id + v.vq * c.iq);
  const pcu = 1.5 * m1.Rs * (c.id ** 2 + c.iq ** 2);
  check('7.7 point: P_in (W)', '', 189619.2, pin, 0.1);
  check('7.7 point: P_cu (W)', '', 1123.6, pcu, 0.1);
  check('7.7 point: P_in - P_cu = tau * w_m (W)', '', torque(m1, c.id, c.iq) * rpmToRad(9000), pin - pcu, 1e-6, 'rel');
}

console.log(`\n${checks - failures}/${checks} checks passed.`);
process.exit(failures === 0 ? 0 : 1);
