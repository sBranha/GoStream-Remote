'use strict';
/*
 * Updates for the program (the way Hog Remote does it). Looks for a new version shortly after start and every 2 hours,
 * downloads it in the background, then Settings shows "Restart and update". Nothing restarts by itself.
 */
const { app, net, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const crypto = require('crypto');
const { API, pick } = require('./update-check');

function createUpdater({ onState, beforeInstall }) {
  let state = { state: 'idle', current: app.getVersion() }, found = null, file = null, busy = false;
  const set = (s) => { state = Object.assign({ current: app.getVersion() }, s); try { onState(state); } catch (e) {} };
  const dir = () => { const d = path.join(app.getPath('temp'), 'Pickup Caller updates'); fs.mkdirSync(d, { recursive: true }); return d; };

  async function download(asset, to, progress) {
    const res = await net.fetch(asset.url, { headers: { 'User-Agent': 'Pickup-Caller' }, cache: 'no-store' });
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
    const hash = crypto.createHash('sha256');
    body.on('data', (c) => hash.update(c));
    await pipeline(body, fs.createWriteStream(part));
    if (asset.size && fs.statSync(part).size !== asset.size) throw new Error('download was incomplete');
    if (asset.sha256 && hash.digest('hex') !== asset.sha256) {
      fs.rmSync(part, { force: true });
      throw new Error('the download was damaged (checksum did not match), it will try again later');
    }
    fs.renameSync(part, to);
  }

  async function check(manual) {
    if (busy || state.state === 'ready') return state;
    busy = true;
    try {
      const res = await net.fetch(API, { headers: { 'User-Agent': 'Pickup-Caller', Accept: 'application/vnd.github+json' }, cache: 'no-store' });
      if (!res.ok) throw new Error('the update server answered ' + res.status);
      found = pick(await res.json(), app.getVersion(), process.platform);
      if (!found) { set({ state: 'none', manual }); return state; }
      const to = path.join(dir(), found.name);
      set({ state: 'downloading', version: found.version, manual });
      await download(found, to);
      file = to; set({ state: 'ready', version: found.version, notes: found.notes, manual });
    } catch (e) { set({ state: 'error', error: String((e && e.message) || e), manual }); } finally { busy = false; }
    return state;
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
    if (beforeInstall) await beforeInstall();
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
    return { ok: true, manual: true };
  }

  return {
    get: () => state, check, install,
    start() { if (!app.isPackaged || !['win32', 'darwin'].includes(process.platform)) return; setTimeout(() => check(false), 15e3); setInterval(() => check(false), 72e5); },
  };
}

module.exports = { createUpdater };
