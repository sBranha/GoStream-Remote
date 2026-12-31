'use strict';
// Stage Designer as a program: the website's page in its own window. Works with no internet; only Share and updates go online.
const { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol, session, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { createUpdater } = require('./updater');
const UI = path.join(__dirname, '..', 'ui'), HOME = 'app://stage/stage-designer.html', SITE = 'https://techboothapps.com';
const SELF_TEST = process.argv.includes('--self-test');   // the build opens the finished program with this to prove it works
let win = null, ready = false, waiting = null, closing = false;

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
const { handOver } = require('./handover'); // a newer one was put in its place while this one was running
if (!app.requestSingleInstanceLock()) app.quit();

const lookIn = (args) => args.slice(1).find((a) => /\.(stagelook|stage\.json)$/i.test(a));
function openLook(file) {
  if (!file) return;
  if (!ready || !win) { waiting = file; return; }
  fs.readFile(file, 'utf8', (err, text) => { if (err) dialog.showErrorBox('Stage Designer', 'That file would not open.'); else win.webContents.send('open-look', path.basename(file), text); });
}
app.on('open-file', (e, file) => { e.preventDefault(); openLook(file); if (app.isReady() && !win) createWindow(); });
app.on('second-instance', (e, args) => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } openLook(lookIn(args)); });

// let the page finish saving before the window goes
const flush = () => !win ? Promise.resolve() : Promise.race([win.webContents.executeJavaScript('window.sdFlush ? window.sdFlush() : 0').catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
const updater = createUpdater({
  onState: (s) => {
    if (win) win.webContents.send('update', s);
    if (s.manual && s.state === 'none') dialog.showMessageBox(win, { message: 'You have the newest version.', detail: 'Stage Designer ' + s.current });
    if (s.manual && s.state === 'error') dialog.showMessageBox(win, { type: 'warning', message: 'Could not check for a new version.', detail: s.error });
  },
  beforeInstall: async () => { await flush(); closing = true; },
});

function createWindow() {
  ready = false; closing = false;
  win = new BrowserWindow({ width: 1560, height: 960, minWidth: 940, minHeight: 620, backgroundColor: '#0F1216', title: 'Stage Designer', show: false, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  win.once('ready-to-show', () => win.show());
  win.on('close', (e) => { if (closing) return; e.preventDefault(); closing = true; flush().then(() => { if (win) win.close(); }); });
  win.on('closed', () => { win = null; ready = false; });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(HOME)) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  win.loadURL(HOME);
}
ipcMain.on('page-ready', () => {
  if (SELF_TEST) {
    win.webContents.executeJavaScript("new Promise(function (ok) { document.getElementById('sd-demo').click(); setTimeout(function () { ok(document.querySelectorAll('#sd-scenes button').length); }, 12000); })").then((n) => app.exit(n === 5 ? 0 : 3), () => app.exit(4)); return;
  }
  ready = true; if (win) win.webContents.send('update', updater.get()); const f = waiting; waiting = null; openLook(f); });
ipcMain.handle('install-update', () => updater.install());
ipcMain.handle('save-pdf', async (e, name) => {
  const pick = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), name.replace(/[\\/:*?"<>|]/g, '') + '.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (pick.canceled || !pick.filePath) return false;
  fs.writeFileSync(pick.filePath, await win.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true })); return true;
});

function menu() {
  const mac = process.platform === 'darwin';
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [{ label: 'Open a design file…', accelerator: 'CmdOrCtrl+O', click: async () => { const r = await dialog.showOpenDialog(win, { filters: [{ name: 'Stage Designer looks', extensions: ['stagelook', 'json'] }], properties: ['openFile'] }); if (!r.canceled) openLook(r.filePaths[0]); } }, { type: 'separator' }, mac ? { role: 'close' } : { role: 'quit', label: 'Exit' }] },
    ...(mac ? [{ label: 'Edit', submenu: [{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] }] : []),
    { label: 'View', submenu: [{ role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
    { label: 'Help', submenu: [{ label: 'Version ' + app.getVersion(), enabled: false }, { label: 'Check for a new version', click: () => updater.check(true) }, { label: 'Tech Booth Apps website', click: () => shell.openExternal(SITE) }, { type: 'separator' }, { label: 'Leave a tip', click: () => shell.openExternal(SITE + '/tip') }] },
  ]));
}
app.whenReady().then(() => {
  protocol.handle('app', (req) => {
    const u = new URL(req.url), f = path.normalize(path.join(UI, decodeURIComponent(u.pathname)));
    if (u.host !== 'stage' || !f.startsWith(UI + path.sep) || !fs.existsSync(f)) return new Response('Not here', { status: 404 });
    return net.fetch(pathToFileURL(f).toString());
  });
  session.defaultSession.on('will-download', (e, item) => { item.setSaveDialogOptions({ defaultPath: path.join(app.getPath('documents'), item.getFilename()) }); });
  session.defaultSession.setPermissionRequestHandler((wc, what, cb) => cb(/^clipboard|fullscreen/.test(what)));
  if (SELF_TEST) setTimeout(() => app.exit(2), 60000);
  menu(); waiting = waiting || lookIn(process.argv); createWindow(); updater.start();
  app.on('activate', () => { if (!handOver(app) && !win) createWindow(); });
});
app.on('window-all-closed', () => app.quit());
