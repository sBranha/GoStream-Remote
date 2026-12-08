'use strict';
/* Runs the real Stream Deck plugin against a pretend Stream Deck app, the booth server and a pretend GoStream. */
const test = require('node:test');
const assert = require('node:assert');
const net = require('net');
const crypto = require('crypto');
const path = require('path');
const { spawn } = require('child_process');
const { createHost } = require('../src/host');
const { createFake } = require('./fake-gostream');

const PLUGIN = path.join(__dirname, '..', 'streamdeck', 'com.sbranha.gostreamremote.sdPlugin', 'bin', 'plugin.js');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms) {
  const end = Date.now() + (ms || 5000);
  while (Date.now() < end) {
    const v = fn();
    if (v) return v;
    await wait(25);
  }
  return null;
}

/** Minimal WebSocket server standing in for the Stream Deck app. */
function fakeStreamDeck() {
  const got = [];
  let client = null;
  const server = net.createServer((sock) => {
    let buf = Buffer.alloc(0);
    let open = false;
    sock.on('data', (c) => {
      buf = Buffer.concat([buf, c]);
      if (!open) {
        const end = buf.indexOf('\r\n\r\n');
        if (end < 0) return;
        const key = (buf.subarray(0, end).toString().match(/Sec-WebSocket-Key: (.*)\r?\n?/i) || [])[1].trim();
        buf = buf.subarray(end + 4);
        const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
        sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
        open = true;
        client = sock;
      }
      while (buf.length >= 2) {
        let len = buf[1] & 0x7f;
        let off = 2;
        if (len === 126) {
          len = buf.readUInt16BE(2);
          off = 4;
        } else if (len === 127) {
          len = Number(buf.readBigUInt64BE(2));
          off = 10;
        }
        const mask = buf.subarray(off, off + 4);
        off += 4;
        if (buf.length < off + len) return;
        const p = Buffer.from(buf.subarray(off, off + len));
        buf = buf.subarray(off + len);
        for (let i = 0; i < p.length; i++) p[i] ^= mask[i & 3];
        try {
          got.push(JSON.parse(p.toString()));
        } catch (e) {}
      }
    });
    sock.on('error', () => {});
  });
  return {
    got,
    send(obj) {
      const d = Buffer.from(JSON.stringify(obj));
      const head = d.length < 126 ? Buffer.from([0x81, d.length]) : Buffer.from([0x81, 126, d.length >> 8, d.length & 255]);
      client.write(Buffer.concat([head, d]));
    },
    connected: () => !!client,
    listen: () => new Promise((r) => server.listen(0, '127.0.0.1', () => r(server.address().port))),
    close: () => new Promise((r) => {
      if (client) client.destroy();
      server.close(() => r());
    }),
  };
}

const svgOf = (m) => Buffer.from(m.payload.image.split(',')[1], 'base64').toString();
const A = (a) => 'com.sbranha.gostreamremote.' + a;

