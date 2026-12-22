'use strict';
/*
 * GoStream Remote - Stream Deck plugin (Elgato Stream Deck app, SDK v2, Node 20).
 * Runs on any Windows or Mac computer with the Stream Deck app. Finds the GoStream Remote
 * booth computer on the network (or uses the address typed in the key settings) and controls
 * the switcher and PTZ cameras through it. Keys light up like the switcher: red = live,
 * green = preview.
 * No dependencies: the Stream Deck connection is a small built-in WebSocket client.
 */
const net = require('net');
const crypto = require('crypto');
const http = require('http');
const dgram = require('dgram');

const P = 'com.sbranha.gostreamremote.';
const BOOTH_PORT = 8733;
const DISCOVERY_PORT = 47833;

// ---------------------------------------------------------------- tiny WebSocket client
function wsConnect(port, onOpen, onMessage, onClose) {
  const key = crypto.randomBytes(16).toString('base64');
  const sock = net.connect({ host: '127.0.0.1', port });
  let buf = Buffer.alloc(0);
  let open = false;
  let frag = [];
  const api = {
    send(obj) {
      if (!open) return;
      const data = Buffer.from(JSON.stringify(obj));
      const mask = crypto.randomBytes(4);
      let head;
      if (data.length < 126) head = Buffer.from([0x81, 0x80 | data.length]);
      else if (data.length < 65536) {
        head = Buffer.alloc(4);
        head[0] = 0x81;
        head[1] = 0x80 | 126;
        head.writeUInt16BE(data.length, 2);
      } else {
        head = Buffer.alloc(10);
        head[0] = 0x81;
        head[1] = 0x80 | 127;
        head.writeBigUInt64BE(BigInt(data.length), 2);
      }
      for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
      sock.write(Buffer.concat([head, mask, data]));
    },
  };
  function control(op, payload) {
    const mask = crypto.randomBytes(4);
    const p = Buffer.from(payload || []);
    for (let i = 0; i < p.length; i++) p[i] ^= mask[i & 3];
    sock.write(Buffer.concat([Buffer.from([0x80 | op, 0x80 | p.length]), mask, p]));
  }
  sock.on('connect', () =>
    sock.write(
      'GET / HTTP/1.1\r\nHost: 127.0.0.1:' + port + '\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
        'Sec-WebSocket-Key: ' + key + '\r\nSec-WebSocket-Version: 13\r\n\r\n'
    )
  );
  sock.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    if (!open) {
      const end = buf.indexOf('\r\n\r\n');
      if (end < 0) return;
      const head = buf.subarray(0, end).toString();
      buf = buf.subarray(end + 4);
      if (!/^HTTP\/1\.1 101/.test(head)) return sock.destroy();
      open = true;
      onOpen(api);
    }
    for (;;) {
      if (buf.length < 2) return;
      const fin = buf[0] & 0x80;
      const op = buf[0] & 0x0f;
      const masked = buf[1] & 0x80;
      let len = buf[1] & 0x7f;
      let off = 2;
      if (len === 126) {
        if (buf.length < 4) return;
        len = buf.readUInt16BE(2);
        off = 4;
      } else if (len === 127) {
        if (buf.length < 10) return;
        len = Number(buf.readBigUInt64BE(2));
        off = 10;
      }
      const mk = masked ? buf.subarray(off, off + 4) : null;
      if (masked) off += 4;
      if (buf.length < off + len) return;
      const payload = Buffer.from(buf.subarray(off, off + len));
      buf = buf.subarray(off + len);
      if (mk) for (let i = 0; i < payload.length; i++) payload[i] ^= mk[i & 3];
      if (op === 9) control(0xa, payload);
      else if (op === 8) {
        sock.end();
        return;
      } else if (op === 1 || op === 0) {
        frag.push(payload);
        if (fin) {
          const text = Buffer.concat(frag).toString('utf8');
          frag = [];
          try {
            onMessage(JSON.parse(text));
          } catch (e) {
            /* ignore bad messages */
          }
        }
      }
    }
  });
  sock.on('error', () => {});
  sock.on('close', () => onClose && onClose());
  return api;
}

// ---------------------------------------------------------------- booth computer connection
const booth = {
  address: null,
  port: BOOTH_PORT,
  name: '',
  online: false, // booth reachable
  switcher: false, // booth connected to the switcher
  pin: '',
  manual: '', // address typed in the settings
  cache: new Map(), // latest GoStream values, key "id" or "id|index"
  store: {}, // shared settings: cameras, saved layouts, web pages...
  req: null,
  found: new Map(),
  gfx: null, // Graphics: groups, graphics, countdowns, sequences, rundown
};
const INDEXED_HINT = /^(keyOnAir|dskOnAir|longName|liveStreamOutputStatus|browser|mediaPlayer|multiSourceWindow\w+|audioMixer\w+|multiViewWindowsSourceList)$/;
const keyOf = (m) => (INDEXED_HINT.test(m.id) && Array.isArray(m.value) && m.value.length >= 2 ? m.id + '|' + JSON.stringify(m.value[0]) : m.id);
const val = (id, idx) => {
  const m = booth.cache.get(idx === undefined ? id : id + '|' + JSON.stringify(idx));
  return m ? m.value : null;
};

