'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { createGraphics } = require('../src/graphics');
const { tidy } = require('../src/propresenter');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'gsr-pro-'));
const wait = async (fn, ms = 4000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (fn()) return true;
    await new Promise((r) => setTimeout(r, 20));
  }
  return false;
};
/** A stand-in ProPresenter: like the real one it keeps the old words after a Clear, and only the layer goes off */
function fakePro() {
  const st = { text: '', slide: true, down: false, none: false, mute: false, asked: 0 };
  const srv = http.createServer((q, r) => {
    st.asked++;
    if (st.down) return q.socket.destroy();
    if (st.mute) return; // never answers
    if (st.none && q.url === '/v1/status/slide') return r.writeHead(204), r.end();
    const out = q.url === '/v1/status/slide' ? { current: { text: st.text, notes: '', uuid: 'a' }, next: { text: 'next', notes: '', uuid: 'b' } } : q.url === '/v1/status/layers' ? { slide: st.slide, media: true } : null;
    r.writeHead(out ? 200 : 404, { 'Content-Type': 'application/json' });
    r.end(JSON.stringify(out || {}));
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok({ st, port: srv.address().port, close: () => (srv.closeAllConnections(), srv.close()) })));
}

test('ProPresenter: slide words are tidied into plain lines', () => {
  assert.strictEqual(tidy('Amazing  grace \r\nHow sweet\u2028\r\r the sound\v'), 'Amazing grace\nHow sweet\nthe sound');
  assert.strictEqual(tidy(null), '');
});

test('ProPresenter: the words follow the live slide; blank, Clear and a lost connection take them down', async () => {
  const d = tmp();
  const P = await fakePro();
  const g = createGraphics({ file: path.join(d, 'g.json'), dir: path.join(d, 'img'), proOpts: { fast: 20, slow: 40, hold: 300 } });
  try {
    const id = g.command({ op: 'add', kind: 'text', patch: { lyrics: { on: true, lines: 'nope' } } }).id;
    assert.deepStrictEqual(g.view().layers[0].lyrics, { on: true, lines: 'keep', verse: true, caps: false });
    assert.strictEqual(g.command({ op: 'ppSet', host: 'bad host/', port: 1 }).ok, false);
    assert.strictEqual(g.command({ op: 'ppSet', host: '127.0.0.1', port: 0 }).ok, false);
    assert.strictEqual(g.command({ op: 'ppSet', host: '127.0.0.1', port: P.port }).ok, true);
    g.command({ op: 'show', id });
    const text = () => g.renderView().pp.text;
    P.st.text = 'Line one\rLine two';
    assert.ok(await wait(() => text() === 'Line one\nLine two'));
    assert.strictEqual(g.view().pp.state, 'ok');
    P.st.text = '';
    assert.ok(await wait(() => text() === ''), 'blank slide');
    P.st.text = 'Verse two';
    assert.ok(await wait(() => text() === 'Verse two'));
    P.st.slide = false;
    assert.ok(await wait(() => text() === ''), 'Clear, though ProPresenter still reports the words');
    P.st.slide = true;
    assert.ok(await wait(() => text() === 'Verse two'));
    P.st.down = true;
    assert.ok(await wait(() => text() === '' && g.view().pp.state === 'error'), 'lost');
    P.st.down = false;
    assert.ok(await wait(() => text() === 'Verse two' && g.view().pp.state === 'ok'), 'comes back by itself');
  } finally {
    g.stop();
    P.close();
  }
  // kept for next time, and turned off cleanly
  const g2 = createGraphics({ file: path.join(d, 'g.json'), dir: path.join(d, 'img') });
  assert.strictEqual(g2.command({ op: 'ppGet' }).port, P.port);
  g2.command({ op: 'ppSet', host: '' });
  assert.strictEqual(g2.view().pp.set, false);
  g2.stop();
});

test('ProPresenter: no slide live yet (204) is connected, not an error; a silent one says so and comes back', async () => {
  const d = tmp();
  const P = await fakePro();
  const g = createGraphics({ file: path.join(d, 'g.json'), dir: path.join(d, 'img'), proOpts: { fast: 20, slow: 40, hold: 200, patience: 100 } });
  try {
    P.st.none = true;
    P.st.text = 'I know who I am';
    g.command({ op: 'ppSet', host: '127.0.0.1', port: P.port });
    assert.ok(await wait(() => g.view().pp.state === 'ok'), 'connected with nothing live');
    assert.strictEqual(g.view().pp.text, '');
    P.st.none = false;
    assert.ok(await wait(() => g.view().pp.text === 'I know who I am'), 'first slide clicked');
    P.st.none = true;
    assert.ok(await wait(() => g.view().pp.text === '' && g.view().pp.state === 'ok'));
    P.st.none = false;
    P.st.mute = true;
    assert.ok(await wait(() => g.view().pp.state === 'error' && /in time/.test(g.view().pp.error)), 'silent');
    P.st.mute = false;
    assert.ok(await wait(() => g.view().pp.state === 'ok' && g.view().pp.text === 'I know who I am'), 'comes back');
  } finally {
    g.stop();
    P.close();
  }
});

test('ProPresenter: one lyrics graphic at a time; other graphics stay; the address is never sent out', async () => {
  const d = tmp();
  const g = createGraphics({ file: path.join(d, 'g.json'), dir: path.join(d, 'img') });
  const a = g.command({ op: 'add', kind: 'text', patch: { lyrics: { on: true } } }).id;
  const b = g.command({ op: 'add', kind: 'text', patch: { lyrics: { on: true } } }).id;
  const c = g.command({ op: 'add', kind: 'lower' }).id;
  const on = (id) => g.view().layers.find((x) => x.id === id).on;
  g.command({ op: 'show', id: c });
  g.command({ op: 'show', id: a });
  g.command({ op: 'show', id: b });
  assert.deepStrictEqual([on(a), on(b), on(c)], [false, true, true]);
  g.command({ op: 'ppSet', host: 'secret-mac.local', port: 1025 });
  g.command({ op: 'showSave', name: 'Sunday' });
  for (const v of [g.view(), g.renderView(), g.exportPackage()]) assert.ok(!JSON.stringify(v).includes('secret-mac'));
  assert.strictEqual(g.command({ op: 'add', kind: 'clock', patch: { lyrics: { on: true } } }).ok, true);
  assert.strictEqual(g.view().layers[3].lyrics.on, false, 'only text graphics can carry lyrics');
  g.stop();
});

test('ProPresenter: graphics saved before 1.9.3 load as they were', () => {
  const d = tmp();
  const g = createGraphics({ file: path.join(d, 'g.json') });
  g.command({ op: 'add', kind: 'text', patch: { text: { line1: 'Old' } } });
  g.stop();
  const j = JSON.parse(fs.readFileSync(path.join(d, 'g.json'), 'utf8'));
  delete j.pp;
  delete j.layers[0].lyrics;
  fs.writeFileSync(path.join(d, 'g.json'), JSON.stringify(j));
  const g2 = createGraphics({ file: path.join(d, 'g.json') });
  assert.strictEqual(g2.view().layers[0].lyrics.on, false);
  assert.strictEqual(g2.view().layers[0].text.line1, 'Old');
  assert.strictEqual(g2.view().pp.state, 'off');
  g2.stop();
});
