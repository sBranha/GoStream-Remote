'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const os = require('os');
const fs = require('fs');
const path = require('path');
const { createHost } = require('../src/host');
const { createFake } = require('./fake-gostream');

function request(port, method, p, body, headers) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request({ host: '127.0.0.1', port, method, path: p, headers: Object.assign({ 'Content-Type': 'application/json' }, headers || {}) }, (res) => {
      let out = '';
      res.on('data', (c) => (out += c));
      res.on('end', () => resolve({ status: res.statusCode, body: out }));
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

function events(port, onEvent) {
  const req = http.get({ host: '127.0.0.1', port, path: '/api/events' }, (res) => {
    let buf = '';
    res.on('data', (c) => {
      buf += c;
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, i);
        buf = buf.slice(i + 2);
        const ev = (block.match(/^event: (.*)$/m) || [])[1];
        const data = (block.match(/^data: (.*)$/m) || [])[1];
        if (ev && data) onEvent(ev, JSON.parse(data));
      }
    });
  });
  return req;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms) {
  const end = Date.now() + (ms || 3000);
  while (Date.now() < end) {
    if (fn()) return true;
    await wait(20);
  }
  return false;
}

test('host relays commands to the switcher and pushes changes to every screen', async () => {
  const fake = createFake();
  const fport = await fake.listen(0);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gsr-'));
  const host = createHost({ uiDir: path.join(__dirname, '..', 'ui'), storeFile: path.join(dir, 'store.json'), autoScan: false, version: '9.9.9' });
  const port = await host.listen(0, '127.0.0.1');
  try {
    const info = JSON.parse((await request(port, 'GET', '/api/info')).body);
    assert.strictEqual(info.app, 'gostream-remote');
    assert.strictEqual(info.version, '9.9.9');

    const page = await request(port, 'GET', '/');
    assert.strictEqual(page.status, 200);
    assert.ok(page.body.includes('GoStream Remote'));

    // POSTs without the X-GSR header are refused (stops other web pages from sending commands)
    const refused = await request(port, 'POST', '/api/cmd', { type: 'scan' });
    assert.strictEqual(refused.status, 403);

    const seen = [];
    let status = null;
    const ev = events(port, (e, d) => {
      if (e === 'gsp') seen.push(d);
      if (e === 'status') status = d;
    });
    const H = { 'X-GSR': '1' };
    await request(port, 'POST', '/api/cmd', { type: 'connect', ip: '127.0.0.1', port: fport, name: 'Test' }, H);
    assert.ok(await until(() => status && status.connected), 'connects to the switcher');

    await request(port, 'POST', '/api/cmd', { type: 'gsp', id: 'pvwIndex', t: 'set', value: [4001] }, H);
    await request(port, 'POST', '/api/cmd', { type: 'gsp', id: 'cutTransition', t: 'set', value: [] }, H);
    assert.ok(await until(() => seen.some((m) => m.id === 'pgmIndex' && m.value[0] === 4001)), 'program changes after CUT');
    assert.ok(fake.received.some((m) => m.id === 'pvwIndex' && m.value[0] === 4001));

    await request(port, 'POST', '/api/cmd', { type: 'gsp', id: 'keyOnAir', t: 'get', value: [0] }, H);
    assert.ok(await until(() => seen.some((m) => m.id === 'keyOnAir')));

    // A screen that opens later gets the latest values straight away
    const late = [];
    const ev2 = events(port, (e, d) => e === 'gsp' && late.push(d));
    assert.ok(await until(() => late.some((m) => m.id === 'pgmIndex' && m.value[0] === 4001)));

    // Shared settings are saved and sent to every screen
    let stored = null;
    const ev3 = events(port, (e, d) => e === 'store' && d.key === 'cams' && (stored = d.value));
    await request(port, 'POST', '/api/cmd', { type: 'store', key: 'cams', value: [{ name: 'Pulpit', ip: '192.168.1.60' }] }, H);
    assert.ok(await until(() => stored && stored[0].name === 'Pulpit'));
    await wait(400);
    const file = JSON.parse(fs.readFileSync(path.join(dir, 'store.json'), 'utf8'));
    assert.strictEqual(file.cams[0].name, 'Pulpit');
    assert.strictEqual(file.lastSwitcher.port, fport);

    const badStore = JSON.parse((await request(port, 'POST', '/api/cmd', { type: 'store', key: '../x', value: 1 }, H)).body);
    assert.strictEqual(badStore.ok, false);
    const badId = JSON.parse((await request(port, 'POST', '/api/cmd', { type: 'gsp', id: 'x y', t: 'set', value: [] }, H)).body);
    assert.strictEqual(badId.ok, false);

    ev.destroy();
    ev2.destroy();
    ev3.destroy();
  } finally {
    await host.close();
    await fake.close();
  }
});

