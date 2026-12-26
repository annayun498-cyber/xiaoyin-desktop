import { execFile } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { forgetKey, hasSavedKey, loadKey, migrateSavedKeys, saveKey } from './credential-store.mjs';
import { readState, saveState } from './project-data.mjs';

import { buildProviderRequest, providerUrl, validKey, replyText, replyParts, StreamError } from './chat-protocol.mjs';
export { replyText };

const root = path.dirname(fileURLToPath(import.meta.url));
const host = '127.0.0.1';
const defaultPort = 8766;
let origin = '';
const deepSeekApiKey = process.env.XIAOYIN_DEEPSEEK_KEY?.trim() || '';
delete process.env.XIAOYIN_DEEPSEEK_KEY;
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav'
};
function json(response, status, value) {
  if (response.destroyed) return;
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(value));
}

async function readKey(format, url) {
  try {
    return await loadKey(format, url);
  } catch {
    throw new Error('Windows 无法读取已保存的密钥，请在 AI 接口设置里重新填写。');
  }
}

export function providerRequest(input, streaming = false) {
  return buildProviderRequest(input, streaming, { readKey, deepSeekApiKey });
}

async function readLocalJson(request, response, limit) {
  if (request.headers.origin !== origin || !/^application\/json(?:;|$)/i.test(request.headers['content-type'] ?? '')) {
    json(response, 403, { error: '请在小音的本机页面里发送。' });
    return;
  }
  if (Number(request.headers['content-length']) > limit) {
    request.resume();
    json(response, 413, { error: '这次发送的内容太长了。' });
    return;
  }
  const chunks = [];
  let total = 0;
  // 退出循环时保留请求流，避免提前断开连接，确保客户端能收到完整的 413。
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    total += chunk.length;
    if (total > limit) break;
    chunks.push(chunk);
  }
  if (total > limit) {
    request.resume();
    json(response, 413, { error: '这次发送的内容太长了。' });
    return;
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    json(response, 400, { error: '请求格式不正确。' });
  }
}

async function handleCredential(request, response) {
  const input = await readLocalJson(request, response, 16 * 1024);
  if (input === undefined) return;
  const { action, format, baseUrl, apiKey } = input ?? {};
  let url;
  try {
    url = providerUrl(format, baseUrl);
  } catch {
    return json(response, 400, { error: '请检查 API 格式和地址。' });
  }
  try {
    if (action === 'status') return json(response, 200, { saved: await hasSavedKey(format, url) });
    if (action === 'save') {
      if (!validKey(apiKey) || !apiKey.trim()) return json(response, 400, { error: '请输入有效的 API 密钥。' });
      await saveKey(format, url, apiKey.trim());
      return json(response, 200, { saved: true });
    }
    if (action === 'forget') {
      await forgetKey(format, url);
      return json(response, 200, { saved: false });
    }
    return json(response, 400, { error: '未识别的密钥操作。' });
  } catch (error) {
    const message = error.code === 'XIAOYIN_DPAPI'
      ? 'Windows 未能加密密钥。请从当前登录的 Windows 账户双击「启动小音聊天.cmd」后重试。'
      : '无法读写小音的密钥文件，请检查项目文件夹的权限。';
    return json(response, 500, { error: message });
  }
}

async function handleData(request, response) {
  const input = await readLocalJson(request, response, 2 * 1024 * 1024);
  if (input === undefined) return;
  try {
    if (input?.action === 'read') return json(response, 200, { state: await readState() });
    if (input?.action === 'write') {
      await saveState(input.state);
      return json(response, 200, { saved: true });
    }
    return json(response, 400, { error: '未识别的数据操作。' });
  } catch {
    return json(response, 500, { error: '无法访问小音项目里的数据文件。' });
  }
}

// UTF-8 characters, lines, and complete events need not coincide with HTTP chunks.
async function streamReply(upstream, format, response, signal, timeout) {
  response.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache', Connection: 'keep-alive'
  });
  response.flushHeaders();
  let length = 0, visible = false;
  for await (const delta of replyParts(upstream, format)) {
    if (!delta || typeof delta !== 'string') continue;
    timeout.refresh();
    length += delta.length;
    if (length > 8000) throw new StreamError('回复超过 8000 字符，请分段提问。');
    if (delta.trim()) visible = true;
    if (!response.write(`data: ${JSON.stringify({ delta })}\n\n`)) await once(response, 'drain', { signal });
  }
  if (!visible) throw new StreamError('模型没有返回可显示的文字，请检查模型和 API 格式。');
  response.end('data: [DONE]\n\n');
}

