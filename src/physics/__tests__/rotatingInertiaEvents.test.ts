/**
 * P2 (#117, ADR 0013 §4.2 and §4.6): events inside one step.
 *
 * T15: one public step(dt) must equal the same time taken as public steps that
 * end at each event. T16: how many events one step can hold, and that the cap
 * is a safe guard. The event times come from a splitter written here: it reads public
 * state only and finds each next event from the constant acceleration of the
 * sub-interval, (v_event − v)/a, or from the shift time left.
 *
 * Excluded from the comparison as administrative: stepCount, the number of
 * calls, and readouts that describe only the last sub-interval of a call. Not
 * bit-exact: a call that ends on an event can leave v one ulp short of it,
 * which adds a sub-interval of about 1e-16 s.
 */
import { describe, expect, it } from 'vitest';
import { createSimulationStore, type SimParamOverrides, type SimulationControls, type SimulationStore } from '../index';
import { ILLUSTRATIVE, MASS, OVERALL, OVERALL_REVERSE, R, driveAccelMps2, engineTorqueNm, iceKineticJ, omegaAt, radPerS, speedAt, spinEnergyJ, runUntil, worksJ } from './inertiaOracle';

type Build = () => SimulationStore;
type Kind = 'shift end' | 'onset' | 'clutch';
const make = (controls: Partial<SimulationControls>, params: SimParamOverrides = { inertia: ILLUSTRATIVE }): SimulationStore =>
  createSimulationStore({ initialControls: controls, params });

/** A step so short that it only makes the store judge its state: 1e-12 s changes v by ~1e-11 m/s. */
const GLANCE_S = 1e-12;

/**
 * The next event within `leftS`, judged from `current` (read only) and `glance`, a second
 * store in the same state that this function may step.
 */
function nextEvent(current: SimulationStore, glance: SimulationStore, leftS: number): { kind: Kind; s: number } | null {
  const now = current.getMutableState();
  const v = now.ice.velocityMps;
  glance.step(GLANCE_S);
  const { ice, controls } = glance.getMutableState();
  // Still shifting after a glance: a running shift, or one that starts at once and outlasts the step.
  // Not shifting any more: a control cancelled it, and its old timer means nothing.
  if (ice.isShifting) return now.ice.isShifting && now.ice.shiftTimerS < leftS ? { kind: 'shift end', s: now.ice.shiftTimerS } : null;
  const direction = controls.gearSelector === 'D' ? 1 : controls.gearSelector === 'R' ? -1 : 0;
  if (direction * v < -1e-9) return null; // moving against the gear: the integrator stops the car at 0 before any threshold
  const a = ice.accelerationMps2;
  const found: { kind: Kind; s: number }[] = [];
  if (direction === 1 && controls.iceGearMode === 'auto' && ice.gear < 6 && a > 0) {
    found.push({ kind: 'onset', s: (speedAt(6_200, OVERALL[ice.gear]!) - v) / a });
  }
  if (direction !== 0 && controls.iceClutchMode === 'auto-slip') {
    const target = direction * speedAt(800 + 2_000 * controls.throttle, direction < 0 ? OVERALL_REVERSE : OVERALL[ice.gear]!);
    const outwards = direction * a > 0;
    if (outwards !== (ice.clutchState === 'locked')) found.push({ kind: 'clutch', s: (target - v) / a });
  }
  const due = found.filter((e) => e.s > 1e-9 && e.s < leftS).sort((x, y) => x.s - y.s);
  return due[0] ?? null;
}

/**
 * The same dt as public steps ending at each event.
 *
 * `current` takes those steps in turn. Each glance needs a second store in the same
 * state, which only a replay of the steps so far can give (the store cannot be copied).
 * The store is deterministic (ADR 0002), so `current` is bit-identical to a replay:
 * before TD-26 the state was rebuilt twice per event and once more at the end.
 */
