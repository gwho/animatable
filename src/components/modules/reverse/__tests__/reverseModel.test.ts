import { describe, expect, it } from 'vitest';
import {
  EV_OMEGA,
  EV_SLEW,
  FORK_SEGMENT_S,
  FORWARD_RING_OMEGA,
  GEAR_MODULE,
  IDLER_ENGAGED,
  IDLER_RETRACTED,
  INPUT_CENTER,
  INPUT_OMEGA,
  OUTPUT_CENTER,
  RADII,
  REVERSE_OUTPUT_OMEGA,
  TEETH,
  createReverseModel,
  stepReverseModel,
  type DriveCommand,
  type ReverseModelState,
} from '../reverseModel';

const DT = 1 / 60;
const run = (m: ReverseModelState, cmd: DriveCommand, seconds: number): void => {
  for (let i = 0; i < Math.round(seconds / DT); i += 1) stepReverseModel(m, cmd, DT);
};
const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);
const frac = (x: number): number => x - Math.floor(x);

describe('ICE idler gear train geometry', () => {
  it('meshes the forward pair directly but leaves a gap the idler must bridge', () => {
    expect(dist(INPUT_CENTER, OUTPUT_CENTER)).toBeCloseTo(RADII.input + RADII.forward, 9);
    // Reverse ring tip never touches the input tip: there is a real gap.
    const tipGap = dist(INPUT_CENTER, OUTPUT_CENTER) - (RADII.input + GEAR_MODULE) - (RADII.reverse + GEAR_MODULE);
    expect(tipGap).toBeGreaterThan(10);
    // Engaged idler sits exactly at pitch distance from both gears it bridges.
    expect(dist(IDLER_ENGAGED, INPUT_CENTER)).toBeCloseTo(RADII.input + RADII.idler, 9);
    expect(dist(IDLER_ENGAGED, OUTPUT_CENTER)).toBeCloseTo(RADII.idler + RADII.reverse, 9);
    // Retracted idler clears both by more than the tooth tips.
    expect(dist(IDLER_RETRACTED, INPUT_CENTER)).toBeGreaterThan(RADII.input + RADII.idler + 2 * GEAR_MODULE);
    expect(dist(IDLER_RETRACTED, OUTPUT_CENTER)).toBeGreaterThan(RADII.reverse + RADII.idler + 2 * GEAR_MODULE);
  });
});

