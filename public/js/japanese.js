// japanese.js — turns tokenizer output into words with readings, dictionary forms and rules.
// No page code here, and no network.

import { conjugate, VERB_FORMS, ADJ_FORMS } from './conjugate.js';
import { toHiragana } from './dictionary.js';

export const isKanji = c => /[一-龯々]/.test(c);
export const kanjiIn = text => [...new Set([...text].filter(c => isKanji(c) && c !== '々'))];

// Words the tokenizer knows by a less common reading, and counters that change their sound
const PREFERRED = { 日本: 'にほん', 日本人: 'にほんじん', 明日: 'あした', 昨日: 'きのう', 私: 'わたし', 今日: 'きょう', 一昨日: 'おととい', 家: 'いえ', 他: 'ほか', 何: 'なに', 後: 'あと', 方: 'ほう', 一日: 'いちにち', 大人: 'おとな', 一人: 'ひとり', 上手: 'じょうず', 下手: 'へた', 今年: 'ことし', 今朝: 'けさ' };
const COUNTED = { 時: { 四: 'よじ', 七: 'しちじ', 九: 'くじ' }, 月: { 四: 'しがつ', 七: 'しちがつ', 九: 'くがつ' }, 年: { 四: 'よねん' }, 人: { 一: 'ひとり', 二: 'ふたり', 四: 'よにん', 七: 'しちにん' },
  分: { 一: 'いっぷん', 三: 'さんぷん', 四: 'よんぷん', 六: 'ろっぷん', 八: 'はっぷん', 十: 'じゅっぷん' }, 時間: { 四: 'よじかん', 七: 'しちじかん', 九: 'くじかん' },
  本: { 一: 'いっぽん', 三: 'さんぼん', 六: 'ろっぽん', 八: 'はっぽん', 十: 'じゅっぽん' }, 回: { 一: 'いっかい', 六: 'ろっかい', 八: 'はっかい', 十: 'じゅっかい' },
  冊: { 一: 'いっさつ', 八: 'はっさつ', 十: 'じゅっさつ' }, 週間: { 一: 'いっしゅうかん', 八: 'はっしゅうかん', 十: 'じゅっしゅうかん' } };

// Endings read differently after some nouns: 辞書形 is けい, 一日中 is じゅう but 仕事中 is ちゅう
function suffixReading(token, before) {
  if (!before || token.pos_detail_1 !== '接尾') return '';
  if (token.surface_form === '形') return 'けい';
  return token.surface_form === '中' && /(日|年|晩|夜|世界|国|町|家|体|日本)$/.test(before.surface_form) ? 'じゅう' : '';
}

