const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  init: () => ipcRenderer.invoke('init'),
  run: opts => ipcRenderer.invoke('run', opts),
  relaunchAdmin: () => ipcRenderer.invoke('relaunch-admin'),
  sysinfo: () => ipcRenderer.invoke('sysinfo'),
  onLive: cb => ipcRenderer.on('live', (_e, l) => cb(l)),
  openLogs: () => ipcRenderer.invoke('open-logs'),
  onLog: cb => ipcRenderer.on('log', (_e, line) => cb(line)),
  onProgress: cb => ipcRenderer.on('progress', (_e, p) => cb(p)),
});
