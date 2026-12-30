// passages.js — reading passages: asks Claude for them, saves them, and limits how many a day.
// The API key never leaves the Worker.

import Anthropic from '@anthropic-ai/sdk';
import { json } from './http.js';
import { SCHEMA, SYSTEM, MAX_OWN_TEXT, writePrompt, ownPrompt, readRequest, checkQuiz } from './quiz.js';

export const PER_DAY = 10;
const DEFAULT_MODEL = 'claude-haiku-5-5';
const MAX_TOKENS = 12000; // thinking counts towards this too
const TIMEOUT = 90000;

// `code` picks the message the app shows; see passageError in public/js/passages.js
class PassageError extends Error {
  constructor(code, detail = '') { super(detail || code); this.code = code; this.detail = detail; }
}

const localDay = env => new Intl.DateTimeFormat('en-CA', { timeZone: env.TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

// ---- Asking Claude ----
async function ask(client, env, prompt) {
  const message = await client.messages.create({
    model: env.CLAUDE_MODEL || DEFAULT_MODEL,
    max_tokens: MAX_TOKENS,
    system: SYSTEM,
    messages: [{ role: 'user', content: prompt }],
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } }
  });
  console.log(JSON.stringify({ claude: message.model, stop: message.stop_reason, input: message.usage.input_tokens, output: message.usage.output_tokens }));
  if (message.stop_reason === 'refusal') throw new PassageError('refused');
  if (message.stop_reason !== 'end_turn') return null;
  try { return JSON.parse(message.content.filter(b => b.type === 'text').at(-1).text); } catch { return null; }
}

// Problems a second try can't fix
function permanent(e) {
  if (e instanceof PassageError) return e;
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return new PassageError('key_rejected');
  if (e instanceof Anthropic.NotFoundError) return new PassageError('model_not_found');
  // Out of credits and spend limits arrive here; Claude's own message says which
  if (e instanceof Anthropic.APIError && (e.status === 400 || e.status === 402)) return new PassageError('request_refused', e.apiMessage || '');
  return null;
}

// Two tries at most. The second one is told what was wrong with the first.
export async function generate(env, request, recent = []) {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY.trim(), baseURL: env.CLAUDE_API || undefined, maxRetries: 0, timeout: TIMEOUT });
  const prompt = request.own ? ownPrompt(request.own) : writePrompt({ ...request, recent });
  let problems = [], spare = null, answered = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await ask(client, env, problems.length ? `${prompt}\n\nAn earlier draft was rejected for these reasons, so make sure of them this time:\n- ${problems.join('\n- ')}` : prompt);
      answered = true;
      if (!raw) { problems = ['The answer was cut off. Keep it shorter.']; continue; }
      const { passage, errors, wishes } = checkQuiz(raw, request);
      if (!errors.length && !wishes.length) return passage;
      if (!errors.length) spare = passage;
      problems = [...errors, ...wishes];
      console.log(JSON.stringify({ rejected: problems }));
    } catch (e) {
      const known = permanent(e);
      if (known) { if (spare) break; throw known; }
      if (!(e instanceof Anthropic.APIError)) throw e;
      console.log(JSON.stringify({ claudeError: e.status ?? e.name }));
    }
  }
  if (spare) return spare; // usable, just not a perfect fit
  throw new PassageError(answered ? 'bad_quiz' : 'unreachable');
}

// ---- Routes ----
const publicRow = ({ id, day, source, title, result }) => ({ id, day, source, title, result: result ? JSON.parse(result) : null });

async function listPassages(env) {
  const [rows, used] = await env.DB.batch([
    env.DB.prepare('SELECT id, day, source, title, result FROM passages ORDER BY id DESC LIMIT 60'),
    env.DB.prepare('SELECT used FROM claude_days WHERE day = ?').bind(localDay(env))
  ]);
  return json({ ready: Boolean(env.ANTHROPIC_API_KEY), left: Math.max(0, PER_DAY - (used.results[0]?.used || 0)), passages: rows.results.map(publicRow) });
}

async function onePassage(env, id) {
  const row = await env.DB.prepare('SELECT * FROM passages WHERE id = ?').bind(id).first();
  return row ? json({ ...publicRow(row), ...JSON.parse(row.data) }) : json({ error: 'not_found' }, 404);
}

async function createPassage(request, env) {
  let body;
  try { body = JSON.parse(await request.text()); } catch { return json({ error: 'bad_request' }, 400); }
  const wanted = readRequest(body);
  if (typeof body?.text === 'string' && (wanted.own.length < 20 || wanted.own.length > MAX_OWN_TEXT || !/[ぁ-ん]/.test(wanted.own))) return json({ error: 'bad_text' }, 400);
  if (!env.ANTHROPIC_API_KEY) return json({ error: 'no_key' }, 503);

  // Taken before asking, so that two requests at once can't pass the limit
  const day = localDay(env);
  const slot = await env.DB.prepare(`INSERT INTO claude_days (day, used) VALUES (?1, 1)
    ON CONFLICT (day) DO UPDATE SET used = used + 1 WHERE used < ?2 RETURNING used`).bind(day, PER_DAY).first();
  if (!slot) return json({ error: 'daily_limit' }, 429);

  try {
    const { results } = await env.DB.prepare(`SELECT title FROM passages WHERE source = 'claude' ORDER BY id DESC LIMIT 8`).all();
    const passage = await generate(env, wanted, results.map(r => r.title));
    const source = wanted.own ? 'own' : 'claude';
    const row = await env.DB.prepare('INSERT INTO passages (day, source, title, data) VALUES (?, ?, ?, ?) RETURNING id')
      .bind(day, source, passage.title, JSON.stringify(passage)).first();
    return json({ id: row.id, day, source, result: null, ...passage });
  } catch (e) {
    if (!(e instanceof PassageError)) throw e;
    // A rejected quiz was paid for, so it counts towards the limit. The rest cost little or nothing.
    if (e.code !== 'bad_quiz') await env.DB.prepare('UPDATE claude_days SET used = used - 1 WHERE day = ? AND used > 0').bind(day).run();
    return json({ error: e.code, detail: e.detail }, 502);
  }
}

// The first result stays: answers can't be changed afterwards
async function saveResult(request, env, id) {
  let body;
  try { body = JSON.parse(await request.text()); } catch { return json({ error: 'bad_request' }, 400); }
  const answers = body?.answers;
  if (!Array.isArray(answers) || answers.length > 4 || !answers.every(a => Number.isInteger(a) && a >= 0 && a < 4)) return json({ error: 'bad_request' }, 400);
  const recall = typeof body.recall === 'string' ? body.recall.slice(0, 1000) : '';
  await env.DB.prepare('UPDATE passages SET result = ? WHERE id = ? AND result IS NULL').bind(JSON.stringify({ day: localDay(env), recall, answers }), id).run();
  return json({ ok: true });
}

export async function passagesApi(request, env, ctx, pathname) {
  const [, id, action] = pathname.match(/^\/api\/passages(?:\/(\d{1,9})(\/result)?)?$/) || [];
  const { method } = request;
  if (pathname === '/api/passages') {
    if (method === 'GET') return listPassages(env);
    if (method === 'POST') {
      // If the phone goes to sleep, Cloudflare still allows about 30 seconds to finish and save
      const work = createPassage(request, env);
      ctx?.waitUntil(work.catch(() => {}));
      return work;
    }
  } else if (id && !action && method === 'GET') return onePassage(env, Number(id));
  else if (id && action && method === 'POST') return saveResult(request, env, Number(id));
  return json({ error: 'not_found' }, 404);
}
