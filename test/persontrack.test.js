'use strict';
// Follow a person (1.8.22): keeping hold of the right person, and moving the camera like an operator.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const http = require('http');
const { GSRPersonFollow, choose, easeRate, walkWeight, lookDistance } = require('../ui/persontrack');
const { packPeople } = require('../src/persons');
const { createHost } = require('../src/host');

// A person in a pretend picture: where they are (0..1) and the colours of their clothes
function person(x, y, colour, h = 0.6) {
  const c = new Float32Array(64);
  c[colour] = 1; // top half
  c[32 + colour] = 1; // bottom half
  return { x: x - 0.06, y, w: 0.12, h, colours: c };
}
const RED = 0, BLUE = 16, GREY = 28;
function frame(people, t, cam) {
  return { people, W: 640, H: 360, t, cam };
}

test('the same clothes look the same, different clothes look different', () => {
  const a = person(0.5, 0.2, RED), b = person(0.3, 0.2, RED), c = person(0.5, 0.2, BLUE);
  assert.ok(lookDistance(a, b) < 0.05);
  assert.ok(lookDistance(a, c) > 1);
});

test('which one is them: the clear look wins; unclear crossings hold instead of guessing', () => {
  const model = { own: 0.15, others: 0.9 };
  // two near: one looks like them, one doesn't
  assert.deepStrictEqual(choose([{ position: 0.05, appearance: 0.2 }, { position: 0.04, appearance: 0.8 }], 0.3, 0.1, model), { take: 0, sure: true });
  // two near, both look alike, right on top of each other: hold
  assert.deepStrictEqual(choose([{ position: 0.03, appearance: 0.3 }, { position: 0.04, appearance: 0.32 }], 0.3, 0.1, model), { wait: true });
  // after a gap, one person who doesn't clearly look like them: wait for THEM
  assert.deepStrictEqual(choose([{ position: 0.1, appearance: 0.42 }], 0.5, 3, model), { wait: true });
  // after a gap, them: take
  assert.deepStrictEqual(choose([{ position: 0.1, appearance: 0.18 }], 0.5, 3, model), { take: 0, sure: true });
  // someone much taller or shorter than a moment ago (two people in one box): not them
  assert.deepStrictEqual(choose([{ position: 0.02, appearance: 0.2, size: 0.7 }], 0.3, 0.1, model), { wait: true });
  // nobody where they could be
  assert.deepStrictEqual(choose([{ position: 0.9, appearance: 0.1 }], 0.3, 0.1, model), { wait: true });
});

test('a pastor walking past someone in the front row: the camera stays on the pastor', () => {
  const tr = new GSRPersonFollow({ speed: 'normal', min: 1 });
  let t = 1000;
  assert.ok(tr.pick(frame([person(0.5, 0.2, RED), person(0.85, 0.25, BLUE)], t), { x: 0.5, y: 0.4, w: 0, h: 0 }));
  // the pastor (red) walks right, past the person in blue who stands still at 0.7
  let px = 0.5;
  for (let i = 0; i < 40; i++) {
    t += 100;
    px += 0.006;
    const m = tr.update(frame([person(px, 0.2, RED), person(0.7, 0.25, BLUE)], t));
    assert.ok(m, 'a move each picture');
    assert.ok(Math.abs(tr.target.eye.x - px) < 0.02, `still on the pastor at step ${i} (target ${tr.target.eye.x.toFixed(2)}, pastor ${px.toFixed(2)})`);
  }
});

test('lost behind something: holds still, and only comes back for the same person', () => {
  const tr = new GSRPersonFollow({ min: 1 });
  let t = 1000;
  tr.pick(frame([person(0.5, 0.2, RED)], t), { x: 0.5, y: 0.4, w: 0, h: 0 });
  for (let i = 0; i < 15; i++) tr.update(frame([person(0.5, 0.2, RED)], (t += 100)));
  // gone for two seconds; someone else (blue) appears right where they were
  let m;
  for (let i = 0; i < 20; i++) m = tr.update(frame([], (t += 100)));
  assert.strictEqual(m.pan, 0);
  assert.match(m.status, /Lost/);
  for (let i = 0; i < 10; i++) m = tr.update(frame([person(0.5, 0.2, BLUE)], (t += 100)));
  assert.notStrictEqual(m.status, 'Following', 'never takes someone else');
  // the pastor comes back a little to the side
  for (let i = 0; i < 3; i++) m = tr.update(frame([person(0.5, 0.2, BLUE), person(0.62, 0.2, RED)], (t += 100)));
  assert.strictEqual(m.status, 'Following');
  assert.ok(Math.abs(tr.target.eye.x - 0.62) < 0.01);
});