function splitStep(build: Build, dt: number): { store: SimulationStore; events: Kind[] } {
  const taken: number[] = [];
  const events: Kind[] = [];
  const replay: Build = () => {
    const store = build();
    for (const h of taken) store.step(h);
    return store;
  };
  const current = build();
  let left = dt;
  // bounded: at most 12 events, then one last step
  for (;;) {
    const event = events.length < 12 ? nextEvent(current, replay(), left) : null;
    const h = event ? event.s : left;
    taken.push(h);
    current.step(h);
    if (!event) return { store: current, events };
    events.push(event.kind);
    left -= event.s;
  }
}

function expectSame(one: SimulationStore, split: SimulationStore): void {
  const [a, b] = [one.getMutableState(), split.getMutableState()];
  for (const key of ['gear', 'targetGear', 'isShifting', 'clutchState', 'isStalled', 'isDirectionInhibited'] as const) {
    expect(a.ice[key], key).toBe(b.ice[key]);
  }
  const near = (x: number, y: number, name: string): void => expect(Math.abs(x - y), `${name}: ${x} vs ${y}`).toBeLessThanOrEqual(1e-9 * Math.abs(y) + 1e-9);
  for (const key of ['velocityMps', 'distanceM', 'wheelAngleRad', 'crankAngleRad', 'shiftTimerS', 'engineRpm', 'clutchEnergyJ'] as const) near(a.ice[key], b.ice[key], key);
  expect(Math.abs(a.timeS - b.timeS)).toBeLessThanOrEqual(1e-12);
  expect(a.ice.quarterMile === null).toBe(b.ice.quarterMile === null);
  if (a.ice.quarterMile && b.ice.quarterMile) {
    near(a.ice.quarterMile.timeS, b.ice.quarterMile.timeS, 'quarter-mile time');
    near(a.ice.quarterMile.trapSpeedMps, b.ice.quarterMile.trapSpeedMps, 'trap speed');
  }
  const [la, lb] = [one.getEnergyLedger().ice, split.getEnergyLedger().ice];
  const fields = Object.keys(JSON.parse(JSON.stringify(la)) as object) as (keyof typeof la)[];
  expect(fields).toContain('couplingWorkJ');
  const scale = Math.max(...fields.map((f) => Math.abs(lb[f])));
  for (const f of fields) expect(Math.abs(la[f] - lb[f]), f).toBeLessThanOrEqual(1e-9 * scale + 1e-9);
}

function check(build: Build, dt: number): Kind[] {
  const one = build();
  one.step(dt);
  const { store, events } = splitStep(build, dt);
  expectSame(one, store);
  return events;
}

/** Launch at full throttle until the 1→2 shift has `leftS` to run, then set the speed to v. */
function duringFirstShift(v: number, leftS: number, params?: SimParamOverrides): SimulationStore {
  const store = make({ throttle: 1 }, params);
  const { ice } = store.getMutableState();
  runUntil(store, 0.01, () => ice.isShifting);
  store.step(0.1);
  store.step(0.1);
  store.step(ice.shiftTimerS - leftS);
  store.setVehicleSpeed(v);
  return store;
}

