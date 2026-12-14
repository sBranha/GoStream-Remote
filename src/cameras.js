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
      s.on('data', () => {}); // camera replies (ACK/completion) are not needed
      s.on('close', () => tcp.get(key) === s && tcp.delete(key));
      tcp.set(key, s);
    }
    s.write(buf);
    return null;
  }
  if (!udp) {
    udp = dgram.createSocket('udp4');
    udp.on('error', () => {});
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
  return new Promise((resolve) => {
    let p = String(pathAndQuery || '/snapshot.jpg');
    if (!p.startsWith('/')) p = '/' + p;
    let port = 80;
    const m = /^(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?$/.exec(String(ip));
    if (!m || !isLocalIp(m[1])) return resolve({ ok: false, error: 'not a local address' });
    if (m[2]) port = Number(m[2]);
    if (!/^\/[A-Za-z0-9_.\-/]*(\?[A-Za-z0-9_&=.\-%]*)?$/.test(p) || p.includes('..') || p.length > 200) return resolve({ ok: false, error: 'not allowed' });
    const headers = {};
    if (user) headers.Authorization = 'Basic ' + Buffer.from(String(user) + ':' + String(pass || '')).toString('base64');
    const req = http.get({ host: m[1], port, path: p, timeout: 3000, headers }, (res) => {
      const type = String(res.headers['content-type'] || '');
      if (res.statusCode !== 200) {
        res.resume();
        return resolve({ ok: false, error: res.statusCode === 401 ? 'the camera wants a user name and password' : 'the camera answered ' + res.statusCode });
      }
      const parts = [];
      let n = 0;
      res.on('data', (d) => {
        n += d.length;
        if (n > 8 * 1024 * 1024) req.destroy(new Error('picture too big'));
        else parts.push(d);
      });
      res.on('end', () => {
        const buf = Buffer.concat(parts);
        if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return resolve({ ok: false, error: 'the camera did not send a JPEG picture' + (type ? ' (' + type.slice(0, 40) + ')' : '') });
        resolve({ ok: true, buf });
      });
      res.on('error', (e) => resolve({ ok: false, error: e.message }));
    });
    req.on('timeout', () => req.destroy(new Error('the camera did not answer')));
    req.on('error', (e) => resolve({ ok: false, error: e.message }));
  });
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

module.exports = { sendVisca, cameraHttp, cameraSnapshot, isLocalIp, closeAll };
