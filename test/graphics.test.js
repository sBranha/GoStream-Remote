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
    const zip = (await req('GET', '/api/gfx-export')).b;
    assert.strictEqual(zip.toString('latin1', 0, 2), 'PK', 'export is a ZIP');
    const zf = path.join(d, 'pkg.gsrgfx');
    fs.writeFileSync(zf, zip);
    const names = require('../src/gfxzip').listZip(zf).map((e) => e.name);
    assert.ok(names.includes('graphics.json') && names.filter((n) => n.startsWith('files/')).length === 1, 'graphics plus the picture they use');
    // import it into a fresh booth computer
    const d2 = tmp();
    const host2 = createHost({ uiDir: path.join(__dirname, '..', 'ui'), autoScan: false, autoConnect: false, graphicsFile: path.join(d2, 'g.json'), graphicsDir: path.join(d2, 'img'), gfxFetch: null });
    const port2 = await host2.listen(0, '127.0.0.1');
    const imp = await new Promise((resolve) => {
      const r = http.request({ host: '127.0.0.1', port: port2, method: 'POST', path: '/api/gfx-import?mode=replace', headers: { 'X-GSR': '1' } }, (res) => { const parts = []; res.on('data', (c) => parts.push(c)); res.on('end', () => resolve(JSON.parse(Buffer.concat(parts)))); });
      r.end(zip);
    });
    assert.ok(imp.ok && imp.n === 1, JSON.stringify(imp));
    const L2 = host2.graphics.view().layers[0];
    assert.strictEqual(L2.text.line1, 'Packed');
    assert.ok(fs.readFileSync(host2.graphics.fileOf(L2.image).path).equals(PNG), 'the picture came across');
    // an export from 1.8.0 (one JSON file with the picture inside) still opens
    const legacy = { app: 'gostream-remote-graphics', version: 1, layers: [{ id: 'abc', kind: 'text', text: { line1: 'Old file' } }], files: { x: { name: 'l.png', data: PNG.toString('base64') } } };
    const imp2 = await new Promise((resolve) => {
      const r = http.request({ host: '127.0.0.1', port: port2, method: 'POST', path: '/api/gfx-import', headers: { 'X-GSR': '1' } }, (res) => { const parts = []; res.on('data', (c) => parts.push(c)); res.on('end', () => resolve(JSON.parse(Buffer.concat(parts)))); });
      r.end(JSON.stringify(legacy));
    });
    assert.ok(imp2.ok && imp2.n === 1);
    await host2.close();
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

test('1.8.1: Clear All and fade to black pause automation; a running sequence cannot bring graphics back', async () => {
  const d = tmp();
  const g = createGraphics({ file: path.join(d, 'g.json'), dir: path.join(d, 'img') });
  const a = g.command({ op: 'add', kind: 'text' }).id;
  const on = () => g.view().layers.find((x) => x.id === a).on;
  g.command({ op: 'page', page: { hideOnFtb: true } });
  const s = g.command({ op: 'seqSave', seq: { name: 'Later', steps: [{ a: 'wait', s: 0.15 }, { a: 'show', id: a }] } }).id;
  g.command({ op: 'seqRun', id: s });
  assert.strictEqual(g.view().seqRun[s], 'running');
  g.switcherEvent({ type: 'ftb', on: true });
  assert.ok(g.view().page.paused && g.view().page.pausedWhy === 'ftb');
  await new Promise((r) => setTimeout(r, 300));
  assert.strictEqual(on(), false, 'the sequence was stopped');
  assert.strictEqual(g.command({ op: 'seqRun', id: s }).ok, false, 'no sequences while paused');
  assert.strictEqual(g.command({ op: 'show', id: a, auto: true }).ok, false, 'nothing automatic');
  assert.strictEqual(g.command({ op: 'show', id: a }).ok, true, 'the operator still can');
  g.command({ op: 'hide', id: a });
  g.command({ op: 'resume' });
  assert.strictEqual(g.view().page.paused, false);
  // Clear All: everything off, running sequences stopped
  g.command({ op: 'show', id: a });
  g.command({ op: 'seqRun', id: s });
  g.command({ op: 'clearAll' });
  assert.strictEqual(on(), false);
  assert.deepStrictEqual(g.view().seqRun, {});
  assert.strictEqual(g.view().page.pausedWhy, 'clear');
  g.stop();
});

