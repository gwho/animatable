/**
 * B11 (#137, ADR 0015): the gears lose power in the direction it crosses them.
 *
 * Expected values are worked here by hand from the design's equations, with the
 * constants retyped in inertiaOracle.ts. Everything is observed through the
 * store: its state and its energy ledger.
 */
import { describe, expect, it } from 'vitest';
import { VEHICLE_PARAMS, computeLongitudinalForces, createSimulationStore, type SimParamOverrides, type SimulationControls, type SimulationStore } from '../index';
import { C_RR, EV_RATIO, G_GRAVITY, ILLUSTRATIVE, MASS, OVERALL, OVERALL_REVERSE, R, engineTorqueNm, outsideKg, radPerS, reflectedKg, roadForceN, solveGearedPath, spinEnergyJ } from './inertiaOracle';

const ETA_EV = 0.95;
const ETA_ICE = 0.88;
const EV_TORQUE = 400;

interface Setup extends Partial<SimulationControls> {
  v?: number;
}

/** A car already rolling at `v` when `gearSelector` engages: set in N, so no refusal or stop interferes. */
function rolling({ v = 0, gearSelector = 'D', throttle = 0, ...rest }: Setup, params: SimParamOverrides = {}): SimulationStore {
  const store = createSimulationStore({ initialControls: { ...rest, gearSelector: 'N', throttle: 0 }, params });
  store.setVehicleSpeed(v);
  store.setGearSelector(gearSelector);
  store.setThrottle(throttle);
  return store;
}

const signOf = (selector: 'D' | 'R'): 1 | -1 => (selector === 'D' ? 1 : -1);

