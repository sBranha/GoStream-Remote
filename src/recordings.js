'use strict';
/*
 * Recording Manager (booth computer only). Copies finished recordings off the switcher's SD card
 * or SSD over the local network with FTP, so nobody has to pull the drive out.
 *
 *  - Everything happens here on the booth computer. Phones and other computers only send
 *    requests through the booth; they never talk FTP and never see an FTP password.
 *  - READ-ONLY on the switcher: browse and download only (see ftp.js). Nothing is ever deleted,
 *    renamed or written there.
 *  - Downloads go to "<name>.part" first, are checked (byte count, and the basic MP4/MOV structure),
 *    and only then get their real name. A cut-off download resumes from where it stopped when the
 *    file on the switcher hasn't changed.
 *  - Never overwrites a file: a finished copy of the same size is skipped, anything else gets " (2)".
 *  - Won't download while that switcher is recording or streaming.
 */
const fs = require('fs');
const path = require('path');
const { FtpClient } = require('./ftp');

const VIDEO = /\.(mp4|mov|mkv|m4v|ts|avi)$/i;
const AUDIO = /\.(wav|aac|m4a|mp3)$/i;
const META = /\.(json|xml|txt|csv|log|ini|cfg)$/i;
const ISO_BOXES = /\.(mp4|mov|m4v|m4a)$/i;
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i;
const LIMITS = { depth: 6, dirs: 400, files: 6000 };
const FREE_MARGIN = 256 * 1024 * 1024;

/** A file name that is safe on Windows, Mac and Linux. */
function safeName(n) {
  let s = String(n || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '').trim();
  if (!s) s = 'recording';
  if (RESERVED.test(s)) s = '_' + s;
  return s.slice(0, 180);
}

function kindOf(name) {
  if (VIDEO.test(name)) return 'video';
  if (AUDIO.test(name)) return 'audio';
  if (META.test(name)) return 'info';
  return null;
}

/** What sort of recording a file is, from where it sits and what it's called. */
function describe(remotePath) {
  const parts = remotePath.split('/').filter(Boolean);
  const name = parts[parts.length - 1] || '';
  const isoIdx = parts.findIndex((p) => /iso[_ -]?rec/i.test(p));
  const storage = parts[0] || '';
  if (isoIdx >= 0 && parts.length > isoIdx + 2) {
    const session = parts.slice(0, -1).join('/');
    const label = /pgm|program/i.test(name) ? 'ISO · Program' : 'ISO · Input';
    return { storage, type: label, iso: true, session, sessionName: parts[parts.length - 2] };
  }
  if (isoIdx >= 0) return { storage, type: 'ISO', iso: true, session: parts.slice(0, -1).join('/'), sessionName: parts[parts.length - 2] || 'ISO' };
  const type = /pgm|program/i.test(name) ? 'Program' : kindOf(name) === 'audio' ? 'Audio' : 'Recording';
  return { storage, type, iso: false, session: parts.slice(0, -1).join('/'), sessionName: parts[parts.length - 2] || storage };
}

