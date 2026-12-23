'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const w = {};
const el = () => ({ style: {}, appendChild() {}, classList: { add() {} } });
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'ui', 'gfx-render.js'), 'utf8'), { window: w, document: { createElement: el, head: el(), body: el() }, console });
const read = (t) => {
  const s = w.GFX.scripture(t);
  return s && { ref: s.ref, text: s.body.map((x) => (x.n ? '<' + x.n + '>' : x)).join('') };
};

test('scripture: verse numbers and the reference are found', () => {
  assert.deepStrictEqual(read('40And the child grew and became strong.\nLuke 2:40'), { ref: 'Luke 2:40', text: '<40>And the child grew and became strong.' });
  assert.deepStrictEqual(read('1 John 3:16-17 (NKJV)\n16By this we know love. 17But whoever has goods'), { ref: '1 John 3:16-17 (NKJV)', text: '<16>By this we know love. <17>But whoever has goods' });
  assert.strictEqual(read('16 For God so loved the world\nJohn 3:16 ESV').text, '<16>For God so loved the world');
  assert.strictEqual(read('1\u201cComfort, comfort my people\nIsaiah 40:1').text, '<1>\u201cComfort, comfort my people');
  assert.strictEqual(read('1The song\nSong of Solomon 1:1').ref, 'Song of Solomon 1:1');
});

test('scripture: other numbers and songs are left alone', () => {
  assert.strictEqual(read('2And after fasting 40 days and 40 nights, on the 3rd day\nMatthew 4:2').text, '<2>And after fasting 40 days and 40 nights, on the 3rd day');
  assert.strictEqual(read('He fasted 2 days\nMatthew 4:2').text, 'He fasted 2 days');
  for (const t of ['Amazing grace\nHow sweet the sound', '10,000 Reasons\nBless the Lord', 'Luke 2:40', 'Service starts\nSunday at 10:30', 'Christmas service\nSunday 10:30', 'Join us\nFriday 7:00 PM', 'Meet at the church by 10:30\nBring a friend', '']) assert.strictEqual(read(t), null, t);
});
