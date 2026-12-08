'use strict';
/*
 * A tiny fake FTP server that looks like a GoStream's recording storage, for tests.
 * files: { '/UNTITLED/videos 1/CC_PGM.mp4': Buffer, ... } (folders are worked out from the paths)
 * opts.dropOnce: a path whose first download is cut off half-way (to test resuming)
 * opts.mlsd: offer MLSD (default false: LIST only, Unix style, like many embedded servers)
 * opts.duet: act like a small switcher's server: top-level folders shown as shortcuts (sdcard -> /mnt/sdcard),
 *   LIST can't take a folder name with spaces (go into the folder with CWD first), empty folders answer 226 at once
 * Every command received is kept in .log so tests can check nothing but reads were sent.
 */
const net = require('net');

function createFakeFtp(files, opts = {}) {
  const log = [];
  const dropped = new Set();
  const mtime = Date.UTC(2026, 11, 5, 12, 42, 0);
  const dirsOf = () => {
    const dirs = new Set(['/']);
    Object.keys(files).forEach((p) => {
      const parts = p.split('/').filter(Boolean);
      for (let i = 1; i < parts.length; i++) dirs.add('/' + parts.slice(0, i).join('/'));
    });
    return dirs;
  };
  const children = (dir) => {
    const d = dir === '/' ? '' : dir.replace(/\/+$/, '');
    const out = new Map();
    for (const p of Object.keys(files)) {
      if (!p.startsWith(d + '/')) continue;
      const rest = p.slice(d.length + 1).split('/');
      if (rest.length === 1) out.set(rest[0], { type: 'file', size: files[p].length });
      else out.set(rest[0], { type: 'dir' });
    }
    return out;
  };
  const sockets = new Set();
  const server = net.createServer((c) => {
    sockets.add(c);
    c.on('close', () => sockets.delete(c));
    c.on('error', () => {});
    let pasv = null;
    let rest = 0;
    let cwd = '/';
    const reply = (t) => c.write(t + '\r\n');
    const openPasv = () =>
      new Promise((resolve) => {
        const ds = net.createServer();
        let conn = null;
        let waiting = null;
        ds.on('connection', (s) => {
          s.on('error', () => {});
          conn = s;
          if (waiting) waiting(s);
        });
        ds.listen(0, '127.0.0.1', () => resolve({ port: ds.address().port, get: () => (conn ? Promise.resolve(conn) : new Promise((r) => (waiting = r))), close: () => ds.close() }));
      });
    reply('220 GoStream FTP ready');
    let buf = '';
    c.on('data', async (d) => {
      buf += d.toString('utf8');
      let i;
      while ((i = buf.indexOf('\r\n')) >= 0) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 2);
        const sp = line.indexOf(' ');
        const verb = (sp < 0 ? line : line.slice(0, sp)).toUpperCase();
        const arg = sp < 0 ? '' : line.slice(sp + 1);
        log.push(verb + (arg ? ' ' + arg : ''));
        switch (verb) {
          case 'USER':
            reply('331 Password please');
            break;
          case 'PASS':
            reply('230 Logged in');
            break;
          case 'FEAT':
            reply('211-Features:\r\n SIZE\r\n MDTM\r\n REST STREAM\r\n' + (opts.mlsd ? ' MLSD\r\n' : '') + '211 End');
            break;
          case 'TYPE':
          case 'OPTS':
            reply('200 OK');
            break;
          case 'EPSV':
            if (opts.noEpsv) {
              reply('500 Unknown command');
              break;
            }
            pasv = await openPasv();
            reply('229 Entering Extended Passive Mode (|||' + pasv.port + '|)');
            break;
          case 'PASV':
            pasv = await openPasv();
            reply('227 Entering Passive Mode (10,9,8,7,' + (pasv.port >> 8) + ',' + (pasv.port & 255) + ')');
            break;
          case 'REST':
            rest = Number(arg) || 0;
            reply('350 Restarting at ' + rest);
            break;
          case 'SIZE':
            if (files[arg]) reply('213 ' + files[arg].length);
            else reply('550 No such file');
            break;
          case 'MDTM':
            if (files[arg]) reply('213 20261205124200');
            else reply('550 No such file');
            break;
          case 'CWD': {
            const t = arg.startsWith('/') ? arg : (cwd === '/' ? '' : cwd) + '/' + arg;
            const n = t.replace(/\/+$/, '') || '/';
            if (dirsOf().has(n)) {
              cwd = n;
              reply('250 OK');
            } else reply('550 No such folder');
            break;
          }
          case 'LIST':
          case 'MLSD': {
            if (opts.duet && / /.test(arg)) {
              if (pasv) pasv.close();
              pasv = null;
              reply('550 No such file or directory');
              break;
            }
            const dir = arg || cwd;
            if (opts.duet && !children(dir).size && dirsOf().has(dir.replace(/\/+$/, '') || '/')) {
              if (pasv) pasv.close();
              pasv = null;
              reply('226 Nothing here');
              break;
            }
            if (!dirsOf().has(dir.replace(/\/+$/, '') || '/')) {
              if (pasv) pasv.close();
              pasv = null;
              reply('550 No such folder');
              break;
            }
            const p = pasv;
            pasv = null;
            reply('150 Here comes the listing');
            const s = await p.get();
            const lines = [];
            for (const [name, e] of children(dir)) {
              if (verb === 'MLSD') lines.push('type=' + e.type + ';size=' + (e.size || 0) + ';modify=20261205124200; ' + name);
              else if (opts.duet && e.type === 'dir' && (dir === '/' || dir === '')) lines.push('lrwxrwxrwx    1 0        0              11 Dec  5 12:42 ' + name + ' -> /mnt/' + name);
              else lines.push((e.type === 'dir' ? 'drwxr-xr-x' : '-rw-r--r--') + ' 1 root root ' + String(e.size || 4096).padStart(10) + ' Dec  5 12:42 ' + name);
            }
            s.end(lines.join('\r\n') + '\r\n', () => {
              p.close();
              reply('226 Done');
            });
            break;
          }
          case 'RETR': {
            const data = files[arg];
            const p = pasv;
            pasv = null;
            if (!data) {
              reply('550 No such file');
              if (p) p.close();
              break;
            }
            const from = rest;
            rest = 0;
            reply('150 Opening BINARY connection');
            const s = await p.get();
            if (opts.dropOnce === arg && !dropped.has(arg)) {
              dropped.add(arg);
              const half = data.subarray(from, from + Math.floor((data.length - from) / 2));
              s.write(half, () => {
                s.destroy();
                p.close();
                c.destroy(); // the whole connection drops, like a network hiccup
              });
              return;
            }
            s.end(data.subarray(from), () => {
              p.close();
              reply('226 Transfer complete');
            });
            break;
          }
          case 'STOR': {
            // used only by the Stills uploader test
            const p = pasv;
            pasv = null;
            reply('150 Ok to send data');
            const s = await p.get();
            const parts = [];
            s.on('data', (b) => parts.push(b));
            s.on('end', () => {
              files[arg] = Buffer.concat(parts);
              p.close();
              reply('226 Transfer complete');
            });
            break;
          }
          case 'QUIT':
            reply('221 Bye');
            c.end();
            break;
          default:
            reply('502 Not implemented');
        }
      }
    });
  });
  return new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () =>
      resolve({
        port: server.address().port,
        log,
        mtime,
        close: () =>
          new Promise((r) => {
            sockets.forEach((s) => s.destroy());
            server.close(() => r());
          }),
      })
    )
  );
}

/** A small but structurally valid MP4: ftyp + moov + mdat */
function fakeMp4(payload = 4096, withMoov = true) {
  const box = (type, body) => {
    const h = Buffer.alloc(8);
    h.writeUInt32BE(8 + body.length, 0);
    h.write(type, 4, 'latin1');
    return Buffer.concat([h, body]);
  };
  const ftyp = box('ftyp', Buffer.from('isom\0\0\x02\0isomiso2mp41', 'latin1'));
  const moov = box('moov', Buffer.alloc(64, 1));
  const mdat = box('mdat', Buffer.alloc(payload, 7));
  return Buffer.concat(withMoov ? [ftyp, moov, mdat] : [ftyp, mdat]);
}

module.exports = { createFakeFtp, fakeMp4 };