test('1.8.1: sequences pause, resume and stop', async () => {
  const d = tmp();
  const g = createGraphics({ file: path.join(d, 'g.json'), dir: path.join(d, 'img') });
  const a = g.command({ op: 'add', kind: 'text' }).id;
  const s = g.command({ op: 'seqSave', seq: { name: 'S', steps: [{ a: 'wait', s: 0.2 }, { a: 'show', id: a }] } }).id;
  g.command({ op: 'seqRun', id: s });
  g.command({ op: 'seqPause', id: s });
  assert.strictEqual(g.view().seqRun[s], 'paused');
  await new Promise((r) => setTimeout(r, 400));
  assert.strictEqual(g.view().layers[0].on, false, 'paused: the wait does not run out');
  g.command({ op: 'seqResume', id: s });
  await new Promise((r) => setTimeout(r, 400));
  assert.strictEqual(g.view().layers[0].on, true);
  g.command({ op: 'hide', id: a });
  g.command({ op: 'seqRun', id: s });
  g.command({ op: 'seqStop', id: s });
  await new Promise((r) => setTimeout(r, 350));
  assert.strictEqual(g.view().layers[0].on, false, 'stopped');
  g.stop();
});

test('1.8.1: auto-hide survives a restart of the booth app', async () => {
  const d = tmp();
  const file = path.join(d, 'g.json');
  let t = 10_000_000;
  const g = createGraphics({ file, dir: path.join(d, 'img'), now: () => t });
  const a = g.command({ op: 'add', kind: 'lower' }).id; // leaves after 6 s
  g.command({ op: 'show', id: a });
  await new Promise((r) => setTimeout(r, 450)); // saved
  g.stop();
  t += 30_000; // the app was closed for 30 s
  const g2 = createGraphics({ file, dir: path.join(d, 'img'), now: () => t });
  await new Promise((r) => setTimeout(r, 350));
  assert.strictEqual(g2.view().layers[0].on, false, 'its time had passed: it is off');
  g2.stop();
  // a file saved by 1.8.0 (no leave time kept) gets its full time again
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  j.layers[0].on = true;
  delete j.layers[0].offAt;
  fs.writeFileSync(file, JSON.stringify(j));
  const g3 = createGraphics({ file, dir: path.join(d, 'img'), now: () => t });
  assert.strictEqual(g3.view().layers[0].offAt, t + 6000);
  g3.stop();
});

test('1.8.1: count-up timers never go below zero; order ignores repeated ids', () => {
  const d = tmp();
  let t = 1_000_000;
  const g = createGraphics({ file: path.join(d, 'g.json'), dir: path.join(d, 'img'), now: () => t });
  const c = g.command({ op: 'add', kind: 'countdown', patch: { cd: { mode: 'up' } } }).id;
  g.command({ op: 'cd', id: c, action: 'start' });
  t += 30_000;
  g.command({ op: 'cd', id: c, action: 'add', seconds: -120 });
  const C = g.view().layers.find((x) => x.id === c).cd;
  assert.ok(t - C.startAt >= 0, 'not negative');
  const b = g.command({ op: 'add', kind: 'text' }).id;
  g.command({ op: 'order', ids: [b, b, c, b] });
  assert.deepStrictEqual(g.view().layers.map((x) => x.id), [b, c]);
  g.stop();
});

