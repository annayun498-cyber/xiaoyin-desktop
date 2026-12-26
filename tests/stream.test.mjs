import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { after, test } from 'node:test';

delete process.env.LOCALAPPDATA;
delete process.env.XIAOYIN_DEEPSEEK_KEY;
const data = await mkdtemp(join(tmpdir(), 'xy-stream-'));
process.env.XIAOYIN_DATA_DIR = data;
const { startChatServer } = await import('../chat-server.mjs');
const { server, origin } = await startChatServer(0);
let received, produce;
const provider = createServer(async (req, res) => {
  req.setEncoding('utf8');
  let input = '';
  for await (const chunk of req) input += chunk;
  received = {url:req.url, accept:req.headers.accept, body: JSON.parse(input)};
  await produce(res);
});
provider.listen(0, '127.0.0.1');
await once(provider,'listening');
after(async () => {
  for (const s of [server, provider]) { s.close(); s.closeAllConnections(); }
  await rmdir(data);
});
const post = (format='openai', stream=true) => fetch(origin + '/api/chat' + (stream ? '/stream' : ''), {
  method: 'POST', headers: {Origin:origin, 'Content-Type':'application/json'},
  body: JSON.stringify({format, baseUrl:'http://127.0.0.1:'+provider.address().port+'/v1',model:'sample',apiKey:'',
    deskContext:{task:'复习索引'},messages:[{role:'user',content:'测试'}]})
});
const sse = obj => 'data: '+JSON.stringify(obj)+'\r\n\r\n';
const delta = content => sse({choices:[{delta:{content}}]});
const headers = res => res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8'});
const packets = str => str.trim().split('\n\n').map(x => x==='data: [DONE]'?'done':JSON.parse(x.slice(6)));

test('OpenAI SSE splits Chinese UTF-8 / CRLF, comments, combined frames, no private reasoning',async()=>{
  produce=async res=>{
    headers(res);
    res.write(': ping\r\n\r\n'+sse({choices:[{delta:{reasoning_content:'hidden'}}]}));
    const raw=Buffer.from(delta('小音✨'));
    const pos=raw.indexOf(Buffer.from('小'))+1;
    res.write(raw.subarray(0,pos));await wait(15);res.write(raw.subarray(pos,-3));await wait(15);
    res.write(raw.subarray(-3));
    res.end(delta('\n你好')+sse({choices:[]})+'data: [DONE]\n\n');
  };
  const r=await post();
  assert.equal(received.body.stream,true);
  assert.equal(received.accept,'text/event-stream');
  assert.equal(received.url,'/v1/chat/completions');
  assert.match(received.body.messages[0].content,/复习索引/);
  assert.equal(r.headers.get('content-type'),'text/event-stream; charset=utf-8');
  assert.equal(r.headers.get('cache-control'),'no-cache');assert.equal(r.headers.get('connection'),'keep-alive');
  assert.deepEqual(packets(await r.text()),[{delta:'小音✨'},{delta:'\n你好'},'done']);
});
test('Anthropic text only, multiline data, ping, message_stop',async()=>{
  produce=res=>{headers(res);res.end('event: ping\n'+sse({type:'ping'})+
    sse({type:'content_block_delta',delta:{type:'thinking_delta',thinking:'hidden'}})+
    'event: content_block_delta\ndata: {"type":"content_block_delta",\ndata: "delta":{"type":"text_delta","text":"你好"}}\n\n'+
    'event: message_stop\n'+sse({type:'message_stop'}))};
  const r=await post('anthropic');
  assert.equal(received.body.stream,true);assert.equal(received.url,'/v1/messages');
  assert.match(received.body.system,/复习索引/);
  assert.deepEqual(packets(await r.text()),[{delta:'你好'},'done']);
});
test('Gemini visible parts including final STOP, no thinking',async()=>{
  produce=res=>{headers(res);res.end(sse({candidates:[{content:{parts:[{text:'hidden',thought:true},{text:'甲'},{text:'乙'}]}}]})+
    sse({candidates:[{content:{parts:[{text:'丙'}]},finishReason:'STOP'}]}))};
  const r=await post('gemini');
  assert.equal(received.url,'/v1/models/sample:streamGenerateContent?alt=sse');assert.equal(received.body.stream,undefined);
  assert.match(received.body.systemInstruction.parts[0].text,/复习索引/);
  assert.deepEqual(packets(await r.text()),[{delta:'甲'},{delta:'乙'},{delta:'丙'},'done']);
});
test('normal connection check remains JSON and a JSON-only provider needs no retry',async()=>{
  produce=res=>{res.setHeader('content-type','application/json');res.end(JSON.stringify({choices:[{message:{content:'好了'}}]}))};
  const r=await post('openai',false);
  assert.equal(received.body.stream,undefined);assert.equal(received.accept,'application/json');
  assert.deepEqual(await r.json(),{reply:'好了'});
  assert.deepEqual(packets(await (await post()).text()),[{delta:'好了'},'done']);
});
for (const [name,frames] of [
  ['unexpected EOF',delta('半条')],
  ['SSE error',delta('半条')+sse({error:{message:'do not forward'}})],
  ['malformed JSON',delta('半条')+'data: {broken\n\n'],
  ['empty reply','data: [DONE]\n\n'],
  ['length cap',delta('字'.repeat(8001))+'data: [DONE]\n\n'],
  ['partial generation',delta('半条')+sse({choices:[{delta:{},finish_reason:'length'}]})+'data: [DONE]\n\n']
]){
  test('no successful end after '+name,async()=>{
    produce=res=>{headers(res);res.end(frames)};
    const events=packets(await (await post()).text());
    assert.ok(events.at(-1).error && !events.includes('done'));
    assert.doesNotMatch(events.at(-1).error,/do not forward/);
  });
}
test('upstream HTTP errors stay JSON before stream starts',async()=>{
  produce=res=>{res.writeHead(401);res.end('private details')};
  const r=await post();assert.equal(r.status,502);assert.match((await r.json()).error,/密钥/);
});
test('client cancellation closes upstream',async()=>{
  let signal;
  const closed = new Promise(ok=>{signal=ok});
  produce=res=>{headers(res);res.once('close',signal);res.write(delta('开头'))};
  const r=await post();await r.body.cancel();
  await Promise.race([closed,wait(2500,false,{ref:false}).then(()=>{throw Error('not canceled')})]);
});
