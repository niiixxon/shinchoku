// wanikani.js — WaniKani sync. The API token never leaves the Worker.
//
// Each part is synced by its own request because the free plan allows 10 ms of
// CPU per request, and WaniKani responses are large.

const WK_REV = '20170710';
const LEVELS_PER_RUN = { kanji: 8, vocabulary: 3 };

const apiBase = env => env.WANIKANI_API || 'https://api.wanikani.com/v2';

export class SyncError extends Error {}

async function wkFetch(env, pathOrUrl) {
  if (!env.WANIKANI_TOKEN) throw new SyncError('The WANIKANI_TOKEN secret is not set.');
  const url = pathOrUrl.startsWith('/') ? apiBase(env) + pathOrUrl : pathOrUrl;
  if (!url.startsWith(apiBase(env) + '/')) throw new SyncError('Unexpected WaniKani address');
  const res = await fetch(url, {
    headers: { 'Authorization': `Bearer ${env.WANIKANI_TOKEN.trim()}`, 'Wanikani-Revision': WK_REV }
  });
  if (res.ok) return res.json();
  if (res.status === 401) throw new SyncError('WaniKani rejected the API token. Update the WANIKANI_TOKEN secret.');
  if (res.status === 429) throw new SyncError('Rate limited by WaniKani. Try again in a minute.');
  throw new SyncError(`WaniKani API error ${res.status}`);
}

async function wkFetchAll(env, path, slim) {
  const out = [];
  for (let url = path; url;) {
    const page = await wkFetch(env, url);
    for (const item of page.data) out.push(slim(item));
    url = page.pages?.next_url;
  }
  return out;
}

// ---- Keep only the fields the app uses ----
const slimSummary = s => ({
  reviews: (s.reviews || []).slice(0, 1).map(r => ({ subject_ids: r.subject_ids })),
  lessons: (s.lessons || []).slice(0, 1).map(l => ({ subject_ids: l.subject_ids }))
});
const slimLevel = ({ data: l }) => ({
  level: l.level, created_at: l.created_at, unlocked_at: l.unlocked_at,
  passed_at: l.passed_at, abandoned_at: l.abandoned_at
});
const slimAssignment = a => ({
  id: a.id, subject_id: a.data.subject_id, subject_type: a.data.subject_type,
  srs_stage: a.data.srs_stage, available_at: a.data.available_at
});
const slimReviewStat = s => ({
  id: s.id, subject_id: s.data.subject_id,
  meaning_correct: s.data.meaning_correct, meaning_incorrect: s.data.meaning_incorrect,
  reading_correct: s.data.reading_correct, reading_incorrect: s.data.reading_incorrect,
  data_updated_at: s.data_updated_at // last time this item was reviewed
});
const slimSubject = s => ({
  id: s.id, characters: s.data.characters, level: s.data.level,
  meanings: (s.data.meanings || []).map(m => ({ meaning: m.meaning, primary: m.primary })),
  readings: (s.data.readings || []).map(r => ({ reading: r.reading, type: r.type, primary: r.primary }))
});

function saveCache(env, part, data) {
  return env.DB.prepare('INSERT OR REPLACE INTO wk_cache (part, data, synced_at) VALUES (?, ?, ?)')
    .bind(part, JSON.stringify(data), new Date().toISOString()).run();
}

// ---- Parts ----
async function syncProfile(env) {
  const [user, summary, levels] = await Promise.all([
    wkFetch(env, '/user'), wkFetch(env, '/summary'), wkFetchAll(env, '/level_progressions', slimLevel)
  ]);
  const { id, username, level } = user.data;
  await saveCache(env, 'profile', { user: { id, username, level }, summary: slimSummary(summary.data), levels });
}

async function syncAssignments(env) {
  await saveCache(env, 'assignments',
    await wkFetchAll(env, '/assignments?subject_types=kanji,vocabulary&hidden=false', slimAssignment));
}

