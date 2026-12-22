'use strict';
const test = require('node:test'), assert = require('node:assert'), { pick, newer } = require('../src/update-check');
const rel = (v, o) => Object.assign({ tag_name: 'stage-designer-v' + v, assets: [{ name: 'Stage-Designer-Setup-' + v + '.exe', state: 'uploaded', size: 5, browser_download_url: 'u' + v, digest: 'sha256:' + 'AB'.repeat(32) }, { name: 'Stage-Designer-' + v + '.dmg', state: 'uploaded', size: 6, browser_download_url: 'd' + v }] }, o);
test('picks the newest for each computer', () => {
  const l = [{ tag_name: 'v9.9.9', assets: [{ name: 'GoStream-Remote-Setup-9.9.9.exe', state: 'uploaded' }] }, rel('1.0.1'), rel('1.0.10'), rel('1.0.2')];
  assert.strictEqual(pick(l, '1.0.0', 'win32').version, '1.0.10'); assert.strictEqual(pick(l, '1.0.0', 'darwin').url, 'd1.0.10'); assert.strictEqual(pick(l, '1.0.0', 'win32').sha256, 'ab'.repeat(32));
});
test('nothing newer, unfinished or test releases are skipped', () => {
  assert.strictEqual(pick([rel('1.0.0')], '1.0.0', 'win32'), null); assert.strictEqual(pick([rel('1.1.0', { assets: [] })], '1.0.0', 'win32'), null);
  assert.strictEqual(pick([rel('1.1.0', { prerelease: true }), rel('1.2.0', { draft: true })], '1.0.0', 'win32'), null); assert.strictEqual(pick({ message: 'rate limit' }, '1.0.0', 'win32'), null); assert.ok(!newer('x', '1.0.0'));
});
