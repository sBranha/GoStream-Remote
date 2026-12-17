'use strict';
/*
 * Finds people in a camera's picture, on the booth computer (a worker thread, so the app never waits on it).
 *
 *  - People: YOLOX-Nano, a small AI person detector (Apache-2.0, Megvii), run with ONNX Runtime.
 *    Runs on the processor (about 20-40 ms a picture on a booth PC).
 *  - What each person looks like: a fingerprint of their clothes, build and colouring from MobileNetV2
 *    (Apache-2.0, ONNX model zoo), plus the colours of their top half and bottom half. Used only to tell the
 *    people in the shot apart; it isn't face recognition and holds nothing that names anyone.
 *  - How the camera itself moved since the last picture (the whole room shifting in the picture), measured
 *    from the pictures, so the tracker knows the person's real movement while the camera turns.
 *
 * The approach (find people, keep the picked one by where they are and what they look like) follows
 * Churchfront Video's auto tracking (Apache-2.0, Churchfront LLC), which does the same with Apple's Vision.
 */
const { parentPort, workerData } = require('worker_threads');
const path = require('path');
const jpeg = require('jpeg-js');

const SIZE = 416; // detector input
const LOOK_W = 96, LOOK_H = 192; // a person's picture for their fingerprint
const MAX_LOOKS = 8; // fingerprints for the biggest few people in the shot
const SHIFT_W = 128; // camera movement is measured on a small grey copy

let ort = null, det = null, look = null, provider = 'cpu', loadError = '';
const prevGray = new Map(); // camera -> { g, w, h, t }

async function load() {
  try {
    ort = require('onnxruntime-node');
  } catch (e) {
    loadError = 'the person finder could not start on this computer (' + e.message + ')';
    return;
  }
  const dir = workerData && workerData.models ? workerData.models : path.join(__dirname, '..', 'models');
  const base = { graphOptimizationLevel: 'all', intraOpNumThreads: Math.max(1, Math.min(4, (workerData && workerData.threads) || 2)) };
  const tryOpen = async (file, eps) => {
    for (const ep of eps) {
      try {
        const s = await ort.InferenceSession.create(path.join(dir, file), Object.assign({}, base, { executionProviders: [ep] }));
        return { s, ep };
      } catch (e) {
        if (ep === eps[eps.length - 1]) throw e;
      }
    }
  };
  try {
    // the processor only: the graphics-card route (DirectML) can give wrong answers with some graphics drivers
    const eps = process.platform === 'win32' && workerData && workerData.gpu ? ['dml', 'cpu'] : ['cpu'];
    const d = await tryOpen('yolox_nano.onnx', eps);
    det = d.s;
    provider = d.ep === 'dml' ? 'graphics card' : 'processor';
    look = (await tryOpen('person_look.onnx', ['cpu'])).s;
  } catch (e) {
    loadError = 'the person finder could not load its model (' + e.message + ')';
  }
}
const ready = parentPort ? load() : Promise.resolve();

// ---------- people ----------
function letterbox(rgba, W, H) {
  const r = Math.min(SIZE / W, SIZE / H);
  const nw = Math.round(W * r), nh = Math.round(H * r);
  const plane = SIZE * SIZE;
  const x = new Float32Array(3 * plane).fill(114);
  for (let y = 0; y < nh; y++) {
    const sy = Math.min(H - 1, Math.floor((y + 0.5) / r));
    for (let xx = 0; xx < nw; xx++) {
      const sx = Math.min(W - 1, Math.floor((xx + 0.5) / r));
      const i = (sy * W + sx) * 4, o = y * SIZE + xx;
      // YOLOX takes BGR, 0..255
      x[o] = rgba[i + 2];
      x[plane + o] = rgba[i + 1];
      x[2 * plane + o] = rgba[i];
    }
  }
  return { x, r };
}
let grids = null;
function decode(out, r, W, H, minScore) {
  if (!grids) {
    grids = [];
    for (const st of [8, 16, 32]) {
      const n = SIZE / st;
      for (let gy = 0; gy < n; gy++) for (let gx = 0; gx < n; gx++) grids.push([gx, gy, st]);
    }
  }
  const found = [];
  const stride = 85;
  for (let k = 0; k < grids.length; k++) {
    const o = k * stride;
    const score = out[o + 4] * out[o + 5]; // class 0 = person
    if (score < minScore) continue;
    const [gx, gy, st] = grids[k];
    const cx = (out[o] + gx) * st, cy = (out[o + 1] + gy) * st;
    const w = Math.exp(out[o + 2]) * st, h = Math.exp(out[o + 3]) * st;
    let x0 = (cx - w / 2) / r, y0 = (cy - h / 2) / r, x1 = (cx + w / 2) / r, y1 = (cy + h / 2) / r;
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W, x1); y1 = Math.min(H, y1);
    if (x1 - x0 < 6 || y1 - y0 < 10) continue;
    found.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, score });
  }
  found.sort((a, b) => b.score - a.score);
  const keep = [];
  for (const p of found) {
    if (keep.every((q) => iou(p, q) < 0.45)) keep.push(p);
    if (keep.length >= 30) break;
  }
  return keep;
}
/** The whole picture's people and the closer look's: the same person found twice is kept once (the surer one) */
function mergePeople(a, b) {
  const all = a.concat(b).sort((p, q) => q.score - p.score);
  const keep = [];
  for (const p of all) if (keep.every((q) => iou(p, q) < 0.45)) keep.push(p);
  return keep.slice(0, 30);
}
function iou(a, b) {
  const x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y), x1 = Math.min(a.x + a.w, b.x + b.w), y1 = Math.min(a.y + a.h, b.y + b.h);
  const i = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
  return i / (a.w * a.h + b.w * b.h - i || 1);
}

