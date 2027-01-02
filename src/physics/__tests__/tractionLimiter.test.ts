/** P3 (#141, ADR 0014): the limiter as a pure function, at and next to its boundary. */
import { describe, expect, it } from 'vitest';
import { resolveSimParams } from '../index';
import { createTractionAnswer, createTractionLimiter } from '../traction';
import { neighbour } from './tractionSetup';

describe('the limit as a boundary between neighbouring numbers', () => {
  it('just below: untouched; exactly at: limited but untouched; just above: cut to it', () => {
    const limiter = createTractionLimiter(resolveSimParams({ traction: { enabled: true, frictionCoefficient: 0.9, evDrivenAxleShare: 0.5, iceDrivenAxleShare: 0.5 } }), 'ev')!;
    const ask = (requestedNm: number) => {
      const answer = createTractionAnswer();
      return { deliveredNm: limiter.limit(requestedNm, 0, 0, 0, answer), isLimited: answer.isLimited };
    };
    const ceiling = ask(1e9).deliveredNm;
    expect(ask(neighbour(ceiling, -1))).toEqual({ deliveredNm: neighbour(ceiling, -1), isLimited: false });
    expect(ask(ceiling)).toEqual({ deliveredNm: ceiling, isLimited: true });
    expect(ask(neighbour(ceiling, 1))).toEqual({ deliveredNm: ceiling, isLimited: true });
  });
});
