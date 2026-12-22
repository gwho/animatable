/**
 * P1 (#68): SimParams, vehicle parameters injected at store creation (ADR 0007).
 *
 * Categories (owner's Q6 TDD list): backward compatibility (bit-identical
 * default, step by step), analytic reference cases, invalid inputs, runtime
 * immutability, isolation between stores, determinism, an external
 * sensitivity reference (R2) and timestep convergence.
 */
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PARAMS,
  FIXED_DT,
  VEHICLE_PARAMS,
  computeLongitudinalForces,
  createSimulationStore,
  resolveSimParams,
  type SimParamOverrides,
} from '../index';
import { traceFingerprint } from './defaultTrace';

/**
 * Characterisation: the fingerprint of TRACE_SCENARIOS for the default store.
 * A change to it means the default simulation is no longer bit-identical, or
 * SimulationState gained a field; the PR that moves it must say which, with the
 * evidence contract R20.5 lists. History (newest first):
 *   4dec5206… B10 (#80) merged after B8 (#78), both on top of B9. Against
 *             d9885c91… (master with B8) only B10's three leaves move:
 *             ice.engineRpm and ice.inputShaftRpm (810 steps each, max 111.5 rpm)
 *             and ice.crankAngleRad (1,680 steps), in the B2 scenario only; every
 *             other leaf is bit-identical over all 6,242 recorded steps. First
 *             divergence: B2 scenario, step 300, ice.engineRpm 4561.209 → 4552.299
 *             rpm, the same as B10 alone. The B9 EV and locked-4th pins stay at
 *             B8's values. B8 and B10 touch disjoint leaves, so they commute.
 *   d6b30e99… B10 (#80), on top of B9: the Neutral free-rev uses the exact lag
 *             factor 1 − e^(−dt/τ). Only the B2 scenario moves, and in it only
 *             ice.engineRpm, ice.inputShaftRpm (810 steps each, max 111.5 rpm) and
 *             ice.crankAngleRad (1,680 steps); every other leaf is bit-identical
 *             over all 6,242 recorded steps. First divergence: B2 scenario, step
 *             300, ice.engineRpm 4561.209 → 4552.299 rpm. The B9 EV and
 *             locked-4th pins are unchanged. (B10 alone, on 229b6cb, had pinned 282a42c7….)
 *   d9885c91… B8 (#78), on top of B9: wheel, rotor, electrical and phase angles
 *             roll with distance (Δθ = Δx / r). Exactly 7 leaves change
 *             (ice/ev.wheelAngleRad, ev.rotorAngleRad, ev.electricalAngleRad,
 *             ev.phaseAnglesRad[0..2]); every other leaf is bit-identical over all
 *             6,242 recorded steps. First divergence: launch, step 0,
 *             ice.wheelAngleRad 0.005926941 → 0.002963470 rad (v₁·dt → Δx).
 *             (B8 alone, on 229b6cb, had pinned 6c02697b….)
 *   609f6da5… B9 (#82): upshifts start at the 6,200 rpm crossing and last exactly
 *             0.3 s (the store splits the ICE step at both events). Only ICE leaves
 *             change, in the four scenarios with an upshift (including the coast's
 *             start-of-step shift chain); every EV leaf and the locked-4th scenario
 *             are bit-identical over all 6,242 recorded steps. First divergence:
 *             launch scenario, step 134, ice.velocityMps 15.672232 → 15.619858 m/s.
 *   ceb49128… pinned at 9506a8c, before P1 (P1 #69 proved it unchanged).
 */
const FINGERPRINT_DEFAULT = '4dec5206cac01b8c3c839fb6da8da408e4406941ab0a164a0a310b41c7a36390';

const ALL_DEFAULTS_SPELLED_OUT: SimParamOverrides = {
  vehicle: {
    massKg: 1_650,
    dragCoefficient: 0.28,
    frontalAreaM2: 2.3,
    rollingResistanceCoefficient: 0.012,
    airDensityKgM3: 1.225,
    gravityMps2: 9.81,
  },
};