test('1.8.1: graphics pages get only drawing data; linked files that change or vanish are noticed', async () => {
  const d = tmp();
  const g = createGraphics({ file: path.join(d, 'g.json'), dir: path.join(d, 'img'), linkEvery: 80 });
  const fp = path.join(d, 'logo.png');
  fs.writeFileSync(fp, PNG);
  const id = g.addLink(fp).id;
  g.command({ op: 'add', kind: 'image', patch: { image: id } });
  g.command({ op: 'comment', action: 'add', name: 'Sam', text: 'private' });
  g.command({ op: 'showSave', name: 'Sunday' });
  const rv = JSON.stringify(g.renderView());
  assert.ok(!rv.includes(d), 'no file paths');
  assert.ok(!rv.includes('private') && !rv.includes('Sunday') && !rv.includes('comments'), 'no comments or saved shows');
  assert.ok(!JSON.stringify(g.view()).includes(fp), 'the app gets no paths either');
  const v1 = g.view().links[0].v;
  await new Promise((r) => setTimeout(r, 30));
  fs.writeFileSync(fp, Buffer.concat([PNG, Buffer.alloc(10)]));
  await new Promise((r) => setTimeout(r, 250));
  assert.notStrictEqual(g.view().links[0].v, v1, 'the change is noticed (the page loads it again)');
  fs.unlinkSync(fp);
  await new Promise((r) => setTimeout(r, 250));
  assert.strictEqual(g.view().links[0].missing, true);
  g.report('could not play the video');
  assert.strictEqual(g.view().problems.reports[0].msg, 'could not play the video');
  g.stop();
});

test('1.8.2: delete many graphics at once, keep locked ones, one Undo brings them back', () => {
  const d = tmp();
  const g = createGraphics({ file: path.join(d, 'g.json'), dir: path.join(d, 'img') });
  const ids = Array.from({ length: 6 }, (_, i) => g.command({ op: 'add', kind: 'text', patch: { name: 'T' + i } }).id);
  g.command({ op: 'update', id: ids[1], patch: { locked: true } });
  g.command({ op: 'show', id: ids[2] });
  const r = g.command({ op: 'removeMany', ids: [ids[0], ids[1], ids[2], ids[3], 'nope'] });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.removed, 3);
  assert.deepStrictEqual(g.view().layers.map((x) => x.id), [ids[1], ids[4], ids[5]]);
  assert.strictEqual(g.command({ op: 'removeMany', ids: [] }).ok, false);
  g.command({ op: 'undo' });
  assert.strictEqual(g.view().layers.length, 6);
  g.stop();
  const saved = JSON.parse(fs.readFileSync(path.join(d, 'g.json'), 'utf8'));
  assert.strictEqual(saved.layers.length, 6);
});

test('1.8.2: weather town search works with the state typed after the town', async () => {
  const d = tmp();
  const places = [
    { name: 'Albertville', admin1: 'Auvergne-Rhône-Alpes', country: 'France', country_code: 'FR', latitude: 45.68, longitude: 6.39 },
    { name: 'Albertville', admin1: 'Alabama', admin2: 'Marshall', country: 'United States', country_code: 'US', latitude: 34.27, longitude: -86.21 },
    { name: 'Albertville', admin1: 'Minnesota', country: 'United States', country_code: 'US', latitude: 45.24, longitude: -93.65 },
  ];
  const asked = [];
  const gfxFetch = async (url) => {
    const name = decodeURIComponent(new URL(url).searchParams.get('name'));
    asked.push(name);
    return JSON.stringify({ results: places.filter((p) => p.name.toLowerCase() === name.toLowerCase()) });
  };
  const host = createHost({ uiDir: path.join(__dirname, '..', 'ui'), autoScan: false, autoConnect: false, graphicsFile: path.join(d, 'g.json'), graphicsDir: path.join(d, 'img'), gfxFetch });
  const port = await host.listen(0, '127.0.0.1');
  const ask = (q) => new Promise((resolve) => {
    const r = http.request({ host: '127.0.0.1', port, method: 'POST', path: '/api/cmd', headers: { 'X-GSR': '1', 'Content-Type': 'application/json' } }, (res) => { let b = ''; res.on('data', (c) => (b += c)); res.on('end', () => resolve(JSON.parse(b))); });
    r.end(JSON.stringify({ type: 'gfx', op: 'geocode', q }));
  });
  try {
    for (const q of ['Albertville Alabama', 'Albertville, Alabama', 'albertville al', 'Albertville, AL']) {
      const r = await ask(q);
      assert.deepStrictEqual(r.places.map((p) => p.name), ['Albertville, Alabama, United States'], q);
    }
    assert.strictEqual((await ask('Albertville')).places.length, 3, 'town alone still lists every Albertville');
    assert.strictEqual((await ask('Albertville France')).places[0].name, 'Albertville, Auvergne-Rhône-Alpes, France');
    assert.deepStrictEqual((await ask('Nowhere Special')).places, []);
  } finally {
    await host.close();
  }
});