test('Stream Deck plugin controls the switcher through the booth and lights keys like the switcher', async () => {
  const fake = createFake({ name: 'Sanctuary', type: 10 });
  const fport = await fake.listen(0);
  const host = createHost({ uiDir: path.join(__dirname, '..', 'ui'), autoScan: false });
  const hport = await host.listen(0, '127.0.0.1');
  host.switcher.connect('127.0.0.1', fport, 'Sanctuary');
  const sd = fakeStreamDeck();
  const sdPort = await sd.listen();
  const plugin = spawn(process.execPath, [PLUGIN, '-port', String(sdPort), '-pluginUUID', 'PLUGIN1', '-registerEvent', 'registerPlugin', '-info', '{}'], { stdio: 'ignore' });
  try {
    assert.ok(await until(() => sd.got.find((m) => m.event === 'registerPlugin' && m.uuid === 'PLUGIN1')), 'plugin registers');
    // Point the plugin at the test booth (normally found automatically)
    sd.send({ event: 'didReceiveGlobalSettings', payload: { settings: { address: '127.0.0.1:' + hport } } });
    const appear = (ctx, action, settings) => sd.send({ event: 'willAppear', action: A(action), context: ctx, payload: { settings, coordinates: { column: 0, row: 0 } } });
    appear('k-pvw2', 'preview', { src: 1 });
    appear('k-pgm1', 'program', { src: 0 });
    appear('k-cut', 'cut', {});
    appear('k-key', 'key', { kind: 'dsk', n: 0 });
    appear('k-rec', 'record', { mode: 'iso' });
    const latest = (ctx) => sd.got.filter((m) => m.event === 'setImage' && m.context === ctx).pop();

    // In 1 is live in the pretend switcher, In 2 is on preview
    assert.ok(await until(() => latest('k-pgm1') && svgOf(latest('k-pgm1')).includes('#C92A2F')), 'program key is red');
    assert.ok(await until(() => latest('k-pvw2') && svgOf(latest('k-pvw2')).includes('#2FB774')), 'preview key is green');
    assert.ok(await until(() => svgOf(latest('k-pvw2')).includes('In 2')), 'key shows the source name from the switcher');

    sd.send({ event: 'keyDown', action: A('cut'), context: 'k-cut', payload: { settings: {} } });
    assert.ok(await until(() => fake.received.some((m) => m.id === 'cutTransition')), 'CUT reaches the switcher');
    assert.ok(await until(() => svgOf(latest('k-pvw2')).includes('#C92A2F')), 'after CUT, In 2 lights red');

    sd.send({ event: 'keyDown', action: A('key'), context: 'k-key', payload: { settings: { kind: 'dsk', n: 0 } } });
    assert.ok(await until(() => fake.received.some((m) => m.id === 'dskOnAir' && m.type === 'set' && m.value[1] === true)), 'DSK goes on air');
    assert.ok(await until(() => svgOf(latest('k-key')).includes('ON AIR')));

    sd.send({ event: 'keyDown', action: A('record'), context: 'k-rec', payload: { settings: { mode: 'iso' } } });
    assert.ok(await until(() => fake.received.some((m) => m.id === 'recordStart' && m.value[0] === 1)), 'ISO recording starts');
    assert.ok(await until(() => svgOf(latest('k-rec')).includes('● REC')));

    // Settings page gets the switcher's sources
    sd.send({ event: 'propertyInspectorDidAppear', action: A('preview'), context: 'k-pvw2' });
    const lists = await until(() => sd.got.find((m) => m.event === 'sendToPropertyInspector' && m.payload.lists.sources.length));
    assert.ok(lists, 'settings page receives sources');
    assert.strictEqual(lists.payload.lists.sources[4].l, 'AUX 1');
    assert.ok(lists.payload.lists.layouts.some((l) => l.l === 'Quick: Quad'));

    // Scene key: runs the steps of a scene made in the app
    await new Promise((res) => {
      const body = JSON.stringify({ type: 'store', key: 'gsr-scenes', value: [{ name: 'Sermon', layout: 'Quad', pvw: '1', dsk: '0:1', take: 'cut' }] });
      const r = require('http').request({ host: '127.0.0.1', port: hport, path: '/api/cmd', method: 'POST', headers: { 'Content-Type': 'application/json', 'X-GSR': '1', 'Content-Length': Buffer.byteLength(body) } }, (x) => { x.resume(); x.on('end', res); });
      r.end(body);
    });
    appear('k-scene', 'scene', { scene: 0 });
    assert.ok(await until(() => latest('k-scene') && svgOf(latest('k-scene')).includes('Sermon')), 'scene key shows the scene name');
    const before = fake.received.length;
    sd.send({ event: 'keyDown', action: A('scene'), context: 'k-scene', payload: { settings: { scene: 0 } } });
    assert.ok(await until(() => fake.received.slice(before).some((m) => m.id === 'cutTransition')), 'scene ends with CUT');
    const got = fake.received.slice(before);
    assert.ok(got.some((m) => m.id === 'pvwIndex' && m.value[0] === 2), 'scene sets the preview source');
    assert.ok(got.some((m) => m.id === 'dskOnAir' && m.value[1] === true), 'scene puts DSK 1 on air');
    assert.strictEqual(got.filter((m) => m.id === 'multiSourceWindowSize').length, 4, 'scene applies the Quad layout');

    // Multi Source quick layout
    appear('k-ms', 'mslayout', { layout: 'q7' });
    sd.send({ event: 'keyDown', action: A('mslayout'), context: 'k-ms', payload: { settings: { layout: 'q7' } } });
    assert.ok(await until(() => fake.received.filter((m) => m.id === 'multiSourceWindowSize' && m.type === 'set').length >= 4), 'quick layout sets all four windows');
  } finally {
    plugin.kill();
    await sd.close();
    await host.close();
    await fake.close();
  }
});

