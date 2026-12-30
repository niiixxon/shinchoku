// activity.js — which days had study activity, from WaniKani, the session log and manual marks

import { getState } from './state.js';
import { toLocalISO } from './utils.js';

// date → { count, source }, where source is 'wk', 'log' or 'manual'
export function activityByDate() {
  const { cache, manual } = getState();
  const days = new Map();
  const add = (date, count, source) => {
    const day = days.get(date);
    if (day) day.count = Math.max(day.count, count);
    else days.set(date, { count, source });
  };

  // WaniKani only knows each item's last review, so older days lose items over
  // time. The Worker's daily snapshots (reviewDays) keep the highest count seen.
  const reviewed = new Map();
  (cache?.reviewStats || []).forEach(rs => {
    if (!rs.data_updated_at) return;
    const date = toLocalISO(new Date(rs.data_updated_at));
    reviewed.set(date, (reviewed.get(date) || 0) + 1);
  });
  reviewed.forEach((count, date) => add(date, count, 'wk'));
  Object.entries(cache?.reviewDays || {}).forEach(([date, count]) => add(date, count, 'wk'));

  (manual.studyLog || []).forEach(e => { if (e.date) add(e.date, 1, 'log'); });
  (manual.studyDays || []).forEach(date => add(date, 1, 'manual'));
  return days;
}

// Days in a row up to today. Today may still be empty without breaking the streak.
export function currentStreak(days = activityByDate()) {
  const d = new Date();
  if (!days.has(toLocalISO(d))) d.setDate(d.getDate() - 1);
  let streak = 0;
  while (days.has(toLocalISO(d))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}
