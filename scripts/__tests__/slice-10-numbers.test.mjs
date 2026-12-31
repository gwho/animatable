/**
 * Slice 10 (Where does every joule go?): every number in the tutorial, lesson
 * and lab is reproduced here (contract R13.1), against the production physics
 * in src/ (pinned for the slice at ff3f11f, the merge of the energy ledger #85),
 * loaded by scripts/lib/physics-bundle.mjs. A later physics change that moves a
 * quoted number fails this file on purpose, and the slice is then re-pinned.
 *
 * The ledger itself is never re-implemented for the course: every ledger value
 * comes from store.getEnergyLedger() (ADR 0011). The hand calculations below
 * are independent checks of it, built from the retyped constants and the
 * store's own force function.
 *
 * Sign convention (R13.5a): every …WorkJ is work done ON the car, in J.
 * Positive adds kinetic energy, negative removes it. The residual is
 * r = KE − ΣW; r > 0 means the books are short of work.
 *
 * Tolerances: half a unit in the last digit the course quotes (contract R15),
 * and the ledger's closure tolerance 1e-6 J + 1e-12·Σ|W| (ADR 0011).
 *
 * Run: npm run test:scripts  (or: node --test scripts/__tests__/slice-10-numbers.test.mjs)
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import { loadPhysics } from '../lib/physics-bundle.mjs';
import { buildLedgerData } from '../lib/slice-10-ledger-data.mjs';

const P = await loadPhysics();

// Hand constants, retyped from src/physics/vehicleDynamics.ts, params.ts and
// drivetrain.ts @ff3f11f (the same values Slices 08 and 09 check).
const m = 1650; // kg
const g = 9.81; // m/s²
const k = 0.5 * 1.225 * 0.28 * 2.3; // ½ρC_dA, kg/m
const rollingN = 0.012 * m * g; // C_rr·m·g, N
const r = 0.32; // m
const evTractiveN = (400 * 9 * 0.95) / r; // τ·G·η / r, N

/** |actual − expected| ≤ half a unit of the quoted last digit. */
function quoted(actual, expected, halfUnit, label = '') {
  assert.ok(Math.abs(actual - expected) <= halfUnit, `${label} actual ${actual}, quoted ${expected} ± ${halfUnit}`);
}
const closes = (l) => Math.abs(P.ledgerResidualJ(l)) <= 1e-6 + 1e-12 * P.ledgerWorkMagnitudeJ(l);

/** A ledger snapshot as plain numbers (views are live). */
const snap = (l) => l.toJSON();
const diff = (a, b) => Object.fromEntries(Object.keys(a).map((key) => [key, b[key] - a[key]]));

/** EV first step from rest at `hz`, full throttle, flat road. */
function evFirstStep(hz) {
  const s = P.createSimulationStore({ initialControls: { throttle: 1 } });
  s.step(1 / hz);
  return { st: s.getMutableState().ev, l: snap(s.getEnergyLedger().ev) };
}

/** Full-throttle launch for `seconds` at `hz`; the end-of-step ICE estimate alongside. */
function launch(hz, seconds) {
  const s = P.createSimulationStore({ initialControls: { throttle: 1 } });
  const st = s.getMutableState();
  const L = s.getEnergyLedger();
  let naive = 0;
  let maxRes = 0;
  let allClose = true;
  for (let i = 0; i < Math.round(seconds * hz); i += 1) {
    const x0 = st.ice.distanceM;
    s.step(1 / hz);
    const f = st.ice.forces;
    naive += (f.tractiveN + f.aeroN + f.rollingN + f.gradeN) * (st.ice.distanceM - x0);
    for (const car of [L.ice, L.ev]) {
      maxRes = Math.max(maxRes, Math.abs(P.ledgerResidualJ(car)));
      allClose &&= closes(car);
    }
  }
  return { ev: snap(L.ev), ice: snap(L.ice), naiveResidual: L.ice.kineticEnergyJ - naive, maxRes, allClose };
}

describe('Slice 10: retyped constants match the code', () => {
  it('mass, k, rolling force and the EV tyre force agree with computeLongitudinalForces', () => {
    const f = P.computeLongitudinalForces(400 * 9 * 0.95, 10, 0);
    quoted(f.rollingN, -rollingN, 1e-12, 'rolling');
    quoted(f.aeroN, -k * 100, 1e-12, 'aero at 10 m/s');
    quoted(P.computeLongitudinalForces(400 * 9 * 0.95 / 0.95 * 0.95, 0, 0).tractiveN, evTractiveN, 1e-9, 'EV tyre force');
    assert.equal(P.ICE_DRIVETRAIN_EFFICIENCY, 0.88);
    assert.equal(P.VEHICLE_PARAMS.massKg, m);
  });
});