function post(cmd) {
  if (!booth.address) return;
  const body = JSON.stringify(cmd);
  const req = http.request({
    host: booth.address,
    port: booth.port,
    path: '/api/cmd',
    method: 'POST',
    timeout: 3000,
    headers: { 'Content-Type': 'application/json', 'X-GSR': '1', 'X-PIN': booth.pin, 'Content-Length': Buffer.byteLength(body) },
  });
  req.on('error', () => {});
  req.on('timeout', () => req.destroy());
  req.end(body);
}
const gsp = (id, t, value) => post({ type: 'gsp', id, t, value });
const gfx = (c) => post(Object.assign({ type: 'gfx' }, c));
const gfxLayers = () => (booth.gfx && booth.gfx.layers) || [];
const gfxGroups = () => [...new Set(gfxLayers().map((x) => x.group).filter(Boolean))];
const gfxNow = () => Date.now() + ((booth.gfx && booth.gfx.now - booth.gfxAt) || 0);
function gfxLeft(L) {
  const c = L.cd;
  if (c.mode === 'up') return c.running ? gfxNow() - c.startAt : c.left;
  return c.running ? Math.max(0, c.endAt - gfxNow()) : c.left;
}
function fmtMs(ms, up) {
  const t = Math.max(0, up ? Math.floor(ms / 1000) : Math.ceil(ms / 1000));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(s).padStart(2, '0');
}
const get = (id, value) => gsp(id, 'get', value);
const setStore = (key, value) => {
  booth.store[key] = value;
  post({ type: 'store', key, value });
};

function probe(address, port) {
  return new Promise((resolve) => {
    const r = http.get({ host: address, port, path: '/api/info', timeout: 1500 }, (res) => {
      let b = '';
      res.on('data', (c) => (b += c));
      res.on('end', () => {
        try {
          const i = JSON.parse(b);
          resolve(i && i.app === 'gostream-remote' ? i : null);
        } catch (e) {
          resolve(null);
        }
      });
    });
    r.on('timeout', () => r.destroy());
    r.on('error', () => resolve(null));
  });
}

// Listen for booth computers announcing themselves (same discovery as the desktop and Android apps)
let udp = null;
function startDiscovery() {
  if (udp) return;
  udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  udp.on('error', () => {});
  udp.on('message', (msg, rinfo) => {
    let info;
    try {
      info = JSON.parse(msg.toString());
    } catch (e) {
      return;
    }
    if (!info || info.app !== 'gostream-remote' || !info.port) return;
    booth.found.set(rinfo.address + ':' + info.port, { address: rinfo.address, port: Number(info.port), name: String(info.name || 'Booth'), seen: Date.now() });
  });
  udp.bind(DISCOVERY_PORT, () => {
    try {
      udp.setBroadcast(true);
    } catch (e) {}
    const q = () => {
      try {
        udp.send(Buffer.from('GSREMOTE_DISCOVER'), DISCOVERY_PORT, '255.255.255.255', () => {});
      } catch (e) {}
    };
    q();
    setInterval(q, 5000);
  });
}

async function findBooth() {
  if (booth.manual) {
    const [a, p] = booth.manual.split(':');
    const port = Number(p) || BOOTH_PORT;
    const info = await probe(a, port);
    return info ? { address: a, port, name: info.name } : null;
  }
  const local = await probe('127.0.0.1', BOOTH_PORT);
  if (local) return { address: '127.0.0.1', port: BOOTH_PORT, name: local.name };
  for (const h of booth.found.values()) {
    const info = await probe(h.address, h.port);
    if (info) return { address: h.address, port: h.port, name: info.name };
  }
  return null;
}

let connecting = false;
async function connectBooth() {
  if (connecting) return;
  connecting = true;
  if (booth.req) {
    booth.req.destroy();
    booth.req = null;
  }
  const b = await findBooth();
  connecting = false;
  if (!b) {
    booth.online = false;
    booth.switcher = false;
    renderAll();
    setTimeout(connectBooth, 3000);
    return;
  }
  Object.assign(booth, b);
  const path = '/api/events' + (booth.pin ? '?pin=' + encodeURIComponent(booth.pin) : '');
  const req = http.get({ host: booth.address, port: booth.port, path }, (res) => {
    if (res.statusCode !== 200) {
      res.resume();
      booth.online = false;
      renderAll();
      setTimeout(connectBooth, 5000);
      return;
    }
    booth.online = true;
    booth.cache.clear();
    let text = '';
    res.setEncoding('utf8');
    res.on('data', (c) => {
      text += c;
      let i;
      while ((i = text.indexOf('\n\n')) >= 0) {
        const block = text.slice(0, i);
        text = text.slice(i + 2);
        const ev = (block.match(/^event: (.*)$/m) || [])[1];
        const data = (block.match(/^data: (.*)$/m) || [])[1];
        if (ev && data) {
          try {
            onBoothEvent(ev, JSON.parse(data));
          } catch (e) {}
        }
      }
    });
    res.on('end', () => {
      booth.online = false;
      booth.switcher = false;
      renderAll();
      setTimeout(connectBooth, 2000);
    });
  });
  req.on('error', () => {
    booth.online = false;
    renderAll();
    setTimeout(connectBooth, 3000);
  });
  booth.req = req;
}

let renderTimer = null;
function renderSoon() {
  if (renderTimer) return;
  renderTimer = setTimeout(() => {
    renderTimer = null;
    renderAll();
  }, 40);
}

