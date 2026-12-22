// Stage Designer: put movers, pars, uplights and truss on a photo of your stage.
// The lights are the ones saved in Hog-Remote/stage-designer-parts (same shapes, colours and pan + tilt),
// redrawn on a canvas so the picture you save matches what you see. Everything stays in this browser.
(function () {
  'use strict';
  var W = 1200;                       // the photo is always 1200 units wide, whatever its real size
  var COLORS = [['Amber', '#f0a020'], ['Blue', '#3d9bff'], ['Green', '#2fbf5b'], ['Red', '#e5483f'], ['White', '#f4f1e8'], ['Purple', '#a35cff'], ['Pink', '#ff4fa3'], ['Cyan', '#22d3ee'], ['Warm white', '#ffd9a0']];
  var NAMES = { mover: 'Mover', par: 'Par', up: 'Uplight', truss: 'Truss' };
  var PLURAL = { mover: 'movers', par: 'pars', up: 'uplights', truss: 'truss pieces' };
  var GEAR = window.StageGear.kinds, CM = 0.9;   // CM: units on the photo for one centimetre at size 1
  // Lights built on the mover or the par: same controls, different look and starting beam
  var KIN = { wash: 'mover', laser: 'mover', spot: 'par', house: 'par' };
  function B(t) { return KIN[t] || t; }
  NAMES.wash = 'Wash mover'; PLURAL.wash = 'wash movers'; NAMES.spot = 'Spotlight'; PLURAL.spot = 'spotlights'; NAMES.house = 'House pendant'; PLURAL.house = 'house pendants'; NAMES.laser = 'Laser'; PLURAL.laser = 'lasers';
  var FIX = window.StageFixtures || [], API = (window.stageApp && window.stageApp.site || '') + '/api/share';
  Object.keys(GEAR).forEach(function (k) { NAMES[k] = GEAR[k].n; PLURAL[k] = GEAR[k].p; });
  var DEPTH = 32;                     // truss thickness at size 1

  function $(id) { return document.getElementById(id); }
  var cv = $('sd-canvas'), cx = cv.getContext('2d'), holder = $('sd-holder');
  var look = null, photo = null, photoBlob = null;   // photo: canvas with the picture on it
  var sel = null, undo = [], redo = [], moving = false, t0 = 0, color = COLORS[1][1];
  var last = { mover: { size: 0.8, spread: 0.13 }, par: { size: 0.8, spread: 0.3 }, up: { size: 0.8, spread: 0.3 }, wash: { size: 0.8, spread: 0.3 }, spot: { size: 0.8, spread: 0.1 }, house: { size: 0.8, spread: 0.4142 }, laser: { size: 0.8, spread: 0.6 }, truss: { size: 0.8 }, gear: { size: 1 } };
  function lastFor(t) { return last[GEAR[t] ? 'gear' : t]; }

  function H() { return look ? W * look.h / look.w : 675; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function byId(id) { return look && look.items.find(function (i) { return i.id === id; }); }
  function rgb(h) { var n = parseInt(h.slice(1), 16); return (n >> 16) + ',' + (n >> 8 & 255) + ',' + (n & 255); }
  function newCanvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }

  /* ---------- the marked stage: floor corners (back left, back right, front right, front left) and how tall a person is on it ---------- */
  var view = { z: 1, x: 0, y: 0 }, mark = null;
  function mix(a, b, t) { return a + (b - a) * t; }
  function floor(st) {
    var q = st.q, by = (q[0][1] + q[1][1]) / 2, fy = (q[2][1] + q[3][1]) / 2, bw = q[1][0] - q[0][0], fw = q[2][0] - q[3][0];
    return { by: by, fy: fy, my: (by + fy) / 2, bw: bw, fw: fw, mw: (bw + fw) / 2, cx: (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4 };
  }
  function perCm(y, st) {              // photo units for one centimetre, at that depth on the stage
    st = st || look.stage; var f = floor(st), t = f.fy - f.by > 1 ? clamp((y - f.by) / (f.fy - f.by), -0.3, 1.3) : 0.5;
    return st.ph / 175 * clamp(mix(f.bw, f.fw, t) / f.mw, 0.4, 2);
  }
  function onStage(x, y) {             // nearest spot on the stage floor
    var q = look.stage.q, f = floor(look.stage), k = clamp((x - q[0][0]) / (f.bw || 1), 0, 1), j = clamp((x - q[3][0]) / (f.fw || 1), 0, 1);
    var b = mix(q[0][1], q[1][1], k), e = mix(q[3][1], q[2][1], j); y = clamp(y, b, Math.max(b, e));
    var t = e - b > 0.5 ? (y - b) / (e - b) : 0.5;
    return { x: clamp(x, mix(q[0][0], q[3][0], t), mix(q[1][0], q[2][0], t)), y: y };
  }
  function dims(it) { var q = GEAR[it.t]; return q.r ? { w: it.ww + (it.t === 'roof' ? it.ww * 0.06 : 6), h: it.hh + (q.up || 0) } : q; }
  function turnedSize(it) { var q = dims(it), y = (it.yaw || 0) * Math.PI / 180, d = GEAR[it.t].deep; return d && y ? { w: Math.max(8, Math.abs(q.w * Math.cos(y)) + Math.abs(d * Math.sin(y))), h: q.h, x: (q.x || 0) * Math.cos(y) } : q; }
  function floats(t) { return GEAR[t] && GEAR[t].f; }
  function clips(t) { return B(t) === 'mover' || B(t) === 'par' && t !== 'house' || GEAR[t] && GEAR[t].clip; }
  function trueSize(t, y) {            // life size on this photo; fixtures a touch bigger so they read
    if (!look.stage) return null;
    var f = floor(look.stage); if (floats(t)) return perCm(mix(f.fy, f.by, GEAR[t].dp == null ? 1 : GEAR[t].dp)) / CM;
    if (t === 'house') return perCm(f.fy) * 1.5;
    return GEAR[t] ? perCm(y) / CM : perCm(floor(look.stage).my) * 1.25;
  }
  function newSize(t, y) { var z = trueSize(t, y), l = lastFor(t); return z ? clamp(z * (l.k || 1), 0.03, 3) : l.size; }

  // How far back something is: 0 at the front edge of the stage, 1 at the back. A clamped light goes with its truss.
  function depthOf(it) { var b = it.on && byId(it.on) || it, f = floor(look.stage); return clamp(GEAR[b.t] && !floats(b.t) || b.t === 'up' || b.floor ? (f.fy - b.y) / (f.fy - f.by || 1) : b.dep == null ? (floats(b.t) && GEAR[b.t].dp == null ? 1 : floats(b.t) ? GEAR[b.t].dp : 0.5) : b.dep, 0, 1); }
  function setDepth(it, d) {
    var b = it.on && byId(it.on) || it, f = floor(look.stage), y0 = mix(f.fy, f.by, depthOf(b)), y1 = mix(f.fy, f.by, d), k = perCm(y1) / perCm(y0);
    function X(x) { return clamp(f.cx + (x - f.cx) * k, 0, W); } function Y(y) { return clamp(y1 + (y - y0) * k, 0, H()); }
    look.items.forEach(function (o) {
      if (o !== b && o.on !== b.id) return;
      o.size = clamp(o.size * k, 0.03, 3); if (o.ax != null) { o.ax *= k; o.ay *= k; } eachScene(o.id, function (q) { if (q.ax != null) { q.ax *= k; q.ay *= k; } });
      if (o.t === 'truss') { o.x1 = X(o.x1); o.x2 = X(o.x2); o.y1 = Y(o.y1); o.y2 = Y(o.y2); } else { o.x = X(o.x); o.y = Y(o.y); if (o.u != null) o.u *= k; }
    });
    b.dep = d; place();
  }

  /* ---------- light groups: each kind of light is linked on its own, or put lights in groups you name.
     A group's slider works on top of each light's own brightness, so the balance inside it stays. ---------- */
  function groupOf(it) { return it.lvl == null ? null : it.grp || it.t; }
  function master(id) { var g = look.groups && look.groups[id]; return g ? (g.off ? 0 : g.v) : 1; }
  function live(it) {
    if (it.lvl == null) return it;
    var m = master(groupOf(it)) * master('all'), f = fade && fade.from[it.id]; if (m === 1 && !f) return it;
    var o = Object.assign({}, it, { lvl: it.lvl * m }), k = fade ? fade.k : 1;
    if (f) { ['lvl', 'spread', 'ax', 'ay'].forEach(function (q) { if (o[q] != null && f[q] != null) o[q] = mix(f[q], o[q], k); }); o.c = mixColor(f.c, o.c, k); if (f.land !== o.land && k < 0.5) o.land = f.land; }
    return o;
  }
  function mixColor(a, b, k) { if (a === b) return b; var p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16), o = 0; [16, 8, 0].forEach(function (n) { o = o << 8 | Math.round(mix(p >> n & 255, q >> n & 255, k)); }); return '#' + ('00000' + o.toString(16)).slice(-6); }

  /* ---------- scenes: the rig stays put, each scene keeps its own levels, colours, aim, room and haze ---------- */
  var fade = null, KEEP = ['lvl', 'c', 'spread', 'ax', 'ay', 'land', 'face', 'show', 'pic', 'vid', 'fit', 'words', 'hide'];
  function sceneNow() { return look.scene && (look.scenes || []).find(function (q) { return q.id === look.scene; }); }
  function capture() {                 // whatever you change belongs to the scene you are in
    var sc = sceneNow(); if (!sc) return;
    var here = {}; sc.room = look.room; sc.haze = look.haze; sc.crowd = !!look.crowd; sc.g = {}; sc.it = {};
    Object.keys(look.groups || {}).forEach(function (k) { sc.g[k] = { v: look.groups[k].v, off: !!look.groups[k].off }; });
    look.items.forEach(function (i) { here[i.id] = 1; if (i.lvl == null) { if (i.hide) sc.it[i.id] = { hide: true }; return; } var q = sc.it[i.id] = {}; KEEP.forEach(function (k) { if (i[k] != null) q[k] = i[k]; }); });
    look.scenes.forEach(function (o) { Object.keys(o.it).forEach(function (id) { if (!here[id]) delete o.it[id]; }); });
  }
  function eachScene(id, fn) { (look.scenes || []).forEach(function (q) { if (q.it[id] && q.id !== look.scene) fn(q.it[id]); }); }
  function applyScene(sc) {
    look.room = sc.room; look.haze = sc.haze; look.groups = look.groups || {};
    Object.keys(sc.g).forEach(function (k) { if (!look.groups[k]) look.groups[k] = { v: 1 }; });
    Object.keys(look.groups).forEach(function (k) { var q = sc.g[k] || { v: 1 }; look.groups[k].v = q.v; look.groups[k].off = q.off; });
    look.items.forEach(function (i) { var q = sc.it[i.id]; if (q) Object.assign(i, q); if (q && q.hide) i.hide = true; else delete i.hide; }); look.crowd = !!sc.crowd;
  }
  function snapStage() {               // the stage as it looks now, to fade away from
    var p = scene(layers, cv.width, cv.height), o = {}; ['c', 'only', 'glow'].forEach(function (k) { if (!p[k]) return; var c = o[k] = newCanvas(cv.width, cv.height); c.getContext('2d').drawImage(p[k], 0, 0, c.width, c.height); }); return o;
  }
  function goScene(id) {
    var sc = (look.scenes || []).find(function (q) { return q.id === id; }); if (!sc || mark || id === look.scene) return;
    capture(); var from = {}; look.items.forEach(function (i) { if (i.lvl != null) { var q = live(i); from[i.id] = { lvl: q.lvl, spread: q.spread, ax: q.ax, ay: q.ay, c: q.c, land: q.land, vid: q.show === 'video' ? q.vid : null }; } });
    var room = fade ? mix(fade.room, look.room, fade.k) : look.room, haze = fade ? mix(fade.haze, look.haze, fade.k) : look.haze, still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, secs = look.fadeT == null ? 2 : look.fadeT;
    var old = secs && !still ? snapStage() : null; look.scene = id; applyScene(sc); capture(); before = snap();
    fade = secs && !still ? { from: from, room: room, haze: haze, t0: 0, ms: secs * 1000, k: 0, old: old } : null;
    refresh(); save();
  }
  function addScene() {
    if (!look || mark) return; look.scenes = look.scenes || [];
    if (!look.scenes.length) { look.scenes.push({ id: uid(), name: 'Scene 1', room: 0, haze: 0, g: {}, it: {} }); look.scene = look.scenes[0].id; }
    look.sceneThumbs = look.sceneThumbs || {}; look.sceneThumbs[look.scene] = small(150, 0.7);
    capture(); var c = JSON.parse(JSON.stringify(sceneNow() || look.scenes[0])), n = look.scenes.length + 1; while (look.scenes.some(function (q) { return q.name === 'Scene ' + n; })) n++;
    c.id = uid(); c.name = 'Scene ' + n; look.scenes.splice(look.scenes.findIndex(function (q) { return q.id === look.scene; }) + 1, 0, c); look.sceneThumbs[c.id] = look.sceneThumbs[look.scene]; look.scene = c.id;
    commit(); say('New scene made from the last one. Change the lights and it remembers them.');
  }
  function dropScene() {
    var i = look.scenes.findIndex(function (q) { return q.id === look.scene; }), gone = look.scenes[i]; if (!gone) return;
    look.scenes.splice(i, 1); fade = null;
    if (look.scenes.length) { var n = look.scenes[Math.max(0, i - 1)]; look.scene = n.id; applyScene(n); } else look.scene = null;
    commit(); say('"' + gone.name + '" deleted. Undo brings it back.');
  }
  function setGroup(id, k, v) { look.groups = look.groups || {}; var g = look.groups[id] = look.groups[id] || { v: 1 }; g[k] = v; }
  function groupName(id) { var g = look.groups && look.groups[id], n; if (id === 'all') return 'All lights'; if (g && g.name) return g.name; n = PLURAL[id] || 'Group'; return n.charAt(0).toUpperCase() + n.slice(1); }
  function groupList() { var out = [], n = {}; look.items.forEach(function (i) { var g = groupOf(i); if (!g) return; if (!n[g]) { n[g] = 0; out.push(g); } n[g]++; }); return out.map(function (g) { return { id: g, n: n[g] }; }); }

  /* ---------- real lights: picking one gives its true beam angle ---------- */
  function deg(sp) { return Math.atan(sp) * 360 / Math.PI; } function slope(d) { return Math.tan(d * Math.PI / 360); }
  function fixOf(it) { return it && it.fix && FIX.find(function (f) { return f.id === it.fix; }); }
  function fixFor(it) { var t = it.t, fam = t === 'mover' || t === 'wash' ? ['mover', 'wash'] : t === 'par' || t === 'spot' ? ['par', 'spot'] : t === 'up' ? ['par'] : t === 'house' ? ['house'] : []; return FIX.filter(function (f) { return fam.indexOf(f.t) >= 0; }); }
  function lenses(it) { var f = fixOf(it); return f ? f.l || null : it.t === 'house' ? [25, 40, 45, 50, 100] : null; }
  function useFix(it, id) {
    var f = FIX.find(function (q) { return q.id === id; }); if (!f) { delete it.fix; return; } it.fix = id;
    if (it.t !== 'up' && it.t !== f.t) { it.t = f.t; if (it.t !== 'par') it.face = false; }
    settle(it, true);
  }
  // Keep every scene inside what the light can do. A lens is screwed on, so it is the same in every scene.
  function settle(it, snapTo) {
    var f = fixOf(it), l = lenses(it); if (!f && !l || it.spread == null) return;
    function ok(sp) { var d = deg(sp); return slope(f && f.a ? clamp(d, f.a[0], f.a[1]) : l.reduce(function (a, b) { return Math.abs(b - d) < Math.abs(a - d) ? b : a; })); }
    if (snapTo || f && f.a) it.spread = ok(it.spread); eachScene(it.id, function (q) { if (q.spread != null) q.spread = l ? it.spread : ok(q.spread); });
  }
  var ROLE = { drums: 'Drummer', keys: 'Keyboard player', sing: 'Singer', acoustic: 'Guitarist', electric: 'Guitarist', bass: 'Bass player' };
  function modelOf(it) { var f = fixOf(it); return it.label || (f ? f.n : NAMES[it.t]); }

  /* ---------- where things are ---------- */
  function trussInfo(t) {
    var dx = t.x2 - t.x1, dy = t.y2 - t.y1, len = Math.hypot(dx, dy) || 1;
    return { ux: dx / len, uy: dy / len, len: len };
  }
  function trussPoint(t, u) {          // where a clamp grabs the truss: under it when flat, on its middle when upright
    var i = trussInfo(t); u = clamp(u, 0, i.len);
    var nx = -i.uy, ny = i.ux; if (ny < 0) { nx = -nx; ny = -ny; }
    var off = DEPTH * t.size / 2 * ny;
    return { x: t.x1 + i.ux * u + nx * off, y: t.y1 + i.uy * u + ny * off };
  }
  function place() {                   // lights clamped to truss follow it
    look.items.forEach(function (it) {
      if (!it.on) return;
      var t = byId(it.on);
      if (!t) { delete it.on; delete it.u; return; }
      if (t.t === 'gstand') { it.x = t.x; it.y = t.y - window.StageGear.seat * CM * t.size; it.yaw = t.yaw || 0; return; }
      it.u = clamp(it.u, 0, trussInfo(t).len);
      var p = trussPoint(t, it.u); it.x = p.x; it.y = p.y + (GEAR[it.t] ? dims(it).h * CM * it.size : 0);
    });
  }
  function nearTruss(x, y) {
    var best = null;
    look.items.forEach(function (t) {
      if (t.t !== 'truss') return;
      var i = trussInfo(t), u = (x - t.x1) * i.ux + (y - t.y1) * i.uy;
      if (u < -12 * t.size || u > i.len + 12 * t.size) return;
      var p = trussPoint(t, u), d = Math.hypot(p.x - x, p.y - y);
      if (d < Math.max(12 / css, 32 * t.size) && (!best || d < best.d)) best = { id: t.id, d: d, u: clamp(u, 0, i.len) };
    });
    return best;
  }
  function freeStand(it) {
    var best = null, d0 = Infinity;
    look.items.forEach(function (t) {
      if (t.t !== 'gstand' || look.items.some(function (o) { return o.on === t.id && o !== it; })) return;
      var z = CM * t.size, dx = Math.abs(t.x - it.x), dy = Math.abs(t.y - window.StageGear.seat * z - it.y);
      if (dx < Math.max(30 * z, 26 / css) && dy < Math.max(45 * z, 34 / css) && dx + dy < d0) { d0 = dx + dy; best = t; }
    });
    return best;
  }
  function pickUp(st) {                // an empty stand put down by a loose guitar takes it
    if (st.t !== 'gstand' || look.items.some(function (o) { return o.on === st.id; })) return;
    var best = null, d0 = Infinity, z = CM * st.size;
    look.items.forEach(function (o) {
      if (!GEAR[o.t] || !GEAR[o.t].g || o.on) return;
      var dx = Math.abs(o.x - st.x), dy = Math.abs(o.y - st.y);
      if (dx < Math.max(30 * z, 26 / css) && dy < Math.max(45 * z, 34 / css) && dx + dy < d0) { d0 = dx + dy; best = o; }
    });
    if (best) { best.on = st.id; best.rot = 0; place(); }
  }
  function attach(it) {
    delete it.on; delete it.u;
    if (GEAR[it.t]) {                  // a guitar dropped at an empty guitar stand sits on it
      if (clips(it.t)) { var c = nearTruss(it.x, it.y - dims(it).h * CM * it.size); if (c) { it.on = c.id; it.u = c.u; place(); } return; }
      if (!GEAR[it.t].g) return;
      var st = freeStand(it); if (st) { it.on = st.id; it.rot = 0; place(); } return;
    }
    if (it.t === 'up' || it.t === 'truss' || it.t === 'house' || it.floor) return;
    var n = nearTruss(it.x, it.y);
    if (n) { it.on = n.id; it.u = n.u; place(); }
  }
  function pivot(it) {
    if (it.t === 'up') return { x: it.x, y: it.y - 12 * it.size };
    var d = (B(it.t) === 'mover' ? 32 : 24) * it.size;
    return { x: it.x, y: it.y + (it.floor ? -d : d) };
  }
  // Direction and reach of a light right now. Moving heads swing with the saved parts' real pan (80 deg) and tilt (38 deg).
  function aim(it, time) {
    var p = pivot(it), ax = it.ax, ay = it.ay, near = 1;
    if (time != null && B(it.t) === 'mover') {
      var ph = (it.x / W) * 5, pan = 1.396 * Math.sin(time * 0.35 + ph), tl = 0.663 * Math.sin(time * 0.775 + ph);
      var vx = Math.sin(tl) * Math.sin(pan), vy = Math.cos(tl), vz = Math.sin(tl) * Math.cos(pan);
      near = 1 / (1 - vz * 0.35);
      var a = Math.atan2(vx, vy), f = Math.hypot(vx, vy) * near, c = Math.cos(a), s = Math.sin(a);
      var nx = (ax * c - ay * s) * f; ay = (ax * s + ay * c) * f; ax = nx;
    }
    var len = Math.hypot(ax, ay) || 1;
    return { px: p.x, py: p.y, dx: ax / len, dy: ay / len, len: len, ex: p.x + ax, ey: p.y + ay, near: near };
  }

  /* ---------- drawing the light ---------- */
  function cone(g, a, start, r0, r1, col, alpha, soft, stops) {
    var sx = a.px + a.dx * start, sy = a.py + a.dy * start, nx = -a.dy, ny = a.dx;
    var gr = g.createLinearGradient(sx, sy, a.ex, a.ey);
    stops.forEach(function (s) { gr.addColorStop(s[0], 'rgba(' + col + ',' + Math.min(1, 1.45 * s[1] * alpha / soft).toFixed(4) + ')'); });
    g.fillStyle = gr;
    for (var i = 0; i < soft; i++) {
      var k = 1 - i / soft * 0.8, b = r1 * k, c = r0 * (1 - i / soft * 0.4);
      g.beginPath();
      g.moveTo(sx + nx * c, sy + ny * c);
      g.lineTo(a.ex + nx * b, a.ey + ny * b);
      g.quadraticCurveTo(a.ex + a.dx * b * 0.35, a.ey + a.dy * b * 0.35, a.ex - nx * b, a.ey - ny * b);
      g.lineTo(sx - nx * c, sy - ny * c);
      g.closePath(); g.fill();
    }
  }
  function blob(g, x, y, rx, ry, col, stops) {
    g.save(); g.translate(x, y); g.scale(1, ry / rx);
    var gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    stops.forEach(function (s) { gr.addColorStop(s[0], 'rgba(' + col + ',' + s[1].toFixed(4) + ')'); });
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, 7); g.fill(); g.restore();
  }
  // s: light landing on the stage. a: light you see in the air.
  function light(it, s, a, time) {
    if (it.t === 'truss' || !it.lvl || it.hide) return;
    if (GEAR[it.t]) {
      if (!GEAR[it.t].halo) return;
      var hs = Math.sin((it.rot || 0) * Math.PI / 180), hc = Math.cos((it.rot || 0) * Math.PI / 180), hz = it.size * CM, hl = rgb(it.c);
      GEAR[it.t].halo(it).forEach(function (p) {
        var x = it.x + (p[0] * hc - p[1] * hs) * hz, y = it.y + (p[0] * hs + p[1] * hc) * hz, q = p[2] * hz;
        blob(a, x, y, q, q, hl, [[0, 0.7 * it.lvl], [0.3, 0.3 * it.lvl], [1, 0]]); blob(s, x, y, q * 2.4, q * 2.4, hl, [[0, 0.4 * it.lvl], [1, 0]]);
      }); return;
    }
    var col = rgb(it.c), v = it.lvl, z = it.size, m = aim(it, time);
    if (it.t === 'up') {
      var r = m.len * it.spread * 1.3;
      cone(s, m, 0, 10 * z, r, col, 1.0 * v, 9, [[0, 1], [0.5, 0.5], [1, 0]]);
      cone(a, m, 0, 8 * z, r * 0.8, col, 0.3 * v, 6, [[0, 1], [0.5, 0.22], [0.9, 0], [1, 0]]);
      blob(a, m.px, m.py, 26 * z, 14 * z, col, [[0, 0.8 * v], [1, 0]]);
      return;
    }
    if (B(it.t) === 'par' && it.face) {
      blob(a, m.px, m.py, 120 * z, 120 * z, col, [[0, 0.75 * v], [0.2, 0.4 * v], [0.5, 0.1 * v], [1, 0]]);
      blob(s, m.px, m.py, 230 * z, 230 * z, col, [[0, 0.35 * v], [1, 0]]);
      return;
    }
    if (it.t === 'laser') {            // a fan of thin beams
      a.lineCap = 'round';
      for (var n = -5; n <= 5; n++) {
        var an = Math.atan2(m.dy, m.dx) + n / 5 * it.spread * 0.8, lx = m.px + Math.cos(an) * m.len, ly = m.py + Math.sin(an) * m.len, lg = a.createLinearGradient(m.px, m.py, lx, ly);
        lg.addColorStop(0, 'rgba(' + col + ',' + v + ')'); lg.addColorStop(1, 'rgba(' + col + ',' + 0.25 * v + ')');
        a.strokeStyle = lg; a.lineWidth = 3.2 * z; a.beginPath(); a.moveTo(m.px, m.py); a.lineTo(lx, ly); a.stroke();
      }
      blob(a, m.px, m.py, 22 * z, 22 * z, col, [[0, v], [1, 0]]); return;
    }
    var mover = B(it.t) === 'mover', w = m.len / Math.max(0.35, Math.hypot(m.dx, m.dy)) * it.spread * (mover ? m.near : 1);
    var air = it.land === 'air';
    cone(a, m, (mover ? 11 : 13) * z, (mover ? 11 : 10) * z, w, col, (mover ? 0.95 : 0.45) * v, mover ? 6 : 8,
      air ? [[0, 0.75], [0.5, 0.25], [1, 0]] : [[0, 0.75], [0.35, 0.3], [0.75, 0.13], [1, 0.04]]);
    if (!air) {
      var rx = Math.max(3, w * 1.3), ry = rx, hot = mover ? 1 : 0.8, clip = it.land === 'floor' && it.t !== 'house' && look && look.stage;
      if (it.land === 'floor') ry = rx * 0.34;
      s.save();
      if (clip) {                      // light on the stage floor stays on the stage floor
        var f = floor(look.stage), q = look.stage.q; ry = rx * clamp((f.fy - f.by) / (f.mw * 0.4), 0.06, 0.6);
        s.beginPath(); s.moveTo(q[0][0], q[0][1]); s.lineTo(q[1][0], q[1][1]); s.lineTo(q[2][0], q[2][1]); s.lineTo(q[3][0], q[3][1]); s.closePath(); s.clip();
      } else if (it.land === 'wall' && look && look.stage) {   // light on the wall behind the stage never reaches the seats in front of it
        var e = look.stage.q, sl = (e[2][1] - e[3][1]) / (e[2][0] - e[3][0] || 1);
        s.beginPath(); s.moveTo(-50, -50); s.lineTo(W + 50, -50); s.lineTo(W + 50, e[2][1] + (W + 50 - e[2][0]) * sl); s.lineTo(-50, e[3][1] - (e[3][0] + 50) * sl); s.closePath(); s.clip();
      }
      blob(s, m.ex, m.ey, rx, ry, col, mover ? [[0, hot * v], [0.6, 0.85 * v], [0.85, 0.3 * v], [1, 0]] : [[0, hot * v], [0.5, 0.5 * v], [1, 0]]);
      s.restore();
    }
  }

  /* ---------- drawing the gear ---------- */
  function box(g, x, y, w, h, r, fill, stroke) {
    g.beginPath();
    if (typeof r === 'number') r = [r, r, r, r];
    g.moveTo(x + r[0], y); g.lineTo(x + w - r[1], y); g.quadraticCurveTo(x + w, y, x + w, y + r[1]);
    g.lineTo(x + w, y + h - r[2]); g.quadraticCurveTo(x + w, y + h, x + w - r[2], y + h);
    g.lineTo(x + r[3], y + h); g.quadraticCurveTo(x, y + h, x, y + h - r[3]);
    g.lineTo(x, y + r[0]); g.quadraticCurveTo(x, y, x + r[0], y); g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1.3; g.stroke(); }
  }
  function tube(g, y, h, len) {
    var gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, '#5b5e66'); gr.addColorStop(0.45, '#c9ccd3'); gr.addColorStop(1, '#4a4d54');
    g.fillStyle = gr; g.fillRect(0, y, len, h);
  }
  function clampArt(g) {
    g.strokeStyle = '#9a9da5'; g.lineWidth = 4; g.beginPath(); g.moveTo(-7, 3); g.lineTo(-7, -7); g.arc(0, -7, 7, Math.PI, 0); g.lineTo(7, 3); g.stroke();
    g.fillStyle = '#b8bbc2'; g.fillRect(9, -8, 8, 5);
  }
  function lens(g, x, y, rx, ry, it) {
    var on = it.lvl, col = rgb(it.c);
    g.save(); g.translate(x, y); g.scale(1, ry / rx);
    g.fillStyle = '#0d0e10'; g.beginPath(); g.arc(0, 0, rx, 0, 7); g.fill();
    if (on) {
      var gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
      gr.addColorStop(0, 'rgba(255,255,255,' + (0.35 + 0.65 * on) + ')'); gr.addColorStop(0.45, 'rgba(' + col + ',' + (0.35 + 0.65 * on) + ')'); gr.addColorStop(1, 'rgba(' + col + ',' + (0.2 + 0.5 * on) + ')');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, 7); g.fill();
    }
    g.restore();
  }
  function tiltSeen() { if (!look.stage) return 0.18; var f = floor(look.stage); return clamp((f.fy - f.by) / (f.mw * 0.42), 0.12, 0.3); }
  function drawGear(g, it) {
    var z = CM * it.size, k = GEAR[it.t];
    g.save(); g.translate(it.x, it.y); g.scale(z, z);
    if (!it.on && !floats(it.t)) {   // a soft shadow so it sits on the floor
      g.save(); g.scale(1, 0.14); var r = k.w * 0.58, sh = g.createRadialGradient(0, 0, 0, 0, 0, r); sh.addColorStop(0, 'rgba(0,0,0,.5)'); sh.addColorStop(0.6, 'rgba(0,0,0,.25)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = sh; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.restore();
    }
    g.rotate((it.rot || 0) * Math.PI / 180); if (it.flip) g.scale(-1, 1);
    window.StageGear.draw(g, it, tiltSeen()); g.restore();
  }
  // Farther back (higher on the photo) is drawn first, unless it was sent to the front or back.
  function gearOrder() {
    function key(i) { var b = i.on && byId(i.on) || i; if (!GEAR[b.t]) b = i; return [b.z || 0, b.y, b !== i ? 1 : 0]; }
    return look.items.filter(function (i) { return GEAR[i.t] && !i.hide; }).map(function (i, n) { return { i: i, k: key(i).concat(n) }; }).sort(function (a, b) {
      for (var n = 0; n < 4; n++) if (a.k[n] !== b.k[n]) return a.k[n] - b.k[n]; return 0;
    }).map(function (o) { return o.i; });
  }
  function drawAllGear(g) {
    gearOrder().forEach(function (it) {
      drawGear(g, it); var t = it.on && byId(it.on); if (!t || t.hide || t.t !== 'gstand') return;
      g.save(); g.translate(t.x, t.y); g.scale(CM * t.size, CM * t.size); g.rotate((t.rot || 0) * Math.PI / 180); g.scale(Math.max(0.2, Math.abs(Math.cos((t.yaw || 0) * Math.PI / 180))), 1); window.StageGear.cradle(g); g.restore();
    });
  }
  // Pictures for video walls are kept with the look; the decoded copies live here
  var images = {}, ready = 0;
  function wallPic(id) {
    if (!id || !look.pics || !look.pics[id]) return null;
    if (!images[id]) { var im = images[id] = new Image(); im.onload = function () { im.ok = true; ready++; draw(); }; im.src = look.pics[id]; }
    return images[id].ok ? images[id] : null;
  }
  // Videos on a wall: the file stays on this computer, a still from it is kept with the look
  var films = {}, vplay = true;
  function film(id) {
    if (!id) return null;
    if (!films[id]) {
      var q = films[id] = { v: null };
      tx('photos', 'readonly', function (s) { return s.get('v' + id); }).then(function (b) { if (b) setFilm(id, b); }).catch(function () {});
    }
    return films[id].v && films[id].v.readyState >= 2 ? films[id].v : null;
  }
  function setFilm(id, blob) {
    var v = document.createElement('video'); v.muted = v.loop = v.playsInline = true; v.src = URL.createObjectURL(blob); films[id] = { v: v, b: blob };
    v.addEventListener('loadeddata', function () { draw(); }); v.addEventListener('seeked', function () { draw(); }); syncFilms(); return v;
  }
  function onAir(id) { return !!look && look.items.some(function (i) { return i.show === 'video' && i.vid === id && !i.hide; }); }
  function syncFilms() { Object.keys(films).forEach(function (id) { var v = films[id].v; if (!v) return; if (vplay && onAir(id)) { if (v.paused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } } else if (!v.paused) v.pause(); }); }
  function rolling() { return vplay && Object.keys(films).some(function (id) { return films[id].v && !films[id].v.paused && onAir(id); }); }
  // What the walls show, with anything standing in front of them cut out
  function drawGlow(l, store, w, h, k) {
    var seen = false; store.vids = [];
    function hole(it) {                // everything standing in front, as a black cut-out
      var m = layer(store, 'cut', w, h), z2 = CM * it.size; m.g.clearRect(0, 0, w, h); m.g.setTransform(k, 0, 0, k, 0, 0);
      m.g.save(); m.g.translate(it.x, it.y); m.g.scale(z2, z2); m.g.rotate((it.rot || 0) * Math.PI / 180); if (it.flip) m.g.scale(-1, 1); window.StageGear.draw(m.g, it, tiltSeen()); m.g.restore();
      m.g.setTransform(1, 0, 0, 1, 0, 0); m.g.globalCompositeOperation = 'source-in'; m.g.fillStyle = '#000'; m.g.fillRect(0, 0, w, h);
      store.vids.forEach(function (o) { o.m.g.drawImage(m.c, 0, 0); }); return m;
    }
    gearOrder().forEach(function (it) {
      if (GEAR[it.t].v || GEAR[it.t].glow) {
        if (store.vids.length) hole(it);
        if (GEAR[it.t].v && it.show === 'video') { var q = layer(store, 'mask' + store.vids.length, w, h); q.g.clearRect(0, 0, w, h); store.vids.push({ id: it.id, m: q }); }
        var z = CM * it.size; l.g.setTransform(k, 0, 0, k, 0, 0); l.g.save(); l.g.translate(it.x, it.y); l.g.scale(z, z); l.g.rotate((it.rot || 0) * Math.PI / 180);
        if (GEAR[it.t].glow) GEAR[it.t].glow(l.g, live(it)); else window.StageGear.face(l.g, live(it), wallPic(it.pic), tiltSeen());
        l.g.restore(); seen = true; return;
      }
      if (!seen) return;
      var m = hole(it);
      l.g.setTransform(1, 0, 0, 1, 0, 0); l.g.drawImage(m.c, 0, 0);
    });
  }
  function gear(g, it, time) {
    if (GEAR[it.t] || it.hide) return;
    var z = it.size;
    g.save();
    if (it.t === 'truss') {
      var i = trussInfo(it), L = i.len / z, d = DEPTH, x, n = Math.max(1, Math.round(L / 30)), st = L / n;
      g.translate(it.x1, it.y1); g.rotate(Math.atan2(i.uy, i.ux)); g.scale(z, z); g.translate(0, -d / 2);
      g.strokeStyle = '#8d9099'; g.lineWidth = 2.4; g.beginPath();
      for (x = 0; x < n; x++) {
        g.moveTo(x * st, 4); g.lineTo(x * st + st / 2, d - 4); g.lineTo((x + 1) * st, 4);
        if (x % 2 === 0) { g.moveTo(x * st, 4); g.lineTo(x * st, d - 4); }
      }
      g.stroke();
      tube(g, 0, 7, L); tube(g, d - 7, 7, L);
      g.fillStyle = '#6b6e76'; g.fillRect(0, 0, 5, d); g.fillRect(L - 5, 0, 5, d);
      g.restore(); return;
    }
    if (it.t === 'up') {
      var a = Math.atan2(it.ax, -it.ay);
      g.translate(it.x, it.y); g.scale(z, z);
      box(g, -16, -5, 32, 5, 1, '#26272b', '#5a5d66');
      g.translate(0, -8); g.rotate(clamp(a, -0.9, 0.9));
      box(g, -14, -7, 28, 12, [5, 5, 1, 1], '#1c1d21', '#5a5d66');
      lens(g, 0, -7, 11, 3, it);
      g.restore(); return;
    }
    var m = aim(it, time), dir = it.floor ? -1 : 1;
    g.translate(it.x, it.y); g.scale(z, z);
    if (it.t === 'house') {            // a hanging house light
      g.strokeStyle = '#8b919c'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -30); g.lineTo(0, -6); g.stroke(); g.lineWidth = 2.6; g.beginPath(); g.moveTo(-11, 4); g.lineTo(-11, -6); g.lineTo(11, -6); g.lineTo(11, 4); g.stroke();
      g.translate(0, 24); g.rotate(clamp(Math.atan2(-m.dx, m.dy), -1.2, 1.2));
      var tubeFill = g.createLinearGradient(-13, 0, 13, 0); tubeFill.addColorStop(0, '#17181b'); tubeFill.addColorStop(0.35, '#4a4d55'); tubeFill.addColorStop(1, '#121316');
      box(g, -13, -26, 26, 27, [3, 3, 0, 0], tubeFill, '#6b6e76'); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 1; for (var fin = 0; fin < 4; fin++) { g.beginPath(); g.moveTo(-12, -22 + fin * 3); g.lineTo(12, -22 + fin * 3); g.stroke(); }
      lens(g, 0, 1, 12, 3.4, it); g.restore(); return;
    }
    if (B(it.t) === 'mover') {
      if (it.floor) box(g, -20, -12, 40, 12, 3, '#1f2024', '#5a5d66');
      else { clampArt(g); box(g, -18, 4, 36, 11, [0, 0, 4, 4], '#1f2024', '#5a5d66'); }
      g.strokeStyle = '#33353b'; g.lineWidth = 5; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(-17, 14 * dir); g.lineTo(-17, 32 * dir); g.moveTo(17, 14 * dir); g.lineTo(17, 32 * dir); g.moveTo(-17, 15 * dir); g.lineTo(17, 15 * dir); g.stroke();
      g.translate(0, 32 * dir); g.rotate(Math.atan2(-m.dx, m.dy));
      if (it.t === 'wash') { box(g, -17, -14, 34, 25, [14, 14, 5, 5], '#1c1d21', '#5a5d66'); lens(g, 0, 11, 16, 4.6, it); }
      else if (it.t === 'laser') { box(g, -15, -9, 30, 19, 2, '#1c1d21', '#5a5d66'); lens(g, 0, 10, 5, 2.4, it); }
      else { box(g, -13, -13, 26, 24, [8, 8, 4, 4], '#1c1d21', '#5a5d66'); lens(g, 0, 11, 12, 3.4, it); }
    } else {
      if (it.floor) { box(g, -14, -4, 28, 4, 1, '#26272b', '#5a5d66'); }
      else { g.save(); g.scale(0.8, 0.8); clampArt(g); g.restore(); }
      g.strokeStyle = '#4a4d54'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, 2 * dir); g.lineTo(0, 6 * dir); g.moveTo(-16, 24 * dir); g.lineTo(-16, 7 * dir); g.lineTo(16, 7 * dir); g.lineTo(16, 24 * dir); g.stroke();
      g.translate(0, 24 * dir);
      if (it.face) {
        g.fillStyle = '#1c1d21'; g.strokeStyle = '#5a5d66'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 14, 0, 7); g.fill(); g.stroke();
        lens(g, 0, 0, 11, 11, it);
      } else {
        g.rotate(Math.atan2(-m.dx, m.dy));
        if (it.t === 'spot') { box(g, -9, -24, 18, 26, [4, 4, 0, 0], '#1c1d21', '#5a5d66'); box(g, -11, 0, 22, 13, 1, '#26272b', '#5a5d66'); }
        else box(g, -13, -12, 26, 25, [6, 6, 2, 2], '#1c1d21', '#5a5d66');
        lens(g, 0, 13, 12, 3.6, it);
      }
    }
    g.restore();
  }

  /* ---------- putting the picture together ---------- */
  var layers = {};
  function layer(store, name, w, h) {
    var c = store[name];
    if (!c || c.width !== Math.round(w) || c.height !== Math.round(h)) c = store[name] = newCanvas(w, h);
    var g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    return { c: c, g: g };
  }
  // The photo with the stage gear standing in it, plus the gear alone on black. Only redrawn when the gear changes.
  function scene(store, w, h) {
    if (fade) {                        // between scenes: the old stage melts into the new one
      var f = fade, now; fade = null; now = scene(store, w, h); fade = f; if (!f.old) return now;
      var mixed = function (name, a, b) {
        if (!a && !b) return null; var m = layer(store, 'mix' + name, w, h); if (a) m.g.drawImage(a, 0, 0, w, h);
        m.g.globalAlpha = f.k; if (b) m.g.drawImage(b, 0, 0, w, h); else m.g.fillRect(0, 0, w, h); return m.c;
      };
      return { c: mixed('C', f.old.c, now.c), only: mixed('O', f.old.only, now.only), glow: mixed('G', f.old.glow, now.glow), vids: now.vids };
    }
    var list = look.items.filter(function (i) { return GEAR[i.t] && !i.hide; }), crowd = crowdLayer(store, w, h);
    if (!list.length && !crowd) return { c: photo, only: null, glow: null };
    var key = look.photo + w + 'x' + h + JSON.stringify(list) + JSON.stringify(look.groups || 0) + ready + (crowd ? crowd.crowdKey : ''), k = w / W;
    if (store.key !== key || store.of !== photo) {
      var a = layer(store, 'scene', w, h), b = layer(store, 'only', w, h); store.key = key; store.of = photo;
      a.g.drawImage(photo, 0, 0, w, h); [a.g, b.g].forEach(function (q) { q.setTransform(k, 0, 0, k, 0, 0); drawAllGear(q); q.setTransform(1, 0, 0, 1, 0, 0); });
      store.walls = list.some(function (i) { return GEAR[i.t].v || GEAR[i.t].glow; }); if (store.walls) drawGlow(layer(store, 'glow', w, h), store, w, h, k);
      if (crowd) { a.g.drawImage(crowd.crowd, 0, 0); b.g.drawImage(crowd.crowdCut, 0, 0); if (store.walls) { var gg = store.glow.getContext('2d'); gg.setTransform(1, 0, 0, 1, 0, 0); gg.globalAlpha = 1; gg.globalCompositeOperation = 'source-over'; gg.drawImage(crowd.crowdCut, 0, 0); store.vids.forEach(function (o) { o.m.g.drawImage(crowd.crowdCut, 0, 0); }); } }
    }
    return { c: store.scene, only: store.only, glow: store.walls ? store.glow : null, vids: store.walls ? store.vids : null };
  }
  function compose(g, w, h, store, time) {
    var pic = scene(store, w, h), k = w / W, s = layer(store, 's', w / 2, h / 2), a = layer(store, 'a', w / 2, h / 2), t = layer(store, 't', w, h);
    [s.g, a.g].forEach(function (q) { q.setTransform(k / 2, 0, 0, k / 2, 0, 0); q.globalCompositeOperation = 'lighten'; });   // lighten: stacked lights of one colour stay that colour
    look.items.forEach(function (it) { light(live(it), s.g, a.g, time); });
    // the photo, with the room lights down
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.drawImage(pic.c, 0, 0, w, h);
    var v = Math.round(255 * (0.06 + 0.94 * (fade ? mix(fade.room, look.room, fade.k) : look.room)));
    g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; g.fillRect(0, 0, w, h);
    // light that lands on the stage picks up what is in the photo
    t.g.drawImage(s.c, 0, 0, w, h); t.g.globalCompositeOperation = 'multiply'; t.g.drawImage(pic.c, 0, 0, w, h);
    g.globalCompositeOperation = 'lighter'; g.drawImage(t.c, 0, 0); g.globalAlpha = 0.5; g.drawImage(t.c, 0, 0);
    if (pic.only) {                    // anything standing in a beam catches it
      t = layer(store, 't', w, h); t.g.drawImage(a.c, 0, 0, w, h);
      t.g.setTransform(k, 0, 0, k, 0, 0); t.g.globalCompositeOperation = 'lighten';
      look.items.forEach(function (o) {  // and people and gear standing where a light lands are lit from top to bottom, not just at their feet
        var it = live(o); if (GEAR[it.t] || it.t === 'truss' || it.t === 'up' || it.t === 'house' || it.t === 'laser' || !it.lvl || it.hide || it.face || it.floor || it.land !== 'floor') return;
        var m = aim(it, time), tall = 190 * (look.stage ? perCm(m.ey) : CM), rx = Math.max(6, m.len / Math.max(0.35, Math.hypot(m.dx, m.dy)) * it.spread * (B(it.t) === 'mover' ? m.near : 1) * 1.3);
        blob(t.g, m.ex, m.ey - tall * 0.4, rx, tall * 0.95, rgb(it.c), [[0, 0.6 * it.lvl], [0.6, 0.45 * it.lvl], [1, 0]]);
      });
      t.g.setTransform(1, 0, 0, 1, 0, 0); t.g.globalCompositeOperation = 'multiply'; t.g.drawImage(pic.only, 0, 0);
      g.globalAlpha = 1; g.drawImage(t.c, 0, 0); g.drawImage(t.c, 0, 0);
    }
    if (pic.glow) { g.globalAlpha = 1; g.drawImage(pic.glow, 0, 0); }
    if (pic.vids) pic.vids.forEach(function (o) {
      var it = byId(o.id), src = it && (film(it.vid) || wallPic(it.vid)); if (!src) return;
      var f = layer(store, 'film', w, h), z = CM * it.size; f.g.setTransform(k, 0, 0, k, 0, 0); f.g.translate(it.x, it.y); f.g.scale(z, z); f.g.rotate((it.rot || 0) * Math.PI / 180);
      window.StageGear.face(f.g, live(it), src, tiltSeen()); f.g.setTransform(1, 0, 0, 1, 0, 0); f.g.drawImage(o.m.c, 0, 0); g.globalAlpha = fade && (fade.from[it.id] || {}).vid !== it.vid ? fade.k : 1; g.drawImage(f.c, 0, 0); g.globalAlpha = 1;
    });
    g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.24; g.drawImage(s.c, 0, 0, w, h);
    // gear, then beams in the haze over it
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.setTransform(k, 0, 0, k, 0, 0);
    look.items.forEach(function (it) { gear(g, live(it), time); });
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.08 + 0.92 * (fade ? mix(fade.haze, look.haze, fade.k) : look.haze);
    g.drawImage(a.c, 0, 0, w, h);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  var css = 1;                         // screen pixels per unit
  function handles(it) {
    if (it.t === 'truss') return [{ k: 'a', x: it.x1, y: it.y1 }, { k: 'b', x: it.x2, y: it.y2 }];
    if (GEAR[it.t] && GEAR[it.t].r) { var a = (it.rot || 0) * Math.PI / 180, z = it.size * CM, wx = it.ww / 2 * z * Math.max(0.15, Math.abs(Math.cos((it.yaw || 0) * Math.PI / 180))), wy = -(it.hh + (GEAR[it.t].up || 0)) * z; var low = -(GEAR[it.t].up || 0) * z, spin = function (k, x, y) { return { k: k, x: it.x + x * Math.cos(a) - y * Math.sin(a), y: it.y + x * Math.sin(a) + y * Math.cos(a) }; };
      return [spin('wall', wx, wy), spin('wallw', wx, (wy + low) / 2), spin('wallh', 0, wy)]; }
    if (GEAR[it.t] || B(it.t) === 'par' && it.face) return [];
    var p = pivot(it), pad = 14 / css;
    return [{ k: 'aim', x: clamp(p.x + it.ax, pad, W - pad), y: clamp(p.y + it.ay, pad, H() - pad) }];
  }
  function bounds(it) {
    var z = it.size;
    if (GEAR[it.t]) {
      var q = turnedSize(it), a = (it.rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), X = [], Y = [], o = (q.x || 0) * (it.flip ? -1 : 1);
      [[o - q.w / 2, 0], [o + q.w / 2, 0], [o - q.w / 2, -q.h], [o + q.w / 2, -q.h]].forEach(function (p) { X.push(it.x + (p[0] * c - p[1] * s) * z * CM); Y.push(it.y + (p[0] * s + p[1] * c) * z * CM); });
      var x0 = Math.min.apply(null, X), y0 = Math.min.apply(null, Y); return [x0, y0, Math.max.apply(null, X) - x0, Math.max.apply(null, Y) - y0];
    }
    if (it.t === 'up') return [it.x - 18 * z, it.y - 20 * z, 36 * z, 22 * z];
    var h = (B(it.t) === 'mover' ? 58 : 48) * z, w = (B(it.t) === 'mover' ? 44 : 38) * z;
    return [it.x - w / 2, it.floor ? it.y - h + 6 * z : it.y - 8 * z, w, h];
  }
  function overlay() {
    var it = byId(sel); if (!it || viewing()) return;
    var k = cv.width / W, px = 1 / css;
    cx.setTransform(k, 0, 0, k, 0, 0);
    cx.lineWidth = 1.6 * px; cx.strokeStyle = '#fff'; cx.setLineDash([6 * px, 4 * px]);
    if (it.t === 'truss') {
      var i = trussInfo(it); cx.save(); cx.translate(it.x1, it.y1); cx.rotate(Math.atan2(i.uy, i.ux));
      var d = DEPTH * it.size / 2 + 5 * px; cx.strokeRect(-5 * px, -d, i.len + 10 * px, d * 2); cx.restore();
    } else {
      var b = bounds(it), q = 4 * px; cx.strokeRect(b[0] - q, b[1] - q, b[2] + 2 * q, b[3] + 2 * q);
    }
    handles(it).forEach(function (h) {
      if (h.k === 'aim' && !moving) { var p = pivot(it); cx.globalAlpha = 0.5; cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(h.x, h.y); cx.stroke(); cx.globalAlpha = 1; }
      cx.setLineDash([]); cx.beginPath(); cx.arc(h.x, h.y, 9 * px, 0, 7); if (h.k === 'aim') { cx.strokeStyle = '#1B1204'; cx.lineWidth = 6 * px; cx.stroke(); cx.strokeStyle = '#F2A93B'; cx.lineWidth = 3 * px; cx.stroke(); } else { cx.fillStyle = '#F2A93B'; cx.fill(); cx.strokeStyle = '#1B1204'; cx.lineWidth = 2 * px; cx.stroke(); }
      cx.strokeStyle = '#fff'; cx.lineWidth = 1.6 * px; cx.setLineDash([6 * px, 4 * px]);
    });
    cx.setLineDash([]);
  }
  var queued = false;
  function draw() { if (!queued) { queued = true; requestAnimationFrame(frame); } }
  function frame(ts) {
    queued = false; if (!look || !photo) return;
    if (!t0) t0 = ts;
    if (mark) { mark.seats ? drawSeats() : mark.posts ? drawPosts() : drawMark(); return; }
    if (showing && fade) { if (pace) { pace.n++; pace.ms += Math.min(500, ts - pace.at); } else pace = { n: 0, ms: 0 }; pace.at = ts; }   // a slow computer gets a slightly softer picture and a smoother fade
    else if (pace) { if (pace.n > 3 && pace.ms / pace.n > 45 && showMax > 1000) { showMax = Math.max(1000, Math.round(Math.min(showMax, cv.width) * 0.7)); setTimeout(fit, 0); } pace = null; }
    if (fade) { if (!fade.t0) fade.t0 = ts; var fk = Math.min(1, (ts - fade.t0) / fade.ms); fade.k = fk * fk * (3 - 2 * fk); if (fk >= 1) { fade = null; setTimeout(draw, 60); } }
    if (seat) seatFrame(moving ? (ts - t0) / 1000 : null);
    else { compose(cx, cv.width, cv.height, layers, moving ? (ts - t0) / 1000 : null); overlay(); }
    if (moving || fade) draw(); else if (rolling()) setTimeout(draw, 24);
  }
  function fit() {
    if (!look) return;
    var phone = window.innerWidth <= 900, maxH = showing ? window.innerHeight : Math.max(220, window.innerHeight * (phone ? 0.46 : 0.74));
    var w = Math.min(showing ? window.innerWidth : holder.clientWidth, maxH * look.w / look.h), h = w * look.h / look.w;
    var v = $('sd-view'); v.style.width = w + 'px'; v.style.height = h + 'px';
    var zw = w * view.z, zh = h * view.z;
    view.x = clamp(view.x, 0, W - W / view.z); view.y = clamp(view.y, 0, H() - H() / view.z); css = zw / W;
    cv.style.width = zw + 'px'; cv.style.height = zh + 'px'; cv.style.left = -view.x * css + 'px'; cv.style.top = -view.y * css + 'px';
    var dpr = Math.min(window.devicePixelRatio || 1, 2), pw = Math.round(Math.min(view.z > 1 ? 2600 : showing ? showMax : 1600, zw * dpr)), ph = Math.round(pw * look.h / look.w);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    $('sd-zout').disabled = $('sd-zfit').disabled = view.z <= 1; $('sd-zin').disabled = view.z >= 8;
    draw();
  }
  new ResizeObserver(fit).observe(holder); window.addEventListener('resize', fit);

  /* ---------- show mode: nothing on the screen but the stage. Click, space or the arrows fade to the next scene. ---------- */
  var showing = false, showMax = 2200, pace = null, idle = null, capT = null, wasView = null;
  function startShow() {
    if (!look || mark || showing) return; showing = true; sel = null; refresh(); wasView = view; view = { z: 1, x: 0, y: 0 }; document.body.classList.add('sd-showing'); if (document.activeElement) document.activeElement.blur();
    var r = document.documentElement; if (r.requestFullscreen) { var p = r.requestFullscreen(); if (p && p.catch) p.catch(function () {}); }
    fit(); wake(); caption((look.scenes || []).length > 1 ? 'Click or press space for the next scene. Esc to leave.' : 'Press Esc to leave.', 4500);
  }
  function endShow() {
    if (!showing) return; showing = false; clearTimeout(idle); clearTimeout(capT); $('sd-cap').textContent = ''; document.body.classList.remove('sd-showing', 'sd-awake'); view = wasView; if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    fit(); refresh(); $('sd-show-b').focus({ preventScroll: true });
  }
  function caption(t, ms) { var c = $('sd-cap'); c.textContent = t; c.classList.add('on'); clearTimeout(capT); capT = setTimeout(function () { c.classList.remove('on'); }, ms || 2200); }
  function wake() { document.body.classList.add('sd-awake'); clearTimeout(idle); idle = setTimeout(function () { document.body.classList.remove('sd-awake'); }, 2500); }
  function nextScene(d) { var l = look.scenes || [], i = l.findIndex(function (q) { return q.id === look.scene; }); if (l.length > 1) showScene(l[(i + d + l.length) % l.length]); }
  function showScene(q) { if (!q || q.id === look.scene) return; goScene(q.id); caption(q.name); }
  $('sd-show-b').onclick = startShow; $('sd-show-x').onclick = function (e) { e.stopPropagation(); endShow(); };
  document.querySelector('.sd-stick').addEventListener('click', function (e) { if (showing && !e.target.closest('#sd-show-x')) nextScene(1); });
  document.addEventListener('pointermove', function (e) { if (showing && (e.movementX || e.movementY || e.pointerType !== 'mouse')) wake(); });
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement) endShow(); });
  document.addEventListener('keydown', function (e) {
    if (!showing) return; e.stopImmediatePropagation(); var k = e.key; if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'Escape') endShow(); else if (k === ' ' || k === 'Enter' || k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown') { e.preventDefault(); if (!e.repeat) nextScene(1); }
    else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp' || k === 'Backspace') { e.preventDefault(); if (!e.repeat) nextScene(-1); } else if (/^[1-9]$/.test(k)) showScene((look.scenes || [])[k - 1]);
  });

  function zoomAt(z, x, y) {           // keep the spot under the pointer where it is
    z = clamp(z, 1, 8); var kx = (x - view.x) * view.z / z, ky = (y - view.y) * view.z / z;
    view.x = x - kx; view.y = y - ky; view.z = z; fit();
  }
  function zoomMid(k) { zoomAt(view.z * k, view.x + W / view.z / 2, view.y + H() / view.z / 2); }
  function zoomStage() {
    if (!look.stage) { view = { z: 1, x: 0, y: 0 }; fit(); return; }
    var q = look.stage.q, f = floor(look.stage), u = perCm(f.my), x0 = Math.min(q[0][0], q[3][0]) - 60 * u, x1 = Math.max(q[1][0], q[2][0]) + 60 * u, y0 = f.by - 620 * u, y1 = f.fy + 110 * u;
    look.items.forEach(function (i) { y0 = Math.min(y0, (i.t === 'truss' ? Math.min(i.y1, i.y2) : i.y) - 40 * i.size); });
    y0 = Math.max(0, y0); y1 = Math.min(H(), y1);
    view.z = clamp(Math.min(W / (x1 - x0), H() / (y1 - y0)), 1, 8); view.x = (x0 + x1) / 2 - W / view.z / 2; view.y = (y0 + y1) / 2 - H() / view.z / 2; fit();
  }
  $('sd-zin').onclick = function () { zoomMid(1.5); }; $('sd-zout').onclick = function () { zoomMid(1 / 1.5); };
  $('sd-zfit').onclick = function () { view = { z: 1, x: 0, y: 0 }; fit(); };
  cv.addEventListener('wheel', function (e) { if (!look || showing || seat || picking || !(e.ctrlKey || e.metaKey)) return; e.preventDefault(); var p = world(e); zoomAt(view.z * Math.exp(-e.deltaY * 0.004), p.x, p.y); }, { passive: false });

  /* ---------- marking the stage ---------- */
  function startMark() {
    if (!look) return; seat = null; picking = false;
    var h = H(); sel = null; view = { z: 1, x: 0, y: 0 };
    mark = look.stage ? JSON.parse(JSON.stringify(look.stage)) : { q: [[W * 0.16, h * 0.7], [W * 0.84, h * 0.7], [W * 0.88, h * 0.8], [W * 0.12, h * 0.8]], ph: h * 0.16 };
    fit(); refresh();
  }
  function endMark(keep) {
    if (keep) {
      look.stage = mark; mark = null;
      Object.keys(last).forEach(function (t) { last[t].k = 1; });
      look.items.forEach(function (it) {
        if (it.t === 'truss') { it.size = clamp(trueSize('truss'), 0.03, 3); return; }
        if (!floats(it.t) && !(GEAR[it.t] && GEAR[it.t].o) && (GEAR[it.t] || it.t === 'up' || it.floor)) { var p = onStage(it.x, it.y); it.x = p.x; it.y = p.y; }
        var c0 = GEAR[it.t] ? null : pivot(it); it.size = clamp(trueSize(it.t, it.y), 0.03, 3);
        if (it.land === 'floor' && it.t !== 'house') { var e = onStage(c0.x + it.ax, c0.y + it.ay), c = pivot(it); it.ax = e.x - c.x; it.ay = e.y - c.y; eachScene(it.id, function (q) { if (q.land !== 'floor' || q.ax == null) return; var t = onStage(c0.x + q.ax, c0.y + q.ay); q.ax = t.x - c.x; q.ay = t.y - c.y; }); }
      });
      place(); commit(); zoomStage();
    } else { mark = null; fit(); }
    refresh();
  }
  function markPoints() {
    var f = floor(mark), a = mark.q.map(function (p, i) { return { i: i, x: p[0], y: p[1] }; });
    a.push({ i: 4, x: f.cx, y: f.my - mark.ph }); return a;
  }
  function drawMark() {
    var k = cv.width / W, px = 1 / css, q = mark.q, f = floor(mark), u = mark.ph / 175;
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; cx.drawImage(photo, 0, 0, cv.width, cv.height);
    cx.setTransform(k, 0, 0, k, 0, 0); cx.beginPath(); q.forEach(function (p, i) { i ? cx.lineTo(p[0], p[1]) : cx.moveTo(p[0], p[1]); }); cx.closePath();
    cx.fillStyle = 'rgba(242,169,59,.32)'; cx.fill(); cx.strokeStyle = '#1B1204'; cx.lineWidth = 5 * px; cx.stroke(); cx.strokeStyle = '#F2A93B'; cx.lineWidth = 2.5 * px; cx.stroke();
    cx.save(); cx.translate(f.cx, f.my); cx.scale(u, u); GEAR.person.d(cx, '#3d9bff'); cx.restore();
    markPoints().forEach(function (p) { cx.beginPath(); cx.arc(p.x, p.y, 10 * px, 0, 7); cx.fillStyle = p.i === 4 ? '#3d9bff' : '#F2A93B'; cx.fill(); cx.strokeStyle = '#fff'; cx.lineWidth = 2.5 * px; cx.stroke(); });
  }
  function markHit(p, touch) { if (mark.seats) return seatHit(p, touch); if (mark.posts) return postHit(p, touch); var d0 = (touch ? 28 : 18) / css, b = null; markPoints().forEach(function (h) { var d = Math.hypot(h.x - p.x, h.y - p.y); if (d < d0) { d0 = d; b = h; } }); return b; }
  function markMove(i, p) {
    if (mark.seats) { seatMove(i, p); return; } if (mark.posts) { postMove(i, p); return; }
    var h = H(), q = mark.q, x = clamp(p.x, 0, W), y = clamp(p.y, 0, h), gap = 4;
    if (i === 4) { mark.ph = clamp(floor(mark).my - y, 6, h); $('sd-ph').value = mark.ph / h * 100; return; }
    if (i === 0 || i === 3) x = Math.min(x, q[i === 0 ? 1 : 2][0] - 40); else x = Math.max(x, q[i === 1 ? 0 : 3][0] + 40);
    if (i < 2) y = Math.min(y, q[3 - i][1] - gap); else y = Math.max(y, q[3 - i][1] + gap);
    q[i][0] = x; q[i][1] = y;
  }
  $('sd-ph').addEventListener('input', function () { if (mark) { mark.ph = Math.max(6, H() * this.value / 100); draw(); } });
  $('sd-mark-ok').onclick = function () { endMark(true); }; $('sd-mark-no').onclick = function () { endMark(false); }; $('sd-mark-go').onclick = startMark;

  /* ---------- people in the seats: mark each block of chairs once, then fill or empty it in any scene.
     q: the tops of the chair backs (far row left, far row right, near row right, near row left); w: how wide one chair is on the far and near row, when it is not simply the row split evenly. ---------- */
  function seatRows(s) {
    var out = [], q = s.q, w0 = s.w ? s.w[0] : (q[1][0] - q[0][0]) / s.n, w1 = s.w ? s.w[1] : (q[2][0] - q[3][0]) / s.n;
    for (var r = 0; r < s.rows; r++) {
      var f = s.rows > 1 ? r / (s.rows - 1) : 0, w = 1 / mix(1 / w0, 1 / w1, f), t = Math.abs(w1 - w0) > 0.01 ? (w - w0) / (w1 - w0) : f;
      var a = [mix(q[0][0], q[3][0], t), mix(q[0][1], q[3][1], t)], b = [mix(q[1][0], q[2][0], t), mix(q[1][1], q[2][1], t)], n = s.w ? Math.max(1, Math.round((b[0] - a[0]) / w)) : s.n;
      out.push({ a: a, b: b, w: w, n: n, r: r });
    }
    return out;
  }
  function drawCrowd(g, secs, full) {
    var rows = []; secs.forEach(function (s, i) { seatRows(s).forEach(function (r) { r.s = i; r.posts = look.posts || s.posts || []; rows.push(r); }); });
    rows.sort(function (p, q) { return p.a[1] - q.a[1]; }).forEach(function (r) {
      g.save(); r.posts.forEach(function (p) { if (r.a[1] < p[2]) { g.beginPath(); g.rect(-50, -50, W + 100, H() + 100); g.rect(p[0], 0, p[1] - p[0], p[2]); g.clip('evenodd'); } });
      for (var i = 0; i < r.n; i++) {
        var h = window.StageGear.dice(r.s * 7919 + r.r * 131 + i * 17), k = (i + 0.5) / r.n, x = mix(r.a[0], r.b[0], k), y = mix(r.a[1], r.b[1], k), z = r.w / 52; if (h() > full || x < -r.w || x > W + r.w || y > H() + r.w) continue;
        g.save(); g.translate(x, y); g.scale(z, z); window.StageGear.seated(g, h); g.restore();
      }
      g.restore();
    });
  }
  function crowdOn() { return !!(look.crowd && look.seats && look.seats.length); }
  function crowdLayer(store, w, h) {   // the people alone, and the same shapes in black for what they hide
    if (!crowdOn()) return null; var key = JSON.stringify(look.seats) + JSON.stringify(look.posts || 0) + look.full + w + 'x' + h;
    if (store.crowdKey !== key) {
      store.crowdKey = key; var c = store.crowd = newCanvas(w, h), g = c.getContext('2d'), d = store.crowdCut = newCanvas(w, h), e = d.getContext('2d'); g.scale(w / W, w / W); drawCrowd(g, look.seats, look.full == null ? 1 : look.full);
      e.drawImage(c, 0, 0); e.globalCompositeOperation = 'source-in'; e.fillStyle = '#000'; e.fillRect(0, 0, w, h);
    }
    return store;
  }
  function startSeats() {
    if (!look) return; seat = null; picking = false; var h = H(), f = look.stage ? floor(look.stage).fy : h * 0.75, y0 = Math.min(f + h * 0.03, h * 0.85);
    sel = null; view = { z: 1, x: 0, y: 0 }; mark = { seats: look.seats && look.seats.length ? JSON.parse(JSON.stringify(look.seats)) : [newSeats(y0)], at: 0 }; fit(); refresh();
  }
  function newSeats(y) { var h = H(), f = y == null ? h * 0.8 : y; return { q: [[W * 0.32, f], [W * 0.68, f], [W * 0.78, Math.min(h - 8, f + (h - f) * 0.8)], [W * 0.22, Math.min(h - 8, f + (h - f) * 0.8)]], rows: 6, n: 10 }; }
  function endSeats(keep) { if (keep) { look.seats = mark.seats; look.crowd = look.seats.length > 0; mark = null; commit(); } else mark = null; fit(); refresh(); }
  function showSeats() {
    var on = !!(mark && mark.seats); hide('sd-seatbox', !on); if (!on) return; var s = mark.seats[mark.at]; hide('sd-seat-one', !s); $('sd-seat-t').textContent = mark.seats.length ? 'Block ' + (mark.at + 1) + ' of ' + mark.seats.length + '. ' + (mark.seats.length > 1 ? 'Tap another block to work on it.' : 'Add a block for each section of chairs.') : 'No seats marked.'; if (!s) return;
    $('sd-rows').value = s.rows; $('sd-rows-v').textContent = s.rows; $('sd-cols').value = s.w ? seatRows(s)[0].n : s.n; $('sd-cols-v').textContent = $('sd-cols').value;
  }
  function drawSeats() {
    var k = cv.width / W, px = 1 / css; cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; cx.drawImage(photo, 0, 0, cv.width, cv.height); cx.setTransform(k, 0, 0, k, 0, 0);
    cx.globalAlpha = 0.8; drawCrowd(cx, mark.seats, 1); cx.globalAlpha = 1;
    mark.seats.forEach(function (s, i) {
      cx.beginPath(); s.q.forEach(function (p, j) { j ? cx.lineTo(p[0], p[1]) : cx.moveTo(p[0], p[1]); }); cx.closePath(); cx.strokeStyle = '#1B1204'; cx.lineWidth = 5 * px; cx.stroke(); cx.strokeStyle = i === mark.at ? '#F2A93B' : '#8b919c'; cx.lineWidth = 2.5 * px; cx.stroke();
      if (i === mark.at) s.q.forEach(function (p) { cx.beginPath(); cx.arc(clamp(p[0], 8, W - 8), clamp(p[1], 8, H() - 8), 10 * px, 0, 7); cx.fillStyle = '#F2A93B'; cx.fill(); cx.strokeStyle = '#fff'; cx.lineWidth = 2.5 * px; cx.stroke(); });
    });
  }
  function seatHit(p, touch) {
    var s = mark.seats[mark.at], d0 = (touch ? 28 : 18) / css, b = null; if (s) s.q.forEach(function (q, i) { var x = clamp(q[0], 8, W - 8), y = clamp(q[1], 8, H() - 8), d = Math.hypot(x - p.x, y - p.y); if (d < d0) { d0 = d; b = { i: i, x: x, y: y }; } }); if (b) return b;
    for (var i = 0; i < mark.seats.length; i++) { var q = mark.seats[i].q, t = (p.y - q[0][1]) / (q[3][1] - q[0][1] || 1); if (i !== mark.at && t > -0.1 && t < 1.1 && p.x > mix(q[0][0], q[3][0], t) && p.x < mix(q[1][0], q[2][0], t)) { mark.at = i; showSeats(); draw(); return null; } } return null;
  }
  function seatMove(i, p) { var s = mark.seats[mark.at], q = s.q, x = clamp(p.x, 0, W), y = clamp(p.y, 0, H()); delete s.w; if (i === 0 || i === 3) x = Math.min(x, q[i === 0 ? 1 : 2][0] - 20); else x = Math.max(x, q[i === 1 ? 0 : 3][0] + 20); if (i < 2) y = Math.min(y, q[3 - i][1] - 3); else y = Math.max(y, q[3 - i][1] + 3); q[i] = [x, y]; }
  function cleanSeats(l, h) {
    var num = function (v, a, b) { return typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : null; };
    return (Array.isArray(l) ? l : []).slice(0, 12).map(function (s) {
      if (!s || !Array.isArray(s.q) || s.q.length !== 4) return null; var q = s.q.map(function (p) { return Array.isArray(p) ? [num(p[0], -W, 2 * W), num(p[1], -h, 2 * h)] : [null, null]; }), o = { q: q, rows: Math.round(num(s.rows, 1, 40) || 1), n: Math.round(num(s.n, 1, 60) || 1) };
      if (q.some(function (p) { return p[0] == null || p[1] == null; }) || q[1][0] <= q[0][0] || q[2][0] <= q[3][0]) return null;
      if (Array.isArray(s.w) && num(s.w[0], 4, 600) && num(s.w[1], 4, 600)) o.w = [num(s.w[0], 4, 600), num(s.w[1], 4, 600)];
      if (Array.isArray(s.posts)) o.posts = s.posts.slice(0, 10).filter(function (p) { return Array.isArray(p) && p.length === 3 && p.every(function (v) { return num(v, -W, 2 * W) != null; }); }).map(function (p) { return p.map(Number); });
      return o;
    }).filter(Boolean);
  }
  $('sd-rows').addEventListener('input', function () { mark.seats[mark.at].rows = +this.value; showSeats(); draw(); });
  $('sd-cols').addEventListener('input', function () { var s = mark.seats[mark.at]; delete s.w; s.n = +this.value; showSeats(); draw(); });
  $('sd-seat-add').onclick = function () { if (mark.seats.length >= 12) return; mark.seats.push(newSeats()); mark.at = mark.seats.length - 1; showSeats(); draw(); };
  $('sd-seat-del').onclick = function () { mark.seats.splice(mark.at, 1); mark.at = Math.max(0, mark.at - 1); showSeats(); draw(); };
  $('sd-seat-ok').onclick = function () { endSeats(true); }; $('sd-seat-no').onclick = function () { endSeats(false); }; $('sd-seat-go').onclick = startSeats;
  $('sd-crowd').onclick = function () { if (!look.seats || !look.seats.length) { startSeats(); return; } look.crowd = !look.crowd; commit(); };

  /* ---------- the view from a seat. The photo shows the room from one spot, so everything is placed in the room first
     (across, up and away from the camera, in cm) and then drawn again from the chair. The same drawing code does the stage: it is handed a copy
     of the look whose places have been worked out for the new view. Distances are estimates from the marked stage and seats. ---------- */
  var seat = null, picking = false, seatLayers = {}, seatBg = {}, EYE = 38, STAGE = -28, FLOOR = -85;   // heights in cm from the tops of the chair backs
  function allPosts() { if (look.posts) return look.posts; var out = [], got = {}; (look.seats || []).forEach(function (s) { (s.posts || []).forEach(function (p) { var k = p.join(); if (!got[k]) { got[k] = 1; out.push(p); } }); }); return out; }
  function roomOf() {                  // the camera that took the photo: horizon, height, lens, and how big a cm is at each depth of the stage
    var f = floor(look.stage), sb = perCm(f.by), sf = perCm(f.fy), rows = [], r = { cx: W / 2 };
    (look.seats || []).forEach(function (s) { var q = seatRows(s), a = q[0], b = q[q.length - 1]; if (q.length > 1) rows.push({ y0: (a.a[1] + a.b[1]) / 2, y1: (b.a[1] + b.b[1]) / 2, s0: a.w / 52, s1: b.w / 52, n: q.length }); });
    var big = rows.filter(function (q) { return q.y1 - q.y0 > 8 && q.s1 > q.s0 * 1.08; }).sort(function (a, b) { return (b.y1 - b.y0) - (a.y1 - a.y0); })[0];
    if (big) {
      var m = (big.s1 - big.s0) / (big.y1 - big.y0); r.yh = big.y0 - big.s0 / m; r.h = 1 / m; r.F = clamp((big.n - 1) * 95 / (1 / big.s0 - 1 / big.s1), W * 0.5, W * 1.8);
      var g = function (y) { return (y - r.yh) / (r.h - STAGE); }, a = g(f.fy) / sf, b = g(f.by) / sb;
      if (a > 0.6 && a < 1.8 && b > 0.6 && b < 1.8) { sf = Math.min(g(f.fy), big.s0 * 0.92); sb = Math.min(g(f.by), sf * 0.97); }
    } else {
      var d = f.fy - f.by, k = d > 3 ? (sf - sb) / d : 0; k = clamp(k, sf / (H() * 0.6), sf / Math.max(12, d * 1.6)); r.yh = f.fy - sf / k; r.h = 1 / k + STAGE; r.F = W * 0.75;
      if (sb > sf * 0.97) sb = sf * 0.97;
    }
    r.h = Math.max(r.h, 40); r.sb = sb; r.sf = sf; r.zb = r.F / sb; r.zf = r.F / sf; r.f = f;
    // the stage floor stays level in the room, whatever the marks say
    r.s = function (d) { return r.F / mix(r.zf, r.zb, d); };
    r.at = function (x, y, d) { var s = r.s(d), y0 = mix(f.fy, f.by, d); return { x: (x - r.cx) / s, y: STAGE + (y0 - y) / s, z: r.F / s, s: s }; };
    var q = look.stage.q; r.l = [(q[3][0] - r.cx) / sf, (q[0][0] - r.cx) / sb]; r.r = [(q[2][0] - r.cx) / sf, (q[1][0] - r.cx) / sb];
    r.seat = function (x, y) { var z = r.F * r.h / Math.max(2, y - r.yh); return { x: (x - r.cx) * z / r.F, z: z }; };
    r.posts = allPosts().map(function (p) { var s = Math.max(0.05, (p[2] - r.yh) / (r.h - FLOOR)), z = r.F / s; return { x0: (p[0] - r.cx) / s, x1: (p[1] - r.cx) / s, z: Math.min(z, r.zf - 30), p: p }; });
    return r;
  }
  function eyeOf(r) {                  // where you sit and which way you look
    var e = { x: seat.x, z: seat.z }, tx = (r.l[0] + r.r[0]) / 2, tz = mix(r.zf, r.zb, 0.5), t = Math.atan2(tx - e.x, tz - e.z) + seat.turn;
    e.t = t; e.sx = Math.sin(t); e.cz = Math.cos(t); var top = 0;
    look.items.forEach(function (i) { if (i.hide) return; var d = i.t === 'house' ? 0 : depthOf(i), y = i.t === 'truss' ? Math.min(i.y1, i.y2) : i.y - (GEAR[i.t] ? turnedSize(i).h * CM * i.size : 0); top = Math.max(top, i.t === 'house' ? 0 : r.at(0, y, d).y); });
    var F = W * 1.7, t0 = Math.atan2(tx - e.x, tz - e.z);
    [[r.l[0], r.zf], [r.r[0], r.zf], [r.l[1], r.zb], [r.r[1], r.zb]].forEach(function (c) { var a = Math.atan2(c[0] - e.x, c[1] - e.z) - t0; F = Math.min(F, W * 0.47 / Math.max(0.05, Math.tan(Math.min(1.4, Math.abs(a))))); });
    e.yh = H() * 0.66; F = Math.min(F, (e.yh - H() * 0.04) / Math.max(0.05, (top - EYE) / Math.max(60, mix(r.zf, r.zb, 0.4) - e.z))); e.F = Math.max(F, W * 0.42);
    e.see = function (p) { var dx = p.x - e.x, dz = p.z - e.z, c = dx * e.sx + dz * e.cz, a = dx * e.cz - dz * e.sx, k = Math.max(c, 25); return { x: W / 2 + e.F * a / k, y: e.yh - e.F * ((p.y || 0) - EYE) / k, s: e.F / k, c: c }; };
    return e;
  }
  function seatLook(r, e) {            // the look, moved to where everything is from this chair
    var v = Object.assign({}, look), S = look.stage, n = 0; v.photo = 'seat' + e.key; v.crowd = false; v.seats = [];
    function spin(p) { var a = Math.atan2(p.x - e.x, p.z - e.z) - Math.atan2(p.x, p.z); return a * 180 / Math.PI; }
    v.items = look.items.map(function (it0) {
      var it = Object.assign({}, it0), d = it.t === 'house' ? 0 : depthOf(it), p, q;
      if (it.t === 'truss') { var a = e.see(r.at(it.x1, it.y1, d)), b = e.see(r.at(it.x2, it.y2, d)); it.x1 = a.x; it.y1 = a.y; it.x2 = b.x; it.y2 = b.y; it.size *= (a.s + b.s) / 2 / r.s(d); return it; }
      if (GEAR[it.t]) { p = r.at(it.x, it.y, d); q = e.see(p); it.x = q.x; it.y = q.y; it.size *= q.s / p.s; if (GEAR[it.t].d3) it.yaw = (it.yaw || 0) - spin(p); it.ax = it0.ax; return it; }
      var c = pivot(it), z = it.size, end = [it.ax, it.ay]; p = r.at(c.x, c.y, d); q = e.see(p); it.size *= q.s / p.s; if (q.c < 40) { it.hide = true; return it; }
      [['ax', 'ay', it.land]].forEach(function () {
        var x = c.x + end[0], y = c.y + end[1], w;
        if (it.t === 'house' && it.land !== 'air') { var up = r.at(c.x, c.y, 0).y, dir = end[1] > 1 ? end[0] / end[1] : 0; w = { x: p.x + dir * (up - FLOOR), y: FLOOR, z: p.z }; }
        else if (it.land === 'floor') w = Object.assign(r.at(x, y, clamp((r.f.fy - y) / (r.f.fy - r.f.by || 1), 0, 1)), { y: STAGE });
        else w = r.at(x, y, it.land === 'wall' ? 1 : d);
        var o = e.see(w); it.x = q.x; it.y = q.y; var k = pivot(it); it.y += q.y - k.y; it.x += q.x - k.x; it.ax = o.x - q.x; it.ay = o.y - q.y;
        // keep the pool as wide as it really is on what it lands on
        var was = Math.hypot(end[0], end[1]) / Math.max(0.35, Math.hypot(end[0], end[1]) ? Math.abs(1) : 1), now = Math.hypot(it.ax, it.ay) || 1, sz = r.F / w.z; it.spread = clamp(it.spread * was / sz * o.s / now, 0.02, 3);
      });
      return it;
    });
    var B0 = function (x, d) { var p = e.see({ x: x, y: STAGE, z: d ? r.zb : r.zf }); return [p.x, p.y]; };
    v.stage = { q: [B0(r.l[1], 1), B0(r.r[1], 1), B0(r.r[0], 0), B0(r.l[0], 0)], ph: S.ph };
    var mid = e.see({ x: (r.l[0] + r.r[0]) / 2, y: STAGE, z: (r.zf + r.zb) / 2 }); v.stage.ph = S.ph * mid.s / r.s(0.5); return v;
  }
  function photoPixels() {             // a small copy of the photo with the columns painted out: they are put back where they really stand
    if (seatBg.of === photo && seatBg.pk === JSON.stringify(allPosts())) return seatBg;
    var w = 1400, h = Math.round(w * look.h / look.w), c = newCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(photo, 0, 0, w, h);
    var im = g.getImageData(0, 0, w, h), D = im.data, k = w / W, tone = function (x, y, ww, hh) { var a = [0, 0, 0], n = 0; for (var j = Math.max(0, y | 0); j < Math.min(h, y + hh); j += 2) for (var i = Math.max(0, x | 0); i < Math.min(w, x + ww); i += 2) { var o = (j * w + i) * 4; a[0] += D[o]; a[1] += D[o + 1]; a[2] += D[o + 2]; n++; } return a.map(function (q) { return Math.round(q / (n || 1)); }); };
    var f = floor(look.stage), posts = allPosts(), cols = posts.map(function (p) { return tone(mix(p[0], p[1], 0.3) * k, p[2] * k * 0.45, (p[1] - p[0]) * k * 0.4, p[2] * k * 0.4); });
    seatBg = { of: photo, pk: JSON.stringify(posts), w: w, h: h, k: k, D: D, cols: cols, lip: tone(W * 0.3 * k, (f.fy + 3) * k, W * 0.4 * k, 6), low: tone(0, h * 0.8, w, h * 0.2) };
    posts.forEach(function (p) {
      var a = Math.round(p[0] * k) - 4, b = Math.round(p[1] * k) + 4; for (var y = 0; y < h; y++) for (var x = Math.max(0, a); x <= Math.min(w - 1, b); x++) for (var q = 0; q < 3; q++) {
        var l = a > 0 ? D[(y * w + a) * 4 + q] : D[(y * w + Math.min(w - 1, b)) * 4 + q], m = b < w ? D[(y * w + Math.min(w - 1, b)) * 4 + q] : l; D[(y * w + x) * 4 + q] = l + (m - l) * (x - a) / (b - a); }
    });
    return seatBg;
  }
  function seatRoom(r, e) {            // the empty room from the chair: back wall, stage floor, stage front and the floor of the hall
    var s = photoPixels(), w = 1100, h = Math.round(w * look.h / look.w), c = newCanvas(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), O = im.data, D = s.D, u = W / w, yb = r.f.by, yf = r.f.fy;
    function pick(x, y, o, dim) {
      x = x * s.k - 0.5; y = y * s.k - 0.5; var out = x < 0 ? -x : x > s.w - 1 ? x - s.w + 1 : 0; if (y < 0) out += -y; dim *= 1 / (1 + out / 160); x = clamp(x, 0, s.w - 1.01); y = clamp(y, 0, s.h - 1.01);
      var i = x | 0, j = y | 0, fx = x - i, fy = y - j, a = (j * s.w + i) * 4, b = a + s.w * 4; for (var q = 0; q < 3; q++) O[o + q] = ((D[a + q] * (1 - fx) + D[a + 4 + q] * fx) * (1 - fy) + (D[b + q] * (1 - fx) + D[b + 4 + q] * fx) * fy) * dim;
    }
    for (var i = 0; i < w; i++) {
      var xc = (i * u - W / 2) / e.F, dx = e.sx + e.cz * xc, dz = e.cz - e.sx * xc, tb = dz > 0.02 ? (r.zb - e.z) / dz : 0, tf = dz > 0.02 ? (r.zf - e.z) / dz : 0, wx = e.x + tb * dx, fx = e.x + tf * dx, on = tf > 0 && fx > r.l[0] && fx < r.r[0];
      for (var j = 0; j < h; j++) {
        var o = (j * w + i) * 4, yc = (e.yh - j * u) / e.F; O[o + 3] = 255; if (!tb) { O[o] = s.low[0] * 0.3; O[o + 1] = s.low[1] * 0.3; O[o + 2] = s.low[2] * 0.3; continue; }
        var Y = EYE + tb * yc, t;
        if (yc < 0 && on && EYE + tf * yc >= STAGE && Y < STAGE) { t = (STAGE - EYE) / yc; var d = clamp((e.z + t * dz - r.zf) / (r.zb - r.zf), 0, 1); pick(r.cx + (e.x + t * dx) * r.s(d), mix(yf, yb, d), o, 1); }
        else if (Y >= STAGE) pick(r.cx + wx * r.sb, yb - (Y - STAGE) * r.sb, o, 1);
        else { var Q = EYE + tf * yc, col = on && Q > FLOOR ? s.lip : s.low, m = on && Q > FLOOR ? 0.9 : 0.55; O[o] = col[0] * m; O[o + 1] = col[1] * m; O[o + 2] = col[2] * m; }
      }
    }
    g.putImageData(im, 0, 0); return c;
  }
  function seatFront(r, e, w, h) {     // what stands between you and the stage: chairs, people and columns
    var c = newCanvas(w, h), g = c.getContext('2d'), s = photoPixels(), list = [], full = look.full == null ? 1 : look.full; g.scale(w / W, w / W);
    (look.seats || []).forEach(function (b, bi) {
      seatRows(b).forEach(function (q) {
        for (var i = 0; i < q.n; i++) {
          var k = (i + 0.5) / q.n, p = r.seat(mix(q.a[0], q.b[0], k), mix(q.a[1], q.b[1], k)), v = e.see({ x: p.x, y: 0, z: p.z }), h2 = window.StageGear.dice(bi * 7919 + q.r * 131 + i * 17), there = h2() <= full;
          if (v.c < 60 || p.z > r.zf || v.x < -90 * v.s || v.x > W + 90 * v.s) continue; list.push({ c: v.c, v: v, h: h2, on: crowdOn() && there });
        }
      });
    });
    r.posts.forEach(function (p, i) {
      var t = p.x1 - p.x0, cs = [[p.x0, p.z], [p.x1, p.z], [p.x1, p.z + t], [p.x0, p.z + t]].map(function (q) { return e.see({ x: q[0], y: FLOOR, z: q[1] }); }); if (cs.some(function (q) { return q.c < 30; })) return;
      list.push({ c: (cs[0].c + cs[2].c) / 2, post: cs, col: s.cols[i] });
    });
    list.sort(function (a, b) { return b.c - a.c; }).forEach(function (o) {
      if (o.post) {
        var near = o.post[0].c < o.post[3].c ? 1 : 0, P = o.post, face = function (a, b, m) { var x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x); if (x1 - x0 < 0.3) return; g.fillStyle = 'rgb(' + o.col.map(function (q) { return Math.round(q * m); }).join() + ')'; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(b.x, -5); g.lineTo(a.x, -5); g.closePath(); g.fill(); };
        { var midx = (P[0].x + P[1].x) / 2, mb = (P[2].x + P[3].x) / 2; if (mb > midx) face(P[1], P[2], 0.68); else face(P[3], P[0], 0.68); } if (near) face(P[0], P[1], 1); else face(P[2], P[3], 1); return;
      }
      g.save(); g.translate(o.v.x, o.v.y); g.scale(o.v.s, o.v.s); var m = [Math.round(s.low[0] * 0.62), Math.round(s.low[1] * 0.62), Math.round(s.low[2] * 0.64)];
      if (o.on) { g.save(); window.StageGear.seated(g, o.h); g.restore(); }
      g.fillStyle = 'rgb(' + m.join() + ')'; g.strokeStyle = 'rgb(' + m.map(function (q) { return Math.round(q * 1.6 + 8); }).join() + ')'; g.lineWidth = 1.2; g.beginPath(); if (g.roundRect) g.roundRect(-24.5, 0, 49, 62, [7, 7, 3, 3]); else g.rect(-24.5, 0, 49, 62); g.fill(); g.stroke(); g.restore();
    });
    return c;
  }
  function hiddenBy(r, e, v) {         // what the columns cover from this chair
    var bars = r.posts.map(function (p) { var t = p.x1 - p.x0, x = [], c = 1e9; [[p.x0, p.z], [p.x1, p.z], [p.x1, p.z + t], [p.x0, p.z + t]].forEach(function (q) { var o = e.see({ x: q[0], y: 0, z: q[1] }); x.push(o.x); c = Math.min(c, o.c); }); return { a: Math.min.apply(null, x), b: Math.max.apply(null, x), c: c }; }).filter(function (b) { return b.c > 30 && b.b > 0 && b.a < W; });
    var all = [], some = [], n = {};
    v.items.forEach(function (it, i) {
      var o = look.items[i]; n[o.t] = (n[o.t] || 0) + 1; if (it.hide || o.t === 'gstand' || o.t === 'hazer' || o.t === 'house') return; var a, b;
      if (it.t === 'truss') { a = Math.min(it.x1, it.x2); b = Math.max(it.x1, it.x2); } else { var q = bounds(it); a = q[0]; b = q[0] + q[2]; }
      var cover = bars.reduce(function (m, p) { return m + Math.max(0, Math.min(b, p.b) - Math.max(a, p.a)); }, 0) / Math.max(1, b - a), name = o.label || NAMES[o.t] + ' ' + n[o.t];
      if (cover > 0.65) all.push(name); else if (cover > 0.2) some.push(name);
    });
    return { all: all, some: some, cols: bars.length };
  }
  function seatScene() {               // worked out again only when the chair, the room or the stage changes
    var key = [seat.x, seat.z, seat.turn, JSON.stringify(look.stage), JSON.stringify(look.seats || 0), JSON.stringify(allPosts())].join('|'), r, e;
    if (seat.key !== key || seat.photo !== photo) { r = roomOf(); e = eyeOf(r); seat.top = e.F; seat.r = r; seat.e = e; seat.key = key; seat.photo = photo; seat.n = (seat.n || 0) + 1; e.key = seat.n; seat.bg = seatRoom(r, e); seat.front = null; }
    return seat;
  }
  function composeSeat(g, w, h, store, time) {
    var s = seatScene(), L = look, P = photo, F = fade, v = seatLook(s.r, s.e), fk = [w, h, crowdOn(), look.full].join(); fade = null;
    if (!s.front || s.fk !== fk) { s.front = seatFront(s.r, s.e, w, h); s.fk = fk; }
    s.v = v; try { look = v; photo = s.bg; compose(g, w, h, store, time); } finally { look = L; photo = P; fade = F; }
    var t = store.near && store.near.width === s.front.width && store.near.height === s.front.height ? store.near : store.near = newCanvas(s.front.width, s.front.height), q = t.getContext('2d'), m = 0.07 + 0.93 * L.room;
    q.globalCompositeOperation = 'source-over'; q.globalAlpha = 1; q.clearRect(0, 0, t.width, t.height); q.drawImage(s.front, 0, 0); q.globalCompositeOperation = 'source-atop'; q.fillStyle = 'rgba(4,5,8,' + (1 - m).toFixed(3) + ')'; q.fillRect(0, 0, t.width, t.height); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.drawImage(t, 0, 0, w, h);
  }
  function seatFrame(time) {           // scenes melt into each other here too
    if (!fade) { composeSeat(cx, cv.width, cv.height, seatLayers, time); return; }
    if (!fade.was) { fade.was = newCanvas(cv.width, cv.height); fade.was.getContext('2d').drawImage(cv, 0, 0); fade.now = newCanvas(cv.width, cv.height); composeSeat(fade.now.getContext('2d'), cv.width, cv.height, seatLayers, time); }
    else if (time != null) composeSeat(fade.now.getContext('2d'), cv.width, cv.height, seatLayers, time);
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = 1; cx.drawImage(fade.was, 0, 0, cv.width, cv.height); cx.globalAlpha = fade.k; cx.drawImage(fade.now, 0, 0, cv.width, cv.height); cx.globalAlpha = 1;
  }
  function joinUp(l) { return l.length > 6 ? l.slice(0, 5).join(', ') + ' and ' + (l.length - 5) + ' more' : l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0]; }
  function tellSeat() {
    hide('sd-seatbar', !seat && !picking); hide('sd-seat-nav', !seat); hide('sd-seat-again', !seat); hide('sd-seat-cols', viewing()); if (!seat && !picking) return;
    if (picking) { $('sd-seat-h').textContent = 'Pick a seat'; $('sd-seat-p').textContent = 'Tap a chair in the photo to sit there.'; return; }
    var s = seatScene(), r = s.r, away = Math.max(0, r.zf - seat.z) / 30.48, side0 = (seat.x - (r.l[0] + r.r[0]) / 2) / 30.48, h = hiddenBy(r, s.e, seatLook(r, s.e)), m = [];
    $('sd-seat-h').textContent = 'About ' + Math.round(away) + ' feet from the stage, ' + (Math.abs(side0) < 3 ? 'in the middle' : Math.round(Math.abs(side0)) + ' feet ' + (side0 < 0 ? 'left' : 'right') + ' of the middle');
    if (h.all.length) m.push('Hidden behind a column: ' + joinUp(h.all) + '.'); if (h.some.length) m.push('Partly hidden: ' + joinUp(h.some) + '.');
    $('sd-seat-p').textContent = m.join(' ') || (r.posts.length ? 'No column blocks anything on the stage from here.' : 'If your room has columns, mark them to see what they block.');
  }
  function pickSeat() {
    if (!look || mark) return; if (!look.stage) { startMark(); say('Mark your stage first. Then pick a seat.'); return; }
    seat = null; picking = true; sel = null; view = { z: 1, x: 0, y: 0 }; fade = null; fit(); refresh();
  }
  function leaveSeat() { seat = null; picking = false; seatLayers = {}; fade = null; fit(); refresh(); }
  function sitAt(p) {
    var r = roomOf(), b = null, d0 = 1e9, s;
    (look.seats || []).forEach(function (q) { seatRows(q).forEach(function (o) { for (var i = 0; i < o.n; i++) { var k = (i + 0.5) / o.n, x = mix(o.a[0], o.b[0], k), y = mix(o.a[1], o.b[1], k), d = Math.hypot(x - p.x, (y - p.y) * 2); if (x > -20 && x < W + 20 && d < d0) { d0 = d; b = { x: x, y: y }; } } }); });
    if (p.y < r.f.fy - 2 && !(b && d0 < 40)) { say('Tap a chair in front of the stage.'); return; }
    s = r.seat(b && d0 < 90 ? b.x : p.x, Math.max(r.yh + 4, b && d0 < 90 ? b.y : p.y)); s.z = Math.min(s.z, r.zf - 120); picking = false; seat = { x: s.x, z: s.z, turn: 0 }; if (b && d0 < 90) seat.x += 26;   // look between the two heads in front
    refresh(); cv.focus({ preventScroll: true });
  }
  function shiftSeat(dx, dz) { var r = seat.r || roomOf(), w = Math.max(900, r.r[0] - r.l[0]); seat.z = clamp(seat.z + dz * 95, -2500, r.zf - 120); seat.x = clamp(seat.x + dx * 104, r.l[0] - w * 0.3, r.r[0] + w * 0.3); seat.turn = 0; tellSeat(); draw(); }
  $('sd-seat-b').onclick = function () { seat || picking ? leaveSeat() : pickSeat(); }; $('sd-seat-x').onclick = leaveSeat; $('sd-seat-again').onclick = pickSeat;
  [['f', 0, 1], ['k', 0, -1], ['l', -1, 0], ['r', 1, 0]].forEach(function (q) { $('sd-seat-' + q[0]).onclick = function () { shiftSeat(q[1], q[2]); }; });

  /* ---------- columns in the room, for the view from a seat: [left edge, right edge, where it meets the floor] ---------- */
  function startPosts() { if (!look) return; var p = JSON.parse(JSON.stringify(allPosts())); seat = null; picking = false; sel = null; view = { z: 1, x: 0, y: 0 }; mark = { posts: p.length ? p : [newPost()], at: 0 }; fit(); refresh(); }
  function newPost() { var n = mark && mark.posts ? mark.posts.length : 0, x = W * (0.25 + 0.5 * (n % 2)) + 30 * Math.floor(n / 2); return [x, x + 28, H() * 0.88]; }
  function endPosts(keep) { if (keep) look.posts = mark.posts; mark = null; if (keep) commit(); fit(); pickSeat(); }
  function drawPosts() {
    var k = cv.width / W, px = 1 / css; cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; cx.drawImage(photo, 0, 0, cv.width, cv.height); cx.setTransform(k, 0, 0, k, 0, 0);
    mark.posts.forEach(function (p, i) { var on = i === mark.at; cx.fillStyle = on ? 'rgba(242,169,59,.4)' : 'rgba(139,145,156,.4)'; cx.fillRect(p[0], 0, p[1] - p[0], p[2]); cx.strokeStyle = on ? '#F2A93B' : '#8b919c'; cx.lineWidth = 2 * px; cx.strokeRect(p[0], -5, p[1] - p[0], p[2] + 5);
      if (on) postDots(p).forEach(function (q) { cx.beginPath(); cx.arc(q.x, q.y, 9 * px, 0, 7); cx.fillStyle = '#F2A93B'; cx.fill(); cx.strokeStyle = '#fff'; cx.lineWidth = 2.5 * px; cx.stroke(); }); });
  }
  function postDots(p) { var y = p[2] * 0.6; return [{ i: 0, x: p[0], y: y }, { i: 1, x: p[1], y: y }, { i: 2, x: (p[0] + p[1]) / 2, y: p[2] }]; }
  function postHit(p, touch) {
    var d0 = (touch ? 28 : 18) / css, b = null, o = mark.posts[mark.at]; if (o) postDots(o).forEach(function (q) { var d = Math.hypot(q.x - p.x, q.y - p.y); if (d < d0) { d0 = d; b = q; } }); if (b) return b;
    for (var i = 0; i < mark.posts.length; i++) { var q = mark.posts[i]; if (p.x > q[0] - 6 && p.x < q[1] + 6 && p.y < q[2] + 6) { if (i !== mark.at) { mark.at = i; showPosts(); draw(); } return { i: 3, x: q[0], y: p.y }; } } return null;
  }
  function postMove(i, p) {
    var q = mark.posts[mark.at]; if (!q) return; if (i === 0) q[0] = clamp(p.x, -20, q[1] - 4); else if (i === 1) q[1] = clamp(p.x, q[0] + 4, W + 20); else if (i === 2) { q[2] = clamp(p.y, look.stage ? floor(look.stage).fy + 2 : 20, H() * 1.3); var w = q[1] - q[0]; q[0] = p.x - w / 2; q[1] = p.x + w / 2; } else { var v = q[1] - q[0]; q[0] = clamp(p.x, -20, W + 20 - v); q[1] = q[0] + v; }
  }
  function showPosts() { var on = !!(mark && mark.posts); hide('sd-postbox', !on); if (on) { $('sd-post-t').textContent = mark.posts.length ? 'Column ' + (mark.at + 1) + ' of ' + mark.posts.length + '. Drag the side dots to its edges and the bottom dot to where it meets the floor.' : 'No columns marked.'; $('sd-post-del').disabled = !mark.posts.length; } }
  function cleanPosts(l) { return Array.isArray(l) ? l.slice(0, 20).filter(function (p) { return Array.isArray(p) && p.length === 3 && p.every(function (v) { return typeof v === 'number' && isFinite(v) && Math.abs(v) < 3 * W; }) && p[1] > p[0]; }).map(function (p) { return p.slice(); }) : null; }
  $('sd-seat-cols').onclick = startPosts; $('sd-post-ok').onclick = function () { endPosts(true); }; $('sd-post-no').onclick = function () { endPosts(false); };
  $('sd-post-add').onclick = function () { if (mark.posts.length >= 20) return; mark.posts.push(newPost()); mark.at = mark.posts.length - 1; showPosts(); draw(); };
  $('sd-post-del').onclick = function () { mark.posts.splice(mark.at, 1); mark.at = Math.max(0, mark.at - 1); showPosts(); draw(); };

  /* ---------- changes, undo, saving ---------- */
  function viewing() { return !!(look && look.shared); }   // someone else's look, opened from a link: look, don't touch
  function snap() { return JSON.stringify({ items: look.items, room: look.room, haze: look.haze, stage: look.stage || null, groups: look.groups || {}, scenes: look.scenes || [], scene: look.scene || null, seats: look.seats || [], crowd: !!look.crowd, full: look.full == null ? 1 : look.full, posts: look.posts || null }); }
  var before = '';
  function commit() {                  // call after a finished change
    capture(); var now = snap(); if (now === before) return;
    undo.push(before); if (undo.length > 80) undo.shift(); redo = []; before = now;
    refresh(); save();
  }
  function step(from, to) {
    if (!look || !from.length) return;
    to.push(before); before = from.pop();
    var s = JSON.parse(before); look.items = s.items; look.room = s.room; look.haze = s.haze; look.stage = s.stage; look.groups = s.groups || {}; look.scenes = s.scenes || []; look.scene = s.scene; look.seats = s.seats; look.crowd = s.crowd; look.full = s.full; if (s.posts) look.posts = s.posts; else delete look.posts; fade = null;
    if (!byId(sel)) sel = null;
    refresh(); save();
  }

  var dbp = null;
  function db() {
    return dbp || (dbp = new Promise(function (ok, no) {
      var r = indexedDB.open('stage-designer', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('looks', { keyPath: 'id' }); r.result.createObjectStore('photos'); };
      r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); };
    }));
  }
  function tx(store, mode, fn) {
    return db().then(function (d) {
      return new Promise(function (ok, no) {
        var t = d.transaction(store, mode), r = fn(t.objectStore(store));
        t.oncomplete = function () { ok(r && r.result); }; t.onerror = t.onabort = function () { no(t.error); };
      });
    });
  }
  var saveT = null;
  function status(m, bad) { $('sd-status').textContent = m; $('sd-status').classList.toggle('bad', !!bad); }
  function small(w, q) {
    var hold = fade, c = newCanvas(w, w * look.h / look.w); fade = null; compose(c.getContext('2d'), c.width, c.height, {}, null); fade = hold; return c.toDataURL('image/jpeg', q);
  }
  function thumb() { if (sceneNow()) { look.sceneThumbs = look.sceneThumbs || {}; look.sceneThumbs[look.scene] = small(150, 0.7); showScenes(); } return small(240, 0.7); }
  function saveNow() {
    clearTimeout(saveT); saveT = null; if (!look) return Promise.resolve();
    if (look.demo) { thumb(); status(''); try { localStorage.setItem('sd-last', 'demo'); } catch (e) {} return Promise.resolve(); }   // the demo is never kept, so it always opens fresh
    look.updated = Date.now(); look.thumb = thumb();
    var rec = JSON.parse(JSON.stringify(look));
    return tx('looks', 'readwrite', function (s) { return s.put(rec); }).then(function () {
      try { localStorage.setItem('sd-last', rec.id); } catch (e) {}
      status(window.stageApp ? 'Saved' : 'Saved in this browser');
    }).catch(function () { status('Could not save here. Use "Save design file" to keep it.', true); });
  }
  function save() { if (!look.demo) status('Saving…'); clearTimeout(saveT); saveT = setTimeout(saveNow, fade ? fade.ms + 400 : 500); }
  document.addEventListener('visibilitychange', function () { if (document.hidden && saveT) saveNow(); });
  function dropPhoto(id) {             // forget a photo once no look uses it
    return tx('looks', 'readonly', function (s) { return s.getAll(); }).then(function (all) {
      if (!all.some(function (l) { return l.photo === id; })) return tx('photos', 'readwrite', function (s) { return s.delete(id); });
    }).catch(function () {});
  }

  /* ---------- photos ---------- */
  function readPhoto(blob) {
    return new Promise(function (ok, no) {
      var u = URL.createObjectURL(blob), im = new Image();
      im.onload = function () {
        var k = Math.min(1, 2400 / Math.max(im.naturalWidth, im.naturalHeight));
        if (!im.naturalWidth) { no(new Error('empty')); return; }
        var c = newCanvas(im.naturalWidth * k, im.naturalHeight * k), g = c.getContext('2d');
        g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u); ok(c);
      };
      im.onerror = function () { URL.revokeObjectURL(u); no(new Error('unreadable')); };
      im.src = u;
    });
  }
  function toBlob(c, type, q) { return new Promise(function (ok, no) { c.toBlob(function (b) { b ? ok(b) : no(new Error('blob')); }, type, q); }); }
  function show(l, c, b) { seat = null; picking = false; seatLayers = {};
    look = l; photo = c; photoBlob = b; sel = null; mark = null; fade = null; view = { z: 1, x: 0, y: 0 }; Object.keys(last).forEach(function (t) { last[t].k = 1; }); undo = []; redo = []; before = snap();
    $('sd-empty').hidden = true; $('sd-app').hidden = false; $('sd-name').value = look.name;
    fit(); refresh(); if (!l.stage) startMark();
  }
  function startLook(c, name, stage, demo) {
    return (saveT ? saveNow() : Promise.resolve()).then(function () { return toBlob(c, 'image/jpeg', 0.9); }).then(function (b) {
      var l = { id: uid(), name: name, photo: uid(), w: c.width, h: c.height, items: [], room: 0.4, haze: 0.7, stage: stage || null }; if (demo) l.demo = demo;
      show(l, c, b); if (demo) return saveNow();
      return tx('photos', 'readwrite', function (s) { return s.put(b, l.photo); }).then(saveNow, function () { status('Could not save here. Use "Save design file" to keep it.', true); });
    });
  }
  function say(m) { var n = $('sd-msg'); n.textContent = m; n.hidden = !m; if (showing && m) { caption(m, 4000); n.hidden = true; } clearTimeout(say.t); if (m) say.t = setTimeout(function () { n.hidden = true; }, 9000); }
  function badPhoto() { say('That photo would not open. If it is an iPhone HEIC photo, save it as a JPG first and try again.'); }
  function newFromFile(f) {
    if (!f) return;
    if ($('sd-looks').open) $('sd-looks').close();
    say(''); readPhoto(f).then(function (c) { return startLook(c, (f.name || 'My stage').replace(/\.[^.]*$/, '').slice(0, 60) || 'My stage'); }).catch(badPhoto);
  }
  function changePhoto(f) {
    if (!f || !look) return;
    say(''); readPhoto(f).then(function (c) {
      return toBlob(c, 'image/jpeg', 0.9).then(function (b) {
        var old = look.photo, h0 = H(); look.photo = uid(); look.w = c.width; look.h = c.height;
        var k = H() / h0;
        look.items.forEach(function (i) { if (i.t === 'truss') { i.y1 *= k; i.y2 *= k; } else { i.y *= k; if (i.ay != null) i.ay *= k; eachScene(i.id, function (q) { if (q.ay != null) q.ay *= k; }); } });
        look.stage = null; look.seats = []; look.crowd = false; delete look.posts; (look.scenes || []).forEach(function (q) { q.crowd = false; }); place(); photo = c; photoBlob = b; undo = []; redo = []; before = snap(); startMark();
        return tx('photos', 'readwrite', function (s) { return s.put(b, look.photo); }).then(saveNow).then(function () { dropPhoto(old); });
      });
    }).catch(badPhoto);
  }
  function sampleStage() {             // a plain drawn stage, for trying it without a photo
    var c = newCanvas(1600, 900), g = c.getContext('2d'), gr, i;
    g.fillStyle = '#24262c'; g.fillRect(0, 0, 1600, 900);
    gr = g.createLinearGradient(0, 0, 0, 620); gr.addColorStop(0, '#3b3f48'); gr.addColorStop(1, '#7a7f8a'); g.fillStyle = gr; g.fillRect(0, 0, 1600, 640);
    g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = 3; for (i = 0; i <= 1600; i += 100) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 640); g.stroke(); }
    gr = g.createLinearGradient(0, 640, 0, 800); gr.addColorStop(0, '#6f5a45'); gr.addColorStop(1, '#a58763'); g.fillStyle = gr;
    g.beginPath(); g.moveTo(170, 640); g.lineTo(1430, 640); g.lineTo(1540, 800); g.lineTo(60, 800); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.18)'; for (i = -8; i <= 8; i++) { g.beginPath(); g.moveTo(800 + i * 74, 640); g.lineTo(800 + i * 87, 800); g.stroke(); }
    g.fillStyle = '#4a3b2d'; g.fillRect(60, 800, 1480, 46); g.fillStyle = '#2b2d33'; g.fillRect(0, 846, 1600, 54); g.fillRect(0, 640, 60, 206); g.fillRect(1540, 640, 60, 206);
    return c;
  }

  /* ---------- adding and editing ---------- */
  function make(t, x, y) {
    var l = lastFor(t), it = { id: uid(), t: t, size: newSize(t, y) }, h = H(), st = look.stage, u = st ? perCm(floor(st).my) : 0;
    if (GEAR[t]) { it.x = x; it.y = y; it.rot = 0; if (GEAR[t].c) it.c = GEAR[t].c;
      var q = GEAR[t]; if (q.z) it.z = q.z; if (q.l) it.lvl = 0.9; if (q.v) it.show = q.show;
      if (q.r) {
        var rw = st ? floor(st).mw / (it.size * CM) : W / (it.size * CM), share = { wall: 0.4, screen: 0.26, drape: 0.9, strings: 0.9, roof: 1.12 }[t];
        it.ww = share ? Math.round(clamp(rw * share, 120, { wall: 700, screen: 450, roof: 1600 }[t] || 3000)) : q.r[0]; it.hh = Math.round(t === 'strings' || !share ? q.r[1] : it.ww * q.r[1] / q.r[0]);
        if (t === 'drape' || t === 'roof') it.hh = Math.round(clamp(it.hh, 200, t === 'roof' ? 800 : 480));
      }
      if (q.f) it.y = clamp(y + dims(it).h * CM * it.size / 2, 2, h);
      return it; }
    if (t === 'truss') { var tl = st ? clamp(floor(st).bw * 0.6, 40, W - 20) : 420; it.x1 = clamp(x - tl / 2, 5, W - tl - 5); it.x2 = it.x1 + tl; it.y1 = it.y2 = y; return it; }
    it.x = x; it.y = y; it.c = color; it.lvl = 1; it.spread = l.spread;
    if (t === 'up') { it.ax = 0; it.ay = -(st ? Math.min(330 * u, y) : Math.min(300, h * 0.45)); return it; }
    it.land = 'floor'; it.floor = false; it.ax = 0; it.ay = Math.max(80, h * 0.82 - y - 30);
    if (st) { var c = pivot(it), e = onStage(x, floor(st).my); it.ax = e.x - c.x; it.ay = e.y - c.y; if (it.ay < 20 * u) { it.land = 'air'; it.ax = 0; it.ay = 200 * u; } }
    if (t === 'par') it.face = false;
    if (t === 'house') { it.c = '#ffd9a0'; it.lvl = 0.7; it.land = 'floor'; it.ax = 0; it.ay = Math.max(40, (st ? mix(floor(st).fy, h, 0.45) : h * 0.9) - it.y); }
    if (t === 'spot') it.c = '#f4f1e8';
    if (t === 'laser') { it.c = '#2fbf5b'; it.land = 'air'; }
    return it;
  }
  function add(t, x, y) {
    if (!look) return;
    add.tap = x == null;
    if (x == null) {                   // tapped, not dragged: a sensible open spot
      var n = look.items.filter(function (i) { return i.t === t; }).length, tr = look.items.find(function (i) { return i.t === 'truss'; });
      var spots = [0.5, 0.35, 0.65, 0.2, 0.8, 0.42, 0.58, 0.27, 0.73, 0.12, 0.88], f = spots[n % spots.length];
      x = W * f; y = t === 'up' ? H() * 0.8 : t === 'truss' ? H() * (0.12 + 0.12 * (n % 4)) : H() * 0.2;
      if (look.stage) {
        var fl = floor(look.stage), cm = perCm(fl.my); x = fl.cx + (f - 0.5) * fl.bw;
        y = t === 'up' ? fl.by + (fl.fy - fl.by) * 0.15 : Math.max(20 * cm, fl.by - (t === 'truss' ? 520 - 70 * (n % 4) : 430) * cm);
      }
      if (t === 'house') { x = W * (0.5 + [0, -0.18, 0.18, -0.36, 0.36][n % 5]); y = H() * (0.08 + 0.05 * (Math.floor(n / 5) % 4)); }
      if (GEAR[t]) {
        n = look.items.filter(function (i) { return GEAR[i.t] && !i.on; }).length; x = W * spots[n % spots.length]; y = H() * (0.84 - 0.03 * (n % 3));
        if (look.stage) { x = fl.cx + (spots[n % spots.length] - 0.5) * fl.bw; y = mix(fl.by, fl.fy, 0.75 - 0.25 * (n % 3)); }
        if (GEAR[t].o) { n = look.items.filter(function (i) { return i.t === t; }).length; var cu = look.stage ? perCm(fl.fy) : CM; x = (look.stage ? fl.cx : W / 2) + [0, -1, 1, -2, 2, -3, 3, -4, 4][n % 9] * (GEAR[t].w + 2) * cu; y = Math.min(H() - 4, (look.stage ? fl.fy : H() * 0.86) + 75 * cu); }
        if (GEAR[t].g) { var open = look.items.find(function (s) { return s.t === 'gstand' && !look.items.some(function (o) { return o.on === s.id; }); }); if (open) { x = open.x; y = open.y - window.StageGear.seat * CM * open.size; } }
      }
      if (GEAR[t] && floats(t)) {      // hung things: screens in the middle, speakers at the sides
        n = look.items.filter(function (i) { return i.t === t; }).length; var st = look.stage, up = st ? perCm(fl.by) : 0.6, bw = st ? fl.bw : W * 0.8, mx = st ? fl.cx : W / 2, by = st ? fl.by : H() * 0.72;
        x = mx + bw * (t === 'screen' ? [-0.36, 0.36, 0][n % 3] : t === 'array' ? [-0.56, 0.56, 0][n % 3] : t === 'wall' || t === 'drape' || t === 'strings' ? 0 : spots[n % spots.length] - 0.5); y = by - ({ wall: 270, screen: 300, drape: 235, strings: 430, array: 420, projector: 480 }[t] || 330) * up; y = Math.max(10, y);
      }
      if (tr && clips(t) && t !== 'array') { var used = look.items.filter(function (i) { return i.on === tr.id; }).length, p = trussPoint(tr, trussInfo(tr).len * [0.5, 0.26, 0.74, 0.08, 0.92, 0.38, 0.62, 0.17, 0.83, 0.32, 0.68, 0.44, 0.56, 0.02, 0.98][used % 15]); x = p.x; y = p.y; }
    }
    if (!floats(t) && !(GEAR[t] && GEAR[t].o) && look.stage && (GEAR[t] || t === 'up')) { var sp = onStage(x, y); if (!(GEAR[t] && GEAR[t].g)) { x = sp.x; y = sp.y; } }
    var it = make(t, clamp(x, 0, W), clamp(y, 0, H()));
    if (t === 'truss') look.items.unshift(it); else look.items.push(it);
    attach(it); if (!add.tap) pickUp(it); sel = it.id; commit();
  }
  function moveBy(it, o, dx, dy) {
    if (it.t === 'truss') {
      dx = clamp(dx, -Math.min(o.x1, o.x2), W - Math.max(o.x1, o.x2)); dy = clamp(dy, -Math.min(o.y1, o.y2), H() - Math.max(o.y1, o.y2));
      it.x1 = o.x1 + dx; it.x2 = o.x2 + dx; it.y1 = o.y1 + dy; it.y2 = o.y2 + dy; place(); return;
    }
    it.x = clamp(o.x + dx, 0, W); it.y = clamp(o.y + dy, 0, H());
    if (look.stage && GEAR[it.t] && !floats(it.t)) it.size = clamp(o.size * perCm(it.y) / perCm(o.y), 0.03, 3);   // farther back looks smaller
    attach(it); place();
  }
  function copyOf(it, map) {           // truss brings its lights along, a guitar stand its guitar
    var list = [it]; if (it.t === 'truss' || it.t === 'gstand') list = list.concat(look.items.filter(function (i) { return i.on === it.id; }));
    var id = uid(), made = list.map(function (o, n) {
      var c = JSON.parse(JSON.stringify(o)); c.id = n ? uid() : id; delete c.adr; if (n) c.on = id; map(c, n);   // a copy needs its own address
      var turn = o.ax && c.ax === -o.ax; (look.scenes || []).forEach(function (q) { if (q.it[o.id]) { var e = q.it[c.id] = JSON.parse(JSON.stringify(q.it[o.id])); if (turn && e.ax != null) e.ax = -e.ax; } });
      return c;
    });
    if (it.t === 'truss') { look.items.splice(look.items.indexOf(it) + 1, 0, made[0]); look.items = look.items.concat(made.slice(1)); }
    else look.items = look.items.concat(made);
    return made[0];
  }
  var act = {
    dup: function (it) {
      var c = copyOf(it, function (o, n) {
        if (o.t === 'truss') { var d = 75 * o.size; if (o.y1 + d > H() || o.y2 + d > H()) d = -d; o.y1 = clamp(o.y1 + d, 0, H()); o.y2 = clamp(o.y2 + d, 0, H()); return; }
        if (n) return;
        var s = GEAR[o.t] ? (dims(o).w + 14) * CM * o.size : 64 * o.size, t = o.on && byId(o.on);
        if (t && t.t === 'gstand') { delete o.on; o.y = t.y; t = null; }
        if (t) { o.u = o.u + s <= trussInfo(t).len ? o.u + s : Math.max(0, o.u - s); }
        else o.x = o.x + s <= W ? o.x + s : o.x - s;
      });
      place(); sel = c.id;
    },
    mirror: function (it) {
      var c = copyOf(it, function (o) {
        if (o.t === 'truss') { var a = W - o.x2, ya = o.y2; o.x2 = W - o.x1; o.y2 = o.y1; o.x1 = a; o.y1 = ya; }
        else { o.x = W - o.x; if (GEAR[o.t]) { o.flip = !o.flip; o.rot = -(o.rot || 0); } else o.ax = -o.ax; }
      });
      if (c.t === 'truss') look.items.forEach(function (o) { if (o.on === c.id) o.u = trussInfo(c).len - o.u; });
      if (c.t !== 'truss') attach(c);
      place(); sel = c.id;
    },
    match: function (it) {
      if (GEAR[it.t]) { var k = look.stage ? it.size / trueSize(it.t, it.y) : 0; look.items.forEach(function (o) { if (GEAR[o.t]) o.size = k ? clamp(k * trueSize(o.t, o.y), 0.03, 3) : it.size; }); place(); say('All stage gear is now the same scale.'); return; }
      look.items.forEach(function (o) {
        if (o.t !== it.t || o === it) return;
        ['c', 'lvl', 'spread', 'size', 'land', 'fix', 'label', 'chn'].forEach(function (k) { if (it[k] != null) o[k] = it[k]; }); settle(o);
      }); place();
      say('All ' + PLURAL[it.t] + ' now match this one.');
    },
    flip: function (it) { it.flip = !it.flip; },
    front: function (it) { if (GEAR[it.t]) { setZ(it, 1); return; } look.items.splice(look.items.indexOf(it), 1); look.items.push(it); },
    back: function (it) { if (GEAR[it.t]) { setZ(it, -1); return; } look.items.splice(look.items.indexOf(it), 1); look.items.unshift(it); },
    down: function (it) { it.ay = Math.max(Math.hypot(it.ax, it.ay) * (it.ay > 0 ? 0 : 1), Math.abs(it.ay), 20 * it.size); it.ax = 0; },
    turn: function (it) {
      var mx = (it.x1 + it.x2) / 2, my = (it.y1 + it.y2) / 2, dx = (it.x2 - it.x1) / 2, dy = (it.y2 - it.y1) / 2;
      if (Math.abs(dx) > H() / 2) dx = H() / 2 * Math.sign(dx);
      mx = clamp(mx, Math.abs(dy), W - Math.abs(dy)); my = clamp(my, Math.abs(dx), H() - Math.abs(dx));
      it.x1 = mx + dy; it.y1 = my - dx; it.x2 = mx - dy; it.y2 = my + dx; place();
    },
    del: function (it) {
      look.items = look.items.filter(function (i) { return i !== it; });
      look.items.forEach(function (i) { if (i.on === it.id) { delete i.on; delete i.u; } }); sel = null;
    }
  };
  function setZ(it, d) {               // a guitar on a stand goes with the stand
    var b = it.on && byId(it.on) || it, all = look.items.filter(function (o) { return GEAR[o.t] && o !== b; }).map(function (o) { return o.z || 0; });
    b.z = d > 0 ? Math.max.apply(null, [0].concat(all)) + 1 : Math.min.apply(null, [0].concat(all)) - 1;
  }
  function run(name) { var it = byId(sel); if (it) { act[name](it); commit(); } }

  /* ---------- mouse and touch on the photo ---------- */
  function world(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H() }; }
  function hit(p, touch) {
    var it = byId(sel), pad = (touch ? 14 : 5) / css, hr = (touch ? 24 : 14) / css, i, best = null;
    if (it) { handles(it).forEach(function (h) { var d = Math.hypot(h.x - p.x, h.y - p.y); if (d < hr) { hr = d; best = { it: it, k: h.k }; } }); if (best) return best; }
    var near = Infinity;
    for (i = look.items.length - 1; i >= 0; i--) {
      it = look.items[i]; if (it.t === 'truss' || GEAR[it.t] || it.hide) continue;
      var b = bounds(it);
      if (p.x > b[0] - pad && p.x < b[0] + b[2] + pad && p.y > b[1] - pad && p.y < b[1] + b[3] + pad) {
        var d = Math.hypot(b[0] + b[2] / 2 - p.x, b[1] + b[3] / 2 - p.y);
        if (d < near - 0.01) { near = d; best = { it: it, k: 'move' }; }
      }
    }
    if (best) return best;
    for (i = look.items.length - 1; i >= 0; i--) {
      it = look.items[i]; if (it.t !== 'truss' || it.hide) continue;
      var q = trussInfo(it), u = (p.x - it.x1) * q.ux + (p.y - it.y1) * q.uy, v = Math.abs(-(p.x - it.x1) * q.uy + (p.y - it.y1) * q.ux);
      if (u > -pad && u < q.len + pad && v < DEPTH * it.size / 2 + pad) return { it: it, k: 'move' };
    }
    var order = gearOrder(), inside = function (o, e) { var b = bounds(o); return p.x > b[0] - e && p.x < b[0] + b[2] + e && p.y > b[1] - e && p.y < b[1] + b[3] + e; };
    if (sel) for (i = 0; i < order.length; i++) if (order[i].id === sel && inside(order[i], 0)) return { it: order[i], k: 'move' };
    for (var e = 0; e < 2; e++) for (i = order.length - 1; i >= 0; i--) if (inside(order[i], e * pad)) return { it: order[i], k: 'move' };
    return null;
  }
  var drag = null;
  // Touching a light drags it; touching empty photo still scrolls the page.
  var pinch = null, pan = null;
  function two(e) { var a = e.touches[0], b = e.touches[1]; return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 }; }
  cv.addEventListener('touchstart', function (e) {
    if (!look || showing || seat || picking || e.touches.length !== 2) return; e.preventDefault();
    if (drag) { Object.assign(drag.it, drag.o); place(); drag = null; } pan = null; markDrag = null;
    pinch = two(e); pinch.z = view.z; pinch.p = world(pinch);
  }, { passive: false });
  cv.addEventListener('touchmove', function (e) {
    if (!pinch || e.touches.length !== 2) return; e.preventDefault();
    var n = two(e), r = $('sd-view').getBoundingClientRect(), base = r.width / W; view.z = clamp(pinch.z * n.d / pinch.d, 1, 8);
    view.x = pinch.p.x - (n.clientX - r.left) / (base * view.z); view.y = pinch.p.y - (n.clientY - r.top) / (base * view.z); fit();
  }, { passive: false });
  cv.addEventListener('touchend', function (e) { if (e.touches.length < 2) pinch = null; });
  var markDrag = null;
  cv.addEventListener('touchstart', function (e) { if (look && !showing && e.touches.length === 1 && (seat || view.z > 1 || (mark ? markHit(world(e.touches[0]), true) : false) || !mark && !viewing() && hit(world(e.touches[0]), true))) e.preventDefault(); }, { passive: false });
  cv.addEventListener('pointerdown', function (e) {
    if (!look || drag || pinch || e.button || showing) return;
    if (picking) { sitAt(world(e)); return; }
    if (seat) { pan = { x: e.clientX, turn: seat.turn, id: e.pointerId }; try { cv.setPointerCapture(e.pointerId); } catch (x) {} return; }
    var p = world(e), touch = e.pointerType !== 'mouse', h = mark ? markHit(p, touch) : viewing() ? null : hit(p, touch);
    if (mark && h) { markDrag = { i: h.i, dx: h.x - p.x, dy: h.y - p.y, id: e.pointerId }; try { cv.setPointerCapture(e.pointerId); } catch (x) {} return; }
    if (!h && view.z > 1) { pan = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, id: e.pointerId }; try { cv.setPointerCapture(e.pointerId); } catch (x) {} }
    if (mark) return;
    cv.focus({ preventScroll: true });
    if (!h) { if (sel) { sel = null; refresh(); } return; }
    if (sel !== h.it.id) { sel = h.it.id; if (h.it.c && !GEAR[h.it.t]) color = h.it.c; refresh(); }
    drag = { it: h.it, k: h.k, p: p, o: JSON.parse(JSON.stringify(h.it)), id: e.pointerId, go: false, sx: e.clientX, sy: e.clientY };
    try { cv.setPointerCapture(e.pointerId); } catch (x) {}
  });
  cv.addEventListener('pointermove', function (e) {
    if (!look || pinch || showing) return;
    if (markDrag && markDrag.id === e.pointerId) { var m = world(e); markMove(markDrag.i, { x: m.x + markDrag.dx, y: m.y + markDrag.dy }); draw(); return; }
    if (seat || picking) { if (seat && pan && pan.id === e.pointerId) { seat.turn = clamp(pan.turn - (e.clientX - pan.x) / css / (seat.top || W), -1.3, 1.3); cv.style.cursor = 'grabbing'; draw(); } else cv.style.cursor = picking ? 'pointer' : 'grab'; return; }
    if (pan && pan.id === e.pointerId) { view.x = pan.vx - (e.clientX - pan.x) / css; view.y = pan.vy - (e.clientY - pan.y) / css; cv.style.cursor = 'grabbing'; fit(); return; }
    if (!drag) { if (e.pointerType === 'mouse') { var h = mark ? markHit(world(e)) : viewing() ? null : hit(world(e)); cv.style.cursor = h ? (h.k === 'move' || mark ? 'grab' : 'crosshair') : view.z > 1 ? 'move' : 'default'; } return; }
    if (e.pointerId !== drag.id) return;
    if (!drag.go && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 3) return;
    drag.go = true;
    var p = world(e), it = drag.it, dx = p.x - drag.p.x, dy = p.y - drag.p.y;
    if (drag.k === 'move') { cv.style.cursor = 'grabbing'; moveBy(it, drag.o, dx, dy); }
    else {
      p.x = clamp(p.x, 0, W); p.y = clamp(p.y, 0, H());
      if (drag.k.slice(0, 4) === 'wall') {   // corner: both ways; side: width only; top: height only
        var ra = -(it.rot || 0) * Math.PI / 180, ux = p.x - it.x, uy = p.y - it.y, zc = it.size * CM;
        if (drag.k !== 'wallh') it.ww = Math.round(clamp((ux * Math.cos(ra) - uy * Math.sin(ra)) * 2 / zc / Math.max(0.15, Math.abs(Math.cos((it.yaw || 0) * Math.PI / 180))), 60, 3000)); if (drag.k !== 'wallw') it.hh = Math.round(clamp(-(ux * Math.sin(ra) + uy * Math.cos(ra)) / zc - (GEAR[it.t].up || 0), 15, 1500));
      } else if (drag.k === 'aim') {
        var c = pivot(it), ax = p.x - c.x, ay = p.y - c.y;
        if (it.t === 'up') ay = Math.min(ay, -20 * it.size);
        if (Math.hypot(ax, ay) > 26 * it.size) { it.ax = ax; it.ay = ay; }
      } else {
        var ox = drag.k === 'a' ? it.x2 : it.x1, oy = drag.k === 'a' ? it.y2 : it.y1, an = Math.atan2(p.y - oy, p.x - ox), len = Math.hypot(p.x - ox, p.y - oy);
        var q = Math.round(an / (Math.PI / 4)) * Math.PI / 4; if (Math.abs(an - q) < 0.06) { p.x = clamp(ox + Math.cos(q) * len, 0, W); p.y = clamp(oy + Math.sin(q) * len, 0, H()); }
        if (len >= 40 * it.size) { if (drag.k === 'a') { it.x1 = p.x; it.y1 = p.y; } else { it.x2 = p.x; it.y2 = p.y; } place(); }
      }
    }
    draw();
  });
  function endDrag(e) {
    var turned = seat && pan; markDrag = pan = null; if (turned) { cv.style.cursor = 'grab'; tellSeat(); }
    if (!drag || e.pointerId !== drag.id) return;
    if (e.type === 'pointercancel') { Object.assign(drag.it, drag.o); place(); draw(); } else if (drag.go) { pickUp(drag.it); commit(); }
    drag = null; cv.style.cursor = 'default';
  }
  cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);

  Object.keys(GEAR).forEach(function (k) {
    if (GEAR[k].old) return; var b = document.createElement('button'), c = newCanvas(240, 180); b.type = 'button'; b.setAttribute('data-add', k); c.setAttribute('aria-hidden', 'true');
    b.append(c, GEAR[k].n); $('sd-' + GEAR[k].tray).appendChild(b);
  });
  document.querySelectorAll('[data-tray]').forEach(function (b) {
    b.onclick = function () { document.querySelectorAll('[data-tray]').forEach(function (o) { var on = o === b; o.setAttribute('aria-pressed', on); $(o.dataset.tray).hidden = !on; }); };
  });

  // Dragging a new light in from the parts tray (a plain tap adds one too)
  document.querySelectorAll('[data-add]').forEach(function (b) {
    var t = b.getAttribute('data-add'), g = null, skip = false;
    b.addEventListener('pointerdown', function (e) { if (e.button) return; skip = false; g = { x: e.clientX, y: e.clientY, n: null }; try { b.setPointerCapture(e.pointerId); } catch (x) {} });
    b.addEventListener('pointermove', function (e) {
      if (!g) return;
      if (!g.n) { if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 6) return; g.n = b.querySelector('canvas').cloneNode(); g.n.getContext('2d').drawImage(b.querySelector('canvas'), 0, 0); g.n.className = 'sd-ghost'; document.body.appendChild(g.n); }
      g.n.style.left = e.clientX + 'px'; g.n.style.top = e.clientY + 'px';
    });
    function up(e) {
      if (!g) return; var n = g.n; g = null; if (!n) return;
      n.remove(); skip = true; setTimeout(function () { skip = false; }, 60);
      if (e.type === 'pointercancel') return;
      var r = $('sd-view').getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) { say('Drop it on the photo to add it.'); return; }
      var p = world(e); add(t, p.x, p.y);
    }
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    b.addEventListener('click', function () { if (!skip) add(t); });
  });

  document.addEventListener('keydown', function (e) {
    if (!look || mark || $('sd-looks').open || $('sd-paper').open || $('sd-share').open || $('sd-cmp').open || $('sd-dmx').open || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range') return;
    var mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (seat || picking) {
      if (k === 'escape') { e.preventDefault(); leaveSeat(); return; }
      var go = { arrowup: [0, 1], arrowdown: [0, -1], arrowleft: [-1, 0], arrowright: [1, 0] }[k]; if (seat && go && e.target.type !== 'range') { e.preventDefault(); shiftSeat(go[0], go[1]); return; }
      if (mod || !/^[1-9]$/.test(k)) return;
    }
    if (viewing() && !/^[1-9]$/.test(k)) return;
    if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? step(redo, undo) : step(undo, redo); return; }
    if (mod && k === 'y') { e.preventDefault(); step(redo, undo); return; }
    if (!mod && /^[1-9]$/.test(k) && look.scenes && look.scenes[k - 1]) { goScene(look.scenes[k - 1].id); return; }
    var it = byId(sel); if (!it) return;
    if (mod && k === 'd') { e.preventDefault(); run('dup'); return; }
    if (e.target !== cv) return;
    if (k === 'delete' || k === 'backspace') { e.preventDefault(); run('del'); return; }
    if (k === 'escape') { sel = null; refresh(); return; }
    var d = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
    if (d) {
      e.preventDefault(); var n = (e.shiftKey ? 20 : 4) / view.z;
      if (it.on && byId(it.on).t === 'gstand') it = byId(it.on);
      if (it.on) { var i = trussInfo(byId(it.on)); it.u += (d[0] * i.ux + d[1] * i.uy) * n; place(); } else moveBy(it, JSON.parse(JSON.stringify(it)), d[0] * n, d[1] * n);
      commit();
    }
  });

  /* ---------- side panel ---------- */
  function range(id, get, set) {
    var r = $(id);
    r.addEventListener('input', function () { set(r.value / 100); $(id + '-v').textContent = r.value + '%'; draw(); });
    r.addEventListener('change', commit);
    return function () { var v = Math.round(get() * 100); r.value = v; $(id + '-v').textContent = v + '%'; };
  }
  var S = function () { return byId(sel) || {}; };
  var showRoom = range('sd-room', function () { return look.room; }, function (v) { look.room = v; });
  var showHaze = range('sd-haze', function () { return look.haze; }, function (v) { look.haze = v; });
  var showLvl = range('sd-lvl', function () { return S().lvl; }, function (v) { S().lvl = v; });
  var showSize = range('sd-size', function () { return S().size; }, function (v) { S().size = v; lastFor(S().t).size = v; if (look.stage) lastFor(S().t).k = v / trueSize(S().t, S().y); place(); });
  $('sd-spread').addEventListener('input', function () { S().spread = slope(+this.value); last[S().t].spread = S().spread; $('sd-spread-v').textContent = Math.round(this.value) + '°'; draw(); });
  $('sd-spread').addEventListener('change', commit);
  function showSpread() {
    var it = S(), f = fixOf(it), l = lenses(it), r = $('sd-spread'), d = deg(it.spread); r.min = f && f.a ? f.a[0] : 3; r.max = f && f.a ? f.a[1] : 77; r.step = 0.1; r.value = d; r.disabled = !!(f && f.a && f.a[0] === f.a[1]);
    $('sd-spread-v').textContent = Math.round(d * 10) / 10 % 1 && f && r.disabled ? d.toFixed(1) + '°' : Math.round(d) + '°' + (r.disabled ? ' fixed' : '');
    hide('sd-c-spread', !!l || it.face); hide('sd-c-lens', !l || it.face); var box = $('sd-lens'); box.textContent = '';
    (l || []).forEach(function (n) { var b = document.createElement('button'); b.type = 'button'; b.textContent = n + '°'; b.setAttribute('aria-pressed', Math.abs(d - n) < 0.6); b.onclick = function () { it.spread = slope(n); last[it.t].spread = it.spread; settle(it); commit(); }; box.append(b); });
    var pick = $('sd-fix'), list = fixFor(it); hide('sd-c-fix', !list.length); pick.textContent = ''; pick.append(new Option('Not picked yet', ''));
    list.forEach(function (q) { pick.append(new Option(q.n + ' (' + (q.l ? q.l[0] + '° to ' + q.l[q.l.length - 1] + '° lenses' : q.a[0] === q.a[1] ? q.a[0] + '°' : q.a[0] + '° to ' + q.a[1] + '°') + ')', q.id)); }); pick.value = it.fix || '';
  }
  $('sd-fix').addEventListener('change', function () { var it = byId(sel); if (it) { useFix(it, this.value); commit(); refresh(); } });
  $('sd-label').addEventListener('change', function () { var it = byId(sel); if (!it) return; var v = this.value.trim().slice(0, 50); if (v) it.label = v; else delete it.label; commit(); });
  /* ---------- DMX addresses: paperwork only, nothing is sent to a light ---------- */
  function hasDmx(i) { return i.lvl != null && !(GEAR[i.t] && GEAR[i.t].v); }
  function chans(i) { return i.chn || (fixOf(i) || {}).ch || 0; }
  function dmxName(i) { return i.adr ? (i.uni || 1) + '/' + i.adr : ''; }
  function dmxUses(i) { var n = chans(i); return !i.adr ? '' : n > 1 ? i.adr + ' to ' + (i.adr + n - 1) : String(i.adr); }
  function dmxCheck() {                // what is wrong with each address: id -> { bad, t }
    var L = plotLights(true).L.filter(function (i) { return i.adr; }), out = {}, num = dmxNumbers();
    L.forEach(function (a) {
      var n = chans(a), end = a.adr + (n || 1) - 1, hit = [], same = [];
      L.forEach(function (b) { if (a === b || (a.uni || 1) !== (b.uni || 1)) return; var m = chans(b) || 1; if (b.adr <= end && a.adr <= b.adr + m - 1) (b.adr === a.adr && m === (n || 1) ? same : hit).push(num[b.id]); });
      if (end > 512) out[a.id] = { bad: true, t: 'Runs past 512' };
      else if (hit.length) out[a.id] = { bad: true, t: 'Overlaps ' + few(hit) };
      else if (!n) out[a.id] = { t: 'How many channels?' };
      else if (same.length) out[a.id] = { t: 'Same address as ' + few(same) };
    });
    return out;
  }
  function few(l) { return l.length > 3 ? l.slice(0, 2).join(', ') + ' and ' + (l.length - 2) + ' more' : l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0]; }
  function dmxNumbers() { var o = {}; plotLights().L.forEach(function (i, n) { o[i.id] = '#' + (n + 1); }); (look.items || []).forEach(function (i) { if (!o[i.id]) o[i.id] = modelOf(i) + ' (not in this scene)'; }); return o; }
  function setDmx(it, k, el) {         // a typed number, or empty to clear it
    var v = Math.round(+el.value), top = k === 'uni' ? 999 : 512; if (el.value.trim() === '' || !(v >= 1)) delete it[k]; else it[k] = Math.min(v, top);
    if (k === 'adr' && it.adr && !it.uni) it.uni = 1;
  }
  function freeAddress(n, uni) {       // the first gap that holds n channels; a light never crosses into the next universe
    for (var u = uni || 1; u < 1000; u++) {
      var used = look.items.filter(function (i) { return hasDmx(i) && i.adr && (i.uni || 1) === u; }).map(function (i) { return [i.adr, i.adr + (chans(i) || 1) - 1]; }).sort(function (a, b) { return a[0] - b[0]; }), at = 1;
      used.forEach(function (q) { if (q[0] - at < n) at = Math.max(at, q[1] + 1); });
      if (at + n - 1 <= 512) return { uni: u, adr: at };
    }
  }
  function showDmx(it) {
    var on = !!it && hasDmx(it); hide('sd-c-dmx', !on); if (!on) return; var w = dmxCheck()[it.id], a = document.activeElement;
    [['uni', it.uni], ['adr', it.adr], ['chn', chans(it)]].forEach(function (q) { var e = $('sd-' + q[0]); if (e !== a) e.value = q[1] || ''; });
    $('sd-dmx-m').textContent = w ? w.t + (w.bad ? '. Pick another address.' : '') : it.adr ? 'Uses ' + dmxUses(it) + ' in universe ' + (it.uni || 1) : 'Prints on the light plot and gear list.'; $('sd-dmx-m').classList.toggle('bad', !!(w && w.bad));
  }
  ['uni', 'adr', 'chn'].forEach(function (k) { $('sd-' + k).addEventListener('change', function () { var it = byId(sel); if (!it) return; setDmx(it, k, this); this.value = k === 'chn' ? chans(it) || '' : it[k] || ''; commit(); showDmx(it); }); });
  function dmxRows() {
    var L = plotLights(true).L, num = dmxNumbers(), bad = dmxCheck(), kinds = {}, box = $('sd-dmx-kinds'), tb = $('sd-dmx-rows'), a = document.activeElement, keep = a && a.dataset && a.dataset.d;
    L.forEach(function (i) { var k = modelOf(i); (kinds[k] = kinds[k] || []).push(i); }); box.textContent = ''; tb.textContent = '';
    var field = function (v, name, max, key, fn) { var e = el('input'); e.type = 'number'; e.min = 1; e.max = max; e.inputMode = 'numeric'; e.value = v || ''; e.dataset.d = key; e.setAttribute('aria-label', name); e.addEventListener('change', function () { fn(e); commit(); dmxRows(); }); return e; };
    Object.keys(kinds).forEach(function (k) {
      var g = kinds[k], c = chans(g[0]), mixed = g.some(function (i) { return chans(i) !== c; }), f = field(mixed ? '' : c, k + ', channels each', 512, 'k' + k, function (e) { g.forEach(function (i) { setDmx(i, 'chn', e); }); }); if (mixed) f.placeholder = 'mixed';
      box.append(el('label', '', [el('span', '', k + (g.length > 1 ? ' (' + g.length + ')' : '')), f]));
    });
    L.forEach(function (i) {
      var w = bad[i.id], n = num[i.id], who = n.charAt(0) === '#' ? n + ' ' + modelOf(i) : n;
      var tr = el('tr', w && w.bad ? 'bad' : '', [el('td', '', n.charAt(0) === '#' ? n.slice(1) : '–'), el('td', '', n.charAt(0) === '#' ? modelOf(i) : n), el('td', '', field(i.uni, who + ', universe', 999, 'u' + i.id, function (e) { setDmx(i, 'uni', e); })), el('td', '', field(i.adr, who + ', address', 512, 'a' + i.id, function (e) { setDmx(i, 'adr', e); })), el('td', '', w ? w.t : i.adr ? dmxUses(i) : '')]);
      tb.append(tr);
    });
    var need = L.filter(function (i) { return !i.adr; }), no = need.filter(function (i) { return !chans(i); }).length, wrong = L.filter(function (i) { return bad[i.id] && bad[i.id].bad; }).length;
    $('sd-dmx-say').textContent = !L.length ? 'No lights yet. Add some to the photo first.' : wrong ? wrong + (wrong === 1 ? ' light needs' : ' lights need') + ' another address. They are marked in the list.' : !need.length ? 'Every light has an address.' : no ? 'Fill in the channels first for ' + no + (no === 1 ? ' light.' : ' lights.') : need.length + (need.length === 1 ? ' light still needs' : ' lights still need') + ' an address.';
    $('sd-dmx-say').classList.toggle('bad', !!wrong); $('sd-dmx-fill').disabled = need.length === no; $('sd-dmx-clear').disabled = need.length === L.length;
    if (keep) document.querySelectorAll('#sd-dmx input').forEach(function (e) { if (e.dataset.d === keep) e.focus(); });
  }
  $('sd-dmx-b').onclick = $('sd-dmx-all').onclick = function () { if (!look || mark) return; dmxRows(); $('sd-dmx').showModal(); };
  $('sd-dmx-x').onclick = function () { $('sd-dmx').close(); };
  $('sd-dmx-fill').onclick = function () { plotLights(true).L.forEach(function (i) { var n = chans(i); if (i.adr || !n) return; var f = freeAddress(n, i.uni); if (f) { i.uni = f.uni; i.adr = f.adr; } }); commit(); dmxRows(); };
  $('sd-dmx-clear').onclick = function () { look.items.forEach(function (i) { delete i.adr; delete i.uni; }); commit(); dmxRows(); };
  // people: clothes, skin, hair and what they are doing
  var WHO = { c2: ['Pants', ['#2f3542', '#1b1c20', '#4a3a2c', '#8a7a60', '#5a6470']], skin: ['Skin', ['#f0c8a8', '#d9a684', '#b98560', '#8d5a3b', '#5c3826']], hair: ['Hair', ['#17130f', '#4a2f1f', '#8a5a2b', '#d8b46a', '#a9a9ab', '#8c2f1b']], c3: ['Guitar', ['#c98a4b', '#b3202a', '#2456a6', '#17181b', '#e9dfc4']] };
  Object.keys(WHO).forEach(function (k) {
    var d = document.createElement('div'), s = document.createElement('span'), row = document.createElement('div'), lab = document.createElement('label'), inp = document.createElement('input'); d.className = 'sd-f'; d.id = 'sd-w-' + k; s.textContent = WHO[k][0]; row.className = 'sd-minis'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', WHO[k][0]);
    function set(v) { var it = byId(sel); if (it) it[k] = v; }
    WHO[k][1].forEach(function (c) { var b = document.createElement('button'); b.type = 'button'; b.className = 'sd-sw'; b.style.background = c; b.dataset.w = c; b.setAttribute('aria-label', WHO[k][0] + ' color ' + c); b.onclick = function () { set(c); commit(); }; row.append(b); });
    lab.className = 'sd-sw sd-any'; inp.type = 'color'; inp.setAttribute('aria-label', WHO[k][0] + ', any color'); inp.addEventListener('input', function () { set(inp.value); draw(); }); inp.addEventListener('change', commit); lab.append(inp); row.append(lab); d.append(s, row); $('sd-c-who').append(d);
  });
  function showWho(it) {
    var who = it && GEAR[it.t] && GEAR[it.t].who; hide('sd-c-who', !who); $('sd-color-n').textContent = who ? (it.wear === 'dress' ? 'Dress' : it.wear === 'jacket' ? 'Jacket' : 'Shirt') : 'Color'; if (!who) return;
    $('sd-pose').value = it.pose || 'stand'; seg('wear', it.wear || 'shirt'); document.querySelector('.sd-seg[data-k="wear"] [data-v="dress"]').hidden = it.t !== 'woman';
    hide('sd-w-c3', ['acoustic', 'electric', 'bass'].indexOf(it.pose) < 0); hide('sd-w-c2', it.wear === 'dress');
    Object.keys(WHO).forEach(function (k) { document.querySelectorAll('#sd-w-' + k + ' [data-w]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.w === it[k]); }); });
  }
  $('sd-words').addEventListener('input', function () { var it = byId(sel); if (it) { it.words = this.value.slice(0, 400); draw(); } }); $('sd-words').addEventListener('change', commit);
  $('sd-same').onclick = function () { var it = byId(sel); if (!it) return; look.items.forEach(function (o) { if (o !== it && o.t === it.t) ['show', 'pic', 'vid', 'words', 'fit', 'c'].forEach(function (k) { if (it[k] != null) o[k] = it[k]; else delete o[k]; }); }); commit(); };
  $('sd-full').addEventListener('input', function () { look.full = this.value / 100; $('sd-full-v').textContent = this.value + '%'; draw(); }); $('sd-full').addEventListener('change', commit);
  $('sd-pose').addEventListener('change', function () { var it = byId(sel); if (!it) return; it.pose = this.value; if (it.pose === 'acoustic') it.c3 = '#c98a4b'; if (it.pose === 'electric') it.c3 = '#b3202a'; if (it.pose === 'bass') it.c3 = '#2456a6'; commit(); });
  var showDep = range('sd-dep', function () { return look.stage && S().t ? depthOf(S()) : 0; }, function (v) { setDepth(S(), v); showSize(); });
  function setColor(c) { var it = byId(sel); if (!it || !GEAR[it.t]) color = c; if (it && it.c) it.c = c; markColors(); draw(); }
  COLORS.concat(window.StageGear.finishes).forEach(function (c, i) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'sd-sw'; b.style.background = c[1]; b.dataset.c = c[1]; b.setAttribute('aria-label', c[0]); b.title = c[0]; b.dataset.set = i < COLORS.length ? 'light' : 'gear';
    b.onclick = function () { setColor(c[1]); commit(); }; $('sd-sws').insertBefore(b, $('sd-custom'));
  });
  $('sd-pick').addEventListener('input', function (e) { setColor(e.target.value); });
  $('sd-pick').addEventListener('change', commit);
  function markColors() {
    var c = (S().c || color).toLowerCase(), known = false, set = GEAR[S().t] && !GEAR[S().t].l ? 'gear' : 'light';
    document.querySelectorAll('.sd-sw[data-c]').forEach(function (b) { b.hidden = b.dataset.set !== set; var on = !b.hidden && b.dataset.c === c; known = known || on; b.setAttribute('aria-pressed', on); });
    $('sd-custom').classList.toggle('on', !known); $('sd-pick').value = c;
  }
  document.querySelectorAll('.sd-seg[data-k] button').forEach(function (b) {
    b.onclick = function () {
      var it = byId(sel); if (!it) return; var k = b.parentNode.dataset.k, v = b.dataset.v;
      if (k === 'yaw') setYaw(+v);
      if (k === 'fit') it.fit = v;
      if (k === 'hide') { if (v === '1') it.hide = true; else delete it.hide; }
      if (k === 'wear') it.wear = v;
      if (k === 'show') { it.show = v; if (v === 'video' && !it.vid) { commit(); $('sd-wallvid').click(); return; } }
      if (k === 'land') it.land = v;
      if (k === 'face') it.face = v === '1';
      if (k === 'floor' && it.floor !== (v === '1')) {
        it.floor = v === '1'; eachScene(it.id, function (q) { delete q.ax; delete q.ay; delete q.land; });
        if (it.floor) { delete it.on; delete it.u; it.y = Math.max(it.y, H() * 0.78); it.ay = -Math.min(it.y - 30, H() * 0.6); it.land = 'air'; }
        else { it.y = H() * 0.2; it.ay = H() * 0.55; it.land = 'floor'; attach(it); }
      }
      commit();
    };
  });
  document.querySelectorAll('[data-act]').forEach(function (b) { b.onclick = function () { run(b.dataset.act); }; });
  function feet(id, key, lo, hi) {
    $(id).addEventListener('change', function () { var it = byId(sel), v = parseFloat(this.value); if (it && GEAR[it.t] && GEAR[it.t].r && v > 0) { it[key] = clamp(v * 30.48, lo, hi); commit(); } refresh(); });
  }
  function setYaw(v) { var it = byId(sel); if (!it) return; (it.on && byId(it.on).t === 'gstand' ? byId(it.on) : it).yaw = v; place(); }
  $('sd-yaw').addEventListener('input', function () { setYaw(+this.value); $('sd-yaw-v').textContent = this.value + '°'; draw(); });
  $('sd-yaw').addEventListener('change', function () { commit(); refresh(); });
  feet('sd-ww', 'ww', 20, 3000); feet('sd-hh', 'hh', 10, 1500);
  $('sd-rot').addEventListener('input', function () { S().rot = +this.value; $('sd-rot-v').textContent = this.value + '°'; draw(); });
  $('sd-rot').addEventListener('change', commit);
  function showScenes() {
    var box = $('sd-scenes'), list = look.scenes || [], now = sceneNow(), was = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.scene : null; box.textContent = '';
    list.forEach(function (q, i) {
      var b = document.createElement('button'), im = new Image(), t = document.createElement('span'); b.type = 'button'; b.dataset.scene = q.id; b.setAttribute('aria-pressed', q.id === look.scene); im.alt = ''; im.src = look.sceneThumbs && look.sceneThumbs[q.id] || 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=';
      t.textContent = q.name; b.title = i < 9 ? 'Key ' + (i + 1) : ''; b.append(im, t); b.onclick = function () { goScene(q.id); }; box.append(b); if (was === q.id) b.focus({ preventScroll: true });
    });
    hide('sd-cmp-b', list.length < 2); hide('sd-scene-edit', !now); hide('sd-scene-hint', !!list.length); if (now && document.activeElement !== $('sd-scene-name')) $('sd-scene-name').value = now.name;
    $('sd-fade').value = look.fadeT == null ? 2 : look.fadeT; hide('sd-scenebar', !!mark);
  }
  /* ---------- two scenes next to each other. Each side is drawn from a copy, so nothing in the look changes. ---------- */
  var cmpSide = { a: {}, b: {} };
  function drawAs(id, g, w, h, store) {
    var L = look, F = fade, q = L.scenes.find(function (o) { return o.id === id; }); if (!q) return; fade = null;
    try {
      look = Object.assign({}, L, { items: JSON.parse(JSON.stringify(L.items)), groups: JSON.parse(JSON.stringify(L.groups || {})), scene: id }); applyScene(q);
      if (seat) composeSeat(g, w, h, store, null); else compose(g, w, h, store, null);
    } finally { look = L; fade = F; }
  }
  function cmpFit() {                  // next to each other, or one over the other on a phone held upright
    var r = look.w / look.h, W0 = window.innerWidth - 58, H0 = window.innerHeight - 100, up = window.innerWidth < window.innerHeight && window.innerWidth < 1000;
    $('sd-pair').classList.toggle('tall', up); $('sd-pair').style.setProperty('--pw', Math.floor(up ? W0 : Math.max(240, Math.min((W0 - 14) / 2, (H0 - 60) * r))) + 'px');
  }
  function cmpDraw(k) {
    var c = $('sd-cmp-c' + k), id = $('sd-cmp-s' + k).value, q = look.scenes.find(function (o) { return o.id === id; }), w = Math.round(Math.min(1600, Math.max(320, c.clientWidth) * Math.min(window.devicePixelRatio || 1, 2))), h = Math.round(w * look.h / look.w);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } if (!q) return;
    drawAs(id, c.getContext('2d'), w, h, cmpSide[k]); c.setAttribute('aria-label', 'The stage in the scene ' + q.name);
    $('sd-cmp-g' + k).disabled = id === look.scene; $('sd-cmp-g' + k).textContent = id === look.scene ? 'Open now' : 'Open this one';
  }
  function openCompare() {
    if (!look || mark || (look.scenes || []).length < 2) return; capture(); var at = Math.max(0, look.scenes.findIndex(function (q) { return q.id === look.scene; })), other = look.scenes[at + 1] ? at + 1 : at - 1;
    ['a', 'b'].forEach(function (k) { var s = $('sd-cmp-s' + k); s.textContent = ''; look.scenes.forEach(function (q) { s.add(new Option(q.name, q.id)); }); });
    $('sd-cmp-sa').value = look.scenes[Math.min(at, other)].id; $('sd-cmp-sb').value = look.scenes[Math.max(at, other)].id;
    $('sd-cmp').showModal(); cmpFit(); cmpDraw('a'); cmpDraw('b');
  }
  $('sd-cmp-b').onclick = openCompare; $('sd-cmp-x').onclick = function () { $('sd-cmp').close(); };
  $('sd-cmp').addEventListener('close', function () { cmpSide = { a: {}, b: {} }; draw(); });
  ['a', 'b'].forEach(function (k) {
    $('sd-cmp-s' + k).addEventListener('change', function () { cmpDraw(k); });
    $('sd-cmp-g' + k).onclick = function () { var id = $('sd-cmp-s' + k).value; $('sd-cmp').close(); goScene(id); };
  });
  var cmpT = null; window.addEventListener('resize', function () { if (!$('sd-cmp').open) return; clearTimeout(cmpT); cmpT = setTimeout(function () { if ($('sd-cmp').open) { cmpFit(); cmpDraw('a'); cmpDraw('b'); } }, 150); });
  $('sd-cmp-png').onclick = function () {
    var w = 1600, h = Math.round(w * look.h / look.w), gap = 24, bar = 84, c = newCanvas(w * 2 + gap * 3, h + gap + bar), g = c.getContext('2d'), names = [];
    g.fillStyle = '#0F1216'; g.fillRect(0, 0, c.width, c.height);
    ['a', 'b'].forEach(function (k, i) {
      var id = $('sd-cmp-s' + k).value, q = look.scenes.find(function (o) { return o.id === id; }), p = newCanvas(w, h), x = gap + i * (w + gap); names.push(q.name);
      drawAs(id, p.getContext('2d'), w, h, {}); g.drawImage(p, x, gap); g.fillStyle = '#E8EAED'; g.font = '700 40px Inter, "Segoe UI", Arial, sans-serif'; g.textBaseline = 'middle'; g.fillText(q.name, x, gap + h + bar / 2, w);
    });
    toBlob(c, 'image/jpeg', 0.92).then(function (b) { download(b, fname(' - ' + names.join(' and ').replace(/[^\p{L}\p{N} ._-]/gu, '').trim() + '.jpg')); say(window.stageApp ? '' : 'Picture saved to your downloads.'); }).catch(function () { say('The picture could not be made. Try a smaller photo.'); });
  };
  $('sd-scene-add').onclick = addScene; $('sd-scene-del').onclick = dropScene;
  $('sd-scene-name').addEventListener('input', function () { var q = sceneNow(); if (!q) return; q.name = this.value.slice(0, 30) || 'Scene'; var b = $('sd-scenes').querySelector('[aria-pressed="true"] span'); if (b) b.textContent = q.name; });
  $('sd-scene-name').addEventListener('change', commit);
  $('sd-fade').addEventListener('change', function () { look.fadeT = +this.value; save(); });

  // one row per group: name, on/off, slider, colour for all
  function groupRow(id, n) {
    var d = document.createElement('div'), top = document.createElement('div'), nm, on = document.createElement('button'), sl = document.createElement('input'), out = document.createElement('output'), g = (look.groups || {})[id] || { v: 1 };
    d.className = 'sd-group' + (g.off ? ' off' : ''); d.dataset.id = id; top.className = 'sd-gtop';
    if (g.name) { nm = document.createElement('input'); nm.value = g.name; nm.maxLength = 30; nm.setAttribute('aria-label', 'Group name'); nm.addEventListener('change', function () { setGroup(id, 'name', nm.value.trim().slice(0, 30) || 'Group'); commit(); }); }
    else { nm = document.createElement('b'); nm.textContent = groupName(id); }
    top.append(nm); if (n) { var c = document.createElement('small'); c.textContent = n; c.title = n + ' linked'; top.append(c); }
    out.textContent = g.off ? 'Off' : Math.round(g.v * 100) + '%'; top.append(out);
    if (id !== 'all') {
      var lab = document.createElement('label'), pick = document.createElement('input'), first = look.items.find(function (i) { return groupOf(i) === id; }); lab.className = 'sd-gcol'; lab.style.background = first.c; lab.title = 'Color for the whole group'; pick.type = 'color'; pick.value = first.c; pick.setAttribute('aria-label', 'Color for ' + groupName(id));
      pick.addEventListener('input', function () { look.items.forEach(function (i) { if (groupOf(i) === id) i.c = pick.value; }); lab.style.background = pick.value; draw(); }); pick.addEventListener('change', commit); lab.append(pick); top.append(lab);
    }
    on.type = 'button'; on.textContent = g.off ? 'Turn on' : 'Turn off'; on.setAttribute('aria-label', (g.off ? 'Turn on ' : 'Turn off ') + groupName(id)); on.onclick = function () { setGroup(id, 'off', !g.off); commit(); }; top.append(on);
    sl.type = 'range'; sl.min = 0; sl.max = 100; sl.value = Math.round(g.v * 100); sl.setAttribute('aria-label', groupName(id) + ' brightness');
    sl.addEventListener('input', function () { setGroup(id, 'v', sl.value / 100); setGroup(id, 'off', false); d.classList.remove('off'); out.textContent = sl.value + '%'; draw(); }); sl.addEventListener('change', commit);
    d.append(top, sl); return d;
  }
  function showGroups() {
    var box = $('sd-groups'), list = groupList(), had = document.activeElement, keep = had && had.closest && had.closest('.sd-group'), kid = keep && keep.dataset.id, tag = keep && (had.type || ''); box.textContent = '';
    hide('sd-groupbox', !!mark || !list.length); if (list.length > 1) box.append(groupRow('all', 0));
    list.forEach(function (g) { box.append(groupRow(g.id, g.n)); });
    if (kid) { var row = box.querySelector('[data-id="' + kid + '"]'), f = row && [].find.call(row.querySelectorAll('input,button'), function (q) { return q.type === tag; }); if (f) f.focus({ preventScroll: true }); }
    var it = byId(sel), pick = $('sd-grp'); hide('sd-c-grp', !it || it.lvl == null); if (!it || it.lvl == null) return;
    pick.textContent = ''; var own = document.createElement('option'); own.value = ''; own.textContent = 'All ' + PLURAL[it.t]; pick.append(own);
    Object.keys(look.groups || {}).forEach(function (id) { if (!look.groups[id].name) return; var o = document.createElement('option'); o.value = id; o.textContent = look.groups[id].name; pick.append(o); });
    var nw = document.createElement('option'); nw.value = '+'; nw.textContent = 'New group…'; pick.append(nw); pick.value = it.grp || '';
  }
  $('sd-grp').addEventListener('change', function () {
    var it = byId(sel), v = this.value; if (!it) return;
    if (v === '+') { v = 'g' + uid(); setGroup(v, 'name', 'Group ' + (Object.keys(look.groups).filter(function (k) { return look.groups[k].name; }).length + 1)); }
    var was = it.grp; if (v) it.grp = v; else delete it.grp;
    if (was && !look.items.some(function (i) { return i.grp === was; })) delete look.groups[was];
    commit();
  });
  function seg(k, v) { document.querySelectorAll('.sd-seg[data-k="' + k + '"] button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.v === String(v)); }); }
  function hide(id, h) { $(id).hidden = h; }
  function refresh() {
    if (!look) return; syncFilms(); document.body.classList.toggle('sd-viewing', viewing()); hide('sd-shared', !viewing());
    var it = byId(sel), stuff = it && GEAR[it.t], light = it && it.t !== 'truss' && !stuff, rig = it && (B(it.t) === 'mover' || B(it.t) === 'par');
    hide('sd-one', !it); var sit = !!seat || picking; hide('sd-tip', !!it || !!mark || sit); hide('sd-mark', !mark || !!mark.seats || !!mark.posts); showPosts(); $('sd-seat-b').textContent = sit ? 'Leave seat view' : 'View from a seat'; $('sd-seat-b').disabled = !!mark; document.body.classList.toggle('sd-sitting', !!seat); document.body.classList.toggle('sd-picking', picking); tellSeat(); hide('sd-roombox', !!mark); hide('sd-listbox', !!mark || sit); hide('sd-trays', !!mark || sit); $('sd-grid').classList.toggle('marking', !!mark || sit);
    $('sd-png').disabled = $('sd-move').disabled = $('sd-show-b').disabled = !!mark; $('sd-mark-no').textContent = look.stage ? 'Cancel' : 'Skip for now'; if (mark && mark.q) $('sd-ph').value = mark.ph / H() * 100;
    if (it) {
      $('sd-kind').textContent = NAMES[it.t];
      hide('sd-c-color', !it.c); hide('sd-c-dep', !look.stage); if (look.stage) showDep(); hide('sd-c-rot', !stuff); hide('sd-c-yaw', !stuff || !stuff.d3); if (stuff && stuff.d3) { $('sd-yaw').value = it.yaw || 0; $('sd-yaw-v').textContent = (it.yaw || 0) + '°'; seg('yaw', it.yaw || 0); } hide('sd-flip', !stuff || !!stuff.v || !!stuff.l); hide('sd-c-lvl', it.lvl == null); hide('sd-c-dims', !stuff || !stuff.r); if (stuff && stuff.r) { $('sd-ww').value = +(it.ww / 30.48).toFixed(1); $('sd-hh').value = +(it.hh / 30.48).toFixed(1); }
      hide('sd-c-show', !stuff || !stuff.v); if (light) showSpread(); else { hide('sd-c-spread', true); hide('sd-c-lens', true); hide('sd-c-fix', true); } $('sd-label').value = it.label || ''; showDmx(it); showWho(it); hide('sd-c-land', !rig || it.face || it.t === 'house' || it.t === 'laser'); hide('sd-down', !rig || !!it.face || !!it.floor); hide('sd-c-face', it.t !== 'par'); hide('sd-c-floor', !rig || it.t === 'house'); hide('sd-turn', it.t !== 'truss');
      $('sd-hint').textContent = stuff && stuff.r ? 'Drag the side or top dot to stretch it one way, or the corner for both.' : stuff && stuff.clip ? 'Drop it on a truss and it hangs there, or put it anywhere.' : it.t === 'house' ? 'Lights the seats. To dim all the house lights together, use Dimmers below.' : stuff ? (stuff.g ? (it.on ? 'On its stand. Drag it off to move it by itself, or drag the stand to move both.' : 'Drop it on a guitar stand and it sits there.') : stuff.who ? 'Dress them, pick what they are doing, and turn them to face any way.' : it.t === 'gstand' ? 'Drop a guitar here and it moves with the stand.' : 'Lower on the photo puts it closer to the front.') : it.t === 'truss' ? 'Drag an orange end to stretch or tilt it. Lights dropped on it clamp on and move with it.' : it.face ? 'This par shines straight at the crowd.' : it.t === 'up' ? 'Drag the orange dot to set how high it washes.' : 'Drag the orange dot to aim it.';
      $('sd-match').textContent = stuff ? 'Make all stage gear this scale' : 'Make all ' + PLURAL[it.t] + ' match'; hide('sd-match', look.items.filter(function (o) { return stuff ? GEAR[o.t] : o.t === it.t; }).length < 2);
      showSize(); if (it.lvl != null) showLvl(); if (stuff && stuff.v) { seg('show', it.show); seg('fit', it.fit || 'fill'); hide('sd-c-fit', it.show !== 'pic' && it.show !== 'video'); hide('sd-c-pic', it.show !== 'pic'); hide('sd-c-vid', it.show !== 'video'); hide('sd-words', it.show !== 'text'); if (document.activeElement !== $('sd-words')) $('sd-words').value = it.words || ''; hide('sd-same', look.items.filter(function (o) { return o.t === it.t; }).length < 2); $('sd-same').textContent = 'Show this on all ' + PLURAL[it.t]; hide('sd-vplay', it.show !== 'video' || !it.vid); $('sd-vplay').textContent = vplay ? 'Pause videos' : 'Play videos'; } if (it.c) markColors(); if (stuff) { $('sd-rot').value = it.rot || 0; $('sd-rot-v').textContent = (it.rot || 0) + '°'; }
      if (light) { seg('land', it.land); seg('face', it.face ? 1 : 0); seg('floor', it.floor ? 1 : 0); }
    }
    if (it) { hide('sd-c-hide', !(look.scenes && look.scenes.length)); seg('hide', it.hide ? 1 : 0); }
    showSeats(); var seats = !!(look.seats && look.seats.length); $('sd-crowd').textContent = crowdOn() ? 'Empty the seats' : 'Fill the seats with people'; $('sd-crowd').setAttribute('aria-pressed', crowdOn()); hide('sd-c-full', !crowdOn()); $('sd-full').value = Math.round((look.full == null ? 1 : look.full) * 100); $('sd-full-v').textContent = $('sd-full').value + '%'; hide('sd-seat-go', !seats);
    hide('sd-demobar', !look.demo || !!mark);
    showRoom(); showHaze(); showGroups(); showScenes();
    $('sd-undo').disabled = mark || !undo.length; $('sd-redo').disabled = mark || !redo.length;
    var n = {}, list = $('sd-list'); list.textContent = '';
    look.items.forEach(function (o) {
      n[o.t] = (n[o.t] || 0) + 1;
      var b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', o.id === sel); if (o.hide) { b.className = 'off'; b.title = 'Not in this scene'; }
      if (o.c) { var d = document.createElement('i'); d.style.background = o.c; b.appendChild(d); }
      b.appendChild(document.createTextNode(o.label ? o.label : NAMES[o.t] + ' ' + n[o.t])); b.onclick = function () { sel = o.id; if (o.c && !GEAR[o.t]) color = o.c; refresh(); }; list.appendChild(b);
    });
    $('sd-count').textContent = Object.keys(NAMES).filter(function (t) { return n[t]; }).map(function (t) { return n[t] + ' ' + (n[t] === 1 ? (t === 'truss' ? 'truss piece' : NAMES[t].toLowerCase()) : PLURAL[t]); }).join(', ') || 'Nothing yet. Drag something onto the photo.';
    draw();
  }

  /* ---------- top bar ---------- */
  $('sd-undo').onclick = function () { step(undo, redo); };
  $('sd-redo').onclick = function () { step(redo, undo); };
  $('sd-move').onclick = function () { moving = !moving; t0 = 0; this.setAttribute('aria-pressed', moving); this.textContent = moving ? 'Stop movers' : 'Move the movers'; draw(); };
  $('sd-name').addEventListener('input', function () { look.name = this.value.slice(0, 60) || 'My stage'; save(); });
  function wallPicture(f) {
    var it = byId(sel); if (!f || !it || !GEAR[it.t] || !GEAR[it.t].v) return;
    readPhoto(f).then(function (c) {
      var k = Math.min(1, 1280 / Math.max(c.width, c.height)), o = newCanvas(c.width * k, c.height * k), id = uid(); o.getContext('2d').drawImage(c, 0, 0, o.width, o.height);
      look.pics = look.pics || {}; look.pics[id] = o.toDataURL('image/jpeg', 0.85); it.pic = id; it.show = 'pic'; commit();
    }).catch(badPhoto);
  }
  function wallVideo(f) {
    var it = byId(sel); if (!f || !it || !GEAR[it.t] || !GEAR[it.t].v) return;
    if (f.size > 6e8) { say('That video is very big. Use one under 600 MB.'); return; }
    var id = uid(), v = document.createElement('video'), bad = function () { say('That video would not open. An MP4 file works best.'); }; v.muted = v.playsInline = true; v.preload = 'auto'; v.onerror = bad;
    v.onloadeddata = function () { v.onloadeddata = null; v.onseeked = function () {
      v.onseeked = null; if (!v.videoWidth) { bad(); return; }
      var k = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight)), o = newCanvas(v.videoWidth * k, v.videoHeight * k); o.getContext('2d').drawImage(v, 0, 0, o.width, o.height); URL.revokeObjectURL(v.src);
      look.pics = look.pics || {}; look.pics[id] = o.toDataURL('image/jpeg', 0.85); it.vid = id; it.show = 'video'; vplay = true; setFilm(id, f); commit();
      tx('photos', 'readwrite', function (s) { return s.put(f, 'v' + id); }).catch(function () { say('The video plays now, but this browser would not save it. A still picture is kept instead.'); });
    }; v.currentTime = Math.min(1, (v.duration || 2) / 4); }; v.src = URL.createObjectURL(f);
  }
  $('sd-vplay').onclick = function () { vplay = !vplay; syncFilms(); refresh(); };
  function dataUrl(b) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = no; r.readAsDataURL(b); }); }
  function unpack(u) { var i = u.indexOf(','), bin = atob(u.slice(i + 1)), a = new Uint8Array(bin.length); for (var n = 0; n < bin.length; n++) a[n] = bin.charCodeAt(n); return new Blob([a], { type: u.slice(5, i).split(';')[0] }); }
  function vidsUsed(l) { var out = {}; (l.items || []).forEach(function (i) { if (i.vid) out[i.vid] = 1; }); (l.scenes || []).forEach(function (s) { Object.keys(s.it || {}).forEach(function (k) { if (s.it[k].vid) out[s.it[k].vid] = 1; }); }); return Object.keys(out); }
  function design() { return { stageDesigner: 1, name: look.name, room: look.room, haze: look.haze, stage: look.stage || null, groups: look.groups || {}, scenes: look.scenes || [], scene: look.scene || null, fadeT: look.fadeT, seats: look.seats || [], crowd: !!look.crowd, full: look.full == null ? 1 : look.full, posts: look.posts || undefined, items: look.items, pics: look.pics || {} }; }
  function pickInput(id, fn) { $(id).addEventListener('change', function () { var f = this.files[0]; this.value = ''; fn(f); }); }
  pickInput('sd-file', newFromFile); pickInput('sd-file2', newFromFile); pickInput('sd-swap', changePhoto); pickInput('sd-wallpic', wallPicture); pickInput('sd-wallvid', wallVideo); pickInput('sd-open2', openFile);
  $('sd-demo').onclick = openDemo; $('sd-demo2').onclick = openDemo;
  $('sd-sample').onclick = function () { startLook(sampleStage(), 'Practice stage', { q: [[128, 480], [1072, 480], [1155, 600], [45, 600]], ph: 150 }); };
  function fname(ext) { return ((look.name.replace(/[^\p{L}\p{N} ._-]/gu, '').trim()) || 'Stage look') + ext; }
  function download(b, n) { var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = n; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 20000); }
  $('sd-png').onclick = function () {
    var c = newCanvas(Math.max(1600, photo.width), Math.max(1600, photo.width) * look.h / look.w); fade = null; if (seat) { composeSeat(c.getContext('2d'), c.width, c.height, {}, null); seat.front = null; } else compose(c.getContext('2d'), c.width, c.height, {}, null);
    toBlob(c, 'image/jpeg', 0.92).then(function (b) { download(b, fname((sceneNow() ? ' - ' + sceneNow().name.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() : '') + (seat ? ' - from a seat' : '') + '.jpg')); say(window.stageApp ? '' : 'Picture saved to your downloads.'); }).catch(function () { say('The picture could not be made. Try a smaller photo.'); });
  };
  $('sd-export').onclick = function () {
    var d = design(), left = 0; capture(); d.vids = {};
    dataUrl(photoBlob).then(function (p) { d.photo = p; return Promise.all(vidsUsed(look).map(function (id) {
      return tx('photos', 'readonly', function (s) { return s.get('v' + id); }).then(function (b) { if (!b) return; if (b.size > 1.2e8) { left++; return; } return dataUrl(b).then(function (u) { d.vids[id] = u; }); }).catch(function () {}); })); })
      .then(function () { download(new Blob([JSON.stringify(d)], { type: 'application/json' }), fname('.stagelook')); say((window.stageApp ? '' : 'Design file saved. Open it here on any computer to keep working.') + (left ? ' A video over 120 MB was left out, so it shows as a still picture.' : '')); }).catch(function () { say('The design file could not be made.'); });
  };
  function cleanItems(list, h, tell) {       // only take what we understand from a file
    var ids = {}, num = function (v, a, b, d) { return typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : d; };
    var out = (Array.isArray(list) ? list : []).slice(0, 400).filter(function (i) { return i && NAMES.hasOwnProperty(i.t); }).map(function (i) {
      var o = { id: uid(), t: i.t, size: num(i.size, 0.03, 3, 0.8) }; ids[String(i.id)] = o; if (typeof i.grp === 'string' && /^[a-z0-9]+$/.test(i.grp)) o.grp = i.grp; if (typeof i.label === 'string' && i.label.trim()) o.label = i.label.trim().slice(0, 50); if (i.hide === true) o.hide = true;
      [['uni', 999], ['adr', 512], ['chn', 512]].forEach(function (q) { if (Number.isInteger(i[q[0]]) && i[q[0]] >= 1 && i[q[0]] <= q[1]) o[q[0]] = i[q[0]]; });
      if (GEAR[i.t]) {
        o.x = num(i.x, 0, W, 600); o.y = num(i.y, 0, h, h * 0.8); o.rot = num(i.rot, -90, 90, 0); o.yaw = num(i.yaw, -180, 180, 0); o.flip = !!i.flip; o.z = num(i.z, -999, 999, 0);
        if (GEAR[i.t].c) o.c = /^#[0-9a-f]{6}$/i.test(i.c) ? i.c : GEAR[i.t].c;
        var q = GEAR[i.t]; if (typeof i.dep === 'number') o.dep = num(i.dep, 0, 1, 0.5);
        if (q.r) { o.ww = num(i.ww, 20, 3000, q.r[0]); o.hh = num(i.hh, 10, 1500, q.r[1]); }
        if (q.l) o.lvl = num(i.lvl, 0, 1, 0.9);
        if (q.who) { ['c2', 'c3', 'skin', 'hair'].forEach(function (k) { if (/^#[0-9a-f]{6}$/i.test(i[k])) o[k] = i[k]; }); if (['stand', 'sing', 'raise', 'acoustic', 'electric', 'bass', 'keys', 'drums'].indexOf(i.pose) >= 0) o.pose = i.pose; if (['shirt', 'jacket', 'dress'].indexOf(i.wear) >= 0) o.wear = i.wear; }
        if (q.v) { o.show = ['glow', 'rays', 'hills', 'pic', 'video', 'text'].indexOf(i.show) < 0 ? q.show : i.show; if (typeof i.pic === 'string' && /^[a-z0-9]+$/.test(i.pic)) o.pic = i.pic; if (typeof i.vid === 'string' && /^[a-z0-9]+$/.test(i.vid)) o.vid = i.vid; if (typeof i.words === 'string') o.words = i.words.slice(0, 400); if (i.fit === 'stretch') o.fit = 'stretch'; }
        if (q.clip && i.on != null) { o.on = String(i.on); o.u = num(i.u, 0, 5000, 0); }
        if (GEAR[i.t].g && i.on != null) o.on = String(i.on);
        return o;
      }
      if (typeof i.dep === 'number') o.dep = num(i.dep, 0, 1, 0.5);
      if (i.t === 'truss') { o.x1 = num(i.x1, 0, W, 100); o.y1 = num(i.y1, 0, h, 100); o.x2 = num(i.x2, 0, W, 500); o.y2 = num(i.y2, 0, h, 100); return o; }
      o.x = num(i.x, 0, W, 600); o.y = num(i.y, 0, h, 100); o.c = /^#[0-9a-f]{6}$/i.test(i.c) ? i.c : COLORS[1][1]; o.lvl = num(i.lvl, 0, 1, 1); o.spread = num(i.spread, 0.02, 1.2, 0.2); if (FIX.some(function (f) { return f.id === i.fix; })) o.fix = i.fix;
      o.ax = num(i.ax, -3000, 3000, 0); o.ay = num(i.ay, -3000, 3000, i.t === 'up' ? -250 : 250);
      if (i.t !== 'up') { o.floor = !!i.floor; o.land = ['floor', 'wall', 'air'].indexOf(i.land) < 0 ? 'floor' : i.land; }
      if (B(i.t) === 'par') o.face = !!i.face;
      if (i.on != null) { o.on = String(i.on); o.u = num(i.u, 0, 5000, 0); }
      return o;
    });
    out.forEach(function (o) { if (o.on) { var t = ids[o.on]; if (t && t.t === (GEAR[o.t] && GEAR[o.t].g ? 'gstand' : 'truss')) o.on = t.id; else { delete o.on; delete o.u; } } });
    if (tell) Object.keys(ids).forEach(function (k) { tell[k] = ids[k].id; });
    return out;
  }
  function cleanStage(t, w, h) {
    if (!t || !Array.isArray(t.q) || t.q.length !== 4 || !(t.ph > 0)) return null;
    var ok = t.q.every(function (p) { return Array.isArray(p) && isFinite(p[0]) && isFinite(p[1]) && typeof p[0] === 'number' && typeof p[1] === 'number'; });
    var q = ok && t.q.map(function (p) { return [clamp(p[0], 0, W), clamp(p[1], 0, h)]; });
    return ok && q[1][0] > q[0][0] && q[2][0] > q[3][0] && q[3][1] > q[0][1] && q[2][1] > q[1][1] ? { q: q, ph: clamp(t.ph, 6, h) } : null;
  }
  function cleanScenes(d, h, ids) {    // each scene goes through the same checks as the lights themselves
    var out = []; (Array.isArray(d.scenes) ? d.scenes : []).slice(0, 40).forEach(function (q) {
      if (!q || typeof q !== 'object') return; var num = function (v, e) { return typeof v === 'number' && isFinite(v) ? clamp(v, 0, 1) : e; }, o = { id: uid(), name: String(q.name || 'Scene').slice(0, 30), room: num(q.room, 0.4), haze: num(q.haze, 0.7), crowd: !!q.crowd, g: {}, it: {} };
      Object.keys(q.g || {}).slice(0, 60).forEach(function (k) { if (/^[a-z0-9]+$/.test(k) && q.g[k]) o.g[k] = { v: num(q.g[k].v, 1), off: !!q.g[k].off }; });
      (d.items || []).forEach(function (i) { var e = i && q.it && q.it[i.id], n = i && ids[String(i.id)]; if (!e || !n) return; var c = cleanItems([Object.assign({}, i, e, { on: null })], h)[0], w = o.it[n] = {}; if (c) KEEP.forEach(function (k) { if (e[k] != null && c[k] != null) w[k] = c[k]; }); });
      if (q.id === d.scene) out.at = o.id; out.push(o);
    }); return out;
  }
  function loadDesign(d, blob, demo) {
      return readPhoto(blob).then(function (c) {
        return startLook(c, String(d.name || 'My stage').slice(0, 60), cleanStage(d.stage, c.width, W * c.height / c.width), demo).then(function () {
          look.pics = {}; Object.keys(d.pics || {}).slice(0, 40).forEach(function (id) { if (/^[a-z0-9]+$/.test(id) && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d.pics[id])) look.pics[id] = d.pics[id]; });
          Object.keys(d.vids || {}).slice(0, 20).forEach(function (id) { var u = d.vids[id]; if (!/^[a-z0-9]+$/.test(id) || typeof u !== 'string' || !/^data:video\/[a-z0-9.+-]+;base64,/i.test(u.slice(0, 60))) return; try { var vb = unpack(u); setFilm(id, vb); tx('photos', 'readwrite', function (s) { return s.put(vb, 'v' + id); }).catch(function () {}); } catch (e) {} });
          look.groups = {}; Object.keys(d.groups || {}).slice(0, 60).forEach(function (id) {
            var q = d.groups[id]; if (!/^[a-z0-9]+$/.test(id) || !q) return; var o = { v: typeof q.v === 'number' && isFinite(q.v) ? clamp(q.v, 0, 1) : 1 }; if (q.off) o.off = true; if (typeof q.name === 'string') o.name = q.name.slice(0, 30); look.groups[id] = o;
          });
          var ids = {}; look.items = cleanItems(d.items, H(), ids); look.seats = cleanSeats(d.seats, H()); var cols = cleanPosts(d.posts); if (cols) look.posts = cols; look.crowd = !!d.crowd; look.full = typeof d.full === 'number' && isFinite(d.full) ? clamp(d.full, 0, 1) : 1; look.scenes = cleanScenes(d, H(), ids); look.scene = look.scenes.at || (look.scenes[0] && look.scenes[0].id) || null; look.sceneThumbs = {}; if ([0, 1, 2, 5].indexOf(d.fadeT) >= 0) look.fadeT = d.fadeT; if (typeof d.room === 'number') look.room = clamp(d.room, 0, 1); if (typeof d.haze === 'number') look.haze = clamp(d.haze, 0, 1);
          if (mark) endMark(false);
          place(); undo = []; redo = []; before = snap(); refresh(); 
          if (look.scenes.length) {    // a small picture for every scene
            var at = look.scene, hold = snap(); look.scenes.forEach(function (q) { look.scene = q.id; applyScene(q); look.sceneThumbs[q.id] = small(150, 0.7); });
            var o = JSON.parse(hold); look.items = o.items; look.room = o.room; look.haze = o.haze; look.groups = o.groups; look.scenes = o.scenes; look.scene = at; look.crowd = o.crowd; capture(); before = snap(); refresh();
          }
          return saveNow();
        });
      });
  }
  function openFile(f) {
    if (!f) return;
    say(''); f.text().then(function (txt) {
      var d = JSON.parse(txt);
      if (!d.stageDesigner || !/^data:image\/(jpeg|png|webp);base64,/.test(d.photo)) throw new Error('not ours');
      return loadDesign(d, unpack(d.photo));
    }).then(function () { $('sd-looks').close(); }).catch(function () { $('sd-looks').close(); say('That is not a Stage Designer file.'); });
  }
  /* ---------- share a look with a link: only when asked, only that look ---------- */
  var links = {};
  function shrink(src, w, q) { return new Promise(function (ok, no) { var im = new Image(); im.onload = function () { var k = Math.min(1, w / im.naturalWidth), c = newCanvas(im.naturalWidth * k, im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', q)); }; im.onerror = no; im.src = src; }); }
  function makeLink() {
    $('sd-share-go').disabled = true; $('sd-share-m').textContent = 'Making the link…'; capture();
    var d = JSON.parse(JSON.stringify(design())), used = {}, scan = function (i) { [i.pic, i.vid].forEach(function (p) { if (p) used[p] = 1; }); };
    d.items.forEach(scan); d.scenes.forEach(function (s) { Object.keys(s.it).forEach(function (k) { scan(s.it[k]); }); });
    var ids = Object.keys(d.pics).filter(function (p) { return used[p]; }), all = d.pics; d.pics = {};
    var pw = 1800, attempt = function () {
      return dataUrl(photoBlob).then(function (p) { return shrink(p, pw, 0.82); }).then(function (p) { d.photo = p; return Promise.all(ids.map(function (id) { return shrink(all[id], pw / 2.4, 0.75).then(function (u) { d.pics[id] = u; }); })); })
        .then(function () { var t = JSON.stringify(d); if (t.length > 2.3e6 && pw > 700) { pw *= 0.7; return attempt(); } return t; });
    };
    attempt().then(function (t) { return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: t }); })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok || !j.id) throw new Error(j.error || r.status); return j; }); })
      .then(function (j) {
        var u = (window.stageApp ? window.stageApp.site : location.origin) + '/stage-designer#look=' + j.id; links[look.id] = u; $('sd-share-url').value = u; hide('sd-share-out', false); hide('sd-share-go', true); hide('sd-share-send', !navigator.share);
        $('sd-share-m').textContent = 'Anyone with this link can see this look and its photo. It works for ' + (j.days || 90) + ' days. If you change the look, make a new link.'; $('sd-share-url').select();
      }).catch(function (e) { $('sd-share-m').textContent = e.message === 'slow down' ? 'That is a lot of links in one hour. Try again a little later.' : e.message === 'full' ? 'There is no room for more links right now. Save a design file and send that instead.' : 'The link could not be made. Check the internet connection and try again, or send a design file instead.'; })
      .then(function () { $('sd-share-go').disabled = false; });
  }
  $('sd-share-b').onclick = function () { if (!look || mark) return; hide('sd-share-out', true); hide('sd-share-go', false); $('sd-share-m').textContent = 'This puts a copy of "' + look.name + '" online, photo included, so someone with the link can open it on a phone or computer. They can look at it and tap through the scenes, and they can\'t change yours.'; $('sd-share').showModal(); };
  $('sd-share-go').onclick = makeLink; $('sd-share-x').onclick = function () { $('sd-share').close(); };
  $('sd-share-copy').onclick = function () { copyText($('sd-share-url').value, this, $('sd-share-url')); };
  $('sd-share-send').onclick = function () { navigator.share({ title: look.name, url: $('sd-share-url').value }).catch(function () {}); };
  function copyText(t, b, box) {
    var was = b.textContent, done = function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = was; }, 1800); }, old = function () { var a = box || document.createElement('textarea'); if (!box) { a.value = t; $('sd-paper').append(a); } a.select(); var ok = document.execCommand('copy'); if (!box) a.remove(); if (ok) done(); };
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(done, old); else old();
  }
  function openShared(id) {
    say('Opening the look…');
    return tx('looks', 'readonly', function (s) { return s.getAll(); }).catch(function () { return []; }).then(function (all) {
      var had = all.find(function (l) { return l.shared === id; }); if (had) return openLook(had.id);
      return fetch(API + '?id=' + encodeURIComponent(id)).then(function (r) { if (!r.ok) throw new Error(r.status === 404 ? 'gone' : 'net'); return r.json(); }).then(function (d) {
        if (!d.stageDesigner || !/^data:image\/jpeg;base64,/.test(d.photo)) throw new Error('gone');
        return loadDesign(d, unpack(d.photo)).then(function () { look.shared = id; refresh(); fit(); return saveNow(); });
      });
    }).then(function () { say(''); }).catch(function (e) { if (!look) $('sd-empty').hidden = false; say(e.message === 'gone' ? 'That link has run out or is not right. Ask for a new one.' : 'The look would not open. Check the internet connection and try again.'); });
  }

  /* ---------- on paper: the gear list and the light plot ---------- */
  function el(t, cls, kids) { var e = document.createElement(t); if (cls) e.className = cls; [].concat(kids == null ? [] : kids).forEach(function (k) { e.append(k); }); return e; }
  function table(cls, head, rows) { return el('table', cls, [el('thead', '', el('tr', '', head.map(function (h) { return el('th', '', h); }))), el('tbody', '', rows.map(function (r) { return el('tr', r.cls || '', (r.c || r).map(function (c) { return el('td', '', c); })); }))]); }
  function feetOf(cm) { return Math.round(cm / 30.48); }
  function floorUnder(it) { var f = floor(look.stage); return mix(f.fy, f.by, depthOf(it)); }
  function across(x, y) {              // feet from the middle of the stage, at that depth
    var q = look.stage.q, f = floor(look.stage), t = (y - f.by) / (f.fy - f.by || 1); return (x - mix((q[0][0] + q[1][0]) / 2, (q[2][0] + q[3][0]) / 2, t)) / perCm(y) / 30.48;
  }
  function side(ft) { var n = Math.round(Math.abs(ft)); return n < 1 ? 'Center' : n + ' ft ' + (ft < 0 ? 'left' : 'right'); }
  function trussLen(t) { var y = floorUnder(t); return trussInfo(t).len / perCm(y) / 30.48; }
  function gearList() {
    var sets = [['Lights', 'lights'], ['Sound and video', 'av'], ['Band', 'band'], ['Stage', 'stage']], bag = {}, power = 0, known = 0, unknown = 0, feet = 0;
    look.items.forEach(function (i) {
      if (GEAR[i.t] && (GEAR[i.t].who || GEAR[i.t].old)) return;
      var g = GEAR[i.t] ? GEAR[i.t].tray : 'lights', f = fixOf(i), ls = f && f.l ? Math.round(deg(i.spread)) + '° lens' : '', sz = GEAR[i.t] && GEAR[i.t].r ? (i.ww / 30.48).toFixed(1).replace('.0', '') + ' × ' + (i.hh / 30.48).toFixed(1).replace('.0', '') + ' ft' : i.t === 'truss' && look.stage ? Math.round(trussLen(i)) + ' ft' : '', k = g + '|' + modelOf(i) + '|' + (ls || sz), o = bag[k] = bag[k] || { g: g, n: modelOf(i), kind: modelOf(i) === NAMES[i.t] ? '' : NAMES[i.t], x: ls || sz, q: 0 };
      o.q++; if (i.t === 'truss') feet++; if (i.lvl != null && !GEAR[i.t]) { if (f && f.w) { power += f.w; known++; } else unknown++; }
    });
    return { sets: sets.map(function (s) { return { n: s[0], rows: Object.keys(bag).map(function (k) { return bag[k]; }).filter(function (o) { return o.g === s[1]; }) }; }).filter(function (s) { return s.rows.length; }), power: power, known: known, unknown: unknown };
  }
  function today() { return new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }); }
  function countOf(rows) { return rows.reduce(function (a, r) { return a + r.q; }, 0); }
  function dmxList() {                 // by universe, then address: the order you patch the desk in
    var num = dmxNumbers(), bad = dmxCheck(); return look.items.filter(function (i) { return hasDmx(i) && i.adr; }).sort(function (a, b) { return (a.uni || 1) - (b.uni || 1) || a.adr - b.adr; }).map(function (i) { return [String(i.uni || 1), String(i.adr), chans(i) ? dmxUses(i) : '', modelOf(i), num[i.id].charAt(0) === '#' ? num[i.id] : '', bad[i.id] ? bad[i.id].t : '']; });
  }
  function csvRow(r) { return r.map(function (c) { c = String(c); if (/^[=+\-@]/.test(c)) c = "'" + c; return '"' + c.replace(/"/g, '""') + '"'; }).join(','); }
  function gearSheet() {
    var L = gearList(), s = el('div', 'sheet list', [el('h1', '', look.name), el('p', 'sub', 'Gear list, ' + today())]);
    if (!L.sets.length) s.append(el('p', '', 'Nothing on the stage yet.'));
    L.sets.forEach(function (g) { s.append(el('h2', '', g.n + ' (' + countOf(g.rows) + ')'), table('', ['How many', 'What', 'Size or lens'], g.rows.map(function (r) { return [String(r.q), r.n + (r.kind ? ' (' + r.kind.toLowerCase() + ')' : ''), r.x]; }))); });
    var D = dmxList(), dh = ['Universe', 'Address', 'Channels', 'Light', 'On the plot', 'Check']; if (D.length) s.append(el('h2', '', 'DMX addresses (' + D.length + ')'), table('dmx', dh, D));
    if (L.power) s.append(el('p', 'sub', 'Power: about ' + L.power.toLocaleString() + ' watts at full for the ' + L.known + ' lights with a known rating' + (L.unknown ? '. ' + L.unknown + ' more lights have no rating here, so add theirs.' : '.')));
    s.append(el('p', 'sub', 'Counted from the picture. Cables, clamps, safety cables and power are not on it.'));
    return { node: s, text: look.name + '\n' + L.sets.map(function (g) { return '\n' + g.n + '\n' + g.rows.map(function (r) { return r.q + ' x ' + r.n + (r.kind ? ' (' + r.kind.toLowerCase() + ')' : '') + (r.x ? ', ' + r.x : ''); }).join('\n'); }).join('\n') + (D.length ? '\n\nDMX addresses (universe/address)\n' + D.map(function (r) { return r[0] + '/' + r[1] + '  ' + r[3] + (r[4] ? ' ' + r[4] : '') + (r[2] ? ', channels ' + r[2] : '') + (r[5] ? '. ' + r[5] : ''); }).join('\n') : ''),
      csv: 'How many,What,Kind,Size or lens,Section\r\n' + L.sets.map(function (g) { return g.rows.map(function (r) { return csvRow([r.q, r.n, r.kind, r.x, g.n]); }).join('\r\n'); }).join('\r\n') + (D.length ? '\r\n\r\n' + csvRow(dh) + '\r\n' + D.map(csvRow).join('\r\n') : '') };
  }
  function colorName(c) { var p = rgb(c).split(','), b = null, d0 = 1e9; COLORS.forEach(function (q) { var o = rgb(q[1]).split(','), d = 0; for (var i = 0; i < 3; i++) d += Math.pow(p[i] - o[i], 2); if (d < d0) { d0 = d; b = q[0]; } }); return b; }
  function aimText(it) {
    if (GEAR[it.t]) return ''; if (it.t === 'house') return 'Seats'; if (it.face) return 'The crowd'; if (it.t === 'up') return 'Up the wall'; if (it.land === 'air') return 'Air'; if (it.land === 'wall') return 'Wall'; if (!look.stage) return 'Stage';
    var a = aim(it, null), p = onStage(a.ex, a.ey), best = null, d0 = 130;
    look.items.forEach(function (o) { if (!GEAR[o.t] || o.hide || floats(o.t) || GEAR[o.t].l || o.on || /^(gstand|wedge|chairs|riser|drape)$/.test(o.t)) return; var d = Math.abs(o.x - p.x) / perCm(p.y); if (GEAR[o.t].who) d *= 0.5; if (d < d0) { d0 = d; best = o; } });
    return best ? best.label || ROLE[best.pose] || NAMES[best.t] : 'Stage, ' + side(across(p.x, p.y)).toLowerCase();
  }
  function plotLights(all) {         // in the order they hang; all: also the ones that are not in this scene
    var tr = look.items.filter(function (i) { return i.t === 'truss'; }).sort(function (a, b) { return a.y1 - b.y1; }), rank = function (i) { return i.on ? tr.findIndex(function (t) { return t.id === i.on; }) : i.t === 'house' ? 900 : i.t === 'up' || i.floor || GEAR[i.t] && !floats(i.t) ? 800 : 700; };
    var L = look.items.filter(function (i) { return hasDmx(i) && (all || !i.hide); }).sort(function (a, b) { return rank(a) - rank(b) || (a.t === 'house' ? Math.round((a.y - b.y) / 25) : 0) || a.x - b.x; });
    return { tr: tr, L: L };
  }
  function plotSheet() {
    var P = plotLights(), L = P.L, st = look.stage, s = el('div', 'sheet plot'), sc = sceneNow(), art = el('div', 'art'), rows = [], i, NS = 'http://www.w3.org/2000/svg';
    s.append(el('div', 'phead', [el('h1', '', look.name), el('p', 'sub', 'Light plot' + (sc ? ', "' + sc.name + '" scene' : '') + ', ' + today() + '. Left and right are as you face the stage.')]));
    // the photo with a number on every light, room lights up enough to see it
    var hall = look.crowd; look.crowd = false; var hold = look.room, hf = fade, c = newCanvas(1700, 1700 * look.h / look.w), g = c.getContext('2d'), k = 1700 / W; fade = null; look.room = Math.max(look.room, 0.5); compose(g, c.width, c.height, {}, null); look.room = hold; look.crowd = hall; fade = hf;
    // cropped to where the lights and the stage are, so the numbers print big enough to read
    var x0 = W, x1 = 0, y0 = H(), y1 = 0, see = function (a, b) { x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); };
    L.forEach(function (it) { var b = bounds(it); see(b[0], b[1]); see(b[0] + b[2], b[1] + b[3]); }); if (st) st.q.forEach(function (q) { see(q[0], q[1]); }); if (!L.length || !st) { x0 = 0; x1 = W; y0 = 0; y1 = H(); }
    x0 = Math.max(0, x0 - 40); x1 = Math.min(W, x1 + 40); y0 = Math.max(0, y0 - 45); y1 = Math.min(H(), y1 + 30);
    var o = newCanvas(1500, 1500 * (y1 - y0) / (x1 - x0)), z = 1500 / (x1 - x0), R = 21, taken = []; o.getContext('2d').drawImage(c, x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k, 0, 0, o.width, o.height); c = o; g = c.getContext('2d');
    L.forEach(function (it, n) {
      var b = bounds(it), up = it.on || it.t === 'house' || floats(it.t), x = clamp((b[0] + b[2] / 2 - x0) * z, R, 1500 - R), y = clamp((up ? b[1] : b[1] + b[3] / 2) * z - y0 * z - (up ? R * 0.7 : 0), R, c.height - R), y2 = y;
      for (var t = 1; t < 8 && taken.some(function (q) { return Math.hypot(q[0] - x, q[1] - y) < R * 1.9; }); t++) y = clamp(y2 + (t % 2 ? -1 : 1) * Math.ceil(t / 2) * R * 2, R, c.height - R); taken.push([x, y]);
      g.fillStyle = '#fff'; g.strokeStyle = '#111'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#111'; g.font = '700 25px Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n + 1, x, y + 1);
    });
    g.font = '700 19px Arial,sans-serif'; var tags = [];   // the address goes under its number, or over it, where there is room
    L.forEach(function (it, n) {
      var a = dmxName(it), q = taken[n]; if (!a) return; var w = g.measureText(a).width + 12, h = 24, x = clamp(q[0], w / 2, 1500 - w / 2);
      [R + 13, -R - 13].some(function (dy) {
        var y = q[1] + dy, hit = y < h / 2 || y > c.height - h / 2 || taken.some(function (o, i) { return i !== n && Math.abs(o[0] - x) < R + w / 2 && Math.abs(o[1] - y) < R + h / 2 - 3; }) || tags.some(function (o) { return Math.abs(o[0] - x) < (o[2] + w) / 2 && Math.abs(o[1] - y) < h; }); if (hit) return false;
        tags.push([x, y, w]); g.fillStyle = '#111'; g.fillRect(x - w / 2, y - h / 2, w, h); g.fillStyle = '#fff'; g.fillText(a, x, y + 1); return true;
      });
    });
    var im = new Image(); im.src = c.toDataURL('image/jpeg', 0.88); im.alt = 'The stage with every light numbered'; art.append(im);
    if (st) {                          // from above
      var f = floor(st), fw = Math.max(f.fw / perCm(f.fy), f.bw / perCm(f.by)) / 30.48, V = 1000, D = 330, ft = V * 0.88 / fw, svg = document.createElementNS(NS, 'svg'), X = function (a) { return V / 2 + a * ft; }, Y = function (d) { return 40 + (1 - d) * D; };
      svg.setAttribute('viewBox', '0 0 1000 440'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'The stage from above');
      var put = function (n, a, t) { var e = document.createElementNS(NS, n); Object.keys(a).forEach(function (q) { e.setAttribute(q, a[q]); }); if (t != null) e.textContent = t; svg.append(e); };
      put('rect', { x: X(-fw / 2), y: 40, width: fw * ft, height: D, fill: '#f6f3ec', stroke: '#111', 'stroke-width': 2 }); put('text', { x: V / 2, y: 26, 'text-anchor': 'middle', 'font-size': 23 }, 'Back of the stage'); put('text', { x: V / 2, y: 402, 'text-anchor': 'middle', 'font-size': 23 }, 'Front of the stage, ' + Math.round(fw) + ' ft wide'); put('line', { x1: V / 2, x2: V / 2, y1: 40, y2: 40 + D, stroke: '#aaa', 'stroke-dasharray': '6 6' });
      look.items.forEach(function (o) { var q = GEAR[o.t]; if (!q || o.hide || floats(o.t) || q.l || q.o || o.on || o.t === 'gstand' || !st) return; var w = Math.max(14, (q.r ? o.ww : q.w) / 30.48 * ft), d = depthOf(o), x = X(across(o.x, floorUnder(o))); put(q.who ? 'circle' : 'rect', q.who ? { cx: x, cy: Y(d), r: 9, fill: '#d8d3c6' } : { x: x - w / 2, y: Y(d) - 9, width: w, height: 18, rx: 3, fill: '#d8d3c6' }); if (w > 74) put('text', { x: x, y: Y(d) + 5, 'text-anchor': 'middle', 'font-size': 15, fill: '#666' }, NAMES[o.t]); });
      P.tr.forEach(function (t, n) { var y = floorUnder(t), d = Y(depthOf(t)), a = X(across(Math.min(t.x1, t.x2), y)), b = X(across(Math.max(t.x1, t.x2), y)); put('line', { x1: a, x2: b, y1: d, y2: d, stroke: '#333', 'stroke-width': 9 }); put('line', { x1: a, x2: b, y1: d, y2: d, stroke: '#fff', 'stroke-width': 5 }); put('text', { x: a - 6, y: d + 6, 'text-anchor': 'end', 'font-size': 19 }, 'Truss ' + (n + 1)); });
      var spots = [];
      L.forEach(function (it, n) {
        if (it.t === 'house') return; var y = floorUnder(it), x = clamp(X(across(it.x, y)), 14, 986), d = Y(depthOf(it)), m = !GEAR[it.t] && it.land === 'floor' && !it.face ? aim(it, null) : null;
        if (m) { var e = onStage(m.ex, m.ey), ed = (f.fy - e.y) / (f.fy - f.by || 1); put('line', { x1: x, y1: d, x2: X(across(e.x, e.y)), y2: Y(ed), stroke: '#999', 'stroke-width': 1.5 }); put('circle', { cx: X(across(e.x, e.y)), cy: Y(ed), r: 4, fill: '#999' }); }
        spots.push([x, d, n + 1, it]);
      });
      spots.forEach(function (q, a) { for (var t = 0; t < 5 && spots.slice(0, a).some(function (o) { return Math.hypot(o[0] - q[0], o[1] - q[1]) < 32; }); t++) q[1] += q[1] > 300 ? -34 : 34; put('circle', { cx: q[0], cy: q[1], r: 17, fill: '#fff', stroke: '#111', 'stroke-width': 2 }); put('text', { x: q[0], y: q[1] + 7, 'text-anchor': 'middle', 'font-size': 20, 'font-weight': 700 }, q[2]); });
      if (L.some(function (q) { return q.t === 'house'; })) put('text', { x: V / 2, y: 428, 'text-anchor': 'middle', 'font-size': 19, fill: '#555' }, 'House pendants hang over the seats and are numbered on the picture.');
      art.append(svg);
    }
    var dmx = L.some(function (q) { return q.adr; }), wrong = dmxCheck(), clash = L.map(function (q, n) { return wrong[q.id] && wrong[q.id].bad ? n + 1 : 0; }).filter(Boolean);
    for (i = 0; i < L.length; i++) {
      var it = L[i], j = i, key = function (q) { return modelOf(q) + '|' + Math.round(deg(q.spread)) + '|' + q.c + '|' + chans(q); }, step = null;
      if (it.t === 'house') while (L[j + 1] && L[j + 1].t === 'house' && key(L[j + 1]) === key(it)) {   // pendants share a line while their addresses are the same or count up evenly
        var p = L[j], q = L[j + 1], d = p.adr && q.adr && (p.uni || 1) === (q.uni || 1) ? q.adr - p.adr : p.adr || q.adr ? NaN : 0; if (d !== 0 && d !== chans(q) || step != null && d !== step) break; step = d; j++;
      }
      var hang = it.on ? 'Truss ' + (P.tr.findIndex(function (t) { return t.id === it.on; }) + 1) : it.t === 'house' ? 'Ceiling' : it.floor || it.t === 'up' || GEAR[it.t] && !floats(it.t) ? 'Floor' : 'Hanging', up = '', where = '';
      if (st && it.t !== 'house') { var fy = floorUnder(it); where = side(across(it.x, fy)); if (hang !== 'Floor') { up = feetOf((fy - it.y) / perCm(fy)); if (up < 1) { hang = 'Back wall'; up = ''; } else up += ' ft'; } }
      rows.push([i === j ? String(i + 1) : (i + 1) + ' to ' + (j + 1), modelOf(it) + (i === j ? '' : ' ×' + (j - i + 1))].concat(dmx ? [i === j || !it.adr || L[j].adr === it.adr ? dmxName(it) : dmxName(it) + ' to ' + L[j].adr] : [], [hang, where, up, aimText(it), it.spread && !it.face ? Math.round(deg(it.spread)) + '°' : '', colorName(it.c), Math.round(live(it).lvl * 100) + '%'])); i = j;
    }
    s.append(art); var cols = el('div', 'cols'), per = Math.ceil(rows.length / 2), head = ['#', 'Light'].concat(dmx ? ['DMX'] : [], ['On', 'Across', 'Height', 'Points at', 'Beam', 'Color', 'Level']);
    if (!rows.length) cols.append(el('p', '', 'No lights yet.')); else for (i = 0; i < rows.length; i += per) cols.append(table(dmx ? 'dmx' : '', head, rows.slice(i, i + per)));
    s.append(cols, el('p', 'sub fine', (dmx ? 'DMX is universe/address. ' : '') + (clash.length ? 'CHECK THE ADDRESSES of ' + (clash.length > 1 ? 'lights ' : 'light ') + clash.join(', ') + '. ' : '') + (st ? 'Distances are estimates from the photo, not measurements; front to back is not to scale. ' : 'Mark the stage in Stage Designer to add distances and a view from above. ') + 'Check weight, power and rigging with someone qualified before hanging anything.'));
    return { node: s };
  }
  function fitPlot(s) { var z = 11; s.style.setProperty('--z', z + 'px'); while (z > 6 && s.scrollHeight > s.clientHeight + 1) { z -= 0.25; s.style.setProperty('--z', z + 'px'); } }
  var paper = null;
  function showPaper(kind) {
    if (!look || mark) return; if (fade) fade = null; capture(); paper = kind === 'plot' ? plotSheet() : gearSheet(); var box = $('sd-paper-in'); box.textContent = ''; box.append(paper.node);
    $('sd-paper-h').textContent = kind === 'plot' ? 'Light plot' : 'Gear list'; hide('sd-paper-copy', !paper.text); hide('sd-paper-csv', !paper.csv); if (!$('sd-paper').open) $('sd-paper').showModal();
    var im = paper.node.querySelector('img'); if (im) { im.onload = function () { fitPlot(paper.node); }; fitPlot(paper.node); }
  }
  $('sd-list-b').onclick = function () { showPaper('list'); }; $('sd-plot-b').onclick = function () { showPaper('plot'); }; $('sd-paper-x').onclick = function () { $('sd-paper').close(); };
  $('sd-paper-copy').onclick = function () { copyText(paper.text, this); };
  $('sd-paper-csv').onclick = function () { download(new Blob(['\ufeff' + paper.csv], { type: 'text/csv' }), fname(' - gear list.csv')); };
  $('sd-paper-pdf').onclick = $('sd-paper-print').onclick = function () {
    var pdf = this.id === 'sd-paper-pdf';
    var a = document.getElementById('sd-print') || document.body.appendChild(el('div')); a.id = 'sd-print'; a.textContent = ''; a.append(paper.node.cloneNode(true)); var was = document.title; document.title = fname(paper.csv ? ' - gear list' : ' - light plot');
    var im = a.querySelector('img'), go = function () { if (pdf) window.stageApp.pdf(document.title).then(function (ok) { if (ok) say('PDF saved.'); }, function () { say('The PDF could not be saved.'); }); else window.print(); document.title = was; }; if (im && im.decode) im.decode().then(go, go); else go();
  };
  // The demo: a church stage with a full band, a light rig and five scenes. It opens fresh every time; Save to My looks keeps a copy.
  var demoBusy = false;
  function openDemo() {
    if (demoBusy) return Promise.resolve(); demoBusy = true; say('Opening the demo…');
    var get = function (u) { return fetch(u).then(function (q) { if (!q.ok) throw new Error(q.status); return q; }); };
    return get('/stage-demo.json').then(function (q) { return q.json(); }).then(function (d) {
      return get('/img/stage-demo.jpg').then(function (q) { return q.blob(); }).then(function (b) { return loadDesign(d, b, d.demo); }).then(function () {
        tx('looks', 'readonly', function (s) { return s.getAll(); }).then(function (all) { all.forEach(function (l) { if (l.demo) tx('looks', 'readwrite', function (q) { return q.delete(l.id); }).then(function () { dropPhoto(l.photo); }); }); }).catch(function () {});   // demos kept by earlier versions
      });
    }).then(function () { say('Tap a scene under the picture, or press 1 to 5, to fade between them.'); }).catch(function () { say('The demo would not open. Check the internet connection and try again.'); }).then(function () { demoBusy = false; if ($('sd-looks').open) $('sd-looks').close(); if (!look) $('sd-empty').hidden = false; });
  }

  /* ---------- my looks ---------- */
  function openLook(id) {
    return (saveT ? saveNow() : Promise.resolve()).then(function () { return tx('looks', 'readonly', function (s) { return s.get(id); }); }).then(function (l) {
      if (!l) throw new Error('gone');
      return tx('photos', 'readonly', function (s) { return s.get(l.photo); }).then(function (b) { return readPhoto(b).then(function (c) { show(l, c, b); status(window.stageApp ? 'Saved' : 'Saved in this browser'); try { localStorage.setItem('sd-last', id); } catch (e) {} }); });
    });
  }
  function listLooks() {
    return tx('looks', 'readonly', function (s) { return s.getAll(); }).then(function (all) {
      var box = $('sd-all'); box.textContent = ''; all.sort(function (a, b) { return b.updated - a.updated; });
      if (!all.length) box.textContent = 'No saved looks yet.';
      all.forEach(function (l) {
        var d = document.createElement('div'), o = document.createElement('button'), im = new Image(), s = document.createElement('span'), x = document.createElement('button');
        d.className = 'sd-look'; o.type = x.type = 'button'; o.className = 'sd-look-open'; im.src = l.thumb || ''; im.alt = ''; s.textContent = l.name + (look && l.id === look.id ? ' (open now)' : '');
        o.append(im, s); o.onclick = function () { openLook(l.id).then(function () { $('sd-looks').close(); }).catch(function () { $('sd-looks').close(); say('That look would not open.'); }); };
        x.className = 'sd-del'; x.textContent = 'Delete'; x.setAttribute('aria-label', 'Delete ' + l.name);
        x.onclick = function () {
          if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = 'Really delete?'; setTimeout(function () { delete x.dataset.sure; x.textContent = 'Delete'; }, 4000); return; }
          if (look && look.id === l.id) { clearTimeout(saveT); saveT = null; look = null; photo = null; sel = null; $('sd-app').hidden = true; $('sd-empty').hidden = false; }
          tx('looks', 'readwrite', function (q) { return q.delete(l.id); }).then(function () { dropPhoto(l.photo); listLooks(); });
        };
        d.append(o, x); box.appendChild(d);
      });
      return all;
    });
  }
  function showLooks() { (saveT ? saveNow() : Promise.resolve()).then(listLooks).catch(function () { $('sd-all').textContent = 'This browser is not letting the page save looks. Use design files instead.'; }).then(function () { $('sd-looks').showModal(); }); }
  $('sd-mine').onclick = showLooks; $('sd-mine2').onclick = showLooks; $('sd-looks-x').onclick = function () { $('sd-looks').close(); };
  $('sd-demo-save').onclick = function () { $('sd-copy').click(); }; $('sd-demo-reset').onclick = openDemo;
  $('sd-own').onclick = function () { $('sd-copy').click(); };
  $('sd-copy').onclick = function () {
    if (!look) return; var demo = look.demo;
    saveNow().then(function () { look = JSON.parse(JSON.stringify(look)); look.id = uid(); delete look.demo; look.name = demo ? 'My church stage' : (look.name + ' copy').slice(0, 60); if (demo) { look.photo = uid(); return tx('photos', 'readwrite', function (s) { return s.put(photoBlob, look.photo); }); } }).then(function () { $('sd-name').value = look.name; delete look.shared; undo = []; redo = []; before = snap(); refresh(); fit(); return saveNow(); }).then(function () { say(demo ? 'Saved to My looks as "My church stage". Changes from here on are kept.' : 'This is a new copy. The first one is still in My looks.'); });
  };

  // drop a photo or a design file anywhere on the page
  document.addEventListener('dragover', function (e) { e.preventDefault(); });
  document.addEventListener('drop', function (e) { e.preventDefault(); var f = e.dataTransfer.files[0]; if (f) /\.(json|stagelook)$/i.test(f.name) ? openFile(f) : newFromFile(f); });

  function demo2(d, t) { d.t = t; return d; }
  // little pictures on the parts tray, drawn with the real parts
  document.querySelectorAll('[data-add] canvas').forEach(function (c) {
    var g = c.getContext('2d'), t = c.parentNode.getAttribute('data-add'), k = c.width / 120;
    if (GEAR[t]) { var q = GEAR[t], z = Math.min(104 / q.w, 82 / q.h); g.scale(k, k); g.translate(60 - (q.x || 0) * z, 86); g.scale(z, z); q.d(g, q.c);
      var demo = { ww: 160, hh: t === 'tv' ? 70 : t === 'screen' ? 100 : t === 'strings' ? 60 : 90, c: q.c || '#3d9bff', lvl: 1, show: q.show, size: 1 / CM, x: 0, y: 0 }; if (t === 'tv') demo.ww = 124; if (t === 'xcross') { demo.ww = 100; demo.hh = 150; }
      if (q.v) { g.translate(0, -(q.up || 0)); window.StageGear.wallFace(g, demo); }
      if (q.glow) { q.glow(g, demo); g.globalCompositeOperation = 'lighter'; light(demo2(demo, t), newCanvas(1, 1).getContext('2d'), g, null); }
      return; }
    var it = t === 'truss' ? { t: t, size: 0.9, x1: 8, y1: 45, x2: 112, y2: 45 } : { t: t, size: 1, x: 60, y: t === 'up' ? 84 : 16, c: { mover: '#3d9bff', par: '#f0a020', up: '#a35cff', wash: '#ff4fa3', spot: '#f4f1e8', house: '#ffd9a0', laser: '#2fbf5b' }[t], lvl: 1, spread: t === 'laser' ? 0.7 : t === 'spot' ? 0.2 : t === 'wash' ? 0.6 : B(t) === 'mover' ? 0.35 : 0.42, land: 'air', ax: B(t) === 'mover' ? -20 : 0, ay: t === 'up' ? -80 : 56 };
    g.scale(k, k); gear(g, it, null); g.globalCompositeOperation = 'lighter'; light(it, newCanvas(1, 1).getContext('2d'), g, null); if (t === 'up') light(it, g, newCanvas(1, 1).getContext('2d'), null);
  });

  // designs saved at the old web address (gostream-remote.vercel.app) come over once, handed in by its move-designs page
  if (location.hash === '#bring') {
    history.replaceState(null, '', location.pathname);
    if (window.opener) {
      var OLD = 'https://gostream-remote.vercel.app', from = window.opener;
      window.addEventListener('message', function bring(e) {
        if (e.origin !== OLD || e.source !== from || !e.data || e.data.sd !== 'looks') return;
        window.removeEventListener('message', bring);
        var d = e.data;
        db().then(function (base) { return new Promise(function (ok, no) {
          var t = base.transaction(['looks', 'photos'], 'readwrite'), L = t.objectStore('looks'), P = t.objectStore('photos');
          d.keys.forEach(function (k, i) { P.put(d.photos[i], k); });
          d.looks.forEach(function (l) { var g = L.get(l.id); g.onsuccess = function () { if (!g.result || (g.result.updated || 0) < (l.updated || 0)) L.put(l); }; });
          t.oncomplete = ok; t.onerror = t.onabort = function () { no(t.error); };
        }); }).then(function () {
          try { if (d.last) localStorage.setItem('sd-last', d.last); } catch (x) {}
          from.postMessage({ sd: 'done' }, OLD); location.reload();
        }, function () { from.postMessage({ sd: 'failed' }, OLD); });
      });
      from.postMessage({ sd: 'ready' }, OLD);
    }
  }
  // pick up where you left off
  var boot = Promise.resolve();         // the last look has to be fully open before a file is opened over it
  var lastId = null; try { lastId = localStorage.getItem('sd-last'); } catch (e) {}
  var wantLook = (/^#look=([A-Za-z0-9_-]{16})$/.exec(location.hash) || [])[1];
  if (wantLook) { history.replaceState(null, '', location.pathname); lastId = null; openShared(wantLook); }
  window.addEventListener('hashchange', function () { var m = /^#look=([A-Za-z0-9_-]{16})$/.exec(location.hash); if (m) { history.replaceState(null, '', location.pathname); openShared(m[1]); } });
  // forget videos no saved look uses any more
  tx('looks', 'readonly', function (q) { return q.getAll(); }).then(function (all) { var used = {}; all.forEach(function (l) { vidsUsed(l).forEach(function (v) { used['v' + v] = 1; }); }); return tx('photos', 'readonly', function (q) { return q.getAllKeys(); }).then(function (keys) { var old = keys.filter(function (k) { return /^v/.test(k) && !used[k]; }); if (old.length && !Object.keys(films).length) return tx('photos', 'readwrite', function (q) { old.forEach(function (k) { q.delete(k); }); }); }); }).catch(function () {});
  if (window.stageApp) {                // running as the installed program
    document.documentElement.classList.add('sd-app'); hide('sd-paper-pdf', false); $('sd-paper-print').textContent = 'Print'; $('sd-tip-a').href = window.stageApp.site + '/tip'; $('sd-tip-a').target = '_blank';
    window.sdFlush = function () { return saveT ? saveNow() : null; };
    window.stageApp.onUpdate(function (u) { hide('sd-update', u.state !== 'ready'); $('sd-update-m').textContent = 'Version ' + u.version + ' is ready.'; });
    $('sd-update-go').onclick = function () { this.disabled = true; this.textContent = 'Updating…'; window.stageApp.install(); };
    window.stageApp.onOpen(function (name, text) { boot.then(function () { openFile(new File([text], name)); }); });
  }
  var wantDemo = location.hash === '#demo' || !wantLook && lastId === 'demo';
  if (wantDemo) { if (location.hash) history.replaceState(null, '', location.pathname); boot = openDemo(); if (!lastId) $('sd-empty').hidden = false; }
  else $('sd-empty').hidden = !!lastId || !!wantLook;
  if (lastId && !wantDemo) boot = openLook(lastId).catch(function () { $('sd-empty').hidden = false; });
})();
