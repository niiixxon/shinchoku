import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';

test('plain http is redirected, and sign-in over it is refused', async () => {
  const get = await worker.fetch(new Request('http://app.example/js/app.js?a=1'), {});
  assert.deepEqual([get.status, get.headers.get('Location')], [301, 'https://app.example/js/app.js?a=1']);
  const post = await worker.fetch(new Request('http://app.example/login', { method: 'POST', body: '{}' }), {});
  assert.equal(post.status, 403);
});

test('without secrets, https shows only the lock page and refuses the rest', async () => {
  assert.equal((await worker.fetch(new Request('https://app.example/'), {})).status, 200);
  assert.equal((await worker.fetch(new Request('https://app.example/js/app.js'), {})).status, 401);
});
