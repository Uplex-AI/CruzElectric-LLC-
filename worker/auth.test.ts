import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, signSession, verifyPassword, verifySession } from './auth';

test('PBKDF2 hashes verify the right password only', async () => {
  const hash = await hashPassword('CruzAdmin2026!');
  assert.match(hash, /^pbkdf2\$120000\$/);
  assert.equal(await verifyPassword('CruzAdmin2026!', hash), true);
  assert.equal(await verifyPassword('wrong-password', hash), false);
});

test('signed sessions expire and reject tampering', async () => {
  const token = await signSession(
    { sub: 'user-1', email: 'admin@cruzelectricllc.com', name: 'Office', pv: '2026-12-11T00:00:00.000Z', exp: Math.floor(Date.now() / 1000) + 60 },
    'test-secret',
  );
  const payload = await verifySession(token, 'test-secret');
  assert.equal(payload?.sub, 'user-1');
  assert.equal(await verifySession(token, 'other-secret'), null);
  assert.equal(await verifySession(`${token}x`, 'test-secret'), null);
  const expired = await signSession(
    { sub: 'user-1', email: 'a@b.co', name: 'Office', pv: '1', exp: Math.floor(Date.now() / 1000) - 10 },
    'test-secret',
  );
  assert.equal(await verifySession(expired, 'test-secret'), null);
});
