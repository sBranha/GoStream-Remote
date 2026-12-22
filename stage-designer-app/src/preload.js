'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('stageApp', {
  site: 'https://gostream-remote.vercel.app',
  onOpen: (fn) => { ipcRenderer.on('open-look', (e, name, text) => fn(name, text)); ipcRenderer.send('page-ready'); },
  onUpdate: (fn) => ipcRenderer.on('update', (e, s) => fn(s)),
  install: () => ipcRenderer.invoke('install-update'),
  pdf: (name) => ipcRenderer.invoke('save-pdf', String(name)),
});
