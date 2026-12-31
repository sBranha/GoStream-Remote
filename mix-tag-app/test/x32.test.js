'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { createHost } = require('../src/host');
const X = require('../src/x32');
const fakeX32 = require('./fake-x32');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 6000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(30)) if (await f()) return true; return false; };
const board = {
  bus: { 1: 'SPKR', 2: 'VOX 2', 3: 'VOX 3', 4: 'DRUMS', 5: 'KEYS', 10: 'MixBus 10', 13: 'Fx 1' },
  ch: { 1: ['SPKR', 7], 2: ['VOX 2', 4], 3: ['VOX 3', 4], 9: ['DRUMS', 1], 13: ['KEYS', 3], 15: ['Do Not Use', 5], 18: ['CLICK', 2], 19: ['TLKBK', 2] },
  aux: { 1: ['COMPUTER', 4], 7: ['USB L', 3] },
  send: { 'ch/1/2': [1, -9.5], 'ch/2/2': [1, -3], 'ch/9/2': [0, -20], 'ch/9/4': [1, 0], 'ch/18/2': [1, -12] },
};
const setup = async (b = board, opts) => {
  const f = fakeX32(b, opts);
  const port = await f.listen();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-'));
  const make = () => createHost({ dir, find: async () => [{ kind: 'x32', ip: '127.0.0.1', port, name: 'Test X32' }], vault: { seal: (s) => s, open: (s) => s } });
  return { f, make, h: make() };
};

