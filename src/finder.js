'use strict';
/*
 * Finds GoStream switchers on the local network, two ways:
 *  1. mDNS (Bonjour): GoStream switchers advertise the service "_oseectrl._tcp".
 *  2. A quick scan of the local subnet for the GoStream control port (19010), for networks
 *     that block multicast.
 * Each switcher found is asked for its name and model.
 * No dependencies.
 */
const dgram = require('dgram');
const net = require('net');
const os = require('os');
const gsp = require('./gsp');

const SERVICE = '_oseectrl._tcp.local';
const MODELS = { 0: 'GoStream Deck', 1: 'GoStream Duet', 2: 'GoStream Deck', 3: 'GoStream Deck 4K', 10: 'GoStream Duet 8 ISO', 20: 'GoStream Omni 12 ISO' };

function localNets() {
  const out = [];
  const ifaces = os.networkInterfaces();
  Object.keys(ifaces).forEach((name) => {
    (ifaces[name] || []).forEach((a) => {
      if ((a.family === 'IPv4' || a.family === 4) && !a.internal) out.push({ address: a.address, netmask: a.netmask });
    });
  });
  return out;
}

// ---------- mDNS ----------
function encodeName(name) {
  const parts = name.split('.').filter(Boolean);
  const bufs = parts.map((p) => Buffer.concat([Buffer.from([p.length]), Buffer.from(p)]));
  return Buffer.concat([...bufs, Buffer.from([0])]);
}

function buildQuery() {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(1, 4); // one question
  const q = Buffer.alloc(4);
  q.writeUInt16BE(12, 0); // PTR
  q.writeUInt16BE(0x8001, 2); // IN, ask for a unicast reply
  return Buffer.concat([header, encodeName(SERVICE), q]);
}

function readName(buf, off) {
  const labels = [];
  let jumped = false;
  let end = off;
  for (let guard = 0; guard < 64; guard++) {
    if (off >= buf.length) break;
    const len = buf[off];
    if (len === 0) {
      off += 1;
      break;
    }
    if ((len & 0xc0) === 0xc0) {
      if (!jumped) end = off + 2;
      off = ((len & 0x3f) << 8) | buf[off + 1];
      jumped = true;
      continue;
    }
    labels.push(buf.toString('utf8', off + 1, off + 1 + len));
    off += 1 + len;
  }
  return { name: labels.join('.'), next: jumped ? end : off };
}

/** Parse an mDNS response into { ptr: [], srv: {name:{port,target}}, a: {host:ip} }. */
function parseResponse(buf) {
  const res = { ptr: [], srv: {}, a: {} };
  if (buf.length < 12) return res;
  const qd = buf.readUInt16BE(4);
  const rr = buf.readUInt16BE(6) + buf.readUInt16BE(8) + buf.readUInt16BE(10);
  let off = 12;
  for (let i = 0; i < qd; i++) off = readName(buf, off).next + 4;
  for (let i = 0; i < rr && off + 10 <= buf.length; i++) {
    const n = readName(buf, off);
    off = n.next;
    const type = buf.readUInt16BE(off);
    const len = buf.readUInt16BE(off + 8);
    const data = off + 10;
    if (type === 12) res.ptr.push(readName(buf, data).name);
    else if (type === 33) res.srv[n.name] = { port: buf.readUInt16BE(data + 4), target: readName(buf, data + 6).name };
    else if (type === 1 && len === 4) res.a[n.name] = Array.from(buf.subarray(data, data + 4)).join('.');
    off = data + len;
  }
  return res;
}

function mdnsSearch(timeoutMs) {
  return new Promise((resolve) => {
    const found = new Map();
    const sockets = [];
    const add = (msg, rinfo) => {
      const r = parseResponse(msg);
      const names = new Set([...r.ptr, ...Object.keys(r.srv)]);
      names.forEach((inst) => {
        if (!inst.toLowerCase().includes('_oseectrl._tcp')) return;
        const srv = r.srv[inst];
        const ip = (srv && r.a[srv.target]) || rinfo.address;
        const port = srv ? srv.port : gsp.DEFAULT_PORT;
        const label = inst.replace(/\._oseectrl\._tcp\.local$/i, '');
        found.set(ip + ':' + port, { ip, port, name: label, via: 'mdns' });
      });
    };
    const nets = localNets();
    (nets.length ? nets : [{ address: undefined }]).forEach((n) => {
      try {
        const s = dgram.createSocket({ type: 'udp4', reuseAddr: true });
        s.on('error', () => {});
        s.on('message', add);
        s.bind(0, n.address, () => {
          try {
            if (n.address) s.setMulticastInterface(n.address);
          } catch (e) {}
          s.send(buildQuery(), 5353, '224.0.0.251', () => {});
        });
        sockets.push(s);
      } catch (e) {}
    });
    setTimeout(() => {
      sockets.forEach((s) => {
        try {
          s.close();
        } catch (e) {}
      });
      resolve(Array.from(found.values()));
    }, timeoutMs || 1500);
  });
}