test('PIN protects remote screens', async () => {
  const host = createHost({ uiDir: path.join(__dirname, '..', 'ui'), autoScan: false, getPin: () => '1234' });
  const port = await host.listen(0, '127.0.0.1');
  try {
    // the booth computer itself (127.0.0.1) never needs the PIN
    assert.strictEqual((await request(port, 'GET', '/api/check')).status, 200);
    const info = JSON.parse((await request(port, 'GET', '/api/info')).body);
    assert.strictEqual(info.pinRequired, true);
  } finally {
    await host.close();
  }
});

test('switcher finder identifies a GoStream by name and model', async () => {
  const fake = createFake({ name: 'Sanctuary', type: 10 });
  const fport = await fake.listen(0);
  try {
    const id = await require('../src/finder').identify('127.0.0.1', fport, 1500);
    assert.deepStrictEqual(id, { type: 10, model: 'GoStream Duet 8 ISO', name: 'Sanctuary' });
  } finally {
    await fake.close();
  }
});

test('multiview video: the booth window sends frames, other screens watch them', async () => {
  const host = createHost({ uiDir: path.join(__dirname, '..', 'ui'), autoScan: false, autoConnect: false });
  const port = await host.listen(0, '127.0.0.1');
  const seen = [];
  const ev = events(port, (name, data) => name === 'video' && seen.push(data));
  try {
    // A pretend JPEG (starts with FF D8)
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7), Buffer.from([0xff, 0xd9])]);
    const post = (headers) =>
      new Promise((resolve, reject) => {
        const r = http.request({ host: '127.0.0.1', port, method: 'POST', path: '/api/frame', headers }, (res) => {
          res.resume();
          res.on('end', () => resolve(res.statusCode));
        });
        r.on('error', reject);
        r.end(jpeg);
      });
    assert.strictEqual(await post({}), 403, 'frames need the app header');

    // A phone starts watching
    const got = [];
    const watch = http.get({ host: '127.0.0.1', port, path: '/api/video' }, (res) => {
      assert.match(res.headers['content-type'], /multipart\/x-mixed-replace/);
      res.on('data', (c) => got.push(c));
    });
    await new Promise((r) => setTimeout(r, 150));
    assert.strictEqual(await post({ 'X-GSR': '1' }), 200);
    await new Promise((r) => setTimeout(r, 200));
    const all = Buffer.concat(got);
    assert.ok(all.includes(Buffer.from('Content-Type: image/jpeg')), 'phone got a frame');
    assert.ok(all.includes(jpeg), 'frame arrived whole');
    assert.ok(seen.some((v) => v.live === true), 'screens are told the video is live');
    assert.ok(seen.some((v) => v.viewers === 1), 'booth is told someone is watching');
    watch.destroy();
  } finally {
    ev.destroy();
    await host.close();
  }
});

function postFrame(port, src) {
  return new Promise((resolve, reject) => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0xff, 0xd9]);
    const req = http.request({ host: '127.0.0.1', port, method: 'POST', path: '/api/frame', headers: { 'X-GSR': '1', 'X-GSR-Src': src, 'Content-Type': 'image/jpeg' } }, (res) => {
      let out = '';
      res.on('data', (c) => (out += c));
      res.on('end', () => resolve(JSON.parse(out)));
    });
    req.on('error', reject);
    req.end(jpeg);
  });
}

test('only one window sends the multiview at a time (no fighting between Chrome and the app)', async () => {
  const host = createHost({ uiDir: path.join(__dirname, '..', 'ui'), autoScan: false, autoConnect: false });
  const port = await host.listen(0, '127.0.0.1');
  try {
    const a = await postFrame(port, 'app');
    assert.strictEqual(a.ok, true);
    const b = await postFrame(port, 'chrome');
    assert.strictEqual(b.other, true, 'the second sender is told someone else is sending');
    assert.strictEqual((await postFrame(port, 'app')).ok, true, 'the first sender carries on');
    assert.strictEqual(host.videoStatus().live, true);
  } finally {
    await host.close();
  }
});