// ---- Readings over kanji only: 食べ物 / たべもの → 食[た] べ 物[もの] ----
export function alignReading(text, reading) {
  const plain = [{ t: text, r: '' }];
  if (!reading || !kanjiIn(text).length && !text.includes('々')) return plain;
  const runs = text.match(/[一-龯々]+|[^一-龯々]+/g);
  const pattern = runs.map(run => (isKanji(run[0]) ? '(.+?)' : toHiragana(run).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('');
  const found = toHiragana(reading).match(new RegExp(`^${pattern}$`));
  if (!found) return [{ t: text, r: toHiragana(reading) }];
  let n = 1;
  return runs.map(run => ({ t: run, r: isKanji(run[0]) ? found[n++] : '' }));
}

// ---- Joining tokens into words ----
const TYPES = [[/^五段/, 'godan'], [/^一段/, 'ichidan'], [/^サ変/, 'suru'], [/^カ変/, 'kuru'], [/^形容詞/, 'i']];
const typeOf = token => TYPES.find(([re]) => re.test(token.conjugated_type))?.[1] || '';
const isAux = t => t.pos === '助動詞';
// て and で end a word, so 飲んでいる is 飲んで + いる
const endsWord = t => t.pos === '助詞' && t.pos_detail_1 === '接続助詞' && ['て', 'で', 'ば'].includes(t.surface_form);
const isEnding = t => (isAux(t) && t.surface_form !== 'です') || (t.pos === '動詞' && t.pos_detail_1 === '接尾') || (t.pos === '形容詞' && t.pos_detail_1 === '非自立' && /^な/.test(t.surface_form));

// Each word is { text, reading, base, baseReading, type, start }. `type` is '' for anything
// that doesn't conjugate. `fixes` are the reader's own corrections: { text: reading }.
export function joinTokens(tokens, fixes = {}) {
  const words = [];
  let start = 0;
  for (let i = 0; i < tokens.length; i++) {
    const first = tokens[i], next = tokens[i + 1];
    let group = [first], head = first, stem = '', type = '';
    const conjugates = t => t.pos === '動詞' || (t.pos === '形容詞' && t.pos_detail_1 !== '接尾');

    if (first.pos === '名詞' && first.pos_detail_1 === 'サ変接続' && next?.pos === '動詞' && next.basic_form === 'する') {
      group.push(next); i++;
      head = next; stem = first.surface_form;
      type = 'suru';
    } else if (first.pos_detail_1 === '数' && next && COUNTED[next.surface_form]?.[first.surface_form] && tokens[i - 1]?.pos_detail_1 !== '数') {
      group.push(next); i++;
    } else if (conjugates(first)) {
      type = typeOf(first);
      // 来られる and 来させる are often taken for other verbs
      if (/^来[^た]?/.test(first.surface_form) && ['来る', '来す'].includes(first.basic_form)) {
        type = 'kuru';
        head = { ...first, basic_form: '来る' };
      }
    }

    if (type || isAux(first)) {
      // 洗わ + される: the passive of する here is really the causative-passive of the verb
      if (type === 'godan' && first.conjugated_form.startsWith('未然') && next?.basic_form === 'する' && next.surface_form === 'さ') group.push(tokens[++i]);
      while (tokens[i + 1] && isEnding(tokens[i + 1])) group.push(tokens[++i]);
      if (tokens[i + 1] && endsWord(tokens[i + 1])) group.push(tokens[++i]);
    }

    const text = group.map(t => t.surface_form).join('');
    const read = t => PREFERRED[t.surface_form] || toHiragana(t.reading && t.reading !== '*' ? t.reading : t.surface_form);
    let reading = group.length > 1 && COUNTED[group[1].surface_form]?.[first.surface_form] || group.map(read).join('');
    if (group.length === 1) reading = suffixReading(first, tokens[i - 1]) || reading;
    const word = { text, reading, base: text, baseReading: reading, type, start };
    if (type) {
      word.base = stem + (head.basic_form === '*' ? head.surface_form : head.basic_form);
      word.baseReading = (stem ? read(first) : '') + dictionaryReading(head, read(head));
      if (type === 'kuru') word.reading = kuruReading(word);
    }
    if (Object.hasOwn(fixes, text)) { word.reading = fixes[text]; if (!type) word.baseReading = fixes[text]; }
    word.isWord = first.pos !== '記号' && /[ぁ-んァ-ヶ一-龯々]/.test(text);
    words.push(word);
    start += text.length;
  }
  return words;
}

// 飲ん + のん + 飲む → のむ
function dictionaryReading(token, reading) {
  const base = token.basic_form;
  if (/来る$/.test(base)) return 'くる';
  if (!base || base === '*' || !kanjiIn(base).length) return toHiragana(base === '*' ? reading : base || reading);
  const lastKanji = [...base].findLastIndex(isKanji) + 1;
  if (token.surface_form.slice(0, lastKanji) !== base.slice(0, lastKanji)) return reading;
  return toHiragana(reading).slice(0, reading.length - (token.surface_form.length - lastKanji)) + toHiragana(base.slice(lastKanji));
}

// 来 is read き, こ or く depending on the form
function kuruReading(word) {
  const { form } = explainForm(word)[0] || {};
  const sound = VERB_FORMS.includes(form) ? conjugate({ k: '来る', r: 'くる', type: 'kuru' }, form)[0].r[0] : word.text === '来る' ? 'く' : /^来(な|ら|さ|よ)/.test(word.text) ? 'こ' : 'き';
  return sound + toHiragana(word.text.slice(1));
}

// ---- How a conjugated word was formed ----
const CHAINED = ['potential', 'passive', 'causative', 'causpass'];

// Endings the lessons don't drill, but passages use: [added to, name]
const MORE_FORMS = {
  mashou: ['ましょう', "ましょう (let's)", 'ましょう'], tai: ['たい', 'たい (want to)', 'たい'], takatta: ['たかった', 'たかった (wanted to)', 'たかった'],
  takunai: ['たくない', "たくない (don't want to)", 'たくない'], nakereba: ['なければ', 'なければ (if not)', 'なければ'], naide: ['ないで', 'ないで (without doing, or a request not to)', 'ないで']
};
export const MORE_NAMES = Object.fromEntries(Object.entries(MORE_FORMS).map(([id, [, en, ja]]) => [id, [en, ja]]));

// Every form of `word` written as `text`; 食べられる is both potential and passive
function match(word, text) {
  const forms = (word.type === 'i' ? ADJ_FORMS : VERB_FORMS).filter(f => conjugate(word, f).some(a => a.k === text || a.r === text));
  if (forms.length || word.type === 'i') return forms;
  const [more] = Object.entries(MORE_FORMS).find(([, [ending]]) => text.endsWith(ending)
    && (/^な/.test(ending) ? conjugate(word, 'nai')[0].k.slice(0, -2) : conjugate(word, 'masu')[0].k.slice(0, -2)) + ending === text) || [];
  return more ? [more] : [];
}

// Steps from the dictionary form, e.g. 飲まれました: 飲む → 飲まれる (passive) → 飲まれました (ました).
// Empty when it is the dictionary form, or a form the app has no rule for.
export function explainForm({ text, base, baseReading, type }) {
  if (!type || text === base) return [];
  const word = { k: base, r: baseReading, type };
  const [direct, also] = match(word, text);
  if (direct) return [{ from: word, form: direct, also, to: text }];
  if (type === 'i') return [];
  for (const form of CHAINED) {
    for (const mid of conjugate(word, form)) {
      const [second] = match({ ...mid, type: 'ichidan' }, text);
      if (second) return [{ from: word, form, also: match(word, mid.k).find(f => f !== form), to: mid.k }, { from: { ...mid, type: 'ichidan' }, form: second, to: text }];
    }
  }
  return [];
}

// む → んで
export function endingChange(from, to) {
  let same = 0;
  while (same < Math.min(from.length, to.length) - 1 && from[same] === to[same]) same++;
  if (from[same] === to[same]) same = Math.max(0, same - 1);
  return [from.slice(same), to.slice(same)];
}

// 飲める is listed as its own verb. If the dictionary doesn't have it, it comes from 飲む.
const E_ROW = { え: 'う', け: 'く', げ: 'ぐ', せ: 'す', て: 'つ', ね: 'ぬ', べ: 'ぶ', め: 'む', れ: 'る' };
const A_ROW = { わ: 'う', か: 'く', が: 'ぐ', さ: 'す', た: 'つ', な: 'ぬ', ば: 'ぶ', ま: 'む', ら: 'る' };
export function dictionaryForm(word, lookup) {
  // 待たされる is listed under 待たす, which comes from 待つ
  if (word.type === 'godan' && word.base.endsWith('す') && A_ROW[word.baseReading.at(-2)] && (word.base === '待たす' || !lookup(word.base, word.baseReading))) {
    const end = A_ROW[word.baseReading.at(-2)], from = { ...word, base: word.base.slice(0, -2) + end, baseReading: word.baseReading.slice(0, -2) + end };
    return lookup(from.base, from.baseReading, 'godan')?.kind === 'godan' ? from : word;
  }
  if (word.type !== 'ichidan') return word;
  const from = E_ROW[word.baseReading.at(-2)];
  if (!from || lookup(word.base, word.baseReading)) return word;
  const base = word.base.slice(0, -2) + from, baseReading = word.baseReading.slice(0, -2) + from;
  return lookup(base, baseReading, 'godan')?.kind === 'godan' ? { ...word, base, baseReading, type: 'godan' } : word;
}

// ---- Smart furigana ----
// stages: Map of kanji → WaniKani stage (1-4 Apprentice, 5 and up Guru).
// Returns 'show' (a kanji not started), 'tap' (one still in Apprentice) or 'none'.
export function furiganaFor(text, stages, known = {}) {
  const levels = kanjiIn(text).map(k => (isKnown(known, k) ? 9 : stages.get(k) || 0));
  if (levels.some(s => s === 0)) return 'show';
  return levels.some(s => s < 5) ? 'tap' : 'none';
}

// known: { kanji: n }. n counts changes and an odd one means known, so that when two
// devices disagree the one with more changes wins.
export const isKnown = (known, k) => (known[k] || 0) % 2 === 1;
export const setKnown = (known, k, yes) => (isKnown(known, k) === yes ? known : { ...known, [k]: (known[k] || 0) + 1 });

// The sentence around a position
export function sentenceAt(text, at) {
  const before = Math.max(...['。', '！', '？', '\n'].map(c => text.lastIndexOf(c, at - 1))) + 1;
  const ends = ['。', '！', '？', '\n'].map(c => text.indexOf(c, at)).filter(i => i >= 0);
  return text.slice(before, ends.length ? Math.min(...ends) + 1 : text.length).trim();
}
