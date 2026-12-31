/**
 * P2 (#117, design §5): how the results approach their continuous-time values.
 * Error convention (R13.5a): error = Q_h − Q*. The scheme is explicit Euler, so
 * each quantity should be first order: halving h halves the successive
 * difference, R_k = (Q_k − Q_{k+1})/(Q_{k+1} − Q_{k+2}) → 2.
 */
import { describe, expect, it } from 'vitest';
import { createSimulationStore, type SimulationControls, type SimulationStore } from '../index';
import { C_RR, G_GRAVITY, HALF_RHO_CDA, ILLUSTRATIVE, MASS, OVERALL, R, autoCoastS, coastTimeS, evKineticJ, iceKineticJ, speedAt, runUntil, worksJ, describeState } from './inertiaOracle';

const V100 = 100 / 3.6;
/** What resists the EV while its motor drives (kg): car and wheels, and η of the rotor's reflected mass (B11, ADR 0015). */
const EFFECTIVE_KG = 1_689.0625 + 0.95 * 31.640625;
const RATIO = EFFECTIVE_KG / MASS;

function make(controls: Partial<SimulationControls>, inertia: Partial<typeof ILLUSTRATIVE> = ILLUSTRATIVE): SimulationStore {
  return createSimulationStore({ initialControls: controls, params: { inertia } });
}

/** Time (s) at which the car passes `target`, on the straight line of the sub-interval that crosses it. */
function passTime(store: SimulationStore, car: 'ice' | 'ev', target: number, dt: number): number {
  const st = store.getMutableState();
  const up = target > st[car].velocityMps;
  // bounded: throws after 400 s of simulated time
  for (;;) {
    const [t, v] = [st.timeS, st[car].velocityMps];
    store.step(dt);
    const now = st[car].velocityMps;
    if (up ? now >= target : now <= target) return t + ((target - v) / (now - v)) * dt;
    if (st.timeS > 400) throw new Error(`the ${car} never passed ${target} m/s (${describeState(store)})`);
  }
}

const ratios = (q: number[]): number[] => q.slice(2).map((_, k) => (q[k]! - q[k + 1]!) / (q[k + 1]! - q[k + 2]!));

describe('T2: EV 0–100 km/h scales with the effective inertia, (M + ηK)/m', () => {
  /** Independent model of (M + ηK)·v̇ = F(v), constants retyped: 400 Nm to 4,500 rpm, then constant power. */
  function launchS(kg: number): number {
    const base = speedAt(4_500, 9);
    const accel = (v: number): number => {
      const motor = v <= base ? 400 : (400 * base) / v;
      return ((motor * 9 * 0.95) / R - HALF_RHO_CDA * v * v - C_RR * MASS * G_GRAVITY) / kg;
    };
    const dv = V100 / 20_000; // Simpson on dt = dv/a(v): the target is then hit exactly
    let t = 0;
    for (let i = 0; i < 20_000; i += 1) {
      const v = i * dv;
      t += (dv / 6) * (1 / accel(v) + 4 / accel(v + dv / 2) + 1 / accel(v + dv));
    }
    return t;
  }

  it('continuous time: the ratio is exactly (M + ηK)/m (independent model)', () => {
    expect(launchS(MASS * RATIO) / launchS(MASS)).toBeCloseTo(RATIO, 12);
  });

  it('the store tends to the independent model, with and without inertia', () => {
    for (const [inertia, kg] of [[ILLUSTRATIVE, MASS * RATIO], [{}, MASS]] as const) {
      const [a, b] = [960, 1_920].map((hz) => passTime(make({ throttle: 1 }, inertia), 'ev', V100, 1 / hz)) as [number, number];
      expect(Math.abs(2 * b - a - launchS(kg))).toBeLessThan(2e-6); // s, Richardson estimate
    }
  });

  it('finite steps: the store’s ratio misses (M + ηK)/m by a first-order error, 3.9e-5 at 60 Hz', () => {
    const rel = [60, 120, 240, 480, 960, 1_920, 3_840, 7_680].map((hz) => {
      const on = passTime(make({ throttle: 1 }), 'ev', V100, 1 / hz);
      const off = passTime(make({ throttle: 1 }, {}), 'ev', V100, 1 / hz);
      return (on / off - RATIO) / RATIO;
    });
    expect(rel[0]).toBeGreaterThan(3e-5);
    expect(rel[0]).toBeLessThan(1e-4);
    for (let k = 1; k + 1 < rel.length; k += 1) {
      const halving = rel[k]! / rel[k + 1]!;
      expect(halving, `halving ${k}`).toBeGreaterThan(1.8);
      expect(halving, `halving ${k}`).toBeLessThan(2.2);
    }
    expect(Math.abs(2 * rel[7]! - rel[6]!)).toBeLessThan(1e-7);
  }, 30_000);
});