// ---------- what they look like ----------
const MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];
/** The middle of the box (arms held out reach into the background), resized for the fingerprint */
function cropInto(rgba, W, H, p, buf, n) {
  const x0 = p.x + p.w * 0.1, w = p.w * 0.8;
  const plane = LOOK_W * LOOK_H, base = n * 3 * plane;
  for (let y = 0; y < LOOK_H; y++) {
    const sy = Math.min(H - 1, Math.max(0, Math.floor(p.y + ((y + 0.5) / LOOK_H) * p.h)));
    for (let x = 0; x < LOOK_W; x++) {
      const sx = Math.min(W - 1, Math.max(0, Math.floor(x0 + ((x + 0.5) / LOOK_W) * w)));
      const i = (sy * W + sx) * 4, o = y * LOOK_W + x;
      buf[base + o] = (rgba[i] / 255 - MEAN[0]) / STD[0];
      buf[base + plane + o] = (rgba[i + 1] / 255 - MEAN[1]) / STD[1];
      buf[base + 2 * plane + o] = (rgba[i + 2] / 255 - MEAN[2]) / STD[2];
    }
  }
}
/** Colours of the top half and bottom half of the body (clothes), 2 x 32 bins: hue x 4 for coloured, 8 greys */
function colours(rgba, W, H, p) {
  const out = new Float32Array(64);
  const parts = [[0.18, 0.55], [0.55, 0.95]];
  for (let k = 0; k < 2; k++) {
    const y0 = Math.max(0, Math.floor(p.y + p.h * parts[k][0])), y1 = Math.min(H - 1, Math.floor(p.y + p.h * parts[k][1]));
    const x0 = Math.max(0, Math.floor(p.x + p.w * 0.2)), x1 = Math.min(W - 1, Math.floor(p.x + p.w * 0.8));
    const step = Math.max(1, Math.round(Math.min(x1 - x0, y1 - y0) / 20));
    let tot = 0;
    for (let y = y0; y <= y1; y += step) for (let x = x0; x <= x1; x += step) {
      const i = (y * W + x) * 4;
      const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), c = mx - mn;
      let bin;
      if (c < 28 || mx < 40) bin = 24 + Math.min(7, mx >> 5); // greys: black to white
      else {
        let h = mx === r ? ((g - b) / c) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4;
        if (h < 0) h += 6;
        bin = Math.min(11, Math.floor(h * 2)) * 2 + (mx > 150 ? 1 : 0); // 12 hues x dark/light
      }
      out[k * 32 + bin]++;
      tot++;
    }
    if (tot) for (let i = 0; i < 32; i++) out[k * 32 + i] /= tot;
  }
  return out;
}