/** EV 0–100 km/h time, interpolated inside the crossing step (as baselines.test.ts does). */
function evZeroTo100(params?: SimParamOverrides, dt = FIXED_DT): number {
  const target = 100 / 3.6;
  const store = createSimulationStore({ initialControls: { throttle: 1 }, ...(params ? { params } : {}) });
  const { ev } = store.getMutableState();
  let prev = 0;
  for (let i = 0; i < 30 / dt; i += 1) {
    const t0 = store.getMutableState().timeS;
    store.step(dt);
    if (ev.velocityMps >= target) return t0 + ((target - prev) / (ev.velocityMps - prev)) * dt;
    prev = ev.velocityMps;
  }
  return Number.NaN;
}

function iceZeroTo100(params?: SimParamOverrides): number {
  const target = 100 / 3.6;
  const store = createSimulationStore({ initialControls: { throttle: 1 }, ...(params ? { params } : {}) });
  const { ice } = store.getMutableState();
  let prev = 0;
  for (let i = 0; i < 30 * 60; i += 1) {
    const t0 = store.getMutableState().timeS;
    store.step(FIXED_DT);
    if (ice.velocityMps >= target) return t0 + ((target - prev) / (ice.velocityMps - prev)) * FIXED_DT;
    prev = ice.velocityMps;
  }
  return Number.NaN;
}

describe('P1 backward compatibility: the default is bit-identical, step by step', () => {
  it('characterisation: no params reproduces the pinned default fingerprint of every state leaf after every step', () => {
    expect(traceFingerprint(() => createSimulationStore())).toBe(FINGERPRINT_DEFAULT);
  });

  it('params: {} and every default spelled out give the same fingerprint', () => {
    expect(traceFingerprint(() => createSimulationStore({ params: {} }))).toBe(FINGERPRINT_DEFAULT);
    expect(traceFingerprint(() => createSimulationStore({ params: { vehicle: {} } }))).toBe(FINGERPRINT_DEFAULT);
    expect(traceFingerprint(() => createSimulationStore({ params: ALL_DEFAULTS_SPELLED_OUT }))).toBe(FINGERPRINT_DEFAULT);
  });

  it('without params the store holds DEFAULT_PARAMS, whose vehicle group is VEHICLE_PARAMS itself', () => {
    const store = createSimulationStore();
    expect(store.getParams()).toBe(DEFAULT_PARAMS);
    expect(DEFAULT_PARAMS.vehicle).toBe(VEHICLE_PARAMS);
    expect(resolveSimParams()).toBe(DEFAULT_PARAMS);
    expect(resolveSimParams({})).toBe(DEFAULT_PARAMS);
  });
});

describe('P1 analytic reference cases', () => {
  it('aero force at 30 m/s: ½·1.225·0.28·2.3·30² = 355.005 N; with C_d = 0.35, 443.756 N (ratio 1.25)', () => {
    const base = computeLongitudinalForces(0, 30, 0, DEFAULT_PARAMS.vehicle).aeroN;
    const p = resolveSimParams({ vehicle: { dragCoefficient: 0.35 } });
    const high = computeLongitudinalForces(0, 30, 0, p.vehicle).aeroN;
    expect(base).toBeCloseTo(-355.005, 9);
    expect(high).toBeCloseTo(-443.75625, 9);
    expect(high / base).toBeCloseTo(1.25, 12);
  });

  it('the store uses its params: at rest on a 10 % grade a = −g(sin θ − C_rr cos θ) for any mass', () => {
    // Mass cancels: every force on the grade is proportional to m. Hand value −0.858996 m/s² (T0 oracle).
    for (const massKg of [1_650, 2_000]) {
      const store = createSimulationStore({ initialControls: { throttle: 0, gradePercent: 10 }, params: { vehicle: { massKg } } });
      store.step(FIXED_DT);
      expect(store.getMutableState().ev.accelerationMps2).toBeCloseTo(-0.858996, 5);
    }
  });

  it('the store uses its params: a heavier car is slower 0–100 km/h; the force model sees the new mass', () => {
    const heavy = createSimulationStore({ initialControls: { throttle: 1 }, params: { vehicle: { massKg: 2_000 } } });
    heavy.step(FIXED_DT);
    // First EV step from rest: (10,687.5 − C_rr·m·g)/m with m = 2,000 kg.
    expect(heavy.getMutableState().ev.accelerationMps2).toBeCloseTo((10_687.5 - 0.012 * 2_000 * 9.81) / 2_000, 12);
    expect(evZeroTo100({ vehicle: { massKg: 2_000 } })).toBeGreaterThan(evZeroTo100());
  });
});

