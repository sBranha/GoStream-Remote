'use strict';
/*
 * GoStream Remote - Electron main process.
 * Modes:
 *   host   - the booth computer. Talks to the GoStream switcher and PTZ cameras over the
 *            network and shares the control screen with other computers and phones.
 *   remote - another computer that controls the switcher through the host.
 */
const { app, BrowserWindow, ipcMain, dialog, powerSaveBlocker, shell, screen, session, systemPreferences, net } = require('electron');
const { createHdmiOut } = require('./hdmiout');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { createHost } = require('./host');
const discovery = require('./discovery');
const { createUpdater } = require('./updater');

const UI_DIR = path.join(__dirname, '..', 'ui');
const DEFAULT_PORT = 8733;

const { handOver } = require('./handover'); // a newer one was put in its place while this one was running
let settings;
let started = false; // the first window is on its way up; until then a click on the Dock icon has nothing to bring back
let win = null;
let host = null;
let announcer = null;
let hostBrowser = null;
let hosts = [];
let sleepBlocker = null;
let quitting = false;
let activePort = DEFAULT_PORT;
const panelWins = new Map(); // panel id -> BrowserWindow
let panelsRestored = false;
let hdmiOut = null; // graphics full screen on a second screen (see hdmiout.js)
const PANEL_TITLES = {
  scenes: 'Scenes',
  switch: 'Program / Preview',
  trans: 'Transition',
  keys: 'Overlays (keys)',
  web: 'Lower thirds (web page)',
  ptz: 'PTZ cameras',
  audio: 'Audio',
  mv: 'Multi Source & multiview',
  mvv: 'Multiview',
  gfx: 'Graphics',
};

// ---------- settings ----------
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
function loadSettings() {
  const defaults = { mode: null, hostName: 'Tech Booth', pin: '', port: DEFAULT_PORT, startAtLogin: true, lastRemote: null, panels: { open: [], bounds: {} } };
  try {
    const s = Object.assign(defaults, JSON.parse(fs.readFileSync(settingsFile(), 'utf8')));
    if (!s.panels || typeof s.panels !== 'object') s.panels = { open: [], bounds: {} };
    if (!Array.isArray(s.panels.open)) s.panels.open = [];
    if (!s.panels.bounds || typeof s.panels.bounds !== 'object') s.panels.bounds = {};
    return s;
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

// ---------- windows ----------
// The app's own pages that may open in the computer's browser (only on this app's port, no other path).
function ownPage(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost') &&
      String(u.port) === String(activePort || settings.port || DEFAULT_PORT) && ['/graphics', '/quick', '/host', '/program'].includes(u.pathname);
  } catch { return false; }
}
function guardWindow(w) {
  w.on('page-title-updated', (e) => e.preventDefault());
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url) && !/^http:\/\/(127\.0\.0\.1|localhost)/.test(url)) shell.openExternal(url);
    else if (ownPage(url)) shell.openExternal(url); // "Open in browser" for the graphics page, second page, quick-fire, host view
    return { action: 'deny' };
  });
  w.webContents.on('will-navigate', (e, url) => {
    const u = new URL(url);
    const current = w.webContents.getURL();
    const sameOrigin = current && !current.startsWith('file:') && new URL(current).origin === u.origin;
    if (u.protocol !== 'file:' && !sameOrigin) e.preventDefault();
  });
}

