// reading.js — study data for reading: words looked up, known kanji and corrected readings.
// No page code here.
//
// lookup: { id, w, r, need, s, p, date, g }. `w` is the dictionary form, `r` its reading, `need`
// 'reading' or 'meaning', `s` the sentence, `p` the passage, `g` the meanings.

import { addMistake } from './mistakes.js';

const MAX_LOOKUPS = 500;
const text = (v, max) => (typeof v === 'string' ? v : '').slice(0, max);
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);

export function addLookup(list, { w, r, need, s, p, date, g }) {
  const id = `${p}|${w}`, old = list.find(x => x.id === id);
  if (old && (old.need === need || old.need === 'meaning')) return list;
  const entry = { id, w, r, need, s, p, date, g };
  return (old ? list.map(x => (x === old ? entry : x)) : [...list, entry]).slice(-MAX_LOOKUPS);
}

// "to take (medicine)" is also right as "to take"
function answersFrom(meanings) {
  const all = meanings.flatMap(m => [m, m.replace(/\s*\([^)]*\)\s*/g, ' ').trim()]).filter(Boolean);
  return [...new Set(all)].slice(0, 10);
}

// Once a passage is finished, words also looked up in another passage join the mistake list
export function saveRepeats(mistakes, lookups, p, today) {
  return lookups.filter(x => x.p === p && lookups.some(y => y.w === x.w && y.p !== p)).reduce((list, x) => {
    const meaning = x.need === 'meaning' && x.g.length > 0;
    if (!meaning && x.w === x.r) return list;
    return addMistake(list, { type: meaning ? 'word' : 'kanji', item: x.w, sentence: x.s, reason: '@lookup', answers: meaning ? answersFrom(x.g) : [x.r] }, today);
  }, mistakes);
}

// ---- Cleaning and merging ----
export function cleanLookups(raw) {
  return (Array.isArray(raw) ? raw : []).filter(x => isObject(x) && text(x.w, 50) && Number.isInteger(x.p)).map(x => ({
    id: `${x.p}|${text(x.w, 50)}`, w: text(x.w, 50), r: text(x.r, 50), need: x.need === 'meaning' ? 'meaning' : 'reading', s: text(x.s, 300), p: x.p,
    date: /^\d{4}-\d{2}-\d{2}$/.test(x.date) ? x.date : '', g: (Array.isArray(x.g) ? x.g : []).map(g => text(g, 100)).filter(Boolean).slice(0, 6)
  })).slice(-MAX_LOOKUPS);
}

export function mergeLookups(a, b) {
  const all = new Map();
  for (const x of [...cleanLookups(a), ...cleanLookups(b)]) if (!all.has(x.id) || x.need === 'meaning') all.set(x.id, x);
  return [...all.values()].sort((x, y) => x.p - y.p).slice(-MAX_LOOKUPS);
}

// Known kanji: { kanji: number of changes }, see isKnown in japanese.js
export function cleanKnown(raw) {
  return Object.fromEntries(Object.entries(isObject(raw) ? raw : {}).filter(([k, n]) => /^[一-龯]$/.test(k) && Number.isInteger(n) && n > 0));
}
export function mergeKnown(a, b) {
  const out = cleanKnown(a);
  for (const [k, n] of Object.entries(cleanKnown(b))) out[k] = Math.max(out[k] || 0, n);
  return out;
}

// Corrected readings: { word: reading }
export function cleanFixes(raw) {
  return Object.fromEntries(Object.entries(isObject(raw) ? raw : {}).filter(([w, r]) => w.length <= 30 && /[一-龯々]/.test(w) && typeof r === 'string' && /^[ぁ-んー]{1,30}$/.test(r)).slice(-500));
}
