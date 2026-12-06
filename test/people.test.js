'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createPeople } = require('../src/people');

test('each person has a preset; only the admin sets PINs; PINs never leave the booth', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gsr-p-')), 'people.json');
  const sent = [];
  let t = 1000;
  const pp = createPeople({ file, broadcast: (e, d) => sent.push(d), now: () => t });
  const a = pp.command({ op: 'add', name: 'Steve', layout: { order: ['audio'], vert: true } });
  assert.ok(a.ok);
  assert.strictEqual(pp.command({ op: 'add', name: 'steve' }).ok, false, 'no duplicate names');
  // no admin yet: nobody can set a person's PIN
  assert.match(pp.command({ op: 'setPin', id: a.id, pin: '1234' }).error, /admin PIN first/);
  assert.ok(pp.command({ op: 'setAdmin', newPin: '9999' }).ok);
  assert.strictEqual(pp.command({ op: 'setAdmin', newPin: '1111' }).ok, false, 'changing the admin PIN needs the old one');
  assert.strictEqual(pp.command({ op: 'setPin', id: a.id, pin: '1234', adminPin: '0000' }).wrongPin, true);
  assert.ok(pp.command({ op: 'setPin', id: a.id, pin: '1234', adminPin: '9999' }).ok);
  // loading needs the person's PIN (or the admin's)
  assert.strictEqual(pp.command({ op: 'load', id: a.id }).needPin, true);
  assert.strictEqual(pp.command({ op: 'load', id: a.id, pin: '4321' }).wrongPin, true);
  const l = pp.command({ op: 'load', id: a.id, pin: '1234' });
  assert.deepStrictEqual(l.layout, { order: ['audio'], vert: true });
  assert.ok(pp.command({ op: 'load', id: a.id, adminPin: '9999' }).ok);
  assert.ok(pp.command({ op: 'save', id: a.id, pin: '1234', layout: { order: ['switch'] } }).ok);
  assert.strictEqual(pp.command({ op: 'save', id: a.id, layout: {} }).needPin, true);
  // what screens see: names and "has a PIN", nothing else
  const txt = JSON.stringify(sent) + JSON.stringify(pp.view());
  assert.ok(!/1234|9999|pin"\s*:\s*"[0-9a-f]{20}/.test(txt), 'no PINs or hashes sent to screens');
  assert.deepStrictEqual(pp.view().people, [{ id: a.id, name: 'Steve', hasPin: true }]);
  assert.ok(!fs.readFileSync(file, 'utf8').includes('1234'), 'PINs stored hashed');
  // guessing is slowed down
  for (let i = 0; i < 5; i++) pp.command({ op: 'load', id: a.id, pin: '0000' }, 'phone');
  assert.match(pp.command({ op: 'load', id: a.id, pin: '1234' }, 'phone').error, /Wait 30 seconds/);
  t += 31000;
  assert.ok(pp.command({ op: 'load', id: a.id, pin: '1234' }, 'phone').ok);
  // survives a restart
  const again = createPeople({ file });
  assert.ok(again.command({ op: 'load', id: a.id, pin: '1234' }).ok);
});
