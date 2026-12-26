const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('xiaoyinDesktop', {
  setCloseToTray: enabled => ipcRenderer.send('xiaoyin:close-to-tray', enabled === true),
  notifyTimerFinished: phase => ipcRenderer.send('xiaoyin:timer-finished', phase),
  onVisibilityChange: callback => {
    ipcRenderer.on('xiaoyin:visibility', (_event, visible) => callback(visible === true));
  }
});
