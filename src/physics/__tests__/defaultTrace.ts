/**
 * Step-by-step fingerprint of the whole simulation state (P1, #68).
 *
 * Runs fixed scenarios and hashes every leaf of `SimulationState` after
 * every step. Numbers are written in JavaScript's shortest round-trip form,
 * which identifies a double exactly, with −0 and NaN spelled out, so two
 * runs give the same hash only if they are bit-identical at every step.
 */
import { createHash } from 'node:crypto';
import type { SimulationStore } from '../simulationStore';

function exact(_key: string, value: unknown): unknown {
  if (typeof value !== 'number') return value;
  if (Number.isNaN(value)) return 'NaN';
  if (Object.is(value, -0)) return '-0';
  if (!Number.isFinite(value)) return value > 0 ? 'Infinity' : '-Infinity';
  return value;
}

export interface TraceScenario {
  name: string;
  /** Builds and drives one store; calls `record()` after every step. */
  run(make: () => SimulationStore, record: (store: SimulationStore) => void): void;
}

const steps = (store: SimulationStore, n: number, record: (s: SimulationStore) => void): void => {
  for (let i = 0; i < n; i += 1) {
    store.step();
    record(store);
  }
};

/** Scenarios covering both cars, every gearbox and clutch mode, both FW modes, grades, the B2 inhibit and a coast. */
export const TRACE_SCENARIOS: readonly TraceScenario[] = [
  {
    name: 'full-throttle launch, 20 s (auto, slip clutch, FW on)',
    run: (make, record) => {
      const s = make();
      s.setThrottle(1);
      steps(s, 1200, record);
    },
  },
  {
    name: 'full throttle with field weakening off, 20 s',
    run: (make, record) => {
      const s = make();
      s.setControls({ throttle: 1, fieldWeakening: false });
      steps(s, 1200, record);
    },
  },
  {
    name: 'locked 4th, locked clutch, 10 % grade, half throttle, 10 s',
    run: (make, record) => {
      const s = make();
      s.setControls({ throttle: 0.5, gradePercent: 10, iceGearMode: 'locked-4th', iceClutchMode: 'locked-clutch' });
      steps(s, 600, record);
    },
  },
  {
    name: 'B2: R refused at speed, coast, then R again; reset keeps R',
    run: (make, record) => {
      const s = make();
      s.setThrottle(1);
      steps(s, 300, record);
      s.setGearSelector('R');
      steps(s, 180, record);
      s.setThrottle(0);
      steps(s, 1200, record);
      s.setGearSelector('R');
      s.setThrottle(0.4);
      steps(s, 300, record);
      s.reset();
      record(s);
      steps(s, 60, record);
    },
  },
  {
    name: 'coast from 30 m/s on a 3 % grade, 20 s',
    run: (make, record) => {
      const s = make();
      s.setControls({ throttle: 0, gradePercent: 3 });
      s.setVehicleSpeed(30);
      record(s);
      steps(s, 1200, record);
    },
  },
];

/** SHA-256 over every scenario's per-step state. */
export function traceFingerprint(make: () => SimulationStore): string {
  const hash = createHash('sha256');
  for (const scenario of TRACE_SCENARIOS) {
    hash.update(`#${scenario.name}\n`);
    scenario.run(make, (store) => hash.update(`${JSON.stringify(store.getMutableState(), exact)}\n`));
  }
  return hash.digest('hex');
}