describe('ICE mechanical reverse', () => {
  it('D: input CW drives output CCW through the forward pair', () => {
    const m = createReverseModel();
    run(m, 'D', 1);
    expect(INPUT_OMEGA).toBeGreaterThan(0);
    expect(m.ice.collarLocked).toBe(true);
    expect(m.ice.outputOmega).toBeCloseTo(FORWARD_RING_OMEGA, 12);
    expect(m.ice.outputOmega).toBeLessThan(0);
  });

  it('N: fork centres and the output coasts to exactly 0 rpm', () => {
    const m = createReverseModel();
    run(m, 'N', 5);
    expect(m.ice.forkPos).toBe(0);
    expect(m.ice.collarLocked).toBe(false);
    expect(m.ice.idlerEngaged).toBe(false);
    expect(m.ice.outputOmega).toBe(0);
  });

  it('R from D: interlock holds the fork until the output stops, then the idler slides in over 400 ms', () => {
    const m = createReverseModel();
    let waitedWhileSpinning = false;
    let slideStart = -1;
    let slideEnd = -1;
    for (let i = 0; i < 60 * 10 && slideEnd < 0; i += 1) {
      stepReverseModel(m, 'R', DT);
      if (m.ice.interlockWaiting) {
        expect(m.ice.forkPos).toBeLessThanOrEqual(0);
        if (Math.abs(m.ice.outputOmega) > 0.5) waitedWhileSpinning = true;
      }
      if (slideStart < 0 && m.ice.forkPos > 0) slideStart = m.timeS - DT;
      if (slideEnd < 0 && m.ice.idlerEngaged) slideEnd = m.timeS;
    }
    expect(waitedWhileSpinning).toBe(true);
    expect(slideEnd - slideStart).toBeCloseTo(FORK_SEGMENT_S, 1);
    run(m, 'R', 0.5);
    // Input CW → idler CCW → output CW.
    expect(m.ice.idlerOmega).toBeLessThan(0);
    expect(m.ice.outputOmega).toBeCloseTo(REVERSE_OUTPUT_OMEGA, 12);
    expect(m.ice.outputOmega).toBeGreaterThan(0);
  });

  it('keeps the freewheeling forward ring turning CCW even in reverse', () => {
    const m = createReverseModel();
    run(m, 'R', 4);
    const before = m.ice.forwardRingAngle;
    run(m, 'R', 0.2);
    expect(m.ice.forwardRingAngle).toBeLessThan(before);
    expect(m.ice.outputOmega).toBeGreaterThan(0);
  });

  it('holds exact tooth-into-gap mesh at both idler contacts while in reverse', () => {
    const m = createReverseModel();
    run(m, 'R', 4);
    const a1 = Math.atan2(IDLER_ENGAGED.y - INPUT_CENTER.y, IDLER_ENGAGED.x - INPUT_CENTER.x);
    const a2 = Math.atan2(OUTPUT_CENTER.y - IDLER_ENGAGED.y, OUTPUT_CENTER.x - IDLER_ENGAGED.x);
    for (let i = 0; i < 20; i += 1) {
      run(m, 'R', 0.137);
      const pIn = frac((a1 - m.ice.inputAngle) / ((2 * Math.PI) / TEETH.input));
      const pIdlerIn = frac((a1 + Math.PI - m.ice.idlerAngle) / ((2 * Math.PI) / TEETH.idler));
      expect(frac(pIn + pIdlerIn + 1e-9)).toBeCloseTo(0.5, 6);
      const pIdlerOut = frac((a2 - m.ice.idlerAngle) / ((2 * Math.PI) / TEETH.idler));
      const pOut = frac((a2 + Math.PI - m.ice.outputAngle) / ((2 * Math.PI) / TEETH.reverse));
      expect(frac(pIdlerOut + pOut + 1e-9)).toBeCloseTo(0.5, 6);
    }
  });

  it('R → D: forward synchro matches speed before the collar locks (no instant reversal)', () => {
    const m = createReverseModel();
    run(m, 'R', 4);
    let sawSync = false;
    for (let i = 0; i < 60 * 4 && !m.ice.collarLocked; i += 1) {
      stepReverseModel(m, 'D', DT);
      if (m.ice.synchronizing) sawSync = true;
    }
    expect(sawSync).toBe(true);
    expect(m.ice.collarLocked).toBe(true);
    expect(m.ice.outputOmega).toBeCloseTo(FORWARD_RING_OMEGA, 12);
  });
});

describe('EV electronic phase inversion', () => {
  it('D: clockwise rotor with A→B→C sequence and balanced phases', () => {
    const m = createReverseModel();
    run(m, 'D', 1);
    expect(m.ev.rotorOmega).toBeCloseTo(EV_OMEGA, 12);
    expect(m.ev.commandedSequence).toBe('ABC');
    expect(m.ev.observedSequence).toBe('ABC');
    const [a, b, c] = m.ev.phaseVoltages;
    expect(a + b + c).toBeCloseTo(0, 9);
  });

  it('R: sequence swaps instantly to A→C→B; rotor decelerates smoothly through 0 into CCW', () => {
    const m = createReverseModel();
    run(m, 'D', 1);
    stepReverseModel(m, 'R', DT);
    expect(m.ev.commandedSequence).toBe('ACB');
    let last = m.ev.rotorOmega;
    let crossedZero = false;
    for (let i = 0; i < 60 * 3; i += 1) {
      stepReverseModel(m, 'R', DT);
      // Continuous: no step larger than the slew limit allows.
      expect(Math.abs(m.ev.rotorOmega - last)).toBeLessThanOrEqual(EV_SLEW * DT + 1e-12);
      if (last > 0 && m.ev.rotorOmega <= 0) crossedZero = true;
      last = m.ev.rotorOmega;
    }
    expect(crossedZero).toBe(true);
    expect(m.ev.rotorOmega).toBeCloseTo(-EV_OMEGA, 12);
    expect(m.ev.observedSequence).toBe('ACB');
  });

  it('observed waveform order really is A→C→B in reverse (phase B lags A by 240°)', () => {
    const m = createReverseModel();
    run(m, 'R', 4);
    // Peak of phase k occurs when the field angle aligns with its axis; with the
    // field turning CCW (angle decreasing) A peaks, then C (axis 240° ≡ −120°), then B.
    const peaks: number[] = [];
    let prev = [...m.ev.phaseVoltages];
    let prevPrev = [...prev];
    for (let i = 0; i < 60 * 3 && peaks.length < 6; i += 1) {
      stepReverseModel(m, 'R', DT);
      for (let k = 0; k < 3; k += 1) {
        if (prev[k]! > prevPrev[k]! && prev[k]! >= m.ev.phaseVoltages[k]! && prev[k]! > 0.9) peaks.push(k);
      }
      prevPrev = prev;
      prev = [...m.ev.phaseVoltages];
    }
    const order = peaks.slice(0, 3).map((k) => 'ABC'[k]).join('');
    expect(['ACB', 'CBA', 'BAC']).toContain(order); // cyclic rotations of A→C→B
  });

  it('N: amplitude falls to 0 V and the rotor coasts smoothly to rest', () => {
    const m = createReverseModel();
    run(m, 'N', 3);
    expect(m.ev.amplitude).toBe(0);
    expect(m.ev.rotorOmega).toBe(0);
    expect(m.ev.phaseVoltages.every((v) => v === 0)).toBe(true);
  });

  it('never produces NaN for odd dt values', () => {
    const m = createReverseModel();
    for (const dt of [Number.NaN, -1, 0, 5, 1e-9]) stepReverseModel(m, 'R', dt);
    expect(Number.isFinite(m.ice.outputAngle) && Number.isFinite(m.ev.rotorAngle)).toBe(true);
  });
});