describe('which way the power flows, without inertia', () => {
  it("the owner's first case: EV in D at −1 m/s, half throttle. The wheels drive the motor, so 5,625 N ÷ 0.95", () => {
    const store = rolling({ gearSelector: 'D', v: -1, throttle: 0.5 });
    store.step(1 / 60);
    const { ev } = store.getMutableState();
    expect(ev.motorTorqueNm).toBe(200);
    expect(ev.forces.tractiveN).toBeCloseTo(5_625 / ETA_EV, 9);
    expect(ev.forces.tractiveN).toBeCloseTo(5_921.0526, 4);
    // Δx = −0.0161523 m: the wheels put 95.640 J in, the motor takes 90.858 J.
    expect(store.getEnergyLedger().ev.drivelineLossJ).toBeCloseTo(4.78181, 5);
  });

  it('its mirror: EV in R at +1 m/s', () => {
    const store = rolling({ gearSelector: 'R', v: 1, throttle: 0.5 });
    store.step(1 / 60);
    expect(store.getMutableState().ev.forces.tractiveN).toBeCloseTo(-5_625 / ETA_EV, 9);
    expect(store.getEnergyLedger().ev.drivelineLossJ).toBeCloseTo(4.78181, 5);
  });

  it('ICE rolling back at −0.4 m/s against a slipping clutch: ÷ 0.88', () => {
    const store = rolling({ gearSelector: 'D', v: -0.4, throttle: 1 });
    store.step(1e-3);
    const { ice } = store.getMutableState();
    expect(ice.clutchState).toBe('slipping');
    expect(ice.forces.tractiveN).toBeCloseTo((engineTorqueNm(2_800, 1) * OVERALL[1]!) / ETA_ICE / R, 6);
  });

  it.each([
    ['D', 0.4],
    ['R', -0.4],
  ] as const)('%s, moving the way it drives (%f m/s): still × η. Reversing is not reversed power', (gearSelector, v) => {
    const store = rolling({ gearSelector, v, throttle: 0.5 });
    store.step(1 / 60);
    const { ice, ev } = store.getMutableState();
    const d = signOf(gearSelector);
    expect(ev.forces.tractiveN).toBeCloseTo(d * 5_625 * ETA_EV, 9);
    expect(ice.forces.tractiveN).toBeCloseTo((d * engineTorqueNm(1_800, 0.5) * (d > 0 ? OVERALL[1]! : OVERALL_REVERSE) * ETA_ICE) / R, 6);
  });

  it('no torque, no loss: closed throttle, N and P, moving either way', () => {
    for (const gearSelector of ['D', 'R', 'N', 'P'] as const) {
      for (const v of [-0.3, 0.3]) {
        const store = rolling({ gearSelector, v });
        for (let i = 0; i < 30; i += 1) store.step(1 / 60);
        for (const car of ['ice', 'ev'] as const) {
          expect(Math.abs(store.getMutableState()[car].forces.tractiveN), `${car} ${gearSelector} ${v}`).toBe(0);
          expect(store.getEnergyLedger()[car].drivelineLossJ, `${car} ${gearSelector} ${v}`).toBe(0);
        }
      }
    }
  });

  it.each([
    ['D', 0.4],
    ['R', -0.4],
    ['D', -0.4],
    ['R', 0.4],
  ] as const)('%s at %f m/s: the loss is the machine’s work less the wheels’ work, and positive', (gearSelector, v) => {
    const store = rolling({ gearSelector, v, throttle: 1 });
    const state = store.getMutableState();
    const ledger = store.getEnergyLedger();
    const from = { ice: state.ice.distanceM, ev: state.ev.distanceM };
    store.step(1 / 960);
    const d = signOf(gearSelector);
    for (const [car, torque, ratio] of [
      ['ice', state.ice.engineTorqueNm, d > 0 ? OVERALL[1]! : OVERALL_REVERSE],
      ['ev', state.ev.motorTorqueNm, EV_RATIO],
    ] as const) {
      const machineJ = (torque * ratio * d * (state[car].distanceM - from[car])) / R;
      expect(ledger[car].drivelineLossJ, car).toBeGreaterThan(0);
      expect(ledger[car].drivelineLossJ, car).toBeCloseTo(machineJ - ledger[car].tractiveWorkJ, 9);
    }
  });

  it('ICE rolling back: engine work = clutch heat + gear loss + wheel work, though the wheels put work in', () => {
    const h = 1e-5;
    const store = rolling({ gearSelector: 'D', v: -0.4, throttle: 1 });
    store.step(h);
    const ledger = store.getEnergyLedger().ice;
    expect(ledger.tractiveWorkJ).toBeLessThan(0);
    expect(ledger.clutchHeatJ + ledger.drivelineLossJ + ledger.tractiveWorkJ).toBeCloseTo(engineTorqueNm(2_800, 1) * radPerS(2_800) * h, 4); // the ½·a·h² part of Δx is 7e-6 J
  });

  it('EV rolling back on 15 % towards its cliff, throttle 0.15: ÷ η all the way, then nothing beyond 4,500 rpm', () => {
    const vb = (radPerS(4_500) * R) / EV_RATIO;
    const store = rolling({ gearSelector: 'D', throttle: 0.15, gradePercent: 15, fieldWeakening: false });
    const { ev } = store.getMutableState();
    let steps = 0;
    while (ev.velocityMps >= -vb && steps < 6_000) { // bounded: 6,000 steps
      const moving = ev.velocityMps < 0;
      store.step(1 / 60);
      steps += 1;
      if (moving && ev.velocityMps >= -vb) expect(ev.forces.tractiveN).toBeCloseTo((0.15 * EV_TORQUE * EV_RATIO) / ETA_EV / R, 8);
    }
    expect(steps).toBeGreaterThan(4_000); // 2,926 with η on the wrong side
    store.step(1 / 60);
    expect(Math.abs(ev.forces.tractiveN)).toBe(0);
  });
});

