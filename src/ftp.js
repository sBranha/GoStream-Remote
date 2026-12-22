'use strict';
/*
 * A small, READ-ONLY FTP client for the GoStream's recording storage. No dependencies.
 *  - passive mode only (EPSV, then PASV), binary transfers
 *  - only commands that read: there is no code path that can delete, rename, upload or change anything
 *  - listing with MLSD when the server has it, otherwise LIST (Unix or DOS style)
 *  - downloads can resume from an offset (REST) when the server supports it
 */
const net = require('net');
const { EventEmitter } = require('events');

// The only commands this client will ever send. Anything else throws before it reaches the network.
const READ_ONLY = new Set(['USER', 'PASS', 'TYPE', 'PWD', 'CWD', 'EPSV', 'PASV', 'LIST', 'MLSD', 'NLST', 'SIZE', 'MDTM', 'RETR', 'REST', 'FEAT', 'OPTS', 'NOOP', 'SYST', 'QUIT']);

class FtpError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

class FtpClient extends EventEmitter {
  constructor(opts = {}) {
    super();
    // Off by default: only the Stills uploader turns this on, and it can only ADD new image files (STOR), never delete or replace
    this.allowUpload = !!opts.allowUpload;
    this.timeout = opts.timeout || 15000;
    this.sock = null;
    this.buf = '';
    this.waiters = [];
    this.lines = [];
    this.features = new Set();
    this.host = '';
    this.closed = false;
  }

  /** Connect and log in. Anonymous unless a user name is given. */
  async connect(host, port = 21, user = 'anonymous', pass = 'gostream-remote@') {
    this.host = host;
    await new Promise((resolve, reject) => {
      const sock = net.connect({ host, port: Number(port) || 21 });
      this.sock = sock;
      const fail = (e) => reject(e);
      sock.setTimeout(this.timeout, () => sock.destroy(new FtpError('The switcher did not answer on the FTP port (' + (Number(port) || 21) + ').', 'ETIMEDOUT')));
      sock.once('error', fail);
      sock.once('connect', () => {
        sock.removeListener('error', fail);
        sock.on('error', (e) => this._fail(e));
        sock.on('close', () => this._fail(new FtpError('The FTP connection closed.', 'ECLOSED')));
        resolve();
      });
      sock.setEncoding('utf8');
      sock.on('data', (d) => this._onData(d));
    });
    const hello = await this._reply();
    if (hello.code !== 220) throw new FtpError('Unexpected FTP greeting: ' + hello.text, hello.code);
    let r = await this.cmd('USER ' + (user || 'anonymous'));
    if (r.code === 331 || r.code === 332) r = await this.cmd('PASS ' + (pass || ''));
    if (r.code !== 230 && r.code !== 202) throw new FtpError('The switcher refused the FTP login (' + r.code + ').', r.code);
    const feat = await this.cmd('FEAT').catch(() => null);
    if (feat && feat.code === 211) feat.text.split('\n').slice(1).forEach((l) => this.features.add(l.trim().split(' ')[0].toUpperCase()));
    if (this.features.has('UTF8')) await this.cmd('OPTS UTF8 ON').catch(() => null);
    r = await this.cmd('TYPE I');
    if (r.code !== 200) throw new FtpError('The switcher would not switch to binary mode.', r.code);
  }

  _onData(d) {
    this.buf += d;
    let i;
    while ((i = this.buf.indexOf('\n')) >= 0) {
      const line = this.buf.slice(0, i).replace(/\r$/, '');
      this.buf = this.buf.slice(i + 1);
      this.lines.push(line);
      // A reply ends with "NNN text" (a multi-line reply starts with "NNN-")
      const first = this.lines[0];
      const code = /^(\d{3})[ -]/.exec(first);
      if (!code) {
        this.lines = [];
        continue;
      }
      if (new RegExp('^' + code[1] + ' ').test(line) || (this.lines.length === 1 && first[3] === ' ')) {
        const reply = { code: Number(code[1]), text: this.lines.join('\n') };
        this.lines = [];
        const w = this.waiters.shift();
        if (w) w.resolve(reply);
        else this.emit('unsolicited', reply);
      }
    }
  }

  _fail(e) {
    this.closed = true;
    const ws = this.waiters.splice(0);
    ws.forEach((w) => w.reject(e));
  }

  _reply() {
    if (this.closed) return Promise.reject(new FtpError('The FTP connection is closed.', 'ECLOSED'));
    return new Promise((resolve, reject) => this.waiters.push({ resolve, reject }));
  }