test('Stream Deck graphics group key: press to show, press again to hide, lit while on', async () => {
  const fs = require('fs');
  const os = require('os');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'gsr-sdg-'));
  const host = createHost({ uiDir: path.join(__dirname, '..', 'ui'), autoScan: false, autoConnect: false, graphicsFile: path.join(d, 'g.json'), graphicsDir: path.join(d, 'img'), gfxFetch: null });
  const hport = await host.listen(0, '127.0.0.1');
  const a = host.graphics.command({ op: 'add', kind: 'lower', patch: { group: 'Sunday', autoHide: 0 } }).id;
  host.graphics.command({ op: 'add', kind: 'clock', patch: { group: 'Sunday' } });
  const sd = fakeStreamDeck();
  const sdPort = await sd.listen();
  const plugin = spawn(process.execPath, [PLUGIN, '-port', String(sdPort), '-pluginUUID', 'PLUGIN2', '-registerEvent', 'registerPlugin', '-info', '{}'], { stdio: 'ignore' });
  try {
    assert.ok(await until(() => sd.got.find((m) => m.event === 'registerPlugin')));
    sd.send({ event: 'didReceiveGlobalSettings', payload: { settings: { address: '127.0.0.1:' + hport } } });
    sd.send({ event: 'willAppear', action: A('gfxgroup'), context: 'g1', payload: { settings: { group: 'Sunday' }, coordinates: { column: 0, row: 0 } } });
    const latest = () => sd.got.filter((m) => m.event === 'setImage' && m.context === 'g1').pop();
    assert.ok(await until(() => latest() && svgOf(latest()).includes('Sunday') && svgOf(latest()).includes('GROUP')), 'key shows the group (no switcher needed)');
    sd.send({ event: 'keyDown', action: A('gfxgroup'), context: 'g1', payload: { settings: { group: 'Sunday' } } });
    assert.ok(await until(() => host.graphics.view().layers.every((x) => x.on)), 'first press shows the group');
    assert.ok(await until(() => svgOf(latest()).includes('ON AIR') && svgOf(latest()).includes('#2FB774')), 'key lights green');
    sd.send({ event: 'keyDown', action: A('gfxgroup'), context: 'g1', payload: { settings: { group: 'Sunday' } } });
    assert.ok(await until(() => host.graphics.view().layers.every((x) => !x.on)), 'second press hides it');
    // a single graphic key, changed from the app: the key follows
    sd.send({ event: 'willAppear', action: A('gfxtoggle'), context: 'g2', payload: { settings: { gfx: a }, coordinates: { column: 1, row: 0 } } });
    host.graphics.command({ op: 'show', id: a });
    const l2 = () => sd.got.filter((m) => m.event === 'setImage' && m.context === 'g2').pop();
    assert.ok(await until(() => l2() && svgOf(l2()).includes('ON AIR')));
    // the emergency key: everything off, automation paused
    sd.send({ event: 'willAppear', action: A('gfxclear'), context: 'g3', payload: { settings: {}, coordinates: { column: 2, row: 0 } } });
    sd.send({ event: 'keyDown', action: A('gfxclear'), context: 'g3', payload: { settings: {} } });
    assert.ok(await until(() => host.graphics.view().page.paused && host.graphics.view().layers.every((x) => !x.on)), 'Clear All key works');
    const l3 = () => sd.got.filter((m) => m.event === 'setImage' && m.context === 'g3').pop();
    assert.ok(await until(() => l3() && svgOf(l3()).includes('CLEARED')));
  } finally {
    plugin.kill();
    await sd.close();
    await host.close();
  }
});
