// Finds photos to import: cameras plugged in by USB (through the Windows camera helper)
// and memory cards / drives that have a DCIM folder.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const readline = require('readline');
const { EventEmitter } = require('events');
const { captureInfo } = require('./lib/exif');
const Naming = require('./lib/naming');
const { readAll } = require('./lib/complete');

// A camera that says nothing for this long has stopped answering.
const QUIET_MS = Number(process.env.CAPTUREPACE_QUIET_MS) || 120000;

function listDcimDrives() {
  const found = [];
  if (process.platform === 'win32') {
    for (const letter of 'DEFGHIJKLMNOPQRSTUVWXYZ') {
      const root = `${letter}:\\`;
      try {
        if (fs.existsSync(path.join(root, 'DCIM'))) found.push({ id: `drive:${letter}`, kind: 'drive', name: `Memory card (${letter}:)`, root });
      } catch (e) { /* drive not ready */ }
    }
  } else {
    const bases = process.platform === 'darwin' ? ['/Volumes'] : ['/media', '/mnt'];
    for (const base of bases) {
      let entries = [];
      try { entries = fs.readdirSync(base); } catch (e) { continue; }
      for (const e of entries) {
        const candidates = [path.join(base, e)];
        try { for (const sub of fs.readdirSync(path.join(base, e))) candidates.push(path.join(base, e, sub)); } catch (err) { /* not a folder */ }
        for (const root of candidates) {
          try {
            if (fs.existsSync(path.join(root, 'DCIM'))) found.push({ id: `drive:${root}`, kind: 'drive', name: `Memory card (${path.basename(root)})`, root });
          } catch (err) { /* skip */ }
        }
      }
    }
  }
  return found;
}

// A card in a card reader shows up twice on Windows: as a drive (E:), and again through the
// camera helper, where the "storage" is just that drive's letter. Reading it the camera way is
// slow and can stall, so those are left to the drive list. Returns the drive letter, or ''
// for a real camera (its storages are called things like "Removable storage 10001").
function cardDrive(storages, hasPhotos) {
  const names = storages || [];
  if (!names.length) return '';
  const letters = names.map((n) => (/^\s*(?:.*\()?([D-Z]):\\?\)?\s*$/i.exec(String(n)) || [])[1]);
  if (letters.some((l) => !l)) return '';
  const ok = hasPhotos || ((l) => { try { return fs.existsSync(path.join(`${l}:\\`, 'DCIM')); } catch (e) { return false; } });
  return letters.every((l) => ok(l.toUpperCase())) ? letters[0].toUpperCase() : '';
}

// Tries a few times before giving up: a card can hiccup.
async function again(fn) {
  for (let i = 0; ; i++) {
    try { return fn(); } catch (e) { if (i >= 3) throw e; await new Promise((r) => setTimeout(r, 200 * (i + 1))); }
  }
}

async function walk(dir, out, bad) {
  let entries;
  try { entries = await again(() => fs.readdirSync(dir, { withFileTypes: true })); } catch (e) { bad.push(path.basename(dir)); return; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) await walk(p, out, bad);
    else if (e.isFile() && Naming.kindOf(e.name) !== 'other') out.push(p);
  }
}

// Lists a drive's photos. onProgress(n) is called while reading dates.
async function driveFiles(source, onProgress) {
  const paths = [];
  const unreadable = [];
  await walk(path.join(source.root, 'DCIM'), paths, unreadable);
  const files = [];
  for (let i = 0; i < paths.length; i++) {
    const p = paths[i];
    let st;
    try { st = await again(() => fs.statSync(p)); } catch (e) { unreadable.push(path.basename(p)); continue; }
    const k = Naming.kindOf(p);
    const info = (k === 'jpeg' || k === 'raw') ? captureInfo(p) : { date: null, rating: 0 };
    // Protected in camera = read-only on the card.
    const locked = (st.mode & 0o200) === 0;
    files.push({ path: p, name: path.basename(p), size: st.size, date: (info.date || st.mtime).toISOString(), storage: source.name, rating: info.rating, rated: info.rating > 0 || locked });
    if (i % 100 === 0) {
      onProgress && onProgress(files.length);
      await new Promise((r) => setImmediate(r));
    }
  }
  return { files, unreadable };
}

