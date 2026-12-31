'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { createHost } = require('../src/host');
const start = async () => { const h = createHost({ dir: fs.mkdtempSync(path.join(os.tmpdir(), 'mt-')), find: async () => [], vault: { seal: (s) => s, open: (s) => s } }); const port = await h.listen(); await h.start(); return { h, port }; };
test('a new copy starts empty: no board, no people, no opening page', async () => {
  const { h, port } = await start();
  try {
    assert.deepStrictEqual([h.set.board, h.room.names(), h.getFront(), h.getName(), h.rack.online], [null, [], null, 'X32 Ears', false]);
    assert.match(await (await fetch(`http://127.0.0.1:${port}/`)).text(), /window\.VER="\d/);
  } finally { h.close(); }
});
test('the practice board comes up and keeps nothing', async () => {
  const { h } = await start();
  try {
    await h.practice(true);
    for (let i = 0; i < 40 && !h.room.packList().length; i++) await new Promise((r) => setTimeout(r, 100));
    assert.ok(h.room.packList().some((p) => p.name === 'VOX 3'));
    await h.practice(false);
    assert.deepStrictEqual(h.room.names(), []);
  } finally { h.close(); }
});
