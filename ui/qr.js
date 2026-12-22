/* QR codes for the graphics page: QR.svg(text, dark, light) -> an <svg> string. Byte mode, error correction M,
 * versions 1–15 (up to about 400 characters), best of the 8 masks. Works in the browser and in Node (tests). */
(function (root) {
  'use strict';
  // Galois field 256 for Reed–Solomon
  const EXP = new Array(512),
    LOG = new Array(256);
  for (let i = 0, x = 1; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 256) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
  function rsGen(n) {
    let g = [1];
    for (let i = 0; i < n; i++) {
      const ng = new Array(g.length + 1).fill(0);
      for (let j = 0; j < g.length; j++) {
        ng[j] ^= g[j];
        ng[j + 1] ^= mul(g[j], EXP[i]);
      }
      g = ng;
    }
    return g;
  }
  function rsRem(data, n) {
    const g = rsGen(n);
    const r = new Array(n).fill(0);
    for (const d of data) {
      const f = d ^ r[0];
      r.shift();
      r.push(0);
      for (let i = 0; i < n; i++) r[i] ^= mul(g[i + 1], f);
    }
    return r;
  }
  // Level M: [ec codewords per block, blocks group 1, data per block g1, blocks g2, data per block g2]
  const M = [null,
    [10, 1, 16, 0, 0], [16, 1, 28, 0, 0], [26, 1, 44, 0, 0], [18, 2, 32, 0, 0], [24, 2, 43, 0, 0],
    [16, 4, 27, 0, 0], [18, 4, 31, 0, 0], [22, 2, 38, 2, 39], [22, 3, 36, 2, 37], [26, 4, 43, 1, 44],
    [30, 1, 50, 4, 51], [22, 6, 36, 2, 37], [22, 8, 37, 1, 38], [24, 4, 40, 5, 41], [24, 5, 41, 5, 42]];
  const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50],
    [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70]];
  const capacity = (v) => {
    const e = M[v];
    return e[1] * e[2] + e[3] * e[4];
  };

  function encode(text) {
    const bytes = Array.from(new TextEncoder().encode(String(text)));
    let v = 1;
    while (v <= 15 && 4 + (v < 10 ? 8 : 16) + bytes.length * 8 > capacity(v) * 8) v++;
    if (v > 15) throw new Error('too long');
    const bits = [];
    const put = (val, n) => {
      for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };
    put(4, 4);
    put(bytes.length, v < 10 ? 8 : 16);
    bytes.forEach((b) => put(b, 8));
    const cap = capacity(v) * 8;
    for (let i = 0; i < 4 && bits.length < cap; i++) bits.push(0);
    while (bits.length % 8) bits.push(0);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (let p = 0; data.length < capacity(v); p++) data.push(p % 2 ? 0x11 : 0xec);
    // blocks + error correction, interleaved
    const [ec, b1, d1, b2, d2] = M[v];
    const blocks = [];
    let k = 0;
    for (let i = 0; i < b1; i++) blocks.push(data.slice(k, (k += d1)));
    for (let i = 0; i < b2; i++) blocks.push(data.slice(k, (k += d2)));
    const ecs = blocks.map((b) => rsRem(b, ec));
    const out = [];
    for (let i = 0; i < Math.max(d1, d2); i++) blocks.forEach((b) => i < b.length && out.push(b[i]));
    for (let i = 0; i < ec; i++) ecs.forEach((e) => out.push(e[i]));
    return { v, codewords: out };
  }

  function matrix(text) {
    const { v, codewords } = encode(text);
    const n = 17 + 4 * v;
    const m = Array.from({ length: n }, () => new Array(n).fill(null));
    const fixed = Array.from({ length: n }, () => new Array(n).fill(false));
    const set = (r, c, val) => {
      m[r][c] = val;
      fixed[r][c] = true;
    };
    const finder = (r, c) => {
      for (let i = -1; i <= 7; i++)
        for (let j = -1; j <= 7; j++) {
          const rr = r + i,
            cc = c + j;
          if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue;
          const on = i >= 0 && i <= 6 && j >= 0 && j <= 6 && (i === 0 || i === 6 || j === 0 || j === 6 || (i >= 2 && i <= 4 && j >= 2 && j <= 4));
          set(rr, cc, on ? 1 : 0);
        }
    };
    finder(0, 0);
    finder(0, n - 7);
    finder(n - 7, 0);
    for (let i = 8; i < n - 8; i++) {
      set(6, i, i % 2 ? 0 : 1);
      set(i, 6, i % 2 ? 0 : 1);
    }
    const al = ALIGN[v];
    al.forEach((r) =>
      al.forEach((c) => {
        const last = al[al.length - 1];
        if ((r === 6 && c === 6) || (r === 6 && c === last) || (r === last && c === 6)) return; // under a finder
        for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) set(r + i, c + j, Math.max(Math.abs(i), Math.abs(j)) !== 1 ? 1 : 0);
      })
    );
    set(n - 8, 8, 1); // dark module
    // reserve format and version areas
    for (let i = 0; i < 9; i++) {
      if (!fixed[8][i]) set(8, i, 0);
      if (!fixed[i][8]) set(i, 8, 0);
    }
    for (let i = 0; i < 8; i++) {
      if (!fixed[8][n - 1 - i]) set(8, n - 1 - i, 0);
      if (!fixed[n - 1 - i][8]) set(n - 1 - i, 8, 0);
    }
    if (v >= 7)
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 3; j++) {
          set(n - 11 + j, i, 0);
          set(i, n - 11 + j, 0);
        }
    // data, in the zig-zag order
    const bits = [];
    codewords.forEach((c) => {
      for (let i = 7; i >= 0; i--) bits.push((c >>> i) & 1);
    });
    let bi = 0;
    for (let col = n - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let k = 0; k < n; k++) {
        const up = ((n - 1 - col) >> 1) % 2 === 0;
        const r = up ? n - 1 - k : k;
        for (let j = 0; j < 2; j++) {
          const c = col - j;
          if (fixed[r][c]) continue;
          m[r][c] = bi < bits.length ? bits[bi++] : 0;
        }
      }
    }
    const masks = [
      (r, c) => (r + c) % 2 === 0,
      (r) => r % 2 === 0,
      (r, c) => c % 3 === 0,
      (r, c) => (r + c) % 3 === 0,
      (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
      (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
      (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
      (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
    ];
    function formatBits(mask) {
      const d = (0b00 << 3) | mask; // level M = 00
      let rem = d << 10;
      for (let i = 14; i >= 10; i--) if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
      return ((d << 10) | rem) ^ 0x5412;
    }
    function versionBits() {
      let rem = v << 12;
      for (let i = 17; i >= 12; i--) if ((rem >>> i) & 1) rem ^= 0x1f25 << (i - 12);
      return (v << 12) | rem;
    }
    function build(mask) {
      const g = m.map((row, r) => row.map((x, c) => (fixed[r][c] ? x : x ^ (masks[mask](r, c) ? 1 : 0))));
      const f = formatBits(mask);
      const bit = (i) => (f >>> i) & 1;
      // the two copies of the format information (ISO 18004 7.9)
      for (let i = 0; i <= 5; i++) g[i][8] = bit(i);
      g[7][8] = bit(6);
      g[8][8] = bit(7);
      g[8][7] = bit(8);
      for (let i = 9; i < 15; i++) g[8][14 - i] = bit(i);
      for (let i = 0; i < 8; i++) g[8][n - 1 - i] = bit(i);
      for (let i = 8; i < 15; i++) g[n - 15 + i][8] = bit(i);
      g[n - 8][8] = 1;
      if (v >= 7) {
        const vb = versionBits();
        for (let i = 0; i < 18; i++) {
          const b = (vb >>> i) & 1;
          const a = Math.floor(i / 3),
            c = (i % 3) + n - 11;
          g[a][c] = b;
          g[c][a] = b;
        }
      }
      return g;
    }
    function penalty(g) {
      let p = 0;
      for (let t = 0; t < 2; t++)
        for (let i = 0; i < n; i++) {
          let run = 1;
          for (let j = 1; j < n; j++) {
            const a = t ? g[j][i] : g[i][j],
              b = t ? g[j - 1][i] : g[i][j - 1];
            if (a === b) run++;
            else {
              if (run >= 5) p += run - 2;
              run = 1;
            }
          }
          if (run >= 5) p += run - 2;
        }
      for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) if (g[i][j] === g[i + 1][j] && g[i][j] === g[i][j + 1] && g[i][j] === g[i + 1][j + 1]) p += 3;
      let dark = 0;
      g.forEach((row) => row.forEach((x) => (dark += x)));
      p += Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
      return p;
    }
    let best = null,
      bestP = Infinity;
    for (let k = 0; k < 8; k++) {
      const g = build(k);
      const p = penalty(g);
      if (p < bestP) {
        bestP = p;
        best = g;
      }
    }
    return best;
  }

  function svg(text, dark, light) {
    let g;
    try {
      g = matrix(text || ' ');
    } catch (e) {
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><text x="5" y="6" font-size="2" text-anchor="middle">Too long</text></svg>';
    }
    const n = g.length,
      q = 4,
      s = n + q * 2;
    let d = '';
    g.forEach((row, r) => row.forEach((x, c) => x && (d += `M${c + q},${r + q}h1v1h-1z`)));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" shape-rendering="crispEdges" width="100%" height="100%"><rect width="${s}" height="${s}" fill="${light || '#fff'}"/><path d="${d}" fill="${dark || '#000'}"/></svg>`;
  }
  const api = { svg, matrix };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.QR = api;
})(typeof window !== 'undefined' ? window : this);