test('1.8.4: build motion and live extras are kept, checked and limited', () => {
  const d = tmp();
  const g = createGraphics({ file: path.join(d, 'g.json'), dir: path.join(d, 'img') });
  const id = g.command({ op: 'add', kind: 'lower', patch: { build: 'wipe', buildOut: 'fade', energy: 9, stagger: -5, deco: { bars: true, dot: 1, evil: true }, style: { brush: true, tabPlain: true } } }).id;
  let L = g.view().layers.find((x) => x.id === id);
  assert.strictEqual(L.build, 'wipe');
  assert.strictEqual(L.buildOut, 'fade');
  assert.strictEqual(L.energy, 3, 'bounce is capped');
  assert.strictEqual(L.stagger, 0, 'gap is never below zero');
  assert.deepStrictEqual(L.deco, { bars: true, dot: true, check: false, ring: false });
  assert.strictEqual(L.style.brush, true);
  assert.strictEqual(L.style.tabPlain, true);
  g.command({ op: 'update', id, patch: { build: 'explode', buildOut: 'nope' } });
  L = g.view().layers.find((x) => x.id === id);
  assert.strictEqual(L.build, 'wipe', 'unknown build ignored');
  assert.strictEqual(L.buildOut, 'fade');
  g.command({ op: 'update', id, patch: { build: '' } });
  assert.strictEqual(g.view().layers.find((x) => x.id === id).build, '', 'build can be turned off');
  // graphics made before 1.8.4 move as they always did
  const old = g.command({ op: 'add', kind: 'text' }).id;
  assert.strictEqual(g.view().layers.find((x) => x.id === old).build, '');
  assert.strictEqual(g.renderView().layers.find((x) => x.id === id).deco.bars, true, 'graphics pages get the extras');
  g.stop();
});

test('1.8.5: a new graphics setup is see-through; a saved green setting is kept', () => {
  const d = tmp();
  const g = createGraphics({ file: path.join(d, 'g.json'), dir: path.join(d, 'img') });
  assert.strictEqual(g.view().page.bg, 'transparent');
  assert.strictEqual(g.renderView().page.bg, 'transparent');
  g.command({ op: 'page', page: { bg: 'green' } });
  g.stop();
  const g2 = createGraphics({ file: path.join(d, 'g.json'), dir: path.join(d, 'img') });
  assert.strictEqual(g2.view().page.bg, 'green', 'someone already keying green keeps green');
  g2.stop();
});

test('1.8.6: the graphics page can say what its browser plays; values are checked', () => {
  const d = tmp();
  const g = createGraphics({ file: path.join(d, 'g.json'), dir: path.join(d, 'img') });
  g.pageInfo('main', { ua: 'x'.repeat(500), mp4: true, webm: 'blocked', hevc: 'evil', w: 1920, h: 99999 });
  const I = g.view().pageInfo.main;
  assert.strictEqual(I.mp4, true);
  assert.strictEqual(I.webm, 'blocked');
  assert.strictEqual(I.hevc, null, 'unknown values are dropped');
  assert.strictEqual(I.ua.length, 200);
  assert.strictEqual(I.h, 10000);
  assert.strictEqual(g.renderView().pageInfo, undefined, 'graphics pages are not sent this');
  g.stop();
});

test('1.8.7: graphics go to the GoStream by default; OBS can be picked; pages are told', () => {
  const d = tmp();
  const g = createGraphics({ file: path.join(d, 'g.json'), dir: path.join(d, 'img') });
  assert.strictEqual(g.view().page.target, 'gostream');
  assert.strictEqual(g.renderView().page.target, 'gostream');
  g.command({ op: 'page', page: { target: 'obs' } });
  assert.strictEqual(g.renderView().page.target, 'obs');
  g.command({ op: 'page', page: { target: 'tv' } });
  assert.strictEqual(g.view().page.target, 'obs', 'unknown places ignored');
  g.stop();
});
