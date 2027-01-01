const test = require('node:test'); const assert = require('node:assert');
const { cardDrive } = require('../src/sources');
const yes = () => true;
test('a card in a reader is a drive', () => { for (const n of ['E:', 'E:\\', 'NIKON Z 8 (E:)', 'e:']) assert.equal(cardDrive([n], yes), 'E'); });
test('a real camera stays a camera', () => {
  for (const s of [['Removable storage 10001'], ['Removable storage 10001', 'Removable storage 20001'], ['Storage Media'], ['SLOT 1'], ['Internal shared storage'], ['Card 1', 'E:'], [], undefined]) assert.equal(cardDrive(s, yes), '');
});
test('no photo folder on that drive: left alone', () => assert.equal(cardDrive(['E:'], () => false), ''));