test('someone off to the right: the camera pans right, gently, then settles when centred', () => {
  const tr = new GSRPersonFollow({ min: 1 });
  let t = 1000;
  tr.pick(frame([person(0.75, 0.2, RED)], t), { x: 0.75, y: 0.4, w: 0, h: 0 });
  const speeds = [];
  let x = 0.75;
  let dx = 0;
  for (let i = 0; i < 80; i++) {
    const m = tr.update(frame([person(x, 0.2, RED)], (t += 100), { dx, dy: 0, dt: 0.1, sure: 0.5 }));
    speeds.push(m.pan * m.ps * (m.pan ? 1 : 0));
    // pretend camera (a wide 55° view): turning right moves them, and the room, left in the picture
    const turn = m.pan ? m.pan * 0.35 * Math.pow(1.25, m.ps - 1) * (1 / 55) * 0.1 : 0;
    x -= turn;
    dx = -turn;
  }
  assert.ok(speeds.some((s) => s > 0), 'it panned right');
  assert.ok(speeds.every((s) => s >= 0), 'never swung the other way');
  assert.ok(Math.abs(x - 0.5) < 0.07, 'they ended near the middle (' + x.toFixed(2) + ')');
  assert.strictEqual(speeds[speeds.length - 1], 0, 'and it stopped');
  // eased: no jump from still to a fast speed in one picture
  for (let i = 1; i < speeds.length; i++) assert.ok(Math.abs(speeds[i] - speeds[i - 1]) <= 4, 'step ' + i + ': ' + speeds[i - 1] + ' -> ' + speeds[i]);
});

for (const view of [4, 8, 20, 60]) {
  test(`a camera zoomed to a ${view}° view: starts slowly and never swings past the person`, () => {
    const tr = new GSRPersonFollow({ min: 3 });
    let t = 1000, x = 0.8, worst = 0, top = 0;
    tr.pick(frame([person(x, 0.2, RED)], t), { x, y: 0.4, w: 0, h: 0 });
    for (let i = 0; i < 80; i++) {
      // the room shifts in the picture as the camera turns: the booth measures that and passes it on
      const m = tr.update(frame([person(x, 0.2, RED)], (t += 100), { dx: tr._dx || 0, dy: 0, dt: 0.1, sure: 0.5 }));
      const turn = m.pan ? m.pan * 0.35 * Math.pow(1.25, m.ps - 1) * 0.1 / view : 0; // picture widths this tenth of a second
      x -= turn;
      tr._dx = -turn;
      if (i < 13) top = Math.max(top, m.pan ? m.ps : 0);
      if (x < 0.5) worst = Math.max(worst, 0.5 - x);
      assert.ok(x > 0.05 && x < 0.95, `${view}°: they stayed in the shot (step ${i}, at ${x.toFixed(2)})`);
    }
    assert.ok(top <= 6, `${view}°: gentle start (speed ${top} in the first 1.5 s)`);
    assert.ok(worst < 0.15, `${view}°: no swing past them (${worst.toFixed(2)} past the middle)`);
    assert.ok(Math.abs(x - 0.5) < 0.1, `${view}°: they ended near the middle (${x.toFixed(2)})`);
  });
}

test('the room gives nothing to measure: it still only ever turns toward them, never past', () => {
  const tr = new GSRPersonFollow({ min: 1 });
  let t = 1000, x = 0.75;
  tr.pick(frame([person(x, 0.2, RED)], t), { x, y: 0.4, w: 0, h: 0 });
  for (let i = 0; i < 100; i++) {
    const m = tr.update(frame([person(x, 0.2, RED)], (t += 100)));
    assert.ok(m.pan >= 0, 'never the wrong way');
    if (m.pan) x -= m.pan * 0.35 * Math.pow(1.25, m.ps - 1) * (1 / 55) * 0.1;
    assert.ok(x > 0.45, 'never past them');
  }
  assert.ok(x < 0.65, 'got them closer to the middle (' + x.toFixed(2) + ')');
});

test('easing and walking helpers', () => {
  assert.ok(easeRate(0, 1, 0.1, false, 1) < 0.2);
  assert.ok(easeRate(1, 0, 0.1, false, 1) < 1);
  assert.ok(walkWeight(0, 1, 0.1, 0.5) > 0);
  assert.strictEqual(walkWeight(0.1, 0, 0.1, 0.5), 0);
});

test('the booth packs people small for the screens, and the screen unpacks them', () => {
  const print = new Float32Array(1280).map((_, i) => (i % 7) / 7);
  let s = 0;
  for (const v of print) s += v * v;
  for (let i = 0; i < print.length; i++) print[i] /= Math.sqrt(s);
  const packed = packPeople({ ok: true, W: 640, H: 360, ms: 20, provider: 'processor', cam: null, people: [{ x: 64, y: 36, w: 64, h: 180, score: 0.9, print, colours: new Float32Array(64).fill(1 / 64) }] });
  assert.strictEqual(packed.people[0].x, 0.1);
  assert.ok(packed.people[0].f.length < 2000);
  const tr = new GSRPersonFollow();
  assert.ok(tr.pick(frame(packed.people, 1), { x: 0.13, y: 0.3, w: 0, h: 0 }));
  assert.ok(tr.gallery[0].print.length === 1280);
});

