import test from 'node:test';
import assert from 'node:assert/strict';
import { createChat } from '../mobile/chat-client.mjs';

const base = {
  format: 'openai', baseUrl: 'https://example.test/v1', model: 'test', apiKey: '',
  messages: [{ role: 'user', content: '下一步呢？' }],
  deskContext: { task: '复习操作系统', deskNote: { progress: '第三章', next: '做习题' } }
};

function fixture(text, type = 'text/event-stream') {
  const sent = [];
  const chat = createChat({
    async send(options, callback) {
      sent.push(options);
      callback({ type });
      const bytes = Buffer.from(text);
      for (let i = 0; i < bytes.length; i += 2) {
        callback({ bytes: bytes.subarray(i, i + 2).toString('base64') });
      }
      callback({ done: true });
    }
  });
  return { sent, chat };
}

for (const [format, path, events] of [
  ['openai', '/chat/completions', [
    { choices: [{ delta: { content: '去做' } }] },
    { choices: [{ delta: { content: '习题' } }] }, '[DONE]'
  ]],
  ['anthropic', '/messages', [
    { type: 'content_block_delta', delta: { type: 'text_delta', text: '去做' } },
    { type: 'content_block_delta', delta: { type: 'text_delta', text: '习题' } },
    { type: 'message_stop' }
  ]],
  ['gemini', '/models/test:streamGenerateContent?alt=sse', [
    { candidates: [{ content: { parts: [{ thought: true, text: '忽略' }, { text: '去做' }] } }] },
    { candidates: [{ content: { parts: [{ text: '习题' }] }, finishReason: 'STOP' }] }
  ]]
]) {
  test('Android byte stream and desk context: ' + format, async () => {
    const { chat, sent } = fixture(events.map(e =>
      'data: ' + (typeof e === 'string' ? e : JSON.stringify(e)) + '\r\n\r\n').join(''));
    const parts = [];
    assert.deepEqual(await chat.reply({ ...base, format }, part => parts.push(part)), { reply: '去做习题' });
    assert.deepEqual(parts, ['去做', '习题']);
    assert.equal(sent[0].url, base.baseUrl + path);
    assert.match(sent[0].body, /第三章/);
    assert.equal(sent[0].streaming, true);
  });
}

test('Android connection check has no desk data or key in JSON', async () => {
  const { chat, sent } = fixture('{"choices":[{"message":{"content":"你好"}}]}', 'application/json');
  assert.deepEqual(await chat.reply({ ...base, apiKey: 'fake-test-key', deskContext: undefined }), { reply: '你好' });
  assert.doesNotMatch(sent[0].body, /fake-test-key|书桌记录/);
  assert.equal(sent[0].streaming, false);
});

test('Android rejects insecure endpoints and incomplete streams', async () => {
  const { chat, sent } = fixture('data: {"choices":[{"delta":{"content":"未完"}}]}\n\n');
  const input = { ...base, baseUrl: 'http://localhost' };
  assert.match((await chat.key('save', input, 'fake-test-key')).error, /HTTPS/);
  assert.match((await chat.reply(input)).error, /HTTPS/);
  assert.equal(sent.length, 0);
  assert.match((await chat.reply(base, () => {})).error, /中断/);
});

test('Android isolates saved keys by provider and endpoint and reports native errors', async () => {
  const calls = [];
  const chat = createChat({
    async credential(opts) { calls.push(opts); return { saved: false }; },
    async send(_, callback) { callback(null, { message: 'HTTP 401' }); }
  });
  await chat.key('status', { ...base, baseUrl: base.baseUrl + '/' });
  assert.deepEqual(calls, [{ baseUrl: base.baseUrl, format: base.format, action: 'status', apiKey: undefined }]);
  assert.deepEqual(await chat.reply(base), { error: 'HTTP 401' });
});
