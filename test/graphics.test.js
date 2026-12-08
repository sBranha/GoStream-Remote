'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { createGraphics } = require('../src/graphics');
const { createHost } = require('../src/host');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'gsr-gfx-'));
const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(64, 1)]);

test('graphics: add, change, show/hide, order, countdown, saved to disk', async () => {
  const d = tmp();
  let t = 1_000_000;
  const events = [];
  const g = createGraphics({ file: path.join(d, 'g.json'), dir: path.join(d, 'img'), broadcast: (e, v) => events.push(e), now: () => t });
  const a = g.command({ op: 'add', kind: 'lower' });
  assert.ok(a.ok && a.id);
  const L = g.view().layers[0];
  assert.strictEqual(L.kind, 'lower');
  assert.strictEqual(L.on, false);
  // only known, in-range values get in
  g.command({ op: 'update', id: a.id, patch: { text: { line1: 'Pastor Dan', line2: 'Lead pastor' }, style: { size: 9999, color: 'red', bg: '#112233', font: 'x}<script>' }, x: 50, bogus: 1 } });
  const L2 = g.view().layers[0];
  assert.strictEqual(L2.text.line1, 'Pastor Dan');
  assert.strictEqual(L2.style.size, 400, 'clamped');
  assert.strictEqual(L2.style.color, '#ffffff', 'bad color ignored');
  assert.strictEqual(L2.style.bg, '#112233');
  assert.ok(!L2.style.font.includes('<'), 'unsafe font name ignored');
  assert.strictEqual(L2.x, 50);
  assert.ok(!('bogus' in L2));
  assert.strictEqual(g.command({ op: 'toggle', id: a.id }).on, true);
  const b = g.command({ op: 'add', kind: 'clock' });
  g.command({ op: 'order', ids: [b.id, a.id] });
  assert.deepStrictEqual(g.view().layers.map((x) => x.id), [b.id, a.id]);
  g.command({ op: 'hideAll' });
  assert.ok(g.view().layers.every((x) => !x.on));
  // countdown: set 90 s, start, 30 s later 60 left; pause keeps it; at zero it hides itself if asked
  const c = g.command({ op: 'add', kind: 'countdown' });
  g.command({ op: 'cd', id: c.id, action: 'set', seconds: 90 });
  g.command({ op: 'update', id: c.id, patch: { cd: { hideAtZero: true } } });
  g.command({ op: 'show', id: c.id });
  g.command({ op: 'cd', id: c.id, action: 'start' });
  t += 30_000;
  g.command({ op: 'cd', id: c.id, action: 'pause' });
  assert.strictEqual(g.view().layers.find((x) => x.id === c.id).cd.left, 60_000);
  g.command({ op: 'cd', id: c.id, action: 'start' });
  t += 61_000;
  await new Promise((r) => setTimeout(r, 400));
  const C = g.view().layers.find((x) => x.id === c.id);
  assert.strictEqual(C.cd.running, false);
  assert.strictEqual(C.on, false, 'hid itself at zero');
  assert.ok(events.length > 5);
  await new Promise((r) => setTimeout(r, 400));
  const saved = JSON.parse(fs.readFileSync(path.join(d, 'g.json'), 'utf8'));
  assert.strictEqual(saved.layers.length, 3);
});

