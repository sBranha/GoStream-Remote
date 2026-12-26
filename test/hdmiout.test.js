'use strict';
const test = require('node:test');
const assert = require('assert');
const { EventEmitter } = require('events');
const { createHdmiOut, cleanOut, validUrl, findDisplay, pageUrl } = require('../src/hdmiout.js');

const disp = (id, label, x, width = 1920, height = 1080) => ({ id, label, bounds: { x, y: 0, width, height }, size: { width, height }, scaleFactor: 1 });
function rig(list, saved) {
  const made = [];
  class Win extends EventEmitter {
    constructor(o) {
      super();
      this.o = o; this.urls = []; this.dead = false; made.push(this);
      this.webContents = Object.assign(new EventEmitter(), { setAudioMuted() {}, setWindowOpenHandler() {}, insertCSS: () => Promise.resolve() });
    }
    loadURL(u) { this.urls.push(u); return Promise.resolve(); }
    isDestroyed() { return this.dead; }
    destroy() { this.dead = true; this.emit('closed'); }
    setBounds(b) { this.b = b; }
    setAlwaysOnTop() {} showInactive() {} show() {} focus() {} setTitle() {} setBackgroundColor(c) { this.color = c; }
  }
  const screen = Object.assign(new EventEmitter(), { getAllDisplays: () => list, getPrimaryDisplay: () => list[0], getDisplayMatching: () => list[0] });
  let store = saved;
  const out = createHdmiOut({ BrowserWindow: Win, screen, session: { fromPartition: () => ({ setPermissionRequestHandler() {} }) }, getOrigin: () => 'http://127.0.0.1:8733', getMain: () => null, load: () => store, save: (c) => (store = c), onState: () => {} });
  return { out, made, list, screen, saved: () => store };
}

test('hdmi output: settings are checked', () => {
  assert.deepStrictEqual(cleanOut(null), { on: false, src: 'gfx', url: '', bg: 'black', display: null });
  assert.strictEqual(validUrl('https://app.overlays.uno/output/abc'), true);
  assert.strictEqual(validUrl('file:///c:/x'), false);
  assert.strictEqual(validUrl('javascript:alert(1)'), false);
  assert.strictEqual(pageUrl(cleanOut({ bg: 'green' }), 'http://a:1'), 'http://a:1/graphics?bg=green');
  assert.strictEqual(pageUrl(cleanOut({ src: 'web', url: 'https://x.y/z' }), 'http://a:1'), 'https://x.y/z');
});
test('hdmi output: finds the screen again after Windows renumbers it', () => {
  const l = [disp(1, 'Dell', 0), disp(9, 'GoStream', 1920)];
  assert.strictEqual(findDisplay(l, { id: 4, label: 'GoStream', width: 1920, height: 1080 }).id, 9);
  assert.strictEqual(findDisplay(l, { id: 4, label: 'Other', width: 1920, height: 1080 }), null);
});
test('hdmi output: needs a second screen, and never covers the only one', () => {
  const r = rig([disp(1, 'Dell', 0)]);
  const a = r.out.set({ on: true, screen: 1 });
  assert.strictEqual(a.ok, false);
  assert.match(a.error, /one screen/);
  assert.strictEqual(r.made.length, 0);
});
test('hdmi output: fills the picked screen, changes color, stops', () => {
  const r = rig([disp(1, 'Dell', 0), disp(2, 'GoStream', 1920)]);
  assert.strictEqual(r.out.set({ on: true }).ok, false, 'asks which screen');
  assert.strictEqual(r.out.set({ on: true, screen: 2 }).ok, true);
  assert.strictEqual(r.made.length, 1);
  assert.strictEqual(r.made[0].o.x, 1920);
  assert.strictEqual(r.made[0].o.focusable, false);
  assert.deepStrictEqual(r.made[0].urls, ['http://127.0.0.1:8733/graphics?bg=black']);
  r.out.set({ bg: 'green' });
  assert.strictEqual(r.made.length, 1);
  assert.strictEqual(r.made[0].urls[1], 'http://127.0.0.1:8733/graphics?bg=green');
  r.out.set({ on: false });
  assert.strictEqual(r.made[0].dead, true);
  assert.strictEqual(r.saved().on, false);
});
test('hdmi output: comes back by itself after the cable is unplugged, and after a restart', async () => {
  const two = disp(2, 'GoStream', 1920);
  const r = rig([disp(1, 'Dell', 0), two], { on: true, display: { id: 2, label: 'GoStream', width: 1920, height: 1080 } });
  r.out.sync();
  assert.strictEqual(r.out.state().showing, true);
  r.list.pop();
  r.screen.emit('display-removed');
  await new Promise((x) => setTimeout(x, 900));
  assert.strictEqual(r.out.state().waiting, true);
  r.list.push(disp(7, 'GoStream', 1920));
  r.screen.emit('display-added');
  await new Promise((x) => setTimeout(x, 900));
  assert.strictEqual(r.out.state().showing, true);
  r.out.close();
});