describe('Slice 10, worked example A: the EV first step at 1/60 s (fully worked)', () => {
  const { st, l } = evFirstStep(60);
  const h = 1 / 60;
  const a = (evTractiveN - rollingN) / m;
  const v1 = a * h;
  const dx = 0.5 * (0 + v1) * h;
  it('forces 10,687.5 N and −194.238 N, a = 6.359553 m/s², v₁ = 0.1059925 m/s, Δx = 8.8327e-4 m', () => {
    quoted(st.forces.tractiveN, 10687.5, 0.05);
    quoted(st.forces.rollingN, -194.238, 5e-4);
    assert.equal(st.forces.aeroN, -0); // v₀ = 0: no drag in the first step
    quoted(a, 6.359553, 5e-7);
    quoted(st.velocityMps, 0.1059925, 5e-8);
    quoted(v1, st.velocityMps, 1e-15, 'hand v₁');
    quoted(st.distanceM, 8.8327e-4, 5e-9);
    quoted(dx, st.distanceM, 1e-18, 'hand Δx');
  });
  it('W_t = 9.439961 J, W_roll = −0.171565 J, KE = 9.268396 J; the ledger agrees with the hand calculation', () => {
    quoted(evTractiveN * dx, 9.439961, 5e-7);
    quoted(-rollingN * dx, -0.171565, 5e-7);
    quoted(0.5 * m * v1 * v1, 9.268396, 5e-7);
    quoted(l.tractiveWorkJ, evTractiveN * dx, 1e-12);
    quoted(l.rollingWorkJ, -rollingN * dx, 1e-12);
    quoted(l.kineticEnergyJ, 0.5 * m * v1 * v1, 1e-12);
  });
  it('exact identity: KE = W_t + W_roll (residual 0 to rounding), driveline loss 0.496840 J on the upstream side', () => {
    quoted(l.kineticEnergyJ - (l.tractiveWorkJ + l.rollingWorkJ), 0, 1e-14);
    quoted(l.drivelineLossJ, 0.49684, 5e-7);
    quoted(l.drivelineLossJ, l.tractiveWorkJ * (1 / 0.95 - 1), 1e-12);
  });
});