// ---------- port scan ----------
function subnetHosts() {
  const hosts = new Set();
  localNets().forEach(({ address, netmask }) => {
    const ip = address.split('.').map(Number);
    const mask = netmask.split('.').map(Number);
    // Large networks: only scan the /24 the computer is in
    const bits = mask.reduce((n, b) => n + (b.toString(2).match(/1/g) || []).length, 0);
    const m = bits < 24 ? [255, 255, 255, 0] : mask;
    const base = ip.map((b, i) => b & m[i]);
    const count = Math.min(1024, 2 ** (32 - Math.max(bits, 24)));
    for (let k = 1; k < count - 1; k++) {
      const h = [...base];
      h[3] += k & 255;
      h[2] += k >> 8;
      const s = h.join('.');
      if (s !== address) hosts.add(s);
    }
  });
  return Array.from(hosts);
}

function portOpen(ip, port, ms) {
  return new Promise((resolve) => {
    const s = net.connect({ host: ip, port });
    const done = (ok) => {
      s.removeAllListeners();
      s.on('error', () => {});
      s.destroy();
      resolve(ok);
    };
    s.setTimeout(ms, () => done(false));
    s.once('connect', () => done(true));
    s.once('error', () => done(false));
  });
}

async function scanSubnet(port, onProgress) {
  const hosts = subnetHosts();
  const hits = [];
  let i = 0;
  let done = 0;
  const worker = async () => {
    while (i < hosts.length) {
      const ip = hosts[i++];
      if (await portOpen(ip, port, 450)) hits.push({ ip, port, name: '', via: 'scan' });
      done++;
      if (onProgress && done % 32 === 0) onProgress(done, hosts.length);
    }
  };
  await Promise.all(Array.from({ length: 96 }, worker));
  return hits;
}

/** Ask a switcher for its name and model. Resolves { name, model, type } or null. */
function identify(ip, port, ms) {
  return new Promise((resolve) => {
    const out = {};
    const parser = gsp.createParser();
    const s = net.connect({ host: ip, port });
    const finish = () => {
      s.removeAllListeners();
      s.on('error', () => {});
      s.destroy();
      resolve(out.type !== undefined || out.name ? out : null);
    };
    const timer = setTimeout(finish, ms || 1500);
    s.on('connect', () => {
      s.write(gsp.encode('deviceType', 'get'));
      s.write(gsp.encode('deviceName', 'get'));
    });
    s.on('data', (c) => {
      parser.push(c).forEach((m) => {
        const v = Array.isArray(m.value) ? m.value[0] : undefined;
        if (m.id === 'deviceType') {
          out.type = Number(v);
          out.model = MODELS[out.type] || 'GoStream';
        }
        if (m.id === 'deviceName' && v) out.name = String(v);
      });
      if (out.type !== undefined && out.name !== undefined) {
        clearTimeout(timer);
        finish();
      }
    });
    s.on('error', () => {
      clearTimeout(timer);
      finish();
    });
  });
}

/** Find switchers: mDNS first, then a subnet scan. Calls onUpdate(list) as results come in. */
async function findSwitchers(onUpdate, opts) {
  const list = new Map();
  const push = () => onUpdate && onUpdate(Array.from(list.values()));
  // One entry per switcher. Its network announcement can name another port (e.g. 2000) that
  // doesn't take control commands: then use the control port (19010) when that one answers.
  const addAll = async (items) => {
    for (const it of items) {
      const prev = list.get(it.ip);
      if (prev && prev.type !== null) continue;
      let port = it.port;
      let id = await identify(it.ip, port, 1500);
      if (!id && port !== gsp.DEFAULT_PORT) {
        const id2 = await identify(it.ip, gsp.DEFAULT_PORT, 1500);
        if (id2) {
          id = id2;
          port = gsp.DEFAULT_PORT;
        }
      }
      if (prev && !id) continue;
      list.set(it.ip, {
        ip: it.ip,
        port,
        name: (id && id.name) || it.name || 'GoStream',
        model: (id && id.model) || 'GoStream',
        type: id && id.type !== undefined ? id.type : null,
        via: it.via,
      });
      push();
    }
  };
  await addAll(await mdnsSearch(1500));
  if (!opts || opts.scan !== false) await addAll(await scanSubnet(gsp.DEFAULT_PORT, opts && opts.onProgress));
  return Array.from(list.values());
}

module.exports = { findSwitchers, identify, mdnsSearch, scanSubnet, parseResponse, buildQuery, subnetHosts, MODELS };
