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
  assert.strictEqual(L2.style.size, 600, 'clamped');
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
  t += 2_500; // it holds 0:00 for 2 seconds, then leaves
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
  assert.ok(fs.readFileSync(g.fileOf(r.id).path).equals(PNG));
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

test('graphics: older saved graphics are brought up to date (corners, missing fields)', () => {
  const d = tmp();
  const file = path.join(d, 'g.json');
  fs.writeFileSync(file, JSON.stringify({ page: { bg: 'blue' }, layers: [{ id: 'old1', kind: 'lower', name: 'Old', on: false, x: 1, y: 2, w: 300, h: 100, style: { radius: 20, corners: '0110', bg: '#112233' }, text: { line1: 'A', line2: 'B' } }] }));
  const g = createGraphics({ file, dir: path.join(d, 'img') });
  const L = g.view().layers[0];
  assert.deepStrictEqual(L.style.r, [0, 20, 20, 0]);
  assert.strictEqual(L.style.bg, '#112233');
  assert.strictEqual(L.autoHide, 0, 'old graphics stay up until hidden');
  assert.ok(Array.isArray(L.fx) && L.shape3d && L.cd.layout === 'plain');
  assert.strictEqual(g.view().page.bg, 'blue');
  g.stop();
});

test('graphics: auto-hide, bring back, undo, sequences and the rundown', async () => {
  const d = tmp();
  let t = 5_000_000;
  const g = createGraphics({ file: path.join(d, 'g.json'), dir: path.join(d, 'img'), now: () => t });
  const a = g.command({ op: 'add', kind: 'lower' }).id; // lower thirds leave by themselves after 6 s
  const b = g.command({ op: 'add', kind: 'text' }).id;
  const on = (id) => g.view().layers.find((x) => x.id === id).on;
  g.command({ op: 'show', id: a });
  t += 6500;
  await new Promise((r) => setTimeout(r, 350));
  assert.strictEqual(on(a), false, 'left by itself');
  // Hide all, then Bring back
  g.command({ op: 'show', id: b });
  g.command({ op: 'hideAll' });
  assert.strictEqual(on(b), false);
  assert.strictEqual(g.command({ op: 'retake' }).n, 1);
  assert.strictEqual(on(b), true);
  // undo a design change
  g.command({ op: 'update', id: b, patch: { text: { line1: 'Changed' } } });
  g.command({ op: 'undo' });
  assert.strictEqual(g.view().layers.find((x) => x.id === b).text.line1, 'Welcome');
  assert.strictEqual(on(b), true, 'undo leaves what is on screen alone');
  // a sequence: hide b, wait, show a
  const s = g.command({ op: 'seqSave', seq: { name: 'Intro', steps: [{ a: 'hide', id: b }, { a: 'wait', s: 0.05 }, { a: 'show', id: a }] } });
  g.command({ op: 'seqRun', id: s.id });
  assert.strictEqual(on(b), false);
  await new Promise((r) => setTimeout(r, 120));
  assert.strictEqual(on(a), true);
  // the rundown: each segment brings its own graphics and takes the rest off
  g.command({ op: 'rdSave', items: [{ name: 'Open', show: [b] }, { name: 'Talk', show: [a] }] });
  g.command({ op: 'rd', action: 'next' });
  assert.ok(on(b) && !on(a));
  g.command({ op: 'rd', action: 'next' });
  assert.ok(on(a) && !on(b));
  assert.strictEqual(g.view().rundown.cur, 1);
  g.stop();
});

test('graphics: brand kit changes every graphic that uses a brand colour; names list; countdown to a time', () => {
  const d = tmp();
  const g = createGraphics({ file: path.join(d, 'g.json'), dir: path.join(d, 'img') });
  const a = g.command({ op: 'add', kind: 'lower', patch: { style: { accent: '#ef9f27', bg: '#0c0f16' } } }).id;
  g.command({ op: 'brand', brand: { primary: '#123456' } });
  assert.strictEqual(g.view().layers[0].style.accent, '#123456');
  assert.strictEqual(g.view().page.brand.primary, '#123456');
  g.command({ op: 'update', id: a, patch: { items: [{ a: 'One', b: 'x' }, { a: 'Two' }, { a: 'Three' }] } });
  g.command({ op: 'item', id: a, action: 'next' });
  g.command({ op: 'item', id: a, action: 'next' });
  g.command({ op: 'item', id: a, action: 'next' });
  assert.strictEqual(g.view().layers[0].idx, 2, 'stops at the end');
  const c = g.command({ op: 'add', kind: 'countdown', patch: { cd: { mode: 'to', to: '23:59' } } }).id;
  g.command({ op: 'cd', id: c, action: 'start' });
  const C = g.view().layers.find((x) => x.id === c);
  assert.ok(C.cd.running && C.cd.endAt > Date.now() && C.cd.endAt - Date.now() <= 24 * 3600 * 1000);
  g.stop();
});

