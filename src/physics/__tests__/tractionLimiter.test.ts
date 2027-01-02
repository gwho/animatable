/**
 * P3 (#141, ADR 0014): the limiter as a pure function, against an oracle that shares no
 * formula with it. The oracle finds the largest allowed torque by bisection on the tyre
 * force, and finds the direction of the gear loss by trying both and keeping the one that
 * agrees with itself.
 */
import { describe, expect, it } from 'vitest';
import { resolveSimParams } from '../index';
import { createTractionAnswer, createTractionLimiter } from '../traction';
import { MASS, R } from './inertiaOracle';
import { ROLLING, W, drag, neighbour } from './tractionSetup';

interface Case {
  car: 'ice' | 'ev';
  friction: number;
  share: number;
  wheelsKg: number;
  /** Parts in front of the gears (kg at the tyre). */
  gearedKg: number;
  direction: 1 | -1;
  v: number;
  grade: number;
}

/** Repeatable random numbers in [0, 1). */
function random(seed: number): () => number {
  let state = seed;
  return () => (state = (state * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648;
}

function randomCase(u: () => number, i: number): Case {
  const direction = i % 2 ? 1 : -1;
  const moving = direction * (u() * 50 - 20);
  return {
    car: i % 5 ? 'ice' : 'ev',
    friction: 0.001 + u() ** 3 * 1.2,
    share: 0.3 + u() * 0.6,
    wheelsKg: i % 3 ? u() * 60 : 0,
    gearedKg: [0, u() * 400, u() * 40][i % 3]!,
    direction,
    v: i % 4 === 0 || Math.abs(moving) < 0.01 ? 0 : moving,
    grade: u() * 15,
  };
}

/** What the limiter under test lets through (N before the gear loss, positive in the selected direction). */
function ask(c: Case, requestedNm: number) {
  const traction = { enabled: true, frictionCoefficient: c.friction, iceDrivenAxleShare: c.share, evDrivenAxleShare: c.share } as const;
  const limiter = createTractionLimiter(resolveSimParams({ traction, inertia: { wheelsKgM2: c.wheelsKg * R * R } }), c.car)!;
  const answer = createTractionAnswer();
  const deliveredNm = c.direction * limiter.limit(c.direction * requestedNm, c.v, c.grade, c.gearedKg, answer);
  return { deliveredNm, isLimited: answer.isLimited };
}

/** Tyre force (N) in the selected direction when the machine makes `machineN` before the gears. */
function roadForceN(c: Case, machineN: number): number {
  const eta = c.car === 'ev' ? 0.95 : 0.88;
  const angle = Math.atan(c.grade / 100);
  const roll = ROLLING * Math.cos(angle);
  const slope = -c.direction * W * Math.sin(angle);
  const outside = MASS + c.wheelsKg;
  const moving = (motion: number, otherN: number): { tyreN: number; a: number } => {
    for (const e of [eta, 1 / eta]) {
      const a = (e * machineN + otherN) / (outside + e * c.gearedKg);
      const throughGears = (machineN - c.gearedKg * a) * motion;
      const slack = 1e-9 * (1 + machineN);
      if (e === eta ? throughGears >= -slack : throughGears <= slack) return { tyreN: e * (machineN - c.gearedKg * a) - (c.wheelsKg / 2) * a, a };
    }
    throw new Error('no direction of the gear loss agrees with itself');
  };
  if (c.v !== 0) {
    const motion = Math.sign(c.direction * c.v);
    return moving(motion, -c.direction * drag(c.v) - motion * roll + slope).tyreN;
  }
  // At rest the gears can hold any force from η·machineN to machineN/η. If one of them balances the slope within rolling resistance, the car stays.
  const need = -slope;
  const least = eta * machineN;
  const most = machineN / eta;
  if (most >= need - roll && least <= need + roll) return Math.min(most, Math.max(least, need - roll));
  const motion = least > need + roll ? 1 : -1;
  const { tyreN, a } = moving(motion, slope - motion * roll);
  return a * motion > 0 ? tyreN : need - roll;
}

function largestAllowedN(c: Case): number {
  const gripN = c.friction * c.share * W * Math.cos(Math.atan(c.grade / 100));
  if (roadForceN(c, 0) >= gripN) return 0;
  let low = 0;
  let high = 60_000;
  for (let i = 0; i < 60; i++) {
    const middle = (low + high) / 2;
    if (roadForceN(c, middle) <= gripN) low = middle;
    else high = middle;
  }
  return low;
}

describe('limiter against the bisection oracle', () => {
  it('finds the same torque in 40,000 random states, at rest and moving, with and against the motion', () => {
    const u = random(11);
    const seen = { rest: 0, along: 0, against: 0, nothingLeft: 0 };
    let worst = 0;
    for (let i = 0; i < 40_000; i++) {
      const c = randomCase(u, i);
      const expectedN = largestAllowedN(c);
      const gotN = ask(c, 1e9).deliveredNm / R / (c.car === 'ev' ? 0.95 : 0.88);
      worst = Math.max(worst, Math.abs(gotN - expectedN) / (1 + 1e-3 * expectedN));
      seen[c.v === 0 ? 'rest' : c.direction * c.v > 0 ? 'along' : 'against'] += 1;
      if (expectedN === 0) seen.nothingLeft += 1;
    }
    expect(worst).toBeLessThan(1e-3); // N
    for (const count of Object.values(seen)) expect(count).toBeGreaterThan(100);
  });
});

describe('the limit as a boundary between neighbouring numbers', () => {
  it('just below: untouched; exactly at: limited but untouched; just above: cut to it. 20,000 random states', () => {
    const u = random(7);
    let tried = 0;
    for (let i = 0; i < 20_000; i++) {
      const c = randomCase(u, i);
      const ceiling = ask(c, 1e9).deliveredNm;
      if (ceiling <= 1) continue;
      tried += 1;
      const answers = [-1, 0, 1].map((n) => ask(c, neighbour(ceiling, n)));
      const expected = [
        { deliveredNm: neighbour(ceiling, -1), isLimited: false },
        { deliveredNm: ceiling, isLimited: true },
        { deliveredNm: ceiling, isLimited: true },
      ];
      if (JSON.stringify(answers) !== JSON.stringify(expected)) expect(answers, JSON.stringify(c)).toEqual(expected);
    }
    expect(tried).toBeGreaterThan(15_000);
  });

  it('a request of zero passes through and is never limited', () => {
    const u = random(3);
    for (let i = 0; i < 2_000; i++) expect(ask(randomCase(u, i), 0)).toMatchObject({ isLimited: false });
  });
});
