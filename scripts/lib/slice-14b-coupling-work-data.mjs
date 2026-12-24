/**
 * Slice 14b lesson data: the coupling work of a full-throttle ICE launch
 * (clutch lock-up, two upshifts) with rotating inertia, read from the store's
 * own energy ledger (P2, ADR 0013), and the same launch on a deliberately wrong
 * build that notices the lock-up at the step end.
 *
 * Print it:  node scripts/lib/slice-14b-coupling-work-data.mjs
 *
 * Every inertia is illustrative (research report R4 found no sourced value).
 */
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPhysics, loadPhysicsFrom } from './physics-bundle.mjs';
import { ILLUSTRATIVE_INERTIA } from './slice-14a-equivalent-mass-data.mjs';

const PHYSICS_DIR = fileURLToPath(new URL('../../src/physics', import.meta.url));
const RUN_S = 7;

/** Step rates of the late lock-up table (steps per second). */
export const LATE_RATES_HZ = [15, 30, 45, 60, 90, 120];

function newLaunch(P) {
  const store = P.createSimulationStore({ params: { inertia: ILLUSTRATIVE_INERTIA }, initialControls: { throttle: 1 } });
  return { store, ice: store.getMutableState().ice, ledger: store.getEnergyLedger().ice };
}

/** The ICE's equivalent mass now, from the production function. */
function massNowKg(P, ice) {
  return P.equivalentMassKg(P.resolveSimParams({ inertia: ILLUSTRATIVE_INERTIA }), 'ice', ice, 'D');
}

/**
 * Every coupling change of the launch: { kind, byS, gear, beforeKg, afterKg, workJ, velocityMps }.
 * `workJ` is the ledger's own increment. `velocityMps` is the speed of that instant, solved
 * from W = ½·Δm·v². `byS` is the end of the step that contains the event. Changes at one
 * instant (input side, then engine, at the end of a shift) are one entry.
 */
export function bookedEvents(P, hz = 60, runS = RUN_S) {
  const { store, ice, ledger } = newLaunch(P);
  const events = [];
  let beforeKg = massNowKg(P, ice);
  for (let n = 1; n <= runS * hz; n += 1) {
    const bookedJ = ledger.couplingWorkJ;
    const wasShifting = ice.isShifting;
    store.step(1 / hz);
    const workJ = ledger.couplingWorkJ - bookedJ;
    if (workJ === 0) continue;
    const afterKg = massNowKg(P, ice);
    const kind = ice.isShifting ? 'shift starts' : wasShifting ? 'shift ends' : 'lock-up';
    events.push({ kind, byS: n / hz, gear: ice.gear, beforeKg, afterKg, workJ, velocityMps: Math.sqrt((2 * workJ) / (afterKg - beforeKg)) });
    beforeKg = afterKg;
  }
  return events;
}

const LEDGER_FIELDS = ['tractiveWorkJ', 'aeroWorkJ', 'rollingWorkJ', 'couplingWorkJ', 'kineticEnergyJ', 'rotationalKineticEnergyJ'];

/** The ICE's ledger after the 7 s launch. */
export function launchLedger(P, hz = 60) {
  const { store, ledger } = newLaunch(P);
  for (let n = 0; n < RUN_S * hz; n += 1) store.step(1 / hz);
  return Object.fromEntries(LEDGER_FIELDS.map((key) => [key, ledger[key]]));
}

/** First coupling change of the launch and the ledger's largest |residual| over it. */
function lockUp(P, hz) {
  const { store, ledger } = newLaunch(P);
  let workJ = 0;
  let maxResidualJ = 0;
  for (let n = 0; n < 2 * hz; n += 1) {
    store.step(1 / hz);
    if (workJ === 0) workJ = ledger.couplingWorkJ;
    maxResidualJ = Math.max(maxResidualJ, Math.abs(P.ledgerResidualJ(ledger)));
  }
  return { workJ, maxResidualJ };
}

/** One line of simulationStore.ts and what replaces it, for each fault. */
const FAULTS = {
  lateClutch: ['const mayCross = locatesClutch &&', 'const mayCross = false &&'],
  lateUpshift: ['const crossing = mayShift ? upshiftCrossingS(input, a) : Infinity;', 'const crossing = Infinity;'],
};

/** The physics with one fault: that event is noticed at the next step, not located. Built from a temporary copy. */
export async function loadFaultyPhysics(fault) {
  const [original, replacement] = FAULTS[fault];
  const dir = await mkdtemp(path.join(tmpdir(), 'slice-14b-'));
  try {
    await cp(PHYSICS_DIR, dir, { recursive: true, filter: (source) => !source.includes('__tests__') });
    const file = path.join(dir, 'simulationStore.ts');
    const source = await readFile(file, 'utf8');
    if (source.split(original).length !== 2) throw new Error(`slice 14b: "${original}" must occur once in simulationStore.ts`);
    await writeFile(file, source.replace(original, replacement));
    return await loadPhysicsFrom(path.join(dir, 'index.ts'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** The lock-up booked by the real store and by the late one, at each rate. */
export async function lateLockUp(rates = LATE_RATES_HZ) {
  const [P, late] = await Promise.all([loadPhysics(), loadFaultyPhysics('lateClutch')]);
  return rates.map((hz) => ({ hz, locatedJ: lockUp(P, hz).workJ, ...lockUp(late, hz) }));
}

/** Rotational energy and running coupling work, one sample every 0.1 s. */
function trace(P) {
  const { store, ledger } = newLaunch(P);
  const out = { everyS: 0.1, rotationalJ: [0], couplingJ: [0] };
  for (let i = 0; i < RUN_S * 10; i += 1) {
    for (let n = 0; n < 6; n += 1) store.step(1 / 60);
    out.rotationalJ.push(round(ledger.rotationalKineticEnergyJ, 1));
    out.couplingJ.push(round(ledger.couplingWorkJ, 1));
  }
  return out;
}

const round = (x, digits) => Number(x.toFixed(digits));
const roundAll = (row, digits) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === 'number' ? round(v, digits) : v]));

/** Everything the lesson embeds, rounded for the page. The residual is left out: it is rounding noise and differs by platform. */
export async function buildCouplingData(P) {
  const physics = P ?? (await loadPhysics());
  return {
    massKg: physics.VEHICLE_PARAMS.massKg,
    wheelRadiusM: physics.VEHICLE_PARAMS.wheelRadiusM,
    inertia: ILLUSTRATIVE_INERTIA,
    events: bookedEvents(physics).map((e) => roundAll(e, 6)),
    ledger: roundAll(launchLedger(physics), 2),
    late: (await lateLockUp()).map(({ hz, locatedJ, workJ }) => roundAll({ hz, locatedJ, workJ }, 3)),
    trace: trace(physics),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.stdout.write(`${JSON.stringify(await buildCouplingData())}\n`);
}