function onBoothEvent(ev, d) {
  if (ev === 'gsp') {
    if (d.type !== 'set') booth.cache.set(keyOf(d), d);
    if (d.id === 'inputList' && Array.isArray(d.value)) d.value.forEach((x) => typeof x === 'number' && get('longName', [x]));
    if (d.id === 'keyCount') for (let i = 0; i < (+d.value[0] || 0); i++) get('keyOnAir', [i]);
    if (d.id === 'dskCount') for (let i = 0; i < (+d.value[0] || 0); i++) get('dskOnAir', [i]);
    if (d.id === 'multiSourceWindowSourceList' && Array.isArray(d.value)) d.value.forEach((x) => typeof x === 'number' && get('longName', [x]));
    renderSoon();
  } else if (ev === 'status') {
    const was = booth.switcher;
    booth.switcher = !!d.connected;
    booth.switcherIp = d.ip || '';
    if (booth.switcher && !was) syncSwitcher();
    renderSoon();
  } else if (ev === 'gfx') {
    booth.gfx = d;
    booth.gfxAt = Date.now();
    renderSoon();
    refreshInspector();
  } else if (ev === 'store') {
    if (d.all) booth.store = d.all;
    else if (d.value === null) delete booth.store[d.key];
    else booth.store[d.key] = d.value;
    renderSoon();
    refreshInspector();
  }
}

function syncSwitcher() {
  ['inputList', 'pgmIndex', 'pvwIndex', 'transitionStatus', 'ftbStatus', 'keyCount', 'dskCount', 'recordStatus', 'multiSourceWindowSourceList', 'multiSourceWindowCount'].forEach((id) => get(id));
  [0, 1, 2].forEach((i) => get('liveStreamOutputStatus', [i]));
  [0, 1].forEach((i) => get('mediaPlayer', [i]));
  get('browser', [0]);
  for (let w = 0; w < 4; w++)
    ['Enable', 'Source', 'XPosition', 'YPosition', 'Size', 'CropLeft', 'CropRight', 'CropTop', 'CropBottom', 'CornerRadius', 'BorderWidth', 'BorderHue', 'BorderSaturation', 'BorderBrightness'].forEach((f) =>
      get('multiSourceWindow' + f, [w])
    );
}

// ---------------------------------------------------------------- switcher state helpers
const ids = () => (val('inputList') || []).filter((x) => typeof x === 'number');
const nameOf = (id) => {
  const v = val('longName', id);
  return v && v[1] ? String(v[1]) : 'Source ' + id;
};
const sources = () => ids().map((id, i) => ({ v: i, l: nameOf(id) }));
const first = (v, d) => (v && v.length ? v[0] : d);
const pgmId = () => first(val('pgmIndex'));
const pvwId = () => first(val('pvwIndex'));
const keyOn = (kind, n) => {
  const v = val(kind === 'dsk' ? 'dskOnAir' : 'keyOnAir', n);
  return !!(v && v[1]);
};
const recState = () => +first(val('recordStatus'), 0) || 0; // 0 off, 1 program, 2 ISO
const isLive = () => [0, 1, 2].some((i) => {
  const v = val('liveStreamOutputStatus', i);
  return v && (+v[1] === 1 || +v[1] === 2);
});
const ftbOn = () => +first(val('ftbStatus'), 0) !== 0;
const transitioning = () => +first(val('transitionStatus'), 0) === 1;
const browserUrl = () => {
  const v = val('browser', 0);
  return v && v[1] ? String(v[1]) : '';
};
const cams = () => (Array.isArray(booth.store['gsr-cameras']) ? booth.store['gsr-cameras'] : []);
const webPages = () => (Array.isArray(booth.store['gsr-webpages']) ? booth.store['gsr-webpages'] : []);
// A key's camera: the one picked in its settings, or (ready-made profile) the Nth camera, or the first (follow keys: the first auto-tracking one)
function pickCam(s, tracking) {
  const list = cams();
  if (s && s.cam !== undefined && s.cam !== '') {
    const c = list.find((x) => x.id === +s.cam);
    if (c) return c;
  }
  if (s && s.camIdx !== undefined && list[+s.camIdx]) return list[+s.camIdx];
  return tracking ? list.find((x) => x.track) || list[0] : list[0];
}
const scenesList = () => (Array.isArray(booth.store['gsr-scenes']) ? booth.store['gsr-scenes'] : []);
const savedLayouts = () => (Array.isArray(booth.store['gsr-mspresets']) ? booth.store['gsr-mspresets'] : []);
const userName = (i) => {
  // names typed in GoStream Remote (Layout > Rename sources) for this switcher
  const lay = booth.store['gsr-layout-' + (booth.switcherIp || '')];
  return lay && lay.names && lay.names[i];
};

// ---------------------------------------------------------------- cameras (same commands as the app)
const PROTOS = { ptzo_udp: { port: 1259, t: 'udp' }, ptzo_tcp: { port: 5678, t: 'tcp' }, sony: { port: 52381, t: 'udp', hdr: true } };
let viscaSeq = 0;
function visca(cam, cmd) {
  const p = PROTOS[cam.proto] || PROTOS.ptzo_udp;
  let bytes = cmd;
  if (p.hdr) {
    viscaSeq = (viscaSeq + 1) >>> 0;
    bytes = [1, 0, (cmd.length >> 8) & 255, cmd.length & 255, (viscaSeq >>> 24) & 255, (viscaSeq >> 16) & 255, (viscaSeq >> 8) & 255, viscaSeq & 255, ...cmd];
  }
  post({ type: 'visca', ip: cam.ip, port: p.port, proto: p.t, bytes });
}
const recall = (n) => [0x81, 1, 4, 0x3f, 2, n, 0xff];
const storePreset = (n) => [0x81, 1, 4, 0x3f, 1, n, 0xff];
function setTracking(camId, on) {
  const list = cams().map((c) => Object.assign({}, c));
  const c = list.find((x) => x.id === camId);
  if (!c) return;
  c.tracking = on;
  if (c.trackCmd === 'http') post({ type: 'camhttp', ip: c.ip, path: '/cgi-bin/ptzctrl.cgi?post_image_value&autotrack&' + (on ? 2 : 3) });
  else visca(c, recall(on ? 150 : 151));
  setStore('gsr-cameras', list);
}

