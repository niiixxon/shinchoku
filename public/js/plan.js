// plan.js — what today's session contains, the weekly goal, and WaniKani advice

import { addDays } from './mistakes.js';
import { daysBetween } from './utils.js';
import { STEPS } from './lessons.js';
import { stepStatus, accuracy } from './drill.js';

export const LENGTHS = [5, 15, 30];
export const WEEKLY_GOAL = 5;

// Blocks in order. `minutes` is the most time a block takes; time it doesn't need goes to
// conjugation. `reading` says whether Read and quiz exists (Phase 4). `readLast` says
// whether the last 15-minute session was a reading one, so they alternate.
export function planSession(length, { reading = false, readLast = true } = {}) {
  if (length === 5) return [{ kind: 'mistakes', minutes: 3 }, { kind: 'conjugation', minutes: 2 }];
  if (length === 15) {
    return [{ kind: 'mistakes', minutes: 5 }, { kind: reading && !readLast ? 'reading' : 'conjugation', minutes: 10 }];
  }
  return [{ kind: 'mistakes', minutes: 5 }, { kind: 'conjugation', minutes: 10 }, { kind: 'reading', minutes: 15 }];
}

// The step being learned; once all are passed, the one with the lowest accuracy
export function stepToDrill(progress) {
  const current = STEPS[progress.unlocked - 1];
  if (!stepStatus(progress, current.id).done) return current;
  const score = s => accuracy(progress.steps[s.id]?.last) ?? 0;
  return STEPS.reduce((worst, s) => (score(s) < score(worst) ? s : worst));
}

// The last seven days, oldest first. `days` is anything with has(date).
export function lastWeek(days, today) {
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map(date => ({ date, studied: days.has(date) }));
  return { week, count: week.filter(d => d.studied).length };
}

// Whole days without study between the last active day and today
export function missedDays(dates, today) {
  const last = [...dates].filter(d => d < today).sort().at(-1);
  return last ? daysBetween(last, today) - 1 : 0;
}

export const lessonAdvice = (apprentice, reviews) => (apprentice > 100 || reviews > 50 ? [0, 0] : [5, 10]);

// Counts from the synced assignments keep working as reviews come due between syncs
export function waniKaniCounts(cache, now = Date.now()) {
  const due = cache.assignments.filter(a => a.srs_stage > 0 && a.srs_stage < 9 && a.available_at && new Date(a.available_at) <= now).length;
  return {
    apprentice: cache.assignments.filter(a => a.srs_stage >= 1 && a.srs_stage <= 4).length,
    reviews: Math.max(due, cache.summary?.reviews?.[0]?.subject_ids?.length || 0)
  };
}
