'use strict';
const test = require('node:test');
const assert = require('node:assert');
const gsp = require('../src/gsp');
const finder = require('../src/finder');
const cameras = require('../src/cameras');

test('CRC-16/Modbus matches the standard check value', () => {
  assert.strictEqual(gsp.crc16modbus(Buffer.from('123456789')), 0x4b37);
});

test('encode builds EB A6 | 0 | length | JSON | CRC', () => {
  const p = gsp.encode('pgmIndex', 'set', [3]);
  assert.strictEqual(p[0], 0xeb);
  assert.strictEqual(p[1], 0xa6);
  assert.strictEqual(p[2], 0);
  const json = '{"id":"pgmIndex","type":"set","value":[3]}';
  assert.strictEqual(p.readUInt16LE(3), json.length + 2);
  assert.strictEqual(p.subarray(5, p.length - 2).toString(), json);
  assert.strictEqual(p.readUInt16LE(p.length - 2), gsp.crc16modbus(p.subarray(0, p.length - 2)));
});

test('get without a value leaves value out', () => {
  const p = gsp.encode('deviceName', 'get');
  assert.strictEqual(p.subarray(5, p.length - 2).toString(), '{"id":"deviceName","type":"get"}');
});

test('parser handles split, joined and corrupt packets', () => {
  const a = gsp.encode('pgmIndex', 'pus', [1]);
  const b = gsp.encode('keyOnAir', 'pus', [0, true]);
  const bad = Buffer.from(gsp.encode('pvwIndex', 'pus', [2]));
  bad[bad.length - 1] ^= 0xff; // broken CRC
  const all = Buffer.concat([Buffer.from([1, 2, 3]), a, bad, b]);
  const p = gsp.createParser();
  const out = [];
  for (let i = 0; i < all.length; i += 7) out.push(...p.push(all.subarray(i, i + 7)));
  assert.deepStrictEqual(out, [
    { id: 'pgmIndex', type: 'pus', value: [1] },
    { id: 'keyOnAir', type: 'pus', value: [0, true] },
  ]);
});

test('cache keys keep indexed values apart', () => {
  assert.strictEqual(gsp.cacheKey({ id: 'keyOnAir', value: [0, true] }), 'keyOnAir|0');
  assert.strictEqual(gsp.cacheKey({ id: 'keyOnAir', value: [1, true] }), 'keyOnAir|1');
  assert.strictEqual(gsp.cacheKey({ id: 'pgmIndex', value: [4] }), 'pgmIndex');
  assert.strictEqual(gsp.cacheKey({ id: 'inputList', value: [1, 2, 3] }), 'inputList');
});

test('mDNS query asks for _oseectrl._tcp and answers are parsed', () => {
  const q = finder.buildQuery();
  assert.ok(q.includes(Buffer.from('oseectrl')));
  // build a tiny response: PTR + SRV + A
  const name = (s) => Buffer.concat([...s.split('.').map((p) => Buffer.concat([Buffer.from([p.length]), Buffer.from(p)])), Buffer.from([0])]);
  const rr = (n, type, data) => {
    const h = Buffer.alloc(10);
    h.writeUInt16BE(type, 0);
    h.writeUInt16BE(1, 2);
    h.writeUInt32BE(120, 4);
    h.writeUInt16BE(data.length, 8);
    return Buffer.concat([name(n), h, data]);
  };
  const srvData = Buffer.concat([Buffer.from([0, 0, 0, 0, 0x4a, 0x62]), name('gostream.local')]); // port 19042
  const head = Buffer.alloc(12);
  head.writeUInt16BE(3, 6);
  const resp = Buffer.concat([
    head,
    rr('_oseectrl._tcp.local', 12, name('Sanctuary._oseectrl._tcp.local')),
    rr('Sanctuary._oseectrl._tcp.local', 33, srvData),
    rr('gostream.local', 1, Buffer.from([192, 168, 1, 40])),
  ]);
  const r = finder.parseResponse(resp);
  assert.deepStrictEqual(r.ptr, ['Sanctuary._oseectrl._tcp.local']);
  assert.deepStrictEqual(r.srv['Sanctuary._oseectrl._tcp.local'], { port: 19042, target: 'gostream.local' });
  assert.strictEqual(r.a['gostream.local'], '192.168.1.40');
});

test('cameras only accept local addresses and sane commands', async () => {
  assert.ok(cameras.isLocalIp('192.168.1.60'));
  assert.ok(cameras.isLocalIp('10.0.0.5'));
  assert.ok(!cameras.isLocalIp('8.8.8.8'));
  assert.ok(!cameras.isLocalIp('192.168.1'));
  assert.strictEqual(cameras.sendVisca('8.8.8.8', 1259, 'udp', [0x81, 1, 6, 4, 0xff]), 'not a local address');
  assert.strictEqual(cameras.sendVisca('192.168.1.60', 1259, 'udp', [300]), 'bad bytes');
  const r = await cameras.cameraHttp('192.168.1.60', '/etc/passwd');
  assert.strictEqual(r.ok, false);
  cameras.closeAll();
});
