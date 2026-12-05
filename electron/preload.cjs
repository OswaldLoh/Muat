// Preload (sandboxed): the only way the page talks to the main process. The keys go straight to Electron's
// encrypted store and never travel through Muat's own HTTP API.
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('muatDesktop', {
  getKeyStatus: () => ipcRenderer.invoke('muat:key-status'),
  saveKeys: keys => ipcRenderer.invoke('muat:save-keys', keys),
  clearKeys: () => ipcRenderer.invoke('muat:clear-keys'),
  saveWebAccount: account => ipcRenderer.invoke('muat:save-web-account', account),
  forgetWebAccount: () => ipcRenderer.invoke('muat:forget-web-account'),
})
