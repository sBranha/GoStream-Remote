'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { compareVersions, evaluate, pickAsset } = require('../src/update-check');

const release = (tag, names, extra) =>
  Object.assign(
    {
      tag_name: tag,
      html_url: 'https://github.com/sBranha/GoStream-Remote/releases/tag/' + tag,
      body: 'notes',
      assets: names.map((n) => ({ name: n, browser_download_url: 'https://x/' + n, size: 10, state: 'uploaded' })),
    },
    extra
  );

test('version compare', () => {
  assert.strictEqual(compareVersions('1.4.1', '1.4.0'), 1);
  assert.strictEqual(compareVersions('v1.10.0', '1.9.9'), 1);
  assert.strictEqual(compareVersions('1.4.0', '1.4.0'), 0);
  assert.strictEqual(compareVersions('1.3.9', '1.4.0'), -1);
  assert.strictEqual(compareVersions('1.4.1', '1.4.0.0'), 1); // Stream Deck manifest style
  assert.strictEqual(compareVersions('junk', '1.0.0'), 0);
});

test('finds the right file for each computer', () => {
  const r = release('v1.5.0', [
    'GoStream-Remote-Setup-1.5.0.exe',
    'GoStream-Remote-1.5.0.dmg',
    'GoStream-Remote-Android-1.5.0.apk',
    'GoStream-Remote-StreamDeck-1.5.0.streamDeckPlugin',
  ]);
  assert.match(evaluate(r, '1.4.0', 'win32').asset.name, /Setup-1\.5\.0\.exe$/);
  assert.match(evaluate(r, '1.4.0', 'darwin').asset.name, /1\.5\.0\.dmg$/);
  assert.match(evaluate(r, '1.4.0', 'android').asset.name, /\.apk$/);
  assert.match(evaluate(r, '1.4.0', 'win32').streamdeck.name, /streamDeckPlugin$/);
});

test('nothing to do when up to date, or when the file is still being built', () => {
  const r = release('v1.5.0', ['GoStream-Remote-Setup-1.5.0.exe']);
  assert.strictEqual(evaluate(r, '1.5.0', 'win32'), null);
  assert.strictEqual(evaluate(r, '1.6.0', 'win32'), null);
  assert.strictEqual(evaluate(r, '1.4.0', 'darwin'), null); // Mac file not uploaded yet
  const half = release('v1.5.0', ['GoStream-Remote-1.5.0.dmg']);
  half.assets[0].state = 'starter';
  assert.strictEqual(pickAsset(half, 'darwin'), null);
  assert.strictEqual(evaluate(release('v9.0.0', ['GoStream-Remote-1.5.0.dmg'], { prerelease: true }), '1.0.0', 'darwin'), null);
});
