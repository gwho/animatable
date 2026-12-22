#!/usr/bin/env node
// P2 (#117, ADR 0013): the measured numbers the ADR quotes. Standalone Node >= 22; writes nothing.
//   node docs/research/experiments/P2-equivalent-mass.mjs
// Prints, for the illustrative inertias of R4: the change in 0-100 km/h and 400 m times at 60 Hz;
// step-size convergence at 30·2^k Hz (k = 0..8) plus 45, 75, 105 Hz; the coast-down fit over 64
// rates (D5-10); and the largest ledger residual met. Error = Q_h - Q* (R13.5a). About 45 s.
import { loadPhysics } from '../../../scripts/lib/physics-bundle.mjs';

const P = await loadPhysics();
const NONE = { wheelsKgM2: 0, gearboxInputKgM2: 0, engineKgM2: 0, evRotorKgM2: 0 };
const J = { wheelsKgM2: 4, gearboxInputKgM2: 0.015, engineKgM2: 0.2, evRotorKgM2: 0.04 };
const mk = (c, inertia = J) => P.createSimulationStore({ initialControls: c, params: { inertia } });
let worst = { abs: 0, rel: 0, where: '' };
function run(store, car, dt, hit, limit, label) {
  const st = store.getMutableState(); const k = st[car]; const led = store.getEnergyLedger();
  for (let i = 0; i < limit / dt; i++) {
    const a = { t: st.timeS, v: k.velocityMps };
    store.step(dt);
    for (const c of ['ice', 'ev']) { const r = Math.abs(P.ledgerResidualJ(led[c])), m = P.ledgerWorkMagnitudeJ(led[c]); if (r > worst.abs) worst = { abs: r, rel: r / m, where: label }; }
    const h = hit(a, k, st, dt); if (h !== undefined) return h;
  }
  return NaN;
}
const cross = (target, up) => (a, k, st, dt) => (up ? k.velocityMps >= target : k.velocityMps <= target) ? a.t + ((target - a.v) / (k.velocityMps - a.v)) * dt : undefined;
const Q = {
  'EV 0–100 km/h (s)': (dt) => run(mk({ throttle: 1 }), 'ev', dt, cross(100 / 3.6, true), 40, 'EV launch'),
  'ICE 0–100 km/h (s)': (dt) => run(mk({ throttle: 1 }), 'ice', dt, cross(100 / 3.6, true), 40, 'ICE launch'),
  'ICE 400 m time (s)': (dt) => run(mk({ throttle: 1 }), 'ice', dt, (a, k) => k.quarterMile?.timeS, 40, 'ICE QM'),
  'ICE 400 m trap (m/s)': (dt) => run(mk({ throttle: 1 }), 'ice', dt, (a, k) => k.quarterMile?.trapSpeedMps, 40, 'ICE QM'),
  'Coast 30→5 m/s, auto D (s)': (dt) => { const s = mk({ throttle: 0 }); s.setVehicleSpeed(30); return run(s, 'ice', dt, cross(5, false), 400, 'coast'); },
  // The release splits its step, so v(t) has a kink at the target: extrapolate with the first sub-interval's own acceleration.
  'T5 release time (s)': (dt) => {
    const build = () => { const s = mk({ throttle: 0.3, gradePercent: 10, iceGearMode: 'locked-4th' }); s.setVehicleSpeed(11); return s; };
    const target = ((1400 * Math.PI) / 30) * 0.32 / 4.55;
    let n = 0; const s = build(); while (s.getMutableState().ice.velocityMps > target) { s.step(dt); n++; }
    const r = build(); for (let i = 0; i < n - 1; i++) r.step(dt);
    const v = r.getMutableState().ice.velocityMps; r.step(1e-12);
    return (n - 1) * dt + (target - v) / r.getMutableState().ice.accelerationMps2;
  },
};
const base = Array.from({ length: 9 }, (_, k) => 30 * 2 ** k);
for (const [name, f] of Object.entries(Q)) {
  const q = base.map((hz) => f(1 / hz));
  const n = q.length;
  const star = 2 * q[n - 1] - q[n - 2];
  console.log(`\n## ${name}\nRichardson Q* = ${star.toFixed(9)}\n\n| Hz | Q | error Q − Q* | R_k | order log2 R_k |\n| --- | --- | --- | --- | --- |`);
  q.forEach((x, k) => { const R = k + 2 < n ? (q[k] - q[k + 1]) / (q[k + 1] - q[k + 2]) : NaN; console.log(`| ${base[k]} | ${x.toFixed(9)} | ${(x - star).toExponential(3)} | ${Number.isNaN(R) ? '' : R.toFixed(4)} | ${Number.isNaN(R) ? '' : (R > 0 ? Math.log2(R).toFixed(3) : 'n/a')} |`); });
  for (const hz of [45, 75, 105]) { const x = f(1 / hz); console.log(`| ${hz} (non-integer shift) | ${x.toFixed(9)} | ${(x - star).toExponential(3)} | | error×Hz = ${((x - star) * hz).toFixed(4)} |`); }
  console.log('error×Hz at 2^k rates:', q.map((x, k) => ((x - star) * base[k]).toFixed(4)).join(', '));
}

{
  const percent = (f) => ((f(J) / f(NONE) - 1) * 100).toFixed(2);
  const t100 = (car) => (inertia) => run(mk({ throttle: 1 }, inertia), car, 1 / 60, cross(100 / 3.6, true), 40, `${car} launch`);
  const t400 = (car) => (inertia) => run(mk({ throttle: 1 }, inertia), car, 1 / 60, (a, k) => k.quarterMile?.timeS, 40, `${car} QM`);
  console.log(`\n## Effect at 60 Hz\nEV 0–100 +${percent(t100('ev'))} %, EV 400 m +${percent(t400('ev'))} %, ICE 0–100 +${percent(t100('ice'))} %, ICE 400 m +${percent(t400('ice'))} %`);
}
{
  // D5-10: straight-line fit Q = Q* + C·h, then the slope of log|Q - Q*| against log h.
  const fit = (x, y) => {
    const mean = (a) => a.reduce((p, q) => p + q, 0) / a.length;
    const [mx, my] = [mean(x), mean(y)];
    const sxx = x.reduce((p, xi) => p + (xi - mx) ** 2, 0);
    const slope = x.reduce((p, xi, k) => p + (xi - mx) * (y[k] - my), 0) / sxx;
    const rss = x.reduce((p, xi, k) => p + (y[k] - my - slope * (xi - mx)) ** 2, 0);
    return { slope, intercept: my - slope * mx, twoSe: 2 * Math.sqrt(rss / (x.length - 2) / sxx) };
  };
  const h = Array.from({ length: 64 }, (_, k) => 1 / (30 * 2 ** (k / 8)));
  const q = h.map(Q['Coast 30→5 m/s, auto D (s)']);
  const star = fit(h, q).intercept;
  const order = fit(h.map(Math.log), q.map((x) => Math.log(Math.abs(x - star))));
  const scaled = q.map((x, k) => (x - star) / h[k]);
  console.log(`\n## Coast-down fit, 64 rates 30–${(1 / h[63]).toFixed(0)} Hz\nQ* = ${star.toFixed(6)} s, order ${order.slope.toFixed(3)} ± ${order.twoSe.toFixed(3)} (2 s.e.), error/h from ${Math.min(...scaled).toFixed(3)} to ${Math.max(...scaled).toFixed(3)}`);
}
console.log('\nLargest ledger residual over every run:', worst);
