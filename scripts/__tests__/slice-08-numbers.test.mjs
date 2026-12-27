/**
 * Slice 08 (Stepping time forward): every number in the tutorial, lesson and
 * lab is reproduced here (contract R13.1), against the production physics at
 * the slice's pinned commit 08ddbee, loaded from src/ by scripts/lib/physics-bundle.mjs.
 *
 * Run: npm run test:scripts  (or: node --test scripts/__tests__/slice-08-numbers.test.mjs)
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { stepUntil, stepsWithin } from '../lib/bounded-loop.mjs';
import { loadPhysics } from '../lib/physics-bundle.mjs';

const P = await loadPhysics();

// Hand constants, retyped from src/physics/vehicleDynamics.ts:26-34 and
// drivetrain.ts / powertrains.ts @08ddbee, then checked against the code below.
const m = 1650; // kg
const g = 9.81; // m/s²
const k = 0.5 * 1.225 * 0.28 * 2.3; // ½ρC_dA, kg/m
const rollingN = 0.012 * m * g; // C_rr·m·g, N
const r = 0.32; // m
const evWheelTorqueNm = 400 * 9 * 0.95; // τ·G·η, N·m

/**
 * Coast-down from 30 m/s with no wheel torque, by the production integrator at step dt, to rest.
 * Bounded (TD-26): the car stops after about 176 s at every dt used here; the limit is 600 s.
 */
const COAST_LIMIT_S = 600;
function coastFrom30(dt) {
  const s = { velocityMps: 30, distanceM: 0 };
  stepUntil(
    () => !(s.velocityMps > 0),
    () => P.integrateLongitudinal(s, P.computeLongitudinalForces(0, s.velocityMps, 0).accelerationMps2, dt),
    {
      maxSteps: stepsWithin(COAST_LIMIT_S, dt),
      what: `coast-down to rest from 30 m/s at dt = ${dt} s (limit ${COAST_LIMIT_S} s)`,
      describe: () => `v ${s.velocityMps} m/s, x ${s.distanceM} m`,
    },
  );
  return s;
}

/** One Euler step exactly as the tutorial writes it: v first, then the trapezoid for x. */
function handStep(v, x, a, dt) {
  const vNext = v + a * dt;
  const xNext = x + 0.5 * (v + vNext) * dt;
  return [vNext, xNext];
}

describe('Slice 08: retyped constants match the code', () => {
  it('mass, drag coefficient, rolling force and EV wheel torque', () => {
    assert.equal(P.VEHICLE_PARAMS.massKg, m);
    assert.equal(P.VEHICLE_PARAMS.wheelRadiusM, r);
    assert.ok(Math.abs(k - 0.39445) < 1e-12, `k = ${k}`);
    assert.ok(Math.abs(rollingN - 194.238) < 1e-9, `C_rr·m·g = ${rollingN}`);
    assert.equal(P.EV_STALL_TORQUE_NM * P.EV_REDUCTION_RATIO * P.EV_DRIVETRAIN_EFFICIENCY, evWheelTorqueNm);
    assert.equal(evWheelTorqueNm / r, 10_687.5);
  });
});

describe('Slice 08, worked example A: constant 2 m/s², Δt = 1 s, from rest', () => {
  const expected = [
    [2, 1],
    [4, 4],
    [6, 9],
    [8, 16],
    [10, 25],
  ];

  it('hand trace: v = 2, 4, 6, 8, 10 m/s and x = 1, 4, 9, 16, 25 m (exact identity: ½at² for constant a)', () => {
    let v = 0;
    let x = 0;
    for (const [vExp, xExp] of expected) {
      [v, x] = handStep(v, x, 2, 1);
      assert.equal(v, vExp);
      assert.equal(x, xExp);
    }
  });

  it('integrateLongitudinal gives the same numbers bit for bit', () => {
    const state = { velocityMps: 0, distanceM: 0 };
    for (const [vExp, xExp] of expected) {
      P.integrateLongitudinal(state, 2, 1);
      assert.ok(Object.is(state.velocityMps, vExp));
      assert.ok(Object.is(state.distanceM, xExp));
    }
  });
});

