// auth.js — signed session cookie, sign-in and guess limiting

import { checkPassphrase } from './passphrase.js';
import { json } from './http.js';

const COOKIE = '__Host-session';
const SESSION_SECONDS = 90 * 24 * 60 * 60;
const MAX_GUESSES = 5;
const WINDOW_MS = 15 * 60 * 1000; // both the counting window and the block

const encoder = new TextEncoder();

export function isConfigured(env) {
  return Boolean(env.PASSPHRASE_HASH && env.COOKIE_KEY && env.COOKIE_KEY.trim().length >= 32);
}

// The passphrase hash is part of the key, so changing the passphrase signs everyone out.
function cookieKey(env) {
  return crypto.subtle.importKey('raw', encoder.encode(`${env.COOKIE_KEY.trim()}|${env.PASSPHRASE_HASH.trim()}`),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

function cookieHeader(value, maxAge) {
  return `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;
}

async function sessionVersion(env) {
  return env.DB.prepare('SELECT session_version FROM auth WHERE id = 1').first('session_version');
}

export async function createToken(env, version, now = Date.now()) {
  const payload = `${Math.floor(now / 1000) + SESSION_SECONDS}.${version}`;
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await cookieKey(env), encoder.encode(payload)));
  return `${payload}.${[...sig].map(b => b.toString(16).padStart(2, '0')).join('')}`;
}

export async function readToken(env, token, now = Date.now()) {
  const m = /^(\d{1,12})\.(\d{1,9})\.([0-9a-f]{64})$/.exec(token || '');
  if (!m) return null;
  const sig = Uint8Array.from(m[3].match(/../g), h => parseInt(h, 16));
  const ok = await crypto.subtle.verify('HMAC', await cookieKey(env), sig, encoder.encode(`${m[1]}.${m[2]}`));
  if (!ok || Number(m[1]) * 1000 <= now) return null;
  return { version: Number(m[2]) };
}

export async function isSignedIn(request, env) {
  const cookies = (request.headers.get('Cookie') || '').split(/;\s*/);
  const value = cookies.find(c => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  const session = await readToken(env, value);
  return session !== null && session.version === await sessionVersion(env);
}

// One IPv6 customer controls a whole /64, so count that as one address.
export function addressKey(ip) {
  if (!ip) return 'unknown';
  if (!ip.includes(':') || ip.includes('.')) return ip;
  const [head, tail] = ip.toLowerCase().split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array(8 - left.length - right.length).fill('0'), ...right];
  return groups.slice(0, 4).map(g => g.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

// Counts the guess BEFORE checking it, in one atomic statement, so parallel
// requests can't get extra guesses. Returns false while the address is blocked.
async function reserveGuess(env, ip, now) {
  const row = await env.DB.prepare(`
    INSERT INTO login_attempts (ip, fails, window_start, blocked_until) VALUES (?1, 1, ?2, 0)
    ON CONFLICT (ip) DO UPDATE SET
      fails         = CASE WHEN blocked_until > 0 OR window_start <= ?2 - ?3 THEN 1 ELSE fails + 1 END,
      window_start  = CASE WHEN blocked_until > 0 OR window_start <= ?2 - ?3 THEN ?2 ELSE window_start END,
      blocked_until = CASE WHEN blocked_until = 0 AND window_start > ?2 - ?3 AND fails + 1 >= ?4 THEN ?2 + ?3 ELSE 0 END
    WHERE blocked_until <= ?2
    RETURNING fails`).bind(ip, now, WINDOW_MS, MAX_GUESSES).first();
  return row !== null;
}

export async function signIn(request, env) {
  const body = await request.text();
  let passphrase;
  try { passphrase = body.length <= 2000 ? JSON.parse(body).passphrase : null; } catch { passphrase = null; }
  if (typeof passphrase !== 'string' || !passphrase) return json({ error: 'bad_request' }, 400);

  const ip = addressKey(request.headers.get('CF-Connecting-IP'));
  if (!await reserveGuess(env, ip, Date.now())) return json({ error: 'blocked' }, 429);
  if (!await checkPassphrase(passphrase, env.PASSPHRASE_HASH)) return json({ error: 'wrong' }, 401);

  await env.DB.prepare('DELETE FROM login_attempts WHERE ip = ?').bind(ip).run();
  const token = await createToken(env, await sessionVersion(env));
  return json({ ok: true }, 200, { 'Set-Cookie': cookieHeader(token, SESSION_SECONDS) });
}

export async function signOut(env, allDevices) {
  if (allDevices) await env.DB.prepare('UPDATE auth SET session_version = session_version + 1 WHERE id = 1').run();
  return json({ ok: true }, 200, { 'Set-Cookie': cookieHeader('', 0) });
}

export function clearOldAttempts(env) {
  return env.DB.prepare('DELETE FROM login_attempts WHERE window_start < ?').bind(Date.now() - 24 * 60 * 60 * 1000).run();
}
