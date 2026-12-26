(() => {
  const keys = ['cozy-companion-prototype-v1', 'xiaoyin-chat-api-v1', 'xiaoyin-chat-history-v1'];
  const pendingKey = 'xiaoyin-data-pending-v1';
  const isLocalServer = location.protocol === 'http:' && location.hostname === '127.0.0.1';
  const values = new Map();
  const pending = new Map();
  let writeTimer;
  let writing = false;
  let finishWrite;

  function browserGet(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  function browserSet(key, value) {
    try { localStorage.setItem(key, value); return true; } catch { return false; }
  }

  function showStorageError(failed) {
    const status = document.getElementById('projectStorageStatus');
    if (status) status.hidden = !failed;
  }

  async function sendData(payload) {
    const body = JSON.stringify(payload);
    const keepalive = payload.action === 'write' && new TextEncoder().encode(body).length < 60 * 1024;
    const response = await fetch('/api/data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive,
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error('Project storage unavailable');
    return response.json();
  }

  function savePending() {
    browserSet(pendingKey, JSON.stringify(Object.fromEntries(pending)));
  }

  async function flush() {
    clearTimeout(writeTimer);
    if (!pending.size || writing || !isLocalServer) return;
    writing = true;
    let succeeded = false;
    const snapshot = Object.fromEntries(pending);
    try {
      const result = await sendData({ action: 'write', state: snapshot });
      if (result.saved !== true) throw new Error('Project save failed');
      for (const [key, value] of Object.entries(snapshot)) {
        if (pending.get(key) === value) pending.delete(key);
      }
      savePending();
      showStorageError(false);
      succeeded = true;
    } catch {
      showStorageError(true);
    } finally {
      writing = false;
      finishWrite?.();
      finishWrite = undefined;
      if (succeeded && pending.size) scheduleWrite();
    }
  }

  function scheduleWrite() {
    clearTimeout(writeTimer);
    writeTimer = setTimeout(flush, 200);
  }

  async function initialize() {
    if (!isLocalServer) return;
    let unsent = {};
    try { unsent = JSON.parse(browserGet(pendingKey) || '{}') || {}; } catch {}
    for (const key of keys) {
      if (typeof unsent[key] === 'string') {
        pending.set(key, unsent[key]);
        values.set(key, unsent[key]);
      }
    }
    try {
      const { state } = await sendData({ action: 'read' });
      for (const key of keys) {
        if (pending.has(key)) continue;
        const stored = state?.[key];
        if (typeof stored === 'string') {
          values.set(key, stored);
          browserSet(key, stored);
        } else {
          const previous = browserGet(key);
          if (previous !== null) pending.set(key, previous);
        }
      }
      savePending();
      if (pending.size) scheduleWrite();
    } catch {
      showStorageError(true);
    }
  }

  for (const key of keys) {
    const value = browserGet(key);
    if (value !== null) values.set(key, value);
  }
  window.xiaoyinStorage = {
    ready: initialize(),
    getItem: key => values.get(key) ?? null,
    async flushOnExit() {
      if (writing) await new Promise(resolve => { finishWrite = resolve; });
      await flush();
    },
    setItem(key, value) {
      if (values.get(key) === value && !pending.has(key)) return true;
      values.set(key, value);
      const browserSaved = browserSet(key, value);
      if (isLocalServer) {
        pending.set(key, value);
        savePending();
        scheduleWrite();
      }
      return browserSaved || isLocalServer;
    }
  };
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flush();
  });
})();