describe('P1 external reference: R2 elasticities of 0–100 km/h to mass', () => {
  // R2 §3 (docs/research/R2-vehicle-parameter-provenance.md): E(t100, m) = 1.023 (EV), 0.955 (ICE),
  // both by central difference at ±1 %.
  const elasticity = (run: (p?: SimParamOverrides) => number, h: number): number => {
    const up = run({ vehicle: { massKg: 1_650 * (1 + h) } });
    const down = run({ vehicle: { massKg: 1_650 * (1 - h) } });
    return (up - down) / (2 * h * run());
  };

  it('EV: E = 1.023 ± 0.002 at ±1 %, ±5 % and ±10 % (smooth: no discrete events before 100 km/h)', () => {
    // Measured 1.0232, 1.0231, 1.0231. Tolerance: R2 quotes 3 decimals; the curvature term moves E by < 2e-4 up to ±10 %.
    for (const h of [0.01, 0.05, 0.1]) expect(Math.abs(elasticity(evZeroTo100, h) - 1.023)).toBeLessThanOrEqual(0.002);
  });

  it('ICE: E = 0.921 ± 0.002 at every perturbation size, now that shifts happen at their exact times (B9)', () => {
    // Measured 0.9209 at ±0.5 %, ±1 %, ±2 %, ±5 % and ±10 % (B9, #82). Before B9 the upshift started at
    // the next step boundary and E jumped with the perturbation size: 0.8654, 0.9545 (R2's 0.955),
    // 0.9100, 0.9189, 0.9207, so this test only checked [0.85, 0.97]. R2's 0.955 was that artefact.
    // Tolerance as for the EV: 3 decimals, curvature < 2e-4 up to ±10 %.
    for (const h of [0.005, 0.01, 0.02, 0.05, 0.1]) {
      expect(Math.abs(elasticity(iceZeroTo100, h) - 0.921)).toBeLessThanOrEqual(0.002);
    }
  });
});

describe('P1 invalid parameters fail fast with the field name', () => {
  const bad: [string, SimParamOverrides, RegExp][] = [
    ['NaN mass', { vehicle: { massKg: Number.NaN } }, /vehicle\.massKg/],
    ['infinite drag', { vehicle: { dragCoefficient: Number.POSITIVE_INFINITY } }, /vehicle\.dragCoefficient/],
    ['zero mass', { vehicle: { massKg: 0 } }, /vehicle\.massKg.*> 0/],
    ['negative mass', { vehicle: { massKg: -1 } }, /vehicle\.massKg/],
    ['zero frontal area', { vehicle: { frontalAreaM2: 0 } }, /vehicle\.frontalAreaM2/],
    ['zero gravity', { vehicle: { gravityMps2: 0 } }, /vehicle\.gravityMps2/],
    ['negative C_d', { vehicle: { dragCoefficient: -0.1 } }, /vehicle\.dragCoefficient.*≥ 0/],
    ['negative C_rr', { vehicle: { rollingResistanceCoefficient: -0.01 } }, /vehicle\.rollingResistanceCoefficient/],
    ['negative air density', { vehicle: { airDensityKgM3: -1 } }, /vehicle\.airDensityKgM3/],
    ['a string', { vehicle: { massKg: '1650' as unknown as number } }, /vehicle\.massKg/],
    ['wheel radius (fixed, ADR 0007)', { vehicle: { wheelRadiusM: 0.33 } as never }, /vehicle\.wheelRadiusM.*not overridable/],
    ['unknown vehicle key', { vehicle: { mass: 1_650 } as never }, /vehicle\.mass\b.*unknown/],
    ['unknown group', { battery: {} } as never, /battery.*unknown/],
    ['inherited key "constructor"', { vehicle: { constructor: 5 } } as never, /vehicle\.constructor.*unknown/],
    ['inherited key "toString"', JSON.parse('{"vehicle":{"toString":1}}') as never, /vehicle\.toString.*unknown/],
    ['a null group', { vehicle: null } as never, /vehicle must be a plain object/],
    ['a number as the group', { vehicle: 5 } as never, /vehicle must be a plain object/],
    ['an array as params', [] as never, /params must be a plain object/],
    ['an overflowing mass (m·g = ∞)', { vehicle: { massKg: 1e308 } }, /vehicle\.massKg must be ≤ 1000000/],
    ['a subnormal mass (F/m = ∞)', { vehicle: { massKg: 1e-320 } }, /vehicle\.massKg must be ≥ 0\.000001/],
    // Independent review (R13.5) found these were ignored rather than rejected:
    ['an inherited value', { vehicle: Object.create({ massKg: -1 }) as never }, /vehicle must be a plain object/],
    ['a class instance with a getter', { vehicle: new (class { get massKg() { return -1; } })() as never }, /vehicle must be a plain object/],
    ['a Map', { vehicle: new Map([['massKg', -1]]) as never }, /vehicle must be a plain object/],
    ['a Date as params', new Date() as never, /params must be a plain object/],
    ['a non-enumerable key', { vehicle: Object.defineProperty({}, 'massKg', { value: -1, enumerable: false }) as never }, /vehicle\.massKg is not enumerable/],
    ['a symbol key', { vehicle: { massKg: 1_800, [Symbol('x')]: -1 } as never }, /vehicle has a symbol key/],
  ];

  for (const [label, params, message] of bad) {
    it(`${label} → RangeError at store creation`, () => {
      expect(() => createSimulationStore({ params })).toThrow(RangeError);
      expect(() => createSimulationStore({ params })).toThrow(message);
    });
  }

  it('zero drag, zero rolling resistance and zero air density are valid (a vacuum, a frictionless road)', () => {
    expect(() =>
      createSimulationStore({ params: { vehicle: { dragCoefficient: 0, rollingResistanceCoefficient: 0, airDensityKgM3: 0 } } }),
    ).not.toThrow();
  });
});