class CameraHelper extends EventEmitter {
  constructor(exePath) {
    super();
    this.exe = exePath;
    this.available = process.platform === 'win32' && !!exePath && fs.existsSync(exePath);
    this.watcher = null;
  }

  startWatch() {
    if (!this.available || this.watcher) return;
    const child = spawn(this.exe, ['watch'], { windowsHide: true });
    this.watcher = child;
    readline.createInterface({ input: child.stdout }).on('line', (line) => {
      try {
        const msg = JSON.parse(line);
        if (msg.type === 'devices') this.emit('devices', msg.devices || []);
      } catch (e) { /* ignore partial line */ }
    });
    child.on('exit', () => {
      this.watcher = null;
      setTimeout(() => this.startWatch(), 3000);
    });
    child.on('error', () => { this.available = false; });
  }

  stop() {
    if (this.watcher) { this.watcher.removeAllListeners('exit'); this.watcher.kill(); this.watcher = null; }
  }

  run(args, onLine) {
    return new Promise((resolve, reject) => {
      const child = spawn(this.exe, args, { windowsHide: true });
      const lines = [];
      let err = '';
      readline.createInterface({ input: child.stdout }).on('line', (line) => {
        let msg;
        try { msg = JSON.parse(line); } catch (e) { return; }
        if (onLine) onLine(msg); else lines.push(msg);
      });
      child.stderr.on('data', (d) => { err += d; });
      child.on('error', reject);
      child.on('exit', (code) => (code === 0 ? resolve(lines) : reject(new Error(err.trim() || (lines.find((l) => l.type === 'error') || {}).message || `Camera helper stopped (${code})`))));
      this.lastChild = child;
    });
  }

  async info(id) {
    const lines = await this.run(['info', id]);
    const info = lines.find((l) => l.type === 'info');
    if (!info) throw new Error((lines.find((l) => l.type === 'error') || {}).message || 'Could not read the camera.');
    return info;
  }

  // One reading of the camera's list. blanks counts entries the camera wouldn't describe.
  readOnce(id, storageLabel, onProgress) {
    return new Promise((resolve, reject) => {
      const files = []; let blanks = 0; let error = null; let quiet = null; let stalled = false;
      const child = spawn(this.exe, ['files', id], { windowsHide: true });
      const beat = () => { clearTimeout(quiet); quiet = setTimeout(() => { stalled = true; child.kill(); }, QUIET_MS); };
      beat();
      const rl = readline.createInterface({ input: child.stdout });
      let done = false;
      rl.on('line', (line) => {
        beat();
        let msg;
        try { msg = JSON.parse(line); } catch (e) { return; }
        if (msg.type === 'file') {
          if (!msg.name || !msg.path) { blanks++; return; }
          files.push({ path: msg.path, name: msg.name, size: msg.size, date: msg.date ? new Date(msg.date).toISOString() : null, storage: msg.storage || storageLabel, rated: typeof msg.rated === 'boolean' ? msg.rated : undefined });
          if (files.length % 100 === 0 && onProgress) onProgress(files.length);
        } else if (msg.type === 'error') error = msg.message;
        else if (msg.type === 'done') done = true;
      });
      child.stderr.resume();
      child.on('error', (e) => { clearTimeout(quiet); reject(e); });
      child.on('close', (code) => {
        clearTimeout(quiet);
        if (stalled) return reject(new Error('The camera stopped answering. Unplug it, plug it back in and try again, or use a card reader.'));
        if (error || code !== 0 || !done) return reject(new Error(error || `Camera helper stopped (${code})`));
        resolve({ files: files.filter((f) => Naming.kindOf(f.name) !== 'other'), blanks });
      });
      this.lastChild = child;
    });
  }

  // Everything on the camera, double-checked. onProgress(n, checking)
  files(id, storageLabel, onProgress) {
    return readAll((p) => this.readOnce(id, storageLabel, p), onProgress);
  }
}

module.exports = { cardDrive, listDcimDrives, driveFiles, CameraHelper };
