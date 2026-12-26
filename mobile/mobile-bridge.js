import { createChat } from './chat-client.mjs';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Preferences } from '@capacitor/preferences';
import { LocalNotifications } from '@capacitor/local-notifications';

const native = Capacitor.getPlatform() === 'android';
const stateKey = 'cozy-companion-prototype-v1';
const chatKeys = new Set(['xiaoyin-chat-api-v1', 'xiaoyin-chat-history-v1']);
const alarmId = 202604;
const channelId = 'xiaoyin-timer';
let cachedState;
let pendingState;
let saving = false;
let alarmRevision = 0;
let alarmQueue = Promise.resolve();
let requestedPermission = false;

function fromWebStorage() {
  try { return localStorage.getItem(stateKey); } catch { return null; }
}

function saveWebStorage(value) {
  try { localStorage.setItem(stateKey, value); return true; } catch { return false; }
}

async function loadState() {
  cachedState = fromWebStorage();
  if (!native) return;
  try {
    const { value } = await Preferences.get({ key: stateKey });
    if (value !== null) {
      cachedState = value;
      saveWebStorage(value);
    } else if (cachedState !== null) {
      await Preferences.set({ key: stateKey, value: cachedState });
    }
  } catch {}
}

async function flushState() {
  if (saving || !native) return;
  saving = true;
  try {
    while (pendingState !== undefined) {
      const value = pendingState;
      pendingState = undefined;
      await Preferences.set({ key: stateKey, value });
    }
  } catch {
    pendingState = cachedState;
  } finally {
    saving = false;
  }
}

window.xiaoyinStorage = {
  ready: loadState(),
  getItem(key) {
    if (key === stateKey) return cachedState ?? null;
    try { return chatKeys.has(key) ? localStorage.getItem(key) : null; } catch { return null; }
  },
  setItem(key, value) {
    if (chatKeys.has(key)) {
      try { localStorage.setItem(key, value); return true; } catch { return false; }
    }
    if (key !== stateKey) return false;
    cachedState = value;
    const webSaved = saveWebStorage(value);
    if (native) {
      pendingState = value;
      void flushState();
    }
    return webSaved || native;
  }
};

function setNotificationStatus(message) {
  document.getElementById('mobileNotificationStatus').textContent = message;
}

async function prepareChannel() {
  await LocalNotifications.createChannel({
    id: channelId,
    name: '小音计时',
    description: '专注或休息结束时提醒',
    importance: 4,
    visibility: 1
  });
}

function updateTimerAlarm(deadline, mode, mayAsk = false) {
  if (!native) return;
  const revision = ++alarmRevision;
  alarmQueue = alarmQueue.then(async () => {
    if (revision !== alarmRevision) return;
    await LocalNotifications.cancel({ notifications: [{ id: alarmId }] });
    if (!deadline || revision !== alarmRevision || deadline <= Date.now()) return;
    let permission = await LocalNotifications.checkPermissions();
    if (mayAsk && !requestedPermission && permission.display === 'prompt') {
      requestedPermission = true;
      permission = await LocalNotifications.requestPermissions();
    }
    if (revision !== alarmRevision || deadline <= Date.now() || permission.display !== 'granted') {
      if (permission.display !== 'granted') setNotificationStatus('开启通知后，锁屏时也能收到到点提醒。');
      return;
    }
    await prepareChannel();
    if (revision !== alarmRevision || deadline <= Date.now()) return;
    const focus = mode === 'focus';
    await LocalNotifications.schedule({
      notifications: [{
        id: alarmId,
        channelId,
        title: focus ? '小音 · 专注完成' : '小音 · 休息结束',
        body: focus ? '这一段做完啦，回来歇一会儿。' : '休息结束啦，准备好再开始。',
        schedule: { at: new Date(deadline), allowWhileIdle: true }
      }]
    });
  }).catch(() => setNotificationStatus('系统未能安排提醒，请检查小音的通知和闹钟权限。'));
}

async function enableNotifications() {
  if (!native) return;
  try {
    requestedPermission = true;
    const permission = await LocalNotifications.requestPermissions();
    if (permission.display !== 'granted') {
      setNotificationStatus('通知未开启，可到手机系统设置里打开。');
      return;
    }
    const exact = await LocalNotifications.checkExactNotificationSetting();
    if (exact.exact_alarm === 'denied') {
      setNotificationStatus('请在系统页面允许小音安排准时提醒。');
      await LocalNotifications.changeExactNotificationSetting();
      return;
    }
    setNotificationStatus('通知已开启。');
  } catch {
    setNotificationStatus('请到手机系统设置里检查通知和闹钟权限。');
  }
}

const chat = createChat(registerPlugin('XiaoyinChat'));
const previewOnly = async () => ({ error: '请安装安卓版后再使用 AI 聊天。' });
window.xiaoyinMobile = {
  native,
  chat: native ? chat : { key: previewOnly, reply: previewOnly },
  updateTimerAlarm,
  enableNotifications,
  onResume(callback) {
    if (native) {
      App.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          void flushState();
          callback();
        }
      });
    }
  }
};

for (const [button, pane] of [
  ['mobileFocusNav', 'mobileFocusPane'], ['mobileNotesNav', 'deskNotePanel'],
  ['mobileAudioNav', 'mobileAudioPane'], ['mobileSettingsNav', 'mobileSettingsPane']
]) {
  document.getElementById(button)?.addEventListener('click', () => {
    const target = document.getElementById(pane);
    if (!target) return;
    if (pane === 'mobileFocusPane') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (target instanceof HTMLDetailsElement) target.open = true;
    target.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
}

document.getElementById('mobileChatNav').onclick = () => document.getElementById('openAiChat').click();
document.getElementById('mobileApi').onclick = () => document.getElementById('openAiChatSettings').click();
const palette = document.getElementById('xyPalette');
if (!palette.showPopover) {
  const menu = document.getElementById('xyMenu');
  palette.hidden = true;
  menu.onclick = () => { palette.hidden = !palette.hidden; };
  document.addEventListener('pointerdown', e => {
    if (!palette.contains(e.target) && !menu.contains(e.target)) palette.hidden = true;
  });
}