  /** Send one command and wait for its reply. Only read-only commands are allowed. */
  cmd(line) {
    const verb = String(line).split(' ')[0].toUpperCase();
    if (!READ_ONLY.has(verb) && !(verb === 'STOR' && this.allowUpload)) return Promise.reject(new FtpError('Blocked: GoStream Remote only reads from the switcher (' + verb + ').', 'EREADONLY'));
    if (/[\r\n]/.test(line)) return Promise.reject(new FtpError('Bad file name.', 'EBADNAME'));
    if (!this.sock || this.closed) return Promise.reject(new FtpError('Not connected.', 'ECLOSED'));
    const p = this._reply();
    this.sock.write(line + '\r\n');
    return p;
  }

  /** Open a passive data connection. Uses the control connection's address (the switcher may report a wrong one). */
  async _data() {
    let port = 0;
    let r = await this.cmd('EPSV').catch(() => ({ code: 500 }));
    if (r.code === 229) {
      const m = /\(\|\|\|(\d+)\|\)/.exec(r.text);
      if (m) port = Number(m[1]);
    }
    if (!port) {
      r = await this.cmd('PASV');
      const m = /(\d+),(\d+),(\d+),(\d+),(\d+),(\d+)/.exec(r.text);
      if (r.code !== 227 || !m) throw new FtpError('The switcher did not open a data connection (' + r.code + ').', r.code);
      port = Number(m[5]) * 256 + Number(m[6]);
    }
    const host = this.sock.remoteAddress || this.host;
    return new Promise((resolve, reject) => {
      const d = net.connect({ host, port });
      d.setTimeout(this.timeout, () => d.destroy(new FtpError('The FTP data connection stopped (timeout).', 'ETIMEDOUT')));
      d.once('connect', () => resolve(d));
      d.once('error', reject);
    });
  }

  async _readAll(command) {
    const d = await this._data();
    const chunks = [];
    const done = new Promise((resolve, reject) => {
      d.on('data', (c) => chunks.push(c));
      d.on('end', resolve);
      d.on('error', reject);
    });
    const r = await this.cmd(command);
    if (r.code === 226 || r.code === 250) {
      // some servers answer an empty listing with "226" straight away
      d.destroy();
      return '';
    }
    if (r.code !== 150 && r.code !== 125) {
      d.destroy();
      throw new FtpError(r.text.replace(/^\d{3}[ -]/, ''), r.code);
    }
    await done;
    const fin = await this._reply();
    if (fin.code !== 226 && fin.code !== 250) throw new FtpError(fin.text, fin.code);
    return Buffer.concat(chunks).toString('utf8');
  }

  /** List a folder: [{ name, type: 'file'|'dir'|'link'|'unknown', size, mtime (ms or null) }]
   *  'link' = a shortcut (often how small switchers show their SD card); 'unknown' = only the name was given.
   *  Tries, in turn: MLSD, LIST <folder>, then going into the folder and LIST there (servers that can't take
   *  folder names with spaces), then NLST (names only). What was tried is kept in .trace for the Details box. */
  async list(dir) {
    const p = dir || '/';
    const note = (cmd, info) => {
      this.trace = this.trace || [];
      this.trace.push({ dir: p, cmd, ...info });
      if (this.trace.length > 120) this.trace.shift();
    };
    if (this.features.has('MLSD')) {
      try {
        const text = await this._readAll('MLSD ' + p);
        const out = parseMlsd(text);
        note('MLSD', { n: out.length, sample: out.length ? '' : sampleOf(text) });
        if (out.length || !text.trim()) return out;
      } catch (e) {
        if (e.code === 'ECLOSED' || e.code === 'ETIMEDOUT') throw e;
        note('MLSD', { error: e.message, code: e.code });
      }
    }
    let text = '';
    let err = null;
    try {
      text = await this._readAll('LIST ' + p);
      const out = parseList(text);
      note('LIST', { n: out.length, sample: out.length ? '' : sampleOf(text) });
      if (out.length) return out;
    } catch (e) {
      if (e.code === 'ECLOSED' || e.code === 'ETIMEDOUT') throw e;
      err = e;
      note('LIST', { error: e.message, code: e.code });
    }
    if (p !== '/' || err) {
      // go into the folder and list it from there
      try {
        const cw = await this.cmd('CWD ' + p);
        if (cw.code >= 200 && cw.code < 300) {
          try {
            const t2 = await this._readAll('LIST');
            const out = parseList(t2);
            note('CWD+LIST', { n: out.length, sample: out.length ? '' : sampleOf(t2) });
            if (out.length) return out;
            if (t2.trim()) text = t2;
            const t3 = await this._readAll('NLST');
            const names = t3.split(/\r?\n/).map((x) => x.trim().split('/').pop()).filter((x) => x && x !== '.' && x !== '..');
            note('CWD+NLST', { n: names.length, sample: names.length ? '' : sampleOf(t3) });
            if (names.length) return names.map((name) => ({ name, type: 'unknown', size: null, mtime: null }));
          } finally {
            await this.cmd('CWD /').catch(() => {});
          }
        } else note('CWD', { error: cw.text, code: cw.code });
      } catch (e) {
        if (e.code === 'ECLOSED' || e.code === 'ETIMEDOUT') throw e;
        note('CWD', { error: e.message, code: e.code });
      }
    }
    if (err && !text) throw err;
    return [];
  }