describe('Slice 08, worked example B: EV full-throttle launch, three 60 Hz steps', () => {
  const dt = 1 / 60;

  /** Net force on flat ground with the static-friction rule at v = 0 (Slice 02's Zero-Speed Clamp). */
  function acceleration(v) {
    const tractive = evWheelTorqueNm / r;
    const aero = -k * v * Math.abs(v);
    const rolling = v === 0 ? -Math.min(tractive, rollingN) : -Math.sign(v) * rollingN;
    return (tractive + aero + rolling) / m;
  }

  it('hand trace values quoted in the tutorial (to 9 significant figures)', () => {
    let v = 0;
    let x = 0;
    const quoted = [
      { a: 6.35955273, v: 0.105992545, x: 0.000883271212 },
      { a: 6.35955004, v: 0.211985046, x: 0.00353308448 },
      { a: 6.35954198, v: 0.317977413, x: 0.0079494383 },
    ];
    for (const q of quoted) {
      const a = acceleration(v);
      [v, x] = handStep(v, x, a, dt);
      assert.ok(Math.abs(a - q.a) / q.a < 5e-9, `a ${a}`);
      assert.ok(Math.abs(v - q.v) / q.v < 5e-9, `v ${v}`);
      assert.ok(Math.abs(x - q.x) / q.x < 5e-9, `x ${x}`);
    }
  });

  it('the store reproduces the hand trace to round-off (relative 1e-14)', () => {
    const store = P.createSimulationStore({ initialControls: { throttle: 1 } });
    const { ev } = store.getMutableState();
    let v = 0;
    let x = 0;
    for (let i = 0; i < 3; i += 1) {
      const a = acceleration(v);
      [v, x] = handStep(v, x, a, dt);
      store.step();
      assert.ok(Math.abs(ev.accelerationMps2 - a) / a < 1e-14, `a step ${i + 1}`);
      assert.ok(Math.abs(ev.velocityMps - v) / v < 1e-14, `v step ${i + 1}`);
      assert.ok(Math.abs(ev.distanceM - x) / x < 1e-14, `x step ${i + 1}`);
    }
  });
});

describe('Slice 08: obvious-way and limitation numbers', () => {
  it('Example A with start-speed distance gives 20 m, with new-speed distance 30 m', () => {
    let v = 0;
    let left = 0;
    let semi = 0;
    for (let i = 0; i < 5; i += 1) {
      left += v * 1;
      v += 2;
      semi += v * 1;
    }
    assert.equal(left, 20);
    assert.equal(semi, 30);
  });

  it('stability bound m/(k·|v|) at 67 m/s is about 62 s', () => {
    assert.ok(Math.abs(m / (k * 67) - 62.43) < 0.01);
  });

  it('Slice 08: coast-down limitation — shortfall vs the closed form halves with Δt', () => {
    const exact = (m / (2 * k)) * Math.log(1 + (k * 30 * 30) / rollingN);
    assert.ok(Math.abs(exact - 2174.04) < 0.005, `exact ${exact}`);
    const quoted = new Map([
      [1 / 60, [2173.89, 0.155]],
      [0.5, [2169.406, 4.638]],
      [1, [2164.768, 9.276]],
      [2, [2155.49, 18.554]],
    ]);
    const shortfall = new Map();
    for (const [dt, [xQuoted, shortQuoted]] of quoted) {
      const s = coastFrom30(dt);
      // Display rounding of the tutorial table: 3 decimals (0.0005 m).
      assert.ok(Math.abs(s.distanceM - xQuoted) < 0.0006, `x at dt ${dt}: ${s.distanceM}`);
      assert.ok(Math.abs(exact - s.distanceM - shortQuoted) < 0.0006, `short at dt ${dt}`);
      assert.ok(s.distanceM < exact);
      shortfall.set(dt, exact - s.distanceM);
    }
    for (const [big, small] of [[2, 1], [1, 0.5]]) {
      const ratio = shortfall.get(big) / shortfall.get(small);
      assert.ok(Math.abs(ratio - 2) < 0.001, `ratio ${big}/${small} = ${ratio}`);
    }
  });
});

