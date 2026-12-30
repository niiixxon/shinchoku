import test from 'node:test';
import assert from 'node:assert/strict';
import * as m from '../public/js/mistakes.js';
import * as p from '../public/js/plan.js';
import { mergeManual, readExport, previewImport, hasStudyData } from '../public/js/merge.js';
import { emptyProgress } from '../public/js/drill.js';
import { todayISO } from '../public/js/utils.js';

const day = '2026-12-30';
const te = { type: 'conjugation', item: '飲む', form: 'te', reason: '@skip' };
const word = { type: 'word', item: '約束', answers: ['やくそく', 'promise'], manual: true };

test('missed today, due tomorrow, then 3, 7, 14 and 30 days, then finished', () => {
  let list = m.addMistake([], te, day);
  assert.deepEqual(m.dueMistakes(list, day), []);
  const seen = [];
  let today = list[0].due;
  while (list[0].due) {
    today = list[0].due;
    seen.push(today);
    assert.equal(m.dueMistakes(list, today).length, 1);
    list = m.reviewMistake(list, list[0].id, true, today);
  }
  assert.deepEqual(seen, ['2026-12-31', '2027-01-03', '2027-01-10', '2027-01-24', '2027-02-23']);
  assert.equal(m.activeMistakes(list).length, 0);
  assert.equal(m.addMistake(list, te, '2027-03-01')[0].due, '2027-03-02'); // missed again later
});

test('a miss goes back to one day, and a repeat does not add a copy', () => {
  let list = m.addMistake([], te, day);
  list = m.reviewMistake(list, list[0].id, true, '2026-12-31');
  list = m.reviewMistake(list, list[0].id, false, '2027-01-03');
  assert.deepEqual([list[0].step, list[0].due, list[0].misses], [0, '2027-01-04', 2]);
  list = m.addMistake(list, te, '2027-01-03');
  assert.equal(list.length, 1);
  assert.equal(m.addMistake(list, { ...te, form: 'nai' }, day).length, 2);
});

test('due dates cross clock changes and month ends', () => {
  assert.equal(m.addDays('2026-03-07', 1), '2026-03-08');
  assert.equal(m.addDays('2026-10-31', 1), '2026-11-01');
  assert.equal(m.addDays('2027-02-28', 1), '2027-03-01');
});

test('9 PM Eastern belongs to the same day', t => {
  const zone = process.env.TZ;
  process.env.TZ = 'America/New_York';
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 31, 2, 0) }); // 9 PM on the 30th
  assert.equal(todayISO(), day);
  assert.equal(m.addMistake([], te, todayISO())[0].due, '2026-12-31');
  if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone;
});

test('restart: 15 today, never more than 15 a day, the rest within two weeks', () => {
  const make = (n, due, tag) => Array.from({ length: n }, (_, i) => ({ ...m.addMistake([], { ...word, item: tag + i }, day)[0], due }));
  const load = list => m.activeMistakes(list).reduce((a, x) => a.set(x.due, (a.get(x.due) || 0) + 1), new Map());
  for (const [overdue, soon] of [[16, 0], [60, 20], [200, 0], [400, 30]]) {
    const before = [...make(overdue, '2026-12-01', 'a'), ...make(soon, '2027-01-02', 'b')];
    const after = m.spreadMistakes(before, day), days = load(after);
    assert.equal(after.length, before.length);
    assert.equal(m.dueMistakes(after, day).length, 15);
    assert.ok(Math.max(...days.values()) <= 15);
    if (overdue <= 200) assert.ok([...days.keys()].sort().at(-1) <= '2027-01-13');
  }
  const few = make(10, '2026-12-01', 'c');
  assert.equal(m.dueMistakes(m.spreadMistakes(few, day), day).length, 10);
});

test('questions and typed answers', () => {
  const text = 'すみません、ちょっと＿ください。';
  assert.equal(m.questionFor(m.addMistake([], { type: 'conjugation', item: '待つ', form: 'te', sentence: text }, day)[0]).drill, 'fill');
  assert.equal(m.questionFor(m.addMistake([], te, day)[0]).drill, 'type');
  const [w] = m.addMistake([], { ...word, answers: ['to eat', 'たべる'] }, day);
  assert.equal(m.questionFor(w).drill, 'recall');
  for (const a of ['eat', 'To eat', 'たべる', 'タベル', 'taberu']) assert.equal(m.checkRecall(w, a), true, a);
  for (const a of ['', ' ', 'to ', 'drink']) assert.equal(m.checkRecall(w, a), false, a);
  assert.deepEqual(m.splitAnswers('やくそく / promise、 '), ['やくそく', 'promise']);
});

