// Keeps the exact mutation patches reproducible (Wave 1 retro W1-3): every
// mutant's pattern must still occur exactly once in today's physics source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MUTANTS, PHYSICS_DIR, applyMutant } from '../mutation-probe.mjs';

const root = new URL('../../', import.meta.url);

test('the probe keeps the 40 original mutants, in order', () => {
  assert.equal(MUTANTS.length, 40);
  MUTANTS.forEach(([name], i) => assert.match(name, new RegExp(`^M${i + 1} `)));
});

for (const mutant of MUTANTS) {
  test(`${mutant[0]}: its pattern occurs exactly once and changes the source`, () => {
    const source = readFileSync(new URL(`${PHYSICS_DIR}${mutant[1]}`, root), 'utf8');
    const mutated = applyMutant(source, mutant);
    assert.notEqual(mutated, source);
  });
}

test('applyMutant refuses an ambiguous or missing pattern', () => {
  assert.throws(() => applyMutant('a a', ['Mx', 'f', 'a', 'b']), /found 2 times/);
  assert.throws(() => applyMutant('a', ['Mx', 'f', 'z', 'b']), /found 0 times/);
});
