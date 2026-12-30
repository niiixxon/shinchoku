// merge.js — cleans and combines study data without duplicates.
// Used by Import, and when two devices saved at the same time.

import { parseLocalDate, toLocalISO, safeImageUrl } from './utils.js';
import { cleanProgress, mergeProgress, totalAnswers } from './drill.js';
import { cleanMistakes, mergeMistakes } from './mistakes.js';
import { cleanLookups, mergeLookups, cleanKnown, mergeKnown, cleanFixes } from './reading.js';

const text = (v, max) => (typeof v === 'string' ? v : '').slice(0, max);
const list = v => (Array.isArray(v) ? v : []);
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);

function cleanDate(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = parseLocalDate(v);
  return isNaN(d) ? null : toLocalISO(d);
}

// Ids go into HTML attributes. An item without a usable one gets an id made from
// its content, so importing the same file twice still finds the duplicate.
function cleanId(id, prefix, content) {
  if (typeof id === 'string' && /^[\w-]{1,40}$/.test(id)) return id;
  let h = 5381;
  for (const c of content) h = (h * 33 + c.codePointAt(0)) >>> 0;
  return prefix + 'x' + h.toString(36);
}

export function cleanManual(raw) {
  const m = isObject(raw) ? raw : {};
  return {
    grammar: list(m.grammar).filter(g => isObject(g) && text(g.name, 100)).map(g => ({
      name: text(g.name, 100), date: cleanDate(g.date) || '', level: text(g.level, 10)
    })),
    tobira: { done: list(m.tobira?.done).filter(n => Number.isInteger(n) && n >= 0 && n < 20) },
    milestones: list(m.milestones).filter(x => isObject(x) && text(x.title, 500)).map(x => ({
      id: cleanId(x.id, 'm', `${x.date}|${x.title}`), title: text(x.title, 500), date: cleanDate(x.date) || ''
    })),
    sessions: list(m.sessions), // unused since v2, kept as it is
    studyLog: list(m.studyLog).filter(e => isObject(e) && cleanDate(e.date) && Number(e.minutes) >= 1).map(e => ({
      id: cleanId(e.id, 's', `${e.date}|${e.minutes}|${e.category}|${e.note}`),
      date: e.date, minutes: Math.min(1440, Math.round(Number(e.minutes))),
      category: /^[\w-]{1,20}$/.test(e.category) ? e.category : 'other', note: text(e.note, 1000)
    })),
    studyDays: list(m.studyDays).map(cleanDate).filter(Boolean),
    conjugation: cleanProgress(m.conjugation),
    mistakes: cleanMistakes(m.mistakes),
    lookups: cleanLookups(m.lookups),
    known: cleanKnown(m.known),
    fixes: cleanFixes(m.fixes)
  };
}

// Everything in `current` stays; items from `incoming` are added if they're new.
export function mergeManual(current, incoming) {
  const a = cleanManual(current), b = cleanManual(incoming);
  const union = (x, y, key) => {
    const seen = new Set();
    return [...x, ...y].filter(item => !seen.has(key(item)) && seen.add(key(item)));
  };
  return {
    grammar: union(a.grammar, b.grammar, g => g.name),
    tobira: { done: union(a.tobira.done, b.tobira.done, n => n).sort((x, y) => x - y) },
    milestones: union(a.milestones, b.milestones, x => x.id),
    sessions: union(a.sessions, b.sessions, x => JSON.stringify(x)),
    studyLog: union(a.studyLog, b.studyLog, x => x.id),
    studyDays: union(a.studyDays, b.studyDays, d => d).sort(),
    conjugation: mergeProgress(a.conjugation, b.conjugation),
    mistakes: mergeMistakes(a.mistakes, b.mistakes),
    lookups: mergeLookups(a.lookups, b.lookups),
    known: mergeKnown(a.known, b.known),
    fixes: { ...a.fixes, ...b.fixes }
  };
}

export function hasStudyData(manual) {
  const m = cleanManual(manual);
  return [m.grammar, m.tobira.done, m.milestones, m.sessions, m.studyLog, m.studyDays, m.mistakes, m.lookups, Object.keys(m.known), Object.keys(m.fixes)].some(l => l.length > 0) || totalAnswers(m.conjugation) > 0;
}

// ---- Import ----

// v2 started every user with these 14 patterns, all dated 2026-05-01.
const PREFILLED = new Set(['てform', 'たいです', 'たくないです', 'つもりです', 'ので', 'たり〜たりします', 'になっています',
  'の方がいい', 'ましょう', 'い-adj past (かった)', 'に vs で', 'てもいいです', 'てはいけません', 'なければなりません']);
export const isPrefilled = g => g.date === '2026-05-01' && PREFILLED.has(g.name);

// Reads an Export file. Throws if it isn't one.
export function readExport(fileText) {
  const raw = JSON.parse(fileText);
  if (!isObject(raw) || !isObject(raw.manual)) throw new Error('Not a Shinchoku export');
  const settings = {};
  if (isObject(raw.identity)) {
    settings.identity = {};
    for (const k of ['name', 'motto', 'mottoEn', 'target', 'targetEn']) settings.identity[k] = text(raw.identity[k], 200);
    settings.identity.avatar = safeImageUrl(raw.identity.avatar) || null;
  }
  if (cleanDate(raw.jlptDate)) settings.jlptDate = raw.jlptDate;
  if (/^N[1-5]$/.test(raw.examLevel)) settings.examLevel = raw.examLevel;
  if (Number.isInteger(raw.wkTarget) && raw.wkTarget >= 1 && raw.wkTarget <= 60) settings.wkTarget = raw.wkTarget;
  if (['1', '2', 'adv'].includes(raw.tobiraBook)) settings.tobiraBook = raw.tobiraBook;
  return { manual: cleanManual(raw.manual), settings };
}

// How many items the import would add, and how many are already here.
export function previewImport(current, incoming) {
  const before = mergeManual(current, {}), after = mergeManual(current, incoming);
  const count = (b, a, i) => ({ added: a - b, existing: i - (a - b) });
  const row = pick => count(pick(before).length, pick(after).length, pick(incoming).length);
  return {
    studyLog: row(m => m.studyLog), milestones: row(m => m.milestones), studyDays: row(m => m.studyDays),
    grammar: row(m => m.grammar), tobira: row(m => m.tobira.done),
    mistakes: row(m => m.mistakes),
    conjugation: count(...[before, after, incoming].map(m => totalAnswers(m.conjugation)))
  };
}
