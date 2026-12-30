import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { joinTokens, explainForm, dictionaryForm, alignReading, endingChange, furiganaFor, setKnown, sentenceAt } from '../public/js/japanese.js';
import { createDictionary, toHiragana } from '../public/js/dictionary.js';
import { SENTENCES, findWord } from '../public/js/words.js';
import { conjugate } from '../public/js/conjugate.js';

const kuromoji = createRequire(import.meta.url)('kuromoji');
const dicPath = new URL('../node_modules/kuromoji/dict', import.meta.url).pathname;
const tokenizer = await new Promise((done, fail) => kuromoji.builder({ dicPath }).build((e, t) => (e ? fail(e) : done(t))));
const lookup = createDictionary(JSON.parse(readFileSync(new URL('../public/data/words.json', import.meta.url), 'utf8')).words);
const read = (text, fixes) => joinTokens(tokenizer.tokenize(text), fixes);
const formOf = text => {
  const word = dictionaryForm(read(text)[0], lookup);
  return [word.base, ...explainForm(word).map(s => s.form)].join(' ');
};

test('readings match every sentence in the drills', () => {
  for (const [form, rows] of Object.entries(SENTENCES)) {
    for (const [text, k] of rows.map(row => row.split('|'))) {
      const answer = conjugate(findWord(k), form)[0];
      const plain = text.replace(/\[.*?\]/g, '').replace('＿', answer.k);
      const expected = toHiragana(text.replace(/[一-龯々]+\[(.*?)\]/g, '$1').replace('＿', answer.r));
      const words = read(plain);
      assert.equal(words.map(w => w.reading).join(''), expected);
      assert.equal(words.map(w => w.text).join(''), plain);
      words.forEach(w => assert.equal(plain.slice(w.start, w.start + w.text.length), w.text));
    }
  }
});

test('conjugated verbs lead back to the dictionary form', () => {
  assert.equal(formOf('飲んで'), '飲む te');
  assert.equal(formOf('飲めません'), '飲む potential masen');
  assert.equal(formOf('飲まれました'), '飲む passive mashita');
  assert.equal(formOf('待たされる'), '待つ causpass');
  assert.equal(formOf('洗わされる'), '洗う causpass');
  assert.equal(formOf('来なかった'), '来る nakatta');
  assert.equal(formOf('勉強したい'), '勉強する tai');
  assert.equal(formOf('行かなければ'), '行く nakereba');
  assert.equal(formOf('高くなかった'), '高い negpast');
  assert.equal(formOf('食べる'), '食べる');
  assert.equal(read('来られる')[0].reading, 'こられる');
});

test('the changed ending is shown', () => {
  assert.deepEqual(endingChange('飲む', '飲んで'), ['む', 'んで']);
  assert.deepEqual(endingChange('食べる', '食べて'), ['る', 'て']);
  assert.deepEqual(endingChange('する', 'して'), ['する', 'して']);
});

test('readings sit over kanji only', () => {
  assert.deepEqual(alignReading('食べ物', 'たべもの'), [{ t: '食', r: 'た' }, { t: 'べ', r: '' }, { t: '物', r: 'もの' }]);
  assert.deepEqual(alignReading('コーヒー', 'コーヒー'), [{ t: 'コーヒー', r: '' }]);
  assert.deepEqual(alignReading('今日', 'きょう'), [{ t: '今日', r: 'きょう' }]);
});

test('endings are read as the noun before them asks', () => {
  const reading = text => read(text).map(w => w.reading).join('');
  assert.equal(reading('辞書形'), 'じしょけい');
  assert.equal(reading('一日中'), 'いちにちじゅう');
  assert.equal(reading('仕事中'), 'しごとちゅう');
});

test('a corrected reading is used from then on', () => {
  assert.equal(read('私の名前', { 私: 'わたくし' })[0].reading, 'わたくし');
});

test('smart furigana follows the WaniKani stage', () => {
  const stages = new Map([['一', 8], ['人', 2], ['本', 0]]);
  assert.equal(furiganaFor('一本', stages), 'show');
  assert.equal(furiganaFor('一人', stages), 'tap');
  assert.equal(furiganaFor('一', stages), 'none');
  assert.equal(furiganaFor('日本', stages), 'show');
  assert.equal(furiganaFor('日本', stages, setKnown(setKnown({}, '日', true), '本', true)), 'none');
  assert.equal(furiganaFor('本', stages, setKnown(setKnown({}, '本', true), '本', false)), 'show');
});

test('the sentence around a word is found', () => {
  const text = '雨です。傘を忘れました。困りました。';
  assert.equal(sentenceAt(text, text.indexOf('忘')), '傘を忘れました。');
  assert.equal(sentenceAt(text, 0), '雨です。');
});

test('the dictionary picks the entry that fits', () => {
  assert.match(lookup('飲む', 'のむ', 'godan').senses[0][0], /drink/);
  assert.match(lookup('いる', 'いる', 'ichidan').senses.flat().join(), /to be|exist/);
  assert.equal(lookup('そんなことばはない'), null);
});
