'use strict';
/*
 * Graphics: everything drawn on the 1920×1080 web page(s) the switcher's web page input (or OBS / vMix) shows.
 * The booth computer keeps the graphics (graphics.json + a files folder), runs the timers (countdowns, auto-hide,
 * repeat, schedules, sequences, the rundown) and tells every open page and screen about changes at once.
 *
 * A layer is one graphic: { id, name, kind, on, group, out, x, y, w, h, style{...}, text{...}, items[], ... }
 *   kind: lower | text | clock | countdown | image | full | ticker | shape | qr | poll | score | weather
 * Commands (cmd.type 'gfx', cmd.op): see command() below.
 * Files: uploaded (kept in the files folder, named by their content) or linked (a file on the booth computer, used
 * where it is: big videos are not copied). Both are checked by their first bytes and served from /api/gfx-file/<id>.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createProPresenter, okHost, okPort } = require('./propresenter');

const KINDS = ['lower', 'text', 'clock', 'countdown', 'image', 'full', 'ticker', 'shape', 'qr', 'poll', 'score', 'weather'];
const ANIMS = ['off-left', 'off-right', 'off-down', 'fade', 'slide-left', 'slide-right', 'slide-up', 'slide-down', 'wipe', 'pop', 'blur', 'type', 'none'];
// "Build": each part (box, lines, picture, name, title, extras) comes in on its own, one after another
const BUILDS = ['', 'wipe', 'slide', 'pop', 'rise', 'drop', 'draw', 'type', 'blur', 'flip'];
const BUILD_OUTS = ['reverse', 'fade', 'slide', 'wipe', 'pop', 'drop', 'cut'];
const FX = ['spin', 'pulse', 'bounce', 'float', 'wiggle', 'shimmer', 'glow', 'breathe', 'path'];
const SHAPES3D = ['none', 'can', 'globe', 'coin', 'card', 'cube', 'tilt'];
const WARPS = ['none', 'wave', 'ripple', 'heat'];
// Fonts that come with the app (ui/fonts, SIL Open Font License) and a few every computer has
const FONTS = [
  'Inter, Segoe UI, Roboto, Arial, sans-serif',
  'Montserrat, sans-serif',
  'Poppins, sans-serif',
  'Roboto, sans-serif',
  'Open Sans, sans-serif',
  'DM Sans, sans-serif',
  'Source Sans 3, sans-serif',
  'Fira Sans, sans-serif',
  'Anton, Impact, sans-serif',
  'Archivo Black, sans-serif',
  'Bitter, Georgia, serif',
  'Lora, Georgia, serif',
  'Crimson Text, Georgia, serif',
  'Comic Relief, Comic Sans MS, sans-serif',
  'Arial, Helvetica, sans-serif',
  'Georgia, serif',
  'Impact, Haettenschweiler, sans-serif',
  'Trebuchet MS, sans-serif',
  'Verdana, sans-serif',
  'Courier New, monospace',
];
const TYPES = {
  png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
  ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2',
};
const FONT_EXT = ['ttf', 'otf', 'woff', 'woff2'];
const VIDEO_EXT = ['mp4', 'webm', 'mov'];
const W = 1920;
const H = 1080;
const FILE_ID = /^(?:[a-f0-9]{16}|L[a-f0-9]{15})\.(png|jpg|webp|gif|mp4|webm|mov|ttf|otf|woff2?)$/;

const color = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d);
const num = (v, lo, hi, d) => (v !== '' && v !== null && Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);
const str = (v, max, d = '') => (typeof v === 'string' ? v.slice(0, max) : d);
const pick = (v, list, d) => (list.includes(v) ? v : d);
const fileRef = (v, d) => (v === '' || FILE_ID.test(String(v)) ? String(v) : d);
const clone = (o) => JSON.parse(JSON.stringify(o));
const hhmm = (v, d) => (typeof v === 'string' && /^([01]?\d|2[0-3]):[0-5]\d$/.test(v) ? v : d);

/** Every field a graphic can have, with its starting value */
function baseLayer(kind) {
  return {
    name: { lower: 'Lower third', text: 'Text', clock: 'Clock', countdown: 'Countdown', image: 'Logo / image', full: 'Full screen', ticker: 'News ticker', shape: 'Shape', qr: 'QR code', poll: 'Poll', score: 'Scoreboard', weather: 'Weather' }[kind],
    kind,
    on: false,
    group: '',
    out: 'main', // main | second | both
    locked: false,
    hotkey: '',
    layout: '',
    x: 96, y: 96, w: 800, h: 160,
    rot: 0, flipX: false, flipY: false, opacity: 1,
    anim: 'fade', animMs: 550,
    build: '', buildOut: 'reverse', energy: 1, stagger: 90,
    deco: { bars: false, dot: false, check: false, ring: false },
    autoHide: 0,
    repeat: { every: 0, dur: 8 },
    sched: { at: '', days: '0123456', act: 'show' },
    style: {
      font: FONTS[0], size: 54, color: '#ffffff', size2: 32, color2: '#fac775', bold: true, italic: false, upper: false, spacing: 0,
      align: 'left', shadow: false, textFx: 'none', fxColor: '#000000', fxSize: 4, fitText: true,
      bg: '#0c0f16', bgAlpha: 0.88, bg2: '', gradAngle: 90, border: 0, borderColor: '#ef9f27', boxShadow: false,
      accent: '#ef9f27', accentW: 10, accentSide: 'left',
      r: [0, 0, 0, 0], pad: 22, fill: false, fixed: false, valign: 'middle',
      slant: 0, slantSide: 'right',
      tab: '', tabBg: '#d8452f', tabColor: '#ffffff', tabPlain: false,
      brush: false, // the box (and second line) drawn as a paint stroke
      tier2: 'none', tier2Bg: '#1b2a4a',
      logoTile: false, logoRound: false, logoSize: 0,
    },
    text: { line1: '', line2: '' },
    items: [],
    idx: 0,
    listMode: 'one', // one | build | cycle
    cycleSec: 6,
    image: '', fit: 'contain',
    bgImage: '', bgFit: 'cover', bgPlace: 'behind', bgSize: 220, bgX: 0, bgY: -60, bgFront: true,
    video: '', videoFit: 'cover',
    fx: [],
    shape3d: { t: 'none', speed: 8, tilt: 10, wraps: 1, back: '', faces: ['', '', '', ''] },
    warp: { t: 'none', speed: 5, size: 5, pole: 'left', shade: 5 },
    clock: { h24: false, seconds: false, date: false, layout: 'box' },
    cd: { mode: 'down', seconds: 300, to: '10:30', running: false, endAt: 0, startAt: 0, left: 300000, total: 300000, label: '', zeroText: '', hideAtZero: true, hold: 2, layout: 'plain', final: true, finalColor: '#ff4d4d', zeroAt: 0 },
    ticker: { speed: 120, label: 'NEWS', labelBg: '#d8452f', labelColor: '#ffffff', sep: '•', clock: false, temp: false },
    shape: { t: 'rect', icon: 'star', emoji: '⭐' },
    qr: { text: 'https://example.com', dark: '#000000', light: '#ffffff' },
    poll: { question: 'What do you think?' },
    score: { a: 'HOME', b: 'AWAY', sa: 0, sb: 0, ca: '#d8452f', cb: '#2f6fe0', period: '1st' },
    sheet: { url: '', every: 60 },
    lyrics: { on: false, lines: 'keep', verse: true, caps: false }, // the words come from the live ProPresenter slide
  };
}

