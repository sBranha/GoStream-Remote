// The program updating itself for real. node test/update.js <how to start it: program path> <the newer version's file> <newer version> [auto]
// Serves the newer file the way techboothapps.com does, then watches the old program turn into the new one.
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const [exe, file, V] = process.argv.slice(2), PORT = 8755, b = fs.readFileSync(file), good = crypto.createHash('sha256').update(b).digest('hex');
let bad = 0, sha = good, off = V, got = []; const ok = (n, v, x) => { if (!v) bad++; console.log((v ? 'PASS ' : 'FAIL ') + n + (v || x === undefined ? '' : ' -> ' + JSON.stringify(x))); }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const feed = http.createServer((q, r) => { got.push(q.url); if (q.url === '/slide-remote.json') return r.end(JSON.stringify({ version: off, files: Object.fromEntries(['win', 'mac', 'intel', 'linux'].map((k) => [k, { at: 'Slide-Remote-' + k + path.extname(file), sha256: sha, ext: path.extname(file) || '.bin' }])) })); r.end(b); });
const call = (o) => new Promise((r) => { const q = http.request({ host: '127.0.0.1', port: PORT, path: '/api', method: 'POST', headers: { 'X-Slide-Remote': '1' }, timeout: 60000 }, (s) => { let t = ''; s.on('data', (c) => (t += c)); s.on('end', () => { try { r(JSON.parse(t)); } catch (e) { r({}); } }); }); q.on('error', () => r({})); q.end(JSON.stringify(o)); });
const ver = async () => (await call({ op: 'hello' })).version, until = async (f, ms) => { for (let e = Date.now() + ms; Date.now() < e; await wait(400)) if (await f()) return true; return false; };
(async () => {
  await new Promise((r) => feed.listen(0, '127.0.0.1', r)); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sru-')); fs.writeFileSync(dir + '/settings.json', JSON.stringify({ Pro: '127.0.0.1:9' }));
  const env = { ...process.env, SLIDE_REMOTE_DIR: dir, SLIDE_REMOTE_FEED: `http://127.0.0.1:${feed.address().port}/`, ...(process.argv[5] ? { SLIDE_REMOTE_IDLE: '6s' } : {}) };
  spawn(exe, ['--serve'], { env, stdio: 'ignore', detached: true }).unref(); await until(ver, 15000); const was = await ver(); console.log('     started ' + was); ok('old one is running', was && was !== V, was);
  if (process.argv[5]) {   // by itself
    const look = () => new Promise((r) => http.get({ host: '127.0.0.1', port: PORT, path: '/pro/v1/playlists' }, (s) => { s.resume(); s.on('end', r); }).on('error', r));
    for (let i = 0; i < 14; i++) { await look(); await wait(1000); } ok('it had it ready', got.some((x) => !/json$/.test(x)), got); ok('but not while somebody is using it', (await ver()) === was); ok('then by itself, once nobody is', await until(async () => (await ver()) === V, 90000), await ver());
  } else {
    const t = (await call({ op: 'setadmin', pin: '4321' })).token; ok('nobody can start it without Admin', !!(await call({ op: 'update' })).error);
    off = was; ok('same version: nothing to do', (await call({ op: 'update', admin: t })).latest === true); off = V; sha = good.replace(/^./, (c) => (c === '0' ? '1' : '0')); ok('a damaged one is thrown away', /thrown away/.test((await call({ op: 'update', admin: t })).error || '') && (await ver()) === was); sha = good;
    const u = await call({ op: 'update', admin: t }); ok('says it’s going', u.going === V, u); ok('and comes back as the new one', await until(async () => (await ver()) === V, 90000), await ver());
  }
  await wait(1500); const s = JSON.parse(fs.readFileSync(dir + '/settings.json', 'utf8')); ok('settings are still there', (s.Screens ? s.Screens[0].Pro : s.Pro) === '127.0.0.1:9' && (process.argv[5] || !!s.Admin.Hash));
  const h = await call({ op: 'hello' }); if (h.admin) { const t = (await call({ op: 'unlock', pin: '4321' })).token; await call({ op: 'quit', admin: t }); }
  feed.close(); feed.closeAllConnections(); console.log(bad ? bad + ' failed' : 'all good'); process.exit(bad ? 1 : 0);
})();
