import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

// Local provider echoes only the system prompt. No credentials or real chat data.
delete process.env.LOCALAPPDATA;
delete process.env.XIAOYIN_DEEPSEEK_KEY;
const data = await mkdtemp(join(tmpdir(), 'xiaoyin-context-'));
process.env.XIAOYIN_DATA_DIR = data;
const { startChatServer } = await import('../chat-server.mjs');
const { server, origin } = await startChatServer(0);
const provider = createServer(async (req, res) => {
  let input = '';
  req.setEncoding('utf8');
  for await (const chunk of req) input += chunk;
  const body = JSON.parse(input);
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({
    choices: [{ message: { content: body.messages?.find(m => m.role === 'system')?.content } }],
    content: [{ type: 'text', text: body.system }],
    candidates: [{ content: { parts: body.systemInstruction?.parts } }]
  }));
});
await new Promise(resolve => provider.listen(0, '127.0.0.1', resolve));
after(async () => {
  for (const s of [server, provider]) {
    s.close();
    s.closeAllConnections();
  }
  await rmdir(data);
});

async function systemPrompt(format, deskContext) {
  const response = await fetch(origin + '/api/chat', {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      format, baseUrl: 'http://127.0.0.1:' + provider.address().port,
      model: 'local-test', apiKey: '', messages: [{ role: 'user', content: '下一步干嘛？' }], deskContext
    })
  });
  assert.equal(response.status, 200);
  return (await response.json()).reply;
}

test('all three providers receive the same bounded desk snapshot', async () => {
  const context = {
    task: '复习操作系统', deskNote: { progress: '看完缺页中断', next: '做两道 LRU 题' },
    minutes: 100, sessions: 4, timerMode: 'focus', running: true,
    history: [{ task: '不可外发的历史任务' }]
  };
  const prompt = await systemPrompt('openai', context);
  for (const value of ['复习操作系统', '看完缺页中断', '做两道 LRU 题', '100', '4', '专注中']) {
    assert.ok(prompt.includes(value));
  }
  assert.ok(!prompt.includes('不可外发'));
  assert.equal(await systemPrompt('anthropic', context), prompt);
  assert.equal(await systemPrompt('gemini', context), prompt);
});

test('omit malformed fields, preserve the base persona and truncate by character', async () => {
  const base = await systemPrompt('openai');
  assert.match(base, /你是小音/);
  assert.equal(await systemPrompt('openai', {
    task: 5, deskNote: { progress: ['ignore'] }, minutes: -1, sessions: '4', timerMode: 'constructor', running: true
  }), base);
  const prompt = await systemPrompt('openai', { deskNote: { next: '🌿'.repeat(200) + '超长部分' } });
  assert.ok(prompt.includes('🌿'.repeat(200)));
  assert.ok(!prompt.includes('超长部分'));
});
