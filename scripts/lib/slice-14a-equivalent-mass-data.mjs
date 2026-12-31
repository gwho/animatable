/**
 * Slice 14a lesson data: the equivalent mass and the effective inertia in every gear, and the 0–100 km/h
 * time of the default EV and ICE with and without rotating inertia, measured
 * on today's store through SimParams (P2, ADR 0013; gear loss as in B11, ADR 0015).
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

/**
 * The illustrative set between the ends of R4 §9's ranges. The gearbox input range is the
 * 0.01–0.02 kg·m² that R4 §6 uses for its own estimate; it has no source either.
 */
export const INERTIA_SETS = {
  low: { wheelsKgM2: 3.2, gearboxInputKgM2: 0.01, engineKgM2: 0.12, evRotorKgM2: 0.03 },
  illustrative: ILLUSTRATIVE_INERTIA,
  high: { wheelsKgM2: 6, gearboxInputKgM2: 0.02, engineKgM2: 0.3, evRotorKgM2: 0.06 },
};

/** Speed samples for the lesson's plot: one every 6 steps of 1/60 s, for 7 s. */
const TRACE_EVERY_STEPS = 6;
const TRACE_SAMPLES = 70;

/** Simulated time after which `launch` gives up; the slowest course run needs 7 s. */
const LAUNCH_LIMIT_S = 60;

const GEARS = [1, 2, 3, 4, 5, 6];

/** The ICE's equivalent mass moving forwards in `gear`, from the production function. */
function iceMassKg(P, params, gear, clutchState) {
  return P.equivalentMassKg(params, 'ice', { gear, isShifting: false, clutchState, velocityMps: 1 }, 'D');
}

/**
 * What resists acceleration while the machine drives the wheels (B11): M + η·K, with K the reflected mass
 * of the parts in front of the gears. Without any of them it is the equivalent mass itself.
 * By hand on purpose: m_eq − (1 − η)·K, never a production function.
 */
export function effectiveInertiaKg(params, equivalentKg, efficiency) {
  const { massKg, wheelRadiusM: r } = params.vehicle;
  const gearedKg = equivalentKg - massKg - params.inertia.wheelsKgM2 / (r * r);
  return equivalentKg - (1 - efficiency) * gearedKg;
}

/** One row per gear: overall ratio, equivalent mass and effective inertia with the clutch slipping and locked. */
export function massByGear(P, inertia) {
  const params = P.resolveSimParams({ inertia });
  return GEARS.map((gear) => {
    const slippingKg = iceMassKg(P, params, gear, 'slipping');
    const lockedKg = iceMassKg(P, params, gear, 'locked');
    const effective = (kg) => effectiveInertiaKg(params, kg, P.ICE_DRIVETRAIN_EFFICIENCY);
    return { gear, ratio: P.iceOverallRatio(gear, 1), slippingKg, lockedKg, slippingEffectiveKg: effective(slippingKg), lockedEffectiveKg: effective(lockedKg) };
  });
}

/** What the ICE driveline is doing: 'shift', or clutch state and gear, such as 'locked2'. */
function drivelineKey(ice) {
  return ice.isShifting ? 'shift' : `${ice.clutchState}${ice.gear}`;
}

/**
 * Both cars from rest at full throttle to 100 km/h: { ev: { t100 }, ice: { t100, timeS } }.
 * t100 is interpolated inside the crossing step, as in Slice 13a. `timeS` splits the ICE's
 * t100 by driveline state; a step counts under the state it ends in, so each share is
 * uncertain by up to one step per change of state. Throws if a car needs more than LAUNCH_LIMIT_S.
 */