describe('at rest the gears hold (15 %)', () => {
  const theta = Math.atan(0.15);
  const uphill = MASS * G_GRAVITY * Math.sin(theta); // 2,401.2 N
  const rolling0 = C_RR * MASS * G_GRAVITY * Math.cos(theta); // 192.1 N
  /** Motor torques (N·m) at the two limits: F₀/η = S − R₀ and η·F₀ = S + R₀. */
  const lower = ((uphill - rolling0) * ETA_EV * R) / EV_RATIO;
  const upper = ((uphill + rolling0) * R) / EV_RATIO / ETA_EV;
  const onHill = (car: Setup): SimulationStore => rolling({ gearSelector: 'D', gradePercent: 15, ...car });

  it('the limits by hand: throttle 0.18654 and 0.24264', () => {
    expect(lower / EV_TORQUE).toBeCloseTo(0.18654, 5);
    expect(upper / EV_TORQUE).toBeCloseTo(0.24264, 5);
  });

  it.each([
    [lower - 1e-4, -1],
    [lower + 1e-9, 0],
    [(lower + upper) / 2, 0],
    [upper - 1e-9, 0],
    [upper + 1e-4, 1],
  ])('EV at %f N·m, ten seconds: direction %i', (torque, direction) => {
    const store = onHill({ throttle: torque / EV_TORQUE });
    const { ev } = store.getMutableState();
    for (let i = 0; i < 600; i += 1) store.step(1 / 60);
    expect(Math.sign(ev.velocityMps)).toBe(direction);
    if (direction === 0) expect(ev.distanceM).toBe(0);
  });

  it('at each limit itself, and one or two adjacent doubles either side, the car does not start and stop repeatedly', () => {
    for (const [torque, way] of [[lower, -1], [upper, 1]] as const) {
      for (const doubles of [-2, -1, 0, 1, 2]) {
        const store = onHill({ throttle: torque / EV_TORQUE + doubles * 2 ** -55 }); // throttle is in [0.125, 0.25): spacing 2^-55
        const { ev } = store.getMutableState();
        let starts = 0;
        let wasMoving = false;
        for (let i = 0; i < 300; i += 1) {
          store.step(1 / 60);
          const moving = ev.velocityMps !== 0;
          if (moving) expect(Math.sign(ev.velocityMps)).toBe(way);
          if (moving && !wasMoving) starts += 1;
          wasMoving = moving;
        }
        expect(starts).toBeLessThanOrEqual(1);
        expect(Math.abs(ev.velocityMps)).toBeLessThan(1e-9);
      }
    }
  });

  it('ICE: the clutch torque holds between throttle 0.24281 and 0.34684', () => {
    const direction = (throttle: number): number => {
      const store = onHill({ throttle });
      store.step(1 / 60);
      return Math.sign(store.getMutableState().ice.velocityMps);
    };
    // Force at the wheels before any loss, from the retyped torque curve at 800 + 2,000·throttle rpm.
    const applied = (p: number): number => (engineTorqueNm(800 + 2_000 * p, p) * OVERALL[1]!) / R;
    expect(applied(0.24281) / ETA_ICE).toBeCloseTo(uphill - rolling0, 0);
    expect(applied(0.34684) * ETA_ICE).toBeCloseTo(uphill + rolling0, 0);
    expect([0.2427, 0.2429, 0.3, 0.3468, 0.3469].map(direction)).toEqual([-1, 0, 0, 0, 1]);
  });

  it('a held car shows the force that stops the slide, does not creep and loses no energy', () => {
    const store = onHill({ throttle: 0.2 });
    const { ev } = store.getMutableState();
    for (let i = 0; i < 600; i += 1) {
      store.step(1 / 60);
      expect([ev.velocityMps, ev.distanceM]).toEqual([0, 0]);
      expect(ev.forces.tractiveN).toBeCloseTo(uphill - rolling0, 8);
    }
    expect(store.getEnergyLedger().ev.drivelineLossJ).toBe(0);
  });

  it('with no torque the gears hold nothing: N and closed throttle roll back at once', () => {
    for (const gearSelector of ['N', 'D'] as const) {
      const store = onHill({ gearSelector });
      store.step(1 / 60);
      for (const car of ['ice', 'ev'] as const) expect(store.getMutableState()[car].velocityMps, `${car} ${gearSelector}`).toBeLessThan(0);
    }
  });

  it('gravity towards the selected direction needs no holding: R on the hill starts at once, × η', () => {
    const store = onHill({ gearSelector: 'R', throttle: 0.05 });
    store.step(1 / 60);
    const { ev } = store.getMutableState();
    expect(ev.velocityMps).toBeLessThan(0);
    expect(ev.forces.tractiveN).toBeCloseTo((-0.05 * EV_TORQUE * EV_RATIO * ETA_EV) / R, 9);
  });

  it('a roll-back stopped by the motor passes through exactly 0, then the motor drives', () => {
    const store = rolling({ gearSelector: 'D', v: -1, throttle: 1 });
    const { ev } = store.getMutableState();
    for (let i = 0; i < 200 && ev.velocityMps < 0; i += 1) {
      store.step(1 / 60);
      expect(ev.forces.tractiveN).toBeCloseTo((EV_TORQUE * EV_RATIO) / ETA_EV / R, 8);
    }
    expect(ev.velocityMps).toBe(0);
    store.step(1 / 60);
    expect(ev.forces.tractiveN).toBeCloseTo((EV_TORQUE * EV_RATIO * ETA_EV) / R, 9);
    expect(ev.velocityMps).toBeGreaterThan(0);
  });

  it('the first step from rest already uses the driven value: throttle 0.15 reaches the cliff in step 4,223', () => {
    const vb = (radPerS(4_500) * R) / EV_RATIO;
    const store = onHill({ throttle: 0.15, fieldWeakening: false });
    const { ev } = store.getMutableState();
    let steps = 0;
    for (; steps < 6_000 && ev.velocityMps >= -vb; steps += 1) store.step(1 / 60);
    expect(steps).toBe(4_223);
  });
});

