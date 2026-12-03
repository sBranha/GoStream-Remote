'use strict';
/*
 * GoStream Remote - Electron main process.
 * Modes:
 *   host   - the booth computer. Talks to the GoStream switcher and PTZ cameras over the
 *            network and shares the control screen with other computers and phones.
 *   remote - another computer that controls the switcher through the host.
 */
const { app, BrowserWindow, ipcMain, dialog, powerSaveBlocker, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { createHost } = require('./host');
const discovery = require('./discovery');

const UI_DIR = path.join(__dirname, '..', 'ui');
const DEFAULT_PORT = 8733;

let settings;
let win = null;
let host = null;
let announcer = null;
let hostBrowser = null;
let hosts = [];
let sleepBlocker = null;
let quitting = false;
let activePort = DEFAULT_PORT;

// ---------- settings ----------
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
function loadSettings() {
  const defaults = { mode: null, hostName: 'Tech Booth', pin: '', port: DEFAULT_PORT, startAtLogin: true, lastRemote: null };
  try {
    return Object.assign(defaults, JSON.parse(fs.readFileSync(settingsFile(), 'utf8')));
  } catch (e) {
    return defaults;
  }
}
function saveSettings() {
  try {
    fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
    fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2));
  } catch (e) {
    console.error('Could not save settings', e);
  }
}

// ---------- window ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1366,
    height: 900,
    minWidth: 420,
    minHeight: 500,
    backgroundColor: '#0F1216',
    title: 'GoStream Remote ' + app.getVersion(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.on('page-title-updated', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url) && !/^http:\/\/(127\.0\.0\.1|localhost)/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    const u = new URL(url);
    const current = win.webContents.getURL();
    const sameOrigin = current && !current.startsWith('file:') && new URL(current).origin === u.origin;
    if (u.protocol !== 'file:' && !sameOrigin) e.preventDefault();
  });
  win.on('close', (e) => {
    if (quitting || settings.mode !== 'host') return;
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question',
      buttons: ['Minimize', 'Quit', 'Cancel'],
      defaultId: 0,
      cancelId: 2,
      title: 'Keep remote control running?',
      message: 'This computer is the booth computer for GoStream Remote.',
      detail: 'If you quit, phones and other computers can no longer control the switcher and cameras. Minimize keeps it running.',
    });
    if (choice === 1) return;
    e.preventDefault();
    if (choice === 0) win.minimize();
  });
  win.on('closed', () => (win = null));
  return win;
}

function showSetup(extra) {
  if (!win) createWindow();
  win.loadFile(path.join(UI_DIR, 'setup.html'), extra ? { query: extra } : undefined);
}

function localPanelUrl() {
  return 'http://127.0.0.1:' + activePort + '/';
}

// ---------- host mode ----------
async function startHost() {
  createWindow();
  host = createHost({
    uiDir: UI_DIR,
    version: app.getVersion(),
    storeFile: path.join(app.getPath('userData'), 'shared-settings.json'),
    getName: () => settings.hostName,
    getPin: () => settings.pin,
    getAddresses: () => discovery.localAddresses(),
  });
  let listening = false;
  for (let i = 0; i < 6 && !listening; i++) {
    try {
      activePort = await host.listen((settings.port || DEFAULT_PORT) + i);
      listening = true;
    } catch (e) {
      if (i === 5) dialog.showErrorBox('GoStream Remote could not start', 'Could not open a network port. ' + e.message);
    }
  }
  if (!listening) return;
  win.loadURL(localPanelUrl());
  try {
    announcer = await discovery.startAnnouncer(() => ({ name: settings.hostName, port: activePort, version: app.getVersion() }));
  } catch (e) {
    console.error('Discovery announcer failed', e);
  }
  sleepBlocker = powerSaveBlocker.start('prevent-app-suspension');
  applyLoginItem();
}

function applyLoginItem() {
  if (process.platform !== 'win32' && process.platform !== 'darwin') return;
  try {
    app.setLoginItemSettings({ openAtLogin: settings.mode === 'host' && !!settings.startAtLogin });
  } catch (e) {}
}

// ---------- remote mode ----------
function probe(address, port) {
  return new Promise((resolve) => {
    const req = http.get({ host: address, port, path: '/api/info', timeout: 2500 }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => {
        try {
          const info = JSON.parse(body);
          resolve(info && info.app === 'gostream-remote' ? info : null);
        } catch (e) {
          resolve(null);
        }
      });
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve(null));
  });
}