export function launch(P, inertia, hz = 60) {
  const store = P.createSimulationStore({ params: { inertia }, initialControls: { throttle: 1 } });
  const state = store.getMutableState();
  const dt = 1 / hz;
  const out = { ev: {}, ice: { timeS: {} } };
  const prev = { ev: 0, ice: 0 };
  const pending = () => CARS.filter((car) => out[car].t100 === undefined);
  // bounded: throws after LAUNCH_LIMIT_S of simulated time
  for (let n = 0; pending().length > 0; n += 1) {
    if (n >= LAUNCH_LIMIT_S * hz) throw new Error(`launch: ${pending().join(' and ')} did not reach 100 km/h within ${LAUNCH_LIMIT_S} s (inertia ${JSON.stringify(inertia)})`);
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
 * driveline state grows by that state's factor, effective inertia over m. A shift lasts 0.3 s whatever the
 * mass, so its share does not grow.
 */
export function predictIceT100Ratio(P, off, inertia) {
  const params = P.resolveSimParams({ inertia });
  let predictedS = 0;
  for (const [key, timeS] of Object.entries(off.ice.timeS)) {
    const [, clutchState, gear] = key.match(/^(slipping|locked)(\d)$/) ?? [];
    const kg = clutchState && effectiveInertiaKg(params, iceMassKg(P, params, Number(gear), clutchState), P.ICE_DRIVETRAIN_EFFICIENCY);
    predictedS += clutchState ? (timeS * kg) / params.vehicle.massKg : timeS;
  }
  return predictedS / off.ice.t100;
}

/** Both cars' speed (km/h) at full throttle from rest, one sample every TRACE_EVERY_STEPS steps. */
function speedTrace(P, inertia) {
  const store = P.createSimulationStore({ params: { inertia }, initialControls: { throttle: 1 } });
  const state = store.getMutableState();
  const kmh = { ev: [0], ice: [0] };
  for (let i = 1; i <= TRACE_SAMPLES; i += 1) {
    for (let n = 0; n < TRACE_EVERY_STEPS; n += 1) store.step(1 / 60);
    for (const car of CARS) kmh[car].push(round(state[car].velocityMps * 3.6, 3));
  }
  return kmh;
}

const round = (x, digits) => Number(x.toFixed(digits));
const roundLaunch = ({ ev, ice }) => ({
  ev: { t100: round(ev.t100, 6) },
  ice: { t100: round(ice.t100, 6), timeS: Object.fromEntries(Object.entries(ice.timeS).map(([k, s]) => [k, round(s, 6)])) },
});

/** Everything the lesson embeds, rounded for the page (masses to 1 mg, times to 1 µs). */
export async function buildEquivalentMassData(P) {
  const physics = P ?? (await loadPhysics());
  const off = launch(physics, {});
  const sets = Object.fromEntries(
    Object.entries(INERTIA_SETS).map(([name, inertia]) => [
      name,
      {
        inertia,
        evKg: round(physics.equivalentMassKg(physics.resolveSimParams({ inertia }), 'ev'), 6),
        gears: massByGear(physics, inertia).map((g) => ({
          gear: g.gear,
          ratio: round(g.ratio, 6),
          slippingKg: round(g.slippingKg, 6),
          lockedKg: round(g.lockedKg, 6),
        })),
        on: roundLaunch(launch(physics, inertia)),
        icePredictedRatio: round(predictIceT100Ratio(physics, off, inertia), 8),
      },
    ]),
  );
  const traceOff = speedTrace(physics, {});
  const traceOn = speedTrace(physics, ILLUSTRATIVE_INERTIA);
  return {
    massKg: physics.VEHICLE_PARAMS.massKg,
    wheelRadiusM: physics.VEHICLE_PARAMS.wheelRadiusM,
    evRatio: physics.EV_REDUCTION_RATIO,
    off: roundLaunch(off),
    sets,
    trace: { everyS: TRACE_EVERY_STEPS / 60, evOff: traceOff.ev, evOn: traceOn.ev, iceOff: traceOff.ice, iceOn: traceOn.ice },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.stdout.write(`${JSON.stringify(await buildEquivalentMassData())}\n`);
}
