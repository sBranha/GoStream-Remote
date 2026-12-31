'use strict';
/*
 * What the iPads and phones talk to. It can only do the handful of things a singer needs.
 * Nothing about the board, its address, or the admin side is reachable from here.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// The Home Screen icon and name for phones. No start_url on purpose: iPhones then keep the address they were on, code and all.
const ui = (f) => fs.readFileSync(path.join(__dirname, '..', 'ui', f));
const STATIC = {
  '/icon-192.png': [ui('icon-192.png'), 'image/png'],
  '/icon-512.png': [ui('icon-512.png'), 'image/png'],
  '/awake.mp4': [ui('awake.mp4'), 'video/mp4'],
  '/awake.webm': [ui('awake.webm'), 'video/webm'],
  '/manifest.json': [JSON.stringify({ name: 'X32 Ears', short_name: 'X32 Ears', display: 'fullscreen', background_color: '#0F1216', theme_color: '#0F1216', icons: [192, 512].map((s) => ({ src: `/icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose: 'any maskable' })) }), 'application/manifest+json'],
};
STATIC['/favicon.ico'] = STATIC['/icon-192.png'];
const HEAD = { 'X-Mix': require('../package.json').version, 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' };

function createServer({ room, rack, page, getCode, devices, saveDevices, booth, getLogo, getFront, getName, getSecure, pins }) {
  const tries = new Map();
  const streams = new Map();
  const hash = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
  const num = (x) => (Number.isFinite(+x) ? +x : 0);
  const up = () => {
    if (!rack.online) throw new Error('I can’t reach the board right now. Tell the sound booth.');
  };
  const named = () => (getSecure ? getSecure().name : '');
  const calls = {
    // where the secure copy of this page is, once phones can really get to it
    secure: () => (getSecure ? getSecure().url() : ''),
    lobby: () => ({ names: room.names(), packs: room.packList(), mics: room.mics(), offline: !rack.online }),
    ping: (d) => void room.here(d),
    away: (d) => void room.away(d),
    view(d) {
      room.here(d);
      return room.view(d);
    },
    async claim(d, name, bus, mic, over) {
      up();
      if (!room.board.bus[num(bus)]) throw new Error('That pack isn’t on the board.');
      // their own PIN first, so nobody lands in somebody else's mix
      const pin = pins.need(d, String(name || ''));
      if (pin) throw Object.assign(new Error(pin === 'new' ? 'Make a PIN first.' : 'Type your PIN first.'), { pin });
      const who = room.taken(name, num(bus));
      if (who && over !== true) throw Object.assign(new Error(`${who} has that pack.`), { taken: true });
      await rack.refresh(num(bus));
      const v = room.claim(d, String(name || ''), num(bus), num(mic), over === true);
      pins.done(d);
      room.follow(sleep).catch(() => {}); // the others hear this singer where they like them
      return v;
    },
    pin: (d, name, code, remember, making) => void pins.enter(d, String(name || ''), String(code || ''), remember === true, making === true),
    newpin(d, code) {
      pins.change(d, room.need(d).who, String(code || ''));
      return room.view(d);
    },
    add: (d, name) => room.add(d, String(name || '')),
    rename(d, name) {
      room.rename(room.need(d).who, String(name || ''));
      return room.view(d);
    },
    lock(d, on) {
      room.lock(d, on === true);
      return room.view(d);
    },
    grip(d, on) {
      room.grip(d, on === true);
      return room.view(d);
    },
    set(d, id, lvl) {
      up();
      room.set(d, String(id), lvl);
      return room.view(d);
    },
    mute(d, id, off) {
      up();
      room.mute(d, String(id), off === true);
      return room.view(d);
    },
    color(d, id, col) {
      room.color(d, String(id), col);
      return room.view(d);
    },
    help(d, on) {
      room.help(d, on === true);
      return room.view(d);
    },
    save(d) {
      up();
      return room.save(d);
    },
    load(d, kind) {
      up();
      return room.load(d, sleep, kind ? String(kind) : '');
    },
    starter(d) {
      if (!booth || !booth.has(d)) throw new Error('Only the sound booth can do that.');
      return room.setStarter(d);
    },
    zero(d) {
      up();
      return room.zero(d);
    },
    reset(d) {
      up();
      return room.reset(d, sleep);
    },
    back(d) {
      up();
      return room.back(d, sleep);
    },
    leave(d, finished) {
      pins.done(d);
      return finished === true ? room.release(d) : room.leave(d);
    },
  };
  const label = () => (getName && getName()) || 'X32 Ears';
  const handler = async (q, r) => {
    const send = (code, body, type) => {
      r.writeHead(code, { ...HEAD, 'Content-Type': type || 'application/json; charset=utf-8' });
      r.end(type ? body : JSON.stringify(body === undefined ? null : body));
    };
    try {
      // Only plain addresses, so another website can't sneak in through a made-up name.
      if (!/^(\d{1,3}(\.\d{1,3}){3}|localhost)(:\d+)?$/.test(q.headers.host || '') && !(named() && (q.headers.host || '').toLowerCase().split(':')[0] === named())) return send(403, { error: 'Not here.' });
      const url = q.url.split('?')[0];
      if (q.method === 'GET' && url === '/') {
        r.setHeader('Content-Security-Policy', `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; connect-src 'self'${named() ? ' https://' + named() + ' https://' + named() + ':8743' : ''}; img-src data: 'self'; media-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`);
        return send(200, page.replace('app-title" content="X32 Ears"', () => 'app-title" content="' + label().replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';') + '"').replace('window.FRONT=null', () => 'window.FRONT=' + JSON.stringify((getFront && getFront()) || null).replace(/</g, '\\u003c')), 'text/html; charset=utf-8');
      }
      // Android wants to be told where the app opens. An iPhone keeps the address it was added from, code and all.
      if (q.method === 'GET' && url === '/manifest.json') return send(200, JSON.stringify({ ...JSON.parse(STATIC[url][0]), name: label(), short_name: label(), ...(/Android/.test(q.headers['user-agent'] || '') ? { id: '/', start_url: '/', scope: '/' } : {}) }), STATIC[url][1]);
      if (q.method === 'GET' && url === '/logo.png') {
        const l = getLogo && getLogo();
        return l ? send(200, l, 'image/png') : send(404, { error: 'Not found.' });
      }
      if (q.method === 'GET' && Object.hasOwn(STATIC, url)) {
        const [body, type] = STATIC[url];
        const m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || ''); // iPhones only play video that comes in pieces
        if (!m) return r.setHeader('Accept-Ranges', 'bytes'), send(200, body, type);
        const from = +m[1];
        const to = Math.min(m[2] ? +m[2] : Infinity, body.length - 1);
        if (from > to) return send(416, '', type);
        r.setHeader('Content-Range', `bytes ${from}-${to}/${body.length}`);
        return send(206, body.slice(from, to + 1), type);
      }
      if (q.method !== 'POST' || !/^\/api\/[a-z]+$/.test(url) || !/^application\/json/.test(q.headers['content-type'] || '')) return send(404, { error: 'Not found.' });
      let raw = '';
      for await (const c of q) {
        raw += c;
        if (raw.length > 2000) return send(413, { error: 'Too much.' });
      }
      const args = JSON.parse(raw || '[]');
      if (!Array.isArray(args)) return send(400, { error: 'Bad request.' });
      const f = url.slice(5);
      if (f === 'join') {
        const ip = q.socket.remoteAddress;
        const t = (tries.get(ip) || []).filter((x) => Date.now() - x < 60000);
        if (t.length >= 6) return send(429, { error: 'Too many tries. Wait a minute.' });
        if (String(args[0]) !== getCode()) {
          tries.set(ip, [...t, Date.now()]);
          return send(403, { error: 'That’s not the code. Ask the sound booth.' });
        }
        const tok = crypto.randomBytes(18).toString('hex');
        devices[hash(tok)] = Date.now();
        saveDevices();
        return send(200, tok);
      }
      const tok = q.headers['x-device'];
      const dev = tok && hash(tok);
      if (!dev || !(Object.prototype.hasOwnProperty.call(devices, dev) || (booth && booth.has(dev)))) return send(401, { error: 'code' });
      if (f === 'levels') {
        // a steady trickle of levels for the pack this person holds
        if ((streams.get(dev) || 0) >= 2) return send(429, { error: 'Busy.' });
        streams.set(dev, (streams.get(dev) || 0) + 1);
        r.writeHead(200, { ...HEAD, 'Content-Type': 'application/x-ndjson' });
        const t = setInterval(() => {
          const h = room.hold(dev);
          if (!h) return r.end();
          if (r.writableLength > 20000) return; // slow Wi-Fi: skip, don't pile up
          const M = rack.meters;
          r.write(JSON.stringify(M.live() ? { c: Object.fromEntries(Object.entries(M.ch).map(([k, v]) => [k, Math.round(v)])), b: Math.round(M.bus[h.bus]) } : {}) + '\n');
        }, 100);
        r.on('close', () => {
          clearInterval(t);
          streams.set(dev, streams.get(dev) - 1);
        });
        return;
      }
      if (booth && booth.has(dev) && ['claim', 'leave', 'add', 'help', 'pin', 'newpin'].includes(f)) return send(400, { error: 'Not from here.' });
      if (!Object.prototype.hasOwnProperty.call(calls, f)) return send(404, { error: 'Not found.' });
      return send(200, await calls[f](dev, ...args.slice(0, 5)));
    } catch (e) {
      return send(400, { error: e instanceof SyntaxError ? 'Bad request.' : e.message, taken: !!e.taken, pin: e.pin || '' });
    }
  };
  return Object.assign(http.createServer(handler), { handler });
}
module.exports = { createServer };
