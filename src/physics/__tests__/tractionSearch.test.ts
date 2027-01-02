/**
 * P3 (#141): a seeded counterexample search over random cars, controls, speed jumps and
 * step lengths. After every step each readout is worked out again from the others with the
 * oracle's constants, and the invariants of the design paper (§10, I1 to I6) must hold.
 */
import { describe, expect, it } from 'vitest';
import { createSimulationStore, getIceTorque, type GearSelector, type InertiaParams, type SimulationStore } from '../index';
import { EV_RATIO, ILLUSTRATIVE, MASS, OVERALL, OVERALL_REVERSE, R, worksJ } from './inertiaOracle';
import { CARS, DT, HALF_WHEELS, W, view, type Car } from './tractionSetup';

const NO_INERTIA: InertiaParams = { wheelsKgM2: 0, gearboxInputKgM2: 0, engineKgM2: 0, evRotorKgM2: 0 };
const ETA = { ice: 0.88, ev: 0.95 } as const;
const FIELDS = ['requestedN', 'deliveredN', 'roadN', 'gripLimitN', 'requestedTorqueNm'] as const;

interface Run {
  store: SimulationStore;
  share: Record<Car, number>;
  inertia: InertiaParams;
}

/** +1 in D, −1 in R, 0 when no gear drives this car (N, P or a refused gear). */
function directionOf({ store }: Run, car: Car): number {
  const { controls, [car]: state } = store.getMutableState();
  if (state.isDirectionInhibited) return 0;
  return controls.gearSelector === 'D' ? 1 : controls.gearSelector === 'R' ? -1 : 0;
}

