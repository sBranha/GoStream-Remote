'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('mt', {
  call: (n, a) => ipcRenderer.invoke('mt:' + n, a),
  onInfo: (fn) => ipcRenderer.on('mt:info', (e, i) => fn(i)),
});
