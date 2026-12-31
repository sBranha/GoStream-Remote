'use strict';
/*
 * Behringer X32 / Midas M32. The rest of X32 Ears only knows WING-style addresses ("/ch/3/send/2/lvl").
 * This link turns those into X32 ones and back, and it can only ever change three things:
 * a channel's level to a pack, that level's on/off, and a pack's own volume.
 * It only asks (UDP 10023). It never uses /xremote, because the board has few of those and X32-Edit and iPads need them.
 */
const dgram = require('dgram');
const osc = require('./osc');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = 10023;
const CH = 32;
const p2 = (n) => String(n).padStart(2, '0');

/** Fader position 0..1 to dB and back, as in the X32 OSC document. */
function toDb(f) {
  if (!(f > 0)) return -144;
  const d = f >= 0.5 ? f * 40 - 30 : f >= 0.25 ? f * 80 - 50 : f >= 0.0625 ? f * 160 - 70 : f * 480 - 90;
  return Math.round(d * 10) / 10;
}
function toPos(d, steps) {
  if (!(d > -90)) return 0;
  const f = d < -60 ? (d + 90) / 480 : d < -30 ? (d + 70) / 160 : d < -10 ? (d + 50) / 80 : (d + 30) / 40;
  return Math.max(0, Math.min(1, Math.round(f * steps) / steps));
}
/** X32 colors: off, red, green, yellow, blue, pink, cyan, white, then the same again reversed. In X32 Ears's own numbers. */
const COLOR = [1, 9, 5, 7, 2, 11, 4, 1];

/** X32 Ears's address -> {to: the board's address, kind}. Nothing else gets through. */
function native(p) {
  let m;
  if ((m = /^\/(ch|aux|bus)\/(\d+)\/(name|col|fdr)$/.exec(p))) {
    const n = +m[2];
    if (n < 1 || n > { ch: CH, aux: 8, bus: 16 }[m[1]]) return null;
    const root = `/${m[1] === 'aux' ? 'auxin' : m[1]}/${p2(n)}`;
    if (m[3] === 'fdr') return m[1] === 'bus' ? { to: root + '/mix/fader', kind: 'fader', steps: 1023 } : null;
    return { to: root + '/config/' + (m[3] === 'col' ? 'color' : 'name'), kind: m[3] };
  }
  if ((m = /^\/(ch|aux)\/(\d+)\/send\/(\d+)\/(on|lvl)$/.exec(p))) {
    if (+m[2] < 1 || +m[2] > (m[1] === 'ch' ? CH : 8) || +m[3] < 1 || +m[3] > 16) return null;
    const root = `/${m[1] === 'aux' ? 'auxin' : 'ch'}/${p2(m[2])}/mix/${p2(m[3])}`;
    return m[4] === 'on' ? { to: root + '/on', kind: 'on' } : { to: root + '/level', kind: 'fader', steps: 160 };
  }
  if ((m = /^\/pair\/([1-8])$/.exec(p))) return { to: `/config/buslink/${m[1] * 2 - 1}-${m[1] * 2}`, kind: 'pair' };
  return null;
}
const plain = (n, v) => (n.kind === 'name' ? String(v == null ? '' : v) : n.kind === 'fader' ? toDb(+v) : n.kind === 'col' ? COLOR[(+v || 0) % 8] : v ? 1 : 0);
/** Two levels are the same if the board would put them on the same step. */
function same(p, a, b) {
  const n = native(p);
  if (!n) return true;
  if (n.kind !== 'fader') return String(a) === String(b);
  return Math.abs(toPos(+a, 1e6) - toPos(+b, 1e6)) <= (n.steps === 160 ? 0.0047 : 0.002);
}

/** What to ask for to learn who's who. */
const NAMES = [];
for (let i = 1; i <= 16; i++) NAMES.push(`/bus/${i}/name`);
for (let i = 1; i <= CH; i++) NAMES.push(`/ch/${i}/name`, `/ch/${i}/col`);
for (let i = 1; i <= 8; i++) NAMES.push(`/aux/${i}/name`, `/aux/${i}/col`);
for (let i = 1; i <= 8; i++) NAMES.push(`/pair/${i}`);