test('graphics: linked files, video upload by stream, Range requests, export and import', async () => {
  const d = tmp();
  const host = createHost({ uiDir: path.join(__dirname, '..', 'ui'), autoScan: false, autoConnect: false, graphicsFile: path.join(d, 'g.json'), graphicsDir: path.join(d, 'img'), gfxFetch: null });
  const port = await host.listen(0, '127.0.0.1');
  const req = (method, p, body, headers = {}) =>
    new Promise((resolve) => {
      const r = http.request({ host: '127.0.0.1', port, method, path: p, headers: { 'X-GSR': '1', ...headers } }, (res) => { const parts = []; res.on('data', (c) => parts.push(c)); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, b: Buffer.concat(parts) })); });
      r.end(body);
    });
  try {
    // a "video" (WebM bytes) on this computer, used where it is
    const vid = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(5000, 7)]);
    const vp = path.join(d, 'loop.webm');
    fs.writeFileSync(vp, vid);
    const link = host.graphics.addLink(vp);
    assert.ok(link.ok && link.kind === 'video' && link.id.startsWith('L'));
    const part = await req('GET', '/api/gfx-file/' + link.id, null, { Range: 'bytes=10-19' });
    assert.strictEqual(part.status, 206);
    assert.strictEqual(part.b.length, 10);
    assert.strictEqual(part.headers['content-range'], 'bytes 10-19/5004');
    assert.ok(host.graphics.addLink(path.join(d, 'g.json')).ok === false, 'not a picture, video or font');
    // an upload arrives as a stream
    const up = JSON.parse((await req('POST', '/api/gfx-file?name=clip.webm', vid)).b);
    assert.ok(up.ok && up.kind === 'video' && /\.webm$/.test(up.id));
    const bad = JSON.parse((await req('POST', '/api/gfx-file?name=x.html', Buffer.from('<html>hello world</html>'))).b);
    assert.strictEqual(bad.ok, false);
    // export, then import into a fresh booth computer
    host.graphics.command({ op: 'add', kind: 'text', patch: { text: { line1: 'Packed' }, image: host.graphics.addFile('l.png', PNG).id } });
    const pkg = JSON.parse((await req('GET', '/api/gfx-export')).b);
    assert.strictEqual(pkg.app, 'gostream-remote-graphics');
    assert.strictEqual(Object.keys(pkg.files).length, 1);
    const d2 = tmp();
    const { createGraphics: cg } = require('../src/graphics');
    const g2 = cg({ file: path.join(d2, 'g.json'), dir: path.join(d2, 'img') });
    const r = g2.importPackage(pkg, 'replace');
    assert.ok(r.ok && r.n === 1);
    assert.ok(g2.fileOf(g2.view().layers[0].image));
    g2.stop();
    // the second graphics page is counted separately
    const ev = http.get({ host: '127.0.0.1', port, path: '/api/gfx-events?out=2' }, () => {});
    await new Promise((res) => setTimeout(res, 120));
    assert.strictEqual(host.graphics.view().clients.second, 1);
    ev.destroy();
  } finally {
    await host.close();
  }
});

test('QR codes: right size and finder patterns', () => {
  const QR = require('../ui/qr.js');
  const m = QR.matrix('https://example.com/give');
  assert.strictEqual(m.length, 25, 'version 2 for 24 characters at level M');
  for (const [r, c] of [[0, 0], [0, m.length - 7], [m.length - 7, 0]]) {
    assert.strictEqual(m[r][c], 1);
    assert.strictEqual(m[r + 1][c + 1], 0);
    assert.strictEqual(m[r + 3][c + 3], 1);
  }
  assert.ok(QR.svg('x'.repeat(380)).startsWith('<svg'));
});
