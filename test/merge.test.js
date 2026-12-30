import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeManual, previewImport, readExport, isPrefilled, cleanManual, hasStudyData } from '../public/js/merge.js';

const file = extra => JSON.stringify({ manual: {
  grammar: [{ name: 'てform', date: '2026-05-01', level: 'N5' }, { name: 'ながら', date: '2026-06-02', level: 'N4' }],
  tobira: { done: [0, 1] },
  milestones: [{ id: 'm1', title: 'First book', date: '2026-07-01' }],
  sessions: [],
  studyLog: [
    { id: 's1', date: '2026-06-01', minutes: 25, category: 'grammar', note: 'a' },
    { id: 's2', date: '2026-06-01', minutes: 25, category: 'grammar', note: 'a' }],
  studyDays: ['2026-06-03', '2026-06-01'], ...extra } });

test('importing twice adds nothing the second time', () => {
  const { manual } = readExport(file());
  const once = mergeManual({}, manual);
  assert.equal(once.studyLog.length, 2); // same content, different ids: both are real
  assert.deepEqual(mergeManual(once, manual), once);
  assert.deepEqual(previewImport(once, manual).studyLog, { added: 0, existing: 2 });
  assert.deepEqual(previewImport({}, manual).milestones, { added: 1, existing: 0 });
});

test('items without an id are still recognised the second time', () => {
  const { manual } = readExport(file({ studyLog: [{ date: '2026-06-01', minutes: 10, category: 'reading', note: '' }] }));
  assert.equal(mergeManual(mergeManual({}, manual), manual).studyLog.length, 1);
});

test('keeps what is already here', () => {
  const mine = { milestones: [{ id: 'm9', title: 'Mine', date: '2026-08-01' }] };
  assert.deepEqual(mergeManual(mine, readExport(file()).manual).milestones.map(m => m.id), ['m9', 'm1']);
});

test('drops unusable values and unsafe ids', () => {
  const m = cleanManual({
    studyLog: [{ id: '"><img src=x>', date: '2026-06-01', minutes: 5, category: '" onclick="x' }, { date: '2026-02-31', minutes: 5 }, null],
    studyDays: ['nope', '2026-06-01'], tobira: { done: ['x', 3] }
  });
  assert.equal(m.studyLog.length, 1);
  assert.match(m.studyLog[0].id, /^[\w-]+$/);
  assert.equal(m.studyLog[0].category, 'other');
  assert.deepEqual([m.studyDays, m.tobira.done], [['2026-06-01'], [3]]);
});

test('recognises the patterns v2 filled in', () => {
  assert.deepEqual(readExport(file()).manual.grammar.map(isPrefilled), [true, false]);
});

test('rejects files that are not exports', () => {
  for (const bad of ['[]', '{}', 'null', 'hello']) assert.throws(() => readExport(bad));
});

test('conjugation progress survives import, export and a conflict', () => {
  const conjugation = { unlocked: 3, steps: { 1: { n: 30, last: '1'.repeat(20) } }, stats: { 'te|む': { n: 2, last: '10' } } };
  const { manual } = readExport(file({ conjugation }));
  assert.deepEqual(manual.conjugation, conjugation);
  assert.deepEqual(previewImport({}, manual).conjugation, { added: 30, existing: 0 });
  assert.deepEqual(previewImport(manual, manual).conjugation, { added: 0, existing: 30 });
  assert.deepEqual(mergeManual(manual, {}).conjugation, conjugation); // an export from before Phase 2
  assert.equal(hasStudyData({}), false);
  assert.equal(hasStudyData({ conjugation }), true);
});