// ---------- how the camera moved ----------
function fft1(re, im, n, inv) {
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inv ? 2 : -2) * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}
function fft2(re, im, w, h, inv) {
  const r = new Float64Array(Math.max(w, h)), m = new Float64Array(Math.max(w, h));
  for (let y = 0; y < h; y++) {
    const o = y * w;
    for (let x = 0; x < w; x++) { r[x] = re[o + x]; m[x] = im[o + x]; }
    fft1(r, m, w, inv);
    for (let x = 0; x < w; x++) { re[o + x] = r[x]; im[o + x] = m[x]; }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) { r[y] = re[y * w + x]; m[y] = im[y * w + x]; }
    fft1(r, m, h, inv);
    for (let y = 0; y < h; y++) { re[y * w + x] = r[y]; im[y * w + x] = m[y]; }
  }
}
const SH = 64; // grey copy is 128 x 64 (a 16:9 picture squeezed a little; shifts are scaled back)
function smallGray(rgba, W, H, people) {
  const g = new Float64Array(SHIFT_W * SH);
  let sum = 0;
  for (let y = 0; y < SH; y++) {
    const sy = Math.min(H - 1, Math.floor(((y + 0.5) / SH) * H));
    for (let x = 0; x < SHIFT_W; x++) {
      const sx = Math.min(W - 1, Math.floor(((x + 0.5) / SHIFT_W) * W));
      const i = (sy * W + sx) * 4;
      const v = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
      g[y * SHIFT_W + x] = v;
      sum += v;
    }
  }
  const mean = sum / g.length;
  // people move on their own: blank them out so only the room says how the camera moved
  const mask = new Uint8Array(g.length);
  for (const p of people) {
    const x0 = Math.max(0, Math.floor((p.x / W) * SHIFT_W) - 1), x1 = Math.min(SHIFT_W - 1, Math.ceil(((p.x + p.w) / W) * SHIFT_W) + 1);
    const y0 = Math.max(0, Math.floor((p.y / H) * SH) - 1), y1 = Math.min(SH - 1, Math.ceil(((p.y + p.h) / H) * SH) + 1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) mask[y * SHIFT_W + x] = 1;
  }
  for (let y = 0; y < SH; y++) {
    const wy = 0.5 - 0.5 * Math.cos((2 * Math.PI * (y + 0.5)) / SH);
    for (let x = 0; x < SHIFT_W; x++) {
      const i = y * SHIFT_W + x;
      const wx = 0.5 - 0.5 * Math.cos((2 * Math.PI * (x + 0.5)) / SHIFT_W);
      g[i] = mask[i] ? 0 : (g[i] - mean) * wx * wy;
    }
  }
  return g;
}
/** How far the room moved between two grey copies, as a share of the picture: { dx, dy, sure } */
function shiftBetween(a, b) {
  const n = a.length;
  const ar = Float64Array.from(a), ai = new Float64Array(n), br = Float64Array.from(b), bi = new Float64Array(n);
  fft2(ar, ai, SHIFT_W, SH, false);
  fft2(br, bi, SHIFT_W, SH, false);
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    // cross-power spectrum, normalised (phase correlation)
    const r = br[i] * ar[i] + bi[i] * ai[i], m = bi[i] * ar[i] - br[i] * ai[i];
    const mag = Math.hypot(r, m) || 1;
    re[i] = r / mag; im[i] = m / mag;
  }
  fft2(re, im, SHIFT_W, SH, true);
  let best = -Infinity, bx = 0, by = 0, sum = 0;
  for (let i = 0; i < n; i++) {
    sum += re[i];
    if (re[i] > best) { best = re[i]; bx = i % SHIFT_W; by = (i / SHIFT_W) | 0; }
  }
  // a little finer than a whole pixel
  const at = (x, y) => re[((y + SH) % SH) * SHIFT_W + ((x + SHIFT_W) % SHIFT_W)];
  const sub = (l, c, r) => { const d = l - 2 * c + r; return d ? (0.5 * (l - r)) / d : 0; };
  let fx = bx + sub(at(bx - 1, by), best, at(bx + 1, by)), fy = by + sub(at(bx, by - 1), best, at(bx, by + 1));
  if (fx > SHIFT_W / 2) fx -= SHIFT_W;
  if (fy > SH / 2) fy -= SH;
  // the peak of a clean phase correlation is near 1; a room with nothing to go on gives a low, unclear peak
  return { dx: fx / SHIFT_W, dy: fy / SH, sure: best / n };
}