describe('P1 runtime immutability', () => {
  it('DEFAULT_PARAMS and resolved params are deeply frozen; writes throw in strict mode', () => {
    const resolved = resolveSimParams({ vehicle: { massKg: 1_800 } });
    for (const p of [DEFAULT_PARAMS, resolved]) {
      expect(Object.isFrozen(p)).toBe(true);
      expect(Object.isFrozen(p.vehicle)).toBe(true);
      expect(() => {
        (p.vehicle as { massKg: number }).massKg = 1;
      }).toThrow(TypeError);
      expect(() => {
        (p as { vehicle: unknown }).vehicle = {};
      }).toThrow(TypeError);
    }
  });

  it('changing the caller’s override object after creation changes nothing', () => {
    const overrides = { vehicle: { massKg: 1_800 } };
    const store = createSimulationStore({ params: overrides });
    overrides.vehicle.massKg = 1;
    expect(store.getParams().vehicle.massKg).toBe(1_800);
  });

  it('reset keeps the params (like the selected gear)', () => {
    const store = createSimulationStore({ params: { vehicle: { massKg: 1_800 } } });
    const before = store.getParams();
    store.step();
    store.reset();
    expect(store.getParams()).toBe(before);
    expect(store.getParams().vehicle.massKg).toBe(1_800);
  });
});

describe('P1 isolation and determinism', () => {
  it('two stores with different masses, stepped alternately, match two stores stepped alone', () => {
    const run = (massKg: number, interleaveWith?: number): number => {
      const a = createSimulationStore({ initialControls: { throttle: 1 }, params: { vehicle: { massKg } } });
      const b = interleaveWith === undefined ? null : createSimulationStore({ initialControls: { throttle: 1 }, params: { vehicle: { massKg: interleaveWith } } });
      for (let i = 0; i < 600; i += 1) {
        a.step();
        b?.step();
      }
      return a.getMutableState().ev.distanceM;
    };
    expect(Object.is(run(1_650, 2_200), run(1_650))).toBe(true);
    expect(Object.is(run(2_200, 1_650), run(2_200))).toBe(true);
    expect(run(2_200)).toBeLessThan(run(1_650));
  });

  it('the same overrides give a bit-identical trace', () => {
    const params: SimParamOverrides = { vehicle: { massKg: 1_900, dragCoefficient: 0.31 } };
    expect(traceFingerprint(() => createSimulationStore({ params }))).toBe(traceFingerprint(() => createSimulationStore({ params })));
    expect(traceFingerprint(() => createSimulationStore({ params }))).not.toBe(FINGERPRINT_DEFAULT);
  });
});

