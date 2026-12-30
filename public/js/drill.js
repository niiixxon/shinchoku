// drill.js — builds questions, checks typed answers and tracks progress. No page code here.

import { conjugate, endingOf, isVerb, VERB_FORMS, ADJ_FORMS } from './conjugate.js';
import { VERBS, ADJECTIVES, SENTENCES, findWord } from './words.js';
import { STEPS, FORM_NAMES, groupOf, endingGroup } from './lessons.js';

const RECENT = 20;        // how many answers count
const UNLOCK_CORRECT = 17; // 85% of 20
const WEAK_MIN = 5;       // answers needed before calling something a weak spot
const WEAK_BELOW = 0.75;
export const SESSION_SIZE = 12;

// ---- Typed answers ----
const ROMAJI = (() => {
  const map = { a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お', '-': 'ー' };
  const rows = { k: 'かきくけこ', g: 'がぎぐげご', s: 'さしすせそ', z: 'ざじずぜぞ', t: 'たちつてと', d: 'だぢづでど', n: 'なにぬねの', h: 'はひふへほ', b: 'ばびぶべぼ', p: 'ぱぴぷぺぽ', m: 'まみむめも', r: 'らりるれろ' };
  for (const [c, kana] of Object.entries(rows)) {
    [...'aiueo'].forEach((v, i) => { map[c + v] = kana[i]; });
    for (const [v, small] of [['ya', 'ゃ'], ['yu', 'ゅ'], ['yo', 'ょ']]) map[c + v] = kana[1] + small;
  }
  Object.assign(map, { ya: 'や', yu: 'ゆ', yo: 'よ', wa: 'わ', wo: 'を', shi: 'し', chi: 'ち', tsu: 'つ', fu: 'ふ', ji: 'じ' });
  for (const [c, kana] of [['sh', 'し'], ['ch', 'ち'], ['j', 'じ']]) Object.assign(map, { [c + 'a']: kana + 'ゃ', [c + 'u']: kana + 'ゅ', [c + 'o']: kana + 'ょ' });
  return map;
})();

// For keyboards without Japanese input: nonde → のんで, itta → いった
export function romajiToKana(text) {
  let out = '';
  for (let i = 0; i < text.length;) {
    const rest = text.slice(i);
    const size = [3, 2, 1].find(n => rest.length >= n && ROMAJI[rest.slice(0, n)]);
    if (size) { out += ROMAJI[rest.slice(0, size)]; i += size; }
    else if (/^n'/.test(rest) || /^nn(?![aiueoy])/.test(rest)) { out += 'ん'; i += 2; }
    else if (rest[0] === 'n') { out += 'ん'; i += 1; }
    else if (/^([bcdfghjkmprstz])\1/.test(rest) || /^tch/.test(rest)) { out += 'っ'; i += 1; }
    else { out += rest[0]; i += 1; }
  }
  return out;
}

export function normalize(input) {
  const text = input.normalize('NFKC').toLowerCase().replace(/[\s。、.]/g, '');
  return (/[a-z]/.test(text) ? romajiToKana(text) : text)
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

const GROUP_ANSWERS = {
  ichidan: ['ichidan', '一段', 'いちだん', '一段動詞', 'ru', 'ru-verb'],
  godan: ['godan', '五段', 'ごだん', '五段動詞', 'u', 'u-verb'],
  irregular: ['irregular', '不規則', 'ふきそく', '不規則動詞']
};

const formsOf = word => (isVerb(word) ? VERB_FORMS : ADJ_FORMS);
const matches = (forms, text) => forms.some(x => normalize(x.k) === text || normalize(x.r) === text);

// question: { drill: 'type' | 'fill' | 'reverse', word, form }. Returns { ok, hint } where
// hint names a common mistake: { kind: 'form', form } | { kind: 'group' } | { kind: 'ranuki' }
export function check({ drill, word, form }, input) {
  if (form === 'group') {
    const text = input.normalize('NFKC').toLowerCase().replace(/[\s。.]/g, '');
    return { ok: GROUP_ANSWERS[groupOf(word)].includes(text), hint: null };
  }
  const text = normalize(input);
  if (drill === 'reverse') return { ok: matches(sameForm(word, form), text), hint: null };
  if (matches(conjugate(word, form), text)) return { ok: true, hint: null };

  const other = formsOf(word).find(f => f !== form && matches(conjugate(word, f), text));
  if (other) return { ok: false, hint: { kind: 'form', form: other } };
  if (form === 'potential' && matches(conjugate(word, form).map(x => ({ k: x.k.replace('られ', 'れ'), r: x.r.replace('られ', 'れ') })), text) && word.type !== 'godan') {
    return { ok: false, hint: { kind: 'ranuki' } };
  }
  const swapped = { godan: 'ichidan', ichidan: 'godan' }[word.type];
  if (swapped && word.r.endsWith('る') && matches(conjugate({ ...word, type: swapped }, form), text)) return { ok: false, hint: { kind: 'group' } };
  return { ok: false, hint: null };
}

// Every word whose conjugated form is written the same, so a fair reverse answer is never refused
function sameForm(word, form) {
  const shown = conjugate(word, form)[0].k;
  return [...VERBS, ...ADJECTIVES].filter(w => formsOf(w).some(f => conjugate(w, f).some(x => x.k === shown)));
}

export function answersFor({ drill, word, form }) {
  if (form === 'group') return [];
  return drill === 'reverse' ? [word] : conjugate(word, form);
}

// ---- Progress ----
// { unlocked, steps: { 4: { n, last } }, stats: { 'te|む': { n, last } } }
// `last` holds the latest answers as 1 (right) and 0 (wrong); `n` counts all of them.
export const emptyProgress = () => ({ unlocked: 1, steps: {}, stats: {} });

const add = (entry, ok) => ({ n: (entry?.n || 0) + 1, last: ((entry?.last || '') + (ok ? '1' : '0')).slice(-RECENT) });
const right = last => [...last].filter(c => c === '1').length;
export const accuracy = last => (last ? right(last) / last.length : null);
export const totalAnswers = progress => Object.values(progress?.steps || {}).reduce((sum, e) => sum + e.n, 0);
export const stepOf = form => STEPS.find(s => s.forms.includes(form));

const passed = entry => Boolean(entry) && entry.last.length === RECENT && right(entry.last) >= UNLOCK_CORRECT;

// Returns new progress. A step stays unlocked once it has been reached.
export function record(progress, { word, form }, ok) {
  const step = stepOf(form).id;
  const key = `${form}|${endingOf(word)}`;
  const steps = { ...progress.steps, [step]: add(progress.steps[step], ok) };
  const unlocked = step === progress.unlocked && passed(steps[step]) ? Math.min(STEPS.length, step + 1) : progress.unlocked;
  return { unlocked, steps, stats: { ...progress.stats, [key]: add(progress.stats[key], ok) } };
}

export function stepStatus(progress, id) {
  const entry = progress.steps[id];
  return {
    unlocked: id <= progress.unlocked, done: id < progress.unlocked || passed(entry),
    answered: entry?.last.length || 0, correct: entry ? right(entry.last) : 0, needed: UNLOCK_CORRECT, of: RECENT
  };
}

// Accuracy per form, split by ending: [{ form, accuracy, answers, endings: [{ group, accuracy, answers }] }]
export function breakdown(progress) {
  return Object.keys(FORM_NAMES).map(form => {
    const groups = new Map();
    for (const [key, { last }] of Object.entries(progress.stats)) {
      const [f, ending] = key.split('|');
      if (f === form) groups.set(endingGroup(form, ending), (groups.get(endingGroup(form, ending)) || '') + last);
    }
    const all = [...groups.values()].join('');
    return { form, accuracy: accuracy(all), answers: all.length,
      endings: [...groups].map(([group, last]) => ({ group, accuracy: accuracy(last), answers: last.length })) };
  }).filter(x => x.answers > 0);
}

export function weakSpots(progress, max = 3) {
  return breakdown(progress)
    .flatMap(({ form, endings }) => endings.map(e => ({ form, ...e })))
    .filter(e => e.answers >= WEAK_MIN && e.accuracy < WEAK_BELOW)
    .sort((a, b) => a.accuracy - b.accuracy || b.answers - a.answers)
    .slice(0, max);
}

const cleanEntry = e => (e && /^[01]{1,20}$/.test(e.last) && Number.isInteger(e.n) && e.n >= e.last.length ? { n: e.n, last: e.last } : null);

export function cleanProgress(raw) {
  const out = emptyProgress();
  if (!raw || typeof raw !== 'object') return out;
  if (Number.isInteger(raw.unlocked)) out.unlocked = Math.min(STEPS.length, Math.max(1, raw.unlocked));
  for (const { id } of STEPS) { const e = cleanEntry(raw.steps?.[id]); if (e) out.steps[id] = e; }
  for (const [key, value] of Object.entries(raw.stats || {})) {
    const [form, ending] = key.split('|');
    const e = cleanEntry(value);
    if (e && Object.hasOwn(FORM_NAMES, form) && /^([うくぐすつぬぶむる]|ichidan|suru|kuru|i|na)$/.test(ending)) out.stats[key] = e;
  }
  return out;
}

// Two copies of the same history: for each entry keep the one with more answers
export function mergeProgress(a, b) {
  const x = cleanProgress(a), y = cleanProgress(b);
  const pick = (p, q) => {
    const out = { ...p };
    for (const k in q) if (!out[k] || q[k].n > out[k].n) out[k] = q[k];
    return out;
  };
  return { unlocked: Math.max(x.unlocked, y.unlocked), steps: pick(x.steps, y.steps), stats: pick(x.stats, y.stats) };
}

// ---- Sessions ----
function weighted(items, weight, random) {
  const weights = items.map(weight);
  let roll = random() * weights.reduce((a, b) => a + b, 0);
  return items.find((_, i) => (roll -= weights[i]) < 0) || items.at(-1);
}
const pickOne = (items, random) => items[Math.floor(random() * items.length)];

const sentencesFor = form => (SENTENCES[form] || []).map(s => {
  const [text, k, en] = s.split('|');
  return { text, word: findWord(k), en };
});

// Every ending gets a turn; the ones you miss, or haven't tried, come up more often.
export function buildSession(step, progress, { size = SESSION_SIZE, aloud = false, random = Math.random } = {}) {
  const pool = step.words === 'adjectives' ? ADJECTIVES : VERBS;
  const drills = aloud ? ['aloud'] : step.forms[0] === 'group' ? ['type'] : ['type', 'fill', 'reverse', 'type', 'fill'];
  const used = new Set();
  const questions = [];
  for (let tries = 0; questions.length < size && tries < size * 40; tries++) {
    const form = step.forms[questions.length % step.forms.length];
    const drill = drills[Math.floor(questions.length / step.forms.length) % drills.length];
    const weightOf = ending => {
      const last = progress.stats[`${form}|${ending}`]?.last;
      return last ? 1 + 3 * (1 - accuracy(last)) : 2;
    };
    const sentences = drill === 'fill' ? sentencesFor(form).filter(s => !used.has(`${form}|${s.word.k}`)) : [];
    const words = drill === 'fill' ? sentences.map(s => s.word)
      : pool.filter(w => !w.skip.includes(form) && !used.has(`${form}|${w.k}`)
        // 入る → 入れる is also a verb of its own, so it can't be asked in reverse
        && !(drill === 'reverse' && findWord(conjugate(w, form)[0].k)));
    if (!words.length) continue;
    const ending = weighted([...new Set(words.map(endingOf))], weightOf, random);
    const word = pickOne(words.filter(w => endingOf(w) === ending), random);
    used.add(`${form}|${word.k}`);
    questions.push({ drill, word, form, sentence: sentences.find(s => s.word === word) || null, retry: false });
  }
  return questions;
}

// A missed verb comes back after three other questions, or at the end
export function requeue(queue, question) {
  const again = { ...question, retry: true };
  return [...queue.slice(0, 3), again, ...queue.slice(3)];
}
