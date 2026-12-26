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
  // graphics full screen on a second screen (HDMI into the switcher)
  getHdmi: () => ipcRenderer.invoke('hdmi:get'),
  setHdmi: (p) => ipcRenderer.invoke('hdmi:set', p),
  previewHdmi: () => ipcRenderer.invoke('hdmi:preview'),
  onHdmi: (cb) => ipcRenderer.on('hdmi:state', (e, st) => cb(st)),
  // video capture: { platform, access, compat }, compatibility mode (restarts the app), OS camera privacy page
  captureInfo: () => ipcRenderer.invoke('capture:info'),
  setCaptureCompat: (on) => ipcRenderer.invoke('capture:setCompat', !!on),
  openCameraPrivacy: () => ipcRenderer.send('capture:openPrivacy'),
  setZoom: (f) => webFrame.setZoomFactor(Math.max(0.5, Math.min(2, Number(f) || 1))),
  // give the keyboard back to this window (Windows: after a pop-up, text boxes stop taking the cursor)
  refocus: () => ipcRenderer.send('app:refocus'),
};

// On Windows, after alert / confirm / prompt, Electron can leave the page unable to focus text boxes
// until you switch away and back. Wrap them so the window takes the keyboard back right after.
webFrame.executeJavaScript(`(function () {
  ['alert', 'confirm', 'prompt'].forEach(function (n) {
    var orig = window[n];
    if (typeof orig !== 'function' || orig.__refocus) return;
    var wrapped = function () {
      var r = orig.apply(window, arguments);
      try { window.gsapp && window.gsapp.refocus && window.gsapp.refocus(); } catch (e) {}
      return r;
    };
    wrapped.__refocus = true;
    window[n] = wrapped;
  });
})();`).catch(() => {});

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
