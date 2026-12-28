// The voice engine. It cuts speech into single pitch cycles and lays them back down closer together or further apart.
// That moves the pitch and the size of the voice separately, so a deep voice can turn into a girl's without the chipmunk sound.
const NOTES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], all: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] };
class Voice extends AudioWorkletProcessor {
  constructor() {
    super();
    this.N = 16384; this.M = this.N - 1; this.in = new Float32Array(this.N); this.out = new Float32Array(this.N);
    this.t = 0; this.late = Math.round(sampleRate * 0.046); this.D = 4; this.dn = sampleRate / this.D;
    this.dec = new Float32Array(4096); this.dt = 0; this.dacc = 0; this.dc = 0; this.lp1 = 0; this.lp2 = 0;
    this.period = sampleRate * 0.008; this.voiced = false; this.rms = 0; this.marks = [0]; this.next = 0; this.count = 0; this.hold = 0;
    this.med = []; this.mine = 0; this.glide = 0; this.sing = 0; this.phase = 0; this.meter = 0; this.peak = 0;
    this.p = { pitch: 1, size: 1, target: 0, robot: 0, tune: 0, key: 0, scale: 'major', growl: 0, whisper: 0, vibrato: 0, off: 0 };
    this.port.onmessage = (e) => Object.assign(this.p, e.data);
  }
  // Pitch, from a slowed-down copy of the last 43 ms (the YIN method)
  listen() {
    const W = 260, maxL = Math.floor(this.dn / 65), minL = Math.floor(this.dn / 520), d = this.dec, m = 4095, end = this.dt, a = end - W - maxL;
    let e = 0; for (let i = 0; i < W; i++) { const v = d[(end - W + i) & m]; e += v * v; } this.rms = Math.sqrt(e / W);
    if (a < 0 || this.rms < 0.004) { this.voiced = false; return; }
    let sum = 0, best = -1, bestV = 1; const c = this.cm || (this.cm = new Float32Array(maxL + 2)); c[0] = 1;
    for (let L = 1; L <= maxL; L++) { let s = 0; for (let i = 0; i < W; i++) { const x = d[(end - 1 - i) & m] - d[(end - 1 - i - L) & m]; s += x * x; } sum += s; c[L] = sum > 0 ? s * L / sum : 1; }
    for (let L = minL; L < maxL; L++) if (c[L] < 0.16 && c[L] <= c[L + 1]) { best = L; bestV = c[L]; break; }
    if (best < 0) for (let L = minL; L < maxL; L++) if (c[L] < bestV) { bestV = c[L]; best = L; }
    if (best < 1 || bestV > (this.voiced ? 0.42 : 0.3)) { if (this.hold > 0) { this.hold--; return; } this.voiced = false; return; }
    const x0 = c[best - 1], x1 = c[best], x2 = c[best + 1], den = x0 - 2 * x1 + x2, P = (best + (den > 1e-9 ? 0.5 * (x0 - x2) / den : 0)) * this.D;
    // one odd reading an octave away is a mistake, two in a row is real
    if (this.voiced && Math.abs(Math.log2(P / this.period)) > 0.6 && !this.odd) { this.odd = true; return; }
    this.odd = false; this.period = P; this.voiced = true; this.hold = 2;
    if (bestV < 0.15) { this.med.push(sampleRate / P); if (this.med.length > 240) this.med.shift(); if (this.med.length % 12 === 0) { const s = [...this.med].sort((x, y) => x - y); this.mine = s[s.length >> 1]; } }
  }
  wanted(f) {
    const p = this.p; let g;
    if (p.robot) return p.robot;
    if (p.target) { const r = Math.min(2.6, Math.max(0.38, p.target / (this.mine || f))); this.glide += ((this.glide ? r : 0) - this.glide + (this.glide ? 0 : r)) * 0.03; g = f * this.glide * p.pitch; } else g = f * p.pitch;
    if (p.tune) {
      const n = 69 + 12 * Math.log2(g / 440), sc = NOTES[p.scale] || NOTES.major; let b = n, bd = 99;
      for (let o = Math.floor(n / 12) - 1; o <= Math.floor(n / 12) + 1; o++) for (const s of sc) { const k = o * 12 + s + p.key, q = Math.abs(k - n) - (k === this.sing ? 0.18 : 0); if (q < bd) { bd = q; b = k; } }
      this.sing = b; g = 440 * Math.pow(2, (n + (b - n) * p.tune - 69) / 12);
    }
    if (p.vibrato) g *= 1 + p.vibrato * Math.sin(this.phase);
    return g;
  }
  mark(want) {
    // keep the list of pitch cycles going up to `want`, each on the loudest spot near where the next should be
    let last = this.marks[this.marks.length - 1];
    if (want - last > sampleRate * 0.05) last = want - this.period;
    while (last < want) {
      let c = last + this.period;
      if (this.voiced) { const r = Math.round(this.period * 0.18); let b = -1, at = c; for (let i = -r; i <= r; i += 2) { const k = Math.round(c) + i; if (k > this.t - 2) break; const v = this.in[k & this.M] * (1 - 0.3 * Math.abs(i) / r); if (v > b) { b = v; at = k; } } c = at; }
      last = c; this.marks.push(c);
    }
    while (this.marks.length > 60) this.marks.shift();
    let m = this.marks[0], d = 1e9; for (const x of this.marks) { const q = Math.abs(x - want); if (q < d) { d = q; m = x; } } return m;
  }
  grain(at) {
    const p = this.p, P = this.period, src = at - this.late; let step, from, amp = 1;
    if (this.voiced) {
      const f = this.wanted(sampleRate / P); step = sampleRate / Math.min(900, Math.max(35, f)); this.phase += 2 * Math.PI * 5.4 * step / sampleRate; from = this.mark(src);
    } else { step = P * 0.5 < 200 ? 200 : Math.min(330, P * 0.5); from = src + (Math.random() - 0.5) * 60; this.marks.push(src); if (this.marks.length > 60) this.marks.shift(); if (p.robot) step = sampleRate / p.robot; }
    // How much of the voice each piece holds: one cycle either side, stretched or squeezed by the size
    const half = Math.min(this.late * 0.5 - 132, (this.voiced ? P : 330) / p.size); amp = step < half ? Math.pow(step / half, 0.8) : 1;
    if (p.growl && this.voiced) { amp *= (this.count & 1 ? 1 - 0.75 * p.growl : 1 + 0.15 * p.growl) * (1 - Math.random() * 0.35 * p.growl); at += (Math.random() - 0.5) * step * 0.12 * p.growl; }
    if (p.whisper && Math.random() < p.whisper * 0.5) amp = -amp;
    this.count++;
    const a = Math.ceil(at - half), b = Math.floor(at + half), k = Math.PI / half;
    for (let n = a; n <= b; n++) { const x = n - at, s = from + x * p.size, i = Math.floor(s), fr = s - i; if (i > this.t - 2 || n < this.t) continue; const v = this.in[i & this.M]; this.out[n & this.M] += amp * (0.5 + 0.5 * Math.cos(k * x)) * (v + (this.in[(i + 1) & this.M] - v) * fr); }
    return step;
  }
  process(inputs, outputs) {
    const x = inputs[0][0], y = outputs[0][0], n = y.length;
    for (let i = 0; i < n; i++) {
      const v = x ? x[i] : 0; this.dc += (v - this.dc) * 0.002; const s = v - this.dc; this.in[(this.t + i) & this.M] = s;
      this.lp1 += (s - this.lp1) * 0.18; this.lp2 += (this.lp1 - this.lp2) * 0.18; if (((this.t + i) % this.D) === 0) this.dec[this.dt++ & 4095] = this.lp2; const q = Math.abs(s); if (q > this.peak) this.peak = q;
    }
    this.t += n;
    if (this.t % 512 < n) this.listen();
    // Lay down every piece that starts before the end of the next block
    const reach = this.t + this.late * 0.5; if (this.next < this.t) this.next = this.t + 200;
    while (this.next < reach) this.next += this.grain(this.next);
    const o = this.t - n; // what was finished during earlier blocks
    for (let i = 0; i < n; i++) { const k = (o + i) & this.M; y[i] = this.p.off ? this.in[k] : this.out[k]; this.out[k] = 0; }
    if ((this.meter += n) > 1600) { this.meter = 0; this.port.postMessage({ level: this.peak, hz: this.voiced ? sampleRate / this.period : 0 }); this.peak = 0; }
    return true;
  }
}
registerProcessor('voice', Voice);
