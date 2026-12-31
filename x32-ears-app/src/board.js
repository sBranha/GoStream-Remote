'use strict';
/* Finds WING boards and reads or sets single values on them (OSC, UDP 2223). Shared with Easy Patch. */
const dgram = require('dgram');
const os = require('os');
const osc = require('./osc');

// a copy made for just one kind of board never shows the others
const ONLY = require('../package.json').only;
const PORT = { wing: 2223, x32: 10023 };
const FIND = { wing: 2222, x32: 10023 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- finding boards ----------
function broadcasts() {
  const out = new Set(['255.255.255.255']);
  for (const list of Object.values(os.networkInterfaces()))
    for (const n of list || []) {
      if (n.family !== 'IPv4' || n.internal) continue;
      const ip = n.address.split('.').map(Number);
      const mask = n.netmask.split('.').map(Number);
      out.add(ip.map((b, i) => (b & mask[i]) | (~mask[i] & 255)).join('.'));
    }
  return [...out];
}

function parseFound(buf, from) {
  const text = buf.toString('latin1');
  if (/^WING,/.test(text)) {
    const f = text.replace(/\0+$/, '').split(',');
    return { kind: 'wing', ip: from, name: f[2] || 'WING', model: f[3] || '', serial: f[4] || '', firmware: f[5] || '' };
  }
  try {
    const m = osc.decode(buf)[0];
    if (m.address === '/xinfo') return { kind: 'x32', ip: from, name: m.args[1] || 'X32', model: m.args[2] || '', serial: '', firmware: m.args[3] || '' };
  } catch (e) {}
  return null;
}

/** Ask the network (or one address) who is there. Only asks; changes nothing. */
function find({ ip, ms = 1500, ports = FIND } = {}) {
  return new Promise((resolve) => {
    const found = new Map();
    const s = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    const done = () => {
      try {
        s.close();
      } catch (e) {}
      resolve([...found.values()].sort((a, b) => a.name.localeCompare(b.name)));
    };
    s.on('error', () => {});
    s.on('message', (buf, r) => {
      const b = parseFound(buf, r.address);
      if (b && (!ONLY || b.kind === ONLY)) found.set(b.kind + r.address, b);
    });
    s.bind(0, () => {
      s.setBroadcast(true);
      const go = () => {
        for (const to of ip ? [ip] : broadcasts()) {
          s.send(Buffer.from('WING?'), ports.wing, to, () => {});
          s.send(osc.encode('/xinfo', []), ports.x32, to, () => {});
        }
      };
      go();
      setTimeout(go, ms / 3);
      setTimeout(done, ms);
    });
  });
}

// ---------- values ----------
const STR = new Set(['name', 'tags', 'grp', 'clksrc']);
const FLOAT = new Set(['fdr', 'lvl', 'g', 'lcf', 'hcf', '1g', '1f', '1q', '2g', '2f', '2q', '3g', '3f', '3q', '4g', '4f', '4q', 'lg', 'lf', 'lq', 'hg', 'hf', 'hq', 'pan', '$g']);
const leafOf = (p) => p.split('/').pop();

function wingValue(address, args) {
  if (!args.length) return undefined;
  if (STR.has(leafOf(address))) return String(args[0] == null ? '' : args[0]);
  if (args.length >= 3 && typeof args[2] === 'number') {
    if (FLOAT.has(leafOf(address))) return Math.round(args[2] * 100) / 100;
    // go by the number the board shows. The other one can count from zero.
    const shown = String(args[0]).trim();
    return /^-?\d+$/.test(shown) ? Number(shown) : args[2];
  }
  const s = String(args[0]).trim();
  if (/^-?oo$/i.test(s)) return -144;
  if (/^(on|off)$/i.test(s)) return /^on$/i.test(s) ? 1 : 0;
  const n = Number(s);
  return s !== '' && Number.isFinite(n) ? n : s;
}

function sameWing(p, a, b) {
  if (!FLOAT.has(leafOf(p))) return String(a) === String(b);
  a = Number(a);
  b = Number(b);
  if (/(f|lcf|hcf)$/.test(leafOf(p)) && leafOf(p) !== 'fdr') return Math.abs(a - b) <= Math.max(Math.abs(a), Math.abs(b)) * 0.03;
  if (a <= -90 && b <= -90) return true;
  return Math.abs(a - b) <= 0.6;
}

const tok = (l) => String(l).trim().match(/"[^"]*"|\S+/g) || [];
const num = (t) => {
  if (/^-oo$/.test(t)) return -90;
  const k = /^(\d+)k(\d+)$/.exec(t);
  return k ? Number(k[1] + '.' + k[2]) * 1000 : /^[+-]?\d*\.?\d+$/.test(t) ? Number(t) : null;
};
function sameLine(a, b) {
  const x = tok(a);
  const y = tok(b);
  if (x.length !== y.length) return false;
  return x.every((t, i) => {
    if (t === y[i]) return true;
    const m = num(t);
    const n = num(y[i]);
    return m !== null && n !== null && Math.abs(m - n) <= Math.max(0.5, Math.abs(m) * 0.03) && /[.k]|oo/.test(t + y[i]);
  });
}

// ---------- one open link ----------
function open(kind, ip, port) {
  const s = dgram.createSocket('udp4');
  const got = new Map();
  port = port || PORT[kind];
  s.on('error', () => {});
  s.on('message', (buf, r) => {
    if (r.address !== ip) return;
    let list;
    try {
      list = osc.decode(buf);
    } catch (e) {
      return;
    }
    for (const m of list) {
      if (kind === 'wing') got.set(m.address, wingValue(m.address, m.args));
      else if (m.address === 'node') {
        for (const l of String(m.args[0] || '').split('\n')) if (l.trim()) got.set(l.trim().split(/\s+/)[0], l.trim());
      } else if (m.args.length && typeof m.args[0] === 'number') got.set(m.address, m.args[0]);
    }
  });
  const ready = new Promise((r) => s.bind(0, r));
  const send = (addr, args) => new Promise((r) => {
    try {
      s.send(osc.encode(addr, args || []), port, ip, r);
    } catch (e) {
      r(e); // the link just closed
    }
  });
  const ask = (p) => (kind === 'wing' || p.startsWith('/-') ? send(p) : send('/node', [{ type: 's', value: p.slice(1) }]));
  return {
    kind,
    close: () => {
      try {
        s.close();
      } catch (e) {}
    },
    /** Read many spots. Asks again for anything that didn't answer. Unanswered ones are left out. */
    async read(paths, onStep) {
      await ready;
      paths = [...new Set(paths)];
      for (const p of paths) got.delete(p);
      for (let t = 0; t < 4; t++) {
        const miss = paths.filter((p) => !got.has(p));
        if (!miss.length) break;
        // nothing at all answered twice: the board isn't there
        if (t === 2 && miss.length === paths.length) break;
        for (let i = 0; i < miss.length; i += 24) {
          await Promise.all(miss.slice(i, i + 24).map(ask));
          await sleep(kind === 'wing' ? 25 : 40);
          if (onStep) onStep(paths.filter((p) => got.has(p)).length, paths.length);
        }
        await sleep(200);
      }
      const o = {};
      for (const p of paths) if (got.has(p)) o[p] = got.get(p);
      return o;
    },
    async write(p, v) {
      await ready;
      if (kind === 'wing') await send(p, [{ type: STR.has(leafOf(p)) ? 's' : FLOAT.has(leafOf(p)) ? 'f' : 'i', value: v }]);
      else if (p.startsWith('/-')) await send(p, [{ type: 'i', value: v }]);
      else await send('/', [{ type: 's', value: v }]);
      await sleep(kind === 'wing' ? 4 : 8);
    },
  };
}
const same = (kind, p, a, b) => (kind === 'wing' ? sameWing(p, a, b) : typeof a === 'number' || typeof b === 'number' ? a === b : sameLine(a, b));


module.exports = { find, open, same };
