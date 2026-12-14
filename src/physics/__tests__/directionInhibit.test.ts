/**
 * B2 (#41): a selector request that opposes the direction of travel must not
 * engage at speed. Found at 960fbb1 (still present at 1018038): R selected at
 * +100 km/h engages at once in both cars. The ICE drives −3,281 N·m into the
 * wheels through a slipping clutch (415.5 kW of slip power after B1), and the
 * EV swaps its phase sequence to A → C → B, plugging the motor at speed.
 *
 * Decision (Jesse, 2026-12-14, option B-2 of research report R3 at cf708f6):
 * the request is refused and the car drops to a latched neutral; the driver
 * must make a new selection once slow. Thresholds are simulator modelling
 * assumptions: ICE 0.5 m/s, EV 8 km/h (R3 §10, §12).
 *
 * Expected numbers are hand-calculated from the published constants
 * (vehicleDynamics.ts VEHICLE_PARAMS), never read back from the code.
 */
import { describe, expect, it } from 'vitest';
import { createSimulationStore } from '../index';

const KMH_100 = 100 / 3.6;

describe('B2 reproduction: reverse requested at 100 km/h', () => {
  it.fails('correctness: R selected at +100 km/h does not drive either car backwards', () => {
    const store = createSimulationStore();
    store.setVehicleSpeed(KMH_100);
    store.setThrottle(1);
    store.setGearSelector('R');
    store.step();
    const s = store.getMutableState();
    // Bug, measured at 1018038: ICE −3,281.23 N·m through the slipping clutch
    // (415.5 kW slip), EV −2,062.90 N·m (field weakening, 7,460 rpm) with the
    // phase sequence already swapped to ACB, both still at 100 km/h forward.
    expect(s.ice.wheelTorqueNm).toBe(0);
    expect(s.ev.wheelTorqueNm).toBe(0);
    expect(s.ev.phaseSequence).toBe('ABC');
  });
});
