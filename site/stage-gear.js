// Stage Designer's stage gear: instruments, stands and furniture. All original drawings.
// Each one is drawn in centimetres, standing on (0,0) with up as minus, so everything is in proportion.
(function () {
  'use strict';
  var METAL = '#8b919c', DARK = '#3b3f47', BLACK = '#26282d';
  function shade(h, f) {                // f below 1 darkens, above 1 lightens
    var n = parseInt(h.slice(1), 16), c = [n >> 16, n >> 8 & 255, n & 255].map(function (v) { return Math.round(f <= 1 ? v * f : v + (255 - v) * (f - 1)); });
    return 'rgb(' + c.join(',') + ')';
  }
  function line(g, w, c, p) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(p[0], p[1]); for (var i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); }
  function poly(g, c, p, s) { g.beginPath(); g.moveTo(p[0], p[1]); for (var i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fillStyle = c; g.fill(); if (s) { g.strokeStyle = s; g.lineWidth = 0.7; g.stroke(); } }
  function rect(g, c, x, y, w, h) { g.fillStyle = c; g.fillRect(x, y, w, h); }
  function oval(g, c, x, y, rx, ry, rot, s, sw) { g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, 7); if (c) { g.fillStyle = c; g.fill(); } if (s) { g.strokeStyle = s; g.lineWidth = sw || 0.8; g.stroke(); } }
  function across(g, x0, x1, c) { var r = g.createLinearGradient(x0, 0, x1, 0); r.addColorStop(0, shade(c, 0.55)); r.addColorStop(0.35, shade(c, 1.18)); r.addColorStop(1, shade(c, 0.5)); return r; }
  function down(g, y0, y1, a, b) { var r = g.createLinearGradient(0, y0, 0, y1); r.addColorStop(0, a); r.addColorStop(1, b); return r; }
  function curve(g, p) { g.beginPath(); g.moveTo(p[0], p[1]); for (var i = 2; i < p.length; i += 6) g.bezierCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4], p[i + 5]); g.closePath(); }
  function tripod(g, r, h) { line(g, 1.8, METAL, [0, -h, -r, 0]); line(g, 1.8, METAL, [0, -h, r, 0]); line(g, 1.8, DARK, [0, -h, r * 0.15, 1.5]); }
  function mic(g, x, y, a) {
    g.save(); g.translate(x, y); g.rotate(a);
    poly(g, BLACK, [-1.3, 9, 1.3, 9, 2, -3, -2, -3]); rect(g, METAL, -2.4, -4.2, 4.8, 1.6); oval(g, '#a9aeb8', 0, -6.6, 2.8, 3.1); oval(g, null, 0, -6.6, 2.8, 3.1, 0, '#646973', 0.5); line(g, 0.4, '#646973', [-2.6, -6.6, 2.6, -6.6]); g.restore();
  }

  function neck(g, top, from, w, head, pegs, side) {
    rect(g, across(g, -w / 2, w / 2, '#4a2f20'), -w / 2, top, w, from - top);
    for (var i = 1; i < 16; i++) { var y = top + (from - top) * (1 - Math.pow(0.915, i)) * 1.25; if (y < from - 1) rect(g, '#b9b4a6', -w / 2, y, w, 0.35); }
    rect(g, '#e9e4d4', -w / 2, top - 0.8, w, 1);
    poly(g, shade(head, 1), [-w / 2, top - 0.6, -w * 0.72, top - 4, -w * 0.62, top - 14, 0, top - 15.5, w * 0.62, top - 14, w * 0.72, top - 4, w / 2, top - 0.6], shade(head, 0.5));
    for (i = 0; i < pegs; i++) { y = top - 4.5 - i * (9 / pegs); oval(g, '#d3d6dc', -w * 0.95, y, 1.3, 0.9); oval(g, '#d3d6dc', w * 0.95, y, 1.3, 0.9); }
  }
  function strings(g, n, w, y0, y1) { for (var i = 0; i < n; i++) { var x = (i / (n - 1) - 0.5) * w; line(g, 0.22, 'rgba(240,238,228,.75)', [x * 1.25, y0, x, y1]); } }
  var ACBODY = [0, 0, -12, 0, -20, -6, -20, -17, -20, -27, -12, -28, -12, -34, -12, -38, -14.5, -39, -14.5, -43, -14.5, -48.5, -8, -50, 0, -50, 8, -50, 14.5, -48.5, 14.5, -43, 14.5, -39, 12, -38, 12, -34, 12, -28, 20, -27, 20, -17, 20, -6, 12, 0, 0, 0];
  function acoustic(g, c) {
    neck(g, -88, -36, 5, '#5b3720', 3);
    var r = g.createRadialGradient(-3, -20, 2, 0, -22, 32); r.addColorStop(0, shade(c, 1.22)); r.addColorStop(0.65, c); r.addColorStop(1, shade(c, 0.5));
    curve(g, ACBODY); g.fillStyle = r; g.fill(); g.strokeStyle = shade(c, 0.35); g.lineWidth = 2; g.stroke(); g.strokeStyle = '#e8dcc0'; g.lineWidth = 0.7; g.stroke();
    oval(g, '#17110c', 0, -33, 5.2, 5.2); oval(g, null, 0, -33, 6.3, 6.3, 0, '#e8dcc0', 0.8); oval(g, null, 0, -33, 7.2, 7.2, 0, shade(c, 0.35), 0.5);
    curve(g, [5, -29, 10, -30, 12, -25, 11, -20, 9, -17, 5, -19, 5, -29]); g.fillStyle = 'rgba(40,20,12,.8)'; g.fill();
    rect(g, across(g, -2.5, 2.5, '#4a2f20'), -2.5, -50, 5, 12.5);
    poly(g, '#33200f', [-9, -13.5, -3, -16, 3, -16, 9, -13.5, 8, -12, -8, -12]); rect(g, '#efe9da', -4, -15.4, 8, 0.8);
    strings(g, 6, 3.7, -15, -88.5);
  }
  var ELBODY = [0, 0, -12, 1, -18, -6, -16.5, -15, -15.5, -21, -11, -22, -12, -28, -13, -34, -19, -39, -15, -43, -11, -46, -7, -39, -4, -35, -1, -33, 1, -33, 4, -35, 6, -38, 10, -42, 13, -38, 15.5, -34, 10.5, -30, 11.5, -24, 12.5, -19, 17.5, -16, 16.5, -9, 15.5, -2, 9, 0, 0, 0];
  function body(g, c) {
    var r = g.createRadialGradient(-5, -18, 1, 0, -20, 28); r.addColorStop(0, shade(c, 1.35)); r.addColorStop(0.5, c); r.addColorStop(1, shade(c, 0.45));
    curve(g, ELBODY); g.fillStyle = r; g.fill(); g.strokeStyle = shade(c, 0.35); g.lineWidth = 0.9; g.stroke();
    curve(g, [-4, -31, -10, -30, -8, -24, -8, -19, -8, -13, -3, -12, 1, -10, 6, -7, 11, -7, 11, -12, 11, -17, 7, -20, 7, -25, 7, -29, 6, -31, 4, -31, 1, -31, -1, -31, -4, -31]); g.fillStyle = 'rgba(238,234,222,.92)'; g.fill();
    oval(g, BLACK, 9, -14, 1.3, 1.3); oval(g, BLACK, 9, -10, 1.3, 1.3);
  }
  function electric(g, c) {
    neck(g, -86, -32, 4.6, '#c79a5e', 3); body(g, c); rect(g, across(g, -2.3, 2.3, '#4a2f20'), -2.3, -44, 4.6, 14);
    [-27, -17.5].forEach(function (y) { rect(g, '#1b1c20', -4.6, y, 9.2, 4); for (var i = 0; i < 6; i++) oval(g, '#c9ccd3', -3 + i * 1.2, y + 2, 0.35, 0.35); });
    rect(g, '#c9ccd3', -4.5, -9.5, 9, 2.6); strings(g, 6, 3.4, -8.5, -86.5);
  }
  function bass(g, c) {
    neck(g, -104, -32, 4.8, '#c79a5e', 2); g.save(); g.scale(1.06, 1.08); body(g, c); g.restore(); rect(g, across(g, -2.4, 2.4, '#4a2f20'), -2.4, -50, 4.8, 18);
    rect(g, '#1b1c20', -5, -22, 5, 4); rect(g, '#1b1c20', 0, -20, 5, 4); rect(g, '#c9ccd3', -4.5, -10, 9, 3.6); strings(g, 4, 3.4, -8.5, -104.5);
  }
  function tom(g, x, y, w, h, c) {
    g.save(); g.translate(x, y); rect(g, across(g, -w / 2, w / 2, c), -w / 2, 0, w, h); oval(g, shade(c, 0.45), 0, h, w / 2, w * 0.1);
    rect(g, across(g, -w / 2, w / 2, c), -w / 2, 0, w, h); line(g, 1.2, '#c9ccd3', [-w / 2, h, w / 2, h]); [-0.3, 0, 0.3].forEach(function (k) { line(g, 0.7, '#c9ccd3', [w * k, 1, w * k, h - 1]); });
    oval(g, '#ece9e0', 0, 0, w / 2, w * 0.13, 0, '#c9ccd3', 1.4); g.restore();
  }
  function cymbal(g, x, y, r, a) { var q = g.createLinearGradient(x - r, 0, x + r, 0); q.addColorStop(0, '#8c6a24'); q.addColorStop(0.4, '#f0cf78'); q.addColorStop(0.6, '#c99b3c'); q.addColorStop(1, '#7d5c1c'); oval(g, q, x, y, r, r * 0.16, a, '#6d5018', 0.4); oval(g, '#e3bd60', x, y - 1.4, r * 0.18, r * 0.09, a); }
  function drums(g, c) {
    line(g, 1.6, METAL, [-50, -114, -46, -30, -56, 0]); line(g, 1.6, METAL, [-46, -30, -36, 0]); line(g, 1.6, METAL, [58, -106, 50, -30, 42, 0]); line(g, 1.6, METAL, [50, -30, 64, 0]);
    line(g, 1.6, METAL, [-74, -84, -74, -20, -84, 0]); line(g, 1.6, METAL, [-74, -20, -64, 0]); line(g, 1.6, METAL, [-48, -46, -48, -14, -58, 0]); line(g, 1.6, METAL, [-48, -14, -38, 0]);
    line(g, 2, METAL, [0, -52, -12, -66]); line(g, 2, METAL, [0, -52, 12, -66]);
    line(g, 1.6, METAL, [40, -46, 38, 0]); line(g, 1.6, METAL, [70, -46, 72, 0]); tom(g, 55, -56, 38, 38, c);
    tom(g, -48, -58, 34, 14, '#c3c7ce'); tom(g, -18, -84, 29, 21, c); tom(g, 17, -86, 32, 23, c);
    line(g, 2, METAL, [-22, -12, -32, 0]); line(g, 2, METAL, [22, -12, 32, 0]);
    oval(g, shade(c, 0.6), 0, -28, 29, 28); oval(g, c, 0, -28, 28.5, 27.5, 0, '#c9ccd3', 1); oval(g, '#e6e3da', 0, -28, 25, 24.5, 0, '#c9ccd3', 1.4); oval(g, '#17181b', 11, -20, 5, 5, 0, '#c9ccd3', 0.6);
    for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4 + 0.39; line(g, 1.4, '#c9ccd3', [Math.cos(a) * 25, -28 + Math.sin(a) * 24.5, Math.cos(a) * 28, -28 + Math.sin(a) * 27.5]); }
    cymbal(g, -50, -115, 23, 0.14); cymbal(g, 58, -107, 26, -0.18); cymbal(g, -74, -82, 18, 0); cymbal(g, -74, -86, 18, 0);
  }
  function keys(g) {
    line(g, 3.2, METAL, [-40, -84, 38, -2]); line(g, 3.2, METAL, [40, -84, -38, -2]); oval(g, DARK, 0, -43, 3, 3); line(g, 3.2, METAL, [-48, -1.5, -28, -1.5]); line(g, 3.2, METAL, [28, -1.5, 48, -1.5]);
    poly(g, '#2c2f36', [-62, -101, 62, -101, 66, -88, -66, -88], '#5a5f69'); poly(g, '#1c1e22', [-66, -88, 66, -88, 66, -82, -66, -82], '#5a5f69');
    poly(g, '#f3f1ea', [-58, -96, 58, -96, 61, -89, -61, -89]); var i, x, u;
    for (i = 1; i < 36; i++) { u = i / 36 - 0.5; line(g, 0.25, '#777', [u * 116, -96, u * 122, -89]); }
    for (i = 1; i < 36; i++) { if ([0, 3].indexOf(i % 7) >= 0) continue; x = (i / 36 - 0.5) * 117; rect(g, '#131417', x - 0.9, -96, 1.8, 4.2); }
    for (i = 0; i < 6; i++) oval(g, '#8b919c', -40 + i * 7, -98.6, 1.3, 0.8); rect(g, '#7fc4d8', 6, -100, 14, 2.6);
  }
  function amp(g) {
    rect(g, down(g, -52, 0, '#3a3d45', '#1f2126'), -30, -52, 60, 50); rect(g, BLACK, -27, -2, 6, 2); rect(g, BLACK, 21, -2, 6, 2);
    rect(g, '#b7a77d', -27, -48, 54, 7); for (var i = 0; i < 7; i++) oval(g, '#17181b', -20 + i * 6, -44.5, 1.7, 1.7); oval(g, '#e5483f', 23, -44.5, 1.1, 1.1);
    rect(g, down(g, -39, -5, '#8a8577', '#5f5b50'), -27, -38.5, 54, 33.5); g.save(); g.beginPath(); g.rect(-27, -38.5, 54, 33.5); g.clip(); oval(g, 'rgba(0,0,0,.18)', 0, -22, 15, 15);
    for (i = -60; i < 60; i += 3) { line(g, 0.35, 'rgba(0,0,0,.28)', [i, -39, i + 34, -5]); line(g, 0.35, 'rgba(255,255,255,.12)', [i, -5, i + 34, -39]); } g.restore();
    line(g, 1.8, BLACK, [-9, -52, -8, -55, 8, -55, 9, -52]); [[-30, -52], [27, -52], [-30, -5], [27, -5]].forEach(function (p) { rect(g, '#6b7079', p[0], p[1], 3, 3); });
  }
  function wedge(g) {
    poly(g, '#1f2126', [-33, 0, -30, -30, 30, -30, 33, 0], '#5a5f69'); poly(g, down(g, -28, -3, '#5b606a', '#32353c'), [-30, -3, -27.5, -27, 27.5, -27, 30, -3]);
    oval(g, 'rgba(0,0,0,.25)', -10, -14, 12, 9.5); oval(g, 'rgba(0,0,0,.25)', 16, -15, 7, 5.5); for (var y = -25; y < -3; y += 2.2) line(g, 0.35, 'rgba(0,0,0,.35)', [-28, y, 28, y]);
  }
  function musicStand(g) {
    tripod(g, 24, 16); line(g, 2.4, METAL, [0, -10, 0, -108]); poly(g, down(g, -136, -102, '#5b606a', '#3b3f47'), [-26, -136, 26, -136, 27, -103, -27, -103], '#8b919c'); line(g, 2, METAL, [-28, -102, 28, -102]);
    [[-19, 1], [1, 19]].forEach(function (p) { poly(g, '#f1efe8', [p[0] === 1 ? 1 : -20, -133, p[0] === 1 ? 20 : -1, -133, p[0] === 1 ? 20 : -1, -105, p[0] === 1 ? 1 : -20, -105]); for (var y = -129; y < -107; y += 3.4) rect(g, '#a5a49e', p[0] === 1 ? 3 : -18, y, 15, 0.7); });
  }
  function pulpit(g, c) {
    rect(g, shade(c, 0.55), -31, -5, 62, 5); poly(g, across(g, -27, 27, c), [-25, -104, 25, -104, 27, -5, -27, -5]); g.strokeStyle = shade(c, 0.5); g.lineWidth = 1; g.strokeRect(-18, -94, 36, 78); g.strokeStyle = shade(c, 1.25); g.lineWidth = 0.5; g.strokeRect(-17, -93, 36, 78);
    poly(g, shade(c, 1.12), [-28, -117, 28, -117, 33, -104, -33, -104], shade(c, 0.5)); rect(g, shade(c, 0.6), -33, -104, 66, 3);
  }
  function stool(g, c) {
    line(g, 2.6, shade(c, 0.6), [-8, -72, -12, 0]); line(g, 2.6, shade(c, 0.6), [8, -72, 12, 0]); line(g, 3, c, [-13, -72, -19, 0]); line(g, 3, c, [13, -72, 19, 0]); line(g, 2, shade(c, 0.8), [-17, -24, 17, -24]); line(g, 2, shade(c, 0.7), [-15, -44, 15, -44]);
    rect(g, shade(c, 0.7), -17, -74, 34, 3); oval(g, shade(c, 0.7), 0, -71, 17, 3.4); oval(g, shade(c, 1.15), 0, -74.5, 17, 3.6, 0, shade(c, 0.5), 0.5);
  }
  function person(g, c) {                // a plain stand-in, for scale
    var skin = '#a87b5c', pants = '#3f4654', i;
    [-1, 1].forEach(function (s) {
      poly(g, across(g, s * 9 - 7, s * 9 + 7, pants), [s * 1, -86, s * 16, -86, s * 14.5, -45, s * 13.5, -5, s * 6, -5, s * 4.5, -45]); poly(g, '#23252a', [s * 5, -6, s * 14, -6, s * 18, 0, s * 5, 0]);
      line(g, 8.5, shade(c, 0.78), [s * 19, -138, s * 23.5, -112]); line(g, 6.4, skin, [s * 23.5, -108, s * 23, -88]); oval(g, skin, s * 23, -83, 3.6, 5);
    });
    rect(g, shade(skin, 0.8), -4.6, -152, 9.2, 10); curve(g, [-7, -147, -17, -145, -23, -142, -22, -134, -19, -118, -17, -100, -16.5, -84, -6, -82, 6, -82, 16.5, -84, 17, -100, 19, -118, 22, -134, 23, -142, 17, -145, 7, -147, 3, -143, -3, -143, -7, -147]); g.fillStyle = across(g, -22, 22, c); g.fill();
    oval(g, skin, 0, -160, 8.4, 11); g.beginPath(); g.ellipse(0, -163, 9, 10, 0, Math.PI * 0.98, Math.PI * 2.02); g.quadraticCurveTo(4, -167, 0, -166.5); g.quadraticCurveTo(-5, -167, -9, -163); g.fillStyle = '#33261d'; g.fill();
  }
  function cross(g, c) {
    rect(g, shade(c, 0.5), -34, -5, 68, 5); rect(g, shade(c, 0.65), -24, -9, 48, 4); rect(g, across(g, -8, 8, c), -8, -220, 16, 211); rect(g, down(g, -170, -154, shade(c, 1.18), shade(c, 0.6)), -55, -170, 110, 16);
    [-3.5, 0.5, 4].forEach(function (x, i) { line(g, 0.35, shade(c, 0.6), [x, -216 + i * 12, x + 0.6, -175]); line(g, 0.35, shade(c, 0.6), [x, -150, x - 0.4, -14 - i * 18]); }); line(g, 0.35, shade(c, 0.6), [-50, -164, -8, -163]); line(g, 0.35, shade(c, 0.6), [9, -160, 51, -161]);
  }
  function plant(g) {
    [[-34, -92, 0.8], [30, -98, 0.9], [-20, -122, 1], [16, -128, 1.05], [-40, -62, 0.75], [38, -64, 0.8], [0, -138, 1.15], [-9, -84, 0.95], [12, -80, 0.9]].forEach(function (p) {
      var n = Math.hypot(p[0], p[1] + 34), nx = -(p[1] + 34) / n * 8, ny = p[0] / n * 8, mx = p[0] * 0.55, my = -34 + (p[1] + 34) * 0.6;
      g.beginPath(); g.moveTo(0, -34); g.quadraticCurveTo(mx + nx, my + ny, p[0], p[1]); g.quadraticCurveTo(mx - nx, my - ny, 0, -34); g.fillStyle = shade('#4f8f4a', p[2]); g.fill(); line(g, 0.5, '#2f5a2f', [0, -34, mx, my, p[0] * 0.95, p[1] * 0.98]);
    });
    poly(g, across(g, -17, 17, '#d8d3c8'), [-18, -36, 18, -36, 13, 0, -13, 0]); rect(g, '#eae6dc', -19, -38, 38, 4);
  }

  function micStand(g) { oval(g, down(g, -4, 2, '#7c828d', '#3b3f47'), 0, -1.5, 14, 3.6); line(g, 2.4, METAL, [0, -3, 0, -90]); line(g, 1.7, '#b4b9c2', [0, -88, 0, -146]); rect(g, DARK, -2, -92, 4, 6); mic(g, 0, -152, 0.2); }
  function boom(g) { tripod(g, 28, 22); line(g, 2.4, METAL, [0, -16, 0, -118]); line(g, 1.8, '#b4b9c2', [-24, -103, 34, -140]); rect(g, DARK, -28, -105, 8, 5); oval(g, DARK, 0, -118, 3.2, 3.2); mic(g, 38, -142, 0.95); }
  function guitarStand(g) { tripod(g, 20, 22); line(g, 2.4, METAL, [0, -14, 0, -78]); line(g, 2, METAL, [-6, -88, -5, -80, 5, -80, 6, -88]); cradle(g); }
  function cradle(g) { line(g, 2.4, DARK, [-13, -22, -12, -15, 12, -15, 13, -22]); line(g, 3.4, '#5b606a', [-13, -22, -12.4, -17]); line(g, 3.4, '#5b606a', [13, -22, 12.4, -17]); }

  // Video wall: the frame goes in the room, the picture on it makes its own light
  function wall(g, c, it) { var w = it ? it.ww : 160, h = it ? it.hh : 90; rect(g, '#2b2e35', -w / 2 - 4, -h - 4, w + 8, h + 8); rect(g, '#08090b', -w / 2, -h, w, h); }
  function wallFace(g, it, img) {
    var w = it.ww, h = it.hh, c = it.c, i, q; g.save(); g.beginPath(); g.rect(-w / 2, -h, w, h); g.clip(); g.translate(0, -h);
    if (it.show === 'video') { rect(g, '#050607', -w / 2, 0, w, h); if (img) { var vw = img.videoWidth || img.naturalWidth, vh = img.videoHeight || img.naturalHeight, vk = Math.max(w / vw, h / vh); if (it.fit === 'stretch') g.drawImage(img, -w / 2, 0, w, h); else g.drawImage(img, -vw * vk / 2, (h - vh * vk) / 2, vw * vk, vh * vk); } }
    else if (it.show === 'text') {
      q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, shade(c, 0.5)); q.addColorStop(1, shade(c, 0.14)); rect(g, q, -w / 2, 0, w, h);
      var paras = String(it.words || 'Your words here').split('\n'), size = h * 0.3, rows; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
      for (; size > h * 0.03; size *= 0.94) {   // as big as fits
        g.font = '600 ' + size + 'px Arial, Helvetica, sans-serif'; rows = [];
        paras.forEach(function (t) { var line = ''; t.split(' ').forEach(function (u) { var n = line ? line + ' ' + u : u; if (line && g.measureText(n).width > w * 0.88) { rows.push(line); line = u; } else line = n; }); rows.push(line); });
        if (rows.length * size * 1.22 <= h * 0.84 && rows.every(function (t) { return g.measureText(t).width <= w * 0.9; })) break;
      }
      rows.forEach(function (t, n) { g.fillText(t, 0, h / 2 + (n - (rows.length - 1) / 2) * size * 1.22); });
    }
    else if (it.show === 'pic' && img && it.fit === 'stretch') g.drawImage(img, -w / 2, 0, w, h);
    else if (it.show === 'pic' && img) { var k = Math.max(w / img.naturalWidth, h / img.naturalHeight); g.drawImage(img, -img.naturalWidth * k / 2, (h - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k); }
    else if (it.show === 'rays') {
      rect(g, shade(c, 0.22), -w / 2, 0, w, h);
      for (i = -7; i <= 7; i++) { q = g.createLinearGradient(0, h, 0, -h * 0.2); q.addColorStop(0, shade(c, 1.45)); q.addColorStop(1, shade(c, 0.25)); g.globalAlpha = i % 2 ? 0.75 : 0.35; poly(g, q, [i * w * 0.012, h * 1.05, i * w * 0.13 - w * 0.03, -2, i * w * 0.13 + w * 0.03, -2]); }
      g.globalAlpha = 1;
    } else if (it.show === 'hills') {
      rect(g, down(g, 0, h, shade(c, 0.35), shade(c, 1.6)), -w / 2, 0, w, h); oval(g, 'rgba(255,255,255,.85)', w * 0.18, h * 0.52, h * 0.07, h * 0.07);
      [[0.62, 0.7, 0.75], [0.74, 0.5, 0.5], [0.86, 0.38, 0.28]].forEach(function (m, n) { g.beginPath(); g.moveTo(-w / 2, h); for (var x = 0; x <= 24; x++) g.lineTo(-w / 2 + w * x / 24, h * (m[0] + 0.07 * Math.sin(x * m[1] + n * 2) + 0.035 * Math.sin(x * 1.7 + n))); g.lineTo(w / 2, h); g.closePath(); g.fillStyle = shade(c, m[2]); g.fill(); });
    } else { q = g.createRadialGradient(0, h * 0.55, 0, 0, h * 0.55, w * 0.62); q.addColorStop(0, shade(c, 1.35)); q.addColorStop(0.5, c); q.addColorStop(1, shade(c, 0.35)); rect(g, q, -w / 2, 0, w, h); }
    g.fillStyle = it.show === 'text' ? 'rgba(0,0,0,0)' : 'rgba(0,0,0,.22)'; for (i = 1; i < Math.round(w / 50); i++) g.fillRect(-w / 2 + i * w / Math.round(w / 50), 0, 0.8, h); for (i = 1; i < Math.round(h / 50); i++) g.fillRect(-w / 2, i * h / Math.round(h / 50), w, 0.8);
    g.fillStyle = 'rgba(0,0,0,' + (1 - it.lvl).toFixed(3) + ')'; g.fillRect(-w / 2, 0, w, h); g.restore();
  }

  /* ----- screens and cameras ----- */
  function screen(g, c, it) { var w = it ? it.ww : 160, h = it ? it.hh : 100; rect(g, down(g, -h - 16, -h, '#f0eee8', '#b5b3ad'), -w / 2 - 8, -h - 16, w + 16, 13); rect(g, '#15161a', -w / 2 - 5, -h - 4, w + 10, h + 9); rect(g, '#dcdad4', -w / 2, -h, w, h); rect(g, '#3b3f47', -w / 2 - 6, 4, w + 12, 3); }
  function projector(g, c, it) { if (!it) { line(g, 2.6, METAL, [0, -44, 0, -20]); rect(g, METAL, -8, -46, 16, 3); } rect(g, down(g, -21, 0, '#eceae4', '#a3a19b'), -22, -20, 44, 17); oval(g, '#1b1c20', 9, -11.5, 6.5, 6.5, 0, '#6b7079', 1.4); oval(g, '#6f93b8', 9, -11.5, 3.4, 3.4); for (var i = 0; i < 4; i++) rect(g, '#7d7b76', -18, -16 + i * 3, 14, 1); }
  function tv(g, c, it) { var w = it ? it.ww : 124, h = it ? it.hh : 70; if (!it) { line(g, 4, DARK, [0, -95, 0, -4]); line(g, 3, DARK, [-28, -3, 28, -3]); } rect(g, '#15161a', -w / 2 - 3, -h - 93, w + 6, h + 6); rect(g, '#050607', -w / 2, -h - 90, w, h); }
  function camera(g) { tripod(g, 34, 78); line(g, 3, METAL, [0, -74, 0, -128]); poly(g, DARK, [-9, -132, 9, -132, 6, -126, -6, -126]); rect(g, down(g, -156, -132, '#3a3d45', '#1f2126'), -20, -155, 34, 22); rect(g, '#1b1c20', 14, -151, 15, 15); oval(g, '#6f93b8', 29, -143.5, 2.4, 7.5, 0, '#6b7079', 1); rect(g, BLACK, -26, -163, 13, 9); line(g, 2.4, DARK, [-2, -155, 0, -161, 12, -161, 12, -155]); line(g, 2.2, METAL, [-6, -129, -34, -116]); oval(g, '#e5483f', -14, -150, 1.3, 1.3); }

  /* ----- sound ----- */
  function grille(g, x, y, w, h) { rect(g, down(g, y, y + h, '#4b4f58', '#2b2e34'), x, y, w, h); for (var i = 2; i < h; i += 2.4) line(g, 0.35, 'rgba(0,0,0,.35)', [x, y + i, x + w, y + i]); }
  function pa(g) { tripod(g, 38, 58); line(g, 3.6, METAL, [0, -50, 0, -122]); poly(g, '#1f2126', [-20, -192, 20, -192, 18, -121, -18, -121], '#5a5f69'); grille(g, -16.5, -189, 33, 65); oval(g, 'rgba(0,0,0,.32)', 0, -142, 14, 14); poly(g, 'rgba(0,0,0,.35)', [-13, -184, 13, -184, 7, -165, -7, -165]); }
  function sub(g) { rect(g, '#1f2126', -34, -60, 68, 58); g.strokeStyle = '#5a5f69'; g.lineWidth = 0.7; g.strokeRect(-34, -60, 68, 58); grille(g, -31, -57, 62, 52); oval(g, 'rgba(0,0,0,.32)', 0, -31, 23, 23); oval(g, 'rgba(0,0,0,.25)', 0, -31, 9, 9); rect(g, BLACK, -30, -2, 7, 2); rect(g, BLACK, 23, -2, 7, 2); }
  function array(g, c, it) {
    if (!it) { line(g, 1.6, METAL, [-26, -258, 0, -276, 26, -258]); line(g, 2.4, METAL, [0, -276, 0, -290]); } rect(g, METAL, -46, -259, 92, 5);
    for (var i = 0; i < 8; i++) { var y = -253 + i * 31, a = i > 3 ? (i - 3) * 1.2 : 0; poly(g, '#1f2126', [-50 + a, y, 50 - a, y, 49 - a, y + 28.5, -49 + a, y + 28.5], '#5a5f69'); grille(g, -45 + a, y + 2.5, 90 - 2 * a, 23.5); oval(g, 'rgba(0,0,0,.28)', -28, y + 14, 9.5, 9.5); oval(g, 'rgba(0,0,0,.28)', 28, y + 14, 9.5, 9.5); rect(g, 'rgba(0,0,0,.35)', -6, y + 4, 12, 20); }
  }
  function desk(g) {
    line(g, 3.4, DARK, [-58, -78, -62, 0]); line(g, 3.4, DARK, [58, -78, 62, 0]); rect(g, '#33363d', -70, -82, 140, 5); poly(g, '#24262c', [-62, -83, 62, -83, 56, -104, -56, -104], '#5a5f69');
    for (var i = 0; i < 20; i++) { var x = -54 + i * 5.7; line(g, 0.6, '#0d0e10', [x, -86, x * 0.95, -94]); rect(g, '#d3d6dc', x * 0.98 - 1.2, -89 - (i * 7 % 5), 2.4, 1.5); oval(g, ['#f0a020', '#3d9bff', '#2fbf5b'][i % 3], x * 0.94, -97, 1, 0.8); }
    poly(g, '#17181c', [-30, -104, 30, -104, 28, -122, -28, -122], '#5a5f69'); for (i = 0; i < 12; i++) rect(g, '#2fbf5b', -25 + i * 4.3, -107 - (i * 5 % 9), 2.6, 3 + i * 5 % 9 - 1);
  }

  /* ----- more instruments ----- */
  function piano(g) {
    line(g, 5, '#1b1c20', [-62, -62, -64, -2]); line(g, 5, '#1b1c20', [62, -62, 64, -2]); line(g, 4, '#1b1c20', [10, -62, 12, -8]); line(g, 2.4, '#1b1c20', [-6, -62, -4, -6, 6, -6, 6, -62]);
    curve(g, [-74, -96, -70, -178, -20, -186, 26, -160, 52, -146, 60, -120, 74, -100, 74, -96, 74, -96, 74, -96, 20, -96, -20, -96, -74, -96]); g.fillStyle = across(g, -74, 74, '#33363d'); g.fill(); g.strokeStyle = '#6b7079'; g.lineWidth = 0.7; g.stroke(); line(g, 1.6, '#8b919c', [40, -92, 34, -146]);
    rect(g, down(g, -97, -60, '#3a3d45', '#17181c'), -76, -96, 152, 34); rect(g, '#f3f1ea', -62, -80, 124, 7); for (var i = 1; i < 40; i++) { line(g, 0.25, '#777', [-62 + i * 3.1, -80, -62 + i * 3.1, -73]); if ([0, 3].indexOf(i % 7) < 0) rect(g, '#131417', -62 + i * 3.1 - 0.8, -80, 1.6, 4.2); }
    rect(g, '#1b1c20', -40, -47, 80, 5); line(g, 3, '#1b1c20', [-34, -43, -34, 3]); line(g, 3, '#1b1c20', [34, -43, 34, 3]);
  }
  function cajon(g, c) { rect(g, across(g, -16, 16, c), -16, -48, 32, 47); g.strokeStyle = shade(c, 0.45); g.lineWidth = 1; g.strokeRect(-16, -48, 32, 47); oval(g, shade(c, 1.2), 0, -48, 16, 2.4, 0, shade(c, 0.5), 0.5); [[-12, -42], [12, -42], [-12, -6], [12, -6]].forEach(function (p) { oval(g, '#6b7079', p[0], p[1], 0.8, 0.8); }); }
  function congas(g, c) { [[-19, 0], [19, 4]].forEach(function (o) { var x = o[0], y = o[1]; curve(g, [x - 14, -76 + y, x - 21, -50 + y, x - 15, -20 + y, x - 9, -2, x - 3, -1, x + 3, -1, x + 9, -2, x + 15, -20 + y, x + 21, -50 + y, x + 14, -76 + y, x + 5, -76 + y, x - 5, -76 + y, x - 14, -76 + y]); g.fillStyle = across(g, x - 18, x + 18, c); g.fill(); oval(g, '#ece4d0', x, -76 + y, 14.4, 3.4, 0, '#c9ccd3', 1.4); line(g, 1.2, '#c9ccd3', [x - 15.5, -68 + y, x + 15.5, -68 + y]); }); }

  /* ----- stage and outdoor ----- */
  function drape(g, c, it) { var w = it ? it.ww : 160, h = it ? it.hh : 100, n = Math.max(4, Math.round(w / 22)), i; for (i = 0; i < n; i++) rect(g, across(g, -w / 2 + i * w / n, -w / 2 + (i + 1) * w / n, c), -w / 2 + i * w / n, -h, w / n + 0.4, h); rect(g, 'rgba(0,0,0,.35)', -w / 2, -6, w, 6); rect(g, METAL, -w / 2 - 5, -h - 4, w + 10, 4); }
  function riser(g, c, it) { var w = it ? it.ww : 160, h = it ? it.hh : 40, t = Math.min(w * 0.12, 46); poly(g, shade(c, 1.25), [-w / 2 + t, -h - t * 0.5, w / 2 - t, -h - t * 0.5, w / 2, -h, -w / 2, -h], shade(c, 0.5)); rect(g, down(g, -h, 0, shade(c, 0.75), shade(c, 0.4)), -w / 2, -h, w, h); rect(g, '#b8bbc2', -w / 2, -h, w, 1.6); for (var i = 1; i < Math.round(w / 122); i++) line(g, 0.6, shade(c, 0.25), [-w / 2 + i * w / Math.round(w / 122), -h, -w / 2 + i * w / Math.round(w / 122), 0]); }
  function lattice(g, x, y0, y1, w) { line(g, 1.8, '#9a9da5', [x - w / 2, y0, x - w / 2, y1]); line(g, 1.8, '#c9ccd3', [x + w / 2, y0, x + w / 2, y1]); for (var y = y1, k = 0; y > y0; y -= w, k++) line(g, 1, '#8d9099', [x + (k % 2 ? w / 2 : -w / 2), y, x + (k % 2 ? -w / 2 : w / 2), Math.max(y0, y - w)]); }
  function roof(g, c, it) {
    var w = it ? it.ww : 160, h = it ? it.hh : 100, k = Math.max(4, w * 0.035);
    [-1, 1].forEach(function (s) { lattice(g, s * (w / 2 - k), -h * 0.74, 0, k); rect(g, '#6b6e76', s * (w / 2 - k) - k, -2.5, 2 * k, 2.5); });
    poly(g, down(g, -h, -h * 0.72, shade(c, 1.25), shade(c, 0.55)), [-w * 0.53, -h * 0.76, -w * 0.3, -h * 0.94, 0, -h, w * 0.3, -h * 0.94, w * 0.53, -h * 0.76, w * 0.5, -h * 0.72, -w * 0.5, -h * 0.72], shade(c, 0.4)); poly(g, 'rgba(255,255,255,.12)', [0, -h, w * 0.3, -h * 0.94, w * 0.1, -h * 0.74, 0, -h * 0.74]);
    g.save(); g.translate(-w / 2, -h * 0.72); g.rotate(-Math.PI / 2); g.restore(); line(g, 1.8, '#c9ccd3', [-w * 0.47, -h * 0.72, w * 0.47, -h * 0.72]); line(g, 1.8, '#9a9da5', [-w * 0.47, -h * 0.72 + k * 0.8, w * 0.47, -h * 0.72 + k * 0.8]);
    for (var x = -w * 0.47, i = 0; x < w * 0.47 - k; x += k, i++) line(g, 1, '#8d9099', [x, -h * 0.72 + (i % 2 ? k * 0.8 : 0), x + k, -h * 0.72 + (i % 2 ? 0 : k * 0.8)]);
  }
  function tower(g) { lattice(g, 0, -300, -6, 29); poly(g, '#6b6e76', [-45, 0, 45, 0, 40, -6, -40, -6]); rect(g, '#6b6e76', -20, -303, 40, 4); }
  function barricade(g) { [-60, 60].forEach(function (x) { line(g, 3, '#b8bbc2', [x, -108, x, -2]); }); line(g, 3.4, '#c9ccd3', [-60, -110, 60, -110]); rect(g, down(g, -106, -6, '#9ba0aa', '#6b7079'), -58, -106, 116, 96); for (var i = 0; i < 8; i++) line(g, 0.7, 'rgba(0,0,0,.25)', [-50 + i * 14.3, -104, -50 + i * 14.3, -12]); poly(g, '#7c828d', [-64, 0, 64, 0, 60, -8, -60, -8]); }
  function hazer(g) { rect(g, down(g, -32, -3, '#3a3d45', '#1f2126'), -24, -31, 48, 28); line(g, 2, METAL, [-14, -31, -12, -37, 12, -37, 14, -31]); oval(g, '#0d0e10', 14, -17, 6, 6, 0, '#6b7079', 1); oval(g, '#2fbf5b', -16, -24, 1.4, 1.4); for (var i = 0; i < 4; i++) rect(g, '#0d0e10', -18, -18 + i * 3, 16, 1); [[24, -30, 9], [34, -40, 13], [47, -52, 17]].forEach(function (p) { oval(g, 'rgba(220,225,232,.13)', p[0], p[1], p[2], p[2] * 0.7); }); }
  function lectern(g) { oval(g, '#6b7079', 0, -1.5, 22, 4); poly(g, 'rgba(190,215,230,.42)', [-15, -100, 15, -100, 13, -3, -13, -3], 'rgba(230,245,255,.8)'); poly(g, 'rgba(205,228,240,.6)', [-26, -114, 26, -114, 29, -101, -29, -101], 'rgba(240,250,255,.9)'); }
  function chairs(g, c) { [-54, 0, 54].forEach(function (x) { line(g, 2, METAL, [x - 20, -44, x - 21, 0]); line(g, 2, METAL, [x + 20, -44, x + 21, 0]); poly(g, down(g, -88, -48, shade(c, 1.1), shade(c, 0.6)), [x - 22, -88, x + 22, -88, x + 23, -50, x - 23, -50]); poly(g, shade(c, 0.85), [x - 23, -50, x + 23, -50, x + 24, -41, x - 24, -41]); }); }

  /* ----- lights that glow rather than throw a beam ----- */
  function housing(g, x, y, w, h) { rect(g, down(g, y, y + h, '#3a3d45', '#17181c'), x, y, w, h); g.strokeStyle = '#5a5f69'; g.lineWidth = 0.8; g.strokeRect(x, y, w, h); }
  function cell(g, c, v, x, y, w, h) { g.globalAlpha = v; rect(g, c, x, y, w, h); rect(g, shade(c, 1.6), x + w * 0.2, y + h * 0.25, w * 0.6, h * 0.5); g.globalAlpha = 1; }
  function bulb(g, c, v, x, y, k) { g.globalAlpha = v; oval(g, c, x, y, k, k); oval(g, shade(c, 1.75), x, y, k * 0.6, k * 0.6); g.globalAlpha = 1; }
  function bar(g) { housing(g, -50, -11, 100, 10); rect(g, METAL, -36, -15, 4, 5); rect(g, METAL, 32, -15, 4, 5); }
  function barGlow(g, it) { for (var i = 0; i < 12; i++) cell(g, it.c, it.lvl, -48 + i * 8.05, -9.5, 7, 7); }
  function tube(g) { rect(g, DARK, -4, -122, 8, 3); rect(g, DARK, -4, -5, 8, 5); rect(g, '#6b7079', -3, -119, 6, 114); }
  function tubeGlow(g, it) { cell(g, it.c, it.lvl, -3, -119, 6, 114); }
  var B4 = [[-11, -34], [11, -34], [-11, -12], [11, -12]];
  function blinder(g) { housing(g, -23, -46, 46, 45); B4.forEach(function (p) { oval(g, '#6b7079', p[0], p[1], 9.6, 9.6); }); line(g, 2, METAL, [-8, -46, -8, -51, 8, -51, 8, -46]); }
  function blinderGlow(g, it) { B4.forEach(function (p) { bulb(g, it.c, it.lvl, p[0], p[1], 9); }); }
  function strobe(g) { housing(g, -26, -25, 52, 24); rect(g, '#8b919c', -22, -21, 44, 16); line(g, 2, METAL, [-8, -25, -8, -30, 8, -30, 8, -25]); }
  function strobeGlow(g, it) { cell(g, it.c, it.lvl, -22, -21, 44, 16); }
  function swag(it) { var w = it ? it.ww : 160, h = it ? it.hh : 60, n = Math.max(1, Math.round(w / 300)), out = [], i, j, m = Math.max(5, Math.round(w / n / 38)); for (i = 0; i < n; i++) for (j = 0; j <= m; j++) { if (i && !j) continue; var t = j / m; out.push([-w / 2 + (i + t) * w / n, -h + h * 0.85 * 4 * t * (1 - t)]); } return out; }
  function lights(g, c, it) { var p = swag(it), q = []; p.forEach(function (a) { q.push(a[0], a[1]); }); line(g, 1.3, '#33363d', q); p.forEach(function (a) { rect(g, '#33363d', a[0] - 1.4, a[1], 2.8, 4); oval(g, '#8b919c', a[0], a[1] + 7, 3.6, 4.4); }); }
  function lightsGlow(g, it) { swag(it).forEach(function (a) { bulb(g, it.c, it.lvl, a[0], a[1] + 7, 4); }); }
  function mid(w, h) { return function () { return [[0, -h / 2, w]]; }; }

  /* ----- turning: x is right, y up, z toward the crowd, all in cm. The camera is far off and a little above,
     so any flat face can be drawn with one transform and the front drawings above are reused as they are. ----- */
  function turned(g, yaw, e) {
    var c = Math.cos(yaw), s = Math.sin(yaw), v = { c: c, s: s, e: e, g: g };
    v.p = function (x, y, z) { return [x * c + z * s, -y + (z * c - x * s) * e]; };
    v.near = function (x, z) { return z * c - x * s; };           // bigger is closer to the crowd
    v.on = function (a, b, cc, d, x, y, fn) { g.save(); g.transform(a, b, cc, d, x, y); fn(); g.restore(); };
    v.front = function (z, fn) { v.on(c, -s * e, 0, 1, z * s, z * c * e, fn); };
    v.side = function (x, fn) { v.on(s, c * e, 0, 1, x * c, -x * s * e, fn); };
    v.top = function (y, fn) { v.on(c, -s * e, s, c * e, 0, -y, fn); };
    v.poly = function (col, pts, st) { var f = []; pts.forEach(function (q) { var o = v.p(q[0], q[1], q[2]); f.push(o[0], o[1]); }); poly(g, col, f, st); };
    v.line = function (w, col, pts) { var f = []; pts.forEach(function (q) { var o = v.p(q[0], q[1], q[2]); f.push(o[0], o[1]); }); line(g, w, col, f); };
    v.at = function (x, y, z, fn) { var o = v.p(x, y, z); g.save(); g.translate(o[0], o[1]); fn(); g.restore(); };
    // a box; art draws its front with the same coordinates as the flat drawing
    v.box = function (w, d, y0, y1, col, art, back) {
      var h = w / 2, k = d / 2, sx = s > 0 ? -h : h, edge = shade(col, 0.45);
      if (Math.abs(s) > 0.01) v.poly(shade(col, 0.72), [[sx, y0, -k], [sx, y0, k], [sx, y1, k], [sx, y1, -k]], edge);
      if (c > 0.01) v.front(k, function () { if (art) art(); else rect(g, col, -h, -y1, w, y1 - y0); });
      if (c < -0.01) v.front(-k, function () { rect(g, shade(col, 0.85), -h, -y1, w, y1 - y0); if (back) back(); });
      v.poly(shade(col, 1.18), [[-h, y1, -k], [h, y1, -k], [h, y1, k], [-h, y1, k]], edge);
    };
    return v;
  }
  function inOrder(v, list) { list.sort(function (a, b) { return v.near(a[0], a[1]) - v.near(b[0], b[1]); }).forEach(function (a) { a[2](); }); }

  function backOf(g, path, c, neckTop, bodyTop, w, head) {
    rect(g, across(g, -w / 2, w / 2, '#a8763f'), -w / 2, neckTop, w, bodyTop - neckTop + 6); poly(g, shade(head, 0.9), [-w / 2, neckTop, -w * 0.72, neckTop - 4, -w * 0.62, neckTop - 14, w * 0.62, neckTop - 14, w * 0.72, neckTop - 4, w / 2, neckTop]);
    curve(g, path); g.fillStyle = across(g, -20, 20, c); g.fill(); g.strokeStyle = shade(c, 0.35); g.lineWidth = 1.4; g.stroke();
  }
  function guitar3(art, path, thick, neckTop, bodyTop, w, head) {
    return function (g, c, it, v) {
      var i, n = 7, sg = v.c >= 0 ? 1 : -1, wide = Math.max(Math.abs(v.c), 0.02) * sg;
      if (Math.abs(v.s) > 0.05) {
        v.side(0, function () { rect(g, shade(c, 0.5), -thick / 2, bodyTop, thick, -bodyTop); rect(g, '#6b4526', -1.4, neckTop - 13, 2.8, bodyTop - neckTop + 15); });
        for (i = 0; i < n; i++) v.front((i / (n - 1) - 0.5) * thick * sg, function () { curve(g, path); g.fillStyle = shade(c, 0.5); g.fill(); });
      }
      if (Math.abs(v.c) > 0.04) v.front(thick / 2 * sg, function () { if (v.c > 0) art(g, c); else backOf(g, path, c, neckTop, bodyTop, w, head); });
    };
  }
  function keys3(g, c, it, v) {
    var W2 = 66, y0 = 82, y1 = 92, far = v.c > 0 ? -1 : 1;
    [far, -far].forEach(function (k) { var z = 12 * k; v.line(3.2, METAL, [[-40, y0, z], [38, 2, z]]); v.line(3.2, METAL, [[40, y0, z], [-38, 2, z]]); });
    v.line(3.2, METAL, [[-38, 1.5, -18], [-38, 1.5, 18]]); v.line(3.2, METAL, [[38, 1.5, -18], [38, 1.5, 18]]); v.line(2.4, METAL, [[-40, y0, -12], [-40, y0, 12]]); v.line(2.4, METAL, [[40, y0, -12], [40, y0, 12]]);
    v.box(W2 * 2, 34, y0, y1, '#33363d');
    v.top(y1, function () {
      rect(g, '#24262c', -65, -16, 130, 32); rect(g, '#f3f1ea', -61, 0, 122, 15); var i;
      for (i = 1; i < 36; i++) line(g, 0.3, '#777', [-61 + i * 122 / 36, 0, -61 + i * 122 / 36, 15]);
      for (i = 1; i < 36; i++) if ([0, 3].indexOf(i % 7) < 0) rect(g, '#131417', -61 + i * 122 / 36 - 1, 0, 2, 9);
      rect(g, '#7fc4d8', -2, -12, 22, 7); for (i = 0; i < 6; i++) oval(g, '#8b919c', -46 + i * 7, -8, 1.8, 1.8); for (i = 0; i < 8; i++) rect(g, i % 3 ? '#5a5f69' : '#e5483f', 28 + i * 4, -10, 2.6, 4);
    });
  }
  function piano3(g, c, it, v) {
    var plan = [[-75, 62], [-75, -112], [-60, -122], [-36, -122], [-14, -108], [2, -78], [20, -48], [48, -28], [70, -8], [75, 16], [75, 62]], n = plan.length, col = '#2b2d33', i, sides = [];
    function legs() { [[-62, 44], [62, 44], [-42, -100]].map(function (a) { return [a[0], a[1], function () { v.line(6, '#1b1c20', [[a[0], 62, a[1]], [a[0], 4, a[1]]]); v.line(3, '#c9a03c', [[a[0], 4, a[1]], [a[0], 1, a[1]]]); }]; }).forEach(function (l) { sides.push(l); }); }
    var bench = function () { v.on(1, 0, 0, 1, v.p(0, 0, 112)[0], v.p(0, 0, 112)[1], function () { [[-32, -13], [32, -13], [-32, 13], [32, 13]].forEach(function (a) { v.line(3, '#1b1c20', [[a[0], 44, a[1]], [a[0], 0, a[1]]]); }); v.box(74, 34, 43, 50, '#2b2d33'); }); };
    legs(); inOrder(v, sides); if (v.near(0, 112) < 0) bench();
    // rim: only the faces turned toward us, farthest first
    var rim = []; for (i = 0; i < n; i++) { var a = plan[i], b = plan[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], ln = Math.hypot(dx, dz), nx = -dz / ln, nz = dx / ln; if (nx * (a[0] + b[0]) / 2 + nz * ((a[1] + b[1]) / 2 + 25) < 0) { nx = -nx; nz = -nz; } if (v.near(nx, nz) > 0) rim.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a, b, v.near(nx, nz)]); }
    var lid = function () {
      var t = 0.66, L = function (q) { var u = q[0] + 75; return [-75 + u * Math.cos(t), 97 + u * Math.sin(t), q[1]]; }, pts = plan.filter(function (q) { return q[1] < 30; }).concat([[75, 28], [-75, 28]]).map(L);
      v.poly(v.s > -0.1 ? '#3a3d45' : '#1f2126', pts, '#8b919c'); v.line(1.6, '#c9a03c', [[58, 97, -14], L([58, -14])]);
    };
    rim.sort(function (p, q) { return v.near(p[0], p[1]) - v.near(q[0], q[1]); }).forEach(function (f) { v.poly(shade(col, 0.6 + f[4] * 0.75), [[f[2][0], 62, f[2][1]], [f[3][0], 62, f[3][1]], [f[3][0], 97, f[3][1]], [f[2][0], 97, f[2][1]]]); });
    v.poly('#17181c', plan.map(function (q) { return [q[0], 97, q[1]]; }), '#6b7079');
    v.poly('#b08a3c', plan.slice(1, 9).map(function (q) { return [q[0] * 0.88 - 3, 97, q[1] * 0.9 + 2]; }).concat([[62, 97, 14], [-68, 97, 14]]));
    for (i = 0; i < 9; i++) v.line(0.35, '#e9dcb0', [[-60 + i * 12, 97, 12], [-60 + i * 4, 97, -92 + i * 8]]);
    v.poly('#f3f1ea', [[-62, 97.5, 44], [62, 97.5, 44], [62, 97.5, 60], [-62, 97.5, 60]]); for (i = 1; i < 40; i++) { v.line(0.25, '#777', [[-62 + i * 3.1, 97.5, 44], [-62 + i * 3.1, 97.5, 60]]); if ([0, 3].indexOf(i % 7) < 0) v.poly('#131417', [[-62.8 + i * 3.1, 98, 44], [-61.2 + i * 3.1, 98, 44], [-61.2 + i * 3.1, 98, 53], [-62.8 + i * 3.1, 98, 53]]); }
    v.poly('#2b2d33', [[-50, 98, 22], [50, 98, 22], [46, 122, 14], [-46, 122, 14]], '#5a5f69'); lid(); if (v.near(0, 112) >= 0) bench();
  }
  function drums3(g, c, it, v) {
    function post(x, z, y, sp) { v.line(1.6, METAL, [[x, y, z], [x, 24, z]]); [[1, 0], [-0.5, 0.87], [-0.5, -0.87]].forEach(function (a) { v.line(1.6, METAL, [[x, 24, z], [x + a[0] * sp, 0, z + a[1] * sp]]); }); }
    function drum(x, z, yt, w, h, col) { return [x, z, function () { v.at(x, yt, z, function () { tom(g, 0, 0, w, h, col); }); }]; }
    function cym(x, z, y, rr, a) { return [x, z + 1, function () { post(x, z, y, 20); v.at(x, y, z, function () { cymbal(g, 0, 0, rr, a * v.c); }); }]; }
    function kick() {
      var i, near = v.c >= 0 ? 1 : -1, n = 14;
      v.line(2, METAL, [[-24, 14, 16], [-32, 0, 26]]); v.line(2, METAL, [[24, 14, 16], [32, 0, 26]]);
      if (Math.abs(v.s) > 0.05) v.side(0, function () { rect(g, down(g, -56, 0, shade(c, 1.15), shade(c, 0.5)), -22, -55.5, 44, 55); rect(g, '#c9ccd3', -22, -55.5, 2, 55); rect(g, '#c9ccd3', 20, -55.5, 2, 55); });
      for (i = 0; i <= n; i++) v.front((i / n - 0.5) * 44 * near, function () { oval(g, i === 0 || i === n ? shade(c, 0.6) : shade(c, 0.62 + 0.4 * i / n), 0, -28, 28.5, 27.5, 0, i === n || i === 0 ? '#c9ccd3' : null, 1); });
      if (Math.abs(v.s) > 0.3) for (i = 0; i < 6; i++) { var a = i * Math.PI / 3 + 0.3; v.line(0.9, '#c9ccd3', [[Math.cos(a) * 28, 28 + Math.sin(a) * 27, -20], [Math.cos(a) * 28, 28 + Math.sin(a) * 27, 20]]); }
      v.front(22 * near, function () { oval(g, c, 0, -28, 28.5, 27.5, 0, '#c9ccd3', 1.2); oval(g, '#e6e3da', 0, -28, 25, 24.5, 0, '#c9ccd3', 1.4); if (near > 0) oval(g, '#17181b', 11, -20, 5, 5, 0, '#c9ccd3', 0.6); });
      v.line(2, METAL, [[-3, 54, 0], [-13, 66, 0]]); v.line(2, METAL, [[3, 54, 0], [13, 66, 0]]);
    }
    inOrder(v, [cym(-50, -14, 115, 23, 0.14), cym(56, -16, 107, 26, -0.18), [-74, -34, function () { post(-74, -34, 86, 15); v.at(-74, 82, -34, function () { cymbal(g, 0, 0, 18, 0); cymbal(g, 0, -4, 18, 0); }); }],
      [-48, -38, function () { post(-48, -38, 46, 14); v.at(-48, 58, -38, function () { tom(g, 0, 0, 34, 14, '#c3c7ce'); }); }],
      [52, -40, function () { [[36, -32], [68, -32], [52, -58]].forEach(function (a) { v.line(1.6, METAL, [[a[0], 46, a[1]], [a[0], 0, a[1]]]); }); v.at(52, 56, -40, function () { tom(g, 0, 0, 38, 38, c); }); }],
      drum(-18, 1, 84, 29, 21, c), drum(17, 1, 86, 32, 23, c), [0, 0, kick],
      [0, -78, function () { post(0, -78, 44, 20); v.at(0, 48, -78, function () { rect(g, '#1b1c20', -16, -3, 32, 6); oval(g, '#2b2d33', 0, -3, 16, 4.5); }); }]]);
  }
  function boxy(w, d, y0, y1, col, art, back, rig) { return function (g, c, it, v) { if (rig) rig(g); v.box(w, d, y0, y1, col === 1 ? c : col, function () { art(g, c, it); }, back && function () { back(g); }); }; }
  function vents(x, y, w, n) { return function (g) { for (var i = 0; i < n; i++) rect(g, '#0d0e10', x, y + i * 5, w, 2); }; }
  function wedge3(g, c, it, v) {
    var h = 32, F = 24, B = -20, sx = v.s > 0 ? -1 : 1; if (Math.abs(v.s) > 0.01) v.poly('#26282d', [[33 * sx, 0, F], [33 * sx, 0, B], [30 * sx, h, B + 4], [31 * sx, 8, F]], '#5a5f69');
    if (v.c > 0) { v.poly('#1f2126', [[-33, 0, F], [33, 0, F], [31, 8, F], [-31, 8, F]], '#5a5f69'); }
    else v.poly('#1b1c20', [[-33, 0, B], [33, 0, B], [30, h, B + 4], [-30, h, B + 4]], '#5a5f69');
    if (v.near(0, 1) * v.e + 0.55 > 0.4 || v.c > -0.3) v.poly('#4b4f58', [[-31, 8, F], [31, 8, F], [30, h, B + 4], [-30, h, B + 4]], '#5a5f69');
    if (v.c > 0.15) v.front(4, function () { oval(g, 'rgba(0,0,0,.28)', -10, -19, 11, 7); oval(g, 'rgba(0,0,0,.28)', 16, -19, 6, 4); });
  }
  function pa3(g, c, it, v) { tripod(g, 38, 58); line(g, 3.6, METAL, [0, -50, 0, -122]); v.box(38, 36, 121, 192, '#1f2126', function () { grille(g, -16.5, -189, 33, 65); g.strokeStyle = '#5a5f69'; g.lineWidth = 0.7; g.strokeRect(-19, -192, 38, 71); oval(g, 'rgba(0,0,0,.32)', 0, -142, 14, 14); poly(g, 'rgba(0,0,0,.35)', [-13, -184, 13, -184, 7, -165, -7, -165]); }, function () { rect(g, '#6b7079', -9, -150, 18, 20); }); }
  function boom3(g, c, it, v) { tripod(g, 28, 22); line(g, 2.4, METAL, [0, -16, 0, -118]); v.line(1.8, '#b4b9c2', [[-24, 103, 0], [34, 140, 0]]); v.at(-24, 103, 0, function () { rect(g, DARK, -4, -2.5, 8, 5); }); oval(g, DARK, 0, -118, 3.2, 3.2); v.at(38, 142, 0, function () { mic(g, 0, 0, 0.95 * v.c); }); }
  function stand3(g, c, it, v) { tripod(g, 20, 22); line(g, 2.4, METAL, [0, -14, 0, -78]); g.save(); g.scale(Math.max(0.2, Math.abs(v.c)), 1); line(g, 2, METAL, [-6, -88, -5, -80, 5, -80, 6, -88]); cradle(g); g.restore(); }
  function music3(g, c, it, v) {
    tripod(g, 24, 16); line(g, 2.4, METAL, [0, -10, 0, -108]);
    var desk = [[-26, 136, -8], [26, 136, -8], [27, 103, 6], [-27, 103, 6]]; v.poly(v.c > 0 ? '#4b4f58' : '#33363d', desk, '#8b919c');
    if (v.c > 0.05) v.on(v.c, -v.s * v.e, 0, 1, 0, 0, function () { [-20, 1].forEach(function (x) { rect(g, '#f1efe8', x, -133, 19, 28); for (var y = -129; y < -107; y += 3.4) rect(g, '#a5a49e', x + 2, y, 15, 0.7); }); });
  }
  function congas3(g, c, it, v) {
    function one(x) { return [x, 0, function () { v.at(x, 0, 0, function () { curve(g, [-14, -76, -21, -50, -15, -20, -9, -2, -3, -1, 3, -1, 9, -2, 15, -20, 21, -50, 14, -76, 5, -76, -5, -76, -14, -76]); g.fillStyle = across(g, -18, 18, c); g.fill(); oval(g, '#ece4d0', 0, -76, 14.4, 3.4, 0, '#c9ccd3', 1.4); line(g, 1.2, '#c9ccd3', [-15.5, -68, 15.5, -68]); }); }]; }
    inOrder(v, [one(-19), one(19)]);
  }
  function chairs3(g, c, it, v) {
    inOrder(v, [-54, 0, 54].map(function (x) { return [x, 0, function () {
      v.on(1, 0, 0, 1, v.p(x, 0, 0)[0], v.p(x, 0, 0)[1], function () {
        var back = function () { v.poly(v.c > 0 ? shade(c, 1.05) : shade(c, 0.7), [[-22, 50, -20], [22, 50, -20], [22, 88, -25], [-22, 88, -25]], shade(c, 0.45)); };
        [[-21, -20], [21, -20], [-21, 20], [21, 20]].forEach(function (a) { v.line(2, METAL, [[a[0], 44, a[1]], [a[0], 0, a[1]]]); });
        if (v.c > 0) back(); v.box(46, 44, 42, 50, c); if (v.c <= 0) back();
      }); }]; }));
  }
  function desk3(g, c, it, v) {
    [[-60, -26], [60, -26], [-60, 26], [60, 26]].forEach(function (a) { v.line(3.4, DARK, [[a[0], 78, a[1]], [a[0], 0, a[1]]]); }); v.box(140, 66, 77, 82, '#33363d');
    v.poly('#24262c', [[-62, 83, 28], [62, 83, 28], [58, 104, -22], [-58, 104, -22]], '#5a5f69'); if (v.c < 0) v.poly('#1b1c20', [[-58, 82, -22], [58, 82, -22], [58, 104, -22], [-58, 104, -22]], '#5a5f69');
    for (var i = 0; i < 20; i++) { var x = -54 + i * 5.7; if (v.c > -0.2) { v.line(0.6, '#0d0e10', [[x, 85, 24], [x, 93, 4]]); v.at(x, 87 + i * 7 % 5, 18 - (i * 7 % 5) * 2, function () { rect(g, '#d3d6dc', -1.2, -0.7, 2.4, 1.5); }); v.at(x, 98, -8, function () { oval(g, ['#f0a020', '#3d9bff', '#2fbf5b'][i % 3], 0, 0, 1, 0.8); }); } }
    v.poly('#17181c', [[-30, 104, -22], [30, 104, -22], [28, 122, -28], [-28, 122, -28]], '#5a5f69');
  }
  /* ----- people: joints in 3D, so arms, guitars and mics turn with the body ----- */
  function human(w) {
    var B0 = w ? { knee: 45, hip: 85, waist: 101, sh: 133, neck: 139, head: 151, hw: 15.5, ww: 11, pw: 15, r: 7.4 } : { knee: 48, hip: 90, waist: 106, sh: 143, neck: 150, head: 162, hw: 20.5, ww: 15.5, pw: 15, r: 8.2 };
    return function (g, c, it, v) {
      var skin = it.skin || '#c99a78', hair = it.hair || (w ? '#4a2f1f' : '#2f241d'), low = it.c2 || '#2f3542', dress = w && it.wear === 'dress', jacket = it.wear === 'jacket', pose = it.pose || 'stand', L = [], drop = pose === 'drums' ? B0.hip - 52 : 0, B = drop ? Object.assign({}, B0, { hip: 52, waist: B0.waist - drop, sh: B0.sh - drop, neck: B0.neck - drop, head: B0.head - drop }) : B0, S = B.sh - 4, arm = w ? 6 : 7.4;
      function wide(a, d) { return Math.hypot(a * v.c, d * v.s); }
      function limb(w1, col, pts) { v.line(w1, col, pts); }
      [-1, 1].forEach(function (s) {
        if (drop) { L.push([s * 9, 20, function () { limb(w ? 9.5 : 11.5, low, [[s * 8, 50, 0], [s * 14, 49, 36], [s * 15, 8, 40]]); limb(5.5, '#1c1d21', [[s * 15, 3, 38], [s * 16, 2.4, 50]]); }]); return; }
        L.push([s * 6, 0, function () { limb(dress ? 6.5 : w ? 9.5 : 11.5, dress ? skin : low, [[s * 7, B.hip, 0], [s * 7.6, B.knee, 1], [s * 8.4, 8, -1]]); limb(5.5, '#1c1d21', [[s * 8.4, 3, -3], [s * 9.4, 2.4, 9]]); }]);
      });
      var hold = { stand: [[25, S - 27, 0], [23, S - 52, 5], [25, S - 27, 0], [23, S - 52, 5]], sing: [[-25, S - 24, 6], [-22, S - 46, 14], [23, S - 24, 12], [5, B.head - 9, 17]], raise: [[-31, S + 6, 2], [-26, S + 36, 4], [31, S + 6, 2], [26, S + 36, 4]],
        acoustic: [[-27, S - 23, 5], [-8, B.waist - 2, 20], [29, S - 24, 8], [40, S - 14, 17]], electric: [[-27, S - 23, 5], [-8, B.waist - 4, 17], [29, S - 24, 8], [40, S - 15, 15]], bass: [[-27, S - 23, 5], [-8, B.waist - 4, 17], [30, S - 25, 8], [46, S - 12, 15]], drums: [[-29, S - 22, 10], [-20, S - 24, 34], [29, S - 22, 10], [20, S - 18, 34]], keys: [[-22, S - 25, 8], [-17, 97, 33], [22, S - 25, 8], [17, 97, 33]] }[pose];
      if (pose === 'stand') hold = [[-25, S - 27, 0], [-23, S - 52, 5], hold[2], hold[3]];
      [[-1, hold[0], hold[1]], [1, hold[2], hold[3]]].forEach(function (a) {
        var sh = [a[0] * (B.hw - 2.5), S, 0], half = [(sh[0] + a[1][0]) / 2, (sh[1] + a[1][1]) / 2, (sh[2] + a[1][2]) / 2], sleeve = jacket || pose === 'keys' && !w;
        L.push([(a[1][0] + a[2][0]) / 2, Math.max(a[1][2], a[2][2]) + 1, function () { limb(arm - 1, sleeve ? shade(c, 0.85) : skin, [sh, a[1], a[2]]); limb(arm + 1.6, shade(c, 0.85), sleeve ? [sh, a[1]] : [sh, half]); v.at(a[2][0], a[2][1], a[2][2], function () { oval(g, skin, 0, 0, 3.5, 4.2); }); }]);
      });
      L.push([0, 0, function () {
        var a = wide(B.hw, 10), b = wide(B.ww, 8.5), p = wide(B.pw, 9.5), hem = dress && !drop ? B.knee + 4 : B.hip - 4, f = dress ? wide(B.pw + 9, 17) : p, n = wide(4.6, 4.6);
        rect(g, shade(skin, 0.86), -n, -B.neck - 6, 2 * n, 11);
        curve(g, [-n - 1, -B.neck, -a * 0.6, -B.neck + 1, -a, -B.sh - 1, -a, -B.sh + 5, -a * 0.98, -B.sh + 18, -b, -B.waist - 8, -b, -B.waist, -b, -B.waist + 6, -p, -B.hip - 6, -f, -hem, -f * 0.4, -hem + 2, f * 0.4, -hem + 2, f, -hem, p, -B.hip - 6, b, -B.waist + 6, b, -B.waist, b, -B.waist - 8, a * 0.98, -B.sh + 18, a, -B.sh + 5, a, -B.sh - 1, a * 0.6, -B.neck + 1, n + 1, -B.neck, n * 0.5, -B.neck + 4, -n * 0.5, -B.neck + 4, -n - 1, -B.neck]);
        g.fillStyle = across(g, -a, a, c); g.fill();
        if (jacket && v.c > 0.15) { v.front(7, function () { poly(g, '#e9e6de', [-4.5, -B.neck + 2, 4.5, -B.neck + 2, 2.6, -B.waist - 2, -2.6, -B.waist - 2]); }); }
        if (!dress) { g.strokeStyle = shade(c, 0.5); g.lineWidth = 0.8; g.beginPath(); g.moveTo(-p, -hem + 0.5); g.lineTo(p, -hem + 0.5); g.stroke(); }
      }]);
      L.push([0, 0.5, function () {
        v.at(0, B.head, 1.5, function () {
          var rx = wide(B.r, B.r * 1.12), ry = B.r * 1.3, long = w;
          if (long && v.c > -0.2) { curve(g, [-rx - 2.4, -2, -rx - 4, 10, -rx - 2.5, 20, -rx + 2, 21, 0, 23, 0, 23, rx - 2, 21, rx + 2.5, 20, rx + 4, 10, rx + 2.4, -2, rx + 2, -14, -rx - 2, -14, -rx - 2.4, -2]); g.fillStyle = shade(hair, 0.8); g.fill(); rect(g, shade(skin, 0.86), -4.2, 6, 8.4, 9); }
          oval(g, skin, 0, 0, rx, ry);
          g.beginPath(); g.ellipse(-v.s * 1.8, -ry * 0.28, rx + 1.1, ry * 0.86, 0, Math.PI * 0.97, Math.PI * 2.03); if (v.c > -0.3) g.quadraticCurveTo(v.s * 4 + 2, -ry * 0.62, v.s * 5, -ry * 0.55), g.quadraticCurveTo(-3, -ry * 0.72, -rx - 1, -ry * 0.2); g.closePath(); g.fillStyle = hair; g.fill();
          if (v.c < 0.35) { oval(g, hair, -v.s * 3, -ry * 0.12, rx * (v.c < -0.3 ? 1.06 : 0.72), ry * 0.92); if (long) { curve(g, [-rx - 1.6 - v.s * 2, -2, -rx - 3, 12, -rx - 1, 22, 0, 23, rx + 1, 22, rx + 3 - v.s * 4, 12, rx + 1.4 - v.s * 4, -2, 0, -8, 0, -8, -rx - 1.6 - v.s * 2, -2]); g.fillStyle = shade(hair, 0.92); g.fill(); } }
          if (v.c > 0.2) { var e = B.r * 0.4; [-e, e].forEach(function (x) { oval(g, '#2b2320', x * v.c + v.s * B.r * 0.85, -0.6, 0.75 * v.c + 0.15, 0.95); }); line(g, 0.6, shade(skin, 0.6), [v.s * B.r * 0.85 - 2 * v.c, 4.6, v.s * B.r * 0.85 + 2 * v.c, 4.6]); }
        });
      }]);
      if (drop) { v.at(0, 0, 0, function () { rect(g, '#2a2c31', -2, -44, 4, 44); oval(g, '#17181b', 0, -46, 16, 5); }); [-1, 1].forEach(function (s) { L.push([s * 14, 40, function () { v.line(1.5, '#d8b98a', [[s * 20, S - 21, 32], [s * 7, S - 23, 66]]); }]); }); }
      if (pose === 'sing') L.push([5, 19, function () { var q = v.p(5, B.head - 9, 17), t = v.p(1.5, B.head - 4, 11.5); mic(g, q[0], q[1], Math.atan2(t[0] - q[0], -(t[1] - q[1]))); }]);
      if (pose === 'acoustic' || pose === 'electric' || pose === 'bass') L.push([0, 14, function () {
        v.line(1.8, '#1c1d21', [[-15, B.waist - 2, 8], [-B.hw + 5, S - 4, 9], [-6, S + 5, 3]]); v.line(1.8, '#1c1d21', [[-B.hw + 6, S - 2, 9], [16, B.waist + 6, 11]]);
        v.front(pose === 'acoustic' ? 14 : 12, function () { g.translate(-24, -B.waist + 12); g.rotate(1.2); g.scale(0.96, 0.96); if (v.c < 0) { g.globalAlpha = 0; } pose === 'acoustic' ? acoustic(g, it.c3 || '#c98a4b') : pose === 'bass' ? bass(g, it.c3 || '#2456a6') : electric(g, it.c3 || '#b3202a'); });
      }]);
      var legs = L.splice(0, 2); L.sort(function (p, q) { return v.near(p[0], p[1]) - v.near(q[0], q[1]); }); if (v.near(legs[0][0], 0) > v.near(legs[1][0], 0)) legs.reverse(); L = legs.concat(L); L.forEach(function (q) { q[2](); });
    };
  }

  // one person in a chair, seen from behind. 0,0 is the middle of the top of the chair back.
  function dice(n) { var a = (n + 1) * 2654435761 >>> 0; return function () { a = a + 0x6D2B79F5 >>> 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  var TOPS = ['#3b4252', '#5b2f36', '#2f4a45', '#6a6459', '#27344f', '#7a7f88', '#46324f', '#8a7552', '#22252c', '#a59f92', '#36506b', '#6d3b2a'], HAIRS = ['#17130f', '#2f241d', '#4a2f1f', '#6b4a2f', '#8f6e44', '#8d8d90', '#c4c0b8'], SKINS = ['#e6b795', '#c99a78', '#a87650', '#7a4d33', '#5c3826'];
  function seated(g, h) {
    var top = TOPS[Math.floor(h() * TOPS.length)], hair = HAIRS[Math.floor(h() * HAIRS.length)], skin = SKINS[Math.floor(h() * SKINS.length)], lady = h() < 0.5, x = (h() - 0.5) * 7, up = (h() - 0.5) * 8, sw = lady ? 17.5 : 21, tilt = (h() - 0.5) * 5;
    g.translate(x, 0);
    curve(g, [-sw, 2, -sw, -6, -sw, -12 - up, -sw + 5, -17 - up, -9, -20 - up, -5, -21 - up, -5, -21 - up, 5, -21 - up, 9, -20 - up, sw - 5, -17 - up, sw, -12 - up, sw, -6, sw, 2]); g.closePath(); g.fillStyle = across(g, -sw, sw, top); g.fill();
    rect(g, shade(skin, 0.8), -4.6, -26 - up, 9.2, 8); oval(g, skin, tilt, -34 - up, 8, 10);
    if (lady) { curve(g, [-8.6 + tilt, -36 - up, -10, -26 - up, -10.5, -18 - up, -7, -14 - up, 0, -12.5 - up, 0, -12.5 - up, 7, -14 - up, 10.5, -18 - up, 10, -26 - up, 8.6 + tilt, -36 - up, 0, -44 - up, 0, -44 - up, -8.6 + tilt, -36 - up]); g.fillStyle = hair; g.fill(); }
    oval(g, hair, tilt, -36.5 - up, 8.7, lady ? 9.6 : 8.6);
  }

  // a cross outlined in LED strip
  function ledCross(it) { var w = (it ? it.ww : 100) / 2, h = it ? it.hh : 150, a = Math.min(w * 0.3, h * 0.12), y = -h * 0.72; return [-a, 0, -a, y + a, -w, y + a, -w, y - a, -a, y - a, -a, -h, a, -h, a, y - a, w, y - a, w, y + a, a, y + a, a, 0, -a, 0]; }
  function xcross(g, c, it) { line(g, 4.6, '#1f2126', ledCross(it)); line(g, 2.4, '#8b919c', ledCross(it)); }
  function xcrossGlow(g, it) { g.globalAlpha = it.lvl; line(g, 3.2, it.c, ledCross(it)); line(g, 1.2, shade(it.c, 1.75), ledCross(it)); g.globalAlpha = 1; }

  function hung(top, bottom) { return function (g) { line(g, 2.6, METAL, [0, -top, 0, -bottom]); }; }
  function pulpit3(g, c, it, v) {
    var dk = shade3(c, 0.75); v.box(62, 52, 0, 5, dk); v.box(52, 42, 5, 104, c, function () { rect(g, across(g, -26, 26, c), -26, -104, 52, 99); g.strokeStyle = shade(c, 0.5); g.lineWidth = 1; g.strokeRect(-18, -94, 36, 78); });
    v.box(64, 54, 104, 107, dk); if (v.c > 0) v.poly(shade(c, 0.95), [[-30, 107, 25], [30, 107, 25], [30, 118, 21], [-30, 118, 21]], shade(c, 0.45));
    [-30, 30].forEach(function (x) { if (v.near(x, 0) > 0) v.poly(shade(c, 0.7), [[x, 107, 25], [x, 118, 21], [x, 107, -26]], shade(c, 0.45)); }); v.poly(shade(c, 1.15), [[-30, 118, 21], [30, 118, 21], [30, 107, -26], [-30, 107, -26]], shade(c, 0.45)); if (v.c > 0) v.poly(shade(c, 0.95), [[-30, 107, 25], [30, 107, 25], [30, 118, 21], [-30, 118, 21]], shade(c, 0.45));
  }
  function person3(g, c, it, v) { g.save(); g.scale((0.66 + 0.34 * Math.abs(v.c)) * (v.c < 0 ? -1 : 1), 1); person(g, c); if (v.c < -0.3) oval(g, '#33261d', 0, -162, 8.8, 10.4); g.restore(); }
  function cross3(g, c, it, v) { v.box(68, 44, 0, 5, shade3(c, 0.55)); v.box(16, 14, 5, 220, c, function () { rect(g, across(g, -8, 8, c), -8, -220, 16, 215); }); v.box(110, 14, 154, 170, c, function () { rect(g, down(g, -170, -154, shade(c, 1.18), shade(c, 0.7)), -55, -170, 110, 16); }); }
  function shade3(h, f) { var n = parseInt(h.slice(1), 16); return '#' + [n >> 16, n >> 8 & 255, n & 255].map(function (q) { return ('0' + Math.round(q * f).toString(16)).slice(-2); }).join(''); }
  // Flat things on a face: screens, curtains, barriers. Seen from behind they are plain.
  function flat3(art, thick, col) {
    return function (g, c, it, v) {
      var w = it.ww || 124, h = it.hh || 100, up = it.t === 'tv' ? 90 : 0, sg = v.c >= 0 ? 1 : -1, sx = v.s > 0 ? -w / 2 : w / 2;
      if (it.t === 'barricade') { w = 124; h = 110; }
      if (it.t === 'tv') { v.line(4, DARK, [[0, 96, 0], [0, 4, 0]]); [-22, 22].forEach(function (x) { v.line(3.4, DARK, [[x, 3, -28], [x, 3, 28]]); }); v.line(3.4, DARK, [[-22, 3, 0], [22, 3, 0]]); }
      if (Math.abs(v.s) > 0.02 && thick) v.poly(shade(it.t === 'drape' ? c : col, 0.7), [[sx, up, -thick / 2], [sx, up, thick / 2], [sx, up + h, thick / 2], [sx, up + h, -thick / 2]]);
      v.front(thick / 2 * sg, function () { art(g, c, it); if (sg < 0 && it.t !== 'drape' && it.t !== 'barricade') rect(g, col, -w / 2 - 3, -h - up - 3, w + 6, h + 6); });
    };
  }

  // name, plural, width and height in cm, drawing, starting finish (only where the finish can change)
  window.StageGear = {
    kinds: {
      wall: { tray: 'av', n: 'Video wall', p: 'video walls', w: 160, h: 90, d: wall, c: '#3d9bff', f: 1, r: [480, 270], v: 1, l: 1, z: -1, show: 'rays' },
      mic: { tray: 'band', n: 'Mic stand', p: 'mic stands', w: 28, h: 162, d: micStand },
      boom: { tray: 'band', n: 'Boom mic', p: 'boom mics', w: 66, x: 8, h: 152, d: boom },
      acoustic: { tray: 'band', n: 'Acoustic guitar', p: 'acoustic guitars', w: 42, h: 104, d: acoustic, c: '#c98a4b', g: 1 },
      electric: { tray: 'band', n: 'Electric guitar', p: 'electric guitars', w: 38, h: 102, d: electric, c: '#b3202a', g: 1 },
      bass: { tray: 'band', n: 'Bass guitar', p: 'bass guitars', w: 40, h: 120, d: bass, c: '#2456a6', g: 1 },
      gstand: { tray: 'band', n: 'Guitar stand', p: 'guitar stands', w: 44, h: 90, d: guitarStand },
      drums: { tray: 'band', n: 'Drum kit', p: 'drum kits', w: 184, x: -4, h: 124, d: drums, c: '#b3202a' },
      keys: { tray: 'band', n: 'Keyboard', p: 'keyboards', w: 134, h: 102, d: keys },
      amp: { tray: 'band', n: 'Guitar amp', p: 'guitar amps', w: 62, h: 57, d: amp },
      wedge: { tray: 'av', n: 'Floor monitor', p: 'floor monitors', w: 68, h: 32, d: wedge },
      music: { tray: 'band', n: 'Music stand', p: 'music stands', w: 58, h: 137, d: musicStand },
      stool: { tray: 'band', n: 'Stool', p: 'stools', w: 42, h: 79, d: stool, c: '#a06a3c' },
      pulpit: { tray: 'stage', n: 'Pulpit', p: 'pulpits', w: 68, h: 118, d: pulpit, c: '#7a4a28' },
      person: { old: 1, tray: 'stage', n: 'Person', p: 'people', w: 56, h: 174, d: person, c: '#5f7f9f' },
      cross: { tray: 'stage', n: 'Cross', p: 'crosses', w: 112, h: 221, d: cross, c: '#a06a3c' },
      plant: { tray: 'stage', n: 'Plant', p: 'plants', w: 84, h: 140, d: plant },
      screen: { tray: 'av', n: 'Projector screen', p: 'projector screens', w: 160, h: 100, d: screen, c: '#3d9bff', f: 1, r: [400, 225], v: 1, l: 1, z: -1, show: 'hills' },
      tv: { tray: 'av', n: 'TV on a stand', p: 'TVs', w: 130, h: 166, up: 90, d: tv, c: '#3d9bff', r: [124, 70], v: 1, l: 1, show: 'glow' },
      projector: { tray: 'av', n: 'Projector', p: 'projectors', w: 46, h: 47, d: projector, f: 1, clip: 1, dp: 0 },
      camera: { tray: 'av', n: 'Camera', p: 'cameras', w: 72, h: 165, d: camera },
      pa: { tray: 'av', n: 'Speaker on a stand', p: 'speakers on stands', w: 78, h: 193, d: pa },
      array: { tray: 'av', n: 'Hanging speakers', p: 'hanging speaker stacks', w: 102, h: 290, d: array, f: 1, clip: 1, dp: 0 },
      sub: { tray: 'av', n: 'Subwoofer', p: 'subwoofers', w: 70, h: 61, d: sub },
      desk: { o: 1, tray: 'av', n: 'Mixing desk', p: 'mixing desks', w: 142, h: 123, d: desk },
      piano: { tray: 'band', n: 'Grand piano', p: 'grand pianos', w: 154, h: 184, d: piano },
      cajon: { tray: 'band', n: 'Cajon', p: 'cajons', w: 34, h: 51, d: cajon, c: '#c98a4b' },
      congas: { tray: 'band', n: 'Congas', p: 'sets of congas', w: 78, h: 80, d: congas, c: '#b3202a' },
      lectern: { tray: 'stage', n: 'Clear lectern', p: 'clear lecterns', w: 60, h: 115, d: lectern },
      riser: { tray: 'stage', n: 'Riser', p: 'risers', w: 160, h: 62, d: riser, c: '#4a4d54', r: [244, 40], z: -2 },
      drape: { tray: 'stage', n: 'Curtain', p: 'curtains', w: 170, h: 104, d: drape, c: '#2b2d33', f: 1, r: [600, 400], z: -3 },
      chairs: { o: 1, tray: 'stage', n: 'Chairs', p: 'rows of chairs', w: 156, h: 89, d: chairs, c: '#2456a6' },
      roof: { tray: 'stage', n: 'Outdoor stage roof', p: 'stage roofs', w: 172, h: 101, d: roof, c: '#4a4d54', r: [1000, 650], z: -4 },
      tower: { tray: 'stage', n: 'Truss tower', p: 'truss towers', w: 90, h: 304, d: tower },
      barricade: { o: 1, tray: 'stage', n: 'Crowd barrier', p: 'crowd barriers', w: 130, h: 112, d: barricade },
      hazer: { tray: 'stage', n: 'Haze machine', p: 'haze machines', w: 60, h: 40, d: hazer },
      man: { tray: 'stage', n: 'Man', p: 'men', w: 58, h: 174, c: '#3f5f8f', who: 1, d: function (g, c) { human(false)(g, c, {}, turned(g, 0, 0.18)); } },
      woman: { tray: 'stage', n: 'Woman', p: 'women', w: 50, h: 163, c: '#8f3f5f', who: 1, d: function (g, c) { human(true)(g, c, {}, turned(g, 0, 0.18)); } },
      xcross: { tray: 'lights', n: 'LED cross', p: 'LED crosses', w: 104, h: 152, d: xcross, glow: xcrossGlow, halo: function (it) { var q = ledCross(it), o = []; for (var i = 0; i < q.length - 2; i += 2) o.push([(q[i] + q[i + 2]) / 2, (q[i + 1] + q[i + 3]) / 2, 34]); return o; }, c: '#f4f1e8', f: 1, l: 1, r: [100, 150], z: -1 },
      bar: { tray: 'lights', n: 'LED bar', p: 'LED bars', w: 102, h: 16, d: bar, glow: barGlow, halo: function () { return [[-30, -6, 46], [0, -6, 50], [30, -6, 46]]; }, c: '#a35cff', f: 1, clip: 1, l: 1, dp: 0.5 },
      tube: { tray: 'lights', n: 'LED tube', p: 'LED tubes', w: 10, h: 122, d: tube, glow: tubeGlow, halo: function () { return [[0, -100, 44], [0, -62, 50], [0, -24, 44]]; }, c: '#ff4fa3', l: 1 },
      blinder: { tray: 'lights', n: 'Blinder', p: 'blinders', w: 48, h: 52, d: blinder, glow: blinderGlow, halo: mid(150, 46), c: '#ffc27a', f: 1, clip: 1, l: 1, dp: 0.5 },
      strobe: { tray: 'lights', n: 'Strobe', p: 'strobes', w: 54, h: 31, d: strobe, glow: strobeGlow, halo: mid(130, 26), c: '#f4f1e8', f: 1, clip: 1, l: 1, dp: 0.5 },
      strings: { tray: 'lights', n: 'String lights', p: 'strings of lights', w: 164, h: 62, d: lights, glow: lightsGlow, halo: function (it) { return swag(it).map(function (a) { return [a[0], a[1] + 7, 26]; }); }, c: '#ffc27a', f: 1, l: 1, r: [900, 90], z: -1 }
    },
    dice: dice, seated: seated,
    // draws a piece turned to it.yaw; e is how much of the floor's depth the camera sees
    draw: function (g, it, e) { var k = window.StageGear.kinds[it.t]; if (k.d3) k.d3(g, it.c, it, turned(g, (it.yaw || 0) * Math.PI / 180, e)); else k.d(g, it.c, it); },
    face: function (g, it, img, e) { var v = turned(g, (it.yaw || 0) * Math.PI / 180, e), k = window.StageGear.kinds[it.t]; if (v.c < 0.02) return; v.front(k.v3 / 2, function () { g.translate(0, -(k.up || 0)); wallFace(g, it, img); }); },
    wallFace: wallFace, cradle: cradle, seat: 16,
    finishes: [['Natural', '#c98a4b'], ['Walnut', '#7a4a28'], ['Black', '#2b2d33'], ['White', '#eeeae0'], ['Red', '#b3202a'], ['Blue', '#2456a6'], ['Seafoam', '#8fc9b4'], ['Gold', '#c9a03c']]
  };
  var K = window.StageGear.kinds, D3 = {
    acoustic: [guitar3(acoustic, ACBODY, 10, -88, -50, 5, '#5b3720'), 10], electric: [guitar3(electric, ELBODY, 5, -86, -43, 4.6, '#c79a5e'), 6], bass: [guitar3(bass, ELBODY, 5, -104, -43, 4.8, '#c79a5e'), 6],
    gstand: [stand3, 24], boom: [boom3, 30], drums: [drums3, 130], keys: [keys3, 40], piano: [piano3, 250], amp: [boxy(60, 27, 0, 52, '#2b2d33', amp, vents(-22, -44, 44, 4)), 27], cajon: [boxy(32, 30, 0, 48, 1, cajon, function (g) { oval(g, '#17110c', 0, -26, 6, 6); }), 30], congas: [congas3, 34], music: [music3, 20],
    wedge: [wedge3, 46], pa: [pa3, 60], sub: [boxy(68, 66, 0, 60, '#1f2126', sub, vents(-14, -40, 28, 4)), 66], array: [boxy(100, 50, 0, 254, '#1f2126', array, null, hung(290, 254)), 50], desk: [desk3, 70], projector: [boxy(44, 34, 3, 20, '#c9c6bf', projector, null, hung(46, 20)), 34], hazer: [boxy(48, 30, 3, 31, '#2b2e34', hazer), 30],
    wall: [flat3(wall, 14, '#23252b'), 14], screen: [flat3(screen, 6, '#2b2d33'), 6], tv: [flat3(tv, 7, '#1b1c20'), 7], drape: [flat3(drape, 10, '#2b2d33'), 10],
    pulpit: [pulpit3, 54], man: [human(false), 24], woman: [human(true), 22], riser: [function (g, c, it, v) { v.box(it.ww, Math.min(it.ww, 244), 0, it.hh, c); }, 200], person: [person3, 30], cross: [cross3, 40], chairs: [chairs3, 50], barricade: [flat3(barricade, 6, '#8b919c'), 40], lectern: [flat3(lectern, 0, '#8b919c'), 30]
  };
  Object.keys(D3).forEach(function (k) { K[k].d3 = D3[k][0]; K[k].deep = D3[k][1]; }); K.wall.v3 = 14; K.screen.v3 = 6; K.tv.v3 = 7;
})();
