'use strict';
/* A pretend in-ear rack, for practice and tests. Answers over the network like a WING. */
const dgram = require('dgram');
const net = require('net');
const osc = require('./osc');
const { sendPath } = require('./mix');
const demo = require('./demo.json');
function fakeRack(opts = {}) {
  const st = { drop: opts.drop || 0, dead: false, values: {}, writes: [] };
  const v = st.values;
  for (let i = 1; i <= 16; i++) v[`/bus/${i}/name`] = '';
  for (let i = 1; i <= 40; i++) Object.assign(v, { [`/ch/${i}/name`]: '', [`/ch/${i}/col`]: 1 });
  for (let i = 1; i <= 8; i++) Object.assign(v, { [`/aux/${i}/name`]: '', [`/aux/${i}/col`]: 1 });
  for (const [b, x] of Object.entries(demo.bus)) Object.assign(v, { [`/bus/${b}/name`]: x.name, [`/bus/${b}/fdr`]: x.fdr });
  for (const [c, x] of Object.entries(demo.ch)) {
    v[+c > 40 ? `/aux/${c - 40}/name` : `/ch/${c}/name`] = x.name;
    v[+c > 40 ? `/aux/${c - 40}/col` : `/ch/${c}/col`] = x.col;
    for (const [b, s] of Object.entries(x.send)) ['on', 'lvl', 'pan'].forEach((l, i) => (v[sendPath(+c, b, l)] = s[i]));
  }
  // gain and low cut, plugged in the way a real one is: snake input 1 on channel 1, and so on
  for (let i = 1; i <= 40; i++) Object.assign(v, { [`/ch/${i}/in/conn/grp`]: 'A', [`/ch/${i}/in/conn/in`]: i, [`/ch/${i}/flt/lc`]: i < 11 ? 1 : 0, [`/io/in/A/${i}/g`]: 25 });
  for (let i = 1; i <= 16; i++) v[`/bus/${i}/pan`] = 0;
  // one cable to each pack, and the last jacks empty
  for (const [g, n] of [['LCL', 8], ['A', 48], ['B', 48], ['C', 48]])
    for (let i = 1; i <= n; i++) {
      const p = g === 'A' && demo.bus[i];
      v[`/io/out/${g}/${i}/grp`] = p ? 'BUS' : 'OFF';
      v[`/io/out/${g}/${i}/in`] = p ? i * 2 - 1 : 1;
    }
  const own = (c) => (opts.stuck ? 25 : v[`/io/in/${v[`/ch/${c}/in/conn/grp`]}/${v[`/ch/${c}/in/conn/in`]}/g`] || 0);
  const s = dgram.createSocket('udp4');
  const raw = s.send.bind(s);
  s.send = (...a) => {
    try {
      raw(...a);
    } catch (e) {} // closed while an answer was on its way
  };
  s.on('message', (buf, r) => {
    if (st.dead || Math.random() < st.drop) return;
    const m = osc.decode(buf)[0];
    if (!(m.address in v) && !(!opts.noOwn && /^\/ch\/\d+\/in\/set\/\$g$/.test(m.address))) return;
    if (m.args.length) {
      st.writes.push([m.address, m.args[0]]);
      v[m.address] = m.address.endsWith('/in') && opts.takesZero ? m.args[0] + 1 : m.args[0];
      return;
    }
    const leaf = m.address.split('/').pop();
    const k = m.address.split('/');
    const x = leaf === '$g' ? own(k[2]) : v[m.address];
    // whole numbers: what the screen shows, then a count that starts at zero, the way the real one seems to do it
    if ((leaf === 'in' || leaf === 'col') && opts.zero !== 'off') {
      const shown = opts.zero === 'all' && leaf === 'in' ? x - 1 : x;
      return s.send(osc.encode(m.address, [{ type: 's', value: String(shown) }, { type: 'f', value: 0 }, { type: 'i', value: x - 1 }]), r.port, r.address);
    }
    s.send(leaf === 'name' || leaf === 'grp' ? osc.encode(m.address, [{ type: 's', value: x }]) : osc.encode(m.address, [{ type: 's', value: x <= -144 ? '-oo' : String(x) }, { type: 'f', value: 0 }, { type: leaf === 'on' || leaf === 'col' || leaf === 'lc' || leaf === 'in' ? 'i' : 'f', value: x }]), r.port, r.address);
  });
  // live levels: everybody is "playing", loudest first
  const socks = new Set();
  const t = net.createServer((k) => {
    socks.add(k);
    let timer;
    k.on('error', () => {});
    k.on('close', () => (clearInterval(timer), socks.delete(k)));
    k.on('data', (b) => {
      if (b[2] !== 0xd3) return (st.renewed = (st.renewed || 0) + 1);
      st.asked = b.toString('hex');
      const port = b.readUInt16BE(3);
      const list = [];
      let kind = 0;
      for (const x of b.subarray(11, b.indexOf(0xde, 11))) x >= 0xa0 ? (kind = x) : list.push([kind, x + 1]);
      timer = setInterval(() => {
        const o = Buffer.alloc(4 + list.length * 16);
        o.writeUInt32BE(b.readUInt32BE(6), 0);
        list.forEach(([q, n], i) => {
          const db = -12 - ((n * 7 + q) % 20) - 12 * Math.abs(Math.sin(Date.now() / (260 + n * 23))) + (q === 0xa0 ? v[`/io/in/A/${n}/g`] - 25 : 0) - (q === 0xa0 && opts.quiet && opts.quiet.includes(n) ? 90 : 0);
          for (let w = 0; w < 4; w++) o.writeInt16BE(Math.round(db * 256), 4 + i * 16 + w * 2);
        });
        if (!st.dead) s.send(o, port, '127.0.0.1');
      }, 50);
    });
  });
  st.listen = async () => {
    await new Promise((ok) => s.bind(0, '127.0.0.1', ok));
    await new Promise((ok) => t.listen(0, '127.0.0.1', ok));
    st.meterPort = t.address().port;
    return (st.port = s.address().port);
  };
  st.close = () => {
    s.close();
    t.close();
    for (const k of socks) k.destroy();
  };
  return st;
}
module.exports = { fakeRack };
