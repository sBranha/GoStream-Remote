'use strict';
/*
 * Listen in: a spare pack in the sound booth hears exactly what one singer hears.
 * It points the booth pack's own output jack at that singer's mix. No mix, fader or other jack is ever touched.
 */
const { norm } = require('./mix');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const JACKS = [...Array.from({ length: 8 }, (_, i) => ['LCL', i + 1]), ...['A', 'B', 'C'].flatMap((g) => Array.from({ length: 16 }, (_, i) => [g, i + 1]))];
const at = (g, n) => `/io/out/${g}/${n}`;
const label = (j) => (j.grp === 'LCL' ? `out ${j.out} on the back of the board` : `out ${j.out} on the snake`);

class Listen {
  constructor({ rack, room, mics, get, set }) {
    Object.assign(this, { rack, room, mics, get, set });
    this.clear();
  }
  clear() {
    this.jacks = null;
    this.bus = 0;
    this.busy = false;
  }
  up() {
    if (!this.rack.online) throw new Error('I can’t reach the board right now. Try again in a minute.');
  }
  /** What every output jack is carrying. Only reads. */
  async look() {
    this.up();
    if (this.mics.off == null) await this.mics.look();
    const v = await this.rack.read(JACKS.flatMap(([g, n]) => [at(g, n) + '/grp', at(g, n) + '/in']));
    this.jacks = JACKS.filter(([g, n]) => at(g, n) + '/grp' in v && at(g, n) + '/in' in v).map(([g, n]) => ({ grp: g, out: n, from: String(v[at(g, n) + '/grp']).toUpperCase(), in: +v[at(g, n) + '/in'] }));
    const j = this.mine();
    this.bus = j && j.from === 'BUS' ? this.packOn(j) : 0;
  }
  /** Mixes are counted left and right, so pack 3 is number 5. */
  num(bus) {
    return +bus * 2 - 1 - (this.mics.off || 0);
  }
  packOn(j) {
    return Object.keys(this.room.board.bus).map(Number).find((b) => this.num(b) === j.in) || 0;
  }
  /** The jack the booth pack is on: the one somebody confirmed, or else the last empty one next to the packs. */
  mine() {
    const s = this.get();
    const L = this.jacks || [];
    if (s) return L.find((j) => j.grp === s.grp && j.out === s.out);
    return this.empty().pop();
  }
  empty() {
    const L = this.jacks || [];
    const packs = L.filter((j) => j.from === 'BUS' && this.packOn(j));
    const most = ['A', 'B', 'C', 'LCL'].map((g) => [g, packs.filter((j) => j.grp === g).length]).sort((a, b) => b[1] - a[1])[0];
    return most[1] ? L.filter((j) => j.grp === most[0] && j.from === 'OFF') : [];
  }
  view() {
    const s = this.get();
    const j = this.mine();
    return { ready: !!this.jacks, set: !!s, bus: s ? this.bus : 0, jack: j ? label(j) : '', choices: this.empty().map((x) => ({ id: x.grp + x.out, label: label(x) })) };
  }
  async pick(id) {
    await this.look();
    const j = this.empty().find((x) => x.grp + x.out === id);
    if (!j) throw new Error('Something else is using that one now.');
    if (this.bus) await this.stop();
    this.set({ grp: j.grp, out: j.out });
  }
  async point(j, from, num) {
    const { link } = this.rack;
    const p = at(j.grp, j.out);
    const see = async () => {
      await sleep(120);
      const v = await this.rack.read([p + '/grp', p + '/in']);
      return [String(v[p + '/grp']).toUpperCase(), +v[p + '/in']];
    };
    if (from === 'OFF') {
      for (let i = 0; i < 4; i++) {
        await link.write(p + '/grp', 'OFF');
        if ((await see())[0] === 'OFF') return true;
      }
      return false;
    }
    // the number it takes and the number it shows can be one apart, so go by what it shows
    let ask = num;
    for (let i = 0; i < 5; i++) {
      await link.write(p + '/in', ask);
      await link.write(p + '/grp', from);
      await link.write(p + '/in', ask);
      const [g, n] = await see();
      if (g === from && n === num) return true;
      if (g === from && Math.abs(n - num) === 1) ask += num - n;
    }
    return false;
  }
  async start(bus) {
    this.up();
    if (this.busy) throw new Error('One second.');
    this.busy = true;
    try {
      bus = +bus;
      if (!this.room.board.bus[bus]) throw new Error('I can’t find that pack.');
      await this.look();
      const j = this.mine();
      if (!j) throw new Error(this.get() ? 'I can’t find the booth pack’s jack.' : 'There’s no empty jack for a booth pack.');
      if (j.from !== 'OFF' && !this.bus) throw new Error(`Something else is using ${label(j)} now, so I left it alone.`);
      // this pack has to be going out a jack already. That proves I have the right number.
      const num = this.num(bus);
      if (!this.jacks.some((x) => x !== j && x.from === 'BUS' && x.in === num)) throw new Error(`I can’t tell how ${norm(this.room.board.bus[bus].name)} goes out, so I left everything alone.`);
      if (!this.get()) this.set({ grp: j.grp, out: j.out });
      if (!(await this.point(j, 'BUS', num))) {
        await this.point(j, 'OFF');
        await this.look();
        throw new Error('The board wouldn’t switch the booth pack over, so I turned it off.');
      }
      this.bus = bus;
    } finally {
      this.busy = false;
    }
  }
  async stop() {
    this.up();
    await this.look();
    const j = this.mine();
    if (!this.get() || !j || !this.bus) return;
    if (!(await this.point(j, 'OFF'))) throw new Error('It didn’t turn off. Try once more.');
    this.bus = 0;
  }
}
module.exports = { Listen };
