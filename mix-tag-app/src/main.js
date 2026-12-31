'use strict';
/* Mix Tag on the booth computer. The window here is for the sound booth; singers use the page on their phones. */
const { app, BrowserWindow, ipcMain, powerSaveBlocker, Menu, Tray, nativeImage, dialog, screen, safeStorage } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createHost } = require('./host');
const { find } = require('./board');
const { pickAddresses, routeAddress } = require('./addresses');
const { createUpdater } = require('./updater');

const MAC = process.platform === 'darwin';
let HIDDEN = process.argv.includes('--hidden');
let win = null;
let tray = null;
let host = null;
let port = 0;
let updater = null;
let upd = { state: 'idle' };
let unlocked = false;
let quitting = false;

// A surprise never puts a scary box on the screen or takes the sliders away. It goes in a file, and Admin says so.
let snag = '';
process.on('uncaughtException', (e) => {
  const line = `${new Date().toISOString()} ${app.getVersion()}${quitting ? ' closing' : ''} ${(e && e.stack) || e}\n`;
  if (!quitting) snag = String((e && e.message) || e).slice(0, 200);
  try {
    const f = path.join(app.getPath('userData'), 'errors.txt');
    const old = fs.existsSync(f) ? fs.readFileSync(f, 'utf8').slice(-50000) : '';
    fs.writeFileSync(f, old + line);
  } catch (x) {}
});

const loginArgs = MAC ? {} : { path: process.execPath, args: ['--hidden'] };
const autostart = (on) => {
  if (!app.isPackaged) return false;
  if (typeof on === 'boolean') app.setLoginItemSettings({ openAtLogin: on, ...loginArgs });
  return app.getLoginItemSettings(loginArgs).openAtLogin;
};
function addresses() {
  return pickAddresses(os.networkInterfaces(), host.set.board && host.set.board.ip, host.set.card, route);
}
let route = null;
const findRoute = async () => {
  route = await routeAddress();
};
setInterval(findRoute, 15000).unref();
findRoute();
function info() {
  const o = {
    version: app.getVersion(), mac: MAC, online: host.rack.online, practice: host.set.practice, want, ready: !!(host.set.board || host.set.practice), pinIsTest: host.pinIsTest(), unlocked, update: upd,
    packs: host.room.packList(), kind: host.kind(),
  };
  // Addresses, the band code and names to delete only show once Admin is unlocked.
  if (unlocked) Object.assign(o, { packs: o.packs.map((p) => (p.who ? { ...p, phone: host.room.phone(p.bus) } : p)), listen: host.ear.view(), board: host.set.board, called: host.kind() === 'x32' ? host.rack.called : [], sliders: host.room.sliders(), code: host.set.code, links: addresses().map((a) => ({ url: `http://${a.ip}:${port}`, card: a.card, vpn: a.vpn })), people: host.room.names(), autostart: autostart(), snag, site: host.cloud.info(), secure: host.secure.info(), front: host.getFront(), icon: host.getName(), logo: host.getLogo() ? 'data:image/png;base64,' + host.getLogo().toString('base64') : '' });
  return o;
}
const push = () => {
  if (quitting || !host) return;
  if (win && !win.isDestroyed()) win.webContents.send('mt:info', info());
  // the little help box never needs addresses or codes, so it never gets them
  if (helpWin && !helpWin.isDestroyed()) helpWin.webContents.send('mt:info', { packs: host.room.packList() });
};
let helpWin = null;
let want = 0; // whose sliders to open once Admin is unlocked
/** A small red box in the corner, on top of everything, that doesn't take the keyboard away from whatever is open. */
function helpBox() {
  if (quitting) return;
  const n = Math.min(4, host.room.packList().filter((p) => p.help).length);
  if (!n) {
    if (helpWin) helpWin.destroy();
    return;
  }
  const a = screen.getPrimaryDisplay().workArea;
  const box = { width: 380, height: 112 * n, x: a.x + a.width - 396, y: a.y + a.height - 112 * n - 16 };
  if (helpWin) {
    if (helpWin.getBounds().height !== box.height) helpWin.setBounds(box);
    return;
  }
  const w = (helpWin = new BrowserWindow({ ...box, show: false, frame: false, resizable: false, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, backgroundColor: '#C92A2F', title: 'Mix Tag', webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } }));
  w.setAlwaysOnTop(true, 'screen-saver');
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('will-navigate', (e) => e.preventDefault());
  w.on('closed', () => {
    if (helpWin === w) helpWin = null;
  });
  w.once('ready-to-show', () => w.showInactive());
  w.loadFile(path.join(__dirname, '..', 'ui', 'help.html'));
}
const HELP = ['info', 'gotit', 'helpopen'];
const QUIET = ['mics', 'levels']; // asked for many times a second, so they don't stir the rest of the window
const handle = (name, fn, open) =>
  ipcMain.handle('mt:' + name, async (e, a) => {
    const fromHelp = helpWin && e.sender === helpWin.webContents;
    if (fromHelp ? !HELP.includes(name) : !win || e.sender !== win.webContents) return { error: 'Not allowed.' };
    if (fromHelp && name === 'info') return { ok: { packs: host.room.packList() } };
    if (!open && !unlocked) return { error: 'Unlock Admin first.' };
    try {
      const r = await fn(a);
      if (!QUIET.includes(name)) push();
      return { ok: r === undefined ? true : r };
    } catch (err) {
      return { error: String(err.message || err) };
    }
  });
