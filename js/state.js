// state.js — single source of truth + persistence + pub/sub

const LS_KEY = 'shinchoku.v2';

export const DEFAULTS = {
  apiKey: null,
  jlptDate: '2026-12-06',
  wkTarget: 30,
  tobiraBook: '1',
  lang: 'en',
  theme: 'light',
  identity: {
    name: '',
    motto: '七転び八起き',
    mottoEn: 'Fall seven times, rise eight.',
    target: 'Pass JLPT N3 in December 2026',
    targetEn: 'Pass JLPT N3 in December 2026',
    avatar: null  // base64 data URL when set
  },
  manual: {
    grammar: [
      { name: 'てform', date: '2026-05-01', level: 'N5' },
      { name: 'たいです', date: '2026-05-01', level: 'N5' },
      { name: 'たくないです', date: '2026-05-01', level: 'N5' },
      { name: 'つもりです', date: '2026-05-01', level: 'N5' },
      { name: 'ので', date: '2026-05-01', level: 'N5' },
      { name: 'たり〜たりします', date: '2026-05-01', level: 'N5' },
      { name: 'になっています', date: '2026-05-01', level: 'N4' },
      { name: 'の方がいい', date: '2026-05-01', level: 'N5' },
      { name: 'ましょう', date: '2026-05-01', level: 'N5' },
      { name: 'い-adj past (かった)', date: '2026-05-01', level: 'N5' },
      { name: 'に vs で', date: '2026-05-01', level: 'N5' },
      { name: 'てもいいです', date: '2026-05-01', level: 'N5' },
      { name: 'てはいけません', date: '2026-05-01', level: 'N5' },
      { name: 'なければなりません', date: '2026-05-01', level: 'N5' }
    ],
    tobira: { done: [] },
    milestones: [],
    sessions: [],
    studyLog: [],  // [{date, minutes, category}]
    studyDays: []  // user-marked "I studied today" dates (YYYY-MM-DD)
  },
  cache: null
};

const state = loadState();
const listeners = new Set();

function loadState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return clone(DEFAULTS);
    const parsed = JSON.parse(raw);
    // Deep merge: defaults provide structure, parsed overrides
    return deepMerge(clone(DEFAULTS), parsed);
  } catch (e) {
    console.error('Failed to load state:', e);
    return clone(DEFAULTS);
  }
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

export function save() {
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

export function set(path, value) {
  const parts = path.split('.');
  let obj = state;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!obj[parts[i]]) obj[parts[i]] = {};
    obj = obj[parts[i]];
  }
  obj[parts[parts.length - 1]] = value;
  save();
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

export function resetAll() {
  localStorage.removeItem(LS_KEY);
  Object.keys(state).forEach(k => delete state[k]);
  Object.assign(state, clone(DEFAULTS));
  notify();
}
