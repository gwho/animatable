import { describe, expect, it } from 'vitest';
import type { ModuleId } from '../../../physics';
import { isModuleAnimating } from '../moduleActivity';

const MODULES: ModuleId[] = ['drag-strip', 'drivetrain', 'magnetic-field', 'reverse'];

describe('module animation gating', () => {
  it('single-module view: only the selected module animates, regardless of viewport', () => {
    for (const selected of MODULES) {
      for (const m of MODULES) {
        expect(isModuleAnimating(selected, m, true)).toBe(m === selected);
        expect(isModuleAnimating(selected, m, false)).toBe(m === selected);
      }
    }
  });

  it('overview: a module animates only while it is in the viewport', () => {
    for (const m of MODULES) {
      expect(isModuleAnimating('overview', m, true)).toBe(true);
      expect(isModuleAnimating('overview', m, false)).toBe(false);
    }
  });
});