describe('Slice 10, worked example C: an ICE step split by the 1→2 upshift at 60 Hz (implement and debug)', () => {
  const h = 1 / 60;
  const s = P.createSimulationStore({ initialControls: { throttle: 1 } });
  const st = s.getMutableState();
  for (let i = 0; i < 134; i += 1) s.step(h);
  const t0 = st.timeS;
  const v0 = st.ice.velocityMps;
  const x0 = st.ice.distanceM;
  const before = snap(s.getEnergyLedger().ice);
  // The wheel torque the ICE delivers in gear 1 at the step start, from a copy (the store is not touched).
  const wheelTorque = P.stepIceDrivetrain({ ...st.ice }, {
    velocityMps: v0, throttle: 1, gearMode: st.controls.iceGearMode, clutchMode: st.controls.iceClutchMode, gearSelector: st.controls.gearSelector, dt: h,
  });
  const f1 = P.computeLongitudinalForces(wheelTorque, v0, 0);
  const vStar = P.iceUpshiftSpeedMps(1);
  const sStar = (vStar - v0) / f1.accelerationMps2;
  const dx1 = 0.5 * (v0 + vStar) * sStar;
  const f2 = P.computeLongitudinalForces(0, vStar, 0);
  const h2 = h - sStar;
  const v1 = vStar + f2.accelerationMps2 * h2;
  const dx2 = 0.5 * (vStar + v1) * h2;
  s.step(h);
  const d = diff(before, snap(s.getEnergyLedger().ice));
  const dxStep = st.ice.distanceM - x0;
  const fEnd = st.ice.forces;
  const naive = (fEnd.tractiveN + fEnd.aeroN + fEnd.rollingN) * dxStep;

  it('the step starts at t₀ = 2.233333 s with v₀ = 15.572349 m/s in gear 1; the shift starts inside it', () => {
    quoted(t0, 2.233333, 5e-7);
    quoted(v0, 15.572349, 5e-7);
    assert.equal(st.ice.isShifting, true);
    quoted(st.timeS + st.ice.shiftTimerS - P.ICE_SHIFT_DURATION_S - t0, sStar, 1e-9, 'onset from the shift timer');
  });
  it('sub-interval 1: F_t = 10,178.38 N, a₁ = 5.993026 m/s², v* = 15.621353 m/s, s* = 8.1769 ms, Δx₁ = 0.127534 m', () => {
    quoted(f1.tractiveN, 10178.38, 0.005);
    quoted(f1.aeroN, -95.653, 5e-4);
    quoted(f1.accelerationMps2, 5.993026, 5e-7);
    quoted(vStar, 15.621353, 5e-7);
    quoted(sStar * 1000, 8.1769, 5e-5);
    quoted(dx1, 0.127534, 5e-7);
  });
  it('sub-interval 2: zero tractive force, a₂ = −0.176057 m/s², h₂ = 8.4898 ms, v₁ = 15.619858 m/s, Δx₂ = 0.132616 m', () => {
    assert.equal(f2.tractiveN, 0);
    quoted(f2.aeroN, -96.256, 5e-4);
    quoted(f2.accelerationMps2, -0.176057, 5e-7);
    quoted(h2 * 1000, 8.4898, 5e-5);
    quoted(v1, 15.619858, 5e-7);
    quoted(st.ice.velocityMps, v1, 1e-12, 'store v₁');
    quoted(dx2, 0.132616, 5e-7);
    quoted(dxStep, dx1 + dx2, 1e-12, 'store Δx');
    quoted(dxStep, 0.260149, 5e-7);
  });
  it('booked per sub-interval: W₁ = 1,261.115 J, W₂ = −38.524 J; the ledger books W_t = 1,298.086 J and ΔKE = 1,222.591 J', () => {
    const W1 = (f1.tractiveN + f1.aeroN + f1.rollingN) * dx1;
    const W2 = (f2.aeroN + f2.rollingN) * dx2;
    quoted(W1, 1261.115, 5e-4);
    quoted(W2, -38.524, 5e-4);
    quoted(f1.tractiveN * dx1, 1298.086, 5e-4);
    quoted(d.tractiveWorkJ, f1.tractiveN * dx1, 1e-9, 'ledger W_t');
    quoted(d.aeroWorkJ, f1.aeroN * dx1 + f2.aeroN * dx2, 1e-9, 'ledger W_aero');
    quoted(d.kineticEnergyJ, 1222.591, 5e-4);
    quoted(d.kineticEnergyJ, W1 + W2, 1e-9, 'ΔKE = W₁ + W₂');
  });
  it('the end-of-step estimate books −75.57 J for the step (telemetry shows only sub-interval 2): 1,298.16 J short', () => {
    assert.equal(fEnd.tractiveN, 0);
    quoted(naive, -75.57, 0.005);
    quoted(d.kineticEnergyJ - naive, 1298.16, 0.005);
  });
});

describe('Slice 10, worked example B: the zero-speed stop (constraint work, partially worked)', () => {
  const v0 = 0.0012030082195869391; // the coast's last moving speed at 1/30 s (Lesson 7)
  const h = 1 / 30;
  const s = P.createSimulationStore({ initialControls: { throttle: 0, gearSelector: 'N' } });
  s.setVehicleSpeed(v0);
  s.step(h);
  const l = snap(s.getEnergyLedger().ev);
  const a = -rollingN / m - (k * v0 * v0) / m;
  const v1u = v0 + a * h;
  const dx = 0.5 * v0 * h;
  it('a = −0.117720 m/s², v₁ᵘ = −0.0027210 m/s → v₁ = 0, Δx = 2.005e-5 m', () => {
    quoted(a, -0.11772, 5e-7);
    quoted(v1u, -0.002721, 5e-8);
    assert.equal(s.getMutableState().ev.velocityMps, 0);
    quoted(dx, 2.005e-5, 5e-9);
  });
  it('W_roll = −0.0038945 J, W_c = ½m·v₀·(0 − v₁ᵘ) = +0.0027005 J (positive), ΔKE = −0.0011940 J', () => {
    quoted(l.rollingWorkJ, -0.0038945, 5e-8);
    quoted(0.5 * m * v0 * (0 - v1u), 0.0027005, 5e-8);
    quoted(l.constraintWorkJ, 0.5 * m * v0 * (0 - v1u), 1e-12);
    assert.ok(l.constraintWorkJ > 0);
    quoted(-0.5 * m * v0 * v0, -0.001194, 5e-8);
    quoted(l.rollingWorkJ + l.aeroWorkJ + l.constraintWorkJ, -0.5 * m * v0 * v0, 1e-15);
  });
  it('drag adds only about −1 × 10⁻¹¹ J, below the 7 significant figures quoted', () => {
    assert.ok(l.aeroWorkJ < 0 && Math.abs(l.aeroWorkJ) > 5e-12 && Math.abs(l.aeroWorkJ) < 2e-11, `${l.aeroWorkJ}`);
  });
});

