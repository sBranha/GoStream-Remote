'use strict';
/*
 * In-app updates for the desktop app.
 *  - Checks GitHub a little after start and every 6 hours.
 *  - Downloads the new installer in the background, then shows "Restart to update".
 *    It never restarts by itself, so it can't interrupt a service.
 *  - Windows: runs the new installer silently, which reopens the app when done.
 *  - Mac: copies the new app out of the .dmg over the old one and reopens it.
 *  - If the Stream Deck plugin is installed on this computer, its update is opened too.
 */
const { app, net, shell } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const { stage, swap, isStaged } = require('./mac-install');
const { LATEST_URL, evaluate, compareVersions, fileIsGood } = require('./update-check');

const FIRST_CHECK_MS = 15 * 1000;
const EVERY_MS = 6 * 60 * 60 * 1000;
const PLUGIN_ID = 'com.sbranha.gostreamremote.sdPlugin';

function createUpdater({ onState, beforeInstall }) {
  let state = { state: 'idle', current: app.getVersion() };
  let found = null;
  let file = null;
  let busy = false;
  let timer = null;

  const set = (s) => {
    state = Object.assign({ current: app.getVersion(), platform: process.platform }, s);
    try {
      onState(state);
    } catch (e) {}
  };
  const dir = () => {
    const d = path.join(app.getPath('temp'), 'GoStream Remote updates');
    fs.mkdirSync(d, { recursive: true });
    return d;
  };

  async function download(asset, to, progress) {
    const res = await net.fetch(asset.url, { headers: { 'User-Agent': 'GoStream-Remote' } });
    if (!res.ok || !res.body) throw new Error('download failed (' + res.status + ')');
    const total = asset.size || Number(res.headers.get('content-length')) || 0;
    let got = 0;
    let last = 0;
    const body = Readable.fromWeb(res.body);
    body.on('data', (c) => {
      got += c.length;
      if (progress && total && Date.now() - last > 500) {
        last = Date.now();
        progress(Math.round((got / total) * 100));
      }
    });
    const part = to + '.part';
    await pipeline(body, fs.createWriteStream(part));
    if (!(await fileIsGood(part, asset))) {
      fs.rmSync(part, { force: true });
      throw new Error('the download was damaged. It will try again');
    }
    fs.renameSync(part, to);
  }

  async function check(manual) {
    if (busy) return state;
    if (state.state === 'ready') return state;
    busy = true;
    try {
      if (manual) set({ state: 'checking' });
      const res = await net.fetch(LATEST_URL, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'GoStream-Remote' } });
      if (!res.ok) throw new Error('GitHub answered ' + res.status);
      const info = evaluate(await res.json(), app.getVersion(), process.platform);
      if (!info) {
        set({ state: 'none', checkedAt: Date.now() });
        return state;
      }
      found = info;
      const to = path.join(dir(), info.asset.name);
      if (!(await fileIsGood(to, info.asset))) {
        set({ state: 'downloading', version: info.version, percent: 0 });
        await download(info.asset, to, (p) => set({ state: 'downloading', version: info.version, percent: p }));
      }
      file = to;
      // On a Mac, copy it into place next to this one now, so the restart is quick
      if (process.platform === 'darwin' && canReplaceMacApp(macAppPath())) {
        if (!isStaged(macAppPath(), info.version)) set({ state: 'downloading', version: info.version, percent: 100 });
        await stage(to, macAppPath(), info.version);
      }
      set({ state: 'ready', version: info.version, notes: info.notes });
    } catch (e) {
      set({ state: 'error', error: String((e && e.message) || e), version: found && found.version });
    } finally {
      busy = false;
    }
    return state;
  }

  // ---------- Stream Deck plugin ----------
  function pluginManifest() {
    const base =
      process.platform === 'win32'
        ? path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Elgato', 'StreamDeck', 'Plugins')
        : path.join(os.homedir(), 'Library', 'Application Support', 'com.elgato.StreamDeck', 'Plugins');
    return path.join(base, PLUGIN_ID, 'manifest.json');
  }
  async function updatePlugin() {
    if (!found || !found.streamdeck) return;
    let installed;
    try {
      installed = JSON.parse(fs.readFileSync(pluginManifest(), 'utf8')).Version;
    } catch (e) {
      return; // no Stream Deck plugin on this computer
    }
    if (compareVersions(found.version, installed) <= 0) return;
    const to = path.join(dir(), found.streamdeck.name);
    if (!(await fileIsGood(to, found.streamdeck))) await download(found.streamdeck, to);
    await shell.openPath(to); // the Stream Deck app installs it
  }

  // ---------- install ----------
  /** Can this user write to the folder? (Windows' read-only flag says nothing about Program Files, so really try.) */
  function canWriteHere(folder) {
    const probe = path.join(folder, '.update-test-' + process.pid);
    try {
      fs.writeFileSync(probe, '');
      fs.unlinkSync(probe);
      return true;
    } catch (e) {
      return false;
    }
  }

  function macAppPath() {
    const p = path.resolve(process.execPath, '..', '..', '..');
    return /\.app$/.test(p) ? p : null;
  }
  function canReplaceMacApp(appPath) {
    if (!appPath || appPath.startsWith('/Volumes/')) return false;
    try {
      fs.accessSync(path.dirname(appPath), fs.constants.W_OK);
      fs.accessSync(appPath, fs.constants.W_OK);
      return true;
    } catch (e) {
      return false;
    }
  }

  async function install() {
    if (state.state !== 'ready' || !file) return { ok: false };
    // Look at the file once more: never close the app for an installer that can't run
    if (found && !(await fileIsGood(file, found.asset))) {
      fs.rmSync(file, { force: true });
      file = null;
      set({ state: 'error', error: 'the downloaded update was damaged. Getting a new copy', version: found.version });
      setTimeout(() => check(false), 1000);
      return { ok: false };
    }
    try {
      await updatePlugin();
    } catch (e) {}
    if (beforeInstall) beforeInstall();
    if (process.platform === 'win32') {
      // Installed "for all users" (Program Files): Windows has to approve the update. Open the installer
      // exactly as a double-click would, while this app is still in front, so Windows' permission box and
      // the installer window come up where they can be seen. Installed just for this user: install silently.
      const needAdmin = !canWriteHere(path.dirname(process.execPath));
      if (needAdmin) {
        const err = await shell.openPath(file);
        if (err) {
          set({ state: 'error', error: 'could not open the installer (' + err + ')', version: found && found.version });
          return { ok: false };
        }
        setTimeout(() => app.quit(), 1500);
        return { ok: true, needAdmin };
      }
      const ok = await new Promise((resolve) => {
        let child;
        try {
          child = spawn(file, ['/S', '--force-run', '/currentuser'], { detached: true, stdio: 'ignore' });
        } catch (e) {
          return resolve(false);
        }
        child.once('error', () => resolve(false));
        child.once('spawn', () => resolve(true));
      });
      if (!ok) {
        set({ state: 'error', error: 'could not start the installer', version: found && found.version });
        return { ok: false };
      }
      setTimeout(() => app.quit(), 300);
      return { ok: true };
    }
    if (process.platform === 'darwin') {
      const appPath = macAppPath();
      if (!canReplaceMacApp(appPath)) {
        // Can't write where the app lives: open the .dmg so it can be dragged to Applications.
        await shell.openPath(file);
        return { ok: true, manual: true };
      }
      if (found && isStaged(appPath, found.version)) {
        swap(appPath, process.pid);
        setTimeout(() => app.quit(), 300);
        return { ok: true };
      }
      const script = path.join(dir(), 'install.sh');
      fs.writeFileSync(
        script,
        [
          '#!/bin/bash',
          'PID="$1"; DMG="$2"; APP="$3"',
          'for i in $(seq 1 120); do kill -0 "$PID" 2>/dev/null || break; sleep 0.5; done',
          'MNT="$(mktemp -d)"',
          'if hdiutil attach -nobrowse -noautoopen -quiet -mountpoint "$MNT" "$DMG"; then',
          '  SRC="$(ls -d "$MNT"/*.app | head -1)"',
          '  if [ -n "$SRC" ] && ditto "$SRC" "$APP.new"; then rm -rf "$APP" && mv "$APP.new" "$APP"; else rm -rf "$APP.new"; fi',
          '  hdiutil detach "$MNT" -quiet || hdiutil detach "$MNT" -force -quiet',
          'fi',
          'xattr -dr com.apple.quarantine "$APP" 2>/dev/null',
          'open "$APP"',
          '',
        ].join('\n'),
        { mode: 0o755 }
      );
      spawn('/bin/bash', [script, String(process.pid), file, appPath], { detached: true, stdio: 'ignore' }).unref();
      setTimeout(() => app.quit(), 300);
      return { ok: true };
    }
    await shell.openExternal(found ? found.page : 'https://github.com/sBranha/GoStream-Remote/releases/latest');
    return { ok: true, manual: true };
  }

  return {
    get: () => state,
    check: () => check(true),
    install,
    start() {
      if (!app.isPackaged || !['win32', 'darwin'].includes(process.platform)) return;
      setTimeout(() => check(false), FIRST_CHECK_MS);
      timer = setInterval(() => check(false), EVERY_MS);
    },
    stop() {
      clearInterval(timer);
    },
  };
}

module.exports = { createUpdater };
