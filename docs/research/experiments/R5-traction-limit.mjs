#!/usr/bin/env node
// R5 experiment: how much does a tyre-grip limit change the launch, and does the answer
// need a wheel-slip state? Standalone Node >= 22; never writes into src/.
//
// Prints:
//   1. constants, retyped here and checked against the production build;
//   2. the hand examples of R5 §7, with a unit check;
//   3. an independent model of both cars with no limit, checked against production;
//   4. 0-100 km/h and 400 m over friction and driven-axle share, static load;
//   5. the R2 §3e figures recomputed;
//   6. what a wheel-slip state would change: wheelspin (sliding friction) and controlled slip;
//   7. what load transfer would change;
//   8. more motor torque against more grip;
//   9. the force at the road with rotating inertias;
//  10. when the launch tie breaks: the traction threshold, checked against a second method.
//
// Production comparison: builds src/physics read-only into a temp dir with
//   npx tsc src/physics/index.ts --ignoreConfig --outDir <tmpdir> --module commonjs --target es2022
// Set R5_BUILD_DIR=<dir> to reuse a build. Exit code 1 on any FAIL.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
let buildDir = process.env.R5_BUILD_DIR ? resolve(process.env.R5_BUILD_DIR) : undefined;
if (!buildDir) {
  buildDir = mkdtempSync(join(tmpdir(), 'r5-physics-'));
  process.on('exit', () => rmSync(buildDir, { recursive: true, force: true })); // only the directory this run made
  execFileSync('npx', ['tsc', 'src/physics/index.ts', '--ignoreConfig', '--outDir', buildDir, '--module', 'commonjs', '--target', 'es2022'], { cwd: repoRoot, stdio: 'inherit' });
}
if (!existsSync(join(buildDir, 'package.json'))) writeFileSync(join(buildDir, 'package.json'), '{"type":"commonjs"}\n');
const require = createRequire(join(buildDir, 'index.js'));
const P = require(join(buildDir, 'index.js'));