// ---------------------------------------------------------------- Multi Source layouts
const W = (x, y, size, on = true, crop) => ({ x, y, size, on, crop: crop || { l: 0, r: 0, t: 0, b: 0 } });
const QUICK = [
  ['Side by side', [W(-8, 0, 48), W(8, 0, 48), W(0, 0, 30, false), W(0, 0, 30, false)]],
  ['Two left + large', [W(-10, 4, 32), W(-10, -4, 32), W(5.5, 0, 62), W(0, 0, 30, false)]],
  ['Large + three right', [W(-4.5, 0, 64), W(11, 5, 26), W(11, 0, 26), W(11, -5, 26)]],
  ['Four across', [W(-12, 0, 23), W(-4, 0, 23), W(4, 0, 23), W(12, 0, 23)]],
  ['Large + small', [W(-4, 0, 66), W(11, 0, 30), W(0, 0, 30, false), W(0, 0, 30, false)]],
  ['Small + large', [W(-11, 0, 30), W(4, 0, 66), W(0, 0, 30, false), W(0, 0, 30, false)]],
  ['Three across', [W(-10.5, 0, 31), W(0, 0, 31), W(10.5, 0, 31), W(0, 0, 30, false)]],
  ['Quad', [W(-8, 4.5, 48), W(8, 4.5, 48), W(-8, -4.5, 48), W(8, -4.5, 48)]],
  ['Three left + large', [W(-11, 5, 26), W(-11, 0, 26), W(-11, -5, 26), W(4.5, 0, 64)]],
  ['Full + corner PiP', [W(0, 0, 100), W(-11.5, 6, 25), W(0, 0, 30, false), W(0, 0, 30, false)]],
  ['Side by side, cropped', [W(-8, 0, 70, true, { l: 15, r: 15, t: 0, b: 0 }), W(8, 0, 70, true, { l: 15, r: 15, t: 0, b: 0 }), W(0, 0, 30, false), W(0, 0, 30, false)]],
  ['Large + two right', [W(-4.5, 0, 64), W(10.5, 4.5, 32), W(10.5, -4.5, 32), W(0, 0, 30, false)]],
];
function applyLayout(sel) {
  const msIds = (val('multiSourceWindowSourceList') || []).filter((x) => typeof x === 'number');
  // The switcher counts Y downward; layouts are written with Y upward like the app
  const set = (f, w, v) => gsp('multiSourceWindow' + f, 'set', [w, f === 'YPosition' ? -v || 0 : v]);
  if (String(sel).startsWith('q')) {
    const q = QUICK[+String(sel).slice(1)];
    if (!q) return false;
    q[1].forEach((w, i) => {
      set('Enable', i, w.on ? 1 : 0);
      set('Size', i, w.size);
      set('XPosition', i, w.x);
      set('YPosition', i, w.y);
      set('CropLeft', i, w.crop.l);
      set('CropRight', i, w.crop.r);
      set('CropTop', i, w.crop.t);
      set('CropBottom', i, w.crop.b);
    });
    return true;
  }
  const p = savedLayouts()[+String(sel).slice(1)];
  if (!p || !Array.isArray(p.wins)) return false;
  p.wins.forEach((w, i) => {
    set('Enable', i, w.on ? 1 : 0);
    if (w.srcId !== undefined && w.srcId !== null) set('Source', i, w.srcId);
    else if (msIds[w.src] !== undefined) set('Source', i, msIds[w.src]);
    set('Size', i, w.size);
    set('XPosition', i, w.x);
    set('YPosition', i, w.y);
    if (w.crop) {
      set('CropLeft', i, w.crop.l);
      set('CropRight', i, w.crop.r);
      set('CropTop', i, w.crop.t);
      set('CropBottom', i, w.crop.b);
    }
    [['CornerRadius', 'radius'], ['BorderWidth', 'bw'], ['BorderHue', 'bh'], ['BorderSaturation', 'bs'], ['BorderBrightness', 'bb']].forEach(([f, k]) => w[k] !== undefined && set(f, i, w[k]));
  });
  return true;
}

// ---------------------------------------------------------------- scenes (same steps, same order as the app)
function runScene(sc) {
  if (!sc) return false;
  if (sc.layout) {
    if (String(sc.layout).startsWith('★ ')) {
      const k = savedLayouts().findIndex((p) => p.name === String(sc.layout).slice(2));
      if (k >= 0) applyLayout('s' + k);
    } else {
      const k = QUICK.findIndex((q) => q[0] === sc.layout);
      if (k >= 0) applyLayout('q' + k);
    }
  }
  if (sc.pvw !== '' && sc.pvw !== undefined && sc.pvw !== null) {
    const id = ids()[+sc.pvw];
    if (id !== undefined) gsp('pvwIndex', 'set', [id]);
  }
  const c = cams().find((x) => x.id === +sc.cam);
  if (c && sc.track === 'off') setTracking(c.id, false);
  if (c && +sc.preset > 0) visca(c, recall(+sc.preset));
  if (c && sc.track === 'on') setTracking(c.id, true);
  const pg = webPages()[+sc.page];
  if (sc.page !== '' && sc.page !== undefined && pg) {
    const players = [0, 1].map((i) => val('mediaPlayer', i));
    if (!players.some((v) => v && v[1] === 'Browser')) gsp('mediaPlayer', 'set', [1, 'Browser', 0]);
    gsp('browser', 'set', [0, pg.url]);
  }
  if (sc.dsk) {
    const [n, on] = String(sc.dsk).split(':');
    gsp('dskOnAir', 'set', [+n, on === '1']);
  }
  if (sc.take === 'cut' || sc.take === 'auto') setTimeout(() => gsp(sc.take === 'cut' ? 'cutTransition' : 'autoTransition', 'set', []), 350);
  return true;
}

