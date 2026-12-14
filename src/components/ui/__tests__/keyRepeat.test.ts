import { describe, expect, it } from 'vitest';
import { isHeldSelectionKey } from '../keyRepeat';

describe('isHeldSelectionKey', () => {
  it('ignores auto-repeated Enter, the key that clicks a button on every keydown', () => {
    expect(isHeldSelectionKey('Enter', true)).toBe(true);
  });

  it('ignores auto-repeated navigation keys that select an option', () => {
    for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End']) {
      expect(isHeldSelectionKey(key, true)).toBe(true);
    }
  });

  it('lets the first keydown of every press through', () => {
    for (const key of ['Enter', 'ArrowRight', 'Home', 'End']) {
      expect(isHeldSelectionKey(key, false)).toBe(false);
    }
  });

  it('leaves keys that do not select alone, held or not', () => {
    expect(isHeldSelectionKey(' ', true)).toBe(false);
    expect(isHeldSelectionKey('Tab', true)).toBe(false);
    expect(isHeldSelectionKey('a', true)).toBe(false);
  });
});
