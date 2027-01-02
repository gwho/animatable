// A step that never ends would block a Vitest run for good, and no test inside that
// process could report it. So the event loop runs in a child process with a time limit,
// and a copy with a planted endless loop shows that the limit works (P3, #141).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));

// Restarts the cars next to an event before every step, limit on, in every mode.
const DRIVE = `
  const [bundle, engine] = process.argv.slice(1);
  const { loadPhysicsFrom } = await import(bundle);
  const { createSimulationStore } = await loadPhysicsFrom(engine);
  let seed = 1;
  const u = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const inertia = { wheelsKgM2: 4, gearboxInputKgM2: 0.015, engineKgM2: 0.2, evRotorKgM2: 0.04 };
  for (let run = 0; run < 400; run++) {
    const store = createSimulationStore({
      initialControls: { throttle: u(), gradePercent: 15 * u(), fieldWeakening: u() < 0.5 },
      params: { ...(u() < 0.5 ? { inertia } : {}), traction: { enabled: true, frictionCoefficient: 1.5 * u() ** 2, evDrivenAxleShare: u(), iceDrivenAxleShare: u() } },
    });
    for (let i = 0; i < 20; i++) {
      if (u() < 0.5) store.setVehicleSpeed([0, 7.056, 15.62, 16.755, 24.7][Math.floor(5 * u())] + 0.1 * (u() - 0.5));
      store.step(0.1 * u());
    }
  }
  console.log('finished');
`;
const drive = (engineRoot, timeout) =>
  spawnSync(process.execPath, ['--input-type=module', '-e', DRIVE, join(root, 'scripts/lib/physics-bundle.mjs'), join(engineRoot, 'src/physics/index.ts')], { encoding: 'utf8', timeout, killSignal: 'SIGKILL' });

test('8,000 steps next to every kind of event end within the time limit', () => {
  const run = drive(root, 60_000);
  assert.equal(run.error, undefined, 'a step did not end');
  assert.match(run.stdout, /finished/, run.stderr);
});

test('a planted endless event loop is stopped and reported', (t) => {
  const copy = mkdtempSync(join(tmpdir(), 'physics-hang-'));
  t.after(() => rmSync(copy, { recursive: true, force: true }));
  cpSync(join(root, 'src/physics'), join(copy, 'src/physics'), { recursive: true, filter: (path) => !path.includes('__tests__') });
  const file = join(copy, 'src/physics/simulationStore.ts');
  const source = readFileSync(file, 'utf8');
  const planted = source.replace('left = h === left ? 0 : left - h;', 'left = h === left ? left : left - h;');
  assert.notEqual(planted, source);
  writeFileSync(file, planted);
  const run = drive(copy, 5_000);
  assert.equal(run.error?.code, 'ETIMEDOUT', run.stderr);
});
