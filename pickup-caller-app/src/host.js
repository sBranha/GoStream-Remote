'use strict';
/*
 * The one program that runs the show. It serves three pages on the church's own network:
 *   /         type a code and press Call (needs the staff PIN)
 *   /display  the iPad or any screen (paired once with a 6-digit code)
 * and it drives ProPresenter. Codes live in memory only and are gone when they clear.
 */
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { hashPin, pinIs } = require('./settings');
const { createPro, listMessages, why, okHost, okPort } = require('./propresenter');
const UI = path.join(__dirname, '..', 'ui');
const sha = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
const rnd = (n = 32) => crypto.randomBytes(n).toString('hex');
const bad = (m, code = 400) => Object.assign(new Error(m), { say: true, code });
const okPin = (p) => /^\d{4,8}$/.test(String(p || ''));
const FILES = { '/': 'caller.html', '/display': 'display.html', '/style.css': 'style.css', '/caller.js': 'caller.js', '/display.js': 'display.js', '/icon.png': 'icon.png', '/mark.svg': 'mark.svg', '/qr.js': 'qr.js', '/call.webmanifest': 'call.webmanifest', '/display.webmanifest': 'display.webmanifest' };
const TYPE = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };

function createHost({ store, version = '', onSettings = () => {}, onScreen = () => {}, onUpdate = async () => {}, now = Date.now, ppRetry }) {
  const localKey = rnd(), admins = new Map(), wrong = new Map(), feeds = new Set();
  let calls = [], free = false, update = null, nextId = 1, pair = null, server = null, tick = null, port = 0, testing = 0;
  const S = () => store.get();
  const pro = createPro({ getConfig: () => S().pp, onChange: () => tell(), ...(ppRetry ? { retry: ppRetry } : {}) });

  // ---------- calls ----------
  // ProPresenter has its own, usually shorter, time. A code comes off there first and stays on the iPad.
  const onPro = () => { const s = S().pp.after; return calls.filter((c) => !s || now() - c.at < s * 1000); };
  const text = () => { const l = onPro().map((c) => c.code); return S().pp.together ? l.slice(-4).join('   ') : l[l.length - 1] || ''; };
  let shown = '';
  function changed(again) { testing = 0; shown = text(); pro.show(shown, again); tell(); }
  function call(raw) {
    const code = String(raw == null ? '' : raw).trim().toUpperCase();
    if (!/^[A-Z0-9]+$/.test(code)) throw bad('Use letters and numbers only.');
    if (code.length > S().maxLen) throw bad('That code is too long. The most is ' + S().maxLen + '.');
    const old = calls.find((c) => c.code === code);
    if (old) return repeat(old.id);
    if (calls.length >= 20) throw bad('That’s a lot at once. Clear some first.');
    calls.push({ id: nextId++, code, seq: 1, at: now() }); changed();
  }
  function repeat(id) {
    const c = calls.find((x) => x.id === +id); if (!c) throw bad('That code already cleared. Call it again.');
    c.seq++; c.at = now(); if (!S().pp.together) calls = [...calls.filter((x) => x !== c), c]; changed(true);
  }
  function clear(id) { calls = id === 'all' ? [] : calls.filter((x) => x.id !== +id); changed(); }
  function expire() { const s = S().clearAfter; if (!s) return fade(); const keep = calls.filter((c) => now() - c.at < s * 1000); if (keep.length !== calls.length) { calls = keep; changed(); } else fade(); }
  function fade() { if (!testing && text() !== shown) { shown = text(); pro.show(shown); } }

  // ---------- who is who ----------
  const device = (key, kind) => { const h = sha(key || ''); return S().devices.find((d) => d.hash === h && (!kind || d.kind === kind)); };
  const isStaff = (key) => !!key && (key === localKey || !!device(key, 'caller'));
  function isAdmin(t, quiet) { const e = admins.get(t); if (!e || e < now()) { admins.delete(t); return false; } if (!quiet) admins.set(t, now() + 15 * 60e3); return true; }
  const addDevice = (kind, name) => { const key = rnd(); store.save({ devices: [...S().devices, { id: rnd(6), kind, name: String(name || '').replace(/[^\w .'-]/g, '').slice(0, 40) || (kind === 'display' ? 'Display' : 'Computer'), hash: sha(key), added: now() }].slice(-60) }); return key; };
  // five wrong tries from one place, or forty from everywhere, and it waits a minute
  function guard(ip) { for (const k of [ip, '*']) { const w = wrong.get(k); if (w && w.until > now()) throw bad('Too many wrong tries. Wait a minute.', 429); } }
  function miss(ip) { for (const [k, max] of [[ip, 5], ['*', 40]]) { const w = wrong.get(k) || { n: 0, until: 0, at: now() }; if (now() - w.at > 10 * 60e3) w.n = 0; w.n++; w.at = now(); if (w.n >= max) { w.until = now() + 60e3; w.n = 0; } wrong.set(k, w); } if (wrong.size > 500) wrong.delete(wrong.keys().next().value); }

  // ---------- what each page is told ----------
  const online = () => [...feeds].filter((f) => f.kind === 'display').length;
  const look = () => ({ chime: S().chime, volume: S().volume, flash: S().flash, speak: S().speak, phrase: S().phrase });
  const forCaller = () => ({ calls: [...calls].reverse().map(({ id, code, at }) => ({ id, code, ago: Math.round((now() - at) / 1000) })), clearAfter: S().clearAfter, maxLen: S().maxLen, displays: online(), paired: S().devices.filter((d) => d.kind === 'display').length, pp: { on: S().pp.on, state: pro.get().state, error: pro.get().error }, version });
  const locked = () => !!S().lock && !!S().adminPin && !free;
  const screen = (what) => { onScreen(what || (locked() ? 'lock' : 'unlock')); tell(); };
  const forDisplay = () => ({ calls: calls.map(({ id, code, seq }) => ({ id, code, seq })), look: look(), test: testing, version });
  const push = (f) => { try { f.res.write('data: ' + JSON.stringify(f.kind === 'display' ? forDisplay() : { ...forCaller(), ...(f.local ? { locked: locked(), update: !!update } : {}) }) + '\n\n'); } catch (e) {} };
  let queued = false;
  function tell() { if (queued) return; queued = true; setImmediate(() => { queued = false; feeds.forEach(push); }); }
  const addresses = () => Object.values(os.networkInterfaces()).flat().filter((a) => a && a.family === 'IPv4' && !a.internal).map((a) => a.address + ':' + port);
  const adminView = () => ({ settings: { pp: S().pp, clearAfter: S().clearAfter, maxLen: S().maxLen, ...look(), startup: S().startup, lock: S().lock }, addresses: addresses(), pro: pro.get(), pair: pair && pair.until > now() ? { code: pair.code, left: Math.round((pair.until - now()) / 1000) } : null, update, devices: S().devices.map(({ id, kind, name, added, hash }) => ({ id, kind, name, added, online: [...feeds].some((f) => f.hash === hash) })) });

  // ---------- the buttons ----------
  const OPS = {
    hello: ({ key }) => ({ ready: !!S().staffPin, local: key === localKey, staff: isStaff(key), version }),
    setup: ({ key, staffPin, adminPin }) => {
      if (key !== localKey) throw bad('Do this on the computer Pickup Caller is installed on.', 403);
      if (S().staffPin) throw bad('It’s already set up.');
      if (!okPin(staffPin) || !okPin(adminPin)) throw bad('Each PIN needs 4 to 8 numbers.');
      if (staffPin === adminPin) throw bad('Make the two PINs different.');
      store.save({ staffPin: hashPin(staffPin), adminPin: hashPin(adminPin) }); return {};
    },
    signin: ({ pin, name, ip }) => { if (!S().staffPin) throw bad('Finish setting up on the church computer first.'); guard(ip); if (!pinIs(S().staffPin, pin)) { miss(ip); throw bad('That’s not the PIN.', 401); } wrong.delete(ip); return { key: addDevice('caller', name) }; },
    pair: ({ code, name, ip }) => { guard(ip); if (!pair || pair.until < now() || String(code).replace(/\D/g, '') !== pair.code) { miss(ip); throw bad('That code isn’t right, or it ran out. Get a new one in Settings.', 401); } pair = null; wrong.delete(ip); return { key: addDevice('display', name) }; },
    unlock: ({ pin, ip }) => { guard(ip); if (!S().adminPin || !pinIs(S().adminPin, pin)) { miss(ip); throw bad('That’s not the Admin PIN.', 401); } wrong.delete(ip); const t = rnd(); admins.set(t, now() + 15 * 60e3); return { admin: t }; },
  };
  const STAFF = { call: (b) => (call(b.code), {}), repeat: (b) => (repeat(b.id), {}), clear: (b) => (clear(b.id), {}), relock: (b) => { if (b.key === localKey && free) { free = false; screen(); } return {}; } };
  const num = (v, l) => (v !== undefined && v !== '' && l.includes(+v) ? +v : l[0]);
  const ADMIN = {
    lock: (b) => (admins.delete(b.admin), {}),
    view: () => adminView(),
    // these two only work on the computer Pickup Caller is installed on
    free: (b) => { if (b.key !== localKey) throw bad('Do this on the computer Pickup Caller is installed on.'); free = true; screen('free'); return {}; },
    update: async (b) => { if (b.key !== localKey) throw bad('Do this on the computer Pickup Caller is installed on.'); if (calls.length) throw bad('Somebody is being called right now. Try again when it clears.'); await onUpdate(); return {}; },
    shut: (b) => { if (b.key !== localKey) throw bad('Do this on the computer Pickup Caller is installed on.'); setTimeout(() => onScreen('shut'), 150); return {}; },
    save: ({ settings: n = {} }) => {
      const p = n.pp || {}, pp = { on: !!p.on, host: String(p.host || '').trim().replace(/^https?:\/\//i, '').replace(/[/:].*$/, ''), port: +p.port || 0, messageId: String(p.messageId || '').slice(0, 80), messageName: String(p.messageName || '').slice(0, 120), token: String(p.token || '').slice(0, 120), together: p.together !== false, after: num(p.after, [10, 0, 5, 15, 20, 30, 45, 60]) };
      if (pp.on && (!okHost(pp.host) || !okPort(pp.port))) throw bad('Type the ProPresenter computer’s address and port.');
      if (pp.on && (!pp.messageId || !pp.token)) throw bad('Press Find messages, then pick the message and the spot for the code.');
      const phrase = String(n.phrase || '').trim().slice(0, 120); if (n.speak && !phrase.includes('{number}')) throw bad('Leave {number} in the words to say. That’s where the code goes.');
      store.save({ pp, clearAfter: num(n.clearAfter, [30, 0, 10, 15, 20, 45, 60, 90, 120]), maxLen: Math.min(12, Math.max(1, +n.maxLen || 6)), chime: ['bright', 'double', 'bell', 'soft', 'none'].includes(n.chime) ? n.chime : 'bright', volume: Math.min(100, Math.max(10, +n.volume || 80)), flash: !!n.flash, speak: !!n.speak, phrase: phrase || S().phrase, startup: !!n.startup, lock: !!n.lock });
      onSettings(S()); screen(); shown = text(); pro.show(shown, !!shown); pro.check(); tell(); return adminView();
    },
    messages: async ({ host, port: p }) => { try { return { messages: await listMessages({ host: String(host || '').trim(), port: +p }) }; } catch (e) { throw bad(why(e)); } },
    test: () => { if (calls.length) throw bad('Somebody is being called right now. Try again when it clears.'); testing = now(); pro.show('1234', true); tell(); setTimeout(() => { if (testing && !calls.length) { testing = 0; pro.show(''); tell(); } }, 6000).unref(); return {}; },
    newpair: () => { pair = { code: String(crypto.randomInt(1e6)).padStart(6, '0'), until: now() + 10 * 60e3 }; return adminView(); },
    remove: ({ id }) => { const d = S().devices.find((x) => x.id === id); store.save({ devices: S().devices.filter((x) => x.id !== id) }); if (d) for (const f of [...feeds]) if (f.hash === d.hash) { f.res.end(); feeds.delete(f); } tell(); return adminView(); },
    pins: ({ staffPin, adminPin }) => {
      if (staffPin && !okPin(staffPin)) throw bad('The staff PIN needs 4 to 8 numbers.'); if (adminPin && !okPin(adminPin)) throw bad('The Admin PIN needs 4 to 8 numbers.');
      if (staffPin && adminPin ? staffPin === adminPin : staffPin ? pinIs(S().adminPin, staffPin) : adminPin && pinIs(S().staffPin, adminPin)) throw bad('Make the two PINs different.');
      const n = {}; if (staffPin) { n.staffPin = hashPin(staffPin); n.devices = S().devices.filter((d) => d.kind !== 'caller'); for (const f of [...feeds]) if (f.kind === 'caller' && !f.local) { f.res.end(); feeds.delete(f); } } if (adminPin) n.adminPin = hashPin(adminPin); store.save(n); return adminView();
    },
  };

  // ---------- the server ----------
  const okName = (h) => { const n = String(h || '').replace(/:\d+$/, '').toLowerCase(); return n === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(n) || /^[a-z0-9-]+(\.local|\.lan)?$/.test(n); };   // stops a website from reaching in under its own name
  const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'" }); res.end(body); };
  async function handle(req, res) {
    if (!okName(req.headers.host)) return send(res, 403, 'no', 'text/plain');
    const u = new URL(req.url, 'http://x'), ip = req.socket.remoteAddress || '';
    if (req.method === 'GET' && FILES[u.pathname]) { const f = path.join(UI, FILES[u.pathname]); return send(res, 200, fs.readFileSync(f), TYPE[path.extname(f)]); }
    if (req.method === 'GET' && u.pathname === '/events') {
      const key = u.searchParams.get('key') || '', kind = u.searchParams.get('as') === 'display' ? 'display' : 'caller';
      if (kind === 'display' ? !device(key, 'display') : !isStaff(key)) return send(res, 401, '{}');
      if (feeds.size > 80) return send(res, 503, '{}');
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      const f = { res, kind, hash: sha(key), local: key === localKey }; feeds.add(f); push(f); tell();
      req.on('close', () => { feeds.delete(f); tell(); }); return;
    }
    if (req.method === 'POST' && u.pathname === '/api') {
      if (req.headers['x-pickup'] !== '1') return send(res, 403, '{}');
      let raw = ''; for await (const c of req) { raw += c; if (raw.length > 20000) return req.destroy(); }
      try {
        let b; try { b = JSON.parse(raw); } catch (e) { throw bad('Try again.'); }
        if (!b || typeof b !== 'object') throw bad('Try again.');
        b.ip = ip; const op = String(b.op); let r; const has = (o) => Object.prototype.hasOwnProperty.call(o, op);
        if (has(OPS)) r = OPS[op](b);
        else if (has(STAFF)) { if (!isStaff(b.key)) throw bad('Sign in again.', 401); r = STAFF[op](b); }
        else if (has(ADMIN)) { if (!isAdmin(b.admin, op === 'view' && b.quiet)) throw bad('Settings locked itself. Type the Admin PIN again.', 403); r = await ADMIN[op](b); }
        else throw bad('Try again.', 404);
        return send(res, 200, JSON.stringify({ ok: true, ...r }));
      } catch (e) { return send(res, e.say ? e.code : 500, JSON.stringify({ ok: false, error: e.say ? e.message : 'Something went wrong. Try again.' })); }
    }
    send(res, 404, 'Not here', 'text/plain');
  }
  return {
    localKey, S, pro, locked, setUpdate(v) { update = v || null; tell(); }, calls: () => calls, expire,
    listen(p = S().port, addr) { return new Promise((ok, no) => { server = http.createServer((q, r) => handle(q, r).catch(() => { try { r.destroy(); } catch (e) {} })); server.on('error', no); server.listen(p, addr, () => { port = server.address().port; let n = 0; tick = setInterval(() => { expire(); if (++n % 15 === 0) feeds.forEach((f) => { try { f.res.write(': \n\n'); } catch (e) {} }); if (n % 20 === 0) pro.check(); }, 1000); pro.check(); ok(port); }); }); },
    /** Before the program closes: take whatever is up back down */
    async close() { clearInterval(tick); if (calls.length || testing) { calls = []; testing = 0; pro.show(''); for (let i = 0; i < 20 && pro.get().showing; i++) await new Promise((r) => setTimeout(r, 100)); } pro.stop(); feeds.forEach((f) => f.res.end()); await new Promise((r) => { if (!server || !server.listening) return r(); server.close(r); server.closeAllConnections(); }); },
  };
}
module.exports = { createHost };
