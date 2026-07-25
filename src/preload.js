const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('host', {
  getBootInfo: () => ipcRenderer.invoke('get-boot-info'),
  listAssets: (sub) => ipcRenderer.invoke('list-assets', sub),
  pickSavePath: (name) => ipcRenderer.invoke('pick-save-path', name),
  openFolder: (p) => ipcRenderer.invoke('open-folder', p),
  quitApp: () => ipcRenderer.invoke('quit-app'),
  exportBegin: (opts) => ipcRenderer.invoke('export-begin', opts),
  exportFrame: (png) => ipcRenderer.invoke('export-frame', png),
  exportFinish: () => ipcRenderer.invoke('export-finish'),
  exportAbort: () => ipcRenderer.invoke('export-abort'),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  pickExportFolder: (kind) => ipcRenderer.invoke('pick-export-folder', kind),
  exportHtmlWrite: (payload) => ipcRenderer.invoke('export-html-write', payload),
  pickStillsFolder: () => ipcRenderer.invoke('pick-stills-folder'),
  exportStillsWrite: (payload) => ipcRenderer.invoke('export-stills-write', payload),
  exportLottieWrite: (payload) => ipcRenderer.invoke('export-lottie-write', payload),
});
