// state.js — the study data document: sessions, milestones, grammar and settings

import { json } from './http.js';

const MAX_BYTES = 1_000_000; // D1 allows 2 MB per row
const KEYS = ['manual', 'identity', 'jlptDate', 'examLevel', 'wkTarget', 'tobiraBook', 'lang', 'theme'];

export async function readState(env) {
  const row = await env.DB.prepare('SELECT version, data FROM app_state WHERE id = 1').first();
  return row ? `{"version":${row.version},"state":${row.data}}` : '{"version":0,"state":null}';
}

// `base` is the version the browser last saw. If another device saved since then,
// nothing is written and the current data comes back so the browser can merge.
export async function writeState(request, env) {
  const text = await request.text();
  if (text.length > MAX_BYTES) return json({ error: 'too_large' }, 413);
  let body;
  try { body = JSON.parse(text); } catch { return json({ error: 'bad_request' }, 400); }
  const { base, state } = body || {};
  if (!Number.isInteger(base) || !state?.manual || typeof state.manual !== 'object') return json({ error: 'bad_request' }, 400);

  const data = JSON.stringify(Object.fromEntries(KEYS.filter(k => k in state).map(k => [k, state[k]])));
  const row = await env.DB.prepare(`
    INSERT INTO app_state (id, version, data, updated_at) SELECT 1, 1, ?1, ?2 WHERE ?3 = 0 OR EXISTS (SELECT 1 FROM app_state)
    ON CONFLICT (id) DO UPDATE SET version = version + 1, data = excluded.data, updated_at = excluded.updated_at
      WHERE app_state.version = ?3
    RETURNING version`).bind(data, new Date().toISOString(), base).first();
  if (!row) return json(await readState(env), 409);
  return json({ version: row.version });
}