describe('Slice 10: closure is not accuracy (10 s full-throttle launch)', () => {
  const rates = [30, 45, 60, 120, 240];
  const runs = new Map(rates.map((hz) => [hz, launch(hz, 10)]));
  it('both ledgers close at every step at every rate; largest |residual| below 1e-7 J', () => {
    for (const hz of rates) {
      assert.ok(runs.get(hz).allClose, `${hz} Hz`);
      assert.ok(runs.get(hz).maxRes < 1e-7, `${hz} Hz max ${runs.get(hz).maxRes}`);
    }
  });
  it('EV drag work −100,944.756, −100,939.486, −100,936.760, −100,935.341 J at 30, 60, 120, 240 Hz', () => {
    const q = [-100944.756, -100939.486, -100936.76, -100935.341];
    [30, 60, 120, 240].forEach((hz, i) => quoted(runs.get(hz).ev.aeroWorkJ, q[i], 5e-4, `${hz} Hz`));
  });
  it('differences 5.270, 2.726, 1.420 J shrink by 1.93 and 1.92 per halving: about first order', () => {
    const w = [30, 60, 120, 240].map((hz) => runs.get(hz).ev.aeroWorkJ);
    const d = [w[1] - w[0], w[2] - w[1], w[3] - w[2]];
    quoted(d[0], 5.27, 5e-4);
    quoted(d[1], 2.726, 5e-4);
    quoted(d[2], 1.42, 5e-4);
    quoted(d[0] / d[1], 1.93, 0.005);
    quoted(d[1] / d[2], 1.92, 0.005);
    // Slice 09's order p = log₂(ratio): 0.94 to 0.95.
    quoted(Math.log2(d[0] / d[1]), 0.95, 0.005);
    quoted(Math.log2(d[1] / d[2]), 0.94, 0.005);
  });
  it('§1 intuition at 60 Hz: about 41 m/s and 1.4 MJ of KE from 1.56 MJ of tractive work; 0.10 MJ to drag, 0.05 MJ to rolling', () => {
    const ev = runs.get(60).ev;
    quoted(Math.sqrt((2 * ev.kineticEnergyJ) / m), 41, 0.5);
    quoted(ev.kineticEnergyJ / 1e6, 1.4, 0.05);
    quoted(ev.tractiveWorkJ / 1e6, 1.56, 0.005);
    quoted(-ev.aeroWorkJ / 1e6, 0.1, 0.005);
    quoted(-ev.rollingWorkJ / 1e6, 0.05, 0.005);
    quoted((ev.tractiveWorkJ - ev.kineticEnergyJ) / 1e6, 0.15, 0.005);
  });
  it('ICE end-of-step estimate residual 856.8, 2,398.5, 436.2, 72.8, 114.9 J at 30, 45, 60, 120, 240 Hz: not converging', () => {
    const q = [856.8, 2398.5, 436.2, 72.8, 114.9];
    rates.forEach((hz, i) => quoted(runs.get(hz).naiveResidual, q[i], 0.05, `${hz} Hz`));
    // Not monotone: 45 Hz is worse than 30 Hz, 240 Hz worse than 120 Hz.
    assert.ok(runs.get(45).naiveResidual > runs.get(30).naiveResidual);
    assert.ok(runs.get(240).naiveResidual > runs.get(120).naiveResidual);
  });
  it('the ledger residual at the same rates stays below 1e-7 J: a factor of more than 10⁹ smaller', () => {
    for (const hz of rates) assert.ok(runs.get(hz).naiveResidual / runs.get(hz).maxRes > 1e9, `${hz} Hz`);
  });
  it('6 steps split by shifts in 10 s at every rate (3 upshifts, each with an onset and an end)', () => {
    for (const hz of rates) {
      const s = P.createSimulationStore({ initialControls: { throttle: 1 } });
      const st = s.getMutableState();
      let onsets = 0;
      let ends = 0;
      for (let i = 0; i < 10 * hz; i += 1) {
        const was = st.ice.isShifting;
        s.step(1 / hz);
        if (!was && st.ice.isShifting) onsets += 1;
        if (was && !st.ice.isShifting) ends += 1;
      }
      assert.equal(onsets, 3, `${hz} Hz onsets`);
      assert.equal(ends, 3, `${hz} Hz ends`);
    }
  });
  it('relative closure (R15.2): EV max |r| / Σ|W| below 1e-14 at 60 Hz', () => {
    const run = runs.get(60);
    assert.ok(run.maxRes / P.ledgerWorkMagnitudeJ(run.ev) < 1e-14);
  });
});

