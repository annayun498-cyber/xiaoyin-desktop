import { buildProviderRequest, providerUrl, replyParts, StreamError, validKey } from '../chat-protocol.mjs';

function endpoint({ format, baseUrl }) {
  const url = providerUrl(format, baseUrl);
  if (url.protocol !== 'https:') throw new Error('安卓版只支持 HTTPS 接口。');
  return { format, baseUrl: url.href.replace(/\/+$/, '') };
}

// Preserve byte boundaries across the native bridge. The shared parser decodes UTF-8
// incrementally and handles SSE, interrupted replies and JSON-only servers.
function request(plugin, options) {
  return new Promise((resolve, reject) => {
    let controller, ended = false;
    function fail(error) {
      if (ended) return;
      ended = true;
      if (controller) controller.error(error);
      else reject(error);
    }
    plugin.send(options, (packet, error) => {
      if (ended) return;
      if (error) return fail(error);
      try {
        if (packet.type) {
          const body = new ReadableStream({
            start(stream) { controller = stream; },
            cancel() { ended = true; }
          });
          resolve(new Response(body, { headers: { 'Content-Type': packet.type } }));
        } else if (packet.done) {
          controller.close();
          ended = true;
        } else {
          controller.enqueue(Uint8Array.from(atob(packet.bytes), c => c.charCodeAt(0)));
        }
      } catch (failure) { fail(failure); }
    }).catch(fail);
  });
}

export function createChat(plugin) {
  return {
    async key(action, input, apiKey) {
      try {
        if (action === 'save' && (!apiKey || !validKey(apiKey))) throw new Error('请填写有效的密钥。');
        return await plugin.credential({ ...endpoint(input), action, apiKey });
      } catch (error) {
        return { error: error.message || '无法访问手机密钥存储。' };
      }
    },

    async reply(input, onDelta) {
      try {
        const target = endpoint(input);
        const streaming = !!onDelta;
        const { url, body } = await buildProviderRequest(input, streaming);
        const response = await request(plugin, {
          ...target, url: url.href, body: JSON.stringify(body), streaming, apiKey: input.apiKey
        });
        let reply = '';
        for await (const delta of replyParts(response, target.format)) {
          if (typeof delta !== 'string') throw new StreamError('回复格式不正确。');
          reply += delta;
          if (reply.length > 8000) throw new StreamError('回复超过 8000 字符，请分段提问。');
          if (delta) onDelta?.(delta);
        }
        return reply.trim() ? { reply } : { error: '模型没有返回文字，请检查模型和 API 格式。' };
      } catch (error) {
        if (error instanceof SyntaxError || error instanceof TypeError) return { error: '请检查接口地址和返回格式。' };
        return { error: error.message || '无法连接，请检查手机网络和接口设置。' };
      }
    }
  };
}
