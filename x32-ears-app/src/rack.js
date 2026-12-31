'use strict';
/* Keeps X32 Ears's picture of the in-ear board fresh and makes sure every move really lands on it. */
const { open, same } = require('./board');
const x32 = require('./x32');
const { sendPath } = require('./mix');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { Meters } = require('./meters');
const LEAVES = ['on', 'lvl', 'pan'];
/** Everything that's different from one kind of board to the next. A WING shows every name it has. */
const wing = (ip, port) => {
  const names = [];
  for (let i = 1; i <= 16; i++) names.push(`/bus/${i}/name`);
  for (let i = 1; i <= 40; i++) names.push(`/ch/${i}/name`, `/ch/${i}/col`);
  for (let i = 1; i <= 8; i++) names.push(`/aux/${i}/name`, `/aux/${i}/col`);
  return Object.assign(open('wing', ip, port), { names, leaves: LEAVES, same: (p, a, b) => same('wing', p, a, b), hidden: () => new Set(), guess: () => ({}) });
};
const up = (s) => String(s).trim().toUpperCase();

class Rack {
  constructor(room, onChange) {
    this.room = room;
    this.onChange = onChange || (() => {});
    this.link = null;
    this.online = false;
    this.chain = Promise.resolve();
    this.out = [];
    this.want = new Map();
    this.miss = 0;
    this.meters = new Meters();
    this.shownAs = {}; // board name -> what X32 Ears calls it. The board itself keeps its own.
    this.called = []; // [{board, name}] for every pack
  }
  /** One read at a time. */
  read(paths) {
    const link = this.link;
    const p = this.chain.then(() => (link && link === this.link ? link.read(paths) : {}));
    this.chain = p.catch(() => {});
    return p;
  }
  packPaths(bus) {
    return ['/bus/' + bus + '/fdr', ...Object.keys(this.room.board.ch).flatMap((c) => this.link.leaves.map((l) => sendPath(+c, bus, l)))];
  }
  async connect(ip, port, meterPort, kind) {
    this.stop();
    this.where = [ip, meterPort];
    this.link = kind === 'x32' ? x32.open(ip, port) : wing(ip, port);
    const link = this.link;
    this.pump(link);
    this.poll(link);
    await this.fetchAll();
    return this.online;
  }
  async names() {
    return this.link ? this.read(this.link.names) : {};
  }
  async fetchAll() {
    const link = this.link;
    const n = await this.names();
    if (!link || link !== this.link) return;
    const bus = {};
    const ch = {};
    if (Object.keys(n).length !== link.names.length) return this.setOnline(false);
    const hide = link.hidden(n);
    const packs = Object.keys(n).filter((p) => /^\/bus\/\d+\/name$/.test(p) && String(n[p]).trim() && !hide.has(p)).map((p) => n[p]);
    const as = { ...link.guess(packs), ...this.shownAs };
    const call = (v) => (Object.prototype.hasOwnProperty.call(as, up(v)) ? as[up(v)] : String(v));
    this.called = packs.map((v) => ({ board: String(v).trim(), name: call(v) }));
    for (const [p, v] of Object.entries(n)) {
      const k = p.split('/');
      if (k[3] !== 'name' || !String(v).trim() || hide.has(p)) continue;
      if (k[1] === 'bus') bus[k[2]] = { name: call(v), fdr: -144 };
      else ch[k[1] === 'aux' ? +k[2] + 40 : k[2]] = { name: call(v), col: +n[p.replace(/name$/, 'col')] || 1, send: {} };
    }
    const paths = Object.keys(bus).flatMap((b) => ['/bus/' + b + '/fdr', ...Object.keys(ch).flatMap((c) => link.leaves.map((l) => sendPath(+c, b, l)))]);
    const v = await this.read(paths);
    if (link !== this.link) return;
    if (paths.some((p) => !(p in v))) return this.setOnline(false);
    for (const c of Object.values(ch)) for (const b of Object.keys(bus)) c.send[b] = { on: 0, lvl: -144, pan: 0 };
    this.sig = JSON.stringify(n);
    this.room.setBoard({ bus, ch });
    this.room.learn(v);
    this.room.settle();
    if (link.listen) this.meters.follow(link);
    else this.meters.start(this.where[0], Object.keys(ch).map(Number), Object.keys(bus).map(Number), this.where[1]);
    this.setOnline(true);
  }
  setOnline(v) {
    if (v) this.miss = 0;
    if (v !== this.online) {
      this.online = v;
      this.onChange();
    }
  }
  /** Read one pack fresh, before somebody takes it. */
  async refresh(bus) {
    const p = this.packPaths(bus);
    const v = await this.read(p);
    if (p.some((x) => !(x in v))) throw new Error('I can’t reach the board right now. Tell the sound booth.');
    this.learn(v);
  }
  /** Skip anything we just moved ourselves, so an old answer can't undo it on the screen. */
  learn(v) {
    this.room.learn(Object.fromEntries(Object.entries(v).filter(([p]) => !this.want.has(p))));
  }
  write(p, v) {
    this.want.set(p, { v, t: Date.now(), n: 0 });
    this.out.push(p);
  }
  async pump(link) {
    let lastCheck = 0;
    while (this.link === link) {
      const p = this.out.shift();
      if (p) {
        const w = this.want.get(p);
        if (w) await link.write(p, w.v);
        continue;
      }
      if (this.want.size && Date.now() - lastCheck > 300) {
        lastCheck = Date.now();
        const due = [...this.want].filter(([, w]) => Date.now() - w.t > 400);
        if (due.length) {
          const seen = await this.read(due.map((d) => d[0]));
          for (const [path, w] of due) {
            if (this.want.get(path) !== w) continue; // moved again since
            if (path in seen && link.same(path, w.v, seen[path])) this.want.delete(path);
            else if (++w.n > 4) this.want.delete(path); // give up. The next look shows what the board really has.
            else {
              w.t = Date.now();
              this.out.push(path);
            }
          }
        }
      }
      await sleep(20);
    }
  }
  async poll(link) {
    let round = 0;
    await sleep(2500);
    while (this.link === link) {
      try {
        if (!this.online) await this.fetchAll();
        else if (++round % 10 === 0) {
          const n = await this.names();
          if (Object.keys(n).length === link.names.length && JSON.stringify(n) !== this.sig && !this.room.inUse().length) await this.fetchAll();
        } else {
          const held = this.room.inUse().filter((b) => !this.room.busyPacks.has(+b));
          const v = await this.read(held.length ? held.flatMap((b) => this.packPaths(b)) : [`/bus/${Object.keys(this.room.board.bus)[0] || 1}/fdr`]);
          if (this.link !== link) return;
          if (Object.keys(v).length) {
            this.miss = 0;
            this.learn(v);
          } else if (++this.miss >= 2) this.setOnline(false);
        }
      } catch (e) {}
      await sleep(this.online ? 2000 : 4000);
    }
  }
  stop() {
    this.meters.stop();
    if (this.link) this.link.close();
    this.link = null;
    this.out = [];
    this.want.clear();
    this.setOnline(false);
  }
}
module.exports = { Rack };
