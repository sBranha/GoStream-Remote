'use strict';
/*
 * Stills: add still pictures to the switcher from the booth computer.
 *  - Finds the switcher's picture folder over FTP (a folder called images / stills / pictures on its SD card or SSD).
 *  - Adds NEW picture files only: never deletes, renames or replaces anything (a name already in use gets " (2)").
 *  - Pointing a still slot at the new picture is done afterwards with the switcher's own `still` command, by the screen.
 */
const path = require('path');
const { FtpClient } = require('./ftp');

const IMG = /\.(png|jpe?g|bmp)$/i;
const DIRS = /^(images?|stills?|pictures?|pics?)$/i;

function createStills(opts) {
  const login = opts.login || (() => ({ port: 21, user: '', pass: '' }));
  const makeClient = opts.makeClient || ((o) => new FtpClient({ timeout: 20000, ...o }));
  const known = new Map();
  let cacheRef = null; // ip -> Set of picture folders found (uploads only go there)

  async function connect(ip, upload) {
    const l = login();
    const c = makeClient({ allowUpload: !!upload });
    await c.connect(ip, l.port || 21, l.user || 'anonymous', l.user ? l.pass : 'gostream-remote@');
    return c;
  }

  /** Find the picture folders and the pictures in them. */
  async function locate(ip) {
    const c = await connect(ip, false);
    try {
      const found = [];
      const queue = [{ dir: '', depth: 0 }];
      let seen = 0;
      while (queue.length && seen < 60) {
        const { dir, depth } = queue.shift();
        seen++;
        let list;
        try {
          list = await c.list(dir || '/');
        } catch (e) {
          if (e.code === 'ECLOSED' || e.code === 'ETIMEDOUT') throw e;
          continue;
        }
        for (const e of list) {
          if (e.type !== 'dir' || /^\./.test(e.name)) continue;
          const p = dir + '/' + e.name;
          if (DIRS.test(e.name)) {
            const files = (await c.list(p).catch(() => [])).filter((f) => f.type === 'file' && IMG.test(f.name)).map((f) => ({ name: f.name, size: f.size }));
            found.push({ dir: p, files });
          } else if (depth < 2) queue.push({ dir: p, depth: depth + 1 });
        }
      }
      known.set(ip, new Set(found.map((f) => f.dir)));
      return { ok: true, folders: found };
    } finally {
      c.close();
    }
  }

  /** Add a picture (PNG/JPEG bytes) to a picture folder found by locate(). Returns its path on the switcher's storage. */
  async function upload(ip, dir, name, buf) {
    if (!known.get(ip) || !known.get(ip).has(dir)) return { ok: false, error: 'Look for the switcher\'s picture folder first.' };
    if (!buf || buf.length < 8) return { ok: false, error: 'No picture.' };
    const png = buf[0] === 0x89 && buf[1] === 0x50;
    const jpg = buf[0] === 0xff && buf[1] === 0xd8;
    if (!png && !jpg) return { ok: false, error: 'Only PNG or JPEG pictures.' };
    let base = String(name || 'still').replace(/\.[^.]*$/, '').replace(/[^\w\- ]+/g, '_').trim().slice(0, 40) || 'still';
    const ext = png ? '.png' : '.jpg';
    const c = await connect(ip, true);
    try {
      let file = dir + '/' + base + ext;
      for (let i = 2; (await c.size(file).catch(() => null)) !== null; i++) {
        if (i > 99) return { ok: false, error: 'Too many pictures with that name.' };
        file = dir + '/' + base + ' (' + i + ')' + ext;
      }
      await c.upload(file, buf);
      if (cacheRef) cacheRef(ip + '|' + file, buf);
      return { ok: true, path: file, name: path.posix.basename(file) };
    } catch (e) {
      return { ok: false, error: e.message || String(e) };
    } finally {
      c.close();
    }
  }

  // Show a picture that is on the switcher (read-only). One at a time, and remembered, so the switcher isn't flooded.
  const cache = new Map(); // key -> Buffer
  cacheRef = (k, b) => cache.set(k, b);
  let chain = Promise.resolve();
  function picture(ip, dir, name) {
    if (!known.get(ip) || !known.get(ip).has(dir) || !IMG.test(name) || /[\/\\]|^\.\.?$/.test(name)) return Promise.resolve(null);
    const key = ip + '|' + dir + '/' + name;
    if (cache.has(key)) return Promise.resolve(cache.get(key));
    const job = chain.then(async () => {
      if (cache.has(key)) return cache.get(key);
      const c = await connect(ip, false);
      try {
        const parts = [];
        const sink = new (require('stream').Writable)({ write(chunk, enc, cb) { parts.push(chunk); cb(); } });
        await c.download(dir + '/' + name, sink);
        const buf = Buffer.concat(parts);
        cache.set(key, buf);
        let total = 0;
        for (const [k, v] of [...cache.entries()].reverse()) {
          total += v.length;
          if (total > 120 * 1024 * 1024) cache.delete(k);
        }
        return buf;
      } finally {
        c.close();
      }
    });
    chain = job.catch(() => null);
    return job.catch(() => null);
  }

  return { locate, upload, picture };
}

module.exports = { createStills };