describe('T17: the ICE converges at first order through lock-up, shifts and release', () => {
  const HZ = [30, 60, 120, 240, 480, 960];

  it('0–100 km/h: every ratio in [1.8, 2.2], and rates that do not divide the shift sit on the same error line', () => {
    const q = HZ.map((hz) => passTime(make({ throttle: 1 }), 'ice', V100, 1 / hz));
    for (const r of ratios(q)) {
      expect(r).toBeGreaterThan(1.8);
      expect(r).toBeLessThan(2.2);
    }
    const star = 2 * q[5]! - q[4]!;
    const slope = HZ.map((hz, k) => (q[k]! - star) * hz); // error × rate: constant for first order (−0.254)
    for (const hz of [45, 75, 105]) {
      const error = passTime(make({ throttle: 1 }), 'ice', V100, 1 / hz) - star;
      expect(error * hz).toBeGreaterThan(Math.min(...slope) - 0.003);
      expect(error * hz).toBeLessThan(Math.max(...slope) + 0.003);
    }
  }, 30_000);

  it('400 m time and trap speed: every ratio in [1.8, 2.2]', () => {
    const runs = HZ.map((hz) => {
      const store = make({ throttle: 1 });
      const { ice } = store.getMutableState();
      runUntil(store, 1 / hz, () => ice.quarterMile !== null);
      return ice.quarterMile;
    });
    for (const r of [...ratios(runs.map((x) => x!.timeS)), ...ratios(runs.map((x) => x!.trapSpeedMps))]) {
      expect(r).toBeGreaterThan(1.8);
      expect(r).toBeLessThan(2.2);
    }
  }, 30_000);

  it('T5 release time: every ratio in [1.8, 2.2]', () => {
    const target = speedAt(1_400, OVERALL[4]!);
    const releaseTime = (hz: number): number => {
      const build = (): SimulationStore => {
        const store = make({ throttle: 0.3, gradePercent: 10, iceGearMode: 'locked-4th' });
        store.setVehicleSpeed(11);
        return store;
      };
      const first = build();
      let steps = 0;
      // bounded: throws after 60 s of simulated time
      while (first.getMutableState().ice.velocityMps > target) {
        first.step(1 / hz);
        steps += 1;
        if (steps > 60 * hz) throw new Error(`the ICE never slowed to ${target} m/s (${describeState(first)})`);
      }
      // The release splits its step, so v(t) bends there: use the acceleration of the part before it.
      const before = build();
      for (let i = 0; i < steps - 1; i += 1) before.step(1 / hz);
      const v = before.getMutableState().ice.velocityMps;
      before.step(1e-12);
      return (steps - 1) / hz + (target - v) / before.getMutableState().ice.accelerationMps2;
    };
    for (const r of ratios(HZ.map(releaseTime))) {
      expect(r).toBeGreaterThan(1.8);
      expect(r).toBeLessThan(2.2);
    }
  });
});

describe('T17: the ledger closes at every step rate, 30 to 7,680 Hz and 45, 75, 105 Hz', () => {
  it('launch through lock-up and three upshifts, 10 s, both cars', () => {
    for (const hz of [30, 45, 60, 75, 105, 120, 240, 480, 960, 1_920, 3_840, 7_680]) {
      const store = make({ throttle: 1 });
      for (let i = 0; i < 10 * hz; i += 1) store.step(1 / hz);
      const { ice, ev } = store.getMutableState();
      const ledgers = store.getEnergyLedger();
      const parts = { ratio: ice.isShifting ? 0 : OVERALL[ice.gear]!, engine: ice.clutchState === 'locked' };
      for (const [kinetic, ledger] of [[iceKineticJ(ILLUSTRATIVE, ice.velocityMps, parts), ledgers.ice], [evKineticJ(ILLUSTRATIVE, ev.velocityMps), ledgers.ev]] as const) {
        const { sum, magnitude } = worksJ(ledger);
        expect(Math.abs(kinetic - sum), `${hz} Hz`).toBeLessThanOrEqual(1e-6 + 1e-12 * magnitude);
      }
    }
  }, 30_000);
});