/** A new graphic of a kind, placed and sized for that kind */
function defaults(kind) {
  const L = baseLayer(kind);
  const S = L.style;
  switch (kind) {
    case 'lower':
      Object.assign(L, { x: 96, y: 800, w: 1100, h: 160, anim: 'slide-left', autoHide: 6, layout: 'classic', text: { line1: 'Pastor John Smith', line2: 'Lead pastor' } });
      break;
    case 'text':
      Object.assign(L, { x: 96, y: 96, w: 900, h: 120, text: { line1: 'Welcome', line2: '' } });
      break;
    case 'clock':
      Object.assign(L, { x: 1560, y: 48, w: 300, h: 90 });
      Object.assign(S, { size: 48, r: [10, 10, 10, 10], pad: 16, align: 'center', accentW: 0 });
      break;
    case 'countdown':
      Object.assign(L, { x: 1460, y: 48, w: 400, h: 120, text: { line1: '', line2: '' } });
      Object.assign(S, { size: 64, size2: 26, r: [10, 10, 10, 10], pad: 16, align: 'center', accentW: 0 });
      L.cd.label = 'Service starts in';
      break;
    case 'image':
      Object.assign(L, { x: 1640, y: 40, w: 240, h: 140 });
      Object.assign(S, { bgAlpha: 0, accentW: 0, pad: 0 });
      break;
    case 'full':
      Object.assign(L, { x: 0, y: 0, w: W, h: H, text: { line1: "We'll be right back", line2: '' }, fit: 'cover' });
      Object.assign(S, { size: 96, size2: 44, bgAlpha: 1, align: 'center', accentW: 0, pad: 80, color2: '#d3d1c7' });
      break;
    case 'ticker':
      Object.assign(L, { x: 0, y: 1010, w: W, h: 70, items: [{ a: 'Welcome to our live stream' }, { a: 'Type your headlines in the Graphics window' }, { a: 'Each one scrolls past in turn' }] });
      Object.assign(S, { size: 34, size2: 30, accentW: 0, pad: 14, bgAlpha: 0.92 });
      break;
    case 'shape':
      Object.assign(L, { x: 860, y: 440, w: 200, h: 200 });
      Object.assign(S, { bg: '#f5b942', bgAlpha: 1, accentW: 0, pad: 0 });
      break;
    case 'qr':
      Object.assign(L, { x: 1600, y: 700, w: 260, h: 300, text: { line1: 'Scan to give', line2: '' } });
      Object.assign(S, { size: 28, bg: '#ffffff', bgAlpha: 1, color: '#111111', accentW: 0, pad: 16, r: [14, 14, 14, 14], align: 'center' });
      break;
    case 'poll':
      Object.assign(L, { x: 96, y: 560, w: 760, h: 360, items: [{ a: 'Yes', n: 60 }, { a: 'No', n: 40 }] });
      Object.assign(S, { size: 40, size2: 30, accentW: 0, r: [12, 12, 12, 12], pad: 24 });
      break;
    case 'score':
      Object.assign(L, { x: 64, y: 48, w: 520, h: 110 });
      Object.assign(S, { size: 40, size2: 26, accentW: 0, r: [8, 8, 8, 8], pad: 12 });
      L.cd.mode = 'down';
      L.cd.seconds = 900;
      L.cd.left = 900000;
      L.cd.total = 900000;
      L.cd.hideAtZero = false;
      L.cd.final = false;
      break;
    case 'weather':
      Object.assign(L, { x: 1560, y: 150, w: 300, h: 90 });
      Object.assign(S, { size: 44, r: [10, 10, 10, 10], pad: 14, align: 'center', accentW: 0 });
      break;
  }
  return L;
}

/** Bring a graphic saved by an older version up to date: every field present, old corner settings turned into r */
function upgrade(L) {
  const base = defaults(pick(L.kind, KINDS, 'text'));
  const out = { ...base, ...L };
  for (const k of ['deco', 'style', 'repeat', 'sched', 'shape3d', 'warp', 'clock', 'cd', 'ticker', 'shape', 'qr', 'poll', 'score', 'sheet', 'text', 'lyrics']) out[k] = { ...base[k], ...(L[k] || {}) };
  const S = out.style;
  const had = L.style && Array.isArray(L.style.r) && L.style.r.length === 4;
  if (!had && L.style && ('radius' in L.style || 'corners' in L.style)) {
    const rad = num(S.radius, 0, 540, 0);
    const cm = /^[01]{4}$/.test(S.corners || '') ? S.corners : '1111';
    S.r = [0, 1, 2, 3].map((i) => (cm[i] === '1' ? rad : 0));
  }
  delete S.radius;
  delete S.corners;
  if (!Array.isArray(out.items)) out.items = [];
  if (!Array.isArray(out.fx)) out.fx = [];
  if (!L.layout && out.kind === 'lower') out.layout = 'classic';
  if (L.autoHide === undefined) out.autoHide = 0; // graphics made before auto-hide stay up until hidden
  if (L.cd && L.cd.hideAtZero === undefined) out.cd.hideAtZero = false;
  return out;
}

