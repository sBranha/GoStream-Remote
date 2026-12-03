'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createLayouts, parse } = require('../src/layouts');

const VU = JSON.stringify({
  Windows: [
    { Enabled: true, Source: 1, Scale: 50, PositionX: -8, PositionY: -4.5, CornerRadius: 0 },
    { Enabled: true, Source: 2, Scale: 50, PositionX: 8, PositionY: -4.5, CropLeft: 22, CropRight: 22, CornerRadius: 480 },
  ],
});

test('reads a VU preset: Y flipped to the app (upward), source kept as the switcher id, 4 windows', () => {
  const [l] = parse(VU, 'Pastor circle.vumspreset');
  assert.strictEqual(l.name, 'Pastor circle');
  assert.strictEqual(l.wins.length, 4);
  assert.deepStrictEqual([l.wins[1].srcId, l.wins[1].x, l.wins[1].y, l.wins[1].radius, l.wins[1].crop.l], [2, 8, 4.5, 480, 22]);
  assert.strictEqual(l.wins[3].on, false);
  assert.throws(() => parse('{"hello":1}', 'x.json'));
});

test('layouts folder: save, import, delete, and moving old saved layouts in', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gsr-layouts-'));
  let seen = null;
  const L = createLayouts({
    dir,
    onChange: (list) => (seen = list),
    migrate: () => [{ name: 'Old one', text: JSON.stringify({ app: 'gostream-remote', yAxis: 'down', layouts: [{ name: 'Old one', windows: [{ enabled: true, source: 3, size: 40, x: 1, y: 2 }] }] }) }],
  });
  L.start();
  assert.deepStrictEqual(fs.readdirSync(dir), ['Old one.json']);
  assert.strictEqual(seen[0].name, 'Old one');
  assert.strictEqual(seen[0].wins[0].y, -2);
  const r = L.importFile('Pastor circle.vumspreset', VU);
  assert.strictEqual(r.file, 'Pastor circle.vumspreset');
  assert.strictEqual(L.importFile('Pastor circle.vumspreset', VU).file, 'Pastor circle 2.vumspreset', 'import never replaces a file');
  assert.throws(() => L.importFile('junk.json', '{"a":1}'));
  L.scan();
  assert.deepStrictEqual(seen.map((x) => x.name).sort(), ['Old one', 'Pastor circle', 'Pastor circle 2'].sort());
  L.deleteFile('Pastor circle 2.vumspreset');
  assert.ok(!fs.existsSync(path.join(dir, 'Pastor circle 2.vumspreset')));
  assert.throws(() => L.deleteFile('../escape.json'), 'cannot delete outside the folder');
  L.stop();
  fs.rmSync(dir, { recursive: true, force: true });
});
