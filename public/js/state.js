// state.js — single source of truth + persistence + pub/sub

const LS_KEY = 'shinchoku.v2';

export const DEFAULTS = {
  jlptDate: '2027-12-05',
  examLevel: 'N3',
  wkTarget: 30,
  tobiraBook: '1',
  lang: 'en',
  theme: 'light',
  identity: {
    name: '',
    motto: '七転び八起き',
    mottoEn: 'Fall seven times, rise eight.',
    target: 'Pass JLPT N3 in December 2027',
    targetEn: 'Pass JLPT N3 in December 2027',
    avatar: null  // base64 data URL when set
  },
  manual: {
    grammar: [],
    tobira: { done: [] },
    milestones: [],
    sessions: [],
    studyLog: [],  // [{date, minutes, category}]
    studyDays: [], // user-marked "I studied today" dates (YYYY-MM-DD)
    conjugation: { unlocked: 1, steps: {}, stats: {} }, // see drill.js
    mistakes: [],  // see mistakes.js
    lookups: [], known: {}, fixes: {} // see reading.js
  },
  sync: { version: null, dirty: false }, // see server.js
  session: null,        // today's unfinished session, see pages/session.js
  sessionLength: 15,    // minutes, the last choice on this device
  reading: null,        // the passage being read, see reader.js
  unsentResults: {},    // see passages.js
  readLast: false,      // the last 15-minute session had reading, so the next one won't
  furigana: 'smart',    // or 'all' or 'none'
  cache: null
};

// Saved on the server. The rest (cache, sync, session, reading) belongs to this browser.
const SYNCED = ['manual', 'identity', 'jlptDate', 'examLevel', 'wkTarget', 'tobiraBook', 'lang', 'theme'];

const state = loadState();
const listeners = new Set();

function loadState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return clone(DEFAULTS);
    const parsed = JSON.parse(raw);
    // Deep merge: defaults provide structure, parsed overrides
    const merged = deepMerge(clone(DEFAULTS), parsed);
    delete merged.apiKey; // the WaniKani token now lives in the Worker
    return moveExamDefaults(merged);
  } catch (e) {
    console.error('Failed to load state:', e);
    return clone(DEFAULTS);
  }
}

// The v2 defaults were for the December 2026 exam, which has passed
function moveExamDefaults(s) {
  if (s.jlptDate === '2026-12-06') s.jlptDate = DEFAULTS.jlptDate;
  for (const k of ['target', 'targetEn']) {
    if (s.identity[k] === 'Pass JLPT N3 in December 2026') s.identity[k] = DEFAULTS.identity[k];
  }
  return s;
}

function clone(o) { return JSON.parse(JSON.stringify(o)); }
function deepMerge(target, source) {
  for (const k in source) {
    if (source[k] && typeof source[k] === 'object' && !Array.isArray(source[k])) {
      target[k] = deepMerge(target[k] || {}, source[k]);
    } else if (source[k] !== undefined) {
      target[k] = source[k];
    }
  }
  return target;
}

export function getState() { return state; }

// Writes to this browser only
export function persist() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(state));
  } catch (e) {
    if (e.name === 'QuotaExceededError' || (e.message && e.message.toLowerCase().includes('quota'))) {
      console.warn('[Shinchoku] localStorage quota exceeded. Clearing stale cache and retrying…');
      // Drop the largest field (cache) and try again so we at least keep manual data
      const slim = { ...state, cache: null };
      try {
        localStorage.setItem(LS_KEY, JSON.stringify(slim));
        console.warn('[Shinchoku] Saved without cache. Hit ↻ to resync — the new slim format will fit.');
      } catch (e2) {
        console.error('[Shinchoku] Save failed entirely:', e2);
      }
    } else {
      console.error('Save failed:', e);
    }
  }
  notify();
}

let onChange = () => {};
export function onSyncedChange(fn) { onChange = fn; }

// Writes here and queues a save to the server
export function save() {
  state.sync.dirty = true;
  persist();
  onChange();
}

export function syncedData() {
  return Object.fromEntries(SYNCED.map(k => [k, state[k]]));
}

// Replaces study data and settings, filling gaps from the defaults. Doesn't queue a save.
export function replaceSynced(data) {
  const next = moveExamDefaults(deepMerge(clone(DEFAULTS), data));
  SYNCED.forEach(k => { state[k] = next[k]; });
}

export function set(path, value) {
  const parts = path.split('.');
  let obj = state;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!obj[parts[i]]) obj[parts[i]] = {};
    obj = obj[parts[i]];
  }
  obj[parts[parts.length - 1]] = value;
  if (SYNCED.includes(parts[0])) save();
  else persist();
}

export function get(path) {
  const parts = path.split('.');
  let obj = state;
  for (const p of parts) {
    if (obj == null) return undefined;
    obj = obj[p];
  }
  return obj;
}

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function notify() { listeners.forEach(fn => { try { fn(state); } catch (e) { console.error(e); } }); }

// Erases study data and settings, here and (once saved) on the server
export function resetAll() {
  replaceSynced({});
  save();
}
