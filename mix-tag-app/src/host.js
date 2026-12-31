'use strict';
/* Everything the booth computer does, without the window: the board link, saved mixes, and the page for iPads. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Room } = require('./mix');
const { Rack } = require('./rack');
const { createServer } = require('./server');
const { fakeRack } = require('./fake');
const { Cloud } = require('./cloud');
const { Secure } = require('./secure');
const { Mics } = require('./mics');
const { Listen } = require('./listen');
const { Pins } = require('./pins');

function createHost({ dir, onChange, find, siteUrl, vault, address, secureOpts }) {
  fs.mkdirSync(dir, { recursive: true });
  const file = (n) => path.join(dir, n + '.json');
  const read = (n, d) => {
    for (const f of [file(n), file(n) + '.bak'])
      try {
        return JSON.parse(fs.readFileSync(f, 'utf8'));
      } catch (e) {}
    return d;
  };
  const write = (n, o) => {
    if (fs.existsSync(file(n))) fs.copyFileSync(file(n), file(n) + '.bak');
    fs.writeFileSync(file(n) + '.tmp', JSON.stringify(o));
    fs.renameSync(file(n) + '.tmp', file(n));
  };
  const set = Object.assign({ board: null, code: String(crypto.randomInt(1000, 10000)), pin: '', port: 8740, practice: false }, read('settings', {}));
  write('settings', set);
  const devices = read('devices', {});
  let fake = null;
  const io = { write: (p, v) => rack.write(p, v), save: (p) => {
    if (set.practice) return;
    cloud.stamp();
    write('people', p);
  }, starters: (s) => {
    if (set.practice) return;
    write('starters', s);
    cloud.soon(1500);
  }, packs: (p) => !set.practice && write('packs', p) };
  const room = new Room(io, read('people', {}));
  room.starters = set.practice ? {} : read('starters', {});
  const pins = new Pins({ room, store: { read, write: (n, o) => set.practice || write(n, o) } });
  let logo = null;
  const logoFile = path.join(dir, 'logo.png');
  const useLogo = (b) => {
    logo = b;
    room.logo = b ? crypto.createHash('sha256').update(b).digest('hex').slice(0, 10) : '';
  };
  function putLogo(b, from) {
    const png = b && b.length > 60 && b.length < 400000 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    if (b && !png) {
      if (from === 'site') return;
      throw new Error('I couldn’t use that picture. Try a PNG or JPG.');
    }
    if (b) fs.writeFileSync(logoFile, b);
    set.logo = from;
    write('settings', set);
    useLogo(b);
  }
  try {
    if (set.logo && set.logo !== 'off') useLogo(fs.readFileSync(logoFile));
  } catch (e) {}
  // the opening page, in the church's own words. Comes here from Admin or from another computer, so clean it either way.
  function useFront(f, ts) {
    const lines = (Array.isArray(f && f.lines) ? f.lines : []).slice(0, 2).map((x) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, 40));
    set.front = { lines: lines[0] ? lines.filter(Boolean) : [], color: /^#[0-9a-f]{6}$/i.test((f && f.color) || '') ? f.color : '', white: !(f && f.white === false), ts: +ts || Date.now() };
    write('settings', set);
  }
  // what phones call it under the icon, so a church and a house can tell theirs apart. Stays on this computer.
  const getName = () => set.icon || 'Mix Tag';
  const getFront = () => (set.front && set.front.lines.length ? { lines: set.front.lines, color: set.front.color, white: set.front.white !== false, logo: room.logo } : null);
  // practice people stay out of it: the website only ever sees the real list
  let real = set.practice ? room.people : null;
  const cloud = new Cloud({
    store: { read, write }, onChange, url: siteUrl,
    // one picked in Admin wins over the website's
    onLogo: (b) => (set.logo === 'mine' || set.logo === 'off' ? 0 : putLogo(b, 'site')),
    front: () => set.front || null,
    onFront: (f) => useFront(f, f && f.ts),
    starters: () => Object.fromEntries(Object.entries(set.practice ? read('starters', {}) : room.starters).filter(([, s]) => s.ts > 1)),
    onStarters(s) {
      const all = { ...(set.practice ? read('starters', {}) : room.starters), ...s };
      write('starters', all);
      if (!set.practice) room.starters = all;
    },
    people: () => (set.practice ? (real = real || Object.assign(Object.create(null), read('people', {}))) : room.people),
    apply(p) {
      write('people', p);
      if (set.practice) return void (real = Object.assign(Object.create(null), p));
      const people = Object.assign(Object.create(null), p);
      for (const [b, k] of Object.entries(room.packs)) if (!people[k.who.toLowerCase()]) delete room.packs[b];
      room.people = people;
      room.keep();
    },
  });
  if (!set.practice) room.restore(read('packs', {}));
  const rack = new Rack(room, () => onChange && onChange());
  const booth = new Set();
  // practice saves stay in memory and never touch the real ones
  let pretend = {};
  const mics = new Mics({
    room, rack, board: () => (set.practice ? null : set.board),
    store: { read: (n, d) => (set.practice ? pretend[n] || d : read(n, d)), write: (n, o) => (set.practice ? (pretend[n] = JSON.parse(JSON.stringify(o))) : write(n, o)) },
  });
  let pretendJack = null;
  const jackKey = () => (set.board || {}).ip || '';
  const ear = new Listen({
    rack, room, mics,
    get: () => (set.practice ? pretendJack : (set.listen || {})[jackKey()]),
    set(j) {
      if (set.practice) return void (pretendJack = j);
      set.listen = { ...set.listen, [jackKey()]: j };
      write('settings', set);
    },
  });
  const kind = () => (set.practice ? 'wing' : (set.board || {}).kind || 'wing');
  // an X32 pack is one cable, so Mix Tag leaves left and right alone there
  const setMono = () => (room.mono = kind() === 'x32' || !!mics.pans().length);
  const join = (b) => {
    rack.shownAs = (set.shownAs || {})[b.ip] || {};
    room.labels = (set.labels || {})[b.ip] || {};
    return rack.connect(b.ip, b.port, undefined, b.kind);
  };
  setMono();
  const server = createServer({ getName, booth, pins, getLogo: () => logo, getFront, getSecure: () => secure, room, rack, page: require('./page')(), getCode: () => set.code, devices, saveDevices: () => write('devices', devices) });
  const sweeping = setInterval(() => room.sweep() && onChange && onChange(), 60000);
  sweeping.unref();
  const secure = new Secure({ store: { read, write }, vault, address: address || (() => ''), onChange, handler: server.handler, ...secureOpts });
  server.headersTimeout = 10000;
  server.requestTimeout = 15000;
  const pinHash = (p) => crypto.scryptSync(String(p), 'mix-tag', 32).toString('hex');
  return {
    room, rack, server, set, cloud, secure, pins, mics, ear, setMono, putLogo, getFront, kind,
    putFront(f) {
      useFront(f);
      cloud.soon(500);
    },
    getLogo: () => logo,
    listen: () =>
      new Promise((ok, no) => {
        let p = set.port;
        server.on('error', (e) => (e.code === 'EADDRINUSE' && p < set.port + 10 ? server.listen(++p) : no(e)));
        server.on('listening', () => ok(server.address().port));
        server.listen(p);
      }),
    async start() {
      cloud.start();
      secure.start();
      if (set.practice) return this.practice(true);
      if (set.board) return join(set.board);
    },
    async practice(on) {
      room.packs = {};
      set.practice = !!on;
      real = null;
      write('settings', set);
      rack.stop();
      room.labels = {};
      mics.clear();
      ear.clear();
      if (on) (pretend = {}), (pretendJack = null);
      setMono();
      room.setBoard({ bus: {}, ch: {} });
      // practice saves never mix with real ones
      room.people = on ? {} : read('people', {});
      room.starters = on ? {} : read('starters', {});
      if (on) {
        fake = fake || fakeRack({ quiet: [2, 9, 20, 39] });
        if (!fake.port) await fake.listen();
        return rack.connect('127.0.0.1', fake.port, fake.meterPort);
      }
      return set.board ? join(set.board) : false;
    },
    async use(ip) {
      const f = (await find({ ip })).find((b) => b.kind === 'wing' || b.kind === 'x32');
      if (!f) throw new Error('No WING or X32 answered at that address.');
      if (set.practice) room.starters = read('starters', {});
      set.practice = false;
      real = null;
      mics.clear();
      ear.clear();
      room.packs = {};
      room.people = read('people', {});
      const b = { ip, name: f.name, ...(f.kind === 'x32' ? { kind: 'x32', ...(f.port ? { port: f.port } : {}) } : {}) };
      if (!(await join(b))) throw new Error('I found it, but it didn’t answer everything I asked. Try again, on a cable if you can.');
      if (!room.packList().length) {
        rack.stop();
        throw new Error('That board has no named mixes, so I don’t think it’s the in-ear rack.');
      }
      set.board = b;
      write('settings', set);
      setMono();
      return true;
    },
    /** What Mix Tag calls a pack (and the mic with the same name). Only here: nothing on the board changes. */
    async callPack(from, to) {
      if (kind() !== 'x32' || set.practice) throw new Error('That’s only for an X32 or M32.');
      const was = rack.called.find((p) => p.board === from);
      if (!was) throw new Error('I can’t find that pack.');
      to = String(to || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16) || from;
      if (rack.called.some((p) => p !== was && p.name.toUpperCase() === to.toUpperCase())) throw new Error('Another pack already has that name.');
      set.shownAs = { ...set.shownAs, [set.board.ip]: { ...rack.shownAs, [from.toUpperCase()]: to } };
      write('settings', set);
      rack.shownAs = set.shownAs[set.board.ip];
      await rack.fetchAll();
      onChange && onChange();
    },
    /** What a slider says. Leave it empty to go back. Practice names are forgotten. */
    callSlider(id, to) {
      if (!room.sliders().some((s) => s.id === id)) throw new Error('I can’t find that slider.');
      to = String(to || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 18);
      const L = { ...room.labels };
      delete L[id];
      if (to && to !== room.sliders().find((s) => s.id === id).plain) L[id] = to;
      room.labels = L;
      if (!set.practice && set.board) {
        set.labels = { ...set.labels, [set.board.ip]: L };
        write('settings', set);
      }
      onChange && onChange();
    },
    /** A one-time key for a window on this computer that opens one person's sliders. Never written down. */
    peek(bus) {
      this.unpeek();
      const tok = crypto.randomBytes(18).toString('hex');
      const dev = crypto.createHash('sha256').update(tok).digest('hex');
      room.peek(dev, +bus);
      booth.add(dev);
      return tok;
    },
    unpeek() {
      for (const d of booth) room.unpeek(d);
      booth.clear();
    },
    saveSettings: () => write('settings', set),
    getName,
    setName(n) {
      set.icon = String(n || '').replace(/\s+/g, ' ').trim().slice(0, 30);
      write('settings', set);
    },
    pinIsTest: () => !set.pin,
    checkPin: (p) => !set.pin ? String(p) === '1234' : crypto.timingSafeEqual(Buffer.from(pinHash(p)), Buffer.from(set.pin)),
    setPin(p) {
      if (!/^\d{4,8}$/.test(p)) throw new Error('Use 4 to 8 numbers.');
      set.pin = pinHash(p);
      write('settings', set);
    },
    newCode() {
      set.code = String(crypto.randomInt(1000, 10000));
      for (const k of Object.keys(devices)) delete devices[k];
      pins.forgetAll();
      room.leaveAll();
      write('devices', devices);
      write('settings', set);
    },
    close() {
      clearInterval(sweeping);
      cloud.stop();
      secure.stop();
      rack.stop();
      server.close();
      server.closeAllConnections();
      if (fake && fake.port) fake.close();
    },
  };
}
module.exports = { createHost };
