'use strict';
/*
 * A pretend GoStream switcher that speaks the real GoStream protocol over TCP.
 * Used by the tests (and handy for trying the app without a switcher):
 *   node test/fake-gostream.js [port]
 * Source ids here are made up for testing; real switchers report their own.
 */
const net = require('net');
const gsp = require('../src/gsp');

function createFake(opts) {
  opts = opts || {};
  const IN = [1, 2, 3, 4, 4001, 4002, 4003, 4004, 5001, 5002, 6001];
  const NAMES = { 1: 'In 1', 2: 'In 2', 3: 'In 3', 4: 'In 4', 4001: 'AUX 1', 4002: 'AUX 2', 4003: 'AUX 3', 4004: 'AUX 4', 5001: 'MP 1', 5002: 'MP 2', 6001: 'Multi Source', 7001: 'Mic 1', 7002: 'Mic 2', 9001: 'PGM', 9002: 'PVW', 8001: 'Color Bar', 8002: 'Black' };
  const AUDIO = [7001, 7002, 1, 2, 3, 4];
  const st = {
    deviceType: [opts.type === undefined ? 10 : opts.type],
    deviceName: [opts.name || 'Test GoStream'],
    version: ['2.1.0'],
    inputList: IN,
    pgmIndex: [1],
    pvwIndex: [2],
    transitionStyle: ['Mix'],
    transitionMixRate: [1],
    transitionDipRate: [1],
    transitionWipeRate: [1],
    transitionStatus: [0],
    keyCount: [1],
    dskCount: [2],
    ftbStatus: [0],
    recordStatus: [0],
    recordDuration: [0],
    isoRecordSupport: [1],
    recordISOChannelList: [1, 2, 3, 4, 9001],
    audioMixerInputSourceList: AUDIO,
    multiViewLayout: [0],
    multiViewWindowsSize: [13],
    multiViewWindows: [9002, 9001, 1, 2, 3, 4, 4001, 4002, 4003, 4004, 5001, 5002, 6001],
    metersEnable: Array(13).fill(0),
    markers: Array(13).fill(0),
    multiSourceWindowCount: [4],
    multiSourceWindowSourceList: [1, 2, 3, 4, 4001, 4002, 4003, 4004, 5001, 5002, 8001],
    multiSourceFillSourceList: [5001, 5002, 8001, 8002],
    multiSourceFillSource: [8002],
    multiSourcePlaceIn: ['Background'],
    outFormatList: ['1080p60', '1080p50', '1080p30'],
    outFormat: ['1080p60'],
    recordFormat: ['H.264'],
  };
  const idx = new Map(); // "id|index" -> value array (without the index)
  const setIdx = (id, i, v) => idx.set(id + '|' + JSON.stringify(i), v);
  // still slots point at pictures on the switcher's storage (path style differs from the FTP path on purpose)
  setIdx('still', 0, ['1.png']);
  // the pictures themselves, kept in the switcher's own memory (slot -> {name, data})
  const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');
  const pics = new Map([[0, { name: '1.png', data: opts.still0 || tinyPng }]]);
  for (let k = 0; k < 1; k++) setIdx('keyOnAir', k, [false]);
  for (let k = 0; k < 2; k++) setIdx('dskOnAir', k, [false]);
  for (let k = 0; k < 3; k++) setIdx('liveStreamOutputStatus', k, [0]);
  AUDIO.forEach((a) => {
    setIdx('audioMixerFader', a, [0]);
    setIdx('audioMixerEnable', a, [a > 7000 ? 1 : 2]);
  });
  [...IN, 7001, 7002, 9001, 9002, 8001, 8002].forEach((s) => setIdx('longName', s, [NAMES[s]]));
  // like the church's switcher: long names left as they came, short names (shown on the multiview) changed
  const SHORT = { 1: 'TBCAM', 2: 'CAM 1', 3: 'CAM 3', 4: 'KEYS', 5001: 'MP1', 5002: 'MP2', 6001: 'M/SRC' };
  IN.forEach((s) => setIdx('shortName', s, [SHORT[s] || NAMES[s].toUpperCase()]));
  for (let w = 0; w < 13; w++) setIdx('multiViewWindowsSourceList', w, [[9001, 9002, ...IN]]);
  const win0 = [
    { e: 1, s: 1, x: -16, y: 0, z: 48 },
    { e: 1, s: 2, x: 16, y: 0, z: 48 },
    { e: 0, s: 3, x: 0, y: 0, z: 30 },
    { e: 0, s: 4, x: 0, y: 0, z: 30 },
  ];
  win0.forEach((w, i) => {
    setIdx('multiSourceWindowEnable', i, [w.e]);
    setIdx('multiSourceWindowSource', i, [w.s]);
    setIdx('multiSourceWindowXPosition', i, [w.x]);
    setIdx('multiSourceWindowYPosition', i, [w.y]);
    setIdx('multiSourceWindowSize', i, [w.z]);
    ['CropLeft', 'CropRight', 'CropTop', 'CropBottom', 'CornerRadius', 'BorderWidth', 'BorderHue', 'BorderSaturation', 'BorderBrightness'].forEach((f) =>
      setIdx('multiSourceWindow' + f, i, [f === 'BorderWidth' ? 2 : f === 'BorderBrightness' ? 90 : 0])
    );
  });

  const clients = new Set();
  const received = [];
  const pushAll = (id, value) => clients.forEach((c) => c.write(gsp.encode(id, 'pus', value)));
  let liveOn = false;
  const t0 = Date.now();

  let tbFrom;
  let upIn = null; // picture being stored: {slot, name, size, parts}
  function handle(sock, m) {
    if (m.bin) {
      if (m.bin === 3 && upIn) upIn.parts.push(m.data);
      return;
    }
    received.push(m);
    const v = m.value || [];
    const reply = (id, value) => sock.write(gsp.encode(id, m.type === 'get' ? 'get' : 'pus', value));
    if (m.type === 'get') {
      if (gsp.INDEXED.has(m.id) && v.length) {
        const val = idx.get(m.id + '|' + JSON.stringify(v[0]));
        if (val) return reply(m.id, [v[0], ...val]);
        return reply(m.id, [v[0], 0]);
      }
      if (m.id === 'audioMeter') {
        const out = [];
        AUDIO.forEach((a) => out.push(a, -20 - Math.round(Math.random() * 20), -30, -22, -30));
        return reply('audioMeter', out);
      }
      if (m.id === 'stillData') {
        // send a still picture back the way the real switcher does: stillBegin, raw kind-3 pieces, stillEnd
        const pic = pics.get(+v[0]);
        if (!pic || pic.name !== String(v[1])) return;
        sock.write(gsp.encode('stillBegin', 'set', [+v[0], pic.name, pic.data.length]));
        for (let o = 0; o < pic.data.length; o += 30720) sock.write(gsp.encodeRaw(3, pic.data.subarray(o, o + 30720)));
        return sock.write(gsp.encode('stillEnd', 'set'));
      }
      if (m.id === 'recordDuration') return reply(m.id, [st.recordStatus[0] ? Math.round((Date.now() - t0) / 1000) : 0]);
      if (st[m.id]) return reply(m.id, st[m.id]);
      return reply(m.id, [0]);
    }
    // set
    switch (m.id) {
      case 'stillBegin':
        upIn = { slot: +v[0], name: String(v[1]), size: +v[2], parts: [] };
        return;
      case 'stillEnd': {
        if (!upIn) return;
        const data = Buffer.concat(upIn.parts);
        if (data.length === upIn.size) {
          pics.set(upIn.slot, { name: upIn.name, data });
          setIdx('still', upIn.slot, [upIn.name]);
          sock.write(gsp.encode('stillDataProgress', 'set', [upIn.slot, 100, 100]));
          pushAll('still', [upIn.slot, upIn.name]);
        }
        upIn = null;
        return;
      }
      case 'cutTransition': {
        const p = st.pgmIndex[0];
        st.pgmIndex = st.pvwIndex;
        st.pvwIndex = [p];
        pushAll('pgmIndex', st.pgmIndex);
        pushAll('pvwIndex', st.pvwIndex);
        return;
      }
      case 'autoTransition':
        pushAll('transitionStatus', [1]);
        setTimeout(() => {
          const p = st.pgmIndex[0];
          st.pgmIndex = st.pvwIndex;
          st.pvwIndex = [p];
          pushAll('pgmIndex', st.pgmIndex);
          pushAll('pvwIndex', st.pvwIndex);
          pushAll('transitionStatus', [0]);
        }, 200);
        return;
      case 'tBar': {
        // the T-bar position (0 top .. 256 bottom), like the real switcher: reaching the far end from
        // where the last transition finished takes the transition; the bar stays there
        const pos = Math.max(0, Math.min(256, +v[0] || 0));
        if (tbFrom === undefined) tbFrom = 0;
        if (Math.abs(pos - tbFrom) >= 256) {
          tbFrom = pos;
          const p = st.pgmIndex[0];
          st.pgmIndex = st.pvwIndex;
          st.pvwIndex = [p];
          pushAll('pgmIndex', st.pgmIndex);
          pushAll('pvwIndex', st.pvwIndex);
        }
        return pushAll('tBar', [pos]);
      }
      case 'ftb':
        st.ftbStatus = [st.ftbStatus[0] ? 0 : 2];
        return pushAll('ftbStatus', st.ftbStatus);
      case 'recordStart':
        st.recordStatus = [v[0] === 1 ? 2 : 1];
        return pushAll('recordStatus', st.recordStatus);
      case 'recordStop':
        st.recordStatus = [0];
        return pushAll('recordStatus', st.recordStatus);
      case 'live':
        liveOn = !liveOn;
        setIdx('liveStreamOutputStatus', 0, [liveOn ? 1 : 0]);
        return pushAll('liveStreamOutputStatus', [0, liveOn ? 1 : 0]);
      case 'metersEnable':
      case 'markers':
        st[m.id] = v;
        return pushAll(m.id, v);
      default:
        if (gsp.INDEXED.has(m.id) && v.length >= 2) {
          setIdx(m.id, v[0], v.slice(1));
          return pushAll(m.id, v);
        }
        st[m.id] = v;
        return pushAll(m.id, v);
    }
  }

  const server = net.createServer((sock) => {
    clients.add(sock);
    const parser = gsp.createParser();
    sock.on('data', (c) => parser.push(c).forEach((m) => handle(sock, m)));
    sock.on('error', () => {});
    sock.on('close', () => clients.delete(sock));
  });

  return {
    received,
    pics,
    state: st,
    listen(port) {
      return new Promise((r) => server.listen(port || 0, '127.0.0.1', () => r(server.address().port)));
    },
    close() {
      clients.forEach((c) => c.destroy());
      return new Promise((r) => server.close(() => r()));
    },
  };
}

if (require.main === module) {
  const f = createFake();
  f.listen(Number(process.argv[2]) || gsp.DEFAULT_PORT).then((p) => console.log('Pretend GoStream listening on 127.0.0.1:' + p));
}

module.exports = { createFake };
