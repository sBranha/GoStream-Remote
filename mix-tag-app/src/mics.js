'use strict';
/* Mic setup, for the sound booth only: gain and low cut on every input, one save of the whole in-ear rack, and mics panned off to one side. */
const { sendPath, groupOf, norm, nice, OFF } = require('./mix');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TABS = [['voices', 'Voices', ['pastor', 'singers']], ['talk', 'Talkbacks and click', ['talk', 'click']], ['band', 'Keys and guitars', ['keys', 'eg', 'acc', 'bass']], ['drums', 'Drums', ['drums']], ['tracks', 'Tracks', ['tracks']]];
const PREAMP = /^(LCL|A|B|C)$/; // inputs with a gain of their own
const LO = -2.5;
const HI = 45;
const STEP = 2.5;
const cant = () => new Error('I can’t reach the board right now. Try again in a minute.');

class Mics {
  constructor({ room, rack, store, board, wait }) {
    Object.assign(this, { room, rack, store, board, wait: wait || sleep });
    this.clear();
  }
  clear() {
    this.ch = {};
    this.off = null;
    this.taps = {}; // plug -> {n, base}: the last gain the board agreed to
    this.last = null;
    this.busy = '';
    this.done = '';
  }
  up() {
    if (!this.rack.online) throw cant();
  }
  free() {
    this.up();
    if (this.busy) throw new Error('One second. I’m still working on the last thing.');
  }
  list() {
    return Object.keys(this.room.board.ch).map(Number).filter((c) => c <= 40);
  }
  /** Ask the board for something, all of it or nothing. A knob we just turned keeps our number until the board agrees. */
  async ask(paths) {
    const want = this.rack.want;
    const v = await this.rack.read(paths);
    if (paths.some((p) => !(p in v))) throw cant();
    for (const p of paths) if (want.has(p)) v[p] = want.get(p).v;
    return v;
  }
  /** Where every mic is plugged in, its gain and its low cut. Only reads. */
  async look() {
    this.up();
    const L = this.list();
    const link = this.rack.link;
    const a = await this.ask(L.flatMap((c) => ['in/conn/grp', 'in/conn/in', 'flt/lc'].map((x) => `/ch/${c}/${x}`)));
    const grp = (c) => String(a[`/ch/${c}/in/conn/grp`]);
    const num = (c) => +a[`/ch/${c}/in/conn/in`];
    const real = L.filter((c) => PREAMP.test(grp(c)));
    const spot = (c, off) => `/io/in/${grp(c)}/${num(c) + off}/g`;
    const has = (c, off) => num(c) + off >= 1 && num(c) + off <= 48;
    // The board also says what gain each channel really has. That's how to be sure which plug is whose.
    const own = await this.rack.read(real.map((c) => `/ch/${c}/in/set/$g`));
    const mine = (c) => own[`/ch/${c}/in/set/$g`];
    const spots = (o) => [...new Set(real.filter((c) => has(c, o)).map((c) => spot(c, o)))];
    const g = await this.ask(spots(0));
    // one plug past the end may not exist, so a missing answer there is fine
    const more = spots(1).filter((p) => !(p in g));
    Object.assign(g, await this.rack.read(more));
    for (const p of more) if (this.rack.want.has(p)) g[p] = this.rack.want.get(p).v;
    const fits = (c, off) => has(c, off) && spot(c, off) in g && (mine(c) == null || this.rack.want.has(spot(c, off)) || Math.abs(g[spot(c, off)] - mine(c)) < 0.6);
    const wrong = (off) => real.filter((c) => !fits(c, off)).length;
    const off = real.some((c) => num(c) === 0) || wrong(1) < wrong(0) ? 1 : 0;
    const at = (c) => (real.includes(c) && fits(c, off) ? spot(c, off) : '');
    this.off = off;
    this.checked = real.length > 0 && real.every((c) => mine(c) != null);
    if (link !== this.rack.link) return;
    this.ch = Object.fromEntries(L.map((c) => [c, { path: at(c), g: at(c) ? +g[at(c)] : null, lc: !!+a[`/ch/${c}/flt/lc`], ...(at(c) ? {} : { from: `${grp(c)} ${num(c) + (real.includes(c) ? off : 0)}` }), ...(/^OFF$/i.test(a[`/ch/${c}/in/conn/grp`]) ? { none: true } : {}) }]));
  }
  view() {
    const B = this.room.board.ch;
    const live = this.rack.meters.live();
    const s = this.saves()[0];
    return {
      online: this.rack.online, live, busy: this.busy, done: this.done,
      tabs: TABS.map(([id, label, gs]) => ({ id, label: this.room.called({ id, label, ch: this.list().filter((c) => gs.includes(groupOf(B[c].name))) }), ch: this.list().filter((c) => gs.includes(groupOf(B[c].name)) && !(this.ch[c] && this.ch[c].none)).map((c) => ({ ch: c, name: nice(B[c].name), who: this.room.playing(c).who, ...(this.ch[c] ? { g: this.ch[c].g, lc: this.ch[c].lc, from: this.ch[c].from, ready: true } : {}), quiet: !(Date.now() - this.rack.meters.heard[c] < 2 * 3600e3) })) })).filter((t) => t.ch.length),
      saves: this.saves().map((x) => x.at), last: s ? s.at : 0, undo: !!this.pans().length,
    };
  }
  /** Just the meters: level now and the loudest of the last couple of seconds. */
  levels() {
    const m = this.rack.meters;
    if (!m.live()) return {};
    return Object.fromEntries(this.list().filter((c) => m.ch[c] != null).map((c) => [c, [Math.round(m.ch[c]), Math.round(m.peak(c))]]));
  }
  /** One tap, one step. */
  async gain(c, dir) {
    this.free();
    const m = this.ch[+c];
    if (!m || m.g == null) throw new Error('That one has no gain here.');
    const to = Math.min(HI, Math.max(LO, (Math.round(m.g / STEP) + (dir > 0 ? 1 : -1)) * STEP));
    if (to === m.g) return;
    const tap = (this.taps[m.path] = this.taps[m.path] || { n: 0, base: m.g });
    const turn = ++tap.n;
    for (const x of Object.values(this.ch)) if (x.path === m.path) x.g = to; // two channels can share one plug
    this.rack.write(m.path, to);
    if (!this.checked) return void delete this.taps[m.path];
    // did this very channel move? If not, take it right back.
    const see = `/ch/${+c}/in/set/$g`;
    let v = null;
    for (let i = 0; i < 8; i++) {
      await sleep(250);
      if (tap.n !== turn) return; // tapped again. The last tap does the checking.
      const r = await this.rack.read([see]);
      if (see in r) v = r[see];
      if (v != null && Math.abs(v - to) < 0.6) return void delete this.taps[m.path];
    }
    delete this.taps[m.path];
    if (v == null) return;
    const back = tap.base;
    this.rack.write(m.path, back);
    for (const x of Object.values(this.ch)) if (x.path === m.path) x.g = back;
    throw new Error(`The board didn’t change ${nice(this.room.board.ch[c].name)}, so I put it back to ${back.toFixed(1)}.`);
  }
  low(c, on) {
    this.free();
    const m = this.ch[+c];
    if (!m) throw cant();
    m.lc = !!on;
    this.rack.write(`/ch/${+c}/flt/lc`, on ? 1 : 0);
  }
  /** Everything on every pack, straight from the board. */
  async packsNow() {
    for (let i = 0; i < 40 && (this.rack.want.size || this.room.busyPacks.size); i++) await sleep(100);
    for (const b of Object.keys(this.room.board.bus)) await this.rack.refresh(b);
  }
  key() {
    return String((this.board() || {}).ip || 'practice');
  }
  saves() {
    return (this.store.read('racks', {})[this.key()] || []).slice();
  }
  async job(name, fn) {
    this.free();
    this.busy = name;
    this.done = '';
    try {
      this.done = await fn();
    } finally {
      this.busy = '';
    }
    return this.done;
  }
  save() {
    return this.job('Saving the rack…', async () => {
      await this.packsNow();
      await this.look();
      const all = this.store.read('racks', {});
      const packs = Object.fromEntries(Object.keys(this.room.board.bus).map((b) => [b, { name: norm(this.room.board.bus[b].name), ...this.room.snap(b) }]));
      const mics = Object.fromEntries(Object.entries(this.ch).map(([c, m]) => [c, { ...m, name: norm(this.room.board.ch[c].name) }]));
      all[this.key()] = [{ at: Date.now(), v: 2, packs, mics }, ...(all[this.key()] || [])].slice(0, 10);
      this.store.write('racks', all);
      return 'Saved. Every gain, low cut and pack mix.';
    });
  }
  /** Put a save back. Down moves happen first. Up moves come up slowly, so nothing jumps in anybody's ears. */
  restore(at) {
    return this.job('Putting it back…', async () => {
      const s = this.saves().find((x) => x.at === +at);
      if (!s) throw new Error('I can’t find that save.');
      const { room, rack } = this;
      if (!s.v) {
        // Saves from 0.1.23 have the right gain for every plug, but some are filed under the wrong mic. Sort them by plug.
        await this.look();
        const by = Object.fromEntries(Object.values(s.mics).filter((m) => m.path).map((m) => [m.path, m.g]));
        for (const [c, m] of Object.entries(s.mics)) if (this.ch[c]) (m.path = this.ch[c].path), (m.g = m.path in by ? by[m.path] : null);
      }
      await this.packsNow();
      await this.look();
      const wrote = new Map();
      const put = (p, v) => (wrote.set(p, v), rack.write(p, v));
      const ups = new Map();
      let skipped = 0;
      for (const [c, m] of Object.entries(s.mics)) {
        const now = this.ch[c];
        if (!now || norm(room.board.ch[c].name) !== m.name) {
          skipped++;
          continue;
        }
        if (now.lc !== m.lc) (now.lc = m.lc), put(`/ch/${c}/flt/lc`, m.lc ? 1 : 0);
        if (m.g == null || now.path !== m.path) {
          if (now.path !== m.path) skipped++;
        } else if (m.g < now.g - 0.3) put(m.path, m.g);
        else if (m.g > now.g + 0.3) ups.set(m.path, [now.g, m.g]);
      }
      const list = Object.entries(s.packs).filter(([b, p]) => room.board.bus[b] && norm(room.board.bus[b].name) === p.name);
      skipped += Object.keys(s.packs).length - list.length;
      for (const [b, p] of list) {
        const to = {};
        for (const [c, t] of Object.entries(p.ch)) {
          const x = room.board.ch[c] && room.board.ch[c].send[b];
          if (!x) continue;
          if (!room.mono && Math.abs(x.pan - t.pan) > 0.6) (x.pan = t.pan), put(sendPath(+c, b, 'pan'), t.pan);
          if (!!+x.on !== !!t.on || (Math.abs(x.lvl - t.lvl) > 0.3 && !(x.lvl <= -90 && t.lvl <= -90))) to[c] = { lvl: t.lvl, on: t.on };
        }
        if (!Object.keys(to).length && Math.abs(room.board.bus[b].fdr - p.vol) <= 0.3) continue;
        this.busy = `Putting back ${p.name}…`;
        await room.ease({ bus: +b }, to, p.vol, this.wait);
        for (const [c, t] of Object.entries(to)) wrote.set(sendPath(+c, b, 'on'), t.on ? 1 : 0).set(sendPath(+c, b, 'lvl'), t.lvl);
        wrote.set(`/bus/${b}/fdr`, p.vol);
      }
      this.busy = 'Putting back the gains…';
      for (let step = 1; [...ups.values()].some(([a, z]) => a + (step - 1) * STEP < z); step++) {
        for (const [p, [a, z]] of ups) if (a + (step - 1) * STEP < z) put(p, Math.min(z, a + step * STEP));
        await this.wait(250);
      }
      const bad = await this.check(wrote);
      await this.look();
      room.keep();
      if (bad) throw new Error(`${bad} ${bad === 1 ? 'thing' : 'things'} didn’t go back. Tap it again.`);
      return skipped ? `It’s back, except ${skipped} ${skipped === 1 ? 'thing' : 'things'} that got renamed or plugged in somewhere else since that save.` : 'It’s all back.';
    });
  }
  /** Did the board really take it? */
  async check(wrote) {
    if (!wrote.size) return 0;
    for (let i = 0; i < 60 && this.rack.want.size; i++) await sleep(100);
    const v = await this.rack.read([...wrote.keys()]);
    return [...wrote].filter(([p, x]) => !(p in v) || (Math.abs(+v[p] - +x) > 0.7 && !(+v[p] <= -90 && +x <= -90))).length;
  }
  /** Every mic that sits off to one side in a pack. Only reads. */
  async sides() {
    this.free();
    const B = this.room.board;
    const v = await this.ask(Object.keys(B.bus).flatMap((b) => [`/bus/${b}/pan`, ...Object.keys(B.ch).flatMap((c) => ['pan', 'on', 'lvl'].map((l) => sendPath(+c, b, l)))]));
    const out = [];
    const word = (p) => (Math.abs(p) >= 90 ? 'all the way ' : Math.abs(p) < 10 ? 'barely ' : 'partly ') + (p > 0 ? 'right' : 'left');
    for (const b of Object.keys(B.bus)) {
      if (Math.abs(v[`/bus/${b}/pan`]) >= 0.6) out.push({ path: `/bus/${b}/pan`, pan: v[`/bus/${b}/pan`], what: 'The whole pack', pack: norm(B.bus[b].name) });
      for (const c of Object.keys(B.ch)) {
        const p = v[sendPath(+c, b, 'pan')];
        if (Math.abs(p) >= 0.6) out.push({ path: sendPath(+c, b, 'pan'), pan: p, what: nice(B.ch[c].name), pack: norm(B.bus[b].name), off: !+v[sendPath(+c, b, 'on')] || v[sendPath(+c, b, 'lvl')] <= -90 });
      }
    }
    this.last = out.sort((a, b) => Math.abs(b.pan) - Math.abs(a.pan)).map((x) => ({ ...x, word: word(x.pan) }));
    return this.last;
  }
  pans() {
    return this.store.read('pans', {})[this.key()] || [];
  }
  async slide(list) {
    // a mic that was off to the side gets louder as it comes back, so it walks there
    for (let i = 1; i <= 8; i++) {
      for (const x of list) this.rack.write(x.path, i === 8 ? x.to : Math.round(x.from + ((x.to - x.from) * i) / 8));
      if (i < 8) await this.wait(180);
    }
    for (const x of list) {
      const k = x.path.split('/');
      const c = k[1] === 'bus' ? null : this.room.board.ch[k[1] === 'aux' ? +k[2] + 40 : k[2]];
      if (c && c.send[k[4]]) c.send[k[4]].pan = x.to;
    }
    return this.check(new Map(list.map((x) => [x.path, x.to])));
  }
  /** Only the ones that were on the list somebody just looked at. */
  center() {
    return this.job('Centering…', async () => {
      const list = this.last || [];
      if (!list.length) throw new Error('Look for them first.');
      const all = this.store.read('pans', {});
      const old = all[this.key()] || [];
      all[this.key()] = [...old.filter((o) => !list.some((x) => x.path === o.path)), ...list.map((x) => ({ path: x.path, pan: x.pan, ...(old.find((o) => o.path === x.path) ? { pan: old.find((o) => o.path === x.path).pan } : {}) }))];
      this.store.write('pans', all);
      const bad = await this.slide(list.map((x) => ({ path: x.path, from: x.pan, to: 0 })));
      this.last = null;
      if (bad) throw new Error(`${bad} didn’t move. Look again and try once more.`);
      return `Done. ${list.length === 1 ? 'It’s' : `All ${list.length} are`} in the center.`;
    });
  }
  uncenter() {
    return this.job('Putting the sides back…', async () => {
      const all = this.store.read('pans', {});
      const list = this.pans();
      if (!list.length) throw new Error('Nothing to put back.');
      const now = await this.ask(list.map((x) => x.path));
      const bad = await this.slide(list.map((x) => ({ path: x.path, from: now[x.path], to: x.pan })));
      if (bad) throw new Error(`${bad} didn’t move. Try once more.`);
      delete all[this.key()];
      this.store.write('pans', all);
      this.last = null;
      return 'They’re back where they were.';
    });
  }
}
module.exports = { Mics, OFF };
