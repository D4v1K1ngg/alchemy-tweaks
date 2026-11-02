const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  init: () => ipcRenderer.invoke('init'),
  run: opts => ipcRenderer.invoke('run', opts),
  relaunchAdmin: () => ipcRenderer.invoke('relaunch-admin'),
  sysinfo: () => ipcRenderer.invoke('sysinfo'),
  onLive: cb => ipcRenderer.on('live', (_e, l) => cb(l)),
  netQuick: () => ipcRenderer.invoke('net:quick'),
  netBloat: () => ipcRenderer.invoke('net:bloat'),
  netCancel: () => ipcRenderer.invoke('net:cancel'),
  onNetEvent: cb => ipcRenderer.on('net:event', (_e, ev) => cb(ev)),
  usbScan: () => ipcRenderer.invoke('usb:scan'),
  usbMsi: opts => ipcRenderer.invoke('usb:msi', opts),
  appsScan: () => ipcRenderer.invoke('apps:scan'),
  appsUpdate: opts => ipcRenderer.invoke('apps:update', opts),
  appsCancel: () => ipcRenderer.invoke('apps:cancel'),
  onAppsEvent: cb => ipcRenderer.on('apps:event', (_e, ev) => cb(ev)),
  adv: {
    pick: () => ipcRenderer.invoke('adv:pick'),
    prioStatus: a => ipcRenderer.invoke('adv:prio-status', a), prioSet: a => ipcRenderer.invoke('adv:prio-set', a),
    cfgStatus: a => ipcRenderer.invoke('adv:cfg-status', a), cfgSet: a => ipcRenderer.invoke('adv:cfg-set', a),
    ifaces: () => ipcRenderer.invoke('adv:ifaces'), mtuBest: () => ipcRenderer.invoke('adv:mtu-best'),
    mtuSet: a => ipcRenderer.invoke('adv:mtu-set', a), mtuRevert: a => ipcRenderer.invoke('adv:mtu-revert', a),
  },
  gamenet: {
    status: () => ipcRenderer.invoke('fw:status'), fwApply: a => ipcRenderer.invoke('fw:apply', a), fwRemove: () => ipcRenderer.invoke('fw:remove'),
    qosApply: a => ipcRenderer.invoke('qos:apply', a), qosRemove: () => ipcRenderer.invoke('qos:remove'),
  },
  openLogs: () => ipcRenderer.invoke('open-logs'),
  onLog: cb => ipcRenderer.on('log', (_e, line) => cb(line)),
  onProgress: cb => ipcRenderer.on('progress', (_e, p) => cb(p)),
});
