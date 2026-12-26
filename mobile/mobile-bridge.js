import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Preferences } from '@capacitor/preferences';
import { LocalNotifications } from '@capacitor/local-notifications';

const native = Capacitor.getPlatform() === 'android';
const stateKey = 'cozy-companion-prototype-v1';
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
  getItem: key => key === stateKey ? cachedState ?? null : null,
  setItem(key, value) {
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

window.xiaoyinMobile = {
  native,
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
    if (target instanceof HTMLDetailsElement) target.open = true;
    target.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
}
