/**
 * How often one store step runs the ICE drivetrain (#117, ADR 0013 §4.2). The
 * event search costs one extra call, so it must run only when an event is
 * possible. Speed is measured by the benchmarks; this counts, so it cannot flake.
 */
import { expect, it, vi } from 'vitest';
import { createSimulationStore, type SimParamOverrides, type SimulationStore } from '../index';
import { ILLUSTRATIVE, OVERALL, runUntil, speedAt } from './inertiaOracle';

const calls = vi.hoisted(() => ({ n: 0 }));
vi.mock('../drivetrain', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../drivetrain')>();
  return {
    ...actual,
    stepIceDrivetrain: (...args: Parameters<typeof actual.stepIceDrivetrain>): number => {
      calls.n += 1;
      return actual.stepIceDrivetrain(...args);
    },
  };
});

function callsIn(store: SimulationStore, steps: number): number {
  calls.n = 0;
  for (let i = 0; i < steps; i += 1) store.step(1 / 60);
  return calls.n;
}

function cruisingInSixth(params: SimParamOverrides): SimulationStore {
  const store = createSimulationStore({ initialControls: { throttle: 1 }, params });
  const { ice } = store.getMutableState();
  runUntil(store, 1 / 60, () => ice.gear === 6 && !ice.isShifting);
  store.setControls({ throttle: 0.5 });
  return store;
}

it('cruising in 6th without an engine inertia: no search, one drivetrain call per step', () => {
  expect(callsIn(cruisingInSixth({}), 60)).toBe(60);
});

it('cruising in 6th with an engine inertia: only the clutch search, one extra call per step', () => {
  expect(callsIn(cruisingInSixth({ inertia: ILLUSTRATIVE }), 60)).toBe(120);
});

it('6th about to change down: the onset search runs for that one step', () => {
  const store = cruisingInSixth({});
  store.setVehicleSpeed(speedAt(1_990, OVERALL[6]!));
  expect(callsIn(store, 1)).toBe(2);
  expect(store.getMutableState().ice.gear).toBe(5);
});