test('/api/state gives a simple tally; recordings commands are offered on the booth computer', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gsr-host-'));
  const host = createHost({ uiDir: path.join(__dirname, '..', 'ui'), autoScan: false, autoConnect: false, recSettingsFile: path.join(dir, 'rec.json'), downloadsDir: dir });
  const port = await host.listen(0, '127.0.0.1');
  const seen = [];
  const es = events(port, (ev, d) => seen.push([ev, d]));
  try {
    const st = JSON.parse((await request(port, 'GET', '/api/state')).body);
    assert.deepStrictEqual(Object.keys(st).sort(), ['connected', 'preview', 'program', 'recording', 'streaming', 'switcher']);
    assert.strictEqual(st.connected, false);
    assert.ok(await until(() => seen.some(([ev]) => ev === 'rec')), 'recording state is sent to screens');
    const rec = seen.find(([ev]) => ev === 'rec')[1];
    assert.strictEqual(rec.settings.dest, dir);
    assert.strictEqual(rec.settings.pass, undefined, 'never the FTP password');
    const r = JSON.parse((await request(port, 'POST', '/api/cmd', { type: 'recSettings', organize: false }, { 'X-GSR': '1' })).body);
    assert.strictEqual(r.ok, true);
    const bad = JSON.parse((await request(port, 'POST', '/api/cmd', { type: 'recScan', ip: 'bad address!' }, { 'X-GSR': '1' })).body);
    assert.strictEqual(bad.ok, false);
    // nothing listening: the scan runs in the background and reports the problem as state
    const none = JSON.parse((await request(port, 'POST', '/api/cmd', { type: 'recScan', ip: '127.0.0.1' }, { 'X-GSR': '1' })).body);
    assert.strictEqual(none.ok, true);
    await request(port, 'POST', '/api/cmd', { type: 'recSettings', port: 1 }, { 'X-GSR': '1' });
    assert.ok(await until(() => seen.some(([ev, d]) => ev === 'rec' && d.catalog.error), 8000));
  } finally {
    es.destroy();
    await host.close();
  }
});

test('another controller on the same switcher (e.g. Companion): GoStream Remote follows its changes', async () => {
  const net = require('net');
  const gsp = require('../src/gsp');
  const fake = createFake();
  const fport = await fake.listen(0);
  const host = createHost({ uiDir: path.join(__dirname, '..', 'ui'), autoScan: false, autoConnect: false });
  const port = await host.listen(0, '127.0.0.1');
  const other = net.connect({ host: '127.0.0.1', port: fport });
  other.on('error', () => {});
  try {
    host.switcher.connect('127.0.0.1', fport, 'Test');
    assert.ok(await until(() => host.switcher.connected));
    await new Promise((r) => (other.connecting ? other.once('connect', r) : r()));
    // the other controller takes a CUT and starts recording, straight to the switcher
    other.write(gsp.encode('cutTransition', 'set', []));
    other.write(gsp.encode('recordStart', 'set', [0]));
    let st = null;
    for (let i = 0; i < 100; i++) {
      st = JSON.parse((await request(port, 'GET', '/api/state')).body);
      if (st.recording && st.program !== null) break;
      await wait(30);
    }
    assert.strictEqual(st.recording, true, 'recording started elsewhere is seen');
    assert.strictEqual(st.program, fake.state.pgmIndex[0], 'program changed elsewhere is seen');
    assert.strictEqual(st.preview, fake.state.pvwIndex[0]);
  } finally {
    other.destroy();
    await host.close();
    await fake.close();
  }
});

test('stills inside the switcher: read over the control connection (big picture in pieces) and stored into a slot', async () => {
  const big = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(100000, 7)]);
  const fake = createFake({ still0: big });
  const fport = await fake.listen(0);
  const host = createHost({ uiDir: path.join(__dirname, '..', 'ui'), autoScan: false, autoConnect: false });
  const port = await host.listen(0, '127.0.0.1');
  const getBin = (p) =>
    new Promise((resolve, reject) => {
      http.get({ host: '127.0.0.1', port, path: p }, (res) => {
        const parts = [];
        res.on('data', (c) => parts.push(c));
        res.on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'], body: Buffer.concat(parts) }));
      }).on('error', reject);
    });
  try {
    host.switcher.connect('127.0.0.1', fport, 'Test');
    assert.ok(await until(() => host.switcher.connected));
    const r = await getBin('/api/stillimg?ip=127.0.0.1&slot=0&name=1.png');
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.type, 'image/png');
    assert.ok(r.body.equals(big), 'the whole picture arrives, in order');
    // a slot with nothing in it, or the wrong name: no picture, no hang
    assert.strictEqual((await getBin('/api/stillimg?ip=127.0.0.1&slot=5&name=x.png')).status, 404);

    // store a new picture in slot 3
    const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(70000, 3)]);
    const up = await new Promise((resolve, reject) => {
      const req = http.request({ host: '127.0.0.1', port, method: 'POST', path: '/api/still?ip=127.0.0.1&slot=3&name=Welcome.png', headers: { 'X-GSR': '1', 'Content-Type': 'image/png' } }, (res) => {
        let out = '';
        res.on('data', (c) => (out += c));
        res.on('end', () => resolve(JSON.parse(out)));
      });
      req.on('error', reject);
      req.end(png);
    });
    assert.strictEqual(up.ok, true, JSON.stringify(up));
    assert.ok(fake.pics.get(3).data.equals(png), 'the switcher got every byte');
    assert.strictEqual(fake.pics.get(3).name, 'Welcome.png');
    // and it can be read back
    assert.ok((await getBin('/api/stillimg?ip=127.0.0.1&slot=3&name=Welcome.png')).body.equals(png));
    // only PNG is stored
    const bad = await new Promise((resolve) => {
      const req = http.request({ host: '127.0.0.1', port, method: 'POST', path: '/api/still?ip=127.0.0.1&slot=4&name=a.jpg', headers: { 'X-GSR': '1' } }, (res) => {
        let out = '';
        res.on('data', (c) => (out += c));
        res.on('end', () => resolve(JSON.parse(out)));
      });
      req.end(Buffer.from([0xff, 0xd8, 0xff, 0, 0, 0, 0, 0, 0, 0]));
    });
    assert.strictEqual(bad.ok, false);
  } finally {
    await host.close();
    await fake.close();
  }
});

