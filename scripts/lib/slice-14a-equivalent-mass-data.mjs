/**
 * Slice 14a lesson data: the equivalent mass in every gear, and the 0–100 km/h
 * time of the default EV and ICE with and without rotating inertia, measured
 * on today's store through SimParams (P2, ADR 0013).
 *
 * Print it:  node scripts/lib/slice-14a-equivalent-mass-data.mjs
 *
 * Every inertia here is illustrative. Research report R4 found no sourced value
 * for this class of car (docs/research/R4-rotating-inertia.md §9).
 */
import { fileURLToPath } from 'node:url';
import { loadPhysics } from './physics-bundle.mjs';
import { CARS, KMH_100_MPS } from './slice-13a-elasticity-data.mjs';

/** R4 §9's illustrative set, whole car, plus ADR 0013's gearbox input side (kg·m²). */
export const ILLUSTRATIVE_INERTIA = { wheelsKgM2: 4, gearboxInputKgM2: 0.015, engineKgM2: 0.2, evRotorKgM2: 0.04 };


export const INERTIA_SETS = {};

const GEARS = [1, 2, 3, 4, 5, 6];

/** The ICE's equivalent mass moving forwards in `gear`, from the production function. */
function iceMassKg(P, params, gear, clutchState) {
  return P.equivalentMassKg(params, 'ice', { gear, isShifting: false, clutchState, velocityMps: 1 }, 'D');
}

/** One row per gear: overall ratio and equivalent mass with the clutch slipping and locked. */
export function massByGear(P, inertia) {
  const params = P.resolveSimParams({ inertia });
  return GEARS.map((gear) => ({
    gear,
    ratio: P.iceOverallRatio(gear, 1),
    slippingKg: iceMassKg(P, params, gear, 'slipping'),
    lockedKg: iceMassKg(P, params, gear, 'locked'),
  }));
}

/** What the ICE driveline is doing: 'shift', or clutch state and gear, such as 'locked2'. */
function drivelineKey(ice) {
  return ice.isShifting ? 'shift' : `${ice.clutchState}${ice.gear}`;
}

/**
 * Both cars from rest at full throttle to 100 km/h: { ev: { t100 }, ice: { t100, timeS } }.
 * t100 is interpolated inside the crossing step, as in Slice 13a. `timeS` splits the ICE's
 * t100 by driveline state; a step counts under the state it ends in, so each share is
 * uncertain by up to one step per change of state.
 */
export function launch(P, inertia, hz = 60) {
  const store = P.createSimulationStore({ params: { inertia }, initialControls: { throttle: 1 } });
  const state = store.getMutableState();
  const dt = 1 / hz;
  const out = { ev: {}, ice: { timeS: {} } };
  const prev = { ev: 0, ice: 0 };
  for (let n = 0; out.ev.t100 === undefined || out.ice.t100 === undefined; n += 1) {
    store.step(dt);
    for (const car of CARS) {
      if (out[car].t100 !== undefined) continue;
      const v = state[car].velocityMps;
      const usedS = v >= KMH_100_MPS ? (dt * (KMH_100_MPS - prev[car])) / (v - prev[car]) : dt;
      if (car === 'ice') {
        const key = drivelineKey(state.ice);
        out.ice.timeS[key] = (out.ice.timeS[key] ?? 0) + usedS;
      }
      if (v >= KMH_100_MPS) out[car].t100 = n * dt + usedS;
      prev[car] = v;
    }
  }
  return out;
}

/**
 * The ICE's 0–100 km/h ratio predicted from the run WITHOUT inertia: the time spent in each
 * driveline state grows by that state's mass factor m_eq/m. A shift lasts 0.3 s whatever the
 * mass, so its share does not grow.
 */
export function predictIceT100Ratio(P, off, inertia) {
  const params = P.resolveSimParams({ inertia });
  let predictedS = 0;
  for (const [key, timeS] of Object.entries(off.ice.timeS)) {
    const [, clutchState, gear] = key.match(/^(slipping|locked)(\d)$/) ?? [];
    predictedS += clutchState ? (timeS * iceMassKg(P, params, Number(gear), clutchState)) / params.vehicle.massKg : timeS;
  }
  return predictedS / off.ice.t100;
}

/** Everything the lesson embeds. */
export async function buildEquivalentMassData(P) {
  const physics = P ?? (await loadPhysics());
  const off = launch(physics, {});
  return {
    inertia: ILLUSTRATIVE_INERTIA,
    evKg: physics.equivalentMassKg(physics.resolveSimParams({ inertia: ILLUSTRATIVE_INERTIA }), 'ev'),
    gears: massByGear(physics, ILLUSTRATIVE_INERTIA),
    off,
    on: launch(physics, ILLUSTRATIVE_INERTIA),
    iceRatioPredicted: predictIceT100Ratio(physics, off, ILLUSTRATIVE_INERTIA),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.stdout.write(`${JSON.stringify(await buildEquivalentMassData())}\n`);
}
