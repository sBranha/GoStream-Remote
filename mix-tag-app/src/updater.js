'use strict';
/*
 * Updates come from the public Software-Updates page, like the other apps: no key, no sign-in.
 * It always goes straight to the newest version, checks the file's sha256, and only installs on a click.
 */
const { app, net, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const BASE = 'https://raw.githubusercontent.com/sBranha/Software-Updates/main/mix-tag/';
const parse = (v) => (/^(\d+)\.(\d+)\.(\d+)$/.exec(String(v)) || []).slice(1).map(Number);
function newer(a, b) {
  const x = parse(a);
  const y = parse(b);
  if (x.length !== 3 || y.length !== 3) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}
/** Only a file from our own page, with a real checksum. */
function valid(m, current) {
  return !!m && newer(m.version, current) && typeof m.installerUrl === 'string' && m.installerUrl.startsWith(BASE) && !m.installerUrl.includes('..') && /^[a-f0-9]{64}$/i.test(m.sha256 || '');
}

function createUpdater({ onState }) {
  const os = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? (process.arch === 'arm64' || app.runningUnderARM64Translation ? 'macos' : 'macos-intel') : null;
  let state = { state: 'idle' };
  let info = null;
  const set = (s) => {
    state = s;
    onState(s);
  };
  /** The raw page can hang on to an old answer for 5 minutes, so ask GitHub's API first (it allows 60 an hour). */
  async function latest() {
    const file = 'mix-tag/' + os + '/latest.json';
    const tries = [
      ['https://api.github.com/repos/sBranha/Software-Updates/contents/' + file, { Accept: 'application/vnd.github.raw+json' }],
      [BASE + os + '/latest.json?t=' + Date.now(), {}],
    ];
    for (const [url, headers] of tries)
      try {
        const r = await net.fetch(url, { cache: 'no-store', headers, signal: AbortSignal.timeout(10000) });
        if (r.ok) return await r.json();
        if (r.status === 404) return {}; // nothing put out for this one yet
      } catch (e) {}
    return null;
  }
  let last = 0;
  /** Says 'busy', 'ready', 'current' or 'offline'. */
  async function check() {
    if (['downloading', 'installing'].includes(state.state)) return 'busy';
    if (!os) return 'offline';
    last = Date.now();
    const m = await latest();
    if (!m) return 'offline';
    if (!valid(m, app.getVersion())) return 'current';
    info = m;
    set({ state: 'ready', version: m.version, notes: String(m.notes || '').slice(0, 400) });
    return 'ready';
  }
  async function install() {
    if (!info || !['ready', 'error'].includes(state.state)) return;
    try {
      set({ state: 'downloading', version: info.version });
      const r = await net.fetch(info.installerUrl);
      if (!r.ok) throw new Error('The download didn’t work. Try again.');
      const buf = Buffer.from(await r.arrayBuffer());
      if (crypto.createHash('sha256').update(buf).digest('hex') !== info.sha256.toLowerCase()) throw new Error('The download came through damaged, so I didn’t install it. Try again.');
      const file = path.join(fs.mkdtempSync(path.join(app.getPath('temp'), 'mix-tag-')), path.basename(new URL(info.installerUrl).pathname));
      fs.writeFileSync(file, buf);
      set({ state: 'installing', version: info.version });
      if (process.platform === 'win32') {
        const child = spawn(file, ['/S', '--force-run'], { detached: true, stdio: 'ignore' });
        await new Promise((ok, no) => child.once('spawn', ok).once('error', () => no(new Error('Windows wouldn’t start the installer. Try again.'))));
        child.unref();
      } else {
        // a Mac opens the download, and the new one gets dragged over the old one
        set({ state: 'drag', version: info.version });
        const bad = await shell.openPath(file);
        if (bad) throw new Error('The download wouldn’t open. Get it from techboothapps.com/mix-tag.');
        return setTimeout(() => app.quit(), 9000);
      }
      setTimeout(() => app.quit(), 500);
    } catch (e) {
      set({ state: 'error', version: info.version, error: e.message });
    }
  }
  return {
    get: () => state,
    install,
    check,
    /** When the window is opened, look again if it's been a few minutes. */
    peek() {
      if (app.isPackaged && Date.now() - last > 5 * 60000) check();
    },
    start() {
      if (!os || !app.isPackaged) return;
      setTimeout(check, 5000);
      setInterval(check, 30 * 60000).unref();
    },
  };
}
module.exports = { createUpdater, newer, valid, BASE };