describe('T15: a step equals its own split at the events', () => {
  const lockSpeed = speedAt(2_800, OVERALL[1]!); // 7.0548 m/s
  const onsetSpeed = speedAt(6_200, OVERALL[1]!);
  const at = (v: number, controls: Partial<SimulationControls>): Build => () => {
    const store = make(controls);
    store.setVehicleSpeed(v);
    return store;
  };

  it('a launch lock-up', () => expect(check(at(lockSpeed - 0.1, { throttle: 1 }), 0.05)).toEqual(['clutch']));
  it('an onset', () => expect(check(at(onsetSpeed - 0.1, { throttle: 1 }), 0.05)).toEqual(['onset']));
  it('a completion', () => expect(check(() => duringFirstShift(15.6, 0.02), 0.05)).toEqual(['shift end']));
  it('a release on a grade', () =>
    expect(check(at(speedAt(1_400, OVERALL[4]!) + 0.01, { throttle: 0.3, gradePercent: 10, iceGearMode: 'locked-4th' }), 0.05)).toEqual(['clutch']));
  it('a lock-up in reverse', () =>
    expect(check(at(-speedAt(2_800, OVERALL_REVERSE) + 0.05, { throttle: 1, gearSelector: 'R' }), 0.05)).toEqual(['clutch']));

  it('a crossing exactly at the end of the step', () => {
    const build = at(lockSpeed - 0.1, { throttle: 1 });
    const glance = build();
    glance.step(GLANCE_S);
    const s = 0.1 / glance.getMutableState().ice.accelerationMps2;
    const one = build();
    one.step(s);
    one.step(0.02);
    const whole = build();
    whole.step(s + 0.02);
    expectSame(whole, one);
  });

  it('starting exactly on the target while slowing: the clutch releases at once', () => {
    const store = make({ throttle: 0.3, gradePercent: 10, iceGearMode: 'locked-4th' });
    const v = speedAt(1_400, OVERALL[4]!);
    store.setVehicleSpeed(v);
    store.step(1 / 60);
    expect(store.getMutableState().ice.clutchState).toBe('slipping');
    // The engine joined and left at one instant, so it cancels; only the input side's change from 1st to 4th is left.
    const input = spinEnergyJ(ILLUSTRATIVE.gearboxInputKgM2, radPerS(1_400)) - spinEnergyJ(ILLUSTRATIVE.gearboxInputKgM2, omegaAt(v, 13.3));
    expect(store.getEnergyLedger().ice.couplingWorkJ).toBeCloseTo(input, 6);
  });
});

/**
 * Found by the owner's review of #118: a control that cancels the running shift
 * takes effect on the first drivetrain call of the next step, so the event search
 * must not trust the shift state that call is about to clear.
 */