// ---------------------------------------------------------------- key pictures
const COL = { idle: '#1F252D', pgm: '#C92A2F', pvw: '#2FB774', amber: '#F2A93B', white: '#E8EAED', off: '#3A3F46', dim: '#262C35' };
const escXml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
function wrap(text, max) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  words.forEach((w) => {
    if ((cur + ' ' + w).trim().length > max && cur) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + ' ' + w).trim();
  });
  if (cur) lines.push(cur);
  return lines.slice(0, 3).map((l) => (l.length > max + 2 ? l.slice(0, max + 1) + '…' : l));
}
function keySvg({ top, label, bg, fg, ring }) {
  const lines = wrap(label || '', 9);
  const size = lines.some((l) => l.length > 7) ? 22 : 27;
  const y0 = 80 - ((lines.length - 1) * (size + 4)) / 2;
  const txt = lines.map((l, i) => `<text x="72" y="${y0 + i * (size + 4)}" font-size="${size}" font-weight="700" text-anchor="middle" fill="${fg}" font-family="Arial, Helvetica, sans-serif">${escXml(l)}</text>`).join('');
  const t = top ? `<text x="72" y="28" font-size="17" font-weight="700" text-anchor="middle" fill="${fg}" fill-opacity="0.75" font-family="Arial, Helvetica, sans-serif" letter-spacing="1">${escXml(top)}</text>` : '';
  const r = ring ? `<rect x="5" y="5" width="134" height="134" rx="14" fill="none" stroke="${ring}" stroke-width="6"/>` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144"><rect width="144" height="144" fill="${bg}"/>${r}${t}${txt}</svg>`;
  return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
}
function look(action, s) {
  s = s || {};
  if (!booth.online) return { top: 'GOSTREAM', label: 'Finding booth…', bg: COL.off, fg: '#C3C8CF' };
  if (!booth.switcher && !/campreset|camfollow|^gfx/.test(action)) return { top: 'SWITCHER', label: 'Not connected', bg: COL.off, fg: '#C3C8CF' };
  const list = ids();
  switch (action) {
    case 'preview':
    case 'program': {
      const id = list[+s.src || 0];
      const name = s.label || userName(+s.src || 0) || (id !== undefined ? nameOf(id) : 'Input ' + ((+s.src || 0) + 1));
      const onPgm = id !== undefined && id === pgmId();
      const onPvw = id !== undefined && id === pvwId();
      const top = action === 'program' ? 'PROGRAM' : 'PREVIEW';
      if (onPgm) return { top, label: name, bg: COL.pgm, fg: '#FFFFFF' };
      if (onPvw) return { top, label: name, bg: COL.pvw, fg: '#06130C' };
      return { top, label: name, bg: COL.idle, fg: '#E8EAED' };
    }
    case 'cut':
      return { label: 'CUT', bg: COL.white, fg: '#0F1216' };
    case 'auto':
      return { label: 'AUTO', bg: transitioning() ? COL.pgm : COL.amber, fg: transitioning() ? '#FFFFFF' : '#1B1204' };
    case 'ftb':
      return ftbOn() ? { top: 'FADE', label: 'BLACK ON', bg: COL.pgm, fg: '#FFFFFF' } : { top: 'FADE TO', label: 'BLACK', bg: '#2A1517', fg: '#FFB3B5' };
    case 'key': {
      const kind = s.kind === 'dsk' ? 'dsk' : 'usk';
      const n = +s.n || 0;
      const on = keyOn(kind, n);
      const label = s.label || (kind === 'dsk' ? 'DSK ' : 'Key ') + (n + 1);
      return { top: on ? 'ON AIR' : 'OFF', label, bg: on ? COL.pgm : COL.idle, fg: on ? '#FFFFFF' : '#E8EAED' };
    }
    case 'record': {
      const r = recState();
      const mode = s.mode || 'pgm';
      if (mode === 'stop') return { top: r ? 'RECORDING' : 'RECORD', label: 'STOP', bg: r ? COL.white : COL.dim, fg: r ? '#0F1216' : '#8A929C' };
      const want = mode === 'iso' ? 2 : 1;
      const on = r === want;
      return { top: on ? '● REC' : 'RECORD', label: mode === 'iso' ? 'ISO' : 'Program', bg: on ? COL.pgm : r ? COL.dim : COL.idle, fg: on ? '#FFFFFF' : r ? '#8A929C' : '#E8EAED' };
    }
    case 'live':
      return isLive() ? { top: '● LIVE', label: 'Streaming', bg: COL.pgm, fg: '#FFFFFF' } : { top: 'STREAM', label: 'Go live', bg: COL.idle, fg: '#E8EAED' };
    case 'campreset': {
      const c = pickCam(s, false);
      if (!c) return { top: 'CAMERA', label: 'Add cameras in the app', bg: COL.off, fg: '#C3C8CF' };
      const presets = (booth.store['gsr-campresets'] || {})[c.id] || {};
      const n = +s.preset || 1;
      return { top: c.name, label: s.label || 'Preset ' + n, bg: presets[n] ? '#1D3557' : COL.idle, fg: '#E8EAED' };
    }
    case 'camfollow': {
      const c = pickCam(s, true);
      if (!c) return { top: 'FOLLOW', label: 'Add cameras in the app', bg: COL.off, fg: '#C3C8CF' };
      return c.tracking ? { top: c.name, label: 'Following', bg: COL.pvw, fg: '#06130C' } : { top: c.name, label: 'Follow', bg: COL.idle, fg: '#E8EAED' };
    }
    case 'lowerthird': {
      const p = webPages()[+s.page || 0];
      if (!p) return { top: 'LOWER THIRD', label: 'Save pages in the app', bg: COL.off, fg: '#C3C8CF' };
      const on = p.url === browserUrl();
      return { top: on ? 'SHOWING' : 'LOWER THIRD', label: p.name, bg: on ? '#1D3557' : COL.idle, fg: '#E8EAED', ring: on ? COL.amber : null };
    }
    case 'scene': {
      const sc = scenesList()[+s.scene || 0];
      if (!sc) return { top: 'SCENE', label: 'Make scenes in the app', bg: COL.off, fg: '#C3C8CF' };
      return { top: 'SCENE', label: s.label || sc.name, bg: '#2B2152', fg: '#ECE6FF', ring: '#8E7CFF' };
    }
    // ----- Graphics (work without a switcher) -----
    case 'gfxgroup': {
      const g = s.group || gfxGroups()[0];
      const ls = gfxLayers().filter((x) => g && x.group === g);
      if (!ls.length) return { top: 'GROUP', label: 'Make groups in Graphics', bg: COL.off, fg: '#C3C8CF' };
      const on = ls.every((x) => x.on);
      return { top: on ? 'ON AIR' : 'GROUP', label: s.label || g, bg: on ? COL.pvw : COL.idle, fg: on ? '#06130C' : '#E8EAED', ring: on ? null : ls.some((x) => x.on) ? COL.amber : null };
    }
    case 'gfxtoggle': {
      const L = gfxLayers().find((x) => x.id === s.gfx);
      if (!L) return { top: 'GRAPHIC', label: 'Pick a graphic', bg: COL.off, fg: '#C3C8CF' };
      return { top: L.on ? 'ON AIR' : 'GRAPHIC', label: s.label || L.name, bg: L.on ? COL.pvw : COL.idle, fg: L.on ? '#06130C' : '#E8EAED' };
    }
    case 'gfxcd': {
      const L = gfxLayers().find((x) => x.id === s.gfx && (x.kind === 'countdown' || x.kind === 'score'));
      if (!L) return { top: 'COUNTDOWN', label: 'Pick a countdown', bg: COL.off, fg: '#C3C8CF' };
      const mode = s.mode || 'toggle';
      const left = fmtMs(gfxLeft(L), L.cd.mode === 'up');
      const top = { toggle: L.cd.running ? 'PAUSE' : 'START', start: 'START', pause: 'PAUSE', reset: 'RESET', add: '+1 MIN' }[mode] || 'COUNTDOWN';
      return { top, label: left, bg: L.cd.running ? COL.pvw : COL.idle, fg: L.cd.running ? '#06130C' : '#E8EAED' };
    }
    case 'gfxseq': {
      const q = ((booth.gfx && booth.gfx.seqs) || []).find((x) => x.id === s.seq);
      if (!q) return { top: 'SEQUENCE', label: 'Make sequences in Graphics', bg: COL.off, fg: '#C3C8CF' };
      return { top: 'SEQUENCE', label: s.label || q.name, bg: '#2B2152', fg: '#ECE6FF', ring: '#8E7CFF' };
    }
    case 'gfxclear': {
      const paused = booth.gfx && booth.gfx.page && booth.gfx.page.paused;
      if (s.mode === 'resume') return paused ? { top: 'PAUSED', label: 'Resume', bg: COL.amber, fg: '#1B1204' } : { top: 'AUTOMATION', label: 'Running', bg: COL.idle, fg: '#8A929C' };
      return paused ? { top: 'CLEARED', label: 'Clear all', bg: COL.pgm, fg: '#FFFFFF' } : { top: 'GRAPHICS', label: 'CLEAR ALL', bg: '#2A1517', fg: '#FFB3B5', ring: COL.pgm };
    }
    case 'gfxnext': {
      const dir = s.dir === 'prev' ? '◀' : '▶';
      if (!s.target || s.target === 'rundown') {
        const rd = (booth.gfx && booth.gfx.rundown) || { items: [], cur: -1 };
        if (!rd.items.length) return { top: 'RUNDOWN', label: 'Make a rundown in Graphics', bg: COL.off, fg: '#C3C8CF' };
        const nx = rd.items[s.dir === 'prev' ? rd.cur - 1 : rd.cur + 1];
        return { top: 'RUNDOWN ' + dir, label: nx ? nx.name : 'End', bg: COL.idle, fg: '#E8EAED' };
      }
      const L = gfxLayers().find((x) => x.id === s.target);
      if (!L || !L.items.length) return { top: 'LIST', label: 'Pick a list', bg: COL.off, fg: '#C3C8CF' };
      const it = L.items[s.dir === 'prev' ? L.idx - 1 : L.idx + 1];
      return { top: (L.name || 'LIST').slice(0, 10).toUpperCase() + ' ' + dir, label: it ? it.a : 'End', bg: COL.idle, fg: '#E8EAED' };
    }
    case 'mslayout': {
      const sel = String(s.layout || 'q0');
      const name = sel.startsWith('q') ? (QUICK[+sel.slice(1)] || [])[0] : (savedLayouts()[+sel.slice(1)] || {}).name;
      return { top: 'LAYOUT', label: s.label || name || 'Pick a layout', bg: COL.idle, fg: '#E8EAED' };
    }
  }
  return { label: '?', bg: COL.off, fg: '#FFFFFF' };
}