let failures = 0;
const check = (label, expected, actual, tol) => {
  const ok = Math.abs(expected - actual) <= tol;
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}: expected ${expected}, actual ${+actual.toPrecision(9)}, tol ${tol}`);
};
const f = (x, d = 2) => x.toFixed(d);

// 1. Constants, retyped from 55ddf6c.
const C = {
  m: 1650, g: 9.81, crr: 0.012, k: 0.5 * 1.225 * 0.28 * 2.3, r: 0.32,
  gears: [3.8, 2.4, 1.7, 1.3, 1.0, 0.8], final: 3.5, iceEta: 0.88, shiftS: 0.3, slipRpm: 2800, upRpm: 6200,
  evG: 9, evEta: 0.95, evTq: 400, evBase: 4500,
};
const RPM = Math.PI / 30; // rad/s per rpm
const V100 = 100 / 3.6;
const W = C.m * C.g;
console.log('# 1. constants against production');
check('mass (kg)', C.m, P.VEHICLE_PARAMS.massKg, 0);
check('wheel radius (m)', C.r, P.WHEEL_RADIUS_M, 0);
check('EV stall torque (N m)', C.evTq, P.EV_STALL_TORQUE_NM, 0);
check('EV reduction', C.evG, P.EV_REDUCTION_RATIO, 0);
check('ICE launch slip speed (rpm)', C.slipRpm, P.ICE_LAUNCH_RPM_MAX, 0);
check('ICE upshift (rpm)', C.upRpm, P.ICE_UPSHIFT_RPM, 0);

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const iceTq = (n) => (n <= 3800 ? 180 + 180 * smooth(800, 3800, n) : n <= 6500 ? 360 - 85 * smooth(3800, 6500, n) : 0);
/** Motor torque at rotor speed n (rpm); `tq` with the same peak power, so its base speed is power/torque. */
const evTqAt = (n, tq = C.evTq, powerX = 1) => Math.min(tq, (powerX * C.evTq * C.evBase) / Math.max(n, 1e-9));

/** Grip limit on the driving force (N). `h` is CG height / wheelbase; `side` +1 rear drive, -1 front drive. */
function gripN(o, drag) {
  if (o.mu === undefined) return Infinity;
  const h = (o.side ?? 1) * (o.h ?? 0);
  return (o.mu * (W * o.share - h * drag)) / (1 - o.mu * h);
}

/**
 * Full-throttle run on the flat, with the engine's upshift landed on exactly. dt 0.5 ms.
 * o: car, mu, share, h, side, tq (EV), powerX (EV peak power multiple), slip (slip ratio while
 * limited), shiftS (ICE), J (rotating inertias), trace (array that receives [t, v] after every step).
 */
function run(o, dt = 5e-4) {
  let v = 0, x = 0, t = 0, gear = 0, shift = 0, limitedUntil = 0, slipJ = 0, tractiveJ = 0;
  const out = {};
  const wheels = o.J ? o.J.wheels / (C.r * C.r) : 0;
  while (t < 60 && out.t400 === undefined) {
    const G = o.car === 'ev' ? C.evG : C.gears[gear] * C.final;
    let force = 0, geared = 0, locked = true;
    const drag = C.k * v * v + C.crr * W;
    if (o.car === 'ev') {
      const spin = o.slip && o.limited ? 1 / (1 - o.slip) : 1;
      force = (evTqAt((v * spin * G) / C.r / RPM, o.tq, o.powerX) * G * C.evEta) / C.r;
      if (o.J) geared = (o.J.rotor * G * G) / (C.r * C.r);
    } else if (shift <= 0) {
      const n = (v * G) / C.r / RPM;
      locked = n >= C.slipRpm;
      force = (iceTq(locked ? n : C.slipRpm) * G * C.iceEta) / C.r;
      if (o.J) geared = ((o.J.input + (locked ? o.J.engine : 0)) * G * G) / (C.r * C.r);
    }
    // The force at the driven tyres excludes what spins up the driven side (half the wheels and the geared parts).
    const driven = wheels / 2 + geared;
    const cap = gripN(o, drag);
    const aCap = (cap - drag) / (C.m + wheels / 2);
    const aFree = (force - drag) / (C.m + wheels + geared);
    const limited = force > 0 && aFree > aCap;
    o.limited = limited;
    const a = limited ? aCap : aFree;
    const applied = limited ? cap + driven * aCap : force;
    let h = dt;
    let up = false;
    if (o.car === 'ice') {
      if (shift > 0) h = Math.min(h, shift);
      else if (gear < 5 && a > 0) {
        const s = ((C.upRpm * RPM * C.r) / G - v) / a;
        if (s <= h) { h = Math.max(0, s); up = true; }
      }
    }
    const v1 = v + a * h;
    const dx = 0.5 * (v + v1) * h;
    if (o.slip && limited) slipJ += (cap * dx * o.slip) / (1 - o.slip);
    tractiveJ += applied * dx;
    for (const [name, mark] of [['t50', 50 / 3.6], ['t100', V100]]) if (out[name] === undefined && v1 >= mark) out[name] = t + ((mark - v) / (v1 - v)) * h;
    if (x + dx >= 400) { out.t400 = t + ((400 - x) / dx) * h; out.trap = v1; }
    if (limited) { limitedUntil = t + h; out.vLimited = v1; }
    if (shift > 0) { shift -= h; if (shift < 1e-12) { shift = 0; gear += 1; } } else if (up) { shift = o.shiftS ?? C.shiftS; if (shift === 0) gear += 1; }
    v = v1; x += dx; t += h;
    if (o.trace) o.trace.push([t, v]);
  }
  return { ...out, limitedUntil, slipJ, tractiveJ };
}
const show = (r) => `0-50 ${f(r.t50)}  0-100 ${f(r.t100)}  400 m ${f(r.t400)} s  trap ${f(r.trap)} m/s  limited until ${f(r.limitedUntil)} s (${f((r.vLimited ?? 0) * 3.6, 0)} km/h)`;

console.log('\n# 2. hand examples (R5 §7)');
const evN = (400 * 9 * 0.95) / 0.32;
const iceN = (iceTq(2800) * 13.3 * 0.88) / 0.32;
check('weight m g (N)', 16186.5, W, 1e-9);
check('EV demand 400*9*0.95/0.32 (N)', 10687.5, evN, 1e-9);
check('ICE demand at the slip target (N)', 11460, iceN, 0.5);
check('grip, mu 0.9 x share 0.52 (N)', 7575.3, 0.9 * 0.52 * W, 0.05);
check('EV acceleration at that grip (m/s2)', 4.473, (0.9 * 0.52 * W - C.crr * W) / C.m, 5e-4);
check('EV acceleration without a limit (m/s2)', 6.360, (evN - C.crr * W) / C.m, 5e-4);
check('motor torque that grip can use (N m)', 283.5, (0.9 * 0.52 * W * 0.32) / (9 * 0.95), 0.05);
check('friction the EV needs at share 0.52', 1.270, evN / (0.52 * W), 5e-4);
console.log('units: mu [1] x m [kg] x g [m/s2] x share [1] = kg m/s2 = N; tau [N m] x G [1] x eta [1] / r [m] = N');

console.log('\n# 3. no limit: this model against production at 1/3840 s');
{
  const store = P.createSimulationStore({ initialControls: { throttle: 1 } });
  const s = store.getMutableState();
  const got = {};
  for (let i = 0; i < 20 * 3840; i += 1) {
    const [a, b, t] = [s.ev.velocityMps, s.ice.velocityMps, s.timeS];
    store.step(1 / 3840);
    if (a < V100 && s.ev.velocityMps >= V100) got.ev = t + (V100 - a) / (s.ev.velocityMps - a) / 3840;
    if (b < V100 && s.ice.velocityMps >= V100) got.ice = t + (V100 - b) / (s.ice.velocityMps - b) / 3840;
  }
  // Both schemes are first order; the two step errors together stay under 2 ms.
  for (const car of ['ev', 'ice']) {
    const r = run({ car });
    check(`${car} 0-100 km/h (s)`, +got[car].toFixed(4), r.t100, 2e-3);
    check(`${car} 400 m (s)`, +s[car].quarterMile.timeS.toFixed(4), r.t400, 2e-3);
  }
}

const base = { ev: run({ car: 'ev' }), ice: run({ car: 'ice' }) };
console.log('EV  ', show(base.ev));
console.log('ICE ', show(base.ice));

console.log('\n# 4. static-load limit over friction and driven-axle share');
const LAYOUTS = [['EV rear', 'ev', [0.5, 0.52, 0.54]], ['ICE rear', 'ice', [0.48, 0.5]], ['ICE front', 'ice', [0.6]]];
for (const [name, car, shares] of LAYOUTS) {
  for (const share of shares) for (const mu of [0.3, 0.5, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3]) {
    console.log(`${name.padEnd(9)} share ${f(share)} mu ${f(mu, 1)}  ${show(run({ car, mu, share }))}`);
  }
}
console.log('EV lead (ICE minus EV, s): equal share 0.50, then EV 0.52 against front-drive 0.60');
for (const mu of [0.3, 0.5, 0.7, 0.9, 1.0, 1.2, undefined]) {
  const row = [[0.5, 0.5], [0.52, 0.6]].map(([e, i]) => { const [a, b] = [run({ car: 'ev', mu, share: e }), run({ car: 'ice', mu, share: i })]; return `0-50 ${f(b.t50 - a.t50)}  0-100 ${f(b.t100 - a.t100)}  400 m ${f(b.t400 - a.t400)}`; });
  console.log(`mu ${mu ?? 'none'}  ${row.join('   |   ')}`);
}

console.log('Where the lead comes from (equal shares): an ICE that shifts in 0 s removes the shift interrupts and leaves the rest');
for (const [mu, share] of [[0.3, 0.5], [0.5, 0.5], [0.7, 0.5], [0.9, 0.5], [1.0, 0.5], [1.2, 0.5], [1.2, 0.6], [undefined, 0.5]]) {
  const [e, i, z] = [run({ car: 'ev', mu, share }), run({ car: 'ice', mu, share }), run({ car: 'ice', mu, share, shiftS: 0 })];
  console.log(`mu ${mu ?? 'none'} share ${f(share)}  0-100: lead ${f(i.t100 - e.t100)} s = shifts ${f(i.t100 - z.t100)} + wheel power ${f(z.t100 - e.t100)}   |   400 m: ${f(i.t400 - e.t400)} = ${f(i.t400 - z.t400)} + ${f(z.t400 - e.t400)}`);
}

console.log('\n# 5. R2 §3e recomputed (mu 1.0; R2 gave 6.04 s at share 0.50 and 5.63 s at 0.55, at 60 Hz)');
check('EV 0-100, share 0.50 (s)', 6.04, run({ car: 'ev', mu: 1, share: 0.5 }).t100, 0.01);
check('EV 0-100, share 0.55 (s)', 5.63, run({ car: 'ev', mu: 1, share: 0.55 }).t100, 0.01);

console.log('\n# 6. what a wheel-slip state would change (EV, share 0.52)');
for (const mu of [0.8, 1.0]) {
  const cap = run({ car: 'ev', mu, share: 0.52 });
  console.log(`mu ${f(mu, 1)} cap at peak friction   ${show(cap)}`);
  console.log(`mu ${f(mu, 1)} full wheelspin, 0.75mu ${show(run({ car: 'ev', mu: 0.75 * mu, share: 0.52 }))}`);
  for (const slip of [0.05, 0.1, 0.2]) {
    const r = run({ car: 'ev', mu, share: 0.52, slip });
    console.log(`mu ${f(mu, 1)} controlled slip ${f(slip)}   0-100 ${f(r.t100, 3)} s (${f(1000 * (r.t100 - cap.t100), 0)} ms later); dissipated at the tyre ${f(r.slipJ / 1000, 1)} kJ`);
  }
}

console.log('a controller that holds less than peak friction acts like a lower mu:');
for (const mu of [0.8, 1.0]) for (const part of [0.95, 0.9]) console.log(`mu ${f(mu, 1)} at ${part} of the peak: 0-100 ${f(run({ car: 'ev', mu: part * mu, share: 0.52 }).t100 - run({ car: 'ev', mu, share: 0.52 }).t100)} s later`);
console.log('step size: halving 0.5 ms moves every limited 0-100 km/h time by less than 1 ms');
for (const [name, o] of [['EV mu 1.0', { car: 'ev', mu: 1, share: 0.52 }], ['ICE mu 0.8', { car: 'ice', mu: 0.8, share: 0.5 }]]) check(`${name} (s)`, +run(o, 2.5e-4).t100.toFixed(4), run(o).t100, 1e-3);

console.log('\n# 7. what load transfer would change (h/L: EV 0.165, rear ICE 0.191, front ICE 0.207)');
const TRANSFER = [['EV rear', { car: 'ev', share: 0.52, side: 1 }, 0.165], ['ICE rear', { car: 'ice', share: 0.5, side: 1 }, 0.191], ['ICE front', { car: 'ice', share: 0.6, side: -1 }, 0.207]];
for (const mu of [0.5, 0.8, 1.0, 1.2]) for (const [name, o, h] of TRANSFER) {
  const [a, b] = [run({ ...o, mu }), run({ ...o, mu, h })];
  console.log(`mu ${f(mu, 1)} ${name.padEnd(9)} grip at rest ${f(gripN({ ...o, mu }, C.crr * W), 0)} -> ${f(gripN({ ...o, mu, h }, C.crr * W), 0)} N; 0-100 ${f(a.t100)} -> ${f(b.t100)} s`);
}

console.log('\n# 8. more torque at the same power, or more grip? (EV, share 0.52)');
for (const [mu, tq] of [[undefined, 400], [undefined, 600], [0.9, 280], [0.9, 400], [0.9, 600], [0.9, 800], [1.0, 400]]) console.log(`mu ${mu ?? 'none'} torque ${tq} N m  ${show(run({ car: 'ev', mu, share: 0.52, tq }))}`);
console.log(`mu 0.9 torque 800 N m and twice the power  ${show(run({ car: 'ev', mu: 0.9, share: 0.52, tq: 800, powerX: 2 }))}`);
check('at mu 0.9, 800 N m gains nothing over 400 N m to 50 km/h (s)', 0, run({ car: 'ev', mu: 0.9, share: 0.52, tq: 800 }).t50 - run({ car: 'ev', mu: 0.9, share: 0.52, tq: 400 }).t50, 1e-9);

console.log('\n# 9. force at the driven tyres with the illustrative inertias of R4 (4.0, 0.015, 0.2, 0.04 kg m2)');
{
  const J = { wheels: 4, input: 0.015, engine: 0.2, rotor: 0.04 };
  const q = C.r * C.r;
  const mw = J.wheels / q;
  const drag = C.crr * W;
  const locked = ((J.input + J.engine) * 13.3 ** 2) / q;
  const v = (2800 * RPM * C.r) / 13.3; // lock-up speed, 7.055 m/s
  const d = C.k * v * v + drag;
  const a = (iceN - d) / (C.m + mw + locked);
  check('ICE at lock-up: wheel force 11,460 N, m_eq (kg)', 2060.47, C.m + mw + locked, 0.01);
  check('  acceleration (m/s2)', 5.458, a, 5e-4);
  check('  force at the driven tyres, driven side = half the wheels + gearbox + engine (N)', 9326.4, iceN - (mw / 2 + locked) * a, 0.1);
  check('  the same with all four wheels wrongly put on the driven side (N)', 9219.8, iceN - (mw + locked) * a, 0.1);
  check('  the same from Newton on everything else: (m + half the wheels) a + drag (N)', iceN - (mw / 2 + locked) * a, (C.m + mw / 2) * a + d, 1e-9);
  for (const o of [{ car: 'ev', share: 0.52 }, { car: 'ice', share: 0.5 }]) for (const mu of [undefined, 1.0, 0.8]) console.log(`${o.car.padEnd(3)} mu ${mu ?? 'none'}  ${show(run({ ...o, mu, J }))}`);
}

console.log('\n# 10. when the launch tie breaks (0-50 km/h, full throttle, flat road, static load)');
{
  // A second method: time as an integral over speed, t = integral of dv / a(v), by the midpoint rule,
  // split at clutch lock-up. It shares the retyped constants and torque curves with run(), and
  // restates the force and mass formulas on purpose, so that an error in one of the two shows.
  const V50 = 50 / 3.6;
  const J = { wheels: 4, input: 0.015, engine: 0.2, rotor: 0.04 };
  const q = C.r * C.r;
  const G1 = C.gears[0] * C.final;
  const vLock = (C.slipRpm * RPM * C.r) / G1;
  const demandN = (car, v, tq) => (car === 'ev' ? (evTqAt((v * C.evG) / C.r / RPM, tq) * C.evG * C.evEta) / C.r : (iceTq(Math.max(C.slipRpm, (v * G1) / C.r / RPM)) * G1 * C.iceEta) / C.r);
  const undrivenKg = (inertia) => (inertia ? inertia.wheels / 2 / q : 0);
  const drivenKg = (car, v, inertia) => (inertia ? undrivenKg(inertia) + (car === 'ev' ? inertia.rotor * C.evG ** 2 : (inertia.input + (v >= vLock ? inertia.engine : 0)) * G1 ** 2) / q : 0);
  const dragN = (v) => C.k * v * v + C.crr * W;
  function timeTo50(car, product, { inertia, tq } = {}) {
    let t = 0;
    for (const [from, to] of [[0, vLock], [vLock, V50]]) {
      const n = 20000;
      const dv = (to - from) / n;
      for (let i = 0; i < n; i += 1) {
        const v = from + dv * (i + 0.5);
        const carriedKg = C.m + undrivenKg(inertia);
        t += dv / Math.min((product * W - dragN(v)) / carriedKg, (demandN(car, v, tq) - dragN(v)) / (carriedKg + drivenKg(car, v, inertia)));
      }
    }
    return t;
  }
  /** The traction threshold: the largest mu x share at which the car stays grip-limited at every speed up to 50 km/h. */
  function threshold(car, inertia) {
    let least = Infinity;
    for (let i = 0; i <= 20000; i += 1) {
      const v = (V50 * i) / 20000;
      const x = drivenKg(car, v, inertia) / (C.m + undrivenKg(inertia));
      least = Math.min(least, (demandN(car, v) + x * dragN(v)) / (W * (1 + x)));
    }
    return least;
  }
  const at = (product, more = {}) => ({ mu: product / 0.5, share: 0.5, ...more });
  const lead = (o, ev = {}) => run({ car: 'ice', ...o }).t50 - run({ car: 'ev', ...o, ...ev }).t50;
  /**
   * Largest speed difference between the cars at equal times, while the EV is below `kmh`.
   * An upshift cuts one of the ICE's steps, so from there on its times differ from the EV's.
   */
  const speedGap = (o, kmh = 50) => {
    const [e, i] = [[], []];
    run({ car: 'ev', ...o, trace: e }); run({ car: 'ice', ...o, trace: i });
    let n = 0;
    return e.reduce((worst, [t, v]) => {
      if (v >= kmh / 3.6) return worst;
      while (i[n][0] < t && n < i.length - 1) n += 1; // bounded: n only grows, to the end of the trace
      const [t1, v1] = i[n];
      const [t0, v0] = n > 0 ? i[n - 1] : [0, 0];
      return Math.max(worst, Math.abs(v - (t1 === t ? v1 : v0 + ((v1 - v0) * (t - t0)) / (t1 - t0))));
    }, 0);
  };

  const [kEv, kIce] = [threshold('ev'), threshold('ice')];
  check('tie: EV threshold, 10,687.5 / 16,186.5', 0.66027, kEv, 5e-6);
  check('tie: ICE threshold, 11,001.7 / 16,186.5 (set at 50 km/h)', 0.67968, kIce, 5e-6);
  console.log('friction at which the tie breaks, 0.66027 / share: ' + [0.5, 0.52, 0.55, 0.6, 0.65, 0.7].map((s) => `share ${f(s)} -> ${f(kEv / s, 3)}`).join(', '));

  console.log('the owner\'s counterexample: mu 1.2, share 0.60 (product 0.72)');
  const owner = { mu: 1.2, share: 0.6 };
  check('tie: counterexample, EV 0-50 km/h (s)', 2.189241, run({ car: 'ev', ...owner }).t50, 1e-6);
  check('tie: counterexample, ICE 0-50 km/h (s)', 2.026122, run({ car: 'ice', ...owner }).t50, 1e-6);
  // Constant force: dv/dt = (F - R - k v^2)/m has the closed form below.
  const root = Math.sqrt((10687.5 - C.crr * W) * C.k);
  check('tie: EV on its own torque, closed form (s)', 2.189243, (C.m / root) * Math.atanh((V50 * C.k) / root), 1e-6);
  check('tie: ICE by the second method (s)', 2.026134, timeTo50('ice', 0.72), 1e-6);

  console.log('just below, at and just above the threshold (ICE minus EV, s)');
  for (const d of [-0.005, -0.0005, 0]) {
    check(`tie: product ${f(0.66027 + d, 5)}, largest speed difference to 50 km/h (m/s)`, 0, speedGap(at(kEv + d)), 1e-9);
    check(`tie: product ${f(0.66027 + d, 5)}, difference in time`, 0, lead(at(kEv + d)), 1e-9);
  }
  for (const [d, expected] of [[0.0005, -0.0017], [0.005, -0.0168], [0.0194, -0.0638]]) {
    check(`tie broken: product ${f(0.66027 + d, 5)}, difference in time`, expected, lead(at(kEv + d)), 5e-5);
    check(`tie broken: product ${f(0.66027 + d, 5)}, the same by the second method`, timeTo50('ice', kEv + d) - timeTo50('ev', kEv + d), lead(at(kEv + d)), 5e-5);
  }

  const kFree = (360 * G1 * C.iceEta) / C.r / W;
  check('product above which the ICE is never limited, 360 N m x 13.3 x 0.88 / 0.32 / 16,186.5', 0.81346, kFree, 5e-6);
  console.log('product  EV       ICE      ICE - EV | second method: EV, ICE, difference');
  let methodsGap = 0;
  for (const product of [0.6, kEv - 0.0005, kEv, kEv + 0.0005, kEv + 0.005, 0.72, kFree, 1]) {
    const [e, i] = [run({ car: 'ev', ...at(product) }).t50, run({ car: 'ice', ...at(product) }).t50];
    const [e2, i2] = [timeTo50('ev', product), timeTo50('ice', product)];
    methodsGap = Math.max(methodsGap, Math.abs(e - e2), Math.abs(i - i2));
    console.log(`${f(product, 5)}  ${f(e, 3)}  ${f(i, 3)}  ${f(i - e, 4)} | ${f(e2, 3)}  ${f(i2, 3)}  ${f(i2 - e2, 4)}`);
  }
  check('tie: largest difference between the two methods in this table (s)', 0, methodsGap, 5e-5);

  const grid = { tie: 0, broken: 0, wrong: 0 };
  for (let mu = 3; mu <= 14; mu += 1) for (let share = 40; share <= 75; share += 5) {
    const o = { mu: mu / 10, share: share / 100 };
    const d = lead(o);
    const tie = Math.abs(d) < 1e-9;
    grid[tie ? 'tie' : 'broken'] += 1;
    if (tie !== (o.mu * o.share <= kEv) || (!tie && d >= 0)) grid.wrong += 1;
  }
  console.log(`grid of friction 0.3-1.4 by share 0.40-0.75: ${grid.tie} ties, ${grid.broken} broken`);
  check('tie: grid cases where the threshold predicts the wrong result', 0, grid.wrong, 0);

  console.log('cause: change one thing at a time, at product 0.67 (EV on its own torque, ICE on grip)');
  check('tie broken: product 0.67', -0.0324, lead(at(0.67)), 5e-5);
  check('tie: a 410 N m motor restores it', 0, lead(at(0.67), { tq: 410 }), 1e-9);
  check('tie broken: an ICE that shifts in 0 s changes nothing', 0, run({ car: 'ice', ...at(0.67), shiftS: 0 }).t50 - run({ car: 'ice', ...at(0.67) }).t50, 1e-12);
  check('tie broken: nor does a step four times smaller', lead(at(0.67)), run({ car: 'ice', ...at(0.67) }, 1.25e-4).t50 - run({ car: 'ev', ...at(0.67) }, 1.25e-4).t50, 1e-5);

  console.log('the tie also ends at the ICE\'s first upshift, however low the grip');
  check('tie: product 0.15, largest speed difference to 56 km/h (m/s)', 0, speedGap(at(0.15), 56), 1e-9);
  console.log(`product 0.15, largest speed difference to 60 km/h: ${f(speedGap(at(0.15), 60), 3)} m/s (upshift at ${f((C.upRpm * RPM * C.r * 3.6) / 13.3, 1)} km/h)`);

  console.log('the threshold moves with throttle and direction (no inertia)');
  const launchIceN = (throttle, ratio) => (throttle * iceTq(800 + 2000 * throttle) * ratio * C.iceEta) / C.r;
  check('threshold at half throttle: EV, 0.5 x 10,687.5 / 16,186.5', 0.3301, demandN('ev', 0) / 2 / W, 5e-5);
  check('threshold at half throttle: ICE at launch, 1,800 rpm, 113.3 N m', 0.25609, launchIceN(0.5, 13.3) / W, 5e-5);
  check('threshold in reverse: ICE at launch, ratio 3.4 x 3.5 = 11.9', 0.63348, launchIceN(1, 11.9) / W, 5e-5);
  // Production, no limit, half throttle: the EV, not the ICE, is the quicker car.
  const productionLead = (controls) => {
    const store = P.createSimulationStore({ initialControls: controls });
    const state = store.getMutableState();
    const reached = {};
    for (let i = 0; i < 6 * 3840; i += 1) {
      store.step(1 / 3840);
      for (const car of ['ev', 'ice']) if (reached[car] === undefined && Math.abs(state[car].velocityMps) >= V50) reached[car] = state.timeS;
    }
    return reached.ice - reached.ev;
  };
  check('no limit, half throttle, production: ICE minus EV to 50 km/h (s)', 0.208, productionLead({ throttle: 0.5 }), 1e-3);
  check('no limit, 70 % throttle, production (s)', -0.056, productionLead({ throttle: 0.7 }), 1e-3);
  check('no limit, reverse, production (s)', 0, productionLead({ throttle: 1, gearSelector: 'R' }), 1e-3);

  console.log('with the illustrative inertias (4.0, 0.015, 0.2, 0.04 kg m2)');
  const [jEv, jIce] = [threshold('ev', J), threshold('ice', J)];
  check('tie with inertias: EV threshold', 0.64099, jEv, 5e-6);
  check('tie with inertias: ICE threshold, now the lower one', 0.55390, jIce, 5e-6);
  check('tie with inertias: product 0.55, largest speed difference (m/s)', 0, speedGap(at(0.55, { J })), 1e-9);
  check('tie with inertias broken: product 0.60, the ICE is now behind (s)', 0.0118, lead(at(0.6, { J })), 5e-5);
  check('tie with inertias broken: the same by the second method (s)', timeTo50('ice', 0.6, { inertia: J }) - timeTo50('ev', 0.6, { inertia: J }), lead(at(0.6, { J })), 5e-5);
  check('tie with inertias broken: no limit, the ICE is ahead (s)', -0.0475, lead({ J }), 2e-4);
  check('equal times are not proof of equal motion: product 0.6609 with inertias, difference in time (s)', 0, lead(at(0.6609, { J })), 2e-4);
  const between = [0.56, 0.58, 0.6, 0.62, 0.63, 0.64, 0.645, 0.65, 0.66].map((product) => [lead(at(product, { J })), product]);
  const [most, where] = between.reduce((a, b) => (b[0] > a[0] ? b : a));
  check('tie with inertias broken: largest EV lead between the two thresholds (s)', 0.044, most, 1e-3);
  console.log(`  found at product ${where}`);
  const withJ = { mu: 0.9, share: 0.5, J };
  const [e, i, z] = [run({ car: 'ev', ...withJ }), run({ car: 'ice', ...withJ }), run({ car: 'ice', ...withJ, shiftS: 0 })];
  console.log(`  mu 0.9 share 0.50 with inertias, 0-100: lead ${f(i.t100 - e.t100)} s = shifts ${f(i.t100 - z.t100)} + wheel power ${f(z.t100 - e.t100)}`);
  console.log(`  at product 0.6609 the speeds differ by up to ${f(speedGap(at(0.6609, { J })), 3)} m/s on the way`);
}

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) FAILED.`);
process.exitCode = failures === 0 ? 0 : 1;
