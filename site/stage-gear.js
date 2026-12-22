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
    if (it.show === 'pic' && img) { var k = Math.max(w / img.naturalWidth, h / img.naturalHeight); g.drawImage(img, -img.naturalWidth * k / 2, (h - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k); }
    else if (it.show === 'rays') {
      rect(g, shade(c, 0.22), -w / 2, 0, w, h);
      for (i = -7; i <= 7; i++) { q = g.createLinearGradient(0, h, 0, -h * 0.2); q.addColorStop(0, shade(c, 1.45)); q.addColorStop(1, shade(c, 0.25)); g.globalAlpha = i % 2 ? 0.75 : 0.35; poly(g, q, [i * w * 0.012, h * 1.05, i * w * 0.13 - w * 0.03, -2, i * w * 0.13 + w * 0.03, -2]); }
      g.globalAlpha = 1;
    } else if (it.show === 'hills') {
      rect(g, down(g, 0, h, shade(c, 0.35), shade(c, 1.6)), -w / 2, 0, w, h); oval(g, 'rgba(255,255,255,.85)', w * 0.18, h * 0.52, h * 0.07, h * 0.07);
      [[0.62, 0.7, 0.75], [0.74, 0.5, 0.5], [0.86, 0.38, 0.28]].forEach(function (m, n) { g.beginPath(); g.moveTo(-w / 2, h); for (var x = 0; x <= 24; x++) g.lineTo(-w / 2 + w * x / 24, h * (m[0] + 0.07 * Math.sin(x * m[1] + n * 2) + 0.035 * Math.sin(x * 1.7 + n))); g.lineTo(w / 2, h); g.closePath(); g.fillStyle = shade(c, m[2]); g.fill(); });
    } else { q = g.createRadialGradient(0, h * 0.55, 0, 0, h * 0.55, w * 0.62); q.addColorStop(0, shade(c, 1.35)); q.addColorStop(0.5, c); q.addColorStop(1, shade(c, 0.35)); rect(g, q, -w / 2, 0, w, h); }
    g.fillStyle = 'rgba(0,0,0,.22)'; for (i = 1; i < Math.round(w / 50); i++) g.fillRect(-w / 2 + i * w / Math.round(w / 50), 0, 0.8, h); for (i = 1; i < Math.round(h / 50); i++) g.fillRect(-w / 2, i * h / Math.round(h / 50), w, 0.8);
    g.fillStyle = 'rgba(0,0,0,' + (1 - it.lvl).toFixed(3) + ')'; g.fillRect(-w / 2, 0, w, h); g.restore();
  }

  // name, plural, width and height in cm, drawing, starting finish (only where the finish can change)
  window.StageGear = {
    kinds: {
      wall: { n: 'Video wall', p: 'video walls', w: 160, h: 90, d: wall, c: '#2456a6' },
      mic: { n: 'Mic stand', p: 'mic stands', w: 28, h: 162, d: micStand },
      boom: { n: 'Boom mic', p: 'boom mics', w: 66, x: 8, h: 152, d: boom },
      acoustic: { n: 'Acoustic guitar', p: 'acoustic guitars', w: 42, h: 104, d: acoustic, c: '#c98a4b', g: 1 },
      electric: { n: 'Electric guitar', p: 'electric guitars', w: 38, h: 102, d: electric, c: '#b3202a', g: 1 },
      bass: { n: 'Bass guitar', p: 'bass guitars', w: 40, h: 120, d: bass, c: '#2456a6', g: 1 },
      gstand: { n: 'Guitar stand', p: 'guitar stands', w: 44, h: 90, d: guitarStand },
      drums: { n: 'Drum kit', p: 'drum kits', w: 184, x: -4, h: 124, d: drums, c: '#b3202a' },
      keys: { n: 'Keyboard', p: 'keyboards', w: 134, h: 102, d: keys },
      amp: { n: 'Guitar amp', p: 'guitar amps', w: 62, h: 57, d: amp },
      wedge: { n: 'Floor monitor', p: 'floor monitors', w: 68, h: 32, d: wedge },
      music: { n: 'Music stand', p: 'music stands', w: 58, h: 137, d: musicStand },
      stool: { n: 'Stool', p: 'stools', w: 42, h: 79, d: stool, c: '#a06a3c' },
      pulpit: { n: 'Pulpit', p: 'pulpits', w: 68, h: 118, d: pulpit, c: '#7a4a28' },
      person: { n: 'Person', p: 'people', w: 56, h: 174, d: person, c: '#5f7f9f' },
      cross: { n: 'Cross', p: 'crosses', w: 112, h: 221, d: cross, c: '#a06a3c' },
      plant: { n: 'Plant', p: 'plants', w: 84, h: 140, d: plant }
    },
    wallFace: wallFace, cradle: cradle, seat: 16,
    finishes: [['Natural', '#c98a4b'], ['Walnut', '#7a4a28'], ['Black', '#2b2d33'], ['White', '#eeeae0'], ['Red', '#b3202a'], ['Blue', '#2456a6'], ['Seafoam', '#8fc9b4'], ['Gold', '#c9a03c']]
  };
})();