// ---------------------------------------------------------------- Stream Deck side
const args = {};
for (let i = 2; i < process.argv.length - 1; i++) if (process.argv[i].startsWith('-')) args[process.argv[i].replace(/^-+/, '')] = process.argv[i + 1];
const keys = new Map(); // context -> { action, settings }
const lastImage = new Map();
const pressedAt = new Map();
let sd = null;

const actionName = (uuid) => String(uuid || '').replace(P, '');
function renderKey(ctx) {
  const k = keys.get(ctx);
  if (!k || !sd) return;
  const img = keySvg(look(k.action, k.settings));
  if (lastImage.get(ctx) === img) return;
  lastImage.set(ctx, img);
  sd.send({ event: 'setImage', context: ctx, payload: { image: img, target: 0 } });
}
function renderAll() {
  keys.forEach((_, ctx) => renderKey(ctx));
}

function listsFor() {
  return {
    status: !booth.online
      ? 'Looking for the GoStream Remote booth computer…'
      : booth.switcher
        ? 'Connected: ' + booth.name + ' (' + booth.address + ':' + booth.port + ')'
        : 'Booth computer found (' + booth.name + '), but it is not connected to a switcher',
    sources: sources(),
    keyCount: +first(val('keyCount'), 1) || 1,
    dskCount: +first(val('dskCount'), 2) || 2,
    cams: cams().map((c) => ({ v: c.id, l: c.name + (c.track ? ' (auto-tracking)' : '') })),
    pages: webPages().map((p, i) => ({ v: i, l: p.name })),
    scenes: scenesList().map((p, i) => ({ v: i, l: p.name })),
    layouts: [
      ...savedLayouts().map((p, i) => ({ v: 's' + i, l: 'Saved: ' + p.name })),
      ...QUICK.map((q, i) => ({ v: 'q' + i, l: 'Quick: ' + q[0] })),
    ],
    gfxGroups: gfxGroups().map((g) => ({ v: g, l: g })),
    gfxLayers: gfxLayers().map((x) => ({ v: x.id, l: x.name })),
    gfxCds: gfxLayers().filter((x) => x.kind === 'countdown' || x.kind === 'score').map((x) => ({ v: x.id, l: x.name })),
    gfxSeqs: ((booth.gfx && booth.gfx.seqs) || []).map((x) => ({ v: x.id, l: x.name })),
    gfxLists: [{ v: 'rundown', l: 'The rundown' }, ...gfxLayers().filter((x) => x.items.length && x.listMode !== 'cycle' && (x.kind === 'lower' || x.kind === 'text')).map((x) => ({ v: x.id, l: 'List: ' + x.name }))],
    global: { address: booth.manual, pin: booth.pin },
  };
}
let inspector = null; // { action, context }
function refreshInspector() {
  if (inspector && sd) sd.send({ event: 'sendToPropertyInspector', action: inspector.action, context: inspector.context, payload: { type: 'lists', lists: listsFor() } });
}