describe('Slice 10: sign convention (R13.5a)', () => {
  it('forward: tractive work positive, aero and rolling negative; reverse launch: tractive work still positive', () => {
    const fwd = launch(60, 2).ev;
    assert.ok(fwd.tractiveWorkJ > 0 && fwd.aeroWorkJ < 0 && fwd.rollingWorkJ < 0);
    const s = P.createSimulationStore({ initialControls: { throttle: 1, gearSelector: 'R' } });
    for (let i = 0; i < 120; i += 1) s.step(1 / 60);
    const rev = snap(s.getEnergyLedger().ev);
    assert.ok(s.getMutableState().ev.velocityMps < 0);
    assert.ok(rev.tractiveWorkJ > 0 && rev.aeroWorkJ < 0 && rev.rollingWorkJ < 0, 'negative force × negative Δx');
  });
  it('the driveline loss is never negative: 5 s of roll-back in D, W_t = −5,821.4 J, loss 291.1 J (B11; −306.4 J before)', () => {
    const s = P.createSimulationStore({ initialControls: { throttle: 0.15, gradePercent: 15, gearSelector: 'D' } });
    for (let i = 0; i < 300; i += 1) s.step(1 / 60);
    const l = snap(s.getEnergyLedger().ev);
    quoted(l.tractiveWorkJ, -5821.4, 0.05);
    quoted(l.drivelineLossJ, 291.1, 0.05);
    quoted(-l.tractiveWorkJ * 0.05, 291.1, 0.05, 'η|W_t| arrives at the motor');
    quoted(l.tractiveWorkJ * (1 / 0.95 - 1), -306.4, 0.05, 'the formula before B11');
  });
  it('the grade is clamped to 0–15 % (MAX_GRADE_PERCENT): the model has no forward downhill', () => {
    assert.equal(P.MAX_GRADE_PERCENT, 15);
    assert.equal(P.clampGradePercent(-8), 0);
  });
  it('uphill grade work is negative (PE gained); zero-value case: standing still books nothing', () => {
    const s = P.createSimulationStore({ initialControls: { throttle: 1, gradePercent: 8 } });
    for (let i = 0; i < 120; i += 1) s.step(1 / 60);
    assert.ok(s.getEnergyLedger().ev.gradeWorkJ < 0);
    const still = P.createSimulationStore({ initialControls: { throttle: 0, gearSelector: 'N' } });
    for (let i = 0; i < 60; i += 1) still.step(1 / 60);
    for (const key of P.ENERGY_LEDGER_FIELDS) assert.equal(still.getEnergyLedger().ev[key], 0, key);
  });
});

describe('Slice 10: hill and 45 Hz notes (tutorial and lesson)', () => {
  it('hill, 20 s: the ICE end-of-step estimate residual is −1,173.5 J at 45 Hz: its sign is not even fixed', async () => {
    const data = await buildLedgerData(P);
    quoted(data.scenarios.hill.runs[1][20][12], -1173.4763, 1e-4);
    quoted(data.scenarios.launch.runs[0][20][12], 917.1173, 1e-4);
  });
});

