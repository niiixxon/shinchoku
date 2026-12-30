// passphrase.js — salted passphrase hashing (shared with scripts/hash-passphrase.mjs)
// Format: pbkdf2-sha256:<iterations>:<salt base64>:<hash base64>

const ITERATIONS = 100000; // the most Cloudflare Workers allows

const toB64 = bytes => btoa(String.fromCharCode(...bytes));
const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function derive(passphrase, salt, iterations) {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(passphrase.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256));
}

export async function hashPassphrase(passphrase, iterations = ITERATIONS) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2-sha256:${iterations}:${toB64(salt)}:${toB64(await derive(passphrase, salt, iterations))}`;
}

export async function checkPassphrase(passphrase, stored) {
  const [scheme, iterations, salt, hash] = stored.trim().split(':');
  if (scheme !== 'pbkdf2-sha256' || !hash) throw new Error('PASSPHRASE_HASH is not in the expected format');
  const expected = fromB64(hash);
  const actual = await derive(passphrase, fromB64(salt), Number(iterations));
  if (expected.length !== actual.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
  return diff === 0;
}
