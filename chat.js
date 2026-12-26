(async () => {
  const storage = window.xiaoyinStorage;
  await storage.ready;
  const element = id => document.getElementById(id);
  const dialog = element('aiChat');
  const fields = element('aiChatFields');
  const settings = element('aiChatSettings');
  const preset = element('aiChatPreset');
  const apiUrl = element('aiChatUrl');
  const model = element('aiChatModel');
  const apiKey = element('aiChatKey');
  const saveApiKey = element('saveAiKey');
  const forgetApiKey = element('forgetAiKey');
  const keyStatus = element('aiKeyStatus');
  const log = element('aiChatLog');
  const status = element('aiChatStatus');
  const settingsStatus = element('aiSettingsStatus');
  const form = element('aiChatForm');
  const input = element('aiChatInput');
  const askNextStep = element('askNextStep');
  const send = element('sendAiChat');
  const test = element('testAiChat');
  const clear = element('clearAiChat');
  const mobileChat = window.xiaoyinMobile?.chat;
  const canChat = !!mobileChat || (location.protocol === 'http:' && location.hostname === '127.0.0.1');
  const settingsKey = 'xiaoyin-chat-api-v1';
  const historyKey = 'xiaoyin-chat-history-v1';
  const historyLimit = 60;
  const presets = {
    deepseek: { url: 'https://api.deepseek.com', model: 'deepseek-flash', format: 'openai' },
    openai: { url: 'https://api.openai.com/v1', model: '', format: 'openai' },
    anthropic: { url: 'https://api.anthropic.com/v1', model: '', format: 'anthropic' },
    gemini: { url: 'https://generativelanguage.googleapis.com/v1beta', model: '', format: 'gemini' }
  };
  const messages = [];
  let pending = false;
  let keyStatusRequest = 0;
  let saved = {};
  try { saved = JSON.parse(storage.getItem(settingsKey) || '{}') || {}; } catch {}
  try {
    const history = JSON.parse(storage.getItem(historyKey) || '[]');
    if (Array.isArray(history) && history.length % 2 === 0 && history.every((message, index) =>
      message?.role === (index % 2 ? 'assistant' : 'user') && typeof message.content === 'string'
      && message.content.trim() && message.content.length <= 8000)) {
      messages.push(...history.slice(-historyLimit));
    }
  } catch {}
  preset.value = Object.hasOwn(presets, saved.preset) ? saved.preset : 'deepseek';
  apiUrl.value = typeof saved.url === 'string' ? saved.url : presets[preset.value].url;
  model.value = typeof saved.model === 'string' ? saved.model : presets[preset.value].model;
  let lastEndpoint = apiUrl.value.trim();

  function saveSettings() {
    try {
      const url = new URL(apiUrl.value.trim());
      if (url.username || url.password || url.search || url.hash) return;
      storage.setItem(settingsKey, JSON.stringify({ preset: preset.value, url: apiUrl.value.trim(), model: model.value.trim() }));
    } catch {}
  }

  function saveConversation() {
    storage.setItem(historyKey, JSON.stringify(messages));
  }

  function scrollToLatest() {
    log.scrollTop = log.scrollHeight;
  }

  function appendMessage(role, text) {
    const bubble = document.createElement('div');
    const name = document.createElement('b');
    const body = document.createElement('p');
    bubble.className = 'ai-chat-message';
    bubble.dataset.role = role;
    name.textContent = role === 'user' ? '你' : '小音';
    body.textContent = text;
    bubble.append(name, body);
    log.append(bubble);
    scrollToLatest();
    return bubble;
  }

  function renderConversation() {
    log.replaceChildren();
    appendMessage('assistant', '我在呢。今天想聊点什么？');
    for (const message of messages) appendMessage(message.role, message.content);
  }

  function resetConversation() {
    messages.length = 0;
    renderConversation();
    saveConversation();
    if (canChat) status.textContent = '';
  }

  function setPending(value, activity = 'chat') {
    pending = value;
    send.disabled = value;
    askNextStep.disabled = value;
    clear.disabled = value;
    fields.disabled = value;
    send.textContent = value && activity === 'chat' ? '等小音回复…' : '发送';
    test.textContent = value && activity === 'test' ? '正在测试…' : '测试连接';
  }

  function endpointOrigin(value) {
    try { return new URL(value).origin; } catch { return ''; }
  }

  function credentialSettings() {
    return { format: presets[preset.value].format, baseUrl: apiUrl.value.trim() };
  }

  function enteredKey() {
    return apiKey.value.trim().replace(/^Bearer\s+/i, '');
  }

  function connectionSettings(testing = false) {
    const baseUrl = apiUrl.value.trim();
    const selectedModel = model.value.trim();
    if (!baseUrl || !apiUrl.checkValidity() || !selectedModel) {
      if (testing) {
        settingsStatus.textContent = '先填写 API 地址和模型名。';
        (baseUrl && apiUrl.checkValidity() ? model : apiUrl).focus();
      } else {
        status.textContent = '请先在主页的「AI 接口设置」填写 API 地址和模型名。';
      }
      return null;
    }
    return {
      ...credentialSettings(),
      model: selectedModel,
      apiKey: enteredKey()
    };
  }

  function readDeskContext() {
    let desk;
    try { desk = JSON.parse(storage.getItem('cozy-companion-prototype-v1')); } catch { return; }
    if (!desk || typeof desk !== 'object' || Array.isArray(desk)) return;
    const text = value => typeof value === 'string' ? Array.from(value.trim()).slice(0, 200).join('') : '';
    const task = text(desk.task);
    const noteTask = text(desk.deskNote?.task);
    // 切换主任务时，桌边笔记仍可能保留上一个任务的内容。
    const note = task && noteTask && task !== noteTask ? null : desk.deskNote;
    const today = desk.day === new Date().toLocaleDateString('sv-SE');
    const count = value => today && Number.isSafeInteger(value) && value >= 0 ? value : 0;
    const timer = desk.timer;
    const deadline = Number.isFinite(timer?.deadline) ? timer.deadline : 0;
    const running = deadline > Date.now();
    let timerMode = ['focus', 'short', 'long'].includes(timer?.mode) ? timer.mode : 'focus';
    if (!running) {
      if (timer?.remaining === 0 || deadline > 0) timerMode = timerMode === 'focus' ? 'done' : 'focus';
      else if (timer?.paused === true) timerMode = 'paused';
    }
    return {
      task,
      deskNote: { progress: text(note?.progress), next: text(note?.next) },
      minutes: count(desk.minutes), sessions: count(desk.sessions),
      timerMode, running
    };
  }

  // Our local relay emits one data line per event, independent of provider format.
  async function readReply(response, onDelta) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let buffer = '', reply = '';
    try {
      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const lines = buffer.split('\n');
        buffer = lines.pop();
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const data = line.slice(5).trim();
          if (data === '[DONE]') return reply.trim() ? { reply } : { error: '小音没收到回复，请再试一次。' };
          const item = JSON.parse(data);
          if (item.error) return { error: item.error };
          if (typeof item.delta !== 'string') throw new Error('Invalid stream');
          reply += item.delta;
          onDelta(item.delta);
        }
        if (done) break;
      }
      return { error: '回复意外中断，请重试。' };
    } finally {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
  }

  async function requestReply(connection, context, deskContext, onDelta) {
    if (mobileChat) return mobileChat.reply({ ...connection, messages: context, deskContext }, onDelta);
    try {
      const response = await fetch(onDelta ? '/api/chat/stream' : '/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...connection, messages: context, deskContext })
      });
      if (response.ok && onDelta) return await readReply(response, onDelta);
      const result = await response.json();
      if (!response.ok || typeof result.reply !== 'string') {
        return { error: result.error || '小音没收到回复，请再试一次。' };
      }
      return { reply: result.reply };
    } catch {
      return { error: '小音的本机服务没有响应。请确认启动窗口还开着，再试一次。' };
    }
  }

  async function requestKey(action, connection, key) {
    if (mobileChat) return mobileChat.key(action, connection, key);
    try {
      const response = await fetch('/api/chat/key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...connection, action, ...(key ? { apiKey: key } : {}) })
      });
      const result = await response.json();
      if (!response.ok || typeof result.saved !== 'boolean') {
        return { error: result.error || '本机服务没有返回密钥状态。' };
      }
      return result;
    } catch {
      return { error: '无法访问本机密钥存储，请检查启动窗口。' };
    }
  }

  function showStoredKey(savedKey) {
    forgetApiKey.hidden = !savedKey;
    apiKey.placeholder = savedKey ? '已加密保存，留空即可使用' : mobileChat ? '填写所选平台的 API 密钥' : '无需密钥的本机接口可以留空';
    keyStatus.textContent = savedKey
      ? '已为此 API 地址保存密钥，重启后仍可使用。'
      : mobileChat ? '仅支持 HTTPS。点「记住密钥」后会加密保存在这台手机上。' : '记住后，密钥会加密保存在当前 Windows 账户下。';
  }

  async function refreshKeyStatus() {
    if (!canChat) return;
    const revision = ++keyStatusRequest;
    showStoredKey(false);
    const connection = credentialSettings();
    if (!connection.baseUrl || !apiUrl.checkValidity()) return;
    const result = await requestKey('status', connection);
    if (revision !== keyStatusRequest) return;
    if (result.error) keyStatus.textContent = result.error;
    else showStoredKey(result.saved);
  }

  async function updateStoredKey(action) {
    if (!canChat || pending) return;
    const connection = credentialSettings();
    if (!connection.baseUrl || !apiUrl.checkValidity()) {
      settingsStatus.textContent = '先填写有效的 API 地址。';
      apiUrl.focus();
      return;
    }
    const key = action === 'save' ? enteredKey() : '';
    if (action === 'save' && !key) {
      settingsStatus.textContent = '先填写要记住的 API 密钥。';
      apiKey.focus();
      return;
    }
    ++keyStatusRequest;
    setPending(true, 'key');
    settingsStatus.textContent = action === 'save' ? '正在加密保存…' : '正在清除…';
    const result = await requestKey(action, connection, key);
    setPending(false);
    if (result.error) {
      settingsStatus.textContent = result.error;
      return;
    }
    apiKey.value = '';
    saveSettings();
    showStoredKey(result.saved);
    settingsStatus.textContent = result.saved ? '密钥已保存。' : '已清除这个 API 地址保存的密钥。';
  }

  preset.addEventListener('change', () => {
    const choice = presets[preset.value];
    apiUrl.value = choice.url;
    lastEndpoint = choice.url;
    model.value = choice.model;
    apiKey.value = '';
    resetConversation();
    settingsStatus.textContent = '';
    saveSettings();
    refreshKeyStatus();
  });
  apiUrl.addEventListener('change', () => {
    const endpoint = apiUrl.value.trim();
    const clearedKey = apiKey.value && (mobileChat ? endpoint !== lastEndpoint : endpointOrigin(endpoint) !== endpointOrigin(lastEndpoint));
    if (clearedKey) apiKey.value = '';
    lastEndpoint = endpoint;
    resetConversation();
    settingsStatus.textContent = clearedKey ? 'API 地址已变化，请为新平台填写密钥。' : '';
    saveSettings();
    refreshKeyStatus();
  });
  model.addEventListener('change', () => {
    settingsStatus.textContent = '';
    saveSettings();
  });
  apiKey.addEventListener('input', () => { settingsStatus.textContent = ''; });
  function openChat() {
    if (!dialog.open) dialog.showModal();
    scrollToLatest();
    if (!mobileChat) input.focus();
  }
  function openSettings() {
    if (!settings.open) {
      settings.showModal();
      if (!pending) refreshKeyStatus();
    }
  }
  element('openAiChat').addEventListener('click', openChat);
  element('closeAiChat').addEventListener('click', () => dialog.close());
  element('openAiChatSettings').addEventListener('click', openSettings);
  element('closeAiChatSettings').addEventListener('click', () => settings.close());
  saveApiKey.addEventListener('click', () => updateStoredKey('save'));
  forgetApiKey.addEventListener('click', () => updateStoredKey('forget'));
  clear.addEventListener('click', () => {
    resetConversation();
    input.value = '';
    input.focus();
  });
  test.addEventListener('click', async () => {
    if (!canChat || pending) return;
    const connection = connectionSettings(true);
    if (!connection) return;
    saveSettings();
    setPending(true, 'test');
    settingsStatus.textContent = '正在向所选模型发送一句测试消息…';
    const result = await requestReply(connection, [{ role: 'user', content: '请只回复：你好。' }]);
    setPending(false);
    settingsStatus.textContent = result.error
      ?? (connection.apiKey ? '连接成功，已验证手填密钥。' : '连接成功，已收到模型回复。');
  });

  input.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (!event.repeat && !pending && canChat) form.requestSubmit();
  });
  askNextStep.addEventListener('click', () => {
    if (pending) return;
    openChat();
    const draft = input.value;
    const desk = readDeskContext();
    const task = desk?.task ? `刚才这段我在做「${desk.task}」` : '我刚完成了一段专注';
    const start = desk?.deskNote.next ? '从笔记里写的下一步开始，'
      : desk?.deskNote.progress ? '接着笔记里的进度，' : '';
    input.value = `小音，${task}。${start}帮我把接下来的事拆成两三步，先告诉我头五分钟做什么。`;
    if (canChat) form.requestSubmit();
    // 提交事件会同步取出提示词，保留用户之前写到一半的消息。
    if (draft) input.value = draft;
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!canChat || pending) return;
    const content = input.value.trim();
    if (!content) {
      input.focus();
      return;
    }
    const connection = connectionSettings();
    if (!connection) return;
    if (mobileChat) input.blur();
    saveSettings();
    const prompt = { role: 'user', content };
    const bubble = appendMessage(prompt.role, prompt.content);
    const assistant = appendMessage('assistant', '');
    const name = assistant.querySelector('b');
    const body = assistant.querySelector('p');
    const text = body.appendChild(document.createTextNode(''));
    name.textContent = '小音 · 正在想…';
    let follow = true, frame = 0;
    function onScroll() {
      follow = log.scrollHeight - log.clientHeight - log.scrollTop < 32;
    }
    function onDelta(delta) {
      if (!text.length) name.textContent = '小音';
      text.appendData(delta);
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        if (follow) scrollToLatest();
      });
    }
    log.addEventListener('scroll', onScroll);
    function keepUnansweredMessage() {
      if (!input.value.trim()) {
        bubble.remove();
        input.value = content;
      } else {
        bubble.querySelector('b').textContent = '你 · 未收到回复';
      }
    }
    setPending(true);
    status.textContent = '';
    input.value = '';
    try {
      const result = await requestReply(connection, [...messages.slice(-12), prompt], readDeskContext(), onDelta);
      if (result.error) {
        status.textContent = result.error;
        if (text.data.trim()) {
          name.textContent = '小音 · 回复中断，未保存';
          if (!input.value.trim()) input.value = content;
        } else {
          assistant.remove();
          keepUnansweredMessage();
        }
        return;
      }
      messages.push(prompt, { role: 'assistant', content: result.reply });
      if (messages.length > historyLimit) messages.splice(0, messages.length - historyLimit);
      saveConversation();
      window.dispatchEvent(new CustomEvent('xiaoyin:reply', { detail: { text: result.reply } }));
    } finally {
      log.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
      if (follow) scrollToLatest();
      setPending(false);
      if (dialog.open && !mobileChat) input.focus();
    }
  });
  renderConversation();
  function showStartupLink(target, query, label) {
    const link = document.createElement('a');
    link.href = `http://127.0.0.1:8766/?${query}`;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = label;
    target.append(link, '。如果页面打不开，先双击「启动小音聊天.cmd」。');
  }
  if (!canChat) {
    showStartupLink(status, 'chat=1', '打开本机聊天');
    showStartupLink(settingsStatus, 'settings=1', '打开本机接口设置');
    fields.disabled = send.disabled = true;
  } else {
    const parameters = new URLSearchParams(location.search);
    if (parameters.get('settings') === '1') openSettings();
    else if (parameters.get('chat') === '1') openChat();
  }
})();
