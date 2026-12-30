import test from 'node:test';
import assert from 'node:assert/strict';
import { conjugate, VERB_FORMS, ADJ_FORMS } from '../public/js/conjugate.js';
import { VERBS, ADJECTIVES, SENTENCES, findWord } from '../public/js/words.js';
import { STEPS, ruleFor, FORM_NAMES } from '../public/js/lessons.js';
import * as d from '../public/js/drill.js';

const q = (k, form, drill = 'type') => ({ word: findWord(k), form, drill });

test('kana, kanji, katakana and romaji are all accepted', () => {
  for (const a of ['飲んで', 'のんで', 'ノンデ', 'nonde', ' のんで。', 'NONDE']) assert.equal(d.check(q('飲む', 'te'), a).ok, true, a);
  for (const [a, k, f] of [['itta', '行く', 'ta'], ['matte', '待つ', 'te'], ['benkyoushite', '勉強する', 'te'], ['shinanai', '死ぬ', 'nai'],
    ['konakatta', '来る', 'nakatta'], ['shizukajanai', '静か', 'neg'], ['ikemasen', '行く', 'masen']]) {
    assert.equal(d.check(q(k, f), a).ok, a !== 'ikemasen', a);
  }
  assert.equal(d.romajiToKana('onna'), 'おんな');
  assert.equal(d.check(q('飲む', 'causpass'), 'のませられる').ok, true);
});

test('wrong answers name the mistake', () => {
  assert.deepEqual(d.check(q('飲む', 'te'), 'のんだ').hint, { kind: 'form', form: 'ta' });
  assert.deepEqual(d.check(q('帰る', 'te'), 'かえて').hint, { kind: 'group' });
  assert.deepEqual(d.check(q('食べる', 'nai'), 'たべらない').hint, { kind: 'group' });
  assert.deepEqual(d.check(q('食べる', 'potential'), 'たべれる').hint, { kind: 'ranuki' });
  assert.equal(d.check(q('飲む', 'te'), '').ok, false);
});

test('groups and reverse', () => {
  for (const a of ['godan', '五段', 'ごだん', 'Godan ']) assert.equal(d.check(q('帰る', 'group'), a).ok, true);
  assert.equal(d.check(q('帰る', 'group'), 'ichidan').ok, false);
  assert.equal(d.check(q('飲む', 'te', 'reverse'), 'のむ').ok, true);
  assert.equal(d.check(q('来る', 'nai', 'reverse'), 'くる').ok, true);
  assert.equal(d.check(q('飲む', 'te', 'reverse'), '飲んで').ok, false);
});

test('every word conjugates in every form, with a rule to show', () => {
  for (const w of [...VERBS, ...ADJECTIVES]) {
    for (const f of VERBS.includes(w) ? ['group', ...VERB_FORMS] : ADJ_FORMS) {
      if (f !== 'group') for (const x of conjugate(w, f)) assert.match(x.r, /^[ぁ-ん]+$/, `${w.k} ${f}`);
      for (const text of ruleFor(w, f)) assert.doesNotMatch(text, /undefined|NaN/, `${w.k} ${f}`);
    }
  }
  assert.equal(new Set([...VERBS, ...ADJECTIVES].map(w => w.k)).size, VERBS.length + ADJECTIVES.length);
});

test('sentences use known words, allowed forms, and have readings', () => {
  for (const [form, rows] of Object.entries(SENTENCES)) {
    assert.ok(rows.length >= 6, form);
    for (const row of rows) {
      const [text, k, en] = row.split('|');
      const word = findWord(k);
      assert.ok(word && en, row);
      assert.ok(!word.skip.includes(form), row);
      assert.equal(text.split('＿').length, 2, row);
      assert.doesNotMatch(text.replace(/[一-龯々]+\[[ぁ-ん]+\]/g, ''), /[一-龯\[\]]/, row);
    }
  }
  for (const s of STEPS) {
    assert.equal(s.examples.length, 5);
    for (const [k, form] of s.examples) assert.ok(findWord(k) && s.forms.includes(form), `${s.id} ${k}`);
    for (const f of s.forms) assert.ok(FORM_NAMES[f] && (f === 'group' || SENTENCES[f]));
  }
});

test('the next step unlocks at 17 of the last 20', () => {
  let p = d.emptyProgress();
  const answer = (ok, n) => { for (let i = 0; i < n; i++) p = d.record(p, q('飲む', 'group'), ok); };
  answer(false, 4); answer(true, 15); assert.equal(p.unlocked, 1); // only 19 answers
  answer(true, 1); assert.equal(p.unlocked, 1); // 16 of 20
  answer(true, 1); assert.equal(p.unlocked, 2); // 17 of the last 20
  answer(false, 20); assert.equal(p.unlocked, 2);
  p = d.record(p, q('飲む', 'group'), true); assert.equal(p.unlocked, 2);
});

test('weak spots join endings that share a rule', () => {
  let p = d.emptyProgress();
  for (const [k, ok] of [['飲む', 0], ['遊ぶ', 0], ['死ぬ', 0], ['飲む', 1], ['呼ぶ', 0], ['買う', 1], ['買う', 1], ['待つ', 1], ['取る', 1], ['書く', 0]]) p = d.record(p, q(k, 'te'), ok);
  assert.deepEqual(d.weakSpots(p).map(w => [w.form, w.group, w.accuracy]), [['te', 'む/ぶ/ぬ', 0.2]]);
});

test('sessions fit the step and vary', () => {
  for (const step of STEPS) for (let i = 0; i < 40; i++) {
    const s = d.buildSession(step, d.emptyProgress());
    assert.equal(s.length, d.SESSION_SIZE, `step ${step.id}`);
    assert.equal(new Set(s.map(x => `${x.form}|${x.word.k}`)).size, s.length);
    for (const x of s) { assert.ok(step.forms.includes(x.form) && !x.word.skip.includes(x.form)); assert.equal(x.drill === 'fill', x.sentence !== null); }
    for (const x of s) if (x.drill === 'reverse') assert.equal(findWord(conjugate(x.word, x.form)[0].k), undefined);
    if (step.id > 1) assert.equal(new Set(s.map(x => x.drill)).size, 3);
  }
  const back = d.requeue([1, 2, 3, 4], q('飲む', 'te'));
  assert.equal(back[3].retry, true); assert.equal(back.length, 5);
  assert.equal(d.requeue([], q('飲む', 'te')).length, 1);
});

test('progress is cleaned and merged', () => {
  const dirty = d.cleanProgress({ unlocked: 99, steps: { 1: { n: 3, last: '101' }, 2: { n: 1, last: 'x' } }, stats: { 'te|む': { n: 2, last: '11' }, '<b>|む': { n: 1, last: '1' }, 'te|"><': { n: 1, last: '1' } } });
  assert.deepEqual(dirty, { unlocked: 8, steps: { 1: { n: 3, last: '101' } }, stats: { 'te|む': { n: 2, last: '11' } } });
  const merged = d.mergeProgress(dirty, { unlocked: 2, steps: { 1: { n: 5, last: '11111' } }, stats: {} });
  assert.equal(merged.steps[1].n, 5); assert.equal(merged.unlocked, 8); assert.deepEqual(d.mergeProgress(merged, merged), merged);
});
