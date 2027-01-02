/**
 * P3 (#141): the same trace as the default fingerprint, with the traction limit on. It hashes the
 * simulation state, not `getTraction()`. Pinned on 2027-01-02 after four independent checks: a bisection
 * oracle for the torque, a simulator in Python and a reviewer's own fourth-order one for whole runs, and
 * a bit-by-bit comparison with the first, slower version. A PR that moves it follows contract R20.5.
 */
import { describe, expect, it } from 'vitest';
import { traceFingerprint } from './defaultTrace';
import { ILLUSTRATIVE } from './inertiaOracle';
import { limited } from './tractionSetup';

describe('trace with the traction limit on, friction 0.9 and share 0.5', () => {
  it('characterisation: limited cars without inertias reproduce their pinned fingerprint', () => {
    expect(traceFingerprint(() => limited({ controls: { throttle: 0 } }))).toBe('ed921461b64c285104e902a0c0d3abee6b641b4155d3ec1f408dc46bc8d00d9a');
  });
  it('characterisation: limited cars with the illustrative inertias reproduce their pinned fingerprint', () => {
    expect(traceFingerprint(() => limited({ inertia: ILLUSTRATIVE, controls: { throttle: 0 } }))).toBe('607646327095e014664368669ef8652c9a81ed8cff75a9ec8ecb4b55e9f2c4ca');
  });
});
