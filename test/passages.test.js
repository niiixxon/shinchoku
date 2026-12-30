import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { generate } from '../worker/passages.js';

const TEXT = '昨日、友達の田中さんとカフェに行きました。コーヒーを飲んで、たくさん話しました。帰る時、私はかばんを忘れてしまいました。店の人がそれを見つけて、駅まで走って来ました。とてもうれしかったです。今度、その店でケーキを買って、もう一度お礼を言おうと思います。';
const quiz = (correct = 1) => ({
  title: '忘れ物', passage: TEXT, summary_en: 's', summary_ja: 's',
  questions: ['main', 'detail', 'reference'].map(kind => ({ kind, question_ja: 'q', question_en: 'q', evidence: 'とてもうれしかったです。', explanation_en: 'e', explanation_ja: 'e', options: ['a', 'b', 'c', 'd'].map((text, i) => ({ text, correct: i < correct })) })),
  verbs: [{ as_written: '飲んで', dictionary_form: '飲む', dictionary_reading: 'のむ', group: 'godan' }]
});

// Runs generate() against a stand-in for the Claude API. `replies` are answered in order.
async function run(replies) {
  const seen = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', d => { body += d; }).on('end', () => {
      seen.push({ headers: req.headers, body: JSON.parse(body) });
      const { status = 200, stop = 'end_turn', data } = replies[seen.length - 1];
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(status === 200
        ? { id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_reason: stop, usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: JSON.stringify(data) }] }
        : { type: 'error', error: data }));
    });
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const env = { ANTHROPIC_API_KEY: 'test-key\n', CLAUDE_API: `http://127.0.0.1:${server.address().port}` };
  try {
    return { seen, passage: await generate(env, { own: '', forms: ['te'], kanji: [], known: [] }) };
  } catch (e) {
    return { seen, code: e.code, detail: e.detail };
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

test('a good first answer is used, on the default model', async () => {
  const { seen, passage } = await run([{ data: quiz() }]);
  assert.equal(passage.questions.length, 4);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].headers.authorization, 'Bearer test-key');
  assert.equal(seen[0].body.model, 'claude-haiku-5-5');
});

test('a bad quiz is retried once, saying what was wrong', async () => {
  const { seen, passage } = await run([{ data: quiz(2) }, { data: quiz() }]);
  assert.ok(passage);
  assert.match(seen[1].body.messages[0].content, /exactly one correct option/);
  assert.deepEqual([(await run([{ data: quiz(2) }, { data: quiz(0) }])).code], ['bad_quiz']);
});

test('server trouble is retried once, a rejected key is not', async () => {
  const busy = { status: 529, data: { type: 'overloaded_error', message: 'busy' } };
  assert.ok((await run([busy, { data: quiz() }])).passage);
  assert.equal((await run([busy, busy])).code, 'unreachable');
  const rejected = await run([{ status: 401, data: { type: 'authentication_error', message: 'no' } }]);
  assert.deepEqual([rejected.code, rejected.seen.length], ['key_rejected', 1]);
});

test('running out of credits passes on the reason', async () => {
  const { code, detail, seen } = await run([{ status: 400, data: { type: 'invalid_request_error', message: 'Your credit balance is too low' } }]);
  assert.deepEqual([code, detail, seen.length], ['request_refused', 'Your credit balance is too low', 1]);
});

test('a refusal is not retried, and a cut-off answer is', async () => {
  const refused = await run([{ stop: 'refusal', data: {} }]);
  assert.deepEqual([refused.code, refused.seen.length], ['refused', 1]);
  assert.ok((await run([{ stop: 'max_tokens', data: quiz() }, { data: quiz() }])).passage);
});
