'use strict';
/*
 * Tiny Open Sound Control (OSC 1.0) encoder/decoder. No dependencies.
 * Supports: f (float32), i (int32), s (string), plus bundles on decode.
 */

function pad4(n) {
  return (4 - (n % 4)) % 4;
}

function oscString(s) {
  const b = Buffer.from(String(s), 'utf8');
  return Buffer.concat([b, Buffer.alloc(1 + pad4(b.length + 1))]);
}

/** args: array of numbers (sent as float), strings, or {type:'f'|'i'|'s', value} */
function encode(address, args) {
  const list = (args || []).map((a) => {
    if (a && typeof a === 'object') return a;
    if (typeof a === 'string') return { type: 's', value: a };
    return { type: 'f', value: Number(a) || 0 };
  });
  const parts = [oscString(address), oscString(',' + list.map((a) => a.type).join(''))];
  for (const a of list) {
    if (a.type === 'f') {
      const b = Buffer.alloc(4);
      b.writeFloatBE(Number(a.value) || 0, 0);
      parts.push(b);
    } else if (a.type === 'i') {
      const b = Buffer.alloc(4);
      b.writeInt32BE(Math.trunc(Number(a.value) || 0), 0);
      parts.push(b);
    } else if (a.type === 's') {
      parts.push(oscString(a.value));
    } else {
      throw new Error('unsupported OSC type ' + a.type);
    }
  }
  return Buffer.concat(parts);
}

function readString(buf, off) {
  let end = off;
  while (end < buf.length && buf[end] !== 0) end++;
  if (end >= buf.length) throw new Error('bad OSC string');
  const s = buf.toString('utf8', off, end);
  return { value: s, next: end + 1 + pad4(end + 1 - off) };
}

/** Returns an array of { address, args } (bundles are flattened). Throws on malformed packets. */
function decode(buf) {
  if (buf.length >= 8 && buf.toString('ascii', 0, 8) === '#bundle\0') {
    const out = [];
    let off = 16; // "#bundle\0" + 8-byte timetag
    while (off + 4 <= buf.length) {
      const size = buf.readInt32BE(off);
      off += 4;
      if (size <= 0 || off + size > buf.length) throw new Error('bad OSC bundle');
      out.push(...decode(buf.subarray(off, off + size)));
      off += size;
    }
    return out;
  }
  const a = readString(buf, 0);
  // The X32 answers /node requests from "node", without the slash.
  if (!a.value.startsWith('/') && a.value !== 'node') throw new Error('bad OSC address');
  let off = a.next;
  const args = [];
  if (off < buf.length) {
    const t = readString(buf, off);
    off = t.next;
    for (const ch of t.value.slice(1)) {
      if (ch === 'f') {
        args.push(buf.readFloatBE(off));
        off += 4;
      } else if (ch === 'i') {
        args.push(buf.readInt32BE(off));
        off += 4;
      } else if (ch === 'd') {
        args.push(buf.readDoubleBE(off));
        off += 8;
      } else if (ch === 's' || ch === 'S') {
        const s = readString(buf, off);
        args.push(s.value);
        off = s.next;
      } else if (ch === 'T') args.push(1);
      else if (ch === 'F') args.push(0);
      else if (ch === 'N' || ch === 'I') args.push(null);
      else throw new Error('unsupported OSC type ' + ch);
    }
  }
  return [{ address: a.value, args }];
}

module.exports = { encode, decode };
