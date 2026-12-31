import assert from 'node:assert/strict';
import test from 'node:test';
import { runVerificationSuite } from '../src/db/selfChecks.js';

test('Virtualanum Connect PostgreSQL verification suite (20 checks)', async (t) => {
  const results = await runVerificationSuite();
  assert.equal(results.length, 20, 'Expected 20 verification checks');
  for (const r of results) {
    await t.test(`${r.id}: ${r.name}`, () => {
      assert.equal(r.passed, true, `${r.id} failed: ${r.detail}`);
    });
  }
});