describe('D5-10: the automatic downshift is noticed at a step start, up to one step late', () => {
  /** A coast through the 2→1 downshift, 16 → 5 m/s. */
  const coast = (hz: number, inertia: Partial<typeof ILLUSTRATIVE>): number => {
    const store = make({ throttle: 0 }, inertia);
    store.setVehicleSpeed(16);
    return passTime(store, 'ice', 5, 1 / hz);
  };
  const HZ = Array.from({ length: 17 }, (_, k) => 60 * 2 ** (k / 4)); // 60 … 960 Hz

  it('without engine inertia the delay costs nothing: ratios are 2', () => {
    for (const r of ratios([60, 120, 240, 480].map((hz) => coast(hz, { wheelsKgM2: 4 })))) expect(Math.abs(r - 2)).toBeLessThan(0.05);
  }, 30_000);

  it('the analytical reference: owner’s value for 30 → 5 m/s, and the exact solution agrees with a direct quadrature of dt = m_eq·dv/F', () => {
    expect(autoCoastS(ILLUSTRATIVE, 30, 5, 1)).toBeCloseTo(148.717308453, 8); // lossless: derived separately by the owner, 2026-12-22
    expect(autoCoastS(ILLUSTRATIVE, 30, 5)).toBeCloseTo(147.365440068, 8); // B11: the same, worked in a separate Python program
    const [a, b, n] = [5, 16, 2_000];
    const f = (v: number): number => 2_060.462402 / (HALF_RHO_CDA * v * v + C_RR * MASS * G_GRAVITY);
    let sum = f(a) + f(b);
    for (let i = 1; i < n; i += 1) sum += (i % 2 ? 4 : 2) * f(a + ((b - a) * i) / n);
    expect(coastTimeS(2_060.462402, b, a)).toBeCloseTo((sum * (b - a)) / (3 * n), 9);
  });

  /**
   * With engine inertia, the delay decides how long the heavier 1st-gear mass acts,
   * and it depends on where the crossing falls in its step. Halving the step then
   * gives erratic ratios (1.3–3.1 on the 30 → 5 m/s coast) although the error stays
   * proportional to h. So the primary oracle is the exact solution (autoCoastS),
   * error = Q_h − Q_exact, and the order is fitted over many rates. The owner
   * accepted the delay on 2026-12-22 (D5-10): order ≥ 0.9 against the exact solution.
   */
  it('against the exact solution: order 1 ± 0.1, always early, error below 0.35·h; the fitted limit agrees', () => {
    const h = HZ.map((hz) => 1 / hz);
    const q = HZ.map((hz) => coast(hz, ILLUSTRATIVE));
    const fit = (x: number[], y: number[]): { slope: number; intercept: number } => {
      const mx = x.reduce((a, b) => a + b) / x.length;
      const my = y.reduce((a, b) => a + b) / y.length;
      const slope = x.reduce((s, xi, i) => s + (xi - mx) * (y[i]! - my), 0) / x.reduce((s, xi) => s + (xi - mx) ** 2, 0);
      return { slope, intercept: my - slope * mx };
    };
    const orderAgainst = (star: number): number => fit(h.map(Math.log), q.map((x) => Math.log(Math.abs(x - star)))).slope;
    const exact = autoCoastS(ILLUSTRATIVE, 16, 5);
    expect(Math.abs(orderAgainst(exact) - 1)).toBeLessThan(0.1);
    q.forEach((x, i) => {
      expect(x - exact, `${HZ[i]} Hz`).toBeLessThan(0);
      expect(Math.abs(x - exact) / h[i]!, `${HZ[i]} Hz`).toBeLessThan(0.35);
    });
    // A delay δ ≤ h gives the new gear's inertia too late: −δ·(m₁/m₂ − 1), at most 0.108·h with M + ηK. It is all that varies.
    const scaled = q.map((x, i) => (x - exact) / h[i]!);
    expect(Math.max(...scaled) - Math.min(...scaled)).toBeLessThan(2_015.894414 / 1_819.433125 - 1 + 0.003);
    // Secondary: the limit estimated from the same runs.
    const star = fit(h, q).intercept;
    expect(Math.abs(orderAgainst(star) - 1)).toBeLessThan(0.1);
    expect(Math.abs(star - exact)).toBeLessThan(1e-3);
  }, 30_000);
});