const webPrefs = () => ({
  preload: path.join(__dirname, 'preload.js'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  // Keep the multiview capture and other timers running when the window is minimized or behind other windows
  backgroundThrottling: false,
});

function panelOrigin() {
  if (settings.mode === 'host') return 'http://127.0.0.1:' + activePort;
  if (settings.lastRemote) return 'http://' + settings.lastRemote.address + ':' + settings.lastRemote.port;
  return null;
}

function notifyPanels() {
  const list = Array.from(panelWins.keys());
  if (win && !win.isDestroyed()) win.webContents.send('panel:list', list);
}

/** Bounds that are still on a connected screen (a second monitor may have been unplugged). */
function visibleBounds(b) {
  if (!b || !(b.width > 0) || !(b.height > 0)) return { width: 760, height: 600 };
  const size = { width: Math.max(320, Math.round(b.width)), height: Math.max(240, Math.round(b.height)) };
  if (typeof b.x !== 'number' || typeof b.y !== 'number') return size;
  const onScreen = screen.getAllDisplays().some((d) => {
    const a = d.workArea;
    return b.x + 80 > a.x && b.x < a.x + a.width - 80 && b.y >= a.y - 10 && b.y < a.y + a.height - 60;
  });
  return onScreen ? Object.assign(size, { x: Math.round(b.x), y: Math.round(b.y) }) : size;
}

function openPanel(id) {
  // Can't open it: tell the screens, so the panel doesn't vanish from the main window
  if (!PANEL_TITLES[id]) return notifyPanels();
  const origin = panelOrigin();
  if (!origin) return notifyPanels();
  const existing = panelWins.get(id);
  if (existing && !existing.isDestroyed()) {
    if (existing.isMinimized()) existing.restore();
    existing.focus();
    return;
  }
  const saved = settings.panels.bounds[id];
  const pw = new BrowserWindow(
    Object.assign(visibleBounds(saved || (id === 'gfx' ? { width: 1280, height: 860 } : null)), {
      minWidth: 320,
      minHeight: 240,
      backgroundColor: '#0F1216',
      title: PANEL_TITLES[id] + ' · GoStream Remote',
      autoHideMenuBar: true,
      webPreferences: webPrefs(),
    })
  );
  if (saved && saved.maximized) pw.maximize();
  guardWindow(pw);
  const remember = () => {
    if (pw.isDestroyed()) return;
    const b = pw.getNormalBounds ? pw.getNormalBounds() : pw.getBounds();
    settings.panels.bounds[id] = { x: b.x, y: b.y, width: b.width, height: b.height, maximized: pw.isMaximized() };
  };
  let saveTimer = null;
  const rememberSoon = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      remember();
      saveSettings();
    }, 500);
  };
  pw.on('move', rememberSoon);
  pw.on('resize', rememberSoon);
  pw.on('close', () => {
    remember();
    saveSettings();
  });
  pw.on('closed', () => {
    clearTimeout(saveTimer);
    panelWins.delete(id);
    if (!quitting) {
      settings.panels.open = settings.panels.open.filter((p) => p !== id);
      saveSettings();
    }
    notifyPanels();
  });
  pw.loadURL(origin + '/?panel=' + id);
  panelWins.set(id, pw);
  if (!settings.panels.open.includes(id)) settings.panels.open.push(id);
  saveSettings();
  notifyPanels();
}

function closePanel(id) {
  const pw = panelWins.get(id);
  if (pw && !pw.isDestroyed()) pw.close();
}

/** Reopen the panels that were popped out last time, once the main screen has loaded. */
function restorePanels() {
  if (panelsRestored) return;
  panelsRestored = true;
  settings.panels.open.slice().forEach((id) => openPanel(id));
  getHdmiOut().sync();
}

function createWindow() {
  win = new BrowserWindow({
    width: 1366,
    height: 900,
    minWidth: 420,
    minHeight: 500,
    backgroundColor: '#0F1216',
    title: 'GoStream Remote ' + app.getVersion(),
    autoHideMenuBar: true,
    webPreferences: webPrefs(),
  });
  guardWindow(win);
  // coming back to the window: make sure the page has the keyboard (text boxes can lose it on Windows)
  win.on('focus', () => win && !win.isDestroyed() && win.webContents.focus());
  win.on('close', (e) => {
    if (quitting) return;
    if (settings.mode !== 'host') {
      quitting = true; // closing the main window closes the popped-out panels too
      return;
    }
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question',
      buttons: ['Minimize', 'Quit', 'Cancel'],
      defaultId: 0,
      cancelId: 2,
      title: 'Keep remote control running?',
      message: 'This computer is the booth computer for GoStream Remote.',
      detail: 'If you quit, phones and other computers can no longer control the switcher and cameras. Minimize keeps it running.',
    });
    if (choice === 1) {
      quitting = true;
      return;
    }
    e.preventDefault();
    if (choice === 0) win.minimize();
  });
  win.on('closed', () => {
    win = null;
    if (quitting) app.quit();
  });
  return win;
}