/** Every way in which one car's readouts contradict each other or an invariant; empty when none does. */
function contradictions(run: Run, car: Car): string[] {
  const state = run.store.getMutableState();
  const { ice, ev, controls } = state;
  const t = view(run.store, car);
  if (t.intervalS === 0) return [];
  const { forces, velocityMps, wheelTorqueNm } = state[car];
  const a = forces.accelerationMps2;
  const d = directionOf(run, car);
  const halfWheels = (run.inertia.wheelsKgM2 / ILLUSTRATIVE.wheelsKgM2) * HALF_WHEELS;
  const found: string[] = [];
  const same = (what: string, got: number, expected: number, tolerance = 1e-6 * (1 + Math.abs(expected))): void => {
    if (!(Math.abs(got - expected) <= tolerance)) found.push(`${car} ${what}: ${got}, expected ${expected}`);
  };

  const asksNothing = d === 0 || (car === 'ice' && (ice.isStalled || ice.clutchState === 'open'));
  const upshiftAtStepEnd = car === 'ice' && ice.isShifting && t.requestedTorqueNm !== 0;
  const shaftNm = car === 'ev' ? ev.motorTorqueNm : ice.engineTorqueNm;

  same('I5 delivered = wheel torque / r', t.deliveredN, wheelTorqueNm / R);
  same('road force = (m + undriven wheels)·a − every other force', t.roadN, (MASS + halfWheels) * a - (forces.netN - forces.tractiveN));
  same('grip', t.gripLimitN, (run.share[car] * W) / Math.hypot(1, controls.gradePercent / 100));
  if (car === 'ice') same('request', t.requestedTorqueNm, upshiftAtStepEnd ? getIceTorque(6_200, controls.throttle) : asksNothing ? 0 : getIceTorque(ice.engineRpm, controls.throttle), upshiftAtStepEnd ? 1e-3 * 360 : undefined);
  if (car === 'ev') {
    const rpm = Math.abs(ev.motorRpm);
    const most = ev.isBoundaryHeld || rpm <= 4_500 * (1 + 1e-12) ? (ev.isBoundaryHeld && controls.fieldWeakening ? 100 : 400) : controls.fieldWeakening && rpm <= 18_000 * (1 + 1e-12) ? (400 * 4_500) / rpm : 0;
    same('request', t.requestedTorqueNm, asksNothing ? 0 : controls.throttle * most);
  }

  // I1: never more than asked for, never against it. I2: beyond the grip in the gear's direction only when
  // no torque is left to cut. I3: against the gear only while the car speeds up in its direction (rotating parts).
  const slack = 1e-6 * (1 + Math.abs(t.deliveredN));
  if (d !== 0 && d * t.requestedN < d * t.deliveredN - slack) found.push(`${car} I1: delivered ${t.deliveredN} above requested ${t.requestedN}`);
  if (shaftNm < 0) found.push(`${car} I1: shaft torque ${shaftNm}`);
  if (d !== 0 && shaftNm > 0 && d * t.roadN > t.gripLimitN + slack) found.push(`${car} I2: ${t.roadN} beyond the grip ${t.gripLimitN}`);
  if (d !== 0 && -d * t.roadN > t.gripLimitN + slack && !(d * a > 0)) found.push(`${car} I3: ${t.roadN} against the gear beyond the grip`);
  for (const [name, value] of Object.entries({ ...forces, ...t, velocityMps, shaftNm })) if (typeof value === 'number' && !Number.isFinite(value)) found.push(`${car} I4: ${name} ${value}`);

  // The flag: torque was cut, or the request met the limit exactly (then both forces agree).
  const isCut = Math.abs(t.requestedN - t.deliveredN) > slack;
  const isHeld = car === 'ev' && ev.isBoundaryHeld;
  if (isHeld ? t.isTractionLimited : isCut && !t.isTractionLimited) found.push(`${car} flag ${t.isTractionLimited} with request ${t.requestedN}, delivered ${t.deliveredN}`);
  if (t.isTractionLimited && shaftNm > 0) same('a limited car uses all its grip', d * t.roadN, t.gripLimitN, slack);

  // The gear loss, from the shaft torque: f = F₀ − K·a goes in, e·f comes out. At rest anything between is possible.
  const upIsOpen = car === 'ice' && (ice.clutchState === 'open' && !ice.isStalled && ice.isShifting);
  if (!upshiftAtStepEnd && !upIsOpen && !(car === 'ice' && asksNothing)) {
    const ratio = car === 'ev' ? EV_RATIO : d > 0 ? OVERALL[ice.gear]! : OVERALL_REVERSE;
    const geared = car === 'ev' ? run.inertia.evRotorKgM2 : run.inertia.gearboxInputKgM2 + (ice.clutchState === 'locked' ? run.inertia.engineKgM2 : 0);
    const f = (d * shaftNm * ratio) / R - ((geared * ratio ** 2) / R ** 2) * a;
    const both = [f * ETA[car], f / ETA[car]];
    const startV = velocityMps - a * t.intervalS;
    if (velocityMps * startV > 0) same('gear loss', t.deliveredN, f * velocityMps >= 0 ? f * ETA[car] : f / ETA[car], slack);
    else if (t.deliveredN < Math.min(...both) - slack || t.deliveredN > Math.max(...both) + slack) found.push(`${car} gears: ${t.deliveredN} outside ${both}`);
  }
  return found;
}

const CLIFF = (((4_500 * Math.PI) / 30) * R) / EV_RATIO;
const SHIFT = (((6_200 * Math.PI) / 30) * R) / OVERALL[1]!;
const LOCK = (((2_800 * Math.PI) / 30) * R) / OVERALL[1]!;

