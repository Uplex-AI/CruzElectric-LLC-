import test from 'node:test';
import assert from 'node:assert/strict';
import { SCHEMA_STATEMENTS } from './schema';

test('schema statements are idempotent', () => {
  assert.ok(SCHEMA_STATEMENTS.length >= 6);
  for (const statement of SCHEMA_STATEMENTS) {
    assert.match(statement, /IF NOT EXISTS/);
    assert.doesNotMatch(statement, /DROP /i);
  }
});