function showSetup(extra) {
  if (!win) createWindow();
  win.loadFile(path.join(UI_DIR, 'setup.html'), extra ? { query: extra } : undefined);
}

function localPanelUrl() {
  return 'http://127.0.0.1:' + activePort + '/';
}

// ---------- camera pictures for "Follow a person" ----------
// Asked with Chrome's own network code, so the camera sees exactly what the Chrome browser sends (some PTZOptics
// cameras refuse anything else). The camera's login is answered when it asks for one (simple or Digest).
function chromeCameraPicture(host, port, p, user, pass) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (r) => {
      if (!done) {
        done = true;
        clearTimeout(timer);
        resolve(r);
      }
    };
    let req;
    try {
      req = net.request({ method: 'GET', url: 'http://' + host + (port && port !== 80 ? ':' + port : '') + p, redirect: 'error', cache: 'no-store', useSessionCookies: true });
    } catch (e) {
      return resolve({ ok: false, error: e.message });
    }
    const timer = setTimeout(() => {
      try {
        req.abort();
      } catch (e) {}
      finish({ ok: false, error: 'the camera did not answer' });
    }, 4000);
    let asked = 0;
    req.on('login', (authInfo, callback) => {
      if (asked++ || !user) return callback();
      callback(String(user), String(pass || ''));
    });
    req.on('response', (res) => {
      const parts = [];
      let n = 0;
      res.on('data', (d) => {
        n += d.length;
        if (n <= 8 * 1024 * 1024) parts.push(d);
      });
      res.on('end', () => {
        const buf = Buffer.concat(parts);
        if (res.statusCode === 401) return finish({ ok: false, error: user ? 'the camera did not accept the user name and password' : 'the camera wants a user name and password' });
        if (res.statusCode !== 200) {
          const body = buf.toString('latin1').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
          return finish({ ok: false, error: 'the camera answered ' + res.statusCode + (body ? ' ("' + body + '")' : '') });
        }
        finish({ ok: true, buf });
      });
      res.on('error', (e) => finish({ ok: false, error: e.message }));
    });
    req.on('error', (e) => finish({ ok: false, error: e.message }));
    req.end();
  });
}
require('./cameras').useChromeFetch(chromeCameraPicture);