test('dB and fader spots match the board, both ways', () => {
  for (const [d, p] of [[10, 1], [0, 0.75], [-10, 0.5], [-30, 0.25], [-60, 0.0625], [-144, 0]]) assert.deepStrictEqual([X.toDb(p), X.toPos(d, 1023)], [d, Math.round(p * 1023) / 1023]);
  for (let d = -89; d <= 10; d += 0.1) {
    const v = Math.round(d * 10) / 10;
    assert.ok(X.same('/ch/1/send/2/lvl', v, X.toDb(X.toPos(v, 160))), 'send ' + v);
    assert.ok(X.same('/bus/1/fdr', v, X.toDb(X.toPos(v, 1023))), 'bus ' + v);
  }
  assert.ok(!X.same('/ch/1/send/2/lvl', 0, -0.5) && !X.same('/ch/1/send/2/lvl', -144, -60) && !X.same('/ch/1/send/2/on', 0, 1));
});
test('it can only reach a level to a pack, its on/off and a pack volume', () => {
  const l = [];
  for (const p of ['/ch/1/fdr', '/ch/33/send/1/lvl', '/ch/1/send/17/lvl', '/aux/9/send/1/on', '/ch/1/send/2/pan', '/main/1/fdr', '/ch/1/in/set/$g', '/io/in/A/1/g']) if (X.native(p)) l.push(p);
  assert.deepStrictEqual(l, []);
});
test('junk names', () => {
  for (const n of ['', ' ', 'MixBus 10', 'Fx 1', 'FX1L', 'Do Not Use', 'CH 05', 'Bus 3', 'MIX 4']) assert.ok(X.junk(n), n);
  for (const n of ['VOX 2', 'KEYS', 'Keys (Ryan)', 'CLICK', 'CHOIR', 'BASS', 'USB L', 'FX GUITAR', 'MIXED VOX']) assert.ok(!X.junk(n), n);
});
test('packs and mics: the speaker shows as VOX 1, the junk is gone, the board keeps its names', async () => {
  const { f, h } = await setup();
  try {
    await h.use('127.0.0.1');
    assert.deepStrictEqual(h.room.packList().map((p) => [p.bus, p.name, p.kid]), [[1, 'VOX 1', 'singers'], [2, 'VOX 2', 'singers'], [3, 'VOX 3', 'singers'], [4, 'DRUMS', 'drums'], [5, 'KEYS', 'keys']]);
    assert.deepStrictEqual(h.room.mics().map((m) => m.name), ['VOX 1', 'VOX 2', 'VOX 3']);
    assert.deepStrictEqual(Object.values(h.room.board.ch).map((c) => c.name).sort(), ['CLICK', 'COMPUTER', 'DRUMS', 'KEYS', 'TLKBK', 'USB L', 'VOX 1', 'VOX 2', 'VOX 3']);
    assert.deepStrictEqual(h.room.groups(2, 0).map((g) => g.id), ['me', 'singers', 'click', 'talk', 'keys', 'drums', 'tracks']);
    assert.deepStrictEqual([h.room.lvl(1, 2), h.room.on(9, 2), h.room.lvl(9, 4), h.room.board.bus[2].fdr, h.room.board.ch[9].col, h.room.mono], [-9.5, false, 0, 0, 9, true]);
    await h.callPack('SPKR', 'Pastor Mic');
    assert.strictEqual(h.room.packList()[0].name, 'PASTOR MIC');
    await assert.rejects(h.callPack('SPKR', 'vox 2'), /already/);
    await h.callPack('SPKR', '');
    assert.strictEqual(h.room.packList()[0].name, 'SPKR');
    assert.deepStrictEqual([f.sets, f.other, f.v['/bus/01/config/name']], [[], [], 'SPKR']);
  } finally { h.close(); f.close(); }
});
test('a singer’s moves land on their own pack and nowhere else, even on bad Wi-Fi', async () => {
  const { f, h } = await setup(board, { drop: 0.15 });
  try {
    assert.ok(await until(() => h.use('127.0.0.1').then(() => true, () => false), 30000));
    const R = h.room;
    for (const [c, l] of [[1, -23.3], [2, 1.7], [9, -48.2], [18, -144], [41, -7]]) R.put(2, c, l);
    R.putOn(2, 9, true);
    R.putVol(2, -4.4);
    assert.ok(await until(() => !h.rack.want.size && !h.rack.out.length, 15000));
    const near = (a, d) => assert.ok(Math.abs(f.db(a) - d) <= 0.6, `${a} ${f.db(a)} ${d}`);
    near('/ch/01/mix/02/level', -23.3); near('/ch/02/mix/02/level', 1.7); near('/ch/09/mix/02/level', -48.2); near('/auxin/01/mix/02/level', -7); near('/bus/02/mix/fader', -4.4);
    assert.deepStrictEqual([f.v['/ch/18/mix/02/level'], f.v['/ch/09/mix/02/on']], [0, 1]);
    assert.deepStrictEqual(f.sets.map((s) => s[0]).filter((a) => !/^\/(ch|auxin)\/\d\d\/mix\/02\/(on|level)$|^\/bus\/02\/mix\/fader$/.test(a)), []);
    assert.deepStrictEqual(f.other, []);
  } finally { h.close(); f.close(); }
});
test('levels come through, and it notices the board going away and coming back', async () => {
  const { f, h } = await setup();
  try {
    await h.use('127.0.0.1');
    assert.ok(await until(() => h.rack.meters.live()));
    const m = h.rack.meters;
    assert.deepStrictEqual([Math.round(m.ch[1]), Math.round(m.ch[2]), Math.round(m.ch[41]), Math.round(m.bus[1]), Math.round(m.bus[2])], [-6, -120, -12, -20, -120]);
    f.dead = true;
    assert.ok(await until(() => !h.rack.online && !m.live(), 15000));
    f.dead = false;
    assert.ok(await until(() => h.rack.online, 15000));
  } finally { h.close(); f.close(); }
});
test('it comes back to the X32 after a restart with the names people picked', async () => {
  const { f, h, make } = await setup();
  await h.use('127.0.0.1');
  await h.callPack('KEYS', 'Piano');
  h.close();
  const h2 = make();
  try {
    await h2.start();
    assert.deepStrictEqual([h2.kind(), h2.rack.online, h2.room.packList().map((p) => p.name)], ['x32', true, ['VOX 1', 'VOX 2', 'VOX 3', 'DRUMS', 'PIANO']]);
    await h2.practice(true);
    assert.deepStrictEqual([h2.kind(), h2.room.mono, h2.room.packList().length], ['wing', false, 14]);
    await h2.practice(false);
    assert.deepStrictEqual([h2.kind(), h2.room.packList().length], ['x32', 5]);
  } finally { h2.close(); f.close(); }
});
test('two mixes tied together are one pack', async () => {
  const { f, h } = await setup({ ...board, bus: { 1: 'VOX 1', 2: 'VOX 1', 3: 'VOX 3', 4: 'DRUMS' }, links: [1] });
  try {
    await h.use('127.0.0.1');
    assert.deepStrictEqual(h.room.packList().map((p) => p.bus), [1, 3, 4]);
  } finally { h.close(); f.close(); }
});
test('sliders can be named, and the names come back after a restart', async () => {
  const { f, h, make } = await setup();
  await h.use('127.0.0.1');
  const tracks = (x) => x.room.sliders().find((s) => s.id === 'tracks');
  assert.deepStrictEqual(tracks(h), { id: 'tracks', plain: 'Computer', name: 'Computer' });
  h.callSlider('tracks', '  iPod   and Screen ');
  assert.throws(() => h.callSlider('nope', 'x'), /find that slider/);
  assert.strictEqual(tracks(h).name, 'iPod and Screen');
  const g = h.room.groups(2, 0).find((x) => x.id === 'tracks');
  assert.deepStrictEqual(g.ch.map((c) => h.room.chName(c, g)), ['iPod and Screen', 'USB L']);
  assert.strictEqual(f.sets.length, 0);
  h.close();
  const h2 = make();
  try {
    await h2.start();
    assert.strictEqual(tracks(h2).name, 'iPod and Screen');
    await h2.practice(true);
    assert.strictEqual(tracks(h2).name, tracks(h2).plain);
    h2.callSlider('drums', 'Kit');
    await h2.practice(false);
    assert.deepStrictEqual(h2.room.labels, { tracks: 'iPod and Screen' });
    h2.callSlider('tracks', '');
    assert.strictEqual(tracks(h2).name, 'Computer');
  } finally { h2.close(); f.close(); }
});
