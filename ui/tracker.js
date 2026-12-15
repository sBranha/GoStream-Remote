/*
 * Person following for any PTZ camera (no box drawn anywhere, nothing added to the video).
 *
 *  GSRTracker: a correlation-filter tracker (MOSSE). You show it the person once; on every new picture it
 *  looks for that same person near where they were last, so it never jumps to somebody across the room.
 *  It also says how sure it is (PSR). When it isn't sure (someone walks in front, the person leaves the
 *  shot) it reports "lost" and the camera holds still; it picks the person up again when they reappear
 *  close to where they were.
 *
 *  GSRFollow: turns "the person is a bit right of centre" into gentle pan/tilt speeds, with a dead zone so
 *  the camera doesn't hunt, and never touches the zoom (the operator's framing stays as it is).
 *
 * Plain JavaScript, no libraries, runs in the booth window. Exported on window and for Node tests.
 */
(function (root) {
  'use strict';

  // ---------- FFT (radix 2, in place) ----------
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
      const ang = ((inv ? 2 : -2) * Math.PI) / len;
      const wr = Math.cos(ang), wi = Math.sin(ang);
      for (let i = 0; i < n; i += len) {
        let cr = 1, ci = 0;
        for (let k = 0; k < len / 2; k++) {
          const a = i + k, b = a + len / 2;
          const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
          re[b] = re[a] - xr; im[b] = im[a] - xi;
          re[a] += xr; im[a] += xi;
          const nr = cr * wr - ci * wi;
          ci = cr * wi + ci * wr;
          cr = nr;
        }
      }
    }
    if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
  }
  function fft2(re, im, N, inv) {
    const r = new Float64Array(N), m = new Float64Array(N);
    for (let y = 0; y < N; y++) {
      const o = y * N;
      for (let x = 0; x < N; x++) { r[x] = re[o + x]; m[x] = im[o + x]; }
      fft1(r, m, N, inv);
      for (let x = 0; x < N; x++) { re[o + x] = r[x]; im[o + x] = m[x]; }
    }
    for (let x = 0; x < N; x++) {
      for (let y = 0; y < N; y++) { r[y] = re[y * N + x]; m[y] = im[y * N + x]; }
      fft1(r, m, N, inv);
      for (let y = 0; y < N; y++) { re[y * N + x] = r[y]; im[y * N + x] = m[y]; }
    }
  }

  /** Grey picture from RGBA pixels (ImageData.data) */
  function toGray(rgba, w, h) {
    const g = new Float32Array(w * h);
    for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2];
    return g;
  }

  /** Colour of a person: a small histogram (4 x 4 x 4 colour bins) of the box around (cx, cy), middle counts most */
  function colourHist(rgba, W, H, cx, cy, bw, bh) {
    const h = new Float64Array(64);
    const x0 = Math.max(0, Math.round(cx - bw / 2)), x1 = Math.min(W - 1, Math.round(cx + bw / 2));
    const y0 = Math.max(0, Math.round(cy - bh / 2)), y1 = Math.min(H - 1, Math.round(cy + bh / 2));
    const step = Math.max(1, Math.round(Math.min(bw, bh) / 24));
    let tot = 0;
    for (let y = y0; y <= y1; y += step) for (let x = x0; x <= x1; x += step) {
      const dx = (x - cx) / (bw / 2), dy = (y - cy) / (bh / 2);
      const w = Math.max(0, 1 - (dx * dx + dy * dy) * 0.5);
      if (!w) continue;
      const i = (y * W + x) * 4;
      h[((rgba[i] >> 6) << 4) | ((rgba[i + 1] >> 6) << 2) | (rgba[i + 2] >> 6)] += w;
      tot += w;
    }
    if (tot) for (let i = 0; i < 64; i++) h[i] /= tot;
    return h;
  }
  /** 1 = the same colours, 0 = nothing in common */
  function colourMatch(a, b) {
    let s = 0;
    for (let i = 0; i < 64; i++) s += Math.sqrt(a[i] * b[i]);
    return s;
  }

  class GSRTracker {
    constructor(opts = {}) {
      this.N = opts.size || 64;
      this.rate = opts.rate || 0.1; // how fast it learns the person's changing look
      this.goodPsr = opts.goodPsr || 7; // sure enough to learn from this picture
      this.lostPsr = opts.lostPsr || 5; // below this: not the person (or not sure)
      this.findPsr = opts.findPsr || 8.5; // needed to pick the person up again after losing them
      const N = this.N;
      this.win = new Float64Array(N * N);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        this.win[y * N + x] = (0.5 - 0.5 * Math.cos((2 * Math.PI * x) / (N - 1))) * (0.5 - 0.5 * Math.cos((2 * Math.PI * y) / (N - 1)));
      }
      // the answer we want from the filter: a sharp peak in the middle
      const s = opts.sigma || 2.0;
      const gr = new Float64Array(N * N), gi = new Float64Array(N * N);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const dx = x - N / 2, dy = y - N / 2;
        gr[y * N + x] = Math.exp(-(dx * dx + dy * dy) / (2 * s * s));
      }
      fft2(gr, gi, N, false);
      this.Gr = gr; this.Gi = gi;
      this.ready = false;
    }

    /** Sample the region around (cx, cy), size rw x rh, turned by ang and scaled by sc, into N x N (bilinear) */
    sample(gray, W, H, cx, cy, rw, rh, ang = 0, sc = 1) {
      const N = this.N, out = new Float64Array(N * N);
      const ca = Math.cos(ang) * sc, sa = Math.sin(ang) * sc;
      let sum = 0;
      for (let y = 0; y < N; y++) {
        const v = (y + 0.5) / N - 0.5;
        for (let x = 0; x < N; x++) {
          const u = (x + 0.5) / N - 0.5;
          const px = cx + (u * rw) * ca - (v * rh) * sa;
          const py = cy + (u * rw) * sa + (v * rh) * ca;
          const x0 = Math.max(0, Math.min(W - 2, Math.floor(px))), y0 = Math.max(0, Math.min(H - 2, Math.floor(py)));
          const fx = Math.max(0, Math.min(1, px - x0)), fy = Math.max(0, Math.min(1, py - y0));
          const i = y0 * W + x0;
          const val = gray[i] * (1 - fx) * (1 - fy) + gray[i + 1] * fx * (1 - fy) + gray[i + W] * (1 - fx) * fy + gray[i + W + 1] * fx * fy;
          const l = Math.log(1 + val);
          out[y * N + x] = l;
          sum += l;
        }
      }
      const mean = sum / (N * N);
      let vs = 0;
      for (let i = 0; i < out.length; i++) { out[i] -= mean; vs += out[i] * out[i]; }
      const sd = Math.sqrt(vs / out.length) || 1;
      for (let i = 0; i < out.length; i++) out[i] = (out[i] / sd) * this.win[i];
      return out;
    }

    _fft(p) {
      const im = new Float64Array(p.length);
      const re = Float64Array.from(p);
      fft2(re, im, this.N, false);
      return [re, im];
    }

    /** Start on a person: box = { x, y, w, h } in picture pixels */
    init(gray, W, H, box, rgba) {
      const N = this.N;
      this.W = W; this.H = H;
      this.cx = box.x + box.w / 2; this.cy = box.y + box.h / 2;
      this.bw = box.w; this.bh = box.h;
      // look at a bit more than the person so their movement stays inside the window
      this.rw = Math.min(W, box.w * 2.2);
      this.rh = Math.min(H, box.h * 1.5);
      this.Ar = new Float64Array(N * N); this.Ai = new Float64Array(N * N); this.B = new Float64Array(N * N);
      // learn from the picture and from slightly turned / resized copies, so small changes don't throw it
      const tries = [[0, 1], [0.12, 1], [-0.12, 1], [0, 0.92], [0, 1.08], [0.06, 0.96], [-0.06, 1.04], [0.18, 1.0]];
      for (const [a, s] of tries) this._learn(this._fft(this.sample(gray, W, H, this.cx, this.cy, this.rw, this.rh, a, s)), 1);
      // what the person looked like when picked: never changes, so hiding or bending down can't spoil it
      this.A0r = Float64Array.from(this.Ar); this.A0i = Float64Array.from(this.Ai); this.B0 = Float64Array.from(this.B);
      // what the person looks like in colour, to tell them apart from someone walking past (picked frame only)
      if (rgba) this.colour = colourHist(rgba, W, H, this.cx, this.cy, this.bw, this.bh);
      this.psrAvg = 0;
      this.ready = true;
      this.lost = false;
      this.lostFor = 0;
      this.psr = 99;
      return { x: this.cx, y: this.cy, psr: this.psr, lost: false };
    }

    _learn([Fr, Fi], weight) {
      const { Gr, Gi } = this;
      const k = weight;
      for (let i = 0; i < Fr.length; i++) {
        // A += G * conj(F); B += F * conj(F)
        const ar = Gr[i] * Fr[i] + Gi[i] * Fi[i];
        const ai = Gi[i] * Fr[i] - Gr[i] * Fi[i];
        const b = Fr[i] * Fr[i] + Fi[i] * Fi[i];
        if (k === 1) { this.Ar[i] += ar; this.Ai[i] += ai; this.B[i] += b; }
        else {
          this.Ar[i] = k * ar + (1 - k) * this.Ar[i];
          this.Ai[i] = k * ai + (1 - k) * this.Ai[i];
          this.B[i] = k * b + (1 - k) * this.B[i];
        }
      }
    }

    /** How well the region at (cx, cy) matches: { dx, dy (picture pixels), psr } */
    _respond(gray, W, H, cx, cy, sc = 1, orig = false, sy = 1) {
      const N = this.N;
      const [Fr, Fi] = this._fft(this.sample(gray, W, H, cx, cy, this.rw * sc, this.rh * sc * sy));
      const Ar = orig ? this.A0r : this.Ar, Ai = orig ? this.A0i : this.Ai, B = orig ? this.B0 : this.B;
      const re = new Float64Array(N * N), im = new Float64Array(N * N);
      const eps = 1e-3;
      for (let i = 0; i < re.length; i++) {
        const b = B[i] + eps;
        const hr = Ar[i] / b, hi = Ai[i] / b;
        re[i] = hr * Fr[i] - hi * Fi[i];
        im[i] = hr * Fi[i] + hi * Fr[i];
      }
      fft2(re, im, N, true);
      let best = -Infinity, bx = 0, by = 0;
      for (let i = 0; i < re.length; i++) if (re[i] > best) { best = re[i]; bx = i % N; by = (i / N) | 0; }
      // peak-to-sidelobe ratio: how much the best spot stands out from the rest
      let s = 0, s2 = 0, n = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        if (Math.abs(x - bx) <= 5 && Math.abs(y - by) <= 5) continue;
        const v = re[y * N + x];
        s += v; s2 += v * v; n++;
      }
      const mean = s / n, sd = Math.sqrt(Math.max(1e-12, s2 / n - mean * mean));
      return { dx: ((bx - N / 2) * this.rw * sc) / N, dy: ((by - N / 2) * this.rh * sc * sy) / N, psr: (best - mean) / sd };
    }

    /** A new picture: where is the person now? { x, y, psr, lost } */
    update(gray, W, H, rgba) {
      if (!this.ready) return null;
      if (W !== this.W || H !== this.H) {
        // the picture size changed (camera setting): scale the positions with it
        const fx = W / this.W, fy = H / this.H;
        this.cx *= fx; this.cy *= fy; this.rw *= fx; this.rh *= fy; this.bw *= fx; this.bh *= fy;
        this.W = W; this.H = H;
      }
      const hasColour = !!(rgba && this.colour);
      const colourAt = (x, y) => (hasColour ? colourMatch(this.colour, colourHist(rgba, W, H, x, y, this.bw, this.bh)) : 1);
      // try a spot with the current look and the picked look, standing and bent down; keep the best
      const tryAt = (cx, cy, list) => {
        let best = null;
        for (const [sc, orig, sy] of list) {
          const yy = sy < 1 ? cy + this.rh * (1 - sy) * 0.5 : cy;
          const q = this._respond(gray, W, H, cx, yy, sc, orig, sy);
          q.dx += cx - this.cx; q.dy += yy - this.cy;
          if (sc !== 1) q.sc = sc;
          if (!best || q.psr > best.psr) best = q;
        }
        return best;
      };
      let r;
      if (!this.lost) {
        r = tryAt(this.cx, this.cy, [[1, false, 1]]);
        // the person may have come closer or gone further away
        for (const sc of [0.95, 1.05]) {
          const q = tryAt(this.cx, this.cy, [[sc, false, 1]]);
          if (q.psr > r.psr * 1.04) r = q;
        }
        // not clear: maybe they bent down, or the current look drifted; try the picked look too
        if (r.psr < this.goodPsr) {
          const q = tryAt(this.cx, this.cy, [[1, true, 1], [1, false, 0.8], [1, true, 0.8]]);
          if (q.psr > r.psr) r = q;
        }
      } else {
        // lost: look again near the last spot, a little wider each time
        const reach = Math.min(3, 1 + this.lostFor * 0.25);
        const list = [[1, false, 1], [1, true, 1], [1, true, 0.8]];
        let best = null;
        for (const ox of [0, -0.5, 0.5, -1, 1]) for (const oy of [0, -0.3, 0.3]) {
          const cx = this.cx + ox * this.rw * 0.5 * reach, cy = this.cy + oy * this.rh * 0.5 * reach;
          if (cx < 0 || cx > W || cy < 0 || cy > H) continue;
          const q = tryAt(cx, cy, list);
          if (!best || q.psr > best.psr) best = q;
        }
        // lost for a moment (about a second): look across the whole picture for someone in their colours
        if (rgba && this.colour && this.lostFor >= 8 && (!best || best.psr < this.findPsr)) {
          const cands = [];
          const sx = Math.max(6, this.bw * 0.5), syy = Math.max(6, this.bh * 0.25);
          for (let y = this.bh / 2; y <= H - this.bh / 2 + 1; y += syy) for (let x = this.bw / 2; x <= W - this.bw / 2 + 1; x += sx) {
            const m = colourAt(x, y);
            if (m >= 0.78) cands.push({ x, y, m });
          }
          cands.sort((p, q) => q.m - p.m);
          for (const c of cands.slice(0, 5)) {
            const q = tryAt(c.x, c.y, list);
            q.wide = true;
            if (!best || q.psr > best.psr) best = q;
          }
        }
        r = best || { dx: 0, dy: 0, psr: 0 };
      }
      this.psr = r.psr;
      // Is it still the same person? Compare colours at the new spot with the person that was picked.
      const match = colourAt(this.cx + r.dx, this.cy + r.dy);
      let sure;
      if (!this.lost) sure = r.psr >= this.lostPsr && match >= 0.7;
      // coming back needs a clear match: either a clear picture, or their colours plus a good-enough picture
      else sure = match >= 0.8 && (r.psr >= this.findPsr || (hasColour && match >= 0.9 && r.psr >= 6.5));
      this.match = match;
      if (!sure) {
        this.lost = true;
        this.lostFor++;
        return { x: this.cx, y: this.cy, psr: r.psr, lost: true, match: this.match };
      }
      if (this.lost) this.found = r.wide ? 'wide' : 'near';
      this.lost = false;
      this.lostFor = 0;
      this.cx = Math.max(0, Math.min(W, this.cx + r.dx));
      this.cy = Math.max(0, Math.min(H, this.cy + r.dy));
      if (r.sc) {
        const k = 0.5 + 0.5 * r.sc; // follow size changes slowly
        this.rw *= k; this.rh *= k; this.bw *= k; this.bh *= k;
        this.rw = Math.min(W, Math.max(24, this.rw)); this.rh = Math.min(H, Math.max(32, this.rh));
      }
      // only learn from clear pictures of the right person (not while someone walks in front)
      const clear = r.psr >= this.goodPsr && (!this.psrAvg || r.psr >= this.psrAvg * 0.6) && match >= 0.85;
      this.psrAvg = this.psrAvg ? this.psrAvg * 0.9 + r.psr * 0.1 : r.psr;
      if (clear) this._learn(this._fft(this.sample(gray, W, H, this.cx, this.cy, this.rw, this.rh)), this.rate);
      return { x: this.cx, y: this.cy, psr: r.psr, lost: false, match };
    }
  }

  /**
   * Turns where the person is into camera moves. Positions are 0..1 across and down the picture.
   * target: { x: 0.5 (centre), y: where the person was when picked, so the operator's headroom stays }
   * Returns { pan: -1|0|1, tilt: -1|0|1 (1 = right / down), ps, ts } speeds for VISCA (pan 1..24, tilt 1..20).
   */
  class GSRFollow {
    constructor(opts = {}) {
      // the slowest speed that really moves this camera (older cameras barely move at 1-2)
      this.min = Math.max(1, Math.min(12, opts.min || 1));
      this.setSpeed(opts.speed || 'normal');
      this.tilt = opts.tilt !== false;
      this.tx = 0.5; this.ty = 0.5;
      this.movingX = false; this.movingY = false;
    }
    setSpeed(s) {
      this.speed = s;
      this.k = { gentle: { gain: 20, max: 6 }, normal: { gain: 32, max: 10 }, fast: { gain: 48, max: 16 } }[s] || { gain: 32, max: 10 };
    }
    step(px, py, lost, t = Date.now(), sure = false) {
      const hold = { pan: 0, tilt: 0, ps: 1, ts: 1 };
      // Safety: what it follows is right at the edge of the picture: don't chase it out of the shot
      if (!lost && (px < 0.04 || px > 0.96 || py < 0.03 || py > 0.97)) lost = true;
      if (lost) {
        this.movingX = this.movingY = false;
        this.run = null;
        return hold;
      }
      const ex = px - this.tx, ey = py - this.ty;
      // Safety: the camera has been turning one way but the person only gets further from the middle.
      // That is what happens when it is following the wrong thing (the room moves with the camera), so stop
      // and hold the shot rather than swing away.
      const dir = Math.abs(ex) > 0.03 ? Math.sign(ex) : 0;
      if (this.movingX && dir && this.run && this.run.dir === dir) {
        // (a person who simply walks faster than the camera turns is fine when the tracker is sure of them)
        if (!sure && t - this.run.t0 > 2500 && Math.abs(ex) > this.run.e0 + 0.12) {
          this.blocked = t + 3000;
          this.run = null;
        }
      } else this.run = this.movingX && dir ? { dir, t0: t, e0: Math.abs(ex) } : null;
      if (this.blocked && t < this.blocked) {
        this.movingX = this.movingY = false;
        return Object.assign(hold, { blocked: true });
      }
      // start moving outside the dead zone, keep going until nearly centred (no hunting back and forth)
      const ax = Math.abs(ex), ay = Math.abs(ey);
      const wasMoving = this.movingX;
      this.movingX = this.movingX ? ax > 0.03 : ax > 0.07;
      if (this.movingX && !wasMoving) this.run = { dir: Math.sign(ex), t0: t, e0: ax };
      this.movingY = this.tilt && (this.movingY ? ay > 0.05 : ay > 0.12);
      const sp = (e, max) => {
        const top = Math.max(this.min, max);
        return Math.max(this.min, Math.min(top, Math.round(this.min - 1 + Math.abs(e) * this.k.gain)));
      };
      return {
        pan: this.movingX ? (ex > 0 ? 1 : -1) : 0,
        tilt: this.movingY ? (ey > 0 ? 1 : -1) : 0,
        ps: this.movingX ? sp(ex, this.k.max) : 1,
        ts: this.movingY ? sp(ey * 0.8, Math.min(this.k.max, 14)) : 1,
      };
    }
  }

  /** VISCA Pan-tiltDrive bytes for a follow step */
  function viscaDrive(m) {
    const h = m.pan > 0 ? 2 : m.pan < 0 ? 1 : 3;
    const v = m.tilt > 0 ? 2 : m.tilt < 0 ? 1 : 3;
    return [0x81, 1, 6, 1, Math.max(1, Math.min(24, m.ps | 0)), Math.max(1, Math.min(20, m.ts | 0)), h, v, 0xff];
  }

  const api = { GSRTracker, GSRFollow, toGray, viscaDrive, fft2, colourHist, colourMatch };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
