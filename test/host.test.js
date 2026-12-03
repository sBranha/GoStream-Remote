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