describe('Slice 08: lesson numbers', () => {
  it('constant 2 m/s² for 10 s covers exactly 100 m at every lesson step length (0.05–2 s)', () => {
    for (let i = 1; i <= 40; i += 1) {
      const dt = i * 0.05;
      const s = { velocityMps: 0, distanceM: 0 };
      let t = 0;
      // bounded: each pass adds min(dt, 10 − t), so at most ⌈10/dt⌉ ≤ 200 passes.
      while (t < 10 - 1e-12) {
        const h = Math.min(dt, 10 - t);
        P.integrateLongitudinal(s, 2, h);
        t += h;
      }
      // Round-off only: up to 200 additions of values near 100 (≈ 1e-13 relative).
      assert.ok(Math.abs(s.distanceM - 100) < 1e-9, `dt ${dt}: ${s.distanceM}`);
    }
  });

  it('check-yourself hand calculation: 10 m/s, −0.5 m/s², 0.1 s → 9.95 m/s and 0.9975 m', () => {
    const s = P.integrateLongitudinal({ velocityMps: 10, distanceM: 0 }, -0.5, 0.1);
    assert.ok(Math.abs(s.velocityMps - 9.95) < 1e-12);
    assert.ok(Math.abs(s.distanceM - 0.9975) < 1e-12);
  });
});

describe('Slice 08: lab numbers', () => {
  it('Stage 1: at rest on a 10 % grade, one 60 Hz step', () => {
    const f = P.computeLongitudinalForces(0, 0, 10);
    assert.ok(Math.abs(f.gradeN - -1610.62) < 0.005, `grade ${f.gradeN}`);
    assert.ok(Math.abs(f.rollingN - 193.27) < 0.005, `rolling ${f.rollingN}`);
    assert.ok(Math.abs(f.netN - -1417.34) < 0.005, `net ${f.netN}`);
    assert.ok(Math.abs(f.accelerationMps2 - -0.858996) < 5e-7, `a ${f.accelerationMps2}`);
    const s = P.integrateLongitudinal({ velocityMps: 0, distanceM: 0 }, f.accelerationMps2, 1 / 60);
    assert.ok(Math.abs(s.velocityMps - -0.0143166) < 5e-8, `v ${s.velocityMps}`);
    assert.ok(Math.abs(s.distanceM - -0.000119305) < 5e-10, `x ${s.distanceM}`);
  });
});

describe('Slice 08: lab stage 3 table', () => {
  it('expected inputs and outputs, against integrateLongitudinal', () => {
    const rows = [
      [[0, 0, 2, 1], [2, 1]],
      [[4, 4, 2, 1], [6, 9]],
      [[0, 0, 6.35955273, 1 / 60], [0.105992545, 0.000883271212]],
      [[0.01, 0, -1, 1 / 60], [0, 0.0000833333]],
    ];
    for (const [[v, x, a, dt], [vExp, xExp]] of rows) {
      const s = P.integrateLongitudinal({ velocityMps: v, distanceM: x }, a, dt);
      // Quoted to 9 significant figures (6 for the last row): relative half a unit in the last quoted digit.
      const rel = xExp === 0.0000833333 ? 5e-6 : 5e-9;
      assert.ok(Math.abs(s.velocityMps - vExp) <= 5e-9 * Math.abs(vExp), `v ${s.velocityMps}`);
      assert.ok(Math.abs(s.distanceM - xExp) <= rel * xExp, `x ${s.distanceM}`);
    }
  });

  it('NaN acceleration from 5 m/s, Δt = 0.1 s: the merged code coasts on (v = 5, x = 0.5)', () => {
    const s = P.integrateLongitudinal({ velocityMps: 5, distanceM: 0 }, Number.NaN, 0.1);
    assert.equal(s.velocityMps, 5);
    assert.equal(s.distanceM, 0.5);
  });
});

describe('Slice 08: transfer', () => {
  function grow(steps) {
    let b = 1000;
    for (let i = 0; i < steps; i += 1) b = b + 0.05 * b * (1 / steps);
    return b;
  }

  it('monthly balances 1,004.166667 and 1,008.350694', () => {
    let b = 1000;
    b = b + 0.05 * b * (1 / 12);
    assert.ok(Math.abs(b - 1004.166667) < 5e-7);
    b = b + 0.05 * b * (1 / 12);
    assert.ok(Math.abs(b - 1008.350694) < 5e-7);
  });

  it('12 and 365 steps against 1,000·e^0.05, gap ratio ≈ 30.3 for a step ratio of 30.4', () => {
    const exact = 1000 * Math.exp(0.05);
    assert.ok(Math.abs(exact - 1051.271096) < 5e-7);
    const monthly = grow(12);
    const daily = grow(365);
    assert.ok(Math.abs(monthly - 1051.161898) < 5e-7);
    assert.ok(Math.abs(daily - 1051.267496) < 5e-7);
    assert.ok(Math.abs(exact - monthly - 0.109198) < 5e-7);
    assert.ok(Math.abs(exact - daily - 0.0036) < 5e-7);
    assert.ok(Math.abs((exact - monthly) / (exact - daily) - 30.3) < 0.05);
  });
});

