// api.js — WaniKani API wrapper

import { getState } from './state.js';

const WK_API = 'https://api.wanikani.com/v2';
const WK_REV = '20170710';

async function wkFetch(endpoint) {
  const url = endpoint.startsWith('http') ? endpoint : `${WK_API}${endpoint}`;
  const res = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${getState().apiKey}`,
      'Wanikani-Revision': WK_REV
    }
  });
  if (!res.ok) {
    if (res.status === 401) throw new Error('Invalid API token. Check your WaniKani settings.');
    if (res.status === 429) throw new Error('Rate limited by WaniKani. Try again in a minute.');
    throw new Error(`WaniKani API error ${res.status}`);
  }
  return res.json();
}

async function wkFetchAll(endpoint, onProgress) {
  const out = [];
  let url = endpoint.startsWith('http') ? endpoint : `${WK_API}${endpoint}`;
  while (url) {
    const data = await wkFetch(url);
    out.push(...data.data);
    if (onProgress) onProgress(out.length, data.total_count);
    url = data.pages?.next_url;
  }
  return out;
}

// ============ SLIM PROJECTIONS ============
// Trim WaniKani response objects to only the fields we use, so we fit in localStorage.

function slimUser(u) { return { id: u.id, username: u.username, level: u.level }; }
function slimSummary(s) {
  return {
    reviews: (s.reviews || []).slice(0, 1).map(r => ({ subject_ids: r.subject_ids })),
    lessons: (s.lessons || []).slice(0, 1).map(l => ({ subject_ids: l.subject_ids }))
  };
}
function slimLevel(l) {
  return {
    level: l.level, created_at: l.created_at, unlocked_at: l.unlocked_at,
    passed_at: l.passed_at, abandoned_at: l.abandoned_at
  };
}
function slimAssignment(a) {
  return {
    id: a.id, subject_id: a.data.subject_id, subject_type: a.data.subject_type,
    srs_stage: a.data.srs_stage, available_at: a.data.available_at
  };
}
function slimReviewStat(s) {
  return {
    id: s.id, subject_id: s.data.subject_id,
    meaning_correct: s.data.meaning_correct, meaning_incorrect: s.data.meaning_incorrect,
    reading_correct: s.data.reading_correct, reading_incorrect: s.data.reading_incorrect,
    data_updated_at: s.data_updated_at  // last time this item was reviewed — used for activity heatmap
  };
}
function slimSubject(s) {
  return {
    id: s.id, characters: s.data.characters, level: s.data.level,
    meanings: (s.data.meanings || []).map(m => ({ meaning: m.meaning, primary: m.primary })),
    readings: (s.data.readings || []).map(r => ({ reading: r.reading, type: r.type, primary: r.primary }))
  };
}
function slimReview(r) { return { created_at: r.data.created_at }; }

export async function syncAll(onProgress = () => {}) {
  onProgress('user', 'Fetching profile…');
  const userResp = await wkFetch('/user');
  const summaryResp = await wkFetch('/summary');

  onProgress('levels', 'Loading level history…');
  const levels = await wkFetchAll('/level_progressions');

  onProgress('assignments', 'Loading SRS data…');
  const assignments = await wkFetchAll('/assignments?subject_types=kanji,vocabulary&hidden=false',
    (n, total) => onProgress('assignments', `${n}${total ? ' / ' + total : ''} items…`));

  onProgress('reviewStats', 'Loading review statistics…');
  const reviewStats = await wkFetchAll('/review_statistics?subject_types=kanji,vocabulary&hidden=false',
    (n, total) => onProgress('reviewStats', `${n}${total ? ' / ' + total : ''} stats…`));

  onProgress('subjects', 'Loading kanji & vocab subjects…');
  const userLevel = userResp.data.level;
  const levelsStr = Array.from({length: userLevel}, (_, i) => i + 1).join(',');
  const kanjiSubjects = await wkFetchAll(`/subjects?types=kanji&levels=${levelsStr}`,
    (n, total) => onProgress('subjects', `${n}${total ? ' / ' + total : ''} kanji…`));
  const vocabSubjects = await wkFetchAll(`/subjects?types=vocabulary&levels=${levelsStr}`,
    (n, total) => onProgress('subjects', `${n}${total ? ' / ' + total : ''} vocab…`));

  // Reviews history — fetch ALL (the updated_after filter returns empty on some accounts).
  // With slim projection (just created_at), even 10k+ reviews fits in localStorage fine.
  onProgress('reviews', 'Loading review history…');
  let reviews = [];
  try {
    reviews = await wkFetchAll('/reviews',
      (n) => onProgress('reviews', `${n} reviews loaded…`));
    console.log(`[Shinchoku] Reviews loaded: ${reviews.length} entries`);
    if (reviews.length > 0) {
      const sorted = reviews.map(r => r.data.created_at).sort();
      console.log(`[Shinchoku] Reviews date range: ${sorted[0].slice(0,10)} → ${sorted[sorted.length-1].slice(0,10)}`);
    }
  } catch (e) {
    console.warn('[Shinchoku] Reviews fetch failed (sync continues without streak data):', e.message);
  }

  return {
    user: slimUser(userResp.data),
    summary: slimSummary(summaryResp.data),
    levels: levels.map(l => slimLevel(l.data)),
    assignments: assignments.map(slimAssignment),
    reviewStats: reviewStats.map(slimReviewStat),
    kanjiSubjects: kanjiSubjects.map(slimSubject),
    vocabSubjects: vocabSubjects.map(slimSubject),
    reviews: reviews.map(slimReview),
    syncedAt: new Date().toISOString()
  };
}

// Average days per level over the last 5 passed levels, or null if there are none.
// Skips levels undone by a WaniKani reset: either marked abandoned, or followed by a
// later entry for the same or a lower level (levels only go down after a reset).
export function averageDaysPerLevel(levels) {
  const startedAt = l => new Date(l.created_at || l.unlocked_at || 0).getTime();
  const passed = levels
    .filter(l => l.passed_at && l.unlocked_at && !l.abandoned_at)
    .filter(l => !levels.some(o => o.level <= l.level && startedAt(o) > startedAt(l)))
    .sort((a, b) => new Date(a.passed_at) - new Date(b.passed_at))
    .slice(-5);
  if (!passed.length) return null;
  const days = passed.map(l => (new Date(l.passed_at) - new Date(l.unlocked_at)) / 86400000);
  return days.reduce((a, b) => a + b, 0) / days.length;
}

// SRS stage helpers
export const SRS_STAGES = {
  1: 'apprentice', 2: 'apprentice', 3: 'apprentice', 4: 'apprentice',
  5: 'guru', 6: 'guru',
  7: 'master',
  8: 'enlightened',
  9: 'burned'
};
export const SRS_BUCKETS = ['apprentice', 'guru', 'master', 'enlightened', 'burned'];
export const SRS_COLORS = {
  apprentice: 'var(--apprentice)',
  guru: 'var(--guru)',
  master: 'var(--master)',
  enlightened: 'var(--enlight)',
  burned: 'var(--burned)'
};
