'use strict';
/* A pretend X32: answers like the real one, keeps levels on the same steps, and writes down everything that gets changed. */
const dgram = require('dgram');
const osc = require('../src/osc');
const { toDb, toPos } = require('../src/x32');
const p2 = (n) => String(n).padStart(2, '0');
/** b: {bus:{1:'SPKR'}, ch:{1:['SPKR',7]}, aux:{}, send:{'ch/1/2':[on,dB]}, links:[bus pairs], chlinks:[channel pairs]} */
module.exports = (b, opts = {}) => {
  const v = {};
  const st = { v, sets: [], other: [], drop: opts.drop || 0, dead: false, meters: 0 };
  for (let i = 1; i <= 16; i++) Object.assign(v, { [`/bus/${p2(i)}/config/name`]: (b.bus || {})[i] || '', [`/bus/${p2(i)}/mix/fader`]: 0.75 });
  for (let i = 1; i <= 8; i++) v[`/config/buslink/${i * 2 - 1}-${i * 2}`] = (b.links || []).includes(i) ? 1 : 0;
  for (const [t, root, n] of [['ch', 'ch', 32], ['aux', 'auxin', 8]])
    for (let i = 1; i <= n; i++) {
      const [name, col] = (b[t] || {})[i] || ['', 0];
      Object.assign(v, { [`/${root}/${p2(i)}/config/name`]: name, [`/${root}/${p2(i)}/config/color`]: col });
      for (let k = 1; k <= 16; k++) {
        const [on, db] = (b.send || {})[`${t}/${i}/${k}`] || [1, -144];
        v[`/${root}/${p2(i)}/mix/${p2(k)}/on`] = on;
        v[`/${root}/${p2(i)}/mix/${p2(k)}/level`] = toPos(db, 160);
      }
    }
  const s = dgram.createSocket('udp4');
  const reply = (r, a, args) => { try { s.send(osc.encode(a, args), r.port, r.address, () => {}); } catch (e) {} };
  const until = new Map();
  s.on('message', (buf, r) => {
    if (st.dead || Math.random() < st.drop) return;
    const m = osc.decode(buf)[0];
    if (m.address === '/xinfo') return reply(r, '/xinfo', ['127.0.0.1', 'Test X32', 'X32P', '4.06']);
    if (m.address === '/meters') return (st.meters++, void until.set(r.port, [Date.now() + 10000, r]));
    if (!(m.address in v)) return void st.other.push(m.address);
    if (!m.args.length) return reply(r, m.address, [typeof v[m.address] === 'string' ? v[m.address] : { type: /fader|level/.test(m.address) ? 'f' : 'i', value: v[m.address] }]);
    st.sets.push([m.address, m.args[0]]);
    const k = /fader$/.test(m.address) ? 1023 : 160;
    v[m.address] = /fader|level/.test(m.address) ? Math.round(m.args[0] * k) / k : m.args[0];
  });
  const t = setInterval(() => {
    const n = 70;
    const o = Buffer.alloc(16 + 8 + n * 4);
    o.write('/meters/0\0\0\0,b\0\0', 0, 'latin1');
    o.writeInt32BE(4 + n * 4, 16);
    o.writeInt32LE(n, 20);
    for (let i = 0; i < n; i++) o.writeFloatLE(i === 0 ? 0.5 : i === 40 - 8 ? 0.25 : i === 48 ? 0.1 : 0, 24 + i * 4);
    for (const [, [e, r]] of until) if (e > Date.now() && !st.dead) s.send(o, r.port, r.address, () => {});
  }, 50);
  st.db = (a) => toDb(v[a]);
  st.listen = (port) => new Promise((ok) => s.bind(port || 0, '127.0.0.1', () => ok((st.port = s.address().port))));
  st.close = () => (clearInterval(t), s.close());
  return st;
};
