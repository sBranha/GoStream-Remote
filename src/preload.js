'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const isLocal = location.protocol === 'file:';

const api = {
  isElectron: true,
  openSetup: () => ipcRenderer.send('app:openSetup'),
};

if (isLocal) {
  Object.assign(api, {
    getSetup: () => ipcRenderer.invoke('app:getSetup'),
    saveSetup: (s) => ipcRenderer.invoke('app:saveSetup', s),
    connectRemote: (t) => ipcRenderer.invoke('app:connectRemote', t),
    backToPanel: () => ipcRenderer.send('app:backToPanel'),
    onHosts: (cb) => ipcRenderer.on('app:hosts', (e, list) => cb(list)),
  });
}

contextBridge.exposeInMainWorld('gsapp', api);