test('view-only program picture: /program page, program stream gets only the pgm frames', async () => {
  const host = createHost({ uiDir: path.join(__dirname, '..', 'ui'), autoScan: false, autoConnect: false });
  const port = await host.listen(0, '127.0.0.1');
  const post = (kind, buf) =>
    new Promise((resolve, reject) => {
      const req = http.request({ host: '127.0.0.1', port, method: 'POST', path: '/api/frame', headers: { 'X-GSR': '1', 'X-GSR-Src': 't', 'X-GSR-Kind': kind, 'Content-Type': 'image/jpeg' } }, (res) => {
        let out = '';
        res.on('data', (c) => (out += c));
        res.on('end', () => resolve(JSON.parse(out)));
      });
      req.on('error', reject);
      req.end(buf);
    });
  try {
    const page = await new Promise((resolve) => http.get({ host: '127.0.0.1', port, path: '/program' }, (res) => { let b = ''; res.on('data', (c) => (b += c)); res.on('end', () => resolve({ status: res.statusCode, b })); }));
    assert.strictEqual(page.status, 200);
    assert.ok(page.b.includes('/api/program.mjpg'));
    // a viewer
    const got = [];
    const req = http.get({ host: '127.0.0.1', port, path: '/api/program.mjpg' }, (res) => res.on('data', (c) => got.push(c)));
    await new Promise((r) => setTimeout(r, 150));
    const mv = Buffer.from([0xff, 0xd8, 1, 1, 1, 1]);
    const pg = Buffer.from([0xff, 0xd8, 2, 2, 2, 2, 2]);
    const r1 = await post('', mv);
    assert.strictEqual(r1.pgmViewers, 1, 'the booth learns someone watches the program');
    await post('pgm', pg);
    await new Promise((r) => setTimeout(r, 150));
    const all = Buffer.concat(got);
    assert.ok(all.includes(pg), 'the program frame arrives');
    assert.ok(!all.includes(mv), 'the multiview frame does not');
    req.destroy();
    const st = await new Promise((resolve) => http.get({ host: '127.0.0.1', port, path: '/api/program-state' }, (res) => { let b = ''; res.on('data', (c) => (b += c)); res.on('end', () => resolve(JSON.parse(b))); }));
    assert.strictEqual(st.live, true);
  } finally {
    await host.close();
  }
});

test('booth addresses go only to the booth computer, never to phones on the Wi-Fi', async (t) => {
  const lan = Object.values(os.networkInterfaces()).flat().find((a) => a && a.family === 'IPv4' && !a.internal);
  if (!lan) return t.skip('no network address to test from');
  const host = createHost({ uiDir: path.join(__dirname, '..', 'ui'), autoScan: false, getAddresses: () => ['10.9.8.7'] });
  const port = await host.listen(0, '0.0.0.0');
  try {
    const local = JSON.parse((await request(port, 'GET', '/api/info')).body);
    assert.deepStrictEqual(local.addresses, ['10.9.8.7'], 'the booth window still gets them');
    const phone = await new Promise((resolve, reject) => {
      http.get({ host: lan.address, port, path: '/api/info' }, (res) => {
        let out = '';
        res.on('data', (c) => (out += c));
        res.on('end', () => resolve(out));
      }).on('error', reject);
    });
    assert.ok(!phone.includes('10.9.8.7'), 'a phone does not');
  } finally {
    await host.close();
  }
});
