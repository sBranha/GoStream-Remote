'use strict';
/*
 * Live audio levels from the WING (its native link: ask over TCP 2222, levels come back over UDP).
 * Each strip sends 8 numbers in 1/256 dB: in L, in R, out L, out R, gate key, gate gain, dyn key, dyn gain.
 * Only listens. It never sends a setting.
 */
const net = require('net');
const dgram = require('dgram');
const ID = 1;
class Meters {
  constructor() {
    this.ch = {}; // 1-40, aux 41-48: level coming in
    this.pk = {};
    this.heard = {}; // when each one last had real sound on it
    this.bus = {}; // level going out to the pack
    this.at = 0;
  }
  start(ip, chans, buses, port) {
    this.stop();
    if (!chans.length) return;
    const run = (this.run = { ip, port: port || 2222, ch: chans.filter((c) => c <= 40), aux: chans.filter((c) => c > 40).map((c) => c - 40), bus: buses });
    this.open(run);
  }
  /** An X32 sends its levels over the link that's already open. */
  follow(link) {
    this.stop();
    const run = (this.run = { x32: true });
    link.listen((v) => {
      if (!v || this.run !== run) return;
      const now = Date.now();
      Object.assign(this.ch, v.ch);
      Object.assign(this.bus, v.bus);
      for (const [c, x] of Object.entries(v.ch)) {
        if (x > -65) this.heard[c] = now;
        const p = this.pk[c];
        if (!p || x >= p.v || now - p.t > 2500) this.pk[c] = { v: x, t: now };
      }
      this.at = now;
    });
  }
  open(run) {
    const u = (run.udp = dgram.createSocket('udp4'));
    u.on('error', () => {});
    u.on('message', (b, r) => r.address === run.ip && this.take(run, b));
    u.bind(0, () => {
      if (this.run !== run) return; // stopped before it got going
      const p = u.address().port;
      // 0xDF means something special on this link, so pick a port without it
      if (p >> 8 === 0xdf || (p & 255) === 0xdf) {
        u.close();
        return this.run === run && this.open(run);
      }
      this.dial(run, p);
    });
  }
  dial(run, udpPort) {
    if (this.run !== run) return;
    const t = (run.tcp = net.connect(run.port, run.ip));
    const id = [0xd4, 0, 0, 0, ID];
    t.on('connect', () => {
      t.write(Buffer.from([0xdf, 0xd3, 0xd3, udpPort >> 8, udpPort & 255, ...id, 0xdc, 0xa0, ...run.ch.map((c) => c - 1), ...(run.aux.length ? [0xa1, ...run.aux.map((c) => c - 1)] : []), 0xa2, ...run.bus.map((c) => c - 1), 0xde, 0xdf, 0xd1]));
      run.keep = setInterval(() => t.write(Buffer.from([0xdf, 0xd3, ...id, 0xdf, 0xd1])), 2000);
    });
    t.on('data', () => {});
    t.on('error', () => {});
    t.on('close', () => {
      clearInterval(run.keep);
      if (this.run === run) run.again = setTimeout(() => this.dial(run, udpPort), 3000);
    });
  }
  take(run, b) {
    const want = 4 + (run.ch.length + run.aux.length + run.bus.length) * 16;
    if (b.length < want || b.readUInt32BE(0) !== ID) return;
    const db = (i, w) => Math.max(b.readInt16BE(4 + i * 16 + w * 2), b.readInt16BE(4 + i * 16 + w * 2 + 2)) / 256;
    let i = 0;
    const now = Date.now();
    for (const c of run.ch) {
      const v = (this.ch[c] = db(i++, 0));
      const p = this.pk[c];
      if (v > -65) this.heard[c] = now;
      if (!p || v >= p.v || now - p.t > 2500) this.pk[c] = { v, t: now };
    }
    for (const c of run.aux) this.ch[c + 40] = db(i++, 0);
    for (const c of run.bus) this.bus[c] = db(i++, 2);
    this.at = Date.now();
  }
  /** The loudest it got in the last couple of seconds. */
  peak(c) {
    return this.pk[c] ? Math.max(this.pk[c].v, this.ch[c]) : -90;
  }
  live() {
    return Date.now() - this.at < 1500;
  }
  stop() {
    const r = this.run;
    this.run = null;
    this.at = 0;
    this.pk = {};
    this.heard = {};
    if (!r || r.x32) return;
    clearInterval(r.keep);
    clearTimeout(r.again);
    if (r.tcp) r.tcp.destroy();
    try {
      r.udp.close();
    } catch (e) {}
  }
}
module.exports = { Meters };
