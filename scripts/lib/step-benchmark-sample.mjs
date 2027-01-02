/**
 * One process sample of the step benchmark: one build, one scenario, no pauses.
 * Prints the 20 block times as JSON, in ns per nominal simulation step (both cars).
 *
 * node step-benchmark-sample.mjs BUNDLE.mjs SCENE off|on [EXTRA] [BLOCKS]
 *   EXTRA   extra work planted on purpose: 0.2 runs 20 % more steps per timed block
 *   BLOCKS  in how many of the 20 blocks the extra work happens (default all)
 */
import { pathToFileURL } from 'node:url';

const WARM_UP = 60_000;
const BLOCKS = 20;
const STEPS = 6_000;
const [bundle, scene, limit, extra = '0', blocks = String(BLOCKS)] = process.argv.slice(2);
const { createSimulationStore } = await import(pathToFileURL(bundle).href);

const rotating = scene.endsWith('J');
const kind = scene.replace(/J$/, '');
const store = createSimulationStore({
  initialControls: { throttle: kind === 'cruise' ? 0.2 : 1, fieldWeakening: kind !== 'events' },
  params: {
    ...(rotating ? { inertia: { wheelsKgM2: 4, gearboxInputKgM2: 0.015, engineKgM2: 0.2, evRotorKgM2: 0.04 } } : {}),
    ...(limit === 'on' ? { traction: { enabled: true, frictionCoefficient: 0.9, evDrivenAxleShare: 0.5, iceDrivenAxleShare: 0.5 } } : {}),
  },
});
/** Road speed (m/s) at which a shaft turns at `rpm`. */
const speedAt = (rpm, ratio) => (((rpm * Math.PI) / 30) * 0.32) / ratio;
const EVENTS = [speedAt(2800, 13.3), speedAt(6200, 13.3), speedAt(4500, 9)]; // lock-up, upshift, torque cliff
const every = kind === 'events' ? 3 : 600;

function run(steps) {
  for (let i = 0; i < steps; i++) {
    if (i % every === 0) {
      if (kind === 'events') store.setVehicleSpeed(EVENTS[(i / every) % 3] - 0.02);
      else {
        store.reset();
        if (kind === 'cruise') store.setVehicleSpeed(45);
      }
    }
    store.step();
  }
}

run(WARM_UP);
const times = [];
for (let b = 0; b < BLOCKS; b++) {
  const steps = Math.round(STEPS * (1 + (b < Number(blocks) ? Number(extra) : 0)));
  const start = process.hrtime.bigint();
  run(steps);
  times.push(Number(process.hrtime.bigint() - start) / STEPS);
}
console.log(JSON.stringify(times));
