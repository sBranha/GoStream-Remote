const test = require('node:test'); const assert = require('node:assert');
const { matcher } = require('../src/lib/remember');
const m = matcher(['dsc_0001.jpg|500|1000', 'dsc_0002.jpg|500|', 'dsc_0003.jpg|7|10', 'dsc_0003.jpg|7|11']);
test('same photo, clock a hair off', () => { assert.equal(m('dsc_0001.jpg|500|999'), 'dsc_0001.jpg|500|1000'); assert.equal(m('dsc_0001.jpg|500|1001'), 'dsc_0001.jpg|500|1000'); });
test('exact match wins', () => assert.equal(m('dsc_0003.jpg|7|11'), 'dsc_0003.jpg|7|11'));
test('really different photos stay new', () => { for (const k of ['dsc_0001.jpg|501|1000', 'dsc_0001.jpg|500|5000', 'dsc_0009.jpg|500|1000', 'dsc_0001.jpg|500|']) assert.equal(m(k), k); });