  /** Is this path a folder? (CWD into it and back) */
  async isDir(path) {
    try {
      const r = await this.cmd('CWD ' + path);
      if (r.code >= 200 && r.code < 300) {
        await this.cmd('CWD /').catch(() => {});
        return true;
      }
    } catch (e) {
      if (e.code === 'ECLOSED' || e.code === 'ETIMEDOUT') throw e;
    }
    return false;
  }

  async size(file) {
    const r = await this.cmd('SIZE ' + file);
    return r.code === 213 ? Number(r.text.slice(4).trim()) : null;
  }

  async mtime(file) {
    const r = await this.cmd('MDTM ' + file).catch(() => null);
    if (!r || r.code !== 213) return null;
    return parseFtpTime(r.text.slice(4).trim());
  }

  /**
   * Download a file into a writable stream, starting at `offset` when the server allows REST.
   * Resolves { bytes, resumed, code }. Abort with `signal` (an AbortSignal).
   */
  async download(file, out, opts = {}) {
    let offset = Number(opts.offset) || 0;
    let resumed = false;
    if (offset > 0) {
      const r = await this.cmd('REST ' + offset);
      if (r.code === 350) resumed = true;
      else offset = 0;
    }
    const d = await this._data();
    let bytes = 0;
    let aborted = false;
    const onAbort = () => {
      aborted = true;
      d.destroy(new FtpError('Cancelled.', 'ECANCELLED'));
    };
    if (opts.signal) {
      if (opts.signal.aborted) onAbort();
      else opts.signal.addEventListener('abort', onAbort, { once: true });
    }
    const piped = new Promise((resolve, reject) => {
      d.on('data', (c) => {
        bytes += c.length;
        if (!out.write(c)) {
          d.pause();
          out.once('drain', () => d.resume());
        }
        if (opts.onData) opts.onData(bytes);
      });
      d.on('end', resolve);
      d.on('error', (e) => reject(aborted ? new FtpError('Cancelled.', 'ECANCELLED') : e));
      d.on('close', (hadErr) => {
        if (aborted) reject(new FtpError('Cancelled.', 'ECANCELLED'));
        else if (!hadErr) resolve();
      });
    });
    const r = await this.cmd('RETR ' + file);
    if (r.code !== 150 && r.code !== 125) {
      d.destroy();
      throw new FtpError(r.text.replace(/^\d{3}[ -]/, ''), r.code);
    }
    await piped;
    if (opts.signal) opts.signal.removeEventListener('abort', onAbort);
    const fin = await this._reply();
    if (fin.code !== 226 && fin.code !== 250) throw new FtpError('The switcher reported a problem finishing the transfer: ' + fin.text, fin.code);
    return { bytes, resumed, code: fin.code };
  }

  /** Add a NEW file (Stills uploader only). Refuses if a file with that name is already there. */
  async upload(file, buf) {
    if (!this.allowUpload) throw new FtpError('Blocked: uploads are off.', 'EREADONLY');
    if ((await this.size(file).catch(() => null)) !== null) throw new FtpError('A file with that name is already on the switcher.', 'EEXIST');
    const d = await this._data();
    const r = await this.cmd('STOR ' + file);
    if (r.code !== 150 && r.code !== 125) {
      d.destroy();
      throw new FtpError(r.text.replace(/^\d{3}[ -]/, ''), r.code);
    }
    await new Promise((resolve, reject) => {
      d.on('error', reject);
      d.end(buf, resolve);
    });
    const fin = await this._reply();
    if (fin.code !== 226 && fin.code !== 250) throw new FtpError('The switcher reported a problem saving the picture: ' + fin.text, fin.code);
    const got = await this.size(file).catch(() => null);
    if (got !== null && got !== buf.length) throw new FtpError('The picture did not arrive complete (' + got + ' of ' + buf.length + ' bytes).', 'ESHORT');
    return { bytes: buf.length };
  }