describe('the gears lose power on the force they carry, not on what spins the parts in front of them', () => {
  const inertia = ILLUSTRATIVE;
  const outside = outsideKg(); // 1,689.0625 kg
  const engineAndInput = inertia.engineKgM2 + inertia.gearboxInputKgM2;

  it("the owner's second case: ICE locked in 1st at 8 m/s, full throttle: 6.05669 m/s², not 5.92569", () => {
    const store = rolling({ v: 8, throttle: 1 }, { inertia });
    store.step(1e-4);
    const { ice } = store.getMutableState();
    expect(ice.clutchState).toBe('locked');
    const rpm = (8 / R) * OVERALL[1]! * (30 / Math.PI); // 3,175.14
    const torque = 180 + 180 * (3 * ((rpm - 800) / 3_000) ** 2 - 2 * ((rpm - 800) / 3_000) ** 3); // 339.826 N·m
    expect(torque).toBeCloseTo(339.826, 3);
    // Three equations by hand: f = 14,123.99 − 371.400·a, F = 0.88·f, 1,689.0625·a = F − 219.43.
    expect(ice.accelerationMps2).toBeCloseTo(6.05669, 5);
    expect(ice.accelerationMps2).toBeCloseTo((0.88 * ((torque * 13.3) / R) + roadForceN(8)) / (outside + 0.88 * reflectedKg(engineAndInput, 13.3)), 9);
    // Force at the driven tyres, half of the wheel inertia undriven: above the grip at μ = 1.05, share 0.60.
    const tyreN = MASS * ice.accelerationMps2 - roadForceN(8) + (0.5 * inertia.wheelsKgM2 * ice.accelerationMps2) / (R * R);
    const gripN = 1.05 * 0.6 * MASS * G_GRAVITY;
    expect(tyreN).toBeCloseTo(10_331.32, 2);
    expect(gripN).toBeCloseTo(10_197.5, 1);
    expect(tyreN).toBeGreaterThan(gripN); // with lossless inertia: 10,112.60 N, below it
  });

  it.each([
    ['N, coasting on the flat: the slowing rotor drives the wheels', { gearSelector: 'N' as const, v: 20 }, ETA_EV],
    ['D, closed throttle, coasting: the same', { v: 20 }, ETA_EV],
    ['N, gaining speed down 15 %: the wheels spin the rotor up', { gearSelector: 'N' as const, v: -2, gradePercent: 15 }, 1 / ETA_EV],
    ['D, full throttle', { v: 5, throttle: 1 }, ETA_EV],
    ['D, rolling back', { v: -1, throttle: 0.5 }, 1 / ETA_EV],
    ['R, moving forward up 15 %, throttle 0.002: opposing torque, yet the rotor still drives', { gearSelector: 'R' as const, v: 0.4, throttle: 0.002, gradePercent: 15 }, ETA_EV],
  ])('EV in %s', (_, setup: Setup, factor) => {
    const store = rolling(setup, { inertia });
    store.step(1e-4);
    const { ev, controls } = store.getMutableState();
    const applied = ((setup.throttle ?? 0) * EV_TORQUE * EV_RATIO * (controls.gearSelector === 'R' ? -1 : 1)) / R;
    const a = (factor * applied + roadForceN(setup.v!, setup.gradePercent)) / (outside + factor * reflectedKg(inertia.evRotorKgM2, EV_RATIO));
    expect(ev.accelerationMps2).toBeCloseTo(a, 9);
    expect(store.getEnergyLedger().ev.drivelineLossJ).toBeGreaterThan(0);
  });

  it('ICE in R down 15 %, throttle 0.03, clutch locked: the engine pushes, but gravity spins it up through the gears', () => {
    const store = rolling({ gearSelector: 'R', v: -4, throttle: 0.03, gradePercent: 15 }, { inertia });
    store.step(1e-4);
    const { ice } = store.getMutableState();
    expect(ice.clutchState).toBe('locked');
    const applied = (-ice.engineTorqueNm * OVERALL_REVERSE) / R;
    expect(applied).toBeLessThan(0); // with the motion
    expect(ice.accelerationMps2).toBeCloseTo((applied / ETA_ICE + roadForceN(-4, 15)) / (outside + reflectedKg(engineAndInput, OVERALL_REVERSE) / ETA_ICE), 9);
  });

  it('zero transmitted power: across the throttle where it changes direction, the acceleration is continuous and the flow turns once', () => {
    // R down 15 % at −4 m/s: f = 0 where M·F₀ = K·E.
    const at = (throttle: number): { a: number; received: number } => {
      const store = rolling({ gearSelector: 'R', v: -4, throttle, gradePercent: 15 }, { inertia });
      store.step(1e-6);
      const { ev } = store.getMutableState();
      return { a: ev.accelerationMps2, received: (-throttle * EV_TORQUE * EV_RATIO) / R - reflectedKg(inertia.evRotorKgM2, EV_RATIO) * ev.accelerationMps2 };
    };
    const kg = reflectedKg(inertia.evRotorKgM2, EV_RATIO);
    const zero = ((-kg * roadForceN(-4, 15)) / outside) * (R / (EV_TORQUE * EV_RATIO));
    expect(zero).toBeGreaterThan(0);
    const [below, on, above] = [at(zero * (1 - 1e-6)), at(zero), at(zero * (1 + 1e-6))];
    expect(on.a).toBeCloseTo(roadForceN(-4, 15) / outside, 8); // nothing crosses the gears: the rest of the car falls freely
    expect(on.received).toBeCloseTo(0, 6);
    expect(below.received).toBeGreaterThan(0); // the wheels drive the rotor (motion is negative)
    expect(above.received).toBeLessThan(0); // the motor drives the wheels
    expect(Math.abs(above.a - below.a)).toBeLessThan(1e-6);
  });

  it.each([
    ['launch: the motor drives', { v: 0.001, throttle: 1 }, (workJ: number) => workJ / ETA_EV - workJ],
    ['roll-back in D: the wheels drive', { v: -2, throttle: 0.15, gradePercent: 15 }, (workJ: number) => -workJ + workJ * ETA_EV],
  ])('the booked loss is on the work the car and its wheels exchange with the gears, not on what spins the rotor (%s)', (_name, setup, lossJ) => {
    const store = rolling(setup, { inertia: ILLUSTRATIVE });
    for (let i = 0; i < 180; i += 1) store.step(1 / 60);
    const l = store.getEnergyLedger().ev;
    const { velocityMps: v } = store.getMutableState().ev;
    expect(l.constraintWorkJ).toBe(0);
    // Newton for the car and its wheels alone: what the gears did on them is their energy change less the road's work.
    const workJ = 0.5 * 1_689.0625 * (v * v - setup.v * setup.v) - l.aeroWorkJ - l.rollingWorkJ - l.gradeWorkJ;
    expect(Math.abs(workJ)).toBeGreaterThan(1_000);
    expect(l.drivelineLossJ).toBeGreaterThan(0);
    expect(l.drivelineLossJ).toBeCloseTo(lossJ(workJ), 5);
  });

  it('stored rotational energy is ½Jω², whatever the efficiency', () => {
    const store = rolling({ v: 8, throttle: 1 }, { inertia });
    store.step(1e-3);
    const { ice, ev } = store.getMutableState();
    const ledger = store.getEnergyLedger();
    const wheels = (v: number): number => spinEnergyJ(inertia.wheelsKgM2, v / R);
    expect(ledger.ice.rotationalKineticEnergyJ).toBeCloseTo(wheels(ice.velocityMps) + spinEnergyJ(engineAndInput, (ice.velocityMps / R) * 13.3), 6);
    expect(ledger.ev.rotationalKineticEnergyJ).toBeCloseTo(wheels(ev.velocityMps) + spinEnergyJ(inertia.evRotorKgM2, (ev.velocityMps / R) * EV_RATIO), 6);
  });

  it('breaking away from rest: the rotor is spun up through the gears from the first step', () => {
    for (const [throttle, gradePercent, factor] of [[1, 0, ETA_EV], [0.05, 15, 1 / ETA_EV]] as const) {
      const store = rolling({ throttle, gradePercent }, { inertia });
      store.step(1e-4);
      const { ev } = store.getMutableState();
      const direction = gradePercent ? -1 : 1;
      const road = roadForceN(direction * 1e-12, gradePercent);
      expect(ev.accelerationMps2).toBeCloseTo((factor * throttle * 11_250 + road) / (outside + factor * reflectedKg(inertia.evRotorKgM2, EV_RATIO)), 9);
    }
  });

  it('inertia moves neither holding limit, and no throttle between them moves the car (rounding included)', () => {
    for (const parts of [ILLUSTRATIVE, { evRotorKgM2: 0.855 }, { wheelsKgM2: 1.47, evRotorKgM2: 0.425, gearboxInputKgM2: 0.4 }]) {
      for (const gradePercent of [15, 12.2, 5.8, 3]) {
        const theta = Math.atan(gradePercent / 100);
        const [slope, friction] = [MASS * G_GRAVITY * Math.sin(theta), C_RR * MASS * G_GRAVITY * Math.cos(theta)];
        const [low, high] = [((slope - friction) * ETA_EV * R) / EV_RATIO / EV_TORQUE, ((slope + friction) * R) / EV_RATIO / ETA_EV / EV_TORQUE];
        const after = (throttle: number): number => {
          const store = rolling({ throttle, gradePercent }, { inertia: parts });
          for (let i = 0; i < 5; i += 1) store.step(1 / 60);
          return store.getMutableState().ev.distanceM;
        };
        expect(after(low - 1e-6)).toBeLessThan(0);
        expect(after(high + 1e-6)).toBeGreaterThan(0);
        for (let i = 1; i < 40; i += 1) expect(after(low + ((high - low) * i) / 40), `${gradePercent} %, ${i}/40`).toBe(0);
      }
    }
  });

  it('downshift 4th to 1st while rolling back, after locked 4th: both gears are driven by the wheels', () => {
    const store = rolling({ iceGearMode: 'locked-4th', throttle: 0.1, gradePercent: 15 }, { inertia });
    const { ice } = store.getMutableState();
    for (let i = 0; i < 60; i += 1) store.step(1 / 60);
    const expected = (ratio: number, v: number): number =>
      ((ice.engineTorqueNm * ratio) / R / ETA_ICE + roadForceN(v, 15)) / (outside + reflectedKg(inertia.gearboxInputKgM2, ratio) / ETA_ICE);
    let v = ice.velocityMps;
    expect(v).toBeLessThan(-1);
    store.step(1e-4);
    expect(ice.gear).toBe(4);
    expect(ice.accelerationMps2).toBeCloseTo(expected(OVERALL[4]!, v), 9);
    store.setIceGearMode('auto');
    v = ice.velocityMps;
    store.step(1e-4);
    expect(ice.gear).toBe(1);
    expect(ice.accelerationMps2).toBeCloseTo(expected(OVERALL[1]!, v), 9);
  });

  it('the lock-up still lands on 2,800 rpm: exactly ½·0.2·ω² joins the car', () => {
    const store = rolling({ throttle: 1 }, { inertia });
    const { ice } = store.getMutableState();
    const before = store.getEnergyLedger().ice.couplingWorkJ;
    for (let i = 0; i < 200 && ice.clutchState !== 'locked'; i += 1) store.step(1 / 60);
    expect(ice.clutchState).toBe('locked');
    expect(store.getEnergyLedger().ice.couplingWorkJ - before).toBeCloseTo(spinEnergyJ(inertia.engineKgM2, radPerS(2_800)), 6);
  });

  it('beyond the EV cliff in R down 15 %, gravity spins the rotor up through the gears', () => {
    const vb = (radPerS(4_500) * R) / EV_RATIO;
    const store = rolling({ gearSelector: 'R', throttle: 0.5, gradePercent: 15, fieldWeakening: false }, { inertia });
    const { ev } = store.getMutableState();
    for (let i = 0; i < 1_000 && ev.velocityMps >= -vb; i += 1) store.step(1 / 60);
    expect(ev.velocityMps).toBeLessThan(-vb);
    expect(ev.accelerationMps2).toBeCloseTo(roadForceN(-vb, 15) / (outside + reflectedKg(inertia.evRotorKgM2, EV_RATIO) / ETA_EV), 9);
  });

  it('wheelTorqueNm is what the gears hand to the wheels: the car and its wheels obey Newton with it', () => {
    const store = rolling({ v: 8, throttle: 1 }, { inertia });
    store.step(1e-6);
    for (const car of ['ice', 'ev'] as const) {
      const { wheelTorqueNm, accelerationMps2 } = store.getMutableState()[car];
      expect(wheelTorqueNm / R, car).toBeCloseTo(outside * accelerationMps2 - roadForceN(8), 6);
    }
  });

  it('random driving: at every moving step the gears pass on exactly η of what they receive, or need 1/η', () => {
    // Judged from outside the engine: machine torque and acceleration are read, everything else is retyped.
    let seed = 9;
    const random = (): number => (seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648;
    const seen = { driving: 0, driven: 0 };
    for (let run = 0; run < 120; run += 1) {
      const parts = random() < 0.7 ? inertia : { wheelsKgM2: 0, gearboxInputKgM2: 0, engineKgM2: 0, evRotorKgM2: 0 };
      const d = random() < 0.5 ? 1 : -1;
      const v = random() < 0.7 ? d * 8 * random() : -d * 0.4 * random();
      const gradePercent = 15 * random();
      const store = rolling({ gearSelector: d > 0 ? 'D' : 'R', v, throttle: random(), gradePercent }, { inertia: parts });
      const state = store.getMutableState();
      for (let i = 0; i < 60; i += 1) {
        if (i % 20 === 19) store.setThrottle(random() < 0.2 ? 0 : random());
        const before = { ice: state.ice.velocityMps, ev: state.ev.velocityMps, shifting: state.ice.isShifting };
        store.step(1 / 960);
        for (const car of ['ice', 'ev'] as const) {
          const v0 = before[car];
          if (Math.abs(v0) < 1e-3 || state[car].velocityMps * v0 <= 0) continue;
          if (car === 'ice' && (before.shifting || state.ice.isShifting)) continue;
          const ratio = car === 'ev' ? EV_RATIO : d < 0 ? OVERALL_REVERSE : OVERALL[state.ice.gear]!;
          const geared = car === 'ev' ? parts.evRotorKgM2 : parts.gearboxInputKgM2 + (state.ice.clutchState === 'locked' ? parts.engineKgM2 : 0);
          const torque = car === 'ev' ? state.ev.motorTorqueNm : state.ice.engineTorqueNm;
          const received = (torque * ratio * d) / R - reflectedKg(geared, ratio) * state[car].accelerationMps2;
          if (Math.abs(received) < 1) continue;
          const driving = received * v0 > 0;
          seen[driving ? 'driving' : 'driven'] += 1;
          const eta = car === 'ev' ? ETA_EV : ETA_ICE;
          expect(state[car].wheelTorqueNm / R / received, `${car} run ${run} step ${i} v ${v0} grade ${gradePercent}`).toBeCloseTo(driving ? eta : 1 / eta, 8);
        }
      }
    }
    expect(seen.driving).toBeGreaterThan(1_000);
    expect(seen.driven).toBeGreaterThan(1_000);
  });
});

describe('convergence in driven flow: the EV rolls back on 15 % at 15 % throttle, from −1 m/s for 10 s', () => {
  it.each([
    ['without inertia', {}, 0],
    ['with inertia', { inertia: ILLUSTRATIVE }, ILLUSTRATIVE.evRotorKgM2],
  ])('%s: the error against a fourth-order reference halves with the step', (_, params, rotorKgM2) => {
    const outside = rotorKgM2 > 0 ? outsideKg() : MASS;
    const accel = (v: number): number =>
      solveGearedPath({ outsideKg: outside, gearedKg: reflectedKg(rotorKgM2, EV_RATIO), appliedN: (0.15 * EV_TORQUE * EV_RATIO) / R, externalN: roadForceN(v, 15), motion: -1, efficiency: ETA_EV }).a;
    let exact = -1;
    const h = 0.01;
    for (let i = 0; i < 1_000; i += 1) {
      const k1 = accel(exact);
      const k2 = accel(exact + (h / 2) * k1);
      const k3 = accel(exact + (h / 2) * k2);
      const k4 = accel(exact + h * k3);
      exact += (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    }
    const errors = [15, 30, 60, 120].map((hz) => {
      const store = rolling({ v: -1, gradePercent: 15, throttle: 0.15 }, params);
      for (let i = 0; i < 10 * hz; i += 1) store.step(1 / hz);
      return store.getMutableState().ev.velocityMps - exact;
    });
    expect(Math.abs(errors[3]!)).toBeGreaterThan(1e-7); // well above rounding
    for (let i = 1; i < errors.length; i += 1) {
      const ratio = errors[i - 1]! / errors[i]!;
      expect(ratio).toBeGreaterThan(1.95);
      expect(ratio).toBeLessThan(2.05);
    }
  });
});

describe('the force rule itself, against an oracle that tries both directions of flow', () => {
  let seed = 137;
  const random = (): number => (seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648;
  /** A random moving car: forces and masses over several orders of magnitude. */
  const sample = (efficiency: number) => {
    const v = (random() < 0.5 ? -1 : 1) * 10 ** (4 * random() - 2);
    const gradePercent = 15 * random();
    const massKg = 10 ** (1 + 3 * random());
    return { v, gradePercent, massKg, gearedKg: random() < 0.2 ? 0 : massKg * 10 ** (3 * random() - 2.5), appliedN: (random() - 0.5) * 40 * massKg, efficiency };
  };
  type Sample = ReturnType<typeof sample>;
  const vehicle = (massKg: number) => ({ ...VEHICLE_PARAMS, massKg });
  const production = (s: Sample) =>
    computeLongitudinalForces(s.appliedN * s.efficiency * R, s.v, s.gradePercent, vehicle(s.massKg), undefined, s.massKg + s.gearedKg, { efficiency: s.efficiency, gearedMassKg: s.gearedKg });
  const oracle = (s: Sample) =>
    solveGearedPath({ outsideKg: s.massKg, gearedKg: s.gearedKg, appliedN: s.appliedN, externalN: roadForceN(s.v, s.gradePercent, s.massKg), motion: s.v, efficiency: s.efficiency });

  it('20,000 random cars: the same acceleration, so the sign rule picks the direction that agrees with itself', () => {
    for (let i = 0; i < 20_000; i += 1) {
      const s = sample(0.5 + 0.49 * random());
      const { a } = oracle(s);
      expect(Math.abs(production(s).accelerationMps2 - a), JSON.stringify(s)).toBeLessThanOrEqual(1e-9 * (1 + Math.abs(a)));
    }
  });

  it('exactly one direction is self-consistent, except at zero transmitted power, where both give the same answer', () => {
    for (let i = 0; i < 20_000; i += 1) {
      const s = sample(0.5 + 0.49 * random());
      const externalN = roadForceN(s.v, s.gradePercent, s.massKg);
      const consistent = [s.efficiency, 1 / s.efficiency].filter((e) => {
        const a = (e * s.appliedN + externalN) / (s.massKg + e * s.gearedKg);
        const flow = (s.appliedN - s.gearedKg * a) * s.v;
        return e < 1 ? flow > 0 : flow < 0;
      });
      expect(consistent.length, JSON.stringify(s)).toBe(1);
    }
  });

  it('efficiency 1 gives ADR 0013 back: a = (F₀ + E)/m_eq, whichever way the power flows', () => {
    for (let i = 0; i < 2_000; i += 1) {
      const s = sample(1);
      const a = (s.appliedN + roadForceN(s.v, s.gradePercent, s.massKg)) / (s.massKg + s.gearedKg);
      expect(Math.abs(production(s).accelerationMps2 - a)).toBeLessThanOrEqual(1e-9 * (1 + Math.abs(a)));
    }
  });

  it('no geared inertia gives a = (η·F₀ + E)/m or (F₀/η + E)/m, and a vanishing one tends to it', () => {
    for (let i = 0; i < 2_000; i += 1) {
      const s = { ...sample(0.9), gearedKg: 0 };
      const factor = s.appliedN * s.v >= 0 ? 0.9 : 1 / 0.9;
      const a = (factor * s.appliedN + roadForceN(s.v, s.gradePercent, s.massKg)) / s.massKg;
      expect(Math.abs(production(s).accelerationMps2 - a)).toBeLessThanOrEqual(1e-9 * (1 + Math.abs(a)));
      expect(Math.abs(production({ ...s, gearedKg: s.massKg * 1e-9 }).accelerationMps2 - a)).toBeLessThanOrEqual(1e-6 * (1 + Math.abs(a)));
    }
  });
});