describe('P1 timestep: a non-default mass still converges at first order', () => {
  it('EV 0–100 km/h with m = 2,000 kg: successive differences halve (ratio 2 ± 0.1)', () => {
    const params: SimParamOverrides = { vehicle: { massKg: 2_000 } };
    const t = [1, 2, 4].map((k) => evZeroTo100(params, FIXED_DT / k));
    const ratio = (t[1]! - t[0]!) / (t[2]! - t[1]!);
    expect(Math.abs(ratio - 2)).toBeLessThanOrEqual(0.1);
  });
});

describe('P2 inertia group: opt-in, validated, frozen (#117, ADR 0013 §2)', () => {
  const KEYS = ['wheelsKgM2', 'gearboxInputKgM2', 'engineKgM2', 'evRotorKgM2'] as const;

  it('every inertia is 0 by default, and the group is frozen', () => {
    expect(DEFAULT_PARAMS.inertia).toEqual({ wheelsKgM2: 0, gearboxInputKgM2: 0, engineKgM2: 0, evRotorKgM2: 0 });
    expect(Object.isFrozen(DEFAULT_PARAMS.inertia)).toBe(true);
    expect(createSimulationStore().getParams().inertia).toBe(DEFAULT_PARAMS.inertia);
  });

  it('each inertia is configurable on its own; the others and the vehicle group keep their defaults', () => {
    for (const key of KEYS) {
      const store = createSimulationStore({ params: { inertia: { [key]: 0.25 } } });
      expect(store.getParams().inertia).toEqual({ ...DEFAULT_PARAMS.inertia, [key]: 0.25 });
      expect(store.getParams().vehicle).toEqual(VEHICLE_PARAMS);
      expect(Object.isFrozen(store.getParams().inertia)).toBe(true);
    }
  });

  it('a vehicle override and an inertia override combine; an empty inertia group is the default object', () => {
    const both = resolveSimParams({ vehicle: { massKg: 1_800 }, inertia: { wheelsKgM2: 4 } });
    expect([both.vehicle.massKg, both.inertia.wheelsKgM2]).toEqual([1_800, 4]);
    expect(resolveSimParams({ inertia: {} })).toBe(DEFAULT_PARAMS);
  });

  for (const key of KEYS) {
    for (const [label, value, message] of [
      ['negative', -0.001, '≥ 0'],
      ['NaN', Number.NaN, 'finite'],
      ['infinite', Number.POSITIVE_INFINITY, 'finite'],
      ['too large', 1e7, '≤ 1000000'],
      ['a string', '0.2', 'finite'],
    ] as const) {
      it(`${key}: ${label} → RangeError naming inertia.${key}`, () => {
        const params = { inertia: { [key]: value } } as unknown as SimParamOverrides;
        expect(() => createSimulationStore({ params })).toThrow(RangeError);
        expect(() => createSimulationStore({ params })).toThrow(`inertia.${key}`);
        expect(() => createSimulationStore({ params })).toThrow(message);
      });
    }
  }

  it('an unknown key, a class instance or null as the group is refused', () => {
    expect(() => resolveSimParams({ inertia: { flywheelKgM2: 1 } } as never)).toThrow(/inertia\.flywheelKgM2 is an unknown inertia parameter/);
    expect(() => resolveSimParams({ inertia: new Map() } as never)).toThrow(/inertia must be a plain object/);
    expect(() => resolveSimParams({ inertia: null } as never)).toThrow(/inertia must be a plain object/);
  });

  it('zeros spelled out give the default trajectory', () => {
    const run = (params?: SimParamOverrides): string => {
      const store = createSimulationStore({ initialControls: { throttle: 1 }, ...(params ? { params } : {}) });
      for (let i = 0; i < 600; i += 1) store.step();
      return JSON.stringify([store.getMutableState(), store.getEnergyLedger()]);
    };
    expect(run({ inertia: { wheelsKgM2: 0, gearboxInputKgM2: 0, engineKgM2: 0, evRotorKgM2: 0 } })).toBe(run());
  });
});