  close() {
    if (!this.sock) return;
    const s = this.sock;
    this.sock = null;
    this.closed = true;
    try {
      s.write('QUIT\r\n');
    } catch (e) {}
    setTimeout(() => s.destroy(), 300).unref();
  }
}

function parseFtpTime(t) {
  const m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)/.exec(t || '');
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null;
}

function parseMlsd(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const sp = line.indexOf(' ');
    if (sp < 0) continue;
    const facts = {};
    line.slice(0, sp).split(';').forEach((f) => {
      const [k, v] = f.split('=');
      if (k) facts[k.toLowerCase()] = v || '';
    });
    const name = line.slice(sp + 1);
    const type = (facts.type || '').toLowerCase();
    if (type === 'cdir' || type === 'pdir' || name === '.' || name === '..') continue;
    const kind = type === 'dir' ? 'dir' : /link/.test(type) ? 'link' : 'file';
    out.push({ name, type: kind, size: facts.size ? Number(facts.size) : null, mtime: parseFtpTime(facts.modify) });
  }
  return out;
}

/** A few raw lines of a listing we couldn't read, for the Details box */
function sampleOf(text) {
  return String(text || '').split(/\r?\n/).filter((l) => l.trim()).slice(0, 4).join(' | ').slice(0, 300);
}

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
function parseList(text, now = new Date()) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || /^total \d+/i.test(line)) continue;
    // Unix: drwxr-xr-x 1 owner group 4096 Dec  5 12:42 name with spaces
    let m = /^([\-dlbcps])[rwxsStT\-]{9}\S*\s+\d+\s+\S+\s+\S+\s+(\d+)\s+([A-Za-z]{3})\s+(\d{1,2})\s+(\d{1,2}:\d{2}|\d{4})\s(.+)$/.exec(line);
    if (!m) m = /^([\-dlbcps])[rwxsStT\-]{9}\S*\s+\d+\s+\S+\s+(\d+)\s+([A-Za-z]{3})\s+(\d{1,2})\s+(\d{1,2}:\d{2}|\d{4})\s(.+)$/.exec(line);
    if (m) {
      let name = m[6];
      if (m[1] === 'l') name = name.split(' -> ')[0];
      if (name === '.' || name === '..') continue;
      const mon = MONTHS[m[3].toLowerCase()];
      let mtime = null;
      if (mon !== undefined) {
        if (m[5].includes(':')) {
          const [h, mi] = m[5].split(':').map(Number);
          let y = now.getUTCFullYear();
          const t = Date.UTC(y, mon, +m[4], h, mi);
          mtime = t > now.getTime() + 86400000 ? Date.UTC(y - 1, mon, +m[4], h, mi) : t;
        } else mtime = Date.UTC(+m[5], mon, +m[4]);
      }
      out.push({ name, type: m[1] === 'd' ? 'dir' : m[1] === 'l' ? 'link' : 'file', size: Number(m[2]), mtime });
      continue;
    }
    // DOS: 12-05-26  12:42PM       <DIR>          name
    m = /^(\d\d)-(\d\d)-(\d\d,?\d*)\s+(\d\d):(\d\d)(AM|PM)?\s+(<DIR>|\d+)\s+(.+)$/i.exec(line);
    if (m) {
      let y = Number(m[3]);
      if (y < 100) y += y < 70 ? 2000 : 1900;
      let h = Number(m[4]) % 12;
      if ((m[6] || '').toUpperCase() === 'PM') h += 12;
      if (!m[6]) h = Number(m[4]);
      const dir = m[7].toUpperCase() === '<DIR>';
      out.push({ name: m[8], type: dir ? 'dir' : 'file', size: dir ? null : Number(m[7]), mtime: Date.UTC(y, +m[1] - 1, +m[2], h, +m[5]) });
    }
  }
  return out;
}

module.exports = { FtpClient, FtpError, parseList, parseMlsd, parseFtpTime, READ_ONLY };