describe('a control cancels the running shift: the clutch crossing in that step is still found', () => {
  it('locked-4th at the 1→2 onset, throttle 0.661: the engine locks 6.79 ms into the step (hand calculation)', () => {
    const throttle = 0.661;
    const store = make({ throttle: 1 });
    const { ice } = store.getMutableState();
    runUntil(store, 1 / 60, () => ice.isShifting);
    store.setControls({ iceGearMode: 'locked-4th', throttle });
    const [v0, before] = [ice.velocityMps, store.getEnergyLedger().ice.couplingWorkJ];
    store.step(1 / 60);

    // Slipping in 4th at 2,122 rpm, input side in; then the engine joins at the target and the rest of the step is locked.
    const g = OVERALL[4]!;
    const J = ILLUSTRATIVE;
    const outside = MASS + J.wheelsKgM2 / R ** 2;
    const vLock = speedAt(800 + 2_000 * throttle, g);
    const torque = engineTorqueNm(2_122, throttle);
    const s = (vLock - v0) / driveAccelMps2(outside, J.gearboxInputKgM2, v0, torque, g);
    const v1 = vLock + driveAccelMps2(outside, J.gearboxInputKgM2 + J.engineKgM2, vLock, torque, g) * (1 / 60 - s);
    const work = spinEnergyJ(ILLUSTRATIVE.gearboxInputKgM2, omegaAt(v0, g)) + spinEnergyJ(ILLUSTRATIVE.engineKgM2, omegaAt(vLock, g));
    // The owner's case, reworked for B11 (#137) in a separate Python program. With lossless inertia the
    // same program gives the owner's original figures: 15.6212766553, 0.00659140957, 15.6388597764, 5,307.978001.
    expect(v0).toBeCloseTo(15.6210597017, 9);
    expect(s).toBeCloseTo(0.00679267687, 10);
    expect(v1).toBeCloseTo(15.6386805954, 9);
    expect(work).toBeCloseTo(5_307.967723, 5);

    expect(ice.clutchState).toBe('locked');
    expect(ice.velocityMps).toBeCloseTo(v1, 9);
    expect(store.getEnergyLedger().ice.couplingWorkJ - before).toBeCloseTo(work, 6);
  });

  // `leftS` 0.2: the old shift would have run on past the step. 0.004: its timer would have expired inside it.
  for (const leftS of [0.2, 0.004]) {
    const midShift = (v: number, patch: Partial<SimulationControls>, params?: SimParamOverrides): Build => () => {
      const store = duringFirstShift(v, leftS, params);
      store.setControls(patch);
      return store;
    };
    const near = (rpm: number, dv: number): number => speedAt(rpm, OVERALL[4]!) + dv;
    it(`${leftS} s of shift left, to locked-4th: lock-up, release, no crossing, and no inertia at all`, () => {
      expect(check(midShift(near(2_800, -0.02), { iceGearMode: 'locked-4th' }), 1 / 60)).toEqual(['clutch']);
      expect(check(midShift(near(1_400, 0.01), { iceGearMode: 'locked-4th', throttle: 0.3, gradePercent: 15 }), 1 / 60)).toEqual(['clutch']);
      expect(check(midShift(near(2_800, 2), { iceGearMode: 'locked-4th' }), 1 / 60)).toEqual([]);
      expect(check(midShift(near(2_800, -2), { iceGearMode: 'locked-4th' }), 1 / 60)).toEqual([]);
      expect(check(midShift(near(2_800, 2), { iceGearMode: 'locked-4th' }, { inertia: {} }), 1 / 60)).toEqual([]);
    });

    it(`${leftS} s of shift left, selector: N and P cancel it, R at speed is refused, R near rest engages`, () => {
      expect(check(midShift(15, { gearSelector: 'N' }), 1 / 60)).toEqual([]);
      expect(check(midShift(0.05, { gearSelector: 'P' }), 1 / 60)).toEqual([]);
      expect(check(midShift(15, { gearSelector: 'R' }), 1 / 60)).toEqual([]);
      expect(check(midShift(0.3, { gearSelector: 'R', throttle: 0.5 }), 1 / 60)).toEqual([]);
    });

    it(`${leftS} s of shift left, clutch pedal: locked-clutch does not cancel it`, () => {
      expect(check(midShift(15, { iceClutchMode: 'locked-clutch' }), 1 / 60)).toEqual(leftS < 1 / 60 ? ['shift end'] : []);
    });
  }
});