/** Keep only known fields, in range (anything from a screen goes through here) */
function clean(layer, patch) {
  const L = clone(layer);
  const p = patch || {};
  if ('name' in p) L.name = str(p.name, 60, L.name) || L.name;
  if ('group' in p) L.group = str(p.group, 40, L.group || '').trim();
  if ('out' in p) L.out = pick(p.out, ['main', 'second', 'both'], L.out);
  if ('locked' in p) L.locked = !!p.locked;
  if ('hotkey' in p) L.hotkey = /^(F([1-9]|1[0-2])|[0-9])?$/.test(String(p.hotkey)) ? String(p.hotkey) : L.hotkey;
  if ('layout' in p) L.layout = /^[a-z0-9-]{0,20}$/.test(String(p.layout)) ? String(p.layout) : L.layout;
  if ('x' in p) L.x = Math.round(num(p.x, -2 * W, 2 * W, L.x));
  if ('y' in p) L.y = Math.round(num(p.y, -2 * H, 2 * H, L.y));
  if ('w' in p) L.w = Math.round(num(p.w, 10, 4 * W, L.w));
  if ('h' in p) L.h = Math.round(num(p.h, 10, 4 * H, L.h));
  if ('rot' in p) L.rot = Math.round(num(p.rot, -360, 360, L.rot));
  if ('flipX' in p) L.flipX = !!p.flipX;
  if ('flipY' in p) L.flipY = !!p.flipY;
  if ('opacity' in p) L.opacity = Math.round(num(p.opacity, 0, 1, L.opacity) * 100) / 100;
  if ('anim' in p) L.anim = pick(p.anim, ANIMS, L.anim);
  if ('animMs' in p) L.animMs = Math.round(num(p.animMs, 0, 5000, L.animMs));
  if ('build' in p) L.build = pick(p.build, BUILDS, L.build);
  if ('buildOut' in p) L.buildOut = pick(p.buildOut, BUILD_OUTS, L.buildOut);
  if ('energy' in p) L.energy = Math.round(num(p.energy, 0, 3, L.energy) * 10) / 10;
  if ('stagger' in p) L.stagger = Math.round(num(p.stagger, 0, 600, L.stagger));
  if (p.deco && typeof p.deco === 'object') for (const k of ['bars', 'dot', 'check', 'ring']) if (k in p.deco) L.deco[k] = !!p.deco[k];
  if ('autoHide' in p) L.autoHide = Math.round(num(p.autoHide, 0, 3600, L.autoHide) * 10) / 10;
  if ('idx' in p) L.idx = Math.round(num(p.idx, 0, 999, L.idx));
  if ('listMode' in p) L.listMode = pick(p.listMode, ['one', 'build', 'cycle'], L.listMode);
  if ('cycleSec' in p) L.cycleSec = num(p.cycleSec, 1, 600, L.cycleSec);
  if ('image' in p) L.image = fileRef(p.image, L.image);
  if ('fit' in p) L.fit = pick(p.fit, ['contain', 'cover', 'fill'], L.fit);
  if ('bgImage' in p) L.bgImage = fileRef(p.bgImage, L.bgImage);
  if ('bgFit' in p) L.bgFit = pick(p.bgFit, ['contain', 'cover', 'fill'], L.bgFit);
  if ('bgPlace' in p) L.bgPlace = pick(p.bgPlace, ['behind', 'free', 'left', 'right'], L.bgPlace);
  if ('bgSize' in p) L.bgSize = Math.round(num(p.bgSize, 20, 4320, L.bgSize));
  if ('bgX' in p) L.bgX = Math.round(num(p.bgX, -2 * W, 2 * W, L.bgX));
  if ('bgY' in p) L.bgY = Math.round(num(p.bgY, -2 * H, 2 * H, L.bgY));
  if ('bgFront' in p) L.bgFront = !!p.bgFront;
  if ('video' in p) L.video = fileRef(p.video, L.video);
  if ('videoFit' in p) L.videoFit = pick(p.videoFit, ['contain', 'cover', 'fill'], L.videoFit);
  if (Array.isArray(p.items)) {
    L.items = p.items.slice(0, 200).map((it) => {
      const o = it && typeof it === 'object' ? it : { a: String(it) };
      const r = { a: str(o.a, 300), b: str(o.b, 300) };
      if (o.img) r.img = fileRef(o.img, '');
      if (o.icon) r.icon = str(o.icon, 20);
      if (o.n !== undefined) r.n = num(o.n, 0, 1e9, 0);
      return r;
    });
    if (L.idx >= L.items.length) L.idx = Math.max(0, L.items.length - 1);
  }
  if (Array.isArray(p.fx)) L.fx = p.fx.slice(0, 6).filter((f) => f && FX.includes(f.t)).map((f) => ({ t: f.t, speed: num(f.speed, 1, 10, 5), size: num(f.size, 1, 10, 5) }));
  const sub = (k, fn) => {
    if (p[k] && typeof p[k] === 'object') fn(p[k], L[k]);
  };
  sub('repeat', (s, o) => {
    if ('every' in s) o.every = num(s.every, 0, 720, o.every);
    if ('dur' in s) o.dur = num(s.dur, 1, 3600, o.dur);
  });
  sub('sched', (s, o) => {
    if ('at' in s) o.at = s.at === '' ? '' : hhmm(s.at, o.at);
    if ('days' in s) o.days = /^[0-6]{0,7}$/.test(String(s.days)) ? String(s.days) : o.days;
    if ('act' in s) o.act = pick(s.act, ['show', 'hide'], o.act);
  });
  sub('style', (s, S) => {
    if ('font' in s) S.font = typeof s.font === 'string' && /^[\w ,.'"-]{1,120}$/.test(s.font) ? s.font : S.font;
    for (const k of ['size', 'size2']) if (k in s) S[k] = Math.round(num(s[k], 6, 600, S[k]));
    for (const k of ['color', 'color2', 'fxColor', 'bg', 'borderColor', 'accent', 'tabBg', 'tabColor', 'tier2Bg']) if (k in s) S[k] = color(s[k], S[k]);
    if ('bg2' in s) S.bg2 = s.bg2 === '' ? '' : color(s.bg2, S.bg2);
    for (const k of ['bold', 'italic', 'upper', 'shadow', 'fitText', 'boxShadow', 'fill', 'fixed', 'logoTile', 'logoRound', 'brush', 'tabPlain']) if (k in s) S[k] = !!s[k];
    if ('spacing' in s) S.spacing = num(s.spacing, -5, 40, S.spacing);
    if ('align' in s) S.align = pick(s.align, ['left', 'center', 'right'], S.align);
    if ('valign' in s) S.valign = pick(s.valign, ['top', 'middle', 'bottom'], S.valign);
    if ('textFx' in s) S.textFx = pick(s.textFx, ['none', 'outline', 'glow'], S.textFx);
    if ('fxSize' in s) S.fxSize = num(s.fxSize, 0, 40, S.fxSize);
    if ('bgAlpha' in s) S.bgAlpha = Math.round(num(s.bgAlpha, 0, 1, S.bgAlpha) * 100) / 100;
    if ('gradAngle' in s) S.gradAngle = Math.round(num(s.gradAngle, 0, 360, S.gradAngle));
    if ('border' in s) S.border = Math.round(num(s.border, 0, 40, S.border));
    if ('accentW' in s) S.accentW = Math.round(num(s.accentW, 0, 120, S.accentW));
    if ('accentSide' in s) S.accentSide = pick(s.accentSide, ['left', 'right', 'top', 'bottom', 'under'], S.accentSide);
    if (Array.isArray(s.r) && s.r.length === 4) S.r = s.r.map((v, i) => Math.round(num(v, 0, 540, S.r[i])));
    if ('pad' in s) S.pad = Math.round(num(s.pad, 0, 300, S.pad));
    if ('slant' in s) S.slant = Math.round(num(s.slant, 0, 200, S.slant));
    if ('slantSide' in s) S.slantSide = pick(s.slantSide, ['right', 'left', 'both'], S.slantSide);
    if ('tab' in s) S.tab = str(s.tab, 30);
    if ('tier2' in s) S.tier2 = pick(s.tier2, ['none', 'below', 'beside'], S.tier2);
    if ('logoSize' in s) S.logoSize = Math.round(num(s.logoSize, 0, 1080, S.logoSize));
  });
  sub('text', (t, o) => {
    if ('line1' in t) o.line1 = str(t.line1, 500);
    if ('line2' in t) o.line2 = str(t.line2, 500);
  });
  sub('shape3d', (s, o) => {
    if ('t' in s) o.t = pick(s.t, SHAPES3D, o.t);
    if ('speed' in s) o.speed = num(s.speed, 1, 10, o.speed);
    if ('tilt' in s) o.tilt = num(s.tilt, -45, 45, o.tilt);
    if ('wraps' in s) o.wraps = Math.round(num(s.wraps, 1, 4, o.wraps));
    if ('back' in s) o.back = fileRef(s.back, o.back);
    if (Array.isArray(s.faces)) o.faces = [0, 1, 2, 3].map((i) => fileRef(s.faces[i] || '', o.faces[i] || ''));
  });
  sub('warp', (s, o) => {
    if ('t' in s) o.t = pick(s.t, WARPS, o.t);
    for (const k of ['speed', 'size', 'shade']) if (k in s) o[k] = num(s[k], 0, 10, o[k]);
    if ('pole' in s) o.pole = pick(s.pole, ['left', 'right'], o.pole);
  });
  sub('clock', (c, o) => {
    ['h24', 'seconds', 'date'].forEach((k) => {
      if (k in c) o[k] = !!c[k];
    });
    if ('layout' in c) o.layout = pick(c.layout, ['box', 'date', 'analog'], o.layout);
  });
  sub('cd', (d, o) => {
    if ('mode' in d) {
      const m = pick(d.mode, ['down', 'up', 'to'], o.mode);
      if (m !== o.mode) {
        // a new kind of count starts fresh
        o.mode = m;
        o.running = false;
        o.zeroAt = 0;
        o.left = m === 'up' ? 0 : o.seconds * 1000;
        o.total = o.seconds * 1000;
      }
    }
    if ('to' in d) o.to = hhmm(d.to, o.to);
    if ('label' in d) o.label = str(d.label, 120);
    if ('zeroText' in d) o.zeroText = str(d.zeroText, 120);
    if ('hideAtZero' in d) o.hideAtZero = !!d.hideAtZero;
    if ('hold' in d) o.hold = num(d.hold, 0, 600, o.hold);
    if ('layout' in d) o.layout = pick(d.layout, ['plain', 'ring', 'tiles', 'bar'], o.layout);
    if ('final' in d) o.final = !!d.final;
    if ('finalColor' in d) o.finalColor = color(d.finalColor, o.finalColor);
  });
  sub('ticker', (t, o) => {
    if ('speed' in t) o.speed = num(t.speed, 10, 1000, o.speed);
    if ('label' in t) o.label = str(t.label, 30);
    if ('sep' in t) o.sep = str(t.sep, 8);
    for (const k of ['labelBg', 'labelColor']) if (k in t) o[k] = color(t[k], o[k]);
    for (const k of ['clock', 'temp']) if (k in t) o[k] = !!t[k];
  });
  sub('shape', (s, o) => {
    if ('t' in s) o.t = pick(s.t, ['rect', 'circle', 'line', 'arrow', 'icon', 'emoji'], o.t);
    if ('icon' in s) o.icon = /^[a-z0-9-]{1,20}$/.test(String(s.icon)) ? String(s.icon) : o.icon;
    if ('emoji' in s) o.emoji = str(s.emoji, 16);
  });
  sub('qr', (q, o) => {
    if ('text' in q) o.text = str(q.text, 600);
    for (const k of ['dark', 'light']) if (k in q) o[k] = color(q[k], o[k]);
  });
  sub('poll', (q, o) => {
    if ('question' in q) o.question = str(q.question, 200);
  });
  sub('score', (q, o) => {
    for (const k of ['a', 'b', 'period']) if (k in q) o[k] = str(q[k], 30);
    for (const k of ['sa', 'sb']) if (k in q) o[k] = Math.round(num(q[k], 0, 9999, o[k]));
    for (const k of ['ca', 'cb']) if (k in q) o[k] = color(q[k], o[k]);
  });
  sub('sheet', (q, o) => {
    if ('url' in q) o.url = /^(https:\/\/[^\s]{1,500})?$/.test(String(q.url)) ? String(q.url) : o.url;
    if ('every' in q) o.every = num(q.every, 15, 3600, o.every);
  });
  sub('lyrics', (q, o) => {
    if ('on' in q) o.on = !!q.on && (L.kind === 'lower' || L.kind === 'text');
    if ('verse' in q) o.verse = !!q.verse;
    if ('caps' in q) o.caps = !!q.caps;
    if ('lines' in q) o.lines = pick(q.lines, ['keep', 'join'], o.lines);
  });
  return L;
}

/** Booth-computer local time of day helpers */
function nextAt(hm, fromMs) {
  const [h, m] = hm.split(':').map(Number);
  const d = new Date(fromMs);
  d.setHours(h, m, 0, 0);
  if (d.getTime() <= fromMs) d.setDate(d.getDate() + 1);
  return d.getTime();
}

function createGraphics({ file, dir, broadcast = () => {}, now = Date.now, fetchText = null, clients = () => ({}), linkEvery = 3000, proOpts = {} } = {}) {
  let stopped = false;
  let data = {
    page: { bg: 'transparent', key: '#00b140', hideOnFtb: false, autoNames: [], brand: { primary: '#ef9f27', secondary: '#d8452f', dark: '#0c0f16', light: '#ffffff', font: FONTS[0], logo: '' }, weather: { place: '', lat: null, lon: null, unit: 'F' }, showTimer: { startAt: 0, running: false, left: 0, wrap: 0 }, groupKeys: {}, paused: false, pausedWhy: '' },
    layers: [],
    images: [],
    fonts: [],
    links: [],
    seqs: [],
    rundown: { items: [], cur: -1 },
    shows: {},
    comments: [],
    weatherNow: null,
    pp: { host: '', port: 0 }, // the ProPresenter computer (its address is only ever shown on the booth computer)
  };
  try {
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (j && Array.isArray(j.layers)) {
      data = { ...data, ...j, page: { ...data.page, ...(j.page || {}) } };
      data.page.brand = { ...{ primary: '#ef9f27', secondary: '#d8452f', dark: '#0c0f16', light: '#ffffff', font: FONTS[0], logo: '' }, ...((j.page || {}).brand || {}) };
      data.page.showTimer = { startAt: 0, running: false, left: 0, wrap: 0, ...((j.page || {}).showTimer || {}) };
      data.layers = j.layers.map(upgrade);
    }
  } catch (e) {}
  for (const k of ['images', 'fonts', 'links', 'seqs', 'comments']) if (!Array.isArray(data[k])) data[k] = [];
  if (!data.rundown || !Array.isArray(data.rundown.items)) data.rundown = { items: [], cur: -1 };
  if (!data.shows || typeof data.shows !== 'object') data.shows = {};
  if (!data.pp || !okHost(data.pp.host) || !okPort(data.pp.port)) data.pp = { host: '', port: 0 };
  if (dir) fs.mkdirSync(dir, { recursive: true });
  // starting up: a graphic that was on and leaves by itself gets its full time again (older files kept no time)
  data.layers.forEach((L) => {
    if (L.on && L.autoHide > 0 && !L.offAt) L.offAt = now() + L.autoHide * 1000;
    if (!L.on) L.offAt = 0;
  });

  let saveTimer = null;
  let saveError = '';
  const reports = []; // problems the graphics pages told us about (a file that would not load…)
  let savePending = false;
  const writeNow = () => {
      savePending = false;
      try {
        const tmp = file + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify(data, null, 1));
        fs.renameSync(tmp, file);
        if (saveError) {
          saveError = '';
          broadcast('gfx', view());
        }
      } catch (e) {
        // keep going with what is in memory, and say so on every screen
        const was = saveError;
        saveError = 'Could not save the graphics on the booth computer (' + (e.code || e.message) + '). Changes are kept until the app closes.';
        if (was !== saveError) broadcast('gfx', view());
      }
  };
  const save = () => {
    if (!file) return;
    clearTimeout(saveTimer);
    savePending = true;
    saveTimer = setTimeout(writeNow, 300);
    if (saveTimer.unref) saveTimer.unref();
  };
  // what the app's own screens get (behind the PIN): everything except where linked files are on disk
  const view = () => ({
    ...data,
    links: data.links.map(({ path: _p, ...rest }) => rest),
    shows: Object.keys(data.shows),
    now: now(),
    tz: -new Date(now()).getTimezoneOffset(),
    fontsList: FONTS,
    clients: clients(),
    seqRun: seqStatus(),
    pp: { ...pro.status(), set: !!data.pp.host },
    problems: { save: saveError, reports: reports.slice(-8) },
  });
  // what a graphics page gets (no PIN): only what it needs to draw
  const renderView = () => ({
    layers: data.layers.map(({ sheet: _s, sched: _c, repeat: _r, hotkey: _h, ...L }) => L),
    page: { bg: data.page.bg, key: data.page.key, weather: { place: data.page.weather.place } },
    weatherNow: data.weatherNow,
    pp: { text: pro.status().text },
    fonts: data.fonts.map((f) => ({ id: f.id, family: f.family })),
    links: data.links.map((f) => ({ id: f.id, kind: f.kind, family: f.family, v: f.v })),
    now: now(),
    tz: -new Date(now()).getTimezoneOffset(),
  });
  let quiet = 0;
  const changed = () => {
    save();
    if (!quiet) broadcast('gfx', view());
  };
  const find = (id) => data.layers.find((l) => l.id === id);
  // ProPresenter's live slide. A new slide only goes out to the screens; there is nothing to save.
  const pro = createProPresenter({
    onChange: () => broadcast('gfx', view()),
    wanted: () => data.layers.some((l) => l.on && l.lyrics.on),
    ...proOpts,
  });
  if (data.pp.host) setImmediate(() => !stopped && pro.connect(data.pp.host, data.pp.port));
  const newId = () => crypto.randomBytes(5).toString('hex');

  // ---------- undo (design changes) and "bring back what I just took off" ----------
  const history = [];
  let lastSnapAt = 0;
  let lastSnapKey = '';
  function snap(key) {
    const t = now();
    if (key && key === lastSnapKey && t - lastSnapAt < 1500) return; // typing in one box counts once
    lastSnapKey = key || '';
    lastSnapAt = t;
    history.push(JSON.stringify(data.layers.map((L) => ({ ...L, on: undefined }))));
    if (history.length > 60) history.shift();
  }
  let lastTake = [];

  // ---------- countdowns ----------
  function cdLeft(c) {
    if (c.mode === 'up') return c.running ? now() - c.startAt : c.left;
    return c.running ? Math.max(0, c.endAt - now()) : c.left;
  }
  function cdAction(L, a, seconds) {
    const c = L.cd;
    if (a === 'set') {
      if (c.mode === 'to') {
        c.running = false;
        c.left = Math.max(0, nextAt(c.to, now()) - now());
        c.total = c.left;
      } else {
        c.seconds = Math.round(num(seconds, 0, 24 * 3600 * 7, c.seconds));
        c.running = false;
        c.left = c.mode === 'up' ? 0 : c.seconds * 1000;
        c.total = c.seconds * 1000;
      }
      c.zeroAt = 0;
    } else if (a === 'start') {
      if (!c.running) {
        if (c.mode === 'up') c.startAt = now() - c.left;
        else if (c.mode === 'to') {
          c.endAt = nextAt(c.to, now());
          c.total = c.endAt - now();
        } else {
          if (c.left <= 0) c.left = c.seconds * 1000;
          c.endAt = now() + c.left;
          if (!c.total) c.total = c.seconds * 1000;
        }
        c.running = true;
        c.zeroAt = 0;
      }
    } else if (a === 'pause') {
      if (c.running) {
        c.left = cdLeft(c);
        c.running = false;
      }
    } else if (a === 'reset') {
      c.running = false;
      c.zeroAt = 0;
      if (c.mode === 'to') c.left = Math.max(0, nextAt(c.to, now()) - now());
      else c.left = c.mode === 'up' ? 0 : c.seconds * 1000;
    } else if (a === 'add') {
      const ms = Math.round(num(seconds, -3600, 3600, 0)) * 1000;
      if (c.mode === 'up') {
        // a timer never counts below 0:00
        if (c.running) c.startAt = Math.min(now(), c.startAt - ms);
        else c.left = Math.max(0, c.left + ms);
      } else if (c.running) {
        c.endAt = Math.max(now(), c.endAt + ms);
        c.total = Math.max(c.total, c.endAt - now());
      } else {
        c.left = Math.max(0, c.left + ms);
        c.total = Math.max(c.total, c.left);
      }
    } else return false;
    return true;
  }

  // ---------- showing and hiding ----------
  function setOn(L, on, opts = {}) {
    if (L.on === on) return;
    L.on = on;
    if (on) {
      if (L.lyrics.on) {
        // one set of lyrics at a time on a page: the new look takes over from the other
        data.layers.forEach((x) => {
          if (x !== L && x.on && x.lyrics.on && (x.out === L.out || x.out === 'both' || L.out === 'both')) {
            x.on = false;
            x.offAt = 0;
          }
        });
        pro.wake();
      }
      if ((L.kind === 'countdown' || L.kind === 'score') && !L.cd.running && opts.start && L.cd.mode !== 'up') cdAction(L, 'start');
      if (L.kind === 'countdown' && !L.cd.running && opts.start && L.cd.mode === 'up') cdAction(L, 'start');
      // when it goes off by itself is kept with the graphic, so it still happens after a restart
      const auto = opts.dur || L.autoHide;
      L.offAt = auto > 0 ? now() + auto * 1000 : 0;
    } else L.offAt = 0;
  }
  function takeOff(list) {
    const was = list.filter((x) => x.on);
    if (was.length) lastTake = was.map((x) => x.id);
    was.forEach((x) => setOn(x, false));
  }

  // ---------- sequences (one button runs show / wait / hide steps; they can be paused or stopped) ----------
  const running = new Map(); // seq id -> { token, paused }
  const seqStatus = () => {
    const o = {};
    running.forEach((r, id) => (o[id] = r.paused ? 'paused' : 'running'));
    return o;
  };
  async function runSeq(seq) {
    const me = { paused: false };
    running.set(seq.id, me);
    changed();
    const alive = () => running.get(seq.id) === me;
    for (const st of seq.steps) {
      if (!alive()) return;
      if (st.a === 'wait') {
        let left = Math.max(0, num(st.s, 0, 3600, 1)) * 1000;
        while (left > 0 && alive()) {
          const step = Math.min(100, left);
          await new Promise((r) => setTimeout(r, step));
          if (!me.paused) left -= step;
        }
        continue;
      }
      while (me.paused && alive()) await new Promise((r) => setTimeout(r, 100));
      if (!alive()) return;
      command({ op: st.a === 'groupOn' || st.a === 'groupOff' ? 'group' : st.a === 'cdStart' ? 'cd' : st.a, id: st.id, group: st.group, on: st.a === 'groupOn', action: 'start', start: true, auto: true });
    }
    if (alive()) {
      running.delete(seq.id);
      changed();
    }
  }
  function stopAll() {
    running.clear();
  }
  // Clear All / fade to black: everything off, and nothing automatic comes back until Resume
  function pause(why) {
    takeOff(data.layers);
    stopAll();
    data.page.paused = true;
    data.page.pausedWhy = why;
  }

  // ---------- rundown ----------
  function rdApply(i) {
    const it = data.rundown.items[i];
    if (!it) return;
    data.rundown.cur = i;
    if (it.hideOthers) takeOff(data.layers.filter((x) => !(it.show || []).includes(x.id) && !(it.groups || []).includes(x.group)));
    data.layers.forEach((x) => {
      if ((it.show || []).includes(x.id) || (x.group && (it.groups || []).includes(x.group))) setOn(x, true, { start: true });
    });
    if (it.seq && !data.page.paused) {
      const s = data.seqs.find((q) => q.id === it.seq);
      if (s) runSeq(s);
    }
  }

  // ---------- timers: countdowns at zero, auto-hide, repeat, schedule (every quarter second) ----------
  let lastMinute = '';
  const repeatNext = new Map();
  const tick = setInterval(() => {
    let hit = false;
    const t = now();
    data.layers.forEach((L) => {
      const c = L.cd;
      if ((L.kind === 'countdown' || L.kind === 'score') && c.mode !== 'up' && c.running && c.endAt <= t) {
        c.running = false;
        c.left = 0;
        c.zeroAt = t;
        hit = true;
      }
      if (L.kind === 'countdown' && c.zeroAt && c.hideAtZero && L.on && t - c.zeroAt >= (c.hold || 0) * 1000) {
        setOn(L, false);
        c.zeroAt = 0;
        hit = true;
      }
      if (L.offAt && t >= L.offAt && L.on) {
        setOn(L, false);
        hit = true;
      }
      if (L.repeat.every > 0 && !data.page.paused) {
        if (!repeatNext.has(L.id)) repeatNext.set(L.id, t + L.repeat.every * 60000);
        if (t >= repeatNext.get(L.id)) {
          repeatNext.set(L.id, t + L.repeat.every * 60000);
          if (!L.on) {
            setOn(L, true, { dur: L.repeat.dur, start: true });
            hit = true;
          }
        }
      } else if (!(L.repeat.every > 0)) repeatNext.delete(L.id);
    });
    if (data.page.showTimer.wrap && data.page.showTimer.running) {
      /* host view shows the warning itself */
    }
    // schedules, once a minute, by the booth computer's clock
    const d = new Date(t);
    const key = d.getHours() + ':' + d.getMinutes();
    if (key !== lastMinute) {
      const first = !lastMinute;
      lastMinute = key;
      if (!first && !data.page.paused) {
        const hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
        data.layers.forEach((L) => {
          const s = L.sched;
          if (s.at && s.at.padStart(5, '0') === hm && s.days.includes(String(d.getDay()))) {
            setOn(L, s.act !== 'hide', { start: true });
            hit = true;
          }
        });
      }
    }
    if (hit) changed();
  }, 250);
  if (tick.unref) tick.unref();

  // ---------- Google Sheet / CSV lists, read every so often ----------
  const sheetAt = new Map();
  const sheetTick = setInterval(() => {
    if (!fetchText) return;
    data.layers.forEach((L) => {
      if (!L.sheet.url) return;
      const last = sheetAt.get(L.id) || 0;
      if (now() - last < L.sheet.every * 1000) return;
      sheetAt.set(L.id, now());
      fetchText(L.sheet.url)
        .then((txt) => {
          const rows = parseCsv(txt).filter((r) => r.some((c) => c.trim()));
          if (!rows.length) return;
          const items = rows.map((r) => ({ a: r[0] || '', b: r[1] || '' }));
          const before = JSON.stringify(L.items.map((x) => [x.a, x.b]));
          if (before === JSON.stringify(items.map((x) => [x.a, x.b]))) return;
          Object.assign(L, clean(L, { items: items.map((it, i) => ({ ...(L.items[i] || {}), ...it })) }));
          changed();
        })
        .catch(() => {});
    });
  }, 5000);
  if (sheetTick.unref) sheetTick.unref();

  // ---------- files used from the booth computer: notice when one changes or goes missing ----------
  function checkLinks() {
    let hit = false;
    data.links.forEach((l) => {
      let v = '';
      try {
        const st = fs.statSync(l.path);
        v = Math.round(st.mtimeMs) + '-' + st.size;
      } catch (e) {}
      const missing = !v;
      if (missing !== !!l.missing || (v && v !== l.v)) {
        l.missing = missing;
        if (v) l.v = v;
        hit = true;
      }
    });
    if (hit) changed();
  }
  checkLinks();
  const linkTick = setInterval(checkLinks, linkEvery);
  if (linkTick.unref) linkTick.unref();

  // ---------- weather (Open-Meteo, no key) ----------
  async function weatherFetch() {
    const w = data.page.weather;
    if (!fetchText || w.lat === null || w.lon === null) return;
    try {
      const u = `https://api.open-meteo.com/v1/forecast?latitude=${w.lat}&longitude=${w.lon}&current=temperature_2m,weather_code&temperature_unit=${w.unit === 'C' ? 'celsius' : 'fahrenheit'}`;
      const j = JSON.parse(await fetchText(u));
      if (j && j.current) {
        data.weatherNow = { temp: Math.round(j.current.temperature_2m), code: j.current.weather_code, unit: w.unit, at: now() };
        changed();
      }
    } catch (e) {}
  }
  const wTick = setInterval(weatherFetch, 10 * 60 * 1000);
  if (wTick.unref) wTick.unref();
  setTimeout(weatherFetch, 2000).unref?.();

  function command(cmd) {
    const op = cmd.op;
    if (op === 'state') return { ok: true, state: view() };
    if (op === 'add') {
      const kind = pick(cmd.kind, KINDS, null);
      if (!kind) return { ok: false, error: 'Unknown kind of graphic.' };
      if (data.layers.length >= 300) return { ok: false, error: 'That is a lot of graphics: remove some first.' };
      snap();
      let L = { id: newId(), ...defaults(kind) };
      if (cmd.patch) L = { ...clean(L, cmd.patch), id: L.id };
      if (!cmd.patch || !cmd.patch.name) {
        const n = data.layers.filter((x) => x.kind === kind).length;
        if (n) L.name += ' ' + (n + 1);
      }
      data.layers.push(L);
      changed();
      return { ok: true, id: L.id };
    }
    if (op === 'addMany') {
      // a show package: several graphics in one go, optionally in a group
      if (!Array.isArray(cmd.items) || !cmd.items.length || cmd.items.length > 30) return { ok: false, error: 'Nothing to add.' };
      snap();
      const ids = [];
      cmd.items.forEach((it) => {
        const kind = pick(it.kind, KINDS, null);
        if (!kind) return;
        const L = { ...clean({ id: newId(), ...defaults(kind) }, it.patch || {}) };
        if (cmd.group) L.group = str(cmd.group, 40).trim();
        data.layers.push(L);
        ids.push(L.id);
      });
      changed();
      return { ok: true, ids };
    }
    const L = cmd.id ? find(String(cmd.id)) : null;
    // while automation is paused, sequences can't bring graphics back (the operator still can)
    if (cmd.auto && data.page.paused && ['show', 'toggle', 'group', 'cd'].includes(op)) return { ok: false, error: 'Automation is paused.' };
    switch (op) {
      case 'clearAll':
        pause('clear');
        changed();
        return { ok: true };
      case 'resume':
        data.page.paused = false;
        data.page.pausedWhy = '';
        repeatNext.clear(); // repeats start counting again from now
        changed();
        return { ok: true };
      case 'ppGet':
        return { ok: true, host: data.pp.host, port: data.pp.port || '' };
      case 'ppSet': {
        // empty address = stop using ProPresenter
        const h = String(cmd.host || '').trim();
        const p = Number(cmd.port);
        if (h && !okHost(h)) return { ok: false, error: 'That address does not look right.' };
        if (h && !okPort(p)) return { ok: false, error: 'Type the port shown in ProPresenter under Settings, Network.' };
        data.pp = h ? { host: h, port: p } : { host: '', port: 0 };
        pro.connect(data.pp.host, data.pp.port);
        changed();
        return { ok: true };
      }
      case 'seqStop':
        if (cmd.id) running.delete(cmd.id);
        else stopAll();
        changed();
        return { ok: true };
      case 'seqPause':
      case 'seqResume': {
        const r = running.get(cmd.id);
        if (!r) return { ok: false, error: 'That sequence is not running.' };
        r.paused = op === 'seqPause';
        changed();
        return { ok: true };
      }
      case 'update': {
        if (!L) return { ok: false, error: 'Not found.' };
        snap('u' + L.id);
        Object.assign(L, clean(L, cmd.patch));
        changed();
        return { ok: true };
      }
      case 'updateMany': {
        // the same change to several graphics (align, paste style, looks)
        if (!Array.isArray(cmd.list)) return { ok: false, error: 'bad list' };
        snap();
        cmd.list.slice(0, 300).forEach((x) => {
          const T = find(String(x.id));
          if (T) Object.assign(T, clean(T, x.patch));
        });
        changed();
        return { ok: true };
      }
      case 'duplicate': {
        if (!L) return { ok: false, error: 'Not found.' };
        snap();
        const C = { ...clone(L), id: newId(), on: false, name: (L.name + ' copy').slice(0, 60), hotkey: '' };
        data.layers.splice(data.layers.indexOf(L) + 1, 0, C);
        changed();
        return { ok: true, id: C.id };
      }
      case 'remove':
        if (!L) return { ok: false, error: 'Not found.' };
        snap();
        data.layers.splice(data.layers.indexOf(L), 1);
        changed();
        return { ok: true };
      case 'removeMany': {
        const ids = new Set((Array.isArray(cmd.ids) ? cmd.ids : []).map(String));
        const gone = data.layers.filter((x) => ids.has(x.id) && !x.locked);
        if (!gone.length) return { ok: false, error: ids.size ? 'Those graphics are locked or already gone.' : 'Nothing picked.' };
        snap();
        data.layers = data.layers.filter((x) => !gone.includes(x));
        changed();
        return { ok: true, removed: gone.length, kept: ids.size - gone.length };
      }
      case 'show':
      case 'hide':
      case 'toggle': {
        if (!L) return { ok: false, error: 'Not found.' };
        const on = op === 'show' ? true : op === 'hide' ? false : !L.on;
        if (!on) takeOff([L]);
        else setOn(L, true, { start: cmd.start });
        changed();
        return { ok: true, on: L.on };
      }
      case 'group': {
        // show / hide every graphic in a group at once (no "on" = toggle)
        const name = str(cmd.group, 40).trim();
        const list = data.layers.filter((x) => name && (x.group || '') === name);
        if (!list.length) return { ok: false, error: 'No graphics in that group.' };
        const on = cmd.on === undefined || cmd.on === null ? !list.every((x) => x.on) : !!cmd.on;
        if (on) list.forEach((x) => setOn(x, true, { start: cmd.start !== false }));
        else takeOff(list);
        changed();
        return { ok: true, on };
      }
      case 'hideAll':
        takeOff(data.layers.filter((x) => !cmd.out || x.out === cmd.out || x.out === 'both'));
        changed();
        return { ok: true };
      case 'retake': {
        // bring back what the last Hide / Hide all / Hide group took off
        const back = lastTake.map(find).filter(Boolean);
        if (!back.length) return { ok: false, error: 'Nothing to bring back.' };
        back.forEach((x) => setOn(x, true));
        lastTake = [];
        changed();
        return { ok: true, n: back.length };
      }
      case 'undo': {
        const prev = history.pop();
        if (!prev) return { ok: false, error: 'Nothing to undo.' };
        const onNow = new Set(data.layers.filter((x) => x.on).map((x) => x.id));
        data.layers = JSON.parse(prev).map((x) => upgrade({ ...x, on: onNow.has(x.id) }));
        lastSnapKey = '';
        changed();
        return { ok: true };
      }
      case 'order': {
        if (!Array.isArray(cmd.ids)) return { ok: false, error: 'bad order' };
        snap();
        const byId = new Map(data.layers.map((x) => [x.id, x]));
        const out = [...new Set(cmd.ids.map(String))].map((id) => byId.get(id)).filter(Boolean);
        data.layers.forEach((x) => {
          if (!out.includes(x)) out.push(x);
        });
        data.layers = out;
        changed();
        return { ok: true };
      }
      case 'cd': {
        if (!L || (L.kind !== 'countdown' && L.kind !== 'score')) return { ok: false, error: 'Not a countdown.' };
        if (!cdAction(L, cmd.action, cmd.seconds)) return { ok: false, error: 'bad action' };
        changed();
        return { ok: true };
      }
      case 'item': {
        // names list, sermon points, lyrics: next / previous / go to
        if (!L) return { ok: false, error: 'Not found.' };
        const n = L.items.length;
        if (!n) return { ok: false, error: 'The list is empty.' };
        if (cmd.action === 'next') L.idx = Math.min(n - 1, L.idx + 1);
        else if (cmd.action === 'prev') L.idx = Math.max(0, L.idx - 1);
        else L.idx = Math.round(num(cmd.idx, 0, n - 1, L.idx));
        if (cmd.show) setOn(L, true);
        changed();
        return { ok: true, idx: L.idx };
      }
      case 'score': {
        if (!L || L.kind !== 'score') return { ok: false, error: 'Not a scoreboard.' };
        const k = cmd.team === 'b' ? 'sb' : 'sa';
        L.score[k] = Math.max(0, Math.min(9999, L.score[k] + Math.round(num(cmd.add, -100, 100, 1))));
        changed();
        return { ok: true, score: L.score[k] };
      }
      case 'vote': {
        if (!L || L.kind !== 'poll') return { ok: false, error: 'Not a poll.' };
        const it = L.items[Math.round(num(cmd.i, 0, 999, -1))];
        if (!it) return { ok: false, error: 'No such answer.' };
        it.n = Math.max(0, (it.n || 0) + Math.round(num(cmd.add, -1000, 1000, 1)));
        changed();
        return { ok: true };
      }
      case 'page': {
        const p = cmd.page || {};
        if ('bg' in p) data.page.bg = pick(p.bg, ['green', 'blue', 'black', 'transparent', 'custom'], data.page.bg);
        if ('key' in p) data.page.key = color(p.key, data.page.key);
        if ('hideOnFtb' in p) data.page.hideOnFtb = !!p.hideOnFtb;
        if (Array.isArray(p.autoNames))
          data.page.autoNames = p.autoNames.slice(0, 40).map((a) => ({ input: Math.round(num(a.input, 0, 40, 0)), id: str(a.id, 20), once: a.once !== false })).filter((a) => a.id);
        if (p.groupKeys && typeof p.groupKeys === 'object') {
          const gk = {};
          Object.keys(p.groupKeys).slice(0, 60).forEach((g) => {
            const k = String(p.groupKeys[g]);
            if (/^(F([1-9]|1[0-2])|[0-9])$/.test(k)) gk[str(g, 40)] = k;
          });
          data.page.groupKeys = gk;
        }
        if (p.weather && typeof p.weather === 'object') {
          const w = data.page.weather;
          if ('place' in p.weather) w.place = str(p.weather.place, 80);
          if ('lat' in p.weather) w.lat = p.weather.lat === null ? null : num(p.weather.lat, -90, 90, w.lat);
          if ('lon' in p.weather) w.lon = p.weather.lon === null ? null : num(p.weather.lon, -180, 180, w.lon);
          if ('unit' in p.weather) w.unit = pick(p.weather.unit, ['F', 'C'], w.unit);
          setTimeout(weatherFetch, 10);
        }
        changed();
        return { ok: true };
      }
      case 'brand': {
        // brand kit: changing a brand colour or font changes it everywhere it is used
        const b = data.page.brand;
        const p = cmd.brand || {};
        snap();
        for (const k of ['primary', 'secondary', 'dark', 'light']) {
          if (!(k in p)) continue;
          const nv = color(p[k], b[k]);
          if (nv !== b[k]) {
            const old = b[k];
            data.layers.forEach((x) => {
              for (const s of ['color', 'color2', 'bg', 'bg2', 'accent', 'borderColor', 'tabBg', 'tabColor', 'tier2Bg', 'fxColor']) if (x.style[s] === old) x.style[s] = nv;
              if (x.ticker.labelBg === old) x.ticker.labelBg = nv;
              if (x.cd.finalColor === old) x.cd.finalColor = nv;
            });
            b[k] = nv;
          }
        }
        if ('font' in p && typeof p.font === 'string' && /^[\w ,.'"-]{1,120}$/.test(p.font) && p.font !== b.font) {
          const old = b.font;
          data.layers.forEach((x) => {
            if (x.style.font === old) x.style.font = p.font;
          });
          b.font = p.font;
        }
        if ('logo' in p) {
          const nv = fileRef(p.logo, b.logo);
          if (nv !== b.logo) {
            const old = b.logo;
            if (old) data.layers.forEach((x) => {
              if (x.image === old) x.image = nv;
            });
            b.logo = nv;
          }
        }
        changed();
        return { ok: true };
      }
      case 'seqSave': {
        const s = cmd.seq || {};
        const steps = (Array.isArray(s.steps) ? s.steps : []).slice(0, 60).map((st) => ({
          a: pick(st.a, ['show', 'hide', 'toggle', 'groupOn', 'groupOff', 'wait', 'hideAll', 'cdStart'], 'wait'),
          id: str(st.id, 20),
          group: str(st.group, 40),
          s: num(st.s, 0, 3600, 1),
        }));
        let q = s.id ? data.seqs.find((x) => x.id === s.id) : null;
        if (!q) {
          if (data.seqs.length >= 60) return { ok: false, error: 'Too many sequences.' };
          q = { id: newId() };
          data.seqs.push(q);
        }
        q.name = str(s.name, 40) || 'Sequence';
        q.steps = steps;
        changed();
        return { ok: true, id: q.id };
      }
      case 'seqDelete':
        data.seqs = data.seqs.filter((x) => x.id !== cmd.id);
        changed();
        return { ok: true };
      case 'seqRun': {
        const s = data.seqs.find((x) => x.id === cmd.id);
        if (!s) return { ok: false, error: 'No such sequence.' };
        if (data.page.paused) return { ok: false, error: 'Automation is paused (Clear All or fade to black). Press Resume first.' };
        runSeq(s);
        return { ok: true };
      }
      case 'rdSave': {
        const items = (Array.isArray(cmd.items) ? cmd.items : []).slice(0, 100).map((it) => ({
          name: str(it.name, 60) || 'Segment',
          show: (Array.isArray(it.show) ? it.show : []).slice(0, 50).map((x) => str(x, 20)),
          groups: (Array.isArray(it.groups) ? it.groups : []).slice(0, 20).map((x) => str(x, 40)),
          seq: str(it.seq, 20),
          hideOthers: it.hideOthers !== false,
        }));
        data.rundown.items = items;
        if (data.rundown.cur >= items.length) data.rundown.cur = items.length - 1;
        changed();
        return { ok: true };
      }
      case 'rd': {
        const n = data.rundown.items.length;
        if (!n) return { ok: false, error: 'The rundown is empty.' };
        const cur = data.rundown.cur;
        const i = cmd.action === 'next' ? Math.min(n - 1, cur + 1) : cmd.action === 'prev' ? Math.max(0, cur - 1) : Math.round(num(cmd.idx, 0, n - 1, 0));
        rdApply(i);
        changed();
        return { ok: true, cur: i };
      }
      case 'showTimer': {
        const st = data.page.showTimer;
        if (cmd.action === 'start' && !st.running) {
          st.startAt = now() - st.left;
          st.running = true;
        } else if (cmd.action === 'stop' && st.running) {
          st.left = now() - st.startAt;
          st.running = false;
        } else if (cmd.action === 'reset') {
          st.running = false;
          st.left = 0;
          st.startAt = 0;
        }
        if ('wrap' in cmd) st.wrap = num(cmd.wrap, 0, 600, st.wrap);
        changed();
        return { ok: true };
      }
      case 'comment': {
        // viewer comments waiting to go on air
        if (cmd.action === 'add') {
          if (data.comments.length >= 100) data.comments.shift();
          data.comments.push({ id: newId(), name: str(cmd.name, 60), text: str(cmd.text, 300), from: str(cmd.from, 30) });
        } else if (cmd.action === 'remove') data.comments = data.comments.filter((c) => c.id !== cmd.cid);
        else if (cmd.action === 'show') {
          const c = data.comments.find((x) => x.id === cmd.cid);
          const T = find(String(cmd.id || '')) || data.layers.find((x) => x.layout === 'comment');
          if (!c || !T) return { ok: false, error: 'Add a comment card graphic first (Templates → Comment card).' };
          T.text.line1 = c.name + (c.from ? ' · ' + c.from : '');
          T.text.line2 = c.text;
          setOn(T, true);
          data.comments = data.comments.filter((x) => x !== c);
        }
        changed();
        return { ok: true };
      }
      case 'showSave': {
        const name = str(cmd.name, 40).trim();
        if (!name) return { ok: false, error: 'Give the show a name.' };
        if (!data.shows[name] && Object.keys(data.shows).length >= 50) return { ok: false, error: 'Too many saved shows.' };
        data.shows[name] = { layers: clone(data.layers).map((x) => ({ ...x, on: false })), page: clone(data.page), seqs: clone(data.seqs), rundown: clone(data.rundown) };
        changed();
        return { ok: true };
      }
      case 'showLoad': {
        const s = data.shows[str(cmd.name, 40)];
        if (!s) return { ok: false, error: 'No saved show by that name.' };
        snap();
        data.layers = s.layers.map(upgrade);
        data.page = { ...data.page, ...s.page };
        data.seqs = clone(s.seqs || []);
        data.rundown = clone(s.rundown || { items: [], cur: -1 });
        changed();
        return { ok: true };
      }
      case 'showDelete':
        delete data.shows[str(cmd.name, 40)];
        changed();
        return { ok: true };
      case 'imageRemove':
      case 'fontRemove':
      case 'linkRemove': {
        const list = op === 'imageRemove' ? data.images : op === 'fontRemove' ? data.fonts : data.links;
        const i = list.findIndex((x) => x.id === cmd.id);
        if (i < 0) return { ok: false, error: 'Not found.' };
        const [gone] = list.splice(i, 1);
        if (op !== 'linkRemove')
          try {
            if (dir) fs.unlinkSync(path.join(dir, gone.id));
          } catch (e) {}
        data.layers.forEach((x) => {
          for (const k of ['image', 'bgImage', 'video']) if (x[k] === gone.id) x[k] = '';
          if (x.shape3d.back === gone.id) x.shape3d.back = '';
          x.shape3d.faces = x.shape3d.faces.map((f) => (f === gone.id ? '' : f));
          x.items.forEach((it) => {
            if (it.img === gone.id) delete it.img;
          });
        });
        changed();
        return { ok: true };
      }
      default:
        return { ok: false, error: 'Unknown graphics command.' };
    }
  }

  /** What a file is, from its first bytes */
  function sniff(h) {
    if (!h || h.length < 12) return null;
    return h.readUInt32BE(0) === 0x89504e47 ? 'png'
      : h[0] === 0xff && h[1] === 0xd8 ? 'jpg'
      : h.toString('ascii', 0, 4) === 'RIFF' && h.toString('ascii', 8, 12) === 'WEBP' ? 'webp'
      : h.toString('ascii', 0, 3) === 'GIF' ? 'gif'
      : h.readUInt32BE(0) === 0x1a45dfa3 ? 'webm'
      : h.toString('ascii', 4, 8) === 'ftyp' ? (/^qt/.test(h.toString('ascii', 8, 10)) ? 'mov' : 'mp4')
      : h.readUInt32BE(0) === 0x00010000 || h.toString('ascii', 0, 4) === 'true' ? 'ttf'
      : h.toString('ascii', 0, 4) === 'OTTO' ? 'otf'
      : h.toString('ascii', 0, 4) === 'wOFF' ? 'woff'
      : h.toString('ascii', 0, 4) === 'wOF2' ? 'woff2'
      : null;
  }
  const labelOf = (name, id) => String(name || id).replace(/[^\w .()-]+/g, '_').slice(0, 60);
  function register(id, ext, label, size, extra) {
    const isFont = FONT_EXT.includes(ext);
    const list = extra && extra.path ? data.links : isFont ? data.fonts : data.images;
    if (!list.some((x) => x.id === id)) {
      const rec = { id, name: label, size, kind: isFont ? 'font' : VIDEO_EXT.includes(ext) ? 'video' : 'image', ...(extra || {}) };
      if (isFont) rec.family = 'gfx-' + id.slice(0, 8);
      list.push(rec);
      changed();
    }
    return { ok: true, id, kind: isFont ? 'font' : VIDEO_EXT.includes(ext) ? 'video' : 'image' };
  }
  const BAD = 'Use a PNG, JPEG, WebP or GIF picture, an MP4 or WebM video, or a TTF, OTF or WOFF font.';

  /** An uploaded file (already in memory) */
  function addFile(name, buf) {
    if (!dir) return { ok: false, error: 'Files are kept on the booth computer.' };
    if (!buf || buf.length < 12) return { ok: false, error: 'That file is empty.' };
    const ext = sniff(buf.subarray(0, 12));
    if (!ext) return { ok: false, error: BAD };
    const id = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16) + '.' + ext;
    if (!fs.existsSync(path.join(dir, id))) fs.writeFileSync(path.join(dir, id), buf);
    return register(id, ext, labelOf(name, id), buf.length);
  }

  /** An uploaded file written to a temporary file as it arrived (big videos from another computer) */
  function addFileFrom(name, tmpPath, hash, size) {
    if (!dir) return { ok: false, error: 'Files are kept on the booth computer.' };
    const fd = fs.openSync(tmpPath, 'r');
    const h = Buffer.alloc(12);
    fs.readSync(fd, h, 0, 12, 0);
    fs.closeSync(fd);
    const ext = sniff(h);
    if (!ext) {
      fs.rmSync(tmpPath, { force: true });
      return { ok: false, error: BAD };
    }
    const id = hash.slice(0, 16) + '.' + ext;
    const dest = path.join(dir, id);
    if (fs.existsSync(dest)) fs.rmSync(tmpPath, { force: true });
    else fs.renameSync(tmpPath, dest);
    return register(id, ext, labelOf(name, id), size);
  }

  /** A file on the booth computer, used where it is (picked in the booth app's own file window) */
  function addLink(p) {
    try {
      const full = path.resolve(String(p));
      const st = fs.statSync(full);
      if (!st.isFile()) return { ok: false, error: 'That is not a file.' };
      const fd = fs.openSync(full, 'r');
      const h = Buffer.alloc(12);
      fs.readSync(fd, h, 0, 12, 0);
      fs.closeSync(fd);
      const ext = sniff(h);
      if (!ext) return { ok: false, error: BAD };
      const id = 'L' + crypto.createHash('sha256').update(full).digest('hex').slice(0, 15) + '.' + ext;
      const known = data.links.find((x) => x.id === id);
      if (known) {
        known.size = st.size;
        return { ok: true, id, kind: known.kind };
      }
      return register(id, ext, labelOf(path.basename(full), id), st.size, { path: full });
    } catch (e) {
      return { ok: false, error: 'Could not open that file.' };
    }
  }

  /** Where a file is, for the graphics page (path, type, size), or null */
  function fileOf(id) {
    if (!FILE_ID.test(String(id))) return null;
    const ext = id.split('.').pop();
    let p;
    if (id[0] === 'L') {
      const link = data.links.find((x) => x.id === id);
      if (!link) return null;
      p = link.path;
    } else {
      if (!dir) return null;
      p = path.join(dir, id);
    }
    try {
      const st = fs.statSync(p);
      return { path: p, type: TYPES[ext], size: st.size, linked: id[0] === 'L' };
    } catch (e) {
      return null;
    }
  }
  /** Which linked files are missing now (moved or renamed) */
  function missing() {
    return data.links.filter((x) => !fs.existsSync(x.path)).map((x) => x.id);
  }

  /** A whole graphics package as one file: graphics, sequences, rundown and the uploaded files they use */
  /** Uploaded files the graphics use (pictures, videos, fonts): for the export */
  function filesUsed() {
    const used = new Set();
    data.layers.forEach((x) => {
      [x.image, x.bgImage, x.video, x.shape3d.back, ...x.shape3d.faces, ...x.items.map((i) => i.img), x.style.font].forEach((v) => v && used.add(v));
    });
    if (data.page.brand.logo) used.add(data.page.brand.logo);
    return [...data.images, ...data.fonts].filter((f) => used.has(f.id) || (f.family && used.has(f.family))).map((f) => ({ id: f.id, name: f.name, path: path.join(dir, f.id) })).filter((f) => fs.existsSync(f.path));
  }
  /** The graphics themselves for an export (the files travel next to it in the ZIP) */
  function exportPackage() {
    const { paused: _p, pausedWhy: _w, ...page } = data.page;
    return { app: 'gostream-remote-graphics', version: 2, layers: data.layers.map((x) => ({ ...x, on: false, offAt: 0 })), page, seqs: data.seqs, rundown: data.rundown, files: {}, fileNames: filesUsed().map((f) => ({ id: f.id, name: f.name })), linked: data.links.map((l) => l.name) };
  }
  function importPackage(pkg, mode) {
    if (!pkg || pkg.app !== 'gostream-remote-graphics' || !Array.isArray(pkg.layers)) return { ok: false, error: 'That is not a GoStream Remote graphics file.' };
    snap();
    Object.entries(pkg.files || {}).forEach(([, f]) => {
      try {
        addFile(f.name, Buffer.from(String(f.data), 'base64'));
      } catch (e) {}
    });
    const ids = new Set(data.layers.map((x) => x.id));
    const layers = pkg.layers.slice(0, 300).map((x) => {
      const L = upgrade({ ...x, on: false });
      if (mode !== 'replace' && ids.has(L.id)) L.id = newId();
      return L;
    });
    if (mode === 'replace') {
      data.layers = layers;
      data.seqs = Array.isArray(pkg.seqs) ? pkg.seqs : [];
      data.rundown = pkg.rundown && Array.isArray(pkg.rundown.items) ? pkg.rundown : { items: [], cur: -1 };
      if (pkg.page) data.page = { ...data.page, ...pkg.page, paused: data.page.paused, pausedWhy: data.page.pausedWhy };
    } else data.layers.push(...layers);
    changed();
    return { ok: true, n: layers.length, linked: pkg.linked || [] };
  }

  /** The switcher told us something: fade to black, or a new source on program */
  const namedOnce = new Set();
  function switcherEvent(ev) {
    if (ev.type === 'ftb' && ev.on && data.page.hideOnFtb && !data.page.paused) {
      pause('ftb');
      changed();
    }
    if (ev.type === 'program' && !data.page.paused) {
      let hit = false;
      data.page.autoNames.forEach((a) => {
        if (a.input !== ev.input) return;
        const key = a.id + ':' + a.input;
        if (a.once && namedOnce.has(key)) return;
        const T = find(a.id);
        if (!T) return;
        namedOnce.add(key);
        setOn(T, true);
        hit = true;
      });
      if (hit) changed();
    }
  }
  /** A graphics page could not draw something (a picture or video that won't load…) */
  function report(msg) {
    const m = String(msg || '').replace(/[\r\n]+/g, ' ').slice(0, 300);
    if (!m) return;
    const last = reports[reports.length - 1];
    if (last && last.msg === m && now() - last.at < 60000) return;
    reports.push({ msg: m, at: now() });
    if (reports.length > 20) reports.shift();
    broadcast('gfx', view());
  }
  function resetAutoNames() {
    namedOnce.clear();
  }
  function stop() {
    stopped = true;
    pro.stop();
    // write anything still waiting, so a change made just before the app closes is kept
    if (savePending) { clearTimeout(saveTimer); writeNow(); }
    clearInterval(tick);
    clearInterval(sheetTick);
    clearInterval(wTick);
    clearInterval(linkTick);
    stopAll();
  }

  return { command, addFile, addFileFrom, addLink, fileOf, missing, view, renderView, exportPackage, importPackage, switcherEvent, resetAutoNames, report, stop, notify: changed, filesUsed };
}

/** A small CSV reader (quotes, commas and line breaks inside quotes) */
function parseCsv(txt) {
  const rows = [];
  let row = [];
  let cur = '';
  let q = false;
  const s = String(txt || '').replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') {
      row.push(cur);
      cur = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(cur);
      rows.push(row);
      row = [];
      cur = '';
    } else cur += ch;
  }
  if (cur || row.length) {
    row.push(cur);
    rows.push(row);
  }
  return rows.slice(0, 500);
}

module.exports = { createGraphics, defaults, clean, upgrade, parseCsv, KINDS, FONTS, FX, ANIMS };