async function startRemote() {
  createWindow();
  try {
    hostBrowser = await discovery.startBrowser((list) => {
      hosts = list;
      if (win && !win.isDestroyed()) win.webContents.send('app:hosts', hosts);
    });
  } catch (e) {
    console.error('Discovery failed', e);
  }
  const last = settings.lastRemote;
  if (last && (await probe(last.address, last.port))) return openRemote(last.address, last.port);
  showSetup(last ? { error: 'Could not reach ' + (last.name || last.address) + '. Pick the booth computer below.' } : undefined);
}

function openRemote(address, port) {
  const onFail = (e, code, desc, failedUrl, isMainFrame) => {
    if (isMainFrame) showSetup({ error: 'Could not reach the booth computer at ' + address + ':' + port + '. Is it on, with GoStream Remote running?' });
  };
  win.webContents.once('did-fail-load', onFail);
  win.webContents.once('did-finish-load', () => win && win.webContents.removeListener('did-fail-load', onFail));
  win.loadURL('http://' + address + ':' + port + '/');
}

// ---------- IPC (setup screen only) ----------
const fromFile = (e) => e.senderFrame && e.senderFrame.url.startsWith('file:');

ipcMain.handle('app:getSetup', (e) => {
  if (!fromFile(e)) return null;
  return {
    version: app.getVersion(),
    platform: process.platform,
    settings: {
      mode: settings.mode,
      hostName: settings.hostName,
      pin: settings.pin,
      port: settings.port,
      startAtLogin: settings.startAtLogin,
      lastRemote: settings.lastRemote,
    },
    hosts,
    addresses: discovery.localAddresses(),
    activePort,
  };
});

ipcMain.handle('app:saveSetup', (e, s) => {
  if (!fromFile(e) || !s) return false;
  settings.mode = s.mode === 'remote' ? 'remote' : 'host';
  if (typeof s.hostName === 'string') settings.hostName = s.hostName.trim().slice(0, 40) || 'Tech Booth';
  if (typeof s.pin === 'string') settings.pin = s.pin.replace(/\D/g, '').slice(0, 8);
  if (s.port) settings.port = Math.min(65000, Math.max(1024, Number(s.port) || DEFAULT_PORT));
  settings.startAtLogin = !!s.startAtLogin;
  if (s.lastRemote && /^[a-zA-Z0-9.\-:]+$/.test(String(s.lastRemote.address || ''))) {
    settings.lastRemote = { address: String(s.lastRemote.address), port: Number(s.lastRemote.port) || DEFAULT_PORT };
  }
  saveSettings();
  quitting = true;
  app.relaunch();
  app.exit(0);
  return true;
});

ipcMain.handle('app:connectRemote', async (e, target) => {
  if (!fromFile(e) || !target) return { ok: false };
  const address = String(target.address || '').trim();
  const port = Number(target.port) || DEFAULT_PORT;
  if (!/^[a-zA-Z0-9.\-:]+$/.test(address)) return { ok: false, error: 'That address does not look right.' };
  const info = await probe(address, port);
  if (!info) return { ok: false, error: 'No GoStream Remote booth computer answered at ' + address + ':' + port + '.' };
  settings.lastRemote = { address, port, name: info.name };
  saveSettings();
  openRemote(address, port);
  return { ok: true };
});

ipcMain.on('app:openSetup', () => showSetup());
ipcMain.on('app:backToPanel', () => {
  if (!win) return;
  if (settings.mode === 'host') win.loadURL(localPanelUrl());
  else if (settings.lastRemote) openRemote(settings.lastRemote.address, settings.lastRemote.port);
});

// ---------- lifecycle ----------
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(async () => {
    settings = loadSettings();
    if (settings.mode === 'host') await startHost();
    else if (settings.mode === 'remote') await startRemote();
    else showSetup({ first: '1' });
  });

  app.on('before-quit', () => {
    quitting = true;
    if (announcer) announcer.stop();
    if (hostBrowser) hostBrowser.stop();
    if (host) host.close();
    if (sleepBlocker !== null && powerSaveBlocker.isStarted(sleepBlocker)) powerSaveBlocker.stop(sleepBlocker);
  });

  app.on('window-all-closed', () => app.quit());
  app.on('activate', () => {
    if (win) return;
    if (settings.mode === 'host' && host) {
      createWindow();
      win.loadURL(localPanelUrl());
    } else if (settings.mode === 'remote' && settings.lastRemote) {
      createWindow();
      openRemote(settings.lastRemote.address, settings.lastRemote.port);
    } else showSetup();
  });
}