describe('controls set at any moment: the next step equals its split', () => {
  /**
   * 48 control patches × 3 gears × 2 speeds × 3 shift times left = 864 cases.
   * TD-26: one test of all 864 took up to 19.4 s of its 30 s timeout on CI, so the
   * grid is split by time left into three tests of 288 cases, each case unchanged.
   * The counts over the whole grid are checked in a fourth test, from the same
   * memoised runs: it costs nothing after the three, and still works run alone.
   */
  const LEFT_S = [0.2, 0.01, 0] as const;
  const patches: Partial<SimulationControls>[] = [];
  for (const iceGearMode of ['auto', 'locked-4th'] as const) {
    for (const iceClutchMode of ['auto-slip', 'locked-clutch'] as const) {
      for (const gearSelector of ['D', 'N', 'R'] as const) {
        for (const throttle of [0, 0.3, 0.661, 1]) patches.push({ iceGearMode, iceClutchMode, gearSelector, throttle, gradePercent: throttle < 0.5 ? 15 : 0 });
      }
    }
  }
  type Tally = { cases: number; most: number; count: Record<Kind, number> };
  const tallies = new Map<number, Tally>();
  const tally = (leftS: number): Tally => {
    const known = tallies.get(leftS);
    if (known) return known;
    const result: Tally = { cases: 0, most: 0, count: { clutch: 0, 'shift end': 0, onset: 0 } };
    for (const patch of patches) {
      const target = 800 + 2_000 * patch.throttle!;
      for (const gear of [1, 2, 4]) {
        for (const dv of [-0.05, 0.02]) {
          const events = check(() => {
            const store = duringFirstShift(speedAt(target, OVERALL[gear]!) + dv, leftS);
            store.setControls(patch);
            return store;
          }, 1 / 30);
          for (const kind of events) result.count[kind] += 1;
          result.most = Math.max(result.most, events.length);
          result.cases += 1;
        }
      }
    }
    tallies.set(leftS, result);
    return result;
  };

  for (const leftS of LEFT_S) {
    it(`every pair of car state and control change, at speeds around each gear’s clutch target: ${leftS} s of shift left`, () => {
      const { cases, most } = tally(leftS);
      expect(cases).toBe(288);
      expect(most).toBeLessThanOrEqual(2);
    }, 30_000);
  }

  it('every pair of car state and control change: the whole grid finds clutch crossings and shift ends', () => {
    const all = LEFT_S.map(tally);
    const sum = (kind: Kind): number => all.reduce((s, t) => s + t.count[kind], 0);
    expect(all.reduce((s, t) => s + t.cases, 0)).toBe(864);
    expect(sum('clutch')).toBeGreaterThan(15);
    expect(sum('shift end')).toBeGreaterThan(20);
  }, 30_000);

  it('a step that begins with a downshift looks for the next onset in the gear it lands in (a 100 kg car: nothing heavier gets that far)', () => {
    const build: Build = () => {
      const store = make({ throttle: 1 }, { vehicle: { massKg: 100 } });
      store.setVehicleSpeed(15.7);
      for (let i = 0; i < 4; i += 1) store.step(0.1);
      store.setVehicleSpeed(7.97); // 2nd turns 1,998 rpm: down to 1st at once
      return store;
    };
    expect(build().getMutableState().ice.gear).toBe(2);
    expect(check(build, 0.1)).toEqual(['onset']);
  });

  /** 100 kg car, full throttle, in 6th; then placed at 7.97 m/s, where 6th to 2nd all turn below 2,000 rpm: down to 1st at once. */
  const sixthToFirst = (engineKgM2: number): Build => () => {
    const store = make({ throttle: 1 }, { vehicle: { massKg: 100 }, inertia: { engineKgM2 } });
    const { ice } = store.getMutableState();
    runUntil(store, 0.02, () => ice.gear === 6 && !ice.isShifting);
    store.setVehicleSpeed(7.97);
    return store;
  };

  // Both cars: the point mass (no clutch search either) and one whose engine has inertia.
  for (const engineKgM2 of [0, 0.001]) {
    it(`a step that begins in 6th and changes down to 1st still finds the 6,200 rpm onset (engine ${engineKgM2} kg·m², hand calculation)`, () => {
      const store = sixthToFirst(engineKgM2)();
      const { ice } = store.getMutableState();
      const [v0, g, before] = [7.97, OVERALL[1]!, store.getEnergyLedger().ice.couplingWorkJ];
      expect([ice.gear, ice.clutchState, ice.isShifting]).toEqual([6, 'locked', false]);
      expect(ice.velocityMps).toBe(v0);
      store.step(0.1);

      // Locked in 1st at 3,163 rpm with the torque of the sub-interval's start, up to 6,200 rpm; then the car coasts, alone, mid-shift.
      const vOnset = speedAt(6_200, g);
      const a = driveAccelMps2(100, engineKgM2, v0, engineTorqueNm((omegaAt(v0, g) * 30) / Math.PI, 1), g, 100);
      const s = (vOnset - v0) / a;
      expect(s).toBeGreaterThan(0.05);
      expect(s).toBeLessThan(0.07);
      const v1 = vOnset + driveAccelMps2(100, 0, vOnset, 0, g, 100) * (0.1 - s);
      const work = spinEnergyJ(engineKgM2, omegaAt(v0, g)) - spinEnergyJ(engineKgM2, omegaAt(v0, OVERALL[6]!)) - spinEnergyJ(engineKgM2, radPerS(6_200));

      expect([ice.gear, ice.targetGear, ice.isShifting, ice.clutchState]).toEqual([1, 2, true, 'open']);
      expect(ice.shiftTimerS).toBeCloseTo(0.3 - (0.1 - s), 9);
      expect(ice.velocityMps).toBeCloseTo(v1, 9);
      expect(store.getEnergyLedger().ice.couplingWorkJ - before).toBeCloseTo(work, 6);
      expect(check(sixthToFirst(engineKgM2), 0.1)).toEqual(['onset']);
    });
  }

  // Found by the independent review. The integrator stops a car whose speed changes sign, so in this step it never gets past 0.
  for (const gear of [1, 6]) {
    it(`a very light car rolling back in D, from ${gear === 1 ? '1st' : '6th'}: it stops at 0, so no upshift starts at standstill`, () => {
      const build: Build = () => {
        const store = make({ throttle: 1 }, { vehicle: { massKg: 60 } });
        const { ice } = store.getMutableState();
        runUntil(store, 0.02, () => ice.gear === gear && !ice.isShifting);
        store.setVehicleSpeed(-0.1);
        return store;
      };
      const store = build();
      store.step(0.1);
      const { ice } = store.getMutableState();
      expect(ice.velocityMps).toBe(0);
      expect([ice.gear, ice.isShifting]).toEqual([1, false]);
      expect(check(build, 0.1)).toEqual([]);
    });
  }

  it('a speed inside the integrator’s zero band (−5e-10 m/s) counts as rest: the onset is found, as from exactly 0', () => {
    const from = (v: number): SimulationStore => {
      const store = make({ throttle: 1 }, { vehicle: { massKg: 60 } });
      store.setVehicleSpeed(v);
      store.step(0.1);
      return store;
    };
    const [a, b] = [from(-5e-10).getMutableState().ice, from(0).getMutableState().ice];
    expect(b.isShifting).toBe(true);
    expect([a.isShifting, a.targetGear]).toEqual([true, b.targetGear]);
    expect(a.velocityMps).toBeCloseTo(b.velocityMps, 8);
    expect(a.shiftTimerS).toBeCloseTo(b.shiftTimerS, 8);
  });

  it('a crossing exactly at the end of a step belongs to the next step: until then the clutch slips and the books say so', () => {
    const build: Build = () => {
      const store = make({ throttle: 1 });
      store.setVehicleSpeed(speedAt(2_800, OVERALL[1]!) - 0.1);
      return store;
    };
    const glance = build();
    glance.step(GLANCE_S);
    const store = build();
    const start = store.getMutableState().ice.velocityMps;
    store.step((speedAt(2_800, OVERALL[1]!) - start) / glance.getMutableState().ice.accelerationMps2);
    const { ice } = store.getMutableState();
    const ledger = store.getEnergyLedger().ice;
    expect(ice.clutchState).toBe('slipping');
    const v = ice.velocityMps;
    const [external, coupled] = [ledger.externalWorkJ, ledger.couplingWorkJ];
    store.setVehicleSpeed(9); // moves a car whose engine has not joined yet…
    const slippingKg = 1_714.974121;
    expect(ledger.externalWorkJ - external).toBeCloseTo(0.5 * slippingKg * (81 - v * v), 3);
    store.step(1e-9); // …and the engine joins at the new speed
    expect(ledger.couplingWorkJ - coupled).toBeCloseTo(spinEnergyJ(ILLUSTRATIVE.engineKgM2, omegaAt(9, 13.3)), 3);
  });
});

