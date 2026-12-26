const { app, BrowserWindow, Menu, Tray, dialog, ipcMain, nativeImage, screen, shell } = require('electron');
const { existsSync } = require('node:fs');
const path = require('node:path');

app.setName('小音');
app.setAppUserModelId('Xiaoyin.CozyFocus');
app.setPath('userData', path.join(app.getPath('appData'), 'XiaoyinDesktop'));

let mainWindow;
let localServer;
let tray;
let quitting = false;
let closeToTray = true;

function showDesktop() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function chooseDataFolder() {
  if (!app.isPackaged) return path.join(app.getAppPath(), 'data');
  const executableFolder = path.dirname(process.execPath);
  const parent = path.dirname(executableFolder);
  // The release in this project uses the same files as the existing local page.
  if (existsSync(path.join(parent, 'chat-server.mjs')) && existsSync(path.join(parent, 'data', 'state.json'))) {
    return path.join(parent, 'data');
  }
  return path.join(executableFolder, 'data');
}

function isSameOrigin(address, expectedOrigin) {
  try { return new URL(address).origin === expectedOrigin; } catch { return false; }
}

function openMusicWebsite(address) {
  try {
    const url = new URL(address);
    if (url.protocol === 'https:' && ['music.163.com', 'www.music.163.com'].includes(url.hostname)) {
      shell.openExternal(url.href).catch(() => {});
    }
  } catch {}
}

async function openDesktop() {
  process.env.XIAOYIN_DATA_DIR = chooseDataFolder();
  const { startChatServer } = await import('./chat-server.mjs');
  const { server, origin } = await startChatServer(0);
  localServer = server;

  const petFolder = path.join(app.getAppPath(), 'assets', 'pet');
  const ico = nativeImage.createFromPath(path.join(petFolder, 'xiaoyin.ico'));
  const artwork = nativeImage.createFromPath(path.join(petFolder, 'xiaoyin-sprites.png'));
  const icon = ico.isEmpty() ? artwork.crop({ x: 520, y: 34, width: 234, height: 268 }).resize({ height: 128 }) : ico;
  const { width: availableWidth, height: availableHeight } = screen.getPrimaryDisplay().workAreaSize;
  Menu.setApplicationMenu(null);
  const window = new BrowserWindow({
    title: '小音 · 共桌时光',
    width: Math.min(1180, availableWidth),
    height: Math.min(750, availableHeight),
    minWidth: Math.min(740, availableWidth),
    minHeight: Math.min(520, availableHeight),
    show: false,
    backgroundColor: '#292721',
    icon,
    webPreferences: {
      nodeIntegration: false, contextIsolation: true, sandbox: true,
      backgroundThrottling: false, preload: path.join(app.getAppPath(), 'desktop-preload.cjs')
    }
  });
  mainWindow = window;
  tray = new Tray(icon);
  tray.setToolTip('小音 · 共桌时光');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '打开小音', click: showDesktop },
    { type: 'separator' },
    { label: '退出小音', click: () => app.quit() }
  ]));
  tray.on('click', showDesktop);
  tray.on('balloon-click', showDesktop);
  const syncVisibility = () => {
    if (!window.webContents.isDestroyed()) window.webContents.send('xiaoyin:visibility', window.isVisible() && !window.isMinimized());
  };
  for (const eventName of ['show', 'hide', 'minimize', 'restore']) window.on(eventName, syncVisibility);
  function fromScene(event) {
    return event.sender === window.webContents && event.senderFrame === window.webContents.mainFrame
      && isSameOrigin(event.senderFrame.url, origin);
  }
  ipcMain.on('xiaoyin:close-to-tray', (event, enabled) => {
    if (!fromScene(event) || typeof enabled !== 'boolean') return;
    closeToTray = enabled;
    syncVisibility();
  });
  ipcMain.on('xiaoyin:timer-finished', (event, phase) => {
    if (!fromScene(event) || !['focus', 'break'].includes(phase) || process.platform !== 'win32') return;
    const focus = phase === 'focus';
    tray.displayBalloon({
      icon, title: focus ? '小音 · 专注完成' : '小音 · 休息结束',
      content: focus ? '这段做完啦。点我回到小音，休息五分钟。' : '休息结束啦。点我回到小音，准备好再开始。',
      noSound: true, respectQuietTime: true
    });
  });
  window.once('ready-to-show', () => window.show());
  window.webContents.setWindowOpenHandler(({ url }) => {
    openMusicWebsite(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, address) => {
    if (!isSameOrigin(address, origin)) event.preventDefault();
  });
  window.webContents.session.setPermissionRequestHandler((contents, permission, callback, details) => {
    callback(permission === 'notifications' && contents === window.webContents && isSameOrigin(details.requestingUrl, origin));
  });

  let readyToClose = false;
  let closing = false;
  window.on('close', event => {
    if (readyToClose) return;
    event.preventDefault();
    if (!quitting && closeToTray) {
      window.hide();
      return;
    }
    if (closing) return;
    closing = true;
    let timeout;
    const deadline = new Promise(resolve => { timeout = setTimeout(resolve, 1800); });
    Promise.race([window.webContents.executeJavaScript('window.xiaoyinStorage?.flushOnExit()'), deadline])
      .catch(() => {})
      .finally(() => {
        clearTimeout(timeout);
        readyToClose = true;
        if (!window.isDestroyed()) window.close();
      });
  });
  window.once('closed', () => { mainWindow = null; });
  await window.loadURL(`${origin}/?desktop=1`);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', showDesktop);
  app.whenReady().then(openDesktop).catch(error => {
    dialog.showErrorBox('小音无法启动', error.message);
    app.exit(1);
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => { quitting = true; });
  app.on('will-quit', () => {
    tray?.destroy();
    localServer?.close();
  });
}
