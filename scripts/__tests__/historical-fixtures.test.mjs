/**
 * Historical fixtures (contract R20.6): structure, separation from current-model
 * expectations, and the loud failure of verify:historical without its commit.
 * The fixtures' numbers are checked against the course in each slice's number
 * test; regenerating them needs the pinned commit (npm run verify:historical).
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { FIXTURE_DIR, FIXTURES, compareResults, fixturePath, hasCommit, main } from '../verify-historical.mjs';

const files = readdirSync(FIXTURE_DIR).filter((f) => f.endsWith('.json'));

describe('historical fixtures: every file is declared and complete (R20.6)', () => {
  it('each JSON file in scripts/historical/ has a fixture definition, and each definition has a file', () => {
    assert.deepEqual(files.map((f) => f.replace(/\.json$/, '')).sort(), FIXTURES.map((f) => f.id).sort());
  });

  for (const fixture of FIXTURES) {
    it(`${fixture.id}: records SHA, params, step sizes, scenario, generation, results with units and verification`, () => {
      const record = JSON.parse(readFileSync(fixturePath(fixture.id), 'utf8'));
      assert.equal(record.id, fixture.id);
      assert.match(record.kind, /^historical fixture/);
      assert.match(record.sourceCommit, /^[0-9a-f]{40}$/);
      assert.equal(record.sourceCommit, fixture.sourceCommit);
      assert.equal(typeof record.params, 'object');
      assert.ok(Array.isArray(record.dtS) && record.dtS.length > 0 && record.dtS.every((x) => x > 0));
      assert.equal(record.stepsHz.length, record.dtS.length);
      record.stepsHz.forEach((hz, i) => assert.ok(Math.abs(hz * record.dtS[i] - 1) < 1e-12, `${hz} Hz vs dt ${record.dtS[i]}`));
      assert.ok(record.scenario.length > 20);
      assert.match(record.generation, /verify-historical\.mjs --write/);
      assert.ok(Array.isArray(record.verification) && record.verification.length >= 2);
      for (const [name, result] of Object.entries(record.results)) {
        assert.ok(typeof result.unit === 'string' && result.unit.length > 0, `${name} has a unit`);
      }
    });
  }
});

describe('verify:historical fails loudly', () => {
  it('without the pinned commit it exits 1 and says how to fetch it', async () => {
    const missing = '0'.repeat(40);
    assert.equal(hasCommit(missing), false);
    const errors = [];
    const original = console.error;
    console.error = (msg) => errors.push(String(msg));
    try {
      const code = await main([], [{ ...FIXTURES[0], sourceCommit: missing }]);
      assert.equal(code, 1);
    } finally {
      console.error = original;
    }
    assert.match(errors.join('\n'), new RegExp(`not available locally. Run: git fetch origin ${missing}`));
  });

  it('an unknown --write id exits 1', async () => {
    const original = console.error;
    console.error = () => {};
    try {
      assert.equal(await main(['--write', 'no-such-fixture']), 1);
    } finally {
      console.error = original;
    }
  });

  it('compareResults is exact: equal records pass, a last-bit change is reported', () => {
    const a = { q: { unit: 's', ice: [14.160275944783452] } };
    assert.deepEqual(compareResults(a, structuredClone(a)), []);
    const b = { q: { unit: 's', ice: [14.160275944783454] } };
    assert.equal(compareResults(a, b).length, 1);
    assert.match(compareResults(a, { q: { unit: 'ms', ice: [14.160275944783452] } })[0], /unit/);
  });
});
