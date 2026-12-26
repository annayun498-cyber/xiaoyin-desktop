import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

// Both modules capture their storage configuration at import time.
const data = await mkdtemp(join(tmpdir(), 'xiaoyin-server-'));
process.env.XIAOYIN_DATA_DIR = data;
delete process.env.LOCALAPPDATA;
delete process.env.XIAOYIN_DEEPSEEK_KEY;
const { startChatServer, providerRequest, replyText } = await import('../chat-server.mjs');
const { saveState } = await import('../project-data.mjs');
const { server, origin } = await startChatServer(0);
after(async () => {
  await server[Symbol.asyncDispose]();
  await rm(data, { recursive: true, force: true });
});

function post(path, body, from = origin) {
  return fetch(origin + path, {
    method: 'POST',
    headers: { Origin: from, 'Content-Type': 'application/json' },
    body
  });
}

test('外部 Origin 无法读取存档或调用聊天接口', async () => {
  for (const path of ['/api/data', '/api/chat', '/api/chat/stream']) {
    const response = await post(path, '{"action":"read"}', 'https://external.invalid');
    assert.equal(response.status, 403, path);
    assert.equal(typeof (await response.json()).error, 'string');
  }
});

test('聊天和存档按 UTF-8 字节数限制请求体，超出一个字节返回 413', async () => {
  const json = '{"text":"小音"}';
  for (const [path, limit] of [
    ['/api/chat', 160 * 1024],
    ['/api/chat/stream', 160 * 1024],
    ['/api/data', 2 * 1024 * 1024]
  ]) {
    const body = json + ' '.repeat(limit + 1 - Buffer.byteLength(json));
    const response = await post(path, body);
    assert.equal(response.status, 413, path);
    assert.equal(typeof (await response.json()).error, 'string');
  }
});

test('三种协议的请求地址、认证、上下文、流式开关和回复解析正确', async () => {
  const system =
    '你是小音，一位温柔、有点俏皮的共桌伙伴。用用户的语言自然回答问题。闲聊时简短亲切，需要解释时认真、清楚。';
  const baseUrl = 'https://example.invalid/v1/';
  const model = 'demo';
  const messages = [
    { role: 'user', content: '复习' },
    { role: 'assistant', content: '哪一科？' },
    { role: 'user', content: '操作系统' }
  ];
  const cases = [
    {
      format: 'openai',
      endpoint: 'chat/completions',
      auth: { Authorization: 'Bearer test-key' },
      body: { model, messages: [{ role: 'system', content: system }, ...messages] },
      response: { choices: [{ message: { content: '先读\n再练', reasoning_content: '忽略' } }] }
    },
    {
      format: 'anthropic',
      endpoint: 'messages',
      auth: { 'x-api-key': 'test-key', 'anthropic-version': '2023-06-01' },
      body: { model, max_tokens: 1200, system, messages },
      response: {
        content: [
          { type: 'text', text: '先读' },
          { type: 'tool_use', text: '忽略' },
          { type: 'text', text: '再练' }
        ]
      }
    },
    {
      format: 'gemini',
      endpoint: 'models/demo:generateContent',
      streamEndpoint: 'models/demo:streamGenerateContent?alt=sse',
      auth: { 'x-goog-api-key': 'test-key' },
      body: {
        systemInstruction: { parts: [{ text: system }] },
        contents: [
          { role: 'user', parts: [{ text: '复习' }] },
          { role: 'model', parts: [{ text: '哪一科？' }] },
          { role: 'user', parts: [{ text: '操作系统' }] }
        ]
      },
      response: {
        candidates: [{ content: { parts: [{ text: '先读' }, { thought: true, text: '忽略' }, { text: '再练' }] } }]
      }
    }
  ];
  for (const { format, endpoint, streamEndpoint, auth, body, response } of cases) {
    for (const streaming of [false, true]) {
      const input = { format, baseUrl, model, messages, apiKey: 'test-key' };
      if (format === 'gemini') input.model = 'models/demo';
      const request = await providerRequest(structuredClone(input), streaming);
      assert.equal(request.format, format);
      assert.equal(request.url.href, baseUrl + (streaming && streamEndpoint ? streamEndpoint : endpoint));
      assert.deepEqual(request.headers, {
        'Content-Type': 'application/json',
        Accept: streaming ? 'text/event-stream' : 'application/json',
        ...auth
      });
      assert.deepEqual(request.body, streaming && format !== 'gemini' ? { ...body, stream: true } : body);
    }
    assert.equal(replyText(format, response), '先读\n再练', format);
  }
});

test('并发保存三个 key 后，磁盘 JSON 可解析且每个 key 都保留最后一次写入', async () => {
  const pending = [];
  let expected;
  for (let revision = 1; revision <= 12; revision++) {
    expected = {
      'cozy-companion-prototype-v1': { task: '复习', revision },
      'xiaoyin-chat-api-v1': { model: 'demo', revision },
      'xiaoyin-chat-history-v1': [{ role: 'user', content: String(revision) }]
    };
    for (const [key, value] of Object.entries(expected)) {
      pending.push(saveState({ [key]: JSON.stringify(value) }));
    }
  }
  await Promise.all(pending);
  const raw = await readFile(join(data, 'state.json'), 'utf8');
  assert.deepEqual(JSON.parse(raw), expected);
});