// keys are locked with this computer's sign-in, so a copied file is no good to anybody
const vault = {
  seal: (s) => (safeStorage.isEncryptionAvailable() ? 'e:' + safeStorage.encryptString(s).toString('base64') : 'p:' + s),
  open: (s) => (s.startsWith('e:') ? safeStorage.decryptString(Buffer.from(s.slice(2), 'base64')) : s.slice(2)),
};
let wrong = [];
handle('info', () => info(), true);
handle('unlock', (p) => {
  wrong = wrong.filter((t) => Date.now() - t < 60000);
  if (wrong.length >= 5) throw new Error('Too many tries. Wait a minute.');
  if (!host.checkPin(p)) {
    wrong.push(Date.now());
    throw new Error('That’s not it. Try again.');
  }
  unlocked = true;
}, true);
let mixWin = null;
function closeMix() {
  if (mixWin) mixWin.destroy();
}
/** One person's sliders, in a window of their own. Needs Admin. */
async function openMix(bus) {
  closeMix();
  want = 0;
  if (host.room.packs[+bus]) delete host.room.packs[+bus].help; // opening them answers the call
  // nobody on it, so nobody has been keeping it fresh
  if (!host.room.packs[+bus]) await host.rack.refresh(+bus);
  const tok = host.peek(bus);
  const w = (mixWin = new BrowserWindow({ width: 1100, height: 700, minWidth: 700, minHeight: 480, backgroundColor: '#0F1216', title: 'Mix Tag', autoHideMenuBar: true, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, partition: 'booth-mix' } }));
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('will-navigate', (e) => e.preventDefault());
  w.on('closed', () => {
    if (mixWin === w) {
      mixWin = null;
      host.unpeek();
    }
  });
  await w.loadURL(`http://127.0.0.1:${port}/#b=${tok}`);
}
handle('open', openMix);
handle('nowant', () => void (want = 0), true);
handle('helpopen', (bus) => {
  const p = host.room.packs[+bus];
  if (!p) return;
  if (unlocked) {
    return openMix(+bus);
  }
  want = +bus; // the Admin number first
  show();
}, true);
handle('lock', () => {
  unlocked = false;
  closeMix();
}, true);
handle('update', () => updater.install(), true);
handle('check', () => updater.check(), true);
handle('find', async () => (await find()).filter((b) => b.kind === 'wing' || b.kind === 'x32').map((b) => ({ ip: b.ip, name: b.name, model: b.kind === 'wing' ? 'WING' : /^M/i.test(b.model) ? 'M32' : 'X32' })));
handle('use', (ip) => {
  if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(ip)) throw new Error('That address doesn’t look right. It’s four numbers with dots.');
  return host.use(ip);
});
handle('callpack', (a) => host.callPack(String((a && a.from) || ''), a && a.to));
handle('callslider', (a) => host.callSlider(String((a && a.id) || ''), a && a.to));
handle('practice', (on) => host.practice(on));
handle('free', (bus) => host.room.free(+bus));
handle('freeall', () => host.room.freeAll());
handle('gotit', (bus) => void (host.room.packs[+bus] && delete host.room.packs[+bus].help), true);
handle('setpin', (p) => host.setPin(String(p)));
handle('remove', (name) => host.room.remove(name));
handle('rename', (a) => void host.room.rename(a && a.from, a && a.to));
handle('givepin', (a) => host.pins.give(a && a.name, String((a && a.code) || '')));
handle('clearpin', (name) => host.pins.clear(name));
handle('code', () => host.newCode());
handle('site', (a) => host.cloud.connect(a && a.site, a && a.pass));
handle('sitenow', async () => {
  await host.cloud.sync();
});
handle('logo', (b) => host.putLogo(Buffer.from(String(b || ''), 'base64'), 'mine'));
handle('icon', (n) => host.setName(n));
handle('front', (f) => host.putFront(f));
handle('logooff', () => host.putLogo(null, 'off'));
handle('secure', (a) => host.secure.connect(a && a.site, a && a.key));
handle('secureoff', () => host.secure.disconnect());
handle('siteoff', () => host.cloud.disconnect());
// Mic setup. All of it needs Admin.
handle('listen', (bus) => host.ear.start(bus));
handle('unlisten', () => host.ear.stop());
handle('jack', (id) => host.ear.pick(String(id)));
let heard = 0;
setInterval(() => {
  if (!unlocked || !host || host.kind() === 'x32' || !host.rack.online || host.ear.busy || Date.now() - heard < (host.ear.jacks ? 10000 : 1500)) return;
  heard = Date.now();
  host.ear.look().catch(() => {});
}, 1000).unref();
let looked = 0;
handle('mics', async () => {
  const m = host.mics;
  if (host.rack.online && !m.busy && Date.now() - looked > 2500) {
    looked = Date.now();
    await m.look().catch(() => {});
  }
  return m.view();
});
handle('levels', () => host.mics.levels());
handle('gain', (a) => host.mics.gain(a && a.ch, a && a.dir));
handle('lowcut', (a) => host.mics.low(a && a.ch, a && a.on));
handle('racksave', () => host.mics.save());
handle('rackback', (at) => host.mics.restore(at));
handle('sides', () => host.mics.sides());
handle('center', async () => {
  const r = await host.mics.center();
  host.setMono();
  return r;
});
handle('uncenter', async () => {
  const r = await host.mics.uncenter();
  host.setMono();
  return r;
});
handle('card', (name) => {
  host.set.card = String(name || '').slice(0, 100);
  host.saveSettings();
});
handle('autostart', (on) => autostart(!!on));