describe('random search with the limit on', () => {
  it('no step leaves readouts that contradict each other, and every split step reads like its parts', () => {
    let seed = 20_261_229;
    const u = (): number => (seed = (Math.imul(seed, 1_103_515_245) + 12_345) & 0x7fffffff) / 0x7fffffff;
    const pick = <T>(choices: readonly T[]): T => choices[Math.floor(u() * choices.length)]!;
    const seen: Record<string, number> = { neither: 0, one: 0, both: 0, held: 0, shifting: 0, stalled: 0, 'no gear': 0, Park: 0, refused: 0, split: 0, 'small throttle': 0 };

    for (let n = 0; n < 700; n++) {
      const inertia = pick([NO_INERTIA, ILLUSTRATIVE]);
      const low = pick([0.005, 0.03, 0.3]);
      const share = { ice: low + u() * pick([0.02, 0.9 - low]), ev: low + u() * pick([0.02, 0.9 - low]) };
      const throttle = pick([u() * 0.03, u(), 1]);
      const gradePercent = pick([0, u() * 15]);
      const fresh = (): SimulationStore =>
        createSimulationStore({
          initialControls: { throttle, gradePercent },
          params: { inertia, traction: { enabled: true, frictionCoefficient: 1, iceDrivenAxleShare: share.ice, evDrivenAxleShare: share.ev } },
        });
      const run: Run = { store: fresh(), share, inertia };
      const { store } = run;
      const history: ((s: SimulationStore) => void)[] = [];
      const act = (action: (s: SimulationStore) => void): void => {
        action(store);
        history.push(action);
      };

      for (let i = 0; i < 50; i++) {
        if (u() < 0.15) {
          const [speed, x, gear, mode, clutch, on] = [pick([0, CLIFF, SHIFT, LOCK, -CLIFF]) + (u() - 0.5) * 0.2, pick([0, 1, u(), u() * 0.03]), pick<GearSelector>(['D', 'D', 'R', 'N', 'P']), pick(['auto', 'locked-4th'] as const), pick(['auto-slip', 'locked-clutch'] as const), u() < 0.5];
          act(pick<(s: SimulationStore) => void>([(s) => s.setVehicleSpeed(speed), (s) => s.setThrottle(x), (s) => s.setGearSelector(gear), (s) => s.setIceGearMode(mode), (s) => s.setIceClutchMode(clutch), (s) => s.setFieldWeakening(on), (s) => s.setGrade(x * 15), (s) => s.reset()]));
        }
        const dt = pick([DT, DT, DT * u(), DT * 2]);
        const before = history.length;
        act((s) => s.step(dt));
        const problems = CARS.flatMap((car) => contradictions(run, car));

        for (const car of CARS) {
          const rest = view(store, car).intervalS;
          if (rest < 1e-9 || dt - rest < 1e-9) continue;
          seen['split']! += 1;
          const parts = fresh();
          for (const action of history.slice(0, before)) action(parts);
          parts.step(dt - rest);
          parts.step(rest);
          for (const field of FIELDS) {
            const expected = view(parts, car)[field];
            if (Math.abs(view(store, car)[field] - expected) > 1e-4 * (1 + Math.abs(expected))) problems.push(`${car} split ${field}: ${view(store, car)[field]}, in parts ${expected}`);
          }
        }
        if (problems.length > 0) expect.fail(`run ${n}, step ${i}: ${problems.join('; ')}\n${JSON.stringify(store.getMutableState())}`);

        const { ice, ev, controls } = store.getMutableState();
        seen[['neither', 'one', 'both'][CARS.filter((car) => view(store, car).isTractionLimited).length]!]! += 1;
        if (ev.isBoundaryHeld) seen['held']! += 1;
        if (ice.isShifting) seen['shifting']! += 1;
        if (ice.isStalled) seen['stalled']! += 1;
        if (directionOf(run, 'ice') === 0) seen['no gear']! += 1;
        if (controls.gearSelector === 'P') seen['Park']! += 1;
        if (ice.isDirectionInhibited || ev.isDirectionInhibited) seen['refused']! += 1;
        if (controls.throttle > 0 && controls.throttle < 0.03) seen['small throttle']! += 1;
      }
      for (const car of CARS) {
        const ledger = store.getEnergyLedger()[car];
        const { sum, magnitude } = worksJ(ledger);
        expect(Math.abs(ledger.kineticEnergyJ + ledger.rotationalKineticEnergyJ - sum)).toBeLessThan(1e-6 + 1e-12 * magnitude);
        expect(ledger.drivelineLossJ).toBeGreaterThanOrEqual(0); // I6
      }
    }
    for (const [what, count] of Object.entries(seen)) expect(count, `${what} must occur often enough to mean something`).toBeGreaterThan(50);
  });
});
