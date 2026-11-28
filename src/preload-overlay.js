const { contextBridge, ipcRenderer } = require('electron');
// o overlay so recebe dados e informa o tamanho do proprio conteudo; nao acessa o restante do app
contextBridge.exposeInMainWorld('overlay', {
  onData: cb => ipcRenderer.on('overlay:data', (_e, d) => cb(d)),
  onStyle: cb => ipcRenderer.on('overlay:style', (_e, s) => cb(s)),
  onBanner: cb => ipcRenderer.on('rec:banner', (_e, s) => cb(s)),
  size: (w, h) => ipcRenderer.send('overlay:size', w, h),
});