function show() {
  if (updater) updater.peek();
  if (win) {
    if (win.isMinimized()) win.restore();
    win.show();
    return win.focus();
  }
  win = new BrowserWindow({
    width: 1080, height: 780, minWidth: 420, minHeight: 480, backgroundColor: '#0F1216', title: 'Mix Tag', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.loadFile(path.join(__dirname, '..', 'ui', 'booth.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.on('close', (e) => {
    unlocked = false;
    want = 0;
    closeMix();
    if (quitting || !tray) return;
    e.preventDefault(); // keep running for the singers
    win.hide();
    push();
  });
  win.on('closed', () => (win = null));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => show());
  const { handOver } = require('./handover'); // a newer one was put in its place while this one was running
  app.on('activate', () => host && port && !handOver(app) && show()); // the Mac's dock icon
  app.whenReady().then(async () => {
    if (MAC && app.getLoginItemSettings().wasOpenedAtLogin) HIDDEN = true;
    host = createHost({ dir: path.join(app.getPath('userData'), 'data'), onChange: push, find, address: () => (addresses().find((a) => !a.vpn) || {}).ip, vault });
    try {
      port = await host.listen();
    } catch (e) {
      dialog.showErrorBox('Mix Tag', 'I couldn’t start the page for the phones. Restart the computer and try again.');
      return app.quit();
    }
    if (host.set.first !== false) {
      autostart(true); // comes on with the computer, unless somebody turns that off in Admin
      host.set.first = false;
      host.saveSettings();
    }
    powerSaveBlocker.start('prevent-app-suspension');
    try {
      const pic = nativeImage.createFromPath(path.join(__dirname, '..', 'ui', 'tray.png'));
      tray = new Tray(MAC ? pic.resize({ width: 18, height: 18 }) : pic);
      tray.setToolTip('Mix Tag');
      tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Open Mix Tag', click: show }, { type: 'separator' }, { label: 'Quit (singers lose their faders)', click: () => app.quit() }]));
      if (!MAC) tray.on('click', show); // on a Mac a click opens the menu
    } catch (e) {
      tray = null;
    }
    if (!HIDDEN) show();
    updater = createUpdater({ onState: (s) => ((upd = s), push()) });
    updater.start();
    setInterval(() => {
      push();
      helpBox(); // somebody tapped "I need help"
    }, 1000);
    host.start().catch(() => {});
  });
  app.on('before-quit', () => {
    quitting = true;
    if (host) host.close();
  });
  app.on('window-all-closed', () => {
    if (!tray) app.quit();
  });
}