// ---------- host mode ----------
async function startHost() {
  createWindow();
  host = createHost({
    uiDir: UI_DIR,
    version: app.getVersion(),
    storeFile: path.join(app.getPath('userData'), 'shared-settings.json'),
    layoutsDir: path.join(app.getPath('documents'), 'GoStream Remote', 'Layouts'),
    openFolder: (dir) => shell.openPath(dir),
    recSettingsFile: path.join(app.getPath('userData'), 'recordings.json'),
    peopleFile: path.join(app.getPath('userData'), 'people.json'),
    graphicsFile: path.join(app.getPath('userData'), 'graphics.json'),
    graphicsDir: path.join(app.getPath('userData'), 'graphics'),
    downloadsDir: path.join(app.getPath('videos'), 'GoStream Recordings'),
    pickFolder: async (current) => {
      const r = await dialog.showOpenDialog(win && !win.isDestroyed() ? win : undefined, {
        title: 'Where should recordings be saved?',
        defaultPath: current || app.getPath('videos'),
        properties: ['openDirectory', 'createDirectory'],
      });
      refocus(win);
      return r.canceled || !r.filePaths[0] ? null : r.filePaths[0];
    },
    // Graphics: pick pictures, videos or fonts on this computer to use where they are (not copied)
    pickFiles: async (kind) => {
      const filters =
        kind === 'video' ? [{ name: 'Videos', extensions: ['mp4', 'webm', 'mov'] }]
        : kind === 'font' ? [{ name: 'Fonts', extensions: ['ttf', 'otf', 'woff', 'woff2'] }]
        : kind === 'image' ? [{ name: 'Pictures', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }]
        : [{ name: 'Pictures, videos and fonts', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'mp4', 'webm', 'mov', 'ttf', 'otf', 'woff', 'woff2'] }];
      const r = await dialog.showOpenDialog(win && !win.isDestroyed() ? win : undefined, {
        title: 'Pick a file to use in Graphics',
        properties: ['openFile', 'multiSelections'],
        filters,
      });
      refocus(win);
      return r.canceled ? [] : r.filePaths.slice(0, 20);
    },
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
  win.webContents.once('did-finish-load', restorePanels);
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
  win.webContents.once('did-finish-load', () => {
    if (win) win.webContents.removeListener('did-fail-load', onFail);
    restorePanels();
  });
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

const fromPanelOrigin = (e) => {
  const o = panelOrigin();
  return !!(o && e.senderFrame && e.senderFrame.url.startsWith(o + '/'));
};
ipcMain.on('panel:open', (e, id) => {
  if (fromPanelOrigin(e)) openPanel(String(id));
});
ipcMain.on('panel:dock', (e, id) => {
  if (fromPanelOrigin(e)) closePanel(String(id));
});

// ---------- HDMI output (graphics full screen on a second screen) ----------
function getHdmiOut() {
  if (!hdmiOut)
    hdmiOut = createHdmiOut({
      BrowserWindow,
      screen,
      session,
      getOrigin: panelOrigin,
      getMain: () => win,
      load: () => settings.hdmiOut,
      save: (c) => {
        settings.hdmiOut = c;
        saveSettings();
      },
      onState: (st) => {
        for (const w of [win, ...panelWins.values()]) if (w && !w.isDestroyed()) w.webContents.send('hdmi:state', st);
      },
    });
  return hdmiOut;
}
ipcMain.handle('hdmi:get', (e) => (fromPanelOrigin(e) ? getHdmiOut().state() : null));
ipcMain.handle('hdmi:set', (e, p) => (fromPanelOrigin(e) ? getHdmiOut().set(p) : { ok: false }));
ipcMain.handle('hdmi:preview', (e) => (fromPanelOrigin(e) ? getHdmiOut().preview() : { ok: false }));

ipcMain.handle('panel:list', (e) => (fromPanelOrigin(e) ? Array.from(panelWins.keys()) : []));


// ---------- video capture (multiview / live picture) ----------
// Compatibility mode for HDMI-to-USB capture devices that show a gray or black picture, or won't open,
// in the desktop app on Windows: use the older DirectShow capture path instead of Media Foundation.
// It needs a restart, so it's read before the app starts.
try {
  const early = loadSettings();
  if (process.platform === 'win32' && early.captureCompat) {
    app.commandLine.appendSwitch('force-directshow');
    app.commandLine.appendSwitch('disable-features', 'MediaFoundationD3D11VideoCapture');
  }
} catch (e) {}
ipcMain.handle('capture:info', (e) => {
  if (!fromPanelOrigin(e)) return null;
  let access = 'unknown';
  try {
    if (systemPreferences.getMediaAccessStatus) access = systemPreferences.getMediaAccessStatus('camera');
  } catch (x) {}
  return { platform: process.platform, access, compat: !!settings.captureCompat, electron: process.versions.electron };
});
ipcMain.handle('capture:setCompat', (e, on) => {
  if (!fromPanelOrigin(e)) return false;
  settings.captureCompat = !!on;
  saveSettings();
  quitting = true;
  app.relaunch();
  setTimeout(() => app.exit(0), 200);
  return true;
});
ipcMain.on('capture:openPrivacy', (e) => {
  if (!fromPanelOrigin(e)) return;
  if (process.platform === 'win32') shell.openExternal('ms-settings:privacy-webcam');
  else if (process.platform === 'darwin') shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Camera');
});

// ---------- updates ----------
let updater = null;
function sendUpdate(st) {
  const all = [win, ...panelWins.values()];
  for (const w of all) if (w && !w.isDestroyed()) w.webContents.send('update:state', st);
}
const fromAppScreen = (e) => fromPanelOrigin(e) || fromFile(e);
ipcMain.handle('update:get', (e) => (fromAppScreen(e) && updater ? updater.get() : null));
ipcMain.handle('update:check', (e) => (fromAppScreen(e) && updater ? updater.check() : null));
ipcMain.handle('update:install', (e) => (fromAppScreen(e) && updater ? updater.install() : { ok: false }));

ipcMain.on('app:openSetup', () => showSetup());
// Windows: after a pop-up or file picker, give the keyboard back so text boxes take the cursor again
function refocus(w) {
  if (!w || w.isDestroyed()) return;
  if (process.platform === 'win32') w.blur();
  w.focus();
  w.webContents.focus();
}
ipcMain.on('app:refocus', (e) => refocus(BrowserWindow.fromWebContents(e.sender)));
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
    // Live picture / multiview capture: let this app's own screens (served by this computer) use USB video devices,
    // e.g. the GoStream's USB output or an HDMI-to-USB capture device. Nothing else gets the camera.
    const LOCAL = /^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/;
    const originOf = (u) => {
      try {
        return new URL(u).origin;
      } catch (e) {
        return '';
      }
    };
    const isLocalPage = (wc, origin) => {
      if (LOCAL.test(String(origin || ''))) return true;
      try {
        return !!(wc && !wc.isDestroyed() && LOCAL.test(originOf(wc.getURL())));
      } catch (e) {
        return false;
      }
    };
    session.defaultSession.setPermissionRequestHandler((wc, permission, cb, details) => {
      const d = details || {};
      const origin = originOf(d.requestingUrl || '') || originOf(d.securityOrigin || '');
      if (permission !== 'media' || !isLocalPage(wc, origin)) return cb(false);
      // Video from the capture device, and its sound (the switcher's program audio over HDMI) for the view-only Program page
      const types = Array.isArray(d.mediaTypes) ? d.mediaTypes : [];
      if (process.platform === 'darwin' && systemPreferences.askForMediaAccess) {
        const asks = [];
        if (!types.length || types.includes('video')) asks.push(systemPreferences.askForMediaAccess('camera'));
        if (types.includes('audio')) asks.push(systemPreferences.askForMediaAccess('microphone'));
        Promise.all(asks).then((r) => cb(r.every(Boolean)), () => cb(false));
      } else cb(true);
    });
    session.defaultSession.setPermissionCheckHandler((wc, permission, origin, details) => {
      if (permission !== 'media') return false;
      return isLocalPage(wc, origin || (details && (details.requestingUrl || details.securityOrigin)));
    });
    if (!settings) settings = loadSettings();
    updater = createUpdater({ onState: sendUpdate, beforeInstall: () => { quitting = true; } });
    updater.start();
    if (settings.mode === 'host') await startHost();
    else if (settings.mode === 'remote') await startRemote();
    else showSetup({ first: '1' });
    started = true;
  });

  app.on('before-quit', () => {
    quitting = true;
    if (hdmiOut) hdmiOut.close();
    if (updater) updater.stop();
    if (announcer) announcer.stop();
    if (hostBrowser) hostBrowser.stop();
    if (host) host.close();
    if (sleepBlocker !== null && powerSaveBlocker.isStarted(sleepBlocker)) powerSaveBlocker.stop(sleepBlocker);
  });

  app.on('window-all-closed', () => app.quit());
  app.on('activate', () => {
    if (!started || handOver(app) || win) return; // a Mac says this while it's still starting too
    if (settings.mode === 'host' && host) {
      createWindow();
      win.loadURL(localPanelUrl());
    } else if (settings.mode === 'remote' && settings.lastRemote) {
      createWindow();
      openRemote(settings.lastRemote.address, settings.lastRemote.port);
    } else showSetup();
  });
}