// Counts items by the local day they were last reviewed.
export function countReviewDays(stats, timeZone) {
  const format = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const dayOfMinute = new Map(); // formatting is slow, and reviews come in bursts
  const counts = {};
  for (const { data_updated_at: at } of stats) {
    if (!at) continue;
    const minute = at.slice(0, 16);
    if (!dayOfMinute.has(minute)) dayOfMinute.set(minute, format.format(new Date(at)));
    const day = dayOfMinute.get(minute);
    counts[day] = (counts[day] || 0) + 1;
  }
  return counts;
}

async function syncReviewStats(env) {
  const stats = await wkFetchAll(env, '/review_statistics?subject_types=kanji,vocabulary&hidden=false', slimReviewStat);
  await saveCache(env, 'reviewStats', stats);
  await env.DB.prepare(`
    INSERT INTO review_days (date, items) SELECT key, value FROM json_each(?) WHERE true
    ON CONFLICT (date) DO UPDATE SET items = max(items, excluded.items)`)
    .bind(JSON.stringify(countReviewDays(stats, env.TIMEZONE))).run();
}

// Fetches the next few missing levels. Returns true if there are more to fetch.
async function syncSubjects(env, type) {
  const level = await env.DB.prepare(`SELECT json_extract(data, '$.user.level') AS level FROM wk_cache WHERE part = 'profile'`).first('level');
  if (!level) throw new SyncError('Sync the profile first.');
  const { results } = await env.DB.prepare('SELECT level FROM wk_subjects WHERE type = ?').bind(type).all();
  const have = new Set(results.map(r => r.level));
  const missing = Array.from({ length: level }, (_, i) => i + 1).filter(l => !have.has(l));
  const batch = missing.slice(0, LEVELS_PER_RUN[type]);
  if (!batch.length) return false;

  const subjects = await wkFetchAll(env, `/subjects?types=${type}&levels=${batch.join(',')}`, slimSubject);
  const insert = env.DB.prepare('INSERT OR REPLACE INTO wk_subjects (type, level, data) VALUES (?, ?, ?)');
  await env.DB.batch(batch.map(l => insert.bind(type, l, JSON.stringify(subjects.filter(s => s.level === l)))));
  return missing.length > batch.length;
}

const PARTS = {
  profile: syncProfile,
  assignments: syncAssignments,
  reviewStats: syncReviewStats,
  kanji: env => syncSubjects(env, 'kanji'),
  vocabulary: env => syncSubjects(env, 'vocabulary')
};

export const isPart = name => Object.hasOwn(PARTS, name);

export async function syncPart(env, name) {
  return Boolean(await PARTS[name](env));
}

// Everything the pages need, as JSON text. The stored JSON is joined without
// parsing it, to save CPU. `wk` is null until the first full sync.
export async function readWaniKani(env) {
  const [cache, subjects, days] = await env.DB.batch([
    env.DB.prepare('SELECT part, data, synced_at FROM wk_cache'),
    env.DB.prepare(`SELECT type, data FROM wk_subjects WHERE level <=
      (SELECT json_extract(data, '$.user.level') FROM wk_cache WHERE part = 'profile') ORDER BY level`),
    env.DB.prepare('SELECT date, items FROM review_days')
  ]);
  const parts = Object.fromEntries(cache.results.map(r => [r.part, r]));
  const reviewDays = JSON.stringify(Object.fromEntries(days.results.map(r => [r.date, r.items])));
  if (!parts.profile || !parts.assignments || !parts.reviewStats) return 'null';

  const join = type => `[${subjects.results.filter(r => r.type === type).map(r => r.data.slice(1, -1)).filter(Boolean).join(',')}]`;
  const syncedAt = [parts.profile, parts.assignments, parts.reviewStats].map(p => p.synced_at).sort()[0];
  return `${parts.profile.data.slice(0, -1)},"assignments":${parts.assignments.data},"reviewStats":${parts.reviewStats.data},` +
    `"kanjiSubjects":${join('kanji')},"vocabSubjects":${join('vocabulary')},"reviewDays":${reviewDays},"syncedAt":"${syncedAt}"}`;
}
