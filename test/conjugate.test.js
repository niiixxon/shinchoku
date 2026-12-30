import test from 'node:test';
import assert from 'node:assert/strict';
import { conjugate, looksIchidan, VERB_FORMS } from '../public/js/conjugate.js';

const w = (k, r, type) => ({ k, r, type });
// Each form in VERB_FORMS order. "漢字/かな"; a second accepted answer follows a space.
function table(word, line) {
  const cells = line.trim().split(/\s*\|\s*/);
  assert.equal(cells.length, VERB_FORMS.length);
  VERB_FORMS.forEach((form, i) => {
    const want = cells[i].split(' ').map(c => { const [k, r = k] = c.split('/'); return { k, r }; });
    assert.deepEqual(conjugate(word, form), want, `${word.k} ${form}`);
  });
}

test('する in every form', () => table(w('する', 'する', 'suru'),
  'します|しました|しません|しませんでした|しない|して|した|しなかった|できる|しよう|すれば|したら|される|させる|させられる'));

test('来る in every form, with readings', () => table(w('来る', 'くる', 'kuru'),
  '来ます/きます|来ました/きました|来ません/きません|来ませんでした/きませんでした|来ない/こない|来て/きて|来た/きた|来なかった/こなかった|' +
  '来られる/こられる|来よう/こよう|来れば/くれば|来たら/きたら|来られる/こられる|来させる/こさせる|来させられる/こさせられる'));

test('ichidan in every form', () => table(w('食べる', 'たべる', 'ichidan'),
  '食べます/たべます|食べました/たべました|食べません/たべません|食べませんでした/たべませんでした|食べない/たべない|食べて/たべて|食べた/たべた|食べなかった/たべなかった|' +
  '食べられる/たべられる|食べよう/たべよう|食べれば/たべれば|食べたら/たべたら|食べられる/たべられる|食べさせる/たべさせる|食べさせられる/たべさせられる'));

test('godan in every form', () => table(w('飲む', 'のむ', 'godan'),
  '飲みます/のみます|飲みました/のみました|飲みません/のみません|飲みませんでした/のみませんでした|飲まない/のまない|飲んで/のんで|飲んだ/のんだ|飲まなかった/のまなかった|' +
  '飲める/のめる|飲もう/のもう|飲めば/のめば|飲んだら/のんだら|飲まれる/のまれる|飲ませる/のませる|飲まされる/のまされる 飲ませられる/のませられる'));

test('suru compounds keep their noun', () => {
  const study = w('勉強する', 'べんきょうする', 'suru');
  assert.deepEqual(conjugate(study, 'te'), [{ k: '勉強して', r: 'べんきょうして' }]);
  assert.deepEqual(conjugate(study, 'potential'), [{ k: '勉強できる', r: 'べんきょうできる' }]);
});

test('て, た, ない and ます for every godan ending', () => {
  const rows = [
    ['買う', 'かう', '買って 買った 買わない 買います'], ['書く', 'かく', '書いて 書いた 書かない 書きます'],
    ['泳ぐ', 'およぐ', '泳いで 泳いだ 泳がない 泳ぎます'], ['話す', 'はなす', '話して 話した 話さない 話します'],
    ['待つ', 'まつ', '待って 待った 待たない 待ちます'], ['死ぬ', 'しぬ', '死んで 死んだ 死なない 死にます'],
    ['遊ぶ', 'あそぶ', '遊んで 遊んだ 遊ばない 遊びます'], ['読む', 'よむ', '読んで 読んだ 読まない 読みます'],
    ['作る', 'つくる', '作って 作った 作らない 作ります']
  ];
  for (const [k, r, want] of rows) {
    assert.equal(['te', 'ta', 'nai', 'masu'].map(f => conjugate(w(k, r, 'godan'), f)[0].k).join(' '), want);
  }
});

test('exceptions: 行く and ある', () => {
  const iku = w('行く', 'いく', 'godan'), aru = w('ある', 'ある', 'godan');
  assert.deepEqual(['te', 'ta', 'tara', 'nai'].map(f => conjugate(iku, f)[0].k), ['行って', '行った', '行ったら', '行かない']);
  assert.deepEqual(['nai', 'nakatta', 'te', 'masen'].map(f => conjugate(aru, f)[0].k), ['ない', 'なかった', 'あって', 'ありません']);
});

test('godan verbs that look ichidan', () => {
  const rows = [['帰る', 'かえる'], ['入る', 'はいる'], ['走る', 'はしる'], ['知る', 'しる'], ['切る', 'きる'], ['要る', 'いる']];
  for (const [k, r] of rows) {
    const word = w(k, r, 'godan'), stem = k.slice(0, -1);
    assert.equal(looksIchidan(word), true, k);
    assert.deepEqual(['te', 'nai', 'masu'].map(f => conjugate(word, f)[0].k), [stem + 'って', stem + 'らない', stem + 'ります']);
  }
  assert.equal(looksIchidan(w('作る', 'つくる', 'godan')), false);
  assert.equal(looksIchidan(w('食べる', 'たべる', 'ichidan')), false);
});

test('causative-passive: す verbs have one form only', () => {
  assert.deepEqual(conjugate(w('話す', 'はなす', 'godan'), 'causpass').map(x => x.k), ['話させられる']);
  assert.deepEqual(conjugate(w('買う', 'かう', 'godan'), 'causpass').map(x => x.k), ['買わされる', '買わせられる']);
});

test('adjectives', () => {
  const all = word => ['neg', 'past', 'negpast'].map(f => conjugate(word, f).map(x => x.k).join('/')).join(' ');
  assert.equal(all(w('高い', 'たかい', 'i')), '高くない 高かった 高くなかった');
  assert.equal(all(w('いい', 'いい', 'i')), 'よくない よかった よくなかった');
  assert.equal(all(w('静か', 'しずか', 'na')), '静かじゃない/静かではない 静かだった 静かじゃなかった/静かではなかった');
  assert.throws(() => conjugate(w('高い', 'たかい', 'i'), 'te'));
});
