'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { GSRTracker, GSRFollow, viscaDrive, fft2 } = require('../ui/tracker');

// a repeatable "random" picture
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const W = 320, H = 180;
function background(seed = 1) {
  const r = rng(seed), g = new Float32Array(W * H);
  // smooth-ish texture: a stage with soft shapes
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g[y * W + x] = 60 + 40 * Math.sin(x / 17) * Math.cos(y / 23) + 20 * r();
  return g;
}
function person(g, cx, cy, look) {
  // a person-like figure: head + body with its own pattern
  for (let y = -28; y < 28; y++) for (let x = -10; x < 10; x++) {
    const px = Math.round(cx + x), py = Math.round(cy + y);
    if (px < 0 || py < 0 || px >= W || py >= H) continue;
    const head = y < -16 && x * x + (y + 22) * (y + 22) < 40;
    const body = y >= -16;
    if (!head && !body) continue;
    g[py * W + px] = look === 'a' ? (head ? 210 : ((x >> 2) & 1 ? 180 : 40) + (y > 10 ? 30 : 0)) : head ? 120 : ((y >> 2) & 1 ? 230 : 15);
  }
}

test('FFT forward then back gives the same numbers', () => {
  const N = 16, re = new Float64Array(N * N).map((_, i) => Math.sin(i) * 3), im = new Float64Array(N * N);
  const keep = Float64Array.from(re);
  fft2(re, im, N, false);
  fft2(re, im, N, true);
  for (let i = 0; i < re.length; i++) assert.ok(Math.abs(re[i] - keep[i]) < 1e-9);
});

test('follows a walking person and does not jump to someone else crossing in front', () => {
  const bg = background(3);
  const t = new GSRTracker();
  let ax = 80;
  const ay = 100;
  let g = Float32Array.from(bg);
  person(g, ax, ay, 'a');
  t.init(g, W, H, { x: ax - 12, y: ay - 30, w: 24, h: 60 });
  let lostFrames = 0, maxErr = 0;
  for (let f = 1; f <= 70; f++) {
    ax += 2; // the pastor walks to the right
    const bx = 260 - f * 4; // someone else walks the other way, in front of them for a few pictures
    g = Float32Array.from(bg);
    person(g, ax, ay, 'a');
    person(g, bx, ay + 2, 'b');
    const r = t.update(g, W, H);
    if (r.lost) lostFrames++;
    else {
      const err = Math.hypot(r.x - ax, r.y - ay);
      maxErr = Math.max(maxErr, err);
      assert.ok(Math.abs(r.x - bx) > 6 || Math.abs(ax - bx) < 8, 'frame ' + f + ': it is on the other person (' + r.x.toFixed(0) + ' vs ' + bx + ')');
    }
  }
  const end = t.update(g, W, H);
  assert.ok(!end.lost, 'has the person at the end');
  assert.ok(Math.abs(end.x - ax) < 8, 'ends on the right person: ' + end.x.toFixed(1) + ' vs ' + ax);
  assert.ok(maxErr < 12, 'stays on them: worst ' + maxErr.toFixed(1) + ' px');
  assert.ok(lostFrames < 20);
});

test('when the person leaves, it says lost and does not grab someone else', () => {
  const bg = background(5);
  const t = new GSRTracker();
  let g = Float32Array.from(bg);
  person(g, 160, 100, 'a');
  t.init(g, W, H, { x: 148, y: 70, w: 24, h: 60 });
  let grabbed = false;
  for (let f = 0; f < 20; f++) {
    g = Float32Array.from(bg);
    person(g, 230, 100, 'b'); // only another person is in the picture
    const r = t.update(g, W, H);
    if (!r.lost && Math.abs(r.x - 230) < 10) grabbed = true;
  }
  assert.ok(!grabbed, 'did not follow the other person');
  // the person comes back near where they were: picked up again
  let back = null;
  for (let f = 0; f < 6; f++) {
    g = Float32Array.from(bg);
    person(g, 165, 100, 'a');
    person(g, 260, 100, 'b');
    back = t.update(g, W, H);
  }
  assert.ok(!back.lost && Math.abs(back.x - 165) < 8, 'picked up again: ' + JSON.stringify(back));
});

test('camera moves: dead zone, direction, gentle speeds, stop when lost', () => {
  const f = new GSRFollow({ speed: 'normal' });
  f.ty = 0.4;
  assert.deepStrictEqual(f.step(0.52, 0.41, false), { pan: 0, tilt: 0, ps: 1, ts: 1 }, 'small offsets: stay still');
  const m = f.step(0.75, 0.4, false);
  assert.strictEqual(m.pan, 1, 'person right of centre: pan right');
  assert.ok(m.ps >= 6 && m.ps <= 10);
  assert.strictEqual(f.step(0.54, 0.4, false).pan, 1, 'keeps going until nearly centred');
  assert.strictEqual(f.step(0.51, 0.4, false).pan, 0);
  assert.strictEqual(f.step(0.2, 0.4, false).pan, -1);
  assert.deepStrictEqual(f.step(0.2, 0.4, true), { pan: 0, tilt: 0, ps: 1, ts: 1 }, 'lost: hold still');
  assert.deepStrictEqual(viscaDrive({ pan: 1, tilt: 0, ps: 8, ts: 1 }), [0x81, 1, 6, 1, 8, 1, 2, 3, 0xff]);
  assert.deepStrictEqual(viscaDrive({ pan: 0, tilt: 0, ps: 1, ts: 1 }), [0x81, 1, 6, 1, 1, 1, 3, 3, 0xff]);
  const noTilt = new GSRFollow({ tilt: false });
  assert.strictEqual(noTilt.step(0.5, 0.95, false).tilt, 0);
});

