'use strict';
const { contextBridge, ipcRenderer, webFrame } = require('electron');

const isLocal = location.protocol === 'file:';

const api = {
  isElectron: true,
  openSetup: () => ipcRenderer.send('app:openSetup'),
  // pop-out panels as their own windows
  openPanel: (id) => ipcRenderer.send('panel:open', id),
  dockPanel: (id) => ipcRenderer.send('panel:dock', id),
  getPanels: () => ipcRenderer.invoke('panel:list'),
  onPanels: (cb) => ipcRenderer.on('panel:list', (e, list) => cb(list)),
  // make everything smaller or bigger so it fits the screen
  // updates: { state: idle|checking|none|downloading|ready|error, version, percent, current }
  getUpdate: () => ipcRenderer.invoke('update:get'),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  onUpdate: (cb) => ipcRenderer.on('update:state', (e, st) => cb(st)),
  // video capture: { platform, access, compat }, compatibility mode (restarts the app), OS camera privacy page
  captureInfo: () => ipcRenderer.invoke('capture:info'),
  setCaptureCompat: (on) => ipcRenderer.invoke('capture:setCompat', !!on),
  openCameraPrivacy: () => ipcRenderer.send('capture:openPrivacy'),
  setZoom: (f) => webFrame.setZoomFactor(Math.max(0.5, Math.min(2, Number(f) || 1))),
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
