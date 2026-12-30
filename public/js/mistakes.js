// mistakes.js — the shared mistake list and its review schedule. No page code here.
//
// { id, type, item, form, sentence, reason, answers, options, step, due, n, misses, added, manual, gone }
// `item` is what was missed; `form` is for conjugation; `answers` for everything else.
// `options` turns the question into a choice, for quizzes on a passage.
// `due` is '' once the item has passed every review. `n` counts changes, so that when
// two devices disagree the one with more history wins.

import { FORM_NAMES } from './lessons.js';
import { findWord, SENTENCES } from './words.js';
import { normalize } from './drill.js';
import { parseLocalDate, toLocalISO } from './utils.js';

export const INTERVALS = [1, 3, 7, 14, 30]; // days
export const MAX_PER_DAY = 15;
const SPREAD_DAYS = 14;

export const TYPES = {
  conjugation: ['Conjugation', '活用'], word: ['Word', '言葉'], kanji: ['Kanji reading', '漢字の読み'],
  grammar: ['Grammar', '文法'], comprehension: ['Comprehension', '読解']
};

export function addDays(iso, days) {
  const d = parseLocalDate(iso);
  d.setDate(d.getDate() + days);
  return toLocalISO(d);
}

// The same item always gets the same id, so a repeat miss updates it instead of adding a copy
function makeId({ type, item, form = '' }) {
  let h = 5381;
  for (const c of `${type}|${item}|${form}`) h = (h * 33 + c.codePointAt(0)) >>> 0;
  return 'x' + h.toString(36);
}

// Adds a mistake, or sends a known one back to the start: next review tomorrow
export function addMistake(list, mistake, today) {
  const id = makeId(mistake);
  const old = list.find(m => m.id === id);
  const entry = {
    id, type: mistake.type, item: mistake.item, form: mistake.form || '',
    sentence: mistake.sentence || old?.sentence || '', reason: mistake.reason || '', answers: mistake.answers || [],
    options: mistake.options || [],
    step: 0, due: addDays(today, INTERVALS[0]), n: (old?.n || 0) + 1, misses: (old?.misses || 0) + 1,
    added: old && !old.gone ? old.added : today, manual: Boolean(mistake.manual), gone: false
  };
  return old ? list.map(m => (m === old ? entry : m)) : [...list, entry];
}

// Right: the next, longer interval. Wrong: back to one day.
export function reviewMistake(list, id, ok, today) {
  return list.map(m => {
    if (m.id !== id) return m;
    const step = ok ? m.step + 1 : 0;
    return { ...m, step, due: step < INTERVALS.length ? addDays(today, INTERVALS[step]) : '', n: m.n + 1, misses: m.misses + (ok ? 0 : 1) };
  });
}

// Kept as a marker, so another device doesn't bring it back
export const removeMistake = (list, id) => list.map(m => (m.id === id ? { ...m, gone: true, due: '', n: m.n + 1 } : m));

const canAsk = m => (m.type === 'conjugation' ? Boolean(findWord(m.item)) : m.answers.length > 0);
export const activeMistakes = list => list.filter(m => !m.gone && m.due && canAsk(m)).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
export const dueMistakes = (list, today) => activeMistakes(list).filter(m => m.due <= today);

// The restart after a break: at most 15 due a day, the rest spread over two weeks
export function spreadMistakes(list, today) {
  const load = new Map(), moved = new Map();
  const put = (m, day) => { load.set(day, (load.get(day) || 0) + 1); if (day !== m.due) moved.set(m.id, day); };
  const room = day => (load.get(day) || 0) < MAX_PER_DAY;
  const active = activeMistakes(list);
  const due = active.filter(m => m.due <= today);
  for (const m of active.filter(x => x.due > today)) {
    let day = m.due;
    while (!room(day)) day = addDays(day, 1);
    put(m, day);
  }
  due.slice(0, MAX_PER_DAY).forEach(m => put(m, today));
  const window = Array.from({ length: SPREAD_DAYS }, (_, i) => addDays(today, i + 1));
  for (const m of due.slice(MAX_PER_DAY)) {
    let day = window.reduce((best, d) => ((load.get(d) || 0) < (load.get(best) || 0) ? d : best));
    while (!room(day)) day = addDays(day, 1);
    put(m, day);
  }
  return list.map(m => (moved.has(m.id) ? { ...m, due: moved.get(m.id), n: m.n + 1 } : m));
}

// ---- Asking about a mistake ----
export function questionFor(m) {
  if (m.type !== 'conjugation') return { drill: 'recall', mistake: m, mistakeId: m.id, retry: false };
  const word = findWord(m.item);
  const row = (SENTENCES[m.form] || []).map(s => s.split('|')).find(([text, k]) => text === m.sentence && k === m.item);
  return { drill: row ? 'fill' : 'type', word, form: m.form, sentence: row ? { text: row[0], word, en: row[2] } : null, mistakeId: m.id, retry: false };
}

const loose = s => normalize(s.toLowerCase().trim().replace(/^(to|a|an|the)\s+/, ''));
export const checkRecall = (m, input) => loose(input) !== '' && m.answers.some(a => loose(a) === loose(input));
export const splitAnswers = text => text.split(/[\/／、,;；]/).map(s => s.trim()).filter(Boolean).slice(0, 10);

// ---- Cleaning and merging ----
const text = (v, max) => (typeof v === 'string' ? v : '').slice(0, max);
const isDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(parseLocalDate(v));
const count = v => (Number.isInteger(v) && v > 0 ? v : 1);

export function cleanMistakes(raw) {
  return (Array.isArray(raw) ? raw : []).filter(m => m && Object.hasOwn(TYPES, m.type) && text(m.item, 200)
    && (m.type !== 'conjugation' || Object.hasOwn(FORM_NAMES, m.form))).map(m => {
    const base = { type: m.type, item: text(m.item, 200), form: m.type === 'conjugation' ? m.form : '' };
    return {
      id: makeId(base), ...base, sentence: text(m.sentence, 500), reason: text(m.reason, 300),
      answers: (Array.isArray(m.answers) ? m.answers : []).map(a => text(a, 200)).filter(Boolean).slice(0, 10),
      options: (Array.isArray(m.options) ? m.options : []).map(o => text(o, 200)).filter(Boolean).slice(0, 4),
      step: Number.isInteger(m.step) ? Math.min(INTERVALS.length, Math.max(0, m.step)) : 0,
      due: isDate(m.due) ? m.due : '', n: count(m.n), misses: count(m.misses),
      added: isDate(m.added) ? m.added : '', manual: m.manual === true, gone: m.gone === true
    };
  });
}

export function mergeMistakes(a, b) {
  const all = new Map();
  for (const m of [...cleanMistakes(a), ...cleanMistakes(b)]) {
    const other = all.get(m.id);
    if (!other || m.n > other.n || (m.n === other.n && m.due < other.due)) all.set(m.id, m);
  }
  return [...all.values()];
}
