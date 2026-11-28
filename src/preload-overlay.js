const { contextBridge, ipcRenderer } = require('electron');
// o overlay so recebe dados; nao envia nada nem acessa o restante do app
contextBridge.exposeInMainWorld('overlay', {
  onData: cb => ipcRenderer.on('overlay:data', (_e, d) => cb(d)),
  onStyle: cb => ipcRenderer.on('overlay:style', (_e, s) => cb(s)),
});