test('safety: never chases something to the edge, and stops if the camera turning only makes it worse', () => {
  const f = new GSRFollow({ speed: 'normal' });
  f.ty = 0.5;
  assert.strictEqual(f.step(0.98, 0.5, false, 0).pan, 0, 'at the edge: hold');
  let t = 1000;
  assert.strictEqual(f.step(0.7, 0.5, false, t).pan, 1);
  // keeps turning right, but the point keeps moving further right: the wrong thing
  let m;
  for (let k = 1; k <= 8; k++) m = f.step(0.7 + k * 0.025, 0.5, false, t + k * 400);
  assert.strictEqual(m.pan, 0, 'stopped turning');
  assert.ok(m.blocked);
  // a real person being followed: the gap closes, it keeps following
  const g = new GSRFollow({ speed: 'normal' });
  g.ty = 0.5;
  let n;
  for (let k = 0; k <= 10; k++) n = g.step(0.75 - k * 0.015, 0.5, false, 1000 + k * 400);
  assert.strictEqual(n.pan, 1, 'still following');
});

// colour scenes: a stage, a "Christmas tree" that hides people, a pastor in blue and someone else in red
const { toGray } = require('../ui/tracker');
function colourScene(people, tree) {
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, v = 50 + 30 * Math.sin(x / 13) * Math.cos(y / 17) + ((x * 7 + y * 13) % 11);
    rgba[i] = v; rgba[i + 1] = v * 0.9; rgba[i + 2] = v * 0.8; rgba[i + 3] = 255;
  }
  const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H) { const i = (y * W + x) * 4; rgba[i] = c[0]; rgba[i + 1] = c[1]; rgba[i + 2] = c[2]; } };
  for (const p of people) {
    const crouch = p.crouch ? 0.6 : 1;
    for (let y = -28 * crouch; y < 28; y++) for (let x = -10; x < 10; x++) {
      const head = y < -16 * crouch && x * x + (y + 22 * crouch) * (y + 22 * crouch) < 40;
      const body = y >= -16 * crouch;
      if (!head && !body) continue;
      const shirt = y < 8 ? p.shirt : [25, 25, 30];
      put(Math.round(p.x + x), Math.round(p.y + y), head ? [220, 180, 150] : ((x >> 2) & 1 ? shirt : shirt.map((c) => c * 0.7)));
    }
  }
  if (tree) for (let y = 40; y < H; y++) for (let x = tree - 24; x < tree + 24; x++) if (Math.abs(x - tree) < (y - 40) * 0.3) put(x, y, [20, 110 + ((x + y) % 7) * 5, 40]);
  return { rgba, gray: toGray(rgba, W, H) };
}
const BLUE = [40, 80, 200], RED = [210, 50, 40];

test('finds the person again after hiding behind a tree, even if they come out far away', () => {
  const t = new GSRTracker();
  let f = colourScene([{ x: 100, y: 100, shirt: BLUE }], 150);
  t.init(f.gray, W, H, { x: 88, y: 70, w: 24, h: 60 }, f.rgba);
  // walks right, behind the tree; someone in red stands on the far left
  for (let x = 100; x <= 150; x += 3) { f = colourScene([{ x, y: 100, shirt: BLUE }, { x: 30, y: 100, shirt: RED }], 150); t.update(f.gray, W, H, f.rgba); }
  let grabbedRed = false;
  for (let k = 0; k < 15; k++) { f = colourScene([{ x: 30, y: 100, shirt: RED }], 150); const r = t.update(f.gray, W, H, f.rgba); if (!r.lost && Math.abs(r.x - 30) < 15) grabbedRed = true; }
  assert.ok(!grabbedRed, 'never followed the person in red');
  // comes out far to the right of where it lost them
  let r;
  for (let k = 0; k < 12; k++) { f = colourScene([{ x: 270, y: 100, shirt: BLUE }, { x: 30, y: 100, shirt: RED }], 150); r = t.update(f.gray, W, H, f.rgba); }
  assert.ok(!r.lost && Math.abs(r.x - 270) < 10, 'picked up again where they came out: ' + JSON.stringify(r));
  assert.strictEqual(t.found, 'wide');
});

test('bending down does not lose them for long', () => {
  const t = new GSRTracker();
  let f = colourScene([{ x: 160, y: 100, shirt: BLUE }]);
  t.init(f.gray, W, H, { x: 148, y: 70, w: 24, h: 60 }, f.rgba);
  let lostRun = 0, worst = 0, r;
  for (let k = 0; k < 30; k++) {
    f = colourScene([{ x: 160 + (k % 3), y: 100, shirt: BLUE, crouch: k >= 8 && k < 20 }]);
    r = t.update(f.gray, W, H, f.rgba);
    lostRun = r.lost ? lostRun + 1 : 0;
    worst = Math.max(worst, lostRun);
  }
  assert.ok(!r.lost && Math.abs(r.x - 161) < 8, 'has them after standing back up');
  assert.ok(worst <= 6, 'lost for at most a few pictures: ' + worst);
});
