import { describe, expect, it } from 'vitest';
import { copyIceDrivetrainState, createIceDrivetrainState } from '../drivetrain';
import type { IceDrivetrainState } from '../types';

describe('copyIceDrivetrainState (the event probe’s scratch copy)', () => {
  it('copies every field, so a field added later cannot be left stale in the probe', () => {
    // Every value differs from a fresh state's, whatever its type.
    const from = Object.fromEntries(
      Object.entries(createIceDrivetrainState()).map(([key, value]) => [key, typeof value === 'number' ? value + 7 : typeof value === 'boolean' ? !value : `${value}*`]),
    ) as unknown as IceDrivetrainState;
    const to = createIceDrivetrainState();
    copyIceDrivetrainState(to, from);
    expect(to).toEqual(from);
  });
});
