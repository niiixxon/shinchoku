import test from 'node:test';
import assert from 'node:assert/strict';
import { addLookup, saveRepeats, mergeLookups, mergeKnown, cleanFixes } from '../public/js/reading.js';
import { cleanMistakes, addMistake, checkRecall, questionFor } from '../public/js/mistakes.js';
import { mergeManual } from '../public/js/merge.js';
import { isKnown } from '../public/js/japanese.js';

const look = (w, p, need = 'meaning', g = ['to borrow (money)']) => ({ w, r: 'かりる', need, s: '本を借りる。', p, date: '2027-01-05', g });

test('one lookup per word and passage; needing the meaning wins', () => {
  let list = addLookup([], look('借りる', 1, 'reading'));
  list = addLookup(list, look('借りる', 1, 'meaning'));
  list = addLookup(list, look('借りる', 1, 'reading'));
  assert.deepEqual(list.map(x => x.need), ['meaning']);
});

test('a word looked up in two passages joins the mistake list', () => {
  const once = addLookup([], look('借りる', 1));
  assert.deepEqual(saveRepeats([], once, 1, '2027-01-05'), []);
  const [m] = saveRepeats([], addLookup(once, look('借りる', 2)), 2, '2027-01-06');
  assert.deepEqual([m.type, m.item, m.due], ['word', '借りる', '2027-01-07']);
  assert.ok(checkRecall(m, 'borrow') && checkRecall(m, 'to borrow (money)'));
  const [k] = saveRepeats([], addLookup(once, look('借りる', 2, 'reading')), 2, '2027-01-06');
  assert.deepEqual([k.type, k.answers], ['kanji', ['かりる']]);
});

test('reading data survives a merge of two devices', () => {
  const a = { lookups: [addLookup([], look('借りる', 1))[0]], known: { 犬: 1 }, fixes: { 私: 'わたくし' } };
  const b = { lookups: [addLookup([], look('借りる', 2))[0]], known: { 犬: 2, 猫: 1 }, fixes: { 家: 'うち', 'a"<': 'x' } };
  const m = mergeManual(a, b);
  assert.equal(m.lookups.length, 2);
  assert.deepEqual([isKnown(m.known, '犬'), isKnown(m.known, '猫')], [false, true]);
  assert.deepEqual(m.fixes, { 私: 'わたくし', 家: 'うち' });
  assert.deepEqual(mergeKnown({ 犬: 1 }, { '<b>': 1, 犬: 'x' }), { 犬: 1 });
  assert.deepEqual(cleanFixes({ 私: '<b>' }), {});
  assert.equal(mergeLookups([look('借りる', 1)], 'x').length, 1);
});

test('a missed quiz question keeps its options', () => {
  const list = addMistake([], { type: 'comprehension', item: '題：何ですか。', answers: ['犬'], options: ['犬', '猫', '鳥', '魚'] }, '2027-01-05');
  const [m] = cleanMistakes(JSON.parse(JSON.stringify(list)));
  assert.deepEqual(m.options, ['犬', '猫', '鳥', '魚']);
  assert.equal(questionFor(m).drill, 'recall');
  assert.ok(checkRecall(m, '犬') && !checkRecall(m, '猫'));
});
