const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('servsta', {
  getBootstrap: () => ipcRenderer.invoke('app:bootstrap'),
  saveService: (service) => ipcRenderer.invoke('service:save', service),
  deleteService: (id) => ipcRenderer.invoke('service:delete', id),
  startService: (id) => ipcRenderer.invoke('service:start', id),
  stopService: (id) => ipcRenderer.invoke('service:stop', id),
  restartService: (id) => ipcRenderer.invoke('service:restart', id),
  startMany: (ids) => ipcRenderer.invoke('service:startMany', ids),
  stopMany: (ids) => ipcRenderer.invoke('service:stopMany', ids),
  getLogs: (id) => ipcRenderer.invoke('service:logs', id),
  clearLogs: (id) => ipcRenderer.invoke('service:clearLogs', id),
  pickFolder: (defaultPath) => ipcRenderer.invoke('dialog:pickFolder', defaultPath),
  openFolder: (dirPath) => ipcRenderer.invoke('shell:openFolder', dirPath),
  openCmdInDir: (dirPath) => ipcRenderer.invoke('shell:openCmd', dirPath),
  openUrl: (url) => ipcRenderer.invoke('shell:openUrl', url),
  updateSettings: (partial) => ipcRenderer.invoke('settings:update', partial),
  exportConfig: () => ipcRenderer.invoke('config:export'),
  importConfig: () => ipcRenderer.invoke('config:import'),
  onStateChange: (cb) => {
    const handler = (_, state) => cb(state);
    ipcRenderer.on('process:state', handler);
    return () => ipcRenderer.removeListener('process:state', handler);
  },
  onLog: (cb) => {
    const handler = (_, payload) => cb(payload);
    ipcRenderer.on('process:log', handler);
    return () => ipcRenderer.removeListener('process:log', handler);
  },
  onLogsCleared: (cb) => {
    const handler = (_, payload) => cb(payload);
    ipcRenderer.on('process:logsCleared', handler);
    return () => ipcRenderer.removeListener('process:logsCleared', handler);
  }
});
