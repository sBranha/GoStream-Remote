'use strict';
/*
 * PTZ camera control straight from the booth computer, so it works with any GoStream model.
 *  - VISCA over IP: PTZOptics UDP 1259 / TCP 5678, Sony VISCA over IP UDP 52381
 *    (the control screen builds the bytes, including the Sony header when needed)
 *  - HTTP: PTZOptics auto-tracking on/off for older Move SE firmware (/cgi-bin/ptzctrl.cgi)
 *  - HTTP: one still picture from the camera (PTZOptics: /snapshot.jpg) for the app's own person following
 * Only addresses on the local network are allowed.
 */
const dgram = require('dgram');
const net = require('net');
const http = require('http');

function isLocalIp(ip) {
  const p = String(ip).split('.').map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  return p[0] === 10 || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168) || (p[0] === 169 && p[1] === 254);
}

let udp = null;
const tcp = new Map(); // "ip:port" -> socket

// What each camera answered lately (VISCA ACK / done / error), so "Follow a person" can show it
const replies = new Map(); // ip -> [{ t, text }]
const VERR = { 1: 'message length error', 2: 'not understood (syntax error)', 3: 'busy (command buffer full)', 4: 'cancelled', 5: 'no socket', 0x41: 'not possible right now' };
function noteReply(ip, buf) {
  let b = [...buf];
  if (b.length > 8 && b[0] === 0x01 && (b[1] === 0x11 || b[1] === 0x00)) b = b.slice(8); // VISCA over IP header
  const out = [];
  for (let i = 0; i < b.length; i++) {
    if ((b[i] & 0xf0) !== 0x90) continue;
    const k = b[i + 1] & 0xf0, e = b[i + 2];
    out.push(k === 0x40 ? 'OK (received)' : k === 0x50 ? 'done' : k === 0x60 ? 'error: ' + (VERR[e] || 'code ' + e) : 'answer ' + (b[i + 1] || 0).toString(16));
  }
  if (!out.length) return;
  const l = replies.get(ip) || [];
  for (const text of out) l.push({ t: Date.now(), text });
  while (l.length > 30) l.shift();
  replies.set(ip, l);
}
function viscaReplies(ip, since) {
  return (replies.get(String(ip)) || []).filter((r) => r.t > (Number(since) || 0));
}

function sendVisca(ip, port, proto, bytes) {
  if (!isLocalIp(ip)) return 'not a local address';
  port = Number(port);
  if (!(port > 0 && port < 65536)) return 'bad port';
  if (!Array.isArray(bytes) || !bytes.length || bytes.length > 64 || bytes.some((b) => !Number.isInteger(b) || b < 0 || b > 255)) return 'bad bytes';
  const buf = Buffer.from(bytes);
  if (proto === 'tcp') {
    const key = ip + ':' + port;
    let s = tcp.get(key);
    if (!s || s.destroyed) {
      s = net.connect({ host: ip, port });
      s.setNoDelay(true);
      s.on('error', () => {});
      s.on('data', (d) => noteReply(ip, d)); // camera replies (ACK / done / error), shown in Follow a person
      s.on('close', () => tcp.get(key) === s && tcp.delete(key));
      tcp.set(key, s);
    }
    s.write(buf);
    return null;
  }
  if (!udp) {
    udp = dgram.createSocket('udp4');
    udp.on('error', () => {});
    udp.on('message', (msg, rinfo) => noteReply(rinfo.address, msg));
  }
  udp.send(buf, port, ip, () => {});
  return null;
}

