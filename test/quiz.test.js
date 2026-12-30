import test from 'node:test';
import assert from 'node:assert/strict';
import { checkQuiz, readRequest, writePrompt } from '../worker/quiz.js';

const TEXT = '昨日、友達の田中さんとカフェに行きました。コーヒーを飲んで、たくさん話しました。帰る時、私はかばんを忘れてしまいました。店の人がそれを見つけて、駅まで走って来ました。とてもうれしかったです。今度、その店でケーキを買って、もう一度お礼を言おうと思います。';
const question = (kind, evidence) => ({
  kind, question_ja: '何ですか。', question_en: 'What is it?', evidence, explanation_en: 'Because.', explanation_ja: 'だから。',
  options: ['一', '二', '三', '四'].map((text, i) => ({ text, correct: i === 0 }))
});
const good = () => ({
  title: '忘れ物', passage: TEXT, summary_en: 'A lost bag.', summary_ja: '忘れ物の話。',
  questions: [question('main', '店の人がそれを見つけて、駅まで走って来ました。'), question('detail', 'コーヒーを飲んで、たくさん話しました。'), question('reference', '店の人がそれを見つけて、駅まで走って来ました。')],
  verbs: [{ as_written: '忘れて', dictionary_form: '忘れる', dictionary_reading: 'わすれる', group: 'ichidan' }, { as_written: '飲んで', dictionary_form: '飲む', dictionary_reading: 'のむ', group: 'godan' }]
});
const wanted = { forms: ['te'], kanji: ['友', '店', '駅', '犬'] };

test('a good quiz passes and keeps its right answers after shuffling', () => {
  const { passage, errors, wishes } = checkQuiz(good(), wanted);
  assert.deepEqual([errors, wishes], [[], []]);
  assert.deepEqual(passage.questions.map(q => q.kind), ['main', 'detail', 'reference', 'verb']);
  for (const q of passage.questions.slice(0, 3)) assert.equal(q.options[q.answer][0], '一');
});

test('a quiz without exactly one right option is refused', () => {
  for (const change of [q => { q.options[1].correct = true; }, q => { q.options[0].correct = false; }, q => { q.options.pop(); }, q => { q.options[1].text = '一'; }]) {
    const quiz = good();
    change(quiz.questions[1]);
    assert.ok(checkQuiz(quiz, wanted).errors.length > 0);
  }
});

test('a quote must appear in the passage', () => {
  const quiz = good();
  quiz.questions[0].evidence = '店の人が駅まで来ました。';
  assert.match(checkQuiz(quiz, wanted).errors[0], /evidence/);
  quiz.questions[0].evidence = 'コーヒーを飲んで、 たくさん話しました。'; // only spacing differs
  const { errors, passage } = checkQuiz(quiz, wanted);
  assert.deepEqual([errors, passage.questions[0].evidence], [[], 'コーヒーを飲んで、たくさん話しました。']);
});

test('the verb question is made by the conjugation code', () => {
  const quiz = good();
  quiz.verbs = [{ as_written: '走って', dictionary_form: '走る', dictionary_reading: 'はしる', group: 'ichidan' }, quiz.verbs[1]]; // 走る is godan
  const verb = checkQuiz(quiz, wanted).passage.questions[3];
  assert.equal(verb.options[verb.answer][0], '飲む');
  assert.deepEqual(verb.verb, { k: '飲む', r: 'のむ', type: 'godan', form: 'te' });
  assert.ok(TEXT.includes(verb.evidence));
  quiz.verbs = [quiz.verbs[0]];
  assert.ok(checkQuiz(quiz, wanted).errors.length > 0);
});

test('a poor fit is a wish, not an error', () => {
  const { errors, wishes } = checkQuiz(good(), { forms: ['passive'], kanji: ['犬', '猫', '鳥'] });
  assert.deepEqual([errors.length, wishes.length], [0, 2]);
});

test('pasted text is kept as it is, whatever Claude sends back', () => {
  const quiz = good();
  quiz.passage = 'something else';
  quiz.questions.pop();
  quiz.verbs = [];
  const { passage, errors } = checkQuiz(quiz, { own: TEXT });
  assert.deepEqual([errors, passage.text, passage.questions.length], [[], TEXT, 2]);
});

test('an empty or broken answer is refused without an exception', () => {
  for (const raw of [null, {}, { questions: 'x', verbs: 3 }, { questions: [null], verbs: [{}] }]) assert.ok(checkQuiz(raw, wanted).errors.length > 0);
});

test('requests from the browser are cleaned', () => {
  assert.deepEqual(readRequest({ forms: ['te', 'group', 'toString', 5], kanji: ['店', 'ab', null, 'か'], known: 'x' }), { own: '', forms: ['te'], kanji: ['店'], known: [] });
  assert.match(writePrompt({ forms: ['te'], kanji: ['店', '駅', '友'], known: [], recent: [] }, 0.999), /店 駅 友/);
});