test('graphics: pictures and fonts are checked by their bytes', () => {
  const d = tmp();
  const g = createGraphics({ file: path.join(d, 'g.json'), dir: path.join(d, 'img') });
  const r = g.addFile('logo.png', PNG);
  assert.ok(r.ok && /\.png$/.test(r.id));
  assert.ok(g.fileOf(r.id).buf.equals(PNG));
  assert.strictEqual(g.addFile('x.html', Buffer.from('<html><script>alert(1)</script></html>')).ok, false);
  assert.strictEqual(g.addFile('x.svg', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')).ok, false, 'no SVG (it can carry script)');
  assert.strictEqual(g.fileOf('../g.json'), null);
  const f = g.addFile('Church.woff2', Buffer.concat([Buffer.from('wOF2'), Buffer.alloc(40)]));
  assert.ok(f.ok && f.kind === 'font');
  assert.match(g.view().fonts[0].family, /^gfx-/);
});

test('graphics through the booth computer: page, events without PIN, commands with PIN', async () => {
  const d = tmp();
  const host = createHost({ uiDir: path.join(__dirname, '..', 'ui'), autoScan: false, autoConnect: false, graphicsFile: path.join(d, 'g.json'), graphicsDir: path.join(d, 'img') });
  const port = await host.listen(0, '127.0.0.1');
  const get = (p) => new Promise((resolve) => http.get({ host: '127.0.0.1', port, path: p }, (res) => { let b = ''; res.on('data', (c) => (b += c)); res.on('end', () => resolve({ status: res.statusCode, b })); }));
  const cmd = (c) =>
    new Promise((resolve) => {
      const req = http.request({ host: '127.0.0.1', port, method: 'POST', path: '/api/cmd', headers: { 'X-GSR': '1', 'Content-Type': 'application/json' } }, (res) => { let b = ''; res.on('data', (x) => (b += x)); res.on('end', () => resolve(JSON.parse(b))); });
      req.end(JSON.stringify(c));
    });
  try {
    const page = await get('/graphics');
    assert.strictEqual(page.status, 200);
    assert.ok(page.b.includes('gfx-render.js'));
    assert.strictEqual((await get('/gfx-render.js')).status, 200);
    // the graphics page hears about a change at once
    const got = [];
    const req = http.get({ host: '127.0.0.1', port, path: '/api/gfx-events' }, (res) => res.on('data', (c) => got.push(String(c))));
    await new Promise((r) => setTimeout(r, 100));
    const a = await cmd({ type: 'gfx', op: 'add', kind: 'text' });
    await cmd({ type: 'gfx', op: 'update', id: a.id, patch: { text: { line1: 'Welcome home' } } });
    await cmd({ type: 'gfx', op: 'show', id: a.id });
    await new Promise((r) => setTimeout(r, 150));
    const last = got.join('').split('event: gfx').pop();
    assert.ok(last.includes('Welcome home') && last.includes('"on":true'));
    req.destroy();
  } finally {
    await host.close();
  }
});

test('graphics: groups show and hide together; free picture placement is kept in range', () => {
  const d = tmp();
  const g = createGraphics({ file: path.join(d, 'g.json'), dir: path.join(d, 'img'), broadcast: () => {}, now: () => 1 });
  const a = g.command({ op: 'add', kind: 'lower' }).id;
  const b = g.command({ op: 'add', kind: 'clock' }).id;
  const c = g.command({ op: 'add', kind: 'text' }).id;
  g.command({ op: 'update', id: a, patch: { group: '  Guest  ' } });
  g.command({ op: 'update', id: b, patch: { group: 'Guest' } });
  assert.strictEqual(g.view().layers.find((x) => x.id === a).group, 'Guest');
  assert.strictEqual(g.command({ op: 'group', group: 'Guest', on: true }).on, true);
  const on = (id) => g.view().layers.find((x) => x.id === id).on;
  assert.ok(on(a) && on(b) && !on(c), 'only the group comes on');
  g.command({ op: 'group', group: 'Guest', on: false });
  assert.ok(!on(a) && !on(b));
  assert.strictEqual(g.command({ op: 'group', group: 'Nope', on: true }).ok, false);
  g.command({ op: 'update', id: a, patch: { bgPlace: 'free', bgX: -99999, bgY: 40, bgSize: 9000, bgFront: false } });
  const L = g.view().layers.find((x) => x.id === a);
  assert.strictEqual(L.bgPlace, 'free');
  assert.strictEqual(L.bgX, -3840);
  assert.strictEqual(L.bgY, 40);
  assert.strictEqual(L.bgSize, 4320);
  assert.strictEqual(L.bgFront, false);
});
