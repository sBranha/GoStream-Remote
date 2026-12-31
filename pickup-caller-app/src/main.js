'use strict';
const { app, BrowserWindow, Menu, dialog, powerSaveBlocker, shell, session } = require('electron');
const path = require('path');
const { open } = require('./settings'), { createHost } = require('./host'), { createUpdater } = require('./updater');
const SELF = process.argv.includes('--self-test'), SITE = 'https://techboothapps.com';
let win = null, host = null, port = 0, quitting = false, held = false, menu = null;
const { handOver } = require('./handover'); // a newer one was put in its place while this one was running
if (!app.requestSingleInstanceLock()) app.quit();
app.on('activate', () => handOver(app));
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });
const startup = (s) => { if (process.platform !== 'linux' && app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!s.startup }); };
/*
 * The screen lock: full screen, on top of everything, no menu, and it comes back if something else gets in front.
 * Windows keeps Ctrl+Alt+Del for itself, so that one still works. Only the Admin PIN turns the lock off.
 */
function hold(on) {
  if (!win || on === held) return; held = on;
  if (on) { if (win.isMinimized()) win.restore(); win.show(); }
  win.setClosable(!on); win.setMinimizable(!on);
  Menu.setApplicationMenu(on ? (process.platform === 'darwin' ? Menu.buildFromTemplate([{ label: 'Pickup Caller', submenu: [{ role: 'hide', enabled: false, visible: false }] }]) : null) : menu);
  win.setKiosk(on); win.setAlwaysOnTop(on, 'screen-saver'); if (on) win.focus();
}
function grab() { if (held && win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.setAlwaysOnTop(true, 'screen-saver'); win.moveTop(); win.focus(); } }
function screen(what) { if (what === 'shut') return quit(); hold(what === 'lock'); if (what === 'free' && win) win.minimize(); }
function makeWindow() {
  const HOME = 'http://127.0.0.1:' + port + '/';
  win = new BrowserWindow({ width: 1000, height: 760, minWidth: 420, minHeight: 520, backgroundColor: '#0F1216', title: 'Pickup Caller', icon: path.join(__dirname, '..', 'ui', 'icon.png'), show: !SELF, webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(HOME)) e.preventDefault(); });
  win.on('close', (e) => {
    if (quitting) return; e.preventDefault(); if (held) return;
    const n = dialog.showMessageBoxSync(win, { type: 'question', message: 'Close Pickup Caller?', detail: 'The iPad and the other computers stop working until it’s open again.', buttons: ['Keep it running', 'Close it'], defaultId: 0, cancelId: 0, noLink: true });
    if (n === 1) quit(); else win.minimize();
  });
  win.on('blur', () => setTimeout(grab, 120)); win.on('minimize', () => setTimeout(grab, 50)); win.on('leave-full-screen', () => { if (held) win.setKiosk(true); });
  win.on('session-end', () => { quit(); });   // Windows shutting down is always allowed
  win.webContents.on('before-input-event', (e, i) => { if (held && (i.key === 'F11' || i.key === 'F12' || i.key === 'F5' || ((i.control || i.meta) && /^[a-z0-9=+-]$/i.test(i.key) && !/^[acvxz]$/i.test(i.key)))) e.preventDefault(); });
  if (host.locked()) hold(true);
  win.loadURL(HOME + '#local=' + host.localKey);
}
const updater = createUpdater({
  onState: (s) => {
    if (host) host.setUpdate(s.state === 'ready' ? s.version : '');
    if (s.manual && win && s.state === 'none') dialog.showMessageBox(win, { message: 'You have the newest version.', detail: 'Pickup Caller ' + s.current });
    if (s.manual && win && s.state === 'ready') dialog.showMessageBox(win, { message: 'Version ' + s.version + ' is ready.', detail: 'Open Settings and press Restart and update.' });
    if (s.manual && win && s.state === 'error') dialog.showMessageBox(win, { type: 'warning', message: 'Could not check for a new version.', detail: s.error });
  },
  beforeInstall: async () => { hold(false); },
});
async function quit() { if (quitting) return; quitting = true; try { await Promise.race([host && host.close(), new Promise((r) => setTimeout(r, 3500))]); } catch (e) {} app.exit(0); }
app.on('before-quit', (e) => { if (!quitting && host) { e.preventDefault(); if (!held) quit(); } });
app.whenReady().then(async () => {
  session.defaultSession.setPermissionRequestHandler((w, p, cb) => cb(false));
  const store = open(SELF ? null : path.join(app.getPath('userData'), 'settings.json'));
  host = createHost({ store, version: app.getVersion(), onSettings: startup, onScreen: screen, onUpdate: () => updater.install() });
  try { port = await host.listen(SELF ? 0 : store.get().port); } catch (e) { dialog.showErrorBox('Pickup Caller', e.code === 'EADDRINUSE' ? 'Another program is using port ' + store.get().port + '. Restart the computer and try again.' : 'It couldn’t start: ' + e.message); return app.exit(1); }
  powerSaveBlocker.start('prevent-app-suspension'); startup(store.get());
  Menu.setApplicationMenu(menu = Menu.buildFromTemplate([...(process.platform === 'darwin' ? [{ role: 'appMenu' }, { role: 'editMenu' }] : [{ label: 'File', submenu: [{ label: 'Close Pickup Caller', click: () => win && win.close() }] }]), { label: 'View', submenu: [{ role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' }, { type: 'separator' }, { role: 'togglefullscreen' }] }, { label: 'Help', submenu: [{ label: 'Version ' + app.getVersion(), enabled: false }, { label: 'Check for a new version', click: () => updater.check(true) }, { label: 'Tech Booth Apps website', click: () => shell.openExternal(SITE) }, { type: 'separator' }, { label: 'Leave a tip', click: () => shell.openExternal(SITE + '/tip') }] }]));
  makeWindow(); if (!SELF) updater.start();
  if (SELF) setTimeout(() => app.exit(2), 60000);
  if (SELF) win.webContents.once('did-finish-load', () => setTimeout(async () => app.exit(await win.webContents.executeJavaScript("/Set up Pickup Caller/.test(document.body.innerText)") ? 0 : 3), 2500));
});