/** Basic MP4/MOV check: the top-level boxes must add up to the file length, with ftyp and moov present. */
function checkIsoBoxes(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size;
    const head = Buffer.alloc(16);
    let pos = 0;
    const seen = new Set();
    let count = 0;
    while (pos < size) {
      if (++count > 10000) return { ok: false, why: 'too many boxes' };
      const n = fs.readSync(fd, head, 0, 16, pos);
      if (n < 8) return { ok: false, why: 'cut off at byte ' + pos };
      let len = head.readUInt32BE(0);
      const type = head.toString('latin1', 4, 8);
      if (!/^[\x20-\x7e]{4}$/.test(type)) return { ok: false, why: 'unreadable data at byte ' + pos };
      if (len === 1) {
        if (n < 16) return { ok: false, why: 'cut off at byte ' + pos };
        len = Number(head.readBigUInt64BE(8));
      } else if (len === 0) len = size - pos;
      if (len < 8) return { ok: false, why: 'bad box size at byte ' + pos };
      seen.add(type);
      pos += len;
    }
    if (pos !== size) return { ok: false, why: 'the file is shorter than its contents say (cut off)' };
    if (!seen.has('ftyp') && !seen.has('moov')) return { ok: false, why: 'no video header' };
    if (!seen.has('moov')) return { ok: false, why: 'no index (moov) — the recording may not have been stopped properly' };
    return { ok: true, boxes: Array.from(seen) };
  } catch (e) {
    return { ok: false, why: e.message };
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

function freeBytes(dir) {
  try {
    if (!fs.statfsSync) return null;
    const s = fs.statfsSync(dir);
    return Number(s.bavail) * Number(s.bsize);
  } catch (e) {
    return null;
  }
}

function isoDate(ms) {
  const d = ms ? new Date(ms) : new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function createRecordings(opts) {
  const settingsFile = opts.settingsFile;
  const broadcast = opts.broadcast || (() => {});
  const makeClient = opts.makeClient || (() => new FtpClient({ timeout: 20000 }));
  const now = opts.now || (() => Date.now());
  let settings = { dest: opts.defaultDest || '', organize: true, port: 21, user: '', pass: '' };
  try {
    Object.assign(settings, JSON.parse(fs.readFileSync(settingsFile, 'utf8')));
  } catch (e) {}
  const saveSettings = () => {
    if (!settingsFile) return;
    try {
      fs.mkdirSync(path.dirname(settingsFile), { recursive: true });
      fs.writeFileSync(settingsFile, JSON.stringify(settings, null, 1));
    } catch (e) {}
  };

  const jobs = [];
  let nextId = 1;
  let running = null;
  let lastSent = 0;
  let sendTimer = null;
  let catalog = { ip: '', at: 0, files: [], storages: [], error: '', scanning: false, truncated: false };

  // ---------- what every screen sees (no password, ever) ----------
  function publicSettings() {
    return { dest: settings.dest, organize: !!settings.organize, port: settings.port, user: settings.user || '', hasPassword: !!settings.pass };
  }
  function jobView(j) {
    return { id: j.id, ip: j.ip, switcher: j.switcher, path: j.path, name: j.name, size: j.size, bytes: j.bytes, state: j.state, error: j.error, note: j.note,
      speed: Math.round(j.speed || 0), eta: j.eta, local: j.local, resumed: !!j.resumed, verified: j.verified || '', folder: !!j.folder, files: j.files || 0, parent: j.parent || 0 };
  }
  function state() {
    return { settings: publicSettings(), catalog, jobs: jobs.map(jobView), busy: !!running };
  }
  function changed(force) {
    const t = now();
    if (force || t - lastSent > 250) {
      lastSent = t;
      clearTimeout(sendTimer);
      sendTimer = null;
      broadcast('rec', state());
    } else if (!sendTimer) {
      sendTimer = setTimeout(() => changed(true), 260);
      if (sendTimer.unref) sendTimer.unref();
    }
  }

  async function connect(ip) {
    const c = makeClient();
    await c.connect(ip, settings.port || 21, settings.user || 'anonymous', settings.user ? settings.pass : 'gostream-remote@');
    return c;
  }

  // ---------- browsing ----------
  /** Look through every storage on the switcher (SD card, SSD...) and list the recordings found. */
  async function scan(ip) {
    ip = String(ip || '').trim();
    if (!/^[a-zA-Z0-9.\-:]{1,100}$/.test(ip)) return { ok: false, error: 'No switcher address.' };
    if (catalog.scanning) return { ok: false, error: 'Already looking.' };
    catalog = { ip, at: 0, files: [], storages: [], error: '', scanning: true, truncated: false, log: [] };
    const log = (t) => {
      if (catalog.log.length < 200) catalog.log.push(t);
    };
    changed(true);
    let c;
    try {
      c = await connect(ip);
      log('Connected to ' + ip + ' and logged in as ' + (settings.user || 'anonymous') + '.');
      // An entry that may be a folder: a real folder, a shortcut (how small switchers often show the SD card),
      // or a bare name. Shortcuts and bare names are checked by stepping into them.
      const asDir = async (p, e) => {
        if (e.type === 'dir') return true;
        if (e.type !== 'link' && e.type !== 'unknown') return false;
        if (e.type === 'unknown' && kindOf(e.name)) {
          const sz = await c.size(p).catch(() => null);
          if (sz !== null && sz >= 0) {
            e.size = sz;
            return false;
          }
        }
        return c.isDir(p);
      };
      const root = await c.list('/');
      const rootDirs = [];
      for (const e of root) {
        if (/^\./.test(e.name)) continue;
        if (await asDir('/' + e.name, e)) rootDirs.push(e);
        else if (kindOf(e.name)) addFile('/' + e.name, e);
      }
      catalog.storages = rootDirs.map((s) => s.name);
      log('Top folder: ' + (root.length ? root.map((e) => e.name + (e.type === 'link' ? ' (shortcut)' : e.type === 'dir' ? '/' : '')).join(', ') : 'empty') + '.');
      const queue = rootDirs.map((s) => ({ dir: '/' + s.name, depth: 1 }));
      let dirs = 0;
      while (queue.length) {
        const { dir, depth } = queue.shift();
        if (++dirs > LIMITS.dirs || catalog.files.length > LIMITS.files) {
          catalog.truncated = true;
          log('Stopped after ' + LIMITS.dirs + ' folders.');
          break;
        }
        let list;
        try {
          list = await c.list(dir);
        } catch (e) {
          if (e.code === 'ECLOSED' || e.code === 'ETIMEDOUT') throw e;
          log(dir + ': could not read (' + (e.message || e.code) + ').');
          continue; // a folder we can't read: skip it
        }
        let nd = 0;
        let nf = 0;
        for (const e of list) {
          const p = dir + '/' + e.name;
          if (/^\./.test(e.name)) continue;
          if (await asDir(p, e)) {
            nd++;
            if (depth < LIMITS.depth) queue.push({ dir: p, depth: depth + 1 });
          } else if (kindOf(e.name)) {
            nf++;
            addFile(p, e);
          }
        }
        if (dirs <= 60) log(dir + ': ' + nd + ' folder' + (nd === 1 ? '' : 's') + ', ' + nf + ' recording file' + (nf === 1 ? '' : 's') + (list.length && !nd && !nf ? ' (other files: ' + list.slice(0, 4).map((e) => e.name).join(', ') + ')' : '') + '.');
        if (dirs % 5 === 0) changed();
      }
      // how the listings went (useful when a switcher answers in an unusual way)
      (c.trace || []).filter((t) => t.error || t.sample || t.cmd !== 'LIST').slice(0, 12).forEach((t) => log('  ' + t.cmd + ' ' + t.dir + ': ' + (t.error ? 'refused ' + (t.code || '') + ' ' + t.error : (t.n || 0) + ' entries' + (t.sample ? ' · raw: ' + t.sample : ''))));
      log('Found ' + catalog.files.length + ' recording file' + (catalog.files.length === 1 ? '' : 's') + '.');
      catalog.at = now();
      return { ok: true, count: catalog.files.length };
    } catch (e) {
      catalog.error = friendly(e);
      log('Stopped: ' + catalog.error + (e.code ? ' (' + e.code + ')' : ''));
      return { ok: false, error: catalog.error };
    } finally {
      catalog.scanning = false;
      if (c) c.close();
      changed(true);
    }
  }
  function addFile(p, e) {
    const d = describe(p);
    catalog.files.push({ path: p, name: e.name, size: e.size, mtime: e.mtime, kind: kindOf(e.name), ...d });
  }

  // ---------- browsing one folder at a time (like File Explorer) ----------
  // Reading the whole drive at once is slow and a switcher can stop answering part way, so the window
  // opens one folder at a time, only when it's clicked. One FTP connection is kept for browsing and
  // closed after a short quiet time; a dropped connection is opened again once.
  let bconn = null; // { ip, client, timer }
  let bchain = Promise.resolve();
  const HIDDEN = /^(\.|\$recycle\.bin$|system volume information$|recycler$|found\.\d+$)/i;
  function closeBrowse() {
    if (!bconn) return;
    clearTimeout(bconn.timer);
    try {
      bconn.client.close();
    } catch (e) {}
    bconn = null;
  }
  async function browseClient(ip) {
    if (bconn && bconn.ip === ip && !bconn.client.closed) return bconn.client;
    closeBrowse();
    const client = await connect(ip);
    bconn = { ip, client, timer: null };
    return client;
  }
  function browseIdle() {
    if (!bconn) return;
    clearTimeout(bconn.timer);
    bconn.timer = setTimeout(closeBrowse, 25000);
    if (bconn.timer.unref) bconn.timer.unref();
  }
  /** One folder's contents: [{ name, path, type: 'dir'|'file', size, mtime, kind }] (system and hidden folders left out) */
  async function readFolder(c, dir) {
    const list = await c.list(dir);
    const out = [];
    for (const e of list) {
      if (!e.name || HIDDEN.test(e.name)) continue;
      const p = (dir === '/' ? '' : dir) + '/' + e.name;
      let isDir = e.type === 'dir';
      if (e.type === 'link' || e.type === 'unknown') {
        if (kindOf(e.name) || /\.[a-z0-9]{2,4}$/i.test(e.name)) {
          const sz = await c.size(p).catch(() => null);
          if (sz !== null && sz >= 0) e.size = sz;
          else isDir = await c.isDir(p);
        } else isDir = await c.isDir(p);
      }
      out.push({ name: e.name, path: p, type: isDir ? 'dir' : 'file', size: isDir ? null : e.size, mtime: e.mtime || null, kind: isDir ? null : kindOf(e.name) });
    }
    return out;
  }
  function cleanDir(d) {
    let s = String(d || '/').replace(/\\/g, '/').replace(/\/+/g, '/');
    if (!s.startsWith('/')) s = '/' + s;
    if (s.length > 1) s = s.replace(/\/$/, '');
    if (/(^|\/)\.\.(\/|$)/.test(s) || /[\r\n]/.test(s)) return null;
    return s;
  }
  /** Open one folder on the switcher. At the top, also finds the ISO_record folder so the window can jump straight there. */
  function browse(ip, dir) {
    ip = String(ip || '').trim();
    if (!/^[a-zA-Z0-9.\-:]{1,100}$/.test(ip)) return Promise.resolve({ ok: false, error: 'No switcher address.' });
    const d = cleanDir(dir);
    if (!d) return Promise.resolve({ ok: false, error: 'That folder name does not look right.' });
    const job = bchain.then(async () => {
      let lastErr = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const c = await browseClient(ip);
          const entries = await readFolder(c, d);
          let iso = '';
          if (d === '/') {
            // the ISO folder sits on the SSD: /<drive>/ISO_record
            const hit = entries.find((e) => e.type === 'dir' && /^iso[_ -]?rec/i.test(e.name));
            if (hit) iso = hit.path;
            for (const s of entries.filter((e) => e.type === 'dir').slice(0, 4)) {
              if (iso) break;
              const inner = await readFolder(c, s.path).catch(() => []);
              const h = inner.find((e) => e.type === 'dir' && /^iso[_ -]?rec/i.test(e.name));
              if (h) iso = h.path;
            }
          }
          browseIdle();
          return { ok: true, ip, dir: d, entries, iso };
        } catch (e) {
          lastErr = e;
          closeBrowse();
          if (!isNetwork(e) && e.code !== 'ECLOSED') break;
          await new Promise((r) => setTimeout(r, 800));
        }
      }
      return { ok: false, ip, dir: d, error: friendly(lastErr) + (lastErr && lastErr.code && typeof lastErr.code === 'string' ? ' (' + lastErr.code + ')' : '') };
    });
    bchain = job.catch(() => {});
    return job;
  }

  // ---------- downloading ----------
  function localPathFor(j) {
    const base = settings.dest;
    let dir = base;
    if (j.base) {
      // part of a folder download: keep the folder and everything inside it as it is on the switcher
      const rel = j.path.slice(j.base.length).split('/').filter(Boolean).slice(0, -1).map(safeName);
      const top = settings.organize ? [safeName(j.switcher || j.ip), j.day || isoDate(j.mtime)] : [];
      return path.join(base, ...top, ...rel, safeName(j.name));
    }
    if (settings.organize) {
      const rel = j.path.split('/').filter(Boolean).slice(0, -1).map(safeName);
      dir = path.join(base, safeName(j.switcher || j.ip), isoDate(j.mtime), ...rel);
    }
    return path.join(dir, safeName(j.name));
  }
  function uniquePath(p) {
    if (!fs.existsSync(p) && !fs.existsSync(p + '.part')) return p;
    const ext = path.extname(p);
    const stem = p.slice(0, p.length - ext.length);
    for (let i = 2; i < 1000; i++) {
      const q = stem + ' (' + i + ')' + ext;
      if (!fs.existsSync(q) && !fs.existsSync(q + '.part')) return q;
    }
    throw new Error('Too many copies of ' + path.basename(p));
  }

  /** Add files to the download queue. files: [{ path, size, mtime }] from the scan */
  function queue(req) {
    const ip = String(req.ip || catalog.ip || '').trim();
    if (!settings.dest) return { ok: false, error: 'Choose a download folder first.' };
    const list = Array.isArray(req.files) ? req.files : [];
    const dirs = Array.isArray(req.dirs) ? req.dirs : [];
    if (!list.length && !dirs.length) return { ok: false, error: 'Nothing selected.' };
    let added = 0;
    let dupes = 0;
    const live = ['queued', 'downloading', 'waiting', 'listing'];
    // Whole folders: one "folder" line that looks inside (and inside every folder in it), then adds each file
    for (const d0 of dirs.slice(0, 200)) {
      const d = cleanDir(typeof d0 === 'string' ? d0 : d0 && d0.path);
      if (!d || d === '/') continue;
      if (jobs.some((j) => j.folder && j.ip === ip && j.path === d && live.includes(j.state))) {
        dupes++;
        continue;
      }
      jobs.push({
        id: nextId++, ip, switcher: safeName(req.switcherName || ip), path: d, name: d.split('/').pop(), folder: true,
        mtime: (d0 && Number(d0.mtime)) || null, size: null, bytes: 0, files: 0, state: 'queued', error: '', note: '',
        confirmIdle: !!req.confirmIdle, tries: 0,
      });
      added++;
    }
    for (const f of list.slice(0, 2000)) {
      const p = String(f.path || '');
      if (!p.startsWith('/') || p.includes('/../') || /[\r\n]/.test(p)) continue;
      const known = catalog.files.find((x) => x.path === p);
      if (jobs.some((j) => !j.folder && j.ip === ip && j.path === p && live.includes(j.state))) {
        dupes++;
        continue;
      }
      jobs.push({
        id: nextId++,
        ip,
        switcher: safeName(req.switcherName || ip),
        path: p,
        name: p.split('/').pop(),
        size: known ? known.size : Number(f.size) || null,
        mtime: known ? known.mtime : Number(f.mtime) || null,
        bytes: 0,
        state: 'queued',
        error: '',
        note: '',
        confirmIdle: !!req.confirmIdle,
        tries: 0,
      });
      added++;
    }
    changed(true);
    pump();
    return { ok: true, added, dupes };
  }

  function pump() {
    if (running) return;
    const j = jobs.find((x) => x.state === 'queued');
    if (!j) return;
    running = j;
    run(j)
      .catch(() => {})
      .finally(() => {
        running = null;
        changed(true);
        setTimeout(pump, 50);
      });
  }

  /** A whole folder: look through it (and every folder inside it) and put each file in the line, right after this one. */
  async function runFolder(j) {
    j.state = 'listing';
    j.error = '';
    j.note = 'Looking inside the folder…';
    changed(true);
    const found = [];
    let c = null;
    try {
      const queue = [j.path];
      let n = 0;
      while (queue.length) {
        const dir = queue.shift();
        if (++n > LIMITS.dirs) throw Object.assign(new Error('The folder has too many folders inside it (over ' + LIMITS.dirs + ').'), { noRetry: true });
        let entries = null;
        for (let attempt = 0; attempt < 3 && !entries; attempt++) {
          try {
            if (!c || c.closed) c = await connect(j.ip);
            entries = await readFolder(c, dir);
          } catch (e) {
            if (c) c.close();
            c = null;
            if (!isNetwork(e) && e.code !== 'ECLOSED') throw e;
            if (attempt === 2) throw e;
            j.note = 'The switcher was slow to answer, trying again…';
            changed(true);
            await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
          }
        }
        if (j.userCancel) throw Object.assign(new Error('Stopped.'), { cancelled: true });
        for (const e of entries) {
          if (e.type === 'dir') queue.push(e.path);
          else found.push(e);
        }
        j.files = found.length;
        j.note = 'Found ' + found.length + ' file' + (found.length === 1 ? '' : 's') + '…';
        changed();
        if (found.length > LIMITS.files) throw Object.assign(new Error('The folder has too many files (over ' + LIMITS.files + ').'), { noRetry: true });
      }
    } catch (e) {
      if (e.cancelled || j.userCancel) {
        j.state = 'cancelled';
        j.note = 'Stopped.';
        return;
      }
      j.tries++;
      return fail(j, 'Could not look inside the folder: ' + friendly(e), 'failed');
    } finally {
      if (c) c.close();
    }
    const base = j.path.split('/').slice(0, -1).join('/');
    const day = isoDate(j.mtime || (found.length ? Math.max(...found.map((f) => f.mtime || 0)) || null : null));
    const at = jobs.indexOf(j) + 1;
    const add = [];
    for (const f of found) {
      if (jobs.some((x) => !x.folder && x.ip === j.ip && x.path === f.path && ['queued', 'downloading', 'waiting'].includes(x.state))) continue;
      add.push({ id: nextId++, ip: j.ip, switcher: j.switcher, path: f.path, name: f.name, size: f.size, mtime: f.mtime, base, day, parent: j.id,
        bytes: 0, state: 'queued', error: '', note: '', confirmIdle: j.confirmIdle, tries: 0 });
    }
    jobs.splice(at, 0, ...add);
    j.files = found.length;
    j.size = found.reduce((a, f) => a + (f.size || 0), 0);
    j.state = 'done';
    j.note = found.length ? found.length + ' file' + (found.length === 1 ? '' : 's') + ' added to the downloads.' : 'The folder is empty.';
    j.local = settings.dest ? path.join(settings.dest, ...(settings.organize ? [safeName(j.switcher || j.ip), day] : []), safeName(j.name)) : '';
  }

  async function run(j) {
    if (j.folder) {
      j.userCancel = false;
      return runFolder(j);
    }
    j.state = 'downloading';
    j.userCancel = false;
    j.error = '';
    j.note = '';
    j.abort = new AbortController();
    changed(true);
    // Never copy while that switcher is recording or streaming
    const busy = opts.switcherBusy ? opts.switcherBusy(j.ip) : null;
    if (busy && busy.busy) return fail(j, busy.why + ' Downloads wait until it has stopped.', 'waiting');
    if (busy && busy.unknown && !j.confirmIdle) return fail(j, "GoStream Remote isn't connected to this switcher, so it can't check that it isn't recording. Check, then press Retry.", 'waiting');

    let c;
    let out;
    try {
      c = await connect(j.ip);
      const remoteSize = await c.size(j.path);
      const remoteTime = await c.mtime(j.path);
      if (remoteSize === null) throw new Error('The file is no longer on the switcher.');
      if (j.size && remoteSize !== j.size && j.bytes === 0) j.note = 'Size changed since the list was made.';
      j.size = remoteSize;
      if (remoteTime) j.mtime = remoteTime;

      if (!j.local) {
        const want = localPathFor(j);
        // Already downloaded (same size)? Then there's nothing to do.
        if (fs.existsSync(want) && fs.statSync(want).size === remoteSize) {
          j.local = want;
          j.bytes = remoteSize;
          j.state = 'skipped';
          j.note = 'Already downloaded.';
          return;
        }
        j.local = fs.existsSync(want) ? uniquePath(want) : want;
      }
      fs.mkdirSync(path.dirname(j.local), { recursive: true });
      const part = j.local + '.part';
      const meta = part + '.json';

      // Resume only when the switcher's file is exactly the one we started
      let offset = 0;
      if (fs.existsSync(part)) {
        let m = null;
        try {
          m = JSON.parse(fs.readFileSync(meta, 'utf8'));
        } catch (e) {}
        const have = fs.statSync(part).size;
        if (m && m.size === remoteSize && m.mtime === remoteTime && m.path === j.path && have < remoteSize) offset = have;
        else fs.truncateSync(part, 0);
      }
      fs.writeFileSync(meta, JSON.stringify({ path: j.path, ip: j.ip, size: remoteSize, mtime: remoteTime }));

      const free = freeBytes(path.dirname(j.local));
      if (free !== null && free < remoteSize - offset + FREE_MARGIN) {
        throw Object.assign(new Error('Not enough free space on this computer (' + gb(free) + ' free, ' + gb(remoteSize - offset) + ' needed).'), { noRetry: true });
      }

      out = fs.createWriteStream(part, { flags: offset ? 'a' : 'w' });
      j.writeErr = null;
      // A disk problem (full, unplugged, no permission) stops the transfer and is reported as such
      out.on('error', (e) => {
        if (!j.writeErr && !(out && out.destroyed && e.code === 'ERR_STREAM_DESTROYED')) j.writeErr = e;
        if (j.abort && !j.abort.signal.aborted && j.writeErr) j.abort.abort();
      });
      const t0 = now();
      let lastT = t0;
      let lastB = offset;
      j.bytes = offset;
      j.resumedFrom = offset;
      const res = await c.download(j.path, out, {
        offset,
        signal: j.abort.signal,
        onData: (b) => {
          j.bytes = (j.resumedFrom || 0) + b;
          const t = now();
          if (t - lastT >= 500) {
            const inst = ((j.bytes - lastB) * 1000) / (t - lastT);
            j.speed = j.speed ? j.speed * 0.7 + inst * 0.3 : inst;
            j.eta = j.speed > 0 ? Math.round((j.size - j.bytes) / j.speed) : null;
            lastT = t;
            lastB = j.bytes;
            changed();
          }
        },
      });
      if (offset && !res.resumed) {
        // The server ignored REST and sent the whole file: start the file again
        throw Object.assign(new Error('The switcher could not resume; starting again.'), { restart: true });
      }
      j.resumed = res.resumed;
      await new Promise((r, x) => out.end((e) => (e ? x(e) : r())));
      out = null;

      // Check it before giving it its real name
      const got = fs.statSync(part).size;
      if (got !== remoteSize) throw new Error('Got ' + got + ' bytes, expected ' + remoteSize + '.');
      const after = await c.size(j.path);
      if (after !== remoteSize) throw Object.assign(new Error('The file changed on the switcher while copying.'), { noRetry: true });
      if (ISO_BOXES.test(j.name)) {
        const chk = checkIsoBoxes(part);
        if (!chk.ok) throw Object.assign(new Error('The copy is complete but the video file looks unfinished: ' + chk.why + '.'), { noRetry: true });
        j.verified = 'Size and MP4 structure OK';
      } else j.verified = 'Size OK';
      let final = j.local;
      if (fs.existsSync(final)) final = uniquePath(final);
      fs.renameSync(part, final);
      try {
        fs.unlinkSync(meta);
      } catch (e) {}
      if (remoteTime) {
        try {
          fs.utimesSync(final, new Date(), new Date(remoteTime));
        } catch (e) {}
      }
      j.local = final;
      j.state = 'done';
      j.eta = 0;
    } catch (e) {
      if (out) out.destroy();
      if (j.writeErr) e = Object.assign(j.writeErr, { noRetry: true });
      if (!j.writeErr && j.userCancel) {
        j.state = 'cancelled';
        j.error = '';
        j.note = 'Stopped. The part already copied is kept, so Retry carries on from there.';
        return;
      }
      if (e.restart && j.local) {
        try {
          fs.truncateSync(j.local + '.part', 0);
        } catch (x) {}
      }
      j.tries++;
      if (!e.noRetry && j.tries < 4 && isNetwork(e)) {
        j.state = 'queued';
        j.note = 'Connection dropped, trying again (' + j.tries + ' of 3)…';
        await new Promise((r) => setTimeout(r, [0, 2000, 5000, 10000][j.tries] || 10000));
        return;
      }
      return fail(j, friendly(e), 'failed');
    } finally {
      if (c) c.close();
      delete j.abort;
    }
  }
  function fail(j, msg, st) {
    j.state = st;
    j.error = msg;
  }

  function cancel(id) {
    const j = jobs.find((x) => x.id === Number(id));
    if (!j) return { ok: false, error: 'Not found.' };
    if (j.state === 'listing') j.userCancel = true;
    else if (j.state === 'downloading' && j.abort) {
      j.userCancel = true;
      j.abort.abort();
    }
    else if (['queued', 'waiting'].includes(j.state)) j.state = 'cancelled';
    changed(true);
    return { ok: true };
  }
  function retry(id, confirmIdle) {
    const j = jobs.find((x) => x.id === Number(id));
    if (!j || ['downloading', 'queued', 'done', 'listing'].includes(j.state)) return { ok: false, error: 'Nothing to retry.' };
    j.state = 'queued';
    j.error = '';
    j.tries = 0;
    if (confirmIdle) j.confirmIdle = true;
    changed(true);
    pump();
    return { ok: true };
  }
  function clearFinished() {
    for (let i = jobs.length - 1; i >= 0; i--) if (['done', 'skipped', 'cancelled'].includes(jobs[i].state)) jobs.splice(i, 1);
    changed(true);
    return { ok: true };
  }
  function setSettings(s) {
    if (s.dest !== undefined) {
      const d = String(s.dest || '');
      if (d && !path.isAbsolute(d)) return { ok: false, error: 'Pick a folder.' };
      settings.dest = d;
    }
    if (s.organize !== undefined) settings.organize = !!s.organize;
    if (s.port !== undefined) settings.port = Math.max(1, Math.min(65535, Number(s.port) || 21));
    if (s.user !== undefined) settings.user = String(s.user || '').slice(0, 80);
    if (s.pass !== undefined && s.pass !== null) settings.pass = String(s.pass).slice(0, 120);
    saveSettings();
    changed(true);
    return { ok: true };
  }

  return {
    login: () => ({ port: settings.port || 21, user: settings.user || '', pass: settings.pass || '' }),
    state,
    scan,
    browse,
    queue,
    cancel,
    retry,
    clearFinished,
    setSettings,
    get dest() {
      return settings.dest;
    },
    stop() {
      closeBrowse();
      jobs.forEach((j) => j.abort && j.abort.abort());
      clearTimeout(sendTimer);
    },
  };
}

function isNetwork(e) {
  return ['ECONNRESET', 'ETIMEDOUT', 'ECLOSED', 'EPIPE', 'ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'ECONNABORTED'].includes(e.code) || (e.code >= 400 && e.code < 500);
}
function gb(n) {
  return (n / 1073741824).toFixed(1) + ' GB';
}
function friendly(e) {
  const c = e && e.code;
  if (c === 'ECONNREFUSED') return 'The switcher refused the FTP connection. Check that its FTP/file sharing is on.';
  if (c === 'EHOSTUNREACH' || c === 'ENETUNREACH') return "Can't reach the switcher on the network.";
  if (c === 'ETIMEDOUT') return 'The switcher stopped answering (timeout).';
  if (c === 'ENOSPC') return 'This computer ran out of disk space.';
  if (c === 'EACCES' || c === 'EPERM') return "Can't write to the download folder. Pick another folder.";
  if (c === 550) return 'The switcher says the file or folder is not available.';
  return (e && e.message) || String(e);
}

module.exports = { createRecordings, describe, safeName, checkIsoBoxes, kindOf };
