// api.js — helpers for WaniKani data (the sync itself is in worker/wanikani.js)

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
