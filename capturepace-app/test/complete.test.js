const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { merge, gaps, warning, readAll } = require('../src/lib/complete');
const f = (n, x = {}) => Object.assign({ path: `\\Card\\DCIM\\100NCZ_8\\_DSC${n}.JPG`, name: `_DSC${n}.JPG`, size: 9, date: '2026-12-29T19:12:43.000Z' }, x);
const all = [5627, 5628, 5629, 5630, 5631, 5632].map((n) => f(n));
const passes = (...list) => { let i = 0; const fn = async () => { const v = list[Math.min(i, list.length - 1)]; fn.count = ++i; if (v instanceof Error) throw v; return Array.isArray(v) ? { files: v, blanks: 0 } : v; }; return fn; };
const without = (n) => all.filter((x) => !x.name.includes(n));
test('the night of December 29: one picture left off the first list is found', async () => { const r = await readAll(passes(without(5630), all)); assert.equal(r.files.length, 6); assert.deepEqual(r.missing, []); assert.equal(warning(r), ''); });
test('missing off the end of the list is found too', async () => { const r = await readAll(passes(without(5632), all)); assert.equal(r.files.length, 6); });
test('a good camera is read twice, no more', async () => { const p = passes(all); await readAll(p); assert.equal(p.count, 2); });
test('a nameless entry means look again', async () => { const p = passes({ files: without(5630), blanks: 1 }, { files: without(5630), blanks: 1 }, all); const r = await readAll(p); assert.equal(r.files.length, 6); });
test('still missing after looking again: it says so', async () => { const p = passes(without(5630)); const r = await readAll(p); assert.equal(p.count, 3); assert.match(warning(r), /Picture _DSC5630 is not on/); });
test('first try fails, later ones work', async () => { const r = await readAll(passes(new Error('x'), all)); assert.equal(r.files.length, 6); assert.equal(r.unchecked, false); });
test('only one good reading: it says so', async () => { const r = await readAll(passes(all, new Error('x'))); assert.equal(r.files.length, 6); assert.match(warning(r), /Don't erase the card/); });
test('nothing works: the error comes through', async () => { await assert.rejects(readAll(passes(new Error('gone'))), /gone/); });
test('fuller details win', () => assert.equal(merge([f(1111, { size: 0, date: null })], [f(1111)])[0].size, 9));
test('a new numbering run is not missing pictures', () => assert.deepEqual(gaps([f('0001'), f('0002'), f(9998), f(9999)]), []));

const { Importer } = require('../src/importer'); const { driveFiles } = require('../src/sources');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cp-'));
const plan = (from, to, n) => Array.from({ length: n }, (_, i) => { const s = path.join(from, `a${i}.jpg`); fs.writeFileSync(s, 'photo' + i); return { src: s, dest: path.join(to, 'JPEG', `a${i}.jpg`), size: 6, key: 'k' + i, eventIndex: 0 }; });
test('card import copies all, and a stuck one is tried again', async () => {
  const a = tmp(), b = tmp(); const items = plan(a, b, 5); const real = fs.promises.copyFile; let n = 0;
  fs.promises.copyFile = async (s, d) => { if (s.endsWith('a2.jpg') && n++ < 2) throw new Error('hiccup'); return real(s, d); };
  const r = await new Importer({ source: { kind: 'drive' }, mainFolder: b }).run(items); fs.promises.copyFile = real;
  assert.equal(r.copied, 5); assert.equal(r.failed.length, 0); assert.equal(fs.readdirSync(path.join(b, 'JPEG')).length, 5);
});
test('one that never copies is reported once', async () => {
  const a = tmp(), b = tmp(); const items = plan(a, b, 3); fs.unlinkSync(items[1].src);
  const r = await new Importer({ source: { kind: 'drive' }, mainFolder: b }).run(items); assert.equal(r.copied, 2); assert.equal(r.failed.length, 1);
});
test('camera import tries again the ones that fail', { skip: process.platform === 'win32' }, async () => {
  const a = tmp(), b = tmp(); const items = plan(a, b, 6); const exe = path.join(a, 'helper');
  fs.writeFileSync(exe, `#!${process.execPath}\nconst fs=require('fs'),p=require('path');const l=JSON.parse(fs.readFileSync(process.argv[4]));const first=!fs.existsSync('${a}/ran');fs.writeFileSync('${a}/ran','');l.forEach((x,index)=>{if(first&&index===3)return console.log(JSON.stringify({type:'failed',index,message:'busy'}));if(first&&index===5)return;fs.mkdirSync(p.dirname(x.dest),{recursive:true});fs.copyFileSync(x.src,x.dest);console.log(JSON.stringify({type:'copied',index,bytes:6}))});console.log('{"type":"done"}');`); fs.chmodSync(exe, 0o755);
  const r = await new Importer({ source: { kind: 'camera', deviceId: 'x' }, helper: { exe }, mainFolder: b }).run(items);
  assert.equal(r.copied, 6); assert.equal(r.failed.length, 0); assert.equal(new Set(r.doneKeys).size, 6);
});
test('card listing', async () => { const a = tmp(); fs.mkdirSync(path.join(a, 'DCIM', '100'), { recursive: true }); fs.writeFileSync(path.join(a, 'DCIM', '100', 'x.jpg'), 'q'); const r = await driveFiles({ root: a, name: 'c' }); assert.equal(r.files.length, 1); assert.deepEqual(r.unreadable, []); });
const { tally } = require('../src/lib/complete');
const shot = (n, x = {}) => ({ files: [Object.assign({ name: `_DSC${n}.JPG`, key: 'k' + n }, x)] });
test('the count: all in, some before and some now', () => { const t = tally({ shots: [shot(1, { imported: true }), shot(2), shot(3)], doneKeys: ['k2', 'k3'], wanted: () => true }); assert.equal(t.total, 3); assert.equal(t.copied, 3); assert.equal(t.more, ''); });
test('the count: one left behind is named', () => { const t = tally({ shots: [shot(1), shot(2)], doneKeys: ['k2'], wanted: () => true }); assert.equal(t.copied, 1); assert.deepEqual(t.left, ['_DSC1']); });
test('the count: kinds turned off in Settings are not held against it', () => { const t = tally({ shots: [{ files: [{ name: 'a.NEF', key: 'r' }, { name: 'a.JPG', key: 'j' }] }], doneKeys: ['j'], wanted: (n) => /jpg/i.test(n) }); assert.equal(t.total, 1); assert.equal(t.copied, 1); });