describe('initial state', () => {
  it('starts with live, balanced phase voltages (no 0 V spike on the scope)', () => {
    const m = createReverseModel();
    const [a, b, c] = m.ev.phaseVoltages;
    expect(Math.max(Math.abs(a), Math.abs(b), Math.abs(c))).toBeGreaterThan(0.5);
    expect(a + b + c).toBeCloseTo(0, 12);
  });
});

describe('B2: physics direction inhibit drives the visual model to neutral', () => {
  const inhibitBoth = { ice: true, ev: true };

  it('ICE: R refused at speed leaves the fork in neutral, idler out, and flags the refusal', () => {
    const m = createReverseModel();
    for (let i = 0; i < Math.round(3 / DT); i += 1) stepReverseModel(m, 'R', DT, inhibitBoth);
    expect(m.ice.forkPos).toBe(0);
    expect(m.ice.idlerEngaged).toBe(false);
    expect(m.ice.collarLocked).toBe(false);
    expect(m.ice.directionInhibited).toBe(true);
    expect(m.ice.interlockWaiting).toBe(false);
  });

  it('EV: R refused at speed switches the inverter off instead of swapping phases', () => {
    const m = createReverseModel();
    for (let i = 0; i < Math.round(3 / DT); i += 1) stepReverseModel(m, 'R', DT, inhibitBoth);
    expect(m.ev.commandedSequence).toBe('none');
    expect(m.ev.amplitude).toBe(0);
    expect(m.ev.rotorOmega).toBeGreaterThanOrEqual(0); // never driven backwards
    expect(m.ev.directionInhibited).toBe(true);
  });

  it('per car: only the inhibited car goes to neutral', () => {
    const m = createReverseModel();
    run(m, 'D', 0.5);
    for (let i = 0; i < Math.round(3 / DT); i += 1) stepReverseModel(m, 'R', DT, { ice: true, ev: false });
    expect(m.ice.forkPos).toBe(0);
    expect(m.ev.commandedSequence).toBe('ACB');
  });

  it('without an inhibit argument the model is unchanged (default: not inhibited)', () => {
    const a = createReverseModel();
    const b = createReverseModel();
    run(a, 'R', 5);
    for (let i = 0; i < Math.round(5 / DT); i += 1) stepReverseModel(b, 'R', DT, { ice: false, ev: false });
    expect(b).toEqual(a);
    // And both still do what R did before B2: idler meshed, phases swapped.
    expect(a.ice.forkPos).toBe(1);
    expect(a.ice.idlerEngaged).toBe(true);
    expect(a.ev.commandedSequence).toBe('ACB');
  });
});
