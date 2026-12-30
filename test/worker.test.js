import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassphrase, checkPassphrase } from '../worker/passphrase.js';
import { createToken, readToken, addressKey, isConfigured } from '../worker/auth.js';
import { countReviewDays } from '../worker/wanikani.js';

const env = { COOKIE_KEY: 'k'.repeat(40), PASSPHRASE_HASH: 'h1' };

test('passphrase hashes are salted and checked', async () => {
  const [a, b] = await Promise.all([hashPassphrase('七転び八起き', 1000), hashPassphrase('七転び八起き', 1000)]);
  assert.notEqual(a, b);
  assert.equal(await checkPassphrase('七転び八起き', a + '\n'), true);
  assert.equal(await checkPassphrase('七転び八起', a), false);
});

test('session tokens expire after 90 days and cannot be changed', async () => {
  const day = 86400000, now = Date.now();
  const token = await createToken(env, 3, now);
  assert.deepEqual(await readToken(env, token, now + 89 * day), { version: 3 });
  assert.equal(await readToken(env, token, now + 91 * day), null);
  assert.equal(await readToken(env, token.replace('.3.', '.4.'), now), null);
  assert.equal(await readToken({ ...env, PASSPHRASE_HASH: 'h2' }, token, now), null);
  for (const bad of ['', undefined, 'a.b.c', '1.1.' + '0'.repeat(64)]) assert.equal(await readToken(env, bad, now), null);
});

test('missing secrets mean not configured', () => {
  assert.equal(isConfigured({}), false);
  assert.equal(isConfigured({ ...env, COOKIE_KEY: 'short' }), false);
  assert.equal(isConfigured(env), true);
});

test('IPv6 addresses are limited per /64', () => {
  assert.equal(addressKey('2001:db8:1:2:aaaa::1'), addressKey('2001:0db8:1:2::2'));
  assert.notEqual(addressKey('2001:db8:1:2::1'), addressKey('2001:db8:1:3::1'));
  assert.equal(addressKey('203.0.113.7'), '203.0.113.7');
});

test('a review at 9 PM Eastern counts for that day', () => {
  const at = data_updated_at => ({ data_updated_at });
  assert.deepEqual(countReviewDays(
    [at('2027-03-11T02:00:00.000000Z'), at('2027-03-11T02:00:30.000000Z'), at('2027-03-11T14:00:00.000000Z'), at(null)],
    'America/New_York'), { '2027-03-10': 2, '2027-03-11': 1 });
});