describe('order at one instant (ADR 0013 §4.2)', () => {
  it('shift end before clutch: gear 2 is engaged, the input side joins, then the engine locks on the same call', () => {
    const v = 15.6;
    const store = duringFirstShift(v, 0.02);
    const before = store.getEnergyLedger().ice.couplingWorkJ;
    store.step(0.02);
    const { ice } = store.getMutableState();
    expect([ice.gear, ice.isShifting, ice.clutchState]).toEqual([2, false, 'open']);
    const omega = (ice.velocityMps / 0.32) * 8.4;
    const afterEnd = store.getEnergyLedger().ice.couplingWorkJ;
    expect(afterEnd - before).toBeCloseTo(spinEnergyJ(ILLUSTRATIVE.gearboxInputKgM2, omega), 6);
    store.step(0.001);
    expect(ice.clutchState).toBe('locked');
    expect(store.getEnergyLedger().ice.couplingWorkJ - afterEnd).toBeCloseTo(spinEnergyJ(ILLUSTRATIVE.engineKgM2, omega), 6);
  });

  // Onset (6,200 rpm) and the clutch target (at most 2,800 rpm) can never fall together. A release and a
  // downshift can: below 2,000 rpm the gearbox changes down on the very call that would leave the clutch slipping.
  it('release and downshift together: gear 1 turns the engine well above the target, so the clutch stays locked', () => {
    const throttle = 0.595; // target 1,990 rpm, just under the 2,000 rpm downshift
    const build: Build = () => {
      const store = make({ throttle: 1 }, { inertia: ILLUSTRATIVE, vehicle: { massKg: 6_000 } });
      const { ice } = store.getMutableState();
      runUntil(store, 0.02, () => ice.gear === 2 && ice.clutchState === 'locked');
      store.setControls({ throttle, gradePercent: 15 });
      store.setVehicleSpeed(speedAt(2_001, OVERALL[2]!));
      return store;
    };
    const store = build();
    store.step(0.1);
    const { ice } = store.getMutableState();
    expect(ice.forces.netN).toBeLessThan(0);
    expect([ice.gear, ice.clutchState]).toEqual([1, 'locked']);
    // One change, taken at 1,990 rpm in 2nd: both parts rise to 1st gear's speed at the same road speed.
    const v = speedAt(1_990, OVERALL[2]!);
    const both = ILLUSTRATIVE.engineKgM2 + ILLUSTRATIVE.gearboxInputKgM2;
    const c0 = build().getEnergyLedger().ice.couplingWorkJ;
    expect(store.getEnergyLedger().ice.couplingWorkJ - c0).toBeCloseTo(spinEnergyJ(both, omegaAt(v, 13.3)) - spinEnergyJ(both, radPerS(1_990)), 5);
  });
});