describe('Slice 08: tutorial check yourself', () => {
  it('Q2: 500 N on 1,000 kg, Δt = 0.5 s: (0.25 m/s, 0.0625 m) then (0.5 m/s, 0.25 m), bit-identical to the code', () => {
    const s = { velocityMps: 0, distanceM: 0 };
    let v = 0;
    let x = 0;
    for (const [vQuoted, xQuoted] of [[0.25, 0.0625], [0.5, 0.25]]) {
      P.integrateLongitudinal(s, 500 / 1000, 0.5);
      [v, x] = handStep(v, x, 500 / 1000, 0.5);
      assert.equal(s.velocityMps, vQuoted);
      assert.equal(s.distanceM, xQuoted);
      assert.equal(v, vQuoted);
      assert.equal(x, xQuoted);
    }
    assert.equal(0.5 * 0.5 * 1 * 1, 0.25);
  });

  it('Q4: coast-down shortfall at Δt = 1/30 s is about 0.309 m, double the 1/60 s value', () => {
    const exact = (m / (2 * k)) * Math.log(1 + (k * 30 * 30) / rollingN);
    const short = (dt) => {
      const s = coastFrom30(dt);
      return exact - s.distanceM;
    };
    const at30 = short(1 / 30);
    assert.ok(Math.abs(at30 - 0.309) < 0.0005, `shortfall ${at30}`);
    assert.ok(Math.abs(at30 / short(1 / 60) - 2) < 0.001);
  });
});

describe('Slice 08: supporting numbers named by the independent review', () => {
  it('Example B drag and net-force columns (rows 1–3) match computeLongitudinalForces', () => {
    const rows = [
      [0, 0, 10493.262],
      [0.105992545, -0.00443142, 10493.2576],
      [0.211985046, -0.0177257, 10493.2443],
    ];
    for (const [v, dragQuoted, netQuoted] of rows) {
      // Kinetic-friction view the tutorial uses (rolling = −C_rr·m·g once moving; at rest it cancels the same 194.238 N).
      const drag = -k * v * v;
      assert.ok(Math.abs(drag - dragQuoted) < 5e-8 + 5e-6 * Math.abs(dragQuoted), `drag at ${v}: ${drag}`);
      const f = P.computeLongitudinalForces(evWheelTorqueNm, v, 0);
      assert.ok(Math.abs(f.aeroN - drag) < 1e-12);
      // Quoted to 3 or 4 decimals: half a unit in the last quoted digit.
      const half = 0.5 * 10 ** -(String(netQuoted).split('.')[1].length);
      assert.ok(Math.abs(f.netN - netQuoted) <= half, `net at ${v}: ${f.netN}`);
    }
  });

  it('coast-down Relative column: 7.1e-5, 2.1e-3, 4.3e-3, 8.5e-3', () => {
    const exact = (m / (2 * k)) * Math.log(1 + (k * 30 * 30) / rollingN);
    for (const [dt, relQuoted, unit] of [[1 / 60, 7.1, 1e-5], [0.5, 2.1, 1e-3], [1, 4.3, 1e-3], [2, 8.5, 1e-3]]) {
      const s = coastFrom30(dt);
      const rel = (exact - s.distanceM) / exact;
      assert.ok(Math.abs(rel / unit - relQuoted) < 0.05, `rel at ${dt}: ${rel}`);
    }
  });

  it('lab Stage 1 grade angle θ = 0.09967 rad and sin θ = 0.099504', () => {
    const theta = Math.atan(0.1);
    assert.ok(Math.abs(theta - 0.09967) < 5e-6);
    assert.ok(Math.abs(Math.sin(theta) - 0.099504) < 5e-7);
  });

  it('EV top speed ≈ 67 m/s: EV_MAX_RPM ÷ reduction × wheel radius', () => {
    const vTop = (P.EV_MAX_RPM / P.EV_REDUCTION_RATIO) * ((2 * Math.PI) / 60) * P.WHEEL_RADIUS_M;
    assert.ok(Math.abs(vTop - 67) < 0.05, `top speed ${vTop}`);
  });
});
