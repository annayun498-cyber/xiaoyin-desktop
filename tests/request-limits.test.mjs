import assert from 'node:assert/strict';
import { mkdtemp, rmdir } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

// Run with node --test. Keep the test server away from user data and credentials.
const data = await mkdtemp(join(tmpdir(), 'xiaoyin-limits-'));
delete process.env.LOCALAPPDATA;
delete process.env.XIAOYIN_DEEPSEEK_KEY;
process.env.XIAOYIN_DATA_DIR = data;
const { startChatServer } = await import('../chat-server.mjs');
const { server, origin } = await startChatServer(0);
after(async () => {
  server.close();
  server.closeAllConnections();
  await rmdir(data);
});

function checkEarlyResponse(path, limit, declared) {
  return new Promise((resolve, reject) => {
    const headers = { Origin: origin, 'Content-Type': 'application/json' };
    if (declared) headers['Content-Length'] = limit + 1;
    // An unfinished fixed-length upload cannot share a socket with the next test.
    const req = request(origin + path, { method: 'POST', headers, agent: declared ? false : undefined });
    const timer = setTimeout(() => req.destroy(new Error('No response before upload ended')), 3000);
    req.on('error', reject);
    req.on('close', () => {
      clearTimeout(timer);
      if (!req.res?.complete) reject(new Error('Closed before the complete response'));
    });
    req.on('response', async res => {
      try {
        let text = '';
        for await (const chunk of res) text += chunk;
        assert.equal(res.statusCode, 413);
        assert.equal(typeof JSON.parse(text).error, 'string');
        assert.equal(req.writableEnded, false);
        resolve();
      } catch (error) {
        reject(error);
      } finally {
        req.end();
      }
    });
    // Deliberately leave the upload open until the complete 413 has arrived.
    if (declared) req.flushHeaders();
    else {
      req.write(Buffer.alloc(limit, 32));
      req.write(' ');
    }
  });
}

for (const [path, limit] of [
  ['/api/chat/key', 16 * 1024], ['/api/chat', 160 * 1024], ['/api/data', 2 * 1024 * 1024]
]) {
  test(path + ' rejects oversized Content-Length immediately', () => checkEarlyResponse(path, limit, true));
  test(path + ' rejects chunked overflow before end', () => checkEarlyResponse(path, limit, false));
}

test('accept a body exactly at the limit and reject malformed JSON', async () => {
  const send = body => fetch(origin + '/api/data', {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body
  });
  const ok = await send('{"action":"read"}'.padEnd(2 * 1024 * 1024));
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { state: {} });
  const malformed = await send('{');
  assert.equal(malformed.status, 400);
  assert.equal(typeof (await malformed.json()).error, 'string');
});