describe('T16: how many events one step can hold', () => {
  it('two: the shift ends, then the clutch locks, in one 0.1 s step', () => {
    const build: Build = () => duringFirstShift(speedAt(2_800, OVERALL[2]!) - 0.02, 0.05);
    expect(check(build, 0.1)).toEqual(['shift end', 'clutch']);
    const store = build();
    const c = store.getEnergyLedger().ice.couplingWorkJ;
    store.step(0.1);
    const { ice } = store.getMutableState();
    expect([ice.gear, ice.clutchState]).toEqual([2, 'locked']);
    // Engine at exactly 2,800 rpm; input side at the completion speed, just below it.
    const engine = spinEnergyJ(ILLUSTRATIVE.engineKgM2, radPerS(2_800));
    const input = store.getEnergyLedger().ice.couplingWorkJ - c - engine;
    expect(input).toBeGreaterThan(0.99 * spinEnergyJ(ILLUSTRATIVE.gearboxInputKgM2, radPerS(2_790)));
    expect(input).toBeLessThan(spinEnergyJ(ILLUSTRATIVE.gearboxInputKgM2, radPerS(2_800)));
  });

  it('three: shift end, lock-up and the next onset. It needs an absurdly light car (20 kg), a valid parameter', () => {
    const params: SimParamOverrides = { vehicle: { massKg: 20 }, inertia: { engineKgM2: 1e-4 } };
    const build: Build = () => duringFirstShift(speedAt(2_800, OVERALL[2]!) - 0.3, 0.02, params);
    expect(check(build, 0.1)).toEqual(['shift end', 'clutch', 'onset']);
    const store = build();
    store.step(0.1);
    const { ice } = store.getMutableState();
    expect([ice.gear, ice.targetGear, ice.isShifting]).toEqual([2, 3, true]);
  });

  it('a sweep over speeds, pedals, grades and modes: every step equals its split, and the default car never needs more than two', () => {
    const most = { light: 0, standard: 0 };
    let withEvents = 0;
    for (const car of ['light', 'standard'] as const) {
      const params: SimParamOverrides = car === 'light' ? { vehicle: { massKg: 20 }, inertia: { engineKgM2: 1e-4 } } : { inertia: ILLUSTRATIVE };
      for (const throttle of [0, 0.3, 1]) {
        for (const gradePercent of [0, 15]) {
          for (const v of [1, 2.02, 4.1, 7.0, 10.3, 11.1, 15.6, 24.7]) {
            for (const controls of [{}, { iceGearMode: 'locked-4th' as const }, { gearSelector: 'R' as const }]) {
              const sign = 'gearSelector' in controls ? -1 : 1;
              const build: Build = () => {
                const store = make({ throttle, gradePercent, ...controls }, params);
                store.setVehicleSpeed(sign * v);
                return store;
              };
              const n = check(build, 0.1).length;
              most[car] = Math.max(most[car], n);
              if (n > 0) withEvents += 1;
            }
          }
        }
      }
    }
    expect(withEvents).toBeGreaterThan(20);
    expect(most.standard).toBeLessThanOrEqual(2);
    expect(most.light).toBeLessThanOrEqual(3);
  });

  it('the default car, slowing from every gear near its slip target and downshift speed: at most two, and equal to the split', () => {
    for (const gear of [2, 3, 4]) {
      for (const throttle of [0, 0.5, 0.595, 0.7]) {
        for (const rpm of [800 + 2_000 * throttle, 2_000]) {
          const build: Build = () => {
            const store = make({ throttle: 1 });
            const { ice } = store.getMutableState();
            runUntil(store, 0.05, () => ice.gear === gear && !ice.isShifting && ice.clutchState === 'locked');
            store.setControls({ throttle, gradePercent: 15 });
            store.setVehicleSpeed(speedAt(rpm + 2, OVERALL[gear]!));
            return store;
          };
          expect(check(build, 0.1).length).toBeLessThanOrEqual(2);
        }
      }
    }
  });

  /**
   * Found by the independent review: with 100 g of gravity the car slows so hard
   * that it releases and downshifts in four gears inside one 0.1 s step. The cap
   * is then reached. It must stay harmless: finite, closed, and close to the answer.
   */
  it('the cap can be reached under absurd valid parameters (gravity 1,000 m/s²), and the ledger still closes', () => {
    const run = (dt: number): SimulationStore => {
      const store = make({ throttle: 0.5, iceGearMode: 'locked-4th' }, { vehicle: { gravityMps2: 1_000 }, inertia: ILLUSTRATIVE });
      store.setVehicleSpeed(15.2);
      store.step(1e-6);
      store.setControls({ iceGearMode: 'auto', gradePercent: 15 });
      for (let i = 0; i < Math.round(0.1 / dt); i += 1) store.step(dt);
      return store;
    };
    const [one, fine] = [run(0.1), run(1e-4)];
    const [a, b] = [one.getMutableState().ice, fine.getMutableState().ice];
    expect(b.gear).toBe(1);
    expect([a.gear, a.clutchState]).toEqual([b.gear, b.clutchState]);
    expect(Math.abs(a.velocityMps - b.velocityMps)).toBeLessThan(0.05 * 15.2);
    const { sum, magnitude } = worksJ(one.getEnergyLedger().ice);
    const kinetic = iceKineticJ(ILLUSTRATIVE, a.velocityMps, { ratio: OVERALL[a.gear]!, engine: a.clutchState === 'locked' && a.velocityMps > 0 });
    expect(Math.abs(kinetic - sum)).toBeLessThanOrEqual(1e-6 + 1e-12 * magnitude);
  });
});
