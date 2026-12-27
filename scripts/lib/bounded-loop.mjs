// Bounded waits for tests (Wave 6, TD-26; Wave 5 retro §D "Unbounded waits").
//
// A test that steps a simulation "until something happens" hangs for ever if a
// regression stops it happening: node --test and Vitest cannot interrupt a
// synchronous loop, so the run never reports which test or which car. These
// helpers make the wait finite and the failure readable.
//
// The step sequence is exactly that of `while (!done()) step()`, so a test that
// switches to them takes the same steps and sees the same numbers.

/**
 * Calls `step(n)` (n = 0, 1, …) until `done()` is true, checking before each step.
 * Returns the number of steps taken. Throws after `maxSteps` steps if `done()` is
 * still false, naming `what` and, if given, the state from `describe()`.
 */
export function stepUntil(done, step, { maxSteps, what, describe }) {
  if (!Number.isInteger(maxSteps) || maxSteps < 1) throw new RangeError(`stepUntil(${what}): maxSteps must be a positive integer, got ${maxSteps}`);
  for (let n = 0; n < maxSteps; n += 1) {
    if (done()) return n;
    step(n);
  }
  if (done()) return maxSteps;
  const state = describe ? `; ${describe()}` : '';
  throw new Error(`${what}: not reached within ${maxSteps} steps${state}`);
}

/**
 * Steps `store` by `dtS` until `done()`, for at most `limitS` seconds of simulated time.
 * The error gives the simulated time reached and, if given, `describe()`.
 */
export function simulateUntil(store, dtS, done, { limitS, what, describe }) {
  if (!(dtS > 0) || !(limitS > 0)) throw new RangeError(`simulateUntil(${what}): dtS and limitS must be positive, got ${dtS} and ${limitS}`);
  return stepUntil(done, () => store.step(dtS), {
    maxSteps: Math.ceil(limitS / dtS),
    what: `${what} (limit ${limitS} s of simulated time at dt = ${dtS} s)`,
    describe,
  });
}