function press(ctx, action, s) {
  s = s || {};
  if (!booth.online) return sd.send({ event: 'showAlert', context: ctx });
  const list = ids();
  switch (action) {
    case 'preview':
    case 'program': {
      const id = list[+s.src || 0];
      if (id === undefined) return sd.send({ event: 'showAlert', context: ctx });
      return gsp(action === 'program' ? 'pgmIndex' : 'pvwIndex', 'set', [id]);
    }
    case 'cut':
      return gsp('cutTransition', 'set', []);
    case 'auto':
      return gsp('autoTransition', 'set', []);
    case 'ftb':
      return gsp('ftb', 'set', []);
    case 'key': {
      const kind = s.kind === 'dsk' ? 'dsk' : 'usk';
      const n = +s.n || 0;
      return gsp(kind === 'dsk' ? 'dskOnAir' : 'keyOnAir', 'set', [n, !keyOn(kind, n)]);
    }
    case 'record': {
      const r = recState();
      const mode = s.mode || 'pgm';
      if (mode === 'stop' || (mode === 'pgm' && r === 1) || (mode === 'iso' && r === 2)) return r && gsp('recordStop', 'set', []);
      if (!r) return gsp('recordStart', 'set', [mode === 'iso' ? 1 : 0]);
      return sd.send({ event: 'showAlert', context: ctx });
    }
    case 'live':
      return gsp('live', 'set', []);
    case 'lowerthird': {
      const p = webPages()[+s.page || 0];
      if (!p) return sd.send({ event: 'showAlert', context: ctx });
      const players = [0, 1].map((i) => val('mediaPlayer', i));
      if (!players.some((v) => v && v[1] === 'Browser')) gsp('mediaPlayer', 'set', [1, 'Browser', 0]);
      gsp('browser', 'set', [0, p.url]);
      return sd.send({ event: 'showOk', context: ctx });
    }
    case 'scene':
      return runScene(scenesList()[+s.scene || 0]) ? sd.send({ event: 'showOk', context: ctx }) : sd.send({ event: 'showAlert', context: ctx });
    case 'mslayout':
      return applyLayout(s.layout || 'q0') ? sd.send({ event: 'showOk', context: ctx }) : sd.send({ event: 'showAlert', context: ctx });
    case 'camfollow': {
      const c = pickCam(s, true);
      if (!c) return sd.send({ event: 'showAlert', context: ctx });
      return setTracking(c.id, !c.tracking);
    }
    // ----- Graphics: press once to show, press again to hide -----
    case 'gfxgroup': {
      const g = s.group || gfxGroups()[0];
      if (!g) return sd.send({ event: 'showAlert', context: ctx });
      const ls = gfxLayers().filter((x) => x.group === g);
      return gfx({ op: 'group', group: g, on: !ls.every((x) => x.on), start: true });
    }
    case 'gfxtoggle':
      if (!gfxLayers().some((x) => x.id === s.gfx)) return sd.send({ event: 'showAlert', context: ctx });
      return gfx({ op: 'toggle', id: s.gfx, start: true });
    case 'gfxcd': {
      const L = gfxLayers().find((x) => x.id === s.gfx);
      if (!L) return sd.send({ event: 'showAlert', context: ctx });
      const mode = s.mode || 'toggle';
      const action = mode === 'toggle' ? (L.cd.running ? 'pause' : 'start') : mode;
      return gfx({ op: 'cd', id: L.id, action, seconds: 60 });
    }
    case 'gfxclear':
      return gfx({ op: s.mode === 'resume' ? 'resume' : 'clearAll' });
    case 'gfxseq':
      if (!s.seq) return sd.send({ event: 'showAlert', context: ctx });
      return gfx({ op: 'seqRun', id: s.seq });
    case 'gfxnext':
      if (!s.target || s.target === 'rundown') return gfx({ op: 'rd', action: s.dir === 'prev' ? 'prev' : 'next' });
      return gfx({ op: 'item', id: s.target, action: s.dir === 'prev' ? 'prev' : 'next', show: true });
  }
}
// countdown keys show the time left
setInterval(() => {
  keys.forEach((k, ctx) => {
    if (k.action === 'gfxcd') renderKey(ctx);
  });
}, 500);

