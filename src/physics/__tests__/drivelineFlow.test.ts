/**
 * B11 (#137, ADR 0015): the gears lose power in the direction it crosses them.
 *
 * Expected values are worked here by hand from the design's equations, with the
 * constants retyped in inertiaOracle.ts. Everything is observed through the
 * store: its state and its energy ledger.
 */
import { describe, expect, it } from 'vitest';
import { createSimulationStore, type SimParamOverrides, type SimulationControls, type SimulationStore } from '../index';
import { C_RR, EV_RATIO, G_GRAVITY, MASS, OVERALL, OVERALL_REVERSE, R, engineTorqueNm, radPerS } from './inertiaOracle';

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