function get(port, p) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: p }, (res) => {
      const parts = [];
      res.on('data', (c) => parts.push(c));
      res.on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'], body: Buffer.concat(parts) }));
    }).on('error', reject);
  });
}

test('camera picture with people=1 answers the picture and the people found in it', async () => {
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(50, 3), Buffer.from([0xff, 0xd9])]);
  const camVideo = { frame: async () => ({ ok: true, buf: jpeg, seq: 7, at: 1234 }), stopAll() {} };
  const asked = [];
  const persons = {
    find: async (key, buf, seq, at) => {
      asked.push({ key, seq, at, same: buf.equals(jpeg) });
      return { ok: true, W: 640, H: 360, ms: 5, provider: 'processor', cam: null, people: [{ x: 320, y: 36, w: 64, h: 200, score: 0.8 }] };
    },
    stop() {},
  };
  const host = createHost({ uiDir: path.join(__dirname, '..', 'ui'), autoScan: false, autoConnect: false, camVideo, persons });
  const port = await host.listen(0, '127.0.0.1');
  try {
    const plain = await get(port, '/api/camsnap?ip=192.168.1.20&src=rtsp');
    assert.strictEqual(plain.type, 'image/jpeg');
    const r = await get(port, '/api/camsnap?ip=192.168.1.20&src=rtsp&people=1');
    assert.strictEqual(r.status, 200);
    const j = JSON.parse(r.body.toString());
    assert.strictEqual(j.seq, 7);
    assert.ok(Buffer.from(j.jpg, 'base64').equals(jpeg));
    assert.strictEqual(j.people.length, 1);
    assert.strictEqual(j.people[0].x, 0.5);
    assert.deepStrictEqual(asked, [{ key: '192.168.1.20|rtsp', seq: 7, at: 1234, same: true }]);
  } finally {
    await host.close();
  }
});

test('1.8.24: never takes something the finder is unsure is a person (the Christmas tree), unless it clearly looks like them', () => {
  const model = { own: 0.15, others: 0.9 };
  // a low-score "person" right where they should be that only half looks like them: not taken
  assert.deepStrictEqual(choose([{ position: 0.02, appearance: 0.5, score: 0.35 }], 0.3, 0.1, model), { wait: true });
  // no look to go on and a low score: not taken
  assert.deepStrictEqual(choose([{ position: 0.02, appearance: null, score: 0.35 }], 0.3, 0.1, model), { wait: true });
  // looks nothing like how they looked when picked, even if the learned look drifted: not taken
  assert.deepStrictEqual(choose([{ position: 0.02, appearance: 0.2, anchor: 0.9, score: 0.9 }], 0.3, 0.1, model), { wait: true });
  // the real person, sure: taken
  assert.deepStrictEqual(choose([{ position: 0.02, appearance: 0.2, anchor: 0.25, score: 0.8 }], 0.3, 0.1, model), { take: 0, sure: true });
});

test('1.8.24: a pastor walking out of sight briefly: the camera keeps turning with them, then holds', () => {
  const tr = new GSRPersonFollow({ speed: 'normal', min: 1 });
  let t = 1000, px = 0.5;
  tr.pick(frame([person(px, 0.2, RED)], t), { x: 0.5, y: 0.4, w: 0, h: 0 });
  let m;
  const still = { dx: 0, dy: 0, dt: 0.1, sure: 1 }; // the room isn't moving in this pretend picture: only they are
  for (let i = 0; i < 50; i++) { t += 100; px += 0.02; m = tr.update(frame([person(px, 0.2, RED)], t, still)); }
  assert.ok(m.pan > 0, 'turning right with them');
  t += 900; m = tr.update(frame([], t));
  assert.ok(m.pan > 0, 'still turning a moment after losing them while walking');
  t += 1000; m = tr.update(frame([], t));
  assert.strictEqual(m.pan, 0, 'holds after a while');
});

test('1.8.25: the same person is found on another camera by how they look, only when it is clear', () => {
  const tr = new GSRPersonFollow({ speed: 'normal', min: 1 });
  tr.pick(frame([person(0.5, 0.2, RED)], 1000), { x: 0.5, y: 0.4, w: 0, h: 0 });
  const r = tr.findLike(frame([person(0.2, 0.2, BLUE), person(0.7, 0.3, RED)], 1100));
  assert.ok(r.ok && Math.abs(r.person.x + r.person.w / 2 - 0.7) < 0.01, 'the one in red');
  assert.ok(!tr.findLike(frame([person(0.2, 0.2, BLUE)], 1100)).ok, 'no one like them: no');
  assert.ok(!tr.findLike(frame([person(0.2, 0.2, RED), person(0.7, 0.3, RED)], 1100)).ok, 'two alike: not sure, no');
});