// ---------- one picture ----------
async function look1(msg) {
  await ready;
  if (loadError) return { ok: false, error: loadError };
  const t0 = Date.now();
  let img;
  try {
    img = msg.rgba ? { data: msg.rgba, width: msg.W, height: msg.H } : jpeg.decode(msg.jpeg, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 256 });
  } catch (e) {
    return { ok: false, error: 'could not read the camera picture (' + e.message + ')' };
  }
  const { data: rgba, width: W, height: H } = img;
  const { x, r } = letterbox(rgba, W, H);
  const out = (await det.run({ images: new ort.Tensor('float32', x, [1, 3, SIZE, SIZE]) })).output.data;
  let people = decode(out, r, W, H, msg.minScore || 0.3);
  // 1.8.24: a second, closer look around where the person being followed is. Far from the camera they're
  // small in the whole picture and the finder misses them; in a crop twice as close it sees them clearly.
  const hint = msg.hint;
  if (hint && hint.h > 0 && hint.h < 0.45) {
    const ch = Math.min(H, Math.max(hint.h * H * 2.4, H * 0.35)), cw = Math.min(W, ch * (W / H));
    const cx = (hint.x + hint.w / 2) * W, cy = (hint.y + hint.h / 2) * H;
    const x0 = Math.round(Math.max(0, Math.min(W - cw, cx - cw / 2))), y0 = Math.round(Math.max(0, Math.min(H - ch, cy - ch / 2)));
    const w = Math.round(cw), h = Math.round(ch);
    if (w > 32 && h > 32 && w < W * 0.9) {
      const sub = new Uint8Array(w * h * 4);
      for (let y = 0; y < h; y++) sub.set(rgba.subarray(((y0 + y) * W + x0) * 4, ((y0 + y) * W + x0 + w) * 4), y * w * 4);
      const lb = letterbox(sub, w, h);
      const o2 = (await det.run({ images: new ort.Tensor('float32', lb.x, [1, 3, SIZE, SIZE]) })).output.data;
      const close = decode(o2, lb.r, w, h, msg.minScore || 0.3)
        // cut off by the crop's edge: only the whole-picture look counts for them
        .filter((p) => (p.x > 2 || x0 === 0) && (p.x + p.w < w - 2 || x0 + w >= W) && (p.y > 2 || y0 === 0) && (p.y + p.h < h - 2 || y0 + h >= H))
        .map((p) => ({ x: p.x + x0, y: p.y + y0, w: p.w, h: p.h, score: p.score }));
      people = mergePeople(people, close);
    }
  }
  // fingerprints for the biggest few
  const big = people.map((p, i) => i).sort((a, b) => people[b].w * people[b].h - people[a].w * people[a].h).slice(0, MAX_LOOKS)
    .filter((i) => people[i].w * 0.8 >= 14 && people[i].h >= 28);
  if (big.length) {
    const buf = new Float32Array(big.length * 3 * LOOK_W * LOOK_H);
    big.forEach((i, n) => cropInto(rgba, W, H, people[i], buf, n));
    const res = await look.run({ input: new ort.Tensor('float32', buf, [big.length, 3, LOOK_H, LOOK_W]) });
    const f = res[look.outputNames[0]].data, D = f.length / big.length;
    big.forEach((i, n) => {
      const v = new Float32Array(D);
      let s = 0;
      for (let k = 0; k < D; k++) { v[k] = f[n * D + k]; s += v[k] * v[k]; }
      s = Math.sqrt(s) || 1;
      for (let k = 0; k < D; k++) v[k] /= s;
      people[i].print = v;
      people[i].colours = colours(rgba, W, H, people[i]);
    });
  }
  // how the camera moved since this camera's last picture
  let cam = null;
  if (msg.key) {
    const g = smallGray(rgba, W, H, people);
    const prev = prevGray.get(msg.key);
    const t = msg.at || Date.now();
    if (prev && t > prev.t && t - prev.t < 1500) {
      const s = shiftBetween(prev.g, g);
      cam = { dx: s.dx, dy: s.dy, dt: (t - prev.t) / 1000, sure: +s.sure.toFixed(3) };
    }
    prevGray.set(msg.key, { g, t });
  }
  return { ok: true, W, H, people, cam, ms: Date.now() - t0, provider };
}

if (parentPort) parentPort.on('message', (msg) => {
  look1(msg).then(
    (r) => parentPort.postMessage({ id: msg.id, r }),
    (e) => parentPort.postMessage({ id: msg.id, r: { ok: false, error: 'person finder: ' + (e && e.message) } })
  );
});

module.exports = { decode, iou, colours, shiftBetween, smallGray, mergePeople };