async function handleChat(request, response, streaming = false) {
  const input = await readLocalJson(request, response, 160 * 1024);
  if (input === undefined) return;
  let provider;
  try {
    provider = await providerRequest(input, streaming);
  } catch (error) {
    const message = error instanceof TypeError || error instanceof SyntaxError
      ? '请检查 API 地址和请求设置。'
      : error.message;
    return json(response, 400, { error: message });
  }
  if (response.destroyed) return;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90000);
  response.once('close', () => controller.abort());
  try {
    const upstream = await fetch(provider.url, {
      method: 'POST', headers: provider.headers, body: JSON.stringify(provider.body),
      redirect: 'error', signal: controller.signal
    });
    if (!upstream.ok) {
      await upstream.body?.cancel();
      const messages = {
        400: 'API 拒绝了这次请求，请检查接口格式和模型名。',
        401: 'API 密钥无效或已过期。',
        402: 'API 平台提示余额不足。',
        403: '这个密钥没有调用该模型的权限。',
        404: '找不到接口或模型，请检查地址和模型名。',
        429: '请求太频繁或额度已用完。'
      };
      return json(response, 502, { error: messages[upstream.status] || `AI 平台返回了 HTTP ${upstream.status}。` });
    }
    if (streaming) return await streamReply(upstream, provider.format, response, controller.signal, timeout);
    const text = replyText(provider.format, await upstream.json());
    if (typeof text !== 'string' || !text.trim()) {
      return json(response, 502, { error: '模型没有返回可显示的文字，请检查模型和 API 格式。' });
    }
    return json(response, 200, { reply: text.trim().slice(0, 8000) });
  } catch (error) {
    if (response.destroyed || response.writableEnded) return;
    const message = controller.signal.aborted ? 'AI 回复超时了，请再试一次。'
      : error instanceof StreamError ? error.message
      : error instanceof SyntaxError ? '接口返回了无法识别的内容，请检查 API 地址和格式。'
      : '连不上 AI 接口，请检查地址和网络。';
    if (response.headersSent) return response.end(`data: ${JSON.stringify({ error: message })}\n\n`);
    return json(response, 502, { error: message });
  } finally {
    clearTimeout(timeout);
  }
}

async function serveFile(request, response, urlPath) {
  const relative = urlPath === '/' ? '/index.html' : urlPath;
  const pathname = path.resolve(root, `.${relative}`);
  const extension = path.extname(pathname).toLowerCase();
  const isPage = [
    '/index.html', '/styles.css', '/ambience.js', '/desk-pet.js', '/timer.js',
    '/app.js', '/chat.js', '/storage.js'
  ].includes(relative);
  if ((!isPage && !(relative.startsWith('/assets/') && pathname.startsWith(path.join(root, 'assets') + path.sep)))
      || !mime[extension]) return json(response, 404, { error: '找不到文件。' });
  const info = await stat(pathname).catch(() => null);
  if (!info?.isFile()) return json(response, 404, { error: '找不到文件。' });

  const headers = { 'Content-Type': mime[extension], 'Content-Length': info.size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
  let status = 200;
  let range;
  if (request.headers.range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range);
    const start = match?.[1] ? Number(match[1]) : Math.max(0, info.size - Number(match?.[2]));
    const end = match?.[1] && match[2] ? Math.min(Number(match[2]), info.size - 1) : info.size - 1;
    if (!match || (!match[1] && !match[2]) || start > end || !Number.isSafeInteger(start)) {
      response.writeHead(416, { 'Content-Range': `bytes */${info.size}` });
      return response.end();
    }
    status = 206;
    range = { start, end };
    headers['Content-Range'] = `bytes ${start}-${end}/${info.size}`;
    headers['Content-Length'] = end - start + 1;
  }
  response.writeHead(status, headers);
  if (request.method === 'HEAD') return response.end();
  const stream = createReadStream(pathname, range);
  stream.on('error', () => response.destroy());
  response.once('close', () => stream.destroy());
  stream.pipe(response);
}

const server = createServer(async (request, response) => {
  if (!origin || `http://${request.headers.host}` !== origin) return json(response, 403, { error: '只允许从本机访问。' });
  try {
    const urlPath = decodeURIComponent(new URL(request.url, origin).pathname);
    if (request.method === 'POST' && urlPath === '/api/chat') return await handleChat(request, response);
    if (request.method === 'POST' && urlPath === '/api/chat/stream') return await handleChat(request, response, true);
    if (request.method === 'POST' && urlPath === '/api/chat/key') return await handleCredential(request, response);
    if (request.method === 'POST' && urlPath === '/api/data') return await handleData(request, response);
    if (request.method === 'GET' || request.method === 'HEAD') return await serveFile(request, response, urlPath);
    return json(response, 405, { error: '这个地址不支持该请求。' });
  } catch {
    if (!response.headersSent) json(response, 400, { error: '请求出了点问题，请重试。' });
    else response.destroy();
  }
});
export async function startChatServer(port = defaultPort) {
  await migrateSavedKeys().catch(() => {
    console.error('Could not copy previously saved Windows credentials. You can save the key again in AI settings.');
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.off('error', reject);
      origin = `http://${host}:${server.address().port}`;
      resolve();
    });
  });
  return { server, origin };
}

if (import.meta.main) {
  try {
    const running = await startChatServer();
    console.log(`Xiaoyin is running at ${running.origin}. Keep this window open while chatting.`);
    if (process.argv.includes('--open') && process.platform === 'win32') {
      execFile('explorer.exe', [`${running.origin}/?chat=1`], { windowsHide: true });
    }
  } catch (error) {
    if (error.code === 'EADDRINUSE') console.error(`Port ${defaultPort} is already in use. If Xiaoyin is running, visit http://${host}:${defaultPort}.`);
    else console.error(`Could not start Xiaoyin: ${error.code || error.message}`);
    process.exitCode = 1;
  }
}