function onSd(m) {
  const action = actionName(m.action);
  const ctx = m.context;
  switch (m.event) {
    case 'willAppear':
      keys.set(ctx, { action, settings: (m.payload && m.payload.settings) || {} });
      lastImage.delete(ctx);
      renderKey(ctx);
      break;
    case 'willDisappear':
      keys.delete(ctx);
      lastImage.delete(ctx);
      break;
    case 'didReceiveSettings':
      if (keys.has(ctx)) keys.get(ctx).settings = (m.payload && m.payload.settings) || {};
      renderKey(ctx);
      break;
    case 'keyDown':
      pressedAt.set(ctx, Date.now());
      if (action !== 'campreset') press(ctx, action, m.payload && m.payload.settings);
      break;
    case 'keyUp':
      if (action === 'campreset') {
        const held = Date.now() - (pressedAt.get(ctx) || Date.now());
        const s = (m.payload && m.payload.settings) || {};
        const c = pickCam(s, false);
        if (!c || !booth.online) {
          sd.send({ event: 'showAlert', context: ctx });
          break;
        }
        const n = Math.max(1, Math.min(254, +s.preset || 1));
        if (held >= 1000) {
          visca(c, storePreset(n));
          const all = Object.assign({}, booth.store['gsr-campresets'] || {});
          all[c.id] = Object.assign({}, all[c.id] || {}, { [n]: 1 });
          setStore('gsr-campresets', all);
          sd.send({ event: 'showOk', context: ctx });
        } else {
          if (c.track && c.tracking) setTracking(c.id, false); // moving the camera by hand stops following, like in the app
          visca(c, recall(n));
        }
      }
      pressedAt.delete(ctx);
      break;
    case 'propertyInspectorDidAppear':
      inspector = { action: m.action, context: ctx };
      refreshInspector();
      break;
    case 'propertyInspectorDidDisappear':
      if (inspector && inspector.context === ctx) inspector = null;
      break;
    case 'sendToPlugin':
      if (m.payload && m.payload.type === 'hello') {
        inspector = { action: m.action, context: ctx };
        refreshInspector();
      }
      break;
    case 'didReceiveGlobalSettings': {
      const g = (m.payload && m.payload.settings) || {};
      const manual = String(g.address || '').trim();
      const pin = String(g.pin || '').replace(/\D/g, '');
      if (manual !== booth.manual || pin !== booth.pin) {
        booth.manual = /^[a-zA-Z0-9.\-]+(:\d+)?$/.test(manual) ? manual : '';
        booth.pin = pin;
        connectBooth();
      }
      break;
    }
  }
}

if (require.main === module) {
  if (!args.port) {
    console.error('Start this from the Stream Deck app.');
    process.exit(1);
  }
  const start = () =>
    wsConnect(
      Number(args.port),
      (api) => {
        sd = api;
        sd.send({ event: args.registerEvent, uuid: args.pluginUUID });
        sd.send({ event: 'getGlobalSettings', context: args.pluginUUID });
        renderAll();
      },
      onSd,
      () => {
        sd = null;
        setTimeout(start, 2000);
      }
    );
  start();
  startDiscovery();
  setTimeout(connectBooth, 800);
  setInterval(() => booth.store['gsr-cameras'] && renderAll(), 5000);
}

module.exports = { keySvg, look, wsConnect, booth, onBoothEvent, press, applyLayout, QUICK };