/** Names nobody gave: what the board comes with, and spots marked not to use. */
const junk = (name) => /^(|(MIX ?)?BUS ?\d*|MIX ?\d*|FX ?\d*[LR]?|CH(ANNEL)? ?\d+|AUX(IN)? ?\d+|DO NOT USE|DON.?T USE|NOT USED|UNUSED|EMPTY|SPARE|N\/A|X+|-+)$/i.test(String(name || '').trim());
/** The mixes and channels singers should never see. */
function hidden(v) {
  const out = new Set();
  for (const [p, x] of Object.entries(v)) if (/\/name$/.test(p) && junk(x)) out.add(p);
  // two mixes tied together for left and right are one pack, and the board moves both
  for (let i = 1; i <= 8; i++) if (v[`/pair/${i}`]) out.add(`/bus/${i * 2}/name`);
  return out;
}
/** A board set up with SPKR, VOX 2, VOX 3… uses the speaker's pack as VOX 1. */
function guess(names) {
  const up = names.map((n) => String(n).trim().toUpperCase());
  if (!up.includes('VOX 2') || up.some((n) => /^VOX ?1$/.test(n))) return {};
  const s = up.find((n) => /^(SPKR|SPEAKER)$/.test(n));
  return s ? { [s]: 'VOX 1' } : {};
}

function open(ip, port) {
  port = port || PORT;
  const s = dgram.createSocket('udp4');
  const got = new Map();
  let closed = false;
  let timer = null;
  let onLevels = null;
  s.on('error', () => {});
  s.on('message', (buf, r) => {
    if (r.address !== ip) return;
    if (buf.toString('latin1', 0, 9) === '/meters/0') return void (onLevels && onLevels(levels(buf)));
    try {
      for (const m of osc.decode(buf)) if (m.args.length) got.set(m.address, m.args[0]);
    } catch (e) {}
  });
  const ready = new Promise((r) => s.bind(0, r));
  const send = (addr, args) => new Promise((r) => {
    if (closed) return r();
    try {
      s.send(osc.encode(addr, args || []), port, ip, r);
    } catch (e) {
      r(e);
    }
  });
  return {
    kind: 'x32', same, names: NAMES, hidden, guess, leaves: ['on', 'lvl'],
    close() {
      closed = true;
      clearInterval(timer);
      try {
        s.close();
      } catch (e) {}
    },
    /** Read many spots. Asks again for anything that didn't answer. Unanswered ones are left out. */
    async read(paths) {
      await ready;
      const want = [...new Set(paths)].map((p) => [p, native(p)]).filter((x) => x[1]);
      for (const [, n] of want) got.delete(n.to);
      for (let t = 0; t < 4 && !closed; t++) {
        const miss = want.filter(([, n]) => !got.has(n.to));
        if (!miss.length || (t === 2 && miss.length === want.length)) break;
        for (let i = 0; i < miss.length; i += 24) {
          await Promise.all(miss.slice(i, i + 24).map(([, n]) => send(n.to)));
          await sleep(30);
        }
        for (let i = 0; i < 8 && want.some(([, n]) => !got.has(n.to)); i++) await sleep(25);
      }
      return Object.fromEntries(want.filter(([, n]) => got.has(n.to)).map(([p, n]) => [p, plain(n, got.get(n.to))]));
    },
    async write(p, v) {
      await ready;
      const n = native(p);
      if (!n || (n.kind !== 'on' && n.kind !== 'fader')) return;
      await send(n.to, [n.kind === 'on' ? { type: 'i', value: v ? 1 : 0 } : { type: 'f', value: toPos(+v, n.steps) }]);
      await sleep(5);
    },
    /** Live levels. The board stops sending after 10 seconds unless it's asked again. */
    listen(fn) {
      onLevels = fn;
      clearInterval(timer);
      const go = () => ready.then(() => send('/meters', [{ type: 's', value: '/meters/0' }]));
      go();
      timer = setInterval(go, 8000);
    },
  };
}
/** 32 channels, 8 aux, 8 effects, 16 mixes, 6 matrixes, in dB. */
function levels(buf) {
  const at = 16; // "/meters/0" and ",b", padded
  if (buf.length < at + 8) return null;
  const n = buf.readInt32LE(at + 4);
  if (n < 64 || buf.length < at + 8 + n * 4) return null;
  const db = (i) => {
    const v = Math.abs(buf.readFloatLE(at + 8 + i * 4));
    return v > 1e-6 ? Math.max(-120, 20 * Math.log10(v)) : -120;
  };
  const ch = {};
  const bus = {};
  for (let i = 1; i <= 40; i++) ch[i <= 32 ? i : i + 8] = db(i - 1);
  for (let i = 1; i <= 16; i++) bus[i] = db(47 + i);
  return { ch, bus };
}
module.exports = { open, same, native, toDb, toPos, junk, guess, levels, NAMES };