describe('Slice 10: lab 10 quoted numbers', () => {
  it('stage 1: EV first step at 1/30 s: v₁ = 0.2119851 m/s, Δx = 0.0035331 m, W_t = 37.7598 J, W_roll = −0.6863 J, KE = 37.0736 J', () => {
    const { st, l } = evFirstStep(30);
    quoted(st.velocityMps, 0.2119851, 5e-8);
    quoted(st.distanceM, 0.0035331, 5e-8);
    quoted(l.tractiveWorkJ, 37.7598, 5e-5);
    quoted(l.rollingWorkJ, -0.6863, 5e-5);
    quoted(l.kineticEnergyJ, 37.0736, 5e-5);
    // Four times the 1/60 s values to 3 s.f. would be wrong: Δx ∝ h², so W_t is 4.0× while h doubled.
    quoted(l.tractiveWorkJ / evFirstStep(60).l.tractiveWorkJ, 4, 1e-12);
  });
  it('stage 2: with Δx = v₁·h the first 1/60 s step books W = 18.5368 J against KE 9.2684 J: residual −9.2684 J, exactly −KE', () => {
    const { st, l } = evFirstStep(60);
    const sabotaged = (st.forces.tractiveN + st.forces.rollingN) * st.velocityMps * (1 / 60);
    quoted(sabotaged, 18.5368, 5e-5);
    quoted(l.kineticEnergyJ - sabotaged, -9.2684, 5e-5);
    // From rest v₁·h = 2·Δx, so the sabotaged work is exactly twice ΔKE.
    quoted(sabotaged, 2 * l.kineticEnergyJ, 1e-12);
  });
  it('stage 4 transfer (depot tank): truth 1,340 L at 18:00; end-of-hour booking says 1,100 L (240 L short); split booking closes', () => {
    const L0 = 2000;
    const qIn = 600; // L/h until the pump stops
    const qOut = 450; // L/h all day
    const stop = 14.4; // 14:24
    const truth = L0 + qIn * (stop - 8) - qOut * 10;
    assert.equal(truth, 1340);
    let endOfHour = L0;
    let split = L0;
    for (let hour = 8; hour < 18; hour += 1) {
      const rateAtEnd = hour + 1 <= stop ? qIn : 0;
      endOfHour += rateAtEnd - qOut;
      const inflow = hour + 1 <= stop ? qIn : hour < stop ? qIn * (stop - hour) : 0;
      split += inflow - qOut;
    }
    quoted(endOfHour, 1100, 1e-9);
    quoted(split, 1340, 1e-9);
    quoted(split - endOfHour, 240, 1e-9);
  });
  it('stage 4 transfer: end-of-interval booking misses 240 L with 60 and 30 min intervals, 40 L with 20 min: no steady trend', () => {
    const shortfall = (minutes) => {
      const n = (10 * 60) / minutes;
      let book = 2000;
      for (let i = 0; i < n; i += 1) {
        const end = 8 + ((i + 1) * minutes) / 60;
        book += ((end <= 14.4 ? 600 : 0) - 450) * (minutes / 60);
      }
      return 1340 - book;
    };
    quoted(shortfall(60), 240, 1e-9);
    quoted(shortfall(30), 240, 1e-9);
    quoted(shortfall(20), 40, 1e-9);
  });
  it('stage 4 transfer: overnight the tank empties at 20:58:40; the 20:00–21:00 hour books 440 L drawn and 10 L unmet', () => {
    const emptyAt = 18 + 1340 / 450;
    quoted(emptyAt, 20 + 58 / 60 + 40 / 3600, 1e-9);
    const levelAt20 = 1340 - 2 * 450;
    assert.equal(levelAt20, 440);
    assert.equal(450 - levelAt20, 10);
  });
});

describe('Slice 10: lesson 0010 embedded data', async () => {
  const html = await readFile(new URL('../../course/lessons/0010-where-does-every-joule-go.html', import.meta.url), 'utf8').catch(() => '');
  const match = html.match(/var LEDGER_DATA = (\{.*\});/);
  it('the embedded LEDGER_DATA is the real store\'s ledger (3 scenarios × 5 rates × 21 samples), to 1e-4 J', async () => {
    assert.ok(match, 'LEDGER_DATA literal not found in the lesson');
    const embedded = JSON.parse(match[1]);
    const fresh = await buildLedgerData(P);
    assert.deepEqual(Object.keys(embedded.scenarios), Object.keys(fresh.scenarios));
    assert.deepEqual(embedded.rates, fresh.rates);
    for (const key of Object.keys(fresh.scenarios)) {
      assert.equal(embedded.scenarios[key].label, fresh.scenarios[key].label);
      fresh.scenarios[key].runs.forEach((run, i) => run.forEach((sample, j) => sample.forEach((v, c) => {
        quoted(embedded.scenarios[key].runs[i][j][c], v, 6e-5, `${key} ${fresh.rates[i]} Hz t=${j} s col ${c}`);
      })));
    }
  });
});
