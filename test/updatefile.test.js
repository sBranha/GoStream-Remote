'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { evaluate, fileIsGood } = require('../src/update-check');

test('a damaged update of the right size is refused', async () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gsup-')), 'a.exe');
  const good = crypto.randomBytes(300000);
  const digest = 'sha256:' + crypto.createHash('sha256').update(good).digest('hex');
  const rel = (d) => evaluate({ tag_name: 'v9.0.0', assets: [{ name: 'GoStream-Remote-Setup-9.0.0.exe', state: 'uploaded', size: good.length, digest: d, browser_download_url: 'x' }] }, '1.9.0', 'win32').asset;
  assert.equal(await fileIsGood(f, rel(digest)), false, 'missing');
  fs.writeFileSync(f, good);
  assert.equal(await fileIsGood(f, rel(digest)), true);
  const bad = Buffer.from(good); bad.fill(0, 1000, 5000); fs.writeFileSync(f, bad);
  assert.equal(await fileIsGood(f, rel(digest)), false, 'right size, wrong contents');
  assert.equal(await fileIsGood(f, rel(undefined)), true, 'no digest: size only');
  fs.writeFileSync(f, good.subarray(0, 1000));
  assert.equal(await fileIsGood(f, rel(undefined)), false, 'cut short');
});