function cameraHttp(ip, path) {
  return new Promise((resolve) => {
    if (!isLocalIp(ip) || !/^\/cgi-bin\/[A-Za-z0-9_.\-/]+\?[A-Za-z0-9_&=.\-]*$/.test(String(path))) return resolve({ ok: false, error: 'not allowed' });
    const req = http.get({ host: ip, port: 80, path, timeout: 2500 }, (res) => {
      res.resume();
      resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', (e) => resolve({ ok: false, error: e.message }));
  });
}

/** One JPEG picture from a camera on the local network, e.g. http://<ip>/snapshot.jpg (PTZOptics).
 *  Optional user/password (Basic login). Resolves { ok, buf, type } or { ok: false, error }. */
function cameraSnapshot(ip, pathAndQuery, user, pass) {
  let p = String(pathAndQuery || '/snapshot.jpg');
  if (!p.startsWith('/')) p = '/' + p;
  const m = /^(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?$/.exec(String(ip));
  if (!m || !isLocalIp(m[1])) return Promise.resolve({ ok: false, error: 'not a local address' });
  const port = m[2] ? Number(m[2]) : 80;
  if (!/^\/[A-Za-z0-9_.\-/]*(\?[A-Za-z0-9_&=.\-%]*)?$/.test(p) || p.includes('..') || p.length > 200) return Promise.resolve({ ok: false, error: 'not allowed' });
  const get = (auth) =>
    new Promise((resolve) => {
      // Ask the way a web browser does: some cameras' web servers answer 400 to requests without these
      const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 GoStreamRemote',
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9', Connection: 'close', Referer: 'http://' + m[1] + (port !== 80 ? ':' + port : '') + '/' };
      if (auth) headers.Authorization = auth;
      const req = http.get({ host: m[1], port, path: p, timeout: 3000, headers }, (res) => {
        if (res.statusCode !== 200) {
          // keep the start of what the camera said: it often says why
          let body = '';
          res.setEncoding('latin1');
          res.on('data', (d) => { if (body.length < 300) body += d; });
          res.on('end', () => resolve({ status: res.statusCode, www: String(res.headers['www-authenticate'] || ''), body: body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) }));
          res.on('error', () => resolve({ status: res.statusCode, www: String(res.headers['www-authenticate'] || '') }));
          return;
        }
        const parts = [];
        let n = 0;
        res.on('data', (d) => {
          n += d.length;
          if (n > 8 * 1024 * 1024) req.destroy(new Error('picture too big'));
          else parts.push(d);
        });
        res.on('end', () => resolve({ status: 200, buf: Buffer.concat(parts), type: String(res.headers['content-type'] || '') }));
        res.on('error', (e) => resolve({ error: e.message }));
      });
      req.on('timeout', () => req.destroy(new Error('the camera did not answer')));
      req.on('error', (e) => resolve({ error: e.message }));
    });
  const basic = user ? 'Basic ' + Buffer.from(String(user) + ':' + String(pass || '')).toString('base64') : '';
  return (async () => {
    let chromeErr = '';
    if (chromeFetch) {
      const c = await chromeFetch(m[1], port, p, user, pass).catch((e) => ({ ok: false, error: e.message }));
      if (c.ok && c.buf && c.buf.length > 3 && c.buf[0] === 0xff && c.buf[1] === 0xd8) return { ok: true, buf: c.buf };
      chromeErr = c.ok ? 'the camera did not send a JPEG picture' : c.error;
    }
    let r = await get(basic);
    // Some cameras answer 400 to the simple login instead of asking for theirs: ask again without one
    if (r.status === 400 && basic) {
      const r0 = await get('');
      if (r0.status === 200 || r0.status === 401) r = r0;
    }
    // Many cameras ask for "Digest" login instead of the simple kind: answer their challenge once
    if (r.status === 401 && user && /^digest/i.test(r.www)) r = await get(digestAuth(r.www, String(user), String(pass || ''), 'GET', p));
    if (chromeErr && (r.error || r.status !== 200)) return { ok: false, error: chromeErr };
    if (r.error) return { ok: false, error: r.error };
    if (r.status === 401) return { ok: false, error: user ? 'the camera did not accept the user name and password' : 'the camera wants a user name and password' };
    if (r.status !== 200) return { ok: false, error: 'the camera answered ' + r.status + (r.body ? ' ("' + r.body + '")' : '') };
    const buf = r.buf;
    if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return { ok: false, error: 'the camera did not send a JPEG picture' + (r.type ? ' (' + r.type.slice(0, 40) + ')' : '') };
    return { ok: true, buf };
  })();
}

// The desktop app can fetch pictures with Chrome's own network code (exactly like the Chrome browser, which
// cameras accept); set with useChromeFetch(fn). fn(host, port, path, user, pass) -> { ok, buf } | { ok: false, error }
let chromeFetch = null;
function useChromeFetch(fn) {
  chromeFetch = fn;
}

// Picture addresses used by PTZOptics and similar cameras, in the order they are tried
const SNAP_PATHS = ['/snapshot.jpg', '/snapshot1.jpg', '/snapshot0.jpg', '/cgi-bin/snapshot.cgi', '/snapshot.jpg?strm=1', '/snapshot.jpg?strm=0',
  '/tmpfs/auto.jpg', '/tmpfs/snap.jpg', '/cgi-bin/snapshot.cgi?stream=1', '/jpg/image.jpg', '/image.jpg', '/cgi-bin/snapshot.cgi?chn=1'];
const snapFound = new Map(); // "ip|user" -> the address that worked

/** Like cameraSnapshot, but if the address given doesn't work, tries the other usual ones (also with the login in
 *  the address, ?user=&pwd=, which some PTZOptics cameras want) and remembers what worked for that camera.
 *  On failure, error lists what each address answered. */
const enc = (x) => encodeURIComponent(String(x)).replace(/[!'()*~]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
async function cameraSnapshotAuto(ip, wanted, user, pass) {
  const key = ip + '|' + (user || '');
  const first = [snapFound.get(key), wanted].filter(Boolean);
  const list = [...new Set([...first, ...SNAP_PATHS])];
  if (user) for (const p of ['/cgi-bin/snapshot.cgi']) list.push(p + '?loginuse=' + enc(user) + '&loginpas=' + enc(pass || ''));
  if (user) for (const p of ['/snapshot.jpg', '/snapshot1.jpg']) list.push(p + '?user=' + enc(user) + '&pwd=' + enc(pass || ''));
  const tried = [];
  for (const p of list) {
    const r = await cameraSnapshot(ip, p, user, pass);
    if (r.ok) {
      snapFound.set(key, p);
      return { ok: true, buf: r.buf, path: p };
    }
    tried.push(p.replace(/(pwd|loginpas)=[^&]*/, '$1=…') + ': ' + r.error.replace(/^the camera /, ''));
    // the camera can't be reached at all: no point trying more addresses
    if (/not a local address|ECONNREFUSED|EHOSTUNREACH|ENETUNREACH|did not answer|ETIMEDOUT|ERR_CONNECTION|ERR_ADDRESS_UNREACHABLE|ERR_TIMED_OUT|ERR_NETWORK/.test(r.error) && tried.length === 1) break;
    if (tried.length >= 16) break;
  }
  if (tried.length > 1 && tried.filter((t) => /did not accept the user name/.test(t)).length >= tried.length / 2) return { ok: false, error: 'the camera did not accept the user name and password (check them in Edit cameras)' };
  if (tried.length > 1 && tried.every((t) => /wants a user name/.test(t))) return { ok: false, error: 'the camera wants a user name and password (add them in Edit cameras)' };
  return { ok: false, error: tried.length > 1 ? 'no picture address worked. Tried ' + tried.join('; ') : tried[0] || 'no answer' };
}

/** HTTP Digest login (RFC 2617 / 7616, MD5, qop=auth) */
function digestAuth(www, user, pass, method, uri) {
  const crypto = require('crypto');
  const f = {};
  String(www).replace(/^digest\s+/i, '').replace(/(\w+)=("([^"]*)"|[^,\s]*)/g, (_, k, v, q) => (f[k.toLowerCase()] = q !== undefined ? q : v));
  const md5 = (x) => crypto.createHash('md5').update(x).digest('hex');
  const realm = f.realm || '', nonce = f.nonce || '';
  const qop = (f.qop || '').split(',').map((x) => x.trim()).includes('auth') ? 'auth' : '';
  const nc = '00000001', cnonce = crypto.randomBytes(8).toString('hex');
  const ha1 = md5(user + ':' + realm + ':' + pass), ha2 = md5(method + ':' + uri);
  const response = qop ? md5([ha1, nonce, nc, cnonce, qop, ha2].join(':')) : md5(ha1 + ':' + nonce + ':' + ha2);
  let h = 'Digest username="' + user + '", realm="' + realm + '", nonce="' + nonce + '", uri="' + uri + '", response="' + response + '"';
  if (f.opaque) h += ', opaque="' + f.opaque + '"';
  if (f.algorithm) h += ', algorithm=' + f.algorithm;
  if (qop) h += ', qop=' + qop + ', nc=' + nc + ', cnonce="' + cnonce + '"';
  return h;
}

function closeAll() {
  tcp.forEach((s) => s.destroy());
  tcp.clear();
  if (udp) {
    try {
      udp.close();
    } catch (e) {}
    udp = null;
  }
}

module.exports = { viscaReplies, sendVisca, cameraHttp, cameraSnapshot, cameraSnapshotAuto, useChromeFetch, digestAuth, isLocalIp, closeAll };