test('merging keeps the newer history, and removed items stay removed', () => {
  const list = m.addMistake(m.addMistake([], te, day), word, day);
  const other = m.reviewMistake(m.removeMistake(list, list[1].id), list[0].id, true, '2026-12-31');
  for (const merged of [m.mergeMistakes(list, other), m.mergeMistakes(other, list)]) {
    assert.equal(merged.length, 2);
    assert.deepEqual(m.activeMistakes(merged).map(x => [x.item, x.step]), [['飲む', 1]]);
  }
  assert.deepEqual(m.mergeMistakes(other, other), other);
  const { manual } = readExport(JSON.stringify({ manual: { mistakes: list } }));
  assert.deepEqual(manual.mistakes, list);
  assert.deepEqual(previewImport({}, manual).mistakes, { added: 2, existing: 0 });
  assert.deepEqual(previewImport(manual, manual).mistakes, { added: 0, existing: 2 });
  assert.equal(hasStudyData({ mistakes: list }), true);
  assert.equal(mergeManual({ mistakes: list }, {}).mistakes.length, 2);
});

test('unusable mistakes are dropped', () => {
  const bad = [null, 5, { type: 'x', item: 'a' }, { type: 'word' }, { type: 'conjugation', item: '飲む', form: '__proto__' }];
  assert.deepEqual(m.cleanMistakes(bad), []);
  const [x] = m.cleanMistakes([{ id: '"><img>', type: 'word', item: 'a', due: 'soon', step: 99, answers: 'no', n: -4 }]);
  assert.match(x.id, /^x[0-9a-z]+$/);
  assert.deepEqual([x.due, x.step, x.answers, x.n], ['', 5, [], 1]);
});

test('session plans', () => {
  const kinds = (...a) => p.planSession(...a).map(b => `${b.kind} ${b.minutes}`).join(', ');
  assert.equal(kinds(5), 'mistakes 3, conjugation 2');
  assert.equal(kinds(15), 'mistakes 5, conjugation 10');
  assert.equal(kinds(15, { reading: true, readLast: false }), 'mistakes 5, reading 10');
  assert.equal(kinds(15, { reading: true, readLast: true }), 'mistakes 5, conjugation 10');
  assert.equal(kinds(30), 'mistakes 5, conjugation 10, reading 15');
});

test('step to drill', () => {
  assert.equal(p.stepToDrill(emptyProgress()).id, 1);
  assert.equal(p.stepToDrill({ unlocked: 4, steps: {}, stats: {} }).id, 4);
  const steps = Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map(i => [i, { n: 20, last: '1'.repeat(i === 6 ? 17 : 20) + '0'.repeat(i === 6 ? 3 : 0) }]));
  assert.equal(p.stepToDrill({ unlocked: 8, steps, stats: {} }).id, 6);
});

test('week, missed days and WaniKani advice', () => {
  const days = new Set(['2026-12-24', '2026-12-23', '2026-12-26']);
  assert.equal(p.lastWeek(days, day).count, 2);
  assert.equal(p.lastWeek(days, day).week.at(-1).date, day);
  assert.equal(p.missedDays(days, day), 3); // 27th, 28th, 29th
  assert.equal(p.missedDays(new Set(), day), 0);
  assert.equal(p.missedDays(new Set([day]), day), 0);
  assert.equal(p.missedDays(new Set(['2026-12-29', day]), day), 0);
  assert.deepEqual([[100, 50], [101, 0], [0, 51]].map(a => p.lessonAdvice(...a)), [[5, 10], [0, 0], [0, 0]]);
  const now = Date.parse('2026-12-30T12:00:00Z');
  const a = (srs_stage, available_at) => ({ srs_stage, available_at });
  assert.deepEqual(p.waniKaniCounts({ summary: {}, assignments: [a(1, '2026-12-30T11:00:00Z'), a(4, '2026-12-30T13:00:00Z'), a(5, '2026-12-01T00:00:00Z'), a(0, null), a(9, null)] }, now), { apprentice: 2, reviews: 2 });
});
